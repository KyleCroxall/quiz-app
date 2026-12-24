"""Draws the old square app icon. The Fire TV home screen shows res/drawable-xhdpi/tv_icon.png: the Fire Stick uses the icon, not the banner, for apps from outside its store, so the icon itself is wide."""
import os
import sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont

RES = os.path.join(os.path.dirname(__file__), "..", "res")


def font(size, bold=True):
    for name in (["georgiab.ttf", "arialbd.ttf"] if bold else ["georgia.ttf", "arial.ttf"]):
        try:
            return ImageFont.truetype(os.path.join(os.environ.get("WINDIR", "C:/Windows"), "Fonts", name), size)
        except OSError:
            pass
    return ImageFont.load_default()


def background(w, h):
    img = Image.new("RGB", (w, h))
    d = ImageDraw.Draw(img)
    top, bottom = (16, 58, 36), (122, 18, 32)
    for y in range(h):
        t = y / max(1, h - 1)
        d.line([(0, y), (w, y)], fill=tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3)))
    # soft snow dots
    import random
    rnd = random.Random(7)
    for _ in range(int(w * h / 5000)):
        x, y, r = rnd.uniform(0, w), rnd.uniform(0, h), rnd.uniform(0.5, 1.6) * min(w, h) / 320
        d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 255, 255))
    return img.filter(ImageFilter.GaussianBlur(w / 900))


def tree(d, cx, top, height):
    w = height * 0.78
    green = [(28, 128, 62), (36, 150, 72), (46, 170, 84)]
    for i, (frac_top, frac_w) in enumerate([(0.0, 0.62), (0.22, 0.82), (0.45, 1.0)]):
        y0 = top + height * frac_top
        y1 = y0 + height * 0.42
        half = w * frac_w / 2
        d.polygon([(cx, y0), (cx - half, y1), (cx + half, y1)], fill=green[i])
    trunk_w = height * 0.12
    d.rectangle([cx - trunk_w / 2, top + height * 0.87, cx + trunk_w / 2, top + height], fill=(110, 64, 30))
    # baubles
    for fx, fy, col in [(-0.16, 0.38, (230, 57, 70)), (0.14, 0.55, (255, 209, 74)), (-0.22, 0.75, (90, 170, 255)),
                        (0.24, 0.79, (230, 57, 70)), (0.02, 0.66, (255, 255, 255))]:
        r = height * 0.045
        x, y = cx + fx * w, top + fy * height
        d.ellipse([x - r, y - r, x + r, y + r], fill=col)
    # star
    import math
    r_out, r_in = height * 0.1, height * 0.045
    pts = []
    for k in range(10):
        a = -math.pi / 2 + k * math.pi / 5
        r = r_out if k % 2 == 0 else r_in
        pts.append((cx + r * math.cos(a), top + r * math.sin(a)))
    d.polygon(pts, fill=(255, 213, 74))


def icon(size):
    img = background(size, size)
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, size - 1, size - 1], radius=size * 0.22, fill=255)
    d = ImageDraw.Draw(img)
    tree(d, size / 2, size * 0.14, size * 0.72)
    out = Image.new("RGBA", (size, size))
    out.paste(img, (0, 0), mask)
    return out


def banner(w, h):
    img = background(w, h)
    d = ImageDraw.Draw(img)
    tree(d, w * 0.17, h * 0.14, h * 0.74)
    size = int(h * 0.27)
    while font(size).getlength("Christmas") > w * 0.6:
        size -= 2
    f1, f2 = font(int(size * 0.72)), font(size)
    x = w * 0.35
    d.text((x, h * 0.2), "The Great", font=f1, fill=(255, 255, 255))
    d.text((x, h * 0.37), "Christmas", font=f2, fill=(255, 213, 74))
    d.text((x, h * 0.62), "Quiz", font=f1, fill=(255, 255, 255))
    return img


for folder, size in [("mipmap-mdpi", 48), ("mipmap-hdpi", 72), ("mipmap-xhdpi", 96), ("mipmap-xxhdpi", 144), ("mipmap-xxxhdpi", 192)]:
    os.makedirs(os.path.join(RES, folder), exist_ok=True)
    icon(size * 4).resize((size, size), Image.LANCZOS).save(os.path.join(RES, folder, "ic_launcher.png"))
os.makedirs(os.path.join(RES, "drawable-xhdpi"), exist_ok=True)
print("icons written")
