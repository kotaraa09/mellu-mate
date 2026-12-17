#!/usr/bin/env node
// Sharp pictures of a web page, for Claude to check how it looks:
//
//   node shot.mjs http://localhost:3000
//   node shot.mjs index.html --click "Menu"
//   node shot.mjs --get-browser      only after the user says yes: see own-browser.mjs
//
// Why not the browser tools alone: the desktop app's built-in browser never gives a picture
// larger than its panel. Measured on 2026-12-17, with the panel open beside the chat, a
// 1280-wide page came back 341 pixels wide, a quarter of its size, and its zoom only cropped
// that. With the panel hidden the most was 800. Nobody can see a crooked card or cut-off text
// in that, so Claude said "looks right" about pages it could not see.
//
// This runs the Chrome or Edge already on the computer, with no window, at the real size: a
// computer at 1440x900 and a phone at 390x844 with two pixels to the point. A tall page comes
// as one picture per screen, because one long picture is shrunk again before Claude sees it.
// It also reports what a picture can hide: errors, missing files, and sideways scrolling.
//
// It speaks to the browser over a pipe, so no port is opened, and in a profile of its own that
// is deleted afterwards: the user's own browser, sign-ins and history are not touched.
//
// No dependencies: node: builtins only, same rule as verify.mjs.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SIZE, canRun, getBrowser, mayOffer, ownBrowser } from './own-browser.mjs';

export const SIZES = {
  desktop: { width: 1440, height: 900, scale: 1, mobile: false },
  phone: { width: 390, height: 844, scale: 2, mobile: true },
};
// Each picture costs about 1,700 tokens to look at, so a long page stops here and says so.
const SCREENS = 4;
const OUT = '.claude/mellu-shots';
const LIMIT_MS = 90_000;

const USAGE = 'Usage: node shot.mjs <address or .html file> [--click "<words on it, or a selector>"]... ' +
  `[--only desktop|phone] [--size 1920x1080] [--screens ${SCREENS}] [--out <folder>]`;

export function parseArgs(argv) {
  const o = { target: null, clicks: [], sizes: { ...SIZES }, screens: SCREENS, out: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) {
      if (o.target !== null) throw new Error(`one page at a time: "${a}" is a second one`);
      o.target = a;
      continue;
    }
    const v = argv[++i];
    if (v === undefined) throw new Error(`${a} needs a value`);
    if (a === '--click') o.clicks.push(v);
    else if (a === '--out') o.out = v;
    else if (a === '--only') {
      if (!Object.hasOwn(SIZES, v)) throw new Error('--only takes desktop or phone');
      o.sizes = { [v]: SIZES[v] };
    } else if (a === '--size') {
      const m = /^(\d{3,4})x(\d{3,4})$/.exec(v);
      if (!m) throw new Error('--size looks like 1920x1080');
      o.sizes = { [v]: { width: Number(m[1]), height: Number(m[2]), scale: 1, mobile: false } };
    } else if (a === '--screens') {
      if (!/^([1-9]|1\d|20)$/.test(v)) throw new Error('--screens takes a number from 1 to 20');
      o.screens = Number(v);
    } else throw new Error(`unknown option ${a}`);
  }
  if (o.target === null) throw new Error('name the page');
  return o;
}

// An address as it is, or a page on disk. Without this, "index.html" reads as a host name.
export function addressOf(target, cwd = process.cwd()) {
  if (/^(https?|file):\/\//i.test(target)) return target;
  if (/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?([/?#]|$)/i.test(target)) return `http://${target}`;
  const path = resolve(cwd, target);
  if (!existsSync(path)) throw new Error(`no such page: ${target}`);
  return pathToFileURL(path).href;
}

// The browser the user named, then one they have, then the one they let us download.
export function findBrowser(env = process.env, platform = process.platform, has = existsSync) {
  if (env.MELLU_BROWSER) return has(env.MELLU_BROWSER) ? env.MELLU_BROWSER : null;
  return installed(env, platform, has) ?? ownBrowser(env);
}

function installed(env, platform, has) {
  if (platform === 'win32') {
    const roots = [env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA].filter(Boolean);
    return ['Google\\Chrome\\Application\\chrome.exe', 'Microsoft\\Edge\\Application\\msedge.exe', 'Chromium\\Application\\chrome.exe']
      .flatMap((p) => roots.map((r) => `${r}\\${p}`)).find(has) ?? null;
  }
  if (platform === 'darwin') {
    return ['Google Chrome', 'Microsoft Edge', 'Chromium', 'Brave Browser']
      .flatMap((n) => ['', env.HOME ?? ''].map((h) => `${h}/Applications/${n}.app/Contents/MacOS/${n}`)).find(has) ?? null;
  }
  return ['google-chrome', 'google-chrome-stable', 'microsoft-edge', 'microsoft-edge-stable', 'chromium', 'chromium-browser']
    .flatMap((n) => (env.PATH ?? '').split(delimiter).filter(Boolean).map((d) => `${d}/${n}`)).find(has) ?? null;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Waits for `p`, but no longer than `ms`. The timer is cleared: left running, it kept this
// script alive for 15 seconds after the last picture was saved.
const within = (p, ms) => new Promise((r) => { const t = setTimeout(r, ms); p.then(() => { clearTimeout(t); r(); }); });

// The browser's own protocol: JSON messages, each ended by a zero byte, on pipes 3 and 4.
function connect(child) {
  const waiting = new Map();
  const heard = new Map();
  let n = 0;
  let rest = Buffer.alloc(0);
  const fail = (e) => { for (const w of waiting.values()) w.reject(e); waiting.clear(); };
  child.stdio[4].on('data', (chunk) => {
    rest = Buffer.concat([rest, chunk]);
    for (let at; (at = rest.indexOf(0)) >= 0;) {
      const m = JSON.parse(rest.subarray(0, at).toString('utf8'));
      rest = rest.subarray(at + 1);
      if (m.id) {
        const w = waiting.get(m.id);
        waiting.delete(m.id);
        if (m.error) w?.reject(new Error(m.error.message)); else w?.resolve(m.result);
      } else heard.get(m.method)?.(m.params, m.sessionId);
    }
  });
  // A browser that quits breaks its pipes first, and "read ECONNRESET" tells nobody that.
  const closed = () => fail(new Error(`the browser could not start, or closed${process.platform === 'linux'
    ? '. Linux may lack a library it needs; Chrome or Chromium from the package manager brings them' : ''}`));
  child.stdio[3].on('error', closed);
  child.stdio[4].on('error', closed);
  child.on('error', fail);
  child.on('exit', closed);
  return {
    on: (method, f) => heard.set(method, f),
    send: (method, params = {}, sessionId) => new Promise((resolve, reject) => {
      waiting.set(++n, { resolve, reject });
      child.stdio[3].write(`${JSON.stringify({ id: n, method, params, sessionId })}\0`);
    }),
  };
}

// --- run inside the page ------------------------------------------------------------------
// What scrolls: the page, or the large box inside it that an app scrolls instead.
const SCROLLER = `(() => {
  const d = document.scrollingElement
  if (d.scrollHeight > d.clientHeight + 4) return d
  const boxes = [...document.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 40 &&
    /auto|scroll/.test(getComputedStyle(e).overflowY) && e.clientWidth * e.clientHeight > innerWidth * innerHeight * 0.4)
  return boxes.sort((a, b) => b.clientHeight * b.clientWidth - a.clientHeight * a.clientWidth)[0] ?? d
})()`;

const PROBLEMS = `(() => {
  const out = []
  const name = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\\s+/)[0] : '')
  const wide = document.documentElement.clientWidth
  if (!document.querySelector('meta[name=viewport]')) out.push('no viewport tag, so a phone shows the computer layout shrunk')
  else if (document.scrollingElement.scrollWidth > wide + 1) {
    const worst = [...document.body.querySelectorAll('*')].map((e) => [e, e.getBoundingClientRect().right]).filter(([, r]) => r > wide + 1).sort((a, b) => b[1] - a[1])[0]
    out.push('scrolls sideways: ' + (document.scrollingElement.scrollWidth - wide) + 'px wider than the screen' + (worst ? ', because of ' + name(worst[0]) : ''))
  }
  for (const i of document.images) if (i.complete && !i.naturalWidth && i.getAttribute('src')) out.push('picture missing: ' + i.getAttribute('src').slice(0, 120))
  return out
})()`;

// Thai on the page, when there is any: what breaks it that a picture may not show to someone who
// does not read it. The rules are in reference/thai.md.
const THAI = `(() => {
  const thai = /[\\u0E01-\\u0E5B]/
  const name = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\\s+/)[0] : '')
  const own = (e) => [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join('')
  const found = [...document.body.querySelectorAll('*')].filter((e) => !/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(e.tagName) && e.getClientRects().length && thai.test(own(e)))
  if (!found.length) return null
  const out = []
  const say = (is, what) => { const bad = found.filter(is); if (bad.length) out.push('Thai text ' + what + ': ' + [...new Set(bad.map(name))].slice(0, 3).join(', ')) }
  const style = new Map(found.map((e) => [e, getComputedStyle(e)]))
  say((e) => !/^th\\b/i.test(e.closest('[lang]')?.lang ?? ''), 'is not marked as Thai (lang="th")')
  say((e) => parseFloat(style.get(e).letterSpacing), 'has letter spacing, which pulls it apart')
  say((e) => parseFloat(style.get(e).lineHeight) / parseFloat(style.get(e).fontSize) < 1.3, 'has lines too close together, so its marks touch or are cut off')
  say((e) => style.get(e).wordBreak === 'break-all', 'may break in the middle of a word (word-break: break-all)')
  // Drawn by a font of the page or by another one? Only the browser knows: see thaiFonts.
  const families = new Set([...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/["']/g, '')))
  const seen = new Set()
  for (const e of found) {
    const first = style.get(e).fontFamily.split(',')[0].replace(/["']/g, '').trim()
    if (!families.has(first) || seen.has(first) || /[a-z]/i.test(own(e)) || e.childElementCount) continue
    seen.add(first)
    e.setAttribute('data-mellu-thai', first)
  }
  return { out, fonts: [...seen] }
})()`;

/** The page's own fonts that have no Thai letters, so the browser drew those with another. */
async function thaiFonts(page, fonts) {
  if (!fonts.length) return [];
  await page('DOM.enable');
  await page('CSS.enable');
  const { root } = await page('DOM.getDocument');
  const missing = [];
  for (const font of fonts) {
    const { nodeId } = await page('DOM.querySelector', { nodeId: root.nodeId, selector: `[data-mellu-thai="${CSS_TEXT(font)}"]` });
    if (!nodeId) continue;
    const { fonts: used } = await page('CSS.getPlatformFontsForNode', { nodeId });
    if (used.length && !used.some((f) => f.isCustomFont)) missing.push(`Thai text is drawn in ${used[0].familyName}, because ${font} has no Thai letters`);
  }
  return missing;
}
const CSS_TEXT = (s) => s.replace(/["\\]/g, '\\$&');

const clickOn = (what) => `(() => {
  const what = ${JSON.stringify(what)}
  const shown = (e) => e.getClientRects().length > 0
  let hit = null
  try { hit = [...document.querySelectorAll(what)].find(shown) } catch { /* words, not a selector */ }
  const words = (e) => (e.getAttribute('aria-label') || e.value || e.innerText || '').trim().toLowerCase()
  const all = [...document.querySelectorAll('button, a, [role=button], [role=tab], [role=menuitem], summary, label, input[type=submit], input[type=button]')].filter(shown)
  hit ??= all.find((e) => words(e) === what.toLowerCase()) ?? all.find((e) => words(e).includes(what.toLowerCase()))
  if (!hit) return false
  hit.scrollIntoView({ block: 'center', behavior: 'instant' })
  hit.click()
  return true
})()`;

// --- the pictures -------------------------------------------------------------------------
async function shoot(browser, name, size, o, address, dir) {
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
  const page = (method, params) => browser.send(method, params, sessionId);
  const run = async (expression) => {
    const r = await page('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const problems = new Set();
  let loaded = () => {};
  const done = new Promise((r) => { loaded = r; });
  const mine = (f) => (p, s) => { if (s === sessionId) f(p); };
  browser.on('Page.loadEventFired', mine(() => loaded()));
  browser.on('Runtime.exceptionThrown', mine((p) => problems.add(`error on the page: ${(p.exceptionDetails.exception?.description ?? p.exceptionDetails.text).split('\n')[0]}`)));
  browser.on('Runtime.consoleAPICalled', mine((p) => {
    if (p.type === 'error') problems.add(`error on the page: ${p.args.map((a) => a.value ?? a.description ?? '').join(' ').split('\n')[0].slice(0, 200)}`);
  }));
  browser.on('Network.responseReceived', mine((p) => {
    if (p.response.status >= 400 && !/favicon/.test(p.response.url)) problems.add(`file missing or refused (${p.response.status}): ${p.response.url.slice(0, 160)}`);
  }));
  // An alert would stop the page, and the picture with it.
  browser.on('Page.javascriptDialogOpening', mine((p) => {
    problems.add(`the page opened a pop-up: ${p.message.slice(0, 120)}`);
    void page('Page.handleJavaScriptDialog', { accept: true }).catch(() => {});
  }));
  await Promise.all(['Page.enable', 'Runtime.enable', 'Network.enable'].map((m) => page(m)));
  await page('Emulation.setDeviceMetricsOverride', { width: size.width, height: size.height, deviceScaleFactor: size.scale, mobile: size.mobile });
  if (size.mobile) await page('Emulation.setTouchEmulationEnabled', { enabled: true });

  const { errorText } = await page('Page.navigate', { url: address });
  if (errorText) {
    throw new Error(/CONNECTION_REFUSED/.test(errorText)
      ? `nothing answers at ${address} - start the site first, then run this again`
      : `could not open ${address}: ${errorText}`);
  }
  // A page that keeps loading, such as one with a live feed, is pictured as it stands.
  await within(done, 15_000);
  await run('document.fonts.ready.then(() => true)');
  await sleep(600);

  const files = [];
  const save = async () => {
    const { data } = await page('Page.captureScreenshot', { format: 'png' });
    const file = join(dir, `${name}-${files.length + 1}.png`);
    writeFileSync(file, Buffer.from(data, 'base64'));
    files.push(file);
  };
  let screens = 1;
  if (o.clicks.length) {
    for (const c of o.clicks) {
      if (!(await run(clickOn(c)))) throw new Error(`nothing to click that says "${c}", at ${name} size`);
      await sleep(700);
    }
    await save();
  } else {
    const { full, view } = await run(`(() => { const s = ${SCROLLER}; return { full: s.scrollHeight, view: s.clientHeight } })()`);
    screens = Math.max(1, Math.ceil((full - 4) / view));
    for (let i = 0; i < Math.min(screens, o.screens); i++) {
      // Scrolled for real, not captured past the edge: what fades in on scroll then shows.
      if (i) { await run(`(${SCROLLER}).scrollTo({ top: ${i * view}, behavior: 'instant' })`); await sleep(500); }
      await save();
    }
  }
  for (const p of await run(PROBLEMS)) problems.add(p);
  const thai = await run(THAI);
  for (const p of thai ? [...thai.out, ...await thaiFonts(page, thai.fonts).catch(() => [])] : []) problems.add(p);
  await browser.send('Target.closeTarget', { targetId });
  return { files, screens, problems: [...problems], hasThai: thai !== null };
}

export async function shots(o, { cwd = process.cwd(), exe = findBrowser() } = {}) {
  const address = addressOf(o.target, cwd);
  if (!exe) throw Object.assign(new Error('no Chrome or Edge found on this computer'), { code: 'NO_BROWSER' });
  const dir = resolve(cwd, o.out ?? OUT);
  mkdirSync(dir, { recursive: true });
  if (!o.out) {
    // Ours alone: kept out of every saved version, and emptied so an old picture is never
    // taken for the page as it is now. A folder the caller named is left as it is.
    writeFileSync(join(dir, '.gitignore'), '# Mellu.mate: pictures Claude took to check a page.\n*\n');
    for (const f of readdirSync(dir)) if (/^(desktop|phone|\d+x\d+)-\d+\.png$/.test(f)) rmSync(join(dir, f));
  }
  const profile = mkdtempSync(join(tmpdir(), 'mellu-shot-'));
  const child = spawn(exe, ['--headless=new', '--remote-debugging-pipe', `--user-data-dir=${profile}`, '--no-first-run',
    '--no-default-browser-check', '--hide-scrollbars', '--mute-audio', '--disable-extensions', '--disable-sync',
    // Chrome refuses to run its sandbox as root, which is how containers run.
    ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []), 'about:blank'],
  { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'], windowsHide: true });
  const gone = new Promise((r) => { child.once('exit', r); child.once('error', r); });
  const timer = setTimeout(() => child.kill(), LIMIT_MS);
  try {
    const browser = connect(child);
    const out = {};
    for (const [name, size] of Object.entries(o.sizes)) out[name] = { size, ...(await shoot(browser, name, size, o, address, dir)) };
    await browser.send('Browser.close').catch(() => {});
    return { address, out };
  } finally {
    await within(gone, 3000);
    clearTimeout(timer);
    child.kill();
    // Windows holds the files a moment after the browser ends.
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* the system clears it */ }
  }
}

const INSTALL = 'this Linux runs a browser only if it is installed the usual way: Chrome, from https://www.google.com/chrome';

async function fetchBrowser() {
  if (!canRun()) { console.error(`shot: ${INSTALL}`); return 1; }
  try {
    const { version, dir } = await getBrowser();
    console.log(`Ready: version ${version}, in ${dir}. It is used only to check pages, and deleting that folder removes it.`);
    return 0;
  } catch (e) { console.error(`shot: ${e.message}`); return 1; }
}

async function main() {
  if (process.argv[2] === '--get-browser') return fetchBrowser();
  let o;
  try { o = parseArgs(process.argv.slice(2)); } catch (e) { console.error(`${e.message}\n${USAGE}`); return 2; }
  try {
    const { address, out } = await shots(o);
    console.log(`Pictures of ${address}:`);
    for (const [name, r] of Object.entries(out)) {
      const cut = r.screens > r.files.length ? ` The page is ${r.screens} screens tall: --screens ${Math.min(20, r.screens)} for the rest.` : '';
      console.log(`\n${name}, ${r.size.width}x${r.size.height}.${cut}`);
      for (const f of r.files) console.log(`  ${relative(process.cwd(), f).startsWith('..') ? f : relative(process.cwd(), f).replaceAll('\\', '/')}`);
      for (const p of r.problems.slice(0, 8)) console.log(`  PROBLEM: ${p}`);
    }
    if (Object.values(out).some((r) => r.hasThai)) {
      console.log(`\nThere is Thai on this page. Read its words and where its lines break: ${join(dirname(fileURLToPath(import.meta.url)), '..', 'reference', 'thai.md').replaceAll('\\', '/')}`);
    }
    console.log('\nNothing is checked until you Read the pictures. Look for text cut off or overlapping, ' +
      'uneven gaps, things out of line, and text that is hard to read.');
    return 0;
  } catch (e) {
    console.error(`shot: ${e.message}`);
    if (e.code !== 'NO_BROWSER') return 1;
    console.error('Use a browser tool for now. In the desktop app\'s built-in browser the picture is as small as ' +
      'the panel, so say which details you could not see.');
    if (!canRun()) {
      if (mayOffer()) console.error(`Tell the user once: to check pages properly Claude needs Chrome, and ${INSTALL}.`);
    } else if (mayOffer()) {
      console.error(`\nOFFER, once, at the end of your reply, in the user's language: to check pages properly Claude needs ` +
        `a small browser that runs in the background. It is free, from Google, ${SIZE}, kept in a folder of its own, ` +
        'and their usual browser is not touched. Ask whether to download it. Only after a clear yes, run:\n' +
        `  node "${fileURLToPath(import.meta.url).replaceAll('\\', '/')}" --get-browser\n` +
        'Installing Chrome or Edge themselves works as well. If they say no, do not ask again.');
    }
    return 3;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main();
