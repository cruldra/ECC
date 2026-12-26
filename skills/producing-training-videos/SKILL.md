---
name: producing-training-videos
description: 'Use when making a recorded product walkthrough, training or demo video of a web app with nobody at the keyboard and microphone: 录培训视频, 录演示视频, 录屏给甲方, 操作视频, 产品教程视频, 配音, AI 配音, 加字幕, 打码, 剪辑成片. Records the browser with agent-browser into crash-safe segments guarded by a watchdog, blurs personal data while recording, pauses whenever the user must act, builds a per-second fact timeline with subagents, writes a timed voiceover script in a fixed format, picks a voice from samples, then renders the finished video: footage fitted to each spoken sentence (agent work sped up, short actions held), AI narration, burned-in subtitles and blur boxes. Bundled recording, timeline and render scripts; rendering needs ffmpeg with libass. Script format in references/voiceover-script.md. Camera footage and single screenshots belong elsewhere (agent-browser).'
---

# Producing Training Videos

Record a web app walkthrough with a browser agent, then turn the raw segments into one narrated, subtitled video with personal data blurred. Nobody has to click or speak live: the presenter reviews a script and a finished cut instead of improvising in a meeting.

## When to Use

- The user wants a recorded walkthrough, training, onboarding or demo video of a web product ("录个培训视频给甲方", "不用我手动录", "AI 配音加字幕").
- Raw recordings exist and need cutting, narration, subtitles or blurring.
- A finished cut needs a line, voice, mask or pacing change.

Not for live screen sharing, camera footage, or single screenshots (use `agent-browser` directly).

## How It Works

### 1. Set up a long-term project folder

Put the project in a folder that survives reboots and cleanups, such as `~/Movies/<project>/`, never a repo `tmp/` or the system `/tmp`: the user will come back to adjust lines and masks. Layout: `raw/` (segments, made read-only with `chmod a-w` once recorded), `work/` (frames, render cache), `out/` (finished videos and voice samples), `steps.tsv`, a progress file, `video.json`. Keep the voiceover script where the user asked for it.

Agree the storyboard first: every step with its expected result ("click publish, expect: no deployment slot"). Prepare accounts, data and balances off camera: fund buyer test accounts with wallet balance through the platform's admin tools so every purchase on camera pays from balance, and never ask the user to scan a payment or face-verification QR mid-recording. List the personal data that could appear (real name, ID number, phone, payout account).

**One video.** Everything goes into a single finished file, even when the viewers have different jobs (operators and contestants, buyers and sellers). Order the storyboard the way the work happens in real life and switch roles inside the video: each stage is one `# part` whose title card names the role ("第二部分 选手：报名和交作品"), and the first line after a switch says so out loud ("下面换成选手"). Splitting one walkthrough into a video per audience was rejected; do it only when the user asks for it.

### 2. Record in segments

Load the `agent-browser` skill. Use one session per actor (seller, admin, tester) at the same viewport, e.g. 1920x1080. The recorder takes the frames Chrome itself pushes, so only page content is captured and a headless session, which never gets in the user's way, records just as well.

```bash
S=demo-seller
scripts/rec.sh $S 01-login-and-build          # raw/01-login-and-build.mkv, 60 fps, drawn cursor; writes record_start
scripts/watch.sh $S 01-login-and-build &      # run as a background task; exits (and notifies) if recording drops
scripts/mark.sh "click publish" [$S "#publish-btn"]  # logs step + exact CDP DOM pixel box into raw/<seg>.boxes.json (for 【框 … @click publish】)
scripts/poll.sh $S "停止（连按两次 Esc）" 900    # wait while the agent works, then show the page
scripts/glide.sh $S 900                        # smooth scroll by 900 px
scripts/rec.sh stop $S                        # encodes; prints the distinct frames in the busiest second
```

Rules learned the hard way:

- **60 fps, and measured.** A client turned down a 15 fps video as too choppy. Before the first segment, record a few seconds of mouse movement and scrolling: `rec.sh stop` prints the distinct frames in the busiest second. Expect 50 to 60; under 30 do not start, find out what is loading the computer first. Do not go back to `agent-browser record`: asked for 60 it delivers 22 to 31 distinct frames and fills up with repeats, so the file's own frame rate proves nothing.
- Give the 60 fps something to show. A scroll that jumps is one frame at any rate: scroll with `glide.sh`. The drawn cursor glides for up to 0.7 s, so `hover` the target, wait 0.7 s, then click; a plain `click` fires before the cursor has arrived.
- Frames are written to `raw/<name>.frames/` as they arrive and encoded when the recording stops, so a recorder that dies loses nothing. `watch.sh` checks the recorder process (file size is useless: a static page sends no frames for minutes), encodes what is there and restarts into `<name>-p2.mkv`.
- Stop recording whenever the user must act (a one-time identity check the platform cannot skip, a decision) and start a new segment after. If any step fails, stop and report the cause before going on.
- Blur before personal data can appear: CSS on inputs (`agent-browser eval` injecting `<style>input[id^=verify-]{filter:blur(7px)!important}</style>`) and `blur-text.js` for text (`window.__BLUR_TERMS=[...]` in the same eval). Re-inject after every full page load. Anything that slipped through goes on the mask list with its time range.
- A recording follows the tab it started in. A link that opens a new tab (an app's 打开 button) is not captured: close the new tab and `open` its URL in the recorded tab.
- A failed attempt at the end of a segment is not re-recorded from scratch: record the retry as `<n>b-...`, remux the good part (`ffmpeg -i raw/25-x.mkv -t 326 -c copy work/25-trim.mkv`) and point `sources` in `video.json` at the trimmed copy.
- After each segment: check it decodes (`ffmpeg -v error -i f -f null -`), make it read-only, back it up.

### 3. Build the fact timeline

Spawn subagents in parallel, one group of segments each, with the storyboard and `steps.tsv`. Each returns, per segment, `mm:ss` for every visible action and page change with the on-screen text, stretches marked `(可剪)` or `(可加速)`, and every frame range with unmasked personal data plus its pixel box. They sample one frame per second around actions (`scenes.sh` finds big changes but misses tab switches and typing) and must not touch `raw/` or the browser.

### 4. Write the voiceover script

Follow `references/voiceover-script.md`: `# part` headings, `## raw file` segments, lines like `00:04 这里我们登录下(对应ui点登录)`. Ask the user for one or two sample lines of their wording before writing the rest. Present the file for review.

**Highlight what the line talks about.** Whenever a line mentions something on the page (a button, a field, a table, a dialog), end it with a `【框 …】` mark: the render puts a thick orange frame around that part and dims the rest, so the viewer never has to search for it. **All highlight boxes come from CDP DOM geometry, never OCR**: `record.mjs` attaches to the page over CDP and auto-records every clicked element's exact viewport pixel box into `raw/<segment>.boxes.json`, and `mark.sh "<name>" $S "<css-selector>"` records any element or multi-element CSS selector union (`querySelectorAll`) into the same file. Reference those directly as `@click` or `@<name>` (or pass explicit `坐标 x1,y1,x2,y2` pixel bounds when adjusting an existing recording):

```markdown
00:05.5 这里是所有赛事，点右上角新建赛事(对应ui点新建赛事)【框 00:05.6–00:07.5 @click】
00:09.5 看这张卡：线上未配额度立刻默认封闭(对应ui线上会员态卡片)【框 00:09.6–00:11.6 @线上会员态卡片】
```

- End the mark just before the click. The picture waits on the framed spot until the line is nearly over and only then moves on; without that wait, the click happened while the narration was still explaining what to look at.
- Add `【跟】` to a line that describes what happens after the click (the drawer that opens, the text being typed), so the footage runs on instead of waiting.
- Frame the whole thing the line is about: the field with its label, the entire dialog, the full row of numbers. A frame around one word is hard to notice. During capture, pass `mark.sh` the session and a CSS selector (even a comma-separated selector for multiple cards/rows) so the exact DOM union rect is saved in `.boxes.json`.
- Leave out the mark when a line is about the whole page or explains a background rule that is not visibly printed on screen — never force a spotlight onto an unrelated panel just to have a box.

### 5. Choose a voice

`render.py` supports two TTS backends out of the box:

- **Google Gemini TTS (recommended, zero GPU VM)**: set `"provider": "gemini"`, `"model": "gemini-3.8-flash-tts"`, `"api_key_env": "GEMINI_API_KEY"`, a native voice such as `"zh-cn-techagent-1"` (clear female Mandarin, ~4.3 chars/s) or `"zh-cn-concierge-1"` (steady male Mandarin, ~4.2 chars/s), optional `"style"` direction, `"concurrency": 1`, and `"min_interval": 6.2` to stay cleanly under Tier-1 10 RPM. Costs ~$0.09–$0.17 per 7-minute video (covered by Google AI Ultra monthly GCP credits), handles Chinese polyphones, English abbreviations (`AI`), and quotation punctuation natively, and requires no Colab VM.
- **Any OpenAI-compatible `/v1/audio/speech` endpoint**: an internal API gateway, a model proxy, or a voice-cloning model (such as IndexTTS-2.5 on a rented GPU behind a temporary tunnel).

Make 3 to 5 samples, each the same 5 script lines synthesized separately and concatenated with 0.9 s gaps, so the user hears whether the voice drifts between lines, and let the user pick.

Before handing samples (or a full render) over, check them yourself:

- Pace: voiced characters per second (silence removed with `silencedetect`). A walkthrough wants about 4 to 4.5 Chinese characters per second; 5.4 was rejected as rushed.
- Pronunciation: listen to or transcribe every synthesized line before rendering (concatenate new clips into one quick audit MP3 if needed). Homophones (登录/登陆, 路/陆) are fine; anything else is a misreading or tone slip (e.g. `单人改为` read as `单任`, `尚未配置` read as `尚未剖置`, or `todo` read as 土豆 — expand to `单人月上限改为` / `尚未配置 AI 额度` / `to-do list` and re-synthesize only that line). For IndexTTS-2.5 specifically, avoid `」，` (right corner bracket followed directly by comma, which triggers hallucinated syllables), expand single-character polyphones before English words (`调用 AI` instead of `调 AI`), and mark risky polyphones (`<率|LV4>`, automatically stripped when using Gemini TTS).

Rejected on the way: Edge TTS read directly (cheap, misread a polyphone), Doubao (pitch jumped between lines, too lively), ElevenLabs library voices (choppy Mandarin; the free plan cannot call them through the API), Grok lux (fine voice, rushed pace), and IndexTTS on the user's laptop (loaded it for minutes). Ask before downloading models onto the user's machine or opening new paid services.

### 6. Render

`render.py` needs an ffmpeg with libass; Homebrew's default ffmpeg has none, so install `ffmpeg-full` (keg-only, picked up automatically, leaves the normal ffmpeg alone). Write `video.json` in the project folder:

```json
{
  "script": "~/path/to/voiceover.md",
  "name": "final",
  "kicker": "Product training",
  "sources": {"15": "work/15-remux.mkv"},
  "tts": {"provider": "gemini", "api_key_env": "GEMINI_API_KEY", "model": "gemini-3.8-flash-tts",
          "voice": "zh-cn-techagent-1", "style": "calm, steady, clear Mandarin Chinese product training narrator",
          "speed": 1.0, "concurrency": 1, "min_interval": 6.2},
  "masks": [["04", 54.5, 64.8, 382, 454, 342, 34]]
}
```

The video is 1600x900 at 60 fps unless `"size"` and `"fps"` say otherwise; set `"size"` to the viewport you recorded.

A mask is `[segment number, raw start s, raw end s, x, y, w, h]` on the recording's pixels. Measure boxes on full-size frames, and run each mask until the page actually changes (check the switch frame by frame): a mask that ends half a second early shows the name.

```bash
export TTS_API_KEY=...                        # from the user's secret store; never echo it
uv run scripts/render.py --preview 04 05      # highlight boxes of these segments (default: all) -> work/render/preview/ (sheets + 1:1 ruled crops)
uv run scripts/render.py --part 1             # first part only, for a quick listen
uv run scripts/render.py                      # all parts -> out/<name>.mp4 (with chapter markers), subtitles in work/render/
```

Look at every preview sheet and the 1:1 ruled crops under `work/render/preview/crops/` before rendering: eyeballing coordinates off an 800×450 sheet thumbnail misses container borders by 50–100 px, whereas the 1:1 crop shows exact 100 px ticks along every edge. The command exits with an error and lists available `@<name>` keys if any mark is missing from `.boxes.json`.

An endpoint whose address changes (a GPU VM behind a temporary tunnel) goes in the environment instead: replace `base_url` with `"base_url_env": "TTS_BASE_URL"` and export that variable before rendering. On a single-GPU self-hosted endpoint (such as Colab T4 running IndexTTS-2.5), set `"concurrency": 1` under `tts` so concurrent requests do not queue behind one GPU lock and time out.

Between two lines the footage is sped up if it is longer than the narration and held if shorter: on the highlighted spot when the line has one, otherwise on the last frame. A subtitle moves to the top while its line's box sits at the bottom of the page. Narration is cached per line, voice and speed: changing a line re-synthesizes only that line.

### 7. Check before showing

- Extract frames across every mask range from `work/render/chunk-*.mp4` and look at each one.
- Sample the finished video every four seconds and compare picture with subtitle: the frame is on what the line names, and the page has not moved on before the line is over.
- Play part of the result: one subtitle layer (subtitle files stay out of `out/`, because players auto-load a same-named `.srt` and draw it twice), no misread words, no long frozen frames.
- Open it for the user (`open out/<name>.mp4`) and ask for notes as timestamps ("3:20 holds too long").

## Examples

**User:** 明天给甲方培训应用商城，帮我录个视频，我后期配音。
**Agent:** Agrees the storyboard with expected results, prepares a fresh test account off camera, records segments 01 to 13 with the watchdog running, stops at each QR code until the user says it is done, then builds the fact timeline and offers AI narration.

**User:** 声音太活泼了，句子之间像换了个人。
**Agent:** Generates four calm voices from the same five lines, opens the samples folder, and re-renders with the chosen voice from cache: only narration is re-synthesized.

**User:** 不要把视频拆开。讲到页面上的某一块时高亮标注一下，更醒目。
**Agent:** Merges the two scripts into one in the order the work happens, with a title card per role, adds a `【框 …】` mark to every line that names something on the page, checks the preview sheets, and re-renders: only the new linking lines are synthesized.

**User:** 07:05 这里打下码。
**Agent:** Maps 07:05 back to its raw segment, finds every other frame range with the same data, adds masks, re-renders, and checks every masked frame before reopening the video.

## Before You Finish

- The recordings had at least 30, normally 50 to 60, distinct frames in their busiest second.
- The project lives in a long-term folder; `raw/` is read-only and backed up.
- There is one finished video, not one per audience, unless the user asked for separate ones.
- Every line that names something on the page has its highlight, and every box was looked at in the preview sheets.
- Every mask range was checked frame by frame in the rendered chunks.
- The final file is in `out/`; subtitle files are not next to it.
- The progress file records the voice, the render command and open issues found while recording.
