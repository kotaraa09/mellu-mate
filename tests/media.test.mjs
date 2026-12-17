// The two makers that hand the user a file: "How my app works" (scripts/app-tour.mjs) and the
// video jobs (scripts/video.mjs). The video tests run real FFmpeg on real clips, and are skipped,
// and say so, where there is none.
import { test, assert, assertMatch, projectDir, run, repoRoot } from './harness.mjs';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { draw, problems } from '../scripts/app-tour.mjs';
import { look, missing, parse, seconds } from '../scripts/video.mjs';
import { findBrowser, parseArgs, shots } from '../scripts/shot.mjs';

// --- how my app works -------------------------------------------------------------------------
const tour = (more = {}) => ({
  name: 'Shop <b>', language: 'en', about: 'People buy plants.',
  parts: [
    { id: 'cart', name: 'Cart', kind: 'screen', what: 'Shows the total.', files: ['src/cart.js'] },
    { id: 'pay', name: 'Payment', kind: 'work', what: 'Adds the delivery.', files: ['src/pay.js'] },
    { id: 'orders', name: 'Orders', kind: 'data', what: 'Keeps every order.', files: ['src/pay.js'] },
    { id: 'bank', name: 'Bank', kind: 'outside', what: 'Takes the money.' },
  ],
  links: [{ from: 'cart', to: 'pay', says: 'the total' }, { from: 'pay', to: 'bank', says: 'the amount' }, { from: 'pay', to: 'orders', says: 'the order', guess: true }],
  stories: [{ title: 'Someone buys', steps: [{ part: 'cart', says: 'They press Pay.' }, { part: 'pay', says: 'It adds up.' }, { part: 'bank', says: 'The card is charged.' }] }],
  ...more,
});
const shop = () => { const dir = projectDir(); mkdirSync(join(dir, 'src'), { recursive: true }); for (const f of ['cart', 'pay']) writeFileSync(join(dir, 'src', `${f}.js`), ''); return dir; };

test('tour: what is not true of the project is not drawn', () => {
  const dir = shop();
  assert(problems(tour(), dir).length === 0, problems(tour(), dir).join('\n'));
  const part = (i, more) => { const t = tour(); t.parts[i] = { ...t.parts[i], ...more }; return t; };
  for (const [t, said] of [
    [part(0, { files: ['src/basket.js'] }), /no src\/basket\.js here/], [part(0, { files: [] }), /name the files/], [part(0, { files: ['../secret.js'] }), /outside the project/],
    [part(0, { kind: 'page' }), /"kind" is one of/], [part(1, { id: 'cart' }), /"id" of its own/], [tour({ links: [{ from: 'cart', to: 'pay', says: 'x' }] }), /"orders" is joined to nothing/],
    [tour({ links: [...tour().links, { from: 'pay', to: 'mail', says: 'x' }] }), /no part "mail"/], [tour({ stories: [] }), /at least one/],
    [tour({ stories: [{ title: 'a', steps: [{ part: 'cart', says: 'x' }, { part: 'nope', says: 'x' }] }] }), /no part "nope"/], [{}, /"name" is missing/],
  ]) assertMatch(problems(t, dir).join('\n'), said);
});

test('tour: the page is written, safe, in the language asked for, and says what is a guess', async () => {
  const dir = shop();
  writeFileSync(join(dir, 'notes.json'), JSON.stringify(tour()));
  const r = await run(join(repoRoot, 'scripts', 'app-tour.mjs'), { cwd: dir, args: ['notes.json'] });
  assert(r.code === 0, r.out);
  assertMatch(r.out, /4 parts and 1 story\. 1 of its links is a guess/);
  const page = readFileSync(join(dir, 'docs', 'HOW-IT-WORKS.html'), 'utf8');
  assert(!page.includes('Shop <b>') && !/https?:\/\/(?!www\.w3\.org)/.test(page), 'names are text, and nothing comes from the internet.');
  assertMatch(page, /a guess, not read in the code/);
  const gap = draw(tour({ links: [{ from: 'cart', to: 'pay', says: 'the total', missing: true }] }));
  assert(/the total <small>\(not connected yet\)/.test(gap) && !/a guess, not read/.test(gap), 'a gap in the app is not called a guess.');
  assertMatch(draw(tour({ language: 'th' })), /<html lang="th">[\s\S]*สิ่งที่คนเห็น/);
  assertMatch(draw(tour({ language: 'fr', words: { screen: 'Ce que les gens voient' } })), /Ce que les gens voient/);
  writeFileSync(join(dir, 'notes.json'), '{"name":"x"}');
  const bad = await run(join(repoRoot, 'scripts', 'app-tour.mjs'), { cwd: dir, args: ['notes.json'] });
  assert(bad.code === 1 && /Not drawn/.test(bad.out), bad.out);
});

test('tour: it works in a real browser, on a computer and a phone, in two languages', async () => {
  if (!findBrowser()) return console.log('    skipped: no Chrome or Edge here');
  const dir = shop();
  writeFileSync(join(dir, 'en.html'), draw(tour()));
  writeFileSync(join(dir, 'th.html'), draw(tour({ name: 'ร้านต้นไม้', language: 'th', about: 'ลูกค้าเลือกต้นไม้แล้วจ่ายเงิน' })));
  for (const f of ['en.html', 'th.html']) {
    const { out } = await shots(parseArgs([f, '--screens', '1', '--click', 'The card is charged']), { cwd: dir });
    for (const [name, r] of Object.entries(out)) assert(r.problems.length === 0, `${f}, ${name}: ${r.problems}`);
  }
});

// --- video ------------------------------------------------------------------------------------
test('video: times, and what it does not understand, in plain words', () => {
  assert(seconds('65') === 65 && seconds('1:05') === 65 && seconds('0:01:05.5') === 65.5, 'three ways to write a time');
  const said = (f) => { try { f(); } catch (e) { return e.message; } return ''; };
  for (const bad of ['1.5.2', 'a minute', '', '1:2:3:4']) assertMatch(said(() => seconds(bad)), /is not a time/);
  assertMatch(said(() => parse(['dance', 'a.mp4'])), /Usage/);
  assertMatch(said(() => parse(['trim', 'my', 'clip.mp4'])), /in quotes/);
  assertMatch(said(() => parse(['trim', 'a.mp4', '--until', '3'])), /no --until/);
  for (const [os, how] of [['win32', /winget/], ['darwin', /brew/], ['linux', /apt/]]) assertMatch(missing(os), how);
});

test('video: with no FFmpeg it says so, and asks before installing', async () => {
  const dir = projectDir();
  writeFileSync(join(dir, 'a.mp4'), 'x');
  const r = await run(join(repoRoot, 'scripts', 'video.mjs'), { cwd: dir, args: ['info', 'a.mp4'], env: { MELLU_FFMPEG: join(dir, 'none'), MELLU_FFPROBE: join(dir, 'none') } });
  assert(r.code === 3, r.out);
  assertMatch(r.out, /ask before installing/);
});

const hasFfmpeg = !spawnSync('ffmpeg', ['-version']).error && !spawnSync('ffprobe', ['-version']).error;
const clip = (dir, name, { long = 4, w = 640, h = 360, color, sound = true } = {}) => {
  const r = spawnSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', color ? `color=${color}:s=${w}x${h}:r=25:d=${long}` : `testsrc2=s=${w}x${h}:r=25:d=${long}`,
    ...(sound ? ['-f', 'lavfi', '-i', `sine=440:d=${long}`] : []), '-pix_fmt', 'yuv420p', '-preset', 'ultrafast', join(dir, name)], { encoding: 'utf8' });
  assert(r.status === 0, r.stderr);
};
const video = (dir, ...args) => run(join(repoRoot, 'scripts', 'video.mjs'), { cwd: dir, args });

test('video: each job makes a new file that is what was asked, and leaves the original', async () => {
  if (!hasFfmpeg) return console.log('    skipped: no FFmpeg here');
  const dir = projectDir();
  clip(dir, 'my clip.mp4'); clip(dir, 'tall.mp4', { w: 360, h: 640, long: 2, sound: false });
  const before = readFileSync(join(dir, 'my clip.mp4'));
  const about = (f) => look(join(dir, f));
  const near = (a, b) => Math.abs(a - b) < 0.3;

  let r = await video(dir, 'trim', 'my clip.mp4', '--from', '1', '--to', '0:02.5');
  assert(r.code === 0 && near(about('my clip-cut.mp4').seconds, 1.5) && about('my clip-cut.mp4').hasSound, r.out);
  r = await video(dir, 'trim', 'my clip.mp4', '--to', '1');
  assert(r.code === 0 && near(about('my clip-cut-2.mp4').seconds, 1), 'the first cut is not written over.');

  r = await video(dir, 'join', 'my clip.mp4', 'tall.mp4');
  const joined = about('my clip-joined.mp4');
  assert(r.code === 0 && near(joined.seconds, 6) && joined.width === 640 && joined.height === 360 && joined.hasSound, r.out);
  assertMatch(r.out, /black bars/);

  r = await video(dir, 'loop', 'my clip.mp4', '--to', '3', '--width', '320');
  const loop = about('my clip-loop.mp4');
  assert(r.code === 0 && near(loop.seconds, 2.4) && !loop.hasSound && loop.width === 320 && existsSync(join(dir, 'my clip-loop-first.jpg')), r.out);
  assertMatch(r.out, /autoplay muted loop playsinline/);

  writeFileSync(join(dir, 'w.srt'), '﻿1\r\n00:00:00,500 --> 00:00:02,000\r\nส่งต้นไม้ถึงบ้าน\r\n\r\n2\r\n00:00:09,000 --> 00:00:10,000\r\nlate\r\n');
  r = await video(dir, 'caption', 'my clip.mp4', '--srt', 'w.srt');
  assert(r.code === 0 && near(about('my clip-captions.mp4').seconds, 4), r.out);
  assertMatch(r.out, /1 of the 2 captions come after the end/);

  assert(before.equals(readFileSync(join(dir, 'my clip.mp4'))), 'the original is as it was.');
  r = await video(dir, 'trim', 'my clip.mp4', '--to', '1', '--out', 'tall.mp4');
  assert(r.code === 1 && /nothing is written over/.test(r.out), r.out);
  assert(readdirSync(join(dir, '.claude', 'mellu-shots', 'video')).length >= 2, 'pictures to look at.');
});

test('video: a size that was asked for is kept to, and one that cannot be is refused', async () => {
  if (!hasFfmpeg) return console.log('    skipped: no FFmpeg here');
  const dir = projectDir();
  const r0 = spawnSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=1280x720:r=25:d=10,noise=alls=40:allf=t', '-f', 'lavfi', '-i', 'sine=440:d=10', '-pix_fmt', 'yuv420p', '-preset', 'ultrafast', '-crf', '20', join(dir, 'big.mp4')]);
  assert(r0.status === 0, String(r0.stderr));
  const was = look(join(dir, 'big.mp4')).bytes;
  assert(was > 3 * (1 << 20), `the sample must be large, it is ${was}.`);
  let r = await video(dir, 'shrink', 'big.mp4', '--mb', '1');
  assert(r.code === 0 && look(join(dir, 'big-small.mp4')).bytes <= 1e6, r.out);
  r = await video(dir, 'shrink', 'big.mp4', '--mb', '0.05');
  assert(r.code === 1 && /Cut it shorter/.test(r.out), r.out);
  r = await video(dir, 'shrink', 'big.mp4', '--mb', '900');
  assert(r.code === 1 && /Nothing to do/.test(r.out), r.out);
});

test('video: a black, silent or broken file is called that', async () => {
  if (!hasFfmpeg) return console.log('    skipped: no FFmpeg here');
  const dir = projectDir();
  clip(dir, 'black.mp4', { color: 'black' });
  assertMatch((await video(dir, 'info', 'black.mp4')).out, /PROBLEM: it is black from 0:00\.0/);
  spawnSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=d=2', '-f', 'lavfi', '-i', 'anullsrc=d=2', '-pix_fmt', 'yuv420p', '-shortest', join(dir, 'silent.mp4')]);
  assertMatch((await video(dir, 'info', 'silent.mp4')).out, /PROBLEM: its sound is silent/);
  writeFileSync(join(dir, 'broken.mp4'), 'not a video');
  assertMatch((await video(dir, 'info', 'broken.mp4')).out, /may be damaged/);
  assertMatch((await video(dir, 'info', 'nothing.mp4')).out, /There is no nothing\.mp4/);
});
