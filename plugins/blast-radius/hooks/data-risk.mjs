// Commands that wipe data: what Blast Radius holds beside deletes and git. Mellu.mate's own,
// not part of the original mod.
//
// Code comes back with undo, and customers' orders do not. Each finding says in plain words
// what would be lost (`effect`), and where to look for the database (`hint`, read by
// scripts/kept.mjs), so a copy can be offered first.
//
// It knows the tools people build with and reads the SQL in a command. It cannot see inside a
// program: `node wipe.js` runs unheld. PROVENANCE.md says so too.
//
// Pure: no `$` here, so the tests can call it.

// npx prisma, pnpm dlx supabase@latest, bundle exec rails, poetry run alembic: the tool is
// what comes after.
const RUNNER = /^(?:(?:npx|pnpx|bunx)(?:\s+-\S+)*|(?:pnpm|yarn|bun|npm)(?:\s+(?:dlx|exec|x|run|--))*|bundle\s+exec|poetry\s+run|uv\s+run|pipenv\s+run)\s+/;
// "./node_modules/.bin/prisma", "bin/rails" and "prisma@6" are the tool by name.
const bare = (line) => line.replace(RUNNER, "").replace(/^(?:\S*[\\/])?([\w.-]+?)(?:@[\w.^~-]+)?(?:\.cmd|\.exe)?(?=\s|$)/, "$1");

const everything = "erase everything in the database";
const rebuilt = "erase everything in the database and set it up again, empty";
const TOOLS = [
  [/^supabase\s+db\s+reset\b/, (l) => (/--linked|--db-url/.test(l)
    ? { effect: "erase everything in your live Supabase database and set it up again, empty", hint: null, isRemote: true }
    : { effect: rebuilt, hint: { tool: "supabase-local" } })],
  [/^supabase\s+(projects|branches)\s+delete\b/, (l, m) => ({ effect: `delete a Supabase ${m[1] === "projects" ? "project" : "branch"} and its database`, isRemote: true })],
  [/^prisma\s+migrate\s+reset\b/, () => ({ effect: rebuilt, hint: { tool: "prisma" } })],
  [/^prisma\s+db\s+push\b.*--force-reset\b/, () => ({ effect: rebuilt, hint: { tool: "prisma" } })],
  [/^prisma\s+db\s+push\b.*--accept-data-loss\b/, () => ({ effect: "change the database to fit the new design, and erase what no longer fits", hint: { tool: "prisma" } })],
  [/^drizzle-kit\s+push\b.*--force\b/, () => ({ effect: "change the database to fit the new design, and erase what no longer fits", hint: { tool: "env" } })],
  [/^sequelize(?:-cli)?\s+(db:drop|db:migrate:undo:all)\b/, () => ({ effect: everything, hint: { tool: "env" } })],
  [/^typeorm(?:-ts-node-\w+)?\s+schema:drop\b/, () => ({ effect: everything, hint: { tool: "env" } })],
  [/^mikro-orm\s+(schema|migration):(drop|fresh)\b/, () => ({ effect: everything, hint: { tool: "env" } })],
  [/^knex\s+migrate:rollback\b.*--all\b/, () => ({ effect: everything, hint: { tool: "env" } })],
  [/^(?:rails|rake)\s+(?:.*\s)?db:(drop|reset|purge|migrate:reset|schema:load)\b/, () => ({ effect: everything, hint: { tool: "rails" } })],
  [/^(?:php\s+)?artisan\s+(migrate:fresh|migrate:refresh|migrate:reset|db:wipe)\b/, () => ({ effect: everything, hint: { tool: "laravel" } })],
  [/^(?:(?:python[\d.]*|py)\s+)?(?:\S*[\\/])?manage\.py\s+(flush|reset_db)\b/, () => ({ effect: everything, hint: { tool: "django" } })],
  [/^(?:alembic|flask\s+db)\s+downgrade\b/, () => ({ effect: "undo database changes, and erase what they added", hint: { tool: "env" } })],
  [/^dropdb\s+(?:.*\s)?([\w-]+)\s*$/, (l, m) => ({ effect: `delete the database ${m[1]}`, hint: { tool: "env" } })],
  [/^mysqladmin\s+.*\bdrop\s+([\w-]+)/, (l, m) => ({ effect: `delete the database ${m[1]}` })],
  [/^redis-cli\s+.*?\b(flushall|flushdb)\b/i, () => ({ effect: "erase everything in Redis" })],
  [/^mongorestore\b.*--drop\b/, () => ({ effect: "erase each MongoDB collection before loading it again" })],
  [/^firebase\s+(firestore:delete|database:remove)\b/, () => ({ effect: "delete data from your live Firebase database", isRemote: true })],
  [/^convex\s+import\b.*--replace/, () => ({ effect: "replace the data in your Convex tables" })],
  [/^wrangler\s+d1\s+delete\b/, () => ({ effect: "delete a Cloudflare D1 database", isRemote: true })],
  [/^turso\s+db\s+destroy\b/, () => ({ effect: "delete a Turso database", isRemote: true })],
  [/^(?:neon|neonctl)\s+(projects|branches|databases)\s+delete\b/, () => ({ effect: "delete a Neon database", isRemote: true })],
  [/^pscale\s+(database|branch)\s+delete\b/, () => ({ effect: "delete a PlanetScale database", isRemote: true })],
  [/^heroku\s+(pg:reset|apps:destroy)\b/, () => ({ effect: "delete your live Heroku database", isRemote: true })],
  [/^(?:fly|flyctl)\s+(volumes|apps)\s+destroy\b/, () => ({ effect: "delete a Fly.io app or disk, with any database on it", isRemote: true })],
  [/^(?:docker|podman)(?:\s+compose|-compose)\s+(?:.*\s)?down\b.*\s(-v|--volumes)\b/, () => ({ effect: "delete the data your Docker containers keep, databases included", hint: { tool: "env-local" } })],
  [/^(?:docker|podman)\s+volume\s+(rm|remove|prune)\b/, () => ({ effect: "delete Docker's stored data, which may hold a database", hint: { tool: "env-local" } })],
  [/^(?:docker|podman)\s+system\s+prune\b.*--volumes\b/, () => ({ effect: "delete Docker's stored data, which may hold a database", hint: { tool: "env-local" } })],
];
// Only shows what it would do, or how it is used. -h alone at the end: elsewhere it is a host.
export const HARMLESS = /\s(?:--help|--dry-run|--pretend)(?:\s|$)|\s-h$/;

/** One command of a line, as words joined by spaces: { kind: "data", ... } or null. */
export function dataTool(words) {
  const line = bare(words.join(" "));
  if (HARMLESS.test(line)) {
    return null;
  }
  for (const [re, what] of TOOLS) {
    const m = line.match(re);
    if (m) {
      return { kind: "data", label: m[0].split(/\s+/).slice(0, 4).join(" "), hint: null, ...what(line, m) };
    }
  }
  return null;
}

/** npm run db:reset -> "db:reset": the script's own text says what it does. Null for anything else. */
export function scriptName(words) {
  const m = words.join(" ").match(/^(npm|pnpm|yarn|bun)\s+(?:(run|run-script)\s+)?([\w:.-]+)/);
  return m && (m[2] || m[1] !== "npm") && !/^(install|add|i|ci|dlx|exec|x|create|init|remove)$/.test(m[3]) ? m[3] : null;
}

// ---- SQL ------------------------------------------------------------------

const NAME = "((?:[\\w\"`\\[\\]]+\\.)*[\\w\"`\\[\\]]+)";
const plain = (name) => name.replace(/["`[\]\\]/g, "");
const ERASES = [
  [new RegExp(`\\bdrop\\s+database\\s+(?:if\\s+exists\\s+)?${NAME}`, "i"), (m) => `delete the database ${plain(m[1])}`],
  [new RegExp(`\\bdrop\\s+schema\\s+(?:if\\s+exists\\s+)?${NAME}`, "i"), (m) => `delete every table in ${plain(m[1])}`],
  [new RegExp(`\\bdrop\\s+table\\s+(?:if\\s+exists\\s+)?${NAME}`, "i"), (m) => `delete the table ${plain(m[1])} and everything in it`],
  [new RegExp(`\\btruncate\\s+(?:table\\s+)?(?:only\\s+)?${NAME}`, "i"), (m) => `erase every row in ${plain(m[1])}`],
  [new RegExp(`\\balter\\s+table\\s+(?:if\\s+exists\\s+)?(?:only\\s+)?${NAME}\\s[^;]*?\\bdrop\\s+(?:column\\s+)(?:if\\s+exists\\s+)?${NAME}`, "i"), (m) => `erase ${plain(m[2])} from every row in ${plain(m[1])}`],
];
const DELETE = new RegExp(`\\bdelete\\s+from\\s+(?:only\\s+)?${NAME}`, "i");
const UPDATE = new RegExp(`\\bupdate\\s+(?:only\\s+)?${NAME}\\s+set\\b`, "i");

/** What a piece of SQL would erase, in plain words, or null. */
export function sqlErases(sql) {
  const found = [];
  // A comment has a space after its dashes. `--command "DROP ..."` is an option, not one.
  const text = String(sql).replace(/--(?=\s)[^\n]*/g, " ").replace(/\/\*[\s\S]*?\*\//g, " ");
  for (const statement of text.split(";")) {
    for (const [re, say] of ERASES) {
      const m = statement.match(re);
      if (m) {
        found.push(say(m));
        break;
      }
    }
    const whole = /\bwhere\b|\busing\b/i.test(statement) ? null : statement;
    const gone = whole?.match(DELETE);
    const changed = whole?.match(UPDATE);
    if (gone) {
      found.push(`erase every row in ${plain(gone[1])}`);
    } else if (changed) {
      found.push(`change every row in ${plain(changed[1])}`);
    }
  }
  const all = [...new Set(found)];
  return all.length === 0 ? null : all.length < 3 ? all.join(", and ") : `${all.slice(0, 2).join(", ")}, and ${all.length - 2} more like it`;
}

// Programs that run SQL, or code that can hold it, given on the command line or piped in.
const RUNS_SQL = /^(psql|mysql|mariadb|sqlite3?|sqlcmd|duckdb|wrangler\s+d1\s+execute|turso\s+db\s+shell|prisma\s+db\s+execute|supabase\s+db\s+query)(?=\s|$)/;
const RUNS_CODE = /^((node|bun|deno|tsx|ts-node|python[\d.]*|py|php|ruby)\s+(.*\s)?(-e|-p|-c|-r|--eval|--print|eval|-)(\s|$)|(node|python[\d.]*|py|psql|php|ruby)\s*<<|(php\s+)?artisan\s+tinker|(rails|rake)\s+(runner|r)\b|(mongosh|mongo)\b)/;
const TALKS_TO_DATABASE = /\b(?:execute\w*|executescript|query\w*|prepare|\$?executeRaw\w*|\$?queryRaw\w*|raw|exec|unprepared|statement)\s*[(`]|\bsql`/i;
const IN_CONTAINER = /^(?:docker|podman|docker-compose)\s+(?:compose\s+)?exec\s+(?:-\S+\s+(?:\w+=\S+\s+)?)*\S+\s+/;

// The database a SQL client names: a file, an address, or a variable that holds one.
function namedBy(line, text) {
  const address = text.match(/\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|libsql):\/\/[^\s"'`]+/)?.[0];
  if (address) {
    return { address };
  }
  const variable = text.match(/\$(?:env:)?\{?([A-Z][A-Z0-9_]*(?:URL|URI|DSN)[A-Z0-9_]*)\}?/)?.[1];
  if (variable) {
    return { variable };
  }
  const file = text.match(/(?:^|[\s"'`(])((?:[A-Za-z]:)?[^\s"'`()=]*\.(?:db3?|sqlite3?))(?=$|[\s"'`)])/)?.[1];
  if (file) {
    return { file };
  }
  if (/^prisma/.test(line)) {
    return { tool: "prisma" };
  }
  if (/artisan/.test(line)) {
    return { tool: "laravel" };
  }
  return /^(mysql|mariadb|sqlcmd|wrangler|turso|mongo|duckdb|sqlite)/.test(line) ? null : { tool: "env" };
}

/**
 * The whole command, since SQL has its own semicolons. `heads`: the start of each command in it.
 * { kind: "data", ... }, { kind: "sql-file", path, ... } when the SQL is in a file, or null.
 */
export function dataText(command, heads) {
  for (const head of heads) {
    const line = bare(bare(head).replace(IN_CONTAINER, ""));
    const isSql = RUNS_SQL.test(line);
    if (!isSql && !RUNS_CODE.test(line)) {
      continue;
    }
    const label = line.split(/\s+/)[0];
    const hint = namedBy(line, command);
    const remote = /^wrangler/.test(line) && /--remote\b/.test(command) ? { isRemote: true } : {};
    // "Delete from it" is also plain English, so code must be talking to a database somewhere.
    const effect = (isSql || TALKS_TO_DATABASE.test(command) ? sqlErases(command) : null) ?? codeErases(command);
    if (effect) {
      return { kind: "data", label, effect, hint, ...remote };
    }
    const path = isSql && (command.match(/(?:\s(?:-f|--file)[=\s]\s*|(?<!<)<(?!<)\s*)["']?([^\s"'<>|&;]+)/)?.[1] ?? command.match(/\.read\s+["']?([^\s"']+)/)?.[1]
      ?? command.match(/\b(?:cat|type|Get-Content|gc)\s+["']?([^\s"'|]+\.sql)["']?\s*\|/i)?.[1]);
    if (path) {
      return { kind: "sql-file", label, path, hint, ...remote };
    }
  }
  return null;
}

// Prisma, Mongoose and the Mongo shell: delete with no condition means all of it.
function codeErases(text) {
  if (/\.dropDatabase\s*\(/.test(text)) {
    return everything;
  }
  const drop = text.match(/\bdb\.(?:getCollection\(["'`])?([\w-]+)(?:["'`]\))?\.drop\s*\(/);
  if (drop) {
    return `delete the collection ${drop[1]} and everything in it`;
  }
  const all = text.match(/([\w$]+)(?:["'`]\))?\.(?:deleteMany|remove)\s*\(\s*(?:\{\s*\})?\s*\)/);
  return all ? `erase every ${all[1].replace(/^\$/, "")}` : null;
}

// ---- Connectors -----------------------------------------------------------

const DATABASE_SERVER = /sql|postgres|supabase|neon|planetscale|turso|mongo|database|prisma|d1|firebase|bigquery|(^|[_-])db([_-]|$)/i;
const DELETES = /(?:^|[_-])(delete|drop|reset|destroy)[_-](many|\w*(?:branch|project|database|collection|table|schema))/i;

/** A call to a database connector (an MCP tool), which no command line shows. */
export function dataConnector(tool, input) {
  const [, server, name] = String(tool).match(/^mcp__(.+?)__(.+)$/) ?? [];
  if (!name || !DATABASE_SERVER.test(`${server}_${name}`)) {
    return null;
  }
  const sql = Object.entries(input ?? {})
    .filter(([key]) => /sql|query|statement/i.test(key))
    .flatMap(([, value]) => (Array.isArray(value) ? value : [value]))
    .map((v) => (typeof v === "string" ? v : "")).join(";\n");
  const label = `${server.replace(/^(plugin|claude_ai)_/, "")}: ${name}`;
  const erased = sql ? sqlErases(sql) : null;
  if (erased) {
    return { kind: "data", label, effect: erased, hint: null, text: sql.trim(), isConnector: true };
  }
  const m = name.match(DELETES);
  if (!m) {
    return null;
  }
  const effect = m[2].toLowerCase() === "many" ? "delete many records at once" : `${m[1].toLowerCase()} a ${m[2].toLowerCase().replace(/_/g, " ")}, with the data in it`;
  return { kind: "data", label, effect, hint: null, text: name, isConnector: true };
}

/** A file that is a whole database. */
export const isDatabaseFile = (path) => /\.(db3?|sqlite3?|s3db)(-wal|-journal)?$/i.test(path);
