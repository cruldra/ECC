# MCP Connector Policy

This fork ships three default MCP connectors in `.mcp.json`: `openidea`, `stitch`, `tripo-studio`. Browser automation is the `agent-browser` CLI, not chrome-devtools. Web search, page scraping and library docs are command-line tools registered with `clis`, not MCP servers.

Secrets stay out of the repo. The host environment must provide `STITCH_API_KEY`: in Claude Code under `env` in `~/.claude/settings.json`, in Codex in `~/.codex/.env`, which Codex loads at startup. `CONTEXT7_API_KEY`, `SEARXNG_URL` and `FIRECRAWL_API_URL` / `FIRECRAWL_API_KEY` go in the same `env` of `~/.claude/settings.json`; `clis` reads them there for every agent. The `stitch` entry carries its header twice because the two hosts read different fields: Claude Code expands `${STITCH_API_KEY}` in `headers`, and Codex, which never expands `${...}`, reads the variable named in `env_http_headers`.

`tripo-studio` needs no secret. It signs in with OAuth and dynamic client registration, so `.mcp.json` carries only its URL, and the first connection opens the browser to sign in to Tripo Studio. In Claude Code, choose the server in `/mcp` and select Authenticate; in Codex, run `codex mcp login tripo-studio`; in Pi, run `/mcp login tripo-studio` inside a session, because `pi mcp login` does not load the ECC extension that registers it.

`openidea` needs no secret and no setup either. `scripts/openidea-mcp.js` downloads the pinned `openidea-server` (checked against its SHA-256) the first time a session starts, and installs a language server the first time a file needs one, all under `~/.ecc/openidea`. Nothing opens a window and OpenIDEA itself need not be installed. Claude Code passes the plugin's folder to the command; Codex expands no `${...}`, so the command then looks for ECC in Codex's plugin cache. Codex also starts servers without most of the environment, so `env_vars` names the variables it has to pass on, `CODEX_HOME` first of all.

## The rule

A default connector earns its slot only if both hold:

1. **This plugin actually uses it every session** — not a catalog of other people's servers.
2. **MCP beats a CLI for that job** — it keeps state between calls (`openidea`), or no CLI exists (`stitch`, `tripo-studio`).

A server started with `npx` costs every session two processes, about 90 MB, and its instructions in the context, used or not. When the four that worked that way were replaced in December 2026, the most used one had been called in 8% of the sessions of the last month.

Do not add GitHub / Figma / Playwright / chrome-devtools back as defaults.

## Command-line tools: `clis`

`scripts/clis.js` is the register of command-line tools. It does no job itself. Every session and subagent gets one line per tool that says when to use it, and `clis help <name>` prints how, when it is needed. A skill does not work for this: Claude Code shortens the descriptions of skills that were never used, and a model that cannot see what a skill is for does not open it.

- A tool is one Markdown file. The ones every user of ECC gets are in `scripts/lib/clis/tools/`; the ones of one computer are in `~/.config/clis/`, written by `clis add`. This repository is public, so tools that name a customer, a company system or an account go in the second place.
- With `npm` (a package at a fixed version) or `script`, the tool is started through `clis`, which installs it under `~/.ecc/cli` on first use and fills in the variables named in `env`. Without either, `clis` only points to the program. Cloud and billing tools stay that way, so a permission to run `clis` never covers them.
- Claude Code and Pi get the list from the hook at the start of a session. Codex runs that hook only after the user trusts it in `/hooks`, and asks again after every update of ECC, so its rules should also say: without the list in the context, run `clis` first. An agent without hooks can include `~/.ecc/clis/brief.md` in its rules; the hook keeps that file up to date. `ECC_SESSION_START_CLIS=off` leaves the list out.
- The command is `~/.ecc/bin/clis`, which the hook points to the newest installed copy of ECC. Link it into a folder on the `PATH` to call it `clis`.

To replace a server with its CLI, check that the command does what sessions really use the server for and that the server keeps nothing between calls. Then add the file, remove the server from `.mcp.json`, list it under "Not default" and in the retired names in `tests/plugin-manifest.test.js`, and ask a fresh session something that needs the tool without naming it.

## Current default set

| Server | Why |
|---|---|
| `stitch` | Google Stitch UI design, used by the `stitch-*` skills and the Stitch route of `ui-prototyping`. Remote HTTP server; no CLI covers it. |
| `openidea` | Reads and refactors code by symbol, in place of Serena: outline, find, references, rename, move, inline, safe delete, inspections, and the debugger, on OpenIDEA's index and the language servers. Every session of a project shares one server, which stops by itself. |
| `tripo-studio` | Tripo Studio 3D: generate, texture, rig, and export models with the user's own Tripo Studio credits. Remote HTTP server signed in with OAuth; no CLI covers it. |

## Not default

| Server | Replacement |
|---|---|
| `context7` | `clis ctx7` |
| `searxng` | `clis search` |
| `firecrawl` | `clis firecrawl` |
| `fast-anything` | The `fast-*` skills run its CLI with `npx`, at the version `scripts/sync-fast-anything-skills.js` pins |
| `chrome-devtools` | `agent-browser` CLI via the `agent-browser` skill |
| `github` | `gh` via `github-ops` |
| `playwright` | E2E skills / `agent-browser` |

Opt-in copies remain in `mcp-configs/mcp-servers.json`.
