#!/usr/bin/env python3
# /// script
# requires-python = ">=3.10"
# dependencies = ["pillow"]
# ///
"""Cut raw browser recordings into a narrated, subtitled training video, driven by a voiceover script.

Every script line carries the second in its raw segment where it should be spoken. The stretch of raw
footage from one line to the next is fitted to how long that line takes to say: longer footage is sped
up (minutes of an agent at work become seconds), shorter footage holds the frame before the next action
until the line ends. Narration comes from any OpenAI-compatible /v1/audio/speech endpoint, one request
per line, cached by text and voice so editing a line only re-synthesizes that line. Subtitles are split
per screen at punctuation and timed by spreading each line's voiced span over its characters, written
as ASS and burned in with libass; an SRT copy is written next to the ASS for upload sites.

A line can also carry `【框 mm:ss–mm:ss @name】` (or `@click` / `坐标 x1,y1,x2,y2`) marks: that part of the
page is framed using its exact CDP DOM box and the rest dimmed while the line talks about it, and the picture
waits there until the line is nearly over.

Needs an ffmpeg with libass (Homebrew: `brew install ffmpeg-full`, keg-only, used automatically). Standard
library only, except that `【框 …】` marks need the packages listed above; `uv run` installs them.

Usage (from the video project directory, which holds video.json):
  uv run render.py [--config video.json] [--part 1|2|...|all] [--voice NAME] [--speed 1.0]
  uv run render.py --preview [SEGMENT ...]     draw every highlight box on a still, render nothing
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
import wave
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from pathlib import Path

PUNCT = "，。；：！？、,.;:!?"
LINE_RE = re.compile(r"^(\d\d):(\d\d(?:\.\d+)?) (.+?)[(（]对应ui")
CUT_RE = re.compile(r"^【00:00[–-](\d\d:\d\d(?:\.\d+)?) 剪掉")
READING_RE = re.compile(r"<([^|>\n]+)\|[^>\n]+>")
BOX_RE = re.compile(r"【框 (\d\d:\d\d(?:\.\d+)?)[–-](\d\d:\d\d(?:\.\d+)?) ([^】]+)】")
FOLLOW = "【跟】"
MIN_SHOW = 1.5  # seconds a highlight stays up, however short the footage under it
TAIL = 0.7  # the last highlight of a line may leave at most this long before the line ends


@dataclass
class Line:
    t: float
    text: str
    part: int
    audio: Path | None = None
    dur: float = 0.0
    chars: list[tuple[float, float]] = field(default_factory=list)
    boxes: list[tuple[float, float, str]] = field(default_factory=list)
    follow: bool = False
    on_top: bool = False

    @property
    def shown(self) -> str:
        """The line as subtitled: a reading mark such as `<率|LV4>` is sent to the voice but shows as `率`."""
        return READING_RE.sub(r"\1", self.text)


@dataclass
class Segment:
    name: str
    lines: list[Line] = field(default_factory=list)
    cut_start: float = 0.0


@dataclass
class Cue:
    start: float
    end: float
    text: str
    style: str = "Sub"
    top: bool = False


@dataclass
class Spot:
    """A highlight over one piece: the box on a recording of that size, and when in the piece it appears."""

    box: tuple[int, int, int, int]
    size: tuple[int, int]
    show_from: float


@dataclass
class Piece:
    """A stretch of raw footage as it is cut: `line` is set on the piece where that line starts to be spoken."""

    start: float
    end: float
    speed: float
    hold: float
    line: Line | None = None
    spot: Spot | None = None

    @property
    def seconds(self) -> float:
        return (self.end - self.start) / self.speed + self.hold


class Config:
    """video.json, with paths resolved against the directory that holds it."""

    def __init__(self, path: Path):
        self.base = path.resolve().parent
        d = json.loads(path.read_text(encoding="utf-8"))
        self.script = self._path(d["script"])
        self.raw_dir = self._path(d.get("raw_dir", "raw"))
        self.sources = {k: self._path(v) for k, v in d.get("sources", {}).items()}
        self.work = self._path(d.get("work_dir", "work/render"))
        self.out = self._path(d.get("out_dir", "out"))
        self.name = d.get("name", "final")
        self.w, self.h = d.get("size", [1600, 900])
        self.fps = d.get("fps", 60)
        self.kicker = d.get("kicker", "")
        self.title_secs = d.get("title_secs", 2.5)
        self.font = d.get("font", "Hiragino Sans GB")
        self.fonts_dir = d.get("fonts_dir", "/System/Library/Fonts")
        self.max_sub_chars = d.get("max_sub_chars", 24)
        self.masks = [tuple(m) for m in d.get("masks", [])]
        self.tts = d["tts"]
        ff = d.get("ffmpeg") or next((p for p in ("/opt/homebrew/opt/ffmpeg-full/bin/ffmpeg",) if Path(p).exists()), "ffmpeg")
        self.ffmpeg = ff
        self.ffprobe = str(Path(ff).with_name("ffprobe")) if "/" in ff else "ffprobe"

    def _path(self, p: str) -> Path:
        q = Path(os.path.expanduser(p))
        return q if q.is_absolute() else self.base / q

    def source(self, seg: str) -> Path:
        return self.sources.get(seg.split("-")[0], self.raw_dir / seg)


def parse_script(path: Path) -> tuple[list[str], list[Segment]]:
    """`# title` starts a part (it becomes a title card), `## file` a raw segment, `mm:ss line(对应ui…)` a line,
    `【00:00–mm:ss 剪掉…】` drops the start of the segment, `【框 …】` after a line highlights part of the page."""
    titles: list[str] = []
    segs: list[Segment] = []
    for raw in path.read_text(encoding="utf-8").splitlines():
        if raw.startswith("# "):
            titles.append(raw[2:].strip())
        elif raw.startswith("## "):
            segs.append(Segment(raw[3:].strip()))
        elif m := CUT_RE.match(raw):
            segs[-1].cut_start = mmss(m.group(1))
        elif m := LINE_RE.match(raw):
            boxes = [(mmss(a), mmss(b), rule.strip()) for a, b, rule in BOX_RE.findall(raw)]
            if len(boxes) != raw.count("【框"):
                raise SystemExit(f"cannot read a 【框 mm:ss–mm:ss …】 mark in: {raw}")
            segs[-1].lines.append(Line(int(m.group(1)) * 60 + float(m.group(2)), m.group(3).strip(), len(titles),
                                       boxes=boxes, follow=FOLLOW in raw))
    # A `# heading` with no lines under it (the document title, say) is not a part; renumber the rest 1..n.
    used = sorted({ln.part for s in segs for ln in s.lines})
    renumber = {old: new for new, old in enumerate(used, start=1)}
    for s in segs:
        for ln in s.lines:
            ln.part = renumber[ln.part]
    return [titles[old - 1] for old in used], segs


def mmss(s: str) -> float:
    m, sec = s.split(":")
    return int(m) * 60 + float(sec)


class Renderer:
    def __init__(self, cfg: Config):
        self.cfg = cfg
        self._locator = None

    def run(self, cmd: list[str]) -> str:
        r = subprocess.run(cmd, capture_output=True, text=True)
        if r.returncode != 0:
            raise RuntimeError(f"{Path(cmd[0]).name} failed: {r.stderr[-1200:]}")
        return r.stdout

    def duration(self, p: Path) -> float:
        return float(self.run([self.cfg.ffprobe, "-v", "error", "-show_entries", "format=duration",
                               "-of", "csv=p=0", str(p)]).strip())

    # ---- narration -------------------------------------------------------------------------------

    def _speak_gemini(self, text: str, voice: str, audio: Path) -> None:
        """Synthesize one line via Google Gemini TTS (`gemini-3.8-flash-tts`, `gemini-2.5-*-tts`) into MP3."""
        t = self.cfg.tts
        key = os.environ.get(t.get("api_key_env", "GEMINI_API_KEY"), "")
        if not key:
            raise RuntimeError(f"missing Gemini API key env: {t.get('api_key_env', 'GEMINI_API_KEY')}")
        plain = READING_RE.sub(r"\1", text)
        part: dict = {"text": plain}
        if t.get("style") and "3.8" in t["model"]:
            part["speechMetadata"] = {"style": t["style"]}
        body = {
            "contents": [{"role": "user", "parts": [part]}],
            "generationConfig": {
                "responseModalities": ["AUDIO"],
                "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voice}}},
            },
        }
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{t['model']}:generateContent?key={key}"
        for attempt in range(7):
            req = urllib.request.Request(url, method="POST", data=json.dumps(body).encode(),
                                         headers={"Content-Type": "application/json"})
            try:
                with urllib.request.urlopen(req, timeout=120) as r:
                    res = json.loads(r.read())
                inline = res["candidates"][0]["content"]["parts"][0]["inlineData"]
                pcm = base64.b64decode(inline["data"])
                wav = audio.with_suffix(".wav")
                if "pcm" in inline.get("mimeType", "").lower() or "l16" in inline.get("mimeType", "").lower():
                    with wave.open(str(wav), "wb") as wf:
                        wf.setnchannels(1)
                        wf.setsampwidth(2)
                        wf.setframerate(24000)
                        wf.writeframes(pcm)
                else:
                    wav.write_bytes(pcm)
                self.run([self.cfg.ffmpeg, "-nostdin", "-v", "error", "-y", "-i", str(wav),
                          "-af", "afade=t=in:st=0:d=0.015", "-c:a", "libmp3lame", "-b:a", "160k", str(audio)])
                wav.unlink(missing_ok=True)
                return
            except urllib.error.HTTPError as e:
                if (e.code != 429 and e.code < 500) or attempt == 6:
                    raise RuntimeError(f"gemini speech HTTP {e.code}: {e.read()[:300]!r} ({plain})") from e
                time.sleep(12 if e.code == 429 else 2 ** attempt)
            except (urllib.error.URLError, TimeoutError, ConnectionError):
                if attempt == 6:
                    raise
                time.sleep(2 ** attempt)

    def speak(self, text: str, voice: str, speed: float, audio: Path) -> None:
        """One line through Gemini TTS or an OpenAI-compatible /audio/speech endpoint; retries 429 and 5xx."""
        t = self.cfg.tts
        if t.get("provider") == "gemini" or str(t.get("model", "")).startswith("gemini-"):
            self._speak_gemini(text, voice, audio)
            return
        key = os.environ.get(t.get("api_key_env", "TTS_API_KEY"), "")
        # A self-hosted endpoint (a GPU VM behind a temporary tunnel) changes address each time, so it comes from the environment.
        base_url = os.environ[t["base_url_env"]] if t.get("base_url_env") else t["base_url"]
        body = {"model": t["model"], "input": text, "voice": voice, "speed": speed, "response_format": "mp3"}
        if t.get("language"):
            body["language"] = t["language"]
        for attempt in range(4):
            req = urllib.request.Request(base_url.rstrip("/") + "/audio/speech", method="POST",
                                         data=json.dumps(body).encode(),
                                         headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"})
            try:
                with urllib.request.urlopen(req, timeout=120) as r:
                    data = r.read()
                if not data:
                    raise RuntimeError(f"no audio returned for: {text}")
                audio.write_bytes(data)
                return
            except urllib.error.HTTPError as e:
                if (e.code != 429 and e.code < 500) or attempt == 3:
                    raise RuntimeError(f"speech HTTP {e.code}: {e.read()[:300]!r} ({text})") from e
            except (urllib.error.URLError, TimeoutError, ConnectionError):
                if attempt == 3:
                    raise
            time.sleep(2 ** attempt)

    def voiced_span(self, audio: Path) -> tuple[float, float]:
        """Seconds where the voice actually starts and stops, leading and trailing silence removed."""
        log = subprocess.run([self.cfg.ffmpeg, "-v", "info", "-i", str(audio), "-af",
                              "silencedetect=n=-40dB:d=0.15", "-f", "null", "-"],
                             capture_output=True, text=True).stderr
        total = self.duration(audio)
        starts = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", log)]
        ends = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", log)]
        begin = ends[0] if starts and starts[0] < 0.05 and ends else 0.0
        finish = starts[-1] if starts and (len(ends) < len(starts) or ends[-1] >= total - 0.05) else total
        return begin, max(finish, begin + 0.1)

    @staticmethod
    def spread(text: str, begin: float, finish: float) -> list[tuple[float, float]]:
        """Per-character (start, end) over the voiced span; a punctuation mark counts as a 0.6-character pause."""
        weights = [(c, 0.6 if c in PUNCT else 1.0) for c in text if not c.isspace()]
        unit = (finish - begin) / (sum(w for _, w in weights) or 1)
        out, t = [], begin
        for c, w in weights:
            if c not in PUNCT:
                out.append((t, t + unit * w))
            t += unit * w
        return out

    def synth(self, lines: list[Line], voice: str, speed: float) -> None:
        cache = self.cfg.work / "tts"
        cache.mkdir(parents=True, exist_ok=True)
        style = self.cfg.tts.get("style", "")
        gap = float(self.cfg.tts.get("min_interval", 0.0))
        last_call = [0.0]

        def one(ln: Line) -> None:
            raw_key = f"{self.cfg.tts['model']}|{voice}|{speed}|{ln.text}"
            if style:
                raw_key += f"|{style}"
            tag = hashlib.sha1(raw_key.encode()).hexdigest()[:16]
            ln.audio = cache / f"{tag}.mp3"
            if not ln.audio.exists():
                if gap > 0:
                    wait = gap - (time.monotonic() - last_call[0])
                    if wait > 0:
                        time.sleep(wait)
                last_call[0] = time.monotonic()
                self.speak(ln.text, voice, speed, ln.audio)
            ln.dur = self.duration(ln.audio)
            ln.chars = self.spread(ln.shown, *self.voiced_span(ln.audio))

        workers = max(1, int(self.cfg.tts.get("concurrency", 4)))
        with ThreadPoolExecutor(max_workers=workers) as pool:
            list(pool.map(one, lines))

    # ---- picture ---------------------------------------------------------------------------------

    @staticmethod
    def plan(lines: list[Line], start: float, end: float) -> list[tuple[float, float, float, float, Line | None]]:
        """Pieces of raw footage: (raw start, raw end, speed-up factor, seconds to hold the last frame, line)."""
        pieces = []
        if lines[0].t - start > 0.05:
            r = lines[0].t - start
            pieces.append((start, lines[0].t, r / min(r, 0.8), 0.0, None))
        for i, ln in enumerate(lines):
            a = ln.t
            b = lines[i + 1].t if i + 1 < len(lines) else min(end, ln.t + ln.dur + 3.0)
            r = max(b - a, 0.05)
            need = ln.dur + 0.35
            out = max(need, min(r, need + 1.2))
            pieces.append((a, b, r / out, 0.0, ln) if r >= out else (a, b, 1.0, out - r, ln))
        return pieces

    def mask_chain(self, seg: str, a: float, b: float) -> str:
        """Gaussian-blur boxes whose raw time range overlaps this piece, re-timed to the piece."""
        chain, label = [], "[0:v]"
        hits = [m for m in self.cfg.masks if m[0] == seg and m[1] < b and m[2] > a]
        for k, (_, ma, mb, x, y, w, h) in enumerate(hits):
            s, e = max(ma - a, 0), mb - a
            chain.append(f"{label}split[m{k}a][m{k}b];[m{k}b]crop={w}:{h}:{x}:{y},gblur=sigma=10:steps=3[m{k}c];"
                         f"[m{k}a][m{k}c]overlay={x}:{y}:enable='between(t,{s:.2f},{e:.2f})'[m{k}]")
            label = f"[m{k}]"
        return (";".join(chain) + ";" + label) if chain else "[0:v]"

    @property
    def locator(self):
        if self._locator is None:
            sys.path.insert(0, str(Path(__file__).resolve().parent))
            from highlight import Locator

            self._locator = Locator(self.cfg.ffmpeg, self.cfg.work / "highlight")
        return self._locator

    def locate(self, src: Path, t0: float, t1: float, rule: str) -> tuple[tuple[int, int, int, int], tuple[int, int]]:
        return self.locator.find(src, t0, t1, rule)

    def under_subtitles(self, spot: Spot) -> bool:
        """Whether the box reaches into the bottom strip where subtitles are drawn."""
        c = self.cfg
        x1, _, x2, y2 = spot.box
        half = c.max_sub_chars * 21 + 12
        return (y2 * c.h / spot.size[1] > c.h - 115
                and x1 * c.w / spot.size[0] < c.w / 2 + half and x2 * c.w / spot.size[0] > c.w / 2 - half)

    def pieces(self, src: Path, plan: list[tuple[float, float, float, float, Line | None]]) -> list[Piece]:
        """Cut each planned stretch at its highlights, so the picture waits on the box and only then moves on.

        Without this the footage reaches the click while the line is still explaining what to look at. A line marked
        `【跟】` is not held back: what it describes is what happens after the click.
        """
        out = []
        for a, b, speed, hold, ln in plan:
            boxes = ln.boxes if ln else []
            if not boxes:
                out.append(Piece(a, b, speed, hold, ln))
                continue
            for t0, t1, rule in boxes:
                if t1 <= a or t0 >= b:
                    raise SystemExit(f"【框 … {rule}】 ({t0}-{t1}s) is outside its line in {src.name} ({a:.1f}-{b:.1f}s)")
            marks = [(max(t0, a), min(max(t1, a + 0.1), b), rule) for t0, t1, rule in sorted(boxes)]
            holds = [max(0.0, MIN_SHOW - (t1 - t0) / speed) for t0, t1, _ in marks]
            spare = max(0.0, hold - sum(holds)) / len(marks)
            holds = [h + spare for h in holds]
            if not ln.follow:
                gone = (marks[-1][1] - a) / speed + sum(holds)
                holds[-1] += max(0.0, 0.15 + ln.dur - TAIL - gone)
            prev, speaks = a, ln
            for (t0, t1, rule), wait in zip(marks, holds):
                t1 = max(t1, prev + 0.1)
                box, size = self.locate(src, t0, t1, rule)
                spot = Spot(box, size, max(0.0, (t0 - prev) / speed))
                ln.on_top = ln.on_top or self.under_subtitles(spot)
                out.append(Piece(prev, t1, speed, wait, speaks, spot))
                prev, speaks = t1, None
            if b - prev > 0.08:
                out.append(Piece(prev, b, speed, 0.0))
        return out

    def piece(self, src: Path, seg: str, p: Piece, out: Path) -> float:
        c = self.cfg
        inputs = ["-ss", f"{p.start:.3f}", "-to", f"{p.end:.3f}", "-i", str(src)]
        vf = (f"{self.mask_chain(seg, p.start, p.end)}setpts=(PTS-STARTPTS)/{p.speed:.5f},fps={c.fps},"
              f"tpad=stop_mode=clone:stop_duration={p.hold + 1:.3f},trim=duration={p.seconds:.3f},setpts=PTS-STARTPTS")
        if p.spot:
            from highlight import spotlight

            png = out.with_suffix(".png")
            spotlight(p.spot.box, p.spot.size).save(png)
            inputs += ["-loop", "1", "-framerate", str(c.fps), "-t", f"{p.seconds:.3f}", "-i", str(png)]
            on, off = p.spot.show_from, max(p.seconds - 0.18, p.spot.show_from + 0.3)
            vf += (f"[v0];[1:v]format=rgba,fade=t=in:st={on:.3f}:d=0.25:alpha=1,fade=t=out:st={off:.3f}:d=0.18:alpha=1[box];"
                   f"[v0][box]overlay=0:0:enable='gte(t,{on:.3f})'")
        self.run([c.ffmpeg, "-v", "error", "-y", *inputs, "-filter_complex",
                  f"{vf},scale={c.w}:{c.h}:flags=lanczos,format=yuv420p[v]", "-map", "[v]", "-an", "-c:v", "libx264",
                  "-preset", "veryfast", "-crf", "18", "-r", str(c.fps), "-t", f"{p.seconds:.3f}", str(out)])
        return self.duration(out)

    def chunk(self, seg: Segment, lines: list[Line], start: float, end: float, out: Path) -> list[Cue]:
        """Render the lines of one segment that belong to one part: picture plus narration, no subtitles yet."""
        c = self.cfg
        seg_no = seg.name.split("-")[0]
        src = c.source(seg.name)
        tmp = c.work / out.stem
        tmp.mkdir(parents=True, exist_ok=True)
        files, t, said = [], 0.0, []
        for k, p in enumerate(self.pieces(src, self.plan(lines, start, end))):
            f = tmp / f"p{k:03d}.mp4"
            d = self.piece(src, seg_no, p, f)
            if p.line is not None:
                said.append((t + 0.15, p.line))
            files.append(f)
            t += d
        lst = tmp / "list.txt"
        lst.write_text("".join(f"file '{f}'\n" for f in files))
        video = tmp / "video.mp4"
        self.run([c.ffmpeg, "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(lst), "-c", "copy", str(video)])
        inputs, graph, mix = ["-i", str(video)], [], []
        for n, (at, ln) in enumerate(said, start=1):
            inputs += ["-i", str(ln.audio)]
            graph.append(f"[{n}:a]aresample=48000,adelay={int(at * 1000)}:all=1[a{n}]")
            mix.append(f"[a{n}]")
        graph.append(f"{''.join(mix)}amix=inputs={len(mix)}:normalize=0,apad[aout]")
        self.run([c.ffmpeg, "-v", "error", "-y", *inputs, "-filter_complex", ";".join(graph), "-map", "0:v",
                  "-map", "[aout]", "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-ac", "2", "-ar", "48000",
                  "-shortest", str(out)])
        return [cue for at, ln in said for cue in self.cues(ln, at)]

    def cues(self, ln: Line, at: float) -> list[Cue]:
        """Split a line into one-row screens at punctuation; each screen spans its first to last character."""
        parts = re.findall(rf"[^{PUNCT}]+[{PUNCT}]?", ln.shown)
        chunks, cur = [], ""
        for p in parts:
            if cur and len(cur) + len(p) > self.cfg.max_sub_chars:
                chunks.append(cur)
                cur = ""
            cur += p
        if cur:
            chunks.append(cur)
        out, idx = [], 0
        for chunk in chunks:
            n = len([ch for ch in chunk if ch not in PUNCT and not ch.isspace()])
            if ln.chars and idx < len(ln.chars):
                s, e = ln.chars[idx][0], ln.chars[min(idx + n, len(ln.chars)) - 1][1]
            else:
                s, e = 0.0, ln.dur
            idx += n
            out.append(Cue(at + s, at + e, chunk.rstrip(PUNCT), top=ln.on_top))
        for j in range(len(out) - 1):
            out[j].end = out[j + 1].start
        out[0].start = at
        out[-1].end = max(out[-1].end, at + ln.dur) + 0.3
        return out

    def title(self, out: Path) -> None:
        c = self.cfg
        self.run([c.ffmpeg, "-v", "error", "-y", "-f", "lavfi", "-i",
                  f"color=c=0x17120f:s={c.w}x{c.h}:r={c.fps}:d={c.title_secs}", "-f", "lavfi", "-t",
                  str(c.title_secs), "-i", "anullsrc=r=48000:cl=stereo", "-c:v", "libx264", "-preset", "veryfast",
                  "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-shortest", str(out)])

    # ---- subtitles -------------------------------------------------------------------------------

    def write_subs(self, cues: list[Cue], ass: Path, srt: Path) -> None:
        c = self.cfg

        def at(s: float) -> str:
            cs = int(round(s * 100))
            return f"{cs // 360000}:{cs // 6000 % 60:02d}:{cs // 100 % 60:02d}.{cs % 100:02d}"

        def st(s: float) -> str:
            ms = int(round(s * 1000))
            return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"

        head = (
            "[Script Info]\nScriptType: v4.00+\n"
            f"PlayResX: {c.w}\nPlayResY: {c.h}\nWrapStyle: 2\nScaledBorderAndShadow: yes\n\n"
            "[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, "
            "Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, "
            "Alignment, MarginL, MarginR, MarginV, Encoding\n"
            f"Style: Sub,{c.font},40,&H00FFFFFF,&H00FFFFFF,&H5A000000,&H00000000,-1,0,0,0,100,100,1,0,3,12,0,2,40,40,40,1\n"
            f"Style: Title,{c.font},68,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,4,0,1,0,0,5,40,40,40,1\n"
            f"Style: Kicker,{c.font},30,&H00A8B8C9,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,2,0,1,0,0,5,40,40,40,1\n\n"
            "[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n"
        )
        events = []
        for cue in cues:
            if cue.style == "Title" and c.kicker:
                events.append(f"Dialogue: 0,{at(cue.start)},{at(cue.end)},Kicker,,0,0,0,,"
                              f"{{\\pos({c.w // 2},{c.h // 2 + 70})}}{c.kicker}")
            events.append(f"Dialogue: 0,{at(cue.start)},{at(cue.end)},{cue.style},,0,0,0,,"
                          + (r"{\an8}" if cue.top else "") + cue.text)
        ass.write_text(head + "\n".join(events) + "\n", encoding="utf-8")
        subs = [cue for cue in cues if cue.style == "Sub"]
        srt.write_text("".join(f"{i}\n{st(cue.start)} --> {st(cue.end)}\n{cue.text}\n\n"
                               for i, cue in enumerate(subs, 1)), encoding="utf-8")

    # ---- whole video -----------------------------------------------------------------------------

    def preview(self, only: list[str]) -> None:
        """Every highlight box on a still, to be looked at before minutes of rendering; exits 1 if a box finds nothing."""
        c = self.cfg
        _, segs = parse_script(c.script)
        marks = [(c.source(s.name), max(t0, ln.t), max(t1, ln.t + 0.1), rule, f"{s.name.split('-')[0]} {ln.t:.1f}s {ln.shown[:22]}")
                 for s in segs if not only or s.name.split("-")[0] in only
                 for ln in s.lines for t0, t1, rule in ln.boxes]
        locator = self.locator
        from highlight import preview

        sheets, misses = preview(locator, marks, c.work / "preview", Path(c.fonts_dir) / f"{c.font}.ttc")
        print("\n".join(map(str, sheets)))
        if misses:
            raise SystemExit("\n".join(misses))

    @staticmethod
    def write_chapters(cues: list[Cue], total: float, out: Path) -> bool:
        """Write FFMETADATA1 chapter markers from `Title` cues so players can jump between parts."""
        marks = [(cue.start, cue.text.replace("\n", " ").strip()) for cue in cues if cue.style == "Title"]
        if not marks:
            return False
        lines = [";FFMETADATA1"]
        for i, (start, title) in enumerate(marks):
            end = marks[i + 1][0] if i + 1 < len(marks) else total
            safe = re.sub(r"([=;#\\])", r"\\\1", title)
            lines.extend(["[CHAPTER]", "TIMEBASE=1/1000", f"START={int(round(start * 1000))}",
                          f"END={int(round(max(end, start + 0.1) * 1000))}", f"title={safe}"])
        out.write_text("\n".join(lines) + "\n", encoding="utf-8")
        return True

    def render(self, parts_arg: str, voice: str, speed: float) -> dict:
        c = self.cfg
        if "subtitles" not in self.run([c.ffmpeg, "-hide_banner", "-filters"]):
            raise SystemExit(f"{c.ffmpeg} has no libass subtitles filter; install ffmpeg-full (brew install ffmpeg-full)")
        titles, segs = parse_script(c.script)
        parts = list(range(1, len(titles) + 1)) if parts_arg == "all" else [int(parts_arg)]
        self.synth([ln for s in segs for ln in s.lines if ln.part in parts], voice, speed)
        c.work.mkdir(parents=True, exist_ok=True)
        c.out.mkdir(parents=True, exist_ok=True)
        clips, cues, t = [], [], 0.0
        for p in parts:
            card = c.work / f"title-{p}.mp4"
            self.title(card)
            cues.append(Cue(t, t + c.title_secs, titles[p - 1], "Title"))
            clips.append(card)
            t += self.duration(card)
            for seg in segs:
                lines = [ln for ln in seg.lines if ln.part == p]
                if not lines:
                    continue
                start = seg.cut_start if lines[0] is seg.lines[0] else max(lines[0].t - 0.5, 0)
                later = [ln for ln in seg.lines if ln.part > p]
                end = later[0].t - 0.3 if later else self.duration(c.source(seg.name))
                out = c.work / f"chunk-{p}-{Path(seg.name).stem}.mp4"
                print(f"rendering {out.name} ({len(lines)} lines)", flush=True)
                for cue in self.chunk(seg, lines, start, end, out):
                    cues.append(Cue(t + cue.start, t + cue.end, cue.text, top=cue.top))
                clips.append(out)
                t += self.duration(out)
        name = c.name if parts_arg == "all" else f"{c.name}-part{parts[0]}"
        lst = c.work / f"{name}.txt"
        lst.write_text("".join(f"file '{f}'\n" for f in clips))
        master = c.work / f"{name}-nosubs.mp4"
        self.run([c.ffmpeg, "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(lst), "-c", "copy", str(master)])
        # Subtitle files stay out of the output folder: players auto-load a same-named .srt/.ass and draw it
        # over the burned-in subtitles, which looks like two layers.
        ass, srt = c.work / f"{name}.ass", c.work / f"{name}.srt"
        self.write_subs(cues, ass, srt)
        chapters = c.work / f"{name}-chapters.txt"
        has_chapters = self.write_chapters(cues, self.duration(master), chapters)
        final = c.out / f"{name}.mp4"
        cmd = [c.ffmpeg, "-v", "error", "-y", "-i", str(master)]
        if has_chapters:
            cmd.extend(["-i", str(chapters), "-map", "0", "-map_chapters", "1"])
        cmd.extend(["-vf", f"subtitles={ass}:fontsdir={c.fonts_dir}", "-af", "loudnorm=I=-16:TP=-1.5:LRA=11",
                    "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-c:a", "aac", "-b:a", "160k", "-ar", "48000",
                    "-movflags", "+faststart", str(final)])
        self.run(cmd)
        return {"video": str(final), "srt": str(srt), "seconds": round(self.duration(final), 1)}


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--config", default="video.json")
    ap.add_argument("--part", default="all", help="part number (1-based, one per `# title` in the script) or all")
    ap.add_argument("--preview", nargs="*", metavar="SEGMENT",
                    help="draw the highlight boxes of these segments (default: all) on stills and stop")
    ap.add_argument("--voice", help="override tts.voice from video.json")
    ap.add_argument("--speed", type=float, help="override tts.speed from video.json")
    args = ap.parse_args()
    cfg = Config(Path(args.config))
    voice = args.voice or cfg.tts["voice"]
    speed = args.speed if args.speed is not None else cfg.tts.get("speed", 1.0)
    if not shutil.which(cfg.ffmpeg) and not Path(cfg.ffmpeg).exists():
        raise SystemExit(f"ffmpeg not found: {cfg.ffmpeg}")
    if args.preview is not None:
        Renderer(cfg).preview(args.preview)
        return
    print(json.dumps(Renderer(cfg).render(args.part, voice, speed), ensure_ascii=False))


if __name__ == "__main__":
    main()
