---
name: gpt-image
description: 'Use when generating or editing images with OpenAI GPT-Image-2.6 (Sunburst for detail, Flare for speed) through the Images API or an OpenAI-compatible proxy: 画图, 生成图片, 用 gpt-image 画, gptimage 2.6, 改图, 按参考图画, 插画, 海报, 游戏加载图, 背景图. A bundled standard-library script sends the request, checks the size limits first, and saves the images; the key comes from OPENAI_API_KEY and the endpoint from OPENAI_BASE_URL. Covers choosing the model, size, quality and complexity, prompting a consistent series, editing with reference images and masks, and checking every result before using it. Not for fal.ai models (fal-ai-media) or UI mockups (ui-prototyping).'
---

# GPT Image

Draw or edit images with [GPT-Image-2.6](https://developers.openai.com/api/docs/guides/image-generation) and save them as files the project can use.

## When to Use

- The user asks for an image: an illustration, a poster, a background, a game loading screen, a concept picture.
- The user names GPT-Image, gpt-image-2.6, Sunburst or Flare.
- An existing image needs changing, or a new image must follow one or more reference images.

## Setup

The script reads two environment variables and nothing else:

| Variable | Value |
|---|---|
| `OPENAI_API_KEY` | The key. Never print it, pass it as an argument, or write it to a file in the repository. |
| `OPENAI_BASE_URL` | Optional. Defaults to `https://api.openai.com/v1`. Set it to a proxy that serves `/images/generations` and `/images/edits`, such as a [CLIProxyAPI](https://github.com/router-for-me/CLIProxyAPI) instance whose model list includes `gpt-image-2.6-sunburst`. |

When the key is kept in a config file, export it for the one command without echoing it:
`OPENAI_API_KEY="$(jq -r .env.SOME_TOKEN /path/to/profile.json)" python3 ...`. If neither the environment nor a config file the user points to has a key, ask the user where it is.

## How It Works

### 1. Pick the Settings

| Setting | Choice |
|---|---|
| `--model` | `gpt-image-2.6-sunburst` (default) for final images and precise edits; `gpt-image-2.6-flare` for fast drafts. |
| `--size` | `WIDTHxHEIGHT`, both multiples of 16, no edge over 3840, ratio within 3:1, 655,360 to 8,294,400 pixels in total. Common: `1536x1024`, `2048x1152` (2K 16:9), `3840x2160` (4K). The script rejects other sizes before sending. |
| `--quality` | `low` for drafts; `high` for finals; `xhigh` and `max` cost more and are rarely needed. |
| `--complexity` | How much the model plans before drawing; defaults to `high`. Use `low` for small edits such as changing a sign, where planning tends to change other things. |
| `--format` | `png` (default), `webp` or `jpeg`; `--background transparent` needs `png` or `webp`. |

Each request takes from about 30 seconds to a few minutes. Run independent images as parallel background commands rather than one after another.

### 2. Write the Prompt

Describe, in this order: the subject and what it is doing, the setting and period, the composition (camera distance, where the subject sits, what stays empty), the light, and the medium and style. Put any text that must appear in the image in quotes and say where it goes.

For a series, such as several loading screens, write one style paragraph and repeat it word for word at the end of every prompt, so the pictures look like one set. Vary only the scene.

Say what the picture is for when it constrains the layout, for example: "the bottom fifth stays calm and dark because a caption box covers it".

### 3. Run the Script

```bash
# Draft fast, then render the chosen idea at full quality
python3 skills/gpt-image/scripts/gpt_image.py --model gpt-image-2.6-flare --quality low \
  --size 1536x864 --prompt "..." --out drafts/harbor.png
python3 skills/gpt-image/scripts/gpt_image.py --quality high --size 2048x1152 \
  --prompt-file prompts/harbor.txt --out art/harbor.png

# Edit: the first --image is changed; further --image files are references
python3 skills/gpt-image/scripts/gpt_image.py --image art/harbor.png --image ref/ship.png \
  --quality high --complexity low --prompt "Replace the steamer with the ship from the second image" \
  --out art/harbor-v2.png

# Edit only an area: transparent pixels in the mask mark what may change
python3 skills/gpt-image/scripts/gpt_image.py --image art/harbor.png --mask masks/sky.png \
  --prompt "Storm clouds in the sky" --out art/harbor-storm.png
```

The script prints one JSON line with the files written, the size, the quality and the token usage. `--n 3` writes `name-1.png` to `name-3.png`. An HTTP error prints the API's message and exits non-zero; read it before retrying, since a moderation refusal will not pass on a retry with the same prompt.

### 4. Check Every Result

Open each image and look at it before handing it over: wrong period details, extra fingers, garbled text, a subject cut off by the frame, or content placed where the layout said to leave room. Redraw with a sharper prompt, or fix the area with a masked edit. Report which files are final and which were dropped.

## Examples

- "画 6 张清末民初题材的游戏加载图": one shared style paragraph, six scenes, `--size 2048x1152 --quality high`, six parallel runs, then check all six side by side.
- "把这张图的天空改成黄昏": `--image the.png --complexity low --prompt "Change the sky to dusk, keep everything else"`.
- "按这三张参考图画一个角色": three `--image` arguments, the prompt says which part comes from which image.

## Pitfalls

- Never write the key or a proxy address that embeds credentials into the repository, a log, or the conversation.
- Real, living people and copyrighted characters may be refused; describe a role ("a Republican-era general") instead of a name.
- The API always returns base64; the script decodes it, so do not ask for URLs.
- A proxy may list a model yet not serve edits; if `/images/edits` fails while generation works, check the proxy before blaming the prompt.
- A proxy may also ignore `size` and return the size the model picked (for example 1752x897 for a 2048x1152 request); the script then prints a warning. Ask for the closest shape in the prompt ("wide 16:9 landscape"), then crop and resize to the exact size the project needs.
