// The control panel's first page: one thing at a time. Where things stand, the one next step,
// and three buttons people reach for. Everything else is a line on "All settings".
//
// Until 2.0 the panel was one long page: five titled sections, eight buttons and three
// settings, each with its explanation, and every new feature added another. Someone who had
// used it for months called it bloated and a bit alien (2026-12-17). So a new feature gets a
// line on the second page, or a notice that goes away, and never a place on this one.
//
// Pure, so the tests can call it; panels.tsx draws it.
import type { Request } from '../types'

export type Page = 'home' | 'all' | 'chat' | 'trash' | 'skills'

export type Plan = { now: string | null; next: string | null; blocked: string | null }

// A task's words without its mark, tick box, or the section's own name as a label.
const bare = (l: string): string => l.replace(/^\s*[-*]\s+(\[[ xX]\]\s+)?/, '').replace(/^\**(Now|Next|Blocked):\**\s*/i, '').replace(/[*`]/g, '').trim()
const NOTHING = /^\(?(nothing( in progress| planned)?|none|n\/a|-)\)?\.?$/i

// What docs/STATE.md says is under way, next and in the way: the first open task of each.
// session-start.mjs reads the same sections for the opener.
export function planFrom(md: string | null): Plan | null {
  if (!md || md.includes('<!-- easyclaude:not-kicked-off -->')) return null
  const found: Record<string, string[]> = {}
  let at: string | null = null
  for (const line of md.replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/)) {
    const h = line.match(/^## (.+?)\s*$/)
    if (h) { at = h[1]!.toLowerCase(); found[at] = []; continue }
    if (at && line.trim()) found[at]!.push(line)
  }
  const first = (name: string, openOnly: boolean): string | null => {
    const lines = found[name] ?? []
    const open = lines.filter((l) => /^\s*[-*] \[ \]/.test(l))
    const pick = open[0] ?? (openOnly || lines.some((l) => /^\s*[-*] \[[xX]\]/.test(l)) ? undefined : lines[0])
    const text = pick ? bare(pick) : ''
    return text && !NOTHING.test(text) ? text : null
  }
  return { now: first('now', false), next: first('next', true), blocked: first('blocked', false) }
}

// Short enough to read as a headline: the first sentence, or whole words up to the limit. A
// plan's entry can run to a paragraph, and file names after a dash are for Claude.
export function headline(text: string, max = 80): string {
  const one = text.split(/\s[-–—]\s/)[0]!.split(/(?<=[.!?])\s/)[0]!.trim() || text
  if (one.length <= max) return one
  return `${one.slice(0, max - 1).replace(/\s+\S*$/, '')}…`
}

export type Head = {
  // A small line over the headline, what it is: "Next up".
  eyebrow: string | null
  title: string
  note: string | null
  // The one button: what it does, or none where the person has to type.
  action: 'continue' | 'progress' | 'ideas' | null
}

export function headFor(plan: Plan | null, r: Request | null, step: string | null): Head {
  if (r && r.endedAt === null) return { eyebrow: 'Working on it', title: headline(r.text || 'Your request'), note: step, action: 'progress' }
  if (r && (r.waiting?.length ?? 0) > 0) {
    return { eyebrow: 'Almost done', title: headline(r.text || 'Your request'), note: `Waiting for: ${r.waiting![0]!.label}`, action: 'progress' }
  }
  const done = r?.text ? `Just finished: ${headline(r.text, 60)}` : null
  const stuck = plan?.blocked ? `In the way: ${headline(plan.blocked, 90)}` : null
  if (plan?.now) return { eyebrow: 'In progress', title: headline(plan.now), note: stuck ?? (plan.next ? `After that: ${headline(plan.next, 60)}` : done), action: 'continue' }
  if (plan?.next) return { eyebrow: 'Next up', title: headline(plan.next), note: stuck ?? done, action: 'continue' }
  return plan
    ? { eyebrow: null, title: 'What should we do next?', note: done ?? 'Nothing is planned. Type what you want, or let Claude suggest something.', action: 'ideas' }
    : { eyebrow: null, title: 'What would you like to make?', note: done ?? 'Type it below, in your own words.', action: null }
}

// Line drawings for the three buttons, in the text's colour on a light and a dark app. The
// symbols other buttons use are letters of a font, and looked like it at this size.
const DRAWN: Record<string, string> = {
  ship: '<path d="M12 15V4M8 8l4-4 4 4M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/>',
  undo: '<path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3"/>',
  features: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>',
}
export const iconSvg = (name: string): string =>
  '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24"><style>.i{stroke:#3d3d3a}@media (prefers-color-scheme: dark){.i{stroke:#d6d6d2}}</style>' +
  `<g class="i" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${DRAWN[name] ?? ''}</g></svg>`
