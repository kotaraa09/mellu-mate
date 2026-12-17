// Run with `claude plugin test .` from the plugin root, like panels.test.tsx.
import { describe, expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import { ago, keptFrom, keptNote, keptTotal } from './kept'

const NOW = 10 * 3_600_000
const DIST = { id: 'a1', kind: 'trash', name: 'dist', at: NOW - 2 * 3_600_000, files: 412, bytes: 3_250_000, store: '/k/a1' }
const DB = { id: 'b2', kind: 'database', name: 'dev.db', at: NOW - 60_000, bytes: 1_200_000, store: '/k/b2' }

const pane = {
  component: 'Pane' as const,
  requestId: 'mellu-controls',
  props: { title: 'controls', isFocused: false, bodyColumns: 60, placement: 'dock' as const, scroll: { offset: 0, bodyRows: 40 }, view: {} } as any,
}
// A project with `keeps`; the script answers `restored`, and what it handed back is gone after.
const world = (on: On, { keeps = [DB, DIST] as any[], restored = { ok: true, said: 'dist is back where it was.' } as any } = {}) => {
  mock.clock(on, { now: NOW })
  mock.store(on)
  mock.env(on, { DISABLE_UPDATES: '1' })
  const ran: string[] = []
  let left = keeps
  on('process.run', async (_$, e: any) => {
    const [, script, what, , id] = e.argv
    if (!/kept\.mjs$/.test(String(script))) return { value: { exitCode: 1, stdout: '', stderr: '' } } as any
    ran.push([what, id].filter(Boolean).join(' '))
    if (what === 'restore' && restored.ok) left = left.filter((k) => k.id !== id)
    if (what === 'empty') left = []
    return { value: { exitCode: 0, stdout: JSON.stringify(what === 'list' ? left : what === 'restore' ? restored : { ok: true }), stderr: '' } } as any
  })
  on('fs.read', async (_$, e: any) => { throw new Error(`not found: ${e.path}`) })
  on('fs.exists', async () => ({ value: true }) as any)
  on('session.root', async () => ({ value: '/p' }) as any)
  on('session.usage', async () => ({ value: { startedAt: 0, rateLimits: [], cost: { usd: 0 }, context: { tokens: 1000, window: 200_000, percent: 1 } } }) as any)
  return ran
}
const mount = ($: any) => $.ui.mount({ plugin: 'mellu', surface: 'terminal', ...pane })
// The list is read in the background the first time the panel draws; the next drawing shows it.
const drawn = async ($: any) => { await (await mount($)).unmount(); return mount($) }
// On its own page, two presses from the first.
const opened = async ($: any) => pressed($, await pressed($, await drawn($), 'all'), 'go-trash')
const pressed = async ($: any, ui: any, key: string) => { await ui.press({ key }); await ui.unmount(); return mount($) }

describe('trash and copies', () => {
  test('each says what it is, how big, and when', () => {
    expect(keptNote(DIST as any, NOW)).toBe('412 files · 3.1 MB · deleted 2 hours ago')
    expect(keptNote(DB as any, NOW)).toBe('Database · 1.1 MB · saved 1 minute ago')
    expect(ago(NOW - 72 * 3_600_000, NOW)).toBe('3 days ago')
    expect(keptTotal([DIST, { ...DB, bytes: null }] as any)).toBe(3_250_000)
    expect(keptFrom('node: not found')).toEqual([])
    expect(keptFrom('[{"id":1},{"id":"x","kind":"other","name":"n","at":1}]')).toEqual([])
  })

  test('with nothing kept, its page says so', async ($, on) => {
    world(on, { keeps: [] })
    const ui = await opened($)
    expect(await ui.find({ type: 'Text', text: /Nothing is kept right now/ })).toBeDefined()
    await ui.unmount()
  })

  test('the settings say how many are kept, and leaving the page clears what it said', async ($, on) => {
    world(on)
    let ui = await drawn($)
    expect(await ui.find({ type: 'Text', text: /kept/ })).toBeUndefined()
    ui = await pressed($, ui, 'all')
    expect(await ui.find({ type: 'Text', text: /^2 kept/ })).toBeDefined()
    ui = await pressed($, ui, 'go-trash')
    expect((await ui.find({ key: 'kept-empty' }) as any).props.label).toBe('Empty (4.2 MB)')
    ui = await pressed($, ui, 'put-back-a1')
    expect(await ui.find({ type: 'Text', text: /dist is back/ })).toBeDefined()
    ui = await pressed($, ui, 'back')
    ui = await pressed($, ui, 'go-trash')
    expect(await ui.find({ type: 'Text', text: /dist is back/ })).toBeUndefined()
    await ui.unmount()
  })

  test('files go back at one press', async ($, on) => {
    const ran = world(on)
    let ui = await opened($)
    ui = await pressed($, ui, 'put-back-a1')
    expect(ran).toEqual(['list', 'restore a1', 'list'])
    expect(await ui.find({ type: 'Text', text: /dist is back where it was/ })).toBeDefined()
    expect(await ui.find({ key: 'put-back-a1' })).toBeUndefined()
    await ui.unmount()
  })

  test('a database asks first, since it replaces what is there', async ($, on) => {
    const ran = world(on)
    let ui = await opened($)
    ui = await pressed($, ui, 'put-back-b2')
    expect(ran).toEqual(['list'])
    expect(await ui.find({ type: 'Text', text: /Put dev\.db back as it was 1 minute ago\?/ })).toBeDefined()
    ui = await pressed($, ui, 'kept-restore-yes')
    expect(ran).toEqual(['list', 'restore b2', 'list'])
    await ui.unmount()
  })

  test('a database that will not go back says why, and Claude can be asked', async ($, on) => {
    world(on, { restored: { ok: false, why: 'pg_restore stopped' } })
    const sent: string[] = []
    on('prompt.submit', async (_$, e: any) => { sent.push(e.text); return { text: e.text } as any })
    let ui = await opened($)
    ui = await pressed($, ui, 'put-back-b2')
    ui = await pressed($, ui, 'kept-restore-yes')
    expect(await ui.find({ type: 'Text', text: /could not be put back: pg_restore stopped/ })).toBeDefined()
    ui = await pressed($, ui, 'kept-ask')
    await ui.unmount()
    expect(sent[0]).toMatch(/\/k\/b2.*change nothing until I say yes/)
  })

  test('emptying asks first', async ($, on) => {
    const ran = world(on)
    let ui = await opened($)
    ui = await pressed($, ui, 'kept-empty')
    expect(ran).toEqual(['list'])
    ui = await pressed($, ui, 'kept-no')
    expect(await ui.find({ key: 'put-back-a1' })).toBeDefined()
    ui = await pressed($, ui, 'kept-empty')
    ui = await pressed($, ui, 'kept-empty-yes')
    expect(ran).toEqual(['list', 'empty', 'list'])
    expect(await ui.find({ type: 'Text', text: /Nothing is kept right now/ })).toBeDefined()
    await ui.unmount()
  })
})
