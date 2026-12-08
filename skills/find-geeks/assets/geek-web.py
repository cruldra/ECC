#!/usr/bin/env python3
"""华坤锦绣求职者面试的网页服务：发下载页和客户端，收候选人上传的采集结果，
并给招聘方提供一个管理页 `/admin` 看谁来过、什么时候来的、材料长什么样。

只用标准库，部署在 [Caddy](https://caddyserver.com) 后面，自己只听本机端口。
上传结果存进 `--inbox`，它不在 `--www` 里，所以外网读不到别人的结果——
`/admin` 是唯一能读到收件箱内容的口子。
"""

import argparse
import os
import re
from datetime import datetime
from functools import partial
from html import escape
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

UPLOAD_PREFIX = "/api/upload/"
ADMIN_PREFIX = "/admin/"
RAW_PREFIX = "/admin/raw/"
# 和授权页生成的候选人 ID 同一格式，也挡住 `../` 这类路径
ID_PATTERN = re.compile(r"^[a-z0-9][a-z0-9-]{2,63}$")
# 采集结果是几百行统计文本，512 KB 绰绰有余
MAX_UPLOAD_BYTES = 512 * 1024
# 收件箱满了就拒收，免得有人乱传把磁盘写满
MAX_INBOX_FILES = 500
# meta 段里管理页要展示的字段，和 list-geeks.sh 取的保持一致
META_FIELDS = ("name", "github", "client")

PAGE_STYLE = """
:root { color-scheme: light; }
body { margin:0; font:15px/1.6 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif; background:#f5f5f7; color:#1d1d1f; }
header { padding:20px 24px 12px; }
header h1 { margin:0; font-size:20px; }
header p { margin:6px 0 0; color:#86868b; font-size:13px; }
main { padding:0 24px 40px; max-width:960px; margin:0 auto; }
table { width:100%; border-collapse:collapse; background:#fff; border-radius:12px; overflow:hidden; box-shadow:0 1px 3px rgba(0,0,0,.08); }
th,td { text-align:left; padding:10px 14px; font-size:14px; border-bottom:1px solid #f0f0f2; }
th { background:#fafafa; color:#86868b; font-weight:600; font-size:12px; }
tr:last-child td { border-bottom:none; }
a { color:#0071e3; text-decoration:none; }
a:hover { text-decoration:underline; }
.empty { padding:32px; text-align:center; color:#86868b; background:#fff; border-radius:12px; }
.meta { color:#86868b; font-size:13px; margin:0 0 12px; }
pre { background:#fff; border-radius:12px; padding:16px; overflow-x:auto; font:12px/1.55 ui-monospace,Menlo,monospace; box-shadow:0 1px 3px rgba(0,0,0,.08); }
.back { display:inline-block; margin-bottom:14px; font-size:14px; }
"""


def read_meta(path: str) -> dict:
    """读采集结果开头 `#SEC meta` 段里的 name / github / client 字段。"""
    meta = {}
    with open(path, encoding="utf-8", errors="replace") as f:
        for line in f:
            if line.startswith("#SEC") and meta:
                break
            key, sep, value = line.partition("=")
            if sep and key in META_FIELDS:
                meta[key] = value.strip()
    return meta


def list_candidates(inbox: str) -> list:
    """收件箱全部候选人，按上传时间（文件 mtime）倒序。"""
    rows = []
    for name in os.listdir(inbox):
        if not name.endswith(".txt"):
            continue
        path = os.path.join(inbox, name)
        stat = os.stat(path)
        rows.append({
            "id": name[:-4],
            "mtime": stat.st_mtime,
            **read_meta(path),
        })
    rows.sort(key=lambda row: row["mtime"], reverse=True)
    return rows


def page(title: str, body: str) -> bytes:
    return (
        "<!doctype html><html lang=\"zh-CN\"><head><meta charset=\"utf-8\">"
        "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">"
        f"<title>{escape(title)}</title><style>{PAGE_STYLE}</style></head>"
        f"<body>{body}</body></html>"
    ).encode("utf-8")


class GeekHandler(SimpleHTTPRequestHandler):
    """静态文件照常发，`POST /api/upload/<id>` 存成收件箱里的 `<id>.txt`，同一个 ID 只收一次。"""

    def __init__(self, *args, inbox: str, **kwargs):
        self.inbox = inbox
        super().__init__(*args, **kwargs)

    def list_directory(self, path):
        self.send_error(HTTPStatus.NOT_FOUND)
        return None

    def do_POST(self):
        path = urlsplit(self.path).path
        if not path.startswith(UPLOAD_PREFIX):
            self.send_error(HTTPStatus.NOT_FOUND)
            return
        candidate_id = path[len(UPLOAD_PREFIX):]
        if not ID_PATTERN.match(candidate_id):
            self.send_error(HTTPStatus.BAD_REQUEST, "bad candidate id")
            return
        try:
            length = int(self.headers.get("Content-Length", ""))
        except ValueError:
            self.send_error(HTTPStatus.LENGTH_REQUIRED)
            return
        if not 0 < length <= MAX_UPLOAD_BYTES:
            self.send_error(HTTPStatus.REQUEST_ENTITY_TOO_LARGE)
            return
        if len(os.listdir(self.inbox)) >= MAX_INBOX_FILES:
            self.send_error(HTTPStatus.INSUFFICIENT_STORAGE)
            return
        body = self.rfile.read(length)
        target = os.path.join(self.inbox, candidate_id + ".txt")
        try:
            # O_EXCL：文件已存在就失败，别人拿同一个 ID 覆盖不了已收到的结果
            fd = os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        except FileExistsError:
            self.send_error(HTTPStatus.CONFLICT, "already uploaded")
            return
        with os.fdopen(fd, "wb") as f:
            f.write(body)
        self.send_response(HTTPStatus.CREATED)
        self.send_header("Content-Length", "0")
        self.end_headers()

    # ---- 管理页 ----

    def do_GET(self):
        path = urlsplit(self.path).path.rstrip("/")
        if path == "/admin":
            self._send(page("面试者管理", self._admin_body()))
            return
        if path.startswith(RAW_PREFIX):
            candidate_id = path[len(RAW_PREFIX):]
            target = os.path.join(self.inbox, candidate_id + ".txt")
            if ID_PATTERN.match(candidate_id) and os.path.isfile(target):
                self._send(page(f"材料 · {candidate_id}", self._raw_body(candidate_id, target)))
                return
            self.send_error(HTTPStatus.NOT_FOUND, "no such candidate")
            return
        super().do_GET()

    def _send(self, html: bytes):
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(html)))
        self.end_headers()
        self.wfile.write(html)

    def _admin_body(self) -> str:
        rows = list_candidates(self.inbox)
        head = (
            "<header><h1>面试者管理</h1>"
            "<p>候选人客户端上传的采集结果，按上传时间倒序。</p></header><main>"
        )
        if not rows:
            return head + "<div class=\"empty\">收件箱里还没有结果：候选人还没上传。</div></main>"
        table = (
            "<table><thead><tr><th>候选人</th><th>名字</th><th>GitHub</th>"
            "<th>系统</th><th>上传时间</th><th>材料</th></tr></thead><tbody>"
        )
        for row in rows:
            when = datetime.fromtimestamp(row["mtime"]).strftime("%Y-%m-%d %H:%M")
            table += (
                "<tr>"
                f"<td><a href=\"{RAW_PREFIX}{escape(row['id'])}\"><code>{escape(row['id'])}</code></a></td>"
                f"<td>{escape(row.get('name') or '—')}</td>"
                f"<td>{escape(row.get('github') or '—')}</td>"
                f"<td>{escape(row.get('client') or '—')}</td>"
                f"<td>{when}</td>"
                f"<td><a href=\"{RAW_PREFIX}{escape(row['id'])}\">查看</a></td>"
                "</tr>"
            )
        return head + table + "</tbody></table></main>"

    def _raw_body(self, candidate_id: str, path: str) -> str:
        meta = read_meta(path)
        when = datetime.fromtimestamp(os.stat(path).st_mtime).strftime("%Y-%m-%d %H:%M")
        with open(path, encoding="utf-8", errors="replace") as f:
            content = escape(f.read())
        return (
            "<header><h1>材料 · "
            f"{escape(candidate_id)}</h1></header><main>"
            f"<a class=\"back\" href=\"/admin\">← 返回列表</a>"
            f"<p class=\"meta\">名字 {escape(meta.get('name') or '—')} · "
            f"GitHub {escape(meta.get('github') or '—')} · "
            f"系统 {escape(meta.get('client') or '—')} · 上传于 {when}</p>"
            f"<pre>{content}</pre></main>"
        )


def main():
    parser = argparse.ArgumentParser(description="华坤锦绣求职者面试网页服务")
    parser.add_argument("--port", type=int, default=8899)
    parser.add_argument("--bind", default="127.0.0.1")
    parser.add_argument("--www", required=True, help="授权页和采集器所在目录")
    parser.add_argument("--inbox", required=True, help="上传结果的存放目录")
    args = parser.parse_args()
    os.makedirs(args.inbox, mode=0o700, exist_ok=True)
    handler = partial(GeekHandler, directory=args.www, inbox=args.inbox)
    ThreadingHTTPServer((args.bind, args.port), handler).serve_forever()


if __name__ == "__main__":
    main()
