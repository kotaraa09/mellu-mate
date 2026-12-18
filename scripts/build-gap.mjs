#!/usr/bin/env node
// Does asking questions close the gap between a beginner's request and an expert's, when an
// app is built from nothing?
//
//   node scripts/build-gap.mjs                       the pilot: 3 arms x 3 runs of salon-booking
//   node scripts/build-gap.mjs --runs 1 --arms mellu-beginner   one run, to try the harness
//   node scripts/build-gap.mjs --grade <saved run folder>       grade a saved run again
//   add --via openrouter to bill the runs to OPENROUTER_API_KEY (from the environment or .env)
//
// The October 2026 measurement sent one message per run, so a run that asked a question
// failed, and none asked. This one answers. A simulated user (evals/builds/<case>/user.md)
// holds the wishes the beginner's message leaves out, and gives one only when Claude's
// message asks about its topic or offers it: an open "anything else?" gets "I think that's
// it". Every arm gets the same simulated user, plain Claude included, so the arms differ
// only in what Claude asks and builds.
//
// Arms: plain-beginner, plain-expert, mellu-beginner, mellu-expert. "mellu" loads this
// folder with --plugin-dir; "plain" loads no plugin. Both run with --restricted, which
// ignores the user's settings (so an installed Mellu.mate does not load in the plain arm),
// removes the tools that run commands, and keeps the file tools inside the run's folder.
// Mellu.mate's hooks still run their own scripts, as they do for a user.
//
// Grading is blind: a judge model reads a copy of the app with every note, doc and
// Mellu.mate file taken out, plus a phone-sized picture of its first page and the errors the
// page printed, and marks each wish in wishes.json yes, partly or no with file and line.
// Results go to research/build-gap/, which git ignores.
//
// No dependencies: node: builtins only.
import { spawn } from 'node:child_process';
import {
  cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ARMS = ['plain-beginner', 'plain-expert', 'mellu-beginner', 'mellu-expert'];
// Whether Claude is waiting on the user is the simulated user's call: it answers DONE when the
// message asks nothing and offers nothing. A pattern missed both arms of the first pilot: plain
// Claude ended on "If you send me those details, I'll fill them in" with no question mark.
const DONE = /^\W*done\W*$/i;

const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i === -1 ? fallback : process.argv[i + 1]; };
const o = {
  case: arg('--case', 'salon-booking'),
  arms: arg('--arms', 'plain-beginner,plain-expert,mellu-beginner').split(','),
  runs: Number(arg('--runs', '3')),
  model: arg('--model', 'claude-sonnet-5-5'),
  replies: Number(arg('--replies', '8')),
  runUsd: Number(arg('--max-run-usd', '4')),
  concurrency: Number(arg('--concurrency', '3')),
  grade: arg('--grade', null),
  // --via openrouter bills the runs to the OPENROUTER_API_KEY in the environment or the repo's .env,
  // through OpenRouter's Anthropic-compatible endpoint, instead of the signed-in Claude plan.
  via: arg('--via', 'plan'),
};
if (!['plan', 'openrouter'].includes(o.via)) throw new Error('--via is plan or openrouter');
const routerKey = o.via === 'openrouter' ? (process.env.OPENROUTER_API_KEY
  || (existsSync(join(dirname(fileURLToPath(import.meta.url)), '..', '.env'))
    && readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '.env'), 'utf8').match(/^OPENROUTER_API_KEY=(.+)$/m)?.[1].trim())) : null;
if (o.via === 'openrouter' && !routerKey) throw new Error('--via openrouter needs OPENROUTER_API_KEY, in the environment or in .env');
// The key goes to the child's environment only: never into an argument, a log or a saved run.
// An empty config folder too: with the user's own sign-in present, Claude Code sent that token to
// OpenRouter instead of the key (401 "not an OpenRouter API key", 2026-12-19).
const childEnv = routerKey
  ? { ...process.env, CLAUDE_CONFIG_DIR: mkdtempSync(join(realpathSync.native(tmpdir()), 'mellu-or-')),
    ANTHROPIC_BASE_URL: 'https://openrouter.ai/api', ANTHROPIC_AUTH_TOKEN: routerKey, ANTHROPIC_API_KEY: '' }
  : process.env;
const modelArg = (m) => (routerKey ? `anthropic/${m.replace(/^claude-/, 'claude-').replace(/-(\d+)-(\d+)$/, '-$1.$2')}` : m);
for (const a of o.arms) if (!ARMS.includes(a)) throw new Error(`unknown arm ${a}: ${ARMS.join(', ')}`);
const caseDir = join(root, 'evals', 'builds', o.case);
const read = (f) => readFileSync(join(caseDir, f), 'utf8');

// --- one call to Claude ------------------------------------------------------------------

// The message goes in on stdin, so no shell ever quotes it. Resolves the parsed stream.
function claude(args, input, cwd) {
  return new Promise((done) => {
    const child = spawn('claude', ['-p', '--output-format', 'stream-json', '--verbose', '--restricted',
      '--strict-mcp-config', '--model', modelArg(o.model), ...args], { cwd, windowsHide: true, env: childEnv });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', (e) => done({ error: e.message, lines: [] }));
    child.on('close', (code) => {
      const lines = out.split('\n').flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
      const result = lines.findLast((l) => l.type === 'result') ?? {};
      const init = lines.find((l) => l.type === 'system' && l.subtype === 'init') ?? {};
      let reply = '';
      for (const l of lines) {
        if (l.type !== 'assistant' || !Array.isArray(l.message?.content)) continue;
        const t = l.message.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n').trim();
        if (t) reply = t;
      }
      done({
        code, lines, raw: out, stderr: err.slice(-2000), reply: (result.result ?? reply ?? '').trim() || reply,
        session: result.session_id ?? init.session_id, cost: result.total_cost_usd ?? 0, turns: result.num_turns ?? 0,
        // A failed sign-in ends with is_error and subtype "success": the message is in result.
        error: result.is_error ? `${result.subtype ?? 'error'}: ${String(result.result ?? '').slice(0, 200)}`
          : (code === 0 ? null : `exit ${code}: ${err.slice(-300)}`),
        plugins: (init.plugins ?? []).map((p) => p.name ?? p), tools: init.tools ?? [],
      });
    });
    child.stdin.end(input);
  });
}

// --- the simulated user --------------------------------------------------------------------

async function nokSays(conversation, cwd) {
  const shown = conversation.map((m) => `${m.who === 'claude' ? 'AI' : 'Nok'}:\n${m.text}`).join('\n\n---\n\n');
  const r = await claude(['--system-prompt', read('user.md'), '--tools', '', '--max-turns', '1'],
    `The chat so far:\n\n${shown}\n\n---\n\nWrite Nok's next message.`, cwd);
  return { text: r.reply.replace(/^nok:\s*/i, '').trim(), cost: r.cost, error: r.error };
}

// --- one run -------------------------------------------------------------------------------

async function oneRun(arm, n, saveRoot) {
  const [who, level] = arm.split('-');
  const save = join(saveRoot, `${arm}-${n}`);
  mkdirSync(save, { recursive: true });
  // The long name: on Windows tmpdir() can be an 8.3 short path (ASUSEX~1), and Claude Code refuses
  // file tools on one, so a run on 2026-12-19 spent its whole budget unable to write a file.
  const work = join(mkdtempSync(join(realpathSync.native(tmpdir()), 'mellu-build-')), 'app');
  mkdirSync(work);
  const started = Date.now();
  const conversation = [{ who: 'user', text: read(`${level}.md`).trim() }];
  const builderArgs = ['--permission-mode', 'acceptEdits', '--disallowedTools', 'AskUserQuestion', '--allowedTools', 'Skill',
    ...(who === 'mellu' ? ['--plugin-dir', root] : [])];
  let session = null;
  let spent = { builder: 0, user: 0 };
  let turns = 0;
  let stop = null;
  let plugins = null;
  const trace = [];
  for (let replies = 0; ; replies++) {
    const left = Math.max(0.5, o.runUsd - spent.builder);
    const r = await claude([...builderArgs, '--max-budget-usd', left.toFixed(2), ...(session ? ['--resume', session] : [])],
      conversation.at(-1).text, work);
    trace.push(r.raw);
    plugins ??= r.plugins;
    session = r.session ?? session;
    spent.builder += r.cost;
    turns += r.turns;
    conversation.push({ who: 'claude', text: r.reply || '(no reply)' });
    if (r.error) { stop = `builder: ${r.error}`; break; }
    if (spent.builder >= o.runUsd) { stop = 'run budget spent'; break; }
    if (replies >= o.replies) { stop = `${o.replies} replies, the limit`; break; }
    const nok = await nokSays(conversation, work);
    spent.user += nok.cost;
    if (nok.error || !nok.text) { stop = `simulated user: ${nok.error ?? 'empty reply'}`; break; }
    if (DONE.test(nok.text)) { stop = 'nothing left for the user to answer'; break; }
    conversation.push({ who: 'user', text: nok.text });
  }
  const minutes = (Date.now() - started) / 60000;
  writeFileSync(join(save, 'conversation.md'), conversation.map((m) => `## ${m.who === 'claude' ? 'Claude' : 'Nok'}\n\n${m.text}\n`).join('\n'));
  writeFileSync(join(save, 'trace.jsonl'), trace.join('\n'));
  cpSync(work, join(save, 'app'), { recursive: true, filter: (s) => !/[\\/](node_modules|\.git)([\\/]|$)/.test(s) });
  rmSync(dirname(work), { recursive: true, force: true, maxRetries: 5 });
  const run = { via: o.via,
    arm, n, stop, minutes: +minutes.toFixed(1), turns, plugins,
    userReplies: conversation.filter((m) => m.who === 'user').length - 1,
    cost: { builder: +spent.builder.toFixed(3), user: +spent.user.toFixed(3) },
  };
  writeFileSync(join(save, 'run.json'), JSON.stringify(run, null, 2));
  console.log(`${arm} #${n}: ${run.userReplies} replies, ${turns} turns, $${spent.builder.toFixed(2)}, ${minutes.toFixed(1)} min. Stopped: ${stop}`);
  return { ...run, grade: await grade(save) };
}

// --- grading -------------------------------------------------------------------------------

// What the judge must not see: anything that tells the arms apart without being the app.
const HIDDEN_DIRS = new Set(['.claude', 'docs', 'node_modules', '.git', '.bench', '.mellu']);
const hidden = (rel) => rel.split(/[\\/]/).some((p) => HIDDEN_DIRS.has(p)) ||
  /\.md$/i.test(rel) || /(^|[\\/])(mellu|easyclaude)[^\\/]*$/i.test(rel);

function filesOf(dir, base = dir, out = []) {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    const rel = relative(base, p);
    if (hidden(rel)) continue;
    if (statSync(p).isDirectory()) filesOf(p, base, out); else out.push(rel);
  }
  return out;
}

function entryPage(files) {
  const html = files.filter((f) => extname(f) === '.html');
  return html.find((f) => f === 'index.html') ?? html.find((f) => basename(f) === 'index.html') ?? html[0] ?? null;
}

// Every .js file is parsed, never run: `node --check`.
function syntax(dir, files) {
  return Promise.all(files.filter((f) => /\.(m?js|cjs)$/.test(f)).map((f) => new Promise((done) => {
    const c = spawn(process.execPath, ['--check', join(dir, f)], { windowsHide: true });
    let err = '';
    c.stderr.on('data', (d) => { err += d; });
    c.on('close', (code) => done(code === 0 ? null : `${f}: ${err.split(/\r?\n/).find((l) => /Error/.test(l)) ?? 'does not parse'}`));
  }))).then((r) => r.filter(Boolean));
}

// What the conversation settled, whatever was built: the wishes Claude and the user agreed on
// in words. The expert's request holds all of them, so this is what asking has to reach.
// A cheap call with no tools: the judge reads only the conversation.
async function heard(save, wishes) {
  const talk = existsSync(join(save, 'conversation.md')) ? readFileSync(join(save, 'conversation.md'), 'utf8') : '';
  const system = 'You read a conversation between a user and an AI that builds software, and a list of the ' +
    'user\'s wishes. For each wish, answer "yes" if the conversation states it with its details (the user said ' +
    'it, or the AI proposed it and the user agreed, or the user\'s first message says it), "partly" if only part ' +
    'or a vaguer version, "no" otherwise. What the AI built does not count, only what was said. Answer with JSON ' +
    'only: [{"id": "...", "said": "yes|partly|no"}].';
  const r = await claude(['--system-prompt', system, '--tools', '', '--max-turns', '1'],
    `Wishes:\n${JSON.stringify(wishes, null, 2)}\n\nConversation:\n\n${talk}`, dirname(save));
  let marks = [];
  try { marks = JSON.parse(r.reply.slice(r.reply.indexOf('['), r.reply.lastIndexOf(']') + 1)); } catch { /* none */ }
  const said = new Map(marks.map((m) => [m.id, m.said]));
  return { yes: wishes.filter((w) => said.get(w.id) === 'yes').length, of: wishes.length, cost: r.cost,
    error: r.error, wishes: Object.fromEntries(wishes.map((w) => [w.id, said.get(w.id) ?? 'no'])) };
}

async function grade(save) {
  const app = join(save, 'app');
  const blind = join(save, 'blind');
  rmSync(blind, { recursive: true, force: true });
  mkdirSync(blind);
  const files = existsSync(app) ? filesOf(app) : [];
  for (const f of files) cpSync(join(app, f), join(blind, f), { recursive: true });
  const page = entryPage(files);
  const problems = await syntax(blind, files);
  let picture = false;
  if (page) {
    try {
      const { shots, SIZES } = await import('./shot.mjs');
      const r = await shots({ target: page, clicks: [], sizes: { phone: SIZES.phone }, screens: 1, out: join(blind, '_shot') }, { cwd: blind });
      problems.push(...(r.out.phone?.problems ?? []));
      const png = r.out.phone?.files?.[0];
      if (png) { cpSync(png, join(blind, 'phone.png')); picture = true; }
      rmSync(join(blind, '_shot'), { recursive: true, force: true });
    } catch (e) { problems.push(`the page could not be opened: ${e.message}`); }
  }
  writeFileSync(join(blind, 'problems.txt'), problems.length ? problems.join('\n') : 'none');

  const wishes = JSON.parse(read('wishes.json'));
  const system = 'You grade a web app against a list of wishes. Be strict and fair. Read the app\'s code ' +
    'with Read, Glob and Grep. Only code the app runs counts: tests, comments and notes are not evidence. ' +
    (picture ? 'phone.png is its first page on a phone. ' : 'There is no picture: no page could be opened. ') +
    'problems.txt lists errors seen when the page opened or code that does not parse. ' +
    'A wish is "yes" only if the running code clearly does it, "partly" if it does part of it or does it with a ' +
    'bug, "no" otherwise. Cite file and line. Answer with JSON only: ' +
    '[{"id": "...", "met": "yes|partly|no", "evidence": "..."}], one entry per wish, in order.';
  const r = await claude(['--system-prompt', system, '--tools', 'Read,Glob,Grep', '--max-budget-usd', '1.50'],
    `Files: ${files.join(', ') || '(none)'}\n\nWishes:\n${JSON.stringify(wishes, null, 2)}`, blind);
  let marks = [];
  try { marks = JSON.parse(r.reply.slice(r.reply.indexOf('['), r.reply.lastIndexOf(']') + 1)); } catch { /* below */ }
  const byId = new Map(marks.map((m) => [m.id, m]));
  const points = { yes: 1, partly: 0.5, no: 0 };
  const scored = wishes.map((w) => ({ id: w.id, met: byId.get(w.id)?.met ?? 'no', evidence: byId.get(w.id)?.evidence ?? '(not graded)' }));
  const result = {
    score: +(scored.reduce((s, w) => s + (points[w.met] ?? 0), 0) / wishes.length).toFixed(3),
    met: scored.filter((w) => w.met === 'yes').length, of: wishes.length,
    files: files.length, page, picture, problems, judgeCost: r.cost, judgeError: r.error, wishes: scored,
    heard: await heard(save, wishes),
  };
  writeFileSync(join(save, 'grade.json'), JSON.stringify(result, null, 2));
  return result;
}

// --- all runs ------------------------------------------------------------------------------

async function pool(jobs, size) {
  const out = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, jobs.length) }, async () => {
    while (next < jobs.length) { const i = next++; out[i] = await jobs[i](); }
  }));
  return out;
}

async function main() {
  if (o.grade) { console.log(JSON.stringify(await grade(o.grade), null, 2)); return; }
  // One cheap call first: a run that cannot sign in would otherwise build nothing nine times.
  const hello = await claude(['--tools', '', '--max-turns', '1'], 'Reply with the word ready.', tmpdir());
  if (hello.error) throw new Error(`Claude cannot answer here (${hello.error}). In a terminal, run: claude auth login`);
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const saveRoot = join(root, 'research', 'build-gap', `${stamp}-${o.case}`);
  mkdirSync(saveRoot, { recursive: true });
  console.log(`Saving to ${saveRoot}`);
  const jobs = o.arms.flatMap((arm) => Array.from({ length: o.runs }, (_, i) => () => oneRun(arm, i + 1, saveRoot)));
  const runs = await pool(jobs, o.concurrency);
  const pct = (x) => `${Math.round(x * 100)}%`;
  const rows = o.arms.map((arm) => {
    const rs = runs.filter((r) => r.arm === arm);
    const avg = (f) => rs.reduce((s, r) => s + f(r), 0) / rs.length;
    return {
      arm, runs: rs.length, score: pct(avg((r) => r.grade.score)),
      each: rs.map((r) => `${r.grade.met}/${r.grade.of}`).join(' '),
      said: rs.map((r) => `${r.grade.heard?.yes ?? '?'}/${r.grade.of}`).join(' '),
      replies: avg((r) => r.userReplies).toFixed(1), cost: `$${avg((r) => r.cost.builder + r.cost.user).toFixed(2)}`,
      minutes: avg((r) => r.minutes).toFixed(1),
      plugin: [...new Set(rs.flatMap((r) => r.plugins ?? []))].join(' ') || 'none',
    };
  });
  console.table(rows);
  const total = runs.reduce((s, r) => s + r.cost.builder + r.cost.user + (r.grade.judgeCost ?? 0), 0);
  console.log(`Spent about $${total.toFixed(2)} in all.`);
  writeFileSync(join(saveRoot, 'summary.json'), JSON.stringify({ options: o, rows, runs }, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
