// When another plugin keeps Claude Code from running Mellu.mate's hooks, the user hears it once.
//
// Claude Code runs plugins' hooks in a chain, and a plugin early in the chain can pass an event
// on past the rest. Claude Code then queues a notice for Claude, such as:
//
//   mellu: its classic.Stop hook was skipped. "cc-plugin-sec-default" runs first and sent the
//   event on past it.
//
// On 2026-11-02 and 03 that notice came 34 times in one project, for the session opener, the
// Stop hook and compaction: for two days no check ran after a change, and nothing told the
// user. The message hook still ran, so it reads the notice here and asks Claude to tell the
// user once a session, naming the plugin and what they lose.
//
// Each message reads only what the session record gained since the last one, from an offset
// kept per session. Reading only the end missed every notice in that project: tool output
// after them put them 4 to 5 MB back in records of 7 and 46 MB.
import { openSync, readSync, fstatSync, closeSync, existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

// A record seen for the first time is read whole, up to this much from its end.
const MAX_READ = 64 * 1024 * 1024;

// The notice as Claude Code words it, read from the record's own entry, so no escaping is left.
const NOTICE = /(?:^|\n)mellu: its ([\w.-]+) hook was skipped\.\s*"([^"]+)" runs first/g;

// What the user loses when that hook does not run, in plain words.
const LOSS = {
  'classic.Stop': 'the checks that run after each change do not run, so a change that breaks something is not caught',
  'classic.SessionStart': 'a new session does not start from the saved plan and what is left to do',
  'classic.PreToolUse': 'the safety checks on commands do not run: secrets in a commit, packages that do not exist, downloads that run at once',
  'session.compact': 'the plan is not carried over when the conversation is compacted',
};

// The whole lines of the record from `from` on, and where the last whole line ends. A line
// Claude Code is still writing is left for the next message, not skipped for good.
function readFrom(path, from) {
  let fd;
  try {
    fd = openSync(path, 'r');
    const size = fstatSync(fd).size;
    const start = size < from ? 0 : Math.max(from, size - MAX_READ);
    const buf = Buffer.alloc(size - start);
    readSync(fd, buf, 0, buf.length, start);
    const lastBreak = buf.lastIndexOf(0x0a);
    if (lastBreak === -1) return { text: '', end: start };
    return { text: buf.subarray(0, lastBreak + 1).toString('utf8'), end: start + lastBreak + 1 };
  } catch {
    return { text: '', end: from };
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

// [{ hook, plugin }] in a piece of the record, each pair once. Only entries Claude Code queued
// itself count: a file Claude read, a tool's output or a pasted message can hold the same words,
// and this repository's own tests do.
export function skippedIn(text) {
  const seen = new Map();
  for (const line of String(text).split('\n')) {
    if (!line.includes('hook was skipped')) continue;
    let entry;
    try { entry = JSON.parse(line); } catch { continue; }
    if (entry?.type !== 'queue-operation' || typeof entry.content !== 'string') continue;
    for (const m of entry.content.matchAll(NOTICE)) seen.set(`${m[1]}|${m[2]}`, { hook: m[1], plugin: m[2] });
  }
  return [...seen.values()];
}

// The note for Claude, or null. Each hook and plugin is told once a session: the Stop notice
// comes back after every turn, and the user needs to hear it once, not every time.
export function skippedNote(transcriptPath, sessionId, { dir = join(tmpdir(), 'mellu-skipped') } = {}) {
  if (!transcriptPath) return null;
  const stateFile = join(dir, `${String(sessionId ?? 'none').replace(/[^\w-]/g, '_')}.json`);
  let state = { offset: 0, told: [] };
  try {
    const saved = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : null;
    if (Number.isInteger(saved?.offset) && Array.isArray(saved?.told)) state = { offset: saved.offset, told: saved.told.map(String) };
  } catch { /* start over */ }
  const { text, end } = readFrom(transcriptPath, state.offset);
  const fresh = skippedIn(text).filter(({ hook, plugin }) => !state.told.includes(`${hook}|${plugin}`));
  try {
    mkdirSync(dir, { recursive: true });
    writeFileSync(stateFile, JSON.stringify({ offset: end, told: [...state.told, ...fresh.map((f) => `${f.hook}|${f.plugin}`)] }));
  } catch { /* read again next time: better than never told */ }
  if (!fresh.length) return null;
  const plugins = [...new Set(fresh.map((f) => f.plugin))];
  const losses = [...new Set(fresh.map((f) => LOSS[f.hook] ?? `its ${f.hook} hook does not run`))];
  return `Mellu.mate: Claude Code skipped ${fresh.length === 1 ? 'one of Mellu.mate\'s hooks' : 'some of Mellu.mate\'s hooks'} ` +
    `in this session, because the plugin ${plugins.map((p) => `"${p}"`).join(' and ')} runs first and passes the event on ` +
    `past it. While that lasts: ${losses.join('; ')}. Before anything else, tell the user this once, in plain ` +
    'words: which plugin, what they lose, and that turning that plugin off (/plugin) or asking its maker brings ' +
    'Mellu.mate back. Then do what they asked. Do not say it again in this session.';
}
