---
name: gpt-image
description: '用于通过 Images API 或兼容 OpenAI 接口的代理，用 OpenAI GPT-Image-2.6（Sunburst 出细节，Flare 出图快）生成或修改图片：画图、生成图片、用 gpt-image 画、gptimage 2.6、改图、按参考图画、插画、海报、游戏加载图、背景图。自带只用标准库的脚本：先检查尺寸限制，再发请求并保存图片；密钥取自 OPENAI_API_KEY，接口地址取自 OPENAI_BASE_URL。涵盖如何选型号、尺寸、质量和复杂度，怎样写出风格统一的一组图，怎样用参考图和遮罩改图，以及交付前逐张检查。不用于 fal.ai 模型（fal-ai-media），也不用于界面原型（ui-prototyping）。'
locale: zh-CN
source_hash: 269a2ef0a2368eda748ae3f2666118f091b2346df1619c6c2e3fbce348af524e
translated_at: 2026-11-29T07:38:38Z
translation_model: claude-opus-5-5
---

# GPT Image

用 [GPT-Image-2.6](https://developers.openai.com/api/docs/guides/image-generation) 画图或改图，存成项目能直接用的文件。

## 何时使用

- 用户要一张图：插画、海报、背景、游戏加载图、概念图。
- 用户点名 GPT-Image、gpt-image-2.6、Sunburst 或 Flare。
- 要修改一张现有的图，或者新图要参照一张或几张参考图。

## 准备

脚本只读两个环境变量：

| 变量 | 值 |
|---|---|
| `OPENAI_API_KEY` | 密钥。不要打印出来，不要当命令行参数传，也不要写进仓库里的任何文件。 |
| `OPENAI_BASE_URL` | 可选，默认 `https://api.openai.com/v1`。可以设成提供 `/images/generations` 和 `/images/edits` 的代理，比如模型列表里有 `gpt-image-2.6-sunburst` 的 [CLIProxyAPI](https://github.com/router-for-me/CLIProxyAPI) 实例。 |

密钥存在配置文件里时，只在这一条命令里导出，不回显：
`OPENAI_API_KEY="$(jq -r .env.SOME_TOKEN /path/to/profile.json)" python3 ...`。环境变量和用户指明的配置文件里都没有密钥时，问用户密钥在哪。

## 工作方式

### 1. 选参数

| 参数 | 怎么选 |
|---|---|
| `--model` | 成品和精细修改用 `gpt-image-2.6-sunburst`（默认）；快速出草稿用 `gpt-image-2.6-flare`。 |
| `--size` | `宽x高`，两边都是 16 的倍数，最长边不超过 3840，长宽比在 3:1 以内，总像素 655,360 到 8,294,400。常用：`1536x1024`、`2048x1152`（2K 16:9）、`3840x2160`（4K）。其他尺寸脚本发请求前就会拒绝。 |
| `--quality` | 草稿用 `low`，成品用 `high`；`xhigh` 和 `max` 更贵，很少需要。 |
| `--complexity` | 模型动笔前规划多少，默认 `high`。改招牌这类小改动用 `low`，规划多了容易连带改掉别的地方。 |
| `--format` | `png`（默认）、`webp` 或 `jpeg`；`--background transparent` 要配 `png` 或 `webp`。 |

一次请求大约 30 秒到几分钟。互不相关的几张图用多个后台命令并行跑，不要一张接一张。

### 2. 写提示词

按这个顺序描述：主体和它在做什么，场景和年代，构图（景别、主体位置、哪里留空），光线，画材和风格。图里必须出现的文字放在引号里，并写明位置。

画一组图（比如几张加载图）时，写一段风格描述，逐字放在每条提示词末尾，让这组图看起来是一套。只改场景。

图的用途影响布局时要写出来，例如：“画面底部五分之一保持平静、偏暗，因为那里会盖一个字幕框”。

### 3. 运行脚本

```bash
# 先快速出草稿，再把选中的方案按成品质量画
python3 skills/gpt-image/scripts/gpt_image.py --model gpt-image-2.6-flare --quality low \
  --size 1536x864 --prompt "..." --out drafts/harbor.png
python3 skills/gpt-image/scripts/gpt_image.py --quality high --size 2048x1152 \
  --prompt-file prompts/harbor.txt --out art/harbor.png

# 改图：第一个 --image 是要改的图，后面的 --image 是参考图
python3 skills/gpt-image/scripts/gpt_image.py --image art/harbor.png --image ref/ship.png \
  --quality high --complexity low --prompt "Replace the steamer with the ship from the second image" \
  --out art/harbor-v2.png

# 只改一块：遮罩里透明的像素标出允许改动的区域
python3 skills/gpt-image/scripts/gpt_image.py --image art/harbor.png --mask masks/sky.png \
  --prompt "Storm clouds in the sky" --out art/harbor-storm.png
```

脚本输出一行 JSON：写出的文件、尺寸、质量和 token 用量。`--n 3` 会写出 `name-1.png` 到 `name-3.png`。HTTP 出错时打印接口返回的消息并以非零状态退出；重试前先读消息，被内容审核拒绝的提示词原样重试也过不了。

### 4. 逐张检查

交付前打开每张图看一遍：年代细节不对、多出手指、文字乱码、主体被画框切掉、布局要求留空的地方画了东西。用更明确的提示词重画，或者用遮罩只改那一块。说明哪些文件是成品、哪些弃用。

## 示例

- “画 6 张清末民初题材的游戏加载图”：一段共用的风格描述，六个场景，`--size 2048x1152 --quality high`，六个命令并行跑，最后把六张放在一起检查。
- “把这张图的天空改成黄昏”：`--image the.png --complexity low --prompt "Change the sky to dusk, keep everything else"`。
- “按这三张参考图画一个角色”：三个 `--image` 参数，提示词里说明哪部分来自哪张图。

## 注意事项

- 不要把密钥或带凭据的代理地址写进仓库、日志或对话。
- 真实在世的人物和受版权保护的角色可能被拒绝；写身份（“一位民国将军”），不写姓名。
- 接口总是返回 base64，脚本会解码，不要去要 URL。
- 代理可能列出了模型却不支持改图；生成能用、`/images/edits` 失败时，先查代理，再怀疑提示词。
- 代理也可能忽略 `size`，返回模型自己挑的尺寸（比如请求 2048x1152 得到 1752x897），这时脚本会打印提醒。在提示词里写明最接近的画幅（“wide 16:9 landscape”），拿到图后再裁剪、缩放到项目要的尺寸。
