#!/usr/bin/env node
'use strict';

const { main } = require('./lib/openidea/mcp-server');

main().catch(error => {
  process.stderr.write(`openidea MCP: ${error.stack}\n`);
  process.exit(1);
});
