// Asks an image model for the README's feature icons, in the hero's sticker style.
//
// Usage: node docs/art/icons.mjs <raw-dir> [name ...]
// Then:  python docs/art/icons.py <raw-dir>   (cuts each sticker out into docs/assets/)
//
// The model gets hero-light.png as a style reference and draws one sticker per icon, on a
// flat grey background that icons.py removes. The icons carry no text: earlier AI art in
// this repo spelled the name wrong. The hero, which has the name on it, is hero.mjs.
//
// Needs OPENROUTER_API_KEY, from the environment or the project's .env. The key is only
// sent to OpenRouter, and never printed.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const MODEL = process.env.ICON_MODEL || 'google/gemini-nano-banana-3';

const STYLE = 'Use the attached picture only as a style reference: kawaii pastel stationery ' +
  'stickers, flat vector shapes with flat fills: no dark outline strokes, no gradients, no gloss or highlights, a soft pastel palette (pink #F9C6D3, mint ' +
  '#BDE8D8, butter #FCE7AE, sky #C7DDF7, lilac #DDD0F4, peach #FBD5BC) with slightly deeper ' +
  'shades for detail, and a thick clean white die-cut sticker border around the whole object. ' +
  'Every sticker has a face: two small lavender-grey dot eyes, a tiny smile and pink blush ' +
  'cheeks, as on the reference. Draw ONE new sticker, centred, about 70% of the frame wide: ';
const GROUND = ' The background is a flat, solid, even medium grey (#808080) filling the whole ' +
  'frame: no paper grid, no drop shadow, no sparkles, no other objects, and no text, letters ' +
  'or numbers anywhere.';

export const ICONS = {
  asks: 'a rounded sky blue speech bubble with one big lilac question mark on it.',
  plans: 'a lilac clipboard holding a sheet of paper with three checklist rows; the first ' +
    'two boxes have mint tick marks and the third box is empty. No writing on the rows, just ' +
    'short pastel lines.',
  checks: 'a peach magnifying glass, with a big mint tick mark seen through its round lens. ' +
    'The face sits on the wide, short handle, whole and upright; nothing peeks into the lens.',
  remembers: 'a butter yellow spiral notebook with a pink bookmark ribbon hanging out of it, ' +
    'a small happy face on the cover, and a tiny lilac crescent moon in the cover\'s corner.',
  protects: 'a rounded mint shield with a small happy face on it.',
  cost: 'a peach price tag on a lilac string, with a small happy face on the tag.',
};

export function apiKey() {
  if (process.env.OPENROUTER_API_KEY) return process.env.OPENROUTER_API_KEY.trim();
  const env = join(root, '.env');
  if (!existsSync(env)) return '';
  const line = readFileSync(env, 'utf8').split(/\r?\n/).find((l) => /^\s*OPENROUTER_API_KEY\s*=/.test(l));
  return line ? line.split('=').slice(1).join('=').trim().replace(/^["']|["']$/g, '') : '';
}

export const asDataUrl = (file) => 'data:image/png;base64,' + readFileSync(file).toString('base64');

// One picture from an OpenRouter image model: the prompt, reference pictures as data URLs,
// and image_config (aspect_ratio, image_size). Returns the picture and what it cost.
export async function ask({ key, model = MODEL, prompt, refs = [], config = {} }) {
  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      modalities: ['image', 'text'],
      image_config: config,
      usage: { include: true },
      messages: [{ role: 'user', content: [
        { type: 'text', text: prompt },
        ...refs.map((url) => ({ type: 'image_url', image_url: { url } })),
      ] }],
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${model}: HTTP ${res.status} ${body?.error?.message ?? ''}`);
  const url = body.choices?.[0]?.message?.images?.[0]?.image_url?.url ?? '';
  const m = url.match(/^data:image\/\w+;base64,(.+)$/);
  if (!m) throw new Error(`${model}: no image in the reply`);
  return { image: Buffer.from(m[1], 'base64'), cost: body.usage?.cost ?? 0 };
}

async function draw(name, key, ref, out) {
  const { image, cost } = await ask({ key, prompt: STYLE + ICONS[name] + GROUND, refs: [ref], config: { aspect_ratio: '1:1' } });
  writeFileSync(join(out, `${name}.png`), image);
  return cost;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [out, ...only] = process.argv.slice(2);
  if (!out) { console.error('usage: node docs/art/icons.mjs <raw-dir> [name ...]'); process.exit(2); }
  const key = apiKey();
  if (!key) { console.error('OPENROUTER_API_KEY is not set, in the environment or in .env'); process.exit(2); }
  mkdirSync(out, { recursive: true });
  const ref = asDataUrl(join(root, 'docs/assets/hero-light.png'));
  const names = only.length ? only : Object.keys(ICONS);
  let spent = 0;
  for (const r of await Promise.allSettled(names.map((n) => draw(n, key, ref, out)))) {
    if (r.status === 'fulfilled') spent += r.value; else console.error(String(r.reason.message));
  }
  console.log(`drew ${names.join(', ')} with ${MODEL}, spent $${spent.toFixed(3)}`);
}
