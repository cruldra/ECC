---
name: onboarding-new-colleagues
description: '用于新同事入职、需要办理入职手续，或同事的电脑、Linux 服务器要加入公司 Tailscale 内网时：新同事入职, 新人入职, 入职流程, 新来了个同事, 拉进内网, 给同事开内网, 生成入网脚本, 加入内网失败, 服务器加入内网。第一步是入网：随附的 scripts/tailscale-join/make.py 向 Tailscale 接口要一把只能用一次、7 天过期的入网密钥，生成同事要运行的文件：Windows 双击运行的 .bat、Mac 在终端里用 bash 运行的 .sh、Ubuntu 或 Debian 服务器用 root 粘贴执行的一行命令。涵盖访问令牌放在哪、发什么和怎么跟同事说、用 tailscale status 确认设备，以及入网文件可能打印的每条提示和处理办法。后续入职步骤定下来后再补进本技能。'
locale: zh-CN
source_hash: 02bc267ccd5ad9af050f08678667b71abaab397d61be14e1ea6d4b45b843d5c6
translated_at: 2026-12-21T03:18:35Z
translation_model: claude-opus-5-5
---

# 新同事入职

公司给新同事办入职的清单。按顺序做，每一步确认通过再做下一步。第 1 步是加入公司 Tailscale 内网；后续步骤定下来后再补到这里。

## 何时使用

- 新同事入职（新同事入职、新来了个同事）。
- 同事的电脑，或同事自己的 Linux 服务器要加入公司内网，例如要访问正式服 CPA（`http://100.93.67.4:8317`）。
- 同事运行入网文件后打印了报错。

## 工作方式

开始前问清两件事，一次只问一个：

- 英文名：小写字母开头，后面是小写字母、数字和连字符，总共 2 到 31 个字符，如 `zhangsan`。电脑在内网里显示为 `staff-<英文名>`。
- 电脑：Windows 还是 Mac。同事另有 Linux 服务器（比如自己的测试服）也要入网时，再问服务器的名字。

### 1. 加入 Tailscale 内网

`scripts/tailscale-join/make.py` 向 Tailscale 要一把只能用一次、7 天过期的入网密钥，填进模板，生成同事要运行的文件；三种文件见它的文件开头说明。同事电脑带 `tag:staff` 标签、名字是 `staff-<英文名>`；服务器带 `tag:server` 标签、名字照原样。每个标签能访问什么，由内网访问规则（<https://login.tailscale.com/admin/acls>）里的 `grants` 决定。

#### 生成文件

接口访问令牌在 `~/Sources/notes4/密钥.md` 的「## tailscale」一节。在本技能目录下执行，用进程替换把令牌交给脚本，令牌不写进任何文件：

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

同事看到绿色的「完成，已经加入内网」后，在本机执行：

```bash
tailscale status | grep staff-<英文名>
```

有一行且不带 `offline` 就是入网成功（服务器用它自己的名字查）。然后删掉 `~/Desktop/加入内网` 里的这份文件，里面的密钥已经用掉了。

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

## 示例

- 「新来了个同事张三，用 Mac」：问英文名，得到 `zhangsan`，执行 `make.py zhangsan mac ~/Desktop/加入内网`，把 `加入内网-zhangsan.sh` 和 Mac 的操作说明交给用户；同事说完成后执行 `tailscale status | grep staff-zhangsan`。
- 「lisi 的测试服也要连 CPA」：问服务器名字，比如 `lisi-test`，执行 `make.py lisi-test server ~/Desktop/加入内网`，让人用 root 在那台服务器上粘贴执行那行命令。
- 「同事说加入失败，文件可能已经用过或过期」：用同一个名字重新生成一份再发。
