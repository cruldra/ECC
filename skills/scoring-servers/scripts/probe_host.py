"""Runs on the server being scored and prints one JSON object; `score_server.py` pipes it over SSH.

Standard library only. Installs nothing; the disk test writes one temporary file and removes it.
"""

import bz2
import json
import os
import random
import re
import shutil
import socket
import subprocess
import sys
import threading
import time

BUSY_LOAD = 0.3  # load per vCPU above which the all-core and bulk-write tests are skipped
SERVE_LIMIT = 400 * 1024 * 1024


def read(path, default=""):
    try:
        with open(path) as handle:
            return handle.read()
    except OSError:
        return default


def output(*command):
    try:
        return subprocess.run(command, capture_output=True, text=True, timeout=10).stdout.strip()
    except (OSError, subprocess.TimeoutExpired):
        return ""


def cpu_ticks():
    return [int(value) for value in read("/proc/stat").split("\n", 1)[0].split()[1:9]]


def steal_percent(before, after):
    """Share of CPU time the hypervisor gave to other guests while this one wanted to run."""
    spent = [b - a for a, b in zip(before, after)]
    return round(100 * spent[7] / max(sum(spent), 1), 2)


def sample_text():
    """Fixed pseudo-random text, so every server compresses exactly the same bytes."""
    source = random.Random(7)
    words = ["".join(source.choices("abcdefghijklmnopqrstuvwxyz", k=source.randint(2, 9))) for _ in range(4000)]
    return " ".join(source.choices(words, k=300_000)).encode()


def cpu(full):
    info = read("/proc/cpuinfo")

    def field(name):
        match = re.search(rf"^{name}\s*:\s*(.+)$", info, re.M)
        return match.group(1).strip() if match else ""

    data, best = sample_text(), None
    for _ in range(4):
        start = time.perf_counter()
        bz2.compress(data)
        spent = time.perf_counter() - start
        best = min(best or spent, spent)
    flags = set(field("flags").split())
    result = {
        "model_name": field("model name") or output("sh", "-c", "lscpu | sed -n 's/^Model name: *//p'"),
        "vendor": field("vendor_id"),
        "family": int(field("cpu family") or 0),
        "model": int(field("model") or 0),
        "stepping": int(field("stepping") or 0) if field("stepping").isdigit() else 0,
        "vcpus": os.cpu_count(),
        "flags": sorted(flags & {"avx2", "avx512f", "amx_tile", "sha_ni", "aes"}),
        "single_mbps": round(len(data) / 1e6 / best, 2),
    }
    if full:
        done, stop = [], time.perf_counter() + 4

        def work():
            count = 0
            while time.perf_counter() < stop:
                bz2.compress(data)  # releases the GIL, so threads really run in parallel
                count += 1
            done.append(count)

        before, start = cpu_ticks(), time.perf_counter()
        threads = [threading.Thread(target=work) for _ in range(result["vcpus"])]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()
        total = sum(done) * len(data) / 1e6 / (time.perf_counter() - start)
        result["all_core_equals"] = round(total / result["single_mbps"], 1)
        result["steal_full"] = steal_percent(before, cpu_ticks())
    return result


def memory():
    values = {key: int(kb) / 1048576 for key, kb in re.findall(r"^(\w+):\s+(\d+) kB", read("/proc/meminfo"), re.M)}
    pressure = re.search(r"some .*avg300=([\d.]+)", read("/proc/pressure/memory"))
    result = {
        "total_gb": round(values["MemTotal"], 1),
        "available_gb": round(values["MemAvailable"], 1),
        "swap_used_gb": round(values.get("SwapTotal", 0) - values.get("SwapFree", 0), 1),
        "pressure": float(pressure.group(1)) if pressure else None,
    }
    size = min(256, int(values["MemAvailable"] * 1024 / 8)) * 1048576
    if size >= 64 * 1048576:
        source, target, best = memoryview(bytearray(size)), memoryview(bytearray(size)), None
        for _ in range(5):
            start = time.perf_counter()
            target[:] = source
            spent = time.perf_counter() - start
            best = min(best or spent, spent)
        result["copy_gbps"] = round(size / 1e9 / best, 1)
    return result


def disk(full):
    devices = [name for name in os.listdir("/sys/block") if not re.match(r"loop|ram|sr|zram|dm-|md|fd", name)]
    result = {
        "total_gb": round(sum(int(read(f"/sys/block/{name}/size", "0")) for name in devices) * 512 / 1e9),
        "root_gb": round(shutil.disk_usage("/").total / 1e9),
    }
    path = f"/var/tmp/.score-server-{os.getpid()}"
    handle = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    try:
        waits, deadline = [], time.perf_counter() + 6
        while len(waits) < 200 and time.perf_counter() < deadline:
            start = time.perf_counter()
            os.write(handle, b"x" * 4096)
            os.fsync(handle)
            waits.append((time.perf_counter() - start) * 1000)
        waits.sort()
        result["fsync_ms"] = round(waits[len(waits) // 2], 2)
        result["fsync_p99_ms"] = round(waits[int(len(waits) * 0.99)], 2)
        if full and shutil.disk_usage("/var/tmp").free > 2e9:
            chunk, start = os.urandom(4 * 1048576), time.perf_counter()
            for _ in range(64):
                os.write(handle, chunk)
            os.fsync(handle)
            result["write_mbps"] = round(256 * 1.048576 / (time.perf_counter() - start))
    finally:
        os.close(handle)
        os.unlink(path)
    return result


def probe(full):
    load = os.getloadavg()[0] / os.cpu_count()
    skipped = full and load > BUSY_LOAD
    before = cpu_ticks()
    release = re.search(r'^PRETTY_NAME="?([^"\n]+)', read("/etc/os-release"), re.M)
    result = {
        "virt": output("systemd-detect-virt") or "unknown",
        "os": release.group(1) if release else "",
        "kernel": os.uname().release,
        "uptime_days": round(float(read("/proc/uptime", "0").split()[0]) / 86400, 1),
        "load_per_vcpu": round(load, 2),
        "full": bool(full and not skipped),
        "full_skipped": bool(skipped),
        "cpu": cpu(full and not skipped),
        "memory": memory(),
        "disk": disk(full and not skipped),
    }
    result["steal"] = steal_percent(before, cpu_ticks())
    return result


def serve(port, streams):
    """Sends random bytes to `streams` connections for the bandwidth test, then exits; gives up after 20 seconds."""
    listener = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    listener.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    listener.bind(("0.0.0.0", port))
    listener.listen(streams)
    listener.settimeout(20)
    print("READY", flush=True)
    chunk = os.urandom(262144)

    def send(connection):
        sent = 0
        connection.settimeout(8)
        try:
            while sent < SERVE_LIMIT // streams:
                sent += connection.send(chunk)
        except OSError:
            pass
        finally:
            connection.close()

    threads = []
    try:
        for _ in range(streams):
            thread = threading.Thread(target=send, args=(listener.accept()[0],))
            thread.start()
            threads.append(thread)
    except OSError:
        pass
    finally:
        listener.close()
    for thread in threads:
        thread.join()


if __name__ == "__main__":
    options = json.loads(sys.argv[1]) if len(sys.argv) > 1 else {}
    if options.get("serve"):
        serve(options["serve"], options.get("streams", 4))
    else:
        print(json.dumps(probe(options.get("full", False)), ensure_ascii=False))
