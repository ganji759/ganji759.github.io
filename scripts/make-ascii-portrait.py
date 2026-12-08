#!/usr/bin/env python3
"""Export the fastfetch ASCII portrait as data for the website hero.

    pip install "asciifetch[auto] @ git+https://github.com/ganji759/asciifetch"
    python3 scripts/make-ascii-portrait.py --src headshot.jpg

asciifetch (github.com/ganji759/asciifetch) builds the GitHub profile banner.
This script runs the same code with the banner's own settings: the automatic
head crop, the GrabCut cut-out, 92 columns, the tone curve, the dither and the
colours. So the hero shows the same portrait as the banner.

The glyphs are the banner's glyphs: all 95 printable ASCII characters in
regular and bold, sorted by their ink in Source Code Pro (the font that
asciifetch bundles). The page draws them in Source Code Pro too, so the hero
and the banner show the same portrait, glyph for glyph.

JSON shape (read by src/scripts/portrait.ts and Hero.astro):
  cols, rows   grid size
  aspect       cell height / cell width the grid was sampled for
  lines        rows of glyphs (space = empty cell)
  bold         one string per row, '1' for a bold glyph
  colors       one string per row, 6 hex chars per cell (000000 for empty)
  tones        one string per row, 1 hex digit per cell: 0 (dark) to f (light)
  ramp         glyphs for the scramble effects
  eyes         per eye, the [x, y] cells inside the eye box (for the blink)
  px           the gameboy style: 2 x 4 pixels per cell, one char per pixel,
               '0' (dark) to '3' (light) after a 4x4 ordered dither, ' ' empty
"""
import argparse, json, os

from PIL import Image, ImageFilter

try:
    from asciifetch.ascii_art import ascii_grid, build_ramp, ramp_color, tone_lut
    from asciifetch.config import Config
    from asciifetch.cv import resolve_crops, resolve_method
    from asciifetch.fonts import font_path
    from asciifetch.mask import default_cache_dir, file_hash, pixel_box, subject
except ImportError:
    raise SystemExit("Needs asciifetch with its 'auto' extra:\n"
                     '  pip install "asciifetch[auto] @ git+https://github.com/ganji759/asciifetch"')

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)

EYES = [(327, 262, 377, 296), (447, 241, 512, 276)]  # eye boxes in the source photo
PX, PY = 2, 4                                        # gameboy pixels per cell (about square)
BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]


def pixels(im):
    """Pillow 12 renamed getdata() to get_flattened_data()."""
    return list(im.get_flattened_data() if hasattr(im, "get_flattened_data") else im.getdata())


def toned_gray(crop, mask):
    """The tone steps of asciifetch's ascii_grid, at full size (for the gameboy pixels)."""
    sub = Image.new("RGB", crop.size)
    sub.paste(crop, (0, 0), mask)
    sub = sub.filter(ImageFilter.GaussianBlur(2))
    sub.paste(Image.new("RGB", crop.size), (0, 0), mask.point(lambda v: 255 - v))
    g0 = sub.convert("L")
    gray = Image.blend(g0, g0.filter(ImageFilter.FIND_EDGES), 0.18)
    head = [v for v, m in zip(pixels(gray), pixels(mask)) if m >= 128]
    mean = sum(head) / max(1, len(head))
    gamma = 0.75 if mean < 90 else 1.15 if mean > 170 else 0.95
    return gray.point(tone_lut(gray, mask, head_frac=0.70, plo=0.02, phi=0.95, gamma=gamma))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True, help="source headshot")
    ap.add_argument("--out", default=os.path.join(ROOT, "src", "data", "portrait.json"))
    ap.add_argument("--cache", default=default_cache_dir(), help="asciifetch mask cache")
    a = ap.parse_args()

    # The banner's settings: asciifetch's defaults, with the crop found from the face.
    cfg = Config(src=a.src)
    resolve_crops(cfg)
    method = resolve_method(cfg.mask_method)
    box = pixel_box(Image.open(a.src).size, cfg.portrait_crop)
    src_hash = file_hash(a.src)

    ramp = build_ramp(font_path("regular"), font_path("bold"), cfg.cell_w, cfg.cell_h, cfg.font_size)
    n = len(ramp)

    cols = cfg.portrait_cols
    rows, idx, colors, m = ascii_grid(
        a.src, box, cols, n, cfg.cell_w, cfg.cell_h, mask_k=cfg.mask_k, mask_width=cfg.mask_width,
        cache_dir=a.cache, src_hash=src_hash, method=method, even_light=cfg.even_light)

    lines, weights, hexes, tones = [], [], [], []
    for y in range(rows):
        line, wt, hx, tn = [], [], [], []
        for x in range(cols):
            i = y * cols + x
            ch, is_bold = ramp[idx[i]]
            if m[i] < 40 or ch == " ":
                line.append(" "), wt.append("0"), hx.append("000000"), tn.append("0")
                continue
            line.append(ch)
            wt.append("1" if is_bold else "0")
            hx.append("%02x%02x%02x" % ramp_color(idx[i], colors[i], n))
            tn.append("%x" % round(idx[i] / (n - 1) * 15))
        lines.append("".join(line)), weights.append("".join(wt))
        hexes.append("".join(hx)), tones.append("".join(tn))

    # Gameboy pixels: 4 shades, ordered dither (as the Game Boy Camera did).
    crop, mask = subject(a.src, box, k=cfg.mask_k, mw=cfg.mask_width, protect=None,
                         cache_dir=a.cache, src_hash=src_hash, method=method)
    pw, ph = cols * PX, rows * PY
    G = pixels(toned_gray(crop, mask).resize((pw, ph), Image.LANCZOS))
    GM = pixels(mask.resize((pw, ph), Image.LANCZOS))
    px = []
    for y in range(ph):
        row = []
        for x in range(pw):
            i = y * pw + x
            if GM[i] < 128:
                row.append(" ")
                continue
            # 0.88: the brightest skin dithers 2/3, so the head stays apart
            # from the light screen behind it.
            row.append(str(min(3, int(G[i] / 255 * 3 * 0.88 + (BAYER[y % 4][x % 4] + 0.5) / 16))))
        px.append("".join(row))

    # Eye cells: cell centres inside each eye box.
    bw, bh = box[2] - box[0], box[3] - box[1]
    eyes = []
    for x0, y0, x1, y1 in EYES:
        cells = []
        for y in range(rows):
            for x in range(cols):
                sx = box[0] + (x + 0.5) / cols * bw
                sy = box[1] + (y + 0.5) / rows * bh
                if x0 <= sx <= x1 and y0 <= sy <= y1 and lines[y][x] != " ":
                    cells.append([x, y])
        eyes.append(cells)

    # Trim empty rows and columns so the grid hugs the portrait.
    top = 0
    while lines and not lines[0].strip():
        for part in (lines, weights, hexes, tones):
            part.pop(0)
        top += 1
    while lines and not lines[-1].strip():
        for part in (lines, weights, hexes, tones):
            part.pop()
    left = min(len(l) - len(l.lstrip()) for l in lines if l.strip())
    right = max(len(l.rstrip()) for l in lines)
    lines = [l[left:right] for l in lines]
    weights = [w[left:right] for w in weights]
    hexes = [c[left * 6:right * 6] for c in hexes]
    tones = [t[left:right] for t in tones]
    px = [r[left * PX:right * PX] for r in px[top * PY:(top + len(lines)) * PY]]
    eyes = [[[x - left, y - top] for x, y in e] for e in eyes]

    # Scramble glyphs: the letters of the denser half of the ramp.
    scramble = "".join(dict.fromkeys(c for c, _ in ramp[n // 2:] if c.isalnum()))
    data = {"cols": right - left, "rows": len(lines), "aspect": round(cfg.cell_h / cfg.cell_w, 4),
            "lines": lines, "bold": weights, "colors": hexes, "tones": tones, "ramp": scramble,
            "eyes": eyes, "px": px}
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    with open(a.out, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    print(f"portrait {data['cols']}x{data['rows']}  {os.path.getsize(a.out) // 1024}KB  "
          f"crop {box}  eyes {[len(e) for e in eyes]} -> {a.out}")


if __name__ == "__main__":
    main()
