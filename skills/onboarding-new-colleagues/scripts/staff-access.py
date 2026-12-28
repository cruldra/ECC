#!/usr/bin/env python3
"""给同事开通或收回公司服务的独立凭据，收回时只删这一个人的，不影响其他同事。

一位同事有四样凭据：
- 正式服 [CPA](https://github.com/router-for-me/CLIProxyAPI) 的调用密钥，由 cpa-secret-manager 插件记下备注「中文名（英文名）」和允许的模型，同名加进 staff-audit 插件的审计名单（路小飞仓库的 `cpa-plugins/staff-audit/staff.py`，仓库位置可用 `LUFFY_REPO` 改）；
- dify 上 staff-gateway 的 firecrawl 密钥（`fc-` 开头）；
- staff-gateway 的 searxng 用户名和密码（用户名就是英文名）；
- [Gitea](https://about.gitea.com) 账号（用户名就是英文名），首次登录必须改密码；拉进哪个项目不归这里管；
- superwork 会话移交用的阿里云 OSS AccessKey：子账号 `staff-<英文名>`，只能读写 `luffy-agent-platform` 桶的 `spx-handoff/`。

用法：
  CPA_MANAGEMENT_KEY_FILE=<放 CPA 管理密钥的文件> staff-access.py add <英文名> <中文名> <模型,…> [输出目录]
  GITEA_TOKEN_FILE=<放 Gitea 管理员令牌的文件> staff-access.py gitea-add <英文名> <中文名> <邮箱> [输出目录]
  staff-access.py oss-add <英文名> <中文名> [输出目录]
  CPA_MANAGEMENT_KEY_FILE=… [GITEA_TOKEN_FILE=…] staff-access.py rm <英文名>
  CPA_MANAGEMENT_KEY_FILE=… staff-access.py list
  staff-access.py ensure
  staff-access.py claude-settings <自己的 settings.json> <凭据文件>
  staff-access.py superwork-env <凭据文件>
  staff-access.py ai-profiles <凭据文件>

`add`、`gitea-add`、`oss-add` 把新凭据并进输出目录里只有自己能读的 `<英文名>.json`，从不打印；`claude-settings` 用它生成同事的 Claude Code `settings.json`，`superwork-env` 生成 superwork 移交存储的四行环境变量，`ai-profiles` 生成 superwork 开会话要用的模型命令清单（zsh 函数），都打印到标准输出，供经 SSH 直接写进同事电脑。
`rm` 还会删掉他的 OSS 子账号；给了 `GITEA_TOKEN_FILE` 时再禁止他登录 Gitea，账号和提交记录保留。OSS 用本机 `aliyun` 命令行的 `luxiaofei` 配置。`ensure` 给网关配置补上占位行。`CPA_URL`、`GITEA_URL` 可改成测试用的地址。
"""

from __future__ import annotations

import functools
import shlex
import shutil
import hashlib
import json
import os
import re
import secrets
import string
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path

CPA_URL = os.environ.get("CPA_URL", "http://100.74.136.100:8317")
GITEA_URL = os.environ.get("GITEA_URL", "https://gitea.ailoveworld.cn")
GATEWAY_SSH = "dify"
ALIYUN_PROFILE = "luxiaofei"
LUFFY_REPO = Path(os.environ.get("LUFFY_REPO", "~/Sources/luffy-agent-platform")).expanduser()
HANDOFF_ENDPOINT = "oss-cn-beijing.aliyuncs.com"
HANDOFF_BUCKET = "luffy-agent-platform"
HANDOFF_POLICY = "StaffSpxHandoff"
# superwork 只做这几件事：分片上传（小文件直接上传，并把对象设成私有）、下载、删除、放弃分片、按前缀列目录
HANDOFF_POLICY_DOCUMENT = {
    "Version": "1",
    "Statement": [
        {
            "Effect": "Allow",
            "Action": [
                "oss:PutObject", "oss:PutObjectAcl", "oss:GetObject", "oss:DeleteObject",
                "oss:InitiateMultipartUpload", "oss:UploadPart", "oss:CompleteMultipartUpload",
                "oss:AbortMultipartUpload", "oss:ListParts",
            ],
            "Resource": [f"acs:oss:*:*:{HANDOFF_BUCKET}/spx-handoff/*"],
        },
        {
            "Effect": "Allow",
            "Action": ["oss:ListObjects"],
            "Resource": [f"acs:oss:*:*:{HANDOFF_BUCKET}"],
            "Condition": {"StringLike": {"oss:Prefix": ["spx-handoff/*"]}},
        },
    ],
}
GATEWAY_ADDR = "100.107.222.118"
GATEWAY_CONF = "/app/staff-gateway/conf/Caddyfile"
NAME_RE = re.compile(r"[a-z][a-z0-9-]{1,30}")
FIRECRAWL_PLACEHOLDER = '\t\theader Authorization "Bearer -" # 占位：名单删空时匹配也不会变成放行全部\n'
SEARXNG_PLACEHOLDER_MARK = "# 占位："
# 同事走 CPA 用的不是 Claude 模型，这几项照抄自己在 CPA 上跑 GPT 的配置
CPA_CLIENT_ENV = {
    "ENABLE_CLAUDEAI_MCP_SERVERS": "false",
    "CLAUDE_CODE_DISABLE_AUTO_MEMORY": 1,
    "CLAUDE_CODE_ATTRIBUTION_HEADER": "0",
    "CLAUDE_CODE_MAX_OUTPUT_TOKENS": "16384",
}
MODEL_ENV = (
    "ANTHROPIC_MODEL",
    "ANTHROPIC_REASONING_MODEL",
    "ANTHROPIC_DEFAULT_HAIKU_MODEL",
    "ANTHROPIC_DEFAULT_SONNET_MODEL",
    "ANTHROPIC_DEFAULT_OPUS_MODEL",
    "ANTHROPIC_DEFAULT_FABLE_MODEL",
)


def remark_for(name: str, cn: str) -> str:
    """CPA 密钥的备注，带上英文名，收回时按它找到这个人的密钥。"""
    return f"{cn}（{name}）"


def keys_of(name: str, keys: list[str], items: list[dict]) -> list[str]:
    """从宿主密钥列表里挑出备注属于 `name` 的那些；`items` 是 cpa-secret-manager `/resolve` 按同样顺序返回的条目。"""
    return [key for key, item in zip(keys, items) if item.get("remark", "").endswith(f"（{name}）")]


def mask(key: str) -> str:
    """只露前后各 4 位，供列表显示。"""
    return f"{key[:4]}…{key[-4:]}"


def _block(lines: list[str], opener: str) -> tuple[int, int]:
    """找到以 `opener` 开头的块，返回它第一行之后和收尾 `}` 所在的行号。"""
    start = next(i for i, line in enumerate(lines) if line.strip() == opener) + 1
    end = next(i for i in range(start, len(lines)) if lines[i].strip() == "}")
    return start, end


def ensure_placeholders(text: str, placeholder_hash: str | None = None) -> str:
    """保证两个名单里都有一行没人能用的占位：firecrawl 的匹配条件删空会放行所有请求，searxng 的账号删空配置会失效。"""
    lines = text.splitlines(keepends=True)
    start, end = _block(lines, "@staff {")
    if not any("Bearer -\"" in line for line in lines[start:end]):
        lines.insert(start, FIRECRAWL_PLACEHOLDER)
    start, end = _block(lines, "basic_auth {")
    if not any(SEARXNG_PLACEHOLDER_MARK in line for line in lines[start:end]):
        if placeholder_hash is None:
            raise ValueError("searxng 名单缺少占位行，需要提供一个占位哈希")
        lines.insert(start, f"\t\t_ {placeholder_hash} {SEARXNG_PLACEHOLDER_MARK}没人知道密码，名单删空时配置仍然有效\n")
    return "".join(lines)


def staff_in(text: str) -> list[str]:
    """网关配置里 searxng 名单上的英文名，占位不算。"""
    lines = text.splitlines()
    start, end = _block(lines, "basic_auth {")
    return [line.split()[0] for line in lines[start:end] if line.split() and line.split()[0] != "_"]


def add_staff(text: str, name: str, cn: str, firecrawl_key: str, password_hash: str) -> str:
    """在网关配置的两个名单末尾各加这个人一行。"""
    if name in staff_in(text):
        raise ValueError(f"{name} 已经在网关名单里")
    lines = text.splitlines(keepends=True)
    _, end = _block(lines, "@staff {")
    lines.insert(end, f'\t\theader Authorization "Bearer {firecrawl_key}" # {name} {cn}\n')
    _, end = _block(lines, "basic_auth {")
    lines.insert(end, f"\t\t{name} {password_hash} # {cn}\n")
    return "".join(lines)


def remove_staff(text: str, name: str) -> str:
    """从网关配置的两个名单里删掉这个人的行，只看这两个块，占位行保留。"""
    lines = text.splitlines(keepends=True)
    start, end = _block(lines, "@staff {")
    lines[start:end] = [line for line in lines[start:end] if line.split("# ", 1)[-1].split(" ")[0] != name]
    start, end = _block(lines, "basic_auth {")
    lines[start:end] = [line for line in lines[start:end] if line.split()[:1] != [name]]
    return "".join(lines)


def build_settings(boss: dict, creds: dict) -> dict:
    """照自己的 Claude Code 设置生成同事的：规则、钩子、状态栏和插件照搬，模型和各项凭据换成他自己的，自己的个人密钥一律不带。"""
    model = f"{creds['models'][0]}[1m]"
    personal = re.compile(r"(KEY|TOKEN|SECRET|PASSWORD)$")
    replaced = {"SEARXNG_URL", "FIRECRAWL_API_URL"}
    env = {k: v for k, v in boss.get("env", {}).items() if not personal.search(k) and k not in replaced}
    env.update(CPA_CLIENT_ENV)
    env.update(
        {
            "ANTHROPIC_BASE_URL": CPA_URL,
            "ANTHROPIC_AUTH_TOKEN": creds["cpa_key"],
            **{k: model for k in MODEL_ENV},
            "SEARXNG_URL": f"http://{creds['name']}:{creds['searxng_password']}@{GATEWAY_ADDR}:18101",
            "FIRECRAWL_API_URL": f"http://{GATEWAY_ADDR}:13003",
            "FIRECRAWL_API_KEY": creds["firecrawl_key"],
        }
    )
    out = {"env": env, "model": model, "includeCoAuthoredBy": False, "effortLevel": "xhigh"}
    permissions = boss.get("permissions", {})
    out["permissions"] = {k: permissions[k] for k in ("allow", "deny") if k in permissions}
    for key in ("skillOverrides", "hooks", "extraKnownMarketplaces"):
        if key in boss:
            out[key] = boss[key]
    out["enabledPlugins"] = {k: True for k, v in boss.get("enabledPlugins", {}).items() if v}
    if "statusLine" in boss:
        # 自己机器上 jq、bun 的绝对路径到别人的 Mac 上不存在，改成按 PATH 找
        command = re.sub(r"/usr/bin/jq\b", "jq", boss["statusLine"]["command"])
        command = re.sub(r'"?/Users/[^/"]+/[^"\s]*/bun"?', "bun", command)
        out["statusLine"] = {**boss["statusLine"], "command": command}
    return out


@functools.cache
def management_key() -> str:
    """读一次 CPA 管理密钥；`CPA_MANAGEMENT_KEY_FILE` 常是只能读一次的进程替换。"""
    return Path(os.environ["CPA_MANAGEMENT_KEY_FILE"]).read_text().strip()


def superwork_env(creds: dict) -> str:
    """superwork 移交存储的四个环境变量，写成 shell 能 `source` 的 `export` 行。"""
    pairs = [
        ("SPX_HANDOFF_OSS_ENDPOINT", creds["oss_endpoint"]),
        ("SPX_HANDOFF_OSS_BUCKET", creds["oss_bucket"]),
        ("SPX_HANDOFF_OSS_ACCESS_KEY_ID", creds["oss_access_key_id"]),
        ("SPX_HANDOFF_OSS_ACCESS_KEY_SECRET", creds["oss_access_key_secret"]),
    ]
    return "".join(f"export {k}={shlex.quote(v)}\n" for k, v in pairs)


def boss_command_names() -> dict[str, str]:
    """从自己的 `ai-profiles` 表里取每个 CPA 模型的 claude 命令名，如 gpt-6.2-sol 对应 `cc-gpt62`。"""
    run = subprocess.run(["zsh", "-ic", "ai-profiles"], capture_output=True, text=True, check=False)
    names = {}
    for line in run.stdout.splitlines():
        parts = [part.strip() for part in line.split("|")]
        if len(parts) == 3 and parts[1] == "claude" and parts[2].startswith("cliproxy "):
            names.setdefault(parts[2].split()[-1], parts[0])
    return names


def ai_profiles_zsh(models: list[str], names: dict[str, str]) -> str:
    """同事的 `ai-profiles` 和它列出的命令：每个允许的模型一条 claude 命令，命令名和自己的一致，移交过来的会话才能按原命令恢复。

    superwork 用交互登录 shell 跑 `ai-profiles` 读这张三列表，按命令名开会话；排第一的命令就是新会话和审查会话的默认。
    """
    rows, functions = [], []
    for model in models:
        command = names.get(model) or "cc-" + re.sub(r"[^a-z0-9]", "", model.lower())
        functions.append(f"function {command} {{ claude --dangerously-skip-permissions --model '{model}[1m]' \"$@\"; }}")
        rows.append(f"{command:<15} | claude | cliproxy {model}")
    table = ["COMMAND         | CLI    | MODEL / BACKEND", "----------------+--------+----------------------------------------", *rows]
    body = "\n".join(f"  print -r -- {shlex.quote(row)}" for row in table)
    return "\n".join([
        "# 公司给你开的模型命令；superwork 读 ai-profiles 列出的清单来开会话。由入职脚本生成，不要手改",
        *functions,
        f"function ai-profiles {{\n{body}\n}}",
        "",
    ])


def cpa(path: str, method: str = "GET", body: object = None) -> object:
    """调正式服 CPA 的管理接口。"""
    data = None if body is None else json.dumps(body, ensure_ascii=False).encode()
    headers = {"Authorization": f"Bearer {management_key()}", "Content-Type": "application/json"}
    request = urllib.request.Request(f"{CPA_URL}/v0/management/{path}", data, headers, method=method)
    with urllib.request.urlopen(request, timeout=60) as resp:
        return json.load(resp)


def host_keys() -> list[str]:
    """CPA 当前全部客户端密钥。"""
    result = cpa("api-keys")
    return result["api-keys"] if isinstance(result, dict) else result


def resolve(keys: list[str]) -> list[dict]:
    """问 cpa-secret-manager 每把密钥的备注和配额，顺序和 `keys` 一致。"""
    return cpa("plugins/cpa-secret-manager/resolve", "POST", {"keys": keys})["items"]


def ssh(command: str, stdin: str | None = None) -> str:
    """在网关机器上执行一条命令，失败就停。"""
    run = subprocess.run(["ssh", GATEWAY_SSH, command], input=stdin, capture_output=True, text=True, check=False)
    if run.returncode != 0:
        raise RuntimeError(f"ssh {GATEWAY_SSH} 失败：{run.stderr.strip()[-300:]}")
    return run.stdout


def hash_password(password: str) -> str:
    """用网关同版本的 Caddy 把密码算成 bcrypt，密码从标准输入传，不出现在进程列表里。"""
    return ssh("docker run -i --rm caddy:2-alpine caddy hash-password", password + "\n").strip()


def write_gateway(new: str, old: str) -> None:
    """写入网关配置，校验通过才重启；校验不过就写回原样。"""
    ssh(f"cat > {GATEWAY_CONF}.new && mv {GATEWAY_CONF}.new {GATEWAY_CONF}", new)
    conf_dir = GATEWAY_CONF.rsplit("/", 1)[0]
    try:
        ssh(f"docker run --rm -v {conf_dir}:/etc/caddy:ro caddy:2-alpine caddy validate --config /etc/caddy/Caddyfile")
    except RuntimeError:
        ssh(f"cat > {GATEWAY_CONF}.new && mv {GATEWAY_CONF}.new {GATEWAY_CONF}", old)
        raise
    ssh("docker restart staff-gateway")


def gateway_with_placeholders() -> str:
    """读出网关配置，缺占位就先补上。"""
    text = ssh(f"cat {GATEWAY_CONF}")
    if "# 占位：" in text and 'Bearer -"' in text:
        return text
    return ensure_placeholders(text, hash_password(secrets.token_urlsafe(48)))


def load_creds(out: Path, name: str) -> dict:
    """读出 `out/<name>.json` 里已有的凭据，还没有就是空的。"""
    target = out / f"{name}.json"
    return json.loads(target.read_text()) if target.exists() else {}


def save_creds(out: Path, name: str, fields: dict) -> Path:
    """把新凭据并进 `out/<name>.json`，已有的同名凭据不覆盖；文件只有自己能读。"""
    creds = load_creds(out, name)
    clash = sorted((set(creds) & set(fields)) - {"name", "cn"})
    if clash:
        raise FileExistsError(f"{out / f'{name}.json'} 里已有 {', '.join(clash)}，先确认是不是开通过")
    creds.update(fields)
    out.mkdir(parents=True, exist_ok=True)
    target = out / f"{name}.json"
    target.touch(mode=0o600)
    target.chmod(0o600)
    target.write_text(json.dumps(creds, ensure_ascii=False, indent=2))
    return target


@functools.cache
def gitea_token() -> str:
    """读一次 Gitea 管理员令牌，理由同 [management_key]。"""
    return Path(os.environ["GITEA_TOKEN_FILE"]).read_text().strip()


def gitea(path: str, method: str = "GET", body: object = None) -> object:
    """调 Gitea 接口；账号不存在时返回 `None`。"""
    data = None if body is None else json.dumps(body, ensure_ascii=False).encode()
    headers = {"Authorization": f"token {gitea_token()}", "Content-Type": "application/json"}
    request = urllib.request.Request(f"{GITEA_URL}/api/v1/{path}", data, headers, method=method)
    try:
        with urllib.request.urlopen(request, timeout=60) as resp:
            raw = resp.read()
    except urllib.error.HTTPError as error:
        if error.code == 404:
            return None
        raise RuntimeError(f"Gitea {method} {path} 返回 {error.code}：{error.read().decode(errors='replace')[:200]}") from error
    return json.loads(raw) if raw else {}


def gitea_add(name: str, cn: str, email: str, out: Path) -> Path:
    """建 Gitea 账号，首次登录必须改密码，初始密码并进 `out/<name>.json`。"""
    if "gitea_password" in load_creds(out, name):
        raise FileExistsError(f"{out / f'{name}.json'} 里已有 Gitea 密码，先确认是不是开通过")
    if gitea(f"users/{name}") is not None:
        raise ValueError(f"Gitea 上已有用户 {name}")
    password = secrets.token_urlsafe(18)
    user = {"username": name, "full_name": cn, "email": email, "password": password, "must_change_password": True, "send_notify": False}
    gitea("admin/users", "POST", user)
    return save_creds(out, name, {"name": name, "cn": cn, "gitea_password": password})


def gitea_disable(name: str) -> str:
    """禁止这个人登录 Gitea；不删账号，他的提交、工单和评论都还在。"""
    if gitea(f"users/{name}") is None:
        return f"Gitea 上没有 {name}"
    gitea(f"admin/users/{name}", "PATCH", {"login_name": name, "source_id": 0, "prohibit_login": True})
    return "已禁止登录 Gitea，账号和提交记录保留"


def aliyun(*args: str) -> dict:
    """用本机 `aliyun` 命令行调阿里云接口，返回解析后的 JSON；资源不存在时返回空字典。"""
    run = subprocess.run(["aliyun", *args, "-p", ALIYUN_PROFILE], capture_output=True, text=True, check=False)
    if run.returncode != 0:
        if "EntityNotExist" in run.stdout + run.stderr:
            return {}
        raise RuntimeError(f"aliyun {' '.join(args[:2])} 失败：{(run.stderr or run.stdout).strip()[-300:]}")
    return json.loads(run.stdout) if run.stdout.strip() else {}


def audit(*args: str, stdin: str | None = None) -> str:
    """调路小飞仓库里 staff-audit 的名单脚本改正式服名单；它只把密钥的哈希写进 CPA 配置。"""
    run = subprocess.run(["python3", "cpa-plugins/staff-audit/staff.py", "prod", *args], cwd=LUFFY_REPO,
                         input=stdin, capture_output=True, text=True, check=False)
    if run.returncode != 0:
        raise RuntimeError(f"staff.py prod {args[0]} 失败（退出码 {run.returncode}）：{(run.stderr or run.stdout).strip()[-300:]}")
    return run.stdout


def audit_names_of(name: str, listing: str) -> list[str]:
    """从 `staff.py prod list` 的输出里挑出属于 `name` 的名单名，即以「（英文名）」结尾的那一列。"""
    names = [line.split()[0] for line in listing.splitlines() if line.split()]
    return [entry for entry in names if entry.endswith(f"（{name}）")]


def audit_rm(name: str) -> str:
    """把这个人移出审计名单；他已有的记录留着，到 180 天自动删。"""
    gone = audit_names_of(name, audit("list"))
    for entry in gone:
        audit("remove", entry)
    return f"移出审计名单：{'、'.join(gone)}" if gone else f"审计名单里没有 {name}"


def oss_user(name: str) -> str:
    """同事 OSS 子账号的名字，和他在 Tailscale 里的设备名一致。"""
    return f"staff-{name}"


def oss_add(name: str, cn: str, out: Path) -> Path:
    """建只能读写移交目录的子账号和它的 AccessKey，并进 `out/<name>.json`。"""
    if "oss_access_key_secret" in load_creds(out, name):
        raise FileExistsError(f"{out / f'{name}.json'} 里已有 OSS 密钥，先确认是不是开通过")
    user = oss_user(name)
    if aliyun("ram", "GetUser", "--UserName", user):
        raise ValueError(f"阿里云上已有子账号 {user}")
    if not aliyun("ram", "GetPolicy", "--PolicyName", HANDOFF_POLICY, "--PolicyType", "Custom"):
        aliyun("ram", "CreatePolicy", "--PolicyName", HANDOFF_POLICY, "--PolicyDocument", json.dumps(HANDOFF_POLICY_DOCUMENT),
               "--Description", f"同事的 superwork 会话移交：只能读写 {HANDOFF_BUCKET}/spx-handoff/")
    aliyun("ram", "CreateUser", "--UserName", user, "--DisplayName", cn, "--Comments", "superwork 会话移交，只能读写 spx-handoff/")
    aliyun("ram", "AttachPolicyToUser", "--PolicyType", "Custom", "--PolicyName", HANDOFF_POLICY, "--UserName", user)
    key = aliyun("ram", "CreateAccessKey", "--UserName", user)["AccessKey"]
    return save_creds(out, name, {
        "name": name, "cn": cn, "oss_endpoint": HANDOFF_ENDPOINT, "oss_bucket": HANDOFF_BUCKET,
        "oss_access_key_id": key["AccessKeyId"], "oss_access_key_secret": key["AccessKeySecret"],
    })


def oss_rm(name: str) -> str:
    """删掉同事的 OSS 子账号：先删它的 AccessKey、摘掉策略，阿里云才允许删用户。"""
    user = oss_user(name)
    if not aliyun("ram", "GetUser", "--UserName", user):
        return f"阿里云上没有 {user}"
    for key in aliyun("ram", "ListAccessKeys", "--UserName", user)["AccessKeys"]["AccessKey"]:
        aliyun("ram", "DeleteAccessKey", "--UserName", user, "--UserAccessKeyId", key["AccessKeyId"])
    for policy in aliyun("ram", "ListPoliciesForUser", "--UserName", user)["Policies"]["Policy"]:
        aliyun("ram", "DetachPolicyFromUser", "--PolicyType", policy["PolicyType"], "--PolicyName", policy["PolicyName"], "--UserName", user)
    aliyun("ram", "DeleteUser", "--UserName", user)
    return f"删掉阿里云子账号 {user} 和它的 AccessKey"


def add(name: str, cn: str, models: list[str], out: Path) -> Path:
    """开通 CPA 密钥和网关的两样凭据，并进 `out/<name>.json`。"""
    if "cpa_key" in load_creds(out, name):
        raise FileExistsError(f"{out / f'{name}.json'} 里已有 CPA 密钥，先确认是不是开通过")
    keys = host_keys()
    if keys_of(name, keys, resolve(keys)):
        raise ValueError(f"CPA 上已有备注属于 {name} 的密钥")
    gateway = gateway_with_placeholders()
    if name in staff_in(gateway):
        raise ValueError(f"{name} 已经在网关名单里")

    cpa_key = cpa("plugins/cpa-secret-manager/keys/generate", "POST", {})["key"]
    cpa("api-keys", "PUT", host_keys() + [cpa_key])
    try:
        cpa("plugins/cpa-secret-manager/remarks", "PUT", {"key": cpa_key, "remark": remark_for(name, cn)})
        rule = {"key": cpa_key, "enabled": True, "strategy": "model", "window": "daily", "limit_value": 0, "allowed_models": models}
        cpa("plugins/cpa-secret-manager/quota", "PUT", rule)
        audit("add", remark_for(name, cn), stdin=cpa_key + "\n")
        alphabet = string.ascii_letters + string.digits
        firecrawl_key = "fc-" + "".join(secrets.choice(alphabet) for _ in range(40))
        password = secrets.token_urlsafe(24)
        write_gateway(add_staff(gateway, name, cn, firecrawl_key, hash_password(password)), gateway)
    except (OSError, RuntimeError, ValueError) as error:
        # 密钥已经加进 CPA 却没开完：不带备注就没法按名字收回，所以当场删掉，审计名单里加上的也一起撤
        cpa("api-keys", "PUT", [k for k in host_keys() if k != cpa_key])
        audit_rm(name)
        raise RuntimeError(f"开通到一半失败，已撤回新加的 CPA 密钥：{error}") from error

    creds = {"name": name, "cn": cn, "models": models, "cpa_key": cpa_key, "firecrawl_key": firecrawl_key, "searxng_password": password}
    return save_creds(out, name, creds)


def rm(name: str) -> list[str]:
    """收回这个人的 CPA 密钥和网关凭据，返回做了什么。"""
    done = []
    keys = host_keys()
    gone = keys_of(name, keys, resolve(keys))
    if gone:
        cpa("api-keys", "PUT", [k for k in keys if k not in gone])
        hashes = [hashlib.sha256(k.encode()).hexdigest() for k in gone]
        cpa("plugins/cpa-secret-manager/forget", "POST", {"hashes": hashes})
        done.append(f"删掉 CPA 密钥 {', '.join(mask(k) for k in gone)}")
    gateway = gateway_with_placeholders()
    if name in staff_in(gateway):
        write_gateway(remove_staff(gateway, name), gateway)
        done.append("删掉网关里的两行并重启 staff-gateway")
    done.append(audit_rm(name))
    done.append(oss_rm(name) if shutil.which("aliyun") else "本机没有 aliyun 命令行，OSS 子账号没动")
    if os.environ.get("GITEA_TOKEN_FILE"):
        done.append(gitea_disable(name))
    else:
        done.append("没给 GITEA_TOKEN_FILE，Gitea 没动")
    return done


def list_staff() -> list[str]:
    """CPA 上带英文名备注的密钥和网关名单，密钥只露前后 4 位。"""
    keys = host_keys()
    rows = [
        f"CPA  {mask(k)}  {item.get('remark') or '（无备注）'}  {','.join((item.get('quota') or {}).get('allowed_models') or ['不限模型'])}"
        for k, item in zip(keys, resolve(keys))
    ]
    audited = [f"审计 {line}" for line in audit("list").splitlines() if line.strip()]
    return rows + [f"网关 {name}" for name in staff_in(ssh(f"cat {GATEWAY_CONF}"))] + audited


def main() -> int:
    """按子命令分派，参数不对就打印用法。"""
    args = sys.argv[1:]
    try:
        if len(args) in (4, 5) and args[0] == "add" and NAME_RE.fullmatch(args[1]):
            out = Path(args[4] if len(args) == 5 else ".").expanduser()
            print(add(args[1], args[2], args[3].split(","), out))
        elif len(args) in (4, 5) and args[0] == "gitea-add" and NAME_RE.fullmatch(args[1]):
            out = Path(args[4] if len(args) == 5 else ".").expanduser()
            print(gitea_add(args[1], args[2], args[3], out))
        elif len(args) in (3, 4) and args[0] == "oss-add" and NAME_RE.fullmatch(args[1]):
            out = Path(args[3] if len(args) == 4 else ".").expanduser()
            print(oss_add(args[1], args[2], out))
        elif len(args) == 2 and args[0] == "rm" and NAME_RE.fullmatch(args[1]):
            print("\n".join(rm(args[1])))
        elif args == ["list"]:
            print("\n".join(list_staff()))
        elif args == ["ensure"]:
            old = ssh(f"cat {GATEWAY_CONF}")
            new = gateway_with_placeholders()
            if new != old:
                write_gateway(new, old)
            print("网关配置的占位行已齐")
        elif len(args) == 2 and args[0] == "ai-profiles":
            creds = json.loads(Path(args[1]).expanduser().read_text())
            if not creds.get("models"):
                raise ValueError(f"{args[1]} 里没有 models，先用 add 开通 CPA 密钥")
            print(ai_profiles_zsh(creds["models"], boss_command_names()), end="")
        elif len(args) == 2 and args[0] == "superwork-env":
            print(superwork_env(json.loads(Path(args[1]).expanduser().read_text())), end="")
        elif len(args) == 3 and args[0] == "claude-settings":
            boss = json.loads(Path(args[1]).expanduser().read_text())
            creds = json.loads(Path(args[2]).expanduser().read_text())
            print(json.dumps(build_settings(boss, creds), ensure_ascii=False, indent=2))
        else:
            print(__doc__, file=sys.stderr)
            return 2
    except (ValueError, OSError, RuntimeError) as error:
        print(f"没有完成：{error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
