#!/usr/bin/env bash
# 把授权页、三个采集器和收件服务部署到 VPS，可重跑；候选人上传的结果收在 VPS 的收件箱，外网读不到。
# 用法: bash deploy.sh [ssh目标]   默认读 ~/.config/find-geeks.env 的 FG_SSH，否则 chw-ecs
set -euo pipefail

SKILL_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${HOME}/.config/find-geeks.env"
WEB_PORT=8899
REMOTE_DIR="/opt/geek-find"

if [[ -f "$ENV_FILE" ]]; then
  # shellcheck disable=SC1090
  source "$ENV_FILE"
fi
SSH_TARGET="${1:-${FG_SSH:-chw-ecs}}"
DOMAIN="${FG_DOMAIN:-}"
[[ -n "$DOMAIN" ]] || { echo "需要 FG_DOMAIN：候选人通过 https://<域名> 打开授权页并上传结果，先在 $ENV_FILE 写 FG_DOMAIN=<域名>"; exit 1; }

log() { printf '== %s\n' "$*"; }

log "上传授权页、采集器和收件服务到 $SSH_TARGET:$REMOTE_DIR"
ssh "$SSH_TARGET" "rm -rf $REMOTE_DIR/stage && mkdir -p $REMOTE_DIR/stage"
COPYFILE_DISABLE=1 tar --no-xattrs -czf - -C "$SKILL_DIR" \
    assets/index.html assets/geek-web.py \
    scripts/collect-macos.sh scripts/collect-linux.sh scripts/collect-windows.ps1 \
  | ssh "$SSH_TARGET" "tar -xzf - -C $REMOTE_DIR/stage"

ssh "$SSH_TARGET" bash -s -- "$REMOTE_DIR" "$WEB_PORT" <<'REMOTE'
set -euo pipefail
REMOTE_DIR="$1"; WEB_PORT="$2"; STAGE="$REMOTE_DIR/stage"
command -v python3 >/dev/null || { echo "VPS 缺 python3，起不了收件服务"; exit 1; }
# www 每次整体重建，旧版本留下的文件不会继续对外提供；inbox 在 www 之外，重部署不动它
# www 里只有采集器会重新发布；dl/client 里的客户端包由客户端仓库 publish.sh 传，重部署不动它
rm -f "$REMOTE_DIR/www/index.html" "$REMOTE_DIR/www/dl/collect-"*
mkdir -p "$REMOTE_DIR/www/dl" "$REMOTE_DIR/www/dl/client" "$REMOTE_DIR/inbox"
chmod 700 "$REMOTE_DIR/inbox"
install -m644 "$STAGE/assets/index.html" "$REMOTE_DIR/www/index.html"
install -m644 "$STAGE"/scripts/collect-* "$REMOTE_DIR/www/dl/"
install -m755 "$STAGE/assets/geek-web.py" "$REMOTE_DIR/geek-web.py"
rm -rf "$STAGE"
cat > /etc/systemd/system/geek-web.service <<EOF
[Unit]
Description=geek-find authorize page and upload inbox
After=network.target
[Service]
ExecStart=/usr/bin/python3 ${REMOTE_DIR}/geek-web.py --port ${WEB_PORT} --www ${REMOTE_DIR}/www --inbox ${REMOTE_DIR}/inbox
Restart=always
[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable geek-web.service >/dev/null
systemctl restart geek-web.service
systemctl is-active geek-web.service
REMOTE

log "写本机配置 $ENV_FILE"
mkdir -p "$(dirname "$ENV_FILE")"
cat > "$ENV_FILE" <<EOF
FG_SSH=$SSH_TARGET
FG_DOMAIN=$DOMAIN
FG_PAGE=https://$DOMAIN/
FG_INBOX=$REMOTE_DIR/inbox
EOF
chmod 600 "$ENV_FILE"

# 在 VPS 上经 Caddy 自测，绕开招聘方本机代理对这个域名的干扰
log "验证 https://$DOMAIN/ 能拿到授权页和采集器"
sleep 1
for path in / /dl/collect-macos.sh /dl/collect-linux.sh /dl/collect-windows.ps1; do
  code="$(ssh "$SSH_TARGET" "curl -s -o /dev/null -w '%{http_code}' --resolve $DOMAIN:443:127.0.0.1 https://$DOMAIN$path")"
  echo "$code $path"
  [[ "$code" == 200 ]] || { echo "授权页没部署好：$path 返回 $code"; exit 1; }
done
log "完成。授权页: https://$DOMAIN/"
