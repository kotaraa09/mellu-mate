# Motion

Read this at step 4, before you write the motion lines of the direction, and again at step 9.

## Three directions, three curves

| What happens | How it moves | CSS |
|---|---|---|
| Something arrives | fast, then settles | `cubic-bezier(0.16, 1, 0.3, 1)` |
| Something leaves | slow, then gone | `cubic-bezier(0.7, 0, 0.84, 0)` |
| Something goes from one place to another | eases at both ends | `cubic-bezier(0.65, 0, 0.35, 1)` |
| It follows the scroll, or turns for ever | evenly | `linear` |

These are one family. Change the numbers to suit the idea (heavy stone, light paper), but
change all of them together.

## How long

| | Time |
|---|---|
| A press or a hover | 100 to 200 ms |
| A menu, a card, a panel | 200 to 400 ms |
| A headline or a large picture | 400 to 800 ms |
| The signature moment, or a whole scene | 800 to 2,000 ms |

Leaving takes about two thirds of the time arriving took. Twice the distance takes a third to
a half longer, not twice as long.

## Several things at once

- A list arrives one by one, 40 to 80 ms apart. A dense grid: 20 to 40 ms.
- The whole group is in place within 800 ms, however many there are. With 30 items, shorten
  the gap, or bring them in by row.
- At any moment, about a third of what is on screen moves. The rest holds still, so the eye
  knows where to look.
- Give things that arrive together slightly different lengths. Identical ones look mechanical.

## How things arrive

Choose by what the thing is. Not everything fades in, and nothing grows out of a dot.

- Text slides up from behind an edge, by line or by word. Thai and other scripts with marks:
  by word only.
- A picture is uncovered, or moves inside its frame while the frame stays.
- A drawing draws itself. A number counts, once. An object turns to face the visitor.
- What came in from the left leaves to the left. A panel goes back where it came from.

Fade alone is for what should not be noticed.

## Before you build

Write the motion plan in `design/tokens.md`, one row for each thing that moves:

| What | What starts it | Moves from and to | Time | Wait | Curve |
|---|---|---|---|---|---|

Sketch three different openings in one line each, and pick the one no other brand could use.
If the opening would suit a bank and a bakery alike, it is not the one.

## After you build

Check each row against the page: `getComputedStyle(el)` gives the transition's time and
curve. For a scroll scene, stop at four places and look at each picture. Then:

- Only `transform` and `opacity` move. `width`, `height`, `top` and `margin` make a phone stutter.
- A press answers within 100 ms, even when what it starts takes longer.
- Nothing that loops sits beside text someone has to read.
- With reduced motion, everything is in its final place, and nothing is missing.

## Photographs or 3D

The kind of business decides. A bakery, a cafe, a guesthouse, a clinic or a clothes shop: real
photographs of the place and the things. Nobody wants a 3D croissant. Hardware, games,
software and anything people cannot photograph: 3D or a shader can be the best picture of it.

In Three.js, read the version that is installed (`node_modules/three/package.json`) and write
for that one. Much of what you remember is older: use `renderer.setAnimationLoop`, set
`outputColorSpace`, and import it as a module.
