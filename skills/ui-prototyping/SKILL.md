---
name: ui-prototyping
description: 'Draw UI prototypes, design boards, and state variants, and set a visual spec (视觉规范 / 设计规范 / 设计系统) for an app or a game, including one modelled on a reference product. First ask which tool to use, Google Stitch or OpenPencil, unless the user already named one, then follow that tool''s reference. Covers any target: for a game or native UI (Bevy, egui, Unity, Godot, Qt, SwiftUI) Stitch draws the look and DESIGN.md, and the engine theme is written from DESIGN.md by hand, never converted from Stitch''s HTML. When the issue is known from context, attaches the finished prototype to it with spx. Use when the user asks for a 原型 / 设计稿 / 画板 / 状态变体 / 视觉规范 / 设计规范 / UI 风格 / 面板和按钮的样式, says 用 stitch 画 or 用 openpencil 画, or wants a feature''s screens mocked up.'
---

# UI Prototyping

A prototype answers one design question with boards that look like the finished product. Two tools can draw it. Both keep the result in the repo, so a prototype can be reviewed and diffed: OpenPencil keeps the script that draws the boards, Stitch keeps the prompts and the downloaded screens.

## When to Use

- The user asks for a 原型, 设计稿, 画板, 状态变体, or 点击演示 of a feature.
- The user wants to compare design options side by side before building.
- The user names Stitch or OpenPencil for a mock-up.
- The user wants a visual spec (视觉规范, 设计规范, design system): panels, buttons, colours, type, often modelled on a reference game or app ("参考原版 hoi4 的 ui").
- The product is not a web page: a game drawn by an engine (Bevy and egui, Unity, Godot) or a native app. The boards are drawn the same way; section 3 says what is handed to the code.

## How It Works

### 1. Pick the tool

If the user already named the tool, use it. Otherwise ask with `AskUserQuestion`, one question, two options:

- **Stitch**: [Google Stitch](https://stitch.withgoogle.com) generates whole screens from a prompt, in the product's look taken from its code. Fast and polished, but a regenerated screen never comes out the same, and the designs and prompts go to Google. Suits a new page, a redesign, or screens to show a client.
- **OpenPencil**: the `op` command line drives the OpenPencil editor. Boards are drawn node by node from the code, headless, and checked as exported images; the same script always draws the same boards. Suits a change to an existing page, and it is the tool the component pictures in code comments are exported from (`writing-code-comments`).

Put the recommended option first: Stitch for a new page, a redesign, or a visual spec, OpenPencil for a change to an existing page. Then read only that tool's reference:

| Tool | Reference |
| --- | --- |
| Stitch | `references/stitch.md` |
| OpenPencil | `references/openpencil.md` |

### 2. Shared steps, before drawing

1. **Pin the decision.** One sentence: what this board set should let the user decide or confirm. If there are competing options, draw each as its own board side by side. The prototype answers a question; it is not a redraw of the app.
2. **Read the product's tokens.** Colours, radii, and type sizes come from the app's theme file (`globals.css`, a theme module). OpenPencil puts them in constants as hex; Stitch puts them in `docs/prototype/DESIGN.md`. Never invent a palette. A visual spec is the one case where the tokens are new: they come from the reference the user named (section 3).
3. **List the data first.** Tier tables, sample balances, states, copy, each with the file it came from. OpenPencil keeps them in constants at the top of the drawing source, which the drawing code reads; Stitch writes them out literally in each screen's prompt.
4. **Boards in reading order.** Screens top to bottom or left to right, then edge cases (narrow width, long titles). No overview board, no notes board.
5. **Group boards into pages.** A large module (a marketplace, an admin console) keeps one drawing file (one Stitch project) and splits it into pages: one page per screen group or design round, named so a reader finds it in the page list (`首版 · 买家`, `LXF-116 · 市场改版`). Work for a new issue goes on its own new page, named after the issue and topic; never add boards to a page that predates the task, or the user cannot tell what this round added. A small prototype (one screen and its states) can stay on one page. A Stitch project has no pages; `references/stitch.md` puts the issue in each screen's title instead.
6. **Opening the app.** When the boards are done, open them without asking: OpenPencil opens the saved `.op` (see `references/openpencil.md`), Stitch opens the project page in the browser (see `references/stitch.md`). OpenPencil editor already open when work starts: close it first (`op` runs much slower against the desktop editor), draw headless, then reopen the file when done.

### 3. A visual spec, and products that are not web pages

A visual spec is a prototype whose decision is the look every later screen follows. Draw it in Stitch unless the user named OpenPencil: Stitch keeps the look as a design system, so later screens reuse it.

1. **The look in words.** When the user names a reference ("参考原版 hoi4 的 ui"), read 2 to 4 screenshots of it (ask for them when the repo has none) and write `docs/prototype/DESIGN.md` in the sections `stitch-extract-design-md` produces: palette in hex, type scale, frame and bevel style, spacing, button states. When the product already has a theme, start from it and say what the spec changes. Take the reference's direction, never its artwork, logos, or textures; the screenshots stay local and only the words go to Stitch.
2. **Boards that prove it.** One component sheet: real components with product text, each in its states (panel and title bar; primary, secondary, and icon buttons as default, hover, pressed, and disabled; tabs, input, progress bar, tooltip, list row). A component sheet is product UI, not a legend, so section 4 allows it. Then one or two real screens that stress the spec, such as the densest management panel and the main HUD. A spec that only works on the component sheet is not done.
3. **Hand-off when the product is not a web page.** Stitch screens are HTML and Tailwind. For a game drawn by an engine (Bevy and egui, Unity, Godot) or a native app (Qt, SwiftUI), never convert that HTML into UI code. The deliverables are the approved screenshots and `DESIGN.md`. The engine theme is written by hand from the `DESIGN.md` tokens into the product's theme module, one constant per token, as its own implementation task after the spec is approved (`spec`, then `writing-plans`).
4. **What Stitch cannot draw.** Stitch approximates textures (brushed metal, worn paper, bevelled nine-slice frames) with gradients and borders, and its fonts come from a fixed Google Fonts list with no CJK face. List each texture in `DESIGN.md` as a slot with its size and nine-slice margins, made separately (`gpt-image`, or by hand), and name the product's real fonts next to the Stitch stand-ins. Say both in the reply, so the user does not judge the textures from the boards.

### 4. Boards show the result only

A board holds the designed interface and nothing else. Every board should look like a screenshot of the finished product.

Never draw onto the canvas:

- a 问题与改法 / 现状 vs 改法 column, or any before-and-after pair
- an analysis, critique, or list of what is wrong with the current screen
- design rationale, 设计说明, why-this-works captions, spec callouts
- an overview board, a legend, a how-to-demo board, a changelog

The reasoning is the chat reply, not a layer. The user looks at the canvas to judge the design; a wall of red commentary next to it makes them read instead of look, and it ages the moment the design changes.

The only text allowed on a board is text that belongs to the product: labels, values, copy, empty states, error messages. Board names carry the screen name and its state (`Prototype / 报名页 · 报名中`), nothing else.

That product text is written the way the shipped interface must read: load the `writing-ui-copy` skill and follow it, which puts the repo's own guide (for example `docs/ui-copy.md`) first. Copy taken over from existing code follows the same rules, so a colloquial string in the code is rewritten on the board, not copied.

Reproducing a current screen is fine when the user asks to compare — draw it as its own board named `现状`, still with no annotations on it. Put what is wrong with it in the reply.

### 5. Attach the prototype to its issue

The superwork kanban shows each issue's 原型路径 and opens it in the tool that drew it. When the boards are done and the issue number is known, attach the prototype without asking.

1. **Find the issue number.** The first source that names one wins:
   - The user's message or the session prompt: `#521`, `521 号工单`, `issue 521`.
   - The worktree the session runs in. The kanban records each issue's worktree in the local issue-state file of the repo:

     ```bash
     jq -r --arg w "$(git rev-parse --show-toplevel)" \
       'to_entries[] | select(.key | startswith("forge:")) | select(.value.worktreePath == $w) | .key | ltrimstr("forge:")' \
       "$(git rev-parse --git-common-dir)/superwork/local-issue-state.json"
     ```

   Never guess the number from a branch name or an issue title. No number found: skip the next step and say in the reply that the prototype is not attached to any issue.
2. **Attach it.** Run from inside the repo, with paths relative to the repo root. When a command fails, report the error; do not hand-edit the issue body. The `ecc:using-spx-cli` skill covers spx.
   - **OpenPencil**: set the issue's prototype marker to the `.op` file, which the kanban opens in OpenPencil. The command replaces the existing marker, so a redraw at the same path needs no second run.

     ```bash
     spx issue marker --issue <N> --type prototype --value docs/prototype/<feature>/openpencil/<feature>.op
     ```

   - **Stitch**: the prototype marker only takes a `.op` file, so post a comment instead: the project link in the body and every screenshot attached. Attachments work on Gitea only; on GitHub the comment carries the link alone.

     ```bash
     spx issue comment --issue <N> --body "原型：https://stitch.withgoogle.com/projects/<projectId>" \
       --attach docs/prototype/<feature>/stitch/designs/<slug>.png
     ```

3. **Report it.** Name the issue number and the attached path or link in the reply.

## Examples

**Tool not named.** User: "会员中心要加个额度进度条，会员 / 非会员 / 扣款失败三种，画个原型看看。" This changes an existing page, so ask with OpenPencil first. On OpenPencil, follow `references/openpencil.md`: `build.js` draws three boards, each exported to PNG and checked, then open `membership.op` in OpenPencil. On Stitch, follow `references/stitch.md`: three prompts, three screens generated with the product's design system, each downloaded and checked, then open the project page.

**New page.** User: "用 stitch 给应用市场画个新首页，出两三个方案。" Skip the question and follow `references/stitch.md`: generate the first option, then `generate_variants` on it for the others, each its own board.

**Tool named.** User: "用 openpencil 画一下报名页的报名中和已截止两个状态。" Skip the question and follow `references/openpencil.md`.

**Visual spec for a game.** User: "给这个游戏定一套视觉规范，参考原版 hoi4 的 ui，包括面板、按钮，后续用这个风格做 hoi3 那样的内阁面板。" The game draws its UI with Bevy and egui. Ask the tool question with Stitch first. On Stitch, write `DESIGN.md` from the reference screenshots (section 3), then generate the component sheet and a cabinet panel with that design system, download and check both, and open the project. The reply lists the texture slots and the tokens to port into the egui theme module; writing that module is a separate task.

**Issue known.** The session prompt says "给 521 号工单画原型" and the user picks OpenPencil. After the boards are saved and opened, run `spx issue marker --issue 521 --type prototype --value docs/prototype/desktop-settings/openpencil/desktop-settings.op` and report the issue number and path.
