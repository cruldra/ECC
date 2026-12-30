'use strict';

/**
 * What every session is told about the tools: one line each, with the job it is for, so a model reaches for a tool without being reminded. How a tool is used stays in `clis help <name>`, which costs nothing until it is read.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { readTools } = require('./registry');
const { findProgram } = require('./run');

const ROOT = path.join(__dirname, '..', '..', '..');
const LAUNCHER = path.join('.ecc', 'bin', 'clis');
const BRIEF = path.join('.ecc', 'clis', 'brief.md');

function versionOf(root) {
  try {
    return fs.readFileSync(path.join(root, 'VERSION'), 'utf8').trim();
  } catch {
    return '';
  }
}

function isOlder(version, than) {
  return version.localeCompare(than, 'en', { numeric: true }) < 0;
}

/** Replaces the content of a file in one step, so a session that reads it at that moment does not get half of it. */
function writeWhole(file, text, mode) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}`;
  fs.writeFileSync(temporary, text, { mode });
  fs.renameSync(temporary, file);
}

/**
 * Points `~/.ecc/bin/clis` at this copy of ECC, so the command has one address that outlives updates.
 *
 * Every agent has a copy of its own; the newest one stays, and a copy that was deleted is replaced.
 */
function installLauncher(home, root = ROOT) {
  const file = path.join(home, LAUNCHER);
  const current = fs.existsSync(file) ? (/^exec node '(.*)\/scripts\/clis\.js'/m.exec(fs.readFileSync(file, 'utf8')) || [])[1] : undefined;
  if (current && fs.existsSync(path.join(current, 'scripts', 'clis.js')) && !isOlder(versionOf(current), versionOf(root))) return;
  writeWhole(file, `#!/bin/sh\nexec node '${path.resolve(root)}/scripts/clis.js' "$@"\n`, 0o755);
}

/** How to call `clis` from a shell: by name if that finds the launcher, otherwise by its address. */
function callName(env, home) {
  const launcher = path.join(home, LAUNCHER);
  if (process.platform === 'win32' || !fs.existsSync(launcher)) return `node "${path.join(ROOT, 'scripts', 'clis.js')}"`;
  const found = findProgram('clis', env);
  return found && fs.realpathSync(found) === fs.realpathSync(launcher) ? 'clis' : `~/${LAUNCHER}`;
}

function renderBrief(env, home) {
  const { tools, problems } = readTools(env, home);
  const call = callName(env, home);
  const through = [];
  const direct = [];
  for (const { name, use, command, isPersonal } of tools.values()) {
    if (!command) through.push(`- ${name}: ${use}`);
    else if (findProgram(command, env)) direct.push(`- ${command === name ? name : `${name} (${command})`}: ${use}`);
    else if (isPersonal) direct.push(`- ${name} (not installed): ${use}`);
  }
  return [
    '# Command-line tools',
    '',
    `These tools are ready on this computer. When a job fits a line below, use that tool without being asked: run \`${call} help <name>\` for how to use it, then the tool. Look things up with them instead of answering from memory.`,
    '',
    `Started with \`${call} <name> <arguments>\`:`,
    ...through,
    ...(direct.length ? ['', 'Started by their own name:', ...direct] : []),
    '',
    `\`${call} add --help\` registers another tool.`,
    ...(problems.length ? ['', `Tools that could not be read: ${problems.join('; ')}`] : [])
  ].join('\n');
}

/**
 * Returns the text for a new session, and keeps the launcher and `~/.ecc/clis/brief.md` up to date.
 *
 * The file is for agents without a hook at the start of a session, whose rules can include it.
 */
function refreshBrief(env = process.env, home = os.homedir()) {
  if (process.platform !== 'win32') {
    try {
      installLauncher(home);
    } catch {
      // Where nothing can be written, the brief names the script itself.
    }
  }
  const brief = renderBrief(env, home);
  const file = path.join(home, BRIEF);
  try {
    if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== `${brief}\n`) writeWhole(file, `${brief}\n`);
  } catch {
    // The session gets the text either way.
  }
  return brief;
}

module.exports = { callName, installLauncher, refreshBrief, renderBrief };
