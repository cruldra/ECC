#!/usr/bin/env node
'use strict';

/**
 * Copies the [Fast Anything](https://github.com/EL4CTEO/fast-anything) skills into `skills/`, so an upstream update is one command.
 *
 * The skills keep their upstream names and text, which name the tools of an MCP server ECC does not start. A note at the top of each says how to run those tools as commands of the version pinned here, and without `--ref` the sync reads the skills of that same version.
 *
 * Usage: `node scripts/sync-fast-anything-skills.js [--ref <branch|tag>] [--source <local checkout>]`
 */

const fs = require('fs');
const path = require('path');
const { syncUpstreamSkills, parseSyncArgs, withUpstreamCheckout } = require('./lib/upstream-skill-sync');

const UPSTREAM_REPO = 'https://github.com/EL4CTEO/fast-anything';
const PACKAGE = '@el4cteo/fast-anything';
const VERSION = '3.0.0';
const COMMAND = `npx -y ${PACKAGE}@${VERSION}`;
const CLI_NOTE = `> ECC runs Fast Anything as a command, not as an MCP server. Where this skill names a tool, run the command of that name: \`fast_scan\` is \`${COMMAND} scan --compact\`, \`fast_context\` is \`${COMMAND} context --compact\`. Arguments are flags: \`session\` is \`--session ID\`, \`quick: true\` is \`--quick\`, \`mode: native\` is \`--native\`, a \`gain\` of 0.05 is \`--gain 5\`, and the command to measure comes last, after \`--\`. \`${COMMAND} <command> --help\` lists the rest.\n`;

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

/** Puts the note on running the tools as commands under the title of a skill. */
function withCliNote(text) {
  return text.replace(/^# .*\n\n/m, title => `${title}${CLI_NOTE}\n`);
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
  return syncUpstreamSkills({ repository: UPSTREAM_REPO, commit, skills, skillsDir, finishSkillMd: withCliNote });
}

function main() {
  const args = parseSyncArgs(process.argv.slice(2));
  const ref = args.source ? null : args.ref || `v${VERSION}`;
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

module.exports = { CLI_NOTE, syncFastAnythingSkills, UPSTREAM_REPO };
