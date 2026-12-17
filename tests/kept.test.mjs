// Blast Radius's additions that need no Claude Code: which commands wipe data
// (plugins/blast-radius/hooks/data-risk.mjs), and the trash and database copies
// (plugins/blast-radius/scripts/kept.mjs). The holding itself is tested beside the plugin.
//
// A real PostgreSQL is used where MELLU_TEST_POSTGRES names one; .github/workflows/kept.yml
// does that, on Linux, with pg_dump installed and again with only Docker to find it in.
import { test, assert, assertMatch, projectDir, run, repoRoot } from './harness.mjs';
import { existsSync, mkdirSync, readFileSync, readdirSync, symlinkSync, writeFileSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';

process.env.MELLU_KEPT_DIR = join(projectDir(), 'kept');
// A developer's own settings must not decide a case.
for (const name of ['DATABASE_URL', 'POSTGRES_URL', 'DIRECT_URL', 'DB_URL', 'DB_CONNECTION', 'DB_DATABASE']) delete process.env[name];

const { copy, empty, findDatabase, list, restore, trash, where } = await import('../plugins/blast-radius/scripts/kept.mjs');
const { dataConnector, dataText, dataTool, isDatabaseFile, scriptName, sqlErases } = await import('../plugins/blast-radius/hooks/data-risk.mjs');

const put = (dir, rel, text) => { mkdirSync(dirname(join(dir, rel)), { recursive: true }); writeFileSync(join(dir, rel), text); };
const get = (dir, rel) => readFileSync(join(dir, rel), 'utf8');
const only = (root) => { const all = list(root); assert(all.length === 1, `one thing must be kept, not ${all.length}.`); return all[0]; };

// --- which commands wipe data --------------------------------------------------------------
test('data: the tools people build with are known, whatever starts them', () => {
  for (const line of [
    'supabase db reset', 'npx supabase@latest db reset --linked', 'npx prisma migrate reset --force', './node_modules/.bin/prisma migrate reset',
    'pnpm dlx prisma db push --accept-data-loss', 'bin/rails db:drop db:create', 'bundle exec rails db:reset', 'php artisan migrate:fresh --seed',
    'python manage.py flush --no-input', 'docker compose down -v', 'docker-compose -f x.yml down --volumes', 'docker volume rm app_db',
    'redis-cli -h localhost FLUSHALL', 'firebase firestore:delete --all-collections', 'dropdb -h localhost shop', 'heroku pg:reset DATABASE',
    'alembic downgrade base', 'neonctl branches delete dev', 'turso db destroy shop',
  ]) assert(dataTool(line.split(' ')), `not held: ${line}`);
});

test('data: looking, building and starting are not held', () => {
  for (const line of [
    'supabase db diff', 'supabase start', 'npx prisma generate', 'npx prisma migrate reset --help', 'npx prisma db push', 'docker compose down',
    'docker compose up -d -v', 'rails db:migrate:status', 'php artisan migrate:fresh --pretend', 'npx drizzle-kit push', 'echo supabase db reset',
  ]) assert(!dataTool(line.split(' ')), `held for nothing: ${line}`);
});

test('data: SQL that erases is said in plain words, and a condition makes it fine', () => {
  for (const [sql, said] of [
    ['DROP TABLE IF EXISTS "public"."users" CASCADE', /delete the table public\.users and everything in it/],
    ['truncate table orders', /erase every row in orders/], ['DELETE FROM orders;', /erase every row in orders/],
    ['update users set plan = 1', /change every row in users/], ['drop schema public cascade', /delete every table in public/],
    ['ALTER TABLE users DROP COLUMN email', /erase email from every row in users/],
    ['drop table a; drop table b; drop table c', /, and 1 more like it$/],
  ]) assertMatch(sqlErases(sql) ?? '', said, sql);
  for (const sql of ['select * from users', 'delete from users where id = 1', 'update users set a = 1 where id = 2', '-- drop table users\nselect 1',
    '/* truncate users */ select 1', 'create table drop_table (id int)', 'alter table users add column age int']) {
    assert(sqlErases(sql) === null, `held for nothing: ${sql}`);
  }
});

test('data: SQL counts only where something runs it', () => {
  const at = (command) => dataText(command, [command]);
  assertMatch(at('psql "$DATABASE_URL" -c "DROP TABLE users"').effect, /users/);
  assert(at('psql "$DATABASE_URL" -c "DROP TABLE users"').hint.variable === 'DATABASE_URL', 'the variable names the database.');
  assert(at('sqlite3 data/dev.db "DELETE FROM users"').hint.file === 'data/dev.db', 'the file is the database.');
  // --command looks like the start of a SQL comment, and once hid what came after it.
  assert(at('npx wrangler d1 execute shop --remote --command "DROP TABLE a"').isRemote, 'D1 with --remote is the live one.');
  assertMatch(at('docker exec -i db psql -U postgres -c "drop schema public cascade"').effect, /public/);
  assertMatch(at('node -e "await prisma.user.deleteMany({})"').effect, /erase every user/);
  assertMatch(at('mongosh --eval "db.dropDatabase()"').effect, /everything/);
  assert(at('psql -f reset.sql').path === 'reset.sql' && at('psql shop < reset.sql').path === 'reset.sql' && dataText('cat reset.sql | psql shop', ['cat reset.sql', 'psql shop']).path === 'reset.sql', 'SQL in a file is named, to be read.');
  for (const c of ['git commit -m "drop table users"', 'grep -r "DROP TABLE" .', 'python -c "print(\'delete from it\')"', 'node -e "await prisma.user.deleteMany({ where: { id: 1 } })"']) {
    assert(at(c) === null, `held for nothing: ${c}`);
  }
});

test('data: a database connector is held for what it erases, and other connectors never', () => {
  assertMatch(dataConnector('mcp__supabase__execute_sql', { query: 'drop table users' }).effect, /users/);
  assertMatch(dataConnector('mcp__neon__run_sql_transaction', { sqlStatements: ['select 1', 'delete from a'] }).effect, /every row in a/);
  assertMatch(dataConnector('mcp__supabase__delete_branch', { id: 'x' }).effect, /delete a branch/);
  for (const [tool, input] of [['mcp__supabase__execute_sql', { query: 'select 1' }], ['mcp__github__delete_branch', {}], ['mcp__notion__search', { query: 'drop table x' }]]) {
    assert(dataConnector(tool, input) === null, `held for nothing: ${tool}`);
  }
});

test('data: npm scripts are named, and npm itself is not one', () => {
  assert(scriptName('npm run db:reset'.split(' ')) === 'db:reset' && scriptName('yarn wipe'.split(' ')) === 'wipe', 'a script has a name.');
  assert(scriptName('npm install'.split(' ')) === null && scriptName('pnpm add x'.split(' ')) === null, 'installing is not a script.');
  assert(isDatabaseFile('prisma/dev.db') && isDatabaseFile('a.sqlite3') && !isDatabaseFile('notes.txt') && !isDatabaseFile('thumbs.dbx'), 'a database file is known by its name.');
});

// --- the trash ------------------------------------------------------------------------------
test('trash: a folder goes, and comes back with everything in it', async () => {
  const dir = projectDir();
  put(dir, 'dist/a/b.txt', 'kept'); put(dir, 'notes.txt', 'mine');
  const t = trash(dir, [join(dir, 'dist'), join(dir, 'dist', 'a'), 'notes.txt'], { files: 2, bytes: 8 });
  assert(t.ok && !existsSync(join(dir, 'dist')) && !existsSync(join(dir, 'notes.txt')), `both must be gone: ${JSON.stringify(t)}`);
  assert(only(dir).name === 'dist and notes.txt' && only(dir).files === 2, 'the record says what went.');
  const r = await restore(dir, t.id);
  assert(r.ok && get(dir, 'dist/a/b.txt') === 'kept' && get(dir, 'notes.txt') === 'mine', `not all came back: ${JSON.stringify(r)}`);
  assert(list(dir).length === 0, 'and it has left the trash.');
});

test('trash: coming back never overwrites what took its place', async () => {
  const dir = projectDir();
  put(dir, 'a.txt', 'old');
  const { id } = trash(dir, ['a.txt']);
  put(dir, 'a.txt', 'new');
  const r = await restore(dir, id);
  assert(get(dir, 'a.txt') === 'new' && get(dir, 'a (put back).txt') === 'old', `one was lost: ${readdirSync(dir)}`);
  assertMatch(r.said, /a \(put back\)\.txt/, 'it must say the new name.');
});

test('trash: the project itself, or a folder above it, is refused', () => {
  const dir = projectDir();
  put(dir, 'a.txt', 'x');
  for (const p of ['.', '..', '/']) assert(!trash(dir, [p]).ok, `moved ${p}`);
  assert(existsSync(join(dir, 'a.txt')), 'nothing may move.');
});

// One folder has several names: a short one on Windows (RUNNER~1), a link, /tmp on a Mac. Under
// another name the project was not recognised, and the whole of it could be moved.
test('trash: the project is refused under any of its names', () => {
  const dir = projectDir(), other = join(projectDir(), 'same-project');
  put(dir, 'a.txt', 'x');
  symlinkSync(dir, other, 'junction');
  for (const [root, p] of [[other, '.'], [dir, other], [other, dir]]) {
    const t = trash(root, [p]);
    assert(!t.ok && existsSync(join(dir, 'a.txt')) && existsSync(other), `moved the project as ${p}: ${JSON.stringify(t)}`);
  }
  // What is inside it still goes, whichever name it is given by.
  assert(trash(other, [join(dir, 'a.txt')]).ok && !existsSync(join(other, 'a.txt')), 'a file in it is not the project.');
});

test('trash: when one cannot be moved, none is', () => {
  const dir = projectDir();
  put(dir, 'a.txt', 'x');
  const t = trash(dir, ['a.txt', 'gone.txt']);
  assert(!t.ok && existsSync(join(dir, 'a.txt')) && list(dir).length === 0, `half went: ${JSON.stringify(t)}`);
  assertMatch(t.why, /not there any more/);
});

test('trash: emptying it deletes it for good, and only this project\'s', () => {
  const one = projectDir(), two = projectDir();
  put(one, 'a.txt', 'x'); put(two, 'b.txt', 'x');
  trash(one, ['a.txt']); trash(two, ['b.txt']);
  const { store } = only(one);
  assert(empty(one).count === 1 && !existsSync(store) && list(one).length === 0, 'it must be gone.');
  assert(list(two).length === 1, "another project's trash is not this one's.");
});

// --- databases ------------------------------------------------------------------------------
let sqlite = null;
process.removeAllListeners('warning');
process.on('warning', () => {});
try { sqlite = await import('node:sqlite'); } catch { /* Node 20: the cases below step aside */ }
const open = (file, work) => { mkdirSync(dirname(file), { recursive: true }); const db = new sqlite.DatabaseSync(file); try { return work(db); } finally { db.close(); } };
const orders = (file) => open(file, (db) => db.prepare('SELECT count(*) AS n FROM orders').get().n);
const shop = (file, n = 3) => open(file, (db) => { db.exec('PRAGMA journal_mode = WAL; CREATE TABLE orders (id INTEGER)'); for (let i = 0; i < n; i++) db.prepare('INSERT INTO orders VALUES (?)').run(i); });

test('database: found where each tool keeps it', () => {
  if (!sqlite) return;
  const dir = projectDir();
  put(dir, 'prisma/schema.prisma', 'datasource db {\n  provider = "sqlite"\n  url      = env("MY_URL")\n}\n');
  put(dir, '.env', 'MY_URL="file:./dev.db" # local\nDATABASE_URL=postgresql://me:s3cret@db.example.com:5432/shop?schema=public\n');
  shop(join(dir, 'prisma', 'dev.db'));
  assert(findDatabase(dir, { tool: 'prisma' })?.file === join(dir, 'prisma', 'dev.db'), 'Prisma reads the path from beside its schema.');
  shop(join(dir, 'database', 'database.sqlite'));
  assert(findDatabase(dir, { tool: 'laravel' })?.file === join(dir, 'database', 'database.sqlite'), "Laravel's default.");
  const pg = where(dir, { tool: 'env' });
  assert(pg.isRemote && pg.name === 'shop' && pg.where === 'at db.example.com', `the address says where: ${JSON.stringify(pg)}`);
  assert(!/s3cret/.test(JSON.stringify(pg)), 'a password may never be in the answer.');
  assert(findDatabase(dir, { tool: 'env-local' }) === null, "Docker's data is not a database somewhere else.");
  assert(findDatabase(dir, { file: 'none.db' }) === null, 'a file that is not there is not a database.');
  const local = findDatabase(dir, { tool: 'supabase-local' });
  assert(local.port === '54322' && local.host === '127.0.0.1', "Supabase's own default.");
  put(dir, 'supabase/config.toml', '[api]\nport = 54321\n\n[db]\n# the database\nport = 55000\n');
  assert(findDatabase(dir, { tool: 'supabase-local' }).port === '55000', 'and the port the project set.');
});

test('database: a SQLite copy holds rows still in its journal, and goes back', async () => {
  if (!sqlite) return;
  const dir = projectDir(), file = join(dir, 'dev.db');
  shop(file);
  // Left open, as a running app leaves it: the newest row is in dev.db-wal, not in dev.db.
  const app = new sqlite.DatabaseSync(file);
  app.exec('INSERT INTO orders VALUES (99)');
  assert(existsSync(`${file}-wal`), 'this case needs an open journal.');
  const c = await copy(dir, dir, { file: 'dev.db' });
  app.exec('DELETE FROM orders');
  app.close();
  assert(c.ok && c.isChecked, `the copy failed: ${JSON.stringify(c)}`);
  assert(orders(file) === 0, 'the wipe ran.');
  const r = await restore(dir, c.id);
  assert(r.ok && orders(file) === 4, `four orders must be back: ${JSON.stringify(r)}, ${orders(file)}`);
  // Putting it back can itself be undone: the empty one was kept first.
  const before = list(dir).find((e) => e.id !== c.id);
  assert(before && (await restore(dir, before.id)).ok && orders(file) === 0, "today's data must have been saved first.");
});

test('database: a file that is not a database is not called a copy', async () => {
  if (!sqlite) return;
  const dir = projectDir();
  put(dir, 'dev.db', 'this is not a database, though it is named like one, and long enough to be read as a header by SQLite when it opens the file');
  const c = await copy(dir, dir, { file: 'dev.db' });
  assert(!c.ok && list(dir).length === 0, `a broken copy was kept: ${JSON.stringify(c)}`);
});

test('database: one it cannot copy is said, with why', () => {
  const dir = projectDir();
  put(dir, '.env', 'DATABASE_URL=mysql://root:pw@localhost/shop\n');
  const w = where(dir, { tool: 'env' });
  assert(w.found && !w.can, 'found, and not copied.');
  assertMatch(w.why, /cannot copy a MySQL database yet/);
});

test('kept.mjs: the command line answers in JSON, and a list holds no address', async () => {
  if (!sqlite) return;
  const dir = projectDir(), file = join(dir, 'dev.db');
  shop(file);
  const kept = join(repoRoot, 'plugins', 'blast-radius', 'scripts', 'kept.mjs');
  const ask = async (args, input = '') => JSON.parse((await run(kept, { args, input: input && JSON.stringify(input) })).stdout);
  const job = { root: dir, cwd: dir, hint: { file: 'dev.db' } };
  assert((await ask(['where'], job)).can, 'it can be copied.');
  const c = await ask(['copy'], job);
  const [entry] = await ask(['list', dir]);
  assert(entry.id === c.id && entry.kind === 'database' && !('hint' in entry) && !('target' in entry), `wrong list: ${JSON.stringify(entry)}`);
  assert((await ask(['restore', dir, c.id])).ok, 'and put back.');
  assert((await ask(['restore', dir, 'nope'])).ok === false, 'one that is not there is said.');
  assert((await ask(['empty', dir])).count === 2, 'the copy, and the one restoring made.');
  if (process.platform !== 'win32') assert((statSync(process.env.MELLU_KEPT_DIR).mode & 0o077) === 0, 'nobody else on the computer may read it.');
});

test('database: PostgreSQL is copied and goes back', async () => {
  const address = process.env.MELLU_TEST_POSTGRES;
  if (!address) return;
  const sql = (q) => {
    const r = spawnSync(process.env.MELLU_TEST_PSQL ? 'docker' : 'psql', process.env.MELLU_TEST_PSQL
      ? ['exec', process.env.MELLU_TEST_PSQL, 'psql', '-U', 'postgres', '-d', 'postgres', '-Atc', q] : [address, '-Atc', q], { encoding: 'utf8' });
    assert(r.status === 0, `psql: ${r.stderr}`);
    return r.stdout.trim();
  };
  const dir = projectDir();
  put(dir, '.env', `DATABASE_URL=${address}\n`);
  // A table that points at another, and a row that looks like a setting: both must come back.
  sql("DROP TABLE IF EXISTS items, orders; CREATE TABLE orders (id int primary key, note text); INSERT INTO orders VALUES (1, 'SET transaction_timeout = 0;'), (2, 'b'), (3, 'c'); CREATE TABLE items (order_id int references orders)");
  const hint = { tool: 'env' };
  const w = where(dir, hint);
  assert(w.can && !w.isRemote, `it must be found here: ${JSON.stringify(w)}`);
  const c = await copy(dir, dir, hint);
  assert(c.ok, `the copy failed: ${JSON.stringify(c)}`);
  sql('DROP TABLE items, orders');
  const r = await restore(dir, c.id);
  assert(r.ok && sql('SELECT count(*) FROM orders') === '3', `three orders must be back: ${JSON.stringify(r)}`);
  assert(sql('SELECT note FROM orders WHERE id = 1') === 'SET transaction_timeout = 0;', 'a row was changed on the way.');
  // Into a database that moved on, it replaces what is there, and today's rows are in the new copy.
  sql('DELETE FROM orders WHERE id = 3; INSERT INTO items VALUES (1)');
  const again = await restore(dir, c.id);
  assert(again.ok && sql('SELECT count(*) FROM orders') === '3' && sql('SELECT count(*) FROM items') === '0', `it must be as it was: ${JSON.stringify(again)}`);
  const today = await restore(dir, list(dir)[0].id);
  assert(today.ok && sql('SELECT count(*) FROM items') === '1', `and today's data can come back too: ${JSON.stringify(today)}`);
  // Settings that now name another database must not get this one's data.
  put(dir, '.env', `DATABASE_URL=${address.replace(/\/[^/]*$/, '/other')}\n`);
  assertMatch((await restore(dir, c.id)).why, /another database/);
  // A wrong password is reported without the password.
  put(dir, '.env', `DATABASE_URL=${address.replace(/:[^:@/]+@/, ':wr0ng-pass@')}\n`);
  assert(!/wr0ng-pass/.test(JSON.stringify(await copy(dir, dir, hint))), 'a password may never be shown.');
});
