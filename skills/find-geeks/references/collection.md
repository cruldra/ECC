# 采集输出格式

采集器（客户端里的 Rust `src-tauri/src/collect/`，和 ECC
`scripts/collect-*.{sh,ps1}` 参照实现）和 `fetch-github.sh` 输出同一种格式：
`#SEC <段名>` 开头一节，节内是纯文本行。客户端会在采集文本前加三行
`# name:` / `# github:` / `# uploaded:` 头，整份一起上传。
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
| `browser` | 候选人机器 | 浏览器存在性、profile 数、每个 profile 的 top 15 域名（`<浏览器>: 访问次数 域名`）、收藏夹（`<浏览器>_bookmark: count=<网址数> folders=<自建文件夹数>`，没有收藏文件就没有这行） |
| `github_profile` 等 5 段 | 招聘方这边 | GitHub 资料、仓库、语言分布、近期事件、star 样本 |

## 各系统差异

- **Windows shell 历史**：PowerShell、Git Bash，再加默认 WSL 发行版里的
  `~/.zsh_history` / `~/.bash_history` / fish 历史（路径带 `wsl:` 前缀），
  `total_lines` 和 top 命令取行数最多的那份。用 Windows 但主要在 WSL 里干活的人不会被低估。
- **Windows dotfiles**：“文档”目录按注册表里的真实位置找（可能在 D 盘或 OneDrive），
  报 PowerShell profile、Windows Terminal `settings.json`、`.gitconfig`、`.ssh\config`、`.wslconfig`。
- **Windows 浏览器**：只有客户端的 Rust 采集器解析 Chrome / Edge 域名；ECC 的
  `collect-windows.ps1` 参照实现仍只报 `history_db=present`，没有上面两项新增内容。
- **Linux 兜底脚本**：域名解析依赖 `sqlite3` 或 `python3`，两者都没有时 `browser` 节只有存在性；
  客户端的 Rust 采集器自带 sqlite，无此限制。
- **macOS Safari**：受 TCC 限制可能读不到 `History.db`，读不到就静默缺失。
- **shell 历史**：只取首个单词作命令名统计，不上传命令原文，保护隐私。
- 采集器全部只读；候选人电脑上只落临时文件（浏览器库副本），用完即删。
- 上传内容就是候选人运行时在终端里看到的那份，一字不差。

## 打分输入清单（每个候选人）

```
/tmp/geek-<id>-collect.txt   ← pull-geek.sh 取回的上传结果（模式 B 第 2 步）
/tmp/geek-<id>-github.txt    ← fetch-github.sh 输出（模式 B 第 3 步）
```

两份都在，就按 rubric 打分；缺 GitHub 段时维度四按"无公开足迹"上限 10 分并在报告注明。
