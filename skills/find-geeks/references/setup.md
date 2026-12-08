# 部署细节

## 拓扑

```
求职者电脑                           VPS chw-ecs (47.94.11.46)                    招聘方 Mac
──────────                           ─────────────────────────                    ──────────
浏览器打开授权页   ──HTTPS──>  Caddy: geek.ailoveworld.cn (:443)
下载采集脚本       ──HTTPS──>    └> geek-web.service (127.0.0.1:8899)
跑脚本 → 看结果 → 输入 y            ├ 静态: /opt/geek-find/www（授权页、dl/ 采集器）
上传结果  ──HTTPS POST──>           └ 收件: /opt/geek-find/inbox/<id>.txt   <──ssh── list-geeks.sh / pull-geek.sh
```

- 现网部署在 **chw-ecs**（ssh 别名 `chw-ecs`）。`geek-web.service` 跑 `assets/geek-web.py`，
  只听 127.0.0.1:8899，对外只经 Caddy。
- 域名用 `geek.ailoveworld.cn`：`*.ailoveworld.cn` 有泛解析指向 chw-ecs，域名已备案。
  **不要用 cruldra.cn**：它没有在阿里云备案，阿里云会按 SNI 掐断 HTTPS 握手，
  国内宽带访问时 curl 报 TLS 错误，只有阿里云内网的机器能打开。
- 授权页是纯静态单文件：候选人 ID 和下载的脚本都在浏览器里生成。脚本 = 候选人信息
  （`#SEC meta`）+ 采集器原文 + "显示结果、问 y、上传"的外壳；上传地址取页面所在域名，换域名不用改页面。
- 收件规则（`geek-web.py`）：ID 只能是小写字母数字和 `-`；单次最多 512 KB；
  同一个 ID 只收一次（重复返回 409）；收件箱满 500 个文件就拒收；结果文件权限 600。
- 候选人 ID = 名字里的英文字母和数字（转小写；中文名取不出时用 GitHub 用户名）+ 6 位随机后缀，
  别人猜不到 ID，抢不了上传。

## deploy.sh 做了什么

1. 把 `assets/index.html`、`assets/geek-web.py` 和三个采集器打包传到 VPS。
2. 重建 `/opt/geek-find/www`（旧文件不会留下继续对外提供），建 `inbox/`（700）。
3. 写并重启 `geek-web.service`。
4. 写 `~/.config/find-geeks.env`：

   ```bash
   FG_SSH=chw-ecs
   FG_DOMAIN=geek.ailoveworld.cn
   FG_PAGE=https://geek.ailoveworld.cn/
   FG_INBOX=/opt/geek-find/inbox
   ```

5. 在 VPS 上经 Caddy 请求授权页和三个采集器，全部 200 才算部署成功。

Caddy 配置是这台机器上多个站点共用的，deploy.sh 不改它。第一次部署或换域名时手动加：

```
geek.ailoveworld.cn {
    import access_log
    reverse_proxy 127.0.0.1:8899
}
```

改完用下面的方式热加载（`caddy.service` 不支持 `systemctl reload`；
Caddyfile 用 `{env.CLOUDFLARE_API_TOKEN}`，校验前要先加载两份环境变量文件）：

```bash
ssh chw-ecs 'set -a; . /etc/caddy/alidns.env; . /etc/caddy/cloudflare.env; set +a;
  caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile &&
  caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile'
```

## 排查

| 症状 | 原因与处理 |
|------|-----------|
| `list-geeks.sh` 空列表 | 候选人还没跑完脚本或没输入 `y`；看 `ssh chw-ecs 'journalctl -u geek-web -n 50'` 有没有 POST |
| 候选人说"上传失败（HTTP 000）" | 他的网络连不上域名：先确认域名用的是已备案的；再让他用浏览器打开授权页试试 |
| 候选人说"这个编号已经上传过了" | 结果已收到，不用处理；要重传就让他回授权页重新生成脚本（会换新 ID） |
| 授权页打不开 | `ssh chw-ecs 'systemctl status geek-web caddy'`；DNS 是否还指向 47.94.11.46 |
| Windows 提示"禁止运行脚本" | 让他按页面上的命令运行：`powershell -ExecutionPolicy Bypass -File <脚本名>.ps1` |

## 换 VPS / 换域名

- 换机器：改 `FG_SSH` 指向新机器，新机器的 Caddy 加上面那段站点配置，DNS 指向它，重跑 `deploy.sh`。
- 换域名：Caddy 加一段反代到 `127.0.0.1:8899` 的站点（域名必须已备案），env 里 `FG_DOMAIN` 改新域名，重跑 `deploy.sh`。
