# Voiceover Script Format

`scripts/render.py` reads this file. It is also what the user reviews and edits, so it stays a plain Markdown file in the project's long-term folder (never under `tmp/`).

## Layout

```markdown
# Training video voiceover          <- a heading with no lines under it is ignored (document title)

Times are seconds inside each raw segment (mm:ss). Anything in 【】 is for the edit, never read.

# 第一部分 应用开发与部署             <- every other `# heading` is a part and becomes a 2.5 s title card

## 01-首页到开发.mp4                  <- a raw segment file under raw/ (or a `sources` override in video.json)

00:00 大家好，今天带大家从头走一遍(对应ui首页)
00:04 这里我们登录下(对应ui点登录)
00:06 我这里选密码登录(对应ui点击密码登录tab页)
00:35 这就进到会话里了，智能体开始干活(对应ui会话页出现消息)【00:35–05:01 加速】

## 15-对话版-说上架.mkv

【00:00–00:06 剪掉：停在旧会话，旧回复和新流程对不上】   <- drops the start of this segment
00:07 下面换个更省事的办法：直接跟智能体说(对应ui点新会话)
```

A segment may continue into the next part: lines after the next `# heading` belong to that part, and the render splits the segment there.

## Line rules

- `mm:ss` is when the action happens in the raw segment; the line is spoken from that moment. Take it from the fact timeline, not from `steps.tsv` (marks are logged after the command returns and run a second or two late).
- Spoken words, then `(对应ui<what the viewer sees>)`. Only the words before the parenthesis are synthesized and subtitled.
- Colloquial, first person, one action per line, the way the presenter would say it live: `这里我们登录下`, `我这里选密码登录`. Short lines for clicks, one or two sentences for a result.
- A long stretch of agent work gets two to four lines at its visible milestones (plan appears, preview shows the app, summary) plus `【a–b 加速】`; the render compresses whatever lies between lines, so no line means no narration there.
- Keep client-facing walkthroughs in plain business language: explain how sellers, buyers, and operators use the product instead of lecturing non-technical viewers on HTTP status codes (`402`/`429`), gateways, containers, locks, or internal implementation mechanics.
- Never read internal placeholders the viewer should not learn (auto-generated app names, session ids, test-account numbers) and never read personal data.
- Rewrite words a TTS voice may misread instead of hoping: `不用重填` was read zhòng tián; `不用重新填` reads correctly. Avoid single-character polyphones right before English words (`调 AI` was read tiáo AI; write `调用 AI`). Check every line in a quick audio audit before full rendering.
- When using IndexTTS-2.5 and a risky polyphone must stay (it is a label on screen), mark its reading as `签到<率|LV4>` (upper-case pinyin with tone number, ü as V). When using Gemini TTS (`gemini-3.8-flash-tts`), `<x|PINYIN>` marks are automatically stripped and sent as plain Chinese.
- Prices and numbers in test environments (¥0.01 deployment slots) are not real; describe the step without the figure.
- Where the recording is missing a stretch, bridge it with one honest line (`后面它会先请我们确认发布……重新提交的时候完整看一遍`) rather than freeze-frames.

## Highlight marks

A line that names something on the page ends with one or more marks. Each frames that part using its exact CDP DOM box and dims the rest (no OCR):

```markdown
00:05.5 这里是所有赛事，点右上角新建赛事(对应ui点新建赛事)【框 00:05.6–00:07.5 @click】
00:00.7 左边一共五组，从上往下填就行(对应ui编辑赛事)【框 00:00.8–00:01.6 @左侧分组导航】
00:11.3 补票是给作品补录票数，有专门的权限(对应ui打开补票)【框 00:11.8–00:12.1 坐标 1482,880,1562,948】【跟】
```

- `【框 start–end what】`: raw-segment times like every other time in this file, inside the line's own stretch. The picture waits at `end`, so put it just before the click or page change.
- `@<name>`: looks up the exact union `getBoundingClientRect()` saved into `raw/<segment>.boxes.json` by `mark.sh "<name>" $S "<css-selector>"` (a comma-separated selector frames multiple cards or rows together).
- `@click`: picks the clicked element's exact DOM box auto-recorded by `record.mjs` nearest to `start–end`.
- `坐标 x1,y1,x2,y2`: exact pixel bounds on the recording (the same format `mark.sh` also writes to `steps.tsv`).
- Optional trailing adjustments work on any rule: `l10 t8 r10 b8` widen a side by N pixels (defaults to `0` since DOM rects already sit flush on the border), and `L214`, `T589`, `R1868`, `B982` pin an edge to an exact pixel.
- Verify every box on the 1:1 ruled crops under `work/render/preview/crops/` before rendering.
- Two marks on one line are shown one after the other, for "check this, then click that".
- `【跟】` lets the footage run on after the last box; use it when the line describes what the click opens.

## Where facts come from

Write lines only from the fact timeline: per segment, every second where something visible happens (`00:06 点「密码登录」标签，表单变为用户名/密码`), plus stretches marked `(可剪)` for dead time and `(可加速)` for agent work, and every frame range showing unmasked personal data with its pixel box. Build it with subagents, one group of segments each, sampling one frame per second around actions (scene detection alone misses tab switches and typing).
