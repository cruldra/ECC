#!/usr/bin/env bash
# 候选人 Linux 采集器。授权页把它原样嵌进候选人下载的脚本，在候选人本机的子 bash 里运行。
# 输出 #SEC <段名> 分节纯文本，见 references/collection.md。只读，无副作用。
set -u
shopt -s nullglob

sec() { printf '#SEC %s\n' "$1"; }

# ---------- 1. 软件 ----------
sec software_apps
ls /usr/share/applications "$HOME/.local/share/applications" 2>/dev/null \
  | grep '\.desktop$' | sed 's/\.desktop$//' | sort -u

sec pkg_managers
if command -v dpkg-query >/dev/null; then echo "dpkg_count=$(dpkg-query -f '${Status}\n' -W 2>/dev/null | grep -c 'install ok installed' || true)"; fi
command -v rpm >/dev/null && echo "rpm_count=$(rpm -qa 2>/dev/null | wc -l)"
command -v pacman >/dev/null && echo "pacman_count=$(pacman -Q 2>/dev/null | wc -l)"
command -v snap >/dev/null && echo "snap_count=$(snap list 2>/dev/null | tail -n +2 | wc -l)"
command -v flatpak >/dev/null && echo "flatpak_count=$(flatpak list --app 2>/dev/null | wc -l)"
command -v brew >/dev/null && { echo "brew= present"; brew list --formula 2>/dev/null | wc -l | sed 's/^/brew_formula_count=/'; }

sec cli_tools
CLI_TOOLS="fzf fd bat rg jq gh atuin zoxide tmux zellij nvim vim emacs docker kubectl helm
terraform ansible mitmproxy ghidra ffmpeg deno bun uv ruff lazygit yazi just starship
sqlite3 psql redis-cli make cmake ninja gcc clang python3 node go rustc java dotnet"
for t in $CLI_TOOLS; do command -v "$t" >/dev/null 2>&1 && echo "$t"; done

sec toolchains
for d in .cargo .rustup go .gradle .android .pub-cache .bun .deno .nvm .pyenv .rbenv miniconda3 .local/share/virtualenvs .oh-my-zsh .vim .config/nvim .local/bin; do
  [[ -e "$HOME/$d" ]] && echo "$d"
done

# ---------- 2. shell 历史与定制 ----------
sec shell_history
for f in "$HOME/.zsh_history" "$HOME/.bash_history" \
         "$HOME/.local/share/fish/fish_history" "$HOME/.zsh_history.arch"; do
  [[ -f "$f" ]] && echo "history_file=$f lines=$(wc -l < "$f" | tr -d ' ')"
done
HIST_FILE="$HOME/.zsh_history"; [[ -f "$HIST_FILE" ]] || HIST_FILE="$HOME/.bash_history"
if [[ -f "$HIST_FILE" ]]; then
  echo "total_lines=$(wc -l < "$HIST_FILE" | tr -d ' ')"
  # LC_ALL=C 容忍历史里的非 UTF-8 字节
  (
  export LC_ALL=C
  sed -E 's/^: ?[0-9]+:[0-9]+;//' "$HIST_FILE" 2>/dev/null \
    | awk '{print $1}' | grep -vE '^$' | sort | uniq -c | sort -rn > /tmp/.geek-cmds 2>/dev/null || true
  )
  [[ -s /tmp/.geek-cmds ]] && {
    echo "unique_commands=$(wc -l < /tmp/.geek-cmds | tr -d ' ')"
    echo "top_commands:"; head -20 /tmp/.geek-cmds
    rm -f /tmp/.geek-cmds
  }
fi

sec dotfiles
for f in .zshrc .zprofile .bashrc .bash_profile .gitconfig .vimrc .ideavimrc \
         .tmux.conf .gemrc .curlrc .ssh/config .config/fish/config.fish; do
  [[ -f "$HOME/$f" ]] && echo "$f lines=$(wc -l < "$HOME/$f" 2>/dev/null | tr -d ' ')"
done
for d in "$HOME/.config"/*; do
  [[ -d "$d" ]] && echo ".config/$(basename "$d")"
done | head -40

# ---------- 3. 浏览器 ----------
sqlite_or_py() {
  local db="$1" q="$2" tmp
  tmp="/tmp/.geek-db-$$.sqlite"
  cp "$db" "$tmp" 2>/dev/null || { rm -f "$tmp"; return 0; }
  if command -v sqlite3 >/dev/null && sqlite3 "$tmp" 'limit 1' >/dev/null 2>&1; then
    sqlite3 "$tmp" "$q" 2>/dev/null
  elif command -v python3 >/dev/null; then
    python3 -c '
import sqlite3,sys
con=sqlite3.connect(sys.argv[1])
for row in con.execute(sys.argv[2]): print("|".join(str(x) for x in row))
' "$tmp" "$q" 2>/dev/null
  fi
  rm -f "$tmp"
}
# Chrome urls 表不一定有 host 列，从 url 里截主机名
HOST_SQL="select h, count(*) c from (select case when instr(url,'://')>0 then substr(substr(url,instr(url,'://')+3),1,case when instr(substr(url,instr(url,'://')+3),'/')>0 then instr(substr(url,instr(url,'://')+3),'/')-1 else length(substr(url,instr(url,'://')+3)) end) else url end as h from %TBL) group by h order by c desc limit 30"

top_domains() {
  sqlite_or_py "$1" "${HOST_SQL//%TBL/urls}" \
    | awk -F'|' '{gsub(/^www\./,"",$1); print $2" "$1}'
}

sec browser
CFG="$HOME/.config"
CHROME_DB=$(ls "$CFG"/google-Chrome/*/History "$CFG"/Chromium/*/History 2>/dev/null | head -1)
if [[ -n "$CHROME_DB" ]]; then
  echo "chrome=present"
  top_domains "$CHROME_DB" | sed 's/^/chrome: /' | head -15
  BM=$(dirname "$CHROME_DB")/Bookmarks
  if [[ -f "$BM" ]] && command -v python3 >/dev/null; then
    python3 - "$BM" <<'PY' 2>/dev/null | sed 's/^/chrome_bookmark: /'
import json,sys
d=json.load(open(sys.argv[1])); count=0
def walk(n):
    global count
    if n.get("type")=="url": count+=1
    for c in n.get("children",[]) or []: walk(c)
for v in (d.get("roots") or {}).values():
    if isinstance(v,dict): walk(v)
print(f"count={count}")
PY
  fi
fi
FF_DB=$(ls "$HOME/.mozilla/firefox"/*/default*.sqlite 2>/dev/null | head -1)
if [[ -n "$FF_DB" ]]; then
  echo "firefox=present"
  sqlite_or_py "$FF_DB" \
    "select host, count(*) c from moz_places group by host order by c desc limit 30" \
    | awk -F'|' '{gsub(/^www\./,"",$1); print $2" firefox:"$1}' | head -15
fi
exit 0