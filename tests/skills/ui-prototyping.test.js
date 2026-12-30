#!/usr/bin/env node
"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");

const skillDir = path.join(path.resolve(__dirname, "..", ".."), "skills", "ui-prototyping");
const read = (...parts) => fs.readFileSync(path.join(skillDir, ...parts), "utf8");
const skill = read("SKILL.md");
const openpencil = read("references", "openpencil.md");
const stitch = read("references", "stitch.md");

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

console.log("\n=== Testing ui-prototyping skill ===\n");

test("frontmatter names the skill and quotes the description", () => {
  assert.match(skill, /^---\nname: ui-prototyping\ndescription: '[^\n]+'\n---\n/);
});

test("picks the tool from the code instead of asking", () => {
  assert.ok(skill.includes("The code decides; do not ask."));
  assert.ok(!skill.includes("AskUserQuestion"), "no tool question");
  assert.ok(skill.includes("| A page or screen that already has UI code: a change, a new state, a redraw | OP Studio |"));
  assert.ok(skill.includes("| A new page inside a product that has UI code | OP Studio,"));
  assert.ok(skill.includes("| The first screens of a new project that has no UI code yet | Stitch |"));
  assert.ok(skill.includes("| A visual spec, for a new or an existing product | Stitch for `DESIGN.md` and the component sheet only; its screens with OP Studio"));
  assert.ok(skill.includes("with one exception: Stitch named for a page that already has UI code"));
  assert.ok(skill.includes("draw it with OP Studio unless the user asks for Stitch again"));
});

test("description triggers on visual-spec requests and covers game and native UIs", () => {
  const description = skill.match(/^description: '([^\n]+)'$/m)[1];
  assert.ok(description.length <= 1024, `description is ${description.length} characters`);
  for (const word of ["视觉规范", "设计规范", "设计系统", "UI 风格", "面板和按钮的样式"]) {
    assert.ok(description.includes(word), `description misses ${word}`);
  }
  assert.ok(description.includes("game or native UI"));
  assert.ok(description.includes("Picks the tool from the code instead of asking"));
  assert.ok(description.includes("a page that already has UI code is drawn from that code with OP Studio"));
  assert.ok(description.includes("never converted from Stitch''s HTML"));
});

test("a visual spec is written from the reference and handed to non-web code by hand", () => {
  assert.ok(skill.includes("### 3. A visual spec, and products that are not web pages"));
  assert.ok(skill.includes("never its artwork, logos, or textures"));
  assert.ok(skill.includes("only the words go to Stitch"));
  assert.ok(skill.includes("A component sheet is product UI, not a legend"));
  assert.ok(skill.includes("Draw nothing else in Stitch"));
  assert.ok(skill.includes("**The screens, in OP Studio.**"));
  assert.ok(skill.includes("structure, fields, and data from the code; colours, type, and frames from `DESIGN.md`"));
  assert.ok(skill.includes("never convert that HTML into UI code"));
  assert.ok(skill.includes("one constant per token"));
  assert.ok(skill.includes("as a slot with its size and nine-slice margins"));
  assert.ok(stitch.includes("A visual spec: from the reference screenshots, as `SKILL.md` section 3 describes."));
});

test("board copy rules are cited by their section number", () => {
  assert.ok(skill.includes("### 4. Boards show the result only"));
  assert.strictEqual((stitch.match(/`SKILL\.md` section 4/g) || []).length, 2);
});

test("routes each tool to a reference that exists", () => {
  const refs = [...skill.matchAll(/`references\/([\w-]+\.md)`/g)].map((m) => m[1]);
  assert.deepStrictEqual([...new Set(refs)].sort(), ["openpencil.md", "stitch.md"]);
  for (const ref of refs) {
    assert.ok(fs.existsSync(path.join(skillDir, "references", ref)), `missing ${ref}`);
  }
});

test("OP Studio route drives the editor with the app-bundled op command line", () => {
  assert.ok(openpencil.includes('OP="/Applications/OP Studio.app/Contents/MacOS/op"'));
  assert.ok(openpencil.includes('export OPENPENCIL_DESKTOP_BIN="/Applications/OP Studio.app/Contents/MacOS/openpencil-desktop"'));
  assert.ok(!/OpenPencil\.app/.test(openpencil), "no path to the app under its old name");
  assert.ok(openpencil.includes('"$OP" start --headless --file'));
  assert.ok(openpencil.includes('"$OP" design @build.js'));
  assert.ok(openpencil.includes('"$OP" export --item <id>'));
  assert.ok(!openpencil.includes("op install --target"), "official skill is bundled, not installed as a plugin");
  assert.ok(!/Require version/.test(openpencil), "no version gate on the bundled CLI");
});

test("OP Studio design reference is bundled verbatim and pinned by hash", () => {
  const match = openpencil.match(/SHA-256: `([0-9a-f]{64})`/);
  assert.ok(match, "openpencil.md records the SHA-256 of the bundled reference");
  const bundled = fs.readFileSync(path.join(skillDir, "references", "openpencil-design.md"));
  const digest = require("crypto").createHash("sha256").update(bundled).digest("hex");
  assert.strictEqual(digest, match[1]);
});

test("OP Studio editor is closed while drawing and opened without asking when done", () => {
  assert.ok(openpencil.includes("Close a running editor"));
  assert.ok(openpencil.includes("Open OP Studio, no question"));
  assert.ok(!openpencil.includes("Ask before opening OP Studio"));
  assert.ok(skill.includes("When the boards are done, open them without asking: OP Studio opens the saved `.op`"));
  assert.ok(stitch.includes("open \"https://stitch.withgoogle.com/projects/<projectId>\"` without asking"));
});

test("attaches the finished prototype to its issue with spx, only when the number is known", () => {
  assert.ok(skill.includes("### 5. Attach the prototype to its issue"));
  assert.ok(skill.includes("spx issue marker --issue <N> --type prototype --value"));
  assert.ok(skill.includes("superwork/local-issue-state.json"), "finds the issue from the worktree record");
  assert.ok(skill.includes("Never guess the number from a branch name"));
  assert.ok(skill.includes("set the issue's prototype marker to the `.op` file"));
  assert.ok(skill.includes("spx issue comment --issue <N>"), "Stitch prototypes go on the issue as a comment");
  assert.ok(skill.includes("--attach docs/prototype/<feature>/stitch/designs/<slug>.png"));
});

test("large modules group boards into pages and each issue gets its own page", () => {
  assert.ok(skill.includes("**Group boards into pages.**"));
  assert.ok(skill.includes("Work for a new issue goes on its own new page"));
  assert.ok(skill.includes("never add boards to a page that predates the task"));
});

test("OP Studio route draws one page per run and writes back only this task's pages", () => {
  assert.ok(openpencil.includes('"pages": [{ "id", "name", "children": [boards] }]'), "documents the page format of the .op file");
  assert.ok(openpencil.includes('"$OP" design @/tmp/<feature>-<page id>.js --page <page id>'));
  assert.ok(openpencil.includes("replace the `children` of this task's pages"));
  assert.ok(openpencil.includes("`op page add` puts a stray frame on the new page"));
  assert.ok(openpencil.includes("A headless session damages boards on pages it never touched"));
});

test("board copy follows the repo's UI copy guide instead of copying colloquial code strings", () => {
  assert.ok(skill.includes("`docs/ui-copy.md`"));
  assert.ok(skill.includes("load the `writing-ui-copy` skill and follow it"));
  assert.ok(!skill.includes("no chatty second person"), "the copy rules live only in writing-ui-copy");
  assert.ok(skill.includes("a colloquial string in the code is rewritten on the board"));
});

test("Stitch route checks the server and keeps the key out of the repo", () => {
  assert.ok(stitch.includes("Run `clis stitch list_projects`."));
  assert.ok(stitch.includes("`STITCH_API_KEY` under `env` in `~/.claude/settings.json`"));
  assert.ok(stitch.includes("Never write a key into a repo file or a command line."));
});

test("Stitch route keeps the product's look and every screen in the repo", () => {
  assert.ok(stitch.includes("docs/prototype/\n  DESIGN.md"));
  assert.ok(stitch.includes("<feature>/stitch/"));
  assert.ok(stitch.includes("designs/<slug>.png"));
  assert.ok(stitch.includes("Never use `stitch-taste-design` for an existing product"));
  assert.ok(stitch.includes("Every later generation passes it as `designSystem`"));
});

test("Stitch route draws only a new project's first screens and a visual spec's component sheet", () => {
  assert.ok(stitch.includes("This route draws two things only"));
  assert.ok(stitch.includes("A page that already has UI code is drawn with OP Studio"));
  assert.ok(stitch.includes("Never write `DESIGN.md` from an existing page's code for Stitch"));
  assert.ok(stitch.includes("| Approved screens → `DESIGN.md` | `stitch-design-md` |"));
  for (const gone of ["stitch-code-to-design", "stitch-extract-design-md", "stitch-extract-static-html", "stitch-shadcn-ui"]) {
    assert.ok(!skill.includes(gone) && !stitch.includes(gone), `${gone} was removed from ECC`);
  }
});

test("Stitch route names only V1 tools the configured server serves", () => {
  for (const tool of ["create_project", "generate_screen_from_text", "edit_screens", "generate_variants", "download_file", "upload_design_md", "create_design_system_from_design_md"]) {
    assert.ok(stitch.includes(`\`${tool}\``), `missing ${tool}`);
  }
  assert.ok(!/conversation_send_message|canvas_list|file_get/.test(stitch), "V2 tool names do not exist on /mcp");
});

test("Stitch route downloads screens with the bundled fetch script that exists", () => {
  assert.ok(stitch.includes('FETCH="<skill dir>/../stitch-react-components/scripts/fetch-stitch.sh"'));
  assert.ok(fs.existsSync(path.join(skillDir, "..", "stitch-react-components", "scripts", "fetch-stitch.sh")));
});

test("every Stitch skill the route names is bundled", () => {
  const named = new Set([...stitch.matchAll(/`(stitch-[a-z-]+)`/g)].map((m) => m[1]));
  for (const name of named) {
    assert.ok(fs.existsSync(path.join(skillDir, "..", name, "SKILL.md")), `missing skill ${name}`);
  }
});

test("Figma is gone from the skill", () => {
  for (const file of ["SKILL.md", "references/openpencil.md", "references/stitch.md"]) {
    assert.ok(!/figma/i.test(read(file)), `${file} still mentions Figma`);
  }
  assert.ok(!fs.existsSync(path.join(skillDir, "references", "figma-plugin.md")));
  assert.ok(!fs.existsSync(path.join(skillDir, "scripts")));
  assert.ok(!fs.existsSync(path.join(skillDir, "templates")));
});

console.log(`\nResults: Passed: ${passed}, Failed: ${failed}`);
process.exit(failed > 0 ? 1 : 0);
