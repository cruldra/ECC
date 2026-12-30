#!/usr/bin/env node
"use strict";

const assert = require("assert");
const crypto = require("crypto");
const { spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const skillDir = path.join(path.resolve(__dirname, "..", ".."), "skills", "scoring-servers");
const skillFile = path.join(skillDir, "SKILL.md");
const scripts = path.join(skillDir, "scripts");
const body = fs.readFileSync(skillFile, "utf8");
const translation = fs.readFileSync(path.join(skillDir, "i18n", "zh-CN.md"), "utf8");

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

// Runs a Python snippet with a bundled script imported as `m`; the snippet prints JSON, which is returned parsed.
function py(file, snippet, env = {}) {
  const code = `
import importlib.util, json, sys
spec = importlib.util.spec_from_file_location("m", sys.argv[1])
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
${snippet}
`;
  const result = spawnSync("python3", ["-I", "-c", code, path.join(scripts, file)], { encoding: "utf8", env: { ...process.env, ...env } });
  assert.strictEqual(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

// 2026-12-30 20:30 and 10:30 Beijing time.
const PEAK = 1798633800;
const MORNING = 1798597800;

const record = `
import copy
GOOD = {"name": "box", "role": "deploy", "primary": "caller", "claims": {"cpu": 32, "mem": 32, "disk": 200, "mbps": 80, "price": 289},
  "host": {"virt": "kvm", "os": "Ubuntu", "kernel": "6.8", "uptime_days": 1.0, "load_per_vcpu": 0.0, "full": True, "full_skipped": False, "steal": 0.2,
    "cpu": {"model_name": "EPYC 7K62", "vendor": "AuthenticAMD", "family": 23, "model": 49, "stepping": 0, "vcpus": 32, "flags": [],
            "single_mbps": 12.0, "all_core_equals": 23.0, "steal_full": 1.0},
    "memory": {"total_gb": 31.3, "available_gb": 30.0, "swap_used_gb": 0, "pressure": 0.0, "copy_gbps": 9.0},
    "disk": {"total_gb": 236, "root_gb": 21, "fsync_ms": 0.9, "fsync_p99_ms": 4.0, "write_mbps": 330}},
  "net": [{"from": "caller", "time": ${PEAK}, "sent": 100, "received": 100, "loss": 0.0, "rtt_ms": 45.0, "jitter_ms": 0.5, "method": "ping", "big": "ok", "mbps": 78.0}]}
def judged(change=None, now=${PEAK} + 60):
    r = copy.deepcopy(GOOD)
    if change: change(r)
    return m.judge(r, now)
`;

test("frontmatter names the skill and its triggers", () => {
  assert.match(body, /^---\nname: scoring-servers\ndescription: '[^'\n]+'\n---\n/);
  for (const word of ["给服务器打分", "超卖", "选服务器", "上游", "SSH"]) {
    assert.ok(body.split("\n---\n")[0].includes(word), `description mentions ${word}`);
  }
});

test("a healthy server scores well with nothing missing", () => {
  const result = py("score_server.py", `${record}\nprint(json.dumps(judged()))`);
  assert.deepStrictEqual([result.red, result.yellow, result.missing], [[], [], []]);
  assert.ok(["夯", "顶级"].includes(result.tier), `${result.tier} ${result.total}`);
});

test("dropped full-size packets, loss, overselling and missing hardware each cap the total at 50", () => {
  const result = py("score_server.py", `${record}
cases = {
  "big": lambda r: r["net"][0].update(big="blackhole"),
  "loss": lambda r: r["net"][0].update(loss=7.0),
  "steal": lambda r: r["host"]["cpu"].update(steal_full=15.0),
  "cpu": lambda r: r["host"]["cpu"].update(vcpus=16),
  "mem": lambda r: r["host"]["memory"].update(total_gb=15.6),
  "disk": lambda r: r["host"]["disk"].update(total_gb=100),
  "virt": lambda r: r["host"].update(virt="openvz"),
}
print(json.dumps({k: judged(v) for k, v in cases.items()}))`);
  for (const [name, one] of Object.entries(result)) {
    assert.strictEqual(one.red.length, 1, `${name}: ${one.red}`);
    assert.ok(one.total <= 50, `${name}: ${one.total}`);
    assert.deepStrictEqual([one.tier, one.verdict], ["拉完了", "碰到红线，别放业务"]);
  }
});

test("scores fall into the five tiers, and the docs list the same names", () => {
  const result = py("score_server.py", "print(json.dumps([m.tier(s)[0] for s in (100, 90, 89, 80, 79, 70, 69, 55, 54, 0)]))");
  assert.deepStrictEqual(result, ["夯", "夯", "顶级", "顶级", "人上人", "人上人", "NPC", "NPC", "拉完了", "拉完了"]);
  for (const name of new Set(result)) for (const doc of [body, translation]) assert.ok(doc.includes(`| ${name} |`), name);
});

test("no conclusion without a network test, and provisional until the evening peak is measured", () => {
  const result = py("score_server.py", `${record}
print(json.dumps([judged(lambda r: r["net"].clear()),
  judged(lambda r: r["net"][0].update(rtt_ms=None, loss=100.0, big=None)),
  judged(lambda r: r["net"][0].update(time=${MORNING})),
  judged(lambda r: r["host"].update(full=False))]))`);
  for (const one of result.slice(0, 2)) assert.deepStrictEqual([one.tier, one.verdict], ["未定级", "网络没测，先别下结论"]);
  assert.deepStrictEqual(result[2].missing, ["没测过晚高峰（北京时间 20～23 点）"]);
  assert.deepStrictEqual(result[3].missing, ["没跑满载测试，超卖看不准"]);
});

test("a line is judged by its worst run in the last week, and the real caller outweighs other vantage points", () => {
  const result = py("score_server.py", `${record}
def worse(r): r["net"].append({**r["net"][0], "time": ${PEAK} - 3600, "loss": 6.0})
def stale(r): r["net"].append({**r["net"][0], "time": ${PEAK} - 8 * 86400, "loss": 6.0})
def far(r): r["net"].append({**r["net"][0], "from": "office", "rtt_ms": 300.0})
def swapped(r): far(r); r["primary"] = "office"
print(json.dumps([judged(f) for f in (worse, stale, far, swapped)]))`);
  assert.strictEqual(result[0].lines.caller.loss, 6);
  assert.strictEqual(result[0].red.length, 1);
  assert.strictEqual(result[1].lines.caller.loss, 0);
  assert.ok(result[2].scores.net[0] > result[3].scores.net[0]);
});

test("CPU generations are told apart, including the Intel model number three of them share", () => {
  const result = py("score_server.py", `
g = lambda v, f, mo, s=0: m.generation({"vendor": v, "family": f, "model": mo, "stepping": s})
print(json.dumps([g("GenuineIntel", 6, 85, 4), g("GenuineIntel", 6, 85, 7), g("GenuineIntel", 6, 173, 1), g("AuthenticAMD", 23, 49), g("GenuineIntel", 6, 1)]))`);
  assert.deepStrictEqual(result, [["Skylake", 2017], ["Cascade Lake", 2019], ["Granite Rapids", 2024], ["Rome (Zen 2)", 2019], null]);
});

test("ping output from Linux and macOS is parsed, and a silent drop differs from a reported small MTU", () => {
  const result = py("probe_net.py", `
linux = "100 packets transmitted, 93 received, 7% packet loss, time 19887ms\\nrtt min/avg/max/mdev = 189.4/191.9/208.9/4.0 ms"
mac = "20 packets transmitted, 20 packets received, 0.0% packet loss\\nround-trip min/avg/max/stddev = 41.1/42.2/50.3/2.5 ms"
gone = "20 packets transmitted, 0 received, 100% packet loss, time 3952ms"
told = gone + "\\nping: local error: message too long, mtu=1280"
print(json.dumps([m.parse_ping(linux), m.parse_ping(mac), [m.big_packets(t) for t in (mac, gone, told)]]))`);
  assert.deepStrictEqual(result[0], { sent: 100, received: 93, loss: 7, rtt_ms: 191.9, jitter_ms: 4 });
  assert.strictEqual(result[1].rtt_ms, 42.2);
  assert.deepStrictEqual(result[2], ["ok", "blackhole", "reported"]);
});

test("a route through a VPN or proxy is recognised, so its numbers are not taken for the line", () => {
  const result = py("probe_net.py", `
routes = ["   route to: 192.0.2.1\\n  interface: utun5\\n", "  interface: en0\\n", "192.0.2.1 via 10.0.0.1 dev ens17 src 10.0.0.2", "192.0.2.1 dev tun0 src 10.0.0.2", ""]
print(json.dumps([m.tunnel(r) for r in routes]))`);
  assert.deepStrictEqual(result, ["utun5", null, null, "tun0", null]);
});

test("without ping, resent first packets count as loss and a closed port gives up early", () => {
  const result = py("probe_net.py", `
import itertools
class Quiet:
    def close(self): pass
clock = [0.0]
m.time.perf_counter = lambda: clock[0]
m.time.sleep = lambda s: None
waits = itertools.cycle([0.05, 0.05, 0.05, 1.06])
def connect(address, timeout):
    clock[0] += next(waits); return Quiet()
m.socket.create_connection = connect
slow = m.tcp("192.0.2.1", 22, 40)
def refuse(address, timeout): raise OSError("filtered")
m.socket.create_connection = refuse
print(json.dumps([slow, m.tcp("192.0.2.1", 22, 40)]))`);
  assert.strictEqual(result[0].loss, 25);
  assert.strictEqual(result[0].rtt_ms, 50);
  assert.deepStrictEqual([result[1].sent, result[1].rtt_ms], [4, null]);
});

test("the bandwidth sender and receiver talk to each other and stop on their own", () => {
  const result = py("probe_net.py", `
import pathlib, socket, subprocess
free = socket.socket(); free.bind(("127.0.0.1", 0)); port = free.getsockname()[1]; free.close()
host = pathlib.Path(sys.argv[1]).with_name("probe_host.py")
sender = subprocess.Popen([sys.executable, "-I", str(host), json.dumps({"serve": port, "streams": 2})], stdout=subprocess.PIPE, text=True)
assert sender.stdout.readline().strip() == "READY"
got = m.pull("127.0.0.1", port, 2, seconds=0.3)
print(json.dumps([got["mbps"] > 1, sender.wait(timeout=15)]))`);
  assert.deepStrictEqual(result, [true, 0]);
});

test("shared upstreams are found even when two sellers sit at different levels", () => {
  const result = py("score_server.py", `
n = lambda a: {"asn": a, "holder": "N" + a}
a = {"asn": "1", "holder": "A", "upstreams": [n("10")], "above": [n("99")]}
b = {"asn": "2", "holder": "B", "upstreams": [n("99")], "above": [n("7")]}
print(json.dumps([m.shared_networks([a, b]), m.shared_networks([a])]))`);
  assert.deepStrictEqual(result, [[["99", "N99"]], []]);
});

test("a saved server can be shown and compared, and names cannot leave the store", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "scoring-servers-"));
  const env = { ...process.env, SERVER_SCORES_DIR: dir };
  const saved = py("score_server.py", `${record}\nprint(json.dumps(GOOD))`);
  saved.net[0].time = Math.floor(Date.now() / 1000);
  fs.writeFileSync(path.join(dir, "box.json"), JSON.stringify(saved));
  const cli = (...args) => spawnSync("python3", ["-I", path.join(scripts, "score_server.py"), ...args], { encoding: "utf8", env });
  assert.match(cli("show", "box").stdout, /^# box：【(夯|顶级)】\d+ 分/);
  assert.match(cli("compare", "box", "box").stdout, /\| 总评 \| 【(夯|顶级)】\d+/);
  assert.notStrictEqual(cli("show", "../box").status, 0);
});

test("the docs carry no real public IPs", () => {
  const files = [skillFile, path.join(skillDir, "i18n", "zh-CN.md"), ...fs.readdirSync(scripts).filter((f) => f.endsWith(".py")).map((f) => path.join(scripts, f))];
  for (const file of files) {
    const found = (fs.readFileSync(file, "utf8").match(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g) || []).filter((ip) => ip !== "0.0.0.0" && !ip.startsWith("203.0.113."));
    assert.deepStrictEqual(found, [], path.basename(file));
  }
});

test("the zh-CN translation tracks the current SKILL.md", () => {
  const digest = crypto.createHash("sha256").update(fs.readFileSync(skillFile)).digest("hex");
  assert.match(translation, /^---\nname: scoring-servers\ndescription: '[^'\n]+'\nlocale: zh-CN\n/);
  assert.ok(translation.includes(`source_hash: ${digest}`), "re-sync i18n/zh-CN.md after editing SKILL.md");
  const headings = (text) => text.split("\n").filter((line) => /^#{2,3} /.test(line)).length;
  assert.strictEqual(headings(translation), headings(body));
});

console.log(`\nResults: Passed: ${passed}, Failed: ${failed}`);
process.exit(failed > 0 ? 1 : 0);
