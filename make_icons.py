#!/usr/bin/env python3
"""PWA icons: warm-dark bezel, open two-page notebook with a red margin and ruled paper."""
import sys
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else "public")
BG = (22, 20, 16)
PAPER = (253, 251, 243)
PAPER_L = (236, 230, 206)
COVER = (36, 34, 29)
INK = (34, 38, 46)
RULE = (80, 130, 200)
MARGIN = (210, 70, 70)
SPINE = (28, 24, 18)
GOLD = (196, 164, 92)


def icon(size, pad_frac=0.0):
    s = size * 4
    im = Image.new("RGB", (s, s), BG)
    d = ImageDraw.Draw(im)
    pad = int(s * (0.12 + pad_frac))
    x0, y0, x1, y1 = pad, pad, s - pad, s - pad
    # book block
    d.rounded_rectangle([x0, y0, x1, y1], radius=int(s * 0.08), fill=COVER)
    # inner pages
    inset = int(s * 0.05)
    px0, py0, px1, py1 = x0 + inset, y0 + inset, x1 - inset, y1 - inset
    mid = (px0 + px1) // 2
    d.rectangle([px0, py0, mid, py1], fill=PAPER_L)
    d.rectangle([mid, py0, px1, py1], fill=PAPER)
    # ruled lines
    line_h = max(2, s // 70)
    gap = max(10, s // 18)
    start = py0 + int((py1 - py0) * 0.28)
    for y in range(start, py1 - inset, gap):
        d.rectangle([px0 + int(s * 0.04), y, mid - int(s * 0.03), y + line_h], fill=(*RULE, ))
        d.rectangle([mid + int(s * 0.06), y, px1 - int(s * 0.03), y + line_h], fill=(*RULE, ))
    # red margins
    mw = max(3, s // 80)
    d.rectangle([px0 + int(s * 0.045), py0 + int(s * 0.02), px0 + int(s * 0.045) + mw, py1 - int(s * 0.02)], fill=MARGIN)
    d.rectangle([mid + int(s * 0.045), py0 + int(s * 0.02), mid + int(s * 0.045) + mw, py1 - int(s * 0.02)], fill=MARGIN)
    # spine crease
    sw = max(4, s // 64)
    d.rectangle([mid - sw // 2, py0, mid + sw // 2, py1], fill=SPINE)
    # soft shadow down the spine
    d.rectangle([mid + sw // 2, py0, mid + sw // 2 + max(2, s // 90), py1], fill=(200, 190, 160))
    # gold date underline on the right page
    d.rectangle(
        [mid + int(s * 0.08), py0 + int((py1 - py0) * 0.14), px1 - int(s * 0.08), py0 + int((py1 - py0) * 0.14) + max(3, s // 80)],
        fill=GOLD,
    )
    return im.resize((size, size), Image.Resampling.LANCZOS)


OUT.mkdir(parents=True, exist_ok=True)
for name, size, pad in [
    ("apple-touch-icon.png", 180, 0),
    ("icon-192.png", 192, 0),
    ("icon-512.png", 512, 0),
    ("icon-maskable-512.png", 512, 0.06),
]:
    icon(size, pad).save(OUT / name, "PNG", optimize=True)
    print(f"wrote {OUT / name}")
