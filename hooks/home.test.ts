// Run with `claude plugin test .` from the plugin root, like panels.test.tsx.
import { describe, expect, test } from 'claude-code/testing'

import { headFor, headline, iconSvg, planFrom } from './home'

const request = (over: object) => ({ text: 'Add a gift option', startedAt: 0, endedAt: null, tools: 0, recent: [], steps: [], costAtStart: null, ...over }) as any

describe('what the panel opens with', () => {
  test('the plan gives the first open task, and "nothing" is not a task', () => {
    const md = '# State\n<!-- a note: ## Next -->\n## Now\n(nothing in progress)\n\n## Next\n- [x] Order form\n- [ ] **Send** an email\n- [ ] Footer\n\n## Blocked\nnone\n'
    expect(planFrom(md)).toEqual({ now: null, next: 'Send an email', blocked: null })
    expect(planFrom('## Now\n- [x] Done thing\n- [ ] Menu page\n## Blocked\n- waiting for photos')).toEqual({ now: 'Menu page', next: null, blocked: 'waiting for photos' })
    // Everything in Now is ticked: nothing is under way.
    expect(planFrom('## Now\n- [x] Done thing\n')!.now).toBe(null)
    expect(planFrom('## Now\nงานหน้าเมนู\n')!.now).toBe('งานหน้าเมนู')
  })

  test('no plan, or the empty one a template ships, is no plan', () => {
    expect(planFrom(null)).toBe(null)
    expect(planFrom('<!-- easyclaude:not-kicked-off -->\n## Next\n- [ ] x')).toBe(null)
  })

  test('a headline is the first sentence, without file names, in whole words', () => {
    expect(headline('Send an email - src/mail.ts, template in /emails')).toBe('Send an email')
    expect(headline('Add e-mail sign-in. Then test it on a phone.')).toBe('Add e-mail sign-in.')
    const long = headline('Build the page where a customer can change the delivery date of an order they have already paid for')
    expect(long.length <= 80 && /…$/.test(long) && !/\s…$/.test(long)).toBe(true)
  })

  test('it shows one thing: the work going on, then the plan, then a question', () => {
    const plan = { now: null, next: 'Footer', blocked: null }
    expect(headFor(plan, request({}), 'Reading the plan')).toEqual({ eyebrow: 'Working on it', title: 'Add a gift option', note: 'Reading the plan', action: 'progress' })
    expect(headFor(plan, request({ endedAt: 1, waiting: [{ id: 'a', label: 'Run the tests' }] }), null).note).toBe('Waiting for: Run the tests')
    expect(headFor(plan, request({ endedAt: 1 }), null)).toEqual({ eyebrow: 'Next up', title: 'Footer', note: 'Just finished: Add a gift option', action: 'continue' })
    // Work that started by itself is not something they asked for.
    expect(headFor(plan, request({ text: 'Background work', endedAt: 1 }), null).note).toBe(null)
    expect(headFor({ ...plan, blocked: 'no photos yet' }, null, null).note).toBe('In the way: no photos yet')
    expect(headFor({ now: null, next: null, blocked: null }, null, null).action).toBe('ideas')
    expect(headFor(null, null, null)).toEqual({ eyebrow: null, title: 'What would you like to make?', note: 'Type it below, in your own words.', action: null })
  })

  test('each button has a drawing, for a light and a dark app', () => {
    for (const name of ['ship', 'undo', 'compact', 'clear', 'fresh', 'features', 'helpers', 'filetree', 'skills', 'connect']) expect(iconSvg(name)).toMatch(/prefers-color-scheme: dark.*<(path|rect) /)
  })
})
