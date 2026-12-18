// Asks image models for the README hero, in the same sticker style as the feature icons.
//
// Usage: python docs/art/hero.py --sheet <raw-dir>   (the style reference, from the icons)
//        node docs/art/hero.mjs <raw-dir> [model ...]
// Then:  python docs/art/hero.py <raw-dir>/<picked>.png   (lays it on light and dark paper)
//
// The square logo: node docs/art/hero.mjs <raw-dir> --logo [model ...]
//            then: python docs/art/hero.py --logo <raw-dir>/<picked>.png
// It gets the new hero for the style and the old code-drawn logo (logo-old.png) for the idea.
//
// The models get two pictures: the six feature icons on grey, for the style, and the old
// code-drawn hero, for the layout. They draw the whole banner as stickers on flat grey, and
// hero.py cuts it out and lays it on notebook paper, so the light and dark heroes match
// exactly. Each model draws DRAFTS pictures; check the spelling of every one by eye.
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { apiKey, ask, asDataUrl } from './icons.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const MODELS = ['google/gemini-nano-banana-3', 'google/gemini-3-pro-image', 'openai/gpt-5.4-image-2'];
const DRAFTS = 2;

export const PROMPT = 'Picture 1 is a set of six kawaii pastel stickers. Copy their style exactly: ' +
  'flat fills with no dark outline strokes, no gradients and no gloss, a soft pastel palette ' +
  '(pink #F9C6D3, mint #BDE8D8, butter #FCE7AE, sky #C7DDF7, lilac #DDD0F4, peach #FBD5BC) with ' +
  'slightly deeper shades for detail and inner rims, a thick clean white die-cut border around ' +
  'every sticker, and small faces with lavender-grey dot eyes, a tiny smile and pink blush cheeks. ' +
  'Picture 2 is an old banner. Keep only its layout idea, a name in the middle and a loose ring of ' +
  'stationery stickers around it, and redraw everything in the style of picture 1.\n\n' +
  'Draw a wide banner. In the middle, the word "Mellu.mate" on one line, spelled exactly ' +
  'M, e, l, l, u, dot, m, a, t, e: a capital M, then lower case, with a small round dot between ' +
  '"Mellu" and "mate". Big, chunky, rounded bubble letters, each letter a different pastel ' +
  'colour from the palette, the whole word inside one thick white die-cut sticker border. No face ' +
  'on the letters. Around the word, a loose ring of about ten small stationery stickers in the ' +
  'same style: a pencil, a sticky note, a roll of washi tape, a paper clip, an eraser, a push pin, ' +
  'scissors, a ruler, a spiral notebook and a highlighter. About half of them have small faces. ' +
  'Add a few tiny sparkles and hearts, each with its own white border. Keep clear space around the ' +
  'word; nothing overlaps the word or another sticker, and nothing touches the edge of the frame.\n\n' +
  'The background is a flat, solid, even medium grey (#808080) filling the whole frame: no paper ' +
  'grid, no drop shadows, and no other text anywhere.';

export const LOGO_PROMPT = 'Picture 1 is a banner of kawaii pastel stickers. Copy its style exactly: ' +
  'flat fills with no dark outline strokes, no gradients and no gloss, the same pastel palette with ' +
  'slightly deeper shades for detail and inner rims, a thick clean white die-cut border around every ' +
  'sticker, and small faces with dark dot eyes, a tiny smile and pink blush cheeks. Picture 2 is an ' +
  'old square app icon. Keep its idea and redraw it in the style of picture 1.\n\n' +
  'Draw a square app icon: a big butter yellow sticky note with a small happy face and one curled ' +
  'corner, and a pink pencil leaning across its left side, its tip pointing down and left. The pencil ' +
  'has no face. The two stickers overlap a little and together fill about 75% of the frame, centred. ' +
  'The background is a flat, solid, even medium grey (#808080) filling the whole frame: no paper grid, ' +
  'no drop shadows, no sparkles, no other objects, and no text anywhere.';

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [out, ...rest] = process.argv.slice(2);
  const logo = rest[0] === '--logo';
  const only = logo ? rest.slice(1) : rest;
  if (!out) { console.error('usage: node docs/art/hero.mjs <raw-dir> [model ...]'); process.exit(2); }
  const key = apiKey();
  if (!key) { console.error('OPENROUTER_API_KEY is not set, in the environment or in .env'); process.exit(2); }
  mkdirSync(out, { recursive: true });
  const refs = logo
    ? [asDataUrl(join(here, '..', 'assets', 'hero-light.png')), asDataUrl(join(here, 'logo-old.png'))]
    : [asDataUrl(join(out, 'style-sheet.png')), asDataUrl(join(here, 'hero-old.png'))];
  const jobs = (only.length ? only : logo ? ['google/gemini-3-pro-image'] : MODELS).flatMap((model) =>
    Array.from({ length: logo ? 1 : DRAFTS }, (_, i) => ({ model, file: `${logo ? 'logo-' : ''}${model.split('/')[1]}-${i + 1}.png` })));
  let spent = 0;
  const results = await Promise.allSettled(jobs.map(({ model, file }) =>
    ask({ key, model, prompt: logo ? LOGO_PROMPT : PROMPT, refs, config: { aspect_ratio: logo ? '1:1' : '16:9', image_size: '2K' } })
      .then(({ image, cost }) => { writeFileSync(join(out, file), image); return cost; })));
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') { spent += r.value; console.log(`${jobs[i].file}: $${r.value.toFixed(3)}`); }
    else console.error(`${jobs[i].file}: ${r.reason.message}`);
  });
  console.log(`spent $${spent.toFixed(3)}`);
}
