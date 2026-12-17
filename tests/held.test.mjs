// What Blast Radius says a command would delete, against what the command really deletes.
// Every command here is held on a real project, its report is read, and then it is run: the
// files that are gone must be the files the report counted.
import { test, assert, assertMatch, projectDir } from './harness.mjs';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, lstatSync, utimesSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { register } from '../plugins/blast-radius/hooks/blast-radius.mjs';

const isWindows = process.platform === 'win32';
// Git's own bash: on Windows, plain `bash` may be another system's.
const BASH = isWindows ? join(execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim(), '../../../bin/bash.exe') : 'bash';
const runIt = (cwd, command) => spawnSync(BASH, ['-c', command], { cwd, encoding: 'utf8' });

// The plugin, with the real disk and real git behind `$`. Returns what it showed, or null.
async function hold(cwd, command, tool = 'Bash') {
  const hooks = {};
  register((event, a, b) => { (hooks[event] ??= []).push(b ?? a); });
  let ran = false;
  let report = null;
  const entry = (p, name) => {
    const l = lstatSync(p);
    const s = l.isSymbolicLink() && !existsSync(p) ? l : statSync(p);
    return { name, kind: s.isDirectory() ? 'dir' : s.isFile() ? 'file' : 'other', size: s.size, mtimeMs: s.mtimeMs, isLink: l.isSymbolicLink(), realPath: p };
  };
  const $ = {
    plugin: { root: 'none' },
    session: { cwd: async () => cwd, root: async () => cwd, surfaces: async () => ['desktop'] },
    env: { get: async (n) => (n === 'OS' ? (isWindows ? 'Windows_NT' : undefined) : process.env[n]) },
    clock: { now: async () => Date.now() },
    fs: {
      stat: async (p) => entry(p), read: async (p) => readFileSync(p, 'utf8'),
      list: async (p) => readdirSync(p).map((n) => entry(join(p, n), n)),
    },
    process: {
      run: async (argv, o = {}) => {
        if (argv[0] === 'node') return { exitCode: 0, stdout: '{"can":false}', stderr: '' };
        const r = spawnSync(argv[0], argv.slice(1), { cwd: o.cwd, encoding: 'utf8' });
        return { exitCode: r.status ?? -1, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
      },
    },
    ui: {
      toast: () => {}, invalidate: () => {}, close: async () => {}, resolve: () => ({ Box: (p) => p, Text: (p) => p, Button: (p) => p }),
      open: async () => {
        const text = (n) => (typeof n === 'string' ? n : Array.isArray(n) ? n.map(text).join('') : n ? `${text(n.children)}${n.key ? '\n' : ''}` : '');
        const buttons = [];
        const look = (n) => { if (Array.isArray(n)) n.forEach(look); else if (n && typeof n === 'object') { if (n.onPress) buttons.push(n); look(n.children); } };
        const drawn = hooks['ui.render'][0]($, { requestId: 'blast-radius' }, () => null);
        look(drawn);
        report = { text: text(drawn), buttons: buttons.map((b) => b.label) };
        buttons.find((b) => b.key === 'cancel').onPress();
        return { isPlaced: true };
      },
    },
  };
  const next = Object.assign(async () => { ran = true; return {}; }, { signal: { aborted: false } });
  await hooks['tool.call'][0]($, { tool, command }, next);
  assert(ran === (report === null), `${command}: it must run exactly when nothing was asked.`);
  return report;
}

const put = (dir, files) => {
  for (const [rel, text] of Object.entries(files)) { mkdirSync(dirname(join(dir, rel)), { recursive: true }); writeFileSync(join(dir, rel), text); }
};
const filesIn = (dir, rel = '') => readdirSync(join(dir, rel), { withFileTypes: true }).flatMap((e) => (e.name === '.git' ? []
  : e.isDirectory() ? filesIn(dir, `${rel}${e.name}/`) : [`${rel}${e.name}`])).sort();
const git = (dir, ...args) => execFileSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@example.com', '-c', 'core.autocrlf=false', '-c', 'commit.gpgsign=false', ...args], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

const project = () => {
  const dir = projectDir();
  put(dir, {
    'photos/a.jpg': 'a', 'photos/b.jpg': 'b', 'photos/old/c.jpg': 'c', 'photos/old/notes.txt': 'n', 'photos/empty.txt': '',
    'src/app.js': 'x', 'src/app.test.js': 'x', 'src/deep/er/one.js': 'x', 'src/[id]/page.js': 'x', 'my folder/x.log': 'x', 'my folder/y.log': 'x',
    'node_modules/p/a.js': 'x', 'node_modules/p/b.js': 'x', 'a.log': 'x', 'b.log': 'x', 'README.md': 'x',
    'lib/__pycache__/m.pyc': 'x', 'lib/__pycache__/n.pyc': 'x', 'lib/m.py': 'x',
  });
  const old = Date.now() / 1000 - 40 * 86400;
  for (const f of ['a.log', 'photos/a.jpg', 'photos/b.jpg']) utimesSync(join(dir, f), old, old);
  return dir;
};

test('held: what a find or xargs would delete is what it deletes', async () => {
  for (const command of [
    'find photos -delete', 'find photos -type f -delete', "find . -name '*.jpg' -delete", 'find photos -name "*.JPG" -delete', 'find photos -iname "*.JPG" -delete',
    'find . -maxdepth 1 -name "*.log" -delete', 'find photos -mindepth 2 -type f -delete', 'find photos src -name "*s*" -type f -delete',
    'find photos -type f ! -name "*.jpg" -delete', 'find photos -type f -not -name a.jpg -delete', 'find photos -mtime +30 -delete', 'find . -name "*.log" -mtime -7 -delete',
    "find . \\( -name '*.jpg' -o -name '*.log' \\) -delete", "find . -name '*.txt' -o -name '*.log' -delete", 'find . -path "*/old/*" -delete', 'find photos -empty -delete',
    'find . -name node_modules -prune -o -name "*.js" -exec rm {} \\;', 'find . -name "[ab].*" -delete', "find src -name '*.js' -exec rm -f {} +", 'find . -type d -name old -exec rm -rf {} +',
    'find . -type d -name old -exec rm -rf {} + 2>/dev/null; echo done', "find photos \\\n  -name '*.jpg' \\\n  -delete", 'cd photos && find . -type f -delete', 'find "my folder" -name "*.log" -delete',
    "find . -name '*.log' -print0 | xargs -0 rm -f", "find photos -name '*.jpg' | xargs rm", "find photos -name '*.jpg' | sort | xargs -n 1 rm -f", "find photos -name '*.jpg' | xargs -I{} rm {}",
    "find . -name '*.log' -exec rm {} ';' && find src -name '*.js' -delete", 'rm photos/*.jpg', 'rm -f photos/*', 'echo start ; rm -rf photos ; echo done', 'find photos -name a.jpg ; rm -f a.log b.log', 'rm -f src/*.js a.log', 'find src/[id] src/deep -type f -delete',
  ]) {
    const dir = project();
    const before = filesIn(dir);
    const report = await hold(dir, command);
    runIt(dir, command);
    const left = filesIn(dir);
    const gone = before.filter((f) => !left.includes(f));
    if (gone.length <= 1) {
      assert(report === null, `${command}: one file or none is not asked about, it said ${report?.text}`);
      continue;
    }
    assert(report !== null, `not held: ${command}, which deleted ${gone.join(', ')}`);
    assertMatch(report.text, new RegExp(`delete ${gone.length} files`), command);
    assert(report.buttons.includes('Move to trash'), `${command}: no trash was offered.`);
    for (const f of gone.slice(0, 10)) assert(report.text.includes(f.split('/').pop()), `${command}: ${f} is not named.`);
  }
});

test('held: a find it cannot read in full is held, and says so', async () => {
  const dir = project();
  for (const command of [
    'find . -size +1k -delete', 'find . -newer README.md -exec rm {} \\;', "find . -name '*.js' -exec grep -q x {} \\; -delete", 'find $DIR -delete', 'find photos -exec rm -rf {}/old \\;',
    'find . -name "*.jpg" | grep old | xargs rm', 'ls *.log | xargs rm', 'git ls-files -o | xargs -r rm -f', "find photos -exec sh -c 'rm \"$1\"' _ {} \\;", 'for f in *.log; do rm "$f"; done',
    'rm $(ls *.log)', 'find . -name "*.log" | while read f; do rm "$f"; done',
  ]) {
    const report = await hold(dir, command);
    assert(report !== null, `not held: ${command}`);
    assertMatch(report.text, /could not measure it/, command);
    assert(!report.buttons.includes('Move to trash'), `${command}: the files are not known, so there is no trash to offer.`);
  }
});

test('held: looking for files, and caches a program writes again, are not', async () => {
  const dir = project();
  for (const command of [
    'find . -name "*.log"', 'find . -type f | xargs grep x', 'find . -name "*.js" | xargs wc -l', 'find . -exec grep rm {} \\;', 'grep -rn "find . -delete" src', 'echo "*.log" | xargs echo rm',
    'find . -name __pycache__ -type d -exec rm -rf {} +', 'find . -name "*.pyc" -delete', 'for f in *.log; do cat "$f"; done; rm "$TMPDIR/x.log"', 'find . -type d -empty -delete',
  ]) assert(await hold(dir, command) === null, `held for nothing: ${command}`);
});

test('held: PowerShell files that come down a pipe', async () => {
  const dir = project();
  for (const [command, said] of [
    ['Get-ChildItem photos -Recurse -File | Remove-Item', /delete 5 files/], ['gci photos -Filter *.jpg | Remove-Item -Force', /delete 2 files/], ['Get-ChildItem *.log | Remove-Item', /delete 2 files/],
    ['Get-ChildItem -Path src -Recurse -Include *.js | ri', /delete 4 files/], ['gci photos -rec | ? { $_.Length -gt 5 } | Remove-Item', /could not measure it/],
    ['Get-ChildItem *.log | ForEach-Object { Remove-Item $_.FullName }', /could not measure it/], ['Remove-Item photos\\*.jpg', /delete 2 files/],
  ]) assertMatch((await hold(dir, command, 'PowerShell'))?.text ?? 'not held', said, command);
  for (const command of ['Get-ChildItem photos', 'gci photos -Filter notes.txt -Recurse | Remove-Item', 'Remove-Item "$env:TEMP\\x.txt" -ErrorAction SilentlyContinue', 'foreach ($x in 1..2) { $x }; Remove-Item a.log']) {
    assert(await hold(dir, command, 'PowerShell') === null, `held for nothing: ${command}`);
  }
});

// main and work, with two edited files, one deleted, one staged, and one piece of work aside.
const repo = () => {
  const dir = projectDir();
  put(dir, { 'a.txt': 'one\n', 'b.txt': 'one\n', 'c.txt': 'one\n', 'gone.txt': 'one\n', 'src/d.txt': 'one\n', 'src/e.txt': 'one\n' });
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'core.autocrlf', 'false');
  git(dir, 'add', '.'); git(dir, 'commit', '-qm', 'first');
  git(dir, 'branch', 'merged');
  git(dir, 'checkout', '-qb', 'work'); put(dir, { 'w.txt': 'w' }); git(dir, 'add', '.'); git(dir, 'commit', '-qm', 'only on work');
  git(dir, 'checkout', '-q', 'main');
  put(dir, { 'a.txt': 'aside\n', 'b.txt': 'aside\n' }); git(dir, 'stash', '-q');
  put(dir, { 'a.txt': 'edited\n', 'b.txt': 'edited\n', 'c.txt': 'staged\n', 'src/d.txt': 'edited\n', 'src/e.txt': 'edited\n' });
  git(dir, 'add', 'c.txt');
  runIt(dir, 'rm gone.txt');
  return dir;
};

test('held: edits, set-aside work and commits that git would throw away', async () => {
  const dir = repo();
  for (const [command, said] of [
    ['git checkout -- a.txt b.txt', /uncommitted changes in 2 files/], ['git restore a.txt b.txt gone.txt', /in 2 files/], ['git checkout src/', /in 2 files/], ['git restore src', /in 2 files/],
    ['git checkout -- .', /in 4 files/], ['git restore .', /in 4 files/], ['git checkout HEAD -- .', /in 5 files/], ['git checkout HEAD a.txt c.txt', /in 2 files/], ['git checkout -f work', /in 5 files/],
    ['git switch --discard-changes work 2>&1', /in 5 files/], ['cd src && git checkout -- d.txt e.txt', /in 2 files/], ['git restore -s HEAD --staged --worktree a.txt c.txt', /in 2 files/],
    ['git stash drop', /set aside, in 2 files/], ['git stash drop stash@{0}', /set aside, in 2 files/], ['git stash clear', /set aside, 1 time/],
    ['git branch -D work', /with 1 commit found nowhere else/], ['git branch --delete --force merged work', /with 1 commit/], ['git checkout a.txt && git branch -D work', /with 1 commit/],
    ['git checkout -- a.txt && git reset --hard', /discard uncommitted changes/], ['for b in work; do git branch -D "$b"; done', /could not measure/], ['git push origin --delete nowhere', /no copy of origin\/nowhere here/],
  ]) assertMatch((await hold(dir, command))?.text ?? 'not held', said, command);
});

test('held: one edited file, nothing to lose, and everyday git are not', async () => {
  const dir = repo();
  for (const command of [
    'git checkout -- a.txt', 'git restore a.txt', 'git checkout HEAD -- a.txt', 'git restore gone.txt', 'git checkout -- not-there.txt', 'git checkout work 2>&1 | tail -1', 'git checkout -b new main', 'git switch work',
    'git restore --staged .', 'git checkout work -- w.txt', 'git checkout -- a.txt && rm -f b.txt', 'git branch -D merged', 'git branch -d work', 'git branch -D not-there 2>/dev/null; git status',
    'git stash', 'git stash pop', 'git stash list', 'git stash drop stash@{7}', 'git stash apply && git stash drop', 'git clean -nd', 'git clean -f', 'git push -u origin work', 'git commit -m "git stash drop"',
  ]) assert(await hold(dir, command) === null, `held for nothing: ${command}`);
});

test('held: a branch that is on GitHub, or whose copy is here, loses nothing when the other goes', async () => {
  const hub = projectDir(); git(hub, 'init', '-q', '--bare');
  const dir = repo();
  git(dir, 'remote', 'add', 'origin', hub); git(dir, 'push', '-q', 'origin', 'main', 'work');
  assert(await hold(dir, 'git branch -D work') === null, 'GitHub still has it.');
  assert(await hold(dir, 'git push origin --delete work') === null, 'this computer still has it.');
  git(dir, 'branch', '-D', 'work');
  assertMatch((await hold(dir, 'git push origin --delete work'))?.text ?? 'not held', /branch work on origin, with 1 commit found nowhere else/);
  assertMatch((await hold(dir, 'git push origin :work'))?.text ?? 'not held', /with 1 commit/);
});
