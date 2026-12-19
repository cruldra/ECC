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

Agree the storyboard first: every step with its expected result ("click publish, expect: no deployment slot"). Prepare accounts, data and balances off camera. List the personal data that could appear (real name, ID number, phone, payout account).

### 2. Record in segments

Load the `agent-browser` skill. Use one headed session per actor (seller, admin, tester) at the same viewport, e.g. 1600x900. agent-browser records the page through screencast, so only page content is captured; the window may be covered but not minimized.

```bash
S=demo-seller
scripts/rec.sh $S 01-login-and-build          # absolute path, .mkv, 15 fps, cursor; writes record_start
scripts/watch.sh $S 01-login-and-build &      # run as a background task; exits (and notifies) if recording drops
scripts/mark.sh "click publish"               # one mark per storyboard step into steps.tsv
scripts/poll.sh $S "停止（连按两次 Esc）" 900    # wait while the agent works, then show the page
scripts/rec.sh stop $S
```

Rules learned the hard way:

- Always absolute paths: a relative path resolves against the agent-browser daemon's cwd and writes nothing, silently.
- Always `.mkv` at 15 fps: an mp4 whose encoder aborts has no index and will not play; a cut-off mkv still plays. Lower fps keeps the encoder up under load.
- The encoder can fall behind under load and agent-browser stops writing without telling you until `record stop`. `watch.sh` checks the ffmpeg process (file size is useless: recording is variable frame rate and a static page writes nothing for minutes) and restarts into `<name>-p2.mkv`.
- Stop recording whenever the user must act (scan a payment or face-verification QR, approve, decide) and start a new segment after. If any step fails, stop and report the cause before going on.
- Blur before personal data can appear: CSS on inputs (`agent-browser eval` injecting `<style>input[id^=verify-]{filter:blur(7px)!important}</style>`) and `blur-text.js` for text (`window.__BLUR_TERMS=[...]` in the same eval). Re-inject after every full page load. Anything that slipped through goes on the mask list with its time range.
- After each segment: check it decodes (`ffmpeg -v error -i f -f null -`), make it read-only, back it up.

### 3. Build the fact timeline

Spawn subagents in parallel, one group of segments each, with the storyboard and `steps.tsv`. Each returns, per segment, `mm:ss` for every visible action and page change with the on-screen text, stretches marked `(可剪)` or `(可加速)`, and every frame range with unmasked personal data plus its pixel box. They sample one frame per second around actions (`scenes.sh` finds big changes but misses tab switches and typing) and must not touch `raw/` or the browser. A file whose recording was cut off needs `ffmpeg -i in.mkv -c copy out.mkv` first so it can seek.

### 4. Write the voiceover script

Follow `references/voiceover-script.md`: `# part` headings, `## raw file` segments, lines like `00:04 这里我们登录下(对应ui点登录)`. Ask the user for one or two sample lines of their wording before writing the rest. Present the file for review.

### 5. Choose a voice

Use an OpenAI-compatible `/v1/audio/speech` endpoint the user already has (an internal API gateway, a model proxy). Make 3 to 5 samples with calm, professional voices, each the same 5 script lines synthesized separately and concatenated with short gaps, so the user hears whether the voice drifts between lines, and let the user pick. Lessons from the first video: Edge TTS sounded cheap and misread a polyphone; a lively Doubao voice changed pitch from line to line and sounded wrong for a technical walkthrough; installing a local voice-cloning model (IndexTTS) loaded the user's laptop for minutes and was rejected. Ask before downloading models or opening new paid services.

### 6. Render

`render.py` needs an ffmpeg with libass; Homebrew's default ffmpeg has none, so install `ffmpeg-full` (keg-only, picked up automatically, leaves the normal ffmpeg alone). Write `video.json` in the project folder:

```json
{
  "script": "~/path/to/voiceover.md",
  "name": "final",
  "kicker": "Product training",
  "sources": {"15": "work/15-remux.mkv"},
  "tts": {"base_url": "https://gateway.example/v1", "model": "tts-model", "voice": "calm-voice",
          "speed": 1.0, "language": "zh", "api_key_env": "TTS_API_KEY"},
  "masks": [["04", 54.5, 64.8, 382, 454, 342, 34]]
}
```

A mask is `[segment number, raw start s, raw end s, x, y, w, h]` on the recording's pixels. Measure boxes on full-size frames, and run each mask until the page actually changes (check the switch frame by frame): a mask that ends half a second early shows the name.

```bash
export TTS_API_KEY=...                        # from the user's secret store; never echo it
python3 scripts/render.py --part 1            # first part only, for a quick listen
python3 scripts/render.py                     # all parts -> out/<name>.mp4, subtitles in work/render/
```

Between two lines the footage is sped up if it is longer than the narration and the last frame is held if shorter. Narration is cached per line, voice and speed: changing a line re-synthesizes only that line.

### 7. Check before showing

- Extract frames across every mask range from `work/render/chunk-*.mp4` and look at each one.
- Play part of the result: one subtitle layer (subtitle files stay out of `out/`, because players auto-load a same-named `.srt` and draw it twice), no misread words, no long frozen frames.
- Open it for the user (`open out/<name>.mp4`) and ask for notes as timestamps ("3:20 holds too long").

## Examples

**User:** 明天给甲方培训应用商城，帮我录个视频，我后期配音。
**Agent:** Agrees the storyboard with expected results, prepares a fresh test account off camera, records segments 01 to 13 with the watchdog running, stops at each QR code until the user says it is done, then builds the fact timeline and offers AI narration.

**User:** 声音太活泼了，句子之间像换了个人。
**Agent:** Generates four calm voices from the same five lines, opens the samples folder, and re-renders with the chosen voice from cache: only narration is re-synthesized.

**User:** 07:05 这里打下码。
**Agent:** Maps 07:05 back to its raw segment, finds every other frame range with the same data, adds masks, re-renders, and checks every masked frame before reopening the video.

## Before You Finish

- The project lives in a long-term folder; `raw/` is read-only and backed up.
- Every mask range was checked frame by frame in the rendered chunks.
- The final file is in `out/`; subtitle files are not next to it.
- The progress file records the voice, the render command and open issues found while recording.
