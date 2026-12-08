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

const ORIGIN = "https://geek.example.com";
const COLLECTOR = "echo '#SEC cli_tools'\necho jq";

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
function loadPage() {
  const sandbox = { location: { origin: ORIGIN } };
  vm.createContext(sandbox);
  vm.runInContext(page.match(/<script>([\s\S]*?)<\/script>/)[1], sandbox);
  return sandbox;
}

// Runs a generated macOS/Linux script with the system bash (3.2 on macOS) and a stand-in `curl` that saves the
// uploaded body and URL and answers with `status`, so nothing leaves the machine.
function runShClient(script, answer, status) {
  const dir = tempDir();
  const bin = path.join(dir, "bin");
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, "curl"), `#!/bin/sh
for a; do case "$a" in @*) cp "\${a#@}" "${dir}/body" ;; esac; last="$a"; done
echo "$last" > "${dir}/url"
printf ${status}
`, { mode: 0o755 });
  fs.writeFileSync(path.join(dir, "client.sh"), script);
  const run = spawnSync("/bin/bash", [path.join(dir, "client.sh")], {
    input: `${answer}\n`,
    encoding: "utf8",
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
  });
  const read = (name) => (fs.existsSync(path.join(dir, name)) ? fs.readFileSync(path.join(dir, name), "utf8") : null);
  return { status: run.status, stdout: run.stdout, body: read("body"), url: read("url") };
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

test("the macOS/Linux script uploads only after the candidate types y, and exactly what it showed", () => {
  const { shScript, metaBlock } = loadPage();
  const id = "zhang-san-ab12cd";
  const script = shScript(id, metaBlock(id, "张三", "zhangsan", "macos"), COLLECTOR);

  const declined = runShClient(script, "n", 201);
  assert.strictEqual(declined.status, 0);
  assert.strictEqual(declined.body, null, "declining must not call curl");

  const accepted = runShClient(script, "y", 201);
  assert.strictEqual(accepted.status, 0, accepted.stdout);
  assert.strictEqual(accepted.url.trim(), `${ORIGIN}/api/upload/${id}`);
  assert.strictEqual(accepted.body, `${metaBlock(id, "张三", "zhangsan", "macos")}\n#SEC cli_tools\njq\n`);
  assert.ok(accepted.stdout.includes(accepted.body.trim()), "the candidate sees the full upload before confirming");
  assert.match(accepted.stdout, /上传完成/);
});

test("the macOS/Linux script reports a failed upload under the system bash", () => {
  const { shScript, metaBlock } = loadPage();
  const id = "zhang-san-ab12cd";
  const failedUpload = runShClient(shScript(id, metaBlock(id, "张三", "zhangsan", "macos"), COLLECTOR), "y", 500);
  assert.strictEqual(failedUpload.status, 1);
  assert.match(failedUpload.stdout, /上传失败（HTTP 500）/);
});

test("metaBlock keeps a name on one line so it cannot end the heredoc", () => {
  const { metaBlock } = loadPage();
  const meta = metaBlock("x-ab12cd", "张三\nGEEK_META\r", "zhangsan", "linux");
  assert.ok(!meta.split("\n").includes("GEEK_META"));
  assert.match(meta, /^name=张三 GEEK_META $/m);
});

test("no shell variable is followed directly by a non-ASCII character", () => {
  // bash 3.2 (macOS default) reads such bytes as part of the variable name: `$ID，` looks up `ID，`.
  const { shScript, metaBlock } = loadPage();
  const scripts = fs.readdirSync(path.join(skillDir, "scripts"))
    .filter((name) => name.endsWith(".sh"))
    .map((name) => [name, fs.readFileSync(path.join(skillDir, "scripts", name), "utf8")]);
  scripts.push(["generated client", shScript("x-ab12cd", metaBlock("x-ab12cd", "张三", "zs", "macos"), COLLECTOR)]);
  for (const [name, text] of scripts) {
    const hit = text.match(/\$[A-Za-z_][A-Za-z0-9_]*[^\x00-\x7F]/);
    assert.strictEqual(hit, null, `${name}: ${hit && hit[0]}`);
  }
});

test("the Windows script carries the collector verbatim in a single-quoted here-string", () => {
  const { psScript, metaBlock } = loadPage();
  const collector = "Write-Output \"$env:USERPROFILE\"";
  const script = psScript("x-ab12cd", metaBlock("x-ab12cd", "张三", "zs", "windows"), collector);
  assert.ok(script.includes(`$Collector = @'\n${collector}\n'@`));
  assert.ok(script.includes(`$Upload = '${ORIGIN}/api/upload/x-ab12cd'`));
  // PowerShell is optional on CI; when it is installed, the generated script must also parse.
  if (spawnSync("pwsh", ["-Version"]).error) return;
  const parse = spawnSync("pwsh", ["-NoProfile", "-Command",
    "$e=$null; $null=[System.Management.Automation.Language.Parser]::ParseInput($input -join \"`n\",[ref]$null,[ref]$e); $e.Count"],
  { input: script, encoding: "utf8" });
  assert.strictEqual(parse.stdout.trim(), "0", parse.stdout + parse.stderr);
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

test("deploy.sh ships every collector the page downloads", () => {
  const deploy = fs.readFileSync(deployFile, "utf8");
  const fetched = [...page.matchAll(/collector: "dl\/([^"]+)"/g)].map((m) => m[1]);
  assert.strictEqual(fetched.length, 3);
  for (const name of fetched) {
    assert.ok(fs.existsSync(path.join(skillDir, "scripts", name)), `missing scripts/${name}`);
    assert.ok(deploy.includes(`scripts/${name}`), `deploy.sh does not ship ${name}`);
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
