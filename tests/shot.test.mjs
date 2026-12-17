// Tests for shot.mjs, the sharp pictures Claude checks a page with, and shot-hint.mjs, which
// points to it. The last test takes real pictures. It is skipped, and says so, on a computer
// with no Chrome or Edge; GitHub's Ubuntu and Windows machines have one.
import { test, assert, assertMatch, run, repoRoot, projectDir } from './harness.mjs';
import { addressOf, findBrowser, parseArgs, shots, SIZES } from '../scripts/shot.mjs';
import { browserDir, canRun, getBrowser, mayOffer, ownBrowser, platformOf, unzip } from '../scripts/own-browser.mjs';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateRawSync } from 'node:zlib';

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
  assert(findBrowser({ PATH: '', MELLU_BROWSER_DIR: projectDir() }, 'linux', () => true) === null, 'no PATH, no browser');
  assert(findBrowser({ MELLU_BROWSER: '/x/browser' }, 'linux', () => true) === '/x/browser', 'the named one');
});

test('shot: with no browser it says what to use instead, and what that cannot show', async () => {
  const dir = projectDir();
  writeFileSync(join(dir, 'index.html'), '<p>hi');
  const r = await run(join(repoRoot, 'scripts', 'shot.mjs'), { cwd: dir, args: ['index.html'], env: { MELLU_BROWSER: join(dir, 'none'), MELLU_BROWSER_DIR: join(dir, 'browser') } });
  assert(r.code === 3, `exit 3 means no browser, not a broken page:\n${r.out}`);
  assertMatch(r.out, /as small as the panel/, 'the limit must be said');
  if (canRun()) assertMatch(r.out, /OFFER.*100-125 MB.*Only after a clear yes, run:\n\s+node "[^"]+shot\.mjs" --get-browser/s, 'the offer says what it is, how large, and that a yes comes first');
  else assertMatch(r.out, /needs Chrome.*google\.com\/chrome/, 'where a download cannot run, it is not offered');
  assert(!existsSync(join(dir, 'browser', 'installed.json')), 'nothing is downloaded by itself');
});

// --- the browser we may download (own-browser.mjs) ----------------------------------------
// A zip as small as it can be: the files given, deflated, with the execute bit on all.
function zipOf(files) {
  const parts = [];
  const list = [];
  let at = 0;
  for (const [name, text] of files) {
    const n = Buffer.from(name);
    const body = deflateRawSync(Buffer.from(text));
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(n.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(8, 10);
    entry.writeUInt32LE(body.length, 20);
    entry.writeUInt16LE(n.length, 28);
    entry.writeUInt32LE((0o100755 << 16) >>> 0, 38);
    entry.writeUInt32LE(at, 42);
    parts.push(local, n, body);
    list.push(entry, n);
    at += 30 + n.length + body.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, ...list, end]);
}
// Google's list and storage, as getBrowser asks them.
const google = (zip, { url = 'https://storage.googleapis.com/chrome-for-testing-public/9.1/linux64/x.zip', md5 } = {}) => async (asked) =>
  (/last-known-good/.test(asked)
    ? new Response(JSON.stringify({ channels: { Stable: { version: '9.1', downloads: { 'chrome-headless-shell': [{ platform: 'linux64', url }] } } } }))
    : new Response(zip, { headers: { 'x-goog-hash': `crc32c=a, md5=${md5 ?? createHash('md5').update(zip).digest('base64')}` } }));
const EXE = 'chrome-headless-shell-linux64/chrome-headless-shell';

test('own browser: downloaded whole, found afterwards, and a newer one replaces it', async () => {
  const env = { PATH: '', MELLU_BROWSER_DIR: join(projectDir(), 'b') };
  const get = (zip, more) => getBrowser({ env, platform: 'linux64', say: () => {}, get: google(zip, more) });
  assert(ownBrowser(env) === null, 'none yet');
  mkdirSync(join(env.MELLU_BROWSER_DIR, '8.0'), { recursive: true });
  const { version, exe } = await get(zipOf([[EXE, 'the browser']]));
  assert(version === '9.1' && readFileSync(exe, 'utf8') === 'the browser', exe);
  assert(findBrowser(env, 'linux') === exe, 'shot.mjs and Playwright then use it');
  assert(findBrowser({ ...env, PATH: '/usr/bin' }, 'linux', () => true) === '/usr/bin/google-chrome', 'a browser the user has comes first');
  assert(readdirSync(env.MELLU_BROWSER_DIR).sort().join() === '9.1,installed.json', 'no old version and no half of one is left');
});

test('own browser: a damaged, foreign or hostile download is refused, and the one there stays', async () => {
  const env = { MELLU_BROWSER_DIR: join(projectDir(), 'b') };
  const good = zipOf([[EXE, 'v1']]);
  const get = (zip, more) => getBrowser({ env, platform: 'linux64', say: () => {}, get: google(zip, more) }).then(() => 'taken', (e) => e.message);
  assert(await get(good) === 'taken', 'the first one');
  assertMatch(await get(good, { md5: 'bm90IGl0' }), /damaged/, 'a checksum that does not fit');
  assertMatch(await get(good, { url: 'https://example.com/chrome-for-testing-public/x.zip' }), /no download/, 'another address');
  assertMatch(await get(zipOf([['../../evil', 'x']])), /outside its folder/, 'a file that would land elsewhere');
  assertMatch(await get(zipOf([['readme', 'x']])), /no browser in it/, 'an archive with something else');
  assert(readFileSync(ownBrowser(env), 'utf8') === 'v1', 'the working one is untouched');
  assert(readdirSync(env.MELLU_BROWSER_DIR).sort().join() === '9.1,installed.json', 'and nothing is left over');
  assertMatch(throws(() => unzip(Buffer.from('not a zip at all, only words'), env.MELLU_BROWSER_DIR)), /not a zip/, 'not a zip');
});

test('own browser: offered once, the same question within the hour, and again only after a month', () => {
  const env = { MELLU_BROWSER_DIR: join(projectDir(), 'b') };
  const aged = (ms) => { const t = new Date(Date.now() - ms); utimesSync(join(browserDir(env), 'offered'), t, t); return mayOffer(env); };
  assert(mayOffer(env) && mayOffer(env), 'a second run before Claude has asked must not lose the offer');
  assert(!aged(2 * 3_600_000) && !aged(20 * 86_400_000), 'a user who said no is not asked at every change');
  assert(aged(31 * 86_400_000), 'after a month');
  assert(platformOf('darwin', 'arm64') === 'mac-arm64' && platformOf('freebsd', 'x64') === null, 'and only where Google has one');
});

test('own browser: not offered where Linux would not let it start', () => {
  assert(!canRun('linux', () => '1\n'), 'Ubuntu 23.10 and later');
  assert(canRun('linux', () => '0\n'), 'the same, switched off');
  assert(canRun('linux', () => { throw new Error('ENOENT'); }), 'a Linux without that rule');
  assert(canRun('darwin', () => '1'), 'a Mac has no such rule');
});

// The real download, on GitHub's Mac and Linux machines: see .github/workflows/pictures.yml.
test('own browser: the real one downloads and takes a picture', async () => {
  if (!process.env.MELLU_TEST_DOWNLOAD) return console.log('  (skipped: set MELLU_TEST_DOWNLOAD=1 to download about 125 MB)');
  if (!canRun()) return console.log('  (skipped: this Linux runs installed browsers only)');
  const dir = projectDir();
  writeFileSync(join(dir, 'index.html'), '<!doctype html><meta name="viewport" content="width=device-width"><h1>Hi</h1>');
  const { exe } = await getBrowser({ env: { MELLU_BROWSER_DIR: join(dir, 'b') } });
  const { out } = await shots(parseArgs(['index.html']), { cwd: dir, exe });
  assert(sizeOf(out.desktop.files[0]) === '1440x900' && sizeOf(out.phone.files[0]) === '780x1688', 'the same pictures');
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

test('shot: says what is wrong with Thai text, and nothing about Thai that is right', async () => {
  if (!findBrowser()) return console.log('    skipped: no Chrome or Edge here');
  const dir = projectDir();
  const page = (attrs, css) => `<!doctype html><html ${attrs}><meta name=viewport content="width=device-width"><style>h1,p{font:24px/1.6 sans-serif} ${css}</style><h1>ร้านต้นไม้</h1><p class="lead">ส่งต้นไม้ถึงบ้าน ทุกวันเสาร์</p>`;
  writeFileSync(join(dir, 'good.html'), page('lang="th"', ''));
  writeFileSync(join(dir, 'bad.html'), page('lang="en"', 'h1{letter-spacing:2px;line-height:1.05} .lead{word-break:break-all}'));
  writeFileSync(join(dir, 'english.html'), '<!doctype html><html lang="en"><meta name=viewport content="width=device-width"><h1 style="letter-spacing:2px;line-height:1">Plants</h1>');
  const look = async (f) => (await shots(parseArgs([f, '--only', 'phone']), { cwd: dir })).out.phone;
  const good = await look('good.html');
  assert(good.problems.length === 0 && good.hasThai, `nothing is wrong here: ${good.problems}`);
  const bad = (await look('bad.html')).problems.join('\n');
  for (const said of [/not marked as Thai.*h1, p\.lead/, /letter spacing.*: h1$/m, /lines too close together.*: h1$/m, /middle of a word.*p\.lead/]) assertMatch(bad, said);
  const english = await look('english.html');
  assert(english.problems.length === 0 && !english.hasThai, 'a page with no Thai hears nothing about it.');
});
