#!/usr/bin/env node
"use strict";

const assert = require("assert");
const crypto = require("crypto");
const { spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const skillDir = path.join(path.resolve(__dirname, "..", ".."), "skills", "gpt-image");
const skillFile = path.join(skillDir, "SKILL.md");
const script = path.join(skillDir, "scripts", "gpt_image.py");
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

// Runs a Python snippet with the bundled script imported as `m`; the snippet prints JSON, which is returned parsed.
function py(snippet, env = {}) {
  const code = `
import importlib.util, json, sys
spec = importlib.util.spec_from_file_location("m", sys.argv[1])
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
${snippet}
`;
  const result = spawnSync("python3", ["-I", "-c", code, script], { encoding: "utf8", env: { ...process.env, ...env } });
  assert.strictEqual(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

test("frontmatter names the skill and its triggers", () => {
  assert.match(body, /^---\nname: gpt-image\ndescription: '[^'\n]+'\n---\n/);
  for (const word of ["GPT-Image-2.6", "Sunburst", "Flare", "OPENAI_API_KEY", "OPENAI_BASE_URL", "画图"]) {
    assert.ok(body.split("\n---\n")[0].includes(word), `description mentions ${word}`);
  }
});

test("sizes are checked against the GPT-Image-2.6 limits", () => {
  const result = py(`print(json.dumps({s: m.check_size(s) for s in ["auto", "2048x1152", "3840x2160", "1000x1000", "4096x2048", "3072x768", "512x512", "big"]}))`);
  assert.strictEqual(result["auto"], null);
  assert.strictEqual(result["2048x1152"], null);
  assert.strictEqual(result["3840x2160"], null);
  assert.match(result["1000x1000"], /multiples of 16/);
  assert.match(result["4096x2048"], /exceed 3840/);
  assert.match(result["3072x768"], /3:1/);
  assert.match(result["512x512"], /total pixels/);
  assert.match(result["big"], /WIDTHxHEIGHT/);
});

test("generation sends JSON to /images/generations with only the options that are set", () => {
  const result = py(`
r = m.build_request({"prompt": "a lantern", "size": "2048x1152", "quality": "high", "complexity": None, "n": None}, "https://proxy.example/v1/", "sk-test")
print(json.dumps({"url": r.full_url, "type": r.headers["Content-type"], "auth": r.headers["Authorization"], "body": json.loads(r.data)}))
`);
  assert.strictEqual(result.url, "https://proxy.example/v1/images/generations");
  assert.strictEqual(result.type, "application/json");
  assert.strictEqual(result.auth, "Bearer sk-test");
  assert.deepStrictEqual(result.body, { model: "gpt-image-2.6-sunburst", prompt: "a lantern", size: "2048x1152", quality: "high" });
});

test("editing sends multipart to /images/edits with every image and the mask", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gpt-image-"));
  for (const name of ["a.png", "b.png", "mask.png"]) fs.writeFileSync(path.join(dir, name), `bytes-of-${name}`);
  const options = { prompt: "make it dusk", images: [path.join(dir, "a.png"), path.join(dir, "b.png")], mask: path.join(dir, "mask.png") };
  const result = py(`
r = m.build_request(json.loads(sys.argv[2]), "https://api.openai.com/v1", "k")
print(json.dumps({"url": r.full_url, "type": r.headers["Content-type"], "body": r.data.decode()}))
`.replace("sys.argv[2]", JSON.stringify(JSON.stringify(options))));
  assert.strictEqual(result.url, "https://api.openai.com/v1/images/edits");
  assert.match(result.type, /^multipart\/form-data; boundary=/);
  assert.strictEqual((result.body.match(/name="image\[\]"/g) || []).length, 2);
  assert.ok(result.body.includes('name="mask"; filename="mask.png"'));
  assert.ok(result.body.includes("bytes-of-b.png"));
  assert.ok(result.body.includes('name="prompt"\r\n\r\nmake it dusk'));
});

test("output names follow --format and number several images", () => {
  const result = py(`print(json.dumps([m.output_paths({"out": "art/x.png"}), m.output_paths({"out": "art/x.png", "n": 2, "output_format": "webp"})]))`);
  assert.deepStrictEqual(result, [["art/x.png"], ["art/x-1.webp", "art/x-2.webp"]]);
});

test("images are decoded from base64 into the requested files", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gpt-image-"));
  const target = path.join(dir, "sub", "out.png");
  py(`print(json.dumps(m.save_images({"data": [{"b64_json": "aGVsbG8="}]}, [${JSON.stringify(target)}])))`);
  assert.strictEqual(fs.readFileSync(target, "utf8"), "hello");
});

test("images returned as links are downloaded, and an image with neither form is named in the error", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gpt-image-"));
  const target = path.join(dir, "sub", "linked.png");
  const result = py(`
import http.server, threading
class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200); self.end_headers(); self.wfile.write(b"from-link")
    def log_message(self, *args): pass
server = http.server.HTTPServer(("127.0.0.1", 0), Handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
m.save_images({"data": [{"b64_json": None, "url": f"http://127.0.0.1:{server.server_port}/x.png"}]}, [${JSON.stringify(target)}])
try:
    m.save_images({"data": [{}, {}]}, [${JSON.stringify(path.join(dir, "a.png"))}, ${JSON.stringify(path.join(dir, "b.png"))}])
except ValueError as error:
    print(json.dumps(str(error)))
`, { no_proxy: "127.0.0.1", NO_PROXY: "127.0.0.1" });
  assert.strictEqual(fs.readFileSync(target, "utf8"), "from-link");
  assert.strictEqual(result, "image 1 has neither b64_json nor url");
});

test("the script refuses to run without a key and never needs one on the command line", () => {
  const env = { ...process.env };
  delete env.OPENAI_API_KEY;
  const result = spawnSync("python3", ["-I", script, "--prompt", "x", "--out", path.join(os.tmpdir(), "never.png")], { encoding: "utf8", env });
  assert.strictEqual(result.status, 2);
  assert.match(result.stderr, /OPENAI_API_KEY is not set/);
  assert.ok(!/--api-key/.test(fs.readFileSync(script, "utf8")), "no key argument");
});

test("the zh-CN translation tracks the current SKILL.md", () => {
  const digest = crypto.createHash("sha256").update(fs.readFileSync(skillFile)).digest("hex");
  assert.match(translation, /^---\nname: gpt-image\ndescription: '[^'\n]+'\nlocale: zh-CN\n/);
  assert.ok(translation.includes(`source_hash: ${digest}`), "re-sync i18n/zh-CN.md after editing SKILL.md");
  const headings = (text) => text.split("\n").filter((line) => /^#{2,3} /.test(line)).length;
  assert.strictEqual(headings(translation), headings(body));
});

console.log(`\nResults: Passed: ${passed}, Failed: ${failed}`);
process.exit(failed > 0 ? 1 : 0);
