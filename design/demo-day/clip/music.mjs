// Asks Lyria on OpenRouter for the clip's music and saves it to assets/audio/.
//   node music.mjs [model] [out-name]
// The key is read here from the environment or the repo's .env, and never printed.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const envFile = join(here, '..', '..', '..', '.env');
const key = process.env.OPENROUTER_API_KEY
  || (existsSync(envFile) && readFileSync(envFile, 'utf8').match(/^OPENROUTER_API_KEY=(.+)$/m)?.[1].trim());
if (!key) { console.error('OPENROUTER_API_KEY is not set, in the environment or in .env'); process.exit(2); }
const model = process.argv[2] || 'google/lyria-4';
const name = process.argv[3] || 'score';

const PROMPT = `Instrumental cinematic trailer score, no vocals, exactly 72 seconds, 110 BPM, key of D minor resolving to D major.
0-4s: a single soft felt-piano motif and a faint ticking clock, intimate and curious.
4-16s: warm plucked strings join, light pulse, a sense of careful questions.
16-30s: driving staccato strings and a steady low synth pulse build momentum, like a machine at work.
30-36s: brief hush, airy pad, one bell.
36-56s: rising tension, toms and taiko accents every bar, brass swells, building.
56-66s: dark and huge: deep drones, slow heartbeat sub-bass, choir-like pad, suspense.
66-68s: silence for half a second, then one massive cinematic impact hit with a riser into it.
68-72s: triumphant, hopeful resolve in D major, wide strings and piano, clean ending on the last second, no fade-out tail.
Polished, modern, emotional, film-trailer quality mix.`;

const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
  method: 'POST',
  headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'X-Title': 'Mellu.mate Demo Day' },
  body: JSON.stringify({ model, stream: true, modalities: ['audio'], audio: { format: 'mp3' }, messages: [{ role: 'user', content: PROMPT }] }),
});
if (!res.ok) { console.error(`HTTP ${res.status}: ${(await res.text()).slice(0, 600)}`); process.exit(1); }
// Server-sent events: each data line is a chunk; audio arrives as base64 pieces in delta.audio.data.
const raw = await res.text();
const pieces = []; const other = []; let usage = null, format = 'mp3';
for (const line of raw.split(/\r?\n/)) {
  if (!line.startsWith('data:')) continue;
  const d = line.slice(5).trim();
  if (!d || d === '[DONE]') continue;
  let j; try { j = JSON.parse(d); } catch { continue; }
  if (j.usage) usage = j.usage;
  for (const c of j.choices ?? []) {
    const a = c.delta?.audio;
    if (a?.data) pieces.push(a.data);
    if (a?.format) format = a.format;
    if (!a?.data) other.push(JSON.stringify(c.delta ?? c, (k, v) => (typeof v === 'string' && v.length > 200 ? `<${v.length} chars>` : v)).slice(0, 300));
  }
  if (j.error) { console.error('error in stream:', JSON.stringify(j.error).slice(0, 400)); process.exit(1); }
}
mkdirSync(join(here, 'assets', 'audio'), { recursive: true });
writeFileSync(join(here, 'assets', 'audio', `${name}.response.txt`), other.slice(0, 40).join('\n'));
if (!pieces.length) { console.error('no audio in the stream; non-audio deltas are in assets/audio/' + name + '.response.txt'); process.exit(1); }
const buf = Buffer.concat(pieces.map((b) => Buffer.from(b, 'base64')));
const ext = buf.slice(0, 4).toString() === 'RIFF' ? 'wav' : (buf.slice(0, 3).toString() === 'ID3' || buf[0] === 0xff) ? 'mp3' : format;
const out = join(here, 'assets', 'audio', `${name}.${ext}`);
writeFileSync(out, buf);
console.log(`saved ${out} (${Math.round(buf.length / 1024)} KB, ${pieces.length} pieces)`);
const json = { usage };
console.log(`cost: about $${model.includes('lyria-4') ? '0.10' : model.includes('clip') ? '0.04' : '0.08'}; usage: ${JSON.stringify(json.usage ?? {})}`);
