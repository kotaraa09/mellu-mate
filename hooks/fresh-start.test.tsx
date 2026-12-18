// Run with `claude plugin test .` from the plugin root, as panels.test.tsx says.
import { describe, expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import { AWAY_MS, LOG_MAX, SUGGEST_AT, awayCost, awayNote, awayTag, awayTail, carryOver, changedFiles, holdNote, noteCost, notePrompt, shortLog, takeNote } from './fresh-start'
import type { Said } from './fresh-start'

const said = (role: Said['role'], text: string, toolUses?: Said['toolUses']): Said => ({ role, text, ...(toolUses ? { toolUses } : {}) })

describe('the short log', () => {
  test('keeps the first request and the last two turns whole, and cuts what was said in passing', async () => {
    const long = 'x'.repeat(2_000)
    const log = shortLog([
      said('user', `FIRST ${long}`), said('assistant', `PASSING ${long}`), said('assistant', `ANSWER ${long}`),
      said('user', `MIDDLE ${long}`), said('assistant', `MIDDLE-ANSWER ${long}`),
      said('user', `LATE ${long}`), said('assistant', `LATE-ANSWER ${long}`),
      said('user', `LAST ${long}`), said('assistant', `LAST-ANSWER ${long}`),
    ])
    for (const whole of ['FIRST', 'LATE', 'LATE-ANSWER', 'LAST', 'LAST-ANSWER']) expect(log.includes(`${whole} ${long}`)).toBe(true)
    expect(log).toMatch(/CLAUDE: PASSING x{200,250} \[\.\.\.\]/)
    expect(log).toMatch(/CLAUDE: ANSWER x{1400,1500} \[\.\.\.\]/)
  })

  // The answers to a question form sit in its result, not in a message: without this, the note
  // lost every decision made that way.
  test('keeps what the user chose in a question form', async () => {
    const log = shortLog([said('user', 'add a booking page'), said('assistant', '', [
      { tool: 'AskUserQuestion', input: {}, text: 'Who uses it? Guests only, no accounts' },
      { tool: 'Bash', input: { command: 'ls' }, text: 'index.html' },
    ])])
    expect(log).toBe('USER: add a booking page\n\nUSER CHOSE: Who uses it? Guests only, no accounts')
  })

  test('never passes its limit, and drops what Claude said before what the user said', async () => {
    const log = shortLog([
      said('user', 'The first request'),
      ...Array.from({ length: 600 }, (_, i) => said(i % 2 ? 'user' : 'assistant', `${i % 2 ? 'ASKED' : 'SAID'}${i} ${'y'.repeat(200)}`)),
    ])
    expect(log.length < LOG_MAX + 200).toBe(true)
    expect(log).toMatch(/older messages left out/)
    expect(log).toMatch(/The first request/)
    expect((log.match(/ASKED/g) ?? []).length > (log.match(/SAID/g) ?? []).length).toBe(true)
  })

  test("leaves out Claude Code's own reminders and reports", async () => {
    const log = shortLog([
      said('user', '<system-reminder>\nSECRET RULES\n</system-reminder>\nfix the cart'),
      said('user', '<task-notification>a helper ended</task-notification>'),
      said('user', 'Another Claude session sent a message:\n<agent-message from="a1">\nA LONG REPORT\n</agent-message>\nIt was not typed by your user.'),
    ])
    expect(log).toBe('USER: fix the cart')
  })

  test('lists each changed file once, the latest last, and no failed edit', async () => {
    const edit = (file_path: string, isError = false) => ({ tool: 'Edit', input: { file_path }, ...(isError ? { isError } : {}) })
    const log = [said('assistant', 'a', [edit('a.js'), edit('b.js')]), said('assistant', 'b', [edit('a.js'), edit('c.js', true), { tool: 'Read', input: { file_path: 'd.js' } }])]
    expect(changedFiles(log)).toEqual(['b.js', 'a.js'])
    expect(shortLog(log)).toMatch(/FILES CLAUDE CHANGED: b\.js, a\.js$/)
  })
})

describe('what it costs', () => {
  test('after a break, storing it again costs twice the input price', async () => {
    const a = awayCost('claude-opus-5-5', 300_000, 45_000)!
    expect(a.goOnUsd.toFixed(2)).toBe('2.40')
    // Its own start stored again as well, and the note: never only the note.
    expect(a.freshUsd.toFixed(2)).toBe('0.40')
    expect(awayCost('claude-sonnet-5-5', 300_000, 45_000)!.goOnUsd.toFixed(2)).toBe('1.20')
    expect(`${awayTag(a)} ${awayNote(a)}`).toBe('about $2.40 extra on your next message here, or about $0.40 with /mellu-fresh')
    expect(awayTail(a)).toBe(' + $2.40')
  })

  test('says nothing when it saves little, or the size is unknown', async () => {
    expect(awayCost('claude-opus-5-5', 70_000, 45_000)).toBeNull()
    expect(awayCost('claude-opus-5-5', null, 45_000)).toBeNull()
  })

  test("the note is priced at Sonnet's rates", async () => {
    expect(noteCost({ input_tokens: 12_000, output_tokens: 1_000 }).toFixed(3)).toBe('0.034')
    expect(noteCost(undefined)).toBe(0)
  })
})

test('the note is handed over once, and only outside the conversation it came from', async () => {
  holdNote({ note: 'the note', from: 'old' })
  expect(takeNote('new')?.note).toBe('the note')
  expect(takeNote('new')).toBeNull()
  holdNote({ note: 'the note', from: 'old' })
  expect(takeNote('old')).toBeNull()
  expect(takeNote('new')).toBeNull()
  expect(carryOver(' the note ')).toMatch(/<note>\nthe note\n<\/note>/)
  // A summary can drop a "never"; the rules the user agreed to in the plan file win (2026-12-18).
  expect(carryOver('x')).toMatch(/Must never \/ Must always rules in the project's plan file disagree, the rules win/)
  expect(notePrompt('USER: hi')).toMatch(/<log>\nUSER: hi\n<\/log>/)
})

// --- in the panel -----------------------------------------------------------------------
// Nothing here raises a classic.* hook: on a Team or Enterprise account Claude Code passes
// over ours, so Fresh start has to work without them.
let contextTokens: number | undefined = 300_000
let chat = 'chat-1'
let drop: string | null = null
const project = (on: On, reply: () => any) => {
  contextTokens = 300_000
  chat = 'chat-1'
  drop = null
  const clock = mock.clock(on, { now: 1_000_000 })
  const did = { asked: [] as any[], ran: [] as string[], told: [] as string[] }
  on('session.id', async () => ({ value: chat }) as any)
  on('fs.exists', async () => ({ value: true }) as any)
  on('session.root', async () => ({ value: '/p' }) as any)
  on('session.model', async () => ({ value: 'claude-opus-5-5' }) as any)
  on('session.usage', async () => ({ value: { startedAt: 0, rateLimits: [], cost: { usd: 0.5 },
    context: { tokens: contextTokens, window: 1_000_000, percent: Math.round((contextTokens ?? 0) / 10_000) } } }) as any)
  on('fs.read', async (_$, e: any) => {
    if (/STATE\.md$/.test(String(e.path))) return { value: '# State\n' } as any
    throw new Error(`not found: ${e.path}`)
  })
  on('session.messages', async () => ({ value: [
    { role: 'user', text: 'add a gift option', toolUses: [] }, { role: 'assistant', text: 'Added it.', toolUses: [] },
  ] }) as any)
  on('model.complete', async (_$, e: any) => { did.asked.push(e); return { value: await reply() } as any })
  on('command.run', async (_$, e: any) => {
    did.ran.push(e.command)
    if (e.command === 'clear') { chat = 'chat-2'; contextTokens = undefined }
    return { text: '' }
  })
  on('prompt.submit', async (_$, e: any) => {
    if (drop) return { drop } as any
    did.told.push((e.context ?? []).join('\n'))
    return { text: e.text } as any
  })
  on('turn.complete', async () => ({ text: '' }) as any)
  on('session.start', async () => ({ cwd: '/p' }) as any)
  on('ui.open', async () => ({ value: {} }) as any)
  on('command.register', async (_$, e: any) => ({ value: { command: e.name } }) as any)
  return { clock, did }
}
const answered = () => ({ isAnswered: true, text: 'NOTE: the gift option works', usage: { input_tokens: 12_000, output_tokens: 1_000 } })
const controls = {
  plugin: 'mellu', surface: 'terminal' as const, component: 'Pane' as const, requestId: 'mellu-controls',
  props: { title: 'x', isFocused: false, bodyColumns: 60, placement: 'dock' as const, scroll: { offset: 0, bodyRows: 30 }, view: {} } as any,
}
const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve() }
const finish = async ($: any) => { await $.turn.complete({ reason: 'answer', answer: 'Done.', durationMs: 1000, isAborted: false, turnId: 't1' } as any) }

describe('Fresh start', () => {
  test('writes the note on Sonnet, shows it, and clears only after a yes', async ($, on) => {
    const { did } = project(on, answered)
    const ui = await $.ui.mount(controls)
    await ui.press({ key: 'fresh' })
    await settle()
    expect(did.asked.length).toBe(1)
    expect(did.asked[0].model).toBe('sonnet')
    expect(await ui.find({ type: 'Text', text: /the gift option works/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /The note cost \$0\.03/ })).toBeDefined()
    expect(did.ran).toEqual([])
    await ui.press({ key: 'fresh-yes' })
    await settle()
    expect(did.ran).toEqual(['clear'])
    // The first message of the conversation /clear opens carries the note, and no other does.
    await $.prompt.submit({ text: "what's next?" } as any)
    await $.prompt.submit({ text: 'do that' } as any)
    expect(did.told[0]).toMatch(/NOTE: the gift option works/)
    expect(did.told[1]).toBe('')
    await ui.unmount()
  })

  test('a first message that is stopped leaves the note for the next one', async ($, on) => {
    const { did } = project(on, answered)
    const ui = await $.ui.mount(controls)
    await ui.press({ key: 'fresh' })
    await settle()
    await ui.press({ key: 'fresh-yes' })
    await settle()
    drop = 'a settings hook said no'
    await $.prompt.submit({ text: "what's next?" } as any)
    drop = null
    await $.prompt.submit({ text: "what's next?" } as any)
    expect(did.told.length).toBe(1)
    expect(did.told[0]).toMatch(/NOTE: the gift option works/)
    await ui.unmount()
  })

  test('"Stay here" clears nothing and keeps no note', async ($, on) => {
    const { did } = project(on, answered)
    const ui = await $.ui.mount(controls)
    await ui.press({ key: 'fresh' })
    await settle()
    await ui.press({ key: 'fresh-no' })
    expect(await ui.find({ key: 'fresh-ready' })).toBeUndefined()
    expect(did.ran).toEqual([])
    chat = 'chat-2'
    await $.prompt.submit({ text: "what's next?" } as any)
    expect(did.told).toEqual([''])
    await ui.unmount()
  })

  test('with no note, nothing can be cleared', async ($, on) => {
    const { did } = project(on, () => ({ isAnswered: false, reason: 'api-error', status: 529, error: 'overloaded', usage: {} }))
    const ui = await $.ui.mount(controls)
    await ui.press({ key: 'fresh' })
    await settle()
    expect(await ui.find({ type: 'Text', text: /Couldn't write the note, so nothing was cleared/ })).toBeDefined()
    expect(await ui.find({ key: 'fresh-yes' })).toBeUndefined()
    expect(did.ran).toEqual([])
    await ui.unmount()
  })

  test('while Claude works it writes nothing', async ($, on) => {
    const { did } = project(on, answered)
    on('tool.call', async () => ({ result: {} }) as any)
    await $.prompt.submit({ text: 'make the logo bigger' } as any)
    await $.tool.call({ tool: 'Read', file_path: '/p/index.html' } as any)
    const ui = await $.ui.mount(controls)
    await ui.press({ key: 'fresh' })
    await settle()
    expect(await ui.find({ type: 'Text', text: /still working, so nothing was cleared/ })).toBeDefined()
    expect(did.asked).toEqual([])
    await ui.unmount()
  })

  test('a message sent after the note takes the offer away', async ($, on) => {
    const { did } = project(on, answered)
    const ui = await $.ui.mount(controls)
    await ui.press({ key: 'fresh' })
    await settle()
    await $.prompt.submit({ text: 'one more thing first' } as any)
    await settle()
    expect(await ui.find({ key: 'fresh-yes' })).toBeUndefined()
    expect(did.ran).toEqual([])
    await ui.unmount()
  })

  test('a long chat gets one quiet line, a short one none', async ($, on) => {
    project(on, answered)
    contextTokens = SUGGEST_AT
    const ui = await $.ui.mount(controls)
    expect(await ui.find({ type: 'Text', text: /This chat is getting long/ })).toBeDefined()
    await ui.unmount()
    contextTokens = SUGGEST_AT - 1
    const short = await $.ui.mount(controls)
    expect(await short.find({ type: 'Text', text: /This chat is getting long/ })).toBeUndefined()
    await short.unmount()
  })

  // Past the red line Mellu.mate used to hold a message once, with a note to send it again.
  // The panel says it instead (2026-12-17): the hold never worked in the desktop app, and where
  // it did, it got in the way.
  test('however long the chat, the message goes through, and the panel says it in red', async ($, on) => {
    const { did } = project(on, answered)
    contextTokens = 900_000
    await $.session.start({ isInteractive: true, cwd: '/p' } as any)
    await settle()
    for (const text of ['add a footer', 'now the menu']) {
      expect(((await $.prompt.submit({ text } as any)) as any).drop).toBeUndefined()
      await finish($)
      await settle()
    }
    expect(did.told.length).toBe(2)
    const ui = await $.ui.mount(controls)
    expect(await ui.find({ type: 'Text', text: /Past the red line, every message costs more/ })).toBeDefined()
    expect(await ui.find({ key: 'fresh' })).toBeDefined()
    await ui.unmount()
  })
})

// The desktop app fills a primary button white, and a card's light text could not be read.
// The version is answered as a session does: assumeCards reaches this file's copy of the
// panel, not the one the engine runs, so a test that used it never drew a card.
test('a button with its description inside never takes the white primary look', async ($, on) => {
  project(on, answered)
  on('session.version', async () => ({ value: { version: '2.1.347' } }) as any)
  // An engine older than cards refuses the tree, and the panel never draws one there.
  const ui = await $.ui.mount({ ...controls, surface: 'desktop' as const }).catch((e: unknown) => {
    if (/no implementation for ui.render/.test(String(e))) return null
    throw e
  })
  if (!ui) return
  for (const key of ['ship', 'undo', 'features', 'fresh', 'compact', 'clear']) {
    const card: any = await ui.find({ key })
    // A card: more than a label is inside the button.
    expect(JSON.stringify(card)).toMatch(/"type":"Svg"/)
    expect(card.props.variant).toBe('secondary')
  }
  await ui.unmount()
})

describe('Welcome back', () => {
  test('an hour after the last request it says what going on costs, and holds nothing', async ($, on) => {
    const { clock } = project(on, answered)
    await $.session.start({ isInteractive: true, cwd: '/p' } as any)
    await $.prompt.submit({ text: 'make the logo bigger' } as any)
    await settle()
    await finish($)
    await settle()
    const ui = await $.ui.mount(controls)
    await clock.advance(AWAY_MS - 120_000)
    await settle()
    expect(await ui.find({ key: 'welcome-back' })).toBeUndefined()
    await clock.advance(240_000)
    await settle()
    expect(await ui.find({ key: 'welcome-back' })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /adds about \$2\.40 to your next message/ })).toBeDefined()
    // The next message goes through at once, and takes the box with it.
    const sent: any = await $.prompt.submit({ text: 'now the footer' } as any)
    expect(sent.drop).toBeUndefined()
    await settle()
    expect(await ui.find({ key: 'welcome-back' })).toBeUndefined()
    await ui.unmount()
  })
})
