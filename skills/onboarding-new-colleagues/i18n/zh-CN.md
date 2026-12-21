---
name: onboarding-new-colleagues
description: '用于新同事入职、需要办理入职手续，同事离职、需要收回权限，或同事的电脑、Linux 服务器要加入公司 Tailscale 内网时：新同事入职, 新人入职, 入职流程, 新来了个同事, 拉进内网, 给同事开内网, 生成入网脚本, 加入内网失败, 服务器加入内网, 给同事配 Claude Code, 发 CPA 密钥, 同事离职, 收回权限。共四步，每步确认后再做下一步：用 scripts/tailscale-join/make.py 生成一次性入网文件加入 Tailscale 内网；用 scripts/staff-access.py 给同事开通他自己的正式服 CPA 密钥（只能用用户允许的模型），以及员工网关上他自己的 firecrawl 密钥和 searxng 密码；经 SSH 把他 Mac 上的 Claude Code 配成和用户一样（全局规则、插件、MCP 服务、Magpie 记忆），只用他自己的凭据；最后逐项验证。离职时只收回这一个人的凭据和设备，不动其他任何人的。'
locale: zh-CN
source_hash: 5865d3c74930fc9f192ebe904c386c37ed7ae75ace2ffaa805333237c63fa783
translated_at: 2026-12-21T05:04:41Z
translation_model: claude-opus-5-5
---

# 新同事入职

公司给新同事办入职的清单。按顺序做，每一步确认通过再做下一步。同事拿到的每样凭据都只属于他一个人，离职收回时不会影响其他任何人。

## 何时使用

- 新同事入职（新同事入职、新来了个同事）。
- 同事的电脑，或同事自己的 Linux 服务器要加入公司内网。
- 同事要把 Claude Code 配成和用户一样，或要一把自己的 CPA 密钥。
- 同事离职：收回他的权限。
- 同事运行入网文件后打印了报错。

## 工作方式

开始前问清以下几件事，一次只问一个：

- 英文名：小写字母开头，后面是小写字母、数字和连字符，总共 2 到 31 个字符，如 `zhangsan`。它会用作设备名（`staff-<英文名>`）、searxng 用户名和 CPA 密钥备注。
- 中文名，按本人写法（问清楚，不要猜字）。
- 电脑：Windows 还是 Mac。同事另有 Linux 服务器要入网时，再问服务器的名字。
- 用户允许他在 CPA 上用哪些模型，如 `gpt-6.2-sol`。

密钥都在 `~/Sources/notes4/密钥.md`：Tailscale 接口令牌在 `## tailscale`，正式服 CPA 管理密钥在 `## cpa` › `### 正式服用的`。用进程替换交给脚本，绝不打印。打码正则漏掉 `-` 或 `_` 时，曾把整把密钥打进对话记录；读密钥只读进变量、文件描述符或管道。

### 1. 加入 Tailscale 内网

`scripts/tailscale-join/make.py` 向 Tailscale 要一把只能用一次、7 天过期的入网密钥，填进模板，生成同事要运行的文件；三种文件见它的文件开头说明。同事电脑带 `tag:staff` 标签、名字是 `staff-<英文名>`；服务器带 `tag:server` 标签、名字照原样。每个标签能访问什么，由内网访问规则（<https://login.tailscale.com/admin/acls>）里的 `grants` 决定。

#### 生成文件

在本技能目录下执行：

```bash
TS_API_TOKEN_FILE=<(awk '/^## tailscale/{f=1;next} f&&/^## /{exit} f&&/^tskey-api-/{print;exit}' ~/Sources/notes4/密钥.md) \
  scripts/tailscale-join/make.py <英文名> <win|mac|server> ~/Desktop/加入内网
```

成功时打印生成的文件路径。报 `HTTP Error 401` 说明访问令牌过期（当前这把到 2027-03-18）：请用户到 <https://login.tailscale.com/admin/settings/keys> 新建一把，替换 `密钥.md` 里的旧令牌。

#### 交给同事

文件里带着入网密钥，只发给这位同事本人。把要发的东西和要转告的话交给用户：

| 机器 | 发什么 | 同事怎么做 |
|---|---|---|
| Windows | 文件 `加入内网-<英文名>.bat` | 双击运行，Windows 询问是否允许更改时点「是」，等出现绿色的「完成」 |
| Mac | 文件 `加入内网-<英文名>.sh` | 打开「终端」，输入 `bash` 和一个空格，把文件拖进终端窗口（拖不进去就先存到桌面再拖），回车，输入开机密码（输入时不显示）；弹出系统扩展提示时点「打开系统设置」把 Tailscale 打开，再在 VPN 提示上点「允许」 |
| 服务器 | `加入内网-<名字>-服务器.txt` 里唯一的那行文字 | 用 root 粘贴执行；只支持 Ubuntu 和 Debian，服务器上的容器只能访问 CPA |

Mac 的脚本用 `bash` 运行而不是双击：从聊天软件收到的脚本会丢掉执行权限，还会被 macOS 拦下。服务器发一行命令，是因为先把文件传上服务器更麻烦。

#### 确认

同事看到绿色的「完成，已经加入内网」后，在本机执行 `tailscale status | grep staff-<英文名>`。有一行且不带 `offline` 就是入网成功（服务器用它自己的名字查）。然后删掉 `~/Desktop/加入内网` 里的这份文件，里面的密钥已经用掉了。

#### 同事可能看到的提示

| 提示 | 原因和处理 |
|---|---|
| 这台电脑已经在内网里了，不用再操作 | 之前入过网，直接去「确认」。 |
| 这台电脑正在使用另一个 Tailscale 网络 | 同事登着别的 tailnet，文件没有动它。问用户：让同事从 Tailscale 菜单退出原账号后重新运行文件，还是这台机器不入网。 |
| 加入失败，文件可能已经用过或过期 | 密钥已用过或超过 7 天。重新生成一份；旧密钥不用清理。 |
| 加入失败。如果刚才没有点允许，请再执行一次 | Mac 上没允许系统扩展或 VPN 提示。同事在「系统设置」里打开 Tailscale 后再运行同一个文件；密钥没有用掉。 |
| 已经加入内网，但暂时连不上服务器 | 让同事重启电脑再试。还不行，检查 `tag:staff` 到 `tag:server` 的那条 `grants` 规则是否还有 `tcp:8317`。 |
| 安装包的签名不对，已停止安装 | 下载中断或被篡改。换个网络重新执行；绝不跳过签名检查。 |

改了 Windows 或 Mac 模板、想在真机上试又不想入网时，带 `TS_JOIN_DRYRUN=1` 运行生成的文件：它会下载安装包、检查签名，然后停下。

### 2. 开通他自己的凭据

`scripts/staff-access.py add` 一次开通三样凭据，写进只有用户自己能读的 `<输出目录>/<英文名>.json`，从不打印：

- 一把正式服 CPA（`http://100.93.67.4:8317`）密钥，经 cpa-secret-manager 插件生成，备注为 `<中文名>（<英文名>）`，带模型白名单，调别的模型一律返回 403；
- dify 主机（`100.107.222.118`）上员工网关的一把 firecrawl 密钥和一个 searxng 密码：firecrawl 走 13003，searxng 走 18101。网关是那台机器 `/app/staff-gateway` 下的 Caddy，用 `scripts/staff-gateway/` 搭建；每位同事在它的两个名单里各占一行。`grants` 只让 `tag:staff` 访问 dify 上这两个端口，访问不到 firecrawl 和 searxng 本身。

```bash
CPA_MANAGEMENT_KEY_FILE=<(awk '/^### 正式服用的/{f=1} f&&/^管理密钥:/{print $2;exit}' ~/Sources/notes4/密钥.md) \
  scripts/staff-access.py add <英文名> <中文名> <模型,…> ~/Desktop/入职
```

`staff-access.py list`（同样带这个变量）列出 CPA 上每把密钥的备注和允许的模型（密钥只露前后各 4 位），以及网关名单。没有备注的那把共用密钥是正式服业务在用的，不要动。

### 3. 配置他 Mac 上的 Claude Code

请同事打开「系统设置 › 通用 › 共享 › 远程登录」，并把开机密码告诉用户。用密码登录一次，本次会话里一直复用这条连接，不在他电脑上留下本机的密钥：

```bash
mkdir -p /tmp/onboard && chmod 700 /tmp/onboard
# expect 从环境变量取密码发出去，密码不会出现在命令行参数里
ONBOARD_PW='<password>' expect -c 'spawn ssh -o ControlMaster=yes -o ControlPath=/tmp/onboard/cm -o ControlPersist=2h -o PubkeyAuthentication=no <user>@<tailscale-ip> true; expect -re "(?i)password:" { send "$env(ONBOARD_PW)\r" }; expect eof'
R() { ssh -o ControlPath=/tmp/onboard/cm <user>@<tailscale-ip> "zsh -lic '$1'"; }
```

然后在他的 Mac 上：

1. 缺什么装什么：Claude Code（`npm install -g @anthropic-ai/claude-code`）、`jq` 和 `bun`（`brew install jq oven-sh/bun/bun`，状态栏要用到这两个）、Serena（`uv tool install --python 3.13 serena-agent`）和 Magpie（`brew install --cask magpie`）。同事那边的网络从 GitHub 下载很慢：某个 cask 卡住时，在本机下载它的 zip，用他那边 `brew info --cask --json=v2 <cask>` 里的 `sha256` 核对，复制到他那边的 `~/Library/Caches/Homebrew/downloads/<URL 的 sha256>--<文件名>`，再装一次；Homebrew 会直接用缓存里的文件。
2. 写他的设置：`scripts/staff-access.py claude-settings ~/.claude/settings.json <输出目录>/<英文名>.json` 打印一份 `settings.json`，带用户的规则、钩子、状态栏和插件，换成他自己的 CPA 密钥和模型，以及他自己的 searxng、firecrawl 凭据；用户的个人密钥（Context7、Stitch）不带过去。把它复制到他的 `~/.claude/settings.json`（权限 600），再复制 `cp -L ~/.claude/CLAUDE.md`、`~/.claude/rules/*.md` 和 `~/.claude/claude-hud.json`。
3. 插件：对用户 `enabledPlugins` 里的每个插件，先 `claude plugin marketplace add <owner/repo>`（仓库地址在用户的 `~/.claude/plugins/known_marketplaces.json` 里），再 `claude plugin install <插件>@<市场>`。
4. MCP 服务：`claude mcp add -s user serena -- serena start-mcp-server --context=claude-code --project-from-cwd`，以及 `claude mcp add -s user magpie-memory -- /Applications/magpie.app/Contents/MacOS/magpie mcp memory`。
5. Magpie：`magpie provider add cpa url=http://100.93.67.4:8317/v1 responses=http://100.93.67.4:8317/v1 anthropic=http://100.93.67.4:8317 models=<模型>`，再从他自己的 `settings.json` 取出 CPA 密钥，用管道传给 `magpie provider key cpa -`。记忆 MCP 要 Magpie 在运行：`magpie autostart on`，再 `open -g -a /Applications/magpie.app --args tray`。

### 4. 验证

在他 Mac 上的一个临时目录里做（做完删掉）：

- `claude -p "只回复两个字：收到"` 能回答。前面那行 `unrecognized_model` 提示不影响使用。
- 让 `claude -p` 用 searxng 搜索、用 firecrawl 抓取 `https://example.com`，带 `--allowedTools "mcp__plugin_ecc_searxng__*" "mcp__plugin_ecc_firecrawl__*"`，两项都报告成功。
- 让 `claude -p` 存一条测试记忆再搜出来，带 `--allowedTools "mcp__magpie-memory__*"`，能搜到；然后把这条测试记忆删掉。
- 从他的 Mac 用 `nc -z` 连 `100.107.222.118` 的 3003 和 8101 端口，连不上：原始服务他访问不到。

然后删掉本机的 `<输出目录>/<英文名>.json`，用 `ssh -o ControlPath=/tmp/onboard/cm -O exit <user>@<tailscale-ip>` 断开连接。同事的网络连不上 Stitch 和 Tripo，Stitch 还要他自己的密钥；如实告诉用户，不要把用户自己的借给他。

### 同事离职时

1. `CPA_MANAGEMENT_KEY_FILE=<(…) scripts/staff-access.py rm <英文名>` 删掉他的 CPA 密钥和网关里的两行，并重启网关。用 `list` 核对。
2. 在 <https://login.tailscale.com/admin/machines> 删掉 `staff-<英文名>`（以及他的服务器）。

## 示例

- 「新来了个同事张三，用 Mac，只给 gpt-6.2-sol」：问英文名（`zhangsan`）和中文名的写法，发 `加入内网-zhangsan.sh`，等 `staff-zhangsan` 在线，执行 `staff-access.py add zhangsan 张三 gpt-6.2-sol ~/Desktop/入职`，经 SSH 配好 Claude Code，跑完四项验证。
- 「lisi 的测试服也要连 CPA」：问服务器名字，比如 `lisi-test`，执行 `make.py lisi-test server ~/Desktop/加入内网`，让人用 root 在那台服务器上粘贴执行那行命令。
- 「张三离职了」：执行 `staff-access.py rm zhangsan`，再到 Tailscale 后台删掉 `staff-zhangsan`。
