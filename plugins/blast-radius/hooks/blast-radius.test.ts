// Run with `claude plugin test plugins/blast-radius`. These cover what Mellu.mate changed
// (PROVENANCE.md): PowerShell commands, measuring through $.fs on a Windows path, and no
// hold when nobody is at the screen. `claude plugin test .` at the repository root runs this
// file too, with Mellu.mate as the plugin under test; there the hold test steps aside.
import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

// A Windows project: C:/p holds dist/ with two files and a folder of one.
// Set when Mellu.mate registers its commands: then it is the plugin under test, not this one.
let isMellus = false
const windows = (on: On, ran: string[], kept?: (e: any) => unknown) => {
  const dirs: Record<string, { name: string; kind: 'file' | 'dir'; size: number }[]> = {
    'C:/p/dist': [{ name: 'app.js', kind: 'file', size: 2048 }, { name: 'img', kind: 'dir', size: 0 }, { name: 'index.html', kind: 'file', size: 1024 }],
    'C:/p/dist/img': [{ name: 'logo.png', kind: 'file', size: 4096 }],
    'C:/p/one': [{ name: 'a.txt', kind: 'file', size: 10 }],
    'C:/p/data': [{ name: 'dev.db', kind: 'file', size: 10 }],
    'C:/p/my folder': [{ name: 'a.txt', kind: 'file', size: 10 }, { name: 'b.txt', kind: 'file', size: 10 }],
  }
  const singles = ['C:/p/notes.txt', 'C:/p/more.txt', 'C:/p/.env', 'C:/p/dev.db']
  mock.clock(on, { now: 1_000_000 })
  const norm = (p: string) => p.replace(/\\/g, '/')
  isMellus = false
  on('command.register', async (_$, e: any) => { isMellus = true; return { value: { command: e.name } } as any })
  on('session.start', async (_$, e: any) => ({ cwd: e.cwd }) as any)
  on('session.cwd', async () => ({ value: 'C:/p' }) as any)
  on('session.root', async () => ({ value: 'C:/p' }) as any)
  on('env.get', async (_$, e: any) => ({ value: e.name === 'OS' ? 'Windows_NT' : e.name === 'USERPROFILE' ? 'C:/Users/me' : undefined }) as any)
  on('fs.stat', async (_$, e: any) => {
    const p = norm(e.path)
    if (p in dirs) return { value: { kind: 'dir', size: 0, mtimeMs: 0, isLink: false, realPath: p } } as any
    if (singles.includes(p)) return { value: { kind: 'file', size: 10, mtimeMs: 0, isLink: false, realPath: p } } as any
    throw new Error(`not found: ${p}`)
  })
  on('fs.list', async (_$, e: any) => ({ value: (dirs[norm(e.path)] ?? []).map((d) => ({ ...d, mtimeMs: 0, isLink: false })) }) as any)
  on('process.run', async (_$, e: any) => {
    ran.push(e.argv.join(' '))
    if (kept && /kept\.mjs$/.test(String(e.argv[1]))) return { value: { exitCode: 0, stdout: JSON.stringify(kept(e)), stderr: '' } } as any
    // A real wait, as the hold's pause is: an instant one would never let the test act.
    await new Promise((resolve) => setTimeout(resolve, 5))
    return { value: { exitCode: 0, stdout: '', stderr: '' } } as any
  })
  on('ui.open', async () => ({ value: { isPlaced: true } }) as any)
  on('ui.close', async () => ({ value: undefined }) as any)
  on('tool.call', async () => ({ result: 'removed' }) as any)
}

const pane = {
  component: 'Pane' as const,
  requestId: 'blast-radius',
  props: { title: 'Blast Radius', isFocused: true, bodyColumns: 80, placement: 'dock' as const, scroll: { offset: 0, bodyRows: 20 }, view: {} } as any,
}

// Sends a command and waits for its hold's pane. Null under Mellu.mate (the repository
// root's run), where Blast Radius is not the plugin under test: nothing holds it there.
const held = async ($: any, ran: string[], tool: string, command: string) => {
  const call = $.tool.call({ tool, command })
  let settled = false
  void call.then(() => { settled = true })
  // The pane is drawn once the measure is done; until then the hold has nothing to show.
  let why = ''
  for (let i = 0; i < 200; i++) {
    if (settled) {
      // Not held. Right only where nothing here is loaded to hold it: a test that steps aside
      // for any other reason passes while it checks nothing, as three did for a day.
      await $.session.start({ cwd: 'C:/p', surface: 'terminal', isInteractive: true })
      if (isMellus) return null
      throw new Error(`not held: ${command} gave ${JSON.stringify(await call)}`)
    }
    try {
      const ui = await $.ui.mount({ plugin: 'blast-radius', surface: 'terminal', ...pane })
      if (await ui.find({ key: 'proceed' })) return { ui, call }
      await ui.unmount()
    } catch (err) { why = String(err) /* not drawn yet */ }
  }
  throw new Error(`the pane with Proceed never drew: ${why}`)
}

test('a PowerShell Remove-Item -Recurse is held, measured on a Windows path, and runs on Proceed', async ($, on) => {
  const ran: string[] = []
  windows(on, ran)
  const hold = await held($, ran, 'PowerShell', 'Remove-Item -Recurse -Force .\\dist')
  if (!hold) return
  expect(await hold.ui.find({ type: 'Text', text: /delete 3 files \(about 7\.0 KB\)/ })).toBeDefined()
  expect(await hold.ui.find({ type: 'Text', text: /dist\/img\/logo\.png/ })).toBeDefined()
  await hold.ui.press({ key: 'proceed' })
  await hold.ui.unmount()
  const result: any = await hold.call
  expect(result.deny).toBeUndefined()
  // Nothing ran bash or sleep: neither works on Windows.
  expect(ran.some((r) => /^(bash|sleep)\b/.test(r))).toBe(false)
})

test('a Remove-Item inside a PowerShell block is held too, and Cancel refuses it', async ($, on) => {
  const ran: string[] = []
  windows(on, ran)
  const hold = await held($, ran, 'PowerShell', 'if (Test-Path dist) { Remove-Item -Recurse:$true dist }')
  if (!hold) return
  expect(await hold.ui.find({ type: 'Text', text: /delete 3 files/ })).toBeDefined()
  await hold.ui.press({ key: 'cancel' })
  await hold.ui.unmount()
  const result: any = await hold.call
  expect(result.deny).toMatch(/the user pressed Cancel/)
})

test('a path the shell fills in is not reported as deleting nothing', async ($, on) => {
  const ran: string[] = []
  windows(on, ran)
  const hold = await held($, ran, 'PowerShell', 'Remove-Item -Recurse -Force $env:TEMP\\build')
  if (!hold) return
  expect(await hold.ui.find({ type: 'Text', text: /could not measure it/ })).toBeDefined()
  expect(await hold.ui.find({ type: 'Text', text: /delete nothing/ })).toBeUndefined()
  await hold.ui.press({ key: 'cancel' })
  await hold.ui.unmount()
  await hold.call
})

test('a plain Remove-Item of one file is not held', async ($, on) => {
  const ran: string[] = []
  windows(on, ran)
  const plain: any = await $.tool.call({ tool: 'PowerShell', command: 'Remove-Item notes.txt' } as any)
  expect(plain.deny).toBeUndefined()
  expect(ran.length).toBe(0)
})

test('nothing is held when nobody is at the screen', async ($, on) => {
  const ran: string[] = []
  windows(on, ran)
  on('session.surfaces', async () => ({ value: [] }) as any)
  await $.session.start({ cwd: 'C:/p', surface: null, isInteractive: false })
  const result: any = await $.tool.call({ tool: 'Bash', command: 'rm -rf dist' } as any)
  expect(result.deny).toBeUndefined()
  expect(ran.length).toBe(0)
})

// One leftover file once held a whole command for ten minutes, with nobody there to answer.
test('deleting one ordinary file, or nothing at all, is not held', async ($, on) => {
  const ran: string[] = []
  windows(on, ran)
  const probe = await held($, ran, 'Bash', 'rm -rf dist')
  if (!probe) return
  await probe.ui.press({ key: 'cancel' })
  await probe.ui.unmount()
  await probe.call
  for (const [tool, command] of [
    ['Bash', 'rm -f notes.txt'], ['Bash', 'rm -rf notes.txt'], ['Bash', 'rm -f "notes.txt" 2>/dev/null; npm test'], ['Bash', 'rm -f "$TMPDIR/x.log"'],
    ['Bash', 'rm -rf one'], ['Bash', 'rm -rf not-there'], ['PowerShell', 'Remove-Item -Force notes.txt'], ['PowerShell', 'Remove-Item -Recurse -Force .\\not-there'],
  ] as const) {
    const opened = await Promise.race([
      $.tool.call({ tool, command } as any).then((x: any) => (x.deny ? `refused ${command}` : 'ran')),
      new Promise((resolve) => setTimeout(() => resolve(`held ${command}`), 1500)),
    ])
    expect(opened).toBe('ran')
  }
})

test('one file is still held when it is a database or keys, or when it may be more than one', async ($, on) => {
  const ran: string[] = []
  windows(on, ran)
  for (const command of [
    'rm -f dev.db', 'rm -f .env', 'rm -f "$HOME/app/.env"', 'rm -f "$DIR"/*', 'rm -f "$FILE"', 'rm -rf data', 'rm -f notes.txt more.txt', 'rm -f notes.txt && rm -f more.txt', 'rm -rf "$DIR"',
    // Read plainly, this names two things that are not there. The shell deletes a folder.
    'rm -rf my\\ folder', 'rm -rf {dist,one}', 'rm -f notes.txt && git reset --hard',
  ]) {
    const hold = await held($, ran, 'Bash', command)
    if (!hold) return
    await hold.ui.press({ key: 'cancel' })
    await hold.ui.unmount()
    expect(((await hold.call) as any).deny).toMatch(/pressed Cancel/)
  }
})

// The desktop app starts Claude Code as a program does, so it is not "interactive", and draws
// the session itself. Up to 0.1.1 that meant no command was ever held there.
test('a command is held in the desktop app, which does not call itself interactive', async ($, on) => {
  const ran: string[] = []
  windows(on, ran)
  on('session.surfaces', async () => ({ value: ['desktop'] }) as any)
  await $.session.start({ cwd: 'C:/p', surface: null, isInteractive: false })
  const hold = await held($, ran, 'Bash', 'rm -rf dist')
  if (!hold) return
  await hold.ui.press({ key: 'cancel' })
  await hold.ui.unmount()
  expect(((await hold.call) as any).deny).toMatch(/pressed Cancel/)
})

// --- data: the trash, the copy, and what is held for them (Mellu.mate's) -------------------
// The Windows project above, with scripts/kept.mjs answering from `says`, and what it was sent.
const keeping = (on: On, ran: string[], says: Record<string, unknown>, files: Record<string, string> = {}) => {
  const asked: { what: string; input: any }[] = []
  windows(on, ran, (e) => {
    asked.push({ what: e.argv[2], input: JSON.parse(e.stdin ?? e.init?.stdin ?? 'null') })
    return says[e.argv[2]] ?? { ok: false, why: 'not set' }
  })
  on('ui.toast', async () => ({ value: undefined }) as any)
  on('fs.read', async (_$, e: any) => {
    const text = files[String(e.path).replace(/\\/g, '/')]
    if (text === undefined) throw new Error(`not found: ${e.path}`)
    return { value: text } as any
  })
  return asked
}
const DEV_DB = { found: true, can: true, name: 'dev.db', engine: 'SQLite', bytes: 2048, where: 'on this computer', isRemote: false }

test('a delete can go to the trash, and the command then runs on without the files', async ($, on) => {
  const ran: string[] = []
  const asked = keeping(on, ran, { trash: { ok: true, id: 'x', name: 'dist' } })
  const hold = await held($, ran, 'Bash', 'rm -rf dist && npm run build')
  if (!hold) return
  expect(await hold.ui.find({ type: 'Button', key: 'proceed' })).toBeDefined()
  await hold.ui.press({ key: 'keep' })
  await hold.ui.unmount()
  const result: any = await hold.call
  expect(result.deny).toBeUndefined()
  expect(asked.map((a) => a.what)).toEqual(['trash'])
  expect(asked[0]!.input.paths).toEqual(['C:/p/dist'])
})

test('a PowerShell delete to the trash is reported as done, since it would stop at a missing file', async ($, on) => {
  const ran: string[] = []
  keeping(on, ran, { trash: { ok: true, id: 'x', name: 'dist' } })
  const hold = await held($, ran, 'PowerShell', 'Remove-Item -Recurse dist')
  if (!hold) return
  await hold.ui.press({ key: 'keep' })
  await hold.ui.unmount()
  const result: any = await hold.call
  expect(result.deny).toMatch(/treat the delete as done/)
})

test('a move that fails says why, runs nothing, and still waits for an answer', async ($, on) => {
  const ran: string[] = []
  keeping(on, ran, { trash: { ok: false, why: 'another program has it open' } })
  const hold = await held($, ran, 'Bash', 'rm -rf dist')
  if (!hold) return
  await hold.ui.press({ key: 'keep' })
  await hold.ui.unmount()
  let ui: any
  for (let i = 0; i < 200; i++) {
    ui = await $.ui.mount({ plugin: 'blast-radius', surface: 'terminal', ...pane })
    if (await ui.find({ type: 'Text', text: /Nothing has run/ })) break
    await ui.unmount()
  }
  expect(await ui.find({ type: 'Text', text: /another program has it open\. Nothing has run/ })).toBeDefined()
  expect(await ui.find({ key: 'keep' })).toBeUndefined()
  await ui.press({ key: 'cancel' })
  await ui.unmount()
  expect(((await hold.call) as any).deny).toMatch(/pressed Cancel/)
})

test('a command that wipes a database names it, and saves a copy before it runs', async ($, on) => {
  const ran: string[] = []
  const asked = keeping(on, ran, { where: DEV_DB, copy: { ok: true, id: 'x', name: 'dev.db' } })
  const hold = await held($, ran, 'Bash', 'npx prisma migrate reset --force')
  if (!hold) return
  expect(await hold.ui.find({ type: 'Text', text: /erase everything in the database/ })).toBeDefined()
  expect(await hold.ui.find({ type: 'Text', text: /Database: dev\.db \(SQLite, 2\.0 KB, on this computer\)/ })).toBeDefined()
  await hold.ui.press({ key: 'keep' })
  await hold.ui.unmount()
  expect(((await hold.call) as any).deny).toBeUndefined()
  expect(asked.map((a) => a.what)).toEqual(['where', 'copy'])
  expect(asked[1]!.input.hint).toEqual({ tool: 'prisma' })
})

test('one that cannot be copied offers no copy, and says so', async ($, on) => {
  const ran: string[] = []
  keeping(on, ran, { where: { ...DEV_DB, can: false, name: 'shop', engine: 'PostgreSQL', bytes: undefined, isRemote: true, where: 'at db.example.com', why: 'this computer does not have pg_dump' } })
  const hold = await held($, ran, 'Bash', 'psql "$DATABASE_URL" -c "DROP TABLE orders"')
  if (!hold) return
  expect(await hold.ui.find({ key: 'keep' })).toBeUndefined()
  expect(await hold.ui.find({ type: 'Text', text: /may be the one your users are on.*does not have pg_dump/ })).toBeDefined()
  await hold.ui.press({ key: 'cancel' })
  await hold.ui.unmount()
  await hold.call
})

test('a database connector, an npm script and a SQL file are held for what is inside', async ($, on) => {
  const ran: string[] = []
  keeping(on, ran, { where: DEV_DB }, {
    'C:/p/package.json': JSON.stringify({ scripts: { 'db:fresh': 'prisma migrate reset --force', build: 'rm -rf dist && vite build' } }),
    'C:/p/wipe.sql': 'TRUNCATE orders;', 'C:/p/look.sql': 'SELECT 1;',
  })
  // Under Mellu.mate's own run nothing holds this, and the test steps aside.
  const probe = await held($, ran, 'Bash', 'rm -rf dist')
  if (!probe) return
  await probe.ui.press({ key: 'cancel' })
  await probe.ui.unmount()
  await probe.call
  for (const [tool, input, said] of [
    ['mcp__supabase__execute_sql', { query: 'DELETE FROM users' }, /erase every row in users/],
    ['Bash', { command: 'npm run db:fresh' }, /erase everything in the database/],
    ['Bash', { command: 'sqlite3 dev.db < wipe.sql' }, /erase every row in orders/],
  ] as const) {
    const call = $.tool.call({ tool, ...input } as any)
    let ui: any = null
    for (let i = 0; i < 200 && !ui; i++) {
      const tried = await $.ui.mount({ plugin: 'blast-radius', surface: 'terminal', ...pane }).catch(() => null)
      if (tried && await tried.find({ key: 'proceed' })) ui = tried
      else await tried?.unmount()
    }
    if (!ui) throw new Error(`not held: ${tool} ${JSON.stringify(input)}`)
    expect(await ui.find({ type: 'Text', text: said })).toBeDefined()
    await ui.press({ key: 'cancel' })
    await ui.unmount()
    expect(((await call) as any).deny).toMatch(/pressed Cancel/)
  }
  for (const command of ['npm run build', 'sqlite3 dev.db < look.sql']) {
    expect(((await $.tool.call({ tool: 'Bash', command } as any)) as any).deny).toBeUndefined()
  }
})
