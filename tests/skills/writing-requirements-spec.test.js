#!/usr/bin/env node
"use strict";

const assert = require("assert");
const crypto = require("crypto");
const { spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const skillDir = path.join(path.resolve(__dirname, "..", ".."), "skills", "writing-requirements-spec");
const skillFile = path.join(skillDir, "SKILL.md");
const scripts = path.join(skillDir, "scripts");
const body = fs.readFileSync(skillFile, "utf8");
const translation = fs.readFileSync(path.join(skillDir, "i18n", "zh-CN.md"), "utf8");
const outline = fs.readFileSync(path.join(skillDir, "references", "srs-outline.md"), "utf8");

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
  return fs.mkdtempSync(path.join(os.tmpdir(), "writing-requirements-spec-"));
}

function run(script, args, options = {}) {
  return spawnSync("python3", ["-I", path.join(scripts, script), ...args], { encoding: "utf8", ...options });
}

// Calls one function of a bundled script with a JSON argument and returns its JSON result.
function call(script, fn, arg) {
  const code = `
import importlib.util, json, sys
spec = importlib.util.spec_from_file_location("m", sys.argv[1])
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
print(json.dumps(getattr(module, sys.argv[2])(json.loads(sys.argv[3])), ensure_ascii=False))
`;
  const result = spawnSync("python3", ["-I", "-c", code, path.join(scripts, script), fn, JSON.stringify(arg)], { encoding: "utf8" });
  assert.strictEqual(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

const INTERNAL = [
  "# 需求",
  "",
  "背景见会议 [00][03]。",
  "",
  "| 编号 | 需求 | 优先级 | 状态 | 来源 |",
  "|---|---|---|---|---|",
  "| FR-01 | 系统应支持上传 PDF | 必须 | 已确认 | [04][12] |",
  "| FR-02 | 系统应导出 Word | 应该 | 推断 | — |",
  "",
  "| 数据对象 | 说明 |",
  "|---|---|",
  "| 订单 | 记录数据来源和审核状态 |",
  "",
].join("\n");

console.log("\n=== Testing writing-requirements-spec ===\n");

test("frontmatter names the skill and keeps the description within 1024 characters", () => {
  const match = body.match(/^---\nname: writing-requirements-spec\ndescription: '([^'\n]+)'\n---\n/);
  assert.ok(match, "frontmatter shape");
  assert.ok(match[1].length <= 1024, `description is ${match[1].length} characters`);
});

test("keeps the sections in order", () => {
  const headings = body.split("\n").filter((line) => line.startsWith("## "));
  assert.deepStrictEqual(headings, ["## When to Use", "## How It Works", "## Examples"]);
});

test("every bundled script is stdlib-only, exists, and runs through uv from the skill directory", () => {
  for (const name of ["condense_srt.py", "strip_annotations.py", "md2docx.py"]) {
    const source = fs.readFileSync(path.join(scripts, name), "utf8");
    assert.ok(source.startsWith('# /// script\n# requires-python = ">=3.10"\n# dependencies = []\n# ///\n'), `${name} PEP 723 header`);
  }
  for (const name of ["condense_srt.py", "strip_annotations.py", "md2docx.py"]) {
    assert.ok(body.includes(`uv run --script \${CLAUDE_SKILL_DIR}/scripts/${name}`), `${name} invocation`);
  }
  assert.ok(body.includes("`references/srs-outline.md`"));
});

test("the outline carries the requirement columns and the three appendices", () => {
  assert.ok(outline.includes("| 编号 | 需求 | 优先级 | 状态 | 来源 |"));
  for (const heading of ["## 附录 A 待确认问题", "## 附录 B 沟通共识", "## 附录 C 甲方需提供的资料", "### 3.6 模型与数据需求"]) {
    assert.ok(outline.includes(heading), heading);
  }
});

test("condense_srt joins each minute's cues on one line, across hours, BOM, CRLF and multi-line cues", () => {
  const srt = "\ufeff1\r\n00:00:00,200 --> 00:00:04,200\r\n第一句\r\n\r\n2\r\n00:00:59,000 --> 00:01:01,000\r\n第二句\r\n续行\r\n\r\n"
    + "3\r\n00:01:30,000 --> 00:01:31,000\r\n第三句\r\n\r\n4\r\n01:02:00,000 --> 01:02:01,000\r\n第四句\r\n";
  assert.strictEqual(call("condense_srt.py", "condense", srt), "[00] 第一句 / 第二句 / 续行\n[01] 第三句\n[62] 第四句\n");
});

test("strip_annotations drops the status and source columns and minute markers, leaving other tables alone", () => {
  const result = call("strip_annotations.py", "strip", INTERNAL);
  assert.ok(result.includes("背景见会议。"), "markers removed from prose");
  assert.ok(result.includes("| 编号 | 需求 | 优先级 |"));
  assert.ok(result.includes("| FR-01 | 系统应支持上传 PDF | 必须 |"));
  assert.ok(!/已确认|推断|\[\d\d\]/.test(result), "no status or minute left");
  assert.ok(result.includes("| 订单 | 记录数据来源和审核状态 |"), "business table kept whole");
});

test("strip_annotations refuses to overwrite and reports leftover internal words", () => {
  const dir = tempDir();
  const source = path.join(dir, "v0.1.md");
  const target = path.join(dir, "v1.0.md");
  fs.writeFileSync(source, INTERNAL);
  const first = run("strip_annotations.py", [source, target]);
  assert.strictEqual(first.status, 0, first.stderr);
  assert.ok(first.stderr.includes("背景见会议。"), "flags the 会议 line");
  fs.writeFileSync(target, "kept");
  const second = run("strip_annotations.py", [source, target]);
  assert.notStrictEqual(second.status, 0);
  assert.strictEqual(fs.readFileSync(target, "utf8"), "kept");
});

test("--check exits 1 while internal words remain and 0 once they are gone", () => {
  const dir = tempDir();
  const file = path.join(dir, "v1.0.md");
  fs.writeFileSync(file, "| 版本 | V1.0 草稿 |\n");
  assert.strictEqual(run("strip_annotations.py", ["--check", file]).status, 1);
  fs.writeFileSync(file, "| 版本 | V1.0 |\n");
  assert.strictEqual(run("strip_annotations.py", ["--check", file]).status, 0);
});

test("md2docx sizes columns by header and average content, between 4 and 40", () => {
  const markdown = "| 编号 | 需求 |\n|---|---|\n| FR-01 | " + "长".repeat(50) + " |\n| FR-02 | 短 |\n";
  const separator = call("md2docx.py", "set_column_widths", markdown).split("\n")[1];
  assert.strictEqual(separator, `|${"-".repeat(5)}|${"-".repeat(40)}|`);
});

const pandoc = spawnSync("pandoc", ["--version"], { encoding: "utf8" });
if (pandoc.status === 0) {
  test("md2docx writes a Word file whose every table is full width with borders and a tinted header", () => {
    const dir = tempDir();
    const source = path.join(dir, "spec.md");
    fs.writeFileSync(source, "# 标题\n\n| 项目 | 内容 |\n|---|---|\n| 版本 | V1.0 |\n\n" + call("strip_annotations.py", "strip", INTERNAL));
    const result = run("md2docx.py", [source]);
    assert.strictEqual(result.status, 0, result.stderr);
    const unzip = (member) => spawnSync("unzip", ["-p", path.join(dir, "spec.docx"), member], { encoding: "utf8" }).stdout;
    const tables = unzip("word/document.xml").match(/<w:tblPr>.*?<\/w:tblPr>/g) || [];
    assert.strictEqual(tables.length, 3);
    for (const table of tables) {
      assert.ok(table.includes("<w:tblBorders>"), "borders");
      assert.ok(table.includes('<w:tblW w:type="pct" w:w="5000" />'), "full width");
    }
    assert.ok(unzip("word/styles.xml").includes('w:fill="E7EEF7"'), "header fill");
  });

  test("md2docx writes matching Word bookmarks, underlined internal hyperlinks, and tooltips without distorting column widths", () => {
    const dir = tempDir();
    const source = path.join(dir, "linked.md");
    const doc = [
      "---",
      "title: FR-05 测试文档",
      "---",
      "",
      "## 2.6 假设与依赖",
      "",
      "| 编号 | 假设 / 依赖 | 不成立时的影响 |",
      "|---|---|---|",
      "| AS-01 | 甲方在开发启动前提供合规点体系和完整示例 | FR-05、FR-06 无法细化，工期顺延 |",
      "| AS-02 | 甲方协调鉴定所提供历史鉴定意见数据 | 过错点分级（FR-07）效果下降 |",
      "",
      "## 3.2 功能需求",
      "",
      "| 编号 | 需求 | 优先级 |",
      "|---|---|---|",
      '| FR-05 | 系统应按甲方的合规点体系，从主体、执业、诊疗、药械"四类合规维度"逐项检查病历并列出疑似过错点 (含括号) | 必须 |',
      "| FR-06 | 系统应按甲方方法论的三层步骤依次分析；每层的输入、判断规则和输出由甲方提供 | 必须 |",
      "| FR-07 | 系统应把过错点分为表象问题和可定责问题，判断时参考鉴定机构历史结论的倾向 | 必须 |",
      "",
    ].join("\n");
    fs.writeFileSync(source, doc);
    const result = run("md2docx.py", [source]);
    assert.strictEqual(result.status, 0, result.stderr);
    const unzip = (member) => spawnSync("unzip", ["-p", path.join(dir, "linked.docx"), member], { encoding: "utf8" }).stdout;
    const xml = unzip("word/document.xml");
    const styles = unzip("word/styles.xml");

    const bookmarks = new Set([...xml.matchAll(/<w:bookmarkStart\b[^>]*w:name="([^"]+)"/g)].map((m) => m[1]));
    for (const name of ["_id_as_01", "_id_as_02", "_id_fr_05", "_id_fr_06", "_id_fr_07"]) {
      assert.ok(bookmarks.has(name), `missing bookmark ${name}`);
    }

    const links = [...xml.matchAll(/<w:hyperlink\b[^>]*w:anchor="([^"]+)"([^>]*)>/g)];
    assert.strictEqual(links.length, 3, "three referenced IDs linked");
    for (const [, anchor] of links) {
      assert.ok(bookmarks.has(anchor), `dangling anchor ${anchor}`);
    }
    const fr05Link = links.find((m) => m[1] === "_id_fr_05");
    assert.ok(fr05Link && fr05Link[2].includes("w:tooltip="), "FR-05 link carries hover tooltip");
    assert.ok(fr05Link[2].includes("四类合规维度"), "tooltip shows target requirement text");

    const hyperlinkStyle = styles.match(/<w:style[^>]*w:styleId="Hyperlink"[\s\S]*?<\/w:style>/);
    assert.ok(hyperlinkStyle && hyperlinkStyle[0].includes('<w:u w:val="single" />'), "Hyperlink style is underlined");

    // 编号列与引用列宽都按原始文字算，不被锚点和悬停提示语法撑宽
    const grids = xml.match(/<w:tblGrid>.*?<\/w:tblGrid>/g) || [];
    assert.strictEqual(grids.length, 2);
    const asCols = [...grids[0].matchAll(/w:w="(\d+)"/g)].map((m) => Number(m[1]));
    assert.ok(asCols[0] < 1200 && asCols[1] > asCols[2], `unexpected AS column widths: ${asCols}`);
    const frCols = [...grids[1].matchAll(/w:w="(\d+)"/g)].map((m) => Number(m[1]));
    assert.ok(frCols[0] < 1200 && frCols[1] > frCols[0] * 3, `unexpected FR column widths: ${frCols}`);
  });
} else {
  console.log("  - skipped the Word export test: pandoc is not installed");
}

test("md2docx link_references anchors table IDs and turns references elsewhere into internal links", () => {
  const markdown = [
    "| 编号 | 说明 | 影响 |",
    "|---|---|---|",
    "| AS-01 | 提供合规点 | FR-05、FR-06 无法细化 |",
    "| FR-05 | 系统应按 **四类维度** 检查 `PDF` \\| 表格 | 必须 |",
    "| FR-06 | 系统应按三层步骤分析 | 必须 |",
    "| A-01 | 是否判读影像？ | 见 FR-05 |",
    "",
    "正文也提到（FR-06）和 A-01。",
  ].join("\n");
  const out = call("md2docx.py", "link_references", markdown);
  assert.ok(out.includes("| [AS-01]{#id_as_01} | 提供合规点 | [FR-05](#id_fr_05 "));
  assert.ok(out.includes(")、[FR-06](#id_fr_06 ") || out.includes('")、[FR-06](#id_fr_06 '));
  assert.ok(out.includes("| [FR-05]{#id_fr_05} |"));
  assert.ok(out.includes('系统应按 四类维度 检查 PDF / 表格'), "tooltip strips markdown and replaces pipes");
  assert.ok(out.includes("正文也提到（[FR-06](#id_fr_06 "));
  assert.ok(out.includes("和 [A-01](#id_a_01 "));
});

test("md2docx link_references skips frontmatter, code, headings, existing links, partial/undefined IDs, self-refs and duplicate anchors", () => {
  const markdown = [
    "---",
    "title: FR-05 规格",
    "---",
    "",
    "### FR-05 标题",
    "",
    "| 编号 | 需求 |",
    "|---|---|",
    "| FR-05 | 系统应自查 FR-05 不自链，见 FR-99 与 HK-MEDLAW-SRS-001 |",
    "| 1 | 纯数字编号不做锚点 |",
    "",
    "| 编号 | 重复表 |",
    "|---|---|",
    "| FR-05 | 重复出现的同编号应链接回首个定义，不生成重复锚点 |",
    "",
    "行内代码 `FR-05`，已有链接 [FR-05](https://example.com) 和 [FR-05](#old)，",
    "已有 span [FR-05]{#keep}，HTML <span id=\"FR-05\">x</span>，",
    "裸网址 https://example.com/FR-05 与 https://example.com/doc，FR-05，",
    "边界测试 FR-050、FR-05.1、CFR-05、1。",
    "",
    "```",
    "FR-05",
    "```",
  ].join("\n");
  const out = call("md2docx.py", "link_references", markdown);
  assert.ok(out.includes("title: FR-05 规格"), "frontmatter untouched");
  assert.ok(out.includes("### FR-05 标题"), "heading untouched");
  assert.strictEqual((out.match(/\{#id_fr_05\}/g) || []).length, 1, "only first definition anchored");
  assert.ok(out.includes("| [FR-05]{#id_fr_05} | 系统应自查 FR-05 不自链，见 FR-99 与 HK-MEDLAW-SRS-001 |"), "no self-link or undefined link");
  assert.ok(out.includes("| 1 | 纯数字编号不做锚点 |"), "bare numeric ID ignored");
  assert.ok(out.includes("| [FR-05](#id_fr_05 "), "duplicate definition links back to first");
  assert.ok(out.includes("行内代码 `FR-05`"), "inline code untouched");
  assert.ok(out.includes("[FR-05](https://example.com)"), "existing url link untouched");
  assert.ok(out.includes("[FR-05](#old)"), "existing anchor link untouched");
  assert.ok(out.includes("[FR-05]{#keep}"), "existing span untouched");
  assert.ok(out.includes('<span id="FR-05">x</span>'), "html tag untouched");
  assert.ok(out.includes("裸网址 https://example.com/FR-05 与 https://example.com/doc，[FR-05](#id_fr_05 "), "url protected while trailing Chinese comma + ID links");
  assert.ok(out.includes("边界测试 FR-050、FR-05.1、CFR-05、1。"), "partial IDs and bare numbers untouched");
  assert.ok(out.includes("```\nFR-05\n```"), "fenced code block untouched");
});

test("the outline and skill docs explain automatic ID cross-reference links and appendix ID prefixes", () => {
  assert.ok(outline.includes("A-01") && outline.includes("C-01"), "appendix A/C ID prefixes in outline");
  assert.ok(outline.includes("FR-05、FR-06"), "full ID citation guidance in outline");
  assert.ok(body.includes("Word bookmark") && body.includes("internal link"), "SKILL.md documents Word internal links");
  assert.ok(translation.includes("Word 书签") && translation.includes("跳转链接"), "zh-CN translation documents Word internal links");
});

test("the header takes 乙方 from the vault, 甲方 from the README and numbers the document HK-…-SRS-…", () => {
  const command = "bash ${CLAUDE_PLUGIN_ROOT}/skills/closing-custom-dev-deals/scripts/vault.sh show company-profile.md";
  const vault = fs.readFileSync(path.join(skillDir, "..", "closing-custom-dev-deals", "scripts", "vault.sh"), "utf8");
  assert.ok(vault.includes("vault.sh show [name.md]"), "vault.sh can decrypt a single file");
  for (const text of [body, translation]) {
    assert.ok(text.includes(command), "乙方 from company-profile.md only");
    assert.ok(text.includes("`HK-<项目代号>-SRS-<序号>`"), "numbering rule");
    assert.ok(text.includes("`ai-civics` → `AICIVICS`"), "project code example");
  }
  assert.ok(body.includes("the `客户：` line of the project's `README.md`"), "甲方 from the README");
  assert.ok(!body.includes("(company profile, README)"), "the old open-ended rule is gone");
});

test("the zh-CN translation tracks the current SKILL.md", () => {
  const digest = crypto.createHash("sha256").update(fs.readFileSync(skillFile)).digest("hex");
  assert.match(translation, /^---\nname: writing-requirements-spec\ndescription: '[^'\n]+'\nlocale: zh-CN\n/);
  assert.ok(translation.includes(`source_hash: ${digest}`), "re-sync i18n/zh-CN.md after editing SKILL.md");
  const headings = (text) => text.split("\n").filter((line) => /^#{2,3} /.test(line)).length;
  assert.strictEqual(headings(translation), headings(body));
});

console.log(`\nResults: Passed: ${passed}, Failed: ${failed}`);
process.exit(failed > 0 ? 1 : 0);
