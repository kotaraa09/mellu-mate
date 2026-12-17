#!/usr/bin/env node
// What Blast Radius keeps before something is gone: a trash for deleted files, and a copy of
// a database before a command that wipes it. Mellu.mate's own, not part of the original mod.
//
//   node kept.mjs where              can this database be copied? {root, cwd, hint} on stdin
//   node kept.mjs copy               copy it, the same on stdin
//   node kept.mjs trash              move {root, paths, files, bytes} (stdin) to the trash
//   node kept.mjs list <project>     what is kept for this project, newest first
//   node kept.mjs restore <project> <id>
//   node kept.mjs empty <project>    delete all of it for good
//
// Every answer is one line of JSON. None holds a password or a connection address: those come
// from .env, go to pg_dump through its environment, and are never printed.
//
// Kept in ~/.claude/mellu-kept/<project>/, outside the project, so a copy of customers' data
// is never committed, deployed or scanned. A file can only be moved within one drive, so for a
// project on another drive the trash is in its own .claude/mellu-kept/, which ignores itself
// in git. The record of it stays in the home folder.
//
// Restoring never overwrites: a file goes back beside whatever took its place, and a database
// is copied as it is now before the old copy goes back.
//
// No dependencies: node: builtins only, same rule as Mellu.mate's own scripts.
import {
  chmodSync, closeSync, copyFileSync, createReadStream, createWriteStream, existsSync, mkdirSync, openSync, readFileSync,
  readSync, readdirSync, realpathSync, renameSync, rmSync, statSync, writeFileSync, writeSync,
} from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { basename, dirname, extname, isAbsolute, join, parse, resolve, sep } from 'node:path';

// MELLU_KEPT_DIR exists for the tests, which must not write to a real home.
const home = () => process.env.MELLU_KEPT_DIR || join(homedir(), '.claude', 'mellu-kept');
const isWindows = process.platform === 'win32';

const real = (p) => { try { return realpathSync.native(p); } catch { return resolve(p); } };
// A link by its own place, not by what it points at: deleting a link leaves the rest alone.
const place = (p) => join(real(dirname(p)), basename(p));
const fold = (p) => (isWindows ? p.toLowerCase() : p);
const isInside = (child, parent) => fold(child) === fold(parent) || fold(child).startsWith(fold(parent.endsWith(sep) ? parent : parent + sep));

function shelf(root) {
  const at = real(root);
  return join(home(), `${basename(at).replace(/[^\w.-]/g, '_') || 'project'}-${createHash('sha256').update(fold(at)).digest('hex').slice(0, 8)}`);
}
const localShelf = (root) => join(real(root), '.claude', 'mellu-kept');

const newId = () => `${new Date().toISOString().slice(0, 19).replace(/\D/g, '')}-${randomBytes(3).toString('hex')}`;

function writeEntry(root, entry) {
  const dir = join(shelf(root), entry.id);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  writeFileSync(join(dir, 'entry.json'), JSON.stringify(entry, null, 2) + '\n', { mode: 0o600 });
}

export function list(root) {
  let ids;
  try { ids = readdirSync(shelf(root)); } catch { return []; }
  return ids.map((id) => {
    try {
      const entry = JSON.parse(readFileSync(join(shelf(root), id, 'entry.json'), 'utf8'));
      return entry.id === id && existsSync(entry.store) ? entry : null;
    } catch { return null; }
  }).filter(Boolean).sort((a, b) => b.at - a.at || b.id.localeCompare(a.id));
}

// --- the trash ------------------------------------------------------------------------------
// A dev server or an editor holds a folder open for a moment; Windows then refuses the move.
function move(from, to) {
  for (let tries = 0; ; tries++) {
    try { renameSync(from, to); return; } catch (e) {
      if (!isWindows || !['EPERM', 'EBUSY', 'EACCES'].includes(e.code) || tries === 4) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
    }
  }
}

const whyNot = (e) => ({
  EPERM: 'another program has it open', EBUSY: 'another program has it open', EACCES: 'another program has it open, or it is protected',
  EXDEV: 'it is on another drive', ENOSPC: 'the disk is full', ENOENT: 'it is not there any more',
})[e.code] ?? String(e.message).slice(0, 200);

export function trash(root, paths, { files = null, bytes = null } = {}) {
  // A name inside one that is also listed goes with it.
  const all = [...new Set(paths.map((p) => resolve(root, p)))];
  const wanted = all.filter((p) => !all.some((q) => q !== p && isInside(place(p), place(q))));
  if (!wanted.length) return { ok: false, why: 'there is nothing to move' };
  // By the folder each one really is: it may come under a short Windows name or through a link.
  const keepOut = [real(root), real(home()), localShelf(root)];
  for (const p of wanted) {
    if (p === parse(p).root || keepOut.some((k) => isInside(k, real(p)) || isInside(k, place(p)))) {
      return { ok: false, why: `${basename(p) || p} is too big a folder to move: this project is inside it` };
    }
  }
  const id = newId();
  // Every item in one place, the first of the two that is on the same drive.
  const tryIn = (store) => {
    mkdirSync(store, { recursive: true, mode: 0o700 });
    const moved = [];
    try {
      for (const from of wanted) {
        const to = join(store, `${moved.length}-${basename(from)}`);
        move(from, to);
        moved.push({ from, stored: basename(to) });
      }
      return moved;
    } catch (e) {
      // All or nothing: half a folder in the trash is worse than an error.
      for (const m of moved.reverse()) move(join(store, m.stored), m.from);
      rmSync(store, { recursive: true, force: true });
      throw e;
    }
  };
  let store = join(shelf(root), id, 'files');
  let items;
  try {
    try { items = tryIn(store); } catch (e) {
      if (e.code !== 'EXDEV') throw e;
      store = join(localShelf(root), id);
      mkdirSync(localShelf(root), { recursive: true });
      writeFileSync(join(localShelf(root), '.gitignore'), '*\n');
      items = tryIn(store);
    }
  } catch (e) {
    rmSync(join(shelf(root), id), { recursive: true, force: true });
    return { ok: false, why: whyNot(e) };
  }
  const names = items.map((i) => basename(i.from));
  const name = names.length > 2 ? `${names[0]} and ${names.length - 1} more` : names.join(' and ');
  const entry = { id, kind: 'trash', name, at: Date.now(), files, bytes, store, items };
  writeEntry(root, entry);
  return { ok: true, id, name };
}

// dist -> dist (put back), notes.txt -> notes (put back).txt: never over what is there now.
function freeName(path) {
  if (!existsSync(path)) return path;
  const ext = extname(path);
  for (let n = 1; ; n++) {
    const tried = join(dirname(path), `${basename(path, ext)} (put back${n > 1 ? ` ${n}` : ''})${ext}`);
    if (!existsSync(tried)) return tried;
  }
}

function restoreTrash(root, entry) {
  const beside = [];
  for (const item of entry.items) {
    const from = join(entry.store, item.stored);
    if (!existsSync(from)) continue; // an earlier try got this far
    const to = freeName(item.from);
    mkdirSync(dirname(to), { recursive: true });
    move(from, to);
    if (to !== item.from) beside.push(basename(to));
  }
  drop(root, entry);
  return { ok: true, said: beside.length ? `Put back as ${beside.join(', ')}, because something new has the old name.` : `${entry.name} is back where it was.` };
}

// Only what this script made: the store named in a record is checked before it is deleted.
function drop(root, entry) {
  if (isInside(entry.store, shelf(root)) || isInside(entry.store, localShelf(root))) rmSync(entry.store, { recursive: true, force: true });
  rmSync(join(shelf(root), entry.id), { recursive: true, force: true });
}

export function empty(root) {
  const entries = list(root);
  for (const entry of entries) drop(root, entry);
  return { ok: true, count: entries.length };
}

// --- finding the database -------------------------------------------------------------------
const readText = (p) => { try { return readFileSync(p, 'utf8'); } catch { return ''; } };

// The same rules as Mellu.mate's scripts/env.mjs: `export` allowed, a quoted value ends at its
// quote, and " #" starts a comment in a bare one.
function envFile(path) {
  const out = {};
  for (const line of readText(path).split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m) continue;
    const quoted = m[2].match(/^(['"])([\s\S]*?)\1/);
    out[m[1]] = quoted ? quoted[2] : m[2].split(/\s+#/)[0].trim();
  }
  return out;
}
// What the tool itself would see: the environment first, then the nearest file.
function settings(cwd, files = ['.env.local', '.env.development.local', '.env.development', '.env']) {
  return Object.assign({}, ...files.map((f) => envFile(join(cwd, f))).reverse(), process.env);
}
const URL_NAMES = ['DATABASE_URL', 'POSTGRES_URL', 'DIRECT_URL', 'POSTGRES_URL_NON_POOLING', 'DB_URL', 'TURSO_DATABASE_URL'];

const firstThere = (paths) => paths.find((p) => { try { return statSync(p).isFile(); } catch { return false; } });

// An address from .env or the command: { engine, file } or { engine, ...connection }, or null.
function fromAddress(value, bases) {
  const v = String(value ?? '').trim();
  if (!v || /[$<>]/.test(v)) return null;
  if (/^(file|sqlite3?):/i.test(v) || /\.(db|db3|sqlite3?)(\?|$)/i.test(v) && !/^\w+:\/\//.test(v)) {
    let p = v.replace(/^(file|sqlite3?):/i, '').split('?')[0];
    p = p.replace(/^\/\/\/(?=[A-Za-z]:)/, '').replace(/^\/\/\//, v.startsWith('sqlite') ? '' : '/').replace(/^\/\//, '');
    if (!p || p === ':memory:') return null;
    const file = isAbsolute(p) ? firstThere([p]) : firstThere(bases.map((b) => join(b, p)));
    return file ? { engine: 'sqlite', file } : null;
  }
  let u;
  try { u = new URL(v); } catch { return null; }
  if (/^postgres(ql)?(\+\w+)?:$/.test(u.protocol)) {
    return {
      engine: 'postgres', host: u.hostname || 'localhost', port: u.port || '5432', user: decodeURIComponent(u.username) || 'postgres',
      password: decodeURIComponent(u.password), database: decodeURIComponent(u.pathname.slice(1)) || 'postgres', sslmode: u.searchParams.get('sslmode'),
    };
  }
  const engine = { 'mysql:': 'mysql', 'mariadb:': 'mysql', 'mongodb:': 'mongodb', 'mongodb+srv:': 'mongodb', 'redis:': 'redis', 'rediss:': 'redis', 'libsql:': 'libsql' }[u.protocol];
  return engine ? { engine, host: u.hostname, database: decodeURIComponent(u.pathname.slice(1)) } : null;
}

// What the command works on, from what it says and from the project's own settings.
// hint: { file } | { address } | { variable } | { tool } - see hooks/data-risk.mjs.
export function findDatabase(cwd, hint) {
  if (!hint) return null;
  if (hint.file) return fromAddress(`file:${hint.file}`, [cwd]);
  if (hint.address) return fromAddress(hint.address, [cwd]);
  if (hint.variable) return fromAddress(settings(cwd)[hint.variable], [cwd]);

  if (hint.tool === 'supabase-local') {
    const port = readText(join(cwd, 'supabase', 'config.toml')).match(/^\[db\][^[]*?^\s*port\s*=\s*(\d+)/ms)?.[1] ?? '54322';
    return { engine: 'postgres', host: '127.0.0.1', port, user: 'postgres', password: 'postgres', database: 'postgres' };
  }
  if (hint.tool === 'prisma') {
    const schema = firstThere([join(cwd, 'prisma', 'schema.prisma'), join(cwd, 'schema.prisma'), join(cwd, 'prisma', 'schema', 'schema.prisma')]);
    const source = schema ? readText(schema).match(/datasource\s+\w+\s*\{[^}]*\}/)?.[0] ?? '' : '';
    const bases = [...(schema ? [dirname(schema)] : []), cwd];
    const literal = source.match(/^\s*url\s*=\s*"([^"]+)"/m)?.[1];
    if (literal) return fromAddress(literal, bases);
    const name = source.match(/^\s*url\s*=\s*env\("([^"]+)"\)/m)?.[1] ?? 'DATABASE_URL';
    const env = { ...envFile(join(cwd, 'prisma', '.env')), ...settings(cwd, ['.env']) };
    return fromAddress(env[name], bases);
  }
  if (hint.tool === 'laravel') {
    const env = settings(cwd, ['.env']);
    if ((env.DB_CONNECTION ?? 'sqlite') === 'sqlite') {
      const file = env.DB_DATABASE ? resolve(cwd, env.DB_DATABASE) : join(cwd, 'database', 'database.sqlite');
      return firstThere([file]) ? { engine: 'sqlite', file } : null;
    }
    if (env.DB_CONNECTION === 'pgsql') {
      return fromAddress(env.DB_URL, [cwd]) ?? { engine: 'postgres', host: env.DB_HOST || '127.0.0.1', port: env.DB_PORT || '5432', user: env.DB_USERNAME || 'postgres', password: env.DB_PASSWORD ?? '', database: env.DB_DATABASE || 'laravel' };
    }
    return { engine: env.DB_CONNECTION, host: env.DB_HOST || '127.0.0.1', database: env.DB_DATABASE };
  }
  if (hint.tool === 'rails' && /adapter:\s*sqlite3/.test(readText(join(cwd, 'config', 'database.yml')))) {
    const file = firstThere([join(cwd, 'storage', 'development.sqlite3'), join(cwd, 'db', 'development.sqlite3')]);
    return file ? { engine: 'sqlite', file } : null;
  }
  const env = settings(cwd);
  for (const name of URL_NAMES) {
    const found = fromAddress(env[name], [cwd]);
    // "env-local": Docker's own data, which a database somewhere else is not part of.
    if (found && (hint.tool !== 'env-local' || isHere(found))) return found;
  }
  if (hint.tool === 'django') {
    const file = firstThere([join(cwd, 'db.sqlite3')]);
    return file ? { engine: 'sqlite', file } : null;
  }
  return null;
}

const ENGINES = { sqlite: 'SQLite', postgres: 'PostgreSQL', mysql: 'MySQL', mariadb: 'MySQL', mongodb: 'MongoDB', redis: 'Redis', libsql: 'Turso' };
const isHere = (db) => db.engine === 'sqlite' || ['localhost', '127.0.0.1', '::1', '[::1]', '0.0.0.0', 'host.docker.internal'].includes(db.host);
const nameOf = (db) => (db.engine === 'sqlite' ? basename(db.file) : db.database || ENGINES[db.engine] || db.engine);

const has = (cmd) => spawnSync(cmd, ['--version'], { stdio: 'ignore', windowsHide: true, timeout: 10_000 }).status === 0;
// A PostgreSQL running in Docker on this computer has pg_dump inside it, the right version too.
function container(db) {
  if (!isHere(db)) return null;
  const run = spawnSync('docker', ['ps', '--filter', `publish=${db.port}`, '--format', '{{.ID}}'], { encoding: 'utf8', windowsHide: true, timeout: 10_000 });
  return run.status === 0 ? run.stdout.split('\n')[0].trim() || null : null;
}

// { found, can, name, engine, isRemote, where, bytes, why }, for the warning to say.
export function where(cwd, hint) {
  const db = findDatabase(cwd, hint);
  if (!db) return { found: false, can: false };
  const out = { found: true, can: true, name: nameOf(db), engine: ENGINES[db.engine] ?? db.engine, isRemote: !isHere(db), where: isHere(db) ? 'on this computer' : `at ${db.host}` };
  if (db.engine === 'sqlite') return { ...out, bytes: statSync(db.file).size };
  if (db.engine !== 'postgres') return { ...out, can: false, why: `Mellu.mate cannot copy a ${out.engine} database yet` };
  if (!has('pg_dump') && !container(db)) return { ...out, can: false, why: 'this computer does not have pg_dump, the PostgreSQL copying tool' };
  return out;
}

// --- copying and restoring a database --------------------------------------------------------
const SIDE_FILES = ['-wal', '-shm', '-journal'];

// Opens the copy, so a half-written one is caught now and not on the day it is needed. Node 22
// and later can; on an older one the copy stands unchecked, and the record says so.
async function checkSqlite(file) {
  let sqlite;
  process.removeAllListeners('warning'); // "SQLite is an experimental feature"
  process.on('warning', () => {});
  try { sqlite = await import('node:sqlite'); } catch { return null; }
  const db = new sqlite.DatabaseSync(file);
  try { return Object.values(db.prepare('PRAGMA quick_check(1)').get())[0] === 'ok'; } finally { db.close(); }
}

const pgEnv = (db) => ({
  ...process.env, PGHOST: db.host, PGPORT: db.port, PGUSER: db.user, PGPASSWORD: db.password, PGDATABASE: db.database,
  ...(db.sslmode ? { PGSSLMODE: db.sslmode } : {}), PGCONNECT_TIMEOUT: '10',
});
const secretsOut = (text, db) => (db.password ? text.replaceAll(db.password, '***') : text);

// Runs a PostgreSQL tool, on this computer or inside the database's own container. All of them
// on one side: pg_dump decides, since a copy is read back by tools of its own version.
function pg(tool, args, db, { to, from } = {}) {
  const inside = !has('pg_dump') ? container(db) : null;
  // -e NAME alone hands over the value without writing it in the command.
  const argv = inside
    ? ['docker', 'exec', ...(from ? ['-i'] : []), '-e', 'PGPASSWORD', inside, tool, ...(tool === 'pg_restore' ? [] : ['-U', db.user, '-d', db.database]), ...args]
    : [tool, ...(tool === 'pg_restore' ? [] : ['-d', db.database]), ...args];
  return new Promise((done) => {
    const child = spawn(argv[0], argv.slice(1), { env: pgEnv(db), windowsHide: true, stdio: [from ? 'pipe' : 'ignore', to ? 'pipe' : 'ignore', 'pipe'] });
    let said = '';
    let written = Promise.resolve();
    child.stderr.on('data', (d) => { said = (said + d).slice(-4000); });
    if (to) {
      const file = createWriteStream(to, { mode: 0o600 });
      written = new Promise((ok, bad) => { file.on('close', ok); file.on('error', bad); });
      child.stdout.pipe(file);
    }
    if (from) { child.stdin.on('error', () => {}); createReadStream(from).pipe(child.stdin); }
    child.on('error', (e) => done({ ok: false, said: String(e.message) }));
    child.on('close', (code) => written.then(() => done({ ok: code === 0, said: secretsOut(said.trim(), db) }), (e) => done({ ok: false, said: whyNot(e) })));
  });
}
const lastLine = (said) => said.split('\n').map((l) => l.trim()).filter(Boolean).pop()?.slice(0, 200) ?? 'it gave no reason';

export async function copy(root, cwd, hint) {
  const db = findDatabase(cwd, hint);
  if (!db) return { ok: false, why: 'the database could not be found' };
  return copyOf(root, db, hint, cwd);
}

async function copyOf(root, db, hint, cwd) {
  const id = newId();
  const store = join(shelf(root), id, 'files');
  const fail = (why) => { rmSync(join(shelf(root), id), { recursive: true, force: true }); return { ok: false, why }; };
  let bytes = 0;
  let isChecked = true;
  try {
    mkdirSync(store, { recursive: true, mode: 0o700 });
    if (db.engine === 'sqlite') {
      const to = join(store, basename(db.file));
      copyFileSync(db.file, to);
      for (const s of SIDE_FILES) if (existsSync(db.file + s)) copyFileSync(db.file + s, to + s);
      if (!isWindows) chmodSync(to, 0o600);
      const ok = await checkSqlite(to).catch(() => false);
      if (ok === false) return fail('the copy could not be opened again. Stop your app, then try once more');
      isChecked = ok === true;
      bytes = statSync(to).size;
    } else if (db.engine === 'postgres') {
      const to = join(store, `${nameOf(db).replace(/[^\w.-]/g, '_')}.dump`);
      const run = await pg('pg_dump', ['--format=custom', '--no-password'], db, { to });
      if (!run.ok) return fail(`pg_dump stopped: ${lastLine(run.said)}`);
      bytes = statSync(to).size;
      // A dump always starts with these letters.
      if (readFileSync(to).subarray(0, 5).toString() !== 'PGDMP') return fail('pg_dump wrote something that is not a copy');
    } else return fail(`Mellu.mate cannot copy a ${ENGINES[db.engine] ?? db.engine} database yet`);
  } catch (e) { return fail(whyNot(e)); }
  const entry = {
    id, kind: 'database', name: nameOf(db), engine: db.engine, where: isHere(db) ? 'on this computer' : `at ${db.host}`,
    at: Date.now(), bytes, store, isChecked, cwd, hint,
    // Where it goes back to. Never the password: that is read from .env again.
    target: db.engine === 'sqlite' ? { file: db.file } : { host: db.host, port: db.port, database: db.database },
  };
  // An address typed into the command can hold a password, so it is not written down.
  if (hint?.address && db.engine !== 'sqlite') delete entry.hint;
  writeEntry(root, entry);
  return { ok: true, id, name: entry.name, bytes, where: entry.where, isChecked };
}

// Blanks the setting in the file's first lines, in place: a large copy is not read whole, and
// the rows further down, which could hold the same words, are not looked at.
function withoutNewSettings(file) {
  const fd = openSync(file, 'r+');
  try {
    const head = Buffer.alloc(4096);
    const text = head.subarray(0, readSync(fd, head, 0, head.length, 0)).toString('latin1');
    const m = text.match(/^SET transaction_timeout = [^;\n]*;/m);
    if (m) writeSync(fd, Buffer.from(' '.repeat(m[0].length)), 0, m[0].length, m.index);
  } finally { closeSync(fd); }
}

async function restoreDatabase(root, entry) {
  const files = readdirSync(entry.store);
  if (entry.engine === 'sqlite') {
    const { file } = entry.target;
    // Today's data first, so putting the old copy back can itself be undone.
    let saved = null;
    if (existsSync(file)) {
      saved = await copyOf(root, { engine: 'sqlite', file }, { file }, entry.cwd);
      if (!saved.ok) return { ok: false, why: `today's data could not be saved first: ${saved.why}` };
    }
    try {
      mkdirSync(dirname(file), { recursive: true });
      for (const s of SIDE_FILES) rmSync(file + s, { force: true });
      for (const f of files) copyFileSync(join(entry.store, f), join(dirname(file), f));
    } catch (e) { return { ok: false, why: `${whyNot(e)}. Stop your app, then try again` }; }
    return { ok: true, said: `${entry.name} is back as it was.${saved ? " Today's data was saved as a copy first." : ''} Restart your app.` };
  }
  const db = entry.hint ? findDatabase(entry.cwd, entry.hint) : null;
  if (!db || db.engine !== 'postgres') return { ok: false, why: 'the database is not in this project\'s settings any more' };
  // Settings that now name another database must not have this one poured into it.
  if (db.host !== entry.target.host || db.port !== entry.target.port || db.database !== entry.target.database) {
    return { ok: false, why: `this project's settings now name another database (${nameOf(db)}), so nothing was changed` };
  }
  const saved = await copyOf(root, db, entry.hint, entry.cwd);
  if (!saved.ok) return { ok: false, why: `today's data could not be saved first: ${saved.why}` };
  // The copy as SQL, then that SQL in one transaction: it all goes back, or nothing changes.
  // Not pg_restore straight into the database: version 17 and later begin by setting
  // transaction_timeout, which an older server refuses, and the whole restore with it.
  const sql = join(shelf(root), entry.id, 'restore.sql');
  let run;
  try {
    run = await pg('pg_restore', ['--clean', '--if-exists', '--no-owner', '-f', '-'], db, { from: join(entry.store, files[0]), to: sql });
    if (run.ok) {
      withoutNewSettings(sql);
      run = await pg('psql', ['-X', '-q', '--single-transaction', '-v', 'ON_ERROR_STOP=1', '--no-password'], db, { from: sql });
    }
  } finally { rmSync(sql, { force: true }); }
  return run.ok
    ? { ok: true, said: `${entry.name} is back as it was. Today's data was saved as a copy first.` }
    : { ok: false, why: `PostgreSQL stopped it, and nothing was changed: ${lastLine(run.said)}` };
}

export async function restore(root, id) {
  const entry = list(root).find((e) => e.id === id);
  if (!entry) return { ok: false, why: 'it is not kept any more' };
  try {
    return entry.kind === 'trash' ? restoreTrash(root, entry) : await restoreDatabase(root, entry);
  } catch (e) { return { ok: false, why: whyNot(e) }; }
}

// --- the command line ------------------------------------------------------------------------
if (process.argv[1]?.endsWith('kept.mjs')) {
  const [what, root, id] = process.argv.slice(2);
  const input = () => JSON.parse(readFileSync(0, 'utf8'));
  const run = {
    where: () => { const i = input(); return where(i.cwd, i.hint); },
    copy: () => { const i = input(); return copy(i.root, i.cwd, i.hint); },
    trash: () => { const i = input(); return trash(i.root, i.paths, i); },
    list: () => list(root).map(({ items, hint, cwd, target, ...e }) => ({ ...e, ...(e.kind === 'trash' ? { from: items.map((i) => i.from) } : {}) })),
    restore: () => restore(root, id),
    empty: () => empty(root),
  }[what];
  if (!run || (['list', 'restore', 'empty'].includes(what) && !root)) {
    console.error('Usage: node kept.mjs where | copy | trash (JSON on stdin), list | empty <project>, restore <project> <id>');
    process.exit(1);
  }
  try { console.log(JSON.stringify(await run())); } catch (e) { console.log(JSON.stringify({ ok: false, can: false, why: String(e.message).slice(0, 200) })); }
}
