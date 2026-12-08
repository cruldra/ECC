#!/usr/bin/env python3
"""技术宅检测的静态站 + 上传接收端（纯标准库）。

GET  → /opt/geek-find/www 下的静态文件（下载页与 frpc 二进制）
POST /api/upload → 表单字段 name、github、data；
     写入 /opt/geek-find/uploads/<github>-<时间戳>.txt，返回 JSON。
"""
import json
import os
import re
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs

WWW = "/opt/geek-find/www"
UPLOADS = "/opt/geek-find/uploads"
GITHUB_RE = re.compile(r"^[A-Za-z0-9-]{1,39}$")
MAX_BODY = 4 * 1024 * 1024  # 采集文本上限 4MB


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=WWW, **kwargs)

    def do_POST(self):
        if self.path != "/api/upload":
            self.send_error(404, "not found")
            return
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0 or length > MAX_BODY:
            self._json(400, {"ok": False, "error": "bad content-length"})
            return
        fields = parse_qs(self.rfile.read(length).decode("utf-8"), keep_blank_values=True)
        github = (fields.get("github") or [""])[0].strip()
        name = (fields.get("name") or [""])[0].strip()
        data = (fields.get("data") or [""])[0]
        if not GITHUB_RE.match(github) or not name or not data.strip():
            self._json(400, {"ok": False, "error": "name / github / data 必填"})
            return
        os.makedirs(UPLOADS, exist_ok=True)
        fname = f"{github}-{time.strftime('%Y%m%d-%H%M%S')}.txt"
        with open(os.path.join(UPLOADS, fname), "w", encoding="utf-8") as f:
            f.write(f"# name: {name}\n# github: {github}\n# uploaded: {time.strftime('%Y-%m-%d %H:%M:%S')}\n")
            f.write(data)
        self._json(200, {"ok": True, "file": fname})

    def _json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


if __name__ == "__main__":
    port = int(os.environ.get("GEEK_WEB_PORT", "8899"))
    ThreadingHTTPServer(("0.0.0.0", port), Handler).serve_forever()