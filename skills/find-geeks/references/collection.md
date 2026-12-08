# 采集输出格式

三个采集器（`collect-macos.sh` / `collect-linux.sh` / `collect-windows.ps1`）
和 `fetch-github.sh` 输出同一种格式：`#SEC <段名>` 开头一节，节内是纯文本行。
候选人下载的脚本会在采集器输出前加一段 `#SEC meta`，整份一起上传。
打分时把整份采集文本当证据读，不需要严格解析。

## 段一览

| 段名 | 来源 | 内容 |
|------|------|------|
| `meta` | 授权页 | `id`、`name`、`github`、`client`（macos / linux / windows），`list-geeks.sh` 从这里读 |
| `software_apps` | 候选人机器 | 已装应用清单（.app / .desktop / 注册表 DisplayName） |
| `brew` / `pkg_managers` | 候选人机器 | 包管理器与安装数量（macOS 是 `brew`，Linux/Windows 是 `pkg_managers`） |
| `cli_tools` | 候选人机器 | 固定清单里命中的命令行工具，一行一个 |
| `toolchains` | 候选人机器 | 命中的语言生态目录（`.cargo`、`go`、`.gradle`…） |
| `shell_history` | 候选人机器 | 历史文件与行数、`total_lines`、`unique_commands`、top 20 高频命令 |
| `dotfiles` | 候选人机器 | 存在的配置文件及行数、`.config/` 下的目录名 |
| `browser` | 候选人机器 | 浏览器存在性、profile 数、top 域名（`访问次数 域名`）、收藏数与顶层文件夹 |
| `github_profile` 等 5 段 | 招聘方这边 | GitHub 资料、仓库、语言分布、近期事件、star 样本 |

## 各系统差异

- **Windows 浏览器历史**：`History` 是 sqlite 而 PowerShell 无内置读取器，
  只报告 `history_db=present`，域名分布缺失——打分时浏览器维度按其余证据降权判断，
  证据不足就在报告里注明"Windows 端浏览器历史未采集"。
- **Linux**：域名解析依赖 `sqlite3` 或 `python3`，两者都没有时 `browser` 节只有存在性。
- **macOS Safari**：受 TCC 限制可能读不到 `History.db`，读不到就静默缺失。
- **shell 历史**：只取首个单词作命令名统计，不上传命令原文，保护隐私。
- 采集器全部只读；候选人电脑上只落临时文件（`/tmp/.geek-cmds`、浏览器库副本、
  外壳脚本存结果的 `mktemp` 文件），脚本结束时删除。
- 上传内容就是候选人运行时在终端里看到的那份，一字不差。

## 打分输入清单（每个候选人）

```
/tmp/geek-<id>-collect.txt   ← pull-geek.sh 取回的上传结果（模式 B 第 2 步）
/tmp/geek-<id>-github.txt    ← fetch-github.sh 输出（模式 B 第 3 步）
```

两份都在，就按 rubric 打分；缺 GitHub 段时维度四按"无公开足迹"上限 10 分并在报告注明。
