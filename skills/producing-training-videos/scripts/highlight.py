"""Resolve CDP-captured DOM highlight boxes and draw the spotlight frame around them.

Loaded by `render.py` only when the script carries `【框 …】` marks. Needs Pillow only (no OCR).
Every highlight uses deterministic pixel coordinates from CDP DOM capture (`raw/<segment>.boxes.json`
via `@<name>` or `@click`) or explicit `坐标 x1,y1,x2,y2`.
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

    @staticmethod
    def _parse_adjustments(tokens: list[str]) -> tuple[list[str], dict[str, int], dict[str, int]]:
        """Peel trailing `l/t/r/b` padding and `L/T/R/B` absolute-edge overrides off a rule."""
        rest = list(tokens)
        pad, edge = {"l": 0, "t": 0, "r": 0, "b": 0}, {}
        while len(rest) > 1 and re.fullmatch(r"([ltrbLTRB])(\d+)", rest[-1]):
            opt = rest.pop()
            kind, n = opt[0], int(opt[1:])
            if kind in "LTRB":
                edge[kind] = n
            else:
                pad[kind] = n
        return rest, pad, edge

    @staticmethod
    def _apply_box(box: Box, pad: dict[str, int], edge: dict[str, int], size: tuple[int, int]) -> Box:
        w, h = size
        x1, y1, x2, y2 = box
        x1, y1 = edge.get("L", x1 - pad["l"]), edge.get("T", y1 - pad["t"])
        x2, y2 = edge.get("R", x2 + pad["r"]), edge.get("B", y2 + pad["b"])
        return int(max(x1, 5)), int(max(y1, 5)), int(min(x2, w - 5)), int(min(y2, h - 5))

    def cdp_box(self, src: Path, t0: float, t1: float, rule: str, size: tuple[int, int]) -> Box:
        """Resolve `@<name>` or `@click` from CDP-recorded `raw/<segment>.boxes.json`."""
        boxes_path = src.with_suffix(".boxes.json")
        if not boxes_path.exists():
            raise LookupError(f"CDP boxes file not found: {boxes_path.name}")
        data = json.loads(boxes_path.read_text(encoding="utf-8"))
        head, pad, edge = self._parse_adjustments(rule.split())
        key = " ".join(head)[1:].strip()
        if key == "click":
            clicks = data.get("clicks") or []
            if not clicks:
                raise LookupError(f"no CDP click boxes recorded in {boxes_path.name}")
            target = min(clicks, key=lambda c: min(abs(c["t"] - t1), abs(c["t"] - t0)))
            raw = tuple(int(v) for v in target["box"])
        else:
            named = data.get("named") or {}
            if key not in named:
                avail = ", ".join(sorted(named)) or "(none)"
                raise LookupError(f"「@{key}」 not in {boxes_path.name}; available: {avail}")
            raw = tuple(int(v) for v in named[key]["box"])
        return self._apply_box(raw, pad, edge, size)

    def find(self, src: Path, t0: float, t1: float, rule: str) -> tuple[Box, tuple[int, int]]:
        """Resolve a CDP `@<name>` / `@click` rule or exact `坐标 x1,y1,x2,y2` box and the recording's size."""
        size = Image.open(self.frame(src, round(t1, 2))).size
        if rule.startswith("@"):
            try:
                return self.cdp_box(src, t0, t1, rule, size), size
            except LookupError as e:
                raise LookupError(f"{src.name} {t0:.1f}-{t1:.1f}s: {e}") from e
        head, pad, edge = self._parse_adjustments(rule.split())
        if m := re.fullmatch(r"坐标 (\d+),(\d+),(\d+),(\d+)", " ".join(head)):
            raw = tuple(int(v) for v in m.groups())
            return self._apply_box(raw, pad, edge, size), size
        raise SystemExit(
            f"unsupported highlight rule {rule!r} in {src.name} ({t0:.1f}-{t1:.1f}s); "
            "use @click, @<name> from CDP boxes.json, or 坐标 x1,y1,x2,y2"
        )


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
