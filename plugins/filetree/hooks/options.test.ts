// Run with `claude plugin test plugins/filetree`. Added by Mellu.mate; see PROVENANCE.md.
import { describe, expect, test } from 'claude-code/testing'

import { readOptions } from './options'
import { settings } from './state'

// Follow work moves the session to another repo with /cd, and Follow Claude opens folders on
// each edit. Mellu.mate keeps both off unless the user turns them on.
describe('settings Mellu.mate turns off', () => {
  test('Follow Claude and Follow work are off when nothing is set', () => {
    readOptions({})
    expect(settings.followClaude).toBe(false)
    expect(settings.followWork).toBe(false)
  })

  test('they turn on only when set to on', () => {
    readOptions({ follow: 'on', work: 'on' })
    expect(settings.followClaude).toBe(true)
    expect(settings.followWork).toBe(true)
    readOptions({ follow: 'off', work: 'off' })
    expect(settings.followClaude).toBe(false)
    expect(settings.followWork).toBe(false)
  })
})
