# Curation

pi/core includes 2 of 41 skills and 2 of 9 commands from the root of ECC.
Everything excluded is listed here with its reason.

## Rules

Include: language/framework skills; testing/TDD; code review; security review (non-offensive); planning; refactoring; docs; git/PR workflows; prompt commands that are pure prompt workflows.

Exclude anything that:
- makes network calls, needs API keys, or downloads at runtime (npx, pip install, curl|sh)
- wraps third-party SaaS (exa, context7, fal, videodb, x-api, social/marketing/SEO/outreach)
- integrates commercial products (ECC Tools, ecc.tools, AgentShield, billing/ops skills)
- depends on Claude-Code-only mechanics (hooks, agent rosters/orch-*, continuous-learning, loops, hookify, cost tracking, session save/resume, gateguard)
- venture-specific (ito-*, prediction-market-*, hermes-*, nasiko-*, openclaw-*, x402)
- niche domain pack (healthcare/HIPAA, supply chain/logistics, homelab, scientific, visa/legal docs) or offensive security (bug bounty)

## Excluded skills

| Skill | Reason |
|---|---|
| `continuous-learning` | Claude-Code-only hooks-based continuous learning (deprecated) |
| `continuous-learning-v2` | Claude-Code-only hooks-based continuous learning |
| `agent-browser` | fork-local browser automation; requires the agent-browser CLI at runtime |
| `bugsink` | fork-local Bugsink error triage |
| `clash-best-practices` | fork-local proxy client configuration |
| `closing-custom-dev-deals` | fork-local custom-development sales workflow |
| `grilling` | fork-local requirements discussion before a spec |
| `lightweb-fastapi-starter` | fork-local FastAPI project starter |
| `organizing-code` | fork-local code layout rules |
| `spawning-peer-sessions` | fork-local peer session dispatch |
| `spec` | fork-local design spec |
| `translate-skill` | fork-local skill translation |
| `ui-prototyping` | fork-local UI prototyping tools |
| `wechat-developing` | fork-local WeChat development |
| `writing-code-comments` | fork-local comment writing rules |
| `writing-plans` | fork-local implementation planning |
| `applying-design-patterns` | fork-local design-pattern decision rules |
| `building-interactive-tutorials` | fork-local interactive tutorial pages; builds with esbuild and Shiki and records runs at authoring time |
| `gpt-image` | calls the OpenAI Images API and needs OPENAI_API_KEY |
| `transcribing-audio` | fork-local audio transcription; downloads Whisper models at runtime |
| `using-spx-cli` | fork-local superwork workflow; requires the spx CLI |
| `writing-requirements-spec` | fork-local requirements spec |
| `writing-ui-copy` | fork-local UI copy rules |
| `designing-extensible-kernels` | fork-local extensible-kernel architecture rules |
| `producing-training-videos` | fork-local video workflow; needs agent-browser recording, ffmpeg-full and a speech endpoint |
| `onboarding-new-colleagues` | fork-local company onboarding; calls the Tailscale and CPA management APIs and works over SSH |
| `scoring-servers` | fork-local server scoring; measures hosts over SSH and looks IPs up on RIPEstat |
| `searching-web-and-docs` | needs the operator's SearXNG and Firecrawl addresses; the full package ships it |
| `stitch-design-md` | needs the Stitch MCP server, which pi does not load |
| `stitch-enhance-prompt` | needs the Stitch MCP server, which pi does not load |
| `stitch-generate-design` | needs the Stitch MCP server, which pi does not load |
| `stitch-manage-design-system` | needs the Stitch MCP server, which pi does not load |
| `stitch-react-components` | needs the Stitch MCP server, which pi does not load |
| `stitch-taste-design` | needs the Stitch MCP server, which pi does not load |
| `stitch-upload-to-stitch` | needs the Stitch MCP server, which pi does not load |
| `fast-anything` | niche performance workflow; runs the Fast Anything CLI through npx |
| `fast-optimize` | niche performance workflow; runs the Fast Anything CLI through npx |
| `fast-port` | niche performance workflow; runs the Fast Anything CLI through npx |
| `fast-verify` | niche performance workflow; runs the Fast Anything CLI through npx |

## Excluded commands

| Command | Reason |
|---|---|
| `bugsink` | fork-local Bugsink error triage |
| `console` | fork-local ECC console |
| `grilling` | fork-local requirements discussion |
| `pr-sync` | fork-local PR sync with main and convention upgrade |
| `spec` | fork-local design spec; replaces the removed plan-prd command |
| `tdd` | fork-local test-first command |
| `translate-skill` | fork-local skill translation |

## Renames

