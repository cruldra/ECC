#!/usr/bin/env node
"use strict";

const assert = require("assert");
const { spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const skillDir = path.join(path.resolve(__dirname, "..", ".."), "skills", "designing-extensible-kernels");
const body = fs.readFileSync(path.join(skillDir, "SKILL.md"), "utf8");
const guardsFile = path.join(skillDir, "references", "guards.md");
const guards = fs.readFileSync(guardsFile, "utf8");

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

console.log("\n=== Testing designing-extensible-kernels skill ===\n");

test("frontmatter names the skill with a single-line description under 1024 chars", () => {
  const m = body.match(/^---\nname: designing-extensible-kernels\ndescription: '([^'\n]+)'\n---\n/);
  assert.ok(m, "frontmatter must match name + single-quoted one-line description");
  assert.ok(m[1].length <= 1024, `description is ${m[1].length} chars, over 1024 limit`);
  assert.ok(m[1].includes("references/guards.md"));
});

test("keeps the sections in order", () => {
  const headings = body.split("\n").filter((line) => line.startsWith("## "));
  assert.deepStrictEqual(headings, [
    "## When to Use",
    "## Pass the Gate",
    "## How It Works",
    "## Decision Ladder for New Requirements",
    "## Real Costs to Plan For",
    "## Rolling Out: Guard Tests and ADRs",
    "## Examples",
    "## Before You Finish",
  ]);
});

test("blocks inner-platform / EAV misuse on ordinary business apps and routes to sibling skills", () => {
  assert.ok(body.includes("### When NOT to Use"));
  assert.ok(body.includes("inner-platform anti-pattern"));
  assert.ok(body.includes("`organizing-code`"));
  assert.ok(body.includes("`applying-design-patterns`"));
  assert.ok(body.includes("1:1 extension tables"));
  assert.ok(body.includes("**Open concept set.**"));
});

test("contains all five core rules, decision ladder, and real costs", () => {
  for (const heading of [
    "### 1. Keep the Core to 3 to 5 Primitives by Storage Shape",
    "### 2. Declare Concrete Concepts as Kinds, Never New Core Types",
    "### 3. Attach Behavior to Domain-Neutral Extension Points",
    "### 4. Separate Data-Core Purity From Presentation Templates",
    "### 5. Guard Both Sides: Core Purity and Script Hygiene",
  ]) {
    assert.ok(body.includes(heading), `missing ${heading}`);
  }
  assert.ok(body.includes("requires an Architecture Decision Record (ADR)"));
  assert.ok(body.includes("Never hardcode a static list of three module prefixes"));
  assert.ok(body.includes("all durable state"));
  assert.ok(body.includes("1. **Data only.**"));
  assert.ok(body.includes("4. **New core primitive (last resort).**"));
});

test("links to references/guards.md and uses generic examples without real project names", () => {
  assert.ok(body.includes("[references/guards.md](references/guards.md)"));
  assert.ok(fs.existsSync(guardsFile));
  assert.ok(guards.includes("[SKILL.md](../SKILL.md)"));
  assert.doesNotMatch(body + guards, /history-simulator|luffy-agent|great-war-1912/i);
});

const guardCode = (guards.match(/### Python Pattern[\s\S]*?```python\n([\s\S]*?)```/) || [])[1];

test("references/guards.md carries an executable Python guard template", () => {
  assert.ok(guardCode, "missing python code block under ### Python Pattern");
  assert.ok(guardCode.includes("def test_core_never_hardcodes_module_keys():"));
  assert.ok(guardCode.includes("def test_scripts_only_reference_declared_keys():"));
  assert.ok(guardCode.includes("def test_scripts_stay_within_max_lines():"));
});

const uv = spawnSync("uv", ["--version"], { encoding: "utf8" });
if (!guardCode || uv.status !== 0) {
  console.log("  - skipped running the guard template: needs uv");
} else {
  const writeIn = (dir, file, text = "") => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  };
  const runGuard = (dir) => {
    writeIn(dir, "tests/test_kernel_guards.py", guardCode);
    return spawnSync(
      "uv",
      ["run", "--quiet", "--no-project", "--with", "pytest", "pytest", "-q", "-p", "no:cacheprovider", "tests/test_kernel_guards.py"],
      { cwd: dir, encoding: "utf8" }
    );
  };

  const work = fs.mkdtempSync(path.join(os.tmpdir(), "extensible-kernels-"));
  try {
    writeIn(work, "core/world.py", 'ICON = "polity.png"\n');
    writeIn(work, "modules/polity/module.toml", 'name = "Polity"\n');
    writeIn(work, "modules/polity/defs/kinds.toml", 'nation = { name = "Nation" }\n');
    writeIn(work, "modules/polity/rules.lua", 'local k = "polity.nation"\n');

    test("guard template passes on a clean kernel and valid module scripts", () => {
      const res = runGuard(work);
      assert.strictEqual(res.status, 0, res.stdout + res.stderr);
    });

    test("guard template catches hardcoded module keys in core and undeclared keys or oversize files in scripts", () => {
      writeIn(work, "core/leak.py", 'BAD = "polity.nation"\n');
      writeIn(work, "modules/polity/typo.lua", 'local k = "polity.naton"\n');
      writeIn(work, "modules/polity/huge.lua", "-- line\n".repeat(805));

      const res = runGuard(work);
      assert.notStrictEqual(res.status, 0, "expected guard failures");
      const out = res.stdout + res.stderr;
      assert.ok(out.includes("polity.nation"), "should flag core leak");
      assert.ok(out.includes("polity.naton"), "should flag script typo");
      assert.ok(out.includes("huge.lua"), "should flag oversize script");
    });
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

console.log(`\nPassed: ${passed}, Failed: ${failed}`);
process.exit(failed > 0 ? 1 : 0);
