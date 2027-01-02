# ECC

[![Stars](https://img.shields.io/github/stars/affaan-m/ECC?style=flat)](https://github.com/affaan-m/ECC/stargazers)
[![Forks](https://img.shields.io/github/forks/affaan-m/ECC?style=flat)](https://github.com/affaan-m/ECC/network/members)
[![Contributors](https://img.shields.io/github/contributors/affaan-m/ECC?style=flat)](https://github.com/affaan-m/ECC/graphs/contributors)
[![npm ecc-universal](https://img.shields.io/npm/dw/ecc-universal?label=ecc-universal%20haftalık%20indirme&logo=npm)](https://www.npmjs.com/package/ecc-universal)
[![npm ecc-agentshield](https://img.shields.io/npm/dw/ecc-agentshield?label=ecc-agentshield%20haftalık%20indirme&logo=npm)](https://www.npmjs.com/package/ecc-agentshield)
[![GitHub App Install](https://img.shields.io/badge/GitHub%20App-150%20kurulum-2ea44f?logo=github)](https://github.com/marketplace/ecc-tools)
[![License](https://img.shields.io/badge/lisans-MIT-blue.svg)](../../LICENSE)
![Shell](https://img.shields.io/badge/-Shell-4EAA25?logo=gnu-bash&logoColor=white)
![TypeScript](https://img.shields.io/badge/-TypeScript-3178C6?logo=typescript&logoColor=white)
![Python](https://img.shields.io/badge/-Python-3776AB?logo=python&logoColor=white)
![Go](https://img.shields.io/badge/-Go-00ADD8?logo=go&logoColor=white)
![Java](https://img.shields.io/badge/-Java-ED8B00?logo=openjdk&logoColor=white)
![Perl](https://img.shields.io/badge/-Perl-39457E?logo=perl&logoColor=white)
![Markdown](https://img.shields.io/badge/-Markdown-000000?logo=markdown&logoColor=white)

> **140K+ yıldız** | **21K+ fork** | **170+ katkıda bulunan** | **12+ dil ekosistemi** | **Anthropic Hackathon Kazananı**

---

<div align="center">

**Dil / Language / 语言 / 語言 / Язык / Ngôn ngữ**

[**English**](../../README.md) | [Português (Brasil)](../pt-BR/README.md) | [简体中文](../../README.zh-CN.md) | [繁體中文](../zh-TW/README.md) | [日本語](../ja-JP/README.md) | [한국어](../ko-KR/README.md) | [**Türkçe**](README.md) | [Русский](../ru/README.md) | [Tiếng Việt](../vi-VN/README.md) | [ไทย](../th/README.md) | [Deutsch](../de-DE/README.md) | [Українська](../uk-UA/README.md) | [Polski](../pl/README.md) | [العربية](../ar/README.md)

</div>

---

**AI agent harness'ları için performans optimizasyon sistemi. Anthropic hackathon kazananından.**

Sadece konfigürasyon dosyaları değil. Tam bir sistem: skill'ler, instinct'ler, memory optimizasyonu, sürekli öğrenme, güvenlik taraması ve araştırma odaklı geliştirme. 10+ ay boyunca gerçek ürünler inşa ederken yoğun günlük kullanımla evrimleşmiş production-ready agent'lar, hook'lar, command'lar, rule'lar ve MCP konfigürasyonları.

**Claude Code**, **Codex**, **Cursor**, **OpenCode**, **Gemini** ve diğer AI agent harness'larında çalışır.

---

## Rehberler

Bu repository yalnızca ham kodu içerir. Rehberler her şeyi açıklıyor.

<table>
<tr>
<td width="33%">
<a href="https://x.com/affaanmustafa/status/2012378465664745795">
<img src="../../assets/images/guides/shorthand-guide.png" alt="ECC Kısa Rehberi" />
</a>
</td>
<td width="33%">
<a href="https://x.com/affaanmustafa/status/2014040193557471352">
<img src="../../assets/images/guides/longform-guide.png" alt="ECC Uzun Rehberi" />
</a>
</td>
<td width="33%">
<a href="https://x.com/affaanmustafa/status/2033263813387223421">
<img src="../../assets/images/security/security-guide-header.png" alt="Agentic Güvenlik Kısa Rehberi" />
</a>
</td>
</tr>
<tr>
<td align="center"><b>Kısa Rehber</b><br/>Kurulum, temeller, felsefe. <b>İlk önce bunu okuyun.</b></td>
<td align="center"><b>Uzun Rehber</b><br/>Token optimizasyonu, memory kalıcılığı, eval'ler, paralelleştirme.</td>
<td align="center"><b>Güvenlik Rehberi</b><br/>Saldırı vektörleri, sandboxing, sanitizasyon, CVE'ler, AgentShield.</td>
</tr>
</table>

| Konu | Öğrenecekleriniz |
|------|------------------|
| Token Optimizasyonu | Model seçimi, system prompt daraltma, background process'ler |
| Memory Kalıcılığı | Oturumlar arası bağlamı otomatik kaydet/yükle hook'ları |
| Sürekli Öğrenme | Oturumlardan otomatik pattern çıkarma ve yeniden kullanılabilir skill'lere dönüştürme |
| Verification Loop'ları | Checkpoint vs sürekli eval'ler, grader tipleri, pass@k metrikleri |
| Paralelleştirme | Git worktree'ler, cascade metodu, instance'ları ne zaman ölçeklendirmeli |
| Subagent Orkestrasyonu | Context problemi, iterative retrieval pattern |

---

## Yenilikler

### v2.2.122 — Code links in 3D tutorials (`building-interactive-tutorials`) open in OpenIDEA instead of VS Code, right at the function or the lines they name. The text, a demo's caption, and a component's info box all take the same form: write `../src/train.py#train`, and the build turns it into the function's current line and stops when the function is gone; for a few lines, write `#L78-L82`. A component graph now has one info box: it stays beside the pointer, shows all the data at once, and lets you move into it to click the path; clicking a component no longer opens a panel in the corner. The start line works in the official OpenIDEA 0.1.64; selecting a whole range and flashing its code cards needs a build that reads `endLine`. Existing projects pick up the shared part the next time the skill runs; then rebuild the pages.

### v2.2.122 — `stitch` and `tripo-studio` are no longer MCP servers of the plugin either; call them as `clis stitch` and `clis tripo`. `openidea` is the only default MCP server left. For this, `clis` learned a new kind of tool: give it the address of a remote MCP server, and it lists, explains, and calls the server's tools from the shell. Register your own with `clis add <name> --mcp <address>`. Stitch keeps using `STITCH_API_KEY`, and the `stitch-*` skills work as before. For Tripo, run `clis tripo login` once and sign in with the browser; it still charges the credits of your Studio plan.

### v2.2.121 — New: `clis`, a register of command-line tools that makes a model think of them by itself. Every session and subagent starts with a list, one line per tool that says when to use it; `clis help <name>` explains how and takes no context until it is read. Docs (`clis ctx7`), web search (`clis search`), and web pages (`clis firecrawl`) come with it and replace the `searching-web-and-docs` skill: Claude Code shortens the descriptions of skills that were never used, so the model could not see what it was for. Register the tools of your own computer with `clis add`; they are kept in `~/.config/clis`. Cloud and billing tools are only listed, never run through `clis`. It works by itself in Claude Code and Pi. Codex asks you to trust the hook in `/hooks` again after every update of ECC, so also tell it in its rules to run `clis` when the list is missing. Other agents include `~/.ecc/clis/brief.md` in their rules.

### v2.2.120 — Web search and docs lookup now run from the command line; the `context7`, `searxng`, `firecrawl`, and `fast-anything` MCP servers are gone. The new `searching-web-and-docs` skill bundles one script: `web.js search` asks SearXNG, and `web.js firecrawl` and `web.js ctx7` run the official CLIs, installed into `~/.ecc/cli` on first use. Every session saves 8 processes, about 350 MB of memory, and about 8,000 tokens of context. Addresses and keys stay under `env` in `~/.claude/settings.json`, where Codex, agy, and Pi now read them too. The four `fast-*` skills run the Fast Anything CLI through `npx`. To keep any of these MCP servers, add it yourself from `mcp-configs/mcp-servers.json`. Fixes to `openidea`: Go methods are named `Type/Method`, functions are read with the `//` comment above them, and a deletion drops the imports it leaves unused; in JavaScript projects without a `tsconfig.json`, references, renames, and safe deletes reach the other files; deleting along the uses keeps `main`, routes, and other functions the runtime or a framework calls.

### v2.2.119 — ECC now ships an OpenIDEA MCP server in place of Serena: installing the plugin adds 19 tools that read and refactor code by symbol, in Claude Code, Codex, agy, and Pi, with no OpenIDEA install and no window. They outline files, read and replace functions by name, find references (grouped by function, plus the strings and comments that name the symbol), go to definitions, show implementations, type and call hierarchies, rename, move symbols and files, inline, delete safely, run inspections, and debug Python and JavaScript programs. The first session downloads a pinned `openidea-server` and checks its checksum; language servers are installed when first needed; everything lives in `~/.ecc/openidea`. Sessions of one project share one server: reading code by name takes about 100 MB, language servers stop after half an hour without use, and the server ends after the last session. Python repositories of several packages with the virtual environment in a subfolder are recognized. If you had registered Serena by hand, remove it with `claude mcp remove serena`, `codex mcp remove serena`, and `uv tool uninstall serena-agent`, and delete `serena-hooks` from `settings.json`.

### v2.2.118 — New `scoring-servers` skill: scores a newly bought server before any business runs on it. Bundled standard-library scripts measure CPU, memory, disk and the network line over SSH, check them against the listing, name the CPU generation, and give a score out of 100 with one of five tiers (夯, 顶级, 人上人, NPC, 拉完了) for the job: backend, container host, proxy or test. Dropped full-size packets, 5% packet loss, overselling and missing hardware are deal-breakers that force the bottom tier; without a network test there is no tier, and the score stays provisional until the evening peak is measured. The `asn` command looks up who owns an IP and two levels of upstreams, showing which servers would go down together.

### v2.2.117 — Desktop notifications for agy now show the reply: agy gives a `Stop` hook the transcript path but not the reply, so the notification only ever said "Done". `scripts/hooks/desktop-notify.js` now reads the turn's last reply from the transcript and shows its first line, titled "agy" instead of "Claude Code" so you can tell which program stopped. Claude Code notifications are unchanged.

### v2.2.116 — `onboarding-new-colleagues` now uses a fixed internal address for the production CPA, `http://100.74.136.100:8317`: it is a Tailscale Service rather than one machine's address, so when the CPA moves, neither colleagues' computers nor this skill need to change. Join files generated by the previous two versions keep working.

### v2.2.115 — `onboarding-new-colleagues` points the production CPA back at its original server: the new server the previous version used has been shut down, so the skill text, `scripts/staff-access.py` and `scripts/tailscale-join/make.py` all use `http://100.93.67.4:8317` again. Join files generated with the previous version and not run yet must be generated again.

### v2.2.114 — `onboarding-new-colleagues` follows the production CPA to its new server: the skill text, `scripts/staff-access.py` and `scripts/tailscale-join/make.py` all use the new address, so a new colleague's network check, Claude Code settings and Magpie provider no longer point at the retired machine; the CPAMP panel is not installed there, so its mention is gone. A new test checks that every CPA address in the skill matches, so the next move fails loudly if one place is missed.

### v2.2.113 — `producing-training-videos` adds native Google Gemini TTS support (recommended: `gemini-3.8-flash-tts`): `scripts/render.py` now supports `"provider": "gemini"`, native Mandarin voices (`zh-cn-techagent-1` / `zh-cn-concierge-1`), `speechMetadata.style` direction, and `min_interval` rate-limit pacing, stripping IndexTTS pinyin tags and transcoding 24 kHz PCM to MP3 with no Colab GPU VM required; also documents keeping client-facing scripts jargon-free, omitting spotlights for background rules, and auditing synthesized audio before rendering.

### v2.2.112 — `producing-training-videos` removes OCR completely in favor of a single CDP DOM highlight pipeline: `scripts/record.mjs` auto-records every clicked element's exact viewport pixel box into `raw/<seg>.boxes.json` (`【框 t0–t1 @click】`), `scripts/mark.sh` captures any single- or multi-element CSS selector union into the same file (`【框 t0–t1 @name】`, alongside explicit `坐标 x1,y1,x2,y2` bounds), and `scripts/highlight.py` / `scripts/render.py` drop `ocrmac` and all OCR matching branches — zero drift, Pillow-only, cross-platform.

### v2.2.111 — Three practical upgrades in `producing-training-videos`. (1) Pixel-accurate highlight boxes: `scripts/highlight.py` adds `行` (keep the full OCR line instead of clipping leading prefixes), `L`/`T` edge pins, `y>`/`y<` vertical filters, and 1:1 ruled close-up crops under `preview/crops/` alongside the 12-up sheets; `scripts/mark.sh` accepts an optional session and CSS selector to log exact DOM `坐标` bounds during capture. (2) Configurable TTS concurrency: `scripts/render.py` reads `tts.concurrency` (set `1` for single-GPU self-hosted endpoints such as Colab T4) so requests never queue and time out. (3) Built-in MP4 chapters: `scripts/render.py` automatically embeds chapter markers from `#` part headings. Also documents expanding single-character Chinese polyphones before English words (`调用 AI` instead of `调 AI`).

### v2.2.110 — Three new rules in `producing-training-videos`. (1) One video: order it the way the work happens and switch roles inside it instead of cutting one video per audience. (2) Highlight what the line talks about: end a script line with `【框 00:05.6–00:07.5 新建赛事】` and `scripts/render.py` finds those words on screen (OCR on macOS, or give pixels), puts a thick orange frame around that part, dims the rest, and waits there until the line is nearly over; the subtitle moves to the top when the box sits at the bottom. The new `--preview` draws every box on a still before rendering and fails when words are not found. With highlights, run it as `uv run scripts/render.py`, which installs the dependencies. (3) Record and render at 60 fps: `agent-browser record` asked for 60 delivers only 22 to 31 distinct frames a second, so the bundled `scripts/record.mjs` replaces it and measures 50 to 60; stopping prints the distinct frames in the busiest second, and under 30 the recording should not start. Frames reach the disk as they arrive, so a recorder that dies loses nothing. The new `scripts/glide.sh` scrolls smoothly and the drawn cursor glides. Recording needs Node 22 or later.

### v2.2.110 — OpenPencil is now called OP Studio, and the skills follow: `ui-prototyping`, `writing-code-comments`, `using-spx-cli` and the 7 stitch skills use the new product name and the new CLI path `/Applications/OP Studio.app/Contents/MacOS/op` (it contains a space, so every command quotes it), and `export-component.py` defaults to it. The `docs/prototype/<feature>/openpencil/` directories, `.op` files and `OPENPENCIL_*` environment variables keep their names, so existing prototypes still work; both 用 openpencil 画 and 用 op studio 画 trigger the skill.

### v2.2.109 — `gpt-image` now saves images returned as links: models such as Seedream answer with an image URL instead of base64 data, and the script downloads it to the requested path.

### v2.2.108 — New onboarding-new-colleagues skill: the company checklist for a colleague joining or leaving, four confirmed steps. (1) Network: the bundled `scripts/tailscale-join/make.py` asks the Tailscale API for a join key that works once and expires in 7 days and writes a .bat to double-click on Windows, a .sh to run with bash in Terminal on a Mac, or one line to paste as root on an Ubuntu or Debian server. (2) Credentials of their own: `scripts/staff-access.py add` issues their production CPA key (remark and model whitelist through the cpa-secret-manager plugin; other models get a 403; the same name joins the staff-audit plugin's audit list, which keeps only the key's hash) plus their own firecrawl key and searxng password on the Caddy staff gateway in `scripts/staff-gateway/`, written only to a mode-600 file and never printed; `gitea-add` opens their Gitea account (password change forced at first login; repository access is decided elsewhere); `oss-add` opens an Alibaba Cloud sub-account whose key reaches only superwork's `spx-handoff/` folder; the gateway lists keep a placeholder line so an emptied list never lets everyone in. (3) Claude Code on their Mac over SSH like the user's own: `staff-access.py claude-settings` builds their settings.json from the user's (rules, hooks, status line and plugins copied; their own credentials; none of the user's personal keys), then plugins, Serena and Magpie memory, plus VS Code and superwork (`superwork-env` writes the handoff storage variables, `ai-profiles` the model commands they may use), logging in through the bundled `mac-ssh.exp` so the password never reaches argv, then adding the user's public key and a `~/.ssh/config` entry. (4) Verify each piece. When they leave, `staff-access.py rm` revokes only their CPA key, audit-list entry, gateway credentials and Alibaba Cloud sub-account, and blocks their Gitea login, keeping the account and its history. producing-training-videos voiceover scripts can also mark a polyphone's reading as `<率|LV4>`; the subtitle shows only the character. Skills go from 38 to 39.

### v2.2.108 — New producing-training-videos skill: makes training and demo videos of a web product with nobody at the keyboard or microphone. Records with agent-browser in crash-safe segments (absolute paths, mkv, 15 fps, a watchdog on the encoder process that restarts into the next part), blurs personal data while recording, and pauses whenever the user must scan, verify or decide; subagents then build a per-second fact timeline, a timed voiceover script follows a fixed format (`references/voiceover-script.md`), the user picks a voice from samples, and `scripts/render.py` fits footage to each spoken line (agent work sped up, short actions held), adds AI narration from any OpenAI-compatible speech endpoint, burns in subtitles and blurs the boxes listed in `video.json`. Projects live in a long-term folder such as `~/Movies/<project>/`, never in tmp. Rendering needs an ffmpeg with libass (`ffmpeg-full`). Skill count rises from 37 to 38.

### v2.2.106 — New designing-extensible-kernels skill for data-driven engines, simulations, moddable games, rule/workflow engines, and plugin platforms: keeps the core to 3-5 storage primitives, declares concrete concepts as module-prefixed kinds with attributes and attributed links, attaches behavior to domain-neutral extension points, gates new primitives behind ADRs, and ships copy-ready core-purity plus script key/size guard tests in `references/guards.md`. Explicitly blocks EAV / inner-platform misuse on ordinary CRUD business apps, keeping sharp boundaries with `organizing-code` and `applying-design-patterns`. Skill count rises from 36 to 37.

### v2.2.104 — ECC now ships the Tripo Studio MCP server. `.mcp.json` adds `tripo-studio` (`https://msapi.tripo3d.ai/mcp`, Streamable HTTP), so an agent can generate, edit, rig, and export 3D models with the credits of the user's own Tripo Studio account. It signs in with OAuth and dynamic client registration, so there is no API key, client ID, or environment variable: the first connection opens the browser to sign in to Tripo. In Claude Code, choose it in `/mcp` and select Authenticate; in Codex, run `codex mcp login tripo-studio`; in Pi, run `/mcp login tripo-studio` inside a session. The upstream repository has no license, so ECC ships only the server entry and none of its skill.

### v2.2.104 — Pi's `/mcp` no longer lists context7, firecrawl and searxng as overridden. ECC's Pi extension now registers only the servers `~/.pi/agent/mcp.json` does not define (names that differ only in `-` and `_` count as the same, as in Pi), and the entries already there stay in effect.

### v2.2.103 — Pi now gets ECC's MCP servers. On load, ECC's Pi extension registers every server in ECC's `.mcp.json` with `pi.registerMcpServer()`, so new servers such as fast-anything and stitch arrive with `pi update` instead of a hand edit of `~/.pi/agent/mcp.json`. A same-name entry already in Pi's `mcp.json`, such as a context7 entry that carries a key, wins, and a server Pi refuses is reported once at session start. Registered servers show in `/mcp` inside a session; `pi mcp list` does not load extensions and does not show them.

### v2.2.102 — Fast Anything joins ECC. Four new skills, fast-anything, fast-optimize, fast-port and fast-verify, synced verbatim from EL4CTEO/fast-anything, find what is slow in a real command, test a fix in a private copy, and apply or undo it once the speedup and the behavior are verified. `.mcp.json` now starts the `fast-anything` MCP server by default through `npx` at the pinned 3.0.0, fetched on first start, so there is no separate CLI install. `node scripts/sync-fast-anything-skills.js` pulls an upstream update in one command and, without `--ref`, uses the tag of the version `.mcp.json` pins so the skills match its MCP tools. The Stitch and Fast Anything sync scripts now share cloning, copying and provenance in `scripts/lib/upstream-skill-sync.js`. The skill count goes from 32 to 36.

### v2.2.101 — Prototypes now use OpenPencil, and Stitch is kept for work with no code to follow. Stitch never sees the code, so on an existing page it reorders the structure, invents data, and redraws differently every time. ui-prototyping no longer asks which tool to use; the code decides: a page that has UI code, including a new page in a product that has UI code, is drawn from that code with OpenPencil; the first screens of a new project with no UI code use Stitch; a visual spec uses Stitch only for `DESIGN.md` and the component sheet, and its screens are drawn with OpenPencil, structure from the code and colours and type from `DESIGN.md`. When the user names Stitch for an existing page, the skill explains why and uses OpenPencil unless the user asks again. Removed stitch-code-to-design, stitch-extract-static-html, and stitch-extract-design-md, which move existing code into Stitch, and stitch-shadcn-ui, which is not about Stitch. The 7 remaining stitch-* skills end their descriptions with the scope, which the sync script now adds on every upstream sync, and the 4 removed ones are on its exclusion list. Skills go from 36 to 32.

### v2.2.100 — ui-prototyping now covers visual specs: it also triggers on 视觉规范 / 设计规范 / 设计系统 / UI 风格 / 面板和按钮的样式, where it used to match only 原型 / 设计稿 / 画板, so a model asked for a visual spec never thought of Stitch. A new section on visual specs and non-web products: write `DESIGN.md` from screenshots of the reference product the user names, taking its direction but never its artwork, with the screenshots kept local and only the words sent to Stitch; draw a component sheet, then test the spec on the densest real screen; for games (Bevy and egui, Unity, Godot) and native apps, never convert Stitch's HTML into UI code, but write the theme by hand from the `DESIGN.md` tokens; textures Stitch cannot draw (metal, worn paper, nine-slice frames) become texture slots in `DESIGN.md` with their size and nine-slice margins, made separately.

### v2.2.99 — New writing-ui-copy skill, imported from the ui-copy-polish skill and renamed so it also applies to everyday copy, not only a one-off repo retrofit: baseline rules for every user-facing Chinese string (written register, 您 instead of 你, one name per concept, standard status words, errors that say what happened and what to do next, no internal words, one rule worded the same everywhere, full-width punctuation), with the repo's own `docs/ui-copy.md` or copy lint rule taking precedence; references hold the eight-dimension rubric, the five-phase retrofit workflow, and lint guards per stack (ESLint rule, TypeScript AST test, Python ast test, locale bundles, idempotent backfill SQL); a stdlib-only extraction script skips comments, logs, tests and build output, writes balanced shards, and no longer finds nothing when the repo sits under a folder named build or dist. ui-prototyping and /pr-sync load it instead of repeating the copy rules (December 2026)

### v2.2.98 — Four agents come back: v2.2.95 counted only Claude Code sessions, which are kept for about 30 days; Codex and pi logs show `silent-failure-hunter` in steady use for PR review (superwork's review prompt runs it every time), and `fastapi-reviewer`, `rust-reviewer`, and `csharp-reviewer` return for the languages of actively maintained projects; the `.kiro` copy of rust-reviewer is restored too, references to removed skills are dropped, and the agent roster in the rules is updated, leaving 35 skills, 17 agents, and 9 commands (December 2026)

### v2.2.96 — The `stitch` entry in `.mcp.json` also sets `env_http_headers`: Codex neither expands `${STITCH_API_KEY}` nor reads `headers`, so its requests went out without the key; Codex now reads `STITCH_API_KEY` from `~/.codex/.env`, while Claude Code keeps reading it from `env` in `~/.claude/settings.json` (December 2026)

### v2.2.95 — ECC is pruned to what is actually used: going by three months of Claude Code session logs, 306 skills, 57 agents, and 89 commands that were never invoked are removed together with their `.agents`, `.kiro`, `.cursor`, and `.opencode` copies, translations, and dedicated tests; 35 skills, 13 agents, and 9 commands remain (used, fork-local, and Stitch; the two continuous-learning skills stay because hooks still call them); rule references and the agent roster, install modules and components, the pi manifest, OpenCode config, context profiles and the trigger manifest, and the Codex global-state check follow (December 2026)

### v2.2.94 — Google Stitch comes in: 11 `stitch-*` skills synced from google-labs-code/stitch-skills, renamed with a `stitch-` prefix and their cross-references rewritten (the React Native, Web3 dashboard, multi-page build loop, and Remotion video skills are left out); `node scripts/sync-stitch-skills.js` pulls upstream in one command and each skill's `UPSTREAM.json` records the source commit; `.mcp.json` ships the `stitch` MCP server, reading its key from `STITCH_API_KEY`; ui-prototyping drops the Figma plugin route and asks Stitch or OpenPencil, recommending Stitch for new pages and redesigns (the product's look extracted from code into `docs/prototype/DESIGN.md`, screenshots and HTML downloaded to `docs/prototype/<feature>/stitch/`, attached to the issue as a comment) and OpenPencil for changes to existing pages and component pictures; the leftover Figma prototypes and fake-figma scripts are removed (December 2026)

### v2.2.93 — closing-custom-dev-deals removes the `prototype-starter` three-band web prototype scaffold, its test file, and the "原型怎么做" template section from `SKILL.md`, while keeping the four qualification gates, quotation template, contract clauses, and encrypted vault (December 2026)

### v2.2.92 — writing-requirements-spec's `md2docx.py` now automatically adds Word bookmarks to every ID defined in a `编号` table column (such as `FR-05`, `AS-01`, `A-01`, `C-01`) and turns every reference elsewhere in the document into an underlined internal jump link with the target row's text as a hover tooltip, while skipping frontmatter, code, headings, existing links, URLs and self-references; the SRS outline adds `A-01` and `C-01` prefixes for Appendices A and C (December 2026)

### v2.2.91 — The organizing-code description is cut from 1181 to 1015 characters, so pi no longer warns "description exceeds 1024 characters"; validate-skills now fails on a description over 1024 characters even without --strict, so an over-long description cannot land again; release.sh rebuilds pi/core after the version bump and commits it, so pi/core no longer trails one release behind (December 2026)

### v2.2.87 — Fixes the three test files the full suite had left failing: the organizing-code description says "a trailing word" instead of "a role word", so an RBAC task's "role" no longer ranks it above django-security; the using-spx-cli test accepts `spx pr edit` and the zh-CN translation is synced; the pi manifest classifies six skills (applying-design-patterns, building-interactive-tutorials, gpt-image, transcribing-audio, using-spx-cli, writing-requirements-spec) and pi/core is rebuilt; the skill-triggers manifest gets the current registry digest (December 2026)

### v2.2.86 — New `/pr-sync` command: checks in memory with `git merge-tree` whether the current PR branch conflicts with main; if it does, merges main (no rebase, no force push) and resolves each conflict, regenerating lockfiles and generated files with their tools. Then, for only the code the PR changed, rewrites comments to the latest writing-code-comments and checks the layout against organizing-code: files the PR added or renamed are fixed, files it only edited are fixed only where the PR broke a rule. Runs the tests and pushes (December 2026)

### v2.2.85 — organizing-code adds rule 8, "A Name of Several Words Often Hides a Directory": the underscore is not the fault, so check in order: a first word shared with siblings becomes a subpackage (`refund_policy` + `refund_calculator` → `refund/`), a trailing role word (adapter, resolver, manager, handler, processor, wrapper, impl) is dropped, a module only one sibling imports moves into that module when it splits, and business terms such as `service_code` and `token_rate` stay; the Python guard test now reports shared prefixes and role words (Dec 2026)

### v2.2.84 — closing-custom-dev-deals adds a quotation template, templates/quotation.md: quote elements follow ISO/IEC 19845 (UBL 2.1 Quotation) and the document number and revision history follow ISO/IEC/IEEE 15289, numbered HK-<project code>-QUO-<sequence>, with amounts in Chinese capitals from cn2an and Word export through the md2docx.py of writing-requirements-spec; quotes now ask for full payment once the contract takes effect with no installments, state only the project amount without tax or invoices, exclude training and give one month of free maintenance, with the contract clauses and the vault updated to match (Nov 2026)

### v2.2.83 — New gpt-image skill: draws and edits images with OpenAI GPT-Image-2.6 (Sunburst for detail, Flare for drafts), directly or through an OpenAI-compatible proxy such as CLIProxyAPI; a standard-library script checks the size against the official limits before sending, takes several reference images and a mask for edits, saves the decoded images and prints the actual size and token usage; the key is read only from OPENAI_API_KEY and the endpoint from OPENAI_BASE_URL, and a warning tells you to crop and resize when a proxy ignores the requested size; the guide covers one shared style paragraph for a series and checking every image before use (November 2026)

### v2.2.82 — writing-requirements-spec fills the document header from fixed sources: the vendor from company-profile.md in the closing-custom-dev-deals vault (decrypting only that file), the client from the `客户：` line of the project README (asking once and writing it back when missing), and the document number as HK-<project code>-SRS-<sequence>, kept across versions of the same project, so no header field is left blank (Nov 2026)

### v2.2.81 — New writing-requirements-spec skill: turns a client meeting recording, transcript or notes into a requirements specification the client confirms, laid out by ISO/IEC/IEEE 29148:2018 clause 9.6 plus a model-and-data chapter for AI projects; an internal version marks every requirement as confirmed, inferred or awaiting the client, with the meeting minute it came from, and a script derives the client version without those marks, standard names or spoken prices; appendices give every open question a recommended answer, the division of work and the materials the client owes; bundled scripts condense an SRT to one line per minute and export Word with bordered full-width tables through pandoc. closing-custom-dev-deals now points to it for the requirements document (Nov 2026)

### v2.2.80 — New transcribing-audio skill: runs Whisper large-v3 locally on Apple Silicon through mlx-whisper and turns audio or video into a line-per-sentence Markdown transcript and SRT subtitles, with nothing uploaded; the script declares its dependencies in a PEP 723 header so `uv run --script` builds the environment, Silero VAD finds the speech and Whisper reads it in chunks of up to 30 seconds, so long recordings no longer get stuck repeating a word or fill silences with invented caption lines; Mandarin comes out in simplified characters through OpenCC with full-width punctuation, and no transcript is ever overwritten. Adapted from the MIT-licensed pamler1004/whisper-transcribe (Nov 2026)

### v2.2.79 — building-interactive-tutorials numbers the edges a component-graph step lights, 1, 2, 3 in the order the data moves, when it lights two or more; a lit edge also shows two arrows along its arc that face the screen and turn with the camera, so its direction shows even where a node hides its end (Nov 2026)

### v2.2.78 — building-interactive-tutorials demos zoom with a pinch: a trackpad pinch or a two-finger touch zooms the camera, while a plain wheel or two-finger swipe still scrolls the page and a double click resets the view; the corner hint now reads 拖动平移 · 右键旋转 · 双指缩放 · 双击复位 (Nov 2026)

### v2.2.77 — building-interactive-tutorials brings a project's old copy of the shared scaffold up to date before building a new page: it replaces `src/notebook/` and `build.mjs` with the skill's, then rebuilds and steps through every page, so older projects gain fullscreen and left-drag panning too; the shared part is never edited inside a project, a page's own phase colors live in its `topic.css`, appended after the shared styles, and `node build.mjs <name>` rebuilds only the named pages (Nov 2026)

### v2.2.77 — building-interactive-tutorials links companies and organizations, programming languages, and file names at their first mention on a learning page, and links a project's action to the source that does it; a third-party library gets a chapter that opens with a component map, and a component the project does not use runs on an official model that does; every component-graph plate leaves at least 3 behind its first row, so name tags never hide its title (Nov 2026)

### v2.2.77 — building-interactive-tutorials commits a page as soon as it passes its checks: it stages only the tutorial's own files (the built HTML, the page sources, the `runs/` records, the README and index pages, and any scaffold file it changed), never `node_modules/`, and does not push; a brand-new page opens in the system's default browser (Nov 2026)

### v2.2.76 — building-interactive-tutorials demos go fullscreen: a 全屏 button and the `F` key spread the header, stage, and caption over the screen, the view refits to the new shape, and an in-page link leaves fullscreen before it jumps; the mouse now pans with a left drag and rotates with a right drag; the change page, like the learning page, keeps only the `<h1>` under its title (Nov 2026)

### v2.2.76 — building-interactive-tutorials reorganizes the learning page into an introduction, a 核心概念 concept map whose nodes jump to their chapters, and one chapter per core concept; every mechanism gets a step-by-step 3D data flow demo (new `blocks-3d.js`, `flow-3d.js`, and `pipeline-flow.js`; the `tiles-3d.js` view is removed), a staged process is drawn in two rows sharing one plate, and earlier stations keep their blocks to the last step; a code cell holds only code that backs its demo or is its section's content, and its Out shows every number the demo uses; no operating hints or lead-ins, and an official link for every term; `check_links.py` sends a browser User-Agent, backs off and retries on 429 and 503, and reports links still refused as `LIMITED` (Nov 2026)

### v2.2.76 — building-interactive-tutorials adds a table Out: when a command prints a table, the page no longer pastes its aligned text into `<pre>` (CLIs pad by character count while the browser draws Chinese two columns wide, so columns drift, multi-line values split rows, and long values run off the edge); the command prints JSON instead (or the cell's script fetches the same rows when it has no JSON option) and each value goes into its own cell of `<div class="code-out out-table"><table>`, keeping line breaks and short columns whole; the example page gains a table Out (Nov 2026)

### v2.2.75 — Removes the anything2explainer explainer-video skill (a submodule); the catalog is now 327 skills (Nov 2026)

### v2.2.75 — building-interactive-tutorials now builds two kinds of page and asks which one first: the learning page, as before, explains how part of an open-source project works inside with code cells, diagrams, cards, and subtopics; the new change page, for fixing or improving existing code, holds only the current mechanism and the solution, one short paragraph and one component-graph demo each, the first recorded from a real run and the second taken from the design doc, with shared components kept in place across both graphs and any open design choice drawn as the best option and marked for confirmation; the scaffold adds a change-page example, `example-change/` (November 2026)

### v2.2.74 — building-interactive-tutorials adds a component graph view, `graph-3d.js`, for how the parts of a system act on each other while it runs (a sync process, a Git server, a database): one `GRAPH` lays out the system and each step lights up the nodes and edges at work, with name tags that face the camera and carry the step data on a third line, a tip on hover, and a pinned panel on click; adds recording one real run: `demo.py`, `run_all.sh`, and `fill_cells.py` under `viz/runs/` generate the Out blocks, the numbers in the text, and the demo frames from the same run, so a rerun updates them all; the example page gains a graph demo, with matching common mistakes and final checks (Nov 2026)

### v2.2.73 — New building-interactive-tutorials skill: turn one concept from a repository into a notebook-style 3D interactive tutorial like MiniMind's `viz/tokenizer.html`, one HTML file that opens offline; pages run what it is, why, how it works, then subtopics; every code cell's Out is a real run and every 3D demo step is computed from real results; terms link to official pages on first mention, checked by the bundled `check_links.py` for status, anchors, and repository paths; after the build, agent-browser steps through every demo; ships an `assets/viz` scaffold (esbuild bundling, Shiki highlighting, a three.js tile view, and an example page) (Nov 2026)

### v2.2.72 — writing-code-comments adds Links to Outside Terms: products, libraries, services, and standards a comment names (Sentry, `sentry-sdk`, FastAPI) link to their official page on first mention in each comment, to the docs page of a feature the comment names when there is one; URLs come from the installed package's `METADATA` or `package.json` first, then an official site known for certain, else no link, never search, blog, or mirror links; the final check covers it (Nov 2026)

### v2.2.71 — Reverts v2.2.69: browser automation moves back to the vercel-labs `agent-browser` CLI; the agent-browser skill returns, the opencli-browser skill is removed, and browser-qa, e2e-runner, the MCP connector policy, and the README point at agent-browser again, same as v2.2.68 (Nov 2026)

### v2.2.69 — Reverts v2.2.68: browser automation goes back to `opencli browser`; the opencli-browser skill returns, the agent-browser skill is removed, and browser-qa, e2e-runner, the MCP connector policy, and the README are restored (Nov 2026)

### v2.2.68 — Browser automation moves from `opencli browser` to the vercel-labs `agent-browser` CLI: the new agent-browser skill loads the version-matched guide with `agent-browser skills get core`, then adds local rules (use the browser agent-browser launches itself, never `--auto-connect` / `--cdp` into the user's Chrome; one `--session` per task; token cookies instead of the login form when possible; passwords and TOTP codes filled from the Bitwarden CLI `bw` without echoing them; screenshots go to the user only for QR and other human steps); the opencli-browser skill is removed, and browser-qa, e2e-runner, the MCP connector policy, and the README point at agent-browser; `opencli` stays for site adapters (Nov 2026)

### v2.2.68 — ui-prototyping attaches the finished prototype to its issue with `spx issue marker --type prototype` when the issue number is known from the user's message, the session prompt, or the worktree it runs in (`manifest.json` for a Figma plugin, the `.op` board for OpenPencil); using-spx-cli's prototype marker and state-field schema accept OpenPencil `.op` paths (Nov 2026)

### v2.2.65 — New using-spx-cli skill (moved from a personal skill repo, now maintained in ECC as ecc:using-spx-cli): view and create issues, update spec/plan/prototype markers, read and merge issue state JSON, view and open PRs, and post review comments on GitHub or Gitea through spx; local fields (session ids, profile paths, worktreePath, prDiffFile) go to `<git common dir>/superwork/local-issue-state.json` through `spx issue state merge`, the rest to the hidden state comment on the issue; ships the state-field schema (Nov 2026)

### v2.2.64 — New applying-design-patterns skill: name the pain ("every time we change X, we edit Y") and pass a four-check gate (enough variants, different reasons to change, no language feature already does it, the next change gets smaller) before using a pattern; maps code signals to the 22 GoF patterns, prefers functions, closures and generators over class hierarchies, and refactors in small test-guarded steps; ships creational, structural and behavioral pattern cards; fix: translations record their model as translation_model, so translated agents keep their own model tier (Nov 2026)

### v2.2.64 — Hook fix: session-start no longer fails on a missing js-yaml when the plugin cache has no node_modules (Nov 2026)

### v2.2.62 — Hook fix: hooks no longer exit with a syntax error under Git Bash on Windows; the inline path resolver no longer contains backslashes (Nov 2026)

### v2.2.61 — Merge upstream main (2026-09-07 through 2026-10-26). Local changes win conflicts: this repo keeps its own version; deleted translations and plan-prd / prp-* stay deleted; GateGuard stays off unless ECC_GATEGUARD=1 (Oct 2026)

### v2.2.60 — writing-code-comments: description cut to 1024 characters or fewer so Pi and other Agent Skills harnesses load it as is; the export script is found where `${CLAUDE_SKILL_DIR}` is not filled in; the skill validator warns on descriptions over 1024 characters (Oct 2026)

### v2.2.59 — fastapi-patterns and python-patterns: sample layouts now go business first, then layer (`user/` holds models, schemas, service, routes; shared infrastructure in `core/`), dropping top-level routers/, services/, and utils/ to match organizing-code (Oct 2026)

### v2.2.58 — New organizing-code skill: code is laid out by business, then layer, then use case; file names say their layer or their business, one name per concept, a file splits into a directory past 800 lines or at 3 use-case groups, subdomains become subpackages; Python rules (singular service) and a guard test whose allowlist only shrinks (Oct 2026)

### v2.2.57 — writing-code-comments: each front-end component gets its own picture, the page dimmed except the component, which is framed and tagged; nodes carry `<path>#<Component>` markers and a bundled script exports them; an OpenPencil editor that is already running is never stopped or changed (Oct 2026)

### v2.2.56 — writing-plans: the file-structure tree expands any directory with two or more changed files and folds a directory into the path only when it holds one; test files are left out (Oct 2026)

### v2.2.56 — writing-code-comments: complex flows are explained with a Mermaid diagram instead of prose or a numbered list; preview answers keep the mermaid fence (Oct 2026)

### v2.2.55 — writing-code-comments: preview paths stay relative to the repo root; a new board's title or note must name the component file so the next call reuses it (Oct 2026)

### v2.2.53 — writing-code-comments: preview calls write the doc or plain comment the range calls for; an existing OpenPencil page board is exported and reused, otherwise the page is drawn into docs/prototype, and the comment embeds the usual desktop board (Oct 2026)

### v2.2.52 — added clash-best-practices: residential exits, relays, split DNS, IPv4/IPv6/UDP validation, and mobile configuration export for Clash/Mihomo (Oct 2026)

### v2.2.51 — writing-code-comments: the code-reading preview calls it with <path>:<start>-<end>; the skill reads the code itself and answers with the comment body only (Oct 2026)

### v2.2.50 — writing-code-comments: does one thing, writes the comment from the code; never judges whether a comment should exist, deletes one, or changes code (Oct 2026)

### v2.2.49 — writing-code-comments: a comment talks about the code, never to the person who asked; a comment that should go is reported in the reply, not written into the file (Oct 2026)

### v2.2.48 — writing-code-comments: front-end component images are prototypes drawn from the code with OpenPencil (op), no running server needed (Oct 2026)

### v2.2.47 — writing-code-comments: names defined in or imported into the file are [Name] as in KDoc; code elsewhere is a full link (Oct 2026)

### v2.2.46 — writing-code-comments: every code name is a full link, same file included; a final pass checks every comment written (Oct 2026)

### v2.2.45 — writing-code-comments: front-end component comments embed a screenshot taken from an environment that is already running (Oct 2026)

### v2.2.44 — writing-code-comments: code elsewhere in the repo is linked as [name](path#Symbol), never by line number (Oct 2026)

### v2.2.43 — writing-code-comments: explain code in one plain sentence; rewrite comments from the code, not from the old comment (Oct 2026)

### v2.2.42 — prototypes start by asking Figma plugin or OpenPencil; OpenPencil is driven headless through the op CLI and checked as exported images (Oct 2026)

### v2.2.41 — writing-code-comments joins the plugin: comments explain why and pitfalls, and multi-branch functions get a ①②③ skeleton (Sep 2026)

### v2.2.40 — new wechat-developing skill: WeChat ecosystem field notes, one file per area, starting with 公众号 H5 share signing, the API IP whitelist, and ICP interception (Sep 2026)

### v2.2.39 — install resolution fixed: a dependency the target cannot take no longer drops the module that wants it; codex installs had been silently losing 76 skills (Sep 2026)

### v2.2.38 — the intake service's container build is fixed and live; the Dockerfile installs dependencies without treating the app as a package (Sep 2026)

### v2.2.37 — closing-custom-dev-deals ships an online intake service: the client fills three steps from one link, no documents changing hands (Sep 2026)

### v2.2.36 — the four-gate diagram switches to mermaid so it renders in the console and on GitHub (Sep 2026)

### v2.2.35 — the prototype settles on three bands: header, current state vs solution, and the demo workspace — with no open questions left on screen (Sep 2026)

### v2.2.34 — spawning-peer-sessions draws the line: naming a model means a peer session, never an in-process Agent subagent (Sep 2026)

### v2.2.33 — figma-plugin-prototyping keeps the canvas to the result: no critique columns, no design rationale layers (Sep 2026)

### v2.2.32 — closing-custom-dev-deals ships a prototype starter: one scene per screen (situation → pain → solution → clickable demo), and bans every timeline or savings promise from the prototype (Sep 2026)

### v2.2.31 — figma-plugin-prototyping asks after writing the plugin, and on a yes registers it with Figma Desktop and launches it (Sep 2026)

### v2.2.30 — spawning-peer-sessions skill added: open a peer session on demand (visible tab or headless), and get back the name that actually addresses it (Sep 2026)

### v2.2.29 — intake form output rules: write it in the working directory, ship a .docx the client can fill in, cover one phase only; release.sh no longer stalls on the English README (Sep 2026)

### v2.2.28 — closing-custom-dev-deals gains gate 0: when the client cannot say what they want, send the intake form before prototyping (Sep 2026)

### v2.2.27 — closing-custom-dev-deals gains a prototype recipe: prototypes are throwaway, stack and skeleton taken from the two live ones (Sep 2026)

### v2.2.26 — closing-custom-dev-deals vault sealed; the passphrase is typed into a native dialog the calling agent never sees (Sep 2026)

### v2.2.25 — closing-custom-dev-deals skill added (custom-dev deal flow: four gates, pricing guardrails, contract clauses); company figures kept in an encrypted vault (Sep 2026)

### v2.2.24 — console translation view renders the YAML head as a key/value table (Sep 2026)

### v2.2.23 — console keeps browser history: editor and tab changes are hash routes, so back / swipe-back works (Sep 2026)

### v2.2.22 — lightweb-fastapi-starter skill added; console front end split into a store, per-panel components, and template partials (Sep 2026)

### v2.2.21 — console static assets carry a content hash so a stale browser cache no longer hides new tabs (Sep 2026)

### v2.2.20 — dropped the upstream machine-translated agent mirrors (199 files); agents are now translated on demand from the console with a source_hash (Sep 2026)

### v2.2.19 — console Agent tab: browse the 68 bundled agents with their tools / model, edit and translate them (Sep 2026)

### v2.2.18 — `/console` command: opens the plugin console and shares one instance on port 8765 across sessions (Sep 2026)

### v2.2.17 — figma-plugin-prototyping skill: draw prototypes with a local Figma plugin + fake-document tests instead of the Figma MCP (Sep 2026)

### v2.2.16 — Hook false positive fixed: a quoted `git commit` inside a command no longer triggers the approval prompt (Sep 2026)

### v2.2.15 — bugsink skill + `/bugsink <url>` command, bugsink-cli vendored as a submodule under `skills/bugsink/bugsink-cli` (Sep 2026)

### v2.2.5 — plugin ships context7, searxng, firecrawl (Sep 2026)

### v2.2.4 — opencli browser replaces chrome-devtools MCP (Sep 2026)

Default MCP set is empty. Live browser work uses `opencli browser`.

### v2.2.3 — skill editor and zh-CN reading translations (Sep 2026)

Console can edit original SKILL.md files and store a Simplified Chinese reading copy under `skills/<id>/i18n/zh-CN.md`.

### v2.2.2 — grilling as requirements front door (Sep 2026)

Adds grilling as the front door for unsettled requirements, then hands off to PRD/plan skills.

### v2.2.1 — Rehberli Çoklu Harness Kurulumu (Ağu 2026)

Claude Code, Codex ve Kimi Code için incelenebilir çoklu harness kurulumu ve eşitlenmiş npm komut girişi eklendi.

### v2.1.0 — Ajan Harness İşletim Sistemi (Haz 2026)

2.0 hattının kararlı sürümü: 261 skill, control-pane altyapısı, MCP envanteri, worktree yaşam döngüsü servisi ve [Discord topluluğu](https://discord.gg/36yGMHGFbR).

### v2.0.0-rc.1 — Surface Sync, Operatör İş Akışları ve ECC 2.0 Alpha (Nis 2026)

- **Public surface canlı repo ile senkronlandı** — metadata, katalog sayıları, plugin manifest'leri ve kurulum odaklı dokümanlar artık gerçek OSS yüzeyiyle eşleşiyor.
- **Operatör ve dışa dönük iş akışları büyüdü** — `brand-voice`, `social-graph-ranker`, `customer-billing-ops`, `google-workspace-ops` ve ilgili operatör skill'leri aynı sistem içinde tamamlandı.
- **Medya ve lansman araçları** — `manim-video`, `remotion-video-creation` ve sosyal yayın yüzeyleri teknik anlatım ve duyuru akışlarını aynı repo içine taşıdı.
- **Framework ve ürün yüzeyi genişledi** — `nestjs-patterns`, daha zengin Codex/OpenCode kurulum yüzeyleri ve çapraz harness paketleme iyileştirmeleri repo'yu Claude Code dışına da taşıdı.
- **ECC 2.0 alpha repoda** — `ecc2/` altındaki Rust kontrol katmanı artık yerelde derleniyor ve `dashboard`, `start`, `sessions`, `status`, `stop`, `resume` ve `daemon` komutlarını sunuyor.
- **Ekosistem sağlamlaştırma** — AgentShield, ECC Tools maliyet kontrolleri, billing portal işleri ve web yüzeyi çekirdek plugin etrafında birlikte gelişmeye devam ediyor.

### v1.9.0 — Seçici Kurulum & Dil Genişlemesi (Mar 2026)

- **Seçici kurulum mimarisi** — `install-plan.js` ve `install-apply.js` ile manifest-tabanlı kurulum pipeline'ı, hedefli component kurulumu için. State store neyin kurulu olduğunu takip eder ve artımlı güncellemelere olanak sağlar.
- **6 yeni agent** — `typescript-reviewer`, `pytorch-build-resolver`, `java-build-resolver`, `java-reviewer`, `kotlin-reviewer`, `kotlin-build-resolver` dil desteğini 10 dile çıkarıyor.
- **Yeni skill'ler** — Deep learning iş akışları için `pytorch-patterns`, API referans araştırması için `documentation-lookup`, modern JS toolchain'leri için `bun-runtime` ve `nextjs-turbopack`, artı 8 operasyonel domain skill ve `mcp-server-patterns`.
- **Session & state altyapısı** — Query CLI ile SQLite state store, yapılandırılmış kayıt için session adapter'ları, kendini geliştiren skill'ler için skill evolution foundation.
- **Orkestrasyon iyileştirmesi** — Harness audit skorlaması deterministik hale getirildi, orkestrasyon durumu ve launcher uyumluluğu sağlamlaştırıldı, 5 katmanlı koruma ile observer loop önleme.
- **Observer güvenilirliği** — Throttling ve tail sampling ile memory patlaması düzeltmesi, sandbox erişim düzeltmesi, lazy-start mantığı ve re-entrancy koruması.
- **12 dil ekosistemi** — Mevcut TypeScript, Python, Go ve genel rule'lara Java, PHP, Perl, Kotlin/Android/KMP, C++ ve Rust için yeni rule'lar eklendi.
- **Topluluk katkıları** — Korece ve Çince çeviriler, security hook, biome hook optimizasyonu, video işleme skill'leri, operasyonel skill'ler, PowerShell installer, Antigravity IDE desteği.
- **CI sağlamlaştırma** — 19 test hatası düzeltmesi, katalog sayısı zorunluluğu, kurulum manifest validasyonu ve tam test suite yeşil.

### v1.8.0 — Harness Performans Sistemi (Mar 2026)

- **Harness-first release** — ECC artık açıkça bir agent harness performans sistemi olarak çerçevelendi, sadece bir config paketi değil.
- **Hook güvenilirlik iyileştirmesi** — SessionStart root fallback, Stop-phase session özetleri ve kırılgan inline one-liner'lar yerine script-tabanlı hook'lar.
- **Hook runtime kontrolleri** — `ECC_HOOK_PROFILE=minimal|standard|strict` ve `ECC_DISABLED_HOOKS=...` hook dosyalarını düzenlemeden runtime gating için.
- **Yeni harness command'ları** — `/harness-audit`, `/loop-start`, `/loop-status`, `/quality-gate`, `/model-route`.
- **NanoClaw v2** — Model routing, skill hot-load, session branch/search/export/compact/metrics.
- **Çapraz harness paritesi** — Claude Code, Cursor, OpenCode ve Codex app/CLI arasında davranış sıkılaştırıldı.
- **997 internal test geçiyor** — Hook/runtime refactor ve uyumluluk güncellemelerinden sonra tam suite yeşil.

[Tam değişiklik günlüğü için Releases bölümüne bakın](https://github.com/affaan-m/ECC/releases).

---

## Hızlı Başlangıç

2 dakikadan kısa sürede başlayın:

### Adım 1: Plugin'i Kurun

```bash
# Marketplace ekle
/plugin marketplace add https://github.com/affaan-m/ECC

# Plugin'i kur
/plugin install ecc@ecc
```

### Adım 2: Rule'ları Kurun (Gerekli)

> WARNING: **Önemli:** Claude Code plugin'leri `rule`'ları otomatik olarak dağıtamaz. Manuel olarak kurmalısınız:

```bash
# Önce repo'yu klonlayın
git clone https://github.com/affaan-m/ECC.git
cd ECC

# Bağımlılıkları kurun (paket yöneticinizi seçin)
npm install        # veya: pnpm install | yarn install | bun install

# macOS/Linux
./install.sh typescript    # veya python veya golang veya swift veya php
# ./install.sh typescript python golang swift php
# ./install.sh --target cursor typescript
# ./install.sh --target antigravity typescript
```

```powershell
# Windows PowerShell
.\install.ps1 typescript   # veya python veya golang veya swift veya php
# .\install.ps1 typescript python golang swift php
# .\install.ps1 --target cursor typescript
# .\install.ps1 --target antigravity typescript

# Yayımlanmış npm paketinin entry point'i de çapraz platform çalışır
npx ecc-universal install typescript
```

Manuel kurulum talimatları için `rules/` klasöründeki README'ye bakın.

### Adım 3: Kullanmaya Başlayın

```bash
# Bir command deneyin (plugin kurulumu namespace'li form kullanır)
/ecc:plan "Kullanıcı kimlik doğrulaması ekle"

# Manuel kurulum (Seçenek 2) daha kısa formu kullanır:
# /plan "Kullanıcı kimlik doğrulaması ekle"

# Mevcut command'ları kontrol edin
/plugin list ecc@ecc
```

**Bu kadar!** Artık 28 agent, 116 skill ve 59 command'a erişiminiz var.

---

## Çapraz Platform Desteği

Bu plugin artık **Windows, macOS ve Linux**'u tam olarak destekliyor, ana IDE'ler (Cursor, OpenCode, Antigravity) ve CLI harness'lar arasında sıkı entegrasyon ile birlikte. Tüm hook'lar ve script'ler maksimum uyumluluk için Node.js ile yeniden yazıldı.

### Paket Yöneticisi Algılama

Plugin, tercih ettiğiniz paket yöneticisini (npm, pnpm, yarn veya bun) otomatik olarak algılar, aşağıdaki öncelik sırasıyla:

1. **Ortam değişkeni**: `CLAUDE_PACKAGE_MANAGER`
2. **Proje config**: `.claude/package-manager.json`
3. **package.json**: `packageManager` alanı
4. **Lock dosyası**: package-lock.json, yarn.lock, pnpm-lock.yaml veya bun.lockb'den algılama
5. **Global config**: `~/.claude/package-manager.json`
6. **Fallback**: İlk mevcut paket yöneticisi

Tercih ettiğiniz paket yöneticisini ayarlamak için:

```bash
# Ortam değişkeni ile
export CLAUDE_PACKAGE_MANAGER=pnpm

# Global config ile
node scripts/setup-package-manager.js --global pnpm

# Proje config ile
node scripts/setup-package-manager.js --project bun

# Mevcut ayarı algıla
node scripts/setup-package-manager.js --detect
```

Veya Claude Code'da `/setup-pm` command'ını kullanın.

### Hook Runtime Kontrolleri

Sıkılığı ayarlamak veya belirli hook'ları geçici olarak devre dışı bırakmak için runtime flag'lerini kullanın:

```bash
# Hook sıkılık profili (varsayılan: standard)
export ECC_HOOK_PROFILE=standard

# Devre dışı bırakılacak hook ID'leri (virgülle ayrılmış)
export ECC_DISABLED_HOOKS="pre:bash:tmux-reminder,post:edit:typecheck"
```

---

## İçindekiler

Bu repo bir **Claude Code plugin'i** - doğrudan kurun veya component'leri manuel olarak kopyalayın.

```
ECC/
|-- .claude-plugin/   # Plugin ve marketplace manifest'leri
|   |-- plugin.json         # Plugin metadata ve component path'leri
|   |-- marketplace.json    # /plugin marketplace add için marketplace kataloğu
|
|-- agents/           # Delegation için 28 özel subagent
|   |-- planner.md           # Feature implementasyon planlama
|   |-- architect.md         # Sistem tasarım kararları
|   |-- tdd-guide.md         # Test-driven development
|   |-- code-reviewer.md     # Kalite ve güvenlik incelemesi
|   |-- security-reviewer.md # Güvenlik açığı analizi
|   |-- build-error-resolver.md
|   |-- e2e-runner.md        # Playwright E2E testing
|   |-- refactor-cleaner.md  # Ölü kod temizleme
|   |-- doc-updater.md       # Dokümantasyon senkronizasyonu
|   |-- docs-lookup.md       # Dokümantasyon/API arama
|   |-- chief-of-staff.md    # İletişim triajı ve taslaklar
|   |-- loop-operator.md     # Otonom loop çalıştırma
|   |-- harness-optimizer.md # Harness config ayarlama
|   |-- ve daha fazlası...
|
|-- skills/           # İş akışı tanımları ve domain bilgisi
|   |-- coding-standards/           # Dil en iyi uygulamaları
|   |-- backend-patterns/           # API, veritabanı, caching pattern'leri
|   |-- frontend-patterns/          # React, Next.js pattern'leri
|   |-- security-review/            # Güvenlik kontrol listesi
|   |-- tdd-workflow/               # TDD metodolojisi
|   |-- continuous-learning/        # Oturumlardan otomatik pattern çıkarma
|   |-- django-patterns/            # Django pattern'leri
|   |-- golang-patterns/            # Go deyimleri ve en iyi uygulamalar
|   |-- ve 100+ daha fazla skill...
|
|-- commands/         # Hızlı çalıştırma için slash command'lar
|   |-- tdd.md              # /tdd - Test-driven development
|   |-- plan.md             # /plan - Implementasyon planlama
|   |-- e2e.md              # /e2e - E2E test oluşturma
|   |-- code-review.md      # /code-review - Kalite incelemesi
|   |-- build-fix.md        # /build-fix - Build hatalarını düzelt
|   |-- ve 50+ daha fazla command...
|
|-- rules/            # Her zaman uyulması gereken kurallar (~/.claude/rules/ içine kopyalayın)
|   |-- README.md            # Yapı genel bakışı ve kurulum rehberi
|   |-- common/              # Dilden bağımsız prensipler
|   |   |-- coding-style.md    # Immutability, dosya organizasyonu
|   |   |-- git-workflow.md    # Commit formatı, PR süreci
|   |   |-- testing.md         # TDD, %80 coverage gereksinimi
|   |   |-- performance.md     # Model seçimi, context yönetimi
|   |   |-- patterns.md        # Tasarım pattern'leri
|   |   |-- hooks.md           # Hook mimarisi
|   |   |-- agents.md          # Ne zaman subagent'lara delege edilmeli
|   |   |-- security.md        # Zorunlu güvenlik kontrolleri
|   |-- typescript/          # TypeScript/JavaScript özel
|   |-- python/              # Python özel
|   |-- golang/              # Go özel
|   |-- swift/               # Swift özel
|   |-- php/                 # PHP özel
|
|-- hooks/            # Trigger-tabanlı otomasyonlar
|   |-- hooks.json                # Tüm hook'ların config'i
|   |-- memory-persistence/       # Session lifecycle hook'ları
|   |-- strategic-compact/        # Compaction önerileri
|
|-- scripts/          # Çapraz platform Node.js script'leri
|   |-- lib/                     # Paylaşılan yardımcılar
|   |-- hooks/                   # Hook implementasyonları
|   |-- setup-package-manager.js # Interaktif PM kurulumu
|
|-- mcp-configs/      # MCP server konfigürasyonları
|   |-- mcp-servers.json    # GitHub, Supabase, Vercel, Railway, vb.
```

---

## Hangi Agent'ı Kullanmalıyım?

Nereden başlayacağınızdan emin değil misiniz? Bu hızlı referansı kullanın:

| Yapmak istediğim... | Bu command'ı kullan | Kullanılan agent |
|---------------------|---------------------|------------------|
| Yeni bir feature planla | `/ecc:plan "Auth ekle"` | planner |
| Sistem mimarisi tasarla | `/ecc:plan` + architect agent | architect |
| Önce testlerle kod yaz | `/tdd` | tdd-guide |
| Yazdığım kodu incele | `/code-review` | code-reviewer |
| Başarısız bir build'i düzelt | `/build-fix` | build-error-resolver |
| End-to-end testler çalıştır | `/e2e` | e2e-runner |
| Güvenlik açıklarını bul | `/security-scan` | security-reviewer |
| Ölü kodu kaldır | `/refactor-clean` | refactor-cleaner |
| Dokümantasyonu güncelle | `/update-docs` | doc-updater |
| Go kodu incele | `/go-review` | go-reviewer |
| Python kodu incele | `/python-review` | python-reviewer |

### Yaygın İş Akışları

**Yeni bir feature başlatma:**
```
/ecc:plan "OAuth ile kullanıcı kimlik doğrulaması ekle"
                                              → planner implementasyon planı oluşturur
/tdd                                          → tdd-guide önce-test-yaz'ı zorunlu kılar
/code-review                                  → code-reviewer çalışmanızı kontrol eder
```

**Bir hatayı düzeltme:**
```
/tdd                                          → tdd-guide: hatayı yeniden üreten başarısız bir test yaz
                                              → düzeltmeyi uygula, testin geçtiğini doğrula
/code-review                                  → code-reviewer: regresyonları yakala
```

**Production'a hazırlanma:**
```
/security-scan                                → security-reviewer: OWASP Top 10 denetimi
/e2e                                          → e2e-runner: kritik kullanıcı akışı testleri
/test-coverage                                → %80+ coverage doğrula
```

---

## SSS

<details>
<summary><b>Hangi agent/command'ların kurulu olduğunu nasıl kontrol ederim?</b></summary>

```bash
/plugin list ecc@ecc
```

Bu, plugin'den mevcut tüm agent'ları, command'ları ve skill'leri gösterir.
</details>

<details>
<summary><b>Hook'larım çalışmıyor / "Duplicate hooks file" hatası alıyorum</b></summary>

Bu en yaygın sorundur. `.claude-plugin/plugin.json`'a bir `"hooks"` alanı **EKLEMEYİN**. Claude Code v2.1+ kurulu plugin'lerden `hooks/hooks.json`'ı otomatik olarak yükler. Açıkça belirtmek duplicate algılama hatalarına neden olur. Bkz. [#29](https://github.com/affaan-m/ECC/issues/29), [#52](https://github.com/affaan-m/ECC/issues/52), [#103](https://github.com/affaan-m/ECC/issues/103).
</details>

<details>
<summary><b>Context window'um küçülüyor / Claude context'ten tükeniyor</b></summary>

Çok fazla MCP server context'inizi tüketiyor. Her MCP tool açıklaması 200k window'unuzdan token tüketir, potansiyel olarak ~70k'ya düşürür.

**Düzeltme:** Kullanılmayan MCP'leri proje başına devre dışı bırakın:
```json
// Projenizin .claude/settings.json dosyasında
{
  "disabledMcpServers": ["supabase", "railway", "vercel"]
}
```

10'dan az MCP etkin ve 80'den az aktif tool tutun.
</details>

<details>
<summary><b>Sadece bazı component'leri kullanabilir miyim (örn. sadece agent'lar)?</b></summary>

Evet. Seçenek 2'yi (manuel kurulum) kullanın ve yalnızca ihtiyacınız olanı kopyalayın:

```bash
# Sadece agent'lar
cp ECC/agents/*.md ~/.claude/agents/

# Sadece rule'lar
cp -r ECC/rules/common ~/.claude/rules/common
```

Her component tamamen bağımsızdır.
</details>

<details>
<summary><b>Bu Cursor / OpenCode / Codex / Antigravity ile çalışır mı?</b></summary>

Evet. ECC çapraz platformdur:
- **Cursor**: `.cursor/` içinde önceden çevrilmiş config'ler. [Cursor IDE Desteği](../../README.md#cursor-ide-support) bölümüne bakın.
- **OpenCode**: `.opencode/` içinde tam plugin desteği. [OpenCode Desteği](../../README.md#opencode-support) bölümüne bakın.
- **Codex**: macOS app ve CLI için birinci sınıf destek. PR [#257](https://github.com/affaan-m/ECC/pull/257)'ye bakın.
- **Antigravity**: İş akışları, skill'ler ve `.agents/` içinde düzleştirilmiş rule'lar için sıkı entegre kurulum.
- **Claude Code**: Native — bu birincil hedeftir.
</details>

<details>
<summary><b>Yeni bir skill veya agent'a nasıl katkıda bulunurum?</b></summary>

[CONTRIBUTING.md](../../CONTRIBUTING.md)'ye bakın. Kısa versiyon:
1. Repo'yu fork'layın
2. `skills/your-skill-name/SKILL.md` içinde skill'inizi oluşturun (YAML frontmatter ile)
3. Veya `agents/your-agent.md` içinde bir agent oluşturun
4. Ne yaptığını ve ne zaman kullanılacağını açıklayan net bir açıklamayla PR gönderin
</details>

---

## Testleri Çalıştırma

Plugin kapsamlı bir test suite içerir:

```bash
# Tüm testleri çalıştır
node tests/run-all.js

# Bireysel test dosyalarını çalıştır
node tests/lib/utils.test.js
node tests/lib/package-manager.test.js
node tests/hooks/hooks.test.js
```

---

## Katkıda Bulunma

**Katkılar beklenir ve teşvik edilir.**

Bu repo bir topluluk kaynağı olmayı amaçlar. Eğer şunlara sahipseniz:
- Yararlı agent'lar veya skill'ler
- Akıllı hook'lar
- Daha iyi MCP konfigürasyonları
- İyileştirilmiş rule'lar

Lütfen katkıda bulunun! Rehber için [CONTRIBUTING.md](../../CONTRIBUTING.md)'ye bakın.

### Katkı Fikirleri

- Dile özel skill'ler (Rust, C#, Kotlin, Java) — Go, Python, Perl, Swift ve TypeScript zaten dahil
- Framework'e özel config'ler (Rails, FastAPI) — Django, NestJS, Spring Boot ve Laravel zaten dahil
- DevOps agent'ları (Kubernetes, Terraform, AWS, Docker)
- Test stratejileri (farklı framework'ler, görsel regresyon)
- Domain'e özel bilgi (ML, data engineering, mobile)

---

## Lisans

MIT - Özgürce kullanın, ihtiyaç duyduğunuz gibi değiştirin, yapabiliyorsanız geri katkıda bulunun.

---

**Bu repo size yardımcı olduysa yıldızlayın. Her iki rehberi de okuyun. Harika bir şey yapın.**
