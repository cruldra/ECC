# Stitch Route

Prototype = screens that [Google Stitch](https://stitch.withgoogle.com) generates in a cloud project through the Stitch MCP server. The repo keeps what a reviewer needs: the product's `DESIGN.md`, every prompt sent, and the HTML and screenshot of every screen. Stitch does not regenerate a screen the same way twice, so the downloaded files, not the prompts, are the record of what was approved.

The `stitch-*` skills bundled with ECC cover each Stitch task in depth. This route says which one to use when, and where the files go; read a skill only when its step comes up.

| Step | Skill |
| --- | --- |
| Product look → `DESIGN.md` | `stitch-extract-design-md` |
| `DESIGN.md` → Stitch design system | `stitch-manage-design-system` |
| Prompt wording | `stitch-enhance-prompt` |
| Generate, edit, variants | `stitch-generate-design` |
| A `现状` board of an existing page | `stitch-code-to-design` |

Those skills describe two tool sets, `/mcp/v1` and `/mcp/v2`. The `stitch` server ECC configures (`https://stitch.googleapis.com/mcp`) serves the V1 set: `create_project`, `generate_screen_from_text`, `edit_screens`, `generate_variants`, `download_file`, `upload_design_md`, `create_design_system_from_design_md`, `apply_design_system`. Follow their V1 instructions.

## Check the server first

Call `list_projects`. When the Stitch tools are missing or the call answers 401 or 403, stop and tell the user to put the key in `STITCH_API_KEY` under `env` in `~/.claude/settings.json` and restart the session. Never write a key into a repo file or a command line.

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

1. **The product's look.** When `docs/prototype/DESIGN.md` is missing, or the theme file it was taken from changed since, write it with `stitch-extract-design-md` from the app's theme and components. It replaces the token constants of the OpenPencil route. A visual spec modelled on a reference game or app writes it from the reference screenshots instead, as `SKILL.md` section 3 describes. Never use `stitch-taste-design` for an existing product: it invents a new look in premium web styling. Use it only when the user asks for a new visual direction and names no reference.
2. **The project.** One Stitch project per feature. When `metadata.json` has a `projectId`, reuse it (`get_project`). Otherwise call `create_project` with the title `<repo> · <feature>` and write the id to `metadata.json`.
3. **The design system.** When `metadata.json` has no `designSystem`, upload `docs/prototype/DESIGN.md` into the project as `stitch-manage-design-system` describes (`upload_design_md`, then `create_design_system_from_design_md`) and record the asset id. Every generation passes it as `designSystem`, so the screens keep the product's look.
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
