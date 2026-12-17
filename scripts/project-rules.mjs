#!/usr/bin/env node
// Brings the rules setup copied into a project up to date, when the user says yes.
//
//   node project-rules.mjs --check [folder]    what is new, as JSON. Changes nothing
//   node project-rules.mjs --apply [folder]    update the copies nobody edited, then --check
//   node project-rules.mjs --later [folder]    not now: quiet until the rules change again
//   node project-rules.mjs --record "<news>"   for contributors, after a change in rules/
//
// kickoff copies rules/*.md into .claude/rules/ and the blocked commands into
// .claude/settings.json, once. Updating the plugin never reached those copies: on 2026-12-17
// six projects out of six ran old ones, and one still told Claude to use /easyclaude
// commands that no longer exist.
//
// A copy is replaced only when it is, word for word, a version Mellu.mate once shipped:
// rules/history.json has every one. Anything else is the user's own wording, and is only ever
// reported. Blocked commands are added and never removed. A file that is missing stays
// missing: someone deleted it.
//
// What is kept per person, outside every project (beside trusted-checks.json), is which
// version each copy was last seen at, and the answer "not now". The version is what tells an
// edit to today's rules from an edit to old ones.
//
// No dependencies: node: builtins only, same rule as validate.mjs.
import { readFileSync, writeFileSync, realpathSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { folderKey, trustFile, writeRecord } from './trust.mjs';

const RULES = join(dirname(fileURLToPath(import.meta.url)), '..', 'rules');
export const RULE_FILES = ['workflow.md', 'code-standards.md'];
export const BLOCKED = 'permissions.json';
const SETTINGS = '.claude/settings.json';

const sha = (s) => createHash('sha256').update(s).digest('hex');
// A checkout on Windows, or an editor, changes the line endings and not the words.
const plain = (s) => s.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim();
// What reaches Claude: comments are stripped before a rule is sent.
const said = (s) => plain(s).replace(/<!--[\s\S]*?-->/g, '').split('\n').map((l) => l.trim()).filter(Boolean);
export const versionOf = (text) => sha(plain(text));
const listVersion = (deny) => sha(JSON.stringify(deny));

const readHistory = (rules) => JSON.parse(readFileSync(join(rules, 'history.json'), 'utf8'));
const idOf = (entry) => entry.sha256 ?? listVersion(entry.deny);

// A file of the project's, or null: missing, unreadable, or a link that leads out of it.
function own(root, rel) {
  try {
    const real = realpathSync.native(join(root, rel));
    if (!real.startsWith(realpathSync.native(root) + sep)) return null;
    return readFileSync(real, 'utf8');
  } catch { return null; }
}

// --- what is remembered per person ------------------------------------------------------
const recordFile = () => join(dirname(trustFile()), 'project-rules.json');
function readRecord() {
  try {
    const r = JSON.parse(readFileSync(recordFile(), 'utf8'));
    if (r && typeof r.projects === 'object' && r.projects !== null) return r;
  } catch { /* none yet */ }
  return { projects: {} };
}
function remember(root, change) {
  const record = readRecord();
  if (change.seen && !Object.keys(change.seen).length) return; // no copy of ours here
  const key = folderKey(root);
  const before = JSON.stringify(record.projects[key] ?? {});
  const next = { ...record.projects[key], ...change };
  if (JSON.stringify(next) === before) return;
  record.projects[key] = next;
  // A record that cannot be written costs a repeated line, never the session.
  try { writeRecord(recordFile(), record); } catch { /* as above */ }
}

// --- what is new ------------------------------------------------------------------------
// { offer, target, news, replace, add, edited }
//   offer    whether there is something to ask the user about, not counting "not now"
//   news     what the newer versions change, in plain words, newest first
//   replace  copies nobody edited, with a newer version out
//   add      blocked commands the project does not have yet
//   edited   files the user changed, so Claude has to compare them with the new version
export function checkRules(root, { rules = RULES } = {}) {
  const history = readHistory(rules);
  const mine = readRecord().projects[folderKey(root)] ?? {};
  const seen = { ...mine.seen };
  const out = { offer: false, target: sha(Object.values(history).map((h) => idOf(h.at(-1))).join()).slice(0, 16), news: [], replace: [], add: [], edited: [] };

  // The versions after the one this copy is at. Null when that is not known.
  const newerThan = (name, id) => {
    const at = history[name].findLastIndex((h) => idOf(h) === id);
    return at < 0 ? null : history[name].slice(at + 1);
  };
  const news = [];
  const note = (newer) => {
    const told = newer.filter((h) => h.news);
    news.push(...told);
    return told.length > 0;
  };

  for (const name of RULE_FILES) {
    const rel = `.claude/rules/${name}`;
    const text = own(root, rel);
    if (text === null) continue;
    const id = versionOf(text);
    const newer = newerThan(name, id);
    if (newer) {
      seen[name] = id;
      // A version that changed only a comment has no news, and is not worth a question. It
      // still goes along when another file has some.
      if (newer.length) { out.replace.push(rel); if (note(newer)) out.offer = true; }
      continue;
    }
    const since = newerThan(name, seen[name]);
    if (since ? note(since) : !said(readFileSync(join(rules, name), 'utf8')).every((l) => said(text).includes(l))) {
      out.edited.push(rel);
      out.offer = true;
    }
  }

  const settings = own(root, SETTINGS);
  let deny = null;
  try { deny = JSON.parse(plain(settings ?? 'null'))?.permissions?.deny; } catch { /* not JSON: not ours to fix */ }
  // No command of ours in it: setup's list never went in, so there is no copy to update.
  if (Array.isArray(deny) && deny.some((d) => history[BLOCKED].some((h) => h.deny.includes(d)))) {
    const has = new Set(deny);
    const whole = history[BLOCKED].findLast((h) => h.deny.every((d) => has.has(d)));
    if (whole) seen[BLOCKED] = idOf(whole);
    const newer = newerThan(BLOCKED, seen[BLOCKED]);
    const latest = history[BLOCKED].at(-1).deny;
    if (newer) {
      // Only what came after the version they had: one they removed themselves stays removed.
      const had = new Set(history[BLOCKED].find((h) => idOf(h) === seen[BLOCKED]).deny);
      out.add = latest.filter((d) => !has.has(d) && !had.has(d));
      if (out.add.length) { note(newer); out.offer = true; }
    } else if (latest.some((d) => !has.has(d))) {
      out.edited.push(SETTINGS);
      out.offer = true;
    }
  }
  out.news = news.sort((a, b) => b.date.localeCompare(a.date)).map((h) => h.news);
  if (!out.offer) out.replace = [];
  remember(root, { seen });
  return { ...out, later: mine.later === out.target, noted: mine.noted === out.target };
}

// --- the update -------------------------------------------------------------------------
export function applyRules(root, { rules = RULES } = {}) {
  const found = checkRules(root, { rules });
  const eol = (before, text) => (before.includes('\r\n') ? text.replace(/\r?\n/g, '\r\n') : text);
  for (const rel of found.replace) {
    const fresh = readFileSync(join(rules, rel.split('/').pop()), 'utf8').replace(/\r\n/g, '\n');
    writeFileSync(join(root, rel), eol(own(root, rel), fresh));
  }
  if (found.add.length) {
    const before = own(root, SETTINGS);
    const json = JSON.parse(plain(before));
    json.permissions.deny.push(...found.add);
    const indent = before.match(/\n([ \t]+)"/)?.[1] ?? 2;
    writeFileSync(join(root, SETTINGS), eol(before, JSON.stringify(json, null, indent) + (/\n$/.test(before) ? '\n' : '')));
  }
  return { updated: [...found.replace, ...(found.add.length ? [SETTINGS] : [])], ...checkRules(root, { rules }) };
}

export function answerLater(root, { rules = RULES } = {}) {
  const { target } = checkRules(root, { rules });
  remember(root, { later: target });
  return checkRules(root, { rules });
}

// The line as a session opens: a systemMessage, which the user sees and Claude does not, so
// it costs no tokens. Once for each set of rules; the control panel keeps the offer after that.
export function rulesNotice(payload, root, { rules = RULES } = {}) {
  if ((payload.source ?? 'startup') !== 'startup') return null;
  try {
    const found = checkRules(root, { rules });
    if (!found.offer || found.later || found.noted) return null;
    remember(root, { noted: found.target });
    return 'Mellu.mate has better rules for this project than the ones it was set up with. To see ' +
      "what's new and update them, type /mellu-panels or /mellu:start. Nothing changes until you say so.";
  } catch { return null; }
}

// --- for contributors --------------------------------------------------------------------
const entryNow = (rules, name) => {
  const text = readFileSync(join(rules, name), 'utf8');
  return name === BLOCKED ? { deny: JSON.parse(text).deny } : { sha256: versionOf(text) };
};
// The files whose newest version history.json does not have.
export function staleHistory({ rules = RULES } = {}) {
  const history = readHistory(rules);
  return [...RULE_FILES, BLOCKED].filter((name) => idOf(history[name].at(-1)) !== idOf(entryNow(rules, name)));
}

// Adds the rules as they are now to history.json. validate.mjs fails until it has been run.
export function recordRules(news, { rules = RULES, today = new Date().toISOString().slice(0, 10) } = {}) {
  const history = readHistory(rules);
  const added = staleHistory({ rules });
  for (const name of added) history[name].push({ date: today, news: news || null, ...entryNow(rules, name) });
  if (added.length) writeFileSync(join(rules, 'history.json'), JSON.stringify(history, null, 2) + '\n');
  return added;
}

if (process.argv[1]?.endsWith('project-rules.mjs')) {
  const [flag, arg] = process.argv.slice(2);
  const root = resolve(arg ?? process.env.CLAUDE_PROJECT_DIR ?? process.cwd());
  const act = { '--check': checkRules, '--apply': applyRules, '--later': answerLater }[flag];
  if (act) console.log(JSON.stringify(act(root), null, 2));
  else if (flag === '--record' && arg !== undefined) {
    const added = recordRules(arg);
    console.log(added.length ? `Recorded: ${added.join(', ')}` : 'Nothing to record: the rules are as history.json has them.');
  } else {
    console.error('Usage: node project-rules.mjs --check | --apply | --later [folder], or --record "<what is new, in plain words>" ("" for a change nobody will notice)');
    process.exit(1);
  }
}
