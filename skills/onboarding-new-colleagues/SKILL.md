---
name: onboarding-new-colleagues
description: 'Use when a new colleague joins the company and needs onboarding, or a colleague''s computer or Linux server must join the company Tailscale network: 新同事入职, 新人入职, 入职流程, 新来了个同事, 拉进内网, 给同事开内网, 生成入网脚本, 加入内网失败, 服务器加入内网. Step one is the network: the bundled scripts/tailscale-join/make.py asks the Tailscale API for a join key that works once and expires in 7 days and writes the file the colleague runs: a .bat to double-click on Windows, a .sh to run with bash in Terminal on a Mac, one line to paste as root on an Ubuntu or Debian server. Covers where the access token lives, what to send and what to tell the colleague, confirming the device with tailscale status, and every message the join file can print with its fix. Later onboarding steps are added to this skill as they are settled.'
---

# Onboarding New Colleagues

The company checklist for a new colleague. Do the steps in order and confirm each one before the next. Step 1 is joining the company Tailscale network; later steps are added here as they are settled.

## When to Use

- A new colleague joins (新同事入职, 新来了个同事).
- A colleague's computer, or a Linux server of theirs, must join the company network, for example to reach the production CPA at `http://100.93.67.4:8317`.
- A colleague ran a join file and it printed an error.

## How It Works

Before starting, ask two things, one question at a time:

- English name: a lowercase letter first, then lowercase letters, digits and hyphens, 2 to 31 characters in all, such as `zhangsan`. The computer shows up on the network as `staff-<name>`.
- Computer: Windows or Mac. If the colleague also has a Linux server to join (their own test server, say), ask for its name too.

### 1. Join the Tailscale network

`scripts/tailscale-join/make.py` asks Tailscale for a join key that works once and expires in 7 days, and fills it into a template to make the file the colleague runs; its docstring lists the three kinds of file. A colleague's computer gets the `tag:staff` tag and the name `staff-<name>`; a server gets `tag:server` and its name as given. What each tag may reach is set by the `grants` in the tailnet's access rules (<https://login.tailscale.com/admin/acls>).

#### Generate the file

The API access token is in the `## tailscale` section of `~/Sources/notes4/密钥.md`. Run from this skill's directory and hand the token over through process substitution, so it is never written to a file:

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

After the colleague sees the green 「完成，已经加入内网」, run on this machine:

```bash
tailscale status | grep staff-<name>
```

One line without `offline` means it joined (for a server, grep its own name). Then delete the file from `~/Desktop/加入内网`; its key is used up.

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

## Examples

- 「新来了个同事张三，用 Mac」: ask for the English name, get `zhangsan`, run `make.py zhangsan mac ~/Desktop/加入内网`, give the user `加入内网-zhangsan.sh` with the Mac instruction, and after the colleague reports 完成 run `tailscale status | grep staff-zhangsan`.
- 「lisi 的测试服也要连 CPA」: ask for the server's name, say `lisi-test`, run `make.py lisi-test server ~/Desktop/加入内网`, and have the line pasted as root on that server.
- 「同事说加入失败，文件可能已经用过或过期」: generate a new file for the same name and send it again.
