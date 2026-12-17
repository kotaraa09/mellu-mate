// Have the tools we recommend changed into something we did not recommend?
//
//   node scripts/catalogue-check.mjs           compare each one with what was written down
//   node scripts/catalogue-check.mjs --write   write down what they are now, after reading them
//
// reference/skills-catalogue.md tells people who cannot read code what a tool does to their
// computer. "Prose only: no scripts, no hooks" was true of hallmark when it was written, and
// false some weeks later (found by hand, 2026-12-16). This looks for the changes that make such a
// sentence false, and only those: code or hooks where there were none, another licence, a
// repository that moved, closed or disappeared, many more skills than before. New commits alone
// are not news.
//
// .github/workflows/catalogue.yml runs it every week; a change fails it, and GitHub then writes
// to the owner. Maintainers only: nothing of this runs on a user's computer.
//
// No dependencies: node: builtins only, same rule as validate.mjs.
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CATALOGUE = join(ROOT, 'reference', 'skills-catalogue.md');
export const FACTS = join(ROOT, 'reference', 'catalogue-facts.json');

/** Every repository the catalogue sends someone to, in the order it names them. */
export function repositories(text) {
  const found = new Map();
  for (const m of text.matchAll(/(?:^### |github\.com\/|marketplace add |skills(?:@latest)? add |--marketplace )([A-Za-z0-9][\w.-]*\/[A-Za-z0-9][\w.-]*)/gm)) {
    const name = m[1].replace(/\.git$/, '').replace(/[.,]$/, '');
    if (!found.has(name.toLowerCase())) found.set(name.toLowerCase(), name);
  }
  return [...found.values()];
}

const SCRIPT = /\.(?:[cm]?js|ts|py|sh|bash|ps1|rb|bat|cmd|exe)$/i;

/** What matters about one repository, from GitHub's record of it and the list of its files. */
export function factsFrom(repo, tree) {
  const paths = tree.tree.map((t) => t.path);
  const skills = paths.filter((p) => /(?:^|\/)SKILL\.md$/.test(p) && !/(?:^|\/)(?:tests?|fixtures|examples?|node_modules|evals?)\//.test(p));
  // Code beside a SKILL.md is what a skill tells Claude to run. A repository's own build
  // scripts never reach the user.
  const homes = new Set(skills.map((p) => p.slice(0, -'SKILL.md'.length)));
  const inSkill = (p) => [...homes].some((h) => h !== '' && p.startsWith(h)) || (homes.has('') && /^(?:scripts|bin|hooks)\//.test(p));
  return {
    license: repo.license?.spdx_id ?? null,
    skills: skills.length,
    code: paths.some((p) => SCRIPT.test(p) && inSkill(p) && !/\.(?:test|spec)\.|(?:^|\/)tests?\//.test(p)),
    hooks: paths.some((p) => /(?:^|\/)hooks\.json$/.test(p)),
    servers: paths.some((p) => /(?:^|\/)\.mcp\.json$/.test(p)),
    ...(tree.truncated ? { partial: true } : {}),
  };
}

/** What changed, in plain words, for the person who has to reread the entry. */
export function changes(was, now) {
  const out = [];
  if (was.license !== now.license) out.push(`its licence was ${was.license ?? 'none'} and is now ${now.license ?? 'none'}`);
  if (!was.code && now.code) out.push('its skills now come with scripts that run');
  if (!was.hooks && now.hooks) out.push('it now has hooks, which run by themselves');
  if (!was.servers && now.servers) out.push('it now starts a server of its own (.mcp.json)');
  const [a, b] = [was.skills, now.skills];
  if (Math.abs(a - b) >= 3 && Math.max(a, b) >= 1.5 * Math.min(a, b)) out.push(`it had ${a} skills and has ${b}, so its cost per turn is different`);
  return out;
}

/** Repositories with hooks or a server whose entry does not say so. Needs no internet. */
export function unsaid(text, facts) {
  // Past this heading nothing is recommended, so nobody is led to install it.
  const entries = text.split(/^## Considered and not recommended/m)[0].split(/^(?=#{2,3} )/m);
  return Object.entries(facts).filter(([name, f]) => {
    const mine = entries.filter((e) => e.toLowerCase().includes(name.toLowerCase())).join('\n');
    return mine !== '' && ((f.hooks && !/\bhooks?\b/i.test(mine)) || (f.servers && !/\bservers?\b/i.test(mine)));
  }).map(([name]) => name);
}

async function ask(path) {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (!token) {
    // On a maintainer's computer, `gh` is signed in and has a far higher limit.
    const r = spawnSync('gh', ['api', path], { encoding: 'utf8', maxBuffer: 128 * 1024 * 1024, windowsHide: true });
    if (!r.error) {
      if (r.status === 0) return JSON.parse(r.stdout);
      if (/HTTP 404/.test(r.stderr)) return null;
      throw new Error(r.stderr.trim().slice(0, 200));
    }
  }
  const r = await fetch(`https://api.github.com/${path}`, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'catalogue-check', ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`GitHub answered ${r.status}`);
  return r.json();
}

async function main() {
  const write = process.argv.includes('--write');
  const text = readFileSync(CATALOGUE, 'utf8');
  const names = repositories(text);
  let known = {};
  try { known = JSON.parse(readFileSync(FACTS, 'utf8')).repositories; } catch { /* none yet */ }
  const now = {};
  const news = [];
  const unasked = [];
  for (const name of names) {
    try {
      const repo = await ask(`repos/${name}`);
      if (!repo) { news.push([name, ['it is gone, or private']]); continue; }
      const tree = await ask(`repos/${repo.full_name}/git/trees/${encodeURIComponent(repo.default_branch)}?recursive=1`);
      if (!tree) { unasked.push(`${name}: its files could not be listed`); continue; }
      now[name] = factsFrom(repo, tree);
      const said = [
        ...(repo.archived ? ['it is archived: no more fixes'] : []),
        ...(repo.full_name.toLowerCase() !== name.toLowerCase() ? [`it moved to ${repo.full_name}`] : []),
        ...(known[name] ? changes(known[name], now[name]) : write ? [] : ['it is new in the catalogue: read it, then run this with --write']),
      ];
      if (said.length) news.push([name, said]);
    } catch (e) { unasked.push(`${name}: ${e.message}`); }
  }
  for (const u of unasked) console.log(`  not checked  ${u}`);
  if (write) {
    const kept = Object.fromEntries(names.filter((n) => now[n] ?? known[n]).map((n) => [n, now[n] ?? known[n]]));
    writeFileSync(FACTS, `${JSON.stringify({ _about: 'What each repository in skills-catalogue.md was when its entry was last read. Written by scripts/catalogue-check.mjs --write; the weekly check compares with it.', checked: new Date().toISOString().slice(0, 10), repositories: kept }, null, 2)}\n`);
    for (const [n, f] of Object.entries(kept)) console.log(`  ${n}: ${f.skills} skills, ${f.license ?? 'no licence'}${f.code ? ', scripts' : ''}${f.hooks ? ', hooks' : ''}${f.servers ? ', server' : ''}${f.partial ? ' (too large to list in full)' : ''}`);
  }
  const silent = unsaid(text, write ? now : known);
  if (silent.length) console.log(`\nThese have hooks or a server, and their entry does not say so: ${silent.join(', ')}`);
  if (news.length) {
    console.log(`\n${news.length} of the ${names.length} tools we recommend changed. Read each one, correct its entry in reference/skills-catalogue.md, then run this with --write:`);
    for (const [n, said] of news) console.log(`- ${n}: ${said.join('; ')}`);
    return write ? 0 : 1;
  }
  if (silent.length) return 1;
  if (write) { console.log(`\nWritten to reference/catalogue-facts.json: ${Object.keys(now).length} of ${names.length}.`); return 0; }
  // Half of them unanswered is a broken check, not a quiet week.
  if (unasked.length > names.length / 2) { console.log('\nMost could not be checked.'); return 2; }
  console.log(`\nOK - ${names.length - unasked.length} of ${names.length} tools are as they were when their entries were read.`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main();
