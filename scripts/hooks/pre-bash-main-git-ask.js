#!/usr/bin/env node
'use strict';

const { spawnSync } = require('child_process');
const path = require('path');
const { parseBoolean } = require('../lib/hook-flags');
const { gitSubcommands, resolveGitInvocations } = require('../lib/shell-invocations');

const MAX_STDIN = 1024 * 1024;

const COMMIT_REASON = '当前在 main 分支。提交需要你点一次授权，避免未经审查就写入历史。';
const BRANCH_REASON = '在主工作区新建分支或 worktree 需要你点一次授权。小改动可以直接在 main 做完。';

function parseInput(rawInput) {
  if (rawInput && typeof rawInput === 'object') return rawInput;
  try {
    return JSON.parse(String(rawInput || '{}'));
  } catch {
    return {};
  }
}

function extractCommand(data) {
  return String(data?.tool_input?.command || '');
}

function extractCwd(data) {
  const cwd = data?.cwd || data?.tool_input?.cwd;
  return cwd ? String(cwd) : process.cwd();
}

const COMMIT_OPTIONS_WITH_VALUE = new Set([
  '-m', '--message',
  '-F', '--file',
  '-C', '--reuse-message',
  '-c', '--reedit-message',
  '-t', '--template',
  '--author', '--date',
  '--fixup', '--squash',
  '--cleanup', '--pathspec-from-file', '--trailer',
]);
const COMMIT_SHORT_VALUE_FLAGS = new Set(['m', 'F', 'C', 'c', 't']);
const COMMIT_SHORT_OPTIONAL_VALUE_FLAGS = new Set(['u', 'S']);

function isCommitAction(args) {
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--') break;
    if (arg === '--help' || arg === '--dry-run') return false;
    if (COMMIT_OPTIONS_WITH_VALUE.has(arg)) {
      i++;
      continue;
    }
    if (arg.startsWith('--') || !arg.startsWith('-') || arg === '-') continue;
    const cluster = arg.slice(1);
    for (let j = 0; j < cluster.length; j++) {
      const flag = cluster[j];
      if (flag === 'h') return false;
      if (COMMIT_SHORT_VALUE_FLAGS.has(flag)) {
        if (j === cluster.length - 1) i++;
        break;
      }
      if (COMMIT_SHORT_OPTIONAL_VALUE_FLAGS.has(flag)) break;
    }
  }
  return true;
}

function isCommitSubcommand(sub) {
  return sub.name === 'commit' && isCommitAction(sub.args);
}

function isGitCommit(command) {
  return gitSubcommands(command).some(isCommitSubcommand);
}

// Long options that put `git branch` into list, delete, rename, copy,
// upstream, description, or help mode — never creating a new branch.
const BRANCH_NON_CREATE_LONG_FLAGS = new Set([
  '--delete',
  '--move',
  '--copy',
  '--list',
  '--all',
  '--remotes',
  '--show-current',
  '--edit-description',
  '--unset-upstream',
  '--set-upstream-to',
  '--contains',
  '--no-contains',
  '--merged',
  '--no-merged',
  '--points-at',
  '--help',
]);

const BRANCH_NON_CREATE_SHORT_FLAGS = new Set([
  'd', 'D',
  'm', 'M',
  'c', 'C',
  'l',
  'a', 'r',
  'u',
  'h',
]);

// `git branch` options that consume the next token as their value without
// themselves forcing non-create mode.
const BRANCH_VALUE_FLAGS = new Set(['--sort', '--format']);

function createsBranchRef(args) {
  let hasPositional = false;
  let afterDoubleDash = false;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (afterDoubleDash) {
      hasPositional = true;
      continue;
    }
    if (arg === '--') {
      afterDoubleDash = true;
      continue;
    }
    if (arg.startsWith('--')) {
      const flagName = arg.split('=', 1)[0];
      if (BRANCH_NON_CREATE_LONG_FLAGS.has(flagName)) return false;
      if (BRANCH_VALUE_FLAGS.has(arg)) i++;
      continue;
    }
    if (arg.startsWith('-') && arg.length > 1) {
      for (let j = 1; j < arg.length; j++) {
        if (BRANCH_NON_CREATE_SHORT_FLAGS.has(arg[j])) return false;
      }
      continue;
    }
    hasPositional = true;
  }

  return hasPositional;
}

const CHECKOUT_VALUE_FLAGS = new Set(['--conflict', '--pathspec-from-file']);

function isCheckoutCreate(args) {
  let creates = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--') break;
    if (arg === '--help') return false;
    if (arg === '--orphan') {
      creates = true;
      continue;
    }
    if (CHECKOUT_VALUE_FLAGS.has(arg)) {
      i++;
      continue;
    }
    if (arg.startsWith('--') || !arg.startsWith('-') || arg === '-') continue;
    for (let j = 1; j < arg.length; j++) {
      const flag = arg[j];
      if (flag === 'h') return false;
      if (flag === 'b' || flag === 'B') {
        creates = true;
        break;
      }
    }
  }
  return creates;
}

const SWITCH_VALUE_FLAGS = new Set(['--conflict']);

function isSwitchCreate(args) {
  let creates = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--') break;
    if (arg === '--help') return false;
    const flagName = arg.startsWith('--') ? arg.split('=', 1)[0] : '';
    if (flagName === '--create' || flagName === '--force-create' || flagName === '--orphan') {
      creates = true;
      continue;
    }
    if (SWITCH_VALUE_FLAGS.has(arg)) {
      i++;
      continue;
    }
    if (arg.startsWith('--') || !arg.startsWith('-') || arg === '-') continue;
    for (let j = 1; j < arg.length; j++) {
      const flag = arg[j];
      if (flag === 'h') return false;
      if (flag === 'c' || flag === 'C') {
        creates = true;
        break;
      }
    }
  }
  return creates;
}

function isWorktreeAdd(args) {
  let sub = null;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--') break;
    if (arg === '--help' || arg === '-h') return false;
    if (!sub && !arg.startsWith('-')) sub = arg;
  }
  return sub === 'add';
}

function createsBranch(sub) {
  if (sub.name === 'checkout') return isCheckoutCreate(sub.args);
  if (sub.name === 'switch') return isSwitchCreate(sub.args);
  if (sub.name === 'branch') return createsBranchRef(sub.args);
  if (sub.name === 'worktree') return isWorktreeAdd(sub.args);
  return false;
}

function isBranchCreate(command) {
  return gitSubcommands(command).some(createsBranch);
}

function git(cwd, args, repoOpts = {}) {
  const prefix = [];
  if (repoOpts.gitDir) prefix.push('--git-dir', repoOpts.gitDir);
  if (repoOpts.workTree) prefix.push('--work-tree', repoOpts.workTree);
  const result = spawnSync('git', [...prefix, ...args], {
    cwd,
    encoding: 'utf8',
    timeout: 3000,
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  if (result.status !== 0) return '';
  return String(result.stdout || '').trim();
}

function currentBranch(cwd, repoOpts) {
  return git(cwd, ['symbolic-ref', '--short', 'HEAD'], repoOpts)
    || git(cwd, ['rev-parse', '--abbrev-ref', 'HEAD'], repoOpts);
}

function isPrimaryWorktree(cwd, repoOpts) {
  let common = git(cwd, ['rev-parse', '--path-format=absolute', '--git-common-dir'], repoOpts);
  let gitdir = git(cwd, ['rev-parse', '--path-format=absolute', '--git-dir'], repoOpts);
  if (!common || !gitdir) {
    common = git(cwd, ['rev-parse', '--git-common-dir'], repoOpts);
    gitdir = git(cwd, ['rev-parse', '--git-dir'], repoOpts);
    if (common) common = path.resolve(cwd, common);
    if (gitdir) gitdir = path.resolve(cwd, gitdir);
  }
  if (!common || !gitdir) return false;
  return path.resolve(common) === path.resolve(gitdir);
}

function ask(reason) {
  return {
    stdout: JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'ask',
        permissionDecisionReason: reason,
      },
    }),
    exitCode: 0,
  };
}

function isMainGitAskEnabled(env = process.env) {
  const raw = env.ECC_MAIN_GIT_ASK !== undefined
    ? env.ECC_MAIN_GIT_ASK
    : env.CLAUDE_PLUGIN_OPTION_MAIN_GIT_ASK;
  if (raw === undefined) return true;
  return parseBoolean(raw, true);
}

function run(rawInput) {
  if (!isMainGitAskEnabled()) return { exitCode: 0 };
  const data = parseInput(rawInput);
  const command = extractCommand(data);
  const baseCwd = extractCwd(data);
  const subcommands = resolveGitInvocations(command, baseCwd);
  if (subcommands.length === 0) return { exitCode: 0 };

  const branchCache = new Map();
  const primaryCache = new Map();
  const repoKey = sub => `${sub.cwd || ''}\0${sub.gitDir || ''}\0${sub.workTree || ''}`;

  const branchOf = sub => {
    const key = repoKey(sub);
    if (!branchCache.has(key)) {
      branchCache.set(key, currentBranch(sub.cwd || baseCwd, sub));
    }
    return branchCache.get(key);
  };

  const isPrimaryOf = sub => {
    const key = repoKey(sub);
    if (!primaryCache.has(key)) {
      primaryCache.set(key, isPrimaryWorktree(sub.cwd || baseCwd, sub));
    }
    return primaryCache.get(key);
  };

  if (subcommands.some(sub => isCommitSubcommand(sub) && branchOf(sub) === 'main')) {
    return ask(COMMIT_REASON);
  }
  if (subcommands.some(sub => createsBranch(sub) && isPrimaryOf(sub))) {
    return ask(BRANCH_REASON);
  }
  return { exitCode: 0 };
}

module.exports = {
  run,
  isGitCommit,
  isBranchCreate,
  isMainGitAskEnabled,
  COMMIT_REASON,
  BRANCH_REASON,
};

if (require.main === module) {
  let raw = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', chunk => {
    if (raw.length < MAX_STDIN) raw += chunk.substring(0, MAX_STDIN - raw.length);
  });
  process.stdin.on('end', () => {
    const result = run(raw);
    if (result.stderr) process.stderr.write(result.stderr);
    if (result.stdout) process.stdout.write(result.stdout);
    process.exitCode = Number.isInteger(result.exitCode) ? result.exitCode : 0;
  });
}
