#!/usr/bin/env python3
"""Draw public/social-card.png (1200x630), the link preview image.

    python3 scripts/make-social-card.py --fonts DIR

Left: the fastfetch prompt, the name, the role and focus, the green swatch
strip. Right: the ASCII portrait from src/data/portrait.json, drawn the way
the page draws it (glyphs over a soft fill of their own colour).

--fonts is a folder with InstrumentSerif-Regular.ttf and JetBrainsMono.ttf
(both OFL, from github.com/google/fonts).
"""
import argparse, json, os

from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
W, H = 1200, 630
BG = (12, 18, 16)
FG = (236, 243, 238)
MUTED = (154, 172, 161)
GREEN = (95, 211, 141)
MINT = (159, 232, 193)
SWATCHES = [(23, 34, 28), (95, 211, 141), (159, 232, 193), (47, 191, 122), (168, 214, 114),
            (159, 191, 166), (74, 157, 107), (236, 243, 238)]
FILL = 0.45


def mono(fonts, size, weight="Regular"):
    f = ImageFont.truetype(os.path.join(fonts, "JetBrainsMono.ttf"), size)
    try:
        f.set_variation_by_name(weight)
    except Exception:
        pass
    return f


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--fonts", required=True)
    ap.add_argument("--out", default=os.path.join(ROOT, "public", "social-card.png"))
    a = ap.parse_args()

    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    serif = ImageFont.truetype(os.path.join(a.fonts, "InstrumentSerif-Regular.ttf"), 92)
    m20, m22 = mono(a.fonts, 20), mono(a.fonts, 22)
    m20b = mono(a.fonts, 20, "SemiBold")

    x = 72
    d.text((x, 144), "kwaba@fedora", font=m20b, fill=GREEN)
    w = d.textlength("kwaba@fedora", font=m20b)
    d.text((x + w, 144), ":", font=m20, fill=MUTED)
    w += d.textlength(":", font=m20)
    d.text((x + w, 144), "~", font=m20b, fill=MINT)
    w += d.textlength("~", font=m20b)
    d.text((x + w, 144), "$ fastfetch", font=m20, fill=MUTED)
    d.text((x - 4, 190), "Pacifique Mugisho", font=serif, fill=FG)
    d.text((x, 312), "ai/ml engineer · pytorch ambassador", font=m22, fill=MUTED)
    for i, line in enumerate(["edge ai · llm fine-tuning · ai agents", "computer vision · geospatial ml"]):
        y = 376 + i * 33
        d.text((x, y), "›", font=m20, fill=GREEN)
        d.text((x + 24, y), line, font=m20, fill=FG)
    for i, c in enumerate(SWATCHES):
        d.rectangle((x + i * 44, 474, x + (i + 1) * 44 - 1, 489), fill=c)
    d.text((x, 566), "kampala, uganda · EAT", font=m20, fill=MUTED)

    # Portrait, right side.
    p = json.load(open(os.path.join(ROOT, "src", "data", "portrait.json"), encoding="utf-8"))
    cw = 5.8
    chh = cw * p["aspect"]
    pw, ph = p["cols"] * cw, p["rows"] * chh
    ox, oy = W - 64 - pw, (H - 40 - ph) / 2
    glyph = mono(a.fonts, cw / 0.6)
    for y, (line, cols) in enumerate(zip(p["lines"], p["colors"])):
        for cx, ch in enumerate(line):
            if ch == " ":
                continue
            col = tuple(int(cols[cx * 6 + k * 2:cx * 6 + k * 2 + 2], 16) for k in range(3))
            fill = tuple(int(b * (1 - FILL) + c * FILL) for b, c in zip(BG, col))
            x0, y0 = ox + cx * cw, oy + y * chh
            d.rectangle((round(x0), round(y0), round(x0 + cw) - 1, round(y0 + chh) - 1), fill=fill)
            d.text((x0 + cw / 2, y0 + chh / 2), ch, font=glyph, fill=col, anchor="mm")
    gh = "github.com/ganji759"
    d.text((W - 72 - d.textlength(gh, font=m20), 566), gh, font=m20, fill=MUTED)

    img.save(a.out, optimize=True)
    print(f"{os.path.getsize(a.out) // 1024} KB -> {a.out}")


if __name__ == "__main__":
    main()
