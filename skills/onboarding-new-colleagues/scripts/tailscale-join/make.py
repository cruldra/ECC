#!/usr/bin/env python3
"""给同事的电脑或一台服务器生成加入 [Tailscale](https://tailscale.com) 内网的专属文件，入网后才能访问 CPA。

- `win`：同事的 Windows 电脑，生成双击运行的 `.bat`。
- `mac`：同事的 Mac，生成在终端里用 `bash` 运行的 `.sh`；从聊天软件收到的脚本会丢掉执行权限、双击会被 macOS 拦下，所以不做成双击运行。
- `server`：Linux 服务器（如同事的测试服），生成用 root 粘贴执行的一行命令；服务器上的容器只许连 CPA。

每份文件带一把只能用一次、7 天过期的密钥。同事电脑带 `tag:staff` 标签、名字前加 `staff-`，服务器带 `tag:server` 标签、名字照原样；能访问什么由 Tailscale 后台的规则决定。

用法: `TS_API_TOKEN_FILE=<放访问令牌的文件> make.py <英文名> <win|mac|server> [输出目录]`，访问令牌在 https://login.tailscale.com/admin/settings/keys 生成。
"""

from __future__ import annotations

import base64
import gzip
import json
import os
import re
import sys
import urllib.request
from dataclasses import dataclass
from pathlib import Path

HERE = Path(__file__).parent
API = "https://api.tailscale.com/api/v2/tailnet/-/keys"
EXPIRES_DAYS = 7
VALUES = {"__TAILNET__": "tail5aa848.ts.net", "__CPA_HOST__": "100.74.136.100", "__CPA_PORT__": "8317"}


@dataclass(frozen=True)
class Target:
    """一类要入网的机器：用哪个模板、打什么标签、在内网里叫什么、发出去的文件叫什么，以及是不是压成一行命令发。"""

    template: str
    tag: str
    hostname: str
    filename: str
    one_line: bool = False


TARGETS = {
    "win": Target("windows.bat.template", "tag:staff", "staff-{name}", "加入内网-{name}.bat"),
    "mac": Target("mac.sh.template", "tag:staff", "staff-{name}", "加入内网-{name}.sh"),
    "server": Target("server.sh.template", "tag:server", "{name}", "加入内网-{name}-服务器.txt", one_line=True),
}


def new_key(name: str, tag: str, token: str) -> str:
    """向 Tailscale 要一把只能用一次的入网密钥，用它入网的机器自动带上 `tag`。"""
    create = {"reusable": False, "ephemeral": False, "preauthorized": True, "tags": [tag]}
    body = {"description": f"join {name}", "expirySeconds": EXPIRES_DAYS * 86400, "capabilities": {"devices": {"create": create}}}
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    with urllib.request.urlopen(urllib.request.Request(API, json.dumps(body).encode(), headers), timeout=30) as resp:
        return json.load(resp)["key"]


def render(target: Target, name: str, key: str) -> tuple[str, bytes]:
    """把密钥和名字填进模板，返回文件名和内容。"""
    text = (HERE / target.template).read_text()
    for mark, value in {**VALUES, "__KEY__": key, "__NAME__": target.hostname.format(name=name)}.items():
        text = text.replace(mark, value)
    filename = target.filename.format(name=name)
    if filename.endswith(".bat"):
        return filename, text.replace("\n", "\r\n").encode()
    if not target.one_line:
        return filename, text.encode()
    packed = base64.b64encode(gzip.compress(text.encode(), mtime=0)).decode()
    # 服务器上粘贴一行就能执行，省得先把文件传上去
    return filename, f"bash -c \"$(echo {packed} | base64 -d | gunzip)\"\n".encode()


def main() -> int:
    """检查参数，生成文件并打印路径。"""
    if len(sys.argv) not in (3, 4) or sys.argv[2] not in TARGETS or not re.fullmatch(r"[a-z][a-z0-9-]{1,30}", sys.argv[1]):
        print(__doc__, file=sys.stderr)
        return 2
    name, target = sys.argv[1], TARGETS[sys.argv[2]]
    out = Path(sys.argv[3] if len(sys.argv) == 4 else ".")
    token = Path(os.environ["TS_API_TOKEN_FILE"]).read_text().strip()
    filename, data = render(target, name, new_key(name, target.tag, token))
    out.mkdir(parents=True, exist_ok=True)
    target = out / filename
    target.touch(mode=0o600)
    target.write_bytes(data)
    print(target)
    return 0


if __name__ == "__main__":
    sys.exit(main())
