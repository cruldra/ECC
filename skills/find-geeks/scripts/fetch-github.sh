#!/usr/bin/env bash
# 采集 GitHub 公开足迹，输出 #SEC 分节文本。用法: bash fetch-github.sh <login>
set -euo pipefail
LOGIN="${1:?用法: fetch-github.sh <github用户名>}"

api() { # api <path>；只负责拉 JSON，jq 过滤由调用方管道完成
  if command -v gh >/dev/null && gh auth status >/dev/null 2>&1; then
    gh api "$1"
  else
    curl -fsSL "https://api.github.com/$1"
  fi
}

echo "#SEC github_profile"
api "users/$LOGIN" | jq -r '
  "login=\(.login)", "public_repos=\(.public_repos)", "followers=\(.followers)",
  "following=\(.following)", "created_at=\(.created_at)",
  "bio=\(.bio // "")", "blog=\(.blog // "")", "company=\(.company // "")"' 2>/dev/null \
  || echo "error=profile fetch failed"

echo "#SEC github_summary"
# 名下全部仓库逐页拉完再统计：只看第一页会漏掉 100 个以后的仓库
all_repos() {
  local page=1 chunk
  while chunk="$(api "users/$LOGIN/repos?per_page=100&type=owner&page=$page")" \
    && [ "$(jq length <<<"$chunk")" -gt 0 ]; do
    jq -c '.[]' <<<"$chunk"
    page=$((page + 1))
  done
}
all_repos | jq -rs '
  [.[] | select(.fork | not)] as $own
  | "own_repos=\($own | length)", "forked_repos=\(length - ($own | length))",
    "stars_received=\([$own[].stargazers_count] | add // 0)"' 2>/dev/null \
  || echo "error=summary fetch failed"

echo "#SEC github_repos"
api "users/$LOGIN/repos?per_page=100&sort=pushed" | jq -r '
  (.[] | select(.fork == false)) as $r
  | "repo=\($r.name) stars=\($r.stargazers_count) forks=\($r.forks_count) lang=\($r.language // "n/a") pushed=\($r.pushed_at)"' 2>/dev/null | head -40 \
  || echo "error=repo fetch failed"

echo "#SEC github_languages"
api "users/$LOGIN/repos?per_page=100&sort=pushed" | jq -r '
  [.[] | select(.fork == false) | .language] | group_by(.) | map({lang: .[0], n: length})
  | sort_by(-.n) | .[] | "\(.lang)=\(.n)"' 2>/dev/null || true

echo "#SEC github_activity"
api "users/$LOGIN/events/public?per_page=100" | jq -r '
  [.[] | .type] | group_by(.) | map({t: .[0], n: length})
  | .[] | "\(.t)=\(.n)"' 2>/dev/null || echo "events=unavailable"

echo "#SEC github_starred"
api "users/$LOGIN/starred?per_page=100" | jq -r '
  "starred_sample_size=\(length)",
  (.[:20][] | "star=\(.full_name) lang=\(.language // "n/a")")' 2>/dev/null | head -25 || true