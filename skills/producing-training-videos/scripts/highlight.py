"""Find the part of the page a script line talks about, and draw the frame that points at it.

Loaded by `render.py` only when the script carries `【框 …】` marks. Needs Pillow; finding a box by the words on
screen also needs `ocrmac` (macOS). Elsewhere, give the box as `坐标 x1,y1,x2,y2`.
"""

from __future__ import annotations

import hashlib
import json
import re
import subprocess
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

ORANGE = (255, 122, 26)
Box = tuple[int, int, int, int]


def advance(text: str) -> float:
    """Rough printed width in CJK characters, enough to place a word inside a longer run of text."""
    return sum(1.0 if ord(c) > 0x2E80 else 0.55 for c in text)


def normal(text: str) -> str:
    """Text as it is compared: OCR is unsure about spaces, dots, asterisks and the width of parentheses."""
    return re.sub(r"[\s·•*＊]", "", text).replace("(", "（").replace(")", "）")


class Locator:
    """Turns the rule of a `【框 …】` mark into a pixel box on the recording."""

    def __init__(self, ffmpeg: str, cache: Path):
        self.ffmpeg, self.cache = ffmpeg, cache
        cache.mkdir(parents=True, exist_ok=True)

    def frame(self, src: Path, t: float) -> Path:
        stat = src.stat()
        key = hashlib.sha1(f"{src}|{stat.st_size}|{stat.st_mtime_ns}|{t:.2f}".encode()).hexdigest()[:16]
        out = self.cache / f"{key}.png"
        if not out.exists():
            subprocess.run([self.ffmpeg, "-v", "error", "-y", "-ss", f"{max(t - 0.03, 0):.3f}", "-i", str(src),
                            "-frames:v", "1", str(out)], check=True)
        return out

    def texts(self, image: Path) -> list[tuple[str, float, float, float, float]]:
        cached = image.with_suffix(".json")
        if not cached.exists():
            try:
                from ocrmac import ocrmac
            except ImportError as e:
                raise SystemExit("finding a box by its words needs ocrmac (macOS): run `uv run render.py`, "
                                 "or write the box as 坐标 x1,y1,x2,y2") from e
            w, h = Image.open(image).size
            found = ocrmac.OCR(str(image), language_preference=["zh-Hans", "en-US"]).recognize()
            cached.write_text(json.dumps([[s, x * w, (1 - y - bh) * h, (x + bw) * w, (1 - y) * h]
                                          for s, _, (x, y, bw, bh) in found], ensure_ascii=False), encoding="utf-8")
        return json.loads(cached.read_text(encoding="utf-8"))

    def find(self, src: Path, t0: float, t1: float, rule: str) -> tuple[Box, tuple[int, int]]:
        """The box and the recording's size; tries several moments, because the cursor often covers the words it clicks."""
        miss: LookupError | None = None
        for t in (t1, t0, (t0 + t1) / 2, t0 + (t1 - t0) / 4):
            image = self.frame(src, round(t, 2))
            try:
                return self.box(image, rule), Image.open(image).size
            except LookupError as e:
                miss = e
        raise LookupError(f"{src.name} {t0:.1f}-{t1:.1f}s: {miss}")

    def box(self, image: Path, rule: str) -> Box:
        if m := re.fullmatch(r"坐标 (\d+),(\d+),(\d+),(\d+)", rule):
            return tuple(int(v) for v in m.groups())
        w, h = Image.open(image).size
        words, *options = rule.split()
        nth, full_line = 1, False
        xlo, xhi, ylo, yhi = 0, w, 0, h
        pad, edge = {"l": 14, "t": 12, "r": 14, "b": 12}, {}
        for o in options:
            m = re.fullmatch(r"(末|行)|(#|x>|x<|y>|y<|[ltrbLTRB])(\d+)", o)
            if not m:
                raise SystemExit(f"unknown option {o!r} in 【框 … {rule}】")
            kind, n = m.group(1) or m.group(2), int(m.group(3) or 0)
            if kind == "末":
                nth = 0
            elif kind == "行":
                full_line = True
            elif kind == "#":
                nth = n
            elif kind == "x>":
                xlo = n
            elif kind == "x<":
                xhi = n
            elif kind == "y>":
                ylo = n
            elif kind == "y<":
                yhi = n
            elif kind in "LTRB":
                edge[kind] = n
            else:
                pad[kind] = n
        rects = []
        for word in words.split("|"):
            exact, word = word.startswith("="), normal(word.lstrip("="))
            hits = []
            for text, x1, y1, x2, y2 in self.texts(image):
                text = normal(text)
                at = text.find(word)
                if at < 0 or (exact and text != word):
                    continue
                if full_line:
                    left, right = x1, x2
                else:
                    unit = (x2 - x1) / (advance(text) or 1)
                    left = x1 + advance(text[:at]) * unit
                    right = left + advance(word) * unit
                if xlo <= left and right <= xhi and ylo <= y1 and y2 <= yhi:
                    hits.append((left, y1, right, y2))
            hits.sort(key=lambda r: (round(r[1] / 12), r[0]))
            if len(hits) < max(nth, 1):
                raise LookupError(f"「{word}」 is not on screen")
            rects.append(hits[nth - 1])
        x1, y1 = min(r[0] for r in rects) - pad["l"], min(r[1] for r in rects) - pad["t"]
        x2, y2 = max(r[2] for r in rects) + pad["r"], max(r[3] for r in rects) + pad["b"]
        x1, y1 = edge.get("L", x1), edge.get("T", y1)
        x2, y2 = edge.get("R", x2), edge.get("B", y2)
        return int(max(x1, 5)), int(max(y1, 5)), int(min(x2, w - 5)), int(min(y2, h - 5))


def spotlight(box: Box, size: tuple[int, int]) -> Image.Image:
    """A transparent picture that dims everything but the box; the glow stays outside so it never washes out a small button."""
    unit = max(size[1] / 1080, 0.5)
    radius = round(14 * unit)
    hole = Image.new("L", size, 0)
    ImageDraw.Draw(hole).rounded_rectangle(box, radius, fill=255)
    outside = hole.point(lambda v: 255 - v)
    img = Image.new("RGBA", size, (0, 0, 0, 0))
    img.paste((0, 0, 0, 118), mask=outside)
    ring = Image.new("L", size, 0)
    ImageDraw.Draw(ring).rounded_rectangle(box, radius, outline=255, width=round(16 * unit))
    halo = ring.filter(ImageFilter.GaussianBlur(12 * unit)).point(lambda v: int(v * 0.9))
    glow = Image.new("RGBA", size, (*ORANGE, 0))
    glow.putalpha(ImageChops.multiply(halo, outside))
    img = Image.alpha_composite(img, glow)
    ImageDraw.Draw(img).rounded_rectangle(box, radius, outline=(*ORANGE, 255), width=max(round(6 * unit), 3))
    return img


def crop_with_ruler(img: Image.Image, box: Box, font: ImageFont.ImageFont, margin: int = 96) -> Image.Image:
    """1:1 crop around a highlight box with 100 px coordinate ticks along top and left edges for exact alignment."""
    w, h = img.size
    cx1, cy1 = max(box[0] - margin, 0), max(box[1] - margin, 0)
    cx2, cy2 = min(box[2] + margin, w), min(box[3] + margin, h)
    crop = img.crop((cx1, cy1, cx2, cy2)).convert("RGB")
    rw, rh = 44, 24
    canvas = Image.new("RGB", (crop.width + rw, crop.height + rh), (24, 24, 24))
    canvas.paste(crop, (rw, rh))
    draw = ImageDraw.Draw(canvas)
    for x in range(((cx1 + 99) // 100) * 100, cx2 + 1, 100):
        px = rw + x - cx1
        draw.line([(px, rh - 6), (px, rh)], fill=(255, 220, 0), width=1)
        draw.text((px + 2, 4), str(x), fill=(255, 220, 0), font=font)
    for y in range(((cy1 + 99) // 100) * 100, cy2 + 1, 100):
        py = rh + y - cy1
        draw.line([(rw - 6, py), (rw, py)], fill=(255, 220, 0), width=1)
        draw.text((3, py + 1), str(y), fill=(255, 220, 0), font=font)
    return canvas


def preview(locator: Locator, marks: list[tuple[Path, float, float, str, str]], out: Path, font: Path) -> tuple[list[Path], list[str]]:
    """Draw every box on its own frame, twelve to a sheet plus 1:1 ruled crops under `out/crops/`; returns sheets and misses."""
    out.mkdir(parents=True, exist_ok=True)
    crops = out / "crops"
    crops.mkdir(parents=True, exist_ok=True)
    label = ImageFont.truetype(str(font), 17) if font.exists() else ImageFont.load_default(17)
    tick = ImageFont.truetype(str(font), 12) if font.exists() else ImageFont.load_default(12)
    thumbs, misses = [], []
    for idx, (src, t0, t1, rule, note) in enumerate(marks, 1):
        base = Image.open(locator.frame(src, round(t1, 2))).convert("RGBA")
        try:
            box, size = locator.find(src, t0, t1, rule)
            base = Image.alpha_composite(base, spotlight(box, size))
            note += " | %d,%d,%d,%d" % box
            slug = re.sub(r"[^\w.-]+", "-", note.split("|")[0].strip()).strip("-")[:40]
            crop_with_ruler(base, box, tick).save(crops / f"{idx:02d}-{slug}.jpg", quality=90)
        except LookupError as e:
            misses.append(str(e))
            note += " | NOT FOUND"
        base.thumbnail((800, 450))
        card = Image.new("RGB", (800, 476))
        card.paste(base.convert("RGB"))
        ImageDraw.Draw(card).text((6, 453), note, fill=(255, 220, 0), font=label)
        thumbs.append(card)
    sheets = []
    for p in range(0, len(thumbs), 12):
        sheet = Image.new("RGB", (2400, 1904))
        for k, card in enumerate(thumbs[p:p + 12]):
            sheet.paste(card, (k % 3 * 800, k // 3 * 476))
        sheets.append(out / f"sheet-{p // 12 + 1}.jpg")
        sheet.save(sheets[-1], quality=85)
    return sheets, misses
