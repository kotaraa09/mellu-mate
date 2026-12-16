#!/usr/bin/env node
// Wire up MCP servers and AI providers from one fill-in-the-blank form.
//
// The form is .env. This script reads it HERE, inside the process, and reports only which
// keys are PRESENT - never their values - for the same reason generate.mjs reads its token
// internally: .env sits in permissions.deny, so a secret must never reach the model's
// context in order to be useful.
//
// A key never reaches the process argument list either. `claude mcp add` can only take one
// through argv, which is world-readable to this user's processes, so a single-use
// placeholder is passed instead and the real value is written into the config afterwards.
//
// Scope is chosen per connector and is not negotiable:
//   no secret  -> project scope (.mcp.json). Committed, teammates get it, and Claude Code
//                 holds each server at "pending approval" until a human says yes.
//   needs key  -> local scope (~/.claude.json, outside the repo entirely), so a key cannot
//                 be committed by accident.
//
// OAuth servers cannot be scripted at all. They need the interactive /mcp flow. This says
// so rather than pretending otherwise.
//
//   node scripts/connect.mjs --list
//   node scripts/connect.mjs --form              print the .env block to fill in
//   node scripts/connect.mjs --write-form        add that block, or its missing lines, to .env.example
//   node scripts/connect.mjs --status
//   node scripts/connect.mjs --apply [--dry-run]
//
// Nothing is added that the user did not ask for in .env. A connector with a key is asked
// for by filling the key in; one with no key has a CONNECT_<NAME>= line that takes "yes".
// Until 1.8.0 --apply added every no-key connector at once, so asking for Context7 also
// brought Playwright, inspo and graft, each with its tool schemas in every conversation.

// The key handling lives in connect-core.mjs. This file is a command-line script - it reads
// process.argv and exits the moment it loads - so nothing could import it, and the function
// that writes an API key into the user's global config could not be tested at all. It was
// fixed once for a permission bug found by reading, with nothing to stop that bug coming
// back. The split is what makes those functions reachable from a test.
import { existsSync, readFileSync, appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PROVIDERS as GEN } from './gen/providers.mjs';
import { readEnv } from './env.mjs';
import { placeholder, writeSecret, runClaude } from './connect-core.mjs';

// Every entry below was verified to exist before it shipped: npm packages via
// `npm view <pkg> time.modified`, remote endpoints by an unauthenticated request
// returning 401. A connector that 404s on first use is worse than no catalog.
//
// No database connector, on purpose. There was one, for Postgres, until 2026-10-04. Its
// package, @modelcontextprotocol/server-postgres, is marked unsupported on npm, so it gets
// no security fixes, and it is a server that holds the keys to a user's data. It also took
// the connection string as a command-line argument, so the password sat in the process
// list for as long as the server ran - the same leak the placeholder below keeps out of
// `claude mcp add`. When a maintained server takes the URL from the environment, it can
// come back here.
const CONNECTORS = [
  {
    name: 'playwright', key: null, pick: 'CONNECT_PLAYWRIGHT',
    what: 'drive a real browser - click through the app, screenshot it, check it works',
    // Pinned like the others. It tracked "latest" until 1.8.0, the one connector that did.
    add: () => ['-s', 'project', 'playwright', '--', 'npx', '-y', '@playwright/mcp@0.0.87'],
  },
  {
    name: 'inspo', key: null, pick: 'CONNECT_INSPO',
    what: 'real sites worth copying from - search 800+ of them for design references',
    // Pinned, for the reason graft is pinned: a connector tracking "latest" is unreviewed
    // third-party code arriving on the user's machine between one session and the next.
    //
    // The profile is the interesting choice. Inspo's full tool set is 15 schemas, which
    // would be the largest standing context cost this catalog can add - bigger than graft's
    // six, which measure ~1,095 tokens on their own, in a framework that ships .mcp.json
    // empty precisely to avoid that. 'lite' is 9 tools covering search, one screen, its
    // design system, reference components and the filter list: the whole read-a-reference
    // path. The note says how to get the other six back, so this is a default, not a cap.
    note: [
      'inspo needs no key and no account. It reads only; nothing is sent about your code.',
      'It is wired to its 9-tool profile, because 15 tool schemas would be the largest',
      'always-on cost in this catalog. For the full set, remove the server and re-add it',
      'with INSPO_PROFILE=full. Add INSPO_IMAGES=none to drop screenshots from results.',
    ],
    add: () => ['-s', 'project', 'inspo', '-e', 'INSPO_PROFILE=lite', '--', 'npx', '-y', 'inspo-mcp@0.2.0'],
  },
  {
    name: 'graft', key: null, pick: 'CONNECT_GRAFT',
    what: 'a map of your own codebase - find code and trace callers without reading files',
    // Wired as an MCP server and nothing else. `graft init`, which its own README leads
    // with, also installs a statusline, a PostToolUse hook and a .claude/skills/graft/
    // SKILL.md into the project. All three collide with what Mellu.mate already owns: the
    // hook set in hooks/hooks.json, and a token budget that CI fails on. The MCP server is
    // the part that carries the benefit, and it costs nothing until a tool is called.
    //
    // graft now ships as Trail, from the same repository (trailhq/Trail-Code): the old
    // @nanonets/graft package stopped at 0.30.1. The server keeps the name graft here, so a
    // project that added it before keeps its tool names (mcp__graft__*), which explore-code
    // looks for, and its map still lives in graft/.
    note: [
      'graft (now published as Trail) needs a map before its tools return anything. In the project, run:',
      '  npx -y @trailhq/trail-code@0.30.5 build',
      'Add graft/ to .gitignore, and run build again after a large change.',
      'It sends anonymous usage events to its makers once a day, one more when it installs,',
      'and checks npm for a new version. Set DO_NOT_TRACK=1 to switch these off.',
    ],
    add: () => ['-s', 'project', 'graft', '--', 'npx', '-y', '@trailhq/trail-code@0.30.5', 'mcp'],
  },
  {
    name: 'context7', key: 'CONTEXT7_API_KEY',
    what: 'current library docs, so it stops guessing at APIs that changed',
    where: 'https://context7.com/dashboard',
    add: (v) => ['-s', 'local', 'context7', '-e', `CONTEXT7_API_KEY=${v}`, '--', 'npx', '-y', '@upstash/context7-mcp@4.9.13'],
  },
  {
    name: 'github', key: 'GITHUB_TOKEN',
    what: 'issues and pull requests without leaving the session',
    where: 'https://github.com/settings/tokens',
    add: (v) => ['-s', 'local', 'github', '--transport', 'http', 'https://api.githubcopilot.com/mcp/',
      '-H', `Authorization: Bearer ${v}`],
  },
];

// These authenticate through a browser. No key exists to put in a form, so no script can
// set them up - saying "run /mcp" is the honest answer, not a limitation to work around.
const OAUTH_ONLY = ['figma', 'notion', 'linear', 'slack', 'atlassian', 'sentry', 'higgsfield'];

// /mcp signs in to a server that is already added; it cannot add one. So where an address
// has been verified - an unauthenticated request answering 401 with OAuth metadata, the
// same bar as the list above - print the exact command that adds it. The others stay
// name-only until someone checks theirs.
//
// Higgsfield sits here and not in CONNECTORS on purpose. --apply wires every no-key entry
// in CONNECTORS at once, into a committed .mcp.json. A generation service that bills per
// call does not belong in a batch nobody picked it out of, or in a file teammates inherit.
// `claude mcp add` defaults to local scope, so this lands private to the one account that
// pays for it.
//
// Checked 2026-12-16: each answers 401 with OAuth metadata, and its sign-in server takes
// new clients on its own (dynamic client registration), so /mcp can finish the sign-in.
// Slack answers 401 too but takes no new clients, so it stays a name.
const OAUTH_ADD = {
  figma: { url: 'https://mcp.figma.com/mcp', what: 'read your Figma designs and turn them into code' },
  notion: { url: 'https://mcp.notion.com/mcp', what: 'read and write your Notion pages' },
  linear: { url: 'https://mcp.linear.app/mcp', what: 'read and update your Linear issues' },
  atlassian: { url: 'https://mcp.atlassian.com/v1/mcp', what: 'Jira issues and Confluence pages' },
  sentry: { url: 'https://mcp.sentry.dev/mcp', what: 'read the errors Sentry caught in your app' },
  higgsfield: {
    url: 'https://mcp.higgsfield.ai/mcp',
    what: 'image and video generation - every generation spends credits on your Higgsfield account',
  },
};
const oauthHowTo = (pad) => Object.entries(OAUTH_ADD).flatMap(([n, o]) => [
  `${pad}${n}: ${o.what}`,
  `${pad}  claude mcp add --transport http ${n} ${o.url}`,
  `${pad}  then run /mcp and sign in`,
]);

// Keys that no MCP server needs, but something else in the project does. Imported from the
// generation catalog rather than restated, so the form and the adapters cannot drift apart.
const PROVIDERS = GEN.filter((p) => p.key).map((p) => ({
  key: p.key,
  what: `${p.modalities.join(', ')} generation - ${p.note}`,
  where: p.where,
}));

// Keys for a service with no official MCP server. Mellu.mate wires nothing for these: the
// form holds the key so the project's own code can read it from .env, and Claude still
// never sees it. --apply ignores them.
//
// The reason they are not CONNECTORS is the reason CONNECTORS is short. Jev had more than
// ten community MCP servers the day this was written, each days old with one maintainer,
// and a connector entry would hand the user's paid key to whichever one was picked. The
// API itself was checked the usual way: an unauthenticated POST answers 403 "Must supply
// an API key". When TypeSafe ships its own server, it moves up into CONNECTORS.
const KEY_ONLY = [
  {
    name: 'jev', key: 'TYPESAFE_API_KEY',
    what: 'Jev typed judgments - classify, score, pick one option - no official MCP server yet, so nothing is wired; the key is here for your own code to read',
    where: 'https://console.typesafe.ai/',
  },
];

const args = process.argv.slice(2);
const has = (n) => args.includes(`--${n}`);
const die = (m) => { console.error(`error: ${m}`); process.exit(1); };

// Values are read but never returned to a caller that prints. Only `present` is safe to
// show. Values go to writeSecret() and nowhere else - never to argv, never to a log.
//
// The parsing itself lives in env.mjs, shared with generate.mjs. It used to live here as
// well as there, in two versions that disagreed about an indented key and about what to
// do with a trailing comment. One reader cannot drift from itself.
const readForm = () => readEnv(process.cwd());

// A switch is on when something is written after it, unless that says no. A blank line,
// or "no", "off", "false" or "0", leaves the connector out.
const switchedOn = (v) => v !== undefined && !/^(no|n|off|false|0)$/i.test(v.trim());
const asked = (c, values) => (c.key ? values.has(c.key) : switchedOn(values.get(c.pick)));

// The block a project's .env.example carries, as one entry per line to fill in. Built from
// the catalog rather than kept by hand, so the form and the catalog cannot drift apart.
const FORM_HEAD = [
  '# --- Mellu.mate connectors -------------------------------------------',
  '# Fill in only what you have. Anything left blank stays switched off.',
  // This block gets appended to a project's .env.example, and that project has no scripts/
  // directory - the script lives inside the plugin. Naming a path that isn't there sent
  // people looking for a file they don't have, so name the command instead.
  '# Then run /mellu:connect in Claude Code to apply them.',
];
const FORM_ENTRIES = [
  ...CONNECTORS.filter((c) => !c.key).map((c) => ({
    key: c.pick, lines: [`# ${c.what}`, '# no key needed: write yes to add it', `${c.pick}=`],
  })),
  ...[...CONNECTORS.filter((c) => c.key), ...PROVIDERS, ...KEY_ONLY].map((c) => ({
    key: c.key, lines: [`# ${c.what}`, `# get one: ${c.where}`, `${c.key}=`],
  })),
];
const FORM_TAIL = [
  `# Browser sign-in only, no key to paste: ${OAUTH_ONLY.join(', ')}`,
  '# Add those with /mcp inside Claude Code.',
  ...oauthHowTo('# '),
];
const formText = () => ['', ...FORM_HEAD, ...FORM_ENTRIES.flatMap((e) => ['', ...e.lines]), '', ...FORM_TAIL, ''].join('\n');

if (has('list') || args.length === 0) {
  console.log('\nConnectors. Only the ones filled in .env are added: a key, or yes after a CONNECT_ line.\n');
  for (const c of CONNECTORS) {
    console.log(`  ${c.name.padEnd(12)} ${(c.key ?? `${c.pick}=yes`).padEnd(22)} ${c.what}`);
    // A connector that needs a one-time local step says so where it is chosen, not after
    // it is already wired. Adding the server is not the same as it working.
    if (c.note) for (const line of c.note) console.log(`  ${''.padEnd(12)}   ${line}`);
  }
  console.log('\nAlso read from .env:\n');
  for (const p of PROVIDERS) console.log(`  ${''.padEnd(12)} ${p.key.padEnd(20)} ${p.what}`);
  console.log('\nKey only, nothing wired (your own code reads it from .env):\n');
  for (const k of KEY_ONLY) console.log(`  ${k.name.padEnd(12)} ${k.key.padEnd(20)} ${k.what}`);
  console.log(`\nBrowser sign-in only, cannot be scripted: ${OAUTH_ONLY.join(', ')}`);
  console.log('  Add those with /mcp inside Claude Code.');
  for (const line of oauthHowTo('  ')) console.log(line);
  console.log('');
  process.exit(0);
}

if (has('form')) {
  console.log(formText());
  process.exit(0);
}

// Adds the block to the project's .env.example, or, where an older block is there, only the
// lines it lacks. Claude cannot read .env.example (permissions.deny covers .env.*), so it
// cannot see which lines are missing; this script can. The form holds no values, and only
// key names are printed.
if (has('write-form')) {
  const path = resolve(process.cwd(), '.env.example');
  const text = existsSync(path) ? readFileSync(path, 'utf8') : '';
  const there = (k) => new RegExp(`^\\s*(?:export\\s+)?${k}\\s*=`, 'm').test(text);
  const sep = text && !text.endsWith('\n') ? '\n' : '';
  if (!text.includes(FORM_HEAD[0].slice(2, 30))) {
    appendFileSync(path, sep + formText().replace(/^\n/, text ? '\n' : ''));
    console.log(`Added the connector form to .env.example (${FORM_ENTRIES.length} lines to fill in).`);
    process.exit(0);
  }
  const missing = FORM_ENTRIES.filter((e) => !there(e.key));
  if (!missing.length) {
    console.log('.env.example already has every connector line.');
    process.exit(0);
  }
  appendFileSync(path, sep + missing.flatMap((e) => ['', ...e.lines]).join('\n') + '\n');
  console.log(`Added to .env.example: ${missing.map((e) => e.key).join(', ')}`);
  process.exit(0);
}

const { values, exists } = readForm();

// Connectors that were removed, by the .env key that used to switch them on. Someone who
// filled one in still has the server in their config, wired by an earlier --apply, and the
// key in .env now does nothing at all. So --status and --apply say both, and name the
// command that takes the server out. Key names only, as everywhere else in this file.
const REMOVED = [
  { key: 'DATABASE_URL', name: 'postgres', why: 'its package is no longer supported, and it put the database password in the process list' },
];
const removedNotes = () => REMOVED.filter((r) => values.has(r.key)).flatMap((r) => [
  `  ${r.key} is set, but the ${r.name} connector was removed: ${r.why}.`,
  `  If you added it before, take it out with: claude mcp remove ${r.name} -s local`,
]);

if (has('status')) {
  if (!exists) console.log('\nNo .env yet. Copy .env.example to .env and fill in what you have.\n');
  console.log('\nForm status - key names only, values are never printed:\n');
  for (const c of CONNECTORS) {
    const state = c.key
      ? (values.has(c.key) ? 'key present' : 'not set')
      : (asked(c, values) ? 'switched on' : `off (write yes after ${c.pick}= to add it)`);
    console.log(`  ${c.name.padEnd(12)} ${state}`);
  }
  for (const p of [...PROVIDERS, ...KEY_ONLY]) {
    console.log(`  ${p.key.padEnd(20)} ${values.has(p.key) ? 'key present' : 'not set'}`);
  }
  const removed = removedNotes();
  if (removed.length) console.log(['', 'Removed:', ...removed].join('\n'));
  console.log(`\nOAuth-only (use /mcp): ${OAUTH_ONLY.join(', ')}\n`);
  process.exit(0);
}

if (!has('apply')) die('use --list, --form, --write-form, --status, or --apply');

const dry = has('dry-run');
const todo = CONNECTORS.filter((c) => asked(c, values));
for (const line of removedNotes()) console.log(line);

if (todo.length === 0) {
  console.log('\nNothing to add: no connector is filled in .env - no key, and no CONNECT_ line set to yes.');
  console.log('Run --list to see what is available.\n');
  process.exit(0);
}

console.log(dry ? '\nDRY RUN - nothing will be configured\n' : '');
let failed = 0;
for (const c of todo) {
  const secret = c.key ? values.get(c.key) : undefined;
  // The placeholder stands in wherever the value would have gone - an env var for
  // context7, inside a header for github. Swapping it in the config afterwards works the
  // same in both.
  const token = secret ? placeholder() : undefined;
  const argv = c.add(token);
  const scope = argv[1];
  const where = scope === 'project' ? '.mcp.json (needs your approval on next start)' : '~/.claude.json (private to you)';
  const announce = () => {
    console.log(`  added ${c.name.padEnd(12)} -> ${where}`);
    if (c.note) for (const line of c.note) console.log(`  ${''.padEnd(12)}   ${line}`);
  };
  if (dry) {
    console.log(`  would add ${c.name.padEnd(12)} -> ${where}`);
    if (c.note) for (const line of c.note) console.log(`  ${''.padEnd(12)}   ${line}`);
    continue;
  }
  const r = runClaude(['mcp', 'add', ...argv]);
  if (r.ok) {
    if (!secret) {
      announce();
      continue;
    }
    const sub = writeSecret(r.out, token, secret);
    if (sub.ok) {
      announce();
      continue;
    }
    // Leaving a half-written server behind would fail later and look like the
    // connector is broken, so take it back out.
    failed++;
    console.log(`  FAILED ${c.name.padEnd(12)} ${sub.why}`);
    const undo = runClaude(['mcp', 'remove', c.name, '-s', scope]);
    console.log(`         ${undo.ok ? 'rolled back, nothing left behind' : `could not roll back - remove "${c.name}" with /mcp`}`);
    continue;
  }
  failed++;
  if (r.notFound) {
    console.log(`  FAILED ${c.name.padEnd(12)} could not run the "claude" CLI - is it on your PATH?`);
  } else if (r.unsafeForShell) {
    // Names the connector, never the value.
    console.log(`  SKIPPED ${c.name.padEnd(11)} its value contains % or ", which cmd.exe would corrupt on the`);
    console.log(`          way into the config. Add this one by hand with /mcp instead.`);
  } else {
    const msg = String(r.error.stderr ?? r.error.message).split('\n')[0].slice(0, 160);
    // Asking twice is not a failure: the server from the last --apply is still there.
    if (/already exists/i.test(msg)) {
      failed--;
      console.log(`  kept  ${c.name.padEnd(12)} already added, left as it was`);
    } else {
      console.log(`  FAILED ${c.name.padEnd(12)} ${msg}`);
    }
  }
}

if (!dry) {
  console.log(`\n${todo.length - failed} of ${todo.length} configured.`);
  console.log('Project-scope servers stay at "pending approval" until you accept them - that gate');
  console.log('is deliberate, since an MCP server is third-party code with a prompt-injection surface.');
  // Named, not urged: these are for people who use the service, and --list has the commands.
  console.log(`\nNot added here, since they sign in through a browser: ${OAUTH_ONLY.join(', ')}.`);
  console.log('Only if you use one: run --list for the command that adds it, then /mcp to sign in.\n');
}
process.exit(failed ? 1 : 0);
