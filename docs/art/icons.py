"""Cuts the README's feature icons out of their grey background, into docs/assets/.

Usage: python docs/art/icons.py <raw-dir>
<raw-dir> holds the model's pictures from icons.mjs, one <name>.png each. The stickers sit on
flat grey, so a flood fill from the corners finds the background. Each pixel on the edge is a
mix of the sticker and the grey behind it, so cutout() works out how much of it is sticker and
keeps that much, which keeps the edges smooth on GitHub's light and dark themes alike.
hero.py uses cutout() and shadow() too.
"""
import os
import sys
from PIL import Image, ImageDraw, ImageFilter

NAMES = ['asks', 'plans', 'checks', 'remembers', 'protects', 'cost']
SIZE = 256        # shown at 96 px, so this is sharp on a high-density screen
TOLERANCE = 60    # how far from the corner grey a pixel may be and still count as background
here = os.path.dirname(os.path.abspath(__file__))
assets = os.path.join(here, '..', 'assets')


def cutout(src):
    """The picture at src with its flat background made transparent, cropped to what is left."""
    im = Image.open(src).convert('RGB')
    w, h = im.size
    g = im.getpixel((2, 2))
    marker = (255, 0, 255)
    filled = im.copy()
    for corner in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]:
        if filled.getpixel(corner) != marker:
            ImageDraw.floodfill(filled, corner, marker, thresh=TOLERANCE)
    out = im.convert('RGBA')
    px, fx = out.load(), filled.load()
    bg = lambda x, y: not (0 <= x < w and 0 <= y < h) or fx[x, y] == marker
    edges = []
    for y in range(h):
        for x in range(w):
            if fx[x, y] == marker:
                px[x, y] = (0, 0, 0, 0)
            elif bg(x + 1, y) or bg(x - 1, y) or bg(x, y + 1) or bg(x, y - 1):
                edges.append((x, y))
    edge = set(edges)
    for x, y in edges:
        # The sticker's own colour, from the pixels just inside the edge.
        inner = [px[x + dx, y + dy][:3] for dx in (-2, -1, 0, 1, 2) for dy in (-2, -1, 0, 1, 2)
                 if not bg(x + dx, y + dy) and (x + dx, y + dy) not in edge]
        if not inner:
            continue
        f = [sum(c[i] for c in inner) / len(inner) for i in range(3)]
        c = px[x, y][:3]
        d = [f[i] - g[i] for i in range(3)]
        norm = sum(v * v for v in d)
        a = 1.0 if norm < 1 else max(0.0, min(1.0, sum((c[i] - g[i]) * d[i] for i in range(3)) / norm))
        px[x, y] = (round(f[0]), round(f[1]), round(f[2]), round(a * 255))
    return out.crop(out.getbbox())


def shadow(art, size, at, colour=(184, 176, 216), opacity=0.35, blur=0.015, drop=0.02):
    """The hero's sticker shadow under art, on a transparent canvas of size. draw.py's light
    paper uses #B8B0D8 at 0.35; the dark paper uses a near-black at 0.55."""
    unit = max(size)
    canvas = Image.new('RGBA', size, colour + (0,))
    alpha = Image.new('L', size, 0)
    alpha.paste(art.getchannel('A').point(lambda v: round(v * opacity)), (at[0], at[1] + round(unit * drop)))
    canvas.putalpha(alpha.filter(ImageFilter.GaussianBlur(unit * blur)))
    canvas.alpha_composite(art, at)
    return canvas


def icon(src):
    art = cutout(src)
    side = round(max(art.size) * 1.08)
    at = ((side - art.width) // 2, (side - art.height) // 2 - round(side * 0.012))
    return shadow(art, (side, side), at).resize((SIZE, SIZE), Image.LANCZOS)


def main(raw):
    for name in NAMES:
        out = icon(os.path.join(raw, f'{name}.png'))
        out.save(os.path.join(assets, f'icon-{name}.png'), optimize=True)
        print(f'docs/assets/icon-{name}.png', out.size)


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit('usage: python docs/art/icons.py <raw-dir>')
    main(sys.argv[1])
