// Does the test added for a bug catch that bug?
//
// The bug line (prompt-check.mjs) asks for a test that fails without the fix. In the prompt
// measurement of 2026-10-11 the one run Mellu.mate lost had such a test, and it passed on the
// broken code too: it paid with an empty code, which never broke. A test like that looks like
// safety and is none, and someone who does not read code cannot tell.
//
// So it is tried. prompt-check.mjs notes what the code was when the bug was reported. When the
// turn ends and the checks pass, the code of that moment is written into a folder of its own,
// the new tests are put beside it, and the project's own test command runs there. Passing means
// the test cannot see the bug, and Claude is told, once.
//
// Only that one answer is used. A failure there may be the test doing its job, or a missing
// package or setting, and it is never called proof. Everything uncertain says nothing: too many
// files, slow tests, a project with no git, or one whose folder is inside a larger repository.
//
// The folder is inside the project, under .claude/, so Node finds the project's own packages by
// looking upwards. Nothing is linked: removing a folder with a link in it can remove what the
// link leads to.
//
// No dependencies: node: builtins only, same rule as validate.mjs.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';

const PLACE = '.claude/mellu-old';
const MAX_FILES = 5000;
const LIMIT_MS = 60_000;
const SLOW_MS = 30_000;
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

const CODE = /\.(?:[cm]?[jt]sx?|vue|svelte|astro|py|rb|go|rs|php|java|kt|swift|cs|dart|ex|exs|lua|gd|c|cc|cpp|h|hpp|html?|css|scss|sql)$/i;
const TEST = /(?:^|\/)(?:tests?|__tests__|specs?)\/|\.(?:test|spec)\.[a-z]+$|_(?:test|spec)\.[a-z]+$|(?:^|\/)test_[^/]+\.py$|(?:^|\/)[^/]+Tests?\.(?:cs|java|kt|swift)$/;
const TEST_STEP = /(?<![a-z])(?:tests?|specs?|jest|vitest|mocha|pytest|phpunit|rspec)(?![a-z])/i;

export const isTest = (path) => TEST.test(path);
/** A contract step that runs tests, by its name or command. */
export const isTestStep = (step) => TEST_STEP.test(`${step.name} ${step.cmd}`);
export const isCode = (path) => CODE.test(path) && !isTest(path);

const git = (root, args, env) => {
  const r = spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, windowsHide: true, ...(env ? { env: { ...process.env, ...env } } : {}) });
  return r.error || r.status !== 0 ? null : r.stdout;
};
const memoPath = (root, session) =>
  join(tmpdir(), `mellu-bug-${createHash('sha256').update(`${root}\0${session}`).digest('hex').slice(0, 16)}.json`);

/** Called when the user's message reports a bug: what the code is now, before any fix. */
export function markBug(root, session) {
  if (!session) return;
  // With changes not committed yet, this makes a commit of them that no branch holds and that
  // touches neither the files nor the index. With none, it prints nothing.
  const dirty = git(root, ['status', '--porcelain', '--untracked-files=no']);
  if (dirty === null) return;
  const base = (dirty.trim() ? git(root, ['stash', 'create']) : git(root, ['rev-parse', 'HEAD']))?.trim();
  if (!/^[0-9a-f]{40,64}$/.test(base ?? '')) return;
  try { writeFileSync(memoPath(root, session), JSON.stringify({ base, at: Date.now() })); } catch { /* then it is not tried */ }
}

/** What changed since: { tests, code }, paths from the project's folder, or null. */
export function changedSince(root, base) {
  const list = (out) => (out ?? '').split('\0').filter(Boolean);
  const tracked = git(root, ['diff', '--name-only', '-z', '--diff-filter=d', base]);
  const added = git(root, ['ls-files', '--others', '--exclude-standard', '-z']);
  if (tracked === null || added === null) return null;
  const all = [...new Set([...list(tracked), ...list(added)])].filter((p) => !p.startsWith(`${PLACE}/`));
  return { tests: all.filter(isTest), code: all.filter(isCode) };
}

/** Runs the tests against the old code. 'passes' is the only answer to act on. */
export function tryOnOldCode(root, base, tests, steps) {
  if ((git(root, ['rev-parse', '--show-prefix']) ?? 'x').trim() !== '') return 'unknown';
  const files = git(root, ['ls-tree', '-r', '--name-only', base]);
  if (files === null || files.split('\n').length > MAX_FILES) return 'unknown';
  const place = join(root, PLACE);
  let dir = null;
  try {
    rmSync(place, { recursive: true, force: true }); // left by a run that was cut short
    mkdirSync(place, { recursive: true });
    writeFileSync(join(place, '.gitignore'), '# Mellu.mate: the code before a fix, to try its test on. Removed by itself.\n*\n');
    dir = mkdtempSync(join(place, 'x'));
    const index = { GIT_INDEX_FILE: join(place, 'index') };
    if (git(root, ['read-tree', base], index) === null) return 'unknown';
    if (git(root, ['checkout-index', '-a', `--prefix=${dir.replaceAll('\\', '/')}/`], index) === null) return 'unknown';
    for (const t of tests) {
      mkdirSync(dirname(join(dir, t)), { recursive: true });
      cpSync(join(root, t), join(dir, t));
    }
    const env = {
      CI: '1', ...process.env, FORCE_COLOR: '0',
      PATH: [join(root, 'node_modules', '.bin'), process.env.PATH ?? process.env.Path ?? ''].join(delimiter),
      // Ahead of a package installed from the project's own folder, which is the fixed code.
      PYTHONPATH: [dir, join(dir, 'src'), process.env.PYTHONPATH].filter(Boolean).join(delimiter),
    };
    // Windows keeps one PATH, whatever its case, and two would leave the wrong one in force.
    for (const k of Object.keys(env)) if (k !== 'PATH' && k.toUpperCase() === 'PATH') delete env[k];
    for (const step of steps) {
      const cwd = step.dir ? join(dir, step.dir) : dir;
      if (!existsSync(cwd)) return 'unknown';
      const r = spawnSync(step.cmd, { cwd, shell: true, encoding: 'utf8', timeout: LIMIT_MS, maxBuffer: 32 * 1024 * 1024, env, windowsHide: true });
      if (r.error || r.status !== 0) return 'fails';
    }
    return 'passes';
  } catch {
    return 'unknown';
  } finally {
    try { rmSync(place, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* the next run clears it */ }
  }
}

// Packages of the project's own, linked into node_modules, lead back to the fixed code.
const hasWorkspaces = (root) => {
  if (existsSync(join(root, 'pnpm-workspace.yaml'))) return true;
  try { return Boolean(JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).workspaces); } catch { return false; }
};

/**
 * Called by the Stop hook once the checks pass. { hold } sends the turn back, { note } tells the
 * user, and null carries on. `steps`: the approved contract's, each with `ms` when it just ran.
 */
export function bugTestBlock(root, session, steps) {
  if (!session) return null;
  const file = memoPath(root, session);
  if (!existsSync(file)) return null;
  const done = () => rmSync(file, { force: true });
  let memo;
  try { memo = JSON.parse(readFileSync(file, 'utf8')); } catch { done(); return null; }
  if (!(Date.now() - memo.at < MAX_AGE_MS)) { done(); return null; }
  const changed = changedSince(root, memo.base);
  // Not fixed yet, or fixed without a test: the next turn may bring it.
  if (!changed || !changed.tests.length || !changed.code.length) return null;
  // The same test once more, after it was asked about, has had its answer.
  const tests = steps.filter((s) => TEST_STEP.test(`${s.name} ${s.cmd}`));
  if (!tests.length || tests.some((s) => s.ms > SLOW_MS) || hasWorkspaces(root)) { done(); return null; }
  const answer = tryOnOldCode(root, memo.base, changed.tests, tests);
  if (answer !== 'passes') { done(); return null; }
  const names = changed.tests.slice(0, 3).join(', ');
  if (memo.asked) {
    done();
    return { note: `Mellu.mate: the bug is fixed, but its test (${names}) also passes on the code from before the fix, so it would not warn you if the bug came back.` };
  }
  try { writeFileSync(file, JSON.stringify({ ...memo, asked: true })); } catch { done(); }
  return {
    hold: `Mellu.mate tried the tests from this fix (${names}) on the code as it was when the user reported the bug, and they pass there too. ` +
      'So they would not catch the bug if it came back. Change the test to do exactly what the user did when it broke, and check that it fails ' +
      'without the fix. If the bug cannot be shown by a test here, or it was already fixed before this conversation, say so to the user in one ' +
      'plain line and leave the test as it is.',
  };
}
