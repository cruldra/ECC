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
- Never read internal placeholders the viewer should not learn (auto-generated app names, session ids, test-account numbers) and never read personal data.
- Rewrite words a TTS voice may misread instead of hoping: `不用重填` was read zhòng tián; `不用重新填` reads correctly. Avoid single-character polyphones right before English words (`调 AI` was read tiáo AI; write `调用 AI`). Check every polyphone (重, 行, 长, 还, 便, 调, 率) in the final listen.
- When the word must stay (it is a label on screen), mark its reading for IndexTTS-2.5: `签到<率|LV4>`. Pinyin is upper case with a tone number and ü written as V; valid entries are in `checkpoints/pinyin.vocab`. The mark is sent to the voice and the subtitle shows `签到率`.
- Prices and numbers in test environments (¥0.01 deployment slots) are not real; describe the step without the figure.
- Where the recording is missing a stretch, bridge it with one honest line (`后面它会先请我们确认发布……重新提交的时候完整看一遍`) rather than freeze-frames.

## Highlight marks

A line that names something on the page ends with one or more marks. Each frames that part and dims the rest:

```markdown
00:05.5 这里是所有赛事，点右上角新建赛事(对应ui点新建赛事)【框 00:05.6–00:07.5 新建赛事】
00:00.7 左边一共五组，从上往下填就行(对应ui编辑赛事)【框 00:00.8–00:01.6 基本信息与赛程|首页推广 l55 R772】
00:11.3 补票是给作品补录票数，有专门的权限(对应ui打开补票)【框 00:11.8–00:12.1 坐标 1482,880,1562,948】【跟】
```

- `【框 start–end what】`: raw-segment times like every other time in this file, inside the line's own stretch. The picture waits at `end`, so put it just before the click or page change.
- `what` is text on screen, matched by OCR (macOS), without spaces; `a|b` frames everything from `a` to `b`. `=保存` matches only a text that is exactly 保存.
- Options after the words, separated by spaces: `行` keeps the full OCR line instead of slicing out only the matched substring (prevents clipping prefixes like `「应用名」` on the left); `#2` the second match from the top, `末` the last; `x>1333`, `x<380`, `y>200`, or `y<900` filter to a region of the frame; `l55 t20 r40 b68` widen that side by so many pixels (a label to its input box below: `b68`); `L214`, `T589`, `R1868`, or `B982` pin that edge to an exact pixel.
- `坐标 x1,y1,x2,y2` gives the box in pixels of the recording. Use it for icons, containers (popovers, cards, dialogs), and words the cursor covers; you can log exact DOM boxes during capture with `mark.sh "step" $S "<selector>"`, and verify alignment on the 1:1 ruled crops under `work/render/preview/crops/`.
- Two marks on one line are shown one after the other, for "check this, then click that".
- `【跟】` lets the footage run on after the last box; use it when the line describes what the click opens.

## Where facts come from

Write lines only from the fact timeline: per segment, every second where something visible happens (`00:06 点「密码登录」标签，表单变为用户名/密码`), plus stretches marked `(可剪)` for dead time and `(可加速)` for agent work, and every frame range showing unmasked personal data with its pixel box. Build it with subagents, one group of segments each, sampling one frame per second around actions (scene detection alone misses tab switches and typing).
