const fs = require("node:fs")
const path = require("node:path")

/**
 * Registers every MCP server in ECC's [`.mcp.json`](.mcp.json) with [Pi](https://pi.dev), so Pi gets the same servers [Claude Code](https://code.claude.com) and [Codex](https://developers.openai.com/codex) load from that file.
 *
 * A server of the same name in Pi's own `mcp.json` wins over the registration, so an entry there that carries an API key stays in effect. A Pi without `registerMcpServer` gets nothing.
 *
 * @param pi the extension API Pi passes to the extension
 * @param eccRoot the root of the installed ECC package
 * @return one message per server Pi refused, or one when `.mcp.json` cannot be read; empty when every server was registered
 */
function registerEccMcpServers(pi, eccRoot) {
  if (typeof pi.registerMcpServer !== "function") return []
  let servers
  try {
    servers = JSON.parse(fs.readFileSync(path.join(eccRoot, ".mcp.json"), "utf8")).mcpServers || {}
  } catch (error) {
    return [`.mcp.json: ${error.message}`]
  }
  const failures = []
  for (const [name, config] of Object.entries(servers)) {
    try {
      pi.registerMcpServer(name, config)
    } catch (error) {
      failures.push(`${name}: ${error.message}`)
    }
  }
  return failures
}

module.exports = { registerEccMcpServers }
