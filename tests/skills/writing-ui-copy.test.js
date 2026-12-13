#!/usr/bin/env node
"use strict";

const assert = require("assert");
const crypto = require("crypto");
const { spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const repoRoot = path.resolve(__dirname, "..", "..");
const skillDir = path.join(repoRoot, "skills", "writing-ui-copy");
const skillFile = path.join(skillDir, "SKILL.md");
const script = path.join(skillDir, "scripts", "extract_ui_copy.py");
const body = fs.readFileSync(skillFile, "utf8");
const translation = fs.readFileSync(path.join(skillDir, "i18n", "zh-CN.md"), "utf8");
const read = (...parts) => fs.readFileSync(path.join(repoRoot, ...parts), "utf8");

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

// Writes each `relative path: content` pair under root, creating folders as needed.
function writeTree(root, files) {
  for (const [rel, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), content);
  }
}

// Runs the extraction script from cwd and returns its exit status, stdout and stderr.
function extract(cwd, args) {
  return spawnSync("python3", ["-I", script, ...args], { cwd, encoding: "utf8" });
}

// A small repo whose copy lines, comments, logs, tests, build output and marketing page are all known.
const fixture = {
  "src/app/page.tsx": [
    "// 这是注释，不算文案",
    "/* 块注释",
    "   也不算 */",
    "export const label = '填完提交就行';",
    "console.log('调试输出');",
    "const tip = <p>网络开小差了</p>; // 行尾注释",
    "",
  ].join("\n"),
  "src/app/page.test.tsx": "expect(screen.getByText('导出失败')).toBeTruthy();\n",
  "src/marketing/home.tsx": "export const hero = '欢迎来到我们的平台';\n",
  "src/api/errors.py": [
    '"""模块文档字符串"""',
    "# 注释",
    "EXPORT_FAILED = '导出没成功'",
    "logger.info('日志')",
    "",
  ].join("\n"),
  "src/locales/zh.json": '{\n  "empty": "还没有订单",\n  "ok": "OK"\n}\n',
  "src/dist/bundle.js": "const x = '构建产物';\n",
  "src/node_modules/pkg/index.js": "const x = '依赖包';\n",
};

console.log("\n=== Testing writing-ui-copy ===\n");

test("frontmatter names the skill, keeps the description within 1024 characters, and carries the triggers", () => {
  const match = body.match(/^---\nname: writing-ui-copy\ndescription: '([^'\n]+)'\n---\n/);
  assert.ok(match, "frontmatter shape");
  assert.ok(match[1].length <= 1024, `description is ${match[1].length} characters`);
  for (const word of ["界面文案", "口语化", "术语统一", "报错文案", "writing-code-comments"]) {
    assert.ok(match[1].includes(word), `description mentions ${word}`);
  }
});

test("keeps the sections in order", () => {
  const headings = body.split("\n").filter((line) => line.startsWith("## "));
  assert.deepStrictEqual(headings, ["## When to Use", "## How It Works", "## Examples"]);
});

test("the repo's own guide comes before the baseline, and display text is the only thing rewritten", () => {
  assert.ok(body.includes("`docs/ui-copy.md`"));
  assert.ok(body.includes("ESLint `ui-copy/no-colloquial`"));
  assert.ok(body.indexOf("### 1. The repo's own guide comes first") < body.indexOf("### 2. Baseline rules"));
  assert.ok(body.includes("`data-testid`"));
  assert.ok(body.includes("idempotent backfill"));
});

test("every linked reference exists", () => {
  const links = [...body.matchAll(/\]\((references\/[^)]+)\)/g)].map((m) => m[1]);
  assert.deepStrictEqual([...new Set(links)].sort(), ["references/guards.md", "references/retrofit.md", "references/rubric.md"]);
  for (const link of links) assert.ok(fs.existsSync(path.join(skillDir, link)), link);
  const retrofit = fs.readFileSync(path.join(skillDir, "references", "retrofit.md"), "utf8");
  for (const link of ["rubric.md", "guards.md"]) {
    assert.ok(retrofit.includes(`](${link})`), `retrofit links ${link}`);
  }
});

test("the script is stdlib-only and every invocation runs it through uv from the skill directory", () => {
  const source = fs.readFileSync(script, "utf8");
  assert.ok(source.startsWith('# /// script\n# requires-python = ">=3.10"\n# dependencies = []\n# ///\n'), "PEP 723 header");
  const retrofit = fs.readFileSync(path.join(skillDir, "references", "retrofit.md"), "utf8");
  for (const text of [body, retrofit]) {
    assert.ok(text.includes("uv run --script ${CLAUDE_SKILL_DIR}/scripts/extract_ui_copy.py"));
    assert.ok(!text.includes("<skill-dir>"), "no placeholder path left");
  }
});

test("extraction keeps copy lines and drops comments, docstrings, logs, tests, build output and excluded paths", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ui-copy-"));
  try {
    writeTree(root, fixture);
    const result = extract(root, ["--root", "src", "--exclude", "src/marketing"]);
    assert.strictEqual(result.status, 0, result.stderr);
    const out = result.stdout;
    for (const kept of ["L4: export const label = '填完提交就行';", "L6: const tip = <p>网络开小差了</p>;", "L3: EXPORT_FAILED = '导出没成功'", 'L2: "empty": "还没有订单",']) {
      assert.ok(out.includes(kept), `kept ${kept}`);
    }
    for (const dropped of ["这是注释", "块注释", "也不算", "调试输出", "行尾注释", "模块文档字符串", "日志", "导出失败", "欢迎来到", "构建产物", "依赖包"]) {
      assert.ok(!out.includes(dropped), `dropped ${dropped}`);
    }
    const summary = JSON.parse(out.slice(0, out.indexOf("\n}\n") + 2));
    assert.strictEqual(summary.files_with_cjk, 3);
    assert.strictEqual(summary.total_lines, 4);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("a repo inside a folder named build or dist is still scanned", () => {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), "ui-copy-"));
  try {
    const root = path.join(parent, "build", "repo");
    writeTree(root, fixture);
    const result = extract(root, ["--root", root, "--stats-only"]);
    assert.strictEqual(result.status, 0, result.stderr);
    assert.ok(JSON.parse(result.stdout).files_with_cjk >= 3, result.stdout);
  } finally {
    fs.rmSync(parent, { recursive: true, force: true });
  }
});

test("--shards writes balanced shard files and a summary that lists them", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ui-copy-"));
  try {
    writeTree(root, fixture);
    const outDir = path.join(root, "out-shards");
    const result = extract(root, ["--root", "src", "--shards", "2", "--out-dir", outDir]);
    assert.strictEqual(result.status, 0, result.stderr);
    const summary = JSON.parse(fs.readFileSync(path.join(outDir, "summary.json"), "utf8"));
    assert.strictEqual(summary.shards.length, 2);
    assert.strictEqual(summary.shards.reduce((sum, shard) => sum + shard.lines, 0), summary.total_lines);
    const combined = ["shard_1.txt", "shard_2.txt"].map((name) => fs.readFileSync(path.join(outDir, name), "utf8")).join("");
    assert.ok(combined.includes("=== src/app/page.tsx ==="));
    assert.ok(combined.includes("=== src/marketing/home.tsx ==="), "nothing excluded without --exclude");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("ui-prototyping and pr-sync load this skill instead of repeating its rules", () => {
  assert.ok(read("skills", "ui-prototyping", "SKILL.md").includes("load the `writing-ui-copy` skill"));
  assert.ok(read("commands", "pr-sync.md").includes("Load the `writing-ui-copy` skill"));
});

test("is registered for install, the plugin package, agent.yaml, and classified for pi", () => {
  assert.ok(/^ {2}- writing-ui-copy$/m.test(read("agent.yaml")));
  assert.ok(JSON.parse(read("package.json")).files.includes("skills/writing-ui-copy/"));
  const modules = JSON.parse(read("manifests", "install-modules.json")).modules;
  assert.ok(modules.some((m) => m.paths.includes("skills/writing-ui-copy")));
  assert.ok(Object.prototype.hasOwnProperty.call(JSON.parse(read("manifests", "pi-core.json")).skills.exclude, "writing-ui-copy"));
});

test("the zh-CN translation tracks the current SKILL.md", () => {
  const digest = crypto.createHash("sha256").update(fs.readFileSync(skillFile)).digest("hex");
  assert.match(translation, /^---\nname: writing-ui-copy\ndescription: '[^'\n]+'\nlocale: zh-CN\n/);
  assert.ok(translation.includes(`source_hash: ${digest}`), "re-sync i18n/zh-CN.md after editing SKILL.md");
  const headings = (text) => text.split("\n").filter((line) => /^#{2,3} /.test(line)).length;
  assert.strictEqual(headings(translation), headings(body));
});

console.log(`\nResults: Passed: ${passed}, Failed: ${failed}`);
process.exit(failed > 0 ? 1 : 0);
