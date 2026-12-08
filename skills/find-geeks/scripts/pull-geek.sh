#!/usr/bin/env bash
# 把一个候选人的采集结果从 VPS 收件箱取到本机打分用；云端那份留着当档案，管理页 /admin 随时能看。
# 用法: bash pull-geek.sh <候选人ID>   输出本机文件路径 /tmp/geek-<ID>-collect.txt
set -euo pipefail
ENV_FILE="${HOME}/.config/find-geeks.env"
[[ -f "$ENV_FILE" ]] || { echo "缺 ${ENV_FILE}，先跑 deploy.sh"; exit 1; }
# shellcheck disable=SC1090
source "$ENV_FILE"
: "${FG_INBOX:?$ENV_FILE 缺 FG_INBOX，重跑 deploy.sh}"

ID="${1:?用法: bash pull-geek.sh <候选人ID>}"
# 和收件服务接受的 ID 同一格式，也保证拼进远程命令的路径安全
[[ "$ID" =~ ^[a-z0-9][a-z0-9-]{2,63}$ ]] || { echo "候选人ID 格式不对: $ID"; exit 1; }

OUT="/tmp/geek-$ID-collect.txt"
umask 077
if ! ssh "$FG_SSH" "cat $FG_INBOX/$ID.txt" > "$OUT" 2>/dev/null; then
  rm -f "$OUT"
  echo "收件箱里没有 ${ID}，先跑 list-geeks.sh 或打开管理页 /admin 看看"
  exit 1
fi
echo "$OUT"
