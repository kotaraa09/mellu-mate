"""Lays the AI-drawn hero on notebook paper, light and dark, plus the social preview card.

Usage: python docs/art/hero.py <picked.png>
       python docs/art/hero.py --sheet <raw-dir>   (the icons on grey, hero.mjs's style reference)
       python docs/art/hero.py --logo <picked.png>  (the square logo, 512x512, round corners)
<picked.png> is the draft from hero.mjs you chose, after checking its spelling. The banner is
cut off its grey background once and laid on the same grid paper draw.py used, so the light
and dark heroes are the same picture. Writes docs/assets/hero-light.png, hero-dark.png
(1640x820, shown at 820 wide) and social-preview.png (1280x640, for the repository settings).
"""
import os
import sys
from PIL import Image, ImageDraw
from icons import assets, cutout, shadow

W, H = 1640, 820
THEMES = {  # paper, grid lines, shadow colour, shadow opacity: as in draw.py
    'light': ((255, 250, 242), (227, 236, 247), (184, 176, 216), 0.35),
    'dark': ((39, 36, 51), (53, 49, 72), (14, 12, 22), 0.55),
}
CELL = 41    # draw.py's 32 px grid, at 1640 wide


def paper(theme):
    bg, line, _, _ = THEMES[theme]
    im = Image.new('RGBA', (W, H), bg + (255,))
    d = ImageDraw.Draw(im)
    for x in range(0, W, CELL):
        d.line([(x, 0), (x, H)], fill=line, width=2)
    for y in range(0, H, CELL):
        d.line([(0, y), (W, y)], fill=line, width=2)
    return im


def small(im):
    # Flat pastel art fits in 256 colours, which halves the file, as render.sh did.
    return im.quantize(256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG)


def main(src):
    art = cutout(src)
    scale = min((W * 0.94) / art.width, (H * 0.9) / art.height)
    art = art.resize((round(art.width * scale), round(art.height * scale)), Image.LANCZOS)
    at = ((W - art.width) // 2, (H - art.height) // 2 - 4)
    for theme, (_, _, colour, opacity) in THEMES.items():
        im = paper(theme)
        im.alpha_composite(shadow(art, (W, H), at, colour, opacity, blur=0.004, drop=0.004))
        im = im.convert('RGB')
        small(im).save(os.path.join(assets, f'hero-{theme}.png'), optimize=True)
        print(f'docs/assets/hero-{theme}.png', im.size)
        if theme == 'light':
            card = im.resize((1280, 640), Image.LANCZOS)
            small(card).save(os.path.join(assets, 'social-preview.png'), optimize=True)
            print('docs/assets/social-preview.png', card.size)


def logo(src):
    # Drawn at twice the size, then shrunk, like render.sh: draw.py's 40 px grid, 112 px corners.
    s = 1024
    im = Image.new('RGBA', (s, s), THEMES['light'][0] + (255,))
    d = ImageDraw.Draw(im)
    for v in range(0, s, 80):
        d.line([(v, 0), (v, s)], fill=THEMES['light'][1], width=3)
        d.line([(0, v), (s, v)], fill=THEMES['light'][1], width=3)
    art = cutout(src)
    scale = (s * 0.8) / max(art.size)
    art = art.resize((round(art.width * scale), round(art.height * scale)), Image.LANCZOS)
    at = ((s - art.width) // 2, (s - art.height) // 2 - 6)
    im.alpha_composite(shadow(art, (s, s), at, THEMES['light'][2], THEMES['light'][3], blur=0.008, drop=0.008))
    mask = Image.new('L', (s, s), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, s - 1, s - 1), radius=224, fill=255)
    im.putalpha(mask)
    im = im.resize((512, 512), Image.LANCZOS)
    im.save(os.path.join(assets, 'logo.png'), optimize=True)
    print('docs/assets/logo.png', im.size)


def sheet(raw):
    names = ['asks', 'plans', 'checks', 'remembers', 'protects', 'cost']
    out = Image.new('RGBA', (900, 600), (128, 128, 128, 255))
    for i, n in enumerate(names):
        out.alpha_composite(Image.open(os.path.join(assets, f'icon-{n}.png')), ((i % 3) * 300 + 22, (i // 3) * 300 + 22))
    os.makedirs(raw, exist_ok=True)
    out.convert('RGB').save(os.path.join(raw, 'style-sheet.png'))


if __name__ == '__main__':
    if len(sys.argv) == 3 and sys.argv[1] == '--sheet':
        sys.exit(sheet(sys.argv[2]))
    if len(sys.argv) == 3 and sys.argv[1] == '--logo':
        sys.exit(logo(sys.argv[2]))
    if len(sys.argv) != 2:
        sys.exit('usage: python docs/art/hero.py <picked.png>')
    main(sys.argv[1])
