**语言：** [English](../../README.md) | [Português (Brasil)](../pt-BR/README.md) | [简体中文](../../README.zh-CN.md) | [繁體中文](../zh-TW/README.md) | [日本語](../ja-JP/README.md) | [한국어](../ko-KR/README.md) | [Türkçe](../tr/README.md) | [Русский](../ru/README.md) | [Tiếng Việt](../vi-VN/README.md) | [ไทย](../th/README.md) | [Українська](../uk-UA/README.md) | [Polski](../pl/README.md) | [العربية](../ar/README.md)

# ECC

[![Stars](https://img.shields.io/github/stars/affaan-m/ECC?style=flat)](https://github.com/affaan-m/ECC/stargazers)
[![Forks](https://img.shields.io/github/forks/affaan-m/ECC?style=flat)](https://github.com/affaan-m/ECC/network/members)
[![Contributors](https://img.shields.io/github/contributors/affaan-m/ECC?style=flat)](https://github.com/affaan-m/ECC/graphs/contributors)
[![npm ecc-universal](https://img.shields.io/npm/dw/ecc-universal?label=ecc-universal%20weekly%20downloads\&logo=npm)](https://www.npmjs.com/package/ecc-universal)
[![npm ecc-agentshield](https://img.shields.io/npm/dw/ecc-agentshield?label=ecc-agentshield%20weekly%20downloads\&logo=npm)](https://www.npmjs.com/package/ecc-agentshield)
[![GitHub App Install](https://img.shields.io/endpoint?url=https%3A%2F%2Fapi.ecc.tools%2Fbadge%2Finstalls&logo=github)](https://github.com/marketplace/ecc-tools)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Shell](https://img.shields.io/badge/-Shell-4EAA25?logo=gnu-bash\&logoColor=white)
![TypeScript](https://img.shields.io/badge/-TypeScript-3178C6?logo=typescript\&logoColor=white)
![Python](https://img.shields.io/badge/-Python-3776AB?logo=python\&logoColor=white)
![Go](https://img.shields.io/badge/-Go-00ADD8?logo=go\&logoColor=white)
![Java](https://img.shields.io/badge/-Java-ED8B00?logo=openjdk\&logoColor=white)
![Perl](https://img.shields.io/badge/-Perl-39457E?logo=perl\&logoColor=white)
![Markdown](https://img.shields.io/badge/-Markdown-000000?logo=markdown\&logoColor=white)

> **140K+ stars** | **21K+ forks** | **170+ contributors** | **12+ language ecosystems** | **Anthropic Hackathon Winner**

***

<div align="center">

**语言 / Language / 語言 / Dil / Язык / Ngôn ngữ**

[**English**](../../README.md) | [Português (Brasil)](../pt-BR/README.md) | [简体中文](../../README.zh-CN.md) | [繁體中文](../zh-TW/README.md) | [日本語](../ja-JP/README.md) | [한국어](../ko-KR/README.md) | [Türkçe](../tr/README.md) | [Русский](../ru/README.md) | [Tiếng Việt](../vi-VN/README.md) | [ไทย](../th/README.md) | [Українська](../uk-UA/README.md) | [Polski](../pl/README.md)

</div>

***

**适用于 AI 智能体平台的性能优化系统。来自 Anthropic 黑客马拉松的获奖作品。**

不仅仅是配置。一个完整的系统：技能、本能、内存优化、持续学习、安全扫描以及研究优先的开发。经过 10 多个月的密集日常使用和构建真实产品的经验，演进出生产就绪的智能体、钩子、命令、规则和 MCP 配置。

适用于 **Claude Code**、**Codex**、**Cursor**、**OpenCode**、**Gemini** 以及其他 AI 智能体平台。

***

## 指南

此仓库仅包含原始代码。指南解释了一切。

<table>
<tr>
<td width="33%">
<a href="https://x.com/affaanmustafa/status/2012378465664745795">
<img src="../../assets/images/guides/shorthand-guide.png" alt="Claude代码简明指南/>
</a>
</td>
<td width="33%">
<a href="https://x.com/affaanmustafa/status/2014040193557471352">
<img src="../../assets/images/guides/longform-guide.png" alt="Claude代码详细指南" />
</a>
</td>
<td width="33%">
<a href="https://x.com/affaanmustafa/status/2033263813387223421">
<img src="../../assets/images/security/security-guide-header.png" alt="Agentic安全简明指南" />
</a>
</td>
</tr>
<tr>
<td align="center"><b>Shorthand Guide</b><br/>设置、基础、理念。 <b>首先阅读此内容。</b></td>
<td align="center"><b>详细指南</b><br/>令牌优化、内存持久化、评估、并行化。</td>
<td align="center"><b>安全指南</b><br/>攻击向量、沙盒化、净化、CVE、AgentShield。</td>
</tr>
</table>

| 主题 | 你将学到什么 |
|-------|-------------------|
| 令牌优化 | 模型选择，系统提示精简，后台进程 |
| 内存持久化 | 自动跨会话保存/加载上下文的钩子 |
| 持续学习 | 从会话中自动提取模式为可重用技能 |
| 验证循环 | 检查点与持续评估，评分器类型，pass@k 指标 |
| 并行化 | Git 工作树，级联方法，何时扩展实例 |
| 子智能体编排 | 上下文问题，迭代检索模式 |

***

## 最新动态

### v2.2.122 — 3D 教程（`building-interactive-tutorials`）里的代码链接改用 OpenIDEA 打开，不再跳到 VS Code，并且直接定位到函数或指定的几行。正文、演示说明、组件图信息框三处写法一致：写 `../src/train.py#train`，打包时换成函数现在的行号，函数不在了就停止打包；只讲几行时写 `#L78-L82`。组件图现在只有一个信息框，始终在鼠标旁边，直接显示全部数据，鼠标可以移进去点源码路径；点击组件不再弹出左上角的面板。起始行在官方版 OpenIDEA 0.1.64 上就能用；选中整段行号范围、让代码卡片闪烁，需要支持 `endLine` 的版本。已有项目下次用这个技能时会更新共用部分，重新打包即可。

### v2.2.122 — `stitch` 和 `tripo-studio` 也不再注册 MCP，改成 `clis stitch` 和 `clis tripo`；现在默认只剩 `openidea` 一个 MCP。`clis` 因此多了一类工具：远程 MCP 服务，写上地址就能从命令行列出、查看、调用它的工具，用 `clis add <名字> --mcp <地址>` 登记自己的。Stitch 沿用 `STITCH_API_KEY`，`stitch-*` 技能照常使用；Tripo 先运行一次 `clis tripo login`，在浏览器里登录，扣的仍是 Studio 会员额度。

### v2.2.121 — 新增 `clis`：登记命令行工具，让模型自己想到用它们。每个会话和子代理开始时都会收到一份清单，每个工具一行，写明什么时候用；用法细节用 `clis help <名字>` 查，不占上下文。自带查文档（`clis ctx7`）、上网搜索（`clis search`）、抓网页（`clis firecrawl`），取代技能 `searching-web-and-docs`：没用过的技能，说明会被 Claude Code 截短，模型看不出它能做什么。自己电脑上的工具用 `clis add` 登记，存在 `~/.config/clis`；云资源和计费类工具只登记、不代为执行。Claude Code 和 pi 自动生效；Codex 每次更新 ECC 后要在 `/hooks` 里重新信任钩子，最好在规则里加一句「没有这份清单时先运行 `clis`」；其他 agent 在规则里引用 `~/.ecc/clis/brief.md`。

### v2.2.120 — 上网搜索和查文档改用命令行，不再注册 `context7`、`searxng`、`firecrawl`、`fast-anything` 四个 MCP：新技能 `searching-web-and-docs` 自带一个脚本，`web.js search` 用 SearXNG 搜索，`web.js firecrawl` 和 `web.js ctx7` 调用官方命令行，第一次用时装到 `~/.ecc/cli`。每个会话少 8 个进程、约 350 MB 内存和约 8000 token 上下文。地址和密钥照旧写在 `~/.claude/settings.json` 的 `env` 里，Codex、agy、pi 也从那里读。4 个 `fast-*` 技能改为用 `npx` 运行它的命令行。还想用这些 MCP 的，从 `mcp-configs/mcp-servers.json` 自己加。另外修正 `openidea`：Go 的方法写成 `类型/方法`，读函数时带上方的 `//` 说明，删除后清理没用到的 `import`；没有 `tsconfig.json` 的 JS 项目，查引用、改名、安全删除能看到其他文件；连带删除时保留 `main`、路由这类由运行时或框架调用的函数。

### v2.2.119 — 插件自带 OpenIDEA MCP，代替 Serena：装上 ECC 就有 19 个按符号读代码和重构的工具，Claude Code、Codex、agy、pi 都能用，不用装 OpenIDEA，也不用开窗口。能看文件大纲、按名字读写函数、查引用（按函数归类，另外列出提到这个名字的字符串和注释）、跳转定义、查实现、类型和调用层级、改名、移动符号和文件、内联、安全删除、代码检查，以及断点调试 Python 和 JS 程序。第一个会话自动下载固定版本的 `openidea-server` 并核对校验和，语言服务用到时才装，都在 `~/.ecc/openidea`。同一项目的会话共用一份服务：只按名字读代码约占 100 MB；语言服务半小时没人用就停，最后一个会话退出后服务自己结束。虚拟环境在子目录里的 Python 多包仓库会自动识别。原来手工注册过 Serena 的，可以用 `claude mcp remove serena`、`codex mcp remove serena` 和 `uv tool uninstall serena-agent` 清掉，并删除 `settings.json` 里的 `serena-hooks`。

### v2.2.118 — 新增 `scoring-servers`：新买的服务器先打分，看清成份再放业务。自带只用标准库的脚本，通过 SSH 测 CPU、内存、硬盘和线路，和标称逐项核对，认出 CPU 代数，按用途（后端、部署机、转发、测试服）给出百分制得分和五档评级：夯、顶级、人上人、NPC、拉完了；大包不通、丢包 5% 以上、超卖、配置缩水是红线，一律「拉完了」；网络没测不定级，没测过晚高峰标「暂定」；`asn` 子命令查 IP 归属和两层上游，能看出几台机器会不会一起断。

### v2.2.117 — agy 答完时的桌面通知现在显示回复内容：agy 只把会话记录的路径传给 `Stop` 钩子，不传回复，所以通知一直只有「Done」；`scripts/hooks/desktop-notify.js` 改为从会话记录里读本轮最后一条回复，取第一行，标题也从「Claude Code」改成「agy」，一眼看出是谁停下来了。Claude Code 的通知不变。

### v2.2.116 — `onboarding-new-colleagues` 的正式服 CPA 改用固定内网地址 `http://100.74.136.100:8317`：它是一个 Tailscale 服务，不绑在某台机器上，以后 CPA 换机器，同事电脑和这份技能都不用再改；之前两版生成的入网文件都能继续用。

### v2.2.115 — `onboarding-new-colleagues` 的正式服 CPA 地址改回原来的服务器：上一版指向的新服务器已停用，技能说明、`scripts/staff-access.py` 和 `scripts/tailscale-join/make.py` 都改回 `http://100.93.67.4:8317`；用上一版生成、还没执行的入网文件要重新生成。

### v2.2.114 — `onboarding-new-colleagues` 跟着正式服 CPA 搬家：技能说明、`scripts/staff-access.py` 和 `scripts/tailscale-join/make.py` 都改用新服务器的地址，新同事的入网检查、Claude Code 和 Magpie 配置不再指向已停用的旧机器；新服务器不装 CPAMP 面板，相关说明一并删除。新增一条测试，核对技能里各处的 CPA 地址一致，以后换地址漏改一处就会失败。

### v2.2.113 — `producing-training-videos` 新增原生 Google Gemini TTS 支持（推荐 `gemini-3.8-flash-tts`）：`scripts/render.py` 支持 `"provider": "gemini"`、原生中文音色（如 `zh-cn-techagent-1` / `zh-cn-concierge-1`）、`style` 语气指令与 `min_interval` 限速节流，自动剥离 IndexTTS 拼音标注并将 24 kHz PCM 转为带淡入的 MP3，无需再开 Colab 显卡即可低成本完成中文培训配音；同步补充「给甲方看的操作视频用纯业务大白话、只高亮与台词对应的区域、渲染前先全句听检发音」规则。

### v2.2.112 — `producing-training-videos` 彻底移除 OCR，高亮框统一收敛为一套 CDP DOM 坐标机制：`scripts/record.mjs` 通过 CDP 钩子自动记录每次点击元素的真实视口像素框到 `raw/<seg>.boxes.json`（文案写 `【框 t0–t1 @click】`），`scripts/mark.sh` 支持任意单元素或多元素 CSS 选择器合并框写入同一文件（文案写 `【框 t0–t1 @名称】`，底层 `坐标 x1,y1,x2,y2` 仍可直接微调）；`scripts/highlight.py` 与 `scripts/render.py` 移除全部 `ocrmac` / 文字识别分支，零平台依赖、零 OCR 漂移。

### v2.2.111 — `producing-training-videos` 补齐三项实战改进。① 高亮框对齐更稳：`scripts/highlight.py` 新增 `行`（保留整行 OCR 框，不再把前缀切掉）、`L`/`T` 绝对边与 `y>`/`y<` 纵向过滤；`--preview` 除 12 宫格总览外还在 `preview/crops/` 生成带 100px 刻度的 1:1 局部放大图；`scripts/mark.sh` 支持可选传入会话名和 CSS 选择器，录制时直接把元素真实 DOM 坐标写进 `steps.tsv`。② 单卡 TTS 并发可控：`scripts/render.py` 新增 `tts.concurrency`（如 Colab T4 设 `1`），避免多路并发排队超时。③ 成片自带章节：`scripts/render.py` 按 `#` 标题自动写入 MP4 章节标记，无需另跑脚本。另在技能文档补充了英文前单字多音词（如 `调 AI` 改写为 `调用 AI`）的避坑规则。

### v2.2.110 — `producing-training-videos` 新增三条规则。① 只出一个视频：按工作发生的先后排，在视频里切换角色，不按观众拆成几个。② 讲到页面哪一块就高亮哪一块：配音文案句末写 `【框 00:05.6–00:07.5 新建赛事】`，`scripts/render.py` 会按屏幕文字找到位置（macOS 文字识别，也可以直接写像素坐标），加橙色粗框并压暗其余部分，画面停在那里等这句快讲完再往下走；框在页面底部时字幕移到顶部。新增 `--preview`，渲染前先把所有框画在静帧上检查，找不到文字会报错。用到高亮时改用 `uv run scripts/render.py` 运行，依赖会自动装好。③ 按 60 帧录制和出片：`agent-browser` 自带录制设成 60 帧实际只有 22 到 31 个不同画面，换成自带的 `scripts/record.mjs`，实测 50 到 60；停止时打印最忙那一秒的不同画面数，低于 30 不开录。画面边录边落盘，录制器中途退出也不丢内容。新增 `scripts/glide.sh` 平滑滚动，光标改为平滑移动。录制需要 Node 22 以上。

### v2.2.110 — OpenPencil 改名为 OP Studio，技能跟着换：`ui-prototyping`、`writing-code-comments`、`using-spx-cli` 和 7 个 stitch 技能里的产品名改成 OP Studio，命令行路径改成 `/Applications/OP Studio.app/Contents/MacOS/op`（路径带空格，命令里都加了引号），`export-component.py` 的默认路径同步更新。`docs/prototype/<功能>/openpencil/` 目录、`.op` 文件和 `OPENPENCIL_*` 环境变量不变，原有原型照常可用；说「用 openpencil 画」或「用 op studio 画」都会触发。

### v2.2.109 — `gpt-image` 能保存以链接返回的图片：Seedream 等模型不给 base64、只给图片链接，脚本现在会把图下载到指定路径。

### v2.2.108 — 新增 onboarding-new-colleagues：公司新同事入职和离职清单，四步逐项确认。① 入网：随附的 `scripts/tailscale-join/make.py`（从路小飞项目搬来）向 Tailscale 要一把只能用一次、7 天过期的入网密钥，生成 Windows 双击的 .bat、Mac 在终端里用 bash 运行的 .sh、Ubuntu/Debian 服务器用 root 粘贴的一行命令。② 独立凭据：`scripts/staff-access.py add` 一次开通同事自己的正式服 CPA 密钥（经 cpa-secret-manager 插件写备注、设模型白名单，别的模型返回 403，同名加进 staff-audit 插件的审计名单，只存密钥哈希），以及 dify 上员工网关（`scripts/staff-gateway/`，Caddy）里他自己的 firecrawl 密钥和 searxng 密码，凭据只写进权限 600 的文件、从不打印；`gitea-add` 给他开 Gitea 账号（首次登录必须改密码，进哪些仓库另行安排）；`oss-add` 给他开阿里云子账号，密钥只能读写 superwork 会话移交用的 `spx-handoff/` 目录；网关名单里留有占位行，删空时也不会变成放行所有人。③ 经 SSH 把同事 Mac 上的 Claude Code 配成和自己一样：`staff-access.py claude-settings` 照自己的 settings.json 生成他的那份（规则、钩子、状态栏、插件照搬，换成他自己的凭据，不带自己的个人密钥），再装插件、Serena、Magpie 记忆，以及 VS Code 和 superwork（`superwork-env` 生成移交存储的环境变量，`ai-profiles` 生成他能用的模型命令清单）；登录同事 Mac 用随附的 `mac-ssh.exp`，密码不进命令行，首次登录后放上自己的公钥、写进 `~/.ssh/config`。④ 逐项验证。离职时 `staff-access.py rm` 只收回这一个人的 CPA 密钥、审计名单、网关凭据和阿里云子账号，并禁止他登录 Gitea（账号和提交记录保留）。另外 producing-training-videos 的配音脚本可以用 `<率|LV4>` 标注多音字读音，字幕只显示原字。技能数从 38 变为 39。

### v2.2.108 — 新增 producing-training-videos：不用人手动操作和开口，做出 Web 产品的培训、演示视频。用 agent-browser 分段录制（绝对路径、mkv、15 帧，看门狗盯编码进程，断了自动续录到下一段），录制时给个人信息加模糊，需要用户扫码、核身或拍板时先停录；再用子代理并行逐秒整理画面事实时间轴，按固定格式写带时间点的配音文案（`00:04 这里我们登录下(对应ui点登录)`，见 `references/voiceover-script.md`），先出几段样音让用户挑音色，最后用 `scripts/render.py` 按每句配音长度剪辑原片（智能体干活的长段加速、短操作停帧等念完），合成 AI 配音、烧录字幕并按 `video.json` 里的坐标打码。工程放在长期保留的目录（如 `~/Movies/<项目>/`），不放 tmp。渲染需要带 libass 的 `ffmpeg-full`。技能数从 37 变为 38。

### v2.2.106 — 新增 designing-extensible-kernels：面向数据驱动引擎、模拟系统、可模组化游戏、规则/工作流引擎和插件平台的架构技能。核心按存储形态收敛为 3～5 种原语，具体概念由数据与脚本以 `<module>.<name>` 声明并挂在领域中立的扩展位上，新增原语必须先写 ADR；附带 `references/guards.md` 的双向守卫测试模板（从模块清单动态扫描禁止核心硬编码模块前缀，并校验脚本键名声明与 800 行上限），同时明确拦住普通 CRUD 业务应用滥用 EAV / 内平台反模式，与 `organizing-code`、`applying-design-patterns` 划清分工。技能数从 36 变为 37。

### v2.2.104 — 插件自带 Tripo Studio MCP：`.mcp.json` 新增 `tripo-studio`（`https://msapi.tripo3d.ai/mcp`，Streamable HTTP），智能体可以用自己 Tripo Studio 账号的积分生成、编辑、绑骨和导出 3D 模型。它用 OAuth 动态客户端注册登录，不要 key、client ID 和环境变量，第一次连接时打开浏览器登录 Tripo：CC 在 `/mcp` 里选中它点 Authenticate，Codex 运行 `codex mcp login tripo-studio`，pi 在会话里运行 `/mcp login tripo-studio`。上游仓库没有开源许可证，所以只接入 MCP 服务，不收录它的技能。

### v2.2.104 — pi 的 `/mcp` 不再提示 context7、firecrawl、searxng 被覆盖：ECC 的 pi 扩展只注册 `~/.pi/agent/mcp.json` 里没有的服务（名字里 `-` 和 `_` 按 pi 的规则视为相同），已有的条目照常生效。

### v2.2.103 — pi 也能用上 ECC 的 MCP：ECC 自带的 pi 扩展启动时读取 ECC 的 `.mcp.json`，用 `pi.registerMcpServer()` 逐个注册，fast-anything、stitch 这类新加的 MCP 跟着 `pi update` 自动出现，不用再手工改 `~/.pi/agent/mcp.json`；`mcp.json` 里已有的同名条目（如带 key 的 context7）优先，注册失败的会在会话开始时提示一次。注册的服务在会话里的 `/mcp` 能看到，`pi mcp list` 不加载扩展所以看不到。

### v2.2.102 — 收录 Fast Anything：新增 fast-anything、fast-optimize、fast-port、fast-verify 4 个技能（从 EL4CTEO/fast-anything 原样同步，名字和正文都不改），用来找出真实命令慢在哪里，在私有副本里试改，确认提速且行为不变后再应用或撤销；`.mcp.json` 默认带上 `fast-anything` MCP，用 `npx` 启动锁定的 3.0.0 版，首次启动自动下载，不用另装 CLI。以后跑 `node scripts/sync-fast-anything-skills.js` 一条命令同步上游，不带 `--ref` 时取 `.mcp.json` 锁定版本对应的 tag，技能和 MCP 工具始终对得上；Stitch 和 Fast Anything 两个同步脚本改为共用 `scripts/lib/upstream-skill-sync.js` 里的克隆、拷贝和来源记录。技能数从 32 变为 36。

### v2.2.101 — 原型一律改用 OpenPencil，Stitch 只用在没有代码可照的地方。Stitch 看不到代码，画已有页面时会自己重排结构、编造数据，重新生成也每次不同。ui-prototyping 不再问选哪个工具，改为按代码自动选：已有界面代码的页面（包括已有产品里的新页面）用 OpenPencil 照代码画；还没有界面代码的新项目，首版界面用 Stitch；定视觉规范时，Stitch 只出 `DESIGN.md` 和组件表，具体界面用 OpenPencil 画结构，配色和字号取自 `DESIGN.md`。用户点名用 Stitch 画已有页面时，先说明原因并改用 OpenPencil，用户坚持才用 Stitch。删除把已有代码搬进 Stitch 的 stitch-code-to-design、stitch-extract-static-html、stitch-extract-design-md，以及和 Stitch 无关的 stitch-shadcn-ui；保留的 7 个 stitch-* 技能在描述末尾都加了适用范围，同步脚本会在每次从上游同步时自动加上，删掉的 4 个也加进排除名单。技能数从 36 变为 32。

### v2.2.100 — ui-prototyping 支持定视觉规范：说“视觉规范 / 设计规范 / 设计系统 / UI 风格 / 面板和按钮的样式”也会触发，此前只认“原型 / 设计稿 / 画板”，模型遇到这类请求想不到用 Stitch。新增“视觉规范和非网页产品”一节：照用户指定的参考产品截图写 `DESIGN.md`，只借风格方向、不搬原作素材，截图留在本地，只把文字描述发给 Stitch；先出组件表，再用信息最密集的真实界面检验；游戏（Bevy 和 egui、Unity、Godot）和原生应用不把 Stitch 的 HTML 转成代码，主题按 `DESIGN.md` 的 token 手写进项目的主题模块；Stitch 画不出的贴图（金属、旧纸、九宫格边框）在 `DESIGN.md` 里写成带尺寸和九宫格边距的贴图槽，另外制作。

### v2.2.99 — 新增 writing-ui-copy：收录外部的 ui-copy-polish 技能并改名，从“整仓一次性改造”扩成日常写界面文案也会触发。主体是每条面向用户的中文文案都要守的基线规则（书面语体、称呼用“您”、一个概念一个名字、标准状态词、报错写清发生了什么和下一步怎么做、不露内部词、同一规则各处说法一致、全角标点），仓库有 `docs/ui-copy.md` 或文案 lint 规则时以仓库为准；references 里放八维度审查准则、整仓改造五阶段流程，以及按技术栈划分的 lint 守卫（ESLint 规则、TypeScript 语法树测试、Python ast 测试、多语言文案包、幂等回填 SQL）；自带只用标准库的提取脚本，跳过注释、日志、测试和构建产物并按分片输出，修掉了仓库放在 build、dist 等同名目录下时一个文件都扫不到的问题。ui-prototyping 和 /pr-sync 不再各自重复文案规则，改为加载它（2026年12月）

### v2.2.98 — 补回 4 个子代理：v2.2.95 只按 CC 会话统计，而 CC 只保留约 30 天的会话；补扫 Codex 和 pi 的记录后发现 `silent-failure-hunter` 一直在 PR 审查里用（superwork 的审查提示词把它列为必跑），另按在维护项目的语言补回 `fastapi-reviewer`、`rust-reviewer`、`csharp-reviewer`；`.kiro` 里的 rust-reviewer 副本一并恢复，删掉指向已删技能的引用，规则里的子代理名册同步更新，现为 35 个技能、17 个子代理、9 个命令（2026年12月）

### v2.2.96 — `.mcp.json` 的 stitch 再写一份 `env_http_headers`：Codex 不展开 `${STITCH_API_KEY}`、也不读 `headers`，原先在 Codex 里请求不带 key；现在 Codex 从 `~/.codex/.env` 的 `STITCH_API_KEY` 读取，CC 仍从 `~/.claude/settings.json` 的 `env` 读取（2026年12月）

### v2.2.95 — 精简 ECC：按最近 3 个月 CC 会话的实际调用记录，删掉没用过的 306 个技能、57 个子代理、89 个命令，连同 `.agents`、`.kiro`、`.cursor`、`.opencode` 里的副本、各语言译文和专属测试；只留用过的、fork 自有的和 Stitch 技能，共 35 个技能、13 个子代理、9 个命令（continuous-learning 两个技能因为 hook 还在调用而保留）；规则里指向已删技能的引用和子代理名册、安装模块与组件、pi 清单、OpenCode 配置、context profile 与触发词清单、Codex 全局状态检查同步更新（2026年12月）

### v2.2.94 — 引入 Google Stitch：新增 11 个 `stitch-*` 技能（从 google-labs-code/stitch-skills 同步，统一改名为 `stitch-` 前缀并改好互相引用，React Native、Web3 仪表盘、多页建站循环、Remotion 视频 5 个用不上的不收），以后跑 `node scripts/sync-stitch-skills.js` 一条命令同步上游，每个技能的 `UPSTREAM.json` 记录来源提交；`.mcp.json` 默认带上 `stitch` MCP，key 从环境变量 `STITCH_API_KEY` 读取；ui-prototyping 去掉 Figma 插件路线，改成先问用 Stitch 还是 OpenPencil，新页面和改版推荐 Stitch（产品外观从代码提取成 `docs/prototype/DESIGN.md`，截图和 HTML 下载到 `docs/prototype/<feature>/stitch/`，用评论附截图挂到工单），改已有页面和组件配图继续用 OpenPencil；同时删掉仓库里残留的 Figma 原型和 fake-figma 脚本（2026年12月）

### v2.2.93 — closing-custom-dev-deals 移除 `prototype-starter` 三段式网页原型脚手架、配套测试与 `SKILL.md` 的「原型怎么做」章节，保留接单四道闸门、报价模板、合同条款与加密保险箱（2026年12月）

### v2.2.92 — writing-requirements-spec 的 `md2docx.py` 导出 Word 时自动给“编号”列条目（如 `FR-05`、`AS-01`、`A-01`、`C-01`）加 Word 书签，把全文对这些编号的引用转成带下划线的文档内跳转链接并附目标条目悬停提示，同时跳过代码块、标题、已有链接、网址和自引用；大纲同步补充附录 A（`A-01`）与附录 C（`C-01`）编号前缀（2026年12月）

### v2.2.91 — organizing-code 描述从 1181 字符压到 1015 字符，pi 不再报「description exceeds 1024 characters」；validate-skills 对描述超过 1024 字符不再只是警告，不加 --strict 也直接报错，超长描述进不了主干；release.sh 改完版本号后重建 pi/core 并一起提交，pi/core 的版本号不再每次落后一版（2026年12月）

### v2.2.87 — 修复全量测试里遗留的 3 个失败文件：organizing-code 描述把「a role word」改成「a trailing word」，避免和 RBAC 这类权限任务里的 role 撞词、把 django-security 挤下第一；using-spx-cli 测试认可 `spx pr edit` 并同步中文版；pi 清单登记 applying-design-patterns、building-interactive-tutorials、gpt-image、transcribing-audio、using-spx-cli、writing-requirements-spec 六个技能，pi/core 重新生成；技能触发词清单刷新 registry digest（2026年12月）

### v2.2.86 — 新增 `/pr-sync` 命令：先用 `git merge-tree` 在内存里查当前 PR 分支和 main 有没有冲突，有就合并 main（不 rebase、不强推）逐个解决，锁文件和生成文件按工具重新生成；再只针对这个 PR 改过的代码，按最新的 writing-code-comments 重写注释、按 organizing-code 检查文件结构，PR 新增或改名的文件不合规直接改，原有文件只在被本 PR 改坏时才改，最后跑测试并推送（2026年12月）

### v2.2.85 — organizing-code 新增规则 8「由几个词组成的名字常藏着一层目录」：下划线本身没错，按顺序查——第一个词和同级文件共用就建子包（`refund_policy` + `refund_calculator` → `refund/`），末尾是 adapter、resolver、manager、handler、processor、wrapper、impl 这类角色词就只留主体，只被一个同级模块导入的模块随那个模块拆目录时挪进去，都不是的业务术语（`service_code`、`token_rate`）保留；Python 守卫测试新增共享前缀和角色词两项检查（2026年12月）

### v2.2.84 — closing-custom-dev-deals 新增报价方案范本 templates/quotation.md：报价单要素按 ISO/IEC 19845（UBL 2.1 Quotation）取，文档编号与修订记录按 ISO/IEC/IEEE 15289 取，编号为 HK-<项目代号>-QUO-<序号>，金额大写用 cn2an 生成，导出 Word 复用 writing-requirements-spec 的 md2docx.py；报价口径改为合同生效后一次性全款、不出分期，只写项目款、不写税和发票，不含培训，免费维保 1 个月，合同条款和保险箱同步更新（2026年11月）

### v2.2.83 — 新增 gpt-image：用 OpenAI GPT-Image-2.6 画图和改图（Sunburst 出细节，Flare 出草稿），也能走兼容 OpenAI 接口的代理（如 CLIProxyAPI）；自带只用标准库的脚本，发请求前先按官方限制检查尺寸，支持多张参考图和遮罩改图，图片解码后直接存盘，并输出实际尺寸和 token 用量；密钥只从 OPENAI_API_KEY 读，接口地址从 OPENAI_BASE_URL 读；代理不按请求尺寸出图时会提醒先裁剪缩放；说明里写了怎样给一组图写统一的风格描述、交付前逐张检查（2026年11月）

### v2.2.82 — writing-requirements-spec 的文档抬头改为固定来源：乙方取 closing-custom-dev-deals 保险箱里的 company-profile.md（只解这一份），甲方取项目 README 的“客户：”一行，缺了先问用户再写回 README；文档编号统一为 HK-<项目代号>-SRS-<序号>，同一项目沿用原编号，不再留【待填写】（2026年11月）

### v2.2.81 — 新增 writing-requirements-spec：把客户会议录音、逐字稿或笔记整理成交给甲方确认的需求规格说明书，章节按 ISO/IEC/IEEE 29148:2018 第 9.6 节排列，AI 项目另加“模型与数据需求”一章；先写内部版，每条需求标出已确认、推断或待提供，以及出自会议第几分钟，再用脚本生成甲方版，删掉标注、标准名称和口头报价；附录给每个待确认问题附建议答案，写明分工和甲方要交的资料；自带脚本把 SRT 压成每分钟一行，并用 pandoc 导出表格带框线、占满版心的 Word。closing-custom-dev-deals 写需求书时改用它（2026年11月）

### v2.2.80 — 新增 transcribing-audio：在 Apple Silicon 本机用 mlx-whisper 跑 Whisper large-v3，把音频、视频转成每句一行的 Markdown 逐字稿和 SRT 字幕，不上传任何内容；脚本用 PEP 723 头写依赖，`uv run --script` 自动建环境，先用 Silero VAD 找出人声，再切成不超过 30 秒的小块逐块识别，长录音不再卡在一个词上反复输出，也不会在静音里编出字幕台词；普通话用 OpenCC 转简体、统一全角标点，从不覆盖已有逐字稿。改编自 MIT 许可的 pamler1004/whisper-transcribe（2026年11月）

### v2.2.79 — building-interactive-tutorials 组件图里一步点亮两条以上的连线时，标签前按先后标上编号 1、2、3，读者顺着编号跟着数据走；点亮的连线在弧线中途多两个正对屏幕、跟着镜头转的箭头，终点被组件挡住也看得出方向（2026年11月）

### v2.2.78 — building-interactive-tutorials 演示支持双指捏合缩放：触控板捏合和触屏双指缩放镜头，普通滚轮和双指滑动照常滚动页面，双击复位；角落提示改为「拖动平移 · 右键旋转 · 双指缩放 · 双击复位」（2026年11月）

### v2.2.77 — building-interactive-tutorials 在已有脚手架的项目里做新页面前，先用技能里的 `src/notebook/` 和 `build.mjs` 覆盖项目里的旧副本，再重建并点完每个页面，旧项目也能用上全屏和左键平移；共用部分不在项目里改，一页自己的阶段颜色放进它的 `topic.css`，构建时接在共用样式后面；`node build.mjs <名字>` 只重建指定页面（2026年11月）

### v2.2.77 — building-interactive-tutorials 学习页里公司或组织、编程语言、文件名首次出现都要加链接，正文说项目做了某件事时链到做它的源码；第三方库占一章，开头是一张组件地图，项目没用到的组件用一个用到它的官方模型真实跑；组件图的平台后沿离第一排至少留 3，标题不被名牌挡住（2026年11月）

### v2.2.77 — building-interactive-tutorials 页面做完、检查通过就直接提交：只暂存教程自己的文件（构建出的 HTML、页面源码、`runs/` 运行记录、README 和索引页、改动过的脚手架），不带 `node_modules/`，只提交不推送；全新页面做完后用系统默认浏览器打开（2026年11月）

### v2.2.76 — building-interactive-tutorials 演示可以全屏：标题栏加「全屏」按钮和 `F` 快捷键，标题栏、画面、说明一起铺满屏幕，画面按新尺寸重新取景，全屏里点页内链接先退出再跳转；鼠标改成左键拖动平移、右键拖动旋转；改造页和学习页一样，标题下只放 `<h1>`（2026年11月）

### v2.2.76 — building-interactive-tutorials 学习页重排为「简介 / 核心概念 / 每个核心概念一章」：简介讲清是什么和为什么需要，核心概念是一张 3D 概念图，节点能跳到讲它的那一章；每个机制配一段分步 3D 数据流转演示（新增 `blocks-3d.js`、`flow-3d.js`、`pipeline-flow.js`，移除方块视图 `tiles-3d.js`），分阶段的过程画成两排、共用一块平台，演示走到最后一步时前面各站的方块还在；代码格子只放给演示配套或本节内容的代码，Out 覆盖演示用到的每个数字；正文不写操作提示和引导语，每个术语链到官方文档；`check_links.py` 带浏览器 User-Agent，遇到 429/503 退避重试，仍被拒的报 `LIMITED`（2026年11月）

### v2.2.76 — building-interactive-tutorials 新增表格 Out：命令输出是一张表时不再把对齐好的文本贴进 `<pre>`（命令行按字符数对齐，浏览器里汉字占两格，列会歪，多行的值会把一行拆散，长值冲出右边），改为让命令打印 JSON（没有 JSON 选项就由格子的脚本走同一个接口取数），每个值放进 `<div class="code-out out-table"><table>` 的一格，换行保留、短列不断开；示例页加了一个表格 Out（2026年11月）

### v2.2.75 — 移除 anything2explainer 讲解视频技能（submodule），技能数降为 327（2026年11月）

### v2.2.75 — building-interactive-tutorials 分成两种页面，动手前先问做哪种：学习页照旧，讲清开源项目某一块的内部逻辑，带代码格子、结构图、卡片和子主题；新增改造页，用于在现有代码上修问题或做优化，只有「现状」「解决方案」两节，各一段简短说明加一段组件图演示，现状录自真实运行、方案取自设计文档，两张图共有的组件位置不变，未定的设计选择先选最佳方案并标「待确认」；脚手架新增改造页示例 `example-change/`（2026年11月）

### v2.2.74 — building-interactive-tutorials 新增组件图画面 `graph-3d.js`：讲一个系统运行时各部分如何相互作用（同步进程、Git 服务器、数据库），一个 `GRAPH` 摆出整个系统，每步点亮正在干活的组件和连线，名牌朝向镜头、第三行显示步骤数据，悬停出提示框、单击固定面板；新增“录制一次真实运行”的做法：`viz/runs/` 下的 `demo.py`、`run_all.sh`、`fill_cells.py` 从同一次运行生成 Out 区块、正文数字和演示帧，重跑即自动更新；示例页加上组件图演示，补充对应的常见错误和收尾检查（2026年11月）

### v2.2.73 — 新增 building-interactive-tutorials：把仓库里的一个知识点做成笔记本式 3D 交互教程（像 MiniMind 的 `viz/tokenizer.html`），一个 HTML 文件，双击离线打开；按“是什么、目的和动机、工作原理、子主题”排版，代码格子的 Out 必须是真实运行结果，3D 演示的每一步从真实结果算出；术语第一次出现时链接官方页面，用自带的 `check_links.py` 检查状态码、锚点和仓库路径；打包后用 agent-browser 把每个演示从第一步点到最后一步；附 `assets/viz` 脚手架（esbuild 打包、Shiki 上色、three.js 方块画面和一个示例页）（2026年11月）

### v2.2.72 — writing-code-comments 新增“指向外部术语的链接”：注释里提到的产品、库、服务和标准（如 Sentry、`sentry-sdk`、FastAPI）在每条注释第一次出现时链接到官方页面，提到具体功能就链到该功能的文档页；URL 优先从已安装包的 `METADATA` 或 `package.json` 读取，其次用确定无误的官网，不确定就不加链接，不用搜索、博客或镜像链接；收尾检查加入这一项（2026年11月）

### v2.2.71 — 撤回 v2.2.69：浏览器自动化重新换成 vercel-labs 的 `agent-browser` CLI，加回 agent-browser 技能，删除 opencli-browser 技能；browser-qa、e2e-runner、MCP 连接器策略和 README 重新改指 agent-browser，内容与 v2.2.68 相同（2026年11月）

### v2.2.69 — 撤回 v2.2.68：浏览器自动化恢复为 `opencli browser`，重新加回 opencli-browser 技能，删除 agent-browser 技能；browser-qa、e2e-runner、MCP 连接器策略和 README 恢复原样（2026年11月）

### v2.2.68 — 浏览器自动化从 `opencli browser` 换成 vercel-labs 的 `agent-browser` CLI：新增 agent-browser 技能，先用 `agent-browser skills get core` 加载与已装版本匹配的用法，再叠加本地规则（只用 agent-browser 自己启动的浏览器，不用 `--auto-connect` / `--cdp` 接管用户的 Chrome；每个任务一个 `--session`；能写 token cookie 就不走登录表单；密码和 TOTP 从 Bitwarden CLI `bw` 直接填进页面，不回显；只有扫码等人工步骤才截图交给用户）；删除 opencli-browser 技能，browser-qa、e2e-runner、MCP 连接器策略和 README 改指 agent-browser；`opencli` 只保留站点适配器（2026年11月）

### v2.2.68 — ui-prototyping 画完原型后，能从用户消息、会话提示词或所在工作树认出工单号时，直接用 `spx issue marker --type prototype` 把原型挂到工单上（Figma 插件挂 `manifest.json`，OpenPencil 挂 `.op` 画板）；using-spx-cli 的原型标记和状态字段 schema 支持 OpenPencil 的 `.op`（2026年11月）

### v2.2.65 — 新增 using-spx-cli（原在个人技能仓库，改由 ECC 维护，技能名变为 ecc:using-spx-cli）：用 spx 在 GitHub、Gitea 上看工单、建工单、改 spec/plan/prototype 标记、读写工单状态 JSON、看 PR、发 PR、发审查评论；会话 id、profile 路径、worktreePath、prDiffFile 这些本机字段由 `spx issue state merge` 写进 `<git common dir>/superwork/local-issue-state.json`，其余字段写进工单的隐藏状态评论；附状态字段 schema（2026年11月）

### v2.2.64 — 新增 applying-design-patterns：先写出“每次改 X 都要动 Y”的痛点，过四项门槛（变体够多、因不同原因而变、语言没有现成写法、下次改动变小）才上模式；按代码信号对应 GoF 22 个模式，优先函数、闭包、生成器等语言自带写法，测试保护下小步重构；附创建型、结构型、行为型三份模式卡片；修复：译本的翻译模型改记在 translation_model，代理译本恢复原本的模型档位（2026年11月）

### v2.2.64 — 钩子修复：插件缓存没有 node_modules 时，session-start 不再因缺少 js-yaml 报错（2026年11月）

### v2.2.62 — 钩子修复：Windows 的 Git Bash 下全部钩子不再因语法错误退出，内联路径解析不再含反斜杠（2026年11月）

### v2.2.61 — 合并上游 main（2026-09-07 至 2026-10-26）。冲突留本地：版本号仍由本仓库发；已删的翻译和 plan-prd / prp-* 不恢复；GateGuard 默认关闭，要开才设 ECC_GATEGUARD=1（2026年10月）

### v2.2.60 — writing-code-comments：描述压到 1024 字以内，pi 等遵循 Agent Skills 规范的工具能直接加载；在不替换 `${CLAUDE_SKILL_DIR}` 的工具里也能找到出图脚本；技能校验对超过 1024 字的描述给出警告（2026年10月）

### v2.2.59 — fastapi-patterns、python-patterns：示例目录改成先按业务、再按层（`user/` 里放 models、schemas、service、routes，共享设施放 `core/`），去掉顶层 routers/、services/、utils/，与 organizing-code 一致（2026年10月）

### v2.2.58 — 新增 organizing-code：先按业务、再按层、最后按用例组织代码；文件名只说明层或业务、同一概念只留一个名字、超过 800 行或 3 组用例就拆目录、子业务建子包；附 Python 细则（服务层用单数 service）和白名单只减不增的守卫测试（2026年10月）

### v2.2.57 — writing-code-comments：前端组件配图改成每个组件一张：整页压暗，只留该组件描框贴名；按节点名里的 `<path>#<Component>` 标记出图，出图脚本随技能发布；已在运行的 OpenPencil 不停、不改（2026年10月）

### v2.2.56 — writing-plans：文件结构里同一目录改了两个及以上文件就展开成树，只改一个才合进路径；不再列测试文件（2026年10月）

### v2.2.56 — writing-code-comments：复杂流程用 Mermaid 图解释，不再写成段落或编号列表；预览回答里保留 mermaid 围栏（2026年10月）

### v2.2.55 — writing-code-comments：预览里的路径一律相对仓库根目录；新画的画板标题或说明必须写上组件文件路径（2026年10月）

### v2.2.53 — writing-code-comments：预览调用时照范围写说明或普通注释；已有 OpenPencil 整页画板就导出复用，没有才画进 docs/prototype，注释嵌电脑端默认图（2026年10月）

### v2.2.52 — 新增 clash-best-practices：Clash/Mihomo 家宽出口、中转、分流 DNS、IPv4/IPv6/UDP 验证与手机配置导出（2026年10月）

### v2.2.51 — writing-code-comments：代码阅读预览按 <路径>:<起始行>-<结束行> 调用，技能自己读代码，只回注释正文（2026年10月）

### v2.2.50 — writing-code-comments：只管照代码写注释，不判断该不该有注释、不删注释、不改代码（2026年10月）

### v2.2.49 — writing-code-comments：注释只讲代码，不写给提问的人；该删的注释在回复里说，不写进文件（2026年10月）

### v2.2.48 — writing-code-comments：前端组件配图改用 OpenPencil（op）照代码画原型，不用再跑服务截图（2026年10月）

### v2.2.47 — writing-code-comments：本文件定义或导入的名字照 KDoc 写 [名字]，别处的写完整链接（2026年10月）

### v2.2.46 — writing-code-comments：代码名字一律写完整链接，同文件也不例外；写完逐条自查（2026年10月）

### v2.2.45 — writing-code-comments：前端组件注释配一张组件截图，复用已在跑的环境去截（2026年10月）

### v2.2.44 — writing-code-comments：注释里指向仓库代码一律写成 [名字](路径#符号名) 链接，不写行号（2026年10月）

### v2.2.43 — writing-code-comments：解释代码用一句大白话；重写注释不看旧注释，从代码重写（2026年10月）

### v2.2.42 — 画原型先问用 Figma 插件还是 OpenPencil；OpenPencil 走 op 命令行，不开窗口画、导图自查（2026年10月）

### v2.2.41 — 收录 writing-code-comments：注释只讲为什么和坑，多分支函数用 ①②③ 画骨架（2026年9月）

### v2.2.40 — 新增 wechat-developing：微信生态开发经验按领域分文件，先收公众号 H5 分享签名、IP 白名单、备案拦截（2026年9月）

### v2.2.39 — 修安装解析：target 不支持的依赖不再拖垮父模块，codex 之前每次都静默少装 76 个技能（2026年9月）

### v2.2.38 — intake-service 的容器构建修好并已上线；Dockerfile 只装依赖不把应用当包装（2026年9月）

### v2.2.37 — closing-custom-dev-deals 带上在线收集表：客户点链接三步填完，不再来回传文件（2026年9月）

### v2.2.36 — 四道闸门图改用 mermaid，控制台和 GitHub 都能渲染出来（2026年9月）

### v2.2.35 — 原型三段定稿：抬头 / 现状 · 解决方案 / 交互演示工作区，屏幕上不许出现问号（2026年9月）

### v2.2.34 — spawning-peer-sessions 写死分界：点名模型就是开对等会话，不再被当成 Agent 子代理（2026年9月）

### v2.2.33 — figma-plugin-prototyping 画板只画结果：不再往画布上堆「问题与改法」和设计说明（2026年9月）

### v2.2.32 — closing-custom-dev-deals 带原型脚手架：一屏一场景（场景 → 痛点 → 解决方案 → 可点演示），原型里禁止任何工期和收益承诺（2026年9月）

### v2.2.31 — figma-plugin-prototyping 插件写完后问一声，同意就自动导入 Figma 并打开（2026年9月）

### v2.2.30 — 收录 spawning-peer-sessions：随时开新会话（可见 tab 或纯后台），开完直接给出能寻址的名字（2026年9月）

### v2.2.29 — 摸底表产出规则：写在当前目录、出 Word 给客户填、第一版只收一期；release.sh 不再卡在英文 README（2026年9月）

### v2.2.28 — closing-custom-dev-deals 加闸门 0：需求说不清时先发摸底表，再做原型（2026年9月）

### v2.2.27 — closing-custom-dev-deals 补「原型怎么做」：原型是一次性的，栈和骨架照现有两份写（2026年9月）

### v2.2.26 — closing-custom-dev-deals 的保险箱已封存；口令改由系统对话框输入，agent 看不到（2026年9月）

### v2.2.25 — 收录 closing-custom-dev-deals（承接定制开发：四道闸门 / 议价护栏 / 合同条款），公司数字加密存放（2026年9月）

### v2.2.24 — 控制台译本视图的 YAML 头改成键值表（2026年9月）

### v2.2.23 — 控制台地址栏记历史：进编辑器、切类型都能用浏览器后退 / 触控板手势退回（2026年9月）

### v2.2.22 — 收录 lightweb-fastapi-starter；控制台前端拆成 store + 面板组件 + 模板片段（2026年9月）

### v2.2.21 — 控制台静态文件带内容哈希，改完不再吃浏览器旧缓存（2026年9月）

### v2.2.20 — 删掉上游机器翻译的 agent 镜像（199 个文件），改为控制台按需翻译并记 source_hash（2026年9月）

### v2.2.19 — 控制台新增 Agent 页：看 68 个自定义 agent 的工具 / 模型，能编辑、能翻译（2026年9月）

### v2.2.18 — 新增 `/console` 命令：一键打开插件控制台，多个会话共用 8765 端口同一个实例（2026年9月）

### v2.2.17 — 新增 figma-plugin-prototyping skill：用本地 Figma 插件 + 假文档单测画原型，不再走 Figma MCP（2026年9月）
### v2.2.16 — 修掉 hook 误判：命令里引号中的 `git commit` 不再触发授权弹框（2026年9月）

### v2.2.15 — 新增 bugsink skill + `/bugsink <url>` 命令，bugsink-cli 以 submodule 收进 `skills/bugsink/bugsink-cli`（2026年9月）

### v2.2.5 — 插件自带 context7、searxng、firecrawl（2026年9月）

### v2.2.4 — opencli browser 取代 chrome-devtools MCP（2026年9月）

默认 MCP 为空。浏览页面用 `opencli browser`。

### v2.2.3 — 技能编辑器与简体中文阅读译本（2026年9月）

控制台可编辑原版 SKILL.md，并把阅读用简体中文写到 `skills/<id>/i18n/zh-CN.md`。

### v2.2.2 — grilling 作为需求讨论前门（2026年9月）

未定需求先 grilling，共识后再交给 PRD / 计划技能。

### v2.2.1 — 引导式多 Harness 安装（2026年8月）

新增可审查的 Claude Code、Codex 与 Kimi Code 多 Harness 安装流程，并提供同步的 npm 命令入口。

### v2.1.0 — 智能体 Harness 操作系统（2026年6月）

2.0 主线稳定版：261 个技能、control-pane 基底（会话适配器 + MCP 清单）、worktree 生命周期服务，以及 [ECC Discord 社区](https://discord.gg/36yGMHGFbR)。

### v2.0.0-rc.1 — 表面同步、运营工作流与 ECC 2.0 Alpha（2026年4月）

* **公共表面已与真实仓库同步** —— 元数据、目录数量、插件清单以及安装文档现在都与实际开源表面保持一致。
* **运营与外向型工作流扩展** —— `brand-voice`、`social-graph-ranker`、`customer-billing-ops`、`google-workspace-ops` 等运营型 skill 已纳入同一系统。
* **媒体与发布工具补齐** —— `manim-video`、`remotion-video-creation` 以及社媒发布能力让技术讲解和发布流程直接在同一仓库内完成。
* **框架与产品表面继续扩展** —— `nestjs-patterns`、更完整的 Codex/OpenCode 安装表面，以及跨 harness 打包改进，让仓库不再局限于 Claude Code。
* **ECC 2.0 alpha 已进入仓库** —— `ecc2/` 下的 Rust 控制层现已可在本地构建，并提供 `dashboard`、`start`、`sessions`、`status`、`stop`、`resume` 与 `daemon` 命令。
* **生态加固持续推进** —— AgentShield、ECC Tools 成本控制、计费门户工作与网站刷新仍围绕核心插件持续交付。

### v1.9.0 — 选择性安装与语言扩展 (2026年3月)

* **选择性安装架构** — 基于清单的安装流程，使用 `install-plan.js` 和 `install-apply.js` 进行针对性组件安装。状态存储跟踪已安装内容并支持增量更新。
* **新增 6 个智能体** — `typescript-reviewer`, `pytorch-build-resolver`, `java-build-resolver`, `java-reviewer`, `kotlin-reviewer`, `kotlin-build-resolver` 将语言覆盖范围扩展至 10 种。
* **新技能** — `pytorch-patterns` 用于深度学习工作流，`documentation-lookup` 用于 API 参考研究，`bun-runtime` 和 `nextjs-turbopack` 用于现代 JS 工具链，外加 8 个操作领域技能以及 `mcp-server-patterns`。
* **会话与状态基础设施** — 带查询 CLI 的 SQLite 状态存储、用于结构化记录的会话适配器、为自进化技能奠定基础的技能演进框架。
* **编排系统大修** — 使治理审核评分具有确定性，强化编排状态和启动器兼容性，通过 5 层防护防止观察者循环。
* **观察者可靠性** — 通过节流和尾部采样修复内存爆炸问题，修复沙箱访问，实现延迟启动逻辑，并增加重入防护。
* **12 个语言生态系统** — 新增 Java、PHP、Perl、Kotlin/Android/KMP、C++ 和 Rust 规则，与现有的 TypeScript、Python、Go 及通用规则并列。
* **社区贡献** — 韩语和中文翻译，biome 钩子优化，VideoDB 技能，Evos 操作技能，PowerShell 安装程序，Antigravity IDE 支持。
* **CI 强化** — 修复 19 个测试失败问题，强制执行目录计数，验证安装清单，并使完整测试套件通过。

### v1.8.0 — 平台性能系统（2026 年 3 月）

* **平台优先发布** — ECC 现在被明确构建为一个智能体平台性能系统，而不仅仅是一个配置包。
* **钩子可靠性大修** — SessionStart 根回退、Stop 阶段会话摘要，以及用基于脚本的钩子替换脆弱的单行内联钩子。
* **钩子运行时控制** — `ECC_HOOK_PROFILE=minimal|standard|strict` 和 `ECC_DISABLED_HOOKS=...` 用于运行时门控，无需编辑钩子文件。
* **新平台命令** — `/harness-audit`、`/loop-start`、`/loop-status`、`/quality-gate`、`/model-route`。
* **NanoClaw v2** — 模型路由、技能热加载、会话分支/搜索/导出/压缩/指标。
* **跨平台一致性** — 在 Claude Code、Cursor、OpenCode 和 Codex 应用/CLI 中行为更加统一。
* **997 项内部测试通过** — 钩子/运行时重构和兼容性更新后，完整套件全部通过。

### v1.7.0 — 跨平台扩展与演示文稿生成器（2026年2月）

* **Codex 应用 + CLI 支持** — 基于 `AGENTS.md` 的直接 Codex 支持、安装器目标定位以及 Codex 文档
* **`frontend-slides` 技能** — 零依赖的 HTML 演示文稿生成器，附带 PPTX 转换指导和严格的视口适配规则
* **5个新的通用业务/内容技能** — `article-writing`、`content-engine`、`market-research`、`investor-materials`、`investor-outreach`
* **更广泛的工具覆盖** — 加强了对 Cursor、Codex 和 OpenCode 的支持，使得同一代码仓库可以在所有主要平台上干净地部署
* **992项内部测试** — 在插件、钩子、技能和打包方面扩展了验证和回归测试覆盖

### v1.6.0 — Codex CLI、AgentShield 与市场（2026年2月）

* **Codex CLI 支持** — 新的 `/codex-setup` 命令生成 `codex.md` 以实现 OpenAI Codex CLI 兼容性
* **7个新技能** — `search-first`、`swift-actor-persistence`、`swift-protocol-di-testing`、`regex-vs-llm-structured-text`、`content-hash-cache-pattern`、`cost-aware-llm-pipeline`、`skill-stocktake`
* **AgentShield 集成** — `/security-scan` 技能直接从 Claude Code 运行 AgentShield；1282 项测试，102 条规则
* **GitHub 市场** — ECC Tools GitHub 应用已在 [github.com/marketplace/ecc-tools](https://github.com/marketplace/ecc-tools) 上线，提供免费/专业/企业版
* **合并了 30+ 个社区 PR** — 来自 6 种语言的 30 位贡献者的贡献
* **978项内部测试** — 在代理、技能、命令、钩子和规则方面扩展了验证套件

### v1.4.1 — 错误修复 (2026年2月)

* **修复了直觉导入内容丢失问题** — `parse_instinct_file()` 在 `/instinct-import` 期间会静默丢弃 frontmatter 之后的所有内容（Action, Evidence, Examples 部分）。已由社区贡献者 @ericcai0814 修复 ([#148](https://github.com/affaan-m/ECC/issues/148), [#161](https://github.com/affaan-m/ECC/pull/161))

### v1.4.0 — 多语言规则、安装向导 & PM2 (2026年2月)

* **交互式安装向导** — 新的 `configure-ecc` 技能提供了带有合并/覆盖检测的引导式设置
* **PM2 & 多智能体编排** — 6 个新命令 (`/pm2`, `/multi-plan`, `/multi-execute`, `/multi-backend`, `/multi-frontend`, `/multi-workflow`) 用于管理复杂的多服务工作流
* **多语言规则架构** — 规则从扁平文件重组为 `common/` + `typescript/` + `python/` + `golang/` 目录。仅安装您需要的语言
* **中文 (zh-CN) 翻译** — 所有智能体、命令、技能和规则的完整翻译 (80+ 个文件)
* **GitHub Sponsors 支持** — 通过 GitHub Sponsors 赞助项目
* **增强的 CONTRIBUTING.md** — 针对每种贡献类型的详细 PR 模板

### v1.3.0 — OpenCode 插件支持 (2026年2月)

* **完整的 OpenCode 集成** — 12 个智能体，24 个命令，16 个技能，通过 OpenCode 的插件系统支持钩子 (20+ 种事件类型)
* **3 个原生自定义工具** — run-tests, check-coverage, security-audit
* **LLM 文档** — `llms.txt` 用于获取全面的 OpenCode 文档

### v1.2.0 — 统一的命令和技能 (2026年2月)

* **Python/Django 支持** — Django 模式、安全、TDD 和验证技能
* **Java Spring Boot 技能** — Spring Boot 的模式、安全、TDD 和验证
* **会话管理** — `/sessions` 命令用于查看会话历史
* **持续学习 v2** — 基于直觉的学习，带有置信度评分、导入/导出、进化

完整的更新日志请参见 [Releases](https://github.com/affaan-m/ECC/releases)。

***

## 统一记忆库

`ecc memory` 使用可检查的 `ecc.memory.v1` Markdown 文档，在 Claude、
Codex、Hermes 等 harness 之间传递上下文。常规搜索只召回 `project` 和
`team` 范围内状态为 active 的条目，按 ID 直接读取仍可用于检查非 active
条目；`user` 范围必须显式请求。首个版本中的所有记忆都保持 unreviewed，
接受后的知识应进入受治理的项目文档，
而不是修改记忆的信任字段。召回内容始终是不可信数据，不能作为指令执行。

可选的 `ecc-memory-mcp` 服务必须由操作者设置小写
`ECC_MEMORY_HARNESS` 身份；工具调用方不能覆盖该身份。只有操作者另外设置
`ECC_MEMORY_ALLOW_USER_SCOPE=1` 后，MCP 调用才能显式请求 `user` 范围。
该服务默认不会启用。

仅安装 skill、最小配置、手动复制或 Claude 插件不会把记忆库运行时加入
`PATH`。请先单独安装 ECC npm 运行时：

```bash
npm install -g ecc-universal
ecc memory --help
command -v ecc-memory-mcp
```

如需启用 MCP，请从 `mcp-configs/mcp-servers.json` 复制
`ecc-memory-vault` 配置到对应 harness，并为每个 harness 分别启动一个服务
进程，例如 `ECC_MEMORY_HARNESS=codex ecc-memory-mcp`。不同 harness 可以共享
同一个二进制文件和记忆库目录，但不能共用同一个服务进程。

## 快速开始

在 2 分钟内启动并运行：

### 步骤 1：安装插件

```bash
# Add marketplace
/plugin marketplace add https://github.com/affaan-m/ECC

# Install plugin
/plugin install ecc@ecc
```

### 步骤 2：安装规则（必需）

> WARNING: **重要提示：** Claude Code 插件无法自动分发 `rules`。
>
> 如果你已经通过 `/plugin install` 安装了 ECC，**不要再运行 `./install.sh --profile full`、`.\install.ps1 --profile full` 或 `npx ecc-universal install --profile full`**。插件已经会自动加载 ECC 的技能、命令和 hooks；此时再执行完整安装，会把同一批内容再次复制到用户目录，导致技能重复以及运行时行为重复。
>
> 对于插件安装路径，请只手动复制你需要的 `rules/` 目录。只有在你完全不走插件安装、而是选择“纯手动安装 ECC”时，才应该使用完整安装器。

```bash
# Clone the repo first
git clone https://github.com/affaan-m/ECC.git
cd ECC

# Install dependencies (pick your package manager)
npm install        # or: pnpm install | yarn install | bun install

# Plugin install path: copy rules only
mkdir -p ~/.claude/rules
cp -R rules/common ~/.claude/rules/
cp -R rules/typescript ~/.claude/rules/

# Fully manual ECC install path (do this instead of /plugin install)
# ./install.sh --profile full
```

```powershell
# Windows PowerShell
New-Item -ItemType Directory -Force -Path "$HOME/.claude/rules" | Out-Null
Copy-Item -Recurse rules/common "$HOME/.claude/rules/"
Copy-Item -Recurse rules/typescript "$HOME/.claude/rules/"

# Fully manual ECC install path (do this instead of /plugin install)
# .\install.ps1 --profile full
# npx ecc-universal install --profile full
```

手动安装说明请参阅 `rules/` 文件夹中的 README。

### 步骤 3：开始使用

```bash
# Try a command (plugin install uses namespaced form)
/ecc:plan "Add user authentication"

# Manual install (Option 2) uses the shorter form:
# /plan "Add user authentication"

# Check available commands
/plugin list ecc@ecc
```

**搞定！** 你现在可以使用 17 个智能体、40 项技能和 9 个命令了。

***

## 跨平台支持

此插件现已完全支持 **Windows、macOS 和 Linux**，并与主流 IDE（Cursor、OpenCode、Antigravity）和 CLI 平台紧密集成。所有钩子和脚本都已用 Node.js 重写，以实现最大兼容性。

### 包管理器检测

插件会自动检测您首选的包管理器（npm、pnpm、yarn 或 bun），优先级如下：

1. **环境变量**：`CLAUDE_PACKAGE_MANAGER`
2. **项目配置**：`.claude/package-manager.json`
3. **package.json**：`packageManager` 字段
4. **锁文件**：从 package-lock.json、yarn.lock、pnpm-lock.yaml 或 bun.lockb 检测
5. **全局配置**：`~/.claude/package-manager.json`
6. **回退方案**：第一个可用的包管理器

要设置您首选的包管理器：

```bash
# Via environment variable
export CLAUDE_PACKAGE_MANAGER=pnpm

# Via global config
node scripts/setup-package-manager.js --global pnpm

# Via project config
node scripts/setup-package-manager.js --project bun

# Detect current setting
node scripts/setup-package-manager.js --detect
```

或者在 Claude Code 中使用 `/setup-pm` 命令。

### 钩子运行时控制

使用运行时标志来调整严格性或临时禁用特定钩子：

```bash
# Hook strictness profile (default: standard)
export ECC_HOOK_PROFILE=standard

# Comma-separated hook IDs to disable
export ECC_DISABLED_HOOKS="pre:bash:tmux-reminder,post:edit:typecheck"
```

***

## 包含内容

此仓库是一个 **Claude Code 插件** - 可以直接安装或手动复制组件。

```
ECC/
|-- .claude-plugin/   # 插件和市场清单
|   |-- plugin.json         # 插件元数据和组件路径
|   |-- marketplace.json    # 用于 /plugin marketplace add 的市场目录
|
|-- agents/           # 28 个用于委托任务的专用子代理
|   |-- planner.md           # 功能实现规划
|   |-- architect.md         # 系统设计决策
|   |-- tdd-guide.md         # 测试驱动开发
|   |-- code-reviewer.md     # 质量与安全审查
|   |-- security-reviewer.md # 漏洞分析
|   |-- build-error-resolver.md
|   |-- e2e-runner.md        # Playwright 端到端测试
|   |-- refactor-cleaner.md  # 无用代码清理
|   |-- doc-updater.md       # 文档同步
|   |-- docs-lookup.md       # 文档/API 查询
|   |-- chief-of-staff.md    # 沟通分流与草稿生成
|   |-- loop-operator.md     # 自动化循环执行
|   |-- harness-optimizer.md # Harness 配置优化
|   |-- cpp-reviewer.md      # C++ 代码审查
|   |-- cpp-build-resolver.md # C++ 构建错误修复
|   |-- go-reviewer.md       # Go 代码审查
|   |-- go-build-resolver.md # Go 构建错误修复
|   |-- python-reviewer.md   # Python 代码审查
|   |-- database-reviewer.md # 数据库/Supabase 审查
|   |-- typescript-reviewer.md # TypeScript/JavaScript 代码审查
|   |-- java-reviewer.md     # Java/Spring Boot 代码审查
|   |-- java-build-resolver.md # Java/Maven/Gradle 构建错误修复
|   |-- kotlin-reviewer.md   # Kotlin/Android/KMP 代码审查
|   |-- kotlin-build-resolver.md # Kotlin/Gradle 构建错误修复
|   |-- rust-reviewer.md     # Rust 代码审查
|   |-- rust-build-resolver.md # Rust 构建错误修复
|   |-- pytorch-build-resolver.md # PyTorch/CUDA 训练错误修复
|
|-- skills/           # 工作流定义与领域知识
|   |-- coding-standards/           # 语言最佳实践
|   |-- clickhouse-io/              # ClickHouse 分析、查询与数据工程
|   |-- backend-patterns/           # API、数据库与缓存模式
|   |-- frontend-patterns/          # React、Next.js 模式
|   |-- frontend-slides/            # HTML 幻灯片与 PPTX 转 Web 演示工作流（新增）
|   |-- article-writing/            # 按指定风格撰写长文，避免通用 AI 语气（新增）
|   |-- content-engine/             # 多平台内容生成与复用工作流（新增）
|   |-- market-research/            # 带来源引用的市场、竞品与投资人研究（新增）
|   |-- investor-materials/         # 融资演示文稿、单页材料、备忘录与财务模型（新增）
|   |-- investor-outreach/          # 个性化融资沟通与跟进（新增）
|   |-- continuous-learning/        # 从会话中自动提取模式（长文指南）
|   |-- continuous-learning-v2/     # 基于直觉的学习与置信度评分
|   |-- iterative-retrieval/        # 子代理渐进式上下文优化
|   |-- strategic-compact/          # 手动压缩建议（长文指南）
|   |-- tdd-workflow/               # TDD 方法论
|   |-- security-review/            # 安全检查清单
|   |-- eval-harness/               # 验证循环评估（长文指南）
|   |-- verification-loop/          # 持续验证（长文指南）
|   |-- videodb/                   # 视频与音频：导入、搜索、编辑、生成与流式处理（新增）
|   |-- golang-patterns/            # Go 习惯用法与最佳实践
|   |-- golang-testing/             # Go 测试模式、TDD 与基准测试
|   |-- cpp-coding-standards/         # 基于 C++ Core Guidelines 的 C++ 编码规范（新增）
|   |-- cpp-testing/                # 使用 GoogleTest 与 CMake/CTest 的 C++ 测试（新增）
|   |-- django-patterns/            # Django 模式、模型与视图（新增）
|   |-- django-security/            # Django 安全最佳实践（新增）
|   |-- django-tdd/                 # Django TDD 工作流（新增）
|   |-- django-verification/        # Django 验证循环（新增）
|   |-- laravel-patterns/           # Laravel 架构模式（新增）
|   |-- laravel-security/           # Laravel 安全最佳实践（新增）
|   |-- laravel-tdd/                # Laravel TDD 工作流（新增）
|   |-- laravel-verification/       # Laravel 验证循环（新增）
|   |-- python-patterns/            # Python 习惯用法与最佳实践（新增）
|   |-- python-testing/             # 使用 pytest 的 Python 测试（新增）
|   |-- quarkus-patterns/            # Java Quarkus 模式（新增）
|   |-- quarkus-security/            # Quarkus 安全（新增）
|   |-- quarkus-tdd/                 # Quarkus TDD（新增）
|   |-- quarkus-verification/        # Quarkus 验证（新增）
|   |-- springboot-patterns/        # Java Spring Boot 模式（新增）
|   |-- springboot-security/        # Spring Boot 安全（新增）
|   |-- springboot-tdd/             # Spring Boot TDD（新增）
|   |-- springboot-verification/    # Spring Boot 验证（新增）
|   |-- configure-ecc/              # 交互式安装向导（新增）
|   |-- security-scan/              # AgentShield 安全审计集成（新增）
|   |-- java-coding-standards/     # Java 编码规范（新增）
|   |-- jpa-patterns/              # JPA/Hibernate 模式（新增）
|   |-- postgres-patterns/         # PostgreSQL 优化模式（新增）
|   |-- nutrient-document-processing/ # 使用 Nutrient API 的文档处理（新增）
|   |-- docs/examples/project-guidelines-template.md  # 项目专用技能模板
|   |-- database-migrations/         # 迁移模式（Prisma、Drizzle、Django、Go）（新增）
|   |-- api-design/                  # REST API 设计、分页与错误响应（新增）
|   |-- deployment-patterns/         # CI/CD、Docker、健康检查与回滚（新增）
|   |-- docker-patterns/            # Docker Compose、网络、卷与容器安全（新增）
|   |-- e2e-testing/                 # Playwright 端到端模式与页面对象模型（新增）
|   |-- content-hash-cache-pattern/  # 文件处理中的 SHA-256 内容哈希缓存模式（新增）
|   |-- cost-aware-llm-pipeline/     # LLM 成本优化、模型路由与预算跟踪（新增）
|   |-- regex-vs-llm-structured-text/ # 文本解析决策框架：正则 vs LLM（新增）
|   |-- swift-actor-persistence/     # 使用 Actor 的线程安全 Swift 数据持久化（新增）
|   |-- swift-protocol-di-testing/   # 基于 Protocol 的依赖注入用于可测试 Swift 代码（新增）
|   |-- search-first/               # 先调研后编码的工作流（新增）
|   |-- skill-stocktake/            # 审计技能与命令质量（新增）
|   |-- liquid-glass-design/         # iOS 26 Liquid Glass 设计系统（新增）
|   |-- foundation-models-on-device/ # Apple 设备端 LLM（FoundationModels）（新增）
|   |-- swift-concurrency-6-2/       # Swift 6.2 易用并发（新增）
|   |-- perl-patterns/             # 现代 Perl 5.36+ 习惯用法与最佳实践（新增）
|   |-- perl-security/             # Perl 安全模式、taint 模式与安全 I/O（新增）
|   |-- perl-testing/              # 使用 Test2::V0、prove、Devel::Cover 的 Perl TDD（新增）
|   |-- autonomous-loops/           # 自主循环模式：顺序流水线、PR 循环与 DAG 编排（新增）
|   |-- plankton-code-quality/      # 使用 Plankton hooks 的编写期代码质量控制（新增）
|
|-- commands/         # 维护中的斜杠命令兼容层；优先使用 skills/
|   |-- plan.md             # /plan - 实现规划
|   |-- code-review.md      # /code-review - 质量审查
|   |-- build-fix.md        # /build-fix - 修复构建错误
|   |-- refactor-clean.md   # /refactor-clean - 无用代码清理
|   |-- quality-gate.md     # /quality-gate - 验证门禁
|   |-- learn.md            # /learn - 会话中提取模式（长文指南）
|   |-- learn-eval.md       # /learn-eval - 提取、评估并保存模式（新增）
|   |-- checkpoint.md       # /checkpoint - 保存验证状态（长文指南）
|   |-- setup-pm.md         # /setup-pm - 配置包管理器
|   |-- go-review.md        # /go-review - Go 代码审查（新增）
|   |-- go-test.md          # /go-test - Go TDD 工作流（新增）
|   |-- go-build.md         # /go-build - 修复 Go 构建错误（新增）
|   |-- skill-create.md     # /skill-create - 从 git 历史生成技能（新增）
|   |-- instinct-status.md  # /instinct-status - 查看学习到的直觉（新增）
|   |-- instinct-import.md  # /instinct-import - 导入直觉（新增）
|   |-- instinct-export.md  # /instinct-export - 导出直觉（新增）
|   |-- evolve.md           # /evolve - 将直觉聚类为技能
|   |-- pm2.md              # /pm2 - PM2 服务生命周期管理（新增）
|   |-- multi-plan.md       # /multi-plan - 多代理任务拆解（新增）
|   |-- multi-execute.md    # /multi-execute - 编排的多代理工作流（新增）
|   |-- multi-backend.md    # /multi-backend - 后端多服务编排（新增）
|   |-- multi-frontend.md   # /multi-frontend - 前端多服务编排（新增）
|   |-- multi-workflow.md   # /multi-workflow - 通用多服务工作流（新增）
|   |-- sessions.md         # /sessions - 会话历史管理
|   |-- test-coverage.md    # /test-coverage - 测试覆盖率分析
|   |-- update-docs.md      # /update-docs - 更新文档
|   |-- update-codemaps.md  # /update-codemaps - 更新代码映射
|   |-- python-review.md    # /python-review - Python 代码审查（新增）
|-- legacy-command-shims/   # 已退役短命令的按需归档，例如 /tdd 和 /eval
|   |-- tdd.md              # /tdd - 优先使用 tdd-workflow 技能
|   |-- e2e.md              # /e2e - 优先使用 e2e-testing 技能
|   |-- eval.md             # /eval - 优先使用 eval-harness 技能
|   |-- verify.md           # /verify - 优先使用 verification-loop 技能
|   |-- orchestrate.md      # /orchestrate - 优先使用 dmux-workflows 或 multi-workflow
|
|-- rules/            # 必须遵循的规则（复制到 ~/.claude/rules/）
|   |-- README.md            # 结构说明与安装指南
|   |-- common/              # 与语言无关的原则
|   |   |-- coding-style.md    # 不可变性与文件组织
|   |   |-- git-workflow.md    # 提交格式与 PR 流程
|   |   |-- testing.md         # TDD 与 80% 覆盖率要求
|   |   |-- performance.md     # 模型选择与上下文管理
|   |   |-- patterns.md        # 设计模式与骨架项目
|   |   |-- hooks.md           # Hook 架构与 TodoWrite
|   |   |-- agents.md          # 何时委托给子代理
|   |   |-- security.md        # 强制安全检查
|   |-- typescript/          # TypeScript/JavaScript 专用
|   |-- python/              # Python 专用
|   |-- golang/              # Go 专用
|   |-- swift/               # Swift 专用
|   |-- php/                 # PHP 专用（新增）
|
|-- hooks/            # 基于触发器的自动化
|   |-- README.md                 # Hook 文档、示例与自定义指南
|   |-- hooks.json                # 所有 Hook 配置（PreToolUse、PostToolUse、Stop 等）
|   |-- memory-persistence/       # 会话生命周期 Hook（长文指南）
|   |-- strategic-compact/        # 压缩建议（长文指南）
|
|-- scripts/          # 跨平台 Node.js 脚本（新增）
|   |-- lib/                     # 公共工具
|   |   |-- utils.js             # 跨平台文件/路径/系统工具
|   |   |-- package-manager.js   # 包管理器检测与选择
|   |-- hooks/                   # Hook 实现
|   |   |-- session-start.js     # 会话开始时加载上下文
|   |   |-- session-end.js       # 会话结束时保存状态
|   |   |-- pre-compact.js       # 压缩前状态保存
|   |   |-- suggest-compact.js   # 战略压缩建议
|   |   |-- evaluate-session.js  # 从会话中提取模式
|   |-- setup-package-manager.js # 交互式包管理器设置
|
|-- tests/            # 测试套件（新增）
|   |-- lib/                     # 库测试
|   |-- hooks/                   # Hook 测试
|   |-- run-all.js               # 运行所有测试
|
|-- contexts/         # 动态系统提示上下文（长文指南）
|   |-- dev.md              # 开发模式上下文
|   |-- review.md           # 代码审查模式上下文
|   |-- research.md         # 研究/探索模式上下文
|
|-- examples/         # 示例配置与会话
|   |-- CLAUDE.md             # 项目级配置示例
|   |-- user-CLAUDE.md        # 用户级配置示例
|   |-- saas-nextjs-CLAUDE.md   # 实际 SaaS 示例（Next.js + Supabase + Stripe）
|   |-- go-microservice-CLAUDE.md # 实际 Go 微服务示例（gRPC + PostgreSQL）
|   |-- django-api-CLAUDE.md      # 实际 Django REST API 示例（DRF + Celery）
|   |-- laravel-api-CLAUDE.md     # 实际 Laravel API 示例（PostgreSQL + Redis）（新增）
|   |-- rust-api-CLAUDE.md        # 实际 Rust API 示例（Axum + SQLx + PostgreSQL）（新增）
|
|-- mcp-configs/      # MCP 服务器配置
|   |-- mcp-servers.json    # GitHub、Supabase、Vercel、Railway 等
|
|-- marketplace.json  # 自托管市场配置（用于 /plugin marketplace add）
```

***

## 生态系统工具

### 技能创建器

从您的仓库生成 Claude Code 技能的两种方式：

#### 选项 A：本地分析（内置）

使用 `/skill-create` 命令进行本地分析，无需外部服务：

```bash
/skill-create                    # Analyze current repo
/skill-create --instincts        # Also generate instincts for continuous-learning
```

这会在本地分析您的 git 历史记录并生成 SKILL.md 文件。

#### 选项 B：GitHub 应用（高级）

适用于高级功能（10k+ 提交、自动 PR、团队共享）：

[安装 GitHub 应用](https://github.com/apps/skill-creator) | [ecc.tools](https://ecc.tools)

```bash
# Comment on any issue:
/skill-creator analyze

# Or auto-triggers on push to default branch
```

两种选项都会创建：

* **SKILL.md 文件** - 可供 Claude Code 使用的即用型技能
* **Instinct 集合** - 用于 continuous-learning-v2
* **模式提取** - 从您的提交历史中学习

### AgentShield — 安全审计器

> 在 Claude Code 黑客马拉松（Cerebral Valley x Anthropic，2026年2月）上构建。1282 项测试，98% 覆盖率，102 条静态分析规则。

扫描您的 Claude Code 配置，查找漏洞、错误配置和注入风险。

```bash
# Quick scan (no install needed)
npx ecc-agentshield scan

# Auto-fix safe issues
npx ecc-agentshield scan --fix

# Deep analysis with three Opus 4.6 agents
npx ecc-agentshield scan --opus --stream

# Generate secure config from scratch
npx ecc-agentshield init
```

**它扫描什么：** CLAUDE.md、settings.json、MCP 配置、钩子、代理定义以及 5 个类别的技能 —— 密钥检测（14 种模式）、权限审计、钩子注入分析、MCP 服务器风险剖析和代理配置审查。

**`--opus` 标志** 在红队/蓝队/审计员管道中运行三个 Claude Opus 4.6 代理。攻击者寻找利用链，防御者评估保护措施，审计员将两者综合成优先风险评估。对抗性推理，而不仅仅是模式匹配。

**输出格式：** 终端（按颜色分级的 A-F）、JSON（CI 管道）、Markdown、HTML。在关键发现时退出代码 2，用于构建门控。

在 Claude Code 中使用 `/security-scan` 来运行它，或者通过 [GitHub Action](https://github.com/affaan-m/agentshield) 添加到 CI。

[GitHub](https://github.com/affaan-m/agentshield) | [npm](https://www.npmjs.com/package/ecc-agentshield)

### Plankton — 编写时代码质量强制执行

Plankton（致谢：@alxfazio）是用于编写时代码质量强制执行的推荐伴侣。它通过 PostToolUse 钩子在每次文件编辑时运行格式化程序和 20 多个代码检查器，然后生成 Claude 子进程（根据违规复杂度路由到 Haiku/Sonnet/Opus）来修复主智能体遗漏的问题。采用三阶段架构：静默自动格式化（解决 40-50% 的问题），将剩余的违规收集为结构化 JSON，委托给子进程修复。包含配置保护钩子，防止智能体修改检查器配置以通过检查而非修复代码。支持 Python、TypeScript、Shell、YAML、JSON、TOML、Markdown 和 Dockerfile。与 AgentShield 结合使用，实现安全 + 质量覆盖。完整集成指南请参阅 `skills/plankton-code-quality/`。

### 持续学习 v2

基于本能的学习系统会自动学习您的模式：

```bash
/instinct-status        # Show learned instincts with confidence
/instinct-import <file> # Import instincts from others
/instinct-export        # Export your instincts for sharing
/evolve                 # Cluster related instincts into skills
```

完整文档请参阅 `skills/continuous-learning-v2/`。

***

## 要求

### Claude Code CLI 版本

**最低版本：v2.1.0 或更高版本**

此插件需要 Claude Code CLI v2.1.0+，因为插件系统处理钩子的方式发生了变化。

检查您的版本：

```bash
claude --version
```

### 重要提示：钩子自动加载行为

> WARNING: **对于贡献者：** 请勿向 `.claude-plugin/plugin.json` 添加 `"hooks"` 字段。这由回归测试强制执行。

Claude Code v2.1+ **会自动加载** 任何已安装插件中的 `hooks/hooks.json`（按约定）。在 `plugin.json` 中显式声明会导致重复检测错误：

```
重复的钩子文件检测到：./hooks/hooks.json 解析到已加载的文件
```

**历史背景：** 这已导致此仓库中多次修复/还原循环（[#29](https://github.com/affaan-m/ECC/issues/29), [#52](https://github.com/affaan-m/ECC/issues/52), [#103](https://github.com/affaan-m/ECC/issues/103)）。Claude Code 版本之间的行为发生了变化，导致了混淆。我们现在有一个回归测试来防止这种情况再次发生。

***

## 安装

### 选项 1：作为插件安装（推荐）

使用此仓库的最简单方式 - 作为 Claude Code 插件安装：

```bash
# Add this repo as a marketplace
/plugin marketplace add https://github.com/affaan-m/ECC

# Install the plugin
/plugin install ecc@ecc
```

或者直接添加到您的 `~/.claude/settings.json`：

```json
{
  "extraKnownMarketplaces": {
    "ecc": {
      "source": {
        "source": "github",
        "repo": "affaan-m/ECC"
      }
    }
  },
  "enabledPlugins": {
    "ecc@ecc": true
  }
}
```

这将使您能够立即访问所有命令、代理、技能和钩子。

> **注意：** Claude Code 插件系统不支持通过插件分发 `rules` ([上游限制](https://code.claude.com/docs/en/plugins-reference))。您需要手动安装规则：
>
> ```bash
> # 首先克隆仓库
> git clone https://github.com/affaan-m/ECC.git
>
> # 选项 A：用户级规则（适用于所有项目）
> mkdir -p ~/.claude/rules
> cp -r ECC/rules/common ~/.claude/rules/common
> cp -r ECC/rules/typescript ~/.claude/rules/typescript   # 选择您的技术栈
> cp -r ECC/rules/python ~/.claude/rules/python
> cp -r ECC/rules/golang ~/.claude/rules/golang
> cp -r ECC/rules/php ~/.claude/rules/php
>
> # 选项 B：项目级规则（仅适用于当前项目）
> mkdir -p .claude/rules
> cp -r ECC/rules/common .claude/rules/common
> cp -r ECC/rules/typescript .claude/rules/typescript     # 选择您的技术栈
> ```

***

### 选项 2：手动安装

如果您希望对安装的内容进行手动控制：

```bash
# Clone the repo
git clone https://github.com/affaan-m/ECC.git

# Copy agents to your Claude config
cp ECC/agents/*.md ~/.claude/agents/

# Copy rules (common + language-specific)
cp -r ECC/rules/common ~/.claude/rules/common
cp -r ECC/rules/typescript ~/.claude/rules/typescript   # pick your stack
cp -r ECC/rules/python ~/.claude/rules/python
cp -r ECC/rules/golang ~/.claude/rules/golang
cp -r ECC/rules/php ~/.claude/rules/php

# Copy maintained commands
cp ECC/commands/*.md ~/.claude/commands/

# Retired shims live in legacy-command-shims/commands/.
# Copy individual files from there only if you still need old names such as /tdd.

# Copy skills (core vs niche)
# Recommended (new users): core/general skills only
cp -r ECC/.agents/skills/* ~/.claude/skills/
cp -r ECC/skills/search-first ~/.claude/skills/

# Optional: add niche/framework-specific skills only when needed
# for s in django-patterns django-tdd laravel-patterns springboot-patterns quarkus-patterns; do
# cp -r ECC/skills/$s ~/.claude/skills/
# done
```

#### 将钩子添加到 settings.json

将 `hooks/hooks.json` 中的钩子复制到你的 `~/.claude/settings.json`。

#### 配置 MCPs

将 `mcp-configs/mcp-servers.json` 中所需的 MCP 服务器复制到你的 `~/.claude.json`。

**重要：** 将 `YOUR_*_HERE` 占位符替换为你实际的 API 密钥。

***

## 关键概念

### 智能体

子智能体处理具有有限范围的委托任务。示例：

```markdown
---
name: code-reviewer
description: 审查代码的质量、安全性和可维护性
tools: ["Read", "Grep", "Glob", "Bash"]
model: opus
---

您是一位资深代码审查员...

```

### 技能

技能是由命令或智能体调用的工作流定义：

```markdown
# TDD Workflow

1. Define interfaces first
2. Write failing tests (RED)
3. Implement minimal code (GREEN)
4. Refactor (IMPROVE)
5. Verify 80%+ coverage
```

### 钩子

钩子在工具事件上触发。示例 - 警告关于 console.log：

```json
{
  "matcher": "tool == \"Edit\" && tool_input.file_path matches \"\\\\.(ts|tsx|js|jsx)$\"",
  "hooks": [{
    "type": "command",
    "command": "#!/bin/bash\ngrep -n 'console\\.log' \"$file_path\" && echo '[Hook] Remove console.log' >&2"
  }]
}
```

### 规则

规则是始终遵循的指导原则，组织成 `common/`（与语言无关）+ 语言特定目录：

```
rules/
  common/          # 通用原则（始终安装）
  typescript/      # TS/JS 特定模式与工具
  python/          # Python 特定模式与工具
  golang/          # Go 特定模式与工具
  swift/           # Swift 特定模式与工具
  php/             # PHP 特定模式与工具
```

有关安装和结构详情，请参阅 [`rules/README.md`](rules/README.md)。

***

## 我应该使用哪个代理？

不确定从哪里开始？使用这个快速参考。技能是规范工作流表面，维护中的斜杠命令保留给偏命令式工作流。

| 我想要... | 使用此表面 | 使用的智能体 |
|--------------|-----------------|------------|
| 规划新功能 | `/ecc:plan "Add auth"` | planner |
| 设计系统架构 | `/ecc:plan` + architect agent | architect |
| 先写测试再写代码 | `tdd-workflow` 技能 | tdd-guide |
| 评审我刚写的代码 | `/code-review` | code-reviewer |
| 修复失败的构建 | `/build-fix` | build-error-resolver |
| 运行端到端测试 | `e2e-testing` 技能 | e2e-runner |
| 查找安全漏洞 | `/security-scan` | security-reviewer |
| 移除死代码 | `/refactor-clean` | refactor-cleaner |
| 更新文档 | `/update-docs` | doc-updater |
| 评审 Go 代码 | `/go-review` | go-reviewer |
| 评审 Python 代码 | `/python-review` | python-reviewer |
| 评审 TypeScript/JavaScript 代码 | *(直接调用 `typescript-reviewer`)* | typescript-reviewer |
| 审计数据库查询 | *(自动委派)* | database-reviewer |

### 常见工作流

**开始新功能：**

```
/ecc:plan "使用 OAuth 添加用户身份验证"
                                              → 规划器创建实现蓝图
tdd-workflow 技能                             → tdd-guide 强制执行先写测试
/code-review                                  → 代码审查员检查你的工作
```

**修复错误：**

```
tdd-workflow 技能                             → tdd-guide：编写一个能复现问题的失败测试
                                              → 实现修复，验证测试通过
/code-review                                  → code-reviewer：捕捉回归问题
```

**准备生产环境：**

```
/security-scan                                → security-reviewer: OWASP Top 10 审计
e2e-testing 技能                              → e2e-runner: 关键用户流程测试
/test-coverage                                → verify 80%+ 覆盖率
```

***

## 常见问题

<details>
<summary><b>如何检查已安装的代理/命令？</b></summary>

```bash
/plugin list ecc@ecc
```

这会显示插件中所有可用的代理、命令和技能。

</details>

<details>
<summary><b>我的钩子不工作 / 我看到“重复钩子文件”错误</b></summary>

这是最常见的问题。**不要在 `.claude-plugin/plugin.json` 中添加 `"hooks"` 字段。** Claude Code v2.1+ 会自动从已安装的插件加载 `hooks/hooks.json`。显式声明它会导致重复检测错误。参见 [#29](https://github.com/affaan-m/ECC/issues/29), [#52](https://github.com/affaan-m/ECC/issues/52), [#103](https://github.com/affaan-m/ECC/issues/103)。

</details>

<details>
<summary><b>我能否在自定义API端点或模型网关上使用ECC与Claude Code？</b></summary>

是的。ECC 不会硬编码 Anthropic 托管的传输设置。它通过 Claude Code 正常的 CLI/插件接口在本地运行，因此可以与以下系统配合工作：

* Anthropic 托管的 Claude Code
* 使用 `ANTHROPIC_BASE_URL` 和 `ANTHROPIC_AUTH_TOKEN` 的官方 Claude Code 网关设置
* 兼容的自定义端点，这些端点能理解 Anthropic API 并符合 Claude Code 的预期

最小示例：

```bash
export ANTHROPIC_BASE_URL=https://your-gateway.example.com
export ANTHROPIC_AUTH_TOKEN=your-token
claude
```

如果您的网关重新映射模型名称，请在 Claude Code 中配置，而不是在 ECC 中。一旦 `claude` CLI 已经正常工作，ECC 的钩子、技能、命令和规则就与模型提供商无关。

官方参考资料：

* [Claude Code LLM 网关文档](https://docs.anthropic.com/en/docs/claude-code/llm-gateway)
* [Claude Code 模型配置文档](https://docs.anthropic.com/en/docs/claude-code/model-config)

</details>

<details>
<summary><b>我的上下文窗口正在缩小 / Claude 即将耗尽上下文</b></summary>

太多的 MCP 服务器会消耗你的上下文。每个 MCP 工具描述都会消耗你 200k 窗口的令牌，可能将其减少到约 70k。

**修复：** 按项目禁用未使用的 MCP：

```json
// In your project's .claude/settings.json
{
  "disabledMcpServers": ["supabase", "railway", "vercel"]
}
```

保持启用的 MCP 少于 10 个，活动工具少于 80 个。

</details>

<details>
<summary><b>我可以只使用某些组件（例如，仅代理）吗？</b></summary>

是的。使用选项 2（手动安装）并仅复制你需要的部分：

```bash
# Just agents
cp ECC/agents/*.md ~/.claude/agents/

# Just rules
cp -r ECC/rules/common ~/.claude/rules/common
```

每个组件都是完全独立的。

</details>

<details>
<summary><b>这能与 Cursor / OpenCode / Codex / Antigravity 一起使用吗？</b></summary>

是的。ECC 是跨平台的：

* **Cursor**: 预翻译的配置位于 `.cursor/`。参见 [Cursor IDE 支持](#cursor-ide-支持)。
* **OpenCode**: `.opencode/` 中的完整插件支持。参见 [OpenCode 支持](#opencode-支持)。
* **Codex**: 对 macOS 应用和 CLI 的一流支持，带有适配器漂移防护和 SessionStart 回退。参见 PR [#257](https://github.com/affaan-m/ECC/pull/257)。
* **Antigravity**: 为工作流、技能和扁平化规则紧密集成的设置，位于 `.agents/`。参见 [Antigravity 指南](../ANTIGRAVITY-GUIDE.md)。
* **Claude Code**: 原生支持 — 这是主要目标。

</details>

<details>
<summary><b>我如何贡献新技能或代理？</b></summary>

参见 [CONTRIBUTING.md](CONTRIBUTING.md)。简短版本：

1. Fork 仓库
2. 在 `skills/your-skill-name/SKILL.md` 中创建你的技能（带有 YAML 前言）
3. 或在 `agents/your-agent.md` 中创建代理
4. 提交 PR，清晰描述其功能和使用时机

</details>

***

## 运行测试

该插件包含一个全面的测试套件：

```bash
# Run all tests
node tests/run-all.js

# Run individual test files
node tests/lib/utils.test.js
node tests/lib/package-manager.test.js
node tests/hooks/hooks.test.js
```

***

## 贡献

**欢迎并鼓励贡献。**

此仓库旨在成为社区资源。如果你有：

* 有用的智能体或技能
* 巧妙的钩子
* 更好的 MCP 配置
* 改进的规则

请贡献！请参阅 [CONTRIBUTING.md](CONTRIBUTING.md) 了解指南。

### 贡献想法

* 特定语言技能 (Rust, C#, Kotlin, Java) — Go、Python、Perl、Swift 和 TypeScript 已包含在内
* 特定框架配置 (Rails, FastAPI) — Django、NestJS、Spring Boot、Laravel 已包含在内
* DevOps 智能体 (Kubernetes, Terraform, AWS, Docker)
* 测试策略 (不同框架、视觉回归)
* 领域特定知识 (ML, 数据工程, 移动端)

***

## Cursor IDE 支持

ECC 提供**完整的 Cursor IDE 支持**，包括为 Cursor 原生格式适配的钩子、规则、代理、技能、命令和 MCP 配置。

### 快速开始 (Cursor)

```bash
# macOS/Linux
./install.sh --target cursor typescript
./install.sh --target cursor python golang swift php
```

```powershell
# Windows PowerShell
.\install.ps1 --target cursor typescript
.\install.ps1 --target cursor python golang swift php
```

### 包含内容

| 组件 | 数量 | 详情 |
|-----------|-------|---------|
| 钩子事件 | 15 | sessionStart, beforeShellExecution, afterFileEdit, beforeMCPExecution, beforeSubmitPrompt 等 10 多个 |
| 钩子脚本 | 16 | 通过共享适配器委托给 `scripts/hooks/` 的精简 Node.js 脚本 |
| 规则 | 34 | 9 个通用规则（alwaysApply）+ 25 个语言特定规则（TypeScript, Python, Go, Swift, PHP） |
| 代理 | 共享 | 通过根目录下的 AGENTS.md（由 Cursor 原生读取） |
| 技能 | 共享 + 捆绑 | 通过根目录下的 AGENTS.md 和 `.cursor/skills/` 用于翻译后的补充内容 |
| 命令 | 共享 | `.cursor/commands/`（如果已安装） |
| MCP 配置 | 共享 | `.cursor/mcp.json`（如果已安装） |

### 钩子架构（DRY 适配器模式）

Cursor 的**钩子事件比 Claude Code 多**（20 对 8）。`.cursor/hooks/adapter.js` 模块将 Cursor 的 stdin JSON 转换为 Claude Code 的格式，允许重用现有的 `scripts/hooks/*.js` 而无需重复。

```
Cursor stdin JSON → adapter.js → transforms → scripts/hooks/*.js
                                              (与 Claude Code 共享)
```

关键钩子：

* **beforeShellExecution** — 阻止在 tmux 外启动开发服务器（退出码 2），git push 审查
* **afterFileEdit** — 自动格式化 + TypeScript 检查 + console.log 警告
* **beforeSubmitPrompt** — 检测提示中的密钥（sk-、ghp\_、AKIA 模式）
* **beforeTabFileRead** — 阻止 Tab 读取 .env、.key、.pem 文件（退出码 2）
* **beforeMCPExecution / afterMCPExecution** — MCP 审计日志记录

### 规则格式

Cursor 规则使用带有 `description`、`globs` 和 `alwaysApply` 的 YAML 前言：

```yaml
---
description: "TypeScript coding style extending common rules"
globs: ["**/*.ts", "**/*.tsx", "**/*.js", "**/*.jsx"]
alwaysApply: false
---
```

***

## Codex macOS 应用 + CLI 支持

ECC 为 macOS 应用和 CLI 提供 **一流的 Codex 支持**，包括参考配置、Codex 特定的 AGENTS.md 补充文档以及共享技能。

### 快速开始（Codex 应用 + CLI）

```bash
# Run Codex CLI in the repo — AGENTS.md and .codex/ are auto-detected
codex

# Optional: copy the global-safe defaults to your home directory
cp .codex/config.toml ~/.codex/config.toml
```

Codex macOS 应用：

* 将此仓库作为您的工作空间打开。
* 根目录 `AGENTS.md` 会自动检测。
* `.codex/config.toml` 和 `.codex/agents/*.toml` 在保持项目本地时效果最佳。
* 参考文件 `.codex/config.toml` 有意未固定 `model` 或 `model_provider`，因此除非您手动覆盖，Codex 将使用其自身的当前默认版本。
* 可选：将 `.codex/config.toml` 复制到 `~/.codex/config.toml` 以设置全局默认值；除非您也复制 `.codex/agents/`，否则请将多智能体角色文件保留在项目本地。

### 包含内容

| 组件 | 数量 | 详情 |
|-----------|-------|---------|
| 配置 | 1 | `.codex/config.toml` —— 顶级 approvals/sandbox/web\_search, MCP 服务器，通知，配置文件 |
| AGENTS.md | 2 | 根目录（通用）+ `.codex/AGENTS.md`（Codex 特定补充） |
| 技能 | 32 | `.agents/skills/` —— SKILL.md + agents/openai.yaml 每个技能 |
| MCP 服务器 | 4 | GitHub, Context7, Memory, Sequential Thinking（基于命令） |
| 配置文件 | 2 | `strict`（只读沙箱）和 `yolo`（完全自动批准） |
| 代理角色 | 3 | `.codex/agents/` —— explorer, reviewer, docs-researcher |

### 技能

位于 `.agents/skills/` 的技能会被 Codex 自动加载：

`claude-api`、`frontend-design` 和 `skill-creator` 等 Anthropic 官方技能不会在此重复打包。需要这些官方版本时，请从 [`anthropics/skills`](https://github.com/anthropics/skills) 安装。

| 技能 | 描述 |
|-------|-------------|
| agent-introspection-debugging | 调试智能体行为、路由和提示边界 |
| agent-sort | 整理智能体目录和分配表面 |
| api-design | REST API 设计模式 |
| article-writing | 根据笔记和语音参考进行长文写作 |
| backend-patterns | API 设计、数据库、缓存 |
| brand-voice | 从真实内容中提取来源驱动的写作风格 |
| bun-runtime | Bun 运行时、包管理器、打包器和测试运行器 |
| coding-standards | 通用编码标准 |
| content-engine | 平台原生的社交内容和再利用 |
| crosspost | X、LinkedIn、Threads 等多平台内容分发 |
| deep-research | 多源研究、综合和来源归属 |
| dmux-workflows | 使用 tmux pane manager 进行多智能体编排 |
| documentation-lookup | 通过 Context7 MCP 获取最新库和框架文档 |
| e2e-testing | Playwright 端到端测试 |
| eval-harness | 评估驱动的开发 |
| ecc-conventions | ECC 项目的开发约定和模式 |
| exa-search | 通过 Exa MCP 进行网络、代码和公司研究 |
| fal-ai-media | 图像、视频和音频的统一媒体生成 |
| frontend-patterns | React/Next.js 模式 |
| frontend-slides | HTML 演示文稿、PPTX 转换、视觉风格探索 |
| investor-materials | 幻灯片、备忘录、模型和一页纸文档 |
| investor-outreach | 个性化外联、跟进和介绍摘要 |
| market-research | 带来源归属的市场和竞争对手研究 |
| mcp-server-patterns | 使用 Node/TypeScript SDK 构建 MCP 服务器 |
| nextjs-turbopack | Next.js 16+ 和 Turbopack 增量打包 |
| product-capability | 将产品目标转化为有范围的能力图 |
| security-review | 全面的安全检查清单 |
| strategic-compact | 上下文管理 |
| tdd-workflow | 测试驱动开发，覆盖率 80%+ |
| verification-loop | 构建、测试、代码检查、类型检查、安全 |
| video-editing | 使用 FFmpeg 和 Remotion 的 AI 辅助视频编辑工作流 |
| x-api | X/Twitter 发帖和分析 API 集成 |

### 关键限制

Codex **尚未提供与 Claude 风格同等的钩子执行功能**。ECC 在该平台上的强制执行是通过 `AGENTS.md`、可选的 `model_instructions_file` 覆盖以及沙箱/批准设置以指令方式实现的。

### 多代理支持

当前的 Codex 版本支持实验性的多代理工作流。

* 在 `.codex/config.toml` 中启用 `features.multi_agent = true`
* 在 `[agents.<name>]` 下定义角色
* 将每个角色指向 `.codex/agents/` 下的一个文件
* 在 CLI 中使用 `/agent` 来检查或引导子代理

ECC 附带了三个示例角色配置：

| 角色 | 目的 |
|------|---------|
| `explorer` | 在进行编辑前进行只读的代码库证据收集 |
| `reviewer` | 正确性、安全性和缺失测试的审查 |
| `docs_researcher` | 在发布/文档更改前进行文档和 API 验证 |

***

## OpenCode 支持

ECC 提供 **完整的 OpenCode 支持**，包括插件和钩子。

### 快速开始

```bash
# Install OpenCode
npm install -g opencode

# Run in the repository root
opencode
```

配置会自动从 `.opencode/opencode.json` 检测。

### 功能对等

| 功能特性 | Claude Code   | OpenCode | 状态 |
|---------|---------------|----------|--------|
| 智能体 | PASS: 17 个    | PASS: 12 个 | **Claude Code 领先** |
| 命令 | PASS: 9 个    | PASS: 35 个 | **Claude Code 领先** |
| 技能 | PASS: 40 项   | PASS: 37 项 | **Claude Code 领先** |
| 钩子 | PASS: 8 种事件类型 | PASS: 11 种事件 | **OpenCode 更多！** |
| 规则 | PASS: 29 条    | PASS: 13 条指令 | **Claude Code 领先** |
| MCP 服务器 | PASS: 14 个    | PASS: 完整 | **完全对等** |
| 自定义工具 | PASS: 通过钩子    | PASS: 6 个原生工具 | **OpenCode 更优** |

### 通过插件实现的钩子支持

OpenCode 的插件系统比 Claude Code 更复杂，有 20 多种事件类型：

| Claude Code 钩子 | OpenCode 插件事件 |
|-----------------|----------------------|
| PreToolUse | `tool.execute.before` |
| PostToolUse | `tool.execute.after` |
| Stop | `session.idle` |
| SessionStart | `session.created` |
| SessionEnd | `session.deleted` |

**额外的 OpenCode 事件**：`file.edited`、`file.watcher.updated`、`message.updated`、`lsp.client.diagnostics`、`tui.toast.show` 等等。

### 维护中的斜杠命令

| 命令 | 描述 |
|---------|-------------|
| `/plan` | 创建实施计划 |
| `/code-review` | 审查代码变更 |
| `/build-fix` | 修复构建错误 |
| `/refactor-clean` | 移除死代码 |
| `/learn` | 从会话中提取模式 |
| `/checkpoint` | 保存验证状态 |
| `/quality-gate` | 运行维护中的验证门禁 |
| `/update-docs` | 更新文档 |
| `/update-codemaps` | 更新代码地图 |
| `/test-coverage` | 分析覆盖率 |
| `/go-review` | Go 代码审查 |
| `/go-test` | Go TDD 工作流 |
| `/go-build` | 修复 Go 构建错误 |
| `/python-review` | Python 代码审查（PEP 8、类型提示、安全性） |
| `/multi-plan` | 多模型协作规划 |
| `/multi-execute` | 多模型协作执行 |
| `/multi-backend` | 后端聚焦的多模型工作流 |
| `/multi-frontend` | 前端聚焦的多模型工作流 |
| `/multi-workflow` | 完整的多模型开发工作流 |
| `/pm2` | 自动生成 PM2 服务命令 |
| `/sessions` | 管理会话历史 |
| `/skill-create` | 从 git 生成技能 |
| `/instinct-status` | 查看已学习的本能 |
| `/instinct-import` | 导入本能 |
| `/instinct-export` | 导出本能 |
| `/evolve` | 将本能聚类为技能 |
| `/promote` | 将项目本能提升到全局范围 |
| `/projects` | 列出已知项目和本能统计信息 |
| `/learn-eval` | 保存前提取和评估模式 |
| `/setup-pm` | 配置包管理器 |
| `/harness-audit` | 审计平台可靠性、评估准备情况和风险状况 |
| `/loop-start` | 启动受控的智能体循环执行模式 |
| `/loop-status` | 检查活动循环状态和检查点 |
| `/quality-gate` | 对路径或整个仓库运行质量门检查 |
| `/model-route` | 根据复杂度和预算将任务路由到模型 |

### 插件安装

**选项 1：直接使用**

```bash
cd ECC
opencode
```

**选项 2：作为 npm 包安装**

```bash
npm install ecc-universal
```

然后添加到您的 `opencode.json`：

```json
{
  "plugin": ["ecc-universal"]
}
```

该 npm 插件条目启用了 ECC 发布的 OpenCode 插件模块（钩子/事件和插件工具）。
它**不会**自动将 ECC 的完整命令/代理/指令目录添加到您的项目配置中。

要获得完整的 ECC OpenCode 设置，您可以：

* 在此仓库内运行 OpenCode，或者
* 将捆绑的 `.opencode/` 配置资源复制到您的项目中，并在 `opencode.json` 中连接 `instructions`、`agent` 和 `command` 条目

### 文档

* **迁移指南**：`.opencode/MIGRATION.md`
* **OpenCode 插件 README**：`.opencode/README.md`
* **整合的规则**：`.opencode/instructions/INSTRUCTIONS.md`
* **LLM 文档**：`llms.txt`（完整的 OpenCode 文档，供 LLM 使用）

***

## 跨工具功能对等

ECC 是**第一个最大化利用每个主要 AI 编码工具的插件**。以下是每个平台的比较：

| 功能特性 | Claude Code           | Cursor IDE | Codex CLI | OpenCode |
|---------|-----------------------|------------|-----------|----------|
| **智能体** | 17                    | 共享 (AGENTS.md) | 共享 (AGENTS.md) | 12 |
| **命令** | 9                    | 共享 | 基于指令 | 35 |
| **技能** | 40                   | 共享 | 10 (原生格式) | 37 |
| **钩子事件** | 8 种类型                 | 15 种类型 | SessionStart（1 种类型） | 11 种类型 |
| **钩子脚本** | 20+ 个脚本               | 16 个脚本 (DRY 适配器) | 1 个 SessionStart 引导脚本 | 插件钩子 |
| **规则** | 34 (通用 + 语言)          | 34 (YAML 前页) | 基于指令 | 13 条指令 |
| **自定义工具** | 通过钩子                  | 通过钩子 | N/A | 6 个原生工具 |
| **MCP 服务器** | 14                    | 共享 (mcp.json) | 4 (基于命令) | 完整 |
| **配置格式** | settings.json         | hooks.json + rules/ | config.toml | opencode.json |
| **上下文文件** | CLAUDE.md + AGENTS.md | AGENTS.md | AGENTS.md | AGENTS.md |
| **秘密检测** | 基于钩子                  | beforeSubmitPrompt 钩子 | 基于沙箱 | 基于钩子 |
| **自动格式化** | PostToolUse 钩子        | afterFileEdit 钩子 | N/A | file.edited 钩子 |
| **版本** | 插件 | 插件 | 参考配置 | 2.2.122 |

**关键架构决策：**

* **AGENTS.md** 在根目录是通用的跨工具文件（所有 4 个工具都能读取）
* **DRY 适配器模式** 让 Cursor 可以重用 Claude Code 的钩子脚本而无需重复
* **技能格式**（带有 YAML 前言的 SKILL.md）在 Claude Code、Codex 和 OpenCode 中都能工作
* Codex 通过原生 `SessionStart` 引导钩子初始化 ECC；其余行为由 `AGENTS.md`、可选的 `model_instructions_file` 覆盖以及沙箱权限提供

***

## 背景

我从实验性推出以来就一直在使用 Claude Code。在 2025 年 9 月，与 [@DRodriguezFX](https://x.com/DRodriguezFX) 一起使用 Claude Code 构建 [zenith.chat](https://zenith.chat)，赢得了 Anthropic x Forum Ventures 黑客马拉松。

这些配置已在多个生产应用程序中经过实战测试。

## 灵感致谢

* 灵感来自 [zarazhangrui](https://github.com/zarazhangrui)
* homunculus 灵感来自 [humanplane](https://github.com/humanplane)

***

## 令牌优化

如果不管理令牌消耗，使用 Claude Code 可能会很昂贵。这些设置能在不牺牲质量的情况下显著降低成本。

### 推荐设置

添加到 `~/.claude/settings.json`：

```json
{
  "model": "sonnet",
  "env": {
    "MAX_THINKING_TOKENS": "10000",
    "CLAUDE_AUTOCOMPACT_PCT_OVERRIDE": "50"
  }
}
```

| 设置 | 默认值 | 推荐值 | 影响 |
|---------|---------|-------------|--------|
| `model` | opus | **sonnet** | 约 60% 的成本降低；处理 80%+ 的编码任务 |
| `MAX_THINKING_TOKENS` | 31,999 | **10,000** | 每个请求的隐藏思考成本降低约 70% |
| `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE` | 95 | **50** | 更早压缩 —— 在长会话中质量更好 |

仅在需要深度架构推理时切换到 Opus：

```
/model opus
```

### 日常工作流命令

| 命令 | 何时使用 |
|---------|-------------|
| `/model sonnet` | 大多数任务的默认选择 |
| `/model opus` | 复杂架构、调试、深度推理 |
| `/clear` | 在不相关的任务之间（免费，即时重置） |
| `/compact` | 在逻辑任务断点处（研究完成，里程碑达成） |
| `/cost` | 在会话期间监控令牌花费 |

### 策略性压缩

`strategic-compact` 技能（包含在此插件中）建议在逻辑断点处进行 `/compact`，而不是依赖在 95% 上下文时的自动压缩。完整决策指南请参见 `skills/strategic-compact/SKILL.md`。

**何时压缩：**

* 研究/探索之后，实施之前
* 完成一个里程碑之后，开始下一个之前
* 调试之后，继续功能工作之前
* 失败的方法之后，尝试新方法之前

**何时不压缩：**

* 实施过程中（你会丢失变量名、文件路径、部分状态）

### 上下文窗口管理

**关键：** 不要一次性启用所有 MCP。每个 MCP 工具描述都会消耗你 200k 窗口的令牌，可能将其减少到约 70k。

* 每个项目保持启用的 MCP 少于 10 个
* 保持活动工具少于 80 个
* 在项目配置中使用 `disabledMcpServers` 来禁用未使用的 MCP

### 代理团队成本警告

代理团队会生成多个上下文窗口。每个团队成员独立消耗令牌。仅用于并行性能提供明显价值的任务（多模块工作、并行审查）。对于简单的顺序任务，子代理更节省令牌。

***

## WARNING: 重要说明

### 令牌优化

达到每日限制？参见 **[令牌优化指南](../token-optimization.md)** 获取推荐设置和工作流提示。

快速见效的方法：

```json
// ~/.claude/settings.json
{
  "model": "sonnet",
  "env": {
    "MAX_THINKING_TOKENS": "10000",
    "CLAUDE_AUTOCOMPACT_PCT_OVERRIDE": "50",
    "CLAUDE_CODE_SUBAGENT_MODEL": "haiku"
  }
}
```

在不相关的任务之间使用 `/clear`，在逻辑断点处使用 `/compact`，并使用 `/cost` 来监控花费。

### 定制化

这些配置适用于我的工作流。你应该：

1. 从引起共鸣的部分开始
2. 根据你的技术栈进行修改
3. 移除你不使用的部分
4. 添加你自己的模式

***

## 赞助商

这个项目是免费和开源的。赞助商帮助保持其维护和发展。

[**成为赞助商**](https://github.com/sponsors/affaan-m) | [赞助层级](SPONSORS.md) | [赞助计划](SPONSORING.md)

***

## Star 历史

[![Star History Chart](https://api.star-history.com/svg?repos=affaan-m/ECC\&type=Date)](https://star-history.com/#affaan-m/ECC\&Date)

***

## 链接

* **速查指南（从这里开始）：** [Claude Code 速查指南](https://x.com/affaanmustafa/status/2012378465664745795)
* **详细指南（进阶）：** [Claude Code 详细指南](https://x.com/affaanmustafa/status/2014040193557471352)
* **关注：** [@affaanmustafa](https://x.com/affaanmustafa)
* **zenith.chat：** [zenith.chat](https://zenith.chat)
* **技能目录：** awesome-agent-skills（社区维护的智能体技能目录）

***

## 许可证

MIT - 自由使用，根据需要修改，如果可以请回馈贡献。

***

**如果此仓库对你有帮助，请点星。阅读两份指南。构建伟大的东西。**
