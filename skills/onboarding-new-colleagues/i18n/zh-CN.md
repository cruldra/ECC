---
name: onboarding-new-colleagues
description: '用于新同事入职、需要办理入职手续，同事离职、需要收回权限，或同事的电脑、Linux 服务器要加入公司 Tailscale 内网时：新同事入职, 新人入职, 入职流程, 新来了个同事, 拉进内网, 给同事开内网, 生成入网脚本, 加入内网失败, 服务器加入内网, 给同事配 Claude Code, 发 CPA 密钥, 开 Gitea 账号, 同事离职, 收回权限。共四步：用 scripts/tailscale-join/make.py 生成一次性文件加入 Tailscale；用 scripts/staff-access.py 开通他自己的凭据（只能用允许模型的正式服 CPA 密钥、员工网关上的 firecrawl 和 searxng 登录、Gitea 账号、只能访问 superwork 移交目录的阿里云密钥）；经 SSH 把他的 Mac 配成和用户一样（Claude Code 的规则、插件、MCP 服务和 Magpie 记忆；VS Code 和 superwork），只用他自己的凭据；逐项验证。离职时只收回这一个人的凭据和设备。'
locale: zh-CN
source_hash: 8ea2f74fc6fb74a862134d2dc250769c682fb6243321ef4b15b0167a8288e883
translated_at: 2026-12-21T06:34:11Z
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

- 一把正式服 CPA（`http://100.93.67.4:8317`）密钥，经 cpa-secret-manager 插件生成，备注为 `<中文名>（<英文名>）`，带模型白名单，调别的模型一律返回 403。同一个名字经路小飞仓库（`LUFFY_REPO`，默认 `~/Sources/luffy-agent-platform`）里的 `cpa-plugins/staff-audit/staff.py` 加进 staff-audit 插件的审计名单，名单只存密钥的哈希；此后他每次新输入的提问都保留 180 天，在 CPA 管理后台「插件 › 员工提问」里查看。同事已知道公司用途会被记录，不另行告知；
- dify 主机（`100.107.222.118`）上员工网关的一把 firecrawl 密钥和一个 searxng 密码：firecrawl 走 13003，searxng 走 18101。网关是那台机器 `/app/staff-gateway` 下的 Caddy，用 `scripts/staff-gateway/` 搭建；每位同事在它的两个名单里各占一行。`grants` 只让 `tag:staff` 访问 dify 上这两个端口，访问不到 firecrawl 和 searxng 本身。

```bash
CPA_MANAGEMENT_KEY_FILE=<(awk '/^### 正式服用的/{f=1} f&&/^管理密钥:/{print $2;exit}' ~/Sources/notes4/密钥.md) \
  scripts/staff-access.py add <英文名> <中文名> <模型,…> ~/Desktop/入职
```

`staff-access.py list`（同样带这个变量）列出 CPA 上每把密钥的备注和允许的模型（密钥只露前后各 4 位），以及网关名单和审计名单。没有备注的那把共用密钥是正式服业务在用的，不要动。

`staff-access.py gitea-add` 在 Gitea（<https://gitea.ailoveworld.cn>）上给他建账号，初始密码随机生成、首次登录必须修改，并把这个密码并进同一个 `<英文名>.json`。邮箱用他提交代码时用的那个，即他 Mac 上 `git config --global user.email` 的值（第 3 步经 SSH 读，或直接问他），这样他的提交才会关联到账号。拉他进哪些仓库不在这里管。管理员令牌就是 `~/.config/tea/config.yml` 里 `tea` 的登录：

```bash
GITEA_TOKEN_FILE=<(awk '/token:/{print $2; exit}' ~/.config/tea/config.yml) \
  scripts/staff-access.py gitea-add <英文名> <中文名> <邮箱> ~/Desktop/入职
```

把初始密码交给用户私下转给他，比如从文件里用 `pbcopy` 复制到剪贴板，不要打印出来。

`staff-access.py oss-add <英文名> <中文名> ~/Desktop/入职` 给 superwork 的会话移交存储开一把他自己的密钥：用本机 `aliyun` 命令行的 `luxiaofei` 配置建阿里云子账号 `staff-<英文名>`，挂上自定义策略 `StaffSpxHandoff`（第一次用时自动创建，只能读写 `luffy-agent-platform/spx-handoff/`），再把新的 AccessKey 并进 `<英文名>.json`。这个阿里云账号下还有 `luffy-secret`、数据库备份等正式服的桶，所以绝不能给同事范围更大的密钥。新密钥至少实测一次：写 `spx-handoff/` 下能成功；写桶里别的路径、列整个桶、读 `luffy-secret` 都被拒。

### 3. 配置他 Mac 上的 Claude Code

请同事打开「系统设置 › 通用 › 共享 › 远程登录」，并把开机密码告诉用户。`scripts/mac-ssh.exp` 用这个密码登录一次（密码从环境变量取，不会出现在命令行参数里），连接保持两小时。它必须是脚本文件：同样的逻辑写进 `expect -c`，发完密码就直接收到 eof，连接建不起来。经这条连接把用户的 `~/.ssh/id_ed25519.pub` 追加到他的 `~/.ssh/authorized_keys`（目录 700、文件 600，不重复追加），再照其他同事的写法把他加进用户的 `~/.ssh/config`（先备份），之后一律用 `ssh <英文名>`：

```bash
ONBOARD_PW='<password>' expect scripts/mac-ssh.exp <user>@<tailscale-ip> /tmp/onboard/cm
# Host <英文名> / HostName <tailscale-ip> / User <user> / IdentityFile ~/.ssh/id_ed25519 / IdentitiesOnly yes
ssh -o BatchMode=yes <英文名> true   # 确认免密登录可用，再用 ssh -O exit 关掉密码登录的那条连接
R() { ssh <英文名> "zsh -lic '$1'"; }
```

然后在他的 Mac 上：

1. 缺什么装什么：Claude Code（`npm install -g @anthropic-ai/claude-code`）、`jq` 和 `bun`（`brew install jq oven-sh/bun/bun`，状态栏要用到这两个）、Serena（`uv tool install --python 3.13 serena-agent`）和 Magpie（`brew install --cask magpie`）。同事那边的网络从 GitHub 下载很慢：某个 cask 卡住时，在本机下载它的 zip，用他那边 `brew info --cask --json=v2 <cask>` 里的 `sha256` 核对，复制到他那边的 `~/Library/Caches/Homebrew/downloads/<URL 的 sha256>--<文件名>`，再装一次；Homebrew 会直接用缓存里的文件。
2. 写他的设置：`scripts/staff-access.py claude-settings ~/.claude/settings.json <输出目录>/<英文名>.json` 打印一份 `settings.json`，带用户的规则、钩子、状态栏和插件，换成他自己的 CPA 密钥和模型，以及他自己的 searxng、firecrawl 凭据；用户的个人密钥（Context7、Stitch）不带过去。把它复制到他的 `~/.claude/settings.json`（权限 600），再复制 `cp -L ~/.claude/CLAUDE.md`、`~/.claude/rules/*.md` 和 `~/.claude/claude-hud.json`。
3. 插件：对用户 `enabledPlugins` 里的每个插件，先 `claude plugin marketplace add <owner/repo>`（仓库地址在用户的 `~/.claude/plugins/known_marketplaces.json` 里），再 `claude plugin install <插件>@<市场>`。
4. MCP 服务：`claude mcp add -s user serena -- serena start-mcp-server --context=claude-code --project-from-cwd`，以及 `claude mcp add -s user magpie-memory -- /Applications/magpie.app/Contents/MacOS/magpie mcp memory`。 在他的 `~/.serena/serena_config.yml` 里把 `web_dashboard_open_on_launch` 设成 `false`（先备份）：留空的话 Serena 每开一个会话就打开一个浏览器标签页。用 `npx` 启动的插件服务第一次用时才下载，同事网络下载中断会在 `~/.npm/_npx/<哈希>/` 留下装了一半的包，之后每次启动都失败（context7 的表现是 `~/Library/Caches/claude-cli-nodejs/` 下 `mcp-logs-plugin-ecc-context7` 日志里报 `hono/ws` 的 `ERR_MODULE_NOT_FOUND`）；删掉那个目录，手动启动一次服务重新下载。
5. VS Code 和 superwork：没装 VS Code 就装上（`brew install --cask visual-studio-code`），把最新的 `~/Sources/superwork/vscode/superpowers-vscode-clurdra-<版本>.vsix` 复制过去，执行 `code --install-extension <文件> --force`（`code` 命令在 `/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code`）。superwork 移交存储的 OSS 密钥用环境变量给，不走设置页面：`scripts/staff-access.py superwork-env <输出目录>/<英文名>.json` 打印四行 `export SPX_HANDOFF_OSS_*`，经 SSH 用管道写进他的 `~/.config/superwork/handoff-oss.env`（权限 600），再在他的 `~/.zprofile` 里引用这个文件。从程序坞启动的 VS Code 会读登录 shell 的环境变量，superwork（0.2.369 及以上；这四个变量优先于设置页面里填的值）在 VS Code 重新启动后就能用：VS Code 正开着的话，请同事用 ⌘Q 退出再打开，不要远程强行关掉，免得丢了没保存的文件。用 `zsh -lic env` 确认四个变量都在。不要复制用户自己的 superwork 设置：Webhook 名称这类值只属于用户自己的电脑。
6. superwork 用的模型命令：superwork 用 `ai-profiles`（经 `zsh -ilc` 执行，输出命令、CLI、模型三列的表）列出能用的命令，每个会话都用其中一条命令启动；没有它就开不了会话。`scripts/staff-access.py ai-profiles <输出目录>/<英文名>.json` 打印一个 zsh 文件，每个允许的模型一条 claude 命令，命令名和用户自己 `ai-profiles` 里的一致（gpt-6.2-sol 叫 `cc-gpt62`），这样工单在两台电脑之间移交时能按原命令恢复；排第一的命令也是 superwork 新会话和审查会话的默认。用管道写进他的 `~/.config/superwork/ai-profiles.zsh`，再在他的 `~/.zshrc` 里引用这个文件。
7. Magpie：`magpie provider add cpa url=http://100.93.67.4:8317/v1 responses=http://100.93.67.4:8317/v1 anthropic=http://100.93.67.4:8317 models=<模型>`，再从他自己的 `settings.json` 取出 CPA 密钥，用管道传给 `magpie provider key cpa -`。记忆 MCP 要 Magpie 在运行：`magpie autostart on`，再 `open -g -a /Applications/magpie.app --args tray`。

### 4. 验证

在他 Mac 上的一个临时目录里做（做完删掉）：

- `claude -p "只回复两个字：收到"` 能回答。前面那行 `unrecognized_model` 提示不影响使用。
- `zsh -ilc ai-profiles` 打印出那张表，用同样方式执行表里第一条命令加 `-p "只回复两个字：收到"`，也能回答。
- 让 `claude -p` 用 searxng 搜索、用 firecrawl 抓取 `https://example.com`，带 `--allowedTools "mcp__plugin_ecc_searxng__*" "mcp__plugin_ecc_firecrawl__*"`，两项都报告成功。
- 让 `claude -p` 存一条测试记忆再搜出来，带 `--allowedTools "mcp__magpie-memory__*"`，能搜到；然后把这条测试记忆删掉。
- 从他的 Mac 用 `nc -z` 连 `100.107.222.118` 的 3003 和 8101 端口，连不上：原始服务他访问不到。
- 第一项检查发的测试提问，出现在 CPA 管理后台（`http://100.93.67.4:8317/management.html`，会自动读管理密钥；18317 上的 CPAMP 第一次要填它自己的面板密码）「插件 › 员工提问」里他的名下。

然后删掉本机的 `<输出目录>/<英文名>.json`。同事的网络连不上 Stitch 和 Tripo，Stitch 还要他自己的密钥；如实告诉用户，不要把用户自己的借给他。

### 同事离职时

1. `CPA_MANAGEMENT_KEY_FILE=<(…) GITEA_TOKEN_FILE=<(…) scripts/staff-access.py rm <英文名>` 删掉他的 CPA 密钥，把他移出审计名单（已记的提问保留到 180 天期满），删掉网关里的两行并重启网关，删掉他的阿里云子账号及其 AccessKey，并禁止他登录 Gitea；Gitea 账号、提交和工单都保留。用 `list` 核对。
2. 在 <https://login.tailscale.com/admin/machines> 删掉 `staff-<英文名>`（以及他的服务器），并从 `~/.ssh/config` 删掉他的 `Host <英文名>` 条目。

## 示例

- 「新来了个同事张三，用 Mac，只给 gpt-6.2-sol」：问英文名（`zhangsan`）和中文名的写法，发 `加入内网-zhangsan.sh`，等 `staff-zhangsan` 在线，执行 `staff-access.py add zhangsan 张三 gpt-6.2-sol ~/Desktop/入职`，经 SSH 登录、读出他的 git 邮箱，执行 `staff-access.py gitea-add zhangsan 张三 <邮箱> ~/Desktop/入职`，配好 Claude Code，跑完四项验证。
- 「lisi 的测试服也要连 CPA」：问服务器名字，比如 `lisi-test`，执行 `make.py lisi-test server ~/Desktop/加入内网`，让人用 root 在那台服务器上粘贴执行那行命令。
- 「张三离职了」：带上两个令牌文件执行 `staff-access.py rm zhangsan`，再到 Tailscale 后台删掉 `staff-zhangsan`。
