# MCP Connector Policy

This fork ships six default MCP connectors in `.mcp.json`: `context7`, `searxng`, `firecrawl`, `stitch`, `fast-anything`, `tripo-studio`. Browser automation is the `agent-browser` CLI, not chrome-devtools.

Secrets stay out of the repo. The host environment must provide `CONTEXT7_API_KEY`, `SEARXNG_URL`, `FIRECRAWL_API_URL` / `FIRECRAWL_API_KEY`, and `STITCH_API_KEY`. In Claude Code, put them under `env` in `~/.claude/settings.json`; in Codex, put them in `~/.codex/.env`, which Codex loads at startup. The `stitch` entry carries its header twice because the two hosts read different fields: Claude Code expands `${STITCH_API_KEY}` in `headers`, and Codex, which never expands `${...}`, reads the variable named in `env_http_headers`.

`tripo-studio` needs no secret. It signs in with OAuth and dynamic client registration, so `.mcp.json` carries only its URL, and the first connection opens the browser to sign in to Tripo Studio. In Claude Code, choose the server in `/mcp` and select Authenticate; in Codex, run `codex mcp login tripo-studio`; in Pi, run `/mcp login tripo-studio` inside a session, because `pi mcp login` does not load the ECC extension that registers it.

## The rule

A default connector earns its slot only if both hold:

1. **This plugin actually uses it every session** — not a catalog of other people's servers.
2. **MCP beats a CLI for that job** — or the operator has chosen to keep the MCP they already run.

Do not add GitHub / Figma / Playwright / chrome-devtools back as defaults.

## Current default set

| Server | Why |
|---|---|
| `context7` | Library docs lookup this operator uses every session. |
| `searxng` | Self-hosted search. |
| `firecrawl` | Page scrape / crawl. |
| `stitch` | Google Stitch UI design, used by the `stitch-*` skills and the Stitch route of `ui-prototyping`. Remote HTTP server; no CLI covers it. |
| `fast-anything` | Fast Anything performance work, used by the `fast-*` skills. Started with `npx` at the version `scripts/sync-fast-anything-skills.js` syncs the skills from, so no separate CLI install; the server binds to the project it starts in. |
| `tripo-studio` | Tripo Studio 3D: generate, texture, rig, and export models with the user's own Tripo Studio credits. Remote HTTP server signed in with OAuth; no CLI covers it. |

## Not default

| Server | Replacement |
|---|---|
| `chrome-devtools` | `agent-browser` CLI via the `agent-browser` skill |
| `github` | `gh` via `github-ops` |
| `playwright` | E2E skills / `agent-browser` |

Opt-in copies remain in `mcp-configs/mcp-servers.json`.
