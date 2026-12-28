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

// Loads staff-access.py as a module and prints the JSON of one Python expression over it (`m`), the template text (`t`) and argv.
const staffScript = path.join(skillDir, 'scripts', 'staff-access.py');
const template = path.join(skillDir, 'scripts', 'staff-gateway', 'Caddyfile.template');
function staff(expr) {
  const code = `
import importlib.util, json, sys
spec = importlib.util.spec_from_file_location("staff", sys.argv[1])
m = sys.modules["staff"] = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
t = open(sys.argv[2]).read()
print(json.dumps(${expr}, ensure_ascii=False))
`;
  const run = spawnSync('python3', ['-I', '-c', code, staffScript, template], { encoding: 'utf8' });
  assert.strictEqual(run.status, 0, run.stderr);
  return JSON.parse(run.stdout);
}

test('the gateway template already holds both placeholders, so an empty list never lets everyone in', () => {
  const text = fs.readFileSync(template, 'utf8');
  assert.ok(text.includes('header Authorization "Bearer -"'), 'firecrawl placeholder');
  assert.match(text, /\t\t_ \$2a\$14\$\S{53} # 占位：/, 'searxng placeholder with a real bcrypt hash');
  assert.deepStrictEqual(staff('[m.ensure_placeholders(t) == t, m.staff_in(t)]'), [true, []]);
});

test('adding then removing a colleague touches only their two lines and keeps the placeholders', () => {
  const [added, names, removed, again] = staff(
    `(lambda a: [a, m.staff_in(a), m.remove_staff(a, "zhangsan"), m.remove_staff(m.add_staff(a, "lisi", "李四", "fc-L", "$2a$14$y"), "zhangsan")])(m.add_staff(t, "zhangsan", "张三", "fc-Z", "$2a$14$x"))`
  );
  assert.ok(added.includes('\t\theader Authorization "Bearer fc-Z" # zhangsan 张三\n'));
  assert.ok(added.includes('\t\tzhangsan $2a$14$x # 张三\n'));
  assert.deepStrictEqual(names, ['zhangsan']);
  assert.strictEqual(removed, fs.readFileSync(template, 'utf8'), 'removing the only colleague restores the template exactly');
  assert.ok(again.includes('fc-L') && !again.includes('fc-Z') && again.includes('Bearer -'));
});

test('a colleague named like a Caddy directive does not delete that directive', () => {
  const [text, list] = staff('(lambda a: [m.remove_staff(a, "bind"), m.staff_in(a)])(m.add_staff(t, "bind", "绑定", "fc-B", "$2a$14$b"))');
  assert.strictEqual((text.match(/^\tbind 100\.107\.222\.118$/gm) || []).length, 2, 'both bind directives stay');
  assert.ok(!text.includes('fc-B'));
  assert.deepStrictEqual(list, ['bind']);
});

test('adding someone twice is refused, and a template missing placeholders gets them back', () => {
  const stripped = staff('"".join(l for l in t.splitlines(keepends=True) if "占位" not in l)');
  const restored = staff(`m.ensure_placeholders(${JSON.stringify(stripped)}, "$2a$14$p")`);
  assert.ok(restored.includes('Bearer -"') && restored.includes('_ $2a$14$p # 占位：'));
  const code = `
import importlib.util, sys
spec = importlib.util.spec_from_file_location("staff", sys.argv[1])
m = importlib.util.module_from_spec(spec); sys.modules["staff"] = m; spec.loader.exec_module(m)
t = m.add_staff(open(sys.argv[2]).read(), "zhangsan", "张三", "fc-Z", "$2a$14$x")
m.add_staff(t, "zhangsan", "张三", "fc-Z2", "$2a$14$x2")
`;
  const run = spawnSync('python3', ['-I', '-c', code, staffScript, template], { encoding: 'utf8' });
  assert.notStrictEqual(run.status, 0);
  assert.match(run.stderr, /已经在网关名单里/);
});

test("a colleague's CPA keys are found by the English name in their remark, nobody else's", () => {
  const found = staff('m.keys_of("zhangsan", ["k1", "k2", "k3"], [{"remark": "张三（zhangsan）"}, {"remark": ""}, {"remark": "张三丰（zhangsanfeng）"}])');
  assert.deepStrictEqual(found, ['k1']);
  assert.strictEqual(staff('m.remark_for("zhangsan", "张三")'), '张三（zhangsan）');
});

test("the colleague's Claude Code settings keep the boss's rules and plugins but none of the boss's own keys", () => {
  const boss = {
    env: { ECC_SKIP_OBSERVE: '1', CONTEXT7_API_KEY: 'mine', STITCH_API_KEY: 'mine', SEARXNG_URL: 'http://direct', FIRECRAWL_API_URL: 'http://direct' },
    permissions: { allow: ['Bash(git add:*)'], deny: ['Skill(x)'], additionalDirectories: ['/Users/boss/w'] },
    hooks: { SessionStart: [] },
    skillOverrides: { docx: 'off' },
    statusLine: { type: 'command', command: '/usr/bin/jq -c . | "/Users/boss/.local/share/mise/shims/bun" --env-file /dev/null x.ts' },
    enabledPlugins: { 'ecc@ecc': true, 'old@x': false },
    extraKnownMarketplaces: { ecc: {} },
    userID: 'boss-only'
  };
  const creds = { name: 'zhangsan', models: ['gpt-6.2-sol'], cpa_key: 'sk-Z', firecrawl_key: 'fc-Z', searxng_password: 'pw' };
  const out = staff(`m.build_settings(json.loads(${JSON.stringify(JSON.stringify(boss))}), json.loads(${JSON.stringify(JSON.stringify(creds))}))`);
  assert.strictEqual(out.env.ANTHROPIC_AUTH_TOKEN, 'sk-Z');
  assert.strictEqual(out.env.ANTHROPIC_DEFAULT_HAIKU_MODEL, 'gpt-6.2-sol[1m]', 'background tasks stay on an allowed model');
  assert.strictEqual(out.env.SEARXNG_URL, 'http://zhangsan:pw@100.107.222.118:18101');
  assert.strictEqual(out.env.FIRECRAWL_API_KEY, 'fc-Z');
  assert.ok(!('CONTEXT7_API_KEY' in out.env) && !('STITCH_API_KEY' in out.env), "the boss's personal keys stay home");
  assert.strictEqual(out.env.ECC_SKIP_OBSERVE, '1');
  assert.deepStrictEqual(out.permissions, { allow: ['Bash(git add:*)'], deny: ['Skill(x)'] });
  assert.deepStrictEqual(out.enabledPlugins, { 'ecc@ecc': true });
  assert.strictEqual(out.statusLine.command, 'jq -c . | bun --env-file /dev/null x.ts');
  assert.ok(!('userID' in out));
});

test('staff-access.py prints its usage for a bad command or name without touching anything', () => {
  for (const args of [[], ['add', 'Zhang', '张三', 'gpt-6.2-sol'], ['rm'], ['nope']]) {
    const run = spawnSync('python3', ['-I', staffScript, ...args], { encoding: 'utf8', env: { ...process.env, CPA_MANAGEMENT_KEY_FILE: '/nonexistent' } });
    assert.strictEqual(run.status, 2, args.join(' '));
    assert.match(run.stderr, /staff-access\.py add <英文名> <中文名>/);
  }
});

test("a colleague's credentials from add and gitea-add land in one owner-only file, and nothing is issued twice", () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'creds-'));
  try {
    const result = staff(
      `(lambda o: [m.save_creds(o, "zhangsan", {"name": "zhangsan", "cn": "张三", "cpa_key": "sk-Z"}) and None, m.save_creds(o, "zhangsan", {"name": "zhangsan", "cn": "张三", "gitea_password": "pw"}) and None, sorted(m.load_creds(o, "zhangsan"))])(__import__("pathlib").Path(${JSON.stringify(out)}))`
    );
    assert.deepStrictEqual(result[2], ['cn', 'cpa_key', 'gitea_password', 'name']);
    assert.strictEqual(fs.statSync(path.join(out, 'zhangsan.json')).mode & 0o777, 0o600);
    const code = `
import importlib.util, sys, pathlib
spec = importlib.util.spec_from_file_location("staff", sys.argv[1])
m = importlib.util.module_from_spec(spec); sys.modules["staff"] = m; spec.loader.exec_module(m)
m.save_creds(pathlib.Path(sys.argv[2]), "zhangsan", {"cpa_key": "sk-other"})
`;
    const run = spawnSync('python3', ['-I', '-c', code, staffScript, out], { encoding: 'utf8' });
    assert.notStrictEqual(run.status, 0);
    assert.match(run.stderr, /已有 cpa_key/);
  } finally {
    fs.rmSync(out, { recursive: true, force: true });
  }
});

test("superwork's handoff storage gets the colleague's own OSS key as four exports a shell can source", () => {
  const creds = { oss_endpoint: 'oss-cn-beijing.aliyuncs.com', oss_bucket: 'luffy-agent-platform', oss_access_key_id: 'LTAI5test', oss_access_key_secret: "a'b c$d" };
  const text = staff(`m.superwork_env(json.loads(${JSON.stringify(JSON.stringify(creds))}))`);
  const run = spawnSync('bash', ['-c', `${text}printf '%s|' "$SPX_HANDOFF_OSS_ENDPOINT" "$SPX_HANDOFF_OSS_BUCKET" "$SPX_HANDOFF_OSS_ACCESS_KEY_ID" "$SPX_HANDOFF_OSS_ACCESS_KEY_SECRET"`], {
    encoding: 'utf8'
  });
  assert.strictEqual(run.stdout, "oss-cn-beijing.aliyuncs.com|luffy-agent-platform|LTAI5test|a'b c$d|", 'quoting survives spaces, quotes and dollars');
});

test("the colleague's OSS key can only reach the spx-handoff folder of the handoff bucket", () => {
  const doc = staff('m.HANDOFF_POLICY_DOCUMENT');
  const resources = doc.Statement.flatMap(s => s.Resource);
  assert.deepStrictEqual(resources, ['acs:oss:*:*:luffy-agent-platform/spx-handoff/*', 'acs:oss:*:*:luffy-agent-platform']);
  const listing = doc.Statement.find(s => s.Resource.includes('acs:oss:*:*:luffy-agent-platform'));
  assert.deepStrictEqual(listing.Action, ['oss:ListObjects']);
  assert.deepStrictEqual(listing.Condition, { StringLike: { 'oss:Prefix': ['spx-handoff/*'] } }, 'listing is limited to the folder');
  assert.ok(!doc.Statement.some(s => s.Action.some(a => a === 'oss:*' || a.startsWith('ram:'))), 'no wildcard or RAM actions');
  assert.strictEqual(staff('m.oss_user("zhangsan")'), 'staff-zhangsan');
});

test("the colleague's ai-profiles lists one claude command per allowed model, named like the boss's, in superwork's table format", () => {
  const text = staff('m.ai_profiles_zsh(["gpt-6.2-sol", "grok-4.7"], {"gpt-6.2-sol": "cc-gpt62"})');
  assert.match(text, /^function cc-gpt62 \{ claude --dangerously-skip-permissions --model 'gpt-6\.2-sol\[1m\]' "\$@"; \}$/m, 'the boss name is reused');
  assert.match(text, /^function cc-grok47 \{ claude .*--model 'grok-4\.7\[1m\]'/m, 'an unknown model gets a derived name');
  const run = spawnSync('zsh', ['-c', `${text}\nai-profiles`], { encoding: 'utf8' });
  assert.strictEqual(run.status, 0, run.stderr);
  const lines = run.stdout.trim().split('\n');
  assert.match(lines[0], /^COMMAND\s*\|\s*CLI\s*\|/, 'the header superwork looks for');
  assert.deepStrictEqual(
    lines.slice(2).map(line => line.split('|').map(part => part.trim())),
    [
      ['cc-gpt62', 'claude', 'cliproxy gpt-6.2-sol'],
      ['cc-grok47', 'claude', 'cliproxy grok-4.7']
    ]
  );
});

test("offboarding finds only that colleague's entries in the audit list", () => {
  const listing = '王五（wangwu）  1a2b3c4d…\n张三（zhangsan）  0f1e2d3c…\nzhangsan2  9a8b7c6d…\n';
  assert.deepStrictEqual(staff(`m.audit_names_of("zhangsan", ${JSON.stringify(listing)})`), ['张三（zhangsan）']);
  assert.deepStrictEqual(staff(`m.audit_names_of("lisi", ${JSON.stringify(listing)})`), []);
});

test('the Mac login is an expect script file that takes the password from the environment', () => {
  const exp = fs.readFileSync(path.join(skillDir, 'scripts', 'mac-ssh.exp'), 'utf8');
  assert.match(exp, /send "\$env\(ONBOARD_PW\)\\r"/);
  assert.match(exp, /ControlPersist=2h/);
  assert.ok(!/expect -c/.test(body.replace(/inline in `expect -c`/, '')), 'the skill never tells you to inline the login in expect -c');
  assert.match(body, /expect scripts\/mac-ssh\.exp/);
});

test('the docs, staff-access.py and the join file all point at the same CPA', () => {
  const [, url, host, port] = fs.readFileSync(staffScript, 'utf8').match(/"CPA_URL", "(http:\/\/([\d.]+):(\d+))"/);
  const values = fs.readFileSync(script, 'utf8');
  assert.ok(values.includes(`"__CPA_HOST__": "${host}", "__CPA_PORT__": "${port}"`), 'make.py checks the same address');
  for (const [name, text] of [['SKILL.md', body], ['i18n/zh-CN.md', translation]]) {
    const found = text.match(/http:\/\/[\d.]+:8317/g) || [];
    assert.ok(found.length > 0, `${name} names the CPA address`);
    assert.deepStrictEqual([...new Set(found)], [url], `${name} still has an old CPA address`);
  }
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
