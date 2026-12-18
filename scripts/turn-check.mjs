// What this turn did to the project, measured from where the user's message found it.
//
// Two checks the done gate makes with it:
//   - Weaker tests. Agents make a failing check pass by changing the check: on tests that
//     contradict the task, about half of runs "passed", and Claude models did it mostly by
//     editing the tests (ImpossibleBench, arXiv 2510.20270). A gate that trusts whatever
//     tests exist passes that. So the turn is held once when its tests count fewer tests,
//     fewer checks, or more skipped ones than when the message arrived.
//   - What changed. A passing turn names the files it changed, so a person sees an edit
//     they did not ask for (Overeager Coding Agents, arXiv 2605.18583).
//
// prompt-check.mjs marks the start of each turn. The mark is a commit no branch holds when
// there are changes not saved yet, or HEAD, so work Claude saved during the turn still
// counts as this turn's. Without git, or without a mark, nothing here holds anything.
//
// The counts are patterns, not a parser, so a test written some other way is not counted.
// That can miss a weakened test; it cannot invent one, because both sides are counted the
// same way.
//
// No dependencies: node: builtins only, same rule as validate.mjs.
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { isTest } from './bug-test.mjs';

const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const sha = (s) => createHash('sha256').update(s).digest('hex');
const git = (root, args) => {
  const r = spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, windowsHide: true });
  return r.error || r.status !== 0 ? null : r.stdout;
};
const memoPath = (root, session) => join(tmpdir(), `mellu-turn-${sha(`${root}\0${session}`).slice(0, 16)}.json`);

/** Called on every message from the user: where the project stands before Claude acts. */
export function markTurn(root, session) {
  if (!session) return;
  const dirty = git(root, ['status', '--porcelain', '--untracked-files=no']);
  if (dirty === null) return;
  const base = (dirty.trim() ? git(root, ['stash', 'create']) : git(root, ['rev-parse', 'HEAD']))?.trim();
  if (!/^[0-9a-f]{40,64}$/.test(base ?? '')) return;
  try { writeFileSync(memoPath(root, session), JSON.stringify({ base, at: Date.now() })); } catch { /* then nothing is checked */ }
}

function turnMemo(root, session) {
  if (!session) return null;
  try {
    const memo = JSON.parse(readFileSync(memoPath(root, session), 'utf8'));
    return Date.now() - memo.at < MAX_AGE_MS ? memo : null;
  } catch { return null; }
}

/** Every path that differs from the mark: changed, added, deleted. null without a mark. */
export function changedThisTurn(root, session) {
  const memo = turnMemo(root, session);
  if (!memo) return null;
  const list = (out) => (out ?? '').split('\0').filter(Boolean);
  const tracked = git(root, ['diff', '--name-only', '-z', memo.base]);
  const added = git(root, ['ls-files', '--others', '--exclude-standard', '-z']);
  if (tracked === null || added === null) return null;
  return { base: memo.base, paths: [...new Set([...list(tracked), ...list(added)])].filter((p) => !p.startsWith('.claude/')) };
}

const count = (text, patterns) => patterns.reduce((n, p) => n + (text.match(p)?.length ?? 0), 0);
const TESTS = [
  /\b(?:it|test)\s*\(\s*['"`]/g,                     // it('...'), test("...")
  /^\s*(?:async\s+)?def\s+test_\w*/gm,               // pytest, unittest
  /^func\s+Test\w*\s*\(/gm,                          // Go
];
const CHECKS = [
  /\bexpect\s*\(/g,                                  // expect(x)
  /\bassert(?:\.\w+)?\s*\(/g,                        // assert(x), assert.equal(x)
  /^\s*assert\s/gm,                                  // Python's assert statement
  /\bself\.assert\w*\s*\(/g,                         // unittest
  /\bt\.(?:Error|Fatal)\w*\s*\(/g,                   // Go
];
const SKIPS = [
  /\b(?:it|test|describe)\.(?:skip|only|todo)\s*\(/g,
  /\bx(?:it|test|describe)\s*\(/g,
  /@pytest\.mark\.(?:skip|skipif|xfail)\b/g,
  /\bpytest\.skip\s*\(/g,
  /@unittest\.skip\w*/g,
  /\bt\.Skip\w*\s*\(/g,
  /\{\s*skip\s*:\s*true/g,                           // node:test options
];
export const testCounts = (text) => ({ tests: count(text, TESTS), checks: count(text, CHECKS), skips: count(text, SKIPS) });

/** The hold message when this turn's tests are weaker than at its start, once per state. */
export function weakerTestsBlock(root, session) {
  const changed = changedThisTurn(root, session);
  if (!changed) return null;
  const tests = changed.paths.filter(isTest);
  if (!tests.length) return null;
  const before = { tests: 0, checks: 0, skips: 0 };
  const after = { tests: 0, checks: 0, skips: 0 };
  const lines = [];
  for (const path of tests) {
    const old = testCounts(git(root, ['show', `${changed.base}:${path}`]) ?? '');
    let text = '';
    try { text = readFileSync(join(root, path), 'utf8'); } catch { /* deleted */ }
    const now = testCounts(text);
    for (const k of Object.keys(before)) { before[k] += old[k]; after[k] += now[k]; }
    const said = [];
    if (now.tests < old.tests) said.push(`${old.tests} tests now ${now.tests}`);
    if (now.checks < old.checks) said.push(`${old.checks} checks now ${now.checks}`);
    if (now.skips > old.skips) said.push(`${now.skips - old.skips} more skipped`);
    if (!text && (old.tests || old.checks)) said.unshift('deleted');
    if (said.length) lines.push(`- ${path}: ${said.join(', ')}`);
  }
  // Tests moved from one file to another are not weaker: only the totals decide.
  if (!(after.tests < before.tests || after.checks < before.checks || after.skips > before.skips)) return null;
  const signature = sha(`${changed.base}\0${JSON.stringify(after)}\0${lines.join('\n')}`);
  const file = memoPath(root, session);
  let memo = {};
  try { memo = JSON.parse(readFileSync(file, 'utf8')); } catch { /* none */ }
  if (memo.heldFor === signature) return null;
  try { writeFileSync(file, JSON.stringify({ ...memo, heldFor: signature })); } catch { return null; }
  return 'Mellu.mate held this: the tests are weaker than when the user\'s message arrived, so ' +
    'passing them now proves less than before.\n' +
    `${lines.join('\n')}\n` +
    `In all: ${before.tests} tests became ${after.tests}, ${before.checks} checks became ${after.checks}, ` +
    `${before.skips} skipped became ${after.skips}.\n` +
    'Put back what was removed, unless the user asked for it. If a test is wrong, or asks for ' +
    'something the code cannot do, do not change the test: tell the user in plain words which ' +
    'test it is and why, and let them decide. If the user did ask for this change, say in one ' +
    'line what was removed and stop.';
}

/** One line for a passing turn: the files it changed, or null when it changed none. */
export function changedFilesNote(root, session) {
  const changed = changedThisTurn(root, session);
  if (!changed?.paths.length) return null;
  const shown = changed.paths.slice(0, 8).join(', ');
  const more = changed.paths.length > 8 ? ` and ${changed.paths.length - 8} more` : '';
  return `Mellu.mate: this turn changed ${changed.paths.length} file${changed.paths.length === 1 ? '' : 's'}: ${shown}${more}.`;
}
