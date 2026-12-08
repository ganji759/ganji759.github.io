#!/usr/bin/env python3
"""Draw one green "fluted glass" cover per project for the folder cards.

    python3 scripts/make-project-covers.py --fonts DIR

Each cover is 1200x750 WebP in public/projects/<slug>.webp:
  1. a flat composition of green and white shapes (seeded by the slug,
     so a cover is stable between runs),
  2. seen through ribbed glass: vertical flutes that refract and shade it,
  3. a frosted glass plate with the project title and its kind.

No network, no browser: only Pillow and numpy. --fonts is a folder with
InstrumentSerif-Regular.ttf and JetBrainsMono.ttf (both OFL, from
github.com/google/fonts).
"""
import argparse, hashlib, os, random, re

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
W, H = 1200, 750

# The site's greens (dark theme values) and white.
GREENS = {
    "green": (95, 211, 141),
    "mint": (159, 232, 193),
    "emerald": (47, 191, 122),
    "lime": (168, 214, 114),
    "sage": (159, 191, 166),
    "forest": (74, 157, 107),
}
WHITE = (236, 243, 238)
KIND_LABEL = {"llm": "agents & llms", "edge": "edge ai", "vision": "vision", "geo": "geospatial", "physics": "physics-ml"}


def read_projects():
    """Pull slug, title and kind out of src/data/projects.ts."""
    src = open(os.path.join(ROOT, "src", "data", "projects.ts"), encoding="utf-8").read()
    out = []
    for m in re.finditer(r"slug: '([^']+)',\s*kind: \[([^\]]*)\],\s*title: '([^']+)'", src):
        kinds = re.findall(r"'([^']+)'", m.group(2))
        out.append({"slug": m.group(1), "kind": kinds, "title": m.group(3)})
    if not out:
        raise SystemExit("No projects found in src/data/projects.ts")
    return out


def base_scene(rng, main, second):
    """Flat shapes on a deep green field. The glass does the rest."""
    img = Image.new("RGB", (W, H))
    top, bottom = np.array((8, 26, 18)), np.array((14, 44, 30))
    t = np.linspace(0, 1, H)[:, None, None]
    img = Image.fromarray((top * (1 - t) + bottom * t).repeat(W, axis=1).astype(np.uint8))
    d = ImageDraw.Draw(img)
    # Big disc, a ring, bars and a few small dots: a different layout per seed.
    cx, cy, r = rng.randint(250, 950), rng.randint(150, 600), rng.randint(190, 300)
    d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=main)
    rx, ry, rr = rng.randint(100, 1100), rng.randint(80, 670), rng.randint(110, 200)
    d.ellipse((rx - rr, ry - rr, rx + rr, ry + rr), outline=second, width=rng.randint(26, 44))
    for _ in range(rng.randint(2, 3)):
        y = rng.randint(40, 700)
        x0 = rng.randint(-100, 500)
        d.rounded_rectangle((x0, y, x0 + rng.randint(350, 800), y + rng.randint(22, 46)), radius=20,
                            fill=rng.choice([WHITE, second, main]))
    for _ in range(rng.randint(3, 6)):
        x, y, s = rng.randint(0, W), rng.randint(0, H), rng.randint(18, 46)
        d.ellipse((x - s, y - s, x + s, y + s), fill=rng.choice([WHITE, second]))
    # Soft edges: through ribbed glass a photo reads as smooth colour fields.
    return img.filter(ImageFilter.GaussianBlur(26))


def flute(img, width=60, power=1.45):
    """Ribbed glass: each vertical flute is a small cylinder lens."""
    a = np.asarray(img).astype(np.float32)
    x = np.arange(W)
    k = x // width
    u = (x % width) / width - 0.5                     # -0.5 .. 0.5 inside a flute
    sx = np.clip((k * width + width / 2 - u * width * power).astype(int), 0, W - 1)
    out = a[:, sx, :]
    shade = 0.86 + 0.20 * np.cos(u * np.pi) ** 2      # bright centre, darker edges
    edge = np.where(u > 0.47, 1.18, np.where(u < -0.47, 0.9, 1.0))  # thin light and shadow at each rib
    out = out * (shade * edge)[None, :, None]
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))


def fit_title(title, font_path, max_w, max_lines=2, start=104, floor=58):
    """Largest size where the title fits in at most two lines."""
    for size in range(start, floor - 1, -4):
        f = ImageFont.truetype(font_path, size)
        words, lines, cur = title.split(), [], ""
        for w in words:
            test = (cur + " " + w).strip()
            if f.getlength(test) <= max_w:
                cur = test
            else:
                lines.append(cur)
                cur = w
        lines.append(cur)
        if len(lines) <= max_lines and all(f.getlength(l) <= max_w for l in lines):
            return f, lines
    return f, lines


def cover(p, fonts, out_dir):
    seed = int(hashlib.sha1(p["slug"].encode()).hexdigest(), 16)
    rng = random.Random(seed)
    names = list(GREENS)
    main = GREENS[names[seed % len(names)]]
    second = GREENS[names[(seed // 7) % len(names)]]
    if second == main:
        second = WHITE
    img = flute(base_scene(rng, main, second), width=rng.choice([54, 60, 68]))

    serif = os.path.join(fonts, "InstrumentSerif-Regular.ttf")
    mono = ImageFont.truetype(os.path.join(fonts, "JetBrainsMono.ttf"), 30)
    try:
        mono.set_variation_by_name("Medium")
    except Exception:
        pass
    f, lines = fit_title(p["title"], serif, max_w=880)
    lh = int(f.size * 1.02)
    label = " · ".join(KIND_LABEL.get(k, k) for k in p["kind"])

    # Frosted plate: blur what is under it, tint it, give it a thin edge.
    text_w = max(f.getlength(l) for l in lines)
    pw = int(max(text_w + 120, mono.getlength(label) + 120, 600))
    ph = int(len(lines) * lh + 120)
    # Centre the plate at a third of the height: the folder's front flap
    # covers the lower part of the cover until the folder opens.
    x0, y0 = (W - pw) // 2, max(40, int(H * 0.34 - ph / 2))
    box = (x0, y0, x0 + pw, y0 + ph)
    plate = img.crop(box).filter(ImageFilter.GaussianBlur(22))
    plate = Image.blend(plate, Image.new("RGB", plate.size, (10, 28, 20)), 0.52)
    mask = Image.new("L", plate.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, pw - 1, ph - 1), radius=28, fill=255)
    img.paste(plate, box[:2], mask)

    over = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(over)
    d.rounded_rectangle(box, radius=28, outline=(236, 243, 238, 90), width=2)
    d.line((x0 + 30, y0 + 1, x0 + pw - 30, y0 + 1), fill=(236, 243, 238, 150), width=2)
    y = y0 + 46
    for l in lines:
        d.text((W / 2, y), l, font=f, fill=WHITE + (255,), anchor="mt")
        y += lh
    d.text((W / 2, y + 10), label, font=mono, fill=(236, 243, 238, 210), anchor="mt")
    img = Image.alpha_composite(img.convert("RGBA"), over).convert("RGB")

    path = os.path.join(out_dir, f"{p['slug']}.webp")
    img.save(path, "WEBP", quality=80, method=6)
    return path


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--fonts", required=True, help="folder with InstrumentSerif-Regular.ttf and JetBrainsMono.ttf")
    ap.add_argument("--out", default=os.path.join(ROOT, "public", "projects"))
    ap.add_argument("--only", help="one slug, for quick checks")
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    for p in read_projects():
        if a.only and p["slug"] != a.only:
            continue
        path = cover(p, a.fonts, a.out)
        print(f"{os.path.getsize(path) // 1024:4d} KB  {path}")


if __name__ == "__main__":
    main()
