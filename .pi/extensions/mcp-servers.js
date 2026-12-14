const fs = require('node:fs');
const path = require('node:path');

// Pi treats server names that differ only in `-` and `_` as the same server.
const serverKey = name => name.replace(/_/g, '-');

function readServers(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8')).mcpServers || {};
}

/**
 * Registers the MCP servers in ECC's [`.mcp.json`](.mcp.json) that [Pi](https://pi.dev) does not define itself, so Pi gets the same servers [Claude Code](https://code.claude.com) and [Codex](https://developers.openai.com/codex) load from that file.
 *
 * A server Pi's own `mcp.json` already defines is left out: that entry, which may carry an API key, stays in effect, and Pi does not report the ECC one as overridden. A Pi without `registerMcpServer` gets nothing.
 *
 * @param pi the extension API Pi passes to the extension
 * @param eccRoot the root of the installed ECC package
 * @param piConfigDir Pi's config directory, which holds its user-level `mcp.json`
 * @return one message per server Pi refused, or one when `.mcp.json` cannot be read; empty when every server was registered
 */
function registerEccMcpServers(pi, eccRoot, piConfigDir) {
  if (typeof pi.registerMcpServer !== 'function') return [];
  let servers;
  try {
    servers = readServers(path.join(eccRoot, '.mcp.json'));
  } catch (error) {
    return [`.mcp.json: ${error.message}`];
  }
  let piServers = {};
  try {
    piServers = readServers(path.join(piConfigDir, 'mcp.json'));
  } catch {
    // A missing mcp.json defines nothing; Pi reports an unreadable one itself.
  }
  const defined = new Set(Object.keys(piServers).map(serverKey));
  const failures = [];
  for (const [name, config] of Object.entries(servers)) {
    if (defined.has(serverKey(name))) continue;
    try {
      pi.registerMcpServer(name, config);
    } catch (error) {
      failures.push(`${name}: ${error.message}`);
    }
  }
  return failures;
}

module.exports = { registerEccMcpServers };
