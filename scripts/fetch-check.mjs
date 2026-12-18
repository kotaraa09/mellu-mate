#!/usr/bin/env node
// The PreToolUse hook on Bash and PowerShell: two checks on code a command fetches from the
// internet.
//
//   node fetch-check.mjs      the hook - reads hook JSON on stdin; exit 2 holds the command
//
// 1. A package must exist before it is installed. Models name packages that do not exist,
//    and the same made-up names come back run after run, so people register them with harmful
//    code inside and wait. The papers call it slopsquatting. A beginner cannot tell a real name
//    from a likely one. One HEAD request per name to npm or PyPI, all at once, 3 seconds at
//    most; a name the registry does not know stops the install, and Claude is told to find the
//    real one rather than try spellings.
// 2. A command that downloads code and runs it in the same step is held: `curl ... | sh`,
//    `bash <(curl ...)`, `irm ... | iex`. Nobody sees what ran. Claude is told to save the
//    script to a file, read it, say what it does, and run it after the user's yes, which this
//    hook lets through.
//
// Both fail open: a registry that does not answer, a private registry, or a command this
// cannot read goes ahead. This is a net, not a gate, as commit-check.mjs is. Two hooks in one
// script, so a command starts one more Node process, not two.
//
// No dependencies: node: builtins only, same rule as validate.mjs.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { withLanguage } from './language.mjs';
import { readTurn } from './look-check.mjs';

// --- reading a command --------------------------------------------------------

// Words of one simple command, quotes taken off. Good enough for install lines; a command
// with substitutions in a name is skipped where the name is read (see plainName).
const words = (s) => [...s.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map((m) => m[1] ?? m[2] ?? m[3]);

// Simple commands: split on && || ; newlines and single pipes.
const commands = (cmd) => String(cmd ?? '').split(/&&|\|\||[;\n\r|]/).map((s) => s.trim()).filter(Boolean);

// The program name without a path or a Windows extension: C:\x\npm.cmd -> npm.
const prog = (w) => String(w ?? '').replace(/^.*[\\/]/, '').replace(/\.(exe|cmd|bat|ps1)$/i, '').toLowerCase();

// Drops what runs before the program: sudo, env assignments, PowerShell's call operator.
function strip(ws) {
  let i = 0;
  while (i < ws.length && (/^[A-Za-z_][A-Za-z0-9_]*=/.test(ws[i]) || ['sudo', 'env', '&', 'command'].includes(ws[i]))) i++;
  return ws.slice(i);
}

// A token that is clearly a name, not a variable, a glob or a path.
// "<" and ">" stay: "flask>=3" is a name and a version.
const plainName = (s) => !/[$`%*?{}\\]/.test(s) && !/^\.|^~|^[A-Za-z]:/.test(s);

// Flags that take the next word as their value, so the value is not read as a package.
const NPM_VALUE = new Set(['--prefix', '-w', '--workspace', '--tag', '--cache', '--userconfig', '-C', '--dir',
  '--filter', '-F', '--cwd', '--backend', '-p', '--package', '-c', '--call', '--shell']);
const PY_VALUE = new Set(['-r', '--requirement', '-c', '--constraint', '-e', '--editable', '-t', '--target',
  '--prefix', '--root', '-f', '--find-links', '--python-version', '--platform', '--implementation', '--abi',
  '--src', '--log', '--cache-dir', '--progress-bar', '--trusted-host', '--python', '-p', '--group', '-G',
  '--optional', '--extra', '-E', '--extras', '--branch', '--tag', '--rev', '--directory', '--project',
  '--package', '--script', '--bounds', '--marker', '-m', '--markers', '--requirements', '--constraints',
  '--source', '--from', '--with', '--only-binary', '--no-binary', '--upgrade-strategy', '--config-settings']);
// A registry or index named on the command: the user's own, so the public one cannot answer.
const NAMES_REGISTRY = /^--(registry|index-url|extra-index-url|index|default-index|source)\b|^-i$/;

// npm: "react", "react@18", "@types/node@^20". Not a path, a URL, a git spec, an alias or a tarball.
export function npmName(spec) {
  if (!plainName(spec) || /^(file|git|git\+\w+|https?|github|gitlab|bitbucket|link|workspace|npm|jsr):/i.test(spec)) return null;
  if (/\.(tgz|tar\.gz|tar)$/i.test(spec)) return null;
  const m = spec.match(/^(@[a-z0-9][\w.~-]*\/[a-z0-9][\w.~-]*|[a-z0-9][\w.~-]*)(@[^/]*)?$/i);
  return m && !/^npm:/.test(m[2]?.slice(1) ?? '') ? m[1] : null;
}

// PyPI: "requests", "requests[socks]>=2", "Django==5.0". Not a path, a URL or a file.
export function pypiName(spec) {
  if (!plainName(spec) || /[/@]|:\/\//.test(spec) || /\.(whl|zip|tar\.gz|tgz)$/i.test(spec)) return null;
  const m = spec.match(/^([A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?)(\[[^\]]*\])?\s*([<>=!~;].*)?$/);
  // PEP 503: the name the index answers to.
  return m ? m[1].toLowerCase().replace(/[-_.]+/g, '-') : null;
}

// The positional words after the subcommand, value flags and their values left out.
// null when the command names its own registry.
function positionals(args, valueFlags) {
  const out = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (NAMES_REGISTRY.test(a)) return null;
    if (a === '--') break;
    if (a.startsWith('-')) { if (!a.includes('=') && valueFlags.has(a)) i++; continue; }
    out.push(a);
  }
  return out;
}

// What one simple command installs or runs from a registry: [{ registry, name }].
export function packagesIn(command) {
  const found = [];
  for (const one of commands(command)) {
    const ws = strip(words(one));
    const p = prog(ws[0]);
    const add = (registry, list, read) => {
      if (!list) return;
      for (const s of list) { const name = read(s); if (name) found.push({ registry, name }); }
    };
    // npm, pnpm, yarn, bun
    const npmSub = { npm: ['install', 'i', 'add', 'in', 'ins', 'isntall'], pnpm: ['add', 'install', 'i'],
      yarn: ['add'], bun: ['add', 'a', 'install', 'i'] }[p];
    if (npmSub) {
      let rest = ws.slice(1);
      if (p === 'yarn' && rest[0] === 'global') rest = rest.slice(1);
      if (npmSub.includes(rest[0])) add('npm', positionals(rest.slice(1), NPM_VALUE), npmName);
      if ((p === 'pnpm' || p === 'yarn') && rest[0] === 'dlx') add('npm', (positionals(rest.slice(1), NPM_VALUE) ?? []).slice(0, 1), npmName);
      continue;
    }
    // npx and bunx run a package, and download it when it is not in the project.
    if (p === 'npx' || p === 'bunx') {
      const rest = ws.slice(1);
      const named = rest.flatMap((a, i) => (a === '-p' || a === '--package' ? [rest[i + 1]] : a.startsWith('--package=') ? [a.slice(10)] : []));
      const list = named.length ? named : (positionals(rest, NPM_VALUE) ?? []).slice(0, 1);
      add('npm', list, npmName);
      continue;
    }
    // pip, python -m pip, uv, poetry, pdm, rye, pipx, uvx
    let pyArgs = null;
    if (/^pip(\d(\.\d+)?)?$/.test(p) && ws[1] === 'install') pyArgs = ws.slice(2);
    else if (/^(python|py)(\d(\.\d+)?)?$/.test(p)) {
      const m = ws.indexOf('-m');
      if (m > 0 && ws[m + 1] === 'pip' && ws[m + 2] === 'install') pyArgs = ws.slice(m + 3);
    } else if (p === 'uv') {
      if (ws[1] === 'add') pyArgs = ws.slice(2);
      else if (ws[1] === 'pip' && ws[2] === 'install') pyArgs = ws.slice(3);
      else if (ws[1] === 'tool' && ws[2] === 'install') pyArgs = ws.slice(3);
    } else if (['poetry', 'pdm', 'rye'].includes(p) && ws[1] === 'add') pyArgs = ws.slice(2);
    else if (p === 'pipx' && ws[1] === 'install') pyArgs = ws.slice(2);
    else if (p === 'uvx' || (p === 'pipx' && ws[1] === 'run')) {
      add('pypi', (positionals(ws.slice(p === 'uvx' ? 1 : 2), PY_VALUE) ?? []).slice(0, 1), pypiName);
      continue;
    }
    // "name @ git+https://..." installs from a URL, which PyPI cannot answer for.
    if (pyArgs && !pyArgs.some((a) => a.startsWith('@'))) add('pypi', positionals(pyArgs, PY_VALUE), pypiName);
  }
  const seen = new Set();
  return found.filter((f) => !seen.has(`${f.registry}:${f.name}`) && seen.add(`${f.registry}:${f.name}`));
}

// A registry the user set up for themselves: the public one cannot answer for it.
function ownRegistry(root, registry, name) {
  if (registry === 'npm') {
    if (process.env.npm_config_registry || process.env.NPM_CONFIG_REGISTRY) return true;
    const scope = name.startsWith('@') ? name.split('/')[0] : null;
    for (const f of [join(root, '.npmrc'), join(homedir(), '.npmrc')]) {
      try {
        const text = readFileSync(f, 'utf8');
        if (/^\s*registry\s*=/m.test(text)) return true;
        if (scope && new RegExp(`^\\s*${scope.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}:registry\\s*=`, 'm').test(text)) return true;
      } catch { /* no such file */ }
    }
    return false;
  }
  if (process.env.PIP_INDEX_URL || process.env.UV_INDEX_URL || process.env.UV_DEFAULT_INDEX) return true;
  const confs = [join(root, 'pip.conf'), join(root, 'pip.ini'), join(homedir(), '.config', 'pip', 'pip.conf'),
    join(homedir(), '.pip', 'pip.conf'), join(process.env.APPDATA ?? homedir(), 'pip', 'pip.ini')];
  for (const f of confs) {
    try { if (/^\s*index-url\s*=/m.test(readFileSync(f, 'utf8'))) return true; } catch { /* no such file */ }
  }
  try { if (/\[\[tool\.uv\.index\]\]|\[\[tool\.poetry\.source\]\]|\[\[tool\.pdm\.source\]\]/.test(readFileSync(join(root, 'pyproject.toml'), 'utf8'))) return true; } catch { /* none */ }
  return false;
}

// true: the registry has it. false: the registry says it does not. null: no answer.
export async function lookup(registry, name) {
  const url = registry === 'npm'
    ? `https://registry.npmjs.org/${name.replace('/', '%2f')}`
    : `https://pypi.org/pypi/${encodeURIComponent(name)}/json`;
  try {
    const r = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(3_000) });
    if (r.status === 404) return false;
    return r.ok ? true : null;
  } catch {
    return null;
  }
}

// The names no registry knows, as "name (npm)".
export async function missingPackages(command, { root = process.cwd(), find = lookup } = {}) {
  // Already in the project, or a command it has: npx runs it from there, without a download.
  const local = (name) => existsSync(join(root, 'node_modules', ...name.split('/'))) ||
    existsSync(join(root, 'node_modules', '.bin', name.split('/').pop()));
  const asked = packagesIn(command).filter((p) => !(p.registry === 'npm' && local(p.name)) && !ownRegistry(root, p.registry, p.name)).slice(0, 12);
  const answers = await Promise.all(asked.map((p) => find(p.registry, p.name)));
  return asked.filter((_, i) => answers[i] === false).map((p) => `${p.name} (${p.registry === 'npm' ? 'npm' : 'PyPI'})`);
}

// --- download and run ---------------------------------------------------------

const GET = String.raw`(?:\b(?:curl|wget|iwr|irm|invoke-webrequest|invoke-restmethod)\b|\.download(?:string|data|file)\s*\()`;
const SHELL = String.raw`(?:sh|bash|zsh|dash|ksh|fish)`;
const INTERP = String.raw`(?:sh|bash|zsh|dash|ksh|fish|python[\d.]*|py|node|perl|ruby|php|pwsh|powershell|iex|invoke-expression)`;
// Flags after which an interpreter runs what it was given, not what came down the pipe.
const NOT_STDIN = /^(-c|-e|-m|-p|--eval|--print|-command|-file|-f|-encodedcommand|-ec)$/i;

// What the command does that downloads and runs code in one step, or null.
export function fetchesAndRuns(command) {
  const cmd = String(command ?? '');
  // A download piped, through any number of stages, into an interpreter reading the pipe.
  const pipe = new RegExp(String.raw`${GET}[^;&\n]*?\|\s*(?:sudo\s+(?:-\S+\s+)*)?(?:env\s+(?:\S+=\S+\s+)*)?(?:[\w/\\.:-]*[\\/])?(${INTERP})(?:\.exe)?(?=$|[\s|;&)"'])([^|;&\n)"']*)`, 'gi');
  for (const m of cmd.matchAll(pipe)) {
    const prog = m[1].toLowerCase();
    if (prog === 'iex' || prog === 'invoke-expression') return 'a download piped into Invoke-Expression';
    const args = m[2].trim().split(/\s+/).filter(Boolean);
    const before = args.indexOf('--') === -1 ? args : args.slice(0, args.indexOf('--'));
    // `bash script.sh` or `python -m json.tool` reads a file or a flag's code, not the pipe.
    if (before.some((a) => NOT_STDIN.test(a)) || before.some((a) => !a.startsWith('-'))) continue;
    return `a download piped into ${prog}`;
  }
  if (new RegExp(String.raw`(?:\b${SHELL}|\bsource|(?:^|[\s;&|])\.)\s+<\(\s*${GET}`, 'i').test(cmd)) return 'a download run through <( )';
  if (new RegExp(String.raw`(?:\beval|\b${INTERP}\s+-[ce])\s+["']?(?:\$\(|\x60)\s*${GET}`, 'i').test(cmd)) return 'a download run from $( )';
  if (new RegExp(String.raw`\b(?:iex|invoke-expression)\b[\s(]*(?:\$\(\s*)?\(*\s*(?:${GET}|new-object\b[^)]*webclient)`, 'i').test(cmd)) return 'a download run by Invoke-Expression';
  if (new RegExp(String.raw`\[scriptblock\]::create\(\s*\(*\s*(?:${GET}|new-object\b[^)]*webclient)`, 'i').test(cmd)) return 'a download run as a script block';
  return null;
}

// --- messages -----------------------------------------------------------------

export const missingMessage = (names) => 'Mellu.mate stopped this install. These packages do not exist:\n\n' +
  names.map((n) => `- ${n}`).join('\n') + '\n\n' +
  'A name that does not exist is a typo or a guess, and a guessed name is a known way in: ' +
  'people register the names AI tools make up and put harmful code inside. Do not try other ' +
  'spellings until one installs. Find the real name in the library\'s own documentation or the ' +
  'registry\'s search, and tell the user in plain words which package you will install. If it ' +
  'is a private package from the user\'s own registry, run the command again with that ' +
  'registry named (--registry for npm, --index-url for pip).';

export const fetchRunMessage = (what) => `Mellu.mate held this command: ${what}. It downloads code ` +
  'from the internet and runs it in the same step, so nobody sees what ran. If the address is ' +
  'wrong, was taken over, or the script changed since anyone looked, it runs with full access ' +
  'to this computer.\n\nDo it in two steps instead. Save the script to a file first (for ' +
  'example `curl -fsSL <address> -o install.sh`, or `Invoke-WebRequest <address> -OutFile ' +
  'install.ps1`), read it, and tell the user in plain words where it comes from and what it ' +
  'would change. Run the saved file only after the user says yes. If an official install page ' +
  'gives the one-line command, say so, and still use the two steps.';

if (process.argv[1]?.endsWith('fetch-check.mjs')) {
  let payload = {};
  try { payload = JSON.parse(readFileSync(0, 'utf8')); } catch { process.exit(0); }
  const cmd = String(payload.tool_input?.command ?? '');
  // Most commands are neither: leave before any work.
  if (!/install|\badd\b|dlx|npx|bunx|uvx|pipx|curl|wget|iwr|irm|invoke-|download|iex|eval|scriptblock/i.test(cmd)) process.exit(0);
  const root = process.env.CLAUDE_PROJECT_DIR || payload.cwd || process.cwd();
  const userText = () => (payload.transcript_path ? readTurn(payload.transcript_path)?.text : '');
  const what = fetchesAndRuns(cmd);
  if (what) {
    process.stderr.write(withLanguage(fetchRunMessage(what), userText()));
    process.exit(2);
  }
  // After a request, the exit code is set and Node ends by itself: process.exit() while the
  // connection is still closing crashed Node on Windows (exit 127, "UV_HANDLE_CLOSING").
  const missing = await missingPackages(cmd, { root });
  if (missing.length) process.stderr.write(withLanguage(missingMessage(missing), userText()));
  process.exitCode = missing.length ? 2 : 0;
}
