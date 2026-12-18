# Mellu.mate hero

Since 2026-12-18 the README hero, the six feature icons and the logo are AI-drawn, in one sticker style: chunky pastel shapes with deeper-coloured inner rims, small smiling faces, and a white die-cut border, on notebook grid paper.

The icons came first. `docs/art/icons.mjs` asks Nano Banana 3 on OpenRouter for each one, and `docs/art/icons.py` cuts them off their grey background and adds the sticker shadow. The first pass had dark outlines and gloss, so the prompt asks for flat fills, and the magnifying glass was redrawn once to keep its face on the handle.

Then the hero, so it matches them. `docs/art/hero.mjs` gives the models the icons as the style and the old code-drawn hero (`docs/art/hero-old.png`) as the layout. Nano Banana 3, Nano Banana Pro and GPT Image 2 each drew two drafts. All of them spelled the name right; Nano Banana Pro's first draft matched the icons best. `docs/art/hero.py` cuts it out once and lays it on light and dark grid paper, so both heroes are the same picture, and writes `social-preview.png` (1280x640) for GitHub's social preview setting.

The square logo (`logo.png`, 512x512, for the GitHub avatar) followed the same way: `hero.mjs --logo` gives Nano Banana Pro the new hero as the style and the old code-drawn logo (`docs/art/logo-old.png`) as the idea, a pencil leaning on a smiling sticky note, and `hero.py --logo` lays the one draft it took on rounded grid paper.

The icons, the hero and the logo cost $1.35 of OpenRouter credit together. `draw.py` and `render.sh` still draw the divider in code, and the old hero and logo as the references.

Earlier rounds, removed on 2026-10-15 and still in the git history: four AI scenes with a round mascot (concepts 1 to 4), four AI versions with the name in balloon letters (5 to 8), and concept 9 without faces (10). The AI versions drew some objects wrong and split the name over two lines.
