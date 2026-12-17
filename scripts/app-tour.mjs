// Draws "How my app works": one web page with a picture of the app's parts and short stories
// that walk through them. Claude reads the code and writes down what it found as JSON; this
// checks it against the project and draws it, so every page looks right, costs few tokens, and
// names no file that is not there. /mellu:how-it-works is the way in.
//
//   node app-tour.mjs <notes.json> [--out docs/HOW-IT-WORKS.html]
//
// {
//   "name": "Plant shop", "language": "en", "about": "one or two sentences",
//   "parts":   [{ "id": "cart", "name": "Cart", "what": "one plain sentence", "kind": "screen|work|data|outside", "files": ["src/cart.js"] }],
//   "links":   [{ "from": "cart", "to": "orders", "says": "saves the order", "guess": true }],   // or "missing": true
//   "stories": [{ "title": "Someone buys a plant", "steps": [{ "part": "cart", "says": "They press Pay." }] }]
// }
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const OUT = 'docs/HOW-IT-WORKS.html';
const KINDS = ['screen', 'work', 'data', 'outside'];
const MOST = { parts: 12, stories: 5, steps: 8 };

// The page's own few words. Any other language gets English ones unless the notes bring theirs.
const WORDS = {
  en: { screen: 'What people see', work: 'What does the work', data: 'What is remembered', outside: 'Other services', stories: 'Follow along', files: 'Where it is',
    guess: 'a guess, not read in the code', missing: 'not connected yet', made: 'Drawn from the code on', talks: 'Goes to', hint: 'Press a step, or a box in the picture.' },
  th: { screen: 'สิ่งที่คนเห็น', work: 'ส่วนที่ทำงาน', data: 'สิ่งที่จำไว้', outside: 'บริการอื่น', stories: 'ลองไล่ดูทีละขั้น', files: 'อยู่ที่ไฟล์',
    guess: 'เดา ยังไม่ได้อ่านจากโค้ด', missing: 'ยังไม่ได้เชื่อมกัน', made: 'วาดจากโค้ดเมื่อ', talks: 'ส่งต่อไปที่', hint: 'กดที่ขั้นตอน หรือกล่องในภาพ' },
};

const text = (v) => typeof v === 'string' && v.trim() !== '';

/** What is wrong with the notes, as lines Claude can act on. Empty when they can be drawn. */
export function problems(tour, root) {
  const out = [];
  const parts = Array.isArray(tour?.parts) ? tour.parts : [];
  const links = Array.isArray(tour?.links) ? tour.links : [];
  const stories = Array.isArray(tour?.stories) ? tour.stories : [];
  if (!text(tour?.name)) out.push('"name" is missing: what the app is called.');
  if (!text(tour?.about)) out.push('"about" is missing: one or two sentences on what the app is for.');
  if (parts.length < 2) out.push('"parts" needs at least two.');
  if (parts.length > MOST.parts) out.push(`${parts.length} parts is too many to take in: join the ones that do one job, down to ${MOST.parts} or fewer.`);
  const ids = new Set();
  for (const p of parts) {
    const who = `part "${p?.id ?? p?.name ?? '?'}"`;
    if (!text(p?.id) || ids.has(p.id)) out.push(`${who}: needs an "id" of its own.`);
    ids.add(p?.id);
    if (!text(p?.name) || !text(p?.what)) out.push(`${who}: needs a "name" and a "what".`);
    if (!KINDS.includes(p?.kind)) out.push(`${who}: "kind" is one of ${KINDS.join(', ')}.`);
    const files = Array.isArray(p?.files) ? p.files : [];
    if (!files.length && p?.kind !== 'outside') out.push(`${who}: name the files it is in. With none, it may not be in this app.`);
    for (const f of files) {
      const path = resolve(root, String(f));
      const rel = relative(root, path);
      if (rel.startsWith('..') || isAbsolute(rel)) out.push(`${who}: ${f} is outside the project.`);
      else if (!existsSync(path)) out.push(`${who}: there is no ${f} here. Look again, do not guess the name.`);
    }
  }
  for (const l of links) {
    for (const end of [l?.from, l?.to]) if (!ids.has(end)) out.push(`link ${l?.from} > ${l?.to}: there is no part "${end}".`);
    if (!text(l?.says)) out.push(`link ${l?.from} > ${l?.to}: "says" is missing: what goes along it.`);
  }
  const joined = new Set(links.flatMap((l) => [l?.from, l?.to]));
  for (const id of ids) if (!joined.has(id)) out.push(`part "${id}" is joined to nothing: add its link, or leave it out.`);
  if (!stories.length) out.push('"stories" needs at least one: something a person does in the app, step by step.');
  if (stories.length > MOST.stories) out.push(`${stories.length} stories is too many: keep the ${MOST.stories} that matter most.`);
  for (const s of stories) {
    const steps = Array.isArray(s?.steps) ? s.steps : [];
    if (!text(s?.title) || steps.length < 2) out.push(`story "${s?.title ?? '?'}": needs a "title" and at least two steps.`);
    if (steps.length > MOST.steps) out.push(`story "${s?.title}": ${steps.length} steps is too many, ${MOST.steps} at most.`);
    for (const step of steps) {
      if (!ids.has(step?.part)) out.push(`story "${s?.title}": there is no part "${step?.part}".`);
      if (!text(step?.says)) out.push(`story "${s?.title}": a step has no "says".`);
    }
  }
  return out;
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The page. Everything is inside it: it opens from disk, with no internet. */
export function draw(tour, { today = new Date() } = {}) {
  const language = /^[a-z]{2,3}(-[A-Za-z0-9]+)*$/.test(tour.language ?? '') ? tour.language : 'en';
  const w = { ...(WORDS[language.slice(0, 2)] ?? WORDS.en), ...Object.fromEntries(Object.entries(tour.words ?? {}).filter(([k, v]) => k in WORDS.en && text(v))) };
  const name = new Map(tour.parts.map((p) => [p.id, p.name]));
  const links = tour.links;
  const columns = KINDS.filter((k) => tour.parts.some((p) => p.kind === k));
  const box = (p) => {
    const goes = links.filter((l) => l.from === p.id);
    return `<li class="part ${p.kind}" id="part-${esc(p.id)}" data-part="${esc(p.id)}" tabindex="0"><h3>${esc(p.name)}</h3><p>${esc(p.what)}</p>${
      goes.length ? `<ul class="goes" aria-label="${esc(w.talks)}">${goes.map((l) => `<li>→ <b>${esc(name.get(l.to))}</b> ${esc(l.says)}${l.missing || l.guess ? ` <small>(${esc(l.missing ? w.missing : w.guess)})</small>` : ''}</li>`).join('')}</ul>` : ''}${
      p.files?.length ? `<details><summary>${esc(w.files)}</summary>${p.files.map((f) => `<code>${esc(f)}</code>`).join('')}</details>` : ''}</li>`;
  };
  const data = JSON.stringify(links.map((l) => [l.from, l.to, !!(l.guess || l.missing)])).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="${language}">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>${esc(tour.name)}</title>
<style>
:root { color-scheme: light dark; --page: #fbf8f3; --card: #fff; --ink: #2b2723; --soft: #6b635a; --line: #cfc5b8; --screen: #3f7fb8; --work: #b3622d; --data: #4d7f43; --outside: #7d5ba6 }
@media (prefers-color-scheme: dark) { :root { --page: #1d1b19; --card: #292623; --ink: #f0ebe4; --soft: #b5aca1; --line: #57504a; --screen: #82b8e6; --work: #eba06f; --data: #93c587; --outside: #bd9fe0 } }
* { box-sizing: border-box } ul, ol { list-style: none; margin: 0; padding: 0 }
body { margin: 0 auto; max-width: 1180px; padding: 40px 20px 60px; background: var(--page); color: var(--ink); font: 17px/1.65 system-ui, "Segoe UI", "Noto Sans Thai", "Leelawadee UI", Thonburi, sans-serif }
h1 { font-size: clamp(28px, 5vw, 42px); line-height: 1.35; margin: 0 } .about { max-width: 62ch; color: var(--soft); margin: 6px 0 34px }
h2 { font-size: 15px; line-height: 1.5; margin: 0 0 12px; color: var(--kind, var(--soft)) } h3 { font-size: 18px; line-height: 1.45; margin: 0 }
.map { position: relative; display: grid; grid-template-columns: repeat(${columns.length}, minmax(0, 1fr)); gap: 24px 72px }
.map > svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; overflow: visible; z-index: 2 }
.screen { --kind: var(--screen) } .work { --kind: var(--work) } .data { --kind: var(--data) } .outside { --kind: var(--outside) }
.map section > ul { display: grid; gap: 24px }
.part { position: relative; z-index: 1; background: var(--card); border: 1.5px solid var(--line); border-top: 5px solid var(--kind); border-radius: 12px; padding: 12px 14px; cursor: pointer }
.part p { margin: 2px 0 0; font-size: 15.5px } .part:focus-visible, button:focus-visible, summary:focus-visible { outline: 3px solid var(--kind, var(--screen)); outline-offset: 2px }
.part.on { border-color: var(--kind); box-shadow: 0 0 0 3px color-mix(in srgb, var(--kind) 35%, transparent) } .busy .part:not(.on) { opacity: .5 }
.goes { margin-top: 8px; font-size: 14.5px; line-height: 1.6; color: var(--soft) } .goes b { color: var(--ink) }
details { margin-top: 8px; font-size: 14px; color: var(--soft) } summary { cursor: pointer; padding: 4px 0 } code { display: block; overflow-wrap: anywhere; font-size: 13px }
path { fill: none; stroke: var(--line); stroke-width: 2 } path.guess { stroke-dasharray: 5 6 } .busy path { opacity: .3 } path.far { opacity: 0 } path.on { stroke: var(--ink); stroke-width: 3; opacity: 1 } marker path { fill: var(--soft); stroke: none; opacity: 1 }
.stories { margin-top: 48px } .stories > p { margin: -8px 0 16px; color: var(--soft); font-size: 15px }
.stories > ul { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr)); gap: 20px }
.story { background: var(--card); border: 1.5px solid var(--line); border-radius: 12px; padding: 16px } .story ol { margin-top: 8px; counter-reset: n }
.story button { display: grid; grid-template-columns: 26px 1fr; gap: 10px; width: 100%; text-align: start; font: inherit; font-size: 16px; color: inherit; background: none; border: 0; border-radius: 8px; padding: 8px; cursor: pointer }
.story button::before { counter-increment: n; content: counter(n); height: 26px; border-radius: 50%; background: var(--kind); color: var(--page); display: grid; place-items: center; font-size: 14px; font-weight: 600 }
.story button:hover, .story button.on { background: color-mix(in srgb, var(--kind) 16%, transparent) } .story small { display: block; color: var(--soft) }
footer { margin-top: 40px; color: var(--soft); font-size: 14px }
@media (max-width: 760px) { .map { grid-template-columns: 1fr; gap: 32px } .map > svg { display: none } .map section > ul { gap: 14px } }
@media (prefers-reduced-motion: no-preference) { .part { transition: opacity .2s, box-shadow .2s } }
</style>
<h1>${esc(tour.name)}</h1>
<p class="about">${esc(tour.about)}</p>
<div class="map">
<svg aria-hidden="true"></svg>
${columns.map((k) => `<section class="${k}"><h2>${esc(w[k])}</h2><ul>${tour.parts.filter((p) => p.kind === k).map(box).join('\n')}</ul></section>`).join('\n')}
</div>
<section class="stories"><h2>${esc(w.stories)}</h2><p>${esc(w.hint)}</p><ul>
${tour.stories.map((s) => `<li class="story"><h3>${esc(s.title)}</h3><ol>${s.steps.map((t) => {
    const p = tour.parts.find((x) => x.id === t.part);
    return `<li><button type="button" class="${p.kind}" data-go="${esc(p.id)}"><span>${esc(t.says)}<small>${esc(p.name)}</small></span></button></li>`;
  }).join('')}</ol></li>`).join('\n')}
</ul></section>
<footer>${esc(w.made)} ${esc(today.toLocaleDateString(language, { year: 'numeric', month: 'long', day: 'numeric' }))}</footer>
<script>
const links = ${data}
const map = document.querySelector('.map'), svg = map.querySelector('svg')
const part = (id) => map.querySelector('[data-part="' + CSS.escape(id) + '"]')
const column = (id) => [...map.querySelectorAll('section')].indexOf(part(id).closest('section'))
const tip = '<defs><marker id="tip" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="11" markerHeight="11" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L8 4L0 8z"/></marker></defs>'
function lines() {
  svg.innerHTML = tip
  const at = map.getBoundingClientRect()
  svg.append(...links.map(([from, to, guess]) => {
    const a = part(from).getBoundingClientRect(), b = part(to).getBoundingClientRect()
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    const ay = a.top + Math.min(34, a.height / 2) - at.top, by = b.top + Math.min(34, b.height / 2) - at.top
    const same = Math.abs(a.left - b.left) < 4, right = b.left > a.left
    const ax = (right || same ? a.right : a.left) - at.left, bx = (same ? b.right : right ? b.left : b.right) - at.left
    const bend = same ? 34 : (bx - ax) / 2
    p.setAttribute('d', 'M' + ax + ' ' + ay + 'C' + (ax + bend) + ' ' + ay + ' ' + (same ? bx + bend : bx - bend) + ' ' + by + ' ' + bx + ' ' + by)
    p.setAttribute('marker-end', 'url(#tip)')
    if (guess) p.classList.add('guess')
    // Past a column it would run behind a box and seem to end there: shown when it is asked for.
    if (Math.abs(column(to) - column(from)) > 1) p.classList.add('far')
    p.dataset.from = from; p.dataset.to = to
    return p
  }))
}
function show(id, button) {
  const again = button ? button.classList.contains('on') : map.classList.contains('busy') && part(id).classList.contains('on')
  document.querySelectorAll('.on').forEach((e) => e.classList.remove('on'))
  map.classList.toggle('busy', !again)
  if (again) return
  const li = button?.closest('li')
  const before = li?.previousElementSibling?.querySelector('button')?.dataset.go
  part(id).classList.add('on'); button?.classList.add('on')
  for (const p of svg.querySelectorAll(':scope > path')) if (before ? p.dataset.from === before && p.dataset.to === id : p.dataset.from === id || p.dataset.to === id) p.classList.add('on')
  if (button) part(id).scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
}
for (const b of document.querySelectorAll('[data-go]')) b.onclick = () => show(b.dataset.go, b)
for (const p of map.querySelectorAll('.part')) {
  p.onclick = (e) => { if (!e.target.closest('details')) show(p.dataset.part) }
  p.onkeydown = (e) => { if (e.target === p && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); show(p.dataset.part) } }
}
new ResizeObserver(lines).observe(map)
document.fonts.ready.then(lines)
lines()
</script>
</html>
`;
}

function main() {
  const args = process.argv.slice(2);
  const at = args.indexOf('--out');
  const out = at < 0 ? OUT : args.splice(at, 2)[1];
  const root = process.cwd();
  if (args.length !== 1 || !out) { console.error('Usage: node app-tour.mjs <notes.json> [--out <page.html>]'); return 2; }
  let tour;
  try { tour = JSON.parse(readFileSync(resolve(root, args[0]), 'utf8')); } catch (e) { console.error(`Could not read ${args[0]}: ${e.message}`); return 2; }
  const wrong = problems(tour, root);
  if (wrong.length) { console.error(`Not drawn. Fix these in ${args[0]}, then run it again:\n${wrong.map((p) => `- ${p}`).join('\n')}`); return 1; }
  const file = resolve(root, out);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, draw(tour));
  const guesses = tour.links.filter((l) => l.guess).length;
  console.log(`Drawn: ${out}, with ${tour.parts.length} parts and ${tour.stories.length} ${tour.stories.length === 1 ? 'story' : 'stories'}.${guesses ? ` ${guesses} of its links ${guesses === 1 ? 'is a guess' : 'are guesses'}, and the page says so.` : ''}`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main();
