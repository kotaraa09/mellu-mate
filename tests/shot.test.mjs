// Tests for shot.mjs, the sharp pictures Claude checks a page with, and shot-hint.mjs, which
// points to it. The last test takes real pictures. It is skipped, and says so, on a computer
// with no Chrome or Edge; GitHub's Ubuntu and Windows machines have one.
import { test, assert, assertMatch, run, repoRoot, projectDir } from './harness.mjs';
import { addressOf, findBrowser, parseArgs, shots, SIZES } from '../scripts/shot.mjs';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const throws = (f) => { try { f(); } catch (e) { return e.message; } return ''; };

test('shot: a computer and a phone by default, and what it does not know is refused', () => {
  const o = parseArgs(['localhost:3000', '--click', 'Menu', '--click', '#pay']);
  assert(Object.keys(o.sizes).join() === 'desktop,phone' && o.clicks.join() === 'Menu,#pay', JSON.stringify(o));
  assert(Object.keys(parseArgs(['a.html', '--only', 'phone']).sizes).join() === 'phone', 'one size on request');
  assert(parseArgs(['a.html', '--size', '1920x1080']).sizes['1920x1080'].width === 1920, 'any size on request');
  for (const bad of [[], ['a', 'b'], ['a', '--only', 'watch'], ['a', '--size', 'big'], ['a', '--screens', '0'], ['a', '--nope', '1'], ['a', '--click']]) {
    assert(throws(() => parseArgs(bad)), `${JSON.stringify(bad)} must be refused`);
  }
});

test('shot: an address is kept, a local one needs no http://, and a missing page is named', () => {
  const dir = projectDir();
  writeFileSync(join(dir, 'index.html'), '<p>hi');
  assert(addressOf('https://example.com/a') === 'https://example.com/a', 'an address as it is');
  assert(addressOf('localhost:3000/cart') === 'http://localhost:3000/cart', 'localhost');
  assertMatch(addressOf('index.html', dir), /^file:\/\/\/.*index\.html$/, 'a page on disk');
  assertMatch(throws(() => addressOf('checkout.html', dir)), /no such page: checkout\.html/, 'a missing page');
});

test('shot: finds Chrome or Edge on each system, and the one the user names first', () => {
  const only = (path) => (p) => p.replaceAll('\\', '/') === path;
  assertMatch(findBrowser({ 'ProgramFiles(x86)': 'C:/P86' }, 'win32', only('C:/P86/Microsoft/Edge/Application/msedge.exe')) ?? '', /msedge/, 'Windows');
  assertMatch(findBrowser({ HOME: '/Users/a' }, 'darwin', only('/Users/a/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')) ?? '', /Chrome$/, 'a Mac, for one user');
  assert(findBrowser({ PATH: '' }, 'linux', () => true) === null, 'no PATH, no browser');
  assert(findBrowser({ MELLU_BROWSER: '/x/browser' }, 'linux', () => true) === '/x/browser', 'the named one');
});

test('shot: with no browser it says what to use instead, and what that cannot show', async () => {
  const dir = projectDir();
  writeFileSync(join(dir, 'index.html'), '<p>hi');
  const r = await run(join(repoRoot, 'scripts', 'shot.mjs'), { cwd: dir, args: ['index.html'], env: { MELLU_BROWSER: join(dir, 'none') } });
  assert(r.code === 3, `exit 3 means no browser, not a broken page:\n${r.out}`);
  assertMatch(r.out, /as small as the panel/, 'the limit must be said');
});

const hint = (dir, session, tool_input) => run(join(repoRoot, 'scripts', 'shot-hint.mjs'), {
  cwd: dir, env: { CLAUDE_PROJECT_DIR: dir }, input: JSON.stringify({ session_id: session, tool_input }),
});

test('shot hint: said at the first small picture of a session, once, and never in cheap mode', async () => {
  const dir = projectDir();
  const session = `hint-${Date.now()}-${Math.random()}`;
  assert(!(await hint(dir, session, { action: 'left_click' })).out.trim(), 'a click is no picture');
  const first = await hint(dir, session, { actions: [{ name: 'computer', input: { action: 'screenshot' } }] });
  assertMatch(JSON.parse(first.stdout).hookSpecificOutput.additionalContext, /shot\.mjs" <address/, 'a picture in a batch counts');
  assert(!(await hint(dir, session, { action: 'screenshot' })).out.trim(), 'once is enough: it costs tokens');
  mkdirSync(join(dir, '.claude'), { recursive: true });
  writeFileSync(join(dir, '.claude', 'cheap-session'), '2026-12-17');
  assert(!(await hint(dir, `${session}-b`, { action: 'screenshot' })).out.trim(), 'cheap mode promises no screenshots');
  const broken = await run(join(repoRoot, 'scripts', 'shot-hint.mjs'), { cwd: dir, input: 'not json' });
  assert(broken.code === 0 && !broken.out.trim(), `it must never get in the way:\n${broken.out}`);
});

const sizeOf = (png) => { const b = readFileSync(png); return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`; };

test('shot: real pictures at the real size, one per screen, with what a picture can hide', async () => {
  if (!findBrowser()) return console.log('  (skipped: no Chrome or Edge here)');
  const dir = projectDir();
  writeFileSync(join(dir, 'index.html'), `<!doctype html><meta name="viewport" content="width=device-width">
    <style>body{margin:0}.row{width:700px}section{height:1500px}</style>
    <button onclick="this.after('opened')">Menu</button><div class="row">wide</div><img src="nope.png"><section></section>
    <script>missing()</script>`);
  const { out } = await shots({ ...parseArgs(['index.html']), target: 'index.html' }, { cwd: dir });
  assert(out.desktop.files.length === 2, `1,500 pixels is two computer screens: ${out.desktop.files.length}`);
  assert(sizeOf(out.desktop.files[0]) === `${SIZES.desktop.width}x${SIZES.desktop.height}`, `the computer picture is ${sizeOf(out.desktop.files[0])}`);
  assert(sizeOf(out.phone.files[0]) === '780x1688', `the phone picture has two pixels to the point: ${sizeOf(out.phone.files[0])}`);
  const phone = out.phone.problems.join('\n');
  assertMatch(phone, /scrolls sideways: 310px.*div\.row/, 'sideways scrolling, and what causes it');
  assertMatch(phone, /error on the page: ReferenceError/, 'a script that failed');
  assertMatch(phone, /picture missing: nope\.png/, 'a picture that is not there');
  assert(!out.desktop.problems.some((p) => /sideways/.test(p)), 'the same row fits a computer');
  assertMatch(readFileSync(join(dir, '.claude', 'mellu-shots', '.gitignore'), 'utf8'), /^\*$/m, 'never in a saved version');

  // A folder the caller names keeps what is in it; ours is emptied, so no old picture stays.
  mkdirSync(join(dir, 'review'));
  writeFileSync(join(dir, 'review', 'desktop-9.png'), 'kept');
  await shots(parseArgs(['index.html', '--only', 'phone', '--click', 'menu', '--out', 'review']), { cwd: dir });
  assert(existsSync(join(dir, 'review', 'desktop-9.png')), 'a named folder is left as it is');
  await shots(parseArgs(['index.html', '--only', 'phone', '--click', 'menu']), { cwd: dir });
  const left = readdirSync(join(dir, '.claude', 'mellu-shots')).filter((f) => f.endsWith('.png'));
  assert(left.join() === 'phone-1.png', `only this run's pictures: ${left}`);
  const missed = await shots(parseArgs(['index.html', '--only', 'phone', '--click', 'Checkout']), { cwd: dir }).then(() => '', (e) => e.message);
  assertMatch(missed, /nothing to click that says "Checkout"/, 'a press that hits nothing is said, not pictured');
});
