"""Re-caption an existing App Store panel for a PPO variant.

The 1.0.5 panels were composited from dev-web captures that are no longer on disk, so a
variant reuses an existing panel's phone, dice and canvas and only swaps the caption:
it repaints the caption zone with the canvas (paper colour + dot grid, fitted to the
original) and draws a new headline (Dela Gothic One, accent word blue with a yellow drop)
and subline (RocknRoll One) in the same positions as the shipped set.

usage: python recaption.py <variants.json> <repo-root>   (needs numpy + pillow)
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

INK = (24, 32, 61)
BLUE = (46, 91, 216)
YELLOW = (255, 210, 63)
PAPER = (255, 227, 232)
DOT = (252, 201, 212)

# Geometry measured on the 6.7" (1284x2778) set; scaled for other sizes.
REF_W, REF_H = 1284, 2778
L1_TOP, L2_TOP, SUB_TOP = 187, 321, 501   # ink tops of headline line 1/2 and subline
HL_CAP, SUB_CAP = 98, 44                  # ink heights to match (px)
CLEAR_NARROW = (200, 165, 1088, 392)      # between the corner dice
CLEAR_WIDE = (40, 392, 1244, 596)         # below the dice, above the phone


def paint_canvas(img, box):
    """Repaint box with paper + the panel's dot grid (pitch W/38.47, centres (k+.5)P-.5)."""
    W = img.width
    P = W / 38.469
    r = 0.1445 * P
    x0, y0, x1, y1 = box
    ss = 4
    w, h = x1 - x0, y1 - y0
    yy, xx = np.mgrid[0:h * ss, 0:w * ss]
    X = x0 + (xx + 0.5) / ss - 0.5
    Y = y0 + (yy + 0.5) / ss - 0.5
    cx = (np.floor((X + 0.5) / P) + 0.5) * P - 0.5
    cy = (np.floor((Y + 0.5) / P) + 0.5) * P - 0.5
    inside = ((X - cx) ** 2 + (Y - cy) ** 2 <= r * r).astype(float)
    cov = inside.reshape(h, ss, w, ss).mean(axis=(1, 3))[..., None]
    out = np.array(PAPER) * (1 - cov) + np.array(DOT) * cov
    img.paste(Image.fromarray(out.round().astype(np.uint8)), (x0, y0))


def ink_bbox(font, text):
    return ImageDraw.Draw(Image.new("L", (10, 10))).textbbox((0, 0), text, font=font)


def fit_size(path, sample, cap):
    """Font size whose ink height for `sample` equals cap."""
    lo, hi = 10, 400
    while lo < hi:
        mid = (lo + hi + 1) // 2
        b = ink_bbox(ImageFont.truetype(path, mid), sample)
        if b[3] - b[1] <= cap:
            lo = mid
        else:
            hi = mid - 1
    return lo


def draw_runs(img, runs, font, top, cx, tracking, shadow):
    """runs = [(text, accent?)]; centred on cx with ink top at `top`."""
    d = ImageDraw.Draw(img)
    chars = [(ch, acc) for text, acc in runs for ch in text]
    adv = [d.textlength(ch, font=font) for ch, _ in chars]
    total = sum(adv) + tracking * (len(chars) - 1)
    full = "".join(ch for ch, _ in chars)
    b = d.textbbox((0, 0), full, font=font)
    y = top - b[1]
    x = cx - total / 2
    for pass_ in ("shadow", "fill"):
        xi = x
        for (ch, acc), a in zip(chars, adv):
            if pass_ == "shadow" and acc:
                d.text((xi + shadow, y + shadow), ch, font=font, fill=YELLOW)
            if pass_ == "fill":
                d.text((xi, y), ch, font=font, fill=BLUE if acc else INK)
            xi += a + tracking
    return total


def parse(line):
    """'負けたのは、' or '[だれだ]？' -> runs; [..] marks the accent word."""
    runs, buf, acc = [], "", False
    for ch in line:
        if ch in "[]":
            if buf:
                runs.append((buf, acc))
            buf, acc = "", ch == "["
        else:
            buf += ch
    if buf:
        runs.append((buf, acc))
    return runs


def render(base, out, headline, sub, fonts):
    img = Image.open(base).convert("RGB")
    W, H = img.size
    sx, sy = W / REF_W, H / REF_H
    s = lambda b: (round(b[0] * sx), round(b[1] * sy), round(b[2] * sx), round(b[3] * sy))
    paint_canvas(img, s(CLEAR_NARROW))
    paint_canvas(img, s(CLEAR_WIDE))
    hl_size = fit_size(fonts["headline"], "スマホ1台で、", round(HL_CAP * sy))
    sub_size = fit_size(fonts["sub"], "みんなで回して遊ぶパーティーゲーム集", round(SUB_CAP * sy))
    hf = ImageFont.truetype(fonts["headline"], hl_size)
    sf = ImageFont.truetype(fonts["sub"], sub_size)
    cx = W / 2
    widths = []
    for line, top in zip(headline, (L1_TOP, L2_TOP)):
        widths.append(draw_runs(img, parse(line), hf, round(top * sy), cx, 0, round(8 * sx)))
    widths.append(draw_runs(img, [(sub, False)], sf, round(SUB_TOP * sy), cx, 0.65 * sx, 0))
    Path(out).parent.mkdir(parents=True, exist_ok=True)
    img.save(out, optimize=True)
    return widths


def main():
    cfg = json.loads(Path(sys.argv[1]).read_text())
    root = Path(sys.argv[2])
    fonts = {k: str(root / v) for k, v in cfg["fonts"].items()}
    for v in cfg["variants"]:
        for size in cfg["sizes"]:
            base = root / cfg["src"].format(size=size, base=v["base"])
            out = root / cfg["out"].format(size=size, name=v["name"])
            w = render(base, out, v["headline"], v["sub"], fonts)
            print(out, "line widths", [round(x) for x in w])


if __name__ == "__main__":
    main()
