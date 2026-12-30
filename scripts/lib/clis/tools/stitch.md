---
use: Google Stitch: draw the first screens of a new project from a prompt, edit them, make variants, manage design systems (用 stitch 画, 出设计稿, 视觉规范). Pages that already have code are drawn with the skill `ui-prototyping`.
mcp: https://stitch.googleapis.com/mcp
header: X-Goog-Api-Key: STITCH_API_KEY
---

The `stitch-*` skills and `ui-prototyping` explain the work. The tools they name are called here, as `clis stitch list_projects` or `clis stitch get_project name=projects/123`.

- A long text comes from a file: `prompt=@prompt.txt`. Lists and objects: `--args '{"projectId":"123","selectedScreenIds":["a"],"prompt":"…"}'`.
- Generating, editing and variants take minutes. Run the call in the background or with a time limit of 10 minutes, and do not repeat it after a timeout: the screen may be there already. Look with `list_screens`, which may show a new screen only a while after it was made; the answer of the call itself has its `name`.
- Answers are long. Send them to a file and read the fields you need.
- 401 or 403: `STITCH_API_KEY` is missing or wrong. The user puts it under `env` in `~/.claude/settings.json`; never write it into a repository or a command.
