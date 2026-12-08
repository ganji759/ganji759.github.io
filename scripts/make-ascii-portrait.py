#!/usr/bin/env python3
"""Export the fastfetch ASCII portrait as data for the website hero.

    python3 scripts/make-ascii-portrait.py --src headshot.jpg --mask mask.png

The look follows the GitHub profile banner (github-profile/make-fastfetch-
banner.py): a tight head-and-collar crop, a sharpened photo, a tone curve set
on the head, and the banner's glyph ramp from sparse to dense. Each glyph
keeps the photo's own hue. The banner draws its highlights with shade blocks
(░ ▒ ▓ █); on a web page their dot patterns look like broken pixels, so here
the 4 lightest tones are inverse cells instead: a dark letter on a light
cell, as a terminal draws selected text (portrait.ts paints the cell).

Steps:
  1. Cut the person out. --mask is a white-on-black mask of the person, for
     example from rembg with the light u2net_human_seg model:
         rembg i -m u2net_human_seg -om headshot.jpg mask.png
     Without --mask the script runs rembg itself if it is installed.
  2. Crop head and collar, sharpen, stretch the tones to the head.
  3. Sample one tone per cell, pick a glyph by tone and keep the hue.

JSON shape (read by src/scripts/portrait.ts and Hero.astro):
  cols, rows   grid size
  aspect       cell height / cell width the grid was sampled for
  lines        rows of glyphs (space = empty cell)
  colors       one string per row, 6 hex chars per cell (000000 for empty)
  tones        one string per row, 1 hex digit per cell: the ramp step, 0-f
               (c-f: an inverse cell)
  ramp         the letter glyphs of the ramp, for scramble effects
  eyes         per eye, the [x, y] cells inside the eye box (for the blink)
  px           the gameboy style: 2 x 4 pixels per cell, one char per pixel,
               '0' (dark) to '3' (light) after a 4x4 ordered dither, ' ' empty

Needs Pillow. --font is JetBrains Mono (the page font), used to sort the
letters by how much ink each one has.
"""
import argparse, json, os

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)

ASPECT = 2.0667                          # cell height / width on the page
CROP = (272, 26, 736, 600)               # head, neck and collar (same as the GitHub banner)
EYES = [(327, 262, 377, 296), (447, 241, 512, 276)]  # eye boxes in the source photo
LETTERS = "|xzaUdQ&MW"                   # the GitHub banner's letters, sparse to dense
# Inverse cells for the 4 lightest tones. The letter is dark on a light cell,
# so a sparser letter leaves more light: dense to sparse.
INVERSE = ["W", "Q", "d", "z"]
PX, PY = 2, 4                            # gameboy pixels per cell (about square)
BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]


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


def glyph_ramp(font_path):
    """16 steps: blank, a dot, the 10 banner letters, then 4 inverse cells.
    The letters are sorted by their ink in the page font, so a darker tone
    always gets a sparser glyph."""
    f = ImageFont.truetype(font_path, 40)
    cw, ch = 24, round(24 * ASPECT)

    def ink(c):
        im = Image.new("L", (cw, ch))
        ImageDraw.Draw(im).text((cw / 2, ch / 2), c, font=f, fill=255, anchor="mm")
        return sum(im.get_flattened_data()) / (255.0 * cw * ch)

    return [" ", "."] + sorted(LETTERS, key=ink) + INVERSE


def tone_lut(gray, mask, head_frac=0.70, plo=0.02, phi=0.99, gamma=0.78, contrast=1.20):
    """A tone curve set on the head, so the face keeps its full range."""
    w, h = gray.size
    cut = int(h * head_frac) * w
    g, m = gray.get_flattened_data(), mask.get_flattened_data()
    vals = sorted(g[i] for i in range(cut) if m[i] >= 128)
    lo, hi = vals[int(len(vals) * plo)], vals[int(len(vals) * phi)]
    lut = []
    for i in range(256):
        v = max(0.0, (i - lo) / max(1, hi - lo)) ** gamma
        lut.append(max(0, min(255, int(255 * (0.5 + (min(1.0, v) - 0.5) * contrast)))))
    return lut


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True, help="source headshot")
    ap.add_argument("--mask", help="white-on-black person mask, same size as --src")
    ap.add_argument("--out", default=os.path.join(ROOT, "src", "data", "portrait.json"))
    ap.add_argument("--cols", type=int, default=52, help="grid width before trimming")
    ap.add_argument("--font", help="JetBrains Mono .ttf (found on the system if left out)")
    a = ap.parse_args()

    font = a.font or find_font(["JetBrainsMono-Regular.ttf", "JetBrainsMono[wght].ttf", "JetBrainsMono.ttf"])
    if not font:
        raise SystemExit("No JetBrains Mono found. Pass --font path/to/JetBrainsMono.ttf")

    src = Image.open(a.src).convert("RGB")
    mask = person_mask(src, a.mask)
    if mask.size != src.size:
        raise SystemExit(f"The mask is {mask.size}, the photo is {src.size}: they must match.")
    crop, mk = src.crop(CROP), mask.crop(CROP)
    cols = a.cols
    rows = round(cols * crop.height / crop.width / ASPECT)

    # Black out the background, sharpen, then black it out again (the
    # sharpen halo must not leak past the edge).
    sub = Image.new("RGB", crop.size)
    sub.paste(crop, (0, 0), mk)
    sub = sub.filter(ImageFilter.UnsharpMask(radius=4, percent=180, threshold=2))
    sub.paste(Image.new("RGB", crop.size), (0, 0), mk.point(lambda v: 255 - v))
    gray = sub.convert("L")

    toned = gray.point(tone_lut(gray, mk))
    L = toned.resize((cols, rows), Image.LANCZOS).get_flattened_data()
    C = ImageEnhance.Color(sub.resize((cols, rows), Image.LANCZOS)).enhance(1.25).get_flattened_data()
    M = mk.resize((cols, rows), Image.LANCZOS).get_flattened_data()

    ramp = glyph_ramp(font)
    n = len(ramp)
    lines, colors, tones = [], [], []
    for y in range(rows):
        row, hexes, tn = [], [], []
        for x in range(cols):
            i = y * cols + x
            k = min(n - 1, L[i] * n // 256)
            if M[i] < 40 or k == 0:
                row.append(" "), hexes.append("000000"), tn.append("0")
                continue
            # The hue at an even brightness: the glyph carries the tone.
            r, g, b = C[i]
            gain = min(1.45, 205 / max(r, g, b, 1))
            row.append(ramp[k])
            hexes.append("%02x%02x%02x" % tuple(min(255, int(v * gain)) for v in (r, g, b)))
            tn.append("%x" % k)
        lines.append("".join(row))
        colors.append("".join(hexes))
        tones.append("".join(tn))

    # Gameboy pixels: 4 shades, ordered dither (as the Game Boy Camera did).
    pw, ph = cols * PX, rows * PY
    G = toned.resize((pw, ph), Image.LANCZOS).get_flattened_data()
    GM = mk.resize((pw, ph), Image.LANCZOS).get_flattened_data()
    px = []
    for y in range(ph):
        row = []
        for x in range(pw):
            i = y * pw + x
            if GM[i] < 128:
                row.append(" ")
                continue
            v = G[i] / 255
            # 0.88: the brightest skin dithers 2/3, so the head stays apart
            # from the light screen behind it.
            row.append(str(min(3, int(v * 3 * 0.88 + (BAYER[y % 4][x % 4] + 0.5) / 16))))
        px.append("".join(row))

    # Eye cells: cell centres inside each eye box.
    eyes = []
    for x0, y0, x1, y1 in EYES:
        cells = []
        for y in range(rows):
            for x in range(cols):
                sx = CROP[0] + (x + 0.5) / cols * crop.width
                sy = CROP[1] + (y + 0.5) / rows * crop.height
                if x0 <= sx <= x1 and y0 <= sy <= y1 and lines[y][x] != " ":
                    cells.append([x, y])
        eyes.append(cells)

    # Trim empty rows and columns so the grid hugs the portrait.
    top = 0
    while lines and not lines[0].strip():
        lines.pop(0), colors.pop(0), tones.pop(0)
        top += 1
    while lines and not lines[-1].strip():
        lines.pop(), colors.pop(), tones.pop()
    left = min(len(l) - len(l.lstrip()) for l in lines if l.strip())
    right = max(len(l.rstrip()) for l in lines)
    lines = [l[left:right].ljust(right - left) for l in lines]
    colors = [c[left * 6:right * 6] for c in colors]
    tones = [t[left:right] for t in tones]
    px = [r[left * PX:right * PX] for r in px[top * PY:(top + len(lines)) * PY]]
    eyes = [[[x - left, y - top] for x, y in e] for e in eyes]

    letters = []
    for c in ramp[2:2 + 10]:
        if c not in letters:
            letters.append(c)
    data = {"cols": right - left, "rows": len(lines), "aspect": ASPECT, "lines": lines,
            "colors": colors, "tones": tones, "ramp": "".join(letters), "eyes": eyes, "px": px}
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    with open(a.out, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    print(f"portrait {data['cols']}x{data['rows']}  {os.path.getsize(a.out) // 1024}KB  "
          f"eyes {[len(e) for e in eyes]} -> {a.out}")


if __name__ == "__main__":
    main()
