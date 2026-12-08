#!/usr/bin/env bash
# 把一个候选人的采集结果从 VPS 收件箱取到本机，取到后立刻删掉 VPS 上那份，数据只留一处。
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
  echo "收件箱里没有 ${ID}，先跑 list-geeks.sh 看看"
  exit 1
fi
ssh "$FG_SSH" "rm -f $FG_INBOX/$ID.txt"
echo "$OUT"
