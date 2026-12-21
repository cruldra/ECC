---
name: onboarding-new-colleagues
description: 'Use when a new colleague joins the company and needs onboarding, when a colleague leaves and their access must be revoked, or when a colleague''s computer or Linux server must join the company Tailscale network: 新同事入职, 新人入职, 入职流程, 新来了个同事, 拉进内网, 给同事开内网, 生成入网脚本, 加入内网失败, 服务器加入内网, 给同事配 Claude Code, 发 CPA 密钥, 开 Gitea 账号, 同事离职, 收回权限. Four steps: join Tailscale with a one-time file from scripts/tailscale-join/make.py; issue their own credentials with scripts/staff-access.py (a production CPA key limited to the allowed models, firecrawl and searxng logins on the staff gateway, a Gitea account, an Alibaba Cloud key for the superwork handoff folder only); set up their Mac over SSH like the user''s (Claude Code with rules, plugins, MCP servers and Magpie memory; VS Code with superwork) using only their own credentials; verify. Offboarding revokes only that colleague''s credentials and device.'
---

# Onboarding New Colleagues

The company checklist for a new colleague. Do the steps in order and confirm each one before the next. Every credential a colleague gets is theirs alone, so revoking it when they leave touches nobody else.

## When to Use

- A new colleague joins (新同事入职, 新来了个同事).
- A colleague's computer, or a Linux server of theirs, must join the company network.
- A colleague needs Claude Code set up like the user's, or their own CPA key.
- A colleague leaves (同事离职): revoke their access.
- A colleague ran a join file and it printed an error.

## How It Works

Before starting, ask these, one question at a time:

- English name: a lowercase letter first, then lowercase letters, digits and hyphens, 2 to 31 characters in all, such as `zhangsan`. It names their device (`staff-<name>`), their searxng user and their CPA key remark.
- Chinese name, exactly as written (ask rather than guess the characters).
- Computer: Windows or Mac. If they also have a Linux server to join, ask for its name too.
- Models the user allows them on CPA, such as `gpt-6.2-sol`.

Secrets live in `~/Sources/notes4/密钥.md`: the Tailscale API token under `## tailscale`, the production CPA management key under `## cpa` › `### 正式服用的`. Hand them to scripts through process substitution and never print them. A masking regex that misses `-` or `_` has leaked a full key into the transcript before; read a key only into a variable, a file descriptor or a pipe.

### 1. Join the Tailscale network

`scripts/tailscale-join/make.py` asks Tailscale for a join key that works once and expires in 7 days, and fills it into a template to make the file the colleague runs; its docstring lists the three kinds of file. A colleague's computer gets the `tag:staff` tag and the name `staff-<name>`; a server gets `tag:server` and its name as given. What each tag may reach is set by the `grants` in the tailnet's access rules (<https://login.tailscale.com/admin/acls>).

#### Generate the file

Run from this skill's directory:

```bash
TS_API_TOKEN_FILE=<(awk '/^## tailscale/{f=1;next} f&&/^## /{exit} f&&/^tskey-api-/{print;exit}' ~/Sources/notes4/密钥.md) \
  scripts/tailscale-join/make.py <name> <win|mac|server> ~/Desktop/加入内网
```

It prints the path of the file it wrote. `HTTP Error 401` means the access token has expired (the current one runs until 2027-03-18): ask the user to create a new one at <https://login.tailscale.com/admin/settings/keys> and replace the old one in `密钥.md`.

#### Hand it over

The file carries the join key, so it goes to that colleague only. Give the user what to send and the instruction to pass on:

| Machine | Send | The colleague |
|---|---|---|
| Windows | the file `加入内网-<name>.bat` | double-clicks it, answers 「是」 when Windows asks to allow changes, and waits for the green 「完成」 |
| Mac | the file `加入内网-<name>.sh` | opens 「终端」, types `bash` and a space, drags the file into the window (save it to the desktop first if it will not drag), presses Return and types the login password (it does not show); on the system extension prompt clicks 「打开系统设置」 and turns Tailscale on, then clicks 「允许」 on the VPN prompt |
| Server | the single line inside `加入内网-<name>-服务器.txt` | pastes it as root; only Ubuntu and Debian are supported, and containers on that server may reach only the CPA |

The Mac script runs through `bash` rather than a double-click: a script received through a chat app loses its execute permission and macOS blocks it. A server gets a line to paste because copying a file onto it first is more work.

#### Confirm

After the colleague sees the green 「完成，已经加入内网」, run `tailscale status | grep staff-<name>` on this machine. One line without `offline` means it joined (for a server, grep its own name). Then delete the file from `~/Desktop/加入内网`; its key is used up.

#### What the colleague may see

| Message | Cause and fix |
|---|---|
| 这台电脑已经在内网里了，不用再操作 | It joined earlier. Go straight to Confirm. |
| 这台电脑正在使用另一个 Tailscale 网络 | The colleague is signed in to another tailnet and the file left it alone. Ask the user whether the colleague should sign out of it from the Tailscale menu and run the file again, or skip this machine. |
| 加入失败，文件可能已经用过或过期 | The key is used or past its 7 days. Generate a new file; the old key needs no cleanup. |
| 加入失败。如果刚才没有点允许，请再执行一次 | On a Mac the system extension or the VPN prompt was not allowed. The colleague turns Tailscale on in 「系统设置」 and runs the same file again; the key was not used. |
| 已经加入内网，但暂时连不上服务器 | Have the colleague restart the computer and try again. If it still fails, check that the `grants` rule from `tag:staff` to `tag:server` still lists `tcp:8317`. |
| 安装包的签名不对，已停止安装 | The download was cut short or tampered with. Run it again on another network; never skip the signature check. |

To try a changed Windows or Mac template on a real machine without joining, run the generated file with `TS_JOIN_DRYRUN=1`: it downloads the installer, checks its signature and stops.

### 2. Issue their own credentials

`scripts/staff-access.py add` issues three credentials at once and writes them to `<out>/<name>.json`, readable only by the user, never printing them:

- a production CPA key (`http://100.93.67.4:8317`), created through the cpa-secret-manager plugin with the remark `<中文名>（<name>）` and a model whitelist, so any other model gets a 403. The same name goes on the audit list of the staff-audit plugin through `cpa-plugins/staff-audit/staff.py` in the luffy-agent-platform repo (`LUFFY_REPO`, default `~/Sources/luffy-agent-platform`), which stores only the key's hash; from then on each new question they type is kept for 180 days, readable in the CPA admin page under 「插件 › 员工提问」. Colleagues already know their company use is recorded, so no separate notice;
- a firecrawl key and a searxng password on the staff gateway on the dify host (`100.107.222.118`: firecrawl on 13003, searxng on 18101). The gateway is Caddy in `/app/staff-gateway` there, built from `scripts/staff-gateway/`; each colleague is one line in each of its two lists. The `grants` let `tag:staff` reach only these two ports on dify, never firecrawl or searxng directly.

```bash
CPA_MANAGEMENT_KEY_FILE=<(awk '/^### 正式服用的/{f=1} f&&/^管理密钥:/{print $2;exit}' ~/Sources/notes4/密钥.md) \
  scripts/staff-access.py add <name> <中文名> <model,…> ~/Desktop/入职
```

`staff-access.py list` (same variable) shows every CPA key with its remark and allowed models, keys masked to four characters at each end, the gateway's list and the audit list. The shared key with no remark is the one production services use; leave it alone.

`staff-access.py gitea-add` creates their account on Gitea (<https://gitea.ailoveworld.cn>) with a random first password they must change at first login, and merges that password into the same `<name>.json`. Use the email of their commits, `git config --global user.email` on their Mac (read it over SSH in step 3, or ask them), so their commits link to the account. Which repositories they join is decided elsewhere, not here. The admin token is the `tea` login in `~/.config/tea/config.yml`:

```bash
GITEA_TOKEN_FILE=<(awk '/token:/{print $2; exit}' ~/.config/tea/config.yml) \
  scripts/staff-access.py gitea-add <name> <中文名> <email> ~/Desktop/入职
```

Give the user the first password to pass on privately, for example by copying it to the clipboard with `pbcopy` from the file rather than printing it.

`staff-access.py oss-add <name> <中文名> ~/Desktop/入职` gives superwork's session handoff storage a key of their own: it creates the Alibaba Cloud sub-account `staff-<name>` in the `luxiaofei` profile of the local `aliyun` CLI, attaches the custom policy `StaffSpxHandoff` (created on first use) that only reads and writes `luffy-agent-platform/spx-handoff/`, and merges the new AccessKey into `<name>.json`. That account also holds production buckets such as `luffy-secret` and the database dumps, so never hand a colleague a key with wider reach. Check a new key at least once: writing under `spx-handoff/` works, writing elsewhere in the bucket, listing the whole bucket and reading `luffy-secret` are all refused.

### 3. Set up Claude Code on their Mac

Ask the colleague to turn on 「系统设置 › 通用 › 共享 › 远程登录」 and to give the user their login password. `scripts/mac-ssh.exp` logs in once with the password, taken from the environment so it never appears in argv, and keeps the connection for two hours. Keep it a script file: the same logic inline in `expect -c` gets an eof right after the password and never connects. Over that connection, append the user's `~/.ssh/id_ed25519.pub` to their `~/.ssh/authorized_keys` (directory 700, file 600, no duplicate line), then add them to the user's `~/.ssh/config` like the other colleagues (back it up first), and from then on use `ssh <name>`:

```bash
ONBOARD_PW='<password>' expect scripts/mac-ssh.exp <user>@<tailscale-ip> /tmp/onboard/cm
# Host <name> / HostName <tailscale-ip> / User <user> / IdentityFile ~/.ssh/id_ed25519 / IdentitiesOnly yes
ssh -o BatchMode=yes <name> true   # key login works; close the password connection with ssh -O exit
R() { ssh <name> "zsh -lic '$1'"; }
```

Then, on their Mac:

1. Install what is missing: Claude Code (`npm install -g @anthropic-ai/claude-code`), `jq` and `bun` (`brew install jq oven-sh/bun/bun`; the status line needs both), Serena (`uv tool install --python 3.13 serena-agent`) and Magpie (`brew install --cask magpie`). GitHub downloads crawl from the colleague's network: if a cask stalls, download its zip on this machine, check it against the `sha256` in their `brew info --cask --json=v2 <cask>`, copy it to `~/Library/Caches/Homebrew/downloads/<sha256 of the URL>--<file name>` there and install again; Homebrew takes the cached file.
2. Write their settings: `scripts/staff-access.py claude-settings ~/.claude/settings.json <out>/<name>.json` prints a `settings.json` with the user's rules, hooks, status line and plugins, their own CPA key and models, and their own searxng and firecrawl credentials; the user's personal keys (Context7, Stitch) are left out. Copy it to their `~/.claude/settings.json` (mode 600) with `cp -L ~/.claude/CLAUDE.md`, `~/.claude/rules/*.md` and `~/.claude/claude-hud.json`.
3. Plugins: for each plugin in the user's `enabledPlugins`, `claude plugin marketplace add <owner/repo>` (the repos are in the user's `~/.claude/plugins/known_marketplaces.json`) and `claude plugin install <plugin>@<marketplace>`.
4. MCP servers: `claude mcp add -s user serena -- serena start-mcp-server --context=claude-code --project-from-cwd` and `claude mcp add -s user magpie-memory -- /Applications/magpie.app/Contents/MacOS/magpie mcp memory`. Set `web_dashboard_open_on_launch: false` in their `~/.serena/serena_config.yml` (back it up first): left empty, Serena opens a browser tab on every session. Plugin servers started with `npx` download on first use, and a download cut off on the colleague's network leaves a half-installed package in `~/.npm/_npx/<hash>/` that fails on every start (for context7, `ERR_MODULE_NOT_FOUND` for `hono/ws` in its `mcp-logs-plugin-ecc-context7` log under `~/Library/Caches/claude-cli-nodejs/`); delete that folder and start the server once by hand to download it again.
5. VS Code and superwork: install VS Code if missing (`brew install --cask visual-studio-code`), copy the newest `~/Sources/superwork/vscode/superpowers-vscode-clurdra-<version>.vsix` over and run `code --install-extension <file> --force` (the `code` command is `/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code`). Give superwork's handoff storage their own OSS key through the environment, never through the settings page: `scripts/staff-access.py superwork-env <out>/<name>.json` prints four `export SPX_HANDOFF_OSS_*` lines; pipe them over SSH into `~/.config/superwork/handoff-oss.env` (mode 600) and source that file from their `~/.zprofile`. VS Code started from the Dock reads the login shell's environment, so superwork (0.2.369 or later; these variables win over values typed in its settings page) sees them once VS Code starts again: if it is running, have the colleague quit it with ⌘Q and reopen it, rather than killing it remotely and losing unsaved work. Check with `zsh -lic env` that all four are set. Do not copy the user's own superwork settings: values such as the webhook name belong to the user's machine.
6. Model commands for superwork: superwork lists what it may start with `ai-profiles` (run through `zsh -ilc`, a table of command, CLI and model) and starts every session with one of those commands; without it, no session opens. `scripts/staff-access.py ai-profiles <out>/<name>.json` prints a zsh file with one claude command per allowed model, named as in the user's own `ai-profiles` (gpt-6.2-sol is `cc-gpt62`) so an issue handed between the two machines resumes with the same command; the first one is also superwork's default for new and review sessions. Pipe it into `~/.config/superwork/ai-profiles.zsh` and source that file from their `~/.zshrc`.
7. Magpie: `magpie provider add cpa url=http://100.93.67.4:8317/v1 responses=http://100.93.67.4:8317/v1 anthropic=http://100.93.67.4:8317 models=<model>`, then pipe their CPA key from their own `settings.json` into `magpie provider key cpa -`. The memory MCP needs Magpie running: `magpie autostart on` and `open -g -a /Applications/magpie.app --args tray`.

### 4. Verify

From a scratch folder on their Mac (delete it afterwards):

- `claude -p "只回复两个字：收到"` answers. The `unrecognized_model` warning before it is harmless.
- `zsh -ilc ai-profiles` prints the table, and its first command, run the same way with `-p "只回复两个字：收到"`, answers too.
- `claude -p` asked to search with searxng and scrape `https://example.com` with firecrawl, with `--allowedTools "mcp__plugin_ecc_searxng__*" "mcp__plugin_ecc_firecrawl__*"`, reports both results.
- `claude -p` asked to save a test memory and search for it, with `--allowedTools "mcp__magpie-memory__*"`, finds it; then forget the test memory.
- From their Mac, `nc -z` to `100.107.222.118` ports 3003 and 8101 fails: the raw services stay out of reach.
- The test question from the first check shows up for them under 「插件 › 员工提问」 in the CPA admin page (`http://100.93.67.4:8317/management.html`, which reads the admin key by itself; CPAMP on 18317 asks once for its own panel password).

Then delete `<out>/<name>.json` on this machine. Stitch and Tripo cannot be reached from the colleague's network, and Stitch would need their own key; tell the user rather than lending the user's.

### When a colleague leaves

1. `CPA_MANAGEMENT_KEY_FILE=<(…) GITEA_TOKEN_FILE=<(…) scripts/staff-access.py rm <name>` deletes their CPA key, takes them off the audit list (their recorded questions stay until the 180 days run out), deletes their two gateway lines and restarts the gateway, deletes their Alibaba Cloud sub-account with its key, and blocks their Gitea login; the Gitea account, their commits and issues stay. Check with `list`.
2. Delete `staff-<name>` (and any server of theirs) at <https://login.tailscale.com/admin/machines>, and their `Host <name>` entry from `~/.ssh/config`.

## Examples

- 「新来了个同事张三，用 Mac，只给 gpt-6.2-sol」: ask for the English name (`zhangsan`) and the Chinese characters, send `加入内网-zhangsan.sh` and wait for `staff-zhangsan` online, run `staff-access.py add zhangsan 张三 gpt-6.2-sol ~/Desktop/入职`, log in over SSH, read his git email and run `staff-access.py gitea-add zhangsan 张三 <email> ~/Desktop/入职`, set up Claude Code, run the four checks.
- 「lisi 的测试服也要连 CPA」: ask for the server's name, say `lisi-test`, run `make.py lisi-test server ~/Desktop/加入内网`, and have the line pasted as root on that server.
- 「张三离职了」: `staff-access.py rm zhangsan` with both token files, then delete `staff-zhangsan` in the Tailscale admin console.
