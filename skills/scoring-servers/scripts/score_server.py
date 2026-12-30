"""Scores a server for a given job: what is inside it, whether it matches the listing, and whether the line is any good.

  run HOST --role deploy --from CALLER [--from OTHER] [--claim-cpu 32 ...] [--full]   measure, save and print the report
  show NAME                                                                          print a saved report again
  compare NAME NAME...                                                               put saved servers side by side
  asn IP [IP...]                                                                     who owns each IP and who feeds it

Standard library only. HOST and every --from are SSH names; `local` means this computer.
"""

import argparse
import ipaddress
import json
import os
import re
import shlex
import socket
import statistics
import subprocess
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
STORE = Path(os.environ.get("SERVER_SCORES_DIR", Path.home() / ".cache" / "server-scores"))
BEIJING = timezone(timedelta(hours=8))
KEEP_DAYS = 7
RED_CAP = 50  # a deal-breaker keeps the total at or below this, in the bottom tier, so a strong CPU cannot hide a broken line
STREAMS = 4

ROLES = {
    "backend": {"label": "后端、数据库", "weights": {"cpu": 30, "memory": 15, "disk": 25, "net": 30}, "need_mem": 16},
    "deploy": {"label": "部署机、跑容器", "weights": {"cpu": 25, "memory": 25, "disk": 15, "net": 35}, "need_mem": 32},
    "proxy": {"label": "转发、代理", "weights": {"cpu": 10, "memory": 5, "disk": 5, "net": 80}, "need_mem": 2},
    "test": {"label": "测试服", "weights": {"cpu": 30, "memory": 30, "disk": 15, "net": 25}, "need_mem": 8},
}
TIERS = [
    (90, "夯", "放心放核心业务"),
    (80, "顶级", "能放正式业务"),
    (70, "人上人", "能用，注意短板"),
    (55, "NPC", "只放不重要的活"),
    (0, "拉完了", "建议退掉"),
]
PARTS = {"cpu": "CPU", "memory": "内存", "disk": "硬盘", "net": "网络"}

# (vendor, family, model) -> generation and launch year; Intel model numbers follow Linux `intel-family.h`.
GENERATIONS = {
    ("GenuineIntel", 6, 0x2D): ("Sandy Bridge", 2012), ("GenuineIntel", 6, 0x3E): ("Ivy Bridge", 2013),
    ("GenuineIntel", 6, 0x3F): ("Haswell", 2014), ("GenuineIntel", 6, 0x4F): ("Broadwell", 2016),
    ("GenuineIntel", 6, 0x6A): ("Ice Lake", 2021), ("GenuineIntel", 6, 0x8F): ("Sapphire Rapids", 2023),
    ("GenuineIntel", 6, 0xCF): ("Emerald Rapids", 2023), ("GenuineIntel", 6, 0xAD): ("Granite Rapids", 2024),
    ("GenuineIntel", 6, 0xAF): ("Sierra Forest", 2024),
    ("AuthenticAMD", 23, 0x01): ("Naples (Zen 1)", 2017), ("AuthenticAMD", 23, 0x31): ("Rome (Zen 2)", 2019),
    ("AuthenticAMD", 25, 0x01): ("Milan (Zen 3)", 2021), ("AuthenticAMD", 25, 0x11): ("Genoa (Zen 4)", 2022),
    ("AuthenticAMD", 25, 0xA0): ("Bergamo (Zen 4c)", 2023), ("AuthenticAMD", 26, 0x02): ("Turin (Zen 5)", 2024),
    ("AuthenticAMD", 26, 0x11): ("Turin Dense (Zen 5c)", 2024),
}


def generation(cpu):
    key = (cpu["vendor"], cpu["family"], cpu["model"])
    if key == ("GenuineIntel", 6, 0x55):  # one model number covers three generations, told apart by stepping
        step = cpu["stepping"]
        return ("Skylake", 2017) if step <= 4 else ("Cascade Lake", 2019) if step <= 7 else ("Cooper Lake", 2020)
    return GENERATIONS.get(key)


def curve(value, points):
    """Straight-line interpolation through (value, score) points sorted by value; flat beyond both ends."""
    if value <= points[0][0]:
        return float(points[0][1])
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        if value <= x1:
            return y0 + (y1 - y0) * (value - x0) / (x1 - x0)
    return float(points[-1][1])


def score_cpu(cpu):
    single = curve(cpu["single_mbps"], [(3, 0), (5, 20), (8.5, 50), (11, 70), (13.5, 85), (18, 100)])
    why = [f"单核 {cpu['single_mbps']} MB/s（满分线 18）"]
    if "all_core_equals" not in cpu:
        return single, why
    ratio = cpu["all_core_equals"] / cpu["vcpus"]
    why.append(f"{cpu['vcpus']} 核跑满顶 {cpu['all_core_equals']:g} 个单核")
    return 0.7 * single + 0.3 * curve(ratio, [(0.3, 0), (0.5, 60), (0.7, 100)]), why


def score_memory(memory, need):
    size = 100 * min(1, memory["total_gb"] / (need * 0.95))
    why = [f"共 {memory['total_gb']} GB，这个用途建议 {need} GB 起"]
    if "copy_gbps" not in memory:
        return size, why
    why.append(f"拷贝 {memory['copy_gbps']} GB/s")
    return 0.6 * size + 0.4 * curve(memory["copy_gbps"], [(1, 0), (2, 20), (4, 50), (8, 80), (12, 100)]), why


def score_disk(disk):
    usual = curve(disk["fsync_ms"], [(1, 100), (3, 70), (10, 30), (30, 0)])
    worst = curve(disk["fsync_p99_ms"], [(5, 100), (20, 60), (100, 0)])
    why = [f"写入落盘 {disk['fsync_ms']} 毫秒，最慢 1% 为 {disk['fsync_p99_ms']} 毫秒"]
    if "write_mbps" in disk:
        why.append(f"连续写 {disk['write_mbps']} MB/s")
    return 0.7 * usual + 0.3 * worst, why


def merge_line(samples):
    """One vantage point over time: the worst loss and big-packet result count, because an average hides outages."""
    rtts = [s["rtt_ms"] for s in samples]
    jitters = [s["jitter_ms"] for s in samples if s["jitter_ms"] is not None]
    speeds = [s["mbps"] for s in samples if s.get("mbps")]
    bigs = [s["big"] for s in samples if s.get("big")]
    return {
        "loss": max(s["loss"] for s in samples),
        "rtt_ms": round(statistics.median(rtts), 1),
        "jitter_ms": max(jitters) if jitters else None,
        "mbps": max(speeds) if speeds else None,
        "big": "blackhole" if "blackhole" in bigs else bigs[-1] if bigs else None,
        "count": len(samples),
    }


def score_line(line, claim_mbps):
    parts = [
        (40, curve(line["loss"], [(0, 100), (1, 70), (3, 40), (10, 0)])),
        (25, curve(line["rtt_ms"], [(50, 100), (100, 75), (200, 40), (300, 10)])),
        (10, curve(line["jitter_ms"] or 0, [(2, 100), (10, 70), (30, 20)])),
    ]
    if line["mbps"] and claim_mbps:
        parts.append((25, 100 * min(1, line["mbps"] / (claim_mbps * 0.9))))
    score = sum(weight * value for weight, value in parts) / sum(weight for weight, _ in parts)
    return min(score, 40) if line["big"] == "blackhole" or line["loss"] >= 5 else score


def recent(samples, now=None):
    now = now or time.time()
    return [s for s in samples if now - s["time"] < KEEP_DAYS * 86400]


def peak_tested(samples):
    return any(20 <= datetime.fromtimestamp(s["time"], BEIJING).hour < 23 for s in samples)


def tier(score):
    return next((name, advice) for floor, name, advice in TIERS if round(score) >= floor)


def judge(record, now=None):
    """Turns saved measurements into scores, deal-breakers and warnings; pure, so tests can feed it numbers."""
    host, claims, role = record["host"], record["claims"], ROLES[record["role"]]
    cpu, memory, disk = host["cpu"], host["memory"], host["disk"]
    red, yellow = [], []
    scores = {
        "cpu": score_cpu(cpu),
        "memory": score_memory(memory, claims.get("need_mem") or role["need_mem"]),
        "disk": score_disk(disk),
    }

    samples = [s for s in recent(record["net"], now) if s["rtt_ms"] is not None]
    names = list(dict.fromkeys(s["from"] for s in samples))
    primary = record["primary"] if record.get("primary") in names else (names[0] if names else None)
    lines = {name: merge_line([s for s in samples if s["from"] == name]) for name in names}
    if lines:
        each = {name: score_line(line, claims.get("mbps")) for name, line in lines.items()}
        others = [value for name, value in each.items() if name != primary]
        total = 0.6 * each[primary] + 0.4 * statistics.mean(others) if others else each[primary]
        scores["net"] = (total, [f"主测点 {primary}：{describe_line(lines[primary])}"])
    for name, line in lines.items():
        if line["big"] == "blackhole":
            red.append(f"从 {name} 过来大包不通：ping 正常，但拉代码、传文件会卡住")
        if line["loss"] >= 5:
            red.append(f"从 {name} 过来丢包 {line['loss']:g}%")
        elif line["loss"] >= 1:
            yellow.append(f"从 {name} 过来丢包 {line['loss']:g}%")
        if line["mbps"] and claims.get("mbps") and line["mbps"] < claims["mbps"] * 0.5:
            yellow.append(f"带宽标称 {claims['mbps']:g}M，从 {name} 只测到 {line['mbps']:g}M，换个测点再核对")

    steal = max(host["steal"], cpu.get("steal_full", 0))
    if steal > 10:
        red.append(f"CPU 被邻居抢走 {steal}%，超卖严重")
    elif steal > 5:
        yellow.append(f"CPU 被邻居抢走 {steal}%，可能超卖")
    if cpu.get("all_core_equals") and cpu["all_core_equals"] / cpu["vcpus"] < 0.45:
        yellow.append(f"{cpu['vcpus']} 核跑满只顶 {cpu['all_core_equals']:g} 个单核，可能超卖或限速")
    if claims.get("cpu") and cpu["vcpus"] < claims["cpu"]:
        red.append(f"CPU 标称 {claims['cpu']:g} 核，实际 {cpu['vcpus']} 核")
    if claims.get("mem") and memory["total_gb"] < claims["mem"] * 0.9:
        red.append(f"内存标称 {claims['mem']:g} GB，实际 {memory['total_gb']} GB")
    if claims.get("disk") and disk["total_gb"] < claims["disk"] * 0.9:
        red.append(f"硬盘标称 {claims['disk']:g} GB，实际 {disk['total_gb']} GB")
    if host["virt"] in {"openvz", "lxc", "lxc-libvirt", "docker"}:
        red.append(f"这是 {host['virt']} 容器，不是完整虚拟机，跑 Docker 会受限")
    made = generation(cpu)
    if made and made[1] <= 2017:
        yellow.append(f"CPU 是 {made[1]} 年的 {made[0]}，偏老")
    if record["role"] == "backend" and disk["fsync_ms"] > 10:
        red.append(f"硬盘写入落盘要 {disk['fsync_ms']} 毫秒，不能放数据库")

    weights = {part: weight for part, weight in role["weights"].items() if part in scores}
    total = round(sum(scores[part][0] * weight for part, weight in weights.items()) / sum(weights.values()))
    missing = []
    if not lines:
        missing.append("网络没测，总分没算网络")
    elif not peak_tested([s for s in samples if s["from"] == primary]):
        missing.append("没测过晚高峰（北京时间 20～23 点）")
    if not host["full"]:
        missing.append("没跑满载测试，超卖看不准")
    if red:
        total = min(total, RED_CAP)
    level, verdict = tier(total)
    if red:
        verdict = "碰到红线，别放业务"
    elif not lines:
        level, verdict = "未定级", "网络没测，先别下结论"
    return {"total": total, "tier": level, "scores": scores, "weights": weights, "lines": lines, "red": red, "yellow": yellow,
            "missing": missing, "verdict": verdict}


def describe_line(line):
    big = {"ok": "大包通", "reported": "大包会自动变小", "blackhole": "大包不通", None: "大包没测（禁 ping）"}[line["big"]]
    speed = f"{line['mbps']:g} Mbps" if line["mbps"] else "带宽没测到"
    return f"丢包 {line['loss']:g}%，延迟 {line['rtt_ms']:g} 毫秒，抖动 {line['jitter_ms'] or 0:.1f}，{big}，{speed}（{line['count']} 次）"


def report(record):
    result, host, claims = judge(record), record["host"], record["claims"]
    cpu, memory, disk = host["cpu"], host["memory"], host["disk"]
    made = generation(cpu)
    status = "（暂定）" if result["missing"] else ""
    lines = [f"# {record['name']}：【{result['tier']}】{result['total']} 分{status}，{result['verdict']}", "",
             f"用途：{ROLES[record['role']]['label']}" + (f"　价格：¥{claims['price']:g}/月" if claims.get("price") else ""), ""]
    lines += [f"- 红线：{text}" for text in result["red"]] + [f"- 注意：{text}" for text in result["yellow"]]
    lines += [f"- 还缺：{text}" for text in result["missing"]]
    lines += ["", "| 项目 | 档位 | 得分 | 占比 | 依据 |", "|---|---|---|---|---|"]
    whole = sum(result["weights"].values())
    for part, weight in result["weights"].items():
        value, why = result["scores"][part]
        lines.append(f"| {PARTS[part]} | {tier(value)[0]} | {round(value)} | {round(100 * weight / whole)}% | {'；'.join(why)} |")
    others = [name for name in result["lines"] if name != record.get("primary")]
    lines += [f"\n其他测点 {name}：{describe_line(result['lines'][name])}" for name in others]

    def claim(key, unit):
        return f"{claims[key]:g} {unit}" if claims.get(key) else "没填"

    speeds = [line["mbps"] for line in result["lines"].values() if line["mbps"]]
    lines += ["", "| 成份 | 标称 | 实际 |", "|---|---|---|",
              f"| CPU | {claim('cpu', '核')} | {cpu['vcpus']} 核，{cpu['model_name']}" + (f"（{made[0]}，{made[1]} 年）" if made else "（认不出代数）") + " |",
              f"| 内存 | {claim('mem', 'GB')} | {memory['total_gb']} GB |",
              f"| 硬盘 | {claim('disk', 'GB')} | 共 {disk['total_gb']} GB，系统盘 {disk['root_gb']} GB |",
              f"| 带宽 | {claim('mbps', 'M')} | {f'最高测到 {max(speeds):g}M' if speeds else '没测到'} |",
              f"| 系统 | - | {host['virt']}，{host['os']}，已开机 {host['uptime_days']:g} 天 |"]
    if record.get("asn"):
        lines.append(f"| 线路归属 | - | {describe_asn(record['asn'])} |")
    return "\n".join(lines)


def ripe(call, resource):
    url = f"https://stat.ripe.net/data/{call}/data.json?resource={resource}"
    with urllib.request.urlopen(url, timeout=20) as response:
        return json.load(response)["data"]


def feeders(asn, skip=()):
    """The networks `asn` buys its connection from, busiest first."""
    left = [n for n in ripe("asn-neighbours", f"AS{asn}")["neighbours"] if n["type"] == "left" and str(n["asn"]) not in skip]
    left.sort(key=lambda n: -(n["v4_peers"] + n["v6_peers"]))
    return [str(n["asn"]) for n in left[:3]]


def lookup_asn(ip):
    """Owner of an IP and two levels of upstreams, from public routing data; only the IP itself is sent to RIPEstat.

    Two levels, because small sellers often sit behind a parent company, and the shared upstream only shows above it.
    """
    network = ripe("network-info", ip)
    if not network["asns"]:
        return {"ip": ip, "prefix": network["prefix"], "asn": None, "holder": "", "upstreams": [], "above": []}
    asn = network["asns"][0]
    first = feeders(asn)
    second = feeders(first[0], {asn, *first}) if first else []
    with ThreadPoolExecutor(7) as pool:
        holders = dict(pool.map(lambda number: (number, ripe("as-overview", f"AS{number}")["holder"]), [asn, *first, *second]))
    return {"ip": ip, "prefix": network["prefix"], "asn": asn, "holder": holders[asn],
            "upstreams": [{"asn": number, "holder": holders[number]} for number in first],
            "above": [{"asn": number, "holder": holders[number]} for number in second]}


def describe_asn(found):
    if not found["asn"]:
        return f"{found['ip']} 查不到公开路由"

    def names(networks):
        return "、".join(f"{n['holder']}（AS{n['asn']}）" for n in networks) or "查不到"

    text = f"{found['prefix']}，{found['holder']}（AS{found['asn']}）；上游：{names(found['upstreams'])}"
    return text + (f"；再上一层：{names(found['above'])}" if found["above"] else "")


def shared_networks(found):
    """Networks every looked-up IP depends on: if one of them fails, all these servers go down together."""
    sets = [{(n["asn"], n["holder"]) for n in [f, *f["upstreams"], *f["above"]] if n["asn"]} for f in found]
    return sorted(set.intersection(*sets)) if len(sets) > 1 else []


def ssh_settings(host):
    text = subprocess.run(["ssh", "-G", host], capture_output=True, text=True, check=True).stdout
    return dict(line.split(" ", 1) for line in text.splitlines() if " " in line)


def public_ip(host):
    address = socket.gethostbyname(ssh_settings(host)["hostname"])
    if not ipaddress.ip_address(address).is_global:
        sys.exit(f"{host} 的 SSH 地址 {address} 不是公网 IP，请用 --ip 写明公网 IP")
    return address


def remote(where, script, options):
    """Starts a bundled probe on `where` without leaving a file there: the script goes in over stdin."""
    argument = json.dumps(options)
    if where == "local":
        command = [sys.executable, "-I", "-", argument]
    else:
        command = ["ssh", "-o", "BatchMode=yes", "-o", "ConnectTimeout=15", where, f"python3 -I - {shlex.quote(argument)}"]
    with open(HERE / script, "rb") as source:
        return subprocess.Popen(command, stdin=source, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)


def result_of(process, where, timeout=100):
    out, err = process.communicate(timeout=timeout)
    if process.returncode:
        raise RuntimeError(f"{where} 上测试失败：{err.strip()[-400:]}")
    return json.loads(out)


def bandwidth(host, vantage, ip, port):
    server = remote(host, "probe_host.py", {"serve": port, "streams": STREAMS})
    try:
        if server.stdout.readline().strip() != "READY":
            return None
        return result_of(remote(vantage, "probe_net.py", {"pull": port, "ip": ip, "streams": STREAMS}), vantage)["mbps"]
    finally:
        try:
            server.communicate(timeout=25)
        except subprocess.TimeoutExpired:
            server.kill()


def store_path(name):
    if not re.fullmatch(r"[\w.-]+", name):
        sys.exit("名字只能用字母、数字、点、横线和下划线")
    return STORE / f"{name}.json"


def load(name):
    path = store_path(name)
    if not path.exists():
        sys.exit(f"没有 {name} 的记录，先跑 run")
    return json.loads(path.read_text())


def run(args):
    name, vantages = args.name or args.host, args.vantage or ["local"]
    path, ip = store_path(name), args.ip or public_ip(args.host)
    record = load(name) if path.exists() else {"net": [], "claims": {}}
    if args.net_only and "host" not in record:
        sys.exit("--net-only 只能给已经测过的机器补测网络")
    claims = {"cpu": args.claim_cpu, "mem": args.claim_mem, "disk": args.claim_disk, "mbps": args.claim_mbps,
              "price": args.price, "need_mem": args.need_mem}
    record["claims"].update({key: value for key, value in claims.items() if value is not None})
    record.update(name=name, role=args.role or record.get("role", "deploy"), ip=ip, primary=vantages[0])

    started = time.time()
    tcp_port = args.tcp_port or int(ssh_settings(args.host).get("port", 22))
    lines = {v: remote(v, "probe_net.py", {"ip": ip, "tcp_port": tcp_port}) for v in vantages}
    if not args.net_only:
        record["host"] = result_of(remote(args.host, "probe_host.py", {"full": args.full}), args.host)
        if record["host"]["full_skipped"]:
            print("机器正忙，跳过了满载测试", file=sys.stderr)
    samples = {v: result_of(process, v) for v, process in lines.items()}
    for vantage, sample in samples.items():  # one at a time, or the pulls would share the server's bandwidth
        if sample.get("tunnel"):
            print(f"{vantage} 的流量走代理或 VPN（{sample['tunnel']}），测到的不是真实线路，已忽略", file=sys.stderr)
            continue
        if sample["rtt_ms"] is None:
            print(f"从 {vantage} 测不到：服务器禁 ping，端口 {tcp_port} 也不通。用 --tcp-port 指定一个对它开放的端口再测", file=sys.stderr)
            continue
        if not args.no_bandwidth:
            sample["mbps"] = bandwidth(args.host, vantage, ip, args.port)
        record["net"].append({"from": vantage, "time": started, **sample})
    record["net"] = recent(record["net"])
    if args.asn:
        try:
            record["asn"] = lookup_asn(ip)
        except (OSError, KeyError, ValueError) as error:
            print(f"查不到线路归属：{error}", file=sys.stderr)

    STORE.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(record, ensure_ascii=False, indent=1))
    print(report(record))


def compare(names):
    records = [load(name) for name in names]
    results = [judge(record) for record in records]
    rows = [("总评", [f"【{r['tier']}】{r['total']}{'（暂定）' if r['missing'] else ''}" for r in results])]
    rows += [(label, [f"{tier(r['scores'][part][0])[0]} {round(r['scores'][part][0])}" if part in r["scores"] else "没测" for r in results])
             for part, label in PARTS.items()]
    rows += [
        ("用途", [ROLES[record["role"]]["label"] for record in records]),
        ("CPU 型号", [record["host"]["cpu"]["model_name"] for record in records]),
        ("价格", [f"¥{record['claims']['price']:g}/月" if record["claims"].get("price") else "没填" for record in records]),
        ("红线", ["；".join(r["red"]) or "无" for r in results]),
    ]
    table = [f"| | {' | '.join(names)} |", "|" + "---|" * (len(names) + 1)]
    return "\n".join(table + [f"| {label} | {' | '.join(cells)} |" for label, cells in rows])


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest="command", required=True)
    one = commands.add_parser("run")
    one.add_argument("host")
    one.add_argument("--role", choices=ROLES)
    one.add_argument("--from", dest="vantage", action="append", help="where traffic comes from; the first one counts most")
    one.add_argument("--name", help="name to save under; defaults to HOST")
    one.add_argument("--ip", help="public IP, when the SSH address is not it")
    one.add_argument("--price", type=float, help="yuan per month")
    for flag in ("--claim-cpu", "--claim-mem", "--claim-disk", "--claim-mbps", "--need-mem"):
        one.add_argument(flag, type=float)
    one.add_argument("--full", action="store_true", help="also load every core for 4 seconds and write 256 MB; empty servers only")
    one.add_argument("--net-only", action="store_true", help="add another line measurement to a server already scored")
    one.add_argument("--tcp-port", type=int, help="open port to time instead of ping, when the server ignores ping; defaults to the SSH port")
    one.add_argument("--port", type=int, default=18999, help="port opened for a few seconds to measure bandwidth")
    one.add_argument("--no-bandwidth", action="store_true")
    one.add_argument("--asn", action="store_true", help="look the IP up on RIPEstat")
    commands.add_parser("show").add_argument("name")
    commands.add_parser("compare").add_argument("names", nargs="+")
    commands.add_parser("asn").add_argument("ips", nargs="+")
    args = parser.parse_args()
    if args.command == "run":
        try:
            run(args)
        except (RuntimeError, subprocess.SubprocessError) as error:
            sys.exit(str(error))
    elif args.command == "show":
        print(report(load(args.name)))
    elif args.command == "compare":
        print(compare(args.names))
    else:
        found = [lookup_asn(ip) for ip in args.ips]
        for item in found:
            print(f"{item['ip']}：{describe_asn(item)}")
        shared = shared_networks(found)
        if len(found) > 1:
            print("共同依赖：" + ("、".join(f"{holder}（AS{asn}）" for asn, holder in shared) or "没有查到"))


if __name__ == "__main__":
    main()
