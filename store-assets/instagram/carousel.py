"""Instagram seamless carousel (3 x 1080x1350) in the 1.0.5 dice style.

The raw captures behind the 1.0.5 App Store panels are gone, so this lifts each phone
(frame + yellow offset shadow) out of the shipped 6.9" panels with a flood-fill mask,
then composes one 3240x1350 scene on the same riso-pink dot canvas and slices it.
Dice tiles straddle the two seams so a swipe reads as one picture.

usage: python store-assets/instagram/carousel.py   (from the repo root; numpy + pillow)
"""
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "store-assets/appstore_6.9"
OUT = ROOT / "store-assets/instagram"
FONT_HL = ROOT / "node_modules/@expo-google-fonts/dela-gothic-one/400Regular/DelaGothicOne_400Regular.ttf"
FONT_SUB = ROOT / "node_modules/@expo-google-fonts/rocknroll-one/400Regular/RocknRollOne_400Regular.ttf"

INK = (24, 32, 61)
BLUE = (46, 91, 216)
YELLOW = (255, 210, 63)
RED = (232, 59, 76)
WHITE = (255, 255, 255)
PAPER = (255, 227, 232)
DOT = (252, 201, 212)

SW, SH, N = 1080, 1350, 3
MW = SW * N

# Phone (frame + 32px yellow shadow) in the 6.9" panels: frame x191..1129, y627..2689.
PHONE_BOX = (175, 611, 1177, 2737)


# ---------- canvas ----------
def dot_canvas(w, h, pitch=34.3):
    r = 0.1445 * pitch
    ss = 3
    yy, xx = np.mgrid[0:h * ss, 0:w * ss]
    X = (xx + 0.5) / ss - 0.5
    Y = (yy + 0.5) / ss - 0.5
    cx = (np.floor((X + 0.5) / pitch) + 0.5) * pitch - 0.5
    cy = (np.floor((Y + 0.5) / pitch) + 0.5) * pitch - 0.5
    inside = ((X - cx) ** 2 + (Y - cy) ** 2 <= r * r).astype(np.float32)
    cov = inside.reshape(h, ss, w, ss).mean(axis=(1, 3))[..., None]
    out = np.array(PAPER) * (1 - cov) + np.array(DOT) * cov
    return Image.fromarray(out.round().astype(np.uint8)).convert("RGBA")


# ---------- phone lift ----------
def lift_phone(name):
    img = Image.open(SRC / f"AppStore_{name}.png").convert("RGB").crop(PHONE_BOX)
    a = np.asarray(img).astype(int)
    # canvas-like = on the paper<->dot line (pink, low variance from that blend)
    p, d = np.array(PAPER), np.array(DOT)
    t = np.clip(((a - d) * (p - d)).sum(-1) / ((p - d) ** 2).sum(), 0, 1)
    near = np.abs(a - (d + t[..., None] * (p - d))).sum(-1) < 40
    cls = Image.fromarray((near * 255).astype(np.uint8))
    w, h = cls.size
    for seed in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1), (w // 2, 0), (w // 2, h - 1),
                 (0, h // 2), (w - 1, h // 2)]:
        if cls.getpixel(seed) == 255:
            ImageDraw.floodfill(cls, seed, 128, thresh=0)
    outside = np.asarray(cls) == 128
    alpha = Image.fromarray(np.where(outside, 0, 255).astype(np.uint8))
    # soften the 1px edge so the frame's antialiasing survives on the new canvas
    alpha = alpha.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
    out = img.convert("RGBA")
    out.putalpha(alpha)
    return out


def place(scene, im, cx, top, width, angle=0.0):
    s = width / im.width
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    if angle:
        im = im.rotate(angle, resample=Image.BICUBIC, expand=True)
    scene.alpha_composite(im, (round(cx - im.width / 2), round(top)))


# ---------- dice tiles ----------
def tile(ch, size, bg, fg, angle=0.0):
    pad = size // 5
    S = size + pad * 2
    im = Image.new("RGBA", (S + size // 8, S + size // 8), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    rad = size // 5
    bw = max(4, size // 18)
    off = size // 12
    d.rounded_rectangle((pad + off, pad + off, pad + size + off, pad + size + off), rad, fill=INK)
    d.rounded_rectangle((pad, pad, pad + size, pad + size), rad, fill=bg, outline=INK, width=bw)
    f = ImageFont.truetype(str(FONT_HL), int(size * 0.62))
    b = d.textbbox((0, 0), ch, font=f)
    d.text((pad + size / 2 - (b[0] + b[2]) / 2, pad + size / 2 - (b[1] + b[3]) / 2), ch, font=f, fill=fg)
    if angle:
        im = im.rotate(angle, resample=Image.BICUBIC, expand=True)
    return im


def put_tile(scene, ch, size, bg, fg, cx, cy, angle=0.0):
    t = tile(ch, size, bg, fg, angle)
    scene.alpha_composite(t, (round(cx - t.width / 2), round(cy - t.height / 2)))


LOGO = [("ワ", WHITE, INK), ("イ", YELLOW, INK), ("ワ", BLUE, WHITE), ("イ", WHITE, INK), ("！", RED, WHITE)]


def logo(scene, cx, cy, size):
    gap = size * 0.12
    total = len(LOGO) * size + (len(LOGO) - 1) * gap
    x = cx - total / 2 + size / 2
    for i, (ch, bg, fg) in enumerate(LOGO):
        put_tile(scene, ch, size, bg, fg, x, cy, (-4, 3, -2, 4, -5)[i])
        x += size + gap


# ---------- text ----------
def parse(line):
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


def text_line(scene, line, font, cx, top, shadow=0, color=INK):
    d = ImageDraw.Draw(scene)
    chars = [(ch, acc) for t, acc in parse(line) for ch in t]
    adv = [d.textlength(ch, font=font) for ch, _ in chars]
    full = "".join(c for c, _ in chars)
    b = d.textbbox((0, 0), full, font=font)
    y = top - b[1]
    x0 = cx - sum(adv) / 2
    for pass_ in ("shadow", "fill"):
        x = x0
        for (ch, acc), a in zip(chars, adv):
            if pass_ == "shadow" and acc and shadow:
                d.text((x + shadow, y + shadow), ch, font=font, fill=YELLOW)
            if pass_ == "fill":
                d.text((x, y), ch, font=font, fill=BLUE if acc else color)
            x += a


def caption(scene, cx, top, lines, sub, hl=96):
    hf = ImageFont.truetype(str(FONT_HL), hl)
    sf = ImageFont.truetype(str(FONT_SUB), 40)
    y = top
    for ln in lines:
        text_line(scene, ln, hf, cx, y, shadow=8)
        y += int(hl * 1.32)
    text_line(scene, sub, sf, cx, y + 14)


def pill(scene, text, cx, cy):
    d = ImageDraw.Draw(scene)
    f = ImageFont.truetype(str(FONT_HL), 44)
    b = d.textbbox((0, 0), text, font=f)
    w, h = b[2] - b[0] + 96, 100
    x0, y0 = cx - w / 2, cy - h / 2
    d.rounded_rectangle((x0 + 8, y0 + 8, x0 + w + 8, y0 + h + 8), h / 2, fill=INK)
    d.rounded_rectangle((x0, y0, x0 + w, y0 + h), h / 2, fill=BLUE, outline=INK, width=5)
    d.text((cx - (b[0] + b[2]) / 2, cy - (b[1] + b[3]) / 2), text, font=f, fill=WHITE)


def main():
    scene = dot_canvas(MW, SH)
    ph = {n: lift_phone(n) for n in ("01_home", "02_penalty", "03_anketo", "04_eigokinshi", "05_ishisotsu")}

    # slide 1: wordmark + promise, home screen bleeding off the bottom
    logo(scene, 540, 150, 118)
    caption(scene, 540, 290, ["スマホ1台で、", "[8つ]のゲーム。"], "みんなで回して遊ぶパーティーゲーム集")
    place(scene, ph["01_home"], 540, 735, 610)

    # slide 2: the penalty + anonymous vote, two phones fanned
    caption(scene, SW + 540, 120, ["負けたら、", "[罰ゲーム]！"], "負けた回数も自動で記録")
    place(scene, ph["02_penalty"], SW + 300, 600, 500, 5)
    place(scene, ph["03_anketo"], SW + 790, 640, 500, -5)

    # slide 3: zero setup + CTA
    caption(scene, 2 * SW + 540, 120, ["準備ゼロで、", "[すぐ]遊べる。"], "通信もログインも不要")
    place(scene, ph["04_eigokinshi"], 2 * SW + 300, 640, 480, 4)
    place(scene, ph["05_ishisotsu"], 2 * SW + 780, 600, 480, -4)
    pill(scene, "App Storeで配信中", 2 * SW + 540, 1240)

    # dice straddling the seams (the seamless hook) + a few loose ones
    put_tile(scene, "ワ", 170, WHITE, INK, SW, 520, 14)
    put_tile(scene, "！", 150, RED, WHITE, 2 * SW, 470, -12)
    put_tile(scene, "イ", 120, YELLOW, INK, SW + 20, 1150, -10)
    put_tile(scene, "ワ", 120, BLUE, WHITE, 2 * SW - 10, 1180, 12)
    put_tile(scene, "イ", 110, YELLOW, INK, 70, 760, -14)
    put_tile(scene, "！", 110, RED, WHITE, MW - 70, 1060, 12)

    scene = scene.convert("RGB")
    OUT.mkdir(parents=True, exist_ok=True)
    scene.save(OUT / "Instagram_master.png", optimize=True)
    for i in range(N):
        scene.crop((i * SW, 0, (i + 1) * SW, SH)).save(OUT / f"Instagram_{i + 1}of{N}.png", optimize=True)
    print("wrote", OUT)


if __name__ == "__main__":
    main()
