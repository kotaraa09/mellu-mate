// The control panel's "Trash and copies": what Blast Radius kept before a command deleted
// files or wiped a database (plugins/blast-radius/scripts/kept.mjs), and putting it back.
//
// Blast Radius is a plugin of its own, so the two share the script and its folder, and no state.
//
// Pure, so the tests can call it; panels.tsx runs the script.
import type { Kept } from '../types'

// What the script printed. Anything that cannot be read shows nothing.
export function keptFrom(text: string): Kept[] {
  try {
    const all = JSON.parse(text)
    return Array.isArray(all)
      ? all.filter((k) => typeof k?.id === 'string' && typeof k.name === 'string' && typeof k.at === 'number' && (k.kind === 'trash' || k.kind === 'database'))
      : []
  } catch { return [] }
}

export function size(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let n = bytes / 1024, i = 0
  while (n >= 1024 && i < units.length - 1) { n /= 1024; i++ }
  return `${n.toFixed(n < 10 ? 1 : 0)} ${units[i]}`
}

export function ago(at: number, now: number): string {
  const minutes = Math.max(0, Math.round((now - at) / 60_000))
  const say = (n: number, unit: string): string => `${n} ${unit}${n === 1 ? '' : 's'} ago`
  if (minutes < 1) return 'just now'
  if (minutes < 60) return say(minutes, 'minute')
  if (minutes < 48 * 60) return say(Math.round(minutes / 60), 'hour')
  return say(Math.round(minutes / 1440), 'day')
}

export const keptTitle = (k: Kept): string => (k.kind === 'database' ? `Copy of ${k.name}` : k.name)

export const keptNote = (k: Kept, now: number): string => [
  k.kind === 'database' ? 'Database' : k.files ? `${k.files} ${k.files === 1 ? 'file' : 'files'}` : null,
  k.bytes ? size(k.bytes) : null,
  `${k.kind === 'database' ? 'saved' : 'deleted'} ${ago(k.at, now)}`,
].filter(Boolean).join(' · ')

// The sizes known; what git clean removed is not measured.
export const keptTotal = (all: readonly Kept[]): number => all.reduce((n, k) => n + (k.bytes ?? 0), 0)

// Sent to Claude when a database copy would not go back by itself.
export const askToRestore = (k: Kept, why: string): string =>
  `Help me put back the copy of my database ${k.name} that Mellu.mate saved. The copy is in ${k.store}. ` +
  `Putting it back stopped with: ${why}. Find out why, tell me in plain words what you would do and what it would replace, ` +
  'save the database as it is now first, and change nothing until I say yes.'
