// Run with `claude plugin test .` from the plugin root. The node suite (scripts/test.mjs)
// does not run these: they need Claude Code's own engine.
import { describe, expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import { actionLabel, addRecent, assumeCards, AVAILABLE_SKILLS, applyPlan, applyTaskUpdate, continuesRequest, contextBar, contextParts, isPlanTool, fromTodos, isDevServer, money, requestTitle, sentByPerson, settingsFrom, stepLine, waitingOn } from './panels'
import { adviceFor, compactWindowOf, afterStep, afterTurn, freshGuard, holdText, shouldHold } from './clear-reminder'
import { COSTUMES, barWidth, chipWidth, costumeOf, crab, flowOf, label, side } from './savvy-progress/register'
import type { Request, Step } from '../types'

const SURFACES = ['terminal', 'desktop'] as const

// What the engine answers beneath the plugin in a session: a clock, the project folder, its
// files, and the session's figures.
// The conversation's size the engine reports; a test sets it to make a conversation long.
let contextTokens = 50_000
// The /context breakdown the engine hands back when asked; none unless a test sets one.
let breakdown: any = undefined
const project = (on: On, files: Record<string, string>, { git = true, engineBand = false } = {}) => {
  contextTokens = 50_000
  breakdown = undefined
  const clock = mock.clock(on, { now: 1_000_000 })
  on('fs.exists', async (_$, e: any) => ({ value: git && /[\\/]\.git$/.test(String(e.path)) }) as any)
  on('session.root', async () => ({ value: '/p' }) as any)
  // What the band shows with nothing of Mellu.mate's: the engine draws it in a session. With
  // `engineBand`, the test engine's own placeholder is left in its place.
  if (!engineBand) {
    on('ui.render', { component: 'AbovePrompt' }, async ($, e) => {
      const { Box } = $.ui.resolve(e)
      return <Box />
    })
  }
  on('session.usage', async (_$, e: any) => ({ value: { startedAt: 0, rateLimits: [], cost: { usd: 0.5 },
    context: { tokens: contextTokens, window: 200_000, percent: 25, ...(e?.breakdown && breakdown ? { breakdown } : {}) } } }) as any)
  on('fs.read', async (_$, e: any) => {
    // The engine hands the path over in the platform's own form: D:\p\docs\STATE.md here.
    const rel = String(e.path).replace(/\\/g, '/').replace(/^([A-Za-z]:)?\/p\//, '')
    if (rel in files) return { value: files[rel] } as any
    throw new Error(`not found: ${e.path}`)
  })
  return clock
}
const band = () => ({
  component: 'AbovePrompt' as const,
  props: { hasSurvey: false, isWorking: true, maxRows: 10, bodyColumns: 100, scroll: { offset: 0, bodyRows: 10 }, view: {} } as any,
})
const pane = (requestId: string) => ({
  component: 'Pane' as const,
  requestId,
  props: {
    title: requestId, isFocused: false, bodyColumns: 60, placement: 'dock' as const,
    scroll: { offset: 0, bodyRows: 30 }, view: {},
  } as any,
})

describe('the step line', () => {
  test('names the step in progress, counted from one', async () => {
    const steps = fromTodos([
      { content: 'Read the plan', status: 'completed', activeForm: 'Reading the plan' },
      { content: 'Build page 2', status: 'in_progress', activeForm: 'Building page 2' },
      { content: 'Build page 3', status: 'pending', activeForm: 'Building page 3' },
    ])
    expect(stepLine(steps)).toBe('Step 2 of 3: Building page 2')
    expect(stepLine([])).toBe(null)
    expect(stepLine(steps.map((s) => ({ ...s, status: 'completed' as const })))).toBe('All 3 steps done')
  })

  test('follows the Task tools one change at a time, and drops a deleted step', async () => {
    let steps: Step[] = [{ id: '1', title: 'Set up', doing: 'Setting up', status: 'pending' as const }]
    steps = applyTaskUpdate(steps, { taskId: '1', status: 'in_progress' })
    expect(stepLine(steps)).toBe('Step 1 of 1: Setting up')
    expect(applyTaskUpdate(steps, { taskId: '1', status: 'deleted' })).toEqual([])
  })

  // The Claude desktop app gives Claude its own task list, and Claude keeps it there instead
  // of TodoWrite: the bar showed only "Working" in the desktop app.
  test('follows the desktop app task list: a whole list, advance, done and start, and wrap up', async () => {
    let steps = applyPlan([], { items: [
      { content: 'Read the code', status: 'in_progress' },
      { content: 'Fix the bug', status: 'pending' },
      { content: 'Run the tests', status: 'pending' },
    ] })
    expect(stepLine(steps)).toBe('Step 1 of 3: Read the code')
    steps = applyPlan(steps, { advance: true })
    expect(stepLine(steps)).toBe('Step 2 of 3: Fix the bug')
    steps = applyPlan(steps, { done: [2], start: 3 })
    expect(stepLine(steps)).toBe('Step 3 of 3: Run the tests')
    expect(stepLine(applyPlan(steps, {}, true))).toBe('All 3 steps done')
    expect(isPlanTool('mcp__ccd_turn__update_plan')).toBe(true)
    expect(isPlanTool('mcp__other__update_plan')).toBe(false)
    expect(actionLabel({ tool: 'mcp__ccd_turn__update_plan', advance: true })).toBe(null)
  })

  test('says a tiny cost plainly, and an unknown one as a dash', async () => {
    expect(money(0.004)).toBe('under $0.01')
    expect(money(1.234)).toBe('$1.23')
    expect(money(null)).toBe('-')
  })
})

describe('the recent actions', () => {
  test('say each action in plain words, and skip the step list itself', async () => {
    expect(actionLabel({ tool: 'Edit', file_path: 'D:\\shop\\src\\checkout.js' })).toBe('Changed checkout.js')
    expect(actionLabel({ tool: 'Write', file_path: '/p/index.html' })).toBe('Wrote index.html')
    expect(actionLabel({ tool: 'Bash', command: 'npm test', description: 'Run the tests' })).toBe('Run the tests')
    expect(actionLabel({ tool: 'Bash', command: 'npm test' })).toBe('Ran a command')
    expect(actionLabel({ tool: 'Skill', skill: 'mellu:build-task' })).toBe('Used the build-task skill')
    expect(actionLabel({ tool: 'mcp__Claude_Browser__navigate' })).toBe('Looked at the page')
    expect(actionLabel({ tool: 'Bash', command: 'node "/p/scripts/shot.mjs" index.html', description: 'Run a script' })).toBe('Took pictures of the page')
    expect(actionLabel({ tool: 'TodoWrite', todos: [] })).toBe(null)
  })

  test('keep the newest eight, and the same line twice in a row once', async () => {
    let recent: string[] = []
    for (const l of ['Read a.js', 'Read a.js', 'Changed a.js', null]) recent = addRecent(recent, l)
    expect(recent).toEqual(['Read a.js', 'Changed a.js'])
    for (let i = 0; i < 10; i++) recent = addRecent(recent, `Wrote ${i}.js`)
    expect(recent.length).toBe(8)
    expect(recent[7]).toBe('Wrote 9.js')
  })
})

describe('the title of a request', () => {
  // A message made only of pasted text showed `<pasted_content id="a226"> PS C:\WINDO...` as
  // its title on the bar and in the progress panel.
  test('pasted text and its markers never become the title', () => {
    const pasted = '<pasted_content id="a226">\nPS C:\\WINDOWS\\system32> wsl --install -d Ubuntu\n</pasted_content id="a226">'
    expect(requestTitle(pasted)).toBe('Pasted text')
    expect(requestTitle(`${pasted}\nwhy does this fail?`)).toBe('why does this fail?')
    expect(requestTitle(`<pasted_content id="b1">\nlong log that was cut`)).toBe('Pasted text')
    expect(requestTitle('[Image #1] Wait, what is this?')).toBe('Wait, what is this?')
    expect(requestTitle('[Image #1]')).toBe('Image')
  })

  test('a plain message is kept, shortened past 70 characters', () => {
    expect(requestTitle('  fix the\n checkout  ')).toBe('fix the checkout')
    expect(requestTitle('x'.repeat(80))).toBe(`${'x'.repeat(70)}...`)
  })

  test('a background report continues the request, with or without space before it', () => {
    expect(continuesRequest(undefined, '<task-notification>done</task-notification>')).toBe(true)
    expect(continuesRequest(undefined, '\n  <task-notification>done</task-notification>')).toBe(true)
    expect(continuesRequest(undefined, 'what is a <task-notification>?')).toBe(false)
  })
})

describe('background work at the end of a turn', () => {
  test('a dev server or a watcher never ends, so it is not waited on', async () => {
    for (const command of ['npm run dev', 'pnpm dev', 'npx vite', 'next dev', 'FOO=1 vite', 'python -m http.server 8000', 'node server.js',
      'npm test -- --watch', 'npx jest --watchAll', 'docker compose up', 'tail -f log.txt']) {
      expect(isDevServer({ type: 'shell', command })).toBe(true)
    }
    for (const command of ['npm test', 'node --test', 'npx vite build', 'node scripts/test.mjs', 'npm test && echo next',
      'yarn dev:build', 'npm run start-db', 'grep -w cart src/cart.js', 'docker compose up -d']) {
      expect(isDevServer({ type: 'shell', command })).toBe(false)
    }
  })

  test('what is waited on is named as Claude described it, and a helper counts too', async () => {
    const waiting = waitingOn([
      { id: 'a', type: 'shell', command: 'npm test', description: 'Run the tests' },
      { id: 'b', type: 'subagent', agent_type: 'Explore', description: '' },
      { id: 'c', type: 'shell', command: 'npm run dev', description: 'Start the dev server' },
    ])
    expect(waiting).toEqual([{ id: 'a', label: 'Run the tests' }, { id: 'b', label: 'Explore' }])
    expect(waitingOn(undefined)).toEqual([])
    // Listed, but its status says it ended.
    expect(waitingOn([{ id: 'd', type: 'shell', command: 'npm test', status: 'completed', description: 'Run the tests' }])).toEqual([])
  })
})

describe('the progress bar', () => {
  const r: Request = { text: 'make a website', startedAt: 0, endedAt: null, steps: [], recent: [], tools: 0, costAtStart: null }
  test('counts the steps done, and says Working before Claude keeps a list', async () => {
    const steps = fromTodos([
      { content: 'Read the plan', status: 'completed' },
      { content: 'Build the page', status: 'in_progress' },
    ])
    const f = flowOf({ ...r, steps, tools: 3 }, { dismissedAt: -1 })!
    expect(label(f)).toBe('1/2 steps')
    expect(side(f)).toBe('50%')
    const bare = flowOf({ ...r, tools: 4 }, { dismissedAt: -1 })!
    expect(label(bare)).toBe('Working')
    expect(side(bare)).toBe('4 actions')
  })

  // Measured in the desktop app at 98 columns: the band has 747 pixels, "Details" starts 8 after
  // the drawing, and the two chips together came to no more than these figures.
  test('leaves room for both buttons, with the helpers counted and without', async () => {
    for (const details of ['Details', 'Details ×6', 'Details ×128']) {
      const used = barWidth(98, details) + 8 + chipWidth(details) + 8 + chipWidth('✕')
      expect(used <= 747).toBe(true)
      expect(used > 720).toBe(true)
    }
    expect(barWidth(98, 'Details ×6') < barWidth(98, 'Details')).toBe(true)
    expect(barWidth(20, 'Details')).toBe(180)
  })

  test('says how long a finished request took, and hides one the user closed', async () => {
    const done = flowOf({ ...r, endedAt: 134_000 }, { dismissedAt: -1 })!
    expect(label(done)).toBe('Done')
    expect(side(done)).toBe('2m 14s')
    expect(flowOf(r, { dismissedAt: 0 })).toBe(null)
    expect(flowOf(null, { dismissedAt: -1 })).toBe(null)
  })
})

describe('the uniforms of the helpers', () => {
  test('a helper dresses for the job its type names', () => {
    expect(costumeOf('Explore')).toBe('explore')
    expect(costumeOf('mellu:mellu-diff-reviewer', 'Review the branch diff')).toBe('reviewer')
    expect(costumeOf('Plan', 'Find the files to change')).toBe('planner')
    expect(costumeOf('impeccable-documenter')).toBe('writer')
    expect(costumeOf('impeccable-asset-producer')).toBe('artist')
  })

  // What people ask for, in the words Claude gives a helper's task. The first job word decides,
  // except that a subject (security, a language, video, speed) says more than any verb.
  const TASKS: Record<string, string[]> = {
    debugger: ['Fix the checkout bug', 'Diagnose the login error', 'Fix the game crash', 'แก้บั๊กหน้าชำระเงิน'],
    scientist: ['Test the checkout page', 'Write tests for the cart', 'Trial run p1', 'Benchmark the two versions', 'ทดสอบหน้าตะกร้า'],
    reviewer: ['Check the checkout page for mistakes', 'Review the branch diff', 'Compare three libraries', 'ตรวจหน้าเว็บ'],
    planner: ['Plan the delivery calendar', 'Design the database schema', 'วางแผนระบบจอง'],
    thinker: ['Ideas: first-day beginner', 'Brainstorm shop names', 'Suggest three features', 'คิดชื่อร้าน'],
    researcher: ['Research design repos', 'Find out what the weather API returns', 'Look up shipping rules', 'Read the plugin docs', 'ค้นหาวิธีรับเงิน'],
    explore: ['Find where discounts are checked', 'Trace the order total', 'Locate the footer file'],
    writer: ['Write the README for the shop', 'Write final report', 'Summarize the meeting', 'Draft release notes', 'เขียนคู่มือ'],
    teacher: ['Explain the login flow', 'Make a tutorial for staff', 'อธิบายโค้ดหน้านี้'],
    artist: ['Make the shop page look better', 'Design a logo', 'Draw the icons', 'ออกแบบหน้าแรก'],
    analyst: ['Analyze last month sales data', 'Measure token costs', 'Calculate the budget', 'วิเคราะห์ยอดขาย'],
    cleaner: ['Refactor the cart', 'Remove unused files', 'Rename the shop everywhere', 'จัดระเบียบไฟล์'],
    courier: ['Deploy the site', 'Publish version 2', 'Migrate the orders table', 'Install the packages', 'เผยแพร่เว็บ'],
    surfer: ['Fetch the pricing page', 'Download the font', 'Scrape the menu'],
    marketer: ['Promote the new cake', 'SEO for the home page', 'Ads for Songkran', 'ทำโฆษณา'],
    gamer: ['Build the second level', 'Add enemies to the cave', 'Make a quiz game', 'ทำเกมจับคู่'],
    guard: ['Check the login for security holes', 'Look for leaked passwords', 'Review the permissions', 'ตรวจความปลอดภัย'],
    translator: ['Translate the menu', 'Review the copy translated to Thai', 'แปลเมนูเป็นอังกฤษ'],
    media: ['Trim the intro video', 'Add captions', 'Research video tools', 'ตัดต่อวิดีโอ'],
    light: ['Make the home page faster', 'Find why the page is slow', 'ทำให้เว็บเร็วขึ้น'],
    coder: ['Look at the checkout code', 'Build the booking form', 'Add a gift option', 'สร้างหน้าจอง'],
    other: ['Workflow plugins', 'Pineapple'],
  }
  test('a general helper dresses for the words of its task, in English and in Thai', () => {
    for (const [costume, tasks] of Object.entries(TASKS)) for (const task of tasks) expect(`${task}: ${costumeOf('general-purpose', task)}`).toBe(`${task}: ${costume}`)
  })

  test('agents people install dress for their names', () => {
    for (const [type, costume] of [['security-auditor', 'guard'], ['test-runner', 'scientist'], ['debugger', 'debugger'], ['data-analyst', 'analyst'],
      ['web-fetch', 'surfer'], ['claude-code-guide', 'teacher'], ['mellu:mellu-thinker', 'thinker'], ['code-simplifier', 'cleaner'], ['performance-optimizer', 'light'],
      ['deployment-engineer', 'courier'], ['backend-developer', 'coder'], ['seo-specialist', 'marketer'], ['game-designer', 'artist'], ['research-analyst', 'analyst']] as const) {
      expect(`${type}: ${costumeOf(type, 'Fix the bug')}`).toBe(`${type}: ${costume}`)
    }
  })

  test('every job has a costume of its own drawn, and no two look the same', () => {
    const drawn = Object.keys(TASKS).map((k) => crab(0, 0, k).replace(/c-[a-z]+/, ''))
    for (const k of Object.keys(TASKS)) expect(Object.hasOwn(COSTUMES, k)).toBe(true)
    expect(new Set(drawn).size).toBe(drawn.length)
  })

  test('a model tier keeps its costume', () => {
    expect(costumeOf('savvy-careful', 'Fix the checkout bug')).toBe('careful')
  })
})

describe('the /clear reminder', () => {
  test('takes Claude Code\'s word for who sent a message, where it gives one', async () => {
    // Claude Code 2.1.333 and later.
    expect(sentByPerson({ kind: 'composer' }, { isByPerson: true })).toBe(true)
    expect(sentByPerson({ kind: 'scheduled-trigger' }, { isByPerson: false })).toBe(false)
    // A person, in a way the old list did not know (the desktop app, say).
    expect(sentByPerson({ kind: 'unclassified' }, { isByPerson: true })).toBe(true)
    // A plugin's button pressed by a person: theirs, but not held.
    expect(sentByPerson({ kind: 'plugin' }, { isByPerson: true })).toBe(false)
    // Older versions: only the prompt box and Remote Control are a person's.
    expect(sentByPerson({ kind: 'composer' }, undefined)).toBe(true)
    expect(sentByPerson({ kind: 'bridge' }, {})).toBe(true)
    expect(sentByPerson({ kind: 'task-notification' }, undefined)).toBe(false)
    expect(sentByPerson({ kind: 'plugin' }, undefined)).toBe(false)
    expect(sentByPerson(undefined, undefined)).toBe(true)
  })

  test('holds a message once a conversation is long, and never a command', async () => {
    // A fresh conversation in a 1M window: its first model request is the floor.
    const fresh = afterStep(freshGuard(true, true), 25_000)
    // 150k is not long in a 1M window: /compact all the time is no help (2026-12-16).
    const mid = afterTurn(afterTurn(fresh, 60_000, 1_000_000), 150_000, 1_000_000)
    expect(mid.floor).toBe(25_000)
    expect(shouldHold(mid, 'add a footer', true)).toBe(false)
    const g = afterTurn(mid, 410_000, 1_000_000)
    expect(shouldHold(g, 'add a footer', true)).toBe(true)
    expect(shouldHold(g, '/clear', true)).toBe(false)
    expect(shouldHold(g, '', true)).toBe(false)
    // A helper's report or a scheduled prompt: nobody could send it again.
    expect(shouldHold(g, 'add a footer', false)).toBe(false)
    expect(shouldHold({ ...g, isInteractive: false }, 'add a footer', true)).toBe(false)
    // Held once in this stretch, however long it grows.
    const held = afterTurn({ ...g, heldAt: g.ctx }, g.ctx! + 20_000)
    expect(shouldHold(held, 'add a footer', true)).toBe(false)
    // Shrunk to half (/compact, say) and long again: a new stretch, held once more.
    const again = afterTurn(afterTurn(held, 40_000), 405_000)
    expect(shouldHold(again, 'add a footer', true)).toBe(true)
  })

  test('the point to clear is 400k, or 70% of a window too small for that', async () => {
    expect(adviceFor(1_000_000)).toBe(400_000)
    expect(adviceFor(200_000)).toBe(140_000)
    expect(adviceFor(null)).toBe(400_000)
    // A 200k window holds at 145k, where a 1M one would not.
    const small = afterTurn(afterStep(freshGuard(true, true), 25_000), 145_000, 200_000)
    expect(shouldHold(small, 'add a footer', true)).toBe(true)
  })

  test('after a reload or a resume the floor is the guess, never the size of the conversation', async () => {
    const reloaded = afterTurn(freshGuard(), 450_000)
    expect(reloaded.floor).toBe(null)
    expect(shouldHold(reloaded, 'add a footer', true)).toBe(true)
    // A smaller request than the guess lowers it; a larger one never raises it.
    expect(afterStep(freshGuard(), 20_000).floor).toBe(20_000)
    expect(afterStep(freshGuard(), 150_000).floor).toBe(30_000)
  })

  test('speaks Thai to a Thai message, and names the plan only when there is one', async () => {
    expect(holdText(120_000, 'docs/STATE.md', 'add a footer')).toMatch(/about 120k tokens.*\/clear first: your plan stays in docs\/STATE\.md.*send your message again/)
    expect(holdText(120_000, null, 'add a footer')).not.toMatch(/plan/)
    expect(holdText(120_000, 'docs/STATE.md', 'เพิ่ม')).toMatch(/\/clear.*docs\/STATE\.md/)
    expect(holdText(120_000, 'docs/STATE.md', 'เพิ่ม')).toMatch(/[฀-๿]/)
  })
})

describe('the control panel state', () => {
  test('reads the level, cheap mode, plain answers and setup from the project files', async () => {
    const s = settingsFrom({
      autoship: JSON.stringify({ enabled: true, through: 'pr' }),
      cheap: '2026-10-06',
      local: JSON.stringify({ outputStyle: 'mellu:plain' }),
      state: '# State\n',
    })
    expect(s).toEqual({ autoship: 'pr', cheap: true, cheapSince: '2026-10-06', plain: true, setUp: true, git: true })
    const fresh = settingsFrom({ autoship: JSON.stringify({ enabled: false, through: 'merge' }), cheap: null, local: null, state: '<!-- easyclaude:not-kicked-off -->' })
    expect(fresh).toEqual({ autoship: 'off', cheap: false, cheapSince: null, plain: false, setUp: false, git: true })
    // A level the command does not know arms nothing, so the panel must not show it as set.
    expect(settingsFrom({ autoship: JSON.stringify({ enabled: true, through: 'everything' }), cheap: null, local: null, state: null }).autoship).toBe('off')
  })
})

describe('the panels, drawn', () => {
  test('the bar above the prompt shows the request and its steps after Claude updates its list', async ($, on) => {
    project(on, {})
    on('prompt.submit', async (_$, e: any) => ({ text: e.text }) as any)
    on('tool.call', async () => ({ result: {} }) as any)
    await $.prompt.submit({ text: 'make a website for my bakery' } as any)
    await $.tool.call({
      tool: 'TodoWrite',
      todos: [
        { content: 'Read the plan', status: 'completed', activeForm: 'Reading the plan' },
        { content: 'Build the home page', status: 'in_progress', activeForm: 'Building the home page' },
      ],
    } as any)
    for (const surface of SURFACES) {
      const ui = await $.ui.mount({ plugin: 'mellu', surface, ...band() })
      // The desktop draws the bar as one picture; the terminal as text.
      if (surface === 'terminal') {
        expect(await ui.find({ type: 'Text', text: /make a website for my bakery/ })).toBeDefined()
        expect(await ui.find({ type: 'Text', text: '1/2 steps' })).toBeDefined()
      }
      expect(await ui.find({ key: 'mellu-dismiss' })).toBeDefined()
      await ui.unmount()
    }
  })

  test("the bar never wraps Claude Code's own placeholder, which the desktop would drop with it", async ($, on) => {
    project(on, {}, { engineBand: true })
    on('prompt.submit', async (_$, e: any) => ({ text: e.text }) as any)
    on('tool.call', async () => ({ result: {} }) as any)
    await $.prompt.submit({ text: 'fix the footer' } as any)
    await $.tool.call({ tool: 'Read', file_path: '/p/index.html' } as any)
    for (const surface of SURFACES) {
      const ui = await $.ui.mount({ plugin: 'mellu', surface, ...band() })
      expect(await ui.find({ key: 'mellu-dismiss' })).toBeDefined()
      expect(await ui.findAll({ type: 'engine' } as any)).toEqual([])
      await ui.unmount()
    }
  })

  test('closing the bar hides it until the next request', async ($, on) => {
    const clock = project(on, {})
    on('prompt.submit', async (_$, e: any) => ({ text: e.text }) as any)
    on('tool.call', async () => ({ result: {} }) as any)
    await $.prompt.submit({ text: 'fix the footer' } as any)
    const ui = await $.ui.mount({ plugin: 'mellu', surface: 'terminal', ...band() })
    await ui.press({ key: 'mellu-dismiss' })
    await ui.unmount()
    const closed = await $.ui.mount({ plugin: 'mellu', surface: 'terminal', ...band() })
    expect(await closed.find({ type: 'Text', text: /fix the footer/ })).toBeUndefined()
    await closed.unmount()
    await clock.advance(60_000)
    await $.prompt.submit({ text: 'and the header' } as any)
    // A tool call waits for the request's record, which is written in the background.
    await $.tool.call({ tool: 'Read', file_path: '/p/index.html' } as any)
    const again = await $.ui.mount({ plugin: 'mellu', surface: 'terminal', ...band() })
    expect(await again.find({ type: 'Text', text: /and the header/ })).toBeDefined()
    await again.unmount()
  })

  test('a helper Claude starts shows in the helpers panel, and is marked done when its turn ends', async ($, on) => {
    project(on, {})
    on('agent.spawn', async () => ({ agentId: 'a1', model: 'claude-sonnet-5-5' }) as any)
    on('turn.complete', async () => ({ text: '' }) as any)
    await $.agent.spawn({ prompt: 'look', description: 'Find the checkout code', subagentType: 'Explore' } as any)
    const running = await $.ui.mount({ plugin: 'mellu', surface: 'terminal', ...pane('mellu-helpers') })
    expect(await running.find({ type: 'Text', text: /Find the checkout code/ })).toBeDefined()
    expect(await running.find({ type: 'Text', text: '●' })).toBeDefined()
    await running.unmount()
    await $.turn.complete({ agentId: 'a1', reason: 'answer', answer: '', durationMs: 1000, isAborted: false, turnId: 't1' } as any)
    const done = await $.ui.mount({ plugin: 'mellu', surface: 'terminal', ...pane('mellu-helpers') })
    expect(await done.find({ type: 'Text', text: '✓' })).toBeDefined()
    await done.unmount()
  })

  test('the bar counts the steps of the desktop app task list', async ($, on) => {
    project(on, {})
    on('prompt.submit', async (_$, e: any) => ({ text: e.text }) as any)
    on('tool.call', async () => ({ result: {} }) as any)
    await $.prompt.submit({ text: 'tidy the menu' } as any)
    await $.tool.call({ tool: 'mcp__ccd_turn__update_plan', items: [
      { content: 'Read the menu', status: 'in_progress' }, { content: 'Tidy it', status: 'pending' },
    ] } as any)
    await $.tool.call({ tool: 'mcp__ccd_turn__update_plan', advance: true } as any)
    await $.tool.call({ tool: 'Edit', file_path: '/p/menu.html' } as any)
    const ui = await $.ui.mount({ plugin: 'mellu', surface: 'terminal', ...band() })
    expect(await ui.find({ type: 'Text', text: '1/2 steps' })).toBeDefined()
    await ui.unmount()
    // The progress panel keeps listing what Claude did: the user asked for it back.
    const panel = await $.ui.mount({ plugin: 'mellu', surface: 'terminal', ...pane('mellu-helpers') })
    expect(await panel.find({ type: 'Text', text: /Changed menu.html/ })).toBeDefined()
    expect(await panel.find({ type: 'Text', text: /^Steps ·/ })).toBeUndefined()
    await panel.unmount()
  })

  test('the bar always has a Details button, and the progress panel lists the steps', async ($, on) => {
    project(on, {})
    on('prompt.submit', async (_$, e: any) => ({ text: e.text }) as any)
    on('tool.call', async () => ({ result: {} }) as any)
    await $.prompt.submit({ text: 'add a contact form' } as any)
    await $.tool.call({
      tool: 'TodoWrite',
      todos: [
        { content: 'Write the form', status: 'completed', activeForm: 'Writing the form' },
        { content: 'Send the email', status: 'in_progress', activeForm: 'Sending the email' },
        { content: 'Test it', status: 'pending', activeForm: 'Testing it' },
      ],
    } as any)
    for (const surface of SURFACES) {
      const bar = await $.ui.mount({ plugin: 'mellu', surface, ...band() })
      expect(await bar.find({ key: 'mellu-helpers' })).toBeDefined()
      await bar.unmount()
    }
    const ui = await $.ui.mount({ plugin: 'mellu', surface: 'terminal', ...pane('mellu-helpers') })
    expect(await ui.find({ type: 'Text', text: /add a contact form/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: 'Steps · 1/3' })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /Sending the email/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /Test it/ })).toBeDefined()
    await ui.unmount()
  })

  test('with no step list, the progress panel lists the latest actions', async ($, on) => {
    project(on, {})
    on('prompt.submit', async (_$, e: any) => ({ text: e.text }) as any)
    on('tool.call', async () => ({ result: {} }) as any)
    await $.prompt.submit({ text: 'fix the typo' } as any)
    await $.tool.call({ tool: 'Read', file_path: '/p/about.html' } as any)
    await $.tool.call({ tool: 'Edit', file_path: '/p/about.html' } as any)
    const ui = await $.ui.mount({ plugin: 'mellu', surface: 'terminal', ...pane('mellu-helpers') })
    expect(await ui.find({ type: 'Text', text: 'Latest actions' })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /Changed about.html/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /Read about.html/ })).toBeDefined()
    await ui.unmount()
  })

  test('a background task report carries on the request, and does not become its title', async ($, on) => {
    project(on, {})
    on('prompt.submit', async (_$, e: any) => ({ text: e.text }) as any)
    on('tool.call', async () => ({ result: {} }) as any)
    await $.prompt.submit({ text: 'run the tests' } as any)
    await $.tool.call({ tool: 'Read', file_path: '/p/a.js' } as any)
    await $.prompt.submit({ text: '<task-notification> <task-id>b1</task-id> done</task-notification>' } as any)
    await $.tool.call({ tool: 'Read', file_path: '/p/b.js' } as any)
    const ui = await $.ui.mount({ plugin: 'mellu', surface: 'terminal', ...band() })
    expect(await ui.find({ type: 'Text', text: /run the tests/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /task-notification/ })).toBeUndefined()
    await ui.unmount()
  })

  // A beginner saw "Done", looked, found nothing, and said "it doesn't work", while a test
  // run or a helper Claude started in the background was still going. The turn had ended;
  // the work had not.
  test('a turn that ends with background work running says Waiting, not Done, until the work ends', async ($, on) => {
    project(on, {})
    on('prompt.submit', async (_$, e: any) => ({ text: e.text }) as any)
    on('tool.call', async () => ({ result: {} }) as any)
    on('turn.complete', async () => ({ text: '' }) as any)
    on('classic.Stop', async () => ({}) as any)
    await $.prompt.submit({ text: 'add a contact form' } as any)
    await $.tool.call({ tool: 'Bash', command: 'npm test', run_in_background: true } as any)
    await $.turn.complete({ reason: 'answer', answer: 'Running the tests.', durationMs: 1000, isAborted: false, turnId: 't1' } as any)
    await $.classic.Stop({
      stop_hook_active: false,
      background_tasks: [{ id: 'b1', type: 'shell', status: 'running', description: 'Run the tests', command: 'npm test' }],
    } as any)
    for (const surface of SURFACES) {
      const ui = await $.ui.mount({ plugin: 'mellu', surface, ...band() })
      if (surface === 'terminal') {
        expect(await ui.find({ type: 'Text', text: 'Done' })).toBeUndefined()
        expect(await ui.find({ type: 'Text', text: 'Waiting' })).toBeDefined()
      }
      await ui.unmount()
    }
    const panel = await $.ui.mount({ plugin: 'mellu', surface: 'terminal', ...pane('mellu-helpers') })
    expect(await panel.find({ type: 'Text', text: /Run the tests/ })).toBeDefined()
    await panel.unmount()

    // The report arrives, Claude carries on, and this time nothing is left running.
    await $.prompt.submit({ text: '<task-notification><task-id>b1</task-id><status>completed</status></task-notification>' } as any)
    await $.turn.complete({ reason: 'answer', answer: 'All tests pass.', durationMs: 1000, isAborted: false, turnId: 't2' } as any)
    await $.classic.Stop({ stop_hook_active: false, background_tasks: [] } as any)
    const done = await $.ui.mount({ plugin: 'mellu', surface: 'terminal', ...band() })
    expect(await done.find({ type: 'Text', text: 'Done' })).toBeDefined()
    await done.unmount()
  })

  test('an interrupted turn does not stay on Waiting', async ($, on) => {
    project(on, {})
    on('prompt.submit', async (_$, e: any) => ({ text: e.text }) as any)
    on('turn.complete', async () => ({ text: '' }) as any)
    on('classic.Stop', async () => ({}) as any)
    await $.prompt.submit({ text: 'run the tests' } as any)
    await $.turn.complete({ reason: 'answer', answer: 'Running them.', durationMs: 1000, isAborted: false, turnId: 't1' } as any)
    await $.classic.Stop({
      stop_hook_active: false,
      background_tasks: [{ id: 'b1', type: 'shell', status: 'running', description: 'Run the tests', command: 'npm test' }],
    } as any)
    // The report wakes Claude, and the person interrupts before the turn's Stop.
    await $.prompt.submit({ text: '<task-notification><task-id>b1</task-id><status>completed</status></task-notification>' } as any)
    await $.turn.complete({ reason: 'aborted', answer: '', durationMs: 500, isAborted: true, turnId: 't2' } as any)
    const ui = await $.ui.mount({ plugin: 'mellu', surface: 'terminal', ...band() })
    expect(await ui.find({ type: 'Text', text: 'Waiting' })).toBeUndefined()
    await ui.unmount()
  })

  // No classic.* or session.compact hook runs here: on a Team or Enterprise account Claude Code
  // passes over ours, and a conversation just cleared was held for the size of the old one.
  test('a long conversation is held once, and one just cleared or compacted is not', async ($, on) => {
    project(on, {})
    on('prompt.submit', async (_$, e: any) => ({ text: e.text }) as any)
    on('turn.complete', async () => ({ text: '' }) as any)
    const longTurn = async () => {
      contextTokens = 190_000
      await $.prompt.submit({ text: 'add a footer' } as any)
      await $.turn.complete({ reason: 'answer', answer: 'Done.', durationMs: 1000, isAborted: false, turnId: 't1' } as any)
      // The size is read in the background as a turn ends.
      await (await $.ui.mount({ plugin: 'mellu', surface: 'terminal', ...band() })).unmount()
    }
    await longTurn()
    contextTokens = undefined as any
    expect(((await $.prompt.submit({ text: 'a new task' } as any)) as any).drop).toBeUndefined()
    await longTurn()
    expect(((await $.prompt.submit({ text: 'a new task' } as any)) as any).drop).toMatch(/send your message again/)
    expect(((await $.prompt.submit({ text: 'a new task' } as any)) as any).drop).toBeUndefined()
  })

  test('a dev server left running does not keep the bar waiting', async ($, on) => {
    project(on, {})
    on('prompt.submit', async (_$, e: any) => ({ text: e.text }) as any)
    on('turn.complete', async () => ({ text: '' }) as any)
    on('classic.Stop', async () => ({}) as any)
    await $.prompt.submit({ text: 'show me the site' } as any)
    await $.turn.complete({ reason: 'answer', answer: 'It runs at localhost:5173.', durationMs: 1000, isAborted: false, turnId: 't1' } as any)
    await $.classic.Stop({
      stop_hook_active: false,
      background_tasks: [{ id: 'b2', type: 'shell', status: 'running', description: 'Start the dev server', command: 'npm run dev' }],
    } as any)
    const ui = await $.ui.mount({ plugin: 'mellu', surface: 'terminal', ...band() })
    expect(await ui.find({ type: 'Text', text: 'Done' })).toBeDefined()
    await ui.unmount()
  })

  test('a control panel button runs the command it names', async ($, on) => {
    const clock = project(on, { 'docs/STATE.md': '# State\n', '.claude/autoship.json': JSON.stringify({ enabled: true, through: 'commit' }) })
    const ran: string[] = []
    on('command.run', async (_$, e) => {
      ran.push(`${e.command} ${e.args}`.trim())
      return { text: '' }
    })
    for (const surface of SURFACES) {
      const ui = await $.ui.mount({ plugin: 'mellu', surface, ...pane('mellu-controls') })
      await ui.select({ key: 'autoship', value: 'pr' })
      await ui.press({ key: 'skills' })
      await ui.unmount()
      // A second press of a button within a few seconds is taken as a double click.
      await clock.advance(10_000)
    }
    expect(ran).toEqual(['mellu:autoship pr', 'mellu:skills', 'mellu:autoship pr', 'mellu:skills'])
  })

  test('the control panel says what each control does, hides the lines on request, and offers setup only before it', async ($, on) => {
    project(on, { '.claude/autoship.json': JSON.stringify({ enabled: true, through: 'push' }) })
    // Every surface says it: as a card on the terminal and the desktop app, and as a line
    // under a plain button where a card would show its label alone or the engine is older.
    for (const [surface, cards] of [['terminal', true], ['desktop', true], ['terminal', false], ['vscode', true]] as const) {
      assumeCards(cards)
      const ui = await $.ui.mount({ plugin: 'mellu', surface, ...pane('mellu-controls') })
      const ship = await ui.find({ key: 'ship' })
      expect(ship).toBeDefined()
      expect(await ui.find({ key: 'autoship' })).toBeDefined()
      expect(await ui.find({ type: 'Text', text: /^When a task is done/ })).toBeDefined()
      // The level picked says what it does, and in fine print what it needs: at push, a
      // ship pushes too.
      expect(await ui.find({ type: 'Text', text: /commits it and uploads the branch/ })).toBeDefined()
      expect(await ui.find({ type: 'Text', text: 'Runs the checks, commits the work, then pushes it' })).toBeDefined()
      expect(await ui.find({ type: 'Text', text: /Needs a remote/ })).toBeDefined()
      expect(await ui.find({ type: 'Text', text: /Installs only the ones you pick/ })).toBeDefined()
      expect(await ui.find({ key: 'setup' })).toBeDefined()
      expect(await ui.find({ key: 'create-repo' })).toBeUndefined()
      await ui.unmount()
    }
    assumeCards(null)
    const full = await $.ui.mount({ plugin: 'mellu', surface: 'terminal', ...pane('mellu-controls') })
    await full.press({ key: 'descriptions' })
    await full.unmount()
    // Hidden: the buttons and settings stay, the lines go.
    const short = await $.ui.mount({ plugin: 'mellu', surface: 'terminal', ...pane('mellu-controls') })
    expect(await short.find({ key: 'ship' })).toBeDefined()
    expect(await short.find({ key: 'autoship' })).toBeDefined()
    expect(await short.find({ type: 'Text', text: /commits it and uploads the branch/ })).toBeUndefined()
    expect(await short.find({ type: 'Text', text: /Needs a remote/ })).toBeUndefined()
    expect(await short.find({ type: 'Text', text: /Installs only the ones you pick/ })).toBeUndefined()
    await short.unmount()
  })

  // A user pressed a button, saw nothing happen, and pressed it again: the panel must answer
  // at once, and a second press must not send the request twice.
  test('a pressed button says so at once, and a second press sends nothing more', async ($, on) => {
    project(on, { 'docs/STATE.md': '# State\n' })
    const sent: string[] = []
    on('prompt.submit', async (_$, e: any) => { sent.push(e.text); return { text: e.text } as any })
    const ui = await $.ui.mount({ plugin: 'mellu', surface: 'terminal', ...pane('mellu-controls') })
    expect(await ui.find({ key: 'continue' })).toBeDefined()
    await ui.press({ key: 'continue' })
    await ui.press({ key: 'continue' })
    expect(sent).toEqual(['keep going'])
    expect(await ui.find({ type: 'Text', text: /Sent: Next task/ })).toBeDefined()
    await ui.unmount()
  })

  test('a button pressed while Claude works says the request waits its turn', async ($, on) => {
    project(on, { 'docs/STATE.md': '# State\n' })
    on('prompt.submit', async (_$, e: any) => ({ text: e.text }) as any)
    on('tool.call', async () => ({ result: {} }) as any)
    await $.prompt.submit({ text: 'make the logo bigger' } as any)
    await $.tool.call({ tool: 'Read', file_path: '/p/index.html' } as any)
    const ui = await $.ui.mount({ plugin: 'mellu', surface: 'terminal', ...pane('mellu-controls') })
    await ui.press({ key: 'ship' })
    expect(await ui.find({ type: 'Text', text: /starts when Claude finishes/ })).toBeDefined()
    await ui.unmount()
  })

  test('the conversation row shows how full it is, compacts at once, and clears only after a yes', async ($, on) => {
    const clock = project(on, { 'docs/STATE.md': '# State\n' })
    const ran: string[] = []
    on('command.run', async (_$, e) => { ran.push(e.command); return { text: '' } })
    // The panel reads the session's figures as it draws: 50k of 200k here.
    // And it splits them as /context does.
    breakdown = { rawMaxTokens: 200_000, categories: [
      { name: 'System prompt', tokens: 6_000, color: 'promptBorder', isDeferred: false, kind: 'used' },
      { name: 'Messages', tokens: 39_000, color: 'permission', isDeferred: false, kind: 'used' },
      { name: 'System tools', tokens: 6_000, color: 'inactive', isDeferred: false, kind: 'used' },
      { name: 'MCP tools', tokens: 9_000, color: 'success', isDeferred: true, kind: 'deferred' },
      { name: 'Free space', tokens: 150_000, color: 'subtle', isDeferred: false, kind: 'free' },
    ] }
    for (const surface of SURFACES) {
      const ui = await $.ui.mount({ plugin: 'mellu', surface, ...pane('mellu-controls') })
      expect(await ui.find({ type: 'Text', text: /25% full/ })).toBeDefined()
      expect(await ui.find({ type: 'Text', text: /Messages 20%/ })).toBeDefined()
      expect(await ui.find({ type: 'Text', text: /System tools 3%/ })).toBeDefined()
      // Loaded on demand, outside the window: /context leaves it out of the grid too.
      expect(await ui.find({ type: 'Text', text: /MCP tools/ })).toBeUndefined()
      await ui.press({ key: 'compact' })
      const before = ran.length
      await ui.press({ key: 'clear' })
      expect(ran.length).toBe(before)
      expect(await ui.find({ type: 'Text', text: /Start a fresh conversation\?/ })).toBeDefined()
      await ui.press({ key: 'clear-no' })
      expect(await ui.find({ type: 'Text', text: /Start a fresh conversation\?/ })).toBeUndefined()
      await ui.press({ key: 'clear' })
      await ui.press({ key: 'clear-yes' })
      await ui.unmount()
      await clock.advance(10_000)
    }
    expect(ran).toEqual(['compact', 'clear', 'compact', 'clear'])
    // The largest part comes first, in the bar and in the list under it.
    expect(contextParts(breakdown).map((p) => p.name)).toEqual(['Messages', 'System prompt', 'System tools'])
    expect(contextBar(25, 8)).toBe('██░░░░░░')
    expect(contextBar(null, 4)).toBe('░░░░')
  })

  test('the red line marks where the /clear reminder starts', async ($, on) => {
    project(on, { 'docs/STATE.md': '# State\n' })
    breakdown = { rawMaxTokens: 200_000, categories: [
      { name: 'Messages', tokens: 40_000, color: 'permission', isDeferred: false, kind: 'used' },
      { name: 'Free space', tokens: 160_000, color: 'subtle', isDeferred: false, kind: 'free' },
    ] }
    // 70% of a 200k window, too small for 400k: drawn over the bar, on every surface.
    for (const surface of SURFACES) {
      const ui = await $.ui.mount({ plugin: 'mellu', surface, ...pane('mellu-controls') })
      expect(await ui.find({ key: 'bar-mark' })).toBeDefined()
      expect(await ui.find({ type: 'Text', text: /\/compact or \/clear past 140k/ })).toBeDefined()
      await ui.unmount()
    }
  })

  // Someone who kept Claude Code's own setting compacts near 400k of a 1M window; a line at
  // 400k came after that and never showed (2026-12-16).
  test('the red line sits at 70% of a smaller auto-compact window', async ($, on) => {
    expect(adviceFor(compactWindowOf({ isAutoCompactEnabled: true, rawMaxTokens: 400_000 }, 1_000_000) ?? 1_000_000)).toBe(280_000)
    expect(compactWindowOf({ isAutoCompactEnabled: true, rawMaxTokens: 1_000_000 }, 1_000_000)).toBeNull()
    expect(compactWindowOf({ isAutoCompactEnabled: false, rawMaxTokens: 400_000 }, 1_000_000)).toBeNull()
    expect(compactWindowOf(undefined, 1_000_000)).toBeNull()
    project(on, { 'docs/STATE.md': '# State\n' })
    breakdown = { rawMaxTokens: 100_000, isAutoCompactEnabled: true, categories: [
      { name: 'Messages', tokens: 40_000, color: 'permission', isDeferred: false, kind: 'used' },
      { name: 'Free space', tokens: 60_000, color: 'subtle', isDeferred: false, kind: 'free' },
    ] }
    const ui = await $.ui.mount({ plugin: 'mellu', surface: 'terminal', ...pane('mellu-controls') })
    expect(await ui.find({ type: 'Text', text: /\/compact or \/clear past 70k · Claude Code compacts by itself near 100k/ })).toBeDefined()
    await ui.unmount()
  })

  test('the skills list is one row until opened, then names each skill and what it does', async ($, on) => {
    project(on, { 'docs/STATE.md': '# State\n' })
    const ui = await $.ui.mount({ plugin: 'mellu', surface: 'terminal', ...pane('mellu-controls') })
    expect(await ui.find({ type: 'Text', text: 'Phenomenal' })).toBeUndefined()
    await ui.press({ key: 'skills-list' })
    await ui.unmount()
    const open = await $.ui.mount({ plugin: 'mellu', surface: 'terminal', ...pane('mellu-controls') })
    for (const k of AVAILABLE_SKILLS.filter((k) => !k.companion)) {
      expect(await open.find({ key: `skill-${k.name}` })).toBeDefined()
    }
    expect(await open.find({ type: 'Text', text: /award-winning/ })).toBeDefined()
    expect(await open.find({ type: 'Text', text: /Use the humanizer skill/ })).toBeDefined()
    // Not installed here, so not offered.
    expect(await open.find({ key: 'skill-impeccable' })).toBeUndefined()
    await open.unmount()
  })

  // Cheap mode stays on in every session until /mellu:full, but the panel said "for this
  // session": a user who forgot it was on got told to /clear in every session (2026-12-16).
  test('cheap mode says it stays on until turned off, and since when', async ($, on) => {
    project(on, { 'docs/STATE.md': '# State\n', '.claude/cheap-session': '2026-12-16\n' })
    const ui = await $.ui.mount({ plugin: 'mellu', surface: 'terminal', ...pane('mellu-controls') })
    expect(await ui.find({ type: 'Text', text: /until you turn it off/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /On since 2026-12-16/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /for this session/ })).toBeUndefined()
    await ui.unmount()
  })

  test('with no git, the level is a Create repo button that asks Claude to start one', async ($, on) => {
    project(on, { 'docs/STATE.md': '# State\n' }, { git: false })
    const sent: string[] = []
    on('prompt.submit', async (_$, e: any) => { sent.push(e.text); return { text: e.text } as any })
    for (const surface of SURFACES) {
      const ui = await $.ui.mount({ plugin: 'mellu', surface, ...pane('mellu-controls') })
      expect(await ui.find({ key: 'autoship' })).toBeUndefined()
      expect(await ui.find({ type: 'Text', text: /No git repository yet/ })).toBeDefined()
      await ui.press({ key: 'create-repo' })
      await ui.unmount()
    }
    // Pressed once on each surface within a minute: one request, not two turns.
    expect(sent.length).toBe(1)
    expect(sent[0]).toMatch(/git init/)
  })
})
