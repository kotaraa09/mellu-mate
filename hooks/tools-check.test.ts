// Run with `claude plugin test .` from the plugin root, like panels.test.tsx.
import { describe, expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

// A computer with some programs installed. A missing one cannot start, so the engine rejects.
let told: string[] = []
const computer = (on: On, installed: string[], said: any[] = [], os = 'Windows_NT') => {
  told = []
  mock.clock(on, { now: 1_000_000 })
  on('session.messages', async () => ({ value: said }) as any)
  on('session.start', async () => ({ cwd: '/p' }) as any)
  on('command.register', async (_$, e: any) => ({ value: { command: e.name } }) as any)
  on('ui.open', async () => ({ value: {} }) as any)
  on('prompt.submit', async (_$, e: any) => { told.push((e.context ?? []).join('\n')); return { text: e.text } as any })
  on('env.get', async (_$, e: any) => ({ value: e.name === 'OS' ? os : undefined }) as any)
  on('process.run', async (_$, e: any) => {
    const name = String(e.argv[0])
    if (!installed.includes(name)) throw new Error(`${name}: not found`)
    return { value: { exitCode: 0, stdout: `${name} 1.0\n`, stderr: '' } } as any
  })
  on('session.usage',async () => ({ value: { startedAt: 0, rateLimits: [], context: { tokens: 0, window: 200_000, percent: 0 }, cost: { usd: 0 } } }) as any)
}

// A session opens, and two messages are sent: what Claude is told beside each.
const start = async ($: any) => {
  await $.session.start({ cwd: '/p', surface: 'terminal', isInteractive: true } as any)
  await $.prompt.submit({ text: 'hello' } as any)
  await $.prompt.submit({ text: 'and then' } as any)
  return told
}

describe('the tools check', () => {
  test('with no Node.js, Claude is told to offer the install, with the command for Windows', async ($, on) => {
    computer(on, ['git'])
    const [text, next] = await start($)
    expect(next).toBe('')
    expect(text).toMatch(/Node\.js is not installed/)
    expect(text).toMatch(/winget install --id OpenJS\.NodeJS\.LTS -e/)
    expect(text).toMatch(/only after the user says yes/)
    expect(text).not.toMatch(/Git is not installed/)
  })

  test('with neither, both are offered in one note', async ($, on) => {
    computer(on, [])
    const [text] = await start($)
    expect(text).toMatch(/Node\.js is not installed/)
    expect(text).toMatch(/winget install --id Git\.Git -e/)
  })

  test('with Node.js installed, nothing is added: the session opener checks git itself', async ($, on) => {
    computer(on, ['node'])
    expect(await start($)).toEqual(['', ''])
  })

  test('a resumed session is not checked again', async ($, on) => {
    computer(on, [], [{ role: 'user', text: 'hi', toolUses: [] }])
    expect(await start($)).toEqual(['', ''])
  })
})
