"""Cuts the README's feature icons out of their grey background, into docs/assets/.

Usage: python docs/art/icons.py <raw-dir>
<raw-dir> holds the model's pictures from icons.mjs, one <name>.png each. Every sticker has a
white border on flat grey, so a flood fill from the corners finds the background. Each edge
pixel is a mix of white and grey, and its share of white becomes its opacity, so the border
stays smooth on GitHub's light and dark themes alike.
Also writes social-preview.png (1280x640) from the code-drawn hero, for the repository's
settings, so the name on it is real lettering.
"""
import os
import sys
from PIL import Image, ImageDraw, ImageFilter

NAMES = ['asks', 'plans', 'checks', 'remembers', 'protects', 'cost']
SIZE = 256        # shown at 96 px, so this is sharp on a high-density screen
TOLERANCE = 60    # how far from the corner grey a pixel may be and still count as background
here = os.path.dirname(os.path.abspath(__file__))
assets = os.path.join(here, '..', 'assets')


def cut(src):
    im = Image.open(src).convert('RGB')
    w, h = im.size
    bg = im.getpixel((2, 2))
    marker = (255, 0, 255)
    filled = im.copy()
    for corner in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]:
        if filled.getpixel(corner) != marker:
            ImageDraw.floodfill(filled, corner, marker, thresh=TOLERANCE)
    out = im.convert('RGBA')
    px, fx = out.load(), filled.load()
    grey = sum(bg) / 3
    for y in range(h):
        for x in range(w):
            if fx[x, y] == marker:
                px[x, y] = (255, 255, 255, 0)
                continue
            # An edge pixel next to the background: unmix it from the grey behind it.
            near = any(0 <= x + dx < w and 0 <= y + dy < h and fx[x + dx, y + dy] == marker
                       for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))
            if near:
                lum = sum(px[x, y][:3]) / 3
                a = max(0.0, min(1.0, (lum - grey) / (255 - grey)))
                px[x, y] = (255, 255, 255, round(a * 255))
    box = out.getbbox()
    out = out.crop(box)
    side = round(max(out.size) * 1.08)
    square = Image.new('RGBA', (side, side), (255, 255, 255, 0))
    at = ((side - out.width) // 2, (side - out.height) // 2 - round(side * 0.012))
    # The hero's sticker shadow (draw.py: #B8B0D8 at 0.35, blurred, a little below), so a
    # white border still shows on a white page.
    shade = Image.new('RGBA', (side, side), (184, 176, 216, 0))
    alpha = Image.new('L', (side, side), 0)
    alpha.paste(out.getchannel('A').point(lambda v: round(v * 0.35)), (at[0], at[1] + round(side * 0.02)))
    shade.putalpha(alpha.filter(ImageFilter.GaussianBlur(side * 0.015)))
    square.alpha_composite(shade)
    square.alpha_composite(out, at)
    return square.resize((SIZE, SIZE), Image.LANCZOS)


def main(raw):
    for name in NAMES:
        icon = cut(os.path.join(raw, f'{name}.png'))
        dst = os.path.join(assets, f'icon-{name}.png')
        icon.save(dst, optimize=True)
        print(f'docs/assets/icon-{name}.png', icon.size)
    hero = Image.open(os.path.join(assets, 'hero-light.png')).convert('RGB').resize((1280, 640), Image.LANCZOS)
    hero.save(os.path.join(assets, 'social-preview.png'), optimize=True)
    print('docs/assets/social-preview.png', hero.size)


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit('usage: python docs/art/icons.py <raw-dir>')
    main(sys.argv[1])
