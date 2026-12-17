// Newer rules for this project: what the control panel shows, and what it runs.
//
// Setup copies Mellu.mate's rules into each project once, and updating the plugin does not
// reach the copies. scripts/project-rules.mjs finds what is new and writes it; panels.tsx
// runs it when the user presses the button, so Claude is not asked and no token is spent.
//
// Pure, so the tests can call it.
import type { RulesInfo } from '../types'

const list = (x: unknown): string[] => (Array.isArray(x) ? x.filter((s): s is string => typeof s === 'string') : [])

// What the script printed, or null when there is nothing to show: no newer rules, "not now"
// already said, or no answer that can be read.
export function rulesFrom(text: string): RulesInfo | null {
  try {
    const r = JSON.parse(text)
    if (r?.offer !== true || r.later === true) return null
    const updates = [...list(r.replace), ...(list(r.add).length ? ['.claude/settings.json'] : [])]
    const edited = list(r.edited)
    return updates.length || edited.length ? { news: list(r.news), updates, edited, status: 'idle' } : null
  } catch { return null }
}

const files = (n: number): string => (n === 1 ? '1 file' : `${n} files`)

// The fine print under the news: which files, and what stays as it is.
export const rulesNote = (r: RulesInfo): string => [
  r.updates.length ? `Updates ${files(r.updates.length)} in .claude. Your app's code is not touched.` : '',
  r.edited.length
    ? `You changed ${r.edited.join(' and ')} yourself, so ${r.edited.length === 1 ? 'it stays' : 'they stay'} as ${r.edited.length === 1 ? 'it is' : 'they are'}. Claude can show you what's new there.`
    : '',
].filter(Boolean).join(' ')

// Sent to Claude for the files the user changed. `root` is the plugin's own folder.
export const askAboutEdited = (edited: readonly string[], root: string): string =>
  `Mellu.mate has newer rules than this project, and I changed these files myself: ${edited.join(', ')}. ` +
  `Compare each .claude/rules file with the one of the same name in ${root}/rules, and permissions.deny in ` +
  `.claude/settings.json with "deny" in ${root}/rules/permissions.json. Tell me in plain words what is new, ` +
  'then add only the parts I say yes to. Keep everything I wrote, and remove nothing.'
