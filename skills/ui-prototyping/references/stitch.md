# Stitch Route

This route draws two things only: the first screens of a new project that has no UI code yet, and the component sheet of a visual spec (`SKILL.md` section 3). A page that already has UI code is drawn with OP Studio, because [Google Stitch](https://stitch.withgoogle.com) never sees the code. Stitch generates the screens in a cloud project, and its tools are called from the shell through `clis stitch`. The repo keeps what a reviewer needs: the product's `DESIGN.md`, every prompt sent, and the HTML and screenshot of every screen. Stitch does not regenerate a screen the same way twice, so the downloaded files, not the prompts, are the record of what was approved.

The `stitch-*` skills bundled with ECC cover each Stitch task in depth. This route says which one to use when, and where the files go; read a skill only when its step comes up.

| Step | Skill |
| --- | --- |
| A new web look → `DESIGN.md` | `stitch-taste-design` |
| `DESIGN.md` → Stitch design system | `stitch-manage-design-system` |
| Prompt wording | `stitch-enhance-prompt` |
| Generate, edit, variants | `stitch-generate-design` |
| Approved screens → `DESIGN.md` | `stitch-design-md` |

Those skills describe two tool sets, `/mcp/v1` and `/mcp/v2`. The server behind `clis stitch` (`https://stitch.googleapis.com/mcp`) serves the V1 set: `create_project`, `generate_screen_from_text`, `edit_screens`, `generate_variants`, `download_file`, `upload_design_md`, `create_design_system_from_design_md`, `apply_design_system`. Follow their V1 instructions, and call a tool as `clis stitch <tool> key=value`; `clis help stitch` explains long texts, lists and waiting.

## Check the server first

Run `clis stitch list_projects`. When it answers 401 or 403, or names a missing `STITCH_API_KEY`, stop and tell the user to put the key in `STITCH_API_KEY` under `env` in `~/.claude/settings.json`. Never write a key into a repo file or a command line.

## Layout in the target repo

```text
docs/prototype/
  DESIGN.md                 # one per repo: the product's look, extracted from its code
  <feature>/stitch/
    metadata.json           # projectId, designSystem, and one entry per screen
    prompts.md              # every prompt sent, in order, under the title of the screen it made
    designs/<slug>.html     # downloaded HTML of each screen
    designs/<slug>.png      # downloaded screenshot of each screen
```

`metadata.json`:

```json
{
  "projectId": "4044680601076201931",
  "designSystem": "assets/15996705518239280238",
  "screens": [
    { "id": "98b50e2ddc9943efb387052637738f61", "title": "LXF-116 · 市场首页 · 默认", "deviceType": "DESKTOP", "file": "designs/market-home.png" }
  ]
}
```

The `stitch-*` skills default to a `.stitch/` directory at the repo root. In this route every file goes to the paths above instead.

## Procedure

Do the shared steps in `SKILL.md` first (decision, data). Then:

1. **The look.** Write `docs/prototype/DESIGN.md` before the first screen when the look is known:
   - A visual spec: from the reference screenshots, as `SKILL.md` section 3 describes.
   - A new web project whose look the user describes, or that should look premium rather than generic: with `stitch-taste-design`.

   Otherwise skip it: the first generation lets Stitch create a design system, and once the user approves the screens, `stitch-design-md` writes `docs/prototype/DESIGN.md` from the project, and the new code takes its theme from that file. Never write `DESIGN.md` from an existing page's code for Stitch: that page is drawn with OP Studio. Never use `stitch-taste-design` for an existing product: it invents a new look in premium web styling.
2. **The project.** One Stitch project per feature. When `metadata.json` has a `projectId`, reuse it (`get_project`). Otherwise call `create_project` with the title `<repo> · <feature>` and write the id to `metadata.json`.
3. **The design system.** When `metadata.json` has no `designSystem` and `docs/prototype/DESIGN.md` exists, upload it into the project as `stitch-manage-design-system` describes (`upload_design_md`, then `create_design_system_from_design_md`) and record the asset id. Without `DESIGN.md`, the first generation leaves `designSystem` empty and records the id Stitch creates (from `output_components`, or `list_design_systems`). Every later generation passes it as `designSystem`, so the screens keep one look.
4. **One prompt per board.** Write it in the structure `stitch-enhance-prompt` teaches: the screen and its state, the layout from top to bottom, the components, the data values from the shared step's constants written out literally, and the product copy word for word under the rules in `SKILL.md` section 4. Append it to `prompts.md` under the screen title before sending.
5. **Generate.** `generate_screen_from_text` with `projectId`, `prompt`, `designSystem`, and `deviceType` (`DESKTOP` unless the feature is for phones; a PC game is `DESKTOP`). It takes minutes. On a timeout do not retry; call `get_screen` every 30 seconds, at most 10 times. Show the user any text or suggestions in `output_components`. For competing options (shared step 1), generate the first option, then `generate_variants` on it with `variantCount` 2 or 3; each variant is its own board.
6. **Download every screen.** Each screen's `htmlCode` and `screenshot` carry a `downloadUrl`. Fetch both with the script bundled in the sibling `stitch-react-components` skill, which reads `STITCH_API_KEY` from the environment and writes the file itself:

   ```bash
   FETCH="<skill dir>/../stitch-react-components/scripts/fetch-stitch.sh"
   bash "$FETCH" "<screenshot.downloadUrl>" docs/prototype/<feature>/stitch/designs/<slug>.png
   bash "$FETCH" "<htmlCode.downloadUrl>" docs/prototype/<feature>/stitch/designs/<slug>.html
   ```

   `<skill dir>` is the directory of this skill's `SKILL.md`. Use `download_file` only when the script fails: it returns the screenshot as base64 text, which costs many tokens. Then add the screen to `metadata.json`.
7. **Check every screenshot.** Read each PNG. A screen fails when a value or label differs from the data constants, the copy breaks the rules in `SKILL.md` section 4, anything is cut off, or the screen carries notes, rationale, or before-and-after text. Fix it with `edit_screens` on that screen alone with one targeted prompt, then download it again. Generate from scratch only when the layout itself is wrong.
8. **Open the project.** When every screen passes, run `open "https://stitch.withgoogle.com/projects/<projectId>"` without asking, and put the same link in the reply.

## Pages

A Stitch project has no pages. The screen title carries the round: `<issue> · <screen> · <state>`, such as `LXF-116 · 市场首页 · 默认`. Work for a new issue adds screens under its own prefix and leaves screens of earlier rounds as they are.
