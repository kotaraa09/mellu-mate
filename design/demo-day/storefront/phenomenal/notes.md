# ปุยฝ้าย: โน้ตของรอบ phenomenal ฉบับเบา

Ambition: rich. HTML, CSS and plain JavaScript only. No 3D, no library, no network request except Google Fonts. Everything drawn in SVG and CSS.

## Step 2: three ideas

**A. One bath, start to finish ("หนึ่งคิวเป็นอย่างนี้")**
- Idea: the page is one grooming session. A muddy pup goes into the tub, gets bubbles, gets rinsed and comes out fluffy.
- Signature moment: a pinned tub scene. Scroll scrubs the pup from muddy to bubbles to rinse to fluffy, with the step name and the minutes beside it.
- Navigation: a bubble dock with a sliding bubble that sits on the step you are in, plus a sticker "จองคิว" button that stays in the header.
- Transition: wave edges that change colour from section to section, bubbles that leave the tub as the scene ends.
- Scroll: the pup, the bubbles, the shower drops and the sparkles are all driven by scroll position.
- Why this shop: bathing is the one thing the shop sells, and one tub with one pup shows "one groomer, one pet per slot" without saying it.

**B. A sticker sheet**
- Idea: the page is the shop's sticker sheet and each service is a sticker you peel off.
- Signature moment: peeling a sticker corner to reveal price and time.
- Navigation: sticker tabs along the page edge.
- Transition: the sheet turns over like a page of a sticker book.
- Scroll: stickers lift off the sheet one by one.
- Why this shop: the owner wants the look to match the shop's stickers. Weakness: peeling is a trick that hides the price the visitor came for, and it suits any sticker shop.

**C. The groomer's day clock**
- Idea: the page is one day of a single groomer, 10:00 to 19:00, one pet at a time.
- Signature moment: a marker travels along the day and each slot fills with the pet in the chair.
- Navigation: a time ruler you can jump along.
- Transition: the next slot slides in as the previous one finishes.
- Scroll: the marker, the clock and the slot card.
- Why this shop: it shows the single groomer and the no-overlap rule. Weakness: a schedule is a device, and it is dry until a pet is in it.

**Pick: A**, with C kept as the second scroll sequence. A is the only one where the picture itself carries what the shop does (a pet comes in dirty and leaves fluffy), so a phone visitor gets the point without reading. B hides the prices behind a trick. C alone is a timetable. A's second sequence uses C's marker, but it only answers "when is the groomer free", which the visitor needs after seeing what a bath is.

## Step 4: system

**Idea:** one bath, start to finish. **Signature moment:** the pinned tub scene, scrubbed by scroll.

### Type
| Role | Face | Where | Size |
|---|---|---|---|
| Display | Mitr (Google Fonts, OFL, has Thai) | h1 and h2 only, never below 32px | h1 clamp 64 to 144px, h2 clamp 32 to 56px, line height 1.4 |
| Text | Noto Sans Thai Looped (OFL) | everything a visitor reads to act: prices, times, labels, buttons, nav | 16px least, body 18px, prices 36px bold, line height 1.7 |

Fallback: `system-ui, sans-serif`. No letter spacing, no italics, no capitals styling. Animated text is split by word with `Intl.Segmenter('th')`, never by letter. Masks have padding below and above the line so the vowels and tone marks are not cut.

### Colour
| Name | Hex | Job |
|---|---|---|
| Ink | #3A2845 | text, outlines, hard shadows of the stickers |
| Cream | #FFF7EE | page and cards |
| Pink | #FFC2D4 | brand section, booking, soft fills |
| Pink button | #FF8FB1 | the "จองคิว" action only |
| Sky | #CFE6FF | water: bath scene, hours |
| Butter | #FFF0B0 | the cat, small highlights, hours markers |
| Muted ink | #5B4868 | second text |

Pairs, WCAG contrast ratio: ink on cream 12.6, ink on pink 8.9, ink on button pink 6.3, ink on sky 10.5, ink on butter 11.7, cream on ink 12.6, muted ink on cream 7.7, on sky 6.4, on pink 5.4, on butter 7.1. All pass AA (4.5 for text, 3 for large).

### Grid and spacing
12 columns, 1200px max width, 24px gutters (16px on a phone). Spacing steps 8, 16, 24, 40, 64, 96. Grid breaks on purpose: the round "ช่างคนเดียว" sticker overlaps the heading and the cards, the second column of cards drops 56px, each card has its own tilt, the hero pup is larger than its column.

### Sticker style
3px ink outline, hard offset shadow (6px 6px 0 ink), rounded 24px. Press moves the sticker onto its shadow.

### Motion (family from `reference/motion.md`)
Arrive `cubic-bezier(0.16, 1, 0.3, 1)`, leave `cubic-bezier(0.7, 0, 0.84, 0)`, move `cubic-bezier(0.65, 0, 0.35, 1)`, scroll-driven `linear`.

| What | Starts | Moves from and to | Time | Wait | Curve |
|---|---|---|---|---|---|
| Hero headline words | page load | up from behind the line, 110% to 0 | 700ms | 150ms + 70ms per word | arrive |
| Hero pup and cat | page load | pop up, scale .6 to 1 | 800ms | 450ms | arrive |
| Header and dock | page load | header down, dock up, 24px | 500ms | 900ms | arrive |
| Hero pup eyes | pointer | follow pointer, 5px | 120ms | none | move |
| Hero layers | scroll | pup up 0.12 of scroll, bubbles up 0.3 | scrubbed | none | linear |
| Hero bubbles | loop | float up and sway, behind the art only | 6 to 9s | staggered | move |
| Bath scene | scroll through 400vh | mud off, bubbles on, bubbles up and away, fluff and sparkles | scrubbed | none | linear |
| Bath step text | step changes | slide 28px and fade, out to the side it came from | 450ms | 0 | arrive in, leave out |
| Section headings | enter view | words up from behind the line | 600ms | 60ms per word | arrive |
| Service stickers | enter view | scale .85 and tilt in, then settle | 600ms | 90ms per card | arrive |
| Prices | enter view | count from 0 once | 900ms | with the card | arrive |
| Day marker, clock, slot fill | scroll through 300vh | marker along the bar, clock counts 10:00 to 19:00 | scrubbed | none | linear |
| Slot card | slot changes | pop, scale .94 to 1 | 300ms | 0 | arrive |
| Booking steps | enter view | rise 32px | 500ms | 80ms per step | arrive |
| Dock bubble | active section changes | slides sideways to the item | 350ms | 0 | move |
| Hover and press on buttons, stickers, dock | pointer or key | lift 3px or squash onto the shadow | 150ms | 0 | move |

Reduced motion: no pinning, no scrub, no loops, no reveal. The bath scene shows the finished fluffy pup with the four steps listed, the day shows the whole list of slots, prices are plain, hover changes colour and not position.

### Step 8: optional items, yes or no
- Icon set drawn for the site: yes. Dog, cat, scissors and spa in one outline weight, because the service cards need a picture and there are no photos.
- Drawn layer, self-drawing: yes, the pup, cat, tub and bubbles. No path draws itself: the idea is scrubbing, not drawing.
- Extra images from stock or generated: no. The brief says no photos, everything is code.
- 3D: no. A grooming shop wants a real photograph or a drawing, not a model, and the brief bans extra weight.
- Perspective and scale: no. The story is not about a place or a size.
- Ambient motion: yes, but only bubbles behind the hero art, which loop away from the text. The subject is alive. Off under reduced motion.
- Persistent elements: yes, two. The "จองคิว" button is the task. The dock shows the section you are in, checked at the centre of the screen.
- Floating elements: header and dock have a solid cream backing with an ink outline. The dock sits at the bottom with room left under the footer, and the header is 64px with the scroll margin matched.
- Custom cursor: no. It carries no meaning here.

### Files
`index.html`, `style.css`, `app.js`, `notes.md`. All data is made up: no phone number, no address.
