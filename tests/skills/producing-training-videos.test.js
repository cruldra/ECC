#!/usr/bin/env node
'use strict';

const assert = require('assert');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const skillDir = path.join(path.resolve(__dirname, '..', '..'), 'skills', 'producing-training-videos');
const body = fs.readFileSync(path.join(skillDir, 'SKILL.md'), 'utf8');
const scriptRef = fs.readFileSync(path.join(skillDir, 'references', 'voiceover-script.md'), 'utf8');
const scripts = path.join(skillDir, 'scripts');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (error) {
    console.log(`  ✗ ${name}`);
    console.log(`    ${error.message}`);
    failed++;
  }
}

function run(cmd, args, opts = {}) {
  return spawnSync(cmd, args, { encoding: 'utf8', ...opts });
}

console.log('\n=== Testing producing-training-videos skill ===\n');

test('frontmatter names the skill with a single-line description under 1024 chars', () => {
  const m = body.match(/^---\nname: producing-training-videos\ndescription: '([^'\n]+)'\n---\n/);
  assert.ok(m, 'frontmatter must match name + single-quoted one-line description');
  assert.ok(m[1].length <= 1024, `description is ${m[1].length} chars, over 1024 limit`);
  assert.ok(m[1].includes('references/voiceover-script.md'));
  assert.ok(m[1].includes('录培训视频'));
});

test('keeps the sections in order', () => {
  const headings = body.split('\n').filter(line => line.startsWith('## '));
  assert.deepStrictEqual(headings, ['## When to Use', '## How It Works', '## Examples', '## Before You Finish']);
});

test('keeps the recording rules that lost footage before', () => {
  assert.ok(body.includes('never a repo `tmp/`'), 'project folder must be long-term');
  assert.ok(body.includes('**60 fps, and measured.**'), 'a 15 fps video was turned down as choppy');
  assert.ok(!/at 15 fps|15 fps,/.test(body));
  assert.ok(body.includes('file size is useless'), 'watchdog must not rely on file size');
  assert.ok(body.includes('Stop recording whenever the user must act'));
  assert.ok(body.includes('same-named `.srt`'), 'subtitle files must stay out of out/');
  assert.ok(body.includes('ffmpeg-full'));
});

test('voiceover reference fixes the line format and the misread-word lesson', () => {
  assert.ok(scriptRef.includes('00:04 这里我们登录下(对应ui点登录)'));
  assert.ok(scriptRef.includes('【00:00–00:06 剪掉'));
  assert.ok(scriptRef.includes('不用重新填'));
  assert.ok(scriptRef.includes('Never read internal placeholders'));
});

test('shell scripts parse and are executable', () => {
  for (const f of ['rec.sh', 'watch.sh', 'mark.sh', 'poll.sh', 'scenes.sh', 'glide.sh']) {
    const p = path.join(scripts, f);
    assert.ok(fs.statSync(p).mode & 0o111, `${f} must be executable`);
    const r = run('bash', ['-n', p]);
    assert.strictEqual(r.status, 0, `${f}: ${r.stderr}`);
  }
  for (const f of ['blur-text.js', 'cursor.js', 'record.mjs']) {
    const js = run(process.execPath, ['--check', path.join(scripts, f)]);
    assert.strictEqual(js.status, 0, js.stderr);
  }
});

// Stands in for agent-browser and for `node record.mjs`: the fake recorder runs until SIGTERM and then "encodes".
function fakeRecorder() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ptv-rec-'));
  const bin = path.join(tmp, 'bin');
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'agent-browser'), '#!/bin/bash\necho "ws://stub/$4"\n', { mode: 0o755 });
  const node = `#!/bin/bash
echo "$@" >> "${path.join(tmp, 'calls.log')}"
if [ "$2" = --encode ]; then echo video > "$3"; echo "saved $3"; exit 0; fi
mkdir -p "\${3%.mkv}.frames"
date +%s > "\${3%.mkv}.frames/start"
trap 'echo video > "$3"; echo "saved $3: 9 frames"; exit 0' TERM
while true; do sleep 0.05; done
`;
  fs.writeFileSync(path.join(bin, 'node'), node, { mode: 0o755 });
  return { tmp, env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, VIDEO_DIR: tmp, WATCH_INTERVAL: '0.2' } };
}

test('rec.sh records a segment, never overwrites one, and stops cleanly', () => {
  const { tmp, env } = fakeRecorder();
  const rec = args => run('bash', [path.join(scripts, 'rec.sh'), ...args], { env, timeout: 20000 });
  try {
    const first = rec(['demo', '01-login']);
    assert.strictEqual(first.status, 0, `start exited ${first.status}: ${first.stderr}`);
    const stop = rec(['stop', 'demo']);
    assert.strictEqual(stop.status, 0, stop.stderr);
    assert.ok(stop.stdout.includes('9 frames'), 'stop shows what the recorder measured');
    assert.ok(fs.existsSync(path.join(tmp, 'raw', '01-login.mkv')));
    assert.notStrictEqual(rec(['demo', '01-login']).status, 0, 'a finished segment must not be overwritten');
    assert.notStrictEqual(rec(['stop', 'demo']).status, 0, 'nothing is recording any more');
    assert.ok(fs.readFileSync(path.join(tmp, 'steps.tsv'), 'utf8').includes('# 01-login.mkv'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('watch.sh saves what a dead recorder left and goes on in part 2', () => {
  const { tmp, env } = fakeRecorder();
  try {
    assert.strictEqual(run('bash', [path.join(scripts, 'rec.sh'), 'demo', '01-login'], { env, timeout: 20000 }).status, 0);
    process.kill(Number(fs.readFileSync(path.join(tmp, '.rec-demo'), 'utf8').split('\n')[0]), 'SIGKILL');
    const watch = run('bash', [path.join(scripts, 'watch.sh'), 'demo', '01-login'], { env, timeout: 20000 });
    assert.strictEqual(watch.status, 3, watch.stderr);
    const calls = fs.readFileSync(path.join(tmp, 'calls.log'), 'utf8');
    assert.ok(calls.includes(`--encode ${path.join(tmp, 'raw', '01-login.mkv')}`), calls);
    assert.ok(fs.readFileSync(path.join(tmp, '.rec-demo'), 'utf8').includes('01-login-p2.mkv'));
    assert.strictEqual(run('bash', [path.join(scripts, 'rec.sh'), 'stop', 'demo'], { env, timeout: 20000 }).status, 0);
    const idle = run('bash', [path.join(scripts, 'watch.sh'), 'demo', '01-login', '2'], { env, timeout: 20000 });
    assert.strictEqual(idle.status, 0, 'an intended stop is not a dropped recording');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('record.mjs --encode turns leftover frames into a video and reports the real frame rate', () => {
  if (run('ffmpeg', ['-version']).status !== 0) {
    console.log('    (ffmpeg not found, skipped)');
    return;
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ptv-enc-'));
  try {
    const frames = path.join(tmp, 'a.frames');
    fs.mkdirSync(frames);
    const made = run('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=s=64x48:r=30:d=0.5', path.join(frames, '%06d.jpg')]);
    assert.strictEqual(made.status, 0, made.stderr);
    const files = fs.readdirSync(frames).sort();
    fs.writeFileSync(path.join(frames, 'times.tsv'), files.map((f, i) => `${1000.1 + i / 30}\t${f}\n`).join('') + '1000.9\tmissing.jpg\n');
    fs.writeFileSync(path.join(frames, 'start'), '1000');
    const out = path.join(tmp, 'a.mkv');
    const r = run(process.execPath, [path.join(scripts, 'record.mjs'), '--encode', out]);
    assert.strictEqual(r.status, 0, r.stderr);
    assert.ok(r.stdout.includes(`${files.length} frames, ${files.length} in the busiest second`), r.stdout);
    assert.ok(fs.statSync(out).size > 0);
    assert.ok(!fs.existsSync(frames), 'frames are removed once the video exists');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('keeps the two delivery rules: one video, and highlight what a line talks about', () => {
  assert.ok(body.includes('**One video.**'), 'the walkthrough must not be split by audience');
  assert.ok(body.includes('**Highlight what the line talks about.**'));
  assert.ok(body.includes('--preview'), 'boxes are checked on stills before rendering');
  assert.ok(scriptRef.includes('【框 00:05.6–00:07.5 @click】'));
  assert.ok(scriptRef.includes('【框 00:00.8–00:01.6 @左侧分组导航】'));
  assert.ok(scriptRef.includes('【跟】'));
  assert.ok(!fs.readFileSync(path.join(scripts, 'render.py'), 'utf8').includes('ocrmac'), 'OCR dependency must stay removed');
  assert.ok(!fs.readFileSync(path.join(scripts, 'highlight.py'), 'utf8').includes('ocrmac'), 'highlight.py uses CDP DOM boxes only');
});

test('the zh-CN translation tracks the current SKILL.md', () => {
  const translation = fs.readFileSync(path.join(skillDir, 'i18n', 'zh-CN.md'), 'utf8');
  const digest = crypto.createHash('sha256').update(body).digest('hex');
  assert.ok(translation.includes(`source_hash: ${digest}`), 're-sync i18n/zh-CN.md after editing SKILL.md');
  const headings = text => text.split('\n').filter(line => /^#{2,3} /.test(line)).length;
  assert.strictEqual(headings(translation), headings(body));
});

const python = run('python3', ['--version']).status === 0 ? 'python3' : null;

test('render.py parses the script, renumbers parts, and fits footage to narration', () => {
  if (!python) {
    console.log('    (python3 not found, skipped)');
    return;
  }
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ptv-'));
  try {
    const md = path.join(work, 'voiceover.md');
    fs.writeFileSync(
      md,
      [
        '# Document title',
        '',
        '# Part one',
        '## 01-a.mkv',
        '【00:00–00:02 剪掉：old page】',
        '00:03 签到<率|LV4>，first line(对应ui click)',
        '00:10 second line（对应ui result)',
        '# Part two',
        '00:30 still segment 01(对应ui later)',
        '## 02-b.mkv',
        '00:01 other(对应ui x)',
        ''
      ].join('\n')
    );
    const code = `
import importlib.util, json, sys
spec = importlib.util.spec_from_file_location("render", sys.argv[1])
m = importlib.util.module_from_spec(spec); sys.modules["render"] = m; spec.loader.exec_module(m)
titles, segs = m.parse_script(__import__("pathlib").Path(sys.argv[2]))
lines = segs[0].lines
for ln in lines: ln.dur = 1.0
plan = m.Renderer.plan(lines[:2], 2.0, 100.0)
spread = m.Renderer.spread("登录，好", 0.0, 3.0)
print(json.dumps({"titles": titles, "cut": segs[0].cut_start, "parts": [ln.part for s in segs for ln in s.lines],
  "times": [ln.t for ln in lines], "plan": [[round(x, 3) if isinstance(x, float) else None for x in p[:4]] for p in plan],
  "spread": len(spread), "spoken": lines[0].text, "shown": lines[0].shown}))
`;
    const r = run(python, ['-c', code, path.join(scripts, 'render.py'), md]);
    assert.strictEqual(r.status, 0, r.stderr);
    const out = JSON.parse(r.stdout);
    assert.deepStrictEqual(out.titles, ['Part one', 'Part two'], 'a heading with no lines is not a part');
    assert.strictEqual(out.cut, 2);
    assert.deepStrictEqual(out.parts, [1, 1, 2, 2]);
    assert.deepStrictEqual(out.times, [3, 10, 30]);
    // lead-in 2->3 compressed to 0.8 s; 3->10 is longer than 1.35 s of narration so it is sped up to 2.55 s
    assert.deepStrictEqual(out.plan[0], [2, 3, 1.25, 0]);
    assert.strictEqual(out.plan[1][0], 3);
    assert.strictEqual(out.plan[1][1], 10);
    assert.ok(Math.abs(out.plan[1][2] - 7 / 2.55) < 0.01);
    assert.strictEqual(out.spread, 3, 'punctuation gets time but no character slot');
    assert.strictEqual(out.spoken, '签到<率|LV4>，first line', 'the voice gets the reading mark');
    assert.strictEqual(out.shown, '签到率，first line', 'the subtitle drops the reading mark');
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
});

test('render.py keeps the highlight on the spot until the line is nearly over', () => {
  if (!python) {
    console.log('    (python3 not found, skipped)');
    return;
  }
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ptv-box-'));
  try {
    const md = path.join(work, 'voiceover.md');
    fs.writeFileSync(
      md,
      [
        '# Part one',
        '## 01-a.mkv',
        '00:01 click the button(对应ui button)【框 00:01.5–00:02 @click l20】【框 00:02.5–00:03 坐标 10,20,300,900】',
        '00:05 watch what opens(对应ui drawer)【框 00:05–00:05.5 @drawer】【跟】',
        '00:09 no box here(对应ui page)【00:09–00:12 加速】',
        ''
      ].join('\n')
    );
    const code = `
import importlib.util, json, pathlib, sys
spec = importlib.util.spec_from_file_location("render", sys.argv[1])
m = importlib.util.module_from_spec(spec); sys.modules["render"] = m; spec.loader.exec_module(m)
work = pathlib.Path(sys.argv[2])
(work / "video.json").write_text(json.dumps({"script": "voiceover.md", "size": [1000, 1000], "tts": {"model": "x"}}))
r = m.Renderer(m.Config(work / "video.json"))
_, segs = m.parse_script(work / "voiceover.md")
lines = segs[0].lines
for ln in lines: ln.dur = 6.0
r.locate = lambda src, t0, t1, rule: ((10, 20, 300, 990 if rule.startswith("坐标") else 90), (1000, 1000))
pieces = r.pieces(pathlib.Path("a.mkv"), r.plan(lines, 1.0, 20.0))
gone, t, cur = {}, 0.0, None
for p in pieces:
    if p.line is not None: cur, start = p.line, t
    t += p.seconds
    if p.spot: gone[lines.index(cur)] = t - start
error = ""
lines[2].boxes = [(30.0, 31.0, "Late")]
try: r.pieces(pathlib.Path("a.mkv"), r.plan(lines, 1.0, 20.0))
except SystemExit as e: error = str(e)
print(json.dumps({"boxes": [ln.boxes for ln in lines[:2]], "follow": [ln.follow for ln in lines], "text": lines[0].text,
  "gone": gone, "spots": sum(1 for p in pieces if p.spot), "spoken": sum(1 for p in pieces if p.line is not None),
  "top": [ln.on_top for ln in lines], "error": error}))
`;
    const r = run(python, ['-c', code, path.join(scripts, 'render.py'), work]);
    assert.strictEqual(r.status, 0, r.stderr);
    const out = JSON.parse(r.stdout);
    assert.deepStrictEqual(out.boxes[0], [
      [1.5, 2, '@click l20'],
      [2.5, 3, '坐标 10,20,300,900']
    ]);
    assert.strictEqual(out.text, 'click the button', 'marks are never read aloud');
    assert.deepStrictEqual(out.follow, [false, true, false]);
    assert.strictEqual(out.spots, 3);
    assert.strictEqual(out.spoken, 3, 'each line is spoken once however many pieces it is cut into');
    assert.ok(out.gone[0] >= 0.15 + 6 - 0.7 - 0.01, `highlight left after ${out.gone[0]} s of a 6 s line`);
    assert.ok(out.gone[1] < 4, 'a follow line lets the footage run on');
    assert.deepStrictEqual(out.top, [true, false, false], 'subtitles move up only when a box sits under them');
    assert.ok(out.error.includes('Late'), 'a box outside its line must fail loudly');
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
});

test('mark.sh logs DOM pixel box to steps.tsv and raw/<seg>.boxes.json', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ptv-mark-'));
  const bin = path.join(tmp, 'bin');
  const rawDir = path.join(tmp, 'raw');
  fs.mkdirSync(bin);
  fs.mkdirSync(rawDir);
  fs.writeFileSync(path.join(tmp, 'record_start'), String(Date.now() / 1000 - 2.5));
  const segMkv = path.join(rawDir, '01-demo.mkv');
  fs.writeFileSync(path.join(tmp, '.rec-demo'), `99999\n${segMkv}\n`);
  fs.writeFileSync(path.join(bin, 'agent-browser'), '#!/bin/bash\necho "\\"214,589,575,755\\""\n', { mode: 0o755 });
  const env = { ...process.env, PATH: `${bin}:${process.env.PATH}`, VIDEO_DIR: tmp };
  try {
    const r1 = run('bash', [path.join(scripts, 'mark.sh'), 'plain step'], { env });
    assert.strictEqual(r1.status, 0, r1.stderr);
    const r2 = run('bash', [path.join(scripts, 'mark.sh'), 'with box', 'demo', '.popover, .extra'], { env });
    assert.strictEqual(r2.status, 0, r2.stderr);
    const lines = fs.readFileSync(path.join(tmp, 'steps.tsv'), 'utf8').trim().split('\n');
    assert.strictEqual(lines[0].split('\t').length, 2);
    assert.strictEqual(lines[1].split('\t')[2], '坐标 214,589,575,755');
    const boxes = JSON.parse(fs.readFileSync(path.join(rawDir, '01-demo.boxes.json'), 'utf8'));
    assert.deepStrictEqual(boxes.named['with box'].box, [214, 589, 575, 755]);
    assert.ok(Array.isArray(boxes.clicks));
    assert.ok(fs.readFileSync(path.join(scripts, 'mark.sh'), 'utf8').includes('querySelectorAll'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('highlight.py resolves CDP @<name>, @click, and exact 坐标 with 1:1 ruled crops', () => {
  if (!python) {
    console.log('    (python3 not found, skipped)');
    return;
  }
  const hasPillow = run(python, ['-c', 'import PIL']).status === 0;
  const pyCmd = hasPillow ? [python] : ['uv', 'run', '--with', 'pillow', 'python3'];
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ptv-hl-'));
  try {
    const seg = path.join(work, '01-demo.mkv');
    fs.writeFileSync(seg, '');
    fs.writeFileSync(
      path.join(work, '01-demo.boxes.json'),
      JSON.stringify({
        named: {
          '线上会员态卡片': { t: 9.5, box: [974, 274, 1811, 580] },
          'click publish': { t: 12.0, box: [100, 200, 300, 260] }
        },
        clicks: [
          { t: 2.0, label: 'Early', box: [10, 10, 80, 50] },
          { t: 7.5, label: 'Target', box: [400, 120, 560, 168] }
        ]
      })
    );
    const code = `
import importlib.util, json, pathlib, sys
from PIL import Image
spec = importlib.util.spec_from_file_location("highlight", sys.argv[1])
hl = importlib.util.module_from_spec(spec); sys.modules["highlight"] = hl; spec.loader.exec_module(hl)
work = pathlib.Path(sys.argv[2])
img = work / "frame.png"
Image.new("RGB", (1920, 1080), (245, 240, 234)).save(img)
loc = hl.Locator("ffmpeg", work / "cache")
loc.frame = lambda src, t: img
seg = work / "01-demo.mkv"
b_named, _ = loc.find(seg, 9.6, 11.6, "@线上会员态卡片")
b_spaced, _ = loc.find(seg, 12.0, 12.5, "@click publish l10 r10")
b_click, _ = loc.find(seg, 5.6, 7.4, "@click B180")
b_coord, _ = loc.find(seg, 1.0, 2.0, "坐标 214,589,575,755")
miss_err = ""
try:
    loc.find(seg, 1.0, 2.0, "@不存在")
except LookupError as e:
    miss_err = str(e)
bad_err = ""
try:
    loc.find(seg, 1.0, 2.0, "旧OCR文字")
except SystemExit as e:
    bad_err = str(e)
sheets, misses = hl.preview(loc, [(seg, 9.6, 11.6, "@线上会员态卡片", "01 9.5s 卡片")], work / "preview", pathlib.Path("/nonexistent"))
crops = sorted(p.name for p in (work / "preview" / "crops").glob("*.jpg"))
crop_size = Image.open(work / "preview" / "crops" / crops[0]).size if crops else None
print(json.dumps({
    "named": b_named, "spaced": b_spaced, "click": b_click, "coord": b_coord,
    "miss": miss_err, "bad": bad_err, "sheets": len(sheets), "misses": misses,
    "crops": crops, "crop_size": crop_size
}))
`;
    const r = run(pyCmd[0], [...pyCmd.slice(1), '-c', code, path.join(scripts, 'highlight.py'), work]);
    assert.strictEqual(r.status, 0, r.stderr);
    const out = JSON.parse(r.stdout);
    assert.deepStrictEqual(out.named, [974, 274, 1811, 580]);
    assert.deepStrictEqual(out.spaced, [90, 200, 310, 260]);
    assert.deepStrictEqual(out.click, [400, 120, 560, 180]);
    assert.deepStrictEqual(out.coord, [214, 589, 575, 755]);
    assert.ok(out.miss.includes('线上会员态卡片'), out.miss);
    assert.ok(out.bad.includes('unsupported highlight rule'), out.bad);
    assert.strictEqual(out.sheets, 1);
    assert.deepStrictEqual(out.misses, []);
    assert.strictEqual(out.crops.length, 1);
    assert.ok(out.crop_size[0] > 837 && out.crop_size[1] > 306, '1:1 crop preserves full pixel resolution plus margin and ruler');
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
});

test('render.py writes FFMETADATA1 chapters and honors tts.concurrency', () => {
  if (!python) {
    console.log('    (python3 not found, skipped)');
    return;
  }
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ptv-ch-'));
  try {
    const code = `
import importlib.util, json, pathlib, sys
spec = importlib.util.spec_from_file_location("render", sys.argv[1])
m = importlib.util.module_from_spec(spec); sys.modules["render"] = m; spec.loader.exec_module(m)
work = pathlib.Path(sys.argv[2])
cues = [m.Cue(0.0, 2.5, "第一部分=开场", "Title"), m.Cue(2.5, 8.0, "hi", "Sub"), m.Cue(10.0, 12.5, "第二部分 实测", "Title")]
ch = work / "chapters.txt"
ok = m.Renderer.write_chapters(cues, 25.0, ch)
seen = []
orig_tpe = m.ThreadPoolExecutor
def spy_tpe(max_workers=None):
    seen.append(max_workers)
    return orig_tpe(max_workers=max_workers)
m.ThreadPoolExecutor = spy_tpe
(work / "video.json").write_text(json.dumps({"script": "v.md", "tts": {"model": "x", "concurrency": 1}}))
m.Renderer(m.Config(work / "video.json")).synth([], "v", 1.0)
print(json.dumps({"ok": ok, "meta": ch.read_text(), "workers": seen}))
`;
    const r = run(python, ['-c', code, path.join(scripts, 'render.py'), work]);
    assert.strictEqual(r.status, 0, r.stderr);
    const out = JSON.parse(r.stdout);
    assert.strictEqual(out.ok, true);
    assert.ok(out.meta.includes('START=0\nEND=10000\ntitle=第一部分\\=开场'), out.meta);
    assert.ok(out.meta.includes('START=10000\nEND=25000\ntitle=第二部分 实测'), out.meta);
    assert.deepStrictEqual(out.workers, [1]);
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
});

test('render.py synthesizes Gemini TTS (strips reading marks, sends style, converts PCM to MP3)', () => {
  if (!python || run('ffmpeg', ['-version']).status !== 0) {
    console.log('    (python3 or ffmpeg not found, skipped)');
    return;
  }
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ptv-gem-'));
  try {
    const code = `
import base64, importlib.util, json, os, pathlib, sys
spec = importlib.util.spec_from_file_location("render", sys.argv[1])
m = importlib.util.module_from_spec(spec); sys.modules["render"] = m; spec.loader.exec_module(m)
work = pathlib.Path(sys.argv[2])
(work / "video.json").write_text(json.dumps({
    "script": "v.md",
    "tts": {
        "provider": "gemini",
        "api_key_env": "TEST_GEMINI_KEY",
        "model": "gemini-3.8-flash-tts",
        "voice": "zh-cn-techagent-1",
        "style": "calm Mandarin narrator",
        "concurrency": 1,
        "min_interval": 0.0
    }
}))
os.environ["TEST_GEMINI_KEY"] = "fake-key"
seen = {}
class FakeResp:
    def __enter__(self): return self
    def __exit__(self, *a): pass
    def read(self):
        pcm = b"\\x00\\x00" * 2400
        return json.dumps({"candidates": [{"content": {"parts": [{"inlineData": {
            "mimeType": "audio/L16;codec=pcm;rate=24000",
            "data": base64.b64encode(pcm).decode()
        }}]}}]}).encode()
def fake_urlopen(req, timeout=None):
    seen["url"] = req.full_url
    seen["body"] = json.loads(req.data.decode())
    return FakeResp()
m.urllib.request.urlopen = fake_urlopen
r = m.Renderer(m.Config(work / "video.json"))
ln = m.Line(1.0, "查看<栖|QI1>居民宿管家", 1)
r.synth([ln], "zh-cn-techagent-1", 1.0)
print(json.dumps({
    "url": seen["url"],
    "part": seen["body"]["contents"][0]["parts"][0],
    "voice": seen["body"]["generationConfig"]["speechConfig"]["voiceConfig"]["prebuiltVoiceConfig"]["voiceName"],
    "exists": ln.audio.exists(),
    "size": ln.audio.stat().st_size
}))
`;
    const r = run(python, ['-c', code, path.join(scripts, 'render.py'), work]);
    assert.strictEqual(r.status, 0, r.stderr);
    const out = JSON.parse(r.stdout);
    assert.ok(out.url.includes('models/gemini-3.8-flash-tts:generateContent?key=fake-key'), out.url);
    assert.strictEqual(out.part.text, '查看栖居民宿管家', 'Gemini TTS must strip IndexTTS pinyin marks');
    assert.strictEqual(out.part.speechMetadata.style, 'calm Mandarin narrator');
    assert.strictEqual(out.voice, 'zh-cn-techagent-1');
    assert.strictEqual(out.exists, true);
    assert.ok(out.size > 0);
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
});

console.log(`\nPassed: ${passed}, Failed: ${failed}`);
process.exit(failed > 0 ? 1 : 0);
