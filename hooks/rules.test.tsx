// Run with `claude plugin test .` from the plugin root, like panels.test.tsx.
import { describe, expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import { rulesFrom, rulesNote } from './rules'

const pane = {
  component: 'Pane' as const,
  requestId: 'mellu-controls',
  props: { title: 'controls', isFocused: false, bodyColumns: 60, placement: 'dock' as const, scroll: { offset: 0, bodyRows: 40 }, view: {} } as any,
}

const OLD = { offer: true, later: false, news: ['Claude asks first.'], replace: ['.claude/rules/workflow.md'], add: [], edited: [] as string[] }
const NONE = { ...OLD, offer: false, news: [], replace: [] }

// A set-up project whose script answers `check` until the rules are updated, then `after`.
const world = (on: On, { check = OLD as unknown, after = NONE as unknown, broken = false } = {}) => {
  mock.clock(on, { now: 1_000_000 })
  mock.store(on)
  mock.env(on, { DISABLE_UPDATES: '1' })
  const ran: string[] = []
  on('process.run', async (_$, e: any) => {
    const [, script, flag, root] = e.argv
    if (!/project-rules\.mjs$/.test(String(script))) return { value: { exitCode: 1, stdout: '', stderr: '' } } as any
    ran.push(`${flag} ${root}`)
    if (broken && flag === '--apply') return { value: { exitCode: 1, stdout: '', stderr: 'EBUSY' } } as any
    return { value: { exitCode: 0, stdout: JSON.stringify(flag === '--apply' ? after : check), stderr: '' } } as any
  })
  on('fs.read', async (_$, e: any) => { throw new Error(`not found: ${e.path}`) })
  on('fs.exists', async () => ({ value: true }) as any)
  on('session.root', async () => ({ value: '/p' }) as any)
  on('session.usage', async () => ({ value: { startedAt: 0, rateLimits: [], cost: { usd: 0 }, context: { tokens: 1000, window: 200_000, percent: 1 } } }) as any)
  return ran
}
const mount = ($: any) => $.ui.mount({ plugin: 'mellu', surface: 'terminal', ...pane })
// The check runs in the background the first time the panel draws; the next drawing shows it.
const drawn = async ($: any) => { await (await mount($)).unmount(); return mount($) }

describe('newer rules for this project', () => {
  test('nothing new, "not now", or an answer that cannot be read shows nothing', () => {
    expect(rulesFrom(JSON.stringify(NONE))).toBe(null)
    expect(rulesFrom(JSON.stringify({ ...OLD, later: true }))).toBe(null)
    expect(rulesFrom('node: not found')).toBe(null)
  })

  test('the fine print counts the files and names the ones that stay', () => {
    const r = rulesFrom(JSON.stringify({ ...OLD, add: ['Bash(sh)'], edited: ['.claude/rules/code-standards.md'] }))!
    expect(rulesNote(r)).toMatch(/Updates 2 files in \.claude/)
    expect(rulesNote(r)).toMatch(/You changed \.claude\/rules\/code-standards\.md yourself, so it stays as it is/)
  })

  test('an older project shows what is new, and the button updates it without Claude', async ($, on) => {
    const ran = world(on)
    const sent: string[] = []
    on('prompt.submit', async (_$, e: any) => { sent.push(e.text); return { text: e.text } as any })
    const ui = await drawn($)
    expect(await ui.find({ type: 'Text', text: /Claude asks first/ })).toBeDefined()
    expect(ran).toEqual(['--check /p'])
    await ui.press({ key: 'rules-update' })
    await ui.unmount()
    expect(ran).toEqual(['--check /p', '--apply /p'])
    const after = await mount($)
    expect(await after.find({ type: 'Text', text: /has the new rules/ })).toBeDefined()
    expect(await after.find({ key: 'rules-update' })).toBeUndefined()
    expect(await after.find({ key: 'rules-ask' })).toBeUndefined()
    await after.unmount()
    expect(sent).toEqual([])
  })

  test('"Not now" closes the box and is remembered', async ($, on) => {
    const ran = world(on)
    const ui = await drawn($)
    await ui.press({ key: 'rules-later' })
    await ui.unmount()
    expect(ran).toEqual(['--check /p', '--later /p'])
    const after = await mount($)
    expect(await after.find({ key: 'rules-later' })).toBeUndefined()
    await after.unmount()
  })

  test('a file the user changed has no update button; Claude is asked to compare it', async ($, on) => {
    const ran = world(on, { check: { ...OLD, replace: [], edited: ['.claude/rules/workflow.md'] } })
    const sent: string[] = []
    on('prompt.submit', async (_$, e: any) => { sent.push(e.text); return { text: e.text } as any })
    const ui = await drawn($)
    expect(await ui.find({ key: 'rules-update' })).toBeUndefined()
    await ui.press({ key: 'rules-ask' })
    await ui.unmount()
    expect(sent.length).toBe(1)
    expect(sent[0]).toMatch(/\.claude\/rules\/workflow\.md.*only the parts I say yes to/)
    expect(ran).toEqual(['--check /p', '--later /p'])
  })

  test('after an update, a file the user changed is still offered', async ($, on) => {
    const both = { ...OLD, edited: ['.claude/rules/code-standards.md'] }
    world(on, { check: both, after: { ...both, replace: [], news: [] } })
    const ui = await drawn($)
    await ui.press({ key: 'rules-update' })
    await ui.unmount()
    const after = await mount($)
    expect(await after.find({ key: 'rules-ask' })).toBeDefined()
    await after.unmount()
  })

  test('an update that fails says so and can be tried again', async ($, on) => {
    world(on, { broken: true })
    const ui = await drawn($)
    await ui.press({ key: 'rules-update' })
    await ui.unmount()
    const after = await mount($)
    expect(await after.find({ type: 'Text', text: /could not be updated/ })).toBeDefined()
    expect(await after.find({ key: 'rules-again' })).toBeDefined()
    await after.unmount()
  })
})
