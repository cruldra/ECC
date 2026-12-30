---
use: Current docs of a library, framework, SDK, API, CLI tool or cloud service. Read them before writing code that uses one or answering a question about one, even a well-known one, because your training data may be older (查文档, 最新用法, 怎么配置, 版本升级, 报错).
npm: ctx7@0.13.9
env: CONTEXT7_API_KEY
---

1. Get the ID: `clis ctx7 library <name> "<question>"`. Skip this when the user gave one such as `/vercel/next.js`. Take the closest name, then the higher source reputation and benchmark score. For a version the user or the lockfile names, use the ID with that version, `/vercel/next.js/v15.1.8`.
2. Ask one full question per call: `clis ctx7 docs <id> "middleware matcher for several paths"`, not "middleware". Two topics are two calls.
3. No match after three tries: find the official docs with `clis search` and read them with `clis firecrawl`.

Not needed for general concepts, refactoring, or code that only uses APIs already used next to it. Without a key it works at a lower limit. In a sandbox that blocks the network, ask to run the command outside of it.
