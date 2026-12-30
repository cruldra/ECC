---
name: scoring-servers
description: 'Use when a server has just been bought or is about to be, and the user wants to know what it is really made of and whether it is good enough: 给服务器打分, 新买的服务器测一下, 看看成份, 这台机器怎么样, 服务器跑分, 是不是超卖, 线路好不好, 选服务器, 对比几台服务器, 查机房上游. Bundled standard-library scripts measure CPU, memory, disk and the network line over SSH, check them against the listing, name the CPU generation, look up who owns the IP and its upstreams, and give a score out of 100 with a tier (夯, 顶级, 人上人, NPC, 拉完了) for the job the server will do, with deal-breakers such as full-size packets being dropped, packet loss, CPU overselling and less hardware than advertised. Also covers what to ask the seller and which jobs fit a cheap host. Not for diagnosing a live outage or for buying cloud resources.'
---

# Scoring Servers

Score a server for the job it will do, before any business runs on it. The listing says how much there is; this measures how good it is.

## When to Use

- The user bought a server, or got a trial IP, and asks what it is worth.
- The user is choosing between servers, or between a cheap host and a big cloud.
- An existing server feels slow or its line feels bad, and a baseline is needed.

## How It Works

### 1. Settle Four Things

Take them from the conversation or the order page. Ask only for what is missing, in one question.

| Needed | Why |
|---|---|
| SSH name, and the public IP if SSH uses a private address | The scripts run over SSH and refuse to test a private address. |
| The job: `backend` (backend, database), `deploy` (runs containers), `proxy` (forwards traffic), `test` | Each job weighs CPU, memory, disk and network differently. |
| Where its traffic really comes from, as SSH names | The first `--from` counts most. Use the server that will call it, not this computer: the same host can be fine from one carrier and broken from another. |
| What the listing promises, and the monthly price | Anything short of the listing is a deal-breaker. |

### 2. Measure

```bash
S=skills/scoring-servers/scripts/score_server.py

# A new, empty server: everything, about one minute
python3 $S run new-box --role deploy --from my-backend --from local \
  --claim-cpu 32 --claim-mem 32 --claim-disk 200 --claim-mbps 80 --price 289 --full --asn

# The same server again at 20:00-23:00 Beijing time: network only
python3 $S run new-box --from my-backend --net-only

python3 $S compare new-box old-box
python3 $S asn 203.0.113.10 203.0.113.20
```

- **`--full` is for empty servers only.** It loads every core for 4 seconds and writes 256 MB. The script skips it on a busy server, but do not pass it for one that serves users.
- **Bandwidth** opens port 18999 on the server for a few seconds. When a firewall blocks it, the report says the bandwidth was not measured; pass an open port with `--port`, or skip it with `--no-bandwidth`. On a server billed by traffic the test costs up to 400 MB.
- **A server that ignores ping** is timed by opening connections to its SSH port; pass `--tcp-port` when that port is closed to the caller.
- **`local` only counts without a proxy.** When this computer reaches the server through a VPN or a proxy such as Clash in TUN mode, the script says so and ignores the sample. Use a server as the vantage point instead.
- **`--asn`** sends the IP, and nothing else, to [RIPEstat](https://stat.ripe.net).
- Results stay in `~/.cache/server-scores/`. They hold real IPs: do not commit them.

### 3. Measure Again Before Believing It

One run is one minute of one day. The report says "暂定" until the main caller has been measured between 20:00 and 23:00 Beijing time, when lines are most crowded. Run once at noon and once in the evening for a few days; the network score uses the worst loss of the last 7 days, not the average.

### 4. Read the Score

The total and every part get one of five tiers. Use these names in the report as they are:

| Tier | Score | Meaning |
|---|---|---|
| 夯 | 90 and up | Fit for the core business |
| 顶级 | 80-89 | Fit for production |
| 人上人 | 70-79 | Usable; mind the weak part |
| NPC | 55-69 | Unimportant work only |
| 拉完了 | below 55 | Return it |

- **Deal-breakers cap the total at 50**, which is always 拉完了, whatever the CPU scores.
- **No network test, no tier**: the report says 未定级.
- **Full-size packets dropped**: ping looks fine, yet `git clone`, image pulls and HTTPS hang. The commonest fault that a ping test misses.
- **All cores together worth about 0.7 of their count** is normal, because a cloud vCPU is usually half a physical core. Below 0.45, suspect overselling.
- **Latency several times that of a neighbour city** means the traffic takes a detour. Beijing to Hong Kong is about 40-50 ms on a direct line.
- **Two sellers can share one upstream.** Run `asn` on the new server together with the ones already owned; anything under "共同依赖" takes all of them down at once.

### 5. Report to the User

Lead with the tier and what to do: keep, use for something less important, or return. Then the score, the deal-breakers in plain words with their numbers, and what was not measured. Then ask what no test can show:

1. Under attack, do they scrub the traffic or cut the IP off? How many Gbps, and can the IP be changed?
2. How many independent upstreams are there, and do they switch over by themselves?
3. Is traffic included in the bandwidth or billed per GB? With heavy traffic the bill can exceed the server's price, so work out the monthly total.
4. Can it be paid monthly? Try one month before a year.

## Which Job Fits Which Server

Ask first: if it is down for a day, who suffers?

| Job | Choose |
|---|---|
| Backend, database | A big cloud. Everything stops when it stops. |
| Proxy that every request passes through | A cheap host is fine as the main one, with a standby at another provider. |
| Containers for many users | Cheap hosts, split over at least two providers with different upstreams, and backups kept elsewhere. |
| Test server | One cheap host. |

## Anti-Patterns

- Judging by core count: two "32-core" servers can differ by 40% per core.
- Testing only from this computer, or only once, or only in the morning.
- Calling a server good because ping works.
- Quoting a score while leaving out "暂定" or a missing network test.
- Running `--full` on a server that already serves users.

## Related Skills

- `onboarding-new-colleagues` joins a server to the company's private network once it is accepted.
