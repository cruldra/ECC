#!/usr/bin/env node
'use strict';

/**
 * Tells a subagent which command-line tools there are, because it does not get what the hooks said at the start of the session.
 *
 * Never blocks: on any error the subagent starts without the list.
 */

try {
  const { refreshBrief } = require('../lib/clis/brief');
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'SubagentStart', additionalContext: refreshBrief() } }));
} catch (error) {
  process.stderr.write(`[SubagentStart] no list of command-line tools: ${error.message}\n`);
}
