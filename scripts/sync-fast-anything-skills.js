#!/usr/bin/env node
'use strict';

/**
 * Copies the [Fast Anything](https://github.com/EL4CTEO/fast-anything) skills into `skills/`, so ECC ships them next to the `fast-anything` MCP server in `.mcp.json` and an upstream update is one command.
 *
 * The skills keep their upstream names and text. Without `--ref` the sync reads the version `.mcp.json` pins for the server, so the skills describe the MCP tools of the version that runs.
 *
 * Usage: `node scripts/sync-fast-anything-skills.js [--ref <branch|tag>] [--source <local checkout>]`
 */

const fs = require('fs');
const path = require('path');
const { syncUpstreamSkills, parseSyncArgs, withUpstreamCheckout } = require('./lib/upstream-skill-sync');

const UPSTREAM_REPO = 'https://github.com/EL4CTEO/fast-anything';
const PACKAGE = '@el4cteo/fast-anything';
const MCP_CONFIG = path.join(__dirname, '..', '.mcp.json');

/**
 * Lists the upstream skills as `{ name, dir, path }`: every directory under `skills/` that holds a SKILL.md.
 */
function findUpstreamSkills(sourceRoot) {
  const skillsDir = path.join(sourceRoot, 'skills');
  if (!fs.existsSync(skillsDir)) return [];
  return fs
    .readdirSync(skillsDir, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && fs.existsSync(path.join(skillsDir, entry.name, 'SKILL.md')))
    .map(entry => ({ name: entry.name, dir: path.join(skillsDir, entry.name), path: `skills/${entry.name}` }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Replaces ECC's copies of the Fast Anything skills with the ones in `sourceRoot`.
 *
 * @param sourceRoot a checkout of the upstream repository
 * @param skillsDir ECC's `skills/` directory
 * @param commit the upstream commit recorded in each skill's provenance file
 * @return the names of the synced skills
 */
function syncFastAnythingSkills({ sourceRoot, skillsDir, commit }) {
  const skills = findUpstreamSkills(sourceRoot);
  if (skills.length === 0) throw new Error(`No skills found under ${path.join(sourceRoot, 'skills')}`);
  return syncUpstreamSkills({ repository: UPSTREAM_REPO, commit, skills, skillsDir });
}

/**
 * Returns the release tag of the Fast Anything version the `fast-anything` server in `mcpConfig` starts, such as `v3.0.0` for `@el4cteo/fast-anything@3.0.0`.
 *
 * @param mcpConfig the parsed `.mcp.json`
 * @throws [Error] when that server does not pin a version of [PACKAGE]
 */
function pinnedReleaseTag(mcpConfig) {
  const server = (mcpConfig.mcpServers || {})['fast-anything'] || {};
  const spec = (server.args || []).find(arg => arg.startsWith(`${PACKAGE}@`));
  if (!spec) throw new Error(`.mcp.json does not pin ${PACKAGE}@<version> for the fast-anything server`);
  return `v${spec.slice(PACKAGE.length + 1)}`;
}

function main() {
  const args = parseSyncArgs(process.argv.slice(2));
  const ref = args.source ? null : args.ref || pinnedReleaseTag(JSON.parse(fs.readFileSync(MCP_CONFIG, 'utf8')));
  withUpstreamCheckout({ repository: UPSTREAM_REPO, ref, source: args.source }, ({ sourceRoot, commit }) => {
    const names = syncFastAnythingSkills({ sourceRoot, skillsDir: path.join(__dirname, '..', 'skills'), commit });
    console.log(`Synced ${names.length} Fast Anything skills at ${ref || commit}:\n  ${names.join('\n  ')}`);
  });
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(`[sync-fast-anything-skills] ${error.message}`);
    process.exit(1);
  }
}

module.exports = { syncFastAnythingSkills, pinnedReleaseTag, UPSTREAM_REPO };
