// Sets an existing project up for Mellu.mate by itself, with the first change Claude makes in it.
//
// Until 2.0 the opener offered it in every session, and the control panel showed a box for it.
// A user of many months had the box in front of them the whole time, and asked for it to just
// happen (2026-12-17). A new, empty folder still starts with kickoff's questions: what to
// build cannot be looked up.
//
// With the first change, and not as a project is opened: opening someone's repository to read
// it must not leave files in it.
//
// Deciding and writing is all done here, so it is the same every time and costs no tokens.
// Nothing that exists is overwritten: a missing file is written, blocked commands and ignored
// files are added to the lists there. What needs judgement - which commands check this
// project - is left to Claude, in the text this returns. Claude does not approve those
// commands either: the person does, once, when the gate first wants to run them (trust.mjs).
//
// Off for a project with { "autoSetup": false } in .claude/easyclaude.json.
//
// Called by steps-check.mjs, the hook on edits. No dependencies: node: builtins only.
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scan, report } from './adopt-scan.mjs';
import { findApps, report as appsReport } from './find-apps.mjs';
import { locations, LOCATIONS_FILE } from './locations.mjs';

const PLUGIN = join(dirname(fileURLToPath(import.meta.url)), '..');
// template/docs/STATE.md ships with this line; see session-start.mjs.
export const NOT_KICKED_OFF = '<!-- easyclaude:not-kicked-off -->';

// Files a project has before anyone writes code: what a fork of template/ carries, plus what
// every repo has. Dotfiles never count. Anything else is code.
const NOT_CODE = new Set(['docs', 'design', 'CLAUDE.md', 'AGENTS.md', 'README.md', 'README', 'LICENSE', 'LICENSE.md']);
export function hasCode(root) {
  try { return readdirSync(root).some((e) => !e.startsWith('.') && !NOT_CODE.has(e)); } catch { return false; }
}

// What makes a folder a project and not just a folder of files: kickoff's own list, and git.
const MARKERS = [
  /^\.git$/, /^package\.json$/, /^next\.config\./, /^vite\.config\./, /^index\.html$/, /^pyproject\.toml$/, /^requirements\.txt$/, /^go\.mod$/,
  /^Cargo\.toml$/, /^build\.gradle/, /^pom\.xml$/, /\.csproj$/, /^Package\.swift$/, /^pubspec\.yaml$/, /^Gemfile$/, /^composer\.json$/,
  /^CMakeLists\.txt$/, /\.sln$/, /^ProjectSettings$/, /^project\.godot$/,
];
function isProject(root) {
  const at = resolve(root);
  const home = resolve(homedir());
  // The home folder, what holds it, and Desktop, Documents and the like inside it: somewhere
  // people keep projects, and not one, whatever lies around in them.
  if (at === home || home.startsWith(at.endsWith(sep) ? at : at + sep)) return false;
  if (dirname(at) === home && /^(desktop|documents|downloads|onedrive)$/i.test(at.slice(home.length + 1))) return false;
  try { return readdirSync(at).some((e) => MARKERS.some((m) => m.test(e))); } catch { return false; }
}

const read = (root, rel) => { try { return readFileSync(join(root, rel), 'utf8'); } catch { return null; } };
const parse = (text) => { try { return JSON.parse(text.replace(/^﻿/, '')); } catch { return undefined; } };

// `edited`: the file that was just changed. A plan for a feature writes docs/STATE.md before
// anything else, and that file alone must not pass for a finished setup.
export function needsSetup(root, edited = null) {
  if (!hasCode(root) || !isProject(root)) return false;
  if (parse(read(root, LOCATIONS_FILE) ?? 'null')?.autoSetup === false) return false;
  const path = locations(root).state;
  const state = read(root, path);
  if (state === null || state.includes(NOT_KICKED_OFF)) return true;
  return edited !== null && resolve(root, edited) === resolve(root, path) && !existsSync(join(root, '.claude', 'rules'));
}

// Writes a file that is not there yet, inside the project only: a folder of it may be a link
// that leads somewhere else. Returns whether it did.
function writeNew(root, rel, text, { replace = false } = {}) {
  const file = join(root, rel);
  if (existsSync(file) && !replace) return false;
  let up = dirname(file);
  while (!existsSync(up)) up = dirname(up);
  const top = realpathSync.native(root);
  const real = realpathSync.native(up);
  if (real !== top && !real.startsWith(top + sep)) return false;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
  return true;
}

// The empty plan, from the copy in template/, so its notes cannot drift from the other three.
const emptyState = () => readFileSync(join(PLUGIN, 'template', 'docs', 'STATE.md'), 'utf8').replace(/\r\n/g, '\n')
  .replace(/^<!-- easyclaude:not-kicked-off -->\n<!--[\s\S]*?-->\n+/, '').replace(/\(nothing in progress[^)]*\)/, '(nothing in progress)');

// Keys, and one person's own choices: never part of a saved version.
const IGNORED = ['.env', '.env.*', '!.env.example', '.claude/autoship.json', '.claude/cheap-session', '.claude/cheap-contract.md', '.claude/settings.local.json'];

// { wrote, text }: the files written or added to, and what Claude is told.
export function setUp(root) {
  const found = scan(root);
  const apps = findApps(root);
  const wrote = [];
  const did = (rel, yes) => { if (yes) wrote.push(rel); };

  // Where this project's notes go, before any of them is written.
  if (found.config) {
    const own = parse(read(root, LOCATIONS_FILE) ?? 'null');
    if (own !== undefined) did(LOCATIONS_FILE, writeNew(root, LOCATIONS_FILE, JSON.stringify({ ...own, files: { ...found.config.files, ...own?.files } }, null, 2) + '\n', { replace: true }));
  }
  const statePath = locations(root).state;
  did(statePath, writeNew(root, statePath, emptyState(), { replace: read(root, statePath)?.includes(NOT_KICKED_OFF) }));

  for (const name of ['workflow.md', 'code-standards.md']) {
    did(`.claude/rules/${name}`, writeNew(root, `.claude/rules/${name}`, readFileSync(join(PLUGIN, 'rules', name), 'utf8')));
  }

  const blocked = JSON.parse(readFileSync(join(PLUGIN, 'rules', 'permissions.json'), 'utf8')).deny;
  const before = read(root, '.claude/settings.json');
  const settings = parse(before ?? '{}');
  // One that is not valid JSON is the user's to fix, and is left as it is.
  if (settings && typeof settings === 'object' && !Array.isArray(settings)) {
    const deny = Array.isArray(settings.permissions?.deny) ? settings.permissions.deny : [];
    const more = blocked.filter((d) => !deny.includes(d));
    if (more.length) {
      const next = { ...settings, permissions: { ...settings.permissions, deny: [...deny, ...more] } };
      did('.claude/settings.json', writeNew(root, '.claude/settings.json', JSON.stringify(next, null, before?.match(/\n([ \t]+)"/)?.[1] ?? 2) + '\n', { replace: true }));
    }
  }

  const ignore = read(root, '.gitignore');
  if (ignore !== null || existsSync(join(root, '.git'))) {
    const there = new Set((ignore ?? '').split(/\r?\n/).map((l) => l.trim()));
    const more = IGNORED.filter((l) => !there.has(l));
    if (more.length) {
      const eol = ignore?.includes('\r\n') ? '\r\n' : '\n';
      const start = ignore === null ? '' : `${ignore.replace(/\s*$/, '')}${eol}${eol}`;
      did('.gitignore', writeNew(root, '.gitignore', `${start}${['# Keys, and one person\'s own Mellu.mate settings', ...more].join(eol)}${eol}`, { replace: true }));
    }
  }

  return { wrote, text: told({ root, found, apps, wrote, statePath }) };
}

function told({ root, found, apps, wrote, statePath }) {
  const steps = [
    existsSync(join(root, '.claude', 'verify.json')) ? null
      : 'Work out the commands that check this project, as step 4 of the `kickoff` skill says ' +
        `(${join(PLUGIN, 'skills', 'kickoff', 'SKILL.md').replaceAll('\\', '/')}): run each once, and write the ones that pass to ` +
        '.claude/verify.json. Do not approve them with --trust: the user is asked once, the first time they would run. If nothing can be checked, write no file.',
    found.claudeMd || found.agentsMd ? null
      : 'Write AGENTS.md, five lines at most, in English: a title, what this is and who it is for, the language the user writes in, and the stack and how to run it.',
    `Put what you did for this request in ${statePath}, in the user's words.`,
    'Tell the user in one plain sentence that this project now remembers itself between sessions. Do not ask whether to set it up, and do not list files.',
  ].filter(Boolean);
  const notes = [found.config || found.notes.length || found.claudeMd || found.agentsMd ? report(found) : null, apps.apps.length ? appsReport(apps) : null].filter(Boolean);
  return 'Mellu.mate: this is the first change in a project it had not set up, so it just did, by itself. ' +
    `It wrote or added to: ${wrote.join(', ') || 'nothing'}. Nothing was overwritten.\n\n` +
    "Finish the user's request first. Then, in the same turn:\n" + steps.map((s, i) => `${i + 1}. ${s}`).join('\n') +
    (notes.length ? `\n\nWhat this project already has. The files above are written; follow the rest:\n\n${notes.join('\n\n')}` : '');
}

// The hook's part: null when there is nothing to do, and never an error: a setup that failed
// must not get in the way of the edit that set it off. `log`: the end of the conversation's
// file. While kickoff runs, it is doing this itself, with the user.
export function autoSetup(root, { edited = null, log = '' } = {}) {
  try {
    if (!needsSetup(root, edited)) return null;
    if (/"skill"\s*:\s*"(?:mellu:)?kickoff"|\/mellu:(?:start|kickoff)<\/command-name>/.test(log)) return null;
    return setUp(root).text;
  } catch { return null; }
}
