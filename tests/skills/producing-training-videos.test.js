#!/usr/bin/env node
'use strict';

const assert = require('assert');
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
  assert.ok(body.includes('Always absolute paths'));
  assert.ok(body.includes('Always `.mkv` at 15 fps'));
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
  for (const f of ['rec.sh', 'watch.sh', 'mark.sh', 'poll.sh', 'scenes.sh']) {
    const p = path.join(scripts, f);
    assert.ok(fs.statSync(p).mode & 0o111, `${f} must be executable`);
    const r = run('bash', ['-n', p]);
    assert.strictEqual(r.status, 0, `${f}: ${r.stderr}`);
  }
  const js = run(process.execPath, ['--check', path.join(scripts, 'blur-text.js')]);
  assert.strictEqual(js.status, 0, js.stderr);
});

test('rec.sh starts part 1 and restarts into -p2 against a stub agent-browser', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ptv-rec-'));
  const bin = path.join(tmp, 'bin');
  fs.mkdirSync(bin);
  const log = path.join(tmp, 'calls.log');
  fs.writeFileSync(path.join(bin, 'agent-browser'), `#!/bin/bash\necho "$@" >> "${log}"\n`, { mode: 0o755 });
  const env = { ...process.env, PATH: `${bin}:${process.env.PATH}`, VIDEO_DIR: tmp };
  try {
    const first = run('bash', [path.join(scripts, 'rec.sh'), 'demo', '01-login'], { env });
    assert.strictEqual(first.status, 0, `part 1 exited ${first.status}: ${first.stderr}`);
    const second = run('bash', [path.join(scripts, 'rec.sh'), 'demo', '01-login', '2'], { env });
    assert.strictEqual(second.status, 0, `part 2 exited ${second.status}: ${second.stderr}`);
    const calls = fs.readFileSync(log, 'utf8');
    assert.ok(calls.includes(`record start ${path.join(tmp, 'raw', '01-login.mkv')}`), calls);
    assert.ok(calls.includes(`record restart ${path.join(tmp, 'raw', '01-login-p2.mkv')}`), calls);
    const steps = fs.readFileSync(path.join(tmp, 'steps.tsv'), 'utf8');
    assert.ok(steps.includes('# 01-login.mkv') && steps.includes('# 01-login-p2.mkv'), steps);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('watchdog watches the encoder process, not the file size', () => {
  const watch = fs.readFileSync(path.join(scripts, 'watch.sh'), 'utf8');
  assert.ok(watch.includes('pgrep -f "ffmpeg.*$BASE"'));
  assert.ok(!watch.includes('stat -f'), 'file size checks give false alarms on static pages');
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

console.log(`\nPassed: ${passed}, Failed: ${failed}`);
process.exit(failed > 0 ? 1 : 0);
