"""Runs where the real traffic comes from and measures the line to the server; prints one JSON object.

Standard library plus the system `ping`; works on Linux and macOS.
"""

import json
import platform
import re
import socket
import statistics
import subprocess
import sys
import threading
import time

MAC = platform.system() == "Darwin"


def ping(ip, count, size=None):
    command = ["ping", "-c", str(count), "-i", "0.2", "-W", "1000" if MAC else "1", "-q"]
    if size:
        command += (["-D"] if MAC else ["-M", "do"]) + ["-s", str(size)]
    return subprocess.run([*command, ip], capture_output=True, text=True, timeout=count * 0.2 + 20)


def parse_ping(text):
    counts = re.search(r"(\d+) packets transmitted, (\d+) (?:packets )?received", text)
    times = re.search(r"= ([\d.]+)/([\d.]+)/([\d.]+)/([\d.]+)", text)
    sent, received = (int(counts.group(1)), int(counts.group(2))) if counts else (0, 0)
    return {
        "sent": sent,
        "received": received,
        "loss": round(100 * (1 - received / sent), 1) if sent else 100.0,
        "rtt_ms": float(times.group(2)) if times else None,
        "jitter_ms": float(times.group(4)) if times else None,
    }


def big_packets(text):
    """`ok`: full-size packets arrive. `reported`: the path is smaller and says so, which senders adapt to.
    `blackhole`: they vanish without a word, so connections open and then hang."""
    result = parse_ping(text)
    if result["received"] >= result["sent"] * 0.5 and result["sent"]:
        return "ok"
    if re.search(r"too long|frag needed|mtu ?=", text, re.I):
        return "reported"
    return "blackhole"


def tcp(ip, port, count=40):
    """Stands in for ping when the server does not answer ICMP: times new connections instead."""
    times = []
    for tried in range(count):
        if tried == 4 and not times:  # a closed or filtered port, not a lossy line
            return {"sent": tried, "received": 0, "loss": 100.0, "rtt_ms": None, "jitter_ms": None}
        start = time.perf_counter()
        try:
            socket.create_connection((ip, port), timeout=2).close()
            times.append((time.perf_counter() - start) * 1000)
        except OSError:
            pass
        time.sleep(0.2)
    # The kernel silently resends a lost first packet after one second, so a very slow connection is a lost packet.
    times = [spent for spent in times if spent < min(times) + 900] if times else []
    return {
        "sent": count,
        "received": len(times),
        "loss": round(100 * (1 - len(times) / count), 1),
        "rtt_ms": round(statistics.median(times), 1) if times else None,
        "jitter_ms": round(statistics.pstdev(times), 1) if len(times) > 1 else None,
    }


def tunnel(route):
    """Name of the VPN or proxy interface in `route -n get` / `ip route get` output, or None for a direct route."""
    match = re.search(r"(?:interface: |\bdev )((?:utun|tun|tap|wg|ppp|tailscale|ipsec)\S*)", route)
    return match.group(1) if match else None


def route_to(ip):
    command = ["route", "-n", "get", ip] if MAC else ["ip", "route", "get", ip]
    try:
        return subprocess.run(command, capture_output=True, text=True, timeout=10).stdout
    except (OSError, subprocess.TimeoutExpired):
        return ""


def line(ip, tcp_port):
    through = tunnel(route_to(ip))
    if through:  # a proxy answers by itself, so every number would describe the proxy
        return {"sent": 0, "received": 0, "loss": 100.0, "rtt_ms": None, "jitter_ms": None, "big": None, "tunnel": through}
    results = {}
    jobs = [
        threading.Thread(target=lambda: results.update(small=ping(ip, 100))),
        threading.Thread(target=lambda: results.update(big=ping(ip, 20, 1472))),
    ]
    for job in jobs:
        job.start()
    for job in jobs:
        job.join()
    result = parse_ping(results["small"].stdout)
    if result["received"]:
        big = results["big"]
        return {**result, "method": "ping", "big": big_packets(big.stdout + big.stderr)}
    return {**tcp(ip, tcp_port), "method": "tcp", "big": None}


def pull(ip, port, streams, seconds=6):
    got, stop = [], time.perf_counter() + seconds

    def work():
        total = 0
        try:
            with socket.create_connection((ip, port), timeout=5) as connection:
                while time.perf_counter() < stop:
                    data = connection.recv(262144)
                    if not data:
                        break
                    total += len(data)
        except OSError:
            pass
        got.append(total)

    start = time.perf_counter()
    threads = [threading.Thread(target=work) for _ in range(streams)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    spent = time.perf_counter() - start
    return {"mbps": round(sum(got) * 8 / 1e6 / spent, 1) if sum(got) else None}


if __name__ == "__main__":
    options = json.loads(sys.argv[1])
    if options.get("pull"):
        print(json.dumps(pull(options["ip"], options["pull"], options.get("streams", 4))))
    else:
        print(json.dumps(line(options["ip"], options.get("tcp_port", 22))))
