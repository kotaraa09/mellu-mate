// A step list for Claude where it has none. Since Claude Code 2.1.268 the newer models (Opus 5.5
// and Sonnet 5.5, checked 2026-12-18) get no TodoWrite and no Task list in the terminal, so the
// progress panel there could say only "working". The desktop app has a list of its own.
// CLAUDE_CODE_ENABLE_TODO_TOOLS=1 brings Claude Code's back, but in a project's settings it
// would also put a second list beside the desktop app's, and it is five tools where one is enough.
//
// Pure, so the tests can call it; panels.tsx registers the tool and answers it.
import type { Step } from '../types'

export const STEPS_TOOL = 'mcp__mellu__steps'
export const STEPS_DESCRIPTION = 'Shows the user the steps of their request in the progress panel. For a request with ' +
  'several steps: send the list once, then only `now` as each step begins.'
export const STEPS_SCHEMA = {
  type: 'object',
  properties: {
    steps: { type: 'array', items: { type: 'string' }, description: "All steps in order, in the user's language and plain words. Only at the start, or when the plan changes." },
    now: { type: 'integer', description: 'The number of the step in progress, from 1. One more than the last: all are done.' },
  },
}

const LISTS = new Set(['TodoWrite', 'TaskCreate', 'mcp__ccd_turn__update_plan', STEPS_TOOL])

/** Whether Claude needs ours: someone at a terminal or an editor, and no other list. */
export const needsSteps = (surface: unknown, tools: readonly { name: string }[]): boolean =>
  (surface === 'terminal' || surface === 'vscode') && tools.length > 0 && !tools.some((t) => LISTS.has(t.name))

/** The steps after one call. What cannot be read changes nothing. */
export function applySteps(steps: Step[], input: { steps?: unknown; now?: unknown }): Step[] {
  const named = Array.isArray(input.steps) ? input.steps.filter((s): s is string => typeof s === 'string' && s.trim() !== '') : []
  const list = named.length > 0 ? named.map((s, i): Step => ({ id: `own-${i}`, title: s.trim(), doing: s.trim(), status: 'pending' })) : steps
  const now = Number.isInteger(input.now) ? (input.now as number) : named.length > 0 ? 1 : null
  if (now === null) return list
  return list.map((s, i) => ({ ...s, status: i + 1 < now ? 'completed' : i + 1 === now ? 'in_progress' : 'pending' }))
}

/** What Claude reads back: short, since it stays in the conversation. */
export function stepsReply(steps: Step[]): string {
  if (steps.length === 0) return 'No steps yet: send `steps` first.'
  const at = steps.findIndex((s) => s.status === 'in_progress')
  return at < 0 ? 'All steps are shown as done.' : `Shown: step ${at + 1} of ${steps.length}.`
}
