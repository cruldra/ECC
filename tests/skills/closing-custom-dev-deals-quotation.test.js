#!/usr/bin/env node
"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..", "..");
const skillDir = path.join(root, "skills", "closing-custom-dev-deals");
const templatePath = path.join(skillDir, "templates", "quotation.md");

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

const read = (file) => fs.readFileSync(file, "utf8");
const template = () => read(templatePath);
const specs = () => read(path.join(skillDir, "deliverable-specs.md"));
// The part an author copies into a project: everything inside the ````markdown fence.
const body = () => template().split("````markdown")[1].split("````")[0];

console.log("\n=== Testing closing-custom-dev-deals quotation template ===\n");

test("the quotation template exists", () => {
  assert.ok(fs.existsSync(templatePath), "missing templates/quotation.md");
});

test("the header carries every mandatory element of a UBL 2.1 Quotation (ISO/IEC 19845)", () => {
  const text = template();
  for (const field of [
    "文档编号",
    "出具日期",
    "报价有效期",
    "甲方",
    "乙方",
    "报价依据",
    "币种",
    "项目款",
    "报价明细",
  ]) {
    assert.ok(text.includes(field), `header lacks ${field}`);
  }
  assert.match(text, /ISO\/IEC 19845/);
  assert.match(text, /ISO\/IEC\/IEEE 15289/);
});

test("the document number follows the SRS scheme with QUO in place of SRS", () => {
  assert.match(template(), /HK-<项目代号>-QUO-<序号>/);
});

test("every item of the mandatory checklist has a place in the template", () => {
  const text = template();
  for (const item of [
    "编制单位",
    "版本",
    "报价有效期",
    "大写",
    "付款方式",
    "不包含的费用",
    "本次范围说明",
    "甲方前置义务",
    "交付顺延",
    "AI 功能验收标准",
    "保密声明",
    "功能页面总览",
  ]) {
    assert.ok(text.includes(item), `template lacks ${item}`);
  }
});

test("every quote is paid in full once at signing, never in installments", () => {
  const files = ["SKILL.md", "deliverable-specs.md", "contract-clauses.md", path.join("templates", "quotation.md")];
  for (const file of files) {
    const text = read(path.join(skillDir, file));
    const hit = text.match(/分期|首付|期次|第[一二三]期|尾款|质保金|打包/);
    assert.ok(!hit, `${file} still offers installments: ${hit && hit[0]}`);
  }
  assert.match(template(), /一次性.*全款/);
  assert.match(specs(), /一次性.*全款/);
});

test("the quotation states only the project amount, never tax or invoices", () => {
  const text = body();
  assert.match(text, /项目款/);
  const hit = text.match(/税|发票/);
  assert.ok(!hit, `body mentions ${hit && hit[0]}`);
  assert.ok(!/发票税率/.test(specs()), "checklist still asks for the invoice rate");
});

test("training is excluded and free maintenance is one month", () => {
  const text = body();
  assert.match(text, /\| 培训 \| 本次不提供培训/);
  assert.ok(!/\| 培训 \| \{/.test(text), "training is still offered as a line or deliverable");
  assert.match(text, /验收通过后 1 个月/);
  assert.ok(!/\{N\} 个月/.test(text), "maintenance length is still left open");
});

test("bank account details stay out of the quotation and go to the contract only", () => {
  const text = template();
  assert.ok(!/开户行|银行账号|收款账号/.test(text), "quotation must not carry bank account fields");
  assert.match(text, /收款账户.*合同/);
});

test("the template uses straight quotes, not corner brackets", () => {
  assert.ok(!/[「」]/.test(template()), "corner brackets found");
});

test("deliverable-specs points at the template instead of keeping its own outline", () => {
  const text = specs();
  assert.match(text, /templates\/quotation\.md/);
  assert.ok(!text.includes("三、团队配置与报价明细    ←"), "old chapter outline is still duplicated");
});

test("Word export reuses the requirements-spec converter rather than a copy", () => {
  assert.match(template(), /writing-requirements-spec\/scripts\/md2docx\.py/);
  assert.ok(
    fs.existsSync(path.join(root, "skills", "writing-requirements-spec", "scripts", "md2docx.py")),
    "md2docx.py has moved",
  );
  assert.ok(!fs.existsSync(path.join(skillDir, "scripts", "md2docx.py")), "duplicate converter");
});

console.log(`\nResults: Passed: ${passed}, Failed: ${failed}\n`);
process.exit(failed > 0 ? 1 : 0);
