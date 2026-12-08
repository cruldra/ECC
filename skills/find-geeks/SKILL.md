---
name: find-geeks
description: 发现技术宅 (Find the Geeks) — zero-conversation technical interview for recruiting. Deploys a download page plus an upload inbox on a VPS; candidates download a signed desktop client (a collector script on Linux) that summarizes their own machine (software & CLI, shell command counts & dotfiles, top browser domains & bookmarks), shows them the result, and uploads it only after they confirm. The recruiter pulls the result, adds the GitHub footprint, and scores the candidate by adding points per indicator, where 100 or more is excellent. Use when the user mentions 招聘, 技术面试, 技术宅, 面试采集, find geeks, or asks to set up the geek download page or score a candidate.
---

# Find the Geeks — 发现技术宅

全程无交流的技术面试。求职者在自己电脑上跑一个桌面客户端，统计结果先给他自己看，
他点确认后才上传到云端；招聘方取回结果，按指标逐项加分，累计到 100 分就是优秀线，配每项证据的报告。

指标分四块，逐项加分、总分不设上限（指标和分值见 `references/scoring-rubric.md`）：

1. **工具链广度与 CLI 功力** — 已装软件、包管理器、终端工具、多语言生态
2. **折腾与定制** — shell 历史规模与花样、dotfile 定制程度
3. **兴趣广度** — 浏览器历史域名分布、收藏夹（是否只逛 CRUD 文档站）
4. **公开足迹** — GitHub 仓库、star、账号年龄、近期活跃度

## 模式 A：部署（一次性，或换 VPS / 换域名时重跑）

```bash
bash scripts/deploy.sh            # 默认部署到 ssh 别名 chw-ecs 那台 VPS
```

deploy.sh 做三件事（细节见 `references/setup.md`）：

1. 把授权页（和 Linux 兜底采集脚本）放进 VPS 的 `/opt/geek-find/www`，由已有 Caddy 以
   `FG_DOMAIN` 对外提供（现网：<https://geek.ailoveworld.cn>）；主路径是候选人下载签名
   桌面客户端，采集逻辑编译在 Rust 二进制里，不再暴露脚本源码
2. 起 `geek-web.service`：发静态文件，并在 `POST /api/upload/<候选人ID>` 收上传结果，
   存进 `/opt/geek-find/inbox`（不在 www 里，外网读不到）
3. 把 VPS 和收件箱位置写到本机 `~/.config/find-geeks.env`

部署完把下载页 URL 发给招聘同事，由同事转给求职者。页面按浏览器标识认出
Windows / macOS / Linux，只给出这台电脑该下的那一个（认错了可以展开「不是这个系统？」换版本，
手机上会提示换电脑打开）。求职者打开客户端，填姓名和 GitHub 用户名，勾选面试协议后点「开始」；
客户端只做统计，跑完直接上传，不需要再确认。
Linux 没有客户端，下载采集脚本运行后把输出发给招聘方。
不需要求职者开远程登录，招聘方也不连他的电脑。

## 模式 B：取结果与打分（每个候选人一次，新会话执行）

收到"评估 <候选人ID>"这类指令时，按顺序执行：

1. **确认已上传**：

   ```bash
   bash scripts/list-geeks.sh <候选人ID>
   ```

   列出候选人 ID、名字、GitHub 用户名、系统和上传时间。
   列表里没有他 → 还没上传成功，让同事请他重新打开客户端跑一遍（失败时结果页有「重试上传」）。

2. **取回采集结果**（云端那份留在收件箱当档案，管理页随时能看）：

   ```bash
   bash scripts/pull-geek.sh <候选人ID>     # 输出 /tmp/geek-<id>-collect.txt
   ```

   文件开头的 `#SEC meta` 段有名字和 GitHub 用户名，格式见 `references/collection.md`。

3. **按指标表逐项加分**：照 `references/scoring-rubric.md` 从第 1 项往下加，每项附采集到的原始证据
   （例："第 3 项：170 个 brew formula，+10"）。累计到 100 分立刻停，判优秀，跳过第 4 步。

4. **不到 100 分时补 GitHub 足迹**（在招聘方这边跑，不经过候选人电脑），接着加第 14–18 项：

   ```bash
   bash scripts/fetch-github.sh <github用户名> > /tmp/geek-<id>-github.txt
   ```

   候选人填的是邮箱时，先用提交记录反查用户名（命令见 rubric）。
   报告格式照 rubric 里的模板：总分、档位、得分项与证据、没采到的段。

5. **销毁本机副本**（VPS 收件箱留档案，管理页可查）：

   ```bash
   rm -f /tmp/geek-<id>-collect.txt /tmp/geek-<id>-github.txt
   ```

## 文件地图

| 文件 | 用途 |
|------|------|
| `scripts/deploy.sh` | 模式 A：部署下载页、Linux 采集脚本和收件服务到 VPS |
| `scripts/list-geeks.sh` | 列出收件箱里已上传的候选人 |
| `scripts/pull-geek.sh` | 取回一个候选人的结果到本机，并删掉云端那份 |
| `scripts/collect-macos.sh` / `collect-linux.sh` | 输出格式的参照实现，`collect-linux.sh` 也是 Linux 兜底下载（客户端的采集器是 Rust，见 find-geeks-client `src-tauri/src/collect/`） |
| `scripts/fetch-github.sh` | GitHub 公开足迹采集（含名下全部仓库的自有仓库数和收到的 star） |
| `assets/index.html` | 下载页：按浏览器标识只给出这台电脑该下的客户端或 Linux 采集脚本 |
| `assets/geek-web.py` | VPS 上的网页与收件服务（只用 Python 标准库），含 `/admin` 管理页：候选人列表、上传时间和整份材料 |
| `references/setup.md` | 部署细节、排查、换域名 |
| `references/scoring-rubric.md` | 指标-得分表、档位、匿名校准样例与报告模板 |
| `references/collection.md` | 采集输出格式与各系统差异说明 |
