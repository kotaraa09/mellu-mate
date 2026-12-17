// How long a conversation is: where the control panel's red line stands, and what a fresh
// conversation starts with, which is what Fresh start costs.
//
// Until 2.0 this also held the first message of a long stretch once, with a note about /clear.
// It never worked in the desktop app, which does not call its sessions interactive, and where
// it worked it stopped people mid-thought. The panel says the same now, and holds nothing:
// a quiet line from SUGGEST_AT (fresh-start.ts), and a red one past the line below.
// Cheap mode keeps its own, stricter advice in scripts/prompt-check.mjs.
//
// Claude Code takes one hook per event from a plugin, so turn.complete is hooked in panels.tsx
// and turn.step in savvy-progress/, which call the functions below. This file hooks only the
// events nothing else in Mellu.mate does.
//
// On a Team or Enterprise account, or with managed settings, Claude Code seats its own
// security plugin first, and that one passes over our classic.* and session.compact hooks
// (seen 2026-12-17). So nothing may depend on them alone: here they only keep the figures
// fresh sooner.
import { atom, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Fresh } from '../types'

// Where a conversation counts as long: 400k tokens, or 70% of a window too small for that.
export const ADVICE_AT = 400_000
export const ADVICE_SHARE = 0.7
export const adviceFor = (window: number | null | undefined): number =>
  window ? Math.min(ADVICE_AT, Math.round(window * ADVICE_SHARE)) : ADVICE_AT
// The window Claude Code's own auto-compaction measures against, when it is smaller than the
// model's, read from /context's breakdown (rawMaxTokens). Since 2.1.334 that is near 400k on
// most 1M models unless the person chose otherwise in /config, and compaction there came
// before a 400k line: anyone who kept that setting never reached it. So the line goes
// to 70% of whichever window is smaller. Null when auto-compaction is off or uses the whole
// window.
export const compactWindowOf = (breakdown: any, window: number | null): number | null => {
  const raw = breakdown?.isAutoCompactEnabled ? breakdown.rawMaxTokens : null
  return typeof raw === 'number' && raw > 0 && (!window || raw < window) ? raw : null
}
// What a fresh conversation carries before any history: Claude Code's own prompt, its tools
// and the project's files. Measured on the first model request of a fresh conversation; until
// then, as after a resume or a reload, this guess stands in.
export const FLOOR_GUESS = 30_000

export type Size = {
  // What the conversation carries before any history: its first model request, measured on a
  // fresh start. Null until then, and after a reload or a resume, where FLOOR_GUESS stands in.
  floor: number | null
  // Set on a fresh start (a new session, /clear): its first model request is the floor.
  expectFloor: boolean
}

// A reload lands here too, in the middle of a conversation, so nothing is measured as the
// floor until a fresh start says so.
export const newSize = (expectFloor = false): Size => ({ floor: null, expectFloor })

const floorOf = (s: Size): number => s.floor ?? FLOOR_GUESS

// One model request of the main conversation: the first of a fresh one is its floor, and no
// request can carry less than the floor.
export const afterStep = (s: Size, tokens: number): Size =>
  s.expectFloor ? { floor: tokens, expectFloor: false } : { ...s, floor: Math.min(floorOf(s), tokens) }

// The same state panels.tsx keeps (fresh-start.ts): a shorter conversation ends both.
const NO_NOTE: Fresh = { status: 'idle', note: null, costUsd: null, after: null }
const fresh = atom({ plugin: 'mellu', key: 'fresh' } as const, NO_NOTE)
const away = atom({ plugin: 'mellu', key: 'away' } as const, null)

// Module state: a reload starts it over with the guessed floor.
let size = newSize()

// What a fresh conversation starts with: for the cost of Fresh start (fresh-start.ts).
export const floorNow = (): number => floorOf(size)

// Called from savvy-progress/, which owns turn.step.
export const sizeOnStep = (tokens: number) => { if (tokens > 0) size = afterStep(size, tokens) }

// Called from panels.tsx as a request ends. A fresh conversation whose first request was not
// seen takes its size then.
export const sizeOnTurnEnd = (tokens: number | null) => {
  if (size.expectFloor && tokens !== null) size = { floor: tokens, expectFloor: false }
}

export const register: Register = (on) => {
  on('classic.SessionStart', async ($, e, next) => {
    const r = await next(e)
    if (e.source === 'clear' || e.source === 'compact') {
      await update($, away, () => null)
      await update($, fresh, (f) => (f.status === 'started' ? f : NO_NOTE))
    }
    // A fresh conversation: its first request is measured as the floor. A resumed one's is not.
    if (e.source === 'startup' || e.source === 'clear') size = newSize(true)
    else if (e.source === 'resume' || e.source === 'fork') size = newSize()
    else if (e.source === 'compact') size = { ...size, expectFloor: false }
    return r
  })

  on('session.compact', async ($, e, next) => {
    const r = await next(e)
    if (!e.agentId) size = { ...size, expectFloor: false }
    return r
  })
}
