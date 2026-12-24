---
name: ui-prototyping
description: 'Draw UI prototypes, design boards, and state variants, and set a visual spec (视觉规范 / 设计规范 / 设计系统) for an app or a game. Picks the tool from the code instead of asking: a page that already has UI code is drawn from that code with OP Studio; Google Stitch is used only for the first screens of a new project with no UI code yet, and for the look of a visual spec (DESIGN.md and a component sheet), whose screens are then drawn with OP Studio. For a game or native UI (Bevy, egui, Unity, Godot, Qt, SwiftUI) the engine theme is written from DESIGN.md by hand, never converted from Stitch''s HTML. When the issue is known from context, attaches the finished prototype to it with spx. Use when the user asks for a 原型 / 设计稿 / 画板 / 状态变体 / 视觉规范 / 设计规范 / UI 风格 / 面板和按钮的样式, says 用 stitch 画, 用 op studio 画, or 用 openpencil 画 (the old name of OP Studio), or wants a feature''s screens mocked up.'
---

# UI Prototyping

A prototype answers one design question with boards that look like the finished product. Two tools can draw it. Both keep the result in the repo, so a prototype can be reviewed and diffed: OP Studio keeps the script that draws the boards, Stitch keeps the prompts and the downloaded screens.

## When to Use

- The user asks for a 原型, 设计稿, 画板, 状态变体, or 点击演示 of a feature.
- The user wants to compare design options side by side before building.
- The user names Stitch or OP Studio (formerly OpenPencil) for a mock-up.
- The user wants a visual spec (视觉规范, 设计规范, design system): panels, buttons, colours, type, often modelled on a reference game or app ("参考原版 hoi4 的 ui").
- The product is not a web page: a game drawn by an engine (Bevy and egui, Unity, Godot) or a native app. The boards are drawn the same way; section 3 says what is handed to the code.
- A new project has no UI code yet and needs its first screens.

## How It Works

### 1. Pick the tool

The code decides; do not ask. Stitch never sees the code: it invents structure and data, and a regenerated screen never comes out the same. So it draws only where there is no code to follow.

| What is drawn | Tool |
| --- | --- |
| A page or screen that already has UI code: a change, a new state, a redraw | OP Studio |
| A new page inside a product that has UI code | OP Studio, from the product's existing components and tokens |
| The first screens of a new project that has no UI code yet | Stitch |
| A visual spec, for a new or an existing product | Stitch for `DESIGN.md` and the component sheet only; its screens with OP Studio (section 3) |

A tool the user names wins, with one exception: Stitch named for a page that already has UI code. Then say in one sentence that Stitch cannot read the code and will redraw the page its own way, and draw it with OP Studio unless the user asks for Stitch again.

- **OP Studio**: the `op` command line drives the OP Studio editor. Boards are drawn node by node from the code, headless, and checked as exported images; the same script always draws the same boards. It is also the tool the component pictures in code comments are exported from (`writing-code-comments`).
- **Stitch**: [Google Stitch](https://stitch.withgoogle.com) generates whole screens from a prompt, fast and polished, and keeps the look as a design system that later screens reuse. The prompts and designs go to Google.

Then read only that tool's reference:

| Tool | Reference |
| --- | --- |
| Stitch | `references/stitch.md` |
| OP Studio | `references/openpencil.md` |

### 2. Shared steps, before drawing

1. **Pin the decision.** One sentence: what this board set should let the user decide or confirm. If there are competing options, draw each as its own board side by side. The prototype answers a question; it is not a redraw of the app.
2. **Read the product's tokens.** Colours, radii, and type sizes come from the app's theme file (`globals.css`, a theme module). OP Studio puts them in constants as hex; Stitch puts them in `docs/prototype/DESIGN.md`. Never invent a palette. Two cases have new tokens: a new project settles them in Stitch and keeps them in `DESIGN.md`, and a visual spec takes them from the reference the user named (section 3). Once `DESIGN.md` holds a look the code does not have yet, OP Studio takes its tokens from there.
3. **List the data first.** Tier tables, sample balances, states, copy, each with the file it came from. OP Studio keeps them in constants at the top of the drawing source, which the drawing code reads; Stitch writes them out literally in each screen's prompt.
4. **Boards in reading order.** Screens top to bottom or left to right, then edge cases (narrow width, long titles). No overview board, no notes board.
5. **Group boards into pages.** A large module (a marketplace, an admin console) keeps one drawing file (one Stitch project) and splits it into pages: one page per screen group or design round, named so a reader finds it in the page list (`首版 · 买家`, `LXF-116 · 市场改版`). Work for a new issue goes on its own new page, named after the issue and topic; never add boards to a page that predates the task, or the user cannot tell what this round added. A small prototype (one screen and its states) can stay on one page. A Stitch project has no pages; `references/stitch.md` puts the issue in each screen's title instead.
6. **Opening the app.** When the boards are done, open them without asking: OP Studio opens the saved `.op` (see `references/openpencil.md`), Stitch opens the project page in the browser (see `references/stitch.md`). OP Studio editor already open when work starts: close it first (`op` runs much slower against the desktop editor), draw headless, then reopen the file when done.

### 3. A visual spec, and products that are not web pages

A visual spec is the look every later screen follows. Stitch settles the look; OP Studio draws the screens in it, because only OP Studio follows the code.

1. **The look in words.** When the user names a reference ("参考原版 hoi4 的 ui"), read 2 to 4 screenshots of it (ask for them when the repo has none) and write `docs/prototype/DESIGN.md` in the sections `stitch-design-md` writes: palette in hex, type scale, frame and bevel style, spacing, button states. When the product already has a theme, start from it and say what the spec changes. Take the reference's direction, never its artwork, logos, or textures; the screenshots stay local and only the words go to Stitch.
2. **The component sheet, in Stitch.** One board: real components with product text, each in its states (panel and title bar; primary, secondary, and icon buttons as default, hover, pressed, and disabled; tabs, input, progress bar, tooltip, list row). A component sheet is product UI, not a legend, so section 4 allows it. Draw nothing else in Stitch: a real screen drawn there invents its own structure and data.
3. **The screens, in OP Studio.** Once the user approves the sheet, draw the screens that test the spec, such as the densest management panel and the main HUD, with OP Studio: structure, fields, and data from the code; colours, type, and frames from `DESIGN.md`. A spec that only works on the component sheet is not done.
4. **Hand-off when the product is not a web page.** Stitch screens are HTML and Tailwind. For a game drawn by an engine (Bevy and egui, Unity, Godot) or a native app (Qt, SwiftUI), never convert that HTML into UI code. The deliverables are `DESIGN.md`, the approved component sheet, and the OP Studio screens. The engine theme is written by hand from the `DESIGN.md` tokens into the product's theme module, one constant per token, as its own implementation task after the spec is approved (`spec`, then `writing-plans`).
5. **What Stitch cannot draw.** Stitch approximates textures (brushed metal, worn paper, bevelled nine-slice frames) with gradients and borders, and its fonts come from a fixed Google Fonts list with no CJK face. List each texture in `DESIGN.md` as a slot with its size and nine-slice margins, made separately (`gpt-image`, or by hand), and name the product's real fonts next to the Stitch stand-ins. Say both in the reply, so the user does not judge the textures from the boards.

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
   - **OP Studio**: set the issue's prototype marker to the `.op` file, which the kanban opens in OP Studio. The command replaces the existing marker, so a redraw at the same path needs no second run.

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

**Existing page.** User: "会员中心要加个额度进度条，会员 / 非会员 / 扣款失败三种，画个原型看看。" The page has UI code, so OP Studio without asking: follow `references/openpencil.md`, `build.js` draws three boards, each exported to PNG and checked, then open `membership.op` in OP Studio.

**Stitch named for an existing page.** User: "用 stitch 画一下报名页的已截止状态。" The page has UI code: say that Stitch cannot read the code and will redraw the page its own way, then draw it with OP Studio. Use Stitch only if the user asks for it again.

**New project.** User: "新项目还没写前端，用 stitch 出首页的两三个方案。" No UI code yet, so Stitch: follow `references/stitch.md`, generate the first option, then `generate_variants` on it for the others, each its own board. Once the user picks one, `stitch-design-md` writes `docs/prototype/DESIGN.md` from the project.

**Tool named.** User: "用 op studio 画一下报名页的报名中和已截止两个状态。" Follow `references/openpencil.md`.

**Visual spec for a game.** User: "给这个游戏定一套视觉规范，参考原版 hoi4 的 ui，包括面板、按钮，后续用这个风格做 hoi3 那样的内阁面板。" The game draws its UI with Bevy and egui. Write `DESIGN.md` from the reference screenshots, generate the component sheet in Stitch with that design system, download and check it, and open the project. After the user approves it, draw the cabinet panel with OP Studio from the game's politics code, in the new tokens. The reply lists the texture slots and the tokens to port into the egui theme module; writing that module is a separate task.

**Issue known.** The session prompt says "给 521 号工单画原型" for a page that has UI code, so OP Studio. After the boards are saved and opened, run `spx issue marker --issue 521 --type prototype --value docs/prototype/desktop-settings/openpencil/desktop-settings.op` and report the issue number and path.
