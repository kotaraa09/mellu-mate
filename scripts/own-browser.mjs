// A browser of our own for a computer with no Chrome or Edge: a Mac with Safari alone, or a
// Linux computer with Firefox alone. shot.mjs and the bundled Playwright speak to Chrome and
// its relatives only, so there Claude could not look at a page at all.
//
// It is Google's "chrome-headless-shell", the Chrome made for testing, with no window. It is
// downloaded only by `node shot.mjs --get-browser`, which Claude runs after the user says yes,
// and goes in a folder of its own: it is not the user's browser, does not become their default,
// and deleting the folder removes all of it.
//
// No dependencies: node: builtins only, same rule as verify.mjs. The zip reader below is why:
// Linux does not always come with a program that opens one.
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import { inflateRawSync } from 'node:zlib';

const LIST = 'https://googlechromelabs.github.io/chrome-for-testing/last-known-good-versions-with-downloads.json';
// The one place the list may send us. Anything else is refused, whatever the list says.
const SOURCE = 'https://storage.googleapis.com/chrome-for-testing-public/';
const NAME = 'chrome-headless-shell';
// Measured on 2026-12-17 for version 159, across all the systems it comes for.
export const SIZE = '100-125 MB to download, and 210-290 MB on disk';

export const browserDir = (env = process.env) => env.MELLU_BROWSER_DIR || join(homedir(), '.claude', 'mellu-browser');

// The downloaded browser, or null. installed.json is written last, so a download cut short is
// never taken for a browser.
export function ownBrowser(env = process.env) {
  try {
    const dir = browserDir(env);
    const exe = join(dir, JSON.parse(readFileSync(join(dir, 'installed.json'), 'utf8')).exe);
    return existsSync(exe) ? exe : null;
  } catch { return null; }
}

export function platformOf(platform = process.platform, arch = process.arch) {
  return {
    'darwin arm64': 'mac-arm64', 'darwin x64': 'mac-x64', 'linux x64': 'linux64', 'linux arm64': 'linux-arm64',
    'win32 x64': 'win64', 'win32 arm64': 'win64', 'win32 ia32': 'win32',
  }[`${platform} ${arch}`] ?? null;
}

// Ubuntu 23.10 and later let only installed programs shut a web page in a box of its own, so a
// browser unpacked in a folder refuses to start there ("No usable sandbox!", on GitHub's
// Ubuntu, 2026-12-17). Starting it without the box would work, and would leave the computer
// open to whatever a page loads. So it is not offered there; Chrome installed the usual way is
// let through.
const USERNS = '/proc/sys/kernel/apparmor_restrict_unprivileged_userns';
export function canRun(platform = process.platform, read = (f) => readFileSync(f, 'utf8')) {
  if (!platformOf(platform)) return false;
  if (platform !== 'linux') return true;
  try { return read(USERNS).trim() !== '1'; } catch { return true; }
}

// Writes the files of a zip into `dir`. Only what these archives use: stored or deflated files,
// no encryption, no links. A name that would land outside `dir` stops it.
export function unzip(zip, dir) {
  const end = zip.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1'));
  if (end < 0) throw new Error('the download is not a zip file');
  const root = resolve(dir);
  let at = zip.readUInt32LE(end + 16);
  for (let left = zip.readUInt16LE(end + 10); left > 0; left--) {
    const method = zip.readUInt16LE(at + 10);
    const packed = zip.readUInt32LE(at + 20);
    const nameLength = zip.readUInt16LE(at + 28);
    const mode = zip.readUInt32LE(at + 38) >>> 16;
    const start = zip.readUInt32LE(at + 42);
    const name = zip.toString('utf8', at + 46, at + 46 + nameLength);
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
    const to = resolve(root, name);
    if (!to.startsWith(root + sep)) throw new Error(`the zip names a file outside its folder: ${name}`);
    if (name.endsWith('/')) { mkdirSync(to, { recursive: true }); continue; }
    if ((mode & 0o170000) === 0o120000 || (method !== 0 && method !== 8)) throw new Error(`cannot unpack ${name}`);
    const from = start + 30 + zip.readUInt16LE(start + 26) + zip.readUInt16LE(start + 28);
    const body = zip.subarray(from, from + packed);
    mkdirSync(dirname(to), { recursive: true });
    writeFileSync(to, method === 8 ? inflateRawSync(body) : body);
    if (mode & 0o111 && process.platform !== 'win32') chmodSync(to, 0o755);
  }
}

// Downloads it. `get` is fetch, or a stand-in from a test.
export async function getBrowser({ env = process.env, get = fetch, platform = platformOf(), say = console.log } = {}) {
  if (!platform) throw new Error(`Google has no such browser for this computer (${process.platform} ${process.arch})`);
  const ask = async (url) => {
    let r;
    try { r = await get(url); } catch (e) {
      throw new Error(`could not reach ${new URL(url).host} (${e.cause?.code ?? e.message}). A company network may block it; installing Chrome or Edge works as well`);
    }
    if (!r.ok) throw new Error(`${new URL(url).host} answered ${r.status}`);
    return r;
  };
  const stable = (await (await ask(LIST)).json()).channels.Stable;
  const url = stable.downloads[NAME]?.find((d) => d.platform === platform)?.url;
  if (!url?.startsWith(SOURCE)) throw new Error(`no download for ${platform} at ${SOURCE}`);
  const r = await ask(url);
  say(`Downloading Chrome for testing ${stable.version} from Google (${Math.round(Number(r.headers.get('content-length') ?? 0) / 1048576)} MB)...`);
  const zip = Buffer.from(await r.arrayBuffer());
  // Google's storage sends the file's checksum beside it: a download cut short or changed on
  // the way is thrown away before anything in it is unpacked.
  const md5 = /md5=([^,\s]+)/.exec(r.headers.get('x-goog-hash') ?? '')?.[1];
  if (!md5 || createHash('md5').update(zip).digest('base64') !== md5) throw new Error('the download arrived damaged; run it again');

  const dir = browserDir(env);
  const fresh = join(dir, `new-${process.pid}`);
  const version = String(stable.version).replace(/[^\d.]/g, '');
  try {
    unzip(zip, fresh);
    const exe = join(`${NAME}-${platform}`, platform.startsWith('win') ? `${NAME}.exe` : NAME);
    if (!existsSync(join(fresh, exe))) throw new Error('the download has no browser in it');
    rmSync(join(dir, 'installed.json'), { force: true });
    for (const old of readdirSync(dir)) if (/^\d[\d.]*$/.test(old)) rmSync(join(dir, old), { recursive: true, force: true, maxRetries: 5 });
    renameSync(fresh, join(dir, version));
    writeFileSync(join(dir, 'installed.json'), `${JSON.stringify({ version, exe: join(version, exe) })}\n`);
  } finally { rmSync(fresh, { recursive: true, force: true, maxRetries: 5 }); }
  return { version, dir, exe: ownBrowser(env) };
}

// Whether to offer it now. Once, and again only after a month: somebody who said no is not
// asked at every change of a page. Within the hour it is the same question, so a second run
// before Claude has asked does not lose it.
export function mayOffer(env = process.env, now = Date.now()) {
  const file = join(browserDir(env), 'offered');
  try {
    const age = now - statSync(file).mtimeMs;
    if (age > 3_600_000 && age < 30 * 86_400_000) return false;
    if (age <= 3_600_000) return true;
  } catch { /* never offered */ }
  try { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, ''); } catch { /* then it is offered again */ }
  return true;
}
