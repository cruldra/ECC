#!/usr/bin/env python3
"""技术宅面试的网页服务：发授权页和采集器，并收下候选人确认后上传的采集结果。

只用标准库，部署在 [Caddy](https://caddyserver.com) 后面，自己只听本机端口。
上传结果存进 `--inbox`，它不在 `--www` 里，所以外网读不到别人的结果。
"""

import argparse
import os
import re
from functools import partial
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

UPLOAD_PREFIX = "/api/upload/"
# 和授权页生成的候选人 ID 同一格式，也挡住 `../` 这类路径
ID_PATTERN = re.compile(r"^[a-z0-9][a-z0-9-]{2,63}$")
# 采集结果是几百行统计文本，512 KB 绰绰有余
MAX_UPLOAD_BYTES = 512 * 1024
# 收件箱满了就拒收，免得有人乱传把磁盘写满
MAX_INBOX_FILES = 500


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


def main():
    parser = argparse.ArgumentParser(description="技术宅面试网页服务")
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
