'use strict';

const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

/** Where a program is on the `PATH`, or nothing. */
function findProgram(command, env) {
  const endings = process.platform === 'win32' ? (env.PATHEXT || '.EXE;.CMD;.BAT').split(';') : [''];
  for (const folder of (env.PATH || env.Path || '').split(path.delimiter).filter(Boolean)) {
    for (const ending of endings) {
      const file = path.join(folder, command + ending);
      try {
        fs.accessSync(file, fs.constants.X_OK);
        if (fs.statSync(file).isFile()) return file;
      } catch {
        // Not in this folder.
      }
    }
  }
  return undefined;
}

/** The environment, with the variables `names` it lacks filled in from `env` in Claude Code's `settings.json`, so agents that do not read that file use the same addresses and keys. */
function withSettings(names, env, home) {
  let saved = {};
  try {
    saved = JSON.parse(fs.readFileSync(path.join(env.CLAUDE_CONFIG_DIR || path.join(home, '.claude'), 'settings.json'), 'utf8')).env || {};
  } catch {
    // Without Claude Code the environment has to have them.
  }
  const filled = { ...env };
  for (const name of names) if (!filled[name] && saved[name]) filled[name] = saved[name];
  return filled;
}

/**
 * Returns the script that starts a tool from npm, installing this version of it under `~/.ecc/cli` first if it is not there yet.
 *
 * It is started by [Node.js](https://nodejs.org) itself: `npx` takes over a second longer every time, and leaves a broken copy behind when a download is cut off.
 */
function installedPackage({ name, package: packageName, version }, home, run = spawnSync) {
  const parent = path.join(home, '.ecc', 'cli');
  const prefix = `${packageName.replace(/^@/, '').replace('/', '-')}-`;
  const folder = path.join(parent, prefix + version);
  const entry = () => {
    const root = path.join(folder, 'node_modules', packageName);
    const { bin } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    const file = typeof bin === 'string' ? bin : bin[name] || Object.values(bin)[0];
    return path.join(root, file);
  };
  if (fs.existsSync(folder)) return entry();
  fs.mkdirSync(parent, { recursive: true });
  const temporary = fs.mkdtempSync(path.join(parent, `.${prefix}`));
  try {
    process.stderr.write(`Installing ${packageName}@${version} into ${folder} (first use)\n`);
    const { status, stderr, error } = run('npm', ['install', '--prefix', temporary, '--no-audit', '--no-fund', '--loglevel=error', `${packageName}@${version}`], {
      encoding: 'utf8',
      shell: process.platform === 'win32'
    });
    if (error || status !== 0) throw new Error(`npm could not install ${packageName}@${version}: ${error ? error.message : stderr.trim()}`);
    try {
      fs.renameSync(temporary, folder);
      const older = fs.readdirSync(parent).filter(other => other.startsWith(prefix) && /^\d/.test(other.slice(prefix.length)) && other !== path.basename(folder));
      for (const other of older) fs.rmSync(path.join(parent, other), { recursive: true, force: true });
    } catch (failure) {
      // Another session finished the same install first.
      if (!fs.existsSync(folder)) throw failure;
    }
  } finally {
    fs.rmSync(temporary, { recursive: true, force: true });
  }
  return entry();
}

/** Starts a tool that has a `package` or a `script`, and returns its exit code. */
function runTool(tool, args, { env, home }) {
  const entry = tool.package ? installedPackage(tool, home) : tool.script;
  const { status, error } = spawnSync(process.execPath, [entry, ...args], { env: withSettings(tool.env, env, home), stdio: 'inherit' });
  if (error) throw error;
  return status ?? 1;
}

module.exports = { findProgram, installedPackage, runTool, withSettings };
