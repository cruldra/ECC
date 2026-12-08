#!/usr/bin/env node
"use strict";

const assert = require("assert");
const crypto = require("crypto");
const { spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");

const skillDir = path.join(path.resolve(__dirname, "..", ".."), "skills", "find-geeks");
const skillFile = path.join(skillDir, "SKILL.md");
const pageFile = path.join(skillDir, "assets", "index.html");
const serverFile = path.join(skillDir, "assets", "geek-web.py");
const deployFile = path.join(skillDir, "scripts", "deploy.sh");
const body = fs.readFileSync(skillFile, "utf8");
const translation = fs.readFileSync(path.join(skillDir, "i18n", "zh-CN.md"), "utf8");
const page = fs.readFileSync(pageFile, "utf8");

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

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "find-geeks-"));
}

// Runs the page's script in a sandbox; its function declarations become sandbox globals the tests can call.
// The page only declares functions at top level (init runs from <body onload>), so no DOM is needed here.
function loadPage() {
  const sandbox = {};
  vm.createContext(sandbox);
  vm.runInContext(page.match(/<script>([\s\S]*?)<\/script>/)[1], sandbox);
  return sandbox;
}

test("detectOS recognises desktop systems and turns away phones and tablets", () => {
  const { detectOS } = loadPage();
  const cases = [
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36", 0, "windows"],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15", 0, "macos"],
    ["Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0", 0, "linux"],
    ["Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 Chrome/131.0 Safari/537.36", 0, "linux"],
    ["Mozilla/5.0 (Windows NT 10.0; WOW64) Chrome/81.0 Safari/537.36 MicroMessenger/7.0.20 WindowsWechat", 0, "windows"],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15", 5, null],
    ["Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36", 5, null],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148", 5, null],
  ];
  for (const [ua, touch, expected] of cases) assert.strictEqual(detectOS(ua, touch), expected, ua);
});

test("downloadFor offers the detected system's download, Apple silicon unless the Mac reports x86", () => {
  const { downloadFor } = loadPage();
  assert.strictEqual(downloadFor("windows"), "dl-windows");
  assert.strictEqual(downloadFor("macos"), "dl-mac-arm64");
  assert.strictEqual(downloadFor("macos", "arm"), "dl-mac-arm64");
  assert.strictEqual(downloadFor("macos", "x86"), "dl-mac-x86_64");
  assert.strictEqual(downloadFor("linux"), "dl-linux");
  assert.strictEqual(downloadFor(null), null);
  for (const id of ["dl-windows", "dl-mac-arm64", "dl-mac-x86_64", "dl-linux"]) {
    assert.ok(page.includes(`id="${id}"`), `page has no element ${id}`);
  }
});

test("no shell variable is followed directly by a non-ASCII character", () => {
  // bash 3.2 (macOS default) reads such bytes as part of the variable name: `$ID，` looks up `ID，`.
  const scripts = fs.readdirSync(path.join(skillDir, "scripts"))
    .filter((name) => name.endsWith(".sh"))
    .map((name) => [name, fs.readFileSync(path.join(skillDir, "scripts", name), "utf8")]);
  for (const [name, text] of scripts) {
    const hit = text.match(/\$[A-Za-z_][A-Za-z0-9_]*\P{ASCII}/u);
    assert.strictEqual(hit, null, `${name}: ${hit && hit[0]}`);
  }
});

test("geek-web.py takes each candidate once and rejects bad uploads", () => {
  const dir = tempDir();
  fs.mkdirSync(path.join(dir, "www", "dl"), { recursive: true });
  fs.writeFileSync(path.join(dir, "www", "index.html"), "page");
  const harness = `
import importlib.util, json, os, sys, threading, urllib.error, urllib.request
from functools import partial
spec = importlib.util.spec_from_file_location("geek_web", sys.argv[1])
web = importlib.util.module_from_spec(spec)
spec.loader.exec_module(web)
root = sys.argv[2]
inbox = os.path.join(root, "inbox")
os.makedirs(inbox)
server = web.ThreadingHTTPServer(("127.0.0.1", 0), partial(web.GeekHandler, directory=os.path.join(root, "www"), inbox=inbox))
threading.Thread(target=server.serve_forever, daemon=True).start()
base = "http://127.0.0.1:%d" % server.server_address[1]
def call(path, data=None):
    try:
        return urllib.request.urlopen(urllib.request.Request(base + path, data=data)).status
    except urllib.error.HTTPError as err:
        return err.code
codes = {
    "page": call("/"),
    "listing": call("/dl/"),
    "first": call("/api/upload/zhang-san-ab12cd", b"#SEC meta"),
    "again": call("/api/upload/zhang-san-ab12cd", b"overwrite"),
    "traversal": call("/api/upload/..%2Fx", b"x"),
    "uppercase": call("/api/upload/ABC", b"x"),
    "too_big": call("/api/upload/big-ab12cd", b"x" * (web.MAX_UPLOAD_BYTES + 1)),
    "other": call("/elsewhere", b"x"),
}
saved = os.path.join(inbox, "zhang-san-ab12cd.txt")
print(json.dumps({"codes": codes, "files": sorted(os.listdir(inbox)),
                  "body": open(saved).read(), "mode": oct(os.stat(saved).st_mode & 0o777)}))
server.shutdown()
`;
  const run = spawnSync("python3", ["-I", "-c", harness, serverFile, dir], { encoding: "utf8" });
  assert.strictEqual(run.status, 0, run.stderr);
  const result = JSON.parse(run.stdout);
  assert.deepStrictEqual(result.codes, {
    page: 200, listing: 404, first: 201, again: 409, traversal: 400, uppercase: 400, too_big: 413, other: 404,
  });
  assert.deepStrictEqual(result.files, ["zhang-san-ab12cd.txt"]);
  assert.strictEqual(result.body, "#SEC meta");
  assert.strictEqual(result.mode, "0o600");
});

test("every download on the page is either a client package or a script deploy.sh ships", () => {
  const deploy = fs.readFileSync(deployFile, "utf8");
  const links = [...page.matchAll(/href="dl\/([^"]+)"/g)].map((m) => m[1]);
  const clients = links.filter((name) => name.startsWith("client/"));
  const scripts = links.filter((name) => !name.startsWith("client/"));
  // Client packages come from the client repo's publish.sh under these stable names.
  assert.deepStrictEqual(clients.sort(), [
    "client/find-geeks-mac-arm64.dmg", "client/find-geeks-mac-x86_64.dmg", "client/find-geeks-windows-x64.exe",
  ]);
  assert.deepStrictEqual(scripts, ["collect-linux.sh"]);
  for (const name of scripts) {
    assert.ok(fs.existsSync(path.join(skillDir, "scripts", name)), `missing scripts/${name}`);
    assert.ok(/scripts\/collect-\*|scripts\/collect-linux\.sh/.test(deploy), `deploy.sh does not ship ${name}`);
  }
});

test("the zh-CN translation tracks the current SKILL.md", () => {
  const digest = crypto.createHash("sha256").update(fs.readFileSync(skillFile)).digest("hex");
  assert.match(translation, /^---\nname: find-geeks\ndescription: '[^'\n]+'\nlocale: zh-CN\n/);
  assert.ok(translation.includes(`source_hash: ${digest}`), "re-sync i18n/zh-CN.md after editing SKILL.md");
  const headings = (text) => text.split("\n").filter((line) => /^#{2,3} /.test(line)).length;
  assert.strictEqual(headings(translation), headings(body));
});

console.log(`\nResults: Passed: ${passed}, Failed: ${failed}`);
process.exit(failed > 0 ? 1 : 0);
