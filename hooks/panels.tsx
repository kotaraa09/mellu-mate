// Mellu.mate's control panel, a button for each Mellu.mate feature, and the record of the
// request in progress: its steps, its recent actions and its cost.
//
// A beginner could not see how far a request had got, or what it cost, without asking -
// and asking is another paid message. And each feature was a command to remember. The
// record feeds the panel here and the progress bar above the prompt
// (hooks/savvy-progress). All of it runs outside the model: it adds nothing to any request.
//
// This is a Claude Code hooks module (early access). Where installed plugins may not load
// one - an older Claude Code, or an account the feature has not reached - nothing here
// runs, and everything else in Mellu.mate works as before.
import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Draft, Fresh, Kept, KeptTalk, Request, RulesInfo, Step, Usage, Waiting } from '../types'
import { adviceFor, compactWindowOf, clearHeld, clearHistory, clearOnResume, clearOnStart, clearOnTurnEnd, floorNow, holdText, stillLong } from './clear-reminder'
import { atEnd, atSubmit, cancelDraft, draftChanged } from './estimate-hooks'
import { FEATURES, FEATURES_DESCRIPTION } from './features'
import { AWAY_MS, NOTE_MODEL, NOTE_SYSTEM, NOTE_TIMEOUT_MS, NOTE_TOKENS, SUGGEST_AT, awayCost, carryOver, hasNote, holdNote, noteCost, notePrompt, shortLog, takeNote } from './fresh-start'
import { ago, askToRestore, keptFrom, keptNote, keptTitle, keptTotal, size } from './kept'
import { HELPERS_DESCRIPTION, helperEnded } from './savvy-progress/register'
import { type Os, toolsNote } from './tools-check'
import { ASK_CLAUDE, CHECK_EVERY_MS, PLUGIN_STEP, RELEASES, installedFrom, latestFrom, newer, updateSteps } from './update'
import { askAboutEdited, rulesFrom, rulesNote } from './rules'

const CONTROLS = 'mellu-controls'
// Each pane's tab is its icon alone: with the control panel, the progress panel, the file tree
// and the feature map open, names were cut to a few letters each. The same icons as the
// control panel's buttons.
const CONTROLS_TITLE = '⚙'

const request = atom({ plugin: 'mellu', key: 'request' } as const, null)
const usage = atom({ plugin: 'mellu', key: 'usage' } as const, {
  costUsd: null, contextTokens: null, contextWindow: null, contextPercent: null,
})
const draft = atom({ plugin: 'mellu', key: 'draft' } as const, null)
// The helpers panel's list and clock (savvy-progress/), written here when a helper's turn ends.
const helpers = atom({ plugin: 'mellu', key: 'agents' } as const, [])
const helpersNow = atom({ plugin: 'mellu', key: 'agentsNow' } as const, 0)
// Whether the control panel leaves out the line under each control. Off: each says what it does.
const controlsBrief = atom({ plugin: 'mellu', key: 'controlsBrief' } as const, false)
// Whether the control panel's "Available skills" list is open. Closed: one row.
const skillsShown = atom({ plugin: 'mellu', key: 'skillsShown' } as const, false)
// The button pressed last, while its note shows (see press), and the /clear question.
const pressed = atom({ plugin: 'mellu', key: 'pressed' } as const, null)
const clearAsk = atom({ plugin: 'mellu', key: 'clearAsk' } as const, false)
// Fresh start's note, and what going on costs after a break; see fresh-start.ts.
const NO_NOTE: Fresh = { status: 'idle', note: null, costUsd: null, after: null }
const fresh = atom({ plugin: 'mellu', key: 'fresh' } as const, NO_NOTE)
const away = atom({ plugin: 'mellu', key: 'away' } as const, null)
// A newer release, and the update the button runs; see update.ts.
const updateInfo = atom({ plugin: 'mellu', key: 'update' } as const, { current: null, latest: null, url: null, status: 'idle' })
// What Blast Radius kept, and what the panel is asking about it; see kept.ts.
const keptItems = atom({ plugin: 'mellu', key: 'kept' } as const, [])
const keptTalk = atom({ plugin: 'mellu', key: 'keptTalk' } as const, {})
const keptShown = atom({ plugin: 'mellu', key: 'keptShown' } as const, false)
// Newer rules than the ones this project was set up with; see rules.ts.
const rulesInfo = atom({ plugin: 'mellu', key: 'rules' } as const, null)

export const LEVELS = ['off', 'commit', 'push', 'pr', 'merge'] as const

// --- figures --------------------------------------------------------------------------
export const money = (usd: number | null): string =>
  usd === null ? '-' : usd < 0.01 ? 'under $0.01' : `$${usd.toFixed(2)}`

export const tokens = (n: number | null): string =>
  n === null ? '-' : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n)

// What fills the conversation, as /context splits it: each part in the window, its share of
// the window, and the colour /context draws it in. Free space and the compaction reserve are
// not parts, and tool schemas loaded on demand sit outside the window, as /context has it.
export type ContextPart = { name: string; tokens: number; percent: number; color: string }

export function contextParts(b: { rawMaxTokens?: number; categories?: ReadonlyArray<{ name: string; tokens: number; color: string; kind: string }> } | undefined): ContextPart[] {
  const window = b?.rawMaxTokens ?? 0
  if (!window) return []
  return (b?.categories ?? [])
    .filter((c) => c.kind === 'used' && c.tokens > 0)
    .map((c) => ({ name: c.name, tokens: c.tokens, percent: (c.tokens / window) * 100, color: c.color }))
    // The largest first: the user looked for it at the start, and found it last.
    .sort((a, b) => b.tokens - a.tokens)
}

// A share as /context prints it: a whole number, and under 1% as such.
export const share = (percent: number): string => (percent < 1 ? '<1%' : `${Math.round(percent)}%`)

// How full the conversation is, as a bar of `width` cells.
export const contextBar = (percent: number | null, width: number): string => {
  const full = percent === null ? 0 : Math.max(0, Math.min(width, Math.round((percent / 100) * width)))
  return '█'.repeat(full) + '░'.repeat(width - full)
}

// --- the step list, from Claude's own -------------------------------------------------
// TodoWrite sends the whole list each time. The Task tools send one change at a time, and
// TaskCreate's id arrives only in its result. The desktop app's task list is below.
export function fromTodos(todos: ReadonlyArray<{ content: string; status: string; activeForm?: string }>): Step[] {
  return todos.map((t, i) => ({
    // Prefixed, so a TaskUpdate's id never lands on one of these.
    id: `todo-${i}`,
    title: t.content,
    doing: t.activeForm || t.content,
    status: t.status === 'completed' || t.status === 'in_progress' ? t.status : 'pending',
  }))
}

export function applyTaskUpdate(steps: Step[], u: { taskId: string; status?: string; subject?: string; activeForm?: string }): Step[] {
  if (u.status === 'deleted') return steps.filter((s) => s.id !== u.taskId)
  return steps.map((s) => (s.id !== u.taskId ? s : {
    ...s,
    title: u.subject ?? s.title,
    doing: u.activeForm ?? s.doing,
    status: u.status === 'completed' || u.status === 'in_progress' || u.status === 'pending' ? u.status : s.status,
  }))
}

// The Claude desktop app gives Claude a task list of its own, shown under its message, and
// Claude keeps that one there instead of TodoWrite. `items` sends the whole list; `advance`
// finishes the step in progress and starts the next; `done` and `start` name steps by number,
// from one. The wrap-up at the end of the turn checks the whole list off.
export const isPlanTool = (tool: unknown): boolean => tool === 'mcp__ccd_turn__update_plan'
const isWrapUp = (tool: unknown): boolean => tool === 'mcp__ccd_turn__wrap_up'

const stepStatus = (s: unknown): Step['status'] => (s === 'completed' || s === 'in_progress' ? s : 'pending')

export function applyPlan(
  steps: Step[],
  u: { items?: ReadonlyArray<{ content?: string; status?: string }>; advance?: boolean; done?: ReadonlyArray<number>; start?: number },
  wrapUp = false,
): Step[] {
  if (wrapUp) return steps.map((s) => ({ ...s, status: 'completed' }))
  if (Array.isArray(u.items)) {
    return u.items.map((t, i) => ({ id: `plan-${i}`, title: String(t.content ?? ''), doing: String(t.content ?? ''), status: stepStatus(t.status) }))
  }
  const next = steps.map((s) => ({ ...s }))
  if (u.advance) {
    const now = next.find((s) => s.status === 'in_progress')
    if (now) now.status = 'completed'
    const after = next.find((s) => s.status === 'pending')
    if (after) after.status = 'in_progress'
  }
  for (const n of u.done ?? []) { const s = next[n - 1]; if (s) s.status = 'completed' }
  const started = typeof u.start === 'number' ? next[u.start - 1] : undefined
  if (started) started.status = 'in_progress'
  return next
}

// --- the recent actions, for a request with no step list -------------------------------
// A user testing 1.1.2 saw only "working" and then "done": Claude kept no step list, and the
// panel had nothing else to show. Each action of the main loop now gets a line in plain
// words, so the panel always shows what is happening.
const base = (p: unknown): string => String(p ?? '').split(/[\\/]/).filter(Boolean).pop() ?? 'a file'
const clip = (s: string, n = 60): string => (s.length > n ? `${s.slice(0, n - 3)}...` : s)

// What one tool call did, said plainly, or null for one that is not news (the step list).
export function actionLabel(e: { tool?: string; [k: string]: any }): string | null {
  const tool = String(e.tool ?? '')
  switch (tool) {
    case 'Edit': case 'MultiEdit': case 'NotebookEdit': return `Changed ${base(e.file_path ?? e.notebook_path)}`
    case 'Write': return `Wrote ${base(e.file_path)}`
    case 'Read': return `Read ${base(e.file_path)}`
    case 'Grep': case 'Glob': return 'Searched the code'
    case 'Bash': case 'PowerShell': if (/\bshot\.mjs\b/.test(String(e.command ?? ''))) return 'Took pictures of the page'
      return e.description ? clip(String(e.description)) : 'Ran a command'
    case 'WebFetch': return 'Read a web page'
    case 'WebSearch': return 'Searched the web'
    case 'Agent': case 'Task': return e.description ? clip(`Asked a helper: ${e.description}`) : 'Asked a helper'
    case 'Skill': return e.skill ? `Used the ${String(e.skill).replace(/^.*:/, '')} skill` : 'Used a skill'
    case 'AskUserQuestion': return 'Asked you a question'
    case 'TodoWrite': case 'TaskCreate': case 'TaskUpdate': case 'TaskList': case 'TaskGet': case 'ToolSearch': return null
  }
  if (isPlanTool(tool) || isWrapUp(tool)) return null
  if (/browser|chrome|preview/i.test(tool)) return 'Looked at the page'
  if (tool.startsWith('mcp__')) return 'Used a connected tool'
  return tool ? `Used ${tool}` : null
}

const RECENT_KEPT = 8
// Newest last. The same line twice in a row is kept once: three reads of one file are news once.
export function addRecent(recent: string[], label: string | null): string[] {
  if (!label || recent[recent.length - 1] === label) return recent
  return [...recent, label].slice(-RECENT_KEPT)
}

// "Step 3 of 6: Building page 2", or null when Claude kept no list for this request.
export function stepLine(steps: Step[]): string | null {
  if (!steps.length) return null
  const done = steps.filter((s) => s.status === 'completed').length
  const now = steps.find((s) => s.status === 'in_progress')
  if (!now) return done === steps.length ? `All ${steps.length} steps done` : `${done} of ${steps.length} steps done`
  return `Step ${steps.indexOf(now) + 1} of ${steps.length}: ${now.doing}`
}

// --- background work still running when a turn ends -----------------------------------
// The turn ends when Claude stops writing, which is not when the work ends: a test run or a
// helper started in the background reports later, and Claude carries on then. A beginner who
// saw "Done" looked, found nothing, and said "it doesn't work". So what Claude Code lists as
// still running at the Stop keeps the request waiting.
//
// A dev server never ends: it serves the page until someone stops it, and is what the user
// opens to look. It is left out, or the bar would wait for ever.
const DEV_SERVERS = [
  /\b(npm|pnpm|yarn|bun)\s+(run\s+)?(dev|start|serve|preview)(?![\w:-])/i,
  /(^|[;&|]\s*|\b(npx|bunx|pnpm\s+exec)\s+)([A-Z_][A-Z0-9_]*=\S*\s+)*(vite|next|nuxt|astro|remix)\b(?!\s+(build|lint|test)\b)/i,
  /\b(ng|webpack)\s+serve\b/i,
  /\b(http-server|live-server|nodemon)\b/i,
  /\bnpx\s+serve\b/i,
  /\bnode\s+\S*server\S*\.[cm]?js\b/i,
  /\bpython3?\s+-m\s+http\.server\b/i,
  /\b(flask\s+run|uvicorn|gunicorn|php\s+-S|hugo\s+server|jekyll\s+serve|rails\s+s(erver)?)\b/i,
  /\bdocker(-|\s+)compose\s+up\b(?!.*\s(-d|--detach)\b)/i,
  /\btail\s+-[fF]\b/,
  // A watcher, such as `npm test -- --watch`, also runs until someone stops it.
  /(^|\s)--watch(All)?\b/,
]

type BackgroundTask = { id?: string; type?: string; status?: string; description?: string; command?: string; agent_type?: string }

export const isDevServer = (t: BackgroundTask): boolean =>
  t.type === 'shell' && DEV_SERVERS.some((re) => re.test(String(t.command ?? '')))

export function waitingOn(tasks: ReadonlyArray<BackgroundTask> | undefined): Waiting[] {
  return (tasks ?? [])
    // Listed as in flight, but a status that says it ended is believed over the list.
    .filter((t) => !/^(completed|failed|killed|stopped|cancell?ed|done)$/i.test(String(t.status ?? '')))
    .filter((t) => !isDevServer(t))
    .map((t) => ({ id: String(t.id ?? ''), label: clip(String(t.description || t.command || t.agent_type || t.type || 'background work')) }))
}

async function readUsage($: any): Promise<Usage> {
  try {
    const u = await $.session.usage()
    return {
      costUsd: u.cost?.usd ?? null,
      contextTokens: u.context?.tokens ?? null,
      contextWindow: u.context?.window ?? null,
      contextPercent: u.context?.percent ?? null,
    }
  } catch {
    return { costUsd: null, contextTokens: null, contextWindow: null, contextPercent: null }
  }
}

// --- the control panel's state, read from the project's own files ---------------------
async function readText($: any, root: string, rel: string): Promise<string | null> {
  try { return String(await $.fs.read(`${root}/${rel}`)) } catch { return null }
}

export type Settings = { autoship: string; cheap: boolean; cheapSince: string | null; plain: boolean; setUp: boolean; git: boolean }

// `git` unknown counts as present: a wrong "Create repo" offer is worse than a missing one.
export function settingsFrom(files: { autoship: string | null; cheap: string | null; local: string | null; state: string | null; git?: boolean }): Settings {
  let autoship = 'off'
  try {
    const a = JSON.parse(files.autoship ?? 'null')
    const level = a?.enabled === true ? (a.through ?? 'commit') : 'off'
    // A level the command does not know arms nothing (scripts/autoship.mjs), so it reads as off.
    autoship = (LEVELS as readonly string[]).includes(level) ? level : 'off'
  } catch { /* a broken file arms nothing; the command reports it */ }
  let plain = false
  try { plain = JSON.parse(files.local ?? 'null')?.outputStyle === 'mellu:plain' } catch { /* not plain */ }
  // /mellu:cheap-session writes the day it was turned on into its file.
  const cheapSince = files.cheap?.match(/\d{4}-\d{2}-\d{2}/)?.[0] ?? null
  return { autoship, cheap: files.cheap !== null, cheapSince, plain, setUp: files.state !== null && !files.state.includes('easyclaude:not-kicked-off'), git: files.git ?? true }
}

// The project folder and each folder above it, nearest first.
export function foldersUp(root: string): string[] {
  const out: string[] = []
  let dir = root.replace(/[\\/]+$/, '')
  for (let i = 0; i < 30 && dir; i++) {
    out.push(dir)
    const up = dir.replace(/[\\/][^\\/]*$/, '')
    if (up === dir) break
    dir = up
  }
  return out
}

// Whether the project, or a folder above it, is a git repository. Autoship needs one. All
// at once: one at a time, a deep folder kept the control panel waiting on every redraw.
async function hasGit($: any, root: string): Promise<boolean> {
  const found = await Promise.all(foldersUp(root).map((dir) => $.fs.exists(`${dir}/.git`).then(Boolean, () => true)))
  return found.some(Boolean)
}

// Read each time the panel draws, so a setting changed by a command shows at once. The files
// are read side by side: one after another, they held each redraw back after a press.
async function readSettings($: any): Promise<Settings> {
  let root: string
  try { root = await $.session.root() } catch { return settingsFrom({ autoship: null, cheap: null, local: null, state: null }) }
  const [locations, autoship, cheap, local, git, usual] = await Promise.all([
    readText($, root, '.claude/easyclaude.json'),
    readText($, root, '.claude/autoship.json'),
    readText($, root, '.claude/cheap-session'),
    readText($, root, '.claude/settings.local.json'),
    hasGit($, root),
    readText($, root, 'docs/STATE.md'),
  ])
  let statePath = 'docs/STATE.md'
  try { statePath = JSON.parse(locations ?? 'null')?.files?.state ?? statePath } catch { /* default */ }
  const state = statePath === 'docs/STATE.md' ? usual : await readText($, root, statePath)
  return settingsFrom({ autoship, cheap, local, state, git })
}

// The plan file, if the project has one, and whether cheap mode is on: for the /clear note.
async function planAndCheap($: any): Promise<{ plan: string | null; cheap: boolean }> {
  let root: string
  try { root = await $.session.root() } catch { return { plan: null, cheap: false } }
  let plan = 'docs/STATE.md'
  try { plan = JSON.parse((await readText($, root, '.claude/easyclaude.json')) ?? 'null')?.files?.state ?? plan } catch { /* default */ }
  return {
    plan: (await readText($, root, plan)) !== null ? plan : null,
    cheap: (await readText($, root, '.claude/cheap-session')) !== null && !(await tracked($, root, '.claude/cheap-session')),
  }
}

// Whether git tracks the file. A cheap-session file that came with the repository is not this
// user's, and prompt-check.mjs ignores it (personal.mjs); so does the /clear note.
async function tracked($: any, root: string, rel: string): Promise<boolean> {
  try {
    const run = await $.process.run(['git', 'ls-files', '--error-unmatch', rel], { cwd: root, timeoutMs: 5000 })
    return run.exitCode === 0
  } catch { return false }
}

// --- drawing helpers --------------------------------------------------------------------
const RULE = '─'.repeat(200)

const paneWidth = (e: any): number => Math.max(24, Number(e?.props?.bodyColumns) || 40)

// The labels for LEVELS, so the two lists cannot drift apart. In git's own words, as the
// user asked in 1.8.0: the words a tutorial or an error message uses are the ones to learn,
// and the line under the setting says in plain words what each does.
const LEVEL_LABELS: Record<string, string> = {
  off: 'Off', commit: 'Commit', push: 'Commit + push', pr: 'Commit + push + PR', merge: 'Commit + push + merge',
}
const LEVEL_OPTIONS = LEVELS.map((value) => ({ value, label: LEVEL_LABELS[value] ?? value }))

// One "Create repo" request at a time: a double click must not cost two turns.
let repoAskedAt = 0
const createRepo = async ($: any) => {
  const now = await $.clock.now()
  if (now - repoAskedAt < 60_000) return
  repoAskedAt = now
  // Not awaited, as in press: a message waits while Claude works.
  void say($, CREATE_REPO)
}
// Each button and setting says what it does, and whether it changes anything, in one short
// line under its name: a beginner should neither press one by mistake nor be afraid to press
// it. Until 1.7.0 the lines hid behind "What do these do?", and the buttons alone did not say
// what they do. Shown all the time, they made a long panel, so a wide pane sets the buttons
// two to a row, and "Hide descriptions" at the bottom takes the lines away for someone who
// knows the buttons.
const AUTOSHIP_NAME = 'When a task is done'
// What the picked level does once a task is finished and its checks pass, in plain words,
// and in fine print what it needs (commands/autoship.md checks each before it is set).
const LEVEL_NOTES: Record<string, string> = {
  off: 'When a task is done, Claude asks before it commits anything',
  commit: 'When a task is done and its checks pass, Claude saves it as a commit on a work branch. Nothing leaves your computer',
  push: 'When a task is done and its checks pass, Claude commits it and uploads the branch',
  pr: 'When a task is done and its checks pass, Claude commits, uploads and opens a pull request for review',
  merge: 'When a task is done and its checks pass, Claude commits, uploads, opens a pull request and merges it into main once CI passes',
}
const LEVEL_NEEDS: Record<string, string> = {
  push: 'Needs a remote, such as a GitHub repository you can push to',
  pr: 'Needs GitHub access: the gh CLI, signed in',
  merge: 'Needs GitHub access (the gh CLI, signed in) and write access to main',
}
const NO_GIT_NOTE = 'No git repository yet, so nothing can be committed or undone'
const NO_GIT_NEEDS = 'git init starts one in this folder. Nothing is uploaded'
// Not "for this session": /mellu:cheap-session's file is read by every session until /mellu:full
// clears it, and a user who forgot it was on got told to /clear in each one (2026-12-16).
const CHEAP_NOTE = 'Fewer tokens: shorter replies and fewer checks. Stays on in every session until you turn it off'
const PLAIN_NOTE = 'Replies without code terms or file paths'
const SAVE_NOTE = (autoship: string, git: boolean): string =>
  !git ? 'Needs a git repository first: git init, under Settings'
    : ['push', 'pr', 'merge'].includes(autoship) ? 'Runs the checks, commits the work, then pushes it'
      : 'Runs the checks and commits the work. Asks before pushing'

// A card is a Button that holds its name and its line as one control. Claude Code draws one
// from 2.1.337; an older one refuses the tree, and the whole panel would go blank. VS Code
// and the phone apps draw a card's label alone, so there the line sits under a plain button.
const CARDS_FROM = '2.1.337'
let cardsKnown: Promise<boolean> | null = null
const engineDrawsCards = ($: any): Promise<boolean> =>
  (cardsKnown ??= Promise.resolve()
    .then(() => $.session.version())
    .then((v: any) => typeof v?.version === 'string' && !newer(CARDS_FROM, v.version), () => false))
// For the tests: the test engine answers no `$.session.version`, so it would see plain
// buttons alone. null asks the engine again.
export const assumeCards = (yes: boolean | null) => { cardsKnown = yes === null ? null : Promise.resolve(yes) }

// The skills a person asks for in a prompt ("use the phenomenal skill to ..."), which no
// button of the panel runs: listed under "Available skills" so a user learns they exist.
// `companion` marks one Mellu.mate suggests (reference/skills-catalogue.md) but does not
// ship: shown only where it is installed. scripts/validate.mjs holds the list to skills/,
// commands/ and the catalogue, and fails when a new one that only a person can start has
// neither a button here nor a place in this list.
export const AVAILABLE_SKILLS: { name: string; title: string; note: string; ask: string; companion?: true }[] = [
  { name: 'phenomenal', title: 'Phenomenal',
    note: 'Designs a website or UI to an award-winning standard: one strong idea, a signature moment, motion and custom details',
    ask: 'Use the phenomenal skill to design the landing page' },
  { name: 'humanizer', title: 'Humanizer',
    note: 'Rewrites text that sounds like AI so it reads like a person wrote it, without changing what it says',
    ask: 'Use the humanizer skill to reword the About page' },
  { name: 'ideas', title: 'Ideas',
    note: 'Asks several helpers for ideas, each from a different viewpoint, then picks the best. Also settles a choice between options. Costs about $0.15',
    ask: '/mellu:ideas what should I add to my shop next?' },
  { name: 'impeccable', title: 'Impeccable', companion: true,
    note: 'Designs, critiques and polishes an interface: it opens a browser, looks at what it built and fixes what looks off',
    ask: 'Use the impeccable skill to polish the settings screen' },
]
// Whether a companion skill is installed: as a plugin, or as a skill of the user's or the
// project's own. Asked once a session, when the list is first opened.
const companionsFound = new Map<string, Promise<boolean>>()
const companionInstalled = ($: any, name: string): Promise<boolean> => {
  let known = companionsFound.get(name)
  if (!known) {
    known = (async () => {
      const [configDir, home, profile, root] = await Promise.all([
        $.env.get('CLAUDE_CONFIG_DIR'), $.env.get('HOME'), $.env.get('USERPROFILE'), $.session.root().catch(() => null),
      ])
      const dir = configDir || `${home || profile || ''}/.claude`
      const plugins = String(await $.fs.read(`${dir}/plugins/installed_plugins.json`).catch(() => ''))
      if (plugins.includes(`"${name}@`)) return true
      const places = [`${dir}/skills/${name}/SKILL.md`, ...(root ? [`${root}/.claude/skills/${name}/SKILL.md`] : [])]
      const found = await Promise.all(places.map((p) => $.fs.exists(p).then(Boolean, () => false)))
      return found.some(Boolean)
    })().catch(() => false)
    companionsFound.set(name, known)
  }
  return known
}
// Worded so prompt-check.mjs reads no request into it: "add a .gitignore" read as a feature
// request. tests/scripts.test.mjs runs every button's message through it.
const CREATE_REPO = 'This folder has no git repository yet. Start one here with git init, and if there is ' +
  'no .gitignore, write one that keeps out .env and installed packages. Then tell me in one plain line ' +
  'what you did. Do not commit anything.'

// --- what a button does ---------------------------------------------------------------
// Each one runs what the user would otherwise type, so it costs the same as typing it.
const run = async ($: any, command: string, args = '') => {
  try { await $.command.run({ command, args }) } catch (e) { $.ui.toast(`Could not run /${command}: ${String(e)}`) }
}
const say = async ($: any, text: string) => {
  try { await $.prompt.submit({ text, asUser: true }) } catch (e) { $.ui.toast(`Could not send that: ${String(e)}`) }
}

// A user pressed a button, saw nothing happen while Claude worked, and pressed it again. So a
// press says at once what it sent, and whether it waits for the request Claude is on. A
// second press of the same button does nothing while the first is on its way, or for
// PRESS_GAP_MS after it: a double click must not send two requests.
const PRESS_GAP_MS = 3_000
const NOTE_MS = 6_000
const inFlight = new Set<string>()

const press = async ($: any, key: string, label: string, work: () => Promise<unknown>) => {
  if (inFlight.has(key)) return
  const now = await $.clock.now()
  const last = await read($, pressed)
  if (last?.key === key && now - last.at < PRESS_GAP_MS) return
  inFlight.add(key)
  const r = await read($, request)
  await update($, pressed, () => ({ key, label, at: now, isQueued: r !== null && r.endedAt === null }))
  $.clock.after(NOTE_MS, () => { void update($, pressed, (p) => (p?.at === now ? null : p)) })
  // Not awaited: Claude Code gives a press 10 seconds, and a command or a message waits while
  // Claude works. Awaited, the press ran past that, Claude Code dropped it, and the button
  // seemed to do nothing until it was pressed again.
  void work().catch(() => undefined).finally(() => inFlight.delete(key))
}

// --- fresh start (fresh-start.ts) ---------------------------------------------------------
// Whether Claude is working, or something it started still runs: a note written now would
// miss the end of it, and /clear would leave it behind.
const isBusy = (r: Request | null): boolean => r !== null && (r.endedAt === null || (r.waiting?.length ?? 0) > 0)
// Helpers are asked for too: another plugin can keep the Stop that lists them from reaching us.
const helperRuns = async ($: any): Promise<boolean> => (await read($, helpers)).some((a: any) => a.status === 'running')

// Writes the note, in the background: a press has 10 seconds, and the note takes longer.
// Nothing is cleared here. The user reads the note first, then says yes.
const writeNote = async ($: any) => {
  if ((await read($, fresh)).status === 'writing') return
  const r = await read($, request)
  if (isBusy(r) || await helperRuns($)) return update($, fresh, () => ({ ...NO_NOTE, status: 'busy' as const }))
  const after = r?.startedAt ?? null
  await update($, fresh, () => ({ ...NO_NOTE, status: 'writing' as const, after }))
  void (async () => {
    let next: Fresh = { ...NO_NOTE, status: 'failed' }
    try {
      const log = shortLog(await $.session.messages())
      if (log) {
        const a = await $.model.complete({
          model: NOTE_MODEL, system: NOTE_SYSTEM, prompt: notePrompt(log), maxTokens: NOTE_TOKENS, timeoutMs: NOTE_TIMEOUT_MS,
        })
        if (a.isAnswered && a.text.trim()) next = { status: 'ready', note: a.text.trim(), costUsd: noteCost(a.usage), after }
      }
    } catch { /* no note: the panel says nothing was cleared */ }
    // A message sent while the note was being written is the user going on here.
    await update($, fresh, (f) => (f.status === 'writing' && f.after === after ? next : f))
  })()
}

// The user said yes: clear, and hand the note to the conversation that opens.
const startFresh = async ($: any) => {
  const [f, r] = await Promise.all([read($, fresh), read($, request)])
  if (f.status !== 'ready' || !f.note) return
  if (isBusy(r) || await helperRuns($) || (r?.startedAt ?? null) !== f.after) return update($, fresh, () => ({ ...NO_NOTE, status: 'busy' as const }))
  holdNote({ note: f.note, from: await $.session.id() })
  await update($, fresh, () => ({ ...f, status: 'started' as const }))
  await update($, away, () => null)
  void (async () => {
    try { await $.command.run({ command: 'clear', args: '' }) } catch {
      holdNote(null)
      await update($, fresh, () => ({ ...NO_NOTE, status: 'failed' as const }))
    }
  })()
}

// Once a minute, quietly: an hour after the last request the stored conversation is gone.
const checkAway = async ($: any) => {
  const [r, known] = await Promise.all([read($, request), read($, away)])
  if (known || !r || isBusy(r) || r.endedAt === null || (await $.clock.now()) - r.endedAt < AWAY_MS) return
  // The size as it is now: none in a conversation cleared since, where nothing costs extra.
  const cost = awayCost(String(await $.session.model()), (await readUsage($)).contextTokens, floorNow())
  if (!cost) return
  await update($, away, () => cost)
}

// --- the tools check (tools-check.ts) -----------------------------------------------------
// Runs as a new session opens, in the background, and its note goes in beside the first
// message. Null once that has happened, and in a session that opens with a conversation in it.
let toolsFound: Promise<string | null> | null = null
// A program that cannot start makes run() reject.
const checkTools = async ($: any): Promise<string | null> => {
  const has = (cmd: string): Promise<boolean> => $.process.run([cmd, '--version'], { timeoutMs: 10_000 })
    .then((p: any) => p.exitCode === 0, () => false)
  const os = async (): Promise<Os> => {
    if ((await $.env.get('OS')) === 'Windows_NT') return 'win32'
    try {
      return (await $.process.run(['uname', '-s'], { timeoutMs: 3_000 })).stdout.trim() === 'Darwin' ? 'darwin' : 'linux'
    } catch { return 'linux' }
  }
  const [node, git] = await Promise.all([has('node'), has('git')])
  return node ? null : toolsNote(await os(), node, git)
}

// --- the update button (update.ts) --------------------------------------------------------
// Once per load of the module, in the background, when the control panel first draws: the
// panel never waits on GitHub. The answer is kept for CHECK_EVERY_MS across sessions.
let updateChecked = false
const checkForUpdate = async ($: any) => {
  // Each name written out: the engine lists the variables a module reads from its calls.
  const off = await Promise.all([$.env.get('DISABLE_UPDATES'), $.env.get('DISABLE_AUTOUPDATER'), $.env.get('CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC')])
  if (off.some(Boolean)) return
  let current: string | null = null
  try { current = JSON.parse(String(await $.fs.read(`${$.plugin.root}/.claude-plugin/plugin.json`)))?.version ?? null } catch { return }
  if (!current) return
  const now = await $.clock.now()
  let known: any = await $.store.get('updateCheck')
  if (!known || typeof known.at !== 'number' || now - known.at > CHECK_EVERY_MS) {
    try {
      const r = await $.http.fetch(RELEASES, { headers: { Accept: 'application/vnd.github+json' } })
      const found = r.ok ? latestFrom(r.text) : null
      if (found) { known = { at: now, ...found }; await $.store.set('updateCheck', known) }
    } catch { /* offline: no button, and the next session asks again */ }
  }
  await update($, updateInfo, (u) => ({ ...u, current, latest: known?.version ?? null, url: known?.url ?? null }))
}

// Runs the update itself, with no turn of Claude's. Each step can take a minute, so it runs
// in the background; the panel says how it went.
const runUpdate = async ($: any) => {
  if ((await read($, updateInfo)).status === 'updating') return
  await update($, updateInfo, (u) => ({ ...u, status: 'updating' as const }))
  void (async () => {
    let ok = false
    try {
      // Which companions the user has, and under which marketplace name; see updateSteps.
      const [configDir, home, profile] = await Promise.all([$.env.get('CLAUDE_CONFIG_DIR'), $.env.get('HOME'), $.env.get('USERPROFILE')])
      const dir = configDir || `${home || profile || ''}/.claude`
      const installed = installedFrom(String(await $.fs.read(`${dir}/plugins/installed_plugins.json`).catch(() => '')))
      for (const argv of updateSteps(installed)) {
        const r = await $.process.run(argv, { timeoutMs: 120_000 }).catch((e: unknown) => {
          // The plugin's own step decides; a missing companion fails alone.
          if (argv === PLUGIN_STEP) throw e
          return null
        })
        if (argv === PLUGIN_STEP) ok = r?.exitCode === 0
      }
    } catch { ok = false }
    await update($, updateInfo, (u) => ({ ...u, status: ok ? ('done' as const) : ('failed' as const) }))
  })()
}

// --- the trash and the database copies (kept.ts) -------------------------------------------
const KEPT_ROWS = 3
const KEPT_SCRIPT = '/plugins/blast-radius/scripts/kept.mjs'
const runKept = async ($: any, what: 'list' | 'restore' | 'empty', id?: string): Promise<string> =>
  (await $.process.run(['node', `${$.plugin.root}${KEPT_SCRIPT}`, what, await $.session.root(), ...(id ? [id] : [])], { timeoutMs: 9 * 60_000 })).stdout
// Looked for as the panel first draws, and after each request from then on: Blast Radius fills
// it while Claude works. Nothing is run for a user who never opens the panel.
let keptWanted = false
const refreshKept = async ($: any) => {
  const all = keptFrom(await runKept($, 'list'))
  await update($, keptItems, () => all)
}
const putBack = async ($: any, k: Kept) => {
  if ((await read($, keptTalk)).busy) return
  await update($, keptTalk, () => ({ busy: true }))
  let talk: KeptTalk
  try {
    const r = JSON.parse(await runKept($, 'restore', k.id))
    talk = r.ok ? { said: String(r.said) } : { failed: { id: k.id, why: String(r.why) } }
  } catch { talk = { failed: { id: k.id, why: 'Node.js could not be started' } } }
  await refreshKept($).catch(() => undefined)
  await update($, keptTalk, () => talk)
}
const emptyKept = async ($: any) => {
  await update($, keptTalk, () => ({ busy: true }))
  const ok = await runKept($, 'empty').then(() => true, () => false)
  await refreshKept($).catch(() => undefined)
  await update($, keptTalk, () => (ok ? {} : { said: 'It could not be emptied. Is one of the files open in another program?' }))
}

// --- newer rules for this project (rules.ts) ----------------------------------------------
const RULES_SCRIPT = '/scripts/project-rules.mjs'
// Once per load of the module, in the background, when the control panel first draws.
let rulesChecked = false
const runRules = async ($: any, flag: '--check' | '--apply' | '--later'): Promise<string> => {
  const r = await $.process.run(['node', `${$.plugin.root}${RULES_SCRIPT}`, flag, await $.session.root()], { timeoutMs: 20_000 })
  if (r.exitCode !== 0) throw new Error(r.stderr)
  return r.stdout
}
const checkProjectRules = async ($: any) => {
  const found = rulesFrom(await runRules($, '--check'))
  await update($, rulesInfo, (r) => (r === null || r.status === 'idle' ? found : r))
}
// The press is the yes. Files the user changed are never written: they stay in the box.
const updateRules = async ($: any) => {
  const before = await read($, rulesInfo)
  if (!before || before.status === 'updating') return
  await update($, rulesInfo, () => ({ ...before, status: 'updating' as const }))
  let after: RulesInfo
  try {
    const left = rulesFrom(await runRules($, '--apply'))
    after = { news: [], updates: before.updates, edited: left?.edited ?? [], status: 'done' }
  } catch { after = { ...before, status: 'failed' } }
  await update($, rulesInfo, () => after)
}
// "Not now", and handing the edited files to Claude, are both an answer: no more offers until
// the rules change again.
const closeRules = async ($: any) => {
  await update($, rulesInfo, () => null)
  await runRules($, '--later').catch(() => undefined)
}

export const pressedNote = (p: { label: string; isQueued: boolean }): string =>
  p.isQueued ? `Sent: ${p.label}. It starts when Claude finishes the current request.` : `Sent: ${p.label}.`

// A symbol before each label, from the shapes every terminal font has. The desktop app shows
// the same ones, so a button looks alike on both.
const ICONS: Record<string, string> = {
  continue: '▶', ship: '✓', undo: '↶', features: '☰', filetree: '▤', helpers: '◔', skills: '+', connect: '⇄',
  fresh: '✦', compact: '⇊', clear: '↺',
}
const withIcon = (key: string, label: string): string => (ICONS[key] ? `${ICONS[key]} ${label}` : label)

// Two queues, so work started without awaiting still lands in order. A request's record is
// written in the background (see prompt.submit), and a fast first tool call could otherwise
// count itself and then be wiped by it; a slow figures read could otherwise redraw
// "working" after the request had finished. A failure is dropped from its queue and never
// stops the next piece of work.
let stateWork: Promise<unknown> = Promise.resolve()
let figuresWork: Promise<unknown> = Promise.resolve()
const inOrder = (work: () => Promise<unknown>): Promise<unknown> =>
  (stateWork = stateWork.then(work, work).catch(() => undefined))
const refreshLater = ($: any, atStart: boolean) => {
  figuresWork = figuresWork.then(() => refresh($, atStart)).catch(() => undefined)
}

// Reads the session's figures, which the bar and the panels draw from. The cost used to be on
// Claude Code's status line too: the desktop app puts that in a row with the folder, the
// branch, the model and every other plugin's, and cut it short (2026-12-17).
// `atStart`: this is the request's starting cost.
const refresh = async ($: any, atStart: boolean) => {
  const u = await readUsage($)
  await update($, usage, () => u)
  if (atStart) await update($, request, (r) => (r && r.costAtStart === null ? { ...r, costAtStart: u.costUsd } : r))
  const r = await read($, request)
  if (!r) return
  // The conversation's size once a request has ended: the /clear reminder's measure.
  // Measured against the auto-compaction window where that is smaller (compactWindowOf).
  if (r.endedAt !== null) {
    const compact = await $.session.usage({ breakdown: 'summary' })
      .then((x: any) => compactWindowOf(x?.context?.breakdown, u.contextWindow), () => null)
    clearOnTurnEnd(u.contextTokens, compact ?? u.contextWindow)
  }
}

// The request's title: the person's own words. The desktop app wraps pasted text in
// <pasted_content id="..."> markers, and a message that was only pasted text showed that
// marker as its title. Pasted text is not the request, so it is left out; an attached image
// leaves "[Image #1]" behind, which goes too. Nothing of their own: a plain name.
export const requestTitle = (said: string): string => {
  const own = said
    .replace(/<pasted_content\b[^>]*>[\s\S]*?(<\/pasted_content\b[^>]*>|$)/g, ' ')
    .replace(/\[Image #\d+\]/g, ' ')
    .replace(/\s+/g, ' ').trim()
  if (!own) return /\[Image #\d+\]/.test(said) && !/<pasted_content\b/.test(said) ? 'Image' : 'Pasted text'
  return own.length > 70 ? `${own.slice(0, 70)}...` : own
}

const startRequest = async ($: any, said: string) => {
  const now = await $.clock.now()
  const r: Request = {
    text: requestTitle(said),
    startedAt: now, endedAt: null, steps: [], recent: [], tools: 0, costAtStart: null, waiting: [],
  }
  await update($, request, () => r)
  refreshLater($, true)
  // The estimate the user saw while typing, kept on the request for the figures after it.
  // In the background: it reads the history file the first time.
  void atSubmit($, said).then((x) => inOrder(() => update($, request, (cur) => (cur && cur.startedAt === now ? { ...cur, ...x } : cur))))
}

// One tool call of the main loop, counted against the request in progress.
const recordTool = async ($: any, input: any, result: any) => {
  await update($, request, (r) => {
    if (!r || r.endedAt !== null) return r
    let steps = r.steps
    if (input.tool === 'TodoWrite' && Array.isArray(input.todos)) steps = fromTodos(input.todos)
    if (input.tool === 'TaskCreate') {
      const id = result?.result?.task?.id
      if (id) steps = [...steps, { id: `task-${id}`, title: input.subject ?? '', doing: input.activeForm || input.subject || '', status: 'pending' }]
    }
    if (input.tool === 'TaskUpdate' && input.taskId) steps = applyTaskUpdate(steps, { ...input, taskId: `task-${input.taskId}` })
    if (isPlanTool(input.tool) || isWrapUp(input.tool)) steps = applyPlan(steps, input, isWrapUp(input.tool))
    return { ...r, steps, recent: addRecent(r.recent ?? [], actionLabel(input)), tools: r.tools + 1 }
  })
  refreshLater($, false)
}

// Whether a submission carries on the request in progress: a background task's report,
// which Claude Code sends when a task Claude started in the background ends.
export const continuesRequest = (origin: { kind?: string } | undefined, text: string): boolean =>
  origin?.kind === 'task-notification' || /^\s*<task-notification>/.test(text)

type PromptFrom = { kind?: string; isByPerson?: boolean } | undefined

// Whether a person sent this message themselves, so it can be held and sent again: not a
// helper's report or a scheduled prompt. Claude Code 2.1.333 and later say so in
// `next.origin.isByPerson`. A prompt that a plugin sends when someone presses its button
// counts as theirs there too, but it is not held: the "Make the list" button ignores a second
// press for a minute, so holding it would swallow the press. Older versions only name where
// the message came from, and only the prompt box and Remote Control are a person's.
// A test's submission carries no origin.
export const sentByPerson = (origin: PromptFrom, call: PromptFrom): boolean => {
  const byPerson = call?.isByPerson ?? origin?.isByPerson
  if (typeof byPerson === 'boolean') return byPerson && origin?.kind !== 'plugin'
  return !origin || origin.kind === 'composer' || origin.kind === 'bridge'
}

// The request runs again, under the title the user gave it. With none, it gets a plain one.
const resumeRequest = async ($: any) => {
  if (!(await read($, request))) return startRequest($, 'Background work')
  // What it waited on has reported, or Claude would not be carrying on; the next Stop lists
  // whatever is still running.
  await update($, request, (r) => (r ? { ...r, endedAt: null, waiting: [] } : r))
  refreshLater($, false)
}

// An interrupted turn has no Stop to say what still runs, and the person stopped it: it is
// not left saying Waiting.
// What the request cost is kept on it, for the bar, and joins the project's history of
// requests (hooks/estimate-hooks.ts); read in the background, so the turn ends at once.
const endRequest = async ($: any, aborted = false) => {
  const now = await $.clock.now()
  await update($, request, (r) => (r ? { ...r, endedAt: now, ...(aborted ? { waiting: [] } : {}) } : r))
  refreshLater($, false)
  void (async () => {
    const [u, r] = await Promise.all([readUsage($), read($, request)])
    if (!r || r.endedAt !== now) return
    const spentUsd = u.costUsd !== null && r.costAtStart !== null ? u.costUsd - r.costAtStart : null
    await inOrder(() => update($, request, (cur) => (cur && cur.endedAt === now ? { ...cur, spentUsd } : cur)))
    await atEnd($, r, spentUsd, now, aborted)
  })().catch(() => undefined)
}

const openControls = async ($: any) => {
  void $.ui.open({ id: CONTROLS, title: CONTROLS_TITLE })
}

// Claude Code takes one hook per event from a plugin, so the three events the other parts
// also need - session.start, prompt.submit and turn.complete - are hooked here alone, and
// call into clear-reminder.ts and savvy-progress/ for their share.
export const register: Register = (on) => {
  on('session.start', async ($, e, next) => {
    clearOnStart(e.isInteractive !== false)
    // A conversation already in it, resumed or reloaded: its size counts from the first
    // message, and its tools were checked when it was new.
    const isNew = await $.session.messages().then((m: any) => m.length === 0, () => false)
    toolsFound = isNew ? checkTools($).catch(() => null) : null
    if (!isNew) void readUsage($).then((u) => clearOnResume(u.contextTokens))
    await $.command.register({ name: 'mellu-helpers', description: HELPERS_DESCRIPTION })
    // Ticks the running helpers' clocks in their panel; quiet when none runs.
    $.clock.every(1000, () => {
      void (async () => {
        if (!(await read($, helpers)).some((a) => a.status === 'running')) return
        const at = await $.clock.now()
        await update($, helpersNow, () => at)
      })()
    })
    $.clock.every(60_000, () => { void checkAway($).catch(() => undefined) })
    await $.command.register({ name: FEATURES, description: FEATURES_DESCRIPTION })
    await $.command.register({ name: 'mellu-fresh', description: 'Clear this chat but keep a short note of it' })
    await $.command.register({ name: 'mellu-panels', description: 'Open the Mellu.mate control panel' })
    await update($, usage, () => ({ costUsd: null, contextTokens: null, contextWindow: null, contextPercent: null }))
    // A resumed or reloaded session starts with no request in progress.
    await update($, request, () => null)
    await openControls($)
    return next(e)
  })

  on('command.run', { command: 'mellu-panels' }, async ($) => {
    await openControls($)
    return { text: 'Mellu.mate control panel opened.' }
  })

  on('command.run', { command: 'mellu-fresh' }, async ($) => {
    await openControls($)
    await writeNote($)
    return { text: 'Writing the note. It shows up in the Mellu.mate panel (/mellu-panels). Nothing is cleared until you say yes there.' }
  })

  // Nothing here is awaited before the request goes on: awaiting the figures held every
  // request back by about a second, and the state write alone by 0.4s. No response has
  // arrived yet, so the cost read a moment later is still the starting cost. The /clear
  // reminder reads files only on the one message it holds.
  // Each change to the draft: once it settles, the bar says what a request like it
  // usually costs, before the user presses Enter (hooks/estimate-hooks.ts).
  on('prompt.edit', async ($, e, next) => {
    const box = await next(e)
    draftChanged($, box.text,
      async () => { const r = await read($, request); return r !== null && r.endedAt === null },
      async (d: Draft | null) => { await update($, draft, () => d) })
    return box
  })

  on('prompt.submit', async ($, e, next) => {
    cancelDraft()
    const text = typeof e.text === 'string' ? e.text : ''
    // Only a person's own message is held: a helper's report or a scheduled prompt cannot be
    // sent again.
    const fromPerson = sentByPerson(e.origin, (next as any).origin)
    const history = clearHistory(text, fromPerson)
    if (history !== null && stillLong((await readUsage($)).contextTokens)) {
      const { plan, cheap } = await planAndCheap($)
      // Cheap mode holds a long conversation itself, more strictly: prompt-check.mjs.
      if (!cheap) {
        clearHeld()
        return { drop: holdText(history, plan, text) }
      }
    }
    // The message stores the conversation again, and a note written before it is out of date.
    void update($, away, () => null)
    void update($, draft, () => null)
    if (!text.trimStart().startsWith('/')) void update($, fresh, (f) => (f.status === 'idle' ? f : NO_NOTE))
    // A background task's report is Claude carrying on with the request, not a new one: as a
    // new request, the bar and the progress panel took "<task-notification>..." as its title.
    void inOrder(() => (continuesRequest(e.origin, text) ? resumeRequest($) : startRequest($, text)))
    // What Claude is told beside this message: what Fresh start carried over, and a missing
    // Node.js. Nearly every message has neither, and then nothing is awaited.
    const tools = toolsFound
    toolsFound = null
    const carried = hasNote() ? takeNote(await $.session.id()) : null
    const missing = tools ? await tools : null
    const told = [...(carried ? [carryOver(carried.note)] : []), ...(missing ? [missing] : [])]
    if (!told.length) return next(e)
    const r = await next({ ...e, context: [...(e.context ?? []), ...told] })
    // Something below stopped the message: Claude never read it, so the next one carries it.
    if (r.drop !== undefined) {
      if (carried) holdNote(carried)
      if (missing) toolsFound = tools
    }
    return r
  })

  // Awaited, so the panel is right when the tool's result returns; it waits only if the
  // request's own record is still being written, which takes well under a second.
  on('tool.call', async ($, e, next) => {
    const result = await next(e)
    if (e.agentId !== undefined) return result
    // The tool's arguments sit beside `tool` on the event: `e.todos`, `e.subject`.
    await inOrder(() => recordTool($, e, result))
    return result
  })

  // The Stop of the main loop lists the background work still running; see waitingOn.
  on('classic.Stop', async ($, e, next) => {
    const result = await next(e)
    const waiting = waitingOn((e as any).background_tasks)
    await inOrder(() => update($, request, (r) => (r ? { ...r, waiting } : r)))
    refreshLater($, false)
    return result
  })

  on('turn.complete', async ($, e, next) => {
    // A helper's turn: the helpers panel marks it done or failed.
    if (e.agentId !== undefined) {
      const at = await $.clock.now()
      await update($, helpers, (list) => helperEnded(list, e, at))
      await update($, helpersNow, () => at)
    }
    const result = await next(e)
    if (e.agentId !== undefined) return result
    await inOrder(() => endRequest($, e.isAborted === true))
    if (keptWanted) void refreshKept($).catch(() => undefined)
    return result
  })

  // --- the control panel --------------------------------------------------------------
  on('ui.render', { component: 'Pane', requestId: CONTROLS }, async ($, e) => {
    const table: any = $.ui.resolve(e)
    const { Box, Text, Button, Select } = table
    // Read side by side, and the figures fresh: the panel shows how full the conversation is
    // now, not as it was at the end of the last request.
    // The split is /context's own `summary` count: estimated here, with no request to the API.
    const [s, kept, live, brief, last, asking, now, context, upd, engineCards, showSkills, f, gone, keeps, talk, showKept, rules] = await Promise.all([
      readSettings($), read($, usage), readUsage($), read($, controlsBrief), read($, pressed), read($, clearAsk), $.clock.now(),
      $.session.usage({ breakdown: 'summary' }).then((x: any) => x?.context, () => null),
      read($, updateInfo), engineDrawsCards($), read($, skillsShown), read($, fresh), read($, away), read($, keptItems), read($, keptTalk), read($, keptShown), read($, rulesInfo),
    ])
    // A companion skill shows only where it is installed, looked for once the list opens.
    const skillsListed = showSkills
      ? (await Promise.all(AVAILABLE_SKILLS.map(async (k) => (!k.companion || await companionInstalled($, k.name) ? k : null))))
        .filter((k): k is typeof AVAILABLE_SKILLS[number] => k !== null)
      : []
    if (!updateChecked) { updateChecked = true; void checkForUpdate($).catch(() => undefined) }
    if (!keptWanted) { keptWanted = true; void refreshKept($).catch(() => undefined) }
    if (!rulesChecked) { rulesChecked = true; void checkProjectRules($).catch(() => undefined) }
    const { Link } = table
    const hasUpdate = upd.current !== null && upd.latest !== null && newer(upd.latest, upd.current)
    // At the top, where an application shows its own update. Gone once it is installed.
    const updateBox = hasUpdate && (
      <Box key="update-box" flexDirection="column" borderStyle="round" borderColor={upd.status === 'failed' ? 'error' : upd.status === 'done' ? 'success' : 'suggestion'} paddingX={1}>
        {upd.status === 'done'
          ? <Text color="success" wrap="wrap">{`Mellu.mate is updated to ${upd.latest}. Start a new session to use it.`}</Text>
          : upd.status === 'updating'
            ? <Text wrap="wrap">{`Updating Mellu.mate to ${upd.latest}...`}</Text>
            : upd.status === 'failed'
              ? (
                <Box flexDirection="column">
                  <Text color="error" wrap="wrap">The update did not finish.</Text>
                  <Text color="subtle" wrap="wrap">Claude can run it for you instead. That uses one message.</Text>
                  <Box><Button key="update-ask" label="Ask Claude to update" onPress={() => press($, 'update-ask', 'Ask Claude to update', () => say($, ASK_CLAUDE))} /></Box>
                </Box>
              )
              : (
                <Box flexDirection="column">
                  <Text bold wrap="wrap">{`Mellu.mate ${upd.latest} is out`}</Text>
                  <Text color="subtle" wrap="wrap">{`You have ${upd.current}. This session keeps working; the new version starts in your next session.`}</Text>
                  <Box gap={1} alignItems="center">
                    <Button key="update" variant="primary" label="⇧ Update" onPress={() => runUpdate($)} />
                    {Link && upd.url && <Link key="update-notes" href={upd.url}>What's new</Link>}
                  </Box>
                </Box>
              )}
      </Box>
    )
    const u = live.contextTokens !== null ? live : kept
    const split = contextParts(context?.breakdown)
    const compactAt = compactWindowOf(context?.breakdown, u.contextWindow)
    const width = paneWidth(e)
    const note = last && now - last.at < NOTE_MS ? pressedNote(last) : null
    // A button that sends Claude a message, and one that runs a command.
    const ask = (key: string, label: string, text: string) => () => press($, key, label, () => say($, text))
    const command = (key: string, label: string, name: string, args = '') => () => press($, key, label, () => run($, name, args))
    const cards = engineCards && (e.surface === 'terminal' || e.surface === 'desktop')
    // Two to a row once each has room for its line; one under another in a narrow pane.
    const wide = width >= 56
    // A section's name: small capitals over what it holds, as a settings page groups its rows.
    const heading = (key: string, text: string, aside?: any) => (
      <Box key={key} justifyContent="space-between" alignItems="flex-end" gap={1}>
        <Text size="caption" weight="semibold" color="subtle">{text.toUpperCase()}</Text>
        {aside}
      </Box>
    )
    const line = (text: string) => <Text size="footnote" color="subtle" wrap="wrap">{text}</Text>
    // Fine print: what a control needs before it can work, such as GitHub access.
    const fine = (text: string) => <Text size="caption" color="subtle" italic wrap="wrap">{`ⓘ ${text}`}</Text>
    // A setting's row: its name and what it does on the left, its control on the right.
    const row = (key: string, name: string, note: string | null, control: any, needs?: string | null) => (
      <Box key={key} justifyContent="space-between" alignItems="center" gap={1}>
        <Box flexDirection="column" flexShrink={1}>
          <Text weight="medium">{name}</Text>
          {note && line(note)}
          {note && needs && fine(needs)}
        </Box>
        {control}
      </Box>
    )
    const toggle = (isOn: boolean, onKey: string, offKey: string, turnOn: () => void, turnOff: () => void) => (
      <Box gap={1} alignItems="center">
        <Text color={isOn ? 'success' : 'subtle'} weight={isOn ? 'semibold' : 'regular'}>{isOn ? '● On' : '○ Off'}</Text>
        {isOn
          ? <Button key={offKey} label="Turn off" onPress={turnOff} />
          : <Button key={onKey} label="Turn on" onPress={turnOn} />}
      </Box>
    )
    type Action = { key: string; label: string; note: string; needs?: string | null; onPress: () => void; primary?: boolean }
    const variant = (a: Action) => (a.primary ? 'primary' : 'secondary')
    const plainButton = (a: Action) => (
      <Button key={a.key} label={withIcon(a.key, a.label)} variant={variant(a)} onPress={a.onPress} />
    )
    // A button and what it does: one card where the surface draws one, else the line under it.
    // Never the primary look on a card: the desktop app fills that one white, and the light
    // text in it could not be read (2026-12-17). Its coloured name marks it instead.
    const described = (a: Action) => cards
      ? (
        <Button key={a.key} label={a.label} variant="secondary" onPress={a.onPress}>
          <Box flexDirection="column">
            <Text weight="semibold" color={a.primary ? 'suggestion' : 'text'} wrap="truncate">{withIcon(a.key, a.label)}</Text>
            {line(a.note)}
            {a.needs && fine(a.needs)}
          </Box>
        </Button>
      )
      : (
        <Box key={`${a.key}-item`} flexDirection="column" alignItems="flex-start">
          {plainButton(a)}
          {line(a.note)}
          {a.needs && fine(a.needs)}
        </Box>
      )
    // With the descriptions hidden, the buttons sit side by side and wrap, as before 1.8.0.
    // `lead` gives the first one a row of its own: the button to press most.
    const group = (actions: Action[], lead = false) => {
      if (brief) return <Box flexDirection="row" flexWrap="wrap" gap={1}>{actions.map(plainButton)}</Box>
      if (!wide) return <Box flexDirection="column" gap={1}>{actions.map(described)}</Box>
      const [first, ...others] = actions
      const rows: Action[][] = lead && first ? [[first]] : []
      const rest = lead ? others : actions
      for (let i = 0; i < rest.length; i += 2) rows.push(rest.slice(i, i + 2))
      // Each cell grows by an equal share of the row, as the context bar's parts do: a width
      // in columns ran past the pane in the desktop app, whose font is not the column count.
      return (
        <Box flexDirection="column" gap={1}>
          {rows.map((pair) => (
            <Box key={`${pair.map((a) => a.key).join('-')}-row`} flexDirection="row" gap={2}>
              {pair.map((a) => (
                <Box key={`${a.key}-cell`} width={0} flexGrow={1} flexDirection="column">{described(a)}</Box>
              ))}
              {pair.length === 1 && !(lead && pair === rows[0]) && <Box key={`${pair.map((a) => a.key).join('-')}-pad`} width={0} flexGrow={1} />}
            </Box>
          ))}
        </Box>
      )
    }
    const level = !s.git
      ? <Button key="create-repo" variant="primary" label="git init" onPress={() => createRepo($)} />
      : Select
        ? <Select key="autoship" options={LEVEL_OPTIONS} value={s.autoship}
            onSelect={(v: string) => press($, 'autoship', `${AUTOSHIP_NAME}: ${LEVEL_LABELS[v] ?? v}`, () => run($, 'mellu:autoship', v))} />
        : <Box gap={1}>{LEVELS.map((l) => (
            <Button key={`autoship-${l}`} label={LEVEL_LABELS[l] ?? l} variant={l === s.autoship ? 'primary' : 'secondary'}
              onPress={command(`autoship-${l}`, `${AUTOSHIP_NAME}: ${LEVEL_LABELS[l] ?? l}`, 'mellu:autoship', l)} />
          ))}</Box>
    // How full the conversation is, and the two ways to make it smaller. Claude Code moved this
    // figure into a menu, and a beginner did not find it there.
    const percent = u.contextPercent ?? (u.contextTokens !== null && u.contextWindow ? Math.round((u.contextTokens / u.contextWindow) * 100) : null)
    const fill = percent === null ? 'subtle' : percent >= 80 ? 'error' : percent >= 50 ? 'warning' : 'success'
    // With the split, the bar is drawn in each part's colour, as /context draws its grid.
    const cells = Math.max(10, width - 4)
    // Each part is a coloured Box that grows by its share of the row, and free space by the
    // rest. Blocks of text ran past the pane in the desktop app, twice: its font draws them at
    // another width than the pane's column count assumes. Shares of the row fit any font. (A
    // width like "19.53%" was refused, and the whole panel went blank.)
    // The red line: past it, Mellu.mate's /clear reminder starts holding messages, and
    // /compact or /clear makes each message cheaper (clear-reminder.ts).
    // Where Claude Code compacts on its own sooner, 70% of that window (compactWindowOf).
    const markAt = adviceFor(compactAt ?? u.contextWindow)
    const mark = u.contextWindow ? Math.min(100, (markAt / u.contextWindow) * 100) : null
    const pastMark = mark !== null && percent !== null && percent >= mark
    const free = Math.max(0, 100 - split.reduce((n, p) => n + p.percent, 0))
    // The line is a layer laid over the bar, placed by shares of the row as the bar's parts
    // are, so the bar under it keeps its full width. An engine older than the cards refuses a
    // fraction of a row, and the whole panel went blank. Where the surface draws an Svg it is a
    // thin tick that stands out above and below the bar; the terminal draws a ┃ in the cell.
    const { Svg } = table
    const tick = Svg && e.surface !== 'terminal'
    const markLayer = mark !== null && mark < 100 && (
      <Box key="bar-mark" position="absolute" left={0} right={0} top={tick && engineCards ? -0.3 : 0} flexDirection="row">
        <Box key="mark-before" width={0} flexGrow={mark} />
        {tick
          ? <Svg key="mark-tick" width={3} height={26} alt="Red line: past here, /compact or /clear"
              source={'<svg xmlns="http://www.w3.org/2000/svg" width="3" height="26" viewBox="0 0 3 26"><rect width="3" height="26" rx="1.5" fill="#e5484d"/></svg>'} />
          : <Text key="mark-glyph" color="error">┃</Text>}
        <Box key="mark-after" width={0} flexGrow={100 - mark} />
      </Box>
    )
    const bar = split.length
      ? (
        <Box key="context-bar-wrap" width="100%" height={1}>
          <Box key="context-bar" flexDirection="row" width="100%" height={1} overflow="hidden">
            {split.map((p) => <Box key={`bar-${p.name}`} width={0} flexGrow={p.percent} height={1} backgroundColor={p.color} />)}
            {free > 0 && <Box key="bar-free" width={0} flexGrow={free} height={1} backgroundColor="inactive" />}
          </Box>
          {markLayer}
        </Box>
      )
      : (() => {
        const text = contextBar(percent, cells)
        const at = mark === null || mark >= 100 ? -1 : Math.min(cells - 1, Math.round((mark / 100) * cells))
        return at < 0
          ? <Text color={fill} wrap="truncate">{text}</Text>
          : <Text color={fill} wrap="truncate">{text.slice(0, at)}<Text color="error">┃</Text>{text.slice(at + 1)}</Text>
      })()
    const legend = (split.length > 0 || mark !== null) && (
      <Box key="context-parts" flexDirection="row" flexWrap="wrap" columnGap={2}>
        {split.map((p) => (
          <Box key={`part-${p.name}`} gap={1}>
            <Text color={p.color}>■</Text>
            <Text size="footnote" color="subtle">{`${p.name} ${share(p.percent)}`}</Text>
          </Box>
        ))}
        {mark !== null && mark < 100 && (
          <Box key="part-mark" gap={1}>
            <Text color="error">┃</Text>
            <Text size="footnote" color="subtle">{`/compact or /clear past ${tokens(markAt)}${compactAt ? ` · Claude Code compacts by itself near ${tokens(compactAt)}` : ''}`}</Text>
          </Box>
        )}
      </Box>
    )
    const conversation = (
      <Box key="conversation" flexDirection="column" gap={1}>
        {heading('conversation-heading', 'Context window',
          <Text color={percent !== null && percent >= 50 ? fill : 'subtle'} tabular wrap="truncate">
            {percent === null ? 'size not known yet' : `${Math.round(percent)}% full · ${tokens(u.contextTokens)} of ${tokens(u.contextWindow)}`}
          </Text>)}
        <Box flexDirection="column">
          {bar}
          {legend}
          {pastMark && (
            <Text key="past-mark" size="footnote" color="error" wrap="wrap">
              This chat is past the red line, so every message costs more. Use Fresh start, /compact or /clear.
            </Text>
          )}
          {!pastMark && (u.contextTokens ?? 0) >= SUGGEST_AT && (
            <Text key="suggest-fresh" size="footnote" color="subtle" wrap="wrap">
              {`This chat is getting long (${tokens(u.contextTokens)}), and Claude rereads all of it every time. Moving on to something new? Use Fresh start.`}
            </Text>
          )}
        </Box>
        {asking
          ? (
            <Box flexDirection="column" borderStyle="round" borderColor="warning" paddingX={1}>
              <Text weight="semibold" wrap="wrap">Start a fresh conversation?</Text>
              {line('/clear empties the context: Claude forgets this chat. Your files and your plan stay.')}
              <Box gap={1}>
                <Button key="clear-yes" variant="primary" label="Yes, clear"
                  onPress={() => { void update($, clearAsk, () => false); void press($, 'clear', 'Clear', () => run($, 'clear')) }} />
                <Button key="clear-no" label="Cancel" onPress={() => update($, clearAsk, () => false)} />
              </Box>
            </Box>
          )
          : group([
            { key: 'fresh', label: 'Fresh start', onPress: () => writeNote($),
              note: 'Clears this chat but keeps a short note, so Claude still knows what you were doing. You see the note first',
              needs: 'Costs about $0.04. Claude Sonnet writes the note' },
            { key: 'compact', label: '/compact', note: 'Replaces the chat with a summary to free context. Claude keeps the gist',
              onPress: command('compact', '/compact', 'compact') },
            { key: 'clear', label: '/clear', note: 'Starts with an empty context. Your files stay. Asks you first',
              onPress: () => update($, clearAsk, () => true) },
          ], true)}
      </Box>
    )
    // Fresh start and the welcome back, at the top: the context window is far down the panel.
    const dismiss = () => Promise.all([update($, fresh, () => NO_NOTE), update($, away, () => null)])
    const box = (key: string, color: string, children: any) => (
      <Box key={key} flexDirection="column" borderStyle="round" borderColor={color} paddingX={1}>{children}</Box>
    )
    const freshBox = f.status === 'writing'
      ? box('fresh-writing', 'suggestion', <Text wrap="wrap">Writing your note. This takes a few seconds. Nothing has been cleared.</Text>)
      : f.status === 'ready'
        ? box('fresh-ready', 'suggestion', [
          <Text key="t" weight="semibold" wrap="wrap">Here's the note. Start fresh with it?</Text>,
          <Text key="n" wrap="wrap">{f.note}</Text>,
          <Text key="l" size="footnote" color="subtle" wrap="wrap">{`Claude will forget the rest of this chat. Your files and your plan stay. The note cost ${money(f.costUsd)}.`}</Text>,
          <Box key="b" gap={1}>
            <Button key="fresh-yes" variant="primary" label="Start fresh" onPress={() => startFresh($)} />
            <Button key="fresh-no" label="Stay here" onPress={dismiss} />
          </Box>,
        ])
        : f.status === 'started'
          ? box('fresh-started', 'success', [
            <Text key="t" color="success" wrap="wrap">New chat started. Claude has your note, so just say what's next.</Text>,
            <Text key="n" size="footnote" color="subtle" wrap="wrap">{f.note}</Text>,
          ])
          : f.status === 'busy' || f.status === 'failed'
            ? box('fresh-stopped', 'warning', [
              <Text key="t" wrap="wrap">{f.status === 'busy'
                ? "Claude is still working, so nothing was cleared. Try again when it's done."
                : "Couldn't write the note, so nothing was cleared."}</Text>,
              <Box key="b" gap={1}>
                <Button key="fresh-again" label="Try again" onPress={() => writeNote($)} />
                <Button key="fresh-close" label="Close" onPress={dismiss} />
              </Box>,
            ])
            : gone && box('welcome-back', 'suggestion', [
              <Text key="t" weight="semibold">Welcome back</Text>,
              <Text key="n" wrap="wrap">{`You've been away a while, so Claude has to load this whole chat again (${tokens(gone.tokens)}). That adds about ${money(gone.goOnUsd)} to your next message. A fresh start is about ${money(gone.freshUsd)}.`}</Text>,
              <Box key="b" gap={1}>
                <Button key="away-fresh" variant="primary" label="Fresh start" onPress={() => writeNote($)} />
                <Button key="away-stay" label="Stay here" onPress={dismiss} />
              </Box>,
            ])
    // What was deleted or copied, with its way back. One closed line at the bottom, like the
    // skills list, and only while there is something: open in the middle, it pushed the settings
    // out of view (2026-12-17). Closing it also clears what it last said.
    const asksFor = keeps.find((k) => k.id === talk.asks)
    const stuck = keeps.find((k) => k.id === talk.failed?.id)
    const keptItemsList = showKept && (
      <Box key="kept-items" flexDirection="column" gap={1}>
        {talk.busy && line('Working on it...')}
        {talk.said && <Text key="kept-said" color="success" wrap="wrap">{talk.said}</Text>}
        {talk.failed && (
          <Box key="kept-failed" flexDirection="column">
            <Text color="error" wrap="wrap">{`It could not be put back: ${talk.failed.why}.`}</Text>
            {stuck?.kind === 'database' && (
              <Box><Button key="kept-ask" label="Ask Claude to help" onPress={() => press($, 'kept-ask', 'Ask Claude to help', () => say($, askToRestore(stuck, talk.failed?.why ?? '')))} /></Box>
            )}
          </Box>
        )}
        {talk.asks === 'empty'
          ? box('kept-empty-ask', 'warning', [
            <Text key="t" weight="semibold" wrap="wrap">{`Delete ${keeps.length === 1 ? 'this' : `all ${keeps.length}`} for good?`}</Text>,
            <Box key="n">{line("You can't bring any of it back after this.")}</Box>,
            <Box key="b" gap={1}>
              <Button key="kept-empty-yes" label="Delete for good" onPress={() => emptyKept($)} />
              <Button key="kept-no" label="Cancel" onPress={() => update($, keptTalk, () => ({}))} />
            </Box>,
          ])
          : asksFor
            ? box('kept-restore-ask', 'warning', [
              <Text key="t" weight="semibold" wrap="wrap">{`Put ${asksFor.name} back as it was ${ago(asksFor.at, now)}?`}</Text>,
              <Box key="n">{line('Your app will show the data from then. What is in it now is saved as a copy first, so you can change your mind.')}</Box>,
              <Box key="b" gap={1}>
                <Button key="kept-restore-yes" variant="primary" label="Put it back" onPress={() => putBack($, asksFor)} />
                <Button key="kept-no" label="Cancel" onPress={() => update($, keptTalk, () => ({}))} />
              </Box>,
            ])
            : keeps.slice(0, KEPT_ROWS).map((k) => row(`kept-${k.id}`, keptTitle(k), keptNote(k, now),
              <Button key={`put-back-${k.id}`} label="Put back" onPress={() => (k.kind === 'database' ? update($, keptTalk, () => ({ asks: k.id })) : putBack($, k))} />))}
        {!talk.asks && keeps.length > KEPT_ROWS && line(`And ${keeps.length - KEPT_ROWS} older. Ask Claude to bring one back.`)}
        {!talk.asks && keeps.length > 0 && <Box><Button key="kept-empty" plain dimColor label={keptTotal(keeps) > 0 ? `Empty (${size(keptTotal(keeps))})` : 'Empty'} onPress={() => update($, keptTalk, () => ({ asks: 'empty' }))} /></Box>}
      </Box>
    )
    const keptBox = (keeps.length > 0 || talk.said) && (
      <Box key="kept" flexDirection="column" gap={1}>
        {heading('kept-heading', 'Trash and copies',
          <Button key="kept-list" plain dimColor label={showKept ? 'Hide' : `Show ${keeps.length}`}
            onPress={async () => { await update($, keptTalk, (t) => (t.busy ? t : {})); await update($, keptShown, (shown) => !shown) }} />)}
        {keptItemsList}
      </Box>
    )
    const askRules = rules && rules.edited.length > 0 && (
      <Button key="rules-ask" label="Ask Claude what's new" onPress={() => press($, 'rules-ask', "Ask Claude what's new", async () => {
        await closeRules($)
        await say($, askAboutEdited(rules.edited, $.plugin.root))
      })} />
    )
    const rulesBox = rules && (rules.status === 'updating'
      ? box('rules-updating', 'suggestion', <Text wrap="wrap">Updating this project's rules...</Text>)
      : rules.status === 'done'
        ? box('rules-done', 'success', [
          <Text key="t" color="success" wrap="wrap">This project has the new rules. Claude follows them from your next chat.</Text>,
          ...(rules.edited.length ? [<Text key="n" size="footnote" color="subtle" wrap="wrap">{rulesNote({ ...rules, updates: [] })}</Text>] : []),
          <Box key="b" gap={1}>{askRules}<Button key="rules-close" label="Close" onPress={() => closeRules($)} /></Box>,
        ])
        : rules.status === 'failed'
          ? box('rules-failed', 'error', [
            <Text key="t" color="error" wrap="wrap">The rules could not be updated. Is one of the files open in another program?</Text>,
            <Box key="b" gap={1}>
              <Button key="rules-again" label="Try again" onPress={() => updateRules($)} />
              <Button key="rules-close" label="Close" onPress={() => update($, rulesInfo, () => null)} />
            </Box>,
          ])
          : box('rules-new', 'suggestion', [
            <Text key="t" weight="semibold" wrap="wrap">Better rules for this project</Text>,
            <Text key="w" color="subtle" wrap="wrap">{`Claude follows the rules this project was set up with. Mellu.mate has newer ones${rules.news.length ? ':' : '.'}`}</Text>,
            ...rules.news.map((n, i) => <Text key={`rule-${i}`} wrap="wrap">{`• ${n}`}</Text>),
            <Text key="n" size="footnote" color="subtle" wrap="wrap">{rulesNote(rules)}</Text>,
            <Box key="b" gap={1}>
              {rules.updates.length > 0 && <Button key="rules-update" variant="primary" label="Update rules" onPress={() => updateRules($)} />}
              {rules.updates.length === 0 && askRules}
              <Button key="rules-later" label="Not now" onPress={() => closeRules($)} />
            </Box>,
          ]))
    return (
      <Box flexDirection="column" paddingX={1} gap={1}>
        <Box key="header" justifyContent="space-between" alignItems="center" gap={1}>
          <Text size="heading" weight="bold" wrap="truncate">Command center</Text>
          <Text color="subtle" tabular wrap="truncate">{`This session ${money(u.costUsd)}`}</Text>
        </Box>
        {updateBox}
        {freshBox}
        {rulesBox}
        {note && (
          <Box key="pressed-note" borderStyle="round" borderColor="success" paddingX={1}>
            <Text color="success" wrap="wrap">{note}</Text>
          </Box>
        )}
        {!s.setUp && (
          <Box flexDirection="column" borderStyle="round" borderColor="suggestion" paddingX={1}>
            <Text weight="semibold">Set up this project</Text>
            {line('Writes docs/STATE.md, the checks and the rules, so Mellu.mate remembers the project between sessions and runs its checks after each change.')}
            <Box><Button key="setup" variant="primary" label="Set up" onPress={command('setup', 'Set up', 'mellu:start')} /></Box>
          </Box>
        )}
        <Box key="build" flexDirection="column" gap={1}>
          {heading('build-heading', 'Build')}
          {group([
            { key: 'continue', label: 'Next task', primary: s.setUp, onPress: ask('continue', 'Next task', 'keep going'),
              note: s.setUp ? 'Claude builds the next task in your plan (docs/STATE.md) and runs the checks' : 'Claude carries on with what it was doing' },
            { key: 'ship', label: 'Ship', note: SAVE_NOTE(s.autoship, s.git), onPress: ask('ship', 'Ship', 'ship it'),
              needs: s.git && ['push', 'pr', 'merge'].includes(s.autoship) ? LEVEL_NEEDS[s.autoship] : null },
            { key: 'undo', label: 'Undo', note: 'Restores files from git. Claude shows what it would restore, then waits for your OK',
              onPress: ask('undo', 'Undo', 'I want to undo the last change. Tell me what you would restore before you change anything.') },
          ], true)}
        </Box>
        <Box key="settings" flexDirection="column" gap={1}>
          {heading('settings-heading', 'Settings')}
          {/* With no git, the row says so even with the descriptions hidden: the button alone does not say why. */}
          {row('autoship-row', AUTOSHIP_NAME, !s.git ? NO_GIT_NOTE : brief ? null : LEVEL_NOTES[s.autoship] ?? null, level,
            !s.git ? NO_GIT_NEEDS : LEVEL_NEEDS[s.autoship])}
          {row('cheap-row', 'Cheap mode', brief ? null : CHEAP_NOTE, toggle(s.cheap, 'cheap-on', 'cheap-off',
            command('cheap-on', 'Cheap mode on', 'mellu:cheap-session'), command('cheap-off', 'Cheap mode off', 'mellu:full')),
            s.cheap && s.cheapSince ? `On since ${s.cheapSince}` : null)}
          {row('plain-row', 'Plain answers', brief ? null : PLAIN_NOTE, toggle(s.plain, 'plain', 'plain',
            command('plain', 'Plain answers on', 'mellu:plain', 'on'), command('plain', 'Plain answers off', 'mellu:plain', 'off')))}
        </Box>
        <Box key="views" flexDirection="column" gap={1}>
          {/* What these open is only to look at: the heading says so once for all three. */}
          {heading('views-heading', 'Panels')}
          {group([
            { key: 'features', label: 'Features', note: 'Your app, feature by feature, and what changed lately. Opens beside the chat',
              onPress: command('features', 'Features', FEATURES) },
            { key: 'filetree', label: 'File tree', note: 'Files Claude reads and edits, with each diff since the last commit',
              onPress: command('filetree', 'File tree', 'filetree') },
            { key: 'helpers', label: 'Progress', note: 'Each step of the request and every subagent, with its cost and time',
              onPress: command('helpers', 'Progress', 'mellu-helpers') },
          ])}
        </Box>
        <Box key="tools" flexDirection="column" gap={1}>
          {heading('tools-heading', 'Tools')}
          {group([
            { key: 'skills', label: 'Find skills', note: 'Suggests skills and plugins for this project. Installs only the ones you pick',
              onPress: command('skills', 'Find skills', 'mellu:skills') },
            { key: 'connect', label: 'Connect MCP', note: 'Adds the MCP servers whose key you fill in .env',
              needs: 'Advanced. Playwright, inspo and graft are already included',
              onPress: command('connect', 'Connect MCP', 'mellu:connect') },
          ])}
        </Box>
        <Box key="available-skills" flexDirection="column" gap={1}>
          {/* Closed by default: one row that says the list is there. Nothing in it is pressed;
              a skill is asked for in a message, as the example under each says. */}
          {heading('skills-heading', 'Available skills',
            <Button key="skills-list" plain dimColor label={showSkills ? 'Hide' : `Show ${AVAILABLE_SKILLS.length}`}
              onPress={() => update($, skillsShown, (shown) => !shown)} />)}
          {showSkills && (
            <Box key="skills-items" flexDirection="column" gap={1}>
              {fine('Ask for one by name in your message, as in each example')}
              {skillsListed.map((k) => (
                <Box key={`skill-${k.name}`} flexDirection="column">
                  <Text weight="bold" wrap="wrap">
                    {k.title}
                    {k.companion && <Text size="caption" weight="regular" color="subtle">{'  · installed separately'}</Text>}
                  </Text>
                  {line(k.note)}
                  <Text size="caption" color="subtle" italic wrap="wrap">{`Try: "${k.ask}"`}</Text>
                </Box>
              ))}
            </Box>
          )}
        </Box>
        {keptBox}
        {conversation}
        <Text color="promptBorder" wrap="truncate">{RULE}</Text>
        <Box justifyContent="flex-end" alignItems="center" gap={1}>
          <Button key="descriptions" plain dimColor label={brief ? 'Show descriptions' : 'Hide descriptions'}
            onPress={() => update($, controlsBrief, (hidden) => !hidden)} />
        </Box>
      </Box>
    )
  })
}
