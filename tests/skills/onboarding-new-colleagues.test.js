#!/usr/bin/env node
'use strict';

const assert = require('assert');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const skillDir = path.join(path.resolve(__dirname, '..', '..'), 'skills', 'onboarding-new-colleagues');
const skillFile = path.join(skillDir, 'SKILL.md');
const script = path.join(skillDir, 'scripts', 'tailscale-join', 'make.py');
const body = fs.readFileSync(skillFile, 'utf8');
const translation = fs.readFileSync(path.join(skillDir, 'i18n', 'zh-CN.md'), 'utf8');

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

// Runs make.py's `main` with argv and a token file, answering the Tailscale API with a fixed key and printing
// the request it sent, then the path `main` printed.
const HARNESS = `
import importlib.util, io, json, sys
spec = importlib.util.spec_from_file_location("make", sys.argv[1])
make = sys.modules["make"] = importlib.util.module_from_spec(spec)
spec.loader.exec_module(make)
sent = {}
class Reply(io.BytesIO):
    def __enter__(self): return self
    def __exit__(self, *a): return False
def urlopen(req, timeout):
    sent.update(url=req.full_url, auth=req.get_header("Authorization"), body=json.loads(req.data))
    return Reply(json.dumps({"key": "tskey-auth-TEST"}).encode())
make.urllib.request.urlopen = urlopen
sys.argv = ["make.py", *sys.argv[2:]]
code = make.main()
print(json.dumps({"code": code, "sent": sent}))
`;

function runMake(args) {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'onboard-'));
  const tokenFile = path.join(work, 'token');
  fs.writeFileSync(tokenFile, 'tskey-api-SECRET\n');
  const result = spawnSync('python3', ['-I', '-c', HARNESS, script, ...args.map(a => a.replace('$OUT', work))], {
    encoding: 'utf8',
    env: { ...process.env, TS_API_TOKEN_FILE: tokenFile }
  });
  const lines = result.stdout.trim().split('\n');
  return { result, work, written: lines.length > 1 ? lines[0] : null, report: JSON.parse(lines.at(-1) || '{}') };
}

// Unpacks the one-line `bash -c "$(echo <base64> | base64 -d | gunzip)"` pasted on a server.
function unpack(line) {
  const packed = line.match(/echo ([A-Za-z0-9+/=]+) \| base64 -d \| gunzip/)[1];
  return require('zlib').gunzipSync(Buffer.from(packed, 'base64')).toString('utf8');
}

test('make.py refuses a bad name or machine type before calling Tailscale', () => {
  for (const args of [['ZhangSan', 'mac'], ['z', 'mac'], ['zhangsan', 'linux'], ['zhangsan']]) {
    const run = spawnSync('python3', ['-I', script, ...args], { encoding: 'utf8', env: { ...process.env, TS_API_TOKEN_FILE: '/nonexistent' } });
    assert.strictEqual(run.status, 2, `${args.join(' ')} should exit 2`);
    assert.match(run.stderr, /make\.py <英文名> <win\|mac\|server>/, 'prints the usage');
  }
});

test("the join key works once, is preauthorized, expires in 7 days, and carries the machine's tag", () => {
  const { result, work, report } = runMake(['zhangsan', 'mac', '$OUT']);
  try {
    assert.strictEqual(result.status, 0, result.stderr);
    assert.strictEqual(report.sent.url, 'https://api.tailscale.com/api/v2/tailnet/-/keys');
    assert.strictEqual(report.sent.auth, 'Bearer tskey-api-SECRET');
    assert.strictEqual(report.sent.body.expirySeconds, 7 * 86400);
    assert.deepStrictEqual(report.sent.body.capabilities.devices.create, { reusable: false, ephemeral: false, preauthorized: true, tags: ['tag:staff'] });
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
});

test('a Mac colleague gets a private, readable .sh with every placeholder filled and the key in one place', () => {
  const { result, work, written } = runMake(['zhangsan', 'mac', '$OUT']);
  try {
    assert.strictEqual(result.status, 0, result.stderr);
    assert.strictEqual(path.basename(written), '加入内网-zhangsan.sh');
    assert.strictEqual(fs.statSync(written).mode & 0o777, 0o600, 'only the owner can read the key');
    const text = fs.readFileSync(written, 'utf8');
    assert.ok(text.startsWith('#!/bin/bash\n'), 'a plain script, not a packed line');
    assert.strictEqual(text.split('tskey-auth-TEST').length - 1, 1, 'the key appears once');
    assert.ok(text.includes('--auth-key=tskey-auth-TEST') && text.includes('--hostname=staff-zhangsan'));
    assert.ok(!/__[A-Z_]+__/.test(text), 'no placeholder left');
    assert.strictEqual(spawnSync('bash', ['-n'], { input: text }).status, 0, 'bash syntax');
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
});

test('a server keeps its own name, gets tag:server, and its script is valid bash', () => {
  const { result, work, written, report } = runMake(['lisi-test', 'server', '$OUT']);
  try {
    assert.strictEqual(result.status, 0, result.stderr);
    assert.strictEqual(path.basename(written), '加入内网-lisi-test-服务器.txt');
    assert.deepStrictEqual(report.sent.body.capabilities.devices.create.tags, ['tag:server']);
    const text = unpack(fs.readFileSync(written, 'utf8'));
    assert.ok(text.includes('--hostname=lisi-test ') && text.includes("printf '%s' 'tskey-auth-TEST'"));
    assert.ok(!/__[A-Z_]+__/.test(text), 'no placeholder left');
    assert.strictEqual(spawnSync('bash', ['-n'], { input: text }).status, 0, 'bash syntax');
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
});

test('a Windows colleague gets a .bat with CRLF line ends and every placeholder filled', () => {
  const { result, work, written } = runMake(['wangwu', 'win', '$OUT']);
  try {
    assert.strictEqual(result.status, 0, result.stderr);
    assert.strictEqual(path.basename(written), '加入内网-wangwu.bat');
    const text = fs.readFileSync(written, 'utf8');
    assert.ok(!/[^\r]\n/.test(text), 'every line ends in CRLF');
    assert.ok(text.includes('--auth-key=tskey-auth-TEST --hostname=staff-wangwu '));
    assert.ok(!/__[A-Z_]+__/.test(text), 'no placeholder left');
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
});

test('the skill hands the token over without writing it to a file', () => {
  assert.match(body, /TS_API_TOKEN_FILE=<\(awk /);
  assert.ok(!/tskey-api-[A-Za-z0-9]{8,}/.test(body + translation), 'no real token in the skill');
});

test('the zh-CN translation tracks the current SKILL.md', () => {
  const digest = crypto.createHash('sha256').update(fs.readFileSync(skillFile)).digest('hex');
  assert.match(translation, /^---\nname: onboarding-new-colleagues\ndescription: '[^'\n]+'\nlocale: zh-CN\n/);
  assert.ok(translation.includes(`source_hash: ${digest}`), 're-sync i18n/zh-CN.md after editing SKILL.md');
  const headings = text => text.split('\n').filter(line => /^#{2,4} /.test(line)).length;
  assert.strictEqual(headings(translation), headings(body));
});

console.log(`\nResults: Passed: ${passed}, Failed: ${failed}`);
process.exit(failed > 0 ? 1 : 0);
