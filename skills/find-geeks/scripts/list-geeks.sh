#!/usr/bin/env bash
# 列出 VPS 收件箱里已上传的候选人采集结果。用法: bash list-geeks.sh [候选人ID子串]
set -euo pipefail
ENV_FILE="${HOME}/.config/find-geeks.env"
[[ -f "$ENV_FILE" ]] || { echo "缺 ${ENV_FILE}，先跑 deploy.sh"; exit 1; }
# shellcheck disable=SC1090
source "$ENV_FILE"
: "${FG_INBOX:?$ENV_FILE 缺 FG_INBOX，重跑 deploy.sh}"

ssh "$FG_SSH" bash -s -- "$FG_INBOX" "${1:-}" <<'REMOTE' | column -t -s $'\t'
set -euo pipefail
# ssh 把参数拼成一条命令，空的过滤词会被丢掉，所以 $2 可能不存在
INBOX="$1"; FILTER="${2:-}"
shopt -s nullglob
rows=()
for f in "$INBOX"/*.txt; do
  id="$(basename "$f" .txt)"
  [[ -z "$FILTER" || "$id" == *"$FILTER"* ]] || continue
  # 名字和 GitHub 用户名取自上传内容开头的 #SEC meta 段
  name="$(sed -n 's/^name=//p' "$f" | head -1)"
  gh="$(sed -n 's/^github=//p' "$f" | head -1)"
  os="$(sed -n 's/^client=//p' "$f" | head -1)"
  rows+=("$id"$'\t'"$name"$'\t'"$gh"$'\t'"$os"$'\t'"$(date -r "$f" '+%m-%d %H:%M')")
done
if (( ${#rows[@]} == 0 )); then
  echo "（收件箱里没有${FILTER:+匹配 $FILTER 的}结果：候选人还没上传）"
  exit 0
fi
printf '候选人ID\t名字\tGitHub\t系统\t上传时间\n'
printf '%s\n' "${rows[@]}"
REMOTE
