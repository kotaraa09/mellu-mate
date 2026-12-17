// The control panel: what is going on or comes next, then the buttons people reach for, each
// with what it does written on it, then a few lines that unfold where they are.
//
// Until 2.0 the panel was one long page of sections that grew with every feature, and someone
// who had used it for months called it bloated and a bit alien (2026-12-17). The first answer
// was a small front page with the rest on pages behind it. They liked the idea and found it
// harder to use: Compact and Clear, their most used buttons, were two presses away, a button
// that changed the page looked like one that opens a tab, and a line of text was hard to hit.
// So: nothing used often is more than one press away, nothing navigates, and the whole row is
// the button. A new feature gets a line inside a fold, or a notice that goes away.
//
// Pure, so the tests can call it; panels.tsx draws it.
import type { Request } from '../types'

// The line that is unfolded, if any.
export type Fold = 'settings' | 'tools' | 'trash' | 'fills' | null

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

// The title of work that started by itself, from a background task's report (panels.tsx).
export const BY_ITSELF = 'Background work'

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
  // Only what the person asked for is news to them.
  const done = r?.text && r.text !== BY_ITSELF ? `Just finished: ${headline(r.text, 60)}` : null
  const stuck = plan?.blocked ? `In the way: ${headline(plan.blocked, 90)}` : null
  if (plan?.now) return { eyebrow: 'In progress', title: headline(plan.now), note: stuck ?? (plan.next ? `After that: ${headline(plan.next, 60)}` : done), action: 'continue' }
  if (plan?.next) return { eyebrow: 'Next up', title: headline(plan.next), note: stuck ?? done, action: 'continue' }
  return plan
    ? { eyebrow: null, title: 'What should we do next?', note: done ?? 'Nothing is planned. Type what you want, or let Claude suggest something.', action: 'ideas' }
    : { eyebrow: null, title: 'What would you like to make?', note: done ?? 'Type it below, in your own words.', action: null }
}

// Line drawings beside each button's name, in the text's colour on a light and a dark app. The
// symbols used in a terminal are letters of a font, and looked like it.
const DRAWN: Record<string, string> = {
  ship: '<path d="M12 15V4M8 8l4-4 4 4M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/>',
  undo: '<path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3"/>',
  compact: '<path d="M12 3v6M9 6.5l3 3 3-3M12 21v-6M9 17.5l3-3 3 3M4 12h16"/>',
  clear: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5"/>',
  fresh: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
  features: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>',
  helpers: '<path d="M4 6l1.5 1.5L8 5M4 12l1.5 1.5L8 11M4 18l1.5 1.5L8 17M12 6.5h8M12 12.5h8M12 18.5h8"/>',
  filetree: '<path d="M4 7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/>',
  skills: '<path d="M12 5v14M5 12h14"/>',
  connect: '<path d="M9 7H7a5 5 0 0 0 0 10h2M15 7h2a5 5 0 0 1 0 10h-2M8 12h8"/>',
}
export const iconSvg = (name: string): string =>
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24"><style>.i{stroke:#3d3d3a}@media (prefers-color-scheme: dark){.i{stroke:#e2e2de}}</style>' +
  `<g class="i" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${DRAWN[name] ?? ''}</g></svg>`
