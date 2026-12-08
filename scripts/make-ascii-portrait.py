#!/usr/bin/env python3
"""Export the fastfetch ASCII portrait as data for the website hero.

    python3 scripts/make-ascii-portrait.py --src headshot.jpg --mask mask.png

The page draws each glyph on a canvas over a soft fill of the same colour
(see src/scripts/portrait.ts). At 5 px a cell, glyph density alone has too
little range to show a face, so the colour carries the tones: each cell
keeps the photo's own hue (skin, suit, tie), with its brightness set by the
stretched tone. --palette green gives a green-only version instead.

Steps:
  1. Cut the person out. --mask is a white-on-black mask of the person, for
     example from rembg with the light u2net_human_seg model:
         rembg i -m u2net_human_seg -om headshot.jpg mask.png
     Without --mask the script runs rembg itself if it is installed.
  2. Crop head and shoulders, stretch the tones to the range of the head.
  3. Sample one tone per cell; pick a glyph by density and a green by tone.

JSON shape (unchanged, read by portrait.ts and Hero.astro):
  cols, rows   grid size
  aspect       cell height / cell width the grid was sampled for
  lines        rows of glyphs (space = empty cell)
  colors       one string per row, 6 hex chars per cell (000000 for empty)
  ramp         glyphs from light to dense, for scramble effects

Needs Pillow and numpy. --font is JetBrains Mono (the page font), used to
measure how much ink each glyph has.
"""
import argparse, json, os

import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)

ASPECT = 2.0667                          # cell height / width on the page
CROP = (170, 20, 830, 760)               # head and shoulders in the source photo
GLYPHS = " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$"
# --palette green: tone to colour, deep green, site green, mint, white.
STOPS = [(0.0, (22, 58, 40)), (0.35, (47, 140, 90)), (0.65, (95, 211, 141)),
         (0.85, (159, 232, 193)), (1.0, (240, 248, 242))]


def find_font(names):
    dirs = [HERE, "/usr/share/fonts", "/usr/local/share/fonts", "/Library/Fonts",
            os.path.expanduser("~/.local/share/fonts"), os.path.expanduser("~/.fonts"), r"C:\Windows\Fonts"]
    for root in dirs:
        for dirpath, _, files in os.walk(root) if os.path.isdir(root) else ():
            for n in names:
                if n in files:
                    return os.path.join(dirpath, n)
    return None


def person_mask(src, mask_path):
    if mask_path:
        return Image.open(mask_path).convert("L")
    try:
        from rembg import new_session, remove
    except ImportError:
        raise SystemExit("Give --mask, or install rembg (pip install 'rembg[cpu]').")
    return remove(src, session=new_session("u2net_human_seg"), only_mask=True).convert("L")


def glyph_ramp(font_path, n=16):
    """n glyphs from sparse to dense, by measured ink coverage."""
    f = ImageFont.truetype(font_path, 40)
    cw, ch = 24, int(24 * ASPECT)

    def ink(c):
        im = Image.new("L", (cw, ch))
        ImageDraw.Draw(im).text((cw / 2, ch / 2), c, font=f, fill=255, anchor="mm")
        return np.asarray(im).mean()

    cov = sorted((ink(c), c) for c in set(GLYPHS))
    top = cov[-1][0]
    return [min(cov, key=lambda kv: abs(kv[0] - top * (0.06 + 0.94 * k / (n - 1))))[1] for k in range(n)]


def green(t):
    for (t0, c0), (t1, c1) in zip(STOPS, STOPS[1:]):
        if t <= t1:
            k = (t - t0) / (t1 - t0)
            return tuple(int(a + (b - a) * k) for a, b in zip(c0, c1))
    return STOPS[-1][1]


def natural(rgb, t, sat=1.1, floor=0.08):
    """The photo's hue, a little more saturated, at a brightness set by tone t."""
    m = rgb.mean()
    c = m + (rgb - m) * sat
    c = np.clip(c / max(c.max(), 1e-3) * (floor + (1 - floor) * t), 0, 1)
    return tuple(int(v * 255) for v in c)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True, help="source headshot")
    ap.add_argument("--mask", help="white-on-black person mask, same size as --src")
    ap.add_argument("--out", default=os.path.join(ROOT, "src", "data", "portrait.json"))
    ap.add_argument("--cols", type=int, default=75, help="grid width before trimming")
    ap.add_argument("--font", help="JetBrains Mono .ttf (found on the system if left out)")
    ap.add_argument("--palette", choices=["natural", "green"], default="natural")
    a = ap.parse_args()

    font = a.font or find_font(["JetBrainsMono-Regular.ttf", "JetBrainsMono[wght].ttf", "JetBrainsMono.ttf",
                                "SourceCodePro-Regular.otf"])
    if not font:
        raise SystemExit("No monospace font found. Pass --font path/to/JetBrainsMono.ttf")

    src = Image.open(a.src).convert("RGB")
    mask = person_mask(src, a.mask)
    im, mk = src.crop(CROP), mask.crop(CROP)
    cols = a.cols
    rows = round(cols * im.height / im.width / ASPECT)

    # Stretch tones to the head (top 55% of the crop), not the white shirt.
    L = np.asarray(im.convert("L")).astype(float) / 255
    M = np.asarray(mk).astype(float) / 255
    head = int(L.shape[0] * 0.55)
    v = L[:head][M[:head] > 0.5]
    lo, hi = np.percentile(v, 2), np.percentile(v, 97)
    T = Image.fromarray((np.clip((L - lo) / (hi - lo), 0, 1) * 255).astype(np.uint8))
    T = np.asarray(T.resize((cols, rows), Image.LANCZOS)).astype(float) / 255
    Mc = np.asarray(mk.resize((cols, rows), Image.LANCZOS)).astype(float) / 255
    RGB = np.asarray(im.resize((cols, rows), Image.LANCZOS)).astype(float) / 255

    ramp = glyph_ramp(font)
    n = len(ramp)
    lines, colors = [], []
    for y in range(rows):
        row, hexes = [], []
        for x in range(cols):
            if Mc[y, x] < 0.45:
                row.append(" ")
                hexes.append("000000")
                continue
            t = T[y, x]
            c = ramp[min(n - 1, int(t * n))]
            row.append(ramp[1] if c == " " else c)
            hexes.append("%02x%02x%02x" % (green(t) if a.palette == "green" else natural(RGB[y, x], t)))
        lines.append("".join(row))
        colors.append("".join(hexes))

    # Trim empty rows and columns so the grid hugs the portrait.
    while lines and not lines[0].strip():
        lines.pop(0); colors.pop(0)
    while lines and not lines[-1].strip():
        lines.pop(); colors.pop()
    left = min(len(l) - len(l.lstrip()) for l in lines if l.strip())
    right = max(len(l.rstrip()) for l in lines)
    lines = [l[left:right].ljust(right - left) for l in lines]
    colors = [c[left * 6:right * 6].ljust((right - left) * 6, "0") for c in colors]

    seen = []
    for c in ramp:
        if c.strip() and c not in seen:
            seen.append(c)
    data = {"cols": right - left, "rows": len(lines), "aspect": ASPECT,
            "lines": lines, "colors": colors, "ramp": "".join(seen)}
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    with open(a.out, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    print(f"portrait {data['cols']}x{data['rows']}  {os.path.getsize(a.out) // 1024}KB -> {a.out}")


if __name__ == "__main__":
    main()
