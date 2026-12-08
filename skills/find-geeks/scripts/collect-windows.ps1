# 候选人 Windows 采集器。授权页把它原样嵌进候选人下载的 .ps1，在候选人本机当脚本块运行。
# 输出 #SEC <段名> 分节纯文本，见 references/collection.md。只读，无副作用。

function Sec($name) { Write-Output "#SEC $name" }

# ---------- 1. 软件 ----------
Sec software_apps
$uninstallRoots = @(
  'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*',
  'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*',
  'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*'
)
Get-ItemProperty $uninstallRoots -ErrorAction SilentlyContinue |
  Where-Object { $_.DisplayName -and $_.SystemComponent -ne 1 } |
  Select-Object -ExpandProperty DisplayName | Sort-Object -Unique

Sec pkg_managers
foreach ($pm in 'choco','scoop','winget') {
  if (Get-Command $pm -ErrorAction SilentlyContinue) { Write-Output "$pm=present" }
}
if (Get-Command scoop -ErrorAction SilentlyContinue) {
  Write-Output ("scoop_apps=" + ((scoop list 2>$null | Measure-Object).Count))
}

Sec cli_tools
$cliTools = @(
  'fzf','fd','bat','rg','jq','gh','atuin','zoxide','tmux','neovim','vim','emacs',
  'docker','kubectl','helm','terraform','ansible','mitmproxy','ffmpeg','deno','bun',
  'uv','lazygit','yazi','just','starship','sqlite3','psql','redis-cli','make',
  'cmake','ninja','gcc','clang','python','node','go','rustc','java','dotnet','git','wsl'
)
foreach ($t in $cliTools) {
  if (Get-Command $t -ErrorAction SilentlyContinue) { Write-Output $t }
}

Sec toolchains
$toolchainDirs = @(
  "$env:USERPROFILE\.cargo", "$env:USERPROFILE\.rustup", "$env:USERPROFILE\go",
  "$env:USERPROFILE\.gradle", "$env:USERPROFILE\.android", "$env:USERPROFILE\.pub-cache",
  "$env:USERPROFILE\.bun", "$env:USERPROFILE\.deno", "$env:USERPROFILE\.nvm",
  "$env:USERPROFILE\scoop", "$env:ProgramData\chocolatey", "$env:USERPROFILE\.vim"
)
foreach ($d in $toolchainDirs) {
  if (Test-Path $d) { Write-Output (Split-Path $d -Leaf) }
}

# ---------- 2. shell 历史与定制 ----------
Sec shell_history
$histFiles = @(
  "$env:APPDATA\Microsoft\Windows\PowerShell\PSReadLine\ConsoleHost_history.txt",
  "$env:USERPROFILE\.bash_history"
)
foreach ($f in $histFiles) {
  if (Test-Path $f) {
    $n = (Get-Content $f | Measure-Object -Line).Lines
    Write-Output "history_file=$f lines=$n"
  }
}
$main = $histFiles | Where-Object { Test-Path $_ } | Sort-Object { (Get-Item $_).Length } | Select-Object -Last 1
if ($main) {
  Get-Content $main |
    ForEach-Object { ($_ -split '\s+')[0] } |
    Where-Object { $_ } |
    Group-Object | Sort-Object Count -Descending |
    ForEach-Object { "{0,7} {1}" -f $_.Count, $_.Name } |
    Select-Object -First 20 | ForEach-Object { Write-Output $_.Trim() }
}
if (Get-Command wsl -ErrorAction SilentlyContinue) {
  $wslHist = wsl -e bash -lc 'wc -l < ~/.bash_history 2>/dev/null || wc -l < ~/.zsh_history 2>/dev/null' 2>$null
  if ($wslHist) { Write-Output "wsl_history_lines=$($wslHist.Trim())" }
}

Sec dotfiles
$dotfiles = @(
  "$env:USERPROFILE\Documents\PowerShell\Microsoft.PowerShell_profile.ps1",
  "$env:USERPROFILE\Documents\WindowsPowerShell\Microsoft.PowerShell_profile.ps1",
  "$env:USERPROFILE\.gitconfig", "$env:USERPROFILE\.vimrc", "$env:USERPROFILE\.ssh\config"
)
foreach ($f in $dotfiles) {
  if (Test-Path $f) {
    $n = (Get-Content $f | Measure-Object -Line).Lines
    Write-Output "$f lines=$n"
  }
}
foreach ($d in (Get-ChildItem "$env:USERPROFILE\.config" -Directory -ErrorAction SilentlyContinue)) {
  Write-Output ".config/$($d.Name)"
}

# ---------- 3. 浏览器 ----------
Sec browser
$chromeBase = "$env:LOCALAPPDATA\Google\Chrome\User Data"
$edgeBase   = "$env:LOCALAPPDATA\Microsoft\Edge\User Data"
foreach ($pair in @(@('chrome',$chromeBase), @('edge',$edgeBase))) {
  $name = $pair[0]; $base = $pair[1]
  if (Test-Path $base) {
    $profiles = Get-ChildItem $base -Directory -ErrorAction SilentlyContinue |
      Where-Object { $_.Name -eq 'Default' -or $_.Name -like 'Profile *' }
    Write-Output "$name=present profiles=$($profiles.Count)"
    foreach ($p in $profiles) {
      $bm = Join-Path $p.FullName 'Bookmarks'
      if (Test-Path $bm) {
        try {
          $j = Get-Content $bm -Raw | ConvertFrom-Json
          $count = 0
          function Walk($node) {
            if ($node.type -eq 'url') { $script:count++ }
            foreach ($c in $node.children) { if ($c) { Walk $c } }
          }
          $script:count = 0
          foreach ($root in $j.roots.PSObject.Properties) {
            if ($root.Value.type) { Walk $root.Value }
          }
          Write-Output "${name}_bookmark: count=$($script:count)"
        } catch { Write-Output "${name}_bookmark: parse_error" }
      }
      # 历史库是 sqlite，无内置读取器；只报告存在性
      if (Test-Path (Join-Path $p.FullName 'History')) {
        Write-Output "${name}: history_db=present (domains not parsed on Windows)"
      }
    }
  }
}
if (Get-Command firefox -ErrorAction SilentlyContinue) { Write-Output "firefox=present" }