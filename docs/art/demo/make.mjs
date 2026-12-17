// Draws docs/assets/demo.gif from scene.html: one picture for each frame, joined by FFmpeg.
//   node docs/art/demo/make.mjs
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import vm from 'node:vm'
import { parseArgs, shots } from '../../../scripts/shot.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const scene = join(here, 'scene.html')
const dir = mkdtempSync(join(tmpdir(), 'mellu-demo-'))
// The scene's own script knows how long each frame stays: run it once without a page.
const page = { title: '', body: { insertAdjacentHTML() {} } }
vm.runInNewContext(readFileSync(scene, 'utf8').match(/<script>([\s\S]*)<\/script>/)[1], { document: page, location: { search: '' }, URLSearchParams })
const times = JSON.parse(page.title)
const list = []
for (let from = 0; from < times.length; from += 20) {
  const n = Math.min(20, times.length - from)
  const { out } = await shots(parseArgs([`${pathToFileURL(scene)}?from=${from}`, '--size', '1230x735', '--screens', String(n), '--out', join(dir, String(from))]))
  Object.values(out)[0].files.forEach((f, i) => list.push(`file '${f.replaceAll('\\', '/')}'\nduration ${times[from + i]}`))
}
if (list.length !== times.length) throw new Error(`${list.length} pictures for ${times.length} frames`)
writeFileSync(join(dir, 'list.txt'), [...list, list.at(-1).split('\n')[0]].join('\n'))
const out = join(here, '..', '..', 'assets', 'demo.gif')
const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', join(dir, 'list.txt'), '-vf', 'split[a][b];[a]palettegen=max_colors=96:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle', '-fps_mode', 'vfr', out], { encoding: 'utf8' })
rmSync(dir, { recursive: true, force: true })
if (r.status !== 0) throw new Error(r.stderr)
console.log(`docs/assets/demo.gif: ${times.length} frames, ${times.reduce((a, b) => a + b, 0).toFixed(1)} s, ${Math.round(statSync(out).size / 1024)} KB`)
