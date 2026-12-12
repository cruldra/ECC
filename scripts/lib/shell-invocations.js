'use strict';

const os = require('os');
const path = require('path');
const { createBudget, scanShell } = require('../hooks/lib/shell-scan');

/**
 * Shell command parsing for hooks that must reason about which programs a
 * Bash command actually runs.
 *
 * Delegates shell lexing (quotes, escapes, redirections, heredocs, comments,
 * scopes, and command substitutions) to `scripts/hooks/lib/shell-scan.js` so
 * there is one shell scanner in the repo.
 */

// Programs that run another program passed as their arguments. The real
// invocation is what follows, so parsing steps past them.
const WRAPPER_COMMANDS = new Set([
  'env',
  'sudo',
  'doas',
  'nohup',
  'time',
  'command',
  'builtin',
  'exec',
  'nice',
  'ionice',
  'stdbuf',
  'xargs',
]);

const WRAPPER_VALUE_OPTIONS = {
  env: new Set(['-u', '--unset', '-C', '--chdir', '-S', '--split-string']),
  sudo: new Set(['-u', '--user', '-g', '--group', '-h', '--host', '-p', '--prompt', '-C', '-T', '-R', '-D']),
  nice: new Set(['-n', '--adjustment']),
  stdbuf: new Set(['-i', '--input', '-o', '--output', '-e', '--error']),
  xargs: new Set(['-I', '-L', '-n', '-P', '-s', '-d', '-E']),
  exec: new Set(['-a']),
};

const CONTROL_WORDS = new Set(['!', 'if', 'then', 'elif', 'while', 'until', 'do', 'else']);

// Shells whose `-c` argument is a script to parse in turn.
const SHELL_COMMANDS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'fish']);
const SHELL_OPTIONS_WITH_VALUE = new Set(['-o', '+o', '-O', '+O', '--rcfile', '--init-file']);

// Guards against pathological nesting of substitutions and `sh -c` payloads.
const MAX_PARSE_DEPTH = 5;

/**
 * Split shell text into words, honouring quotes and backslash escapes.
 * Returns the unquoted value of each word plus its span in the input, so
 * callers can scope further scanning to a token range.
 */
function tokenizeShellWords(input, start = 0, end = input.length) {
  const tokens = [];
  let value = '';
  let tokenStart = null;
  let quote = null;
  let escaped = false;

  function beginToken(index) {
    if (tokenStart === null) {
      tokenStart = index;
    }
  }

  function pushToken(index) {
    if (tokenStart === null) {
      return;
    }

    tokens.push({ value, start: tokenStart, end: index });
    value = '';
    tokenStart = null;
  }

  for (let i = start; i < end; i++) {
    const char = input.charAt(i);

    if (escaped) {
      beginToken(i - 1);
      value += char;
      escaped = false;
      continue;
    }

    if (quote) {
      if (char === quote) {
        quote = null;
        continue;
      }

      if (quote === '"' && char === '\\') {
        beginToken(i);
        escaped = true;
        continue;
      }

      beginToken(i);
      value += char;
      continue;
    }

    if (char === '"' || char === "'") {
      beginToken(i);
      quote = char;
      continue;
    }

    if (char === '\\') {
      beginToken(i);
      escaped = true;
      continue;
    }

    if (/\s/.test(char)) {
      pushToken(i);
      continue;
    }

    beginToken(i);
    value += char;
  }

  if (escaped) {
    value += '\\';
  }
  pushToken(end);

  return tokens;
}

/**
 * Reduce a token to the program name: strip any directory prefix and the
 * Windows `.exe` suffix so `/usr/bin/git` and `git.exe` both read as `git`.
 */
function commandName(token) {
  const base = token.split('/').pop().split('\\').pop();
  return base.toLowerCase().endsWith('.exe') ? base.slice(0, -4) : base;
}

function isEnvAssignment(token) {
  return /^[A-Za-z_][A-Za-z0-9_]*\+?=/.test(token);
}

/**
 * Turn scanned command words into `{ name, args, wordArgs }`, stepping past
 * leading control keywords, environment assignments, and wrapper programs.
 * Redirections were already separated into `command.redirects` by `scanShell`.
 */
function invocationFromWords(words) {
  let i = 0;
  let wrapped = false;
  while (i < words.length) {
    const word = words[i];
    if (!word.value) {
      i++;
      continue;
    }

    if (isEnvAssignment(word.raw || word.value)) {
      i++;
      continue;
    }

    if (!word.quoted && CONTROL_WORDS.has(word.value)) {
      i++;
      continue;
    }

    const name = commandName(word.value);
    if (WRAPPER_COMMANDS.has(name)) {
      wrapped = true;
      const valueFlags = WRAPPER_VALUE_OPTIONS[name];
      i++;
      while (i < words.length) {
        const next = words[i];
        if (next.value === '--') {
          i++;
          break;
        }
        if (next.value.startsWith('-')) {
          i += valueFlags && valueFlags.has(next.value) ? 2 : 1;
          continue;
        }
        if (name === 'env' && isEnvAssignment(next.value)) {
          i++;
          continue;
        }
        break;
      }
      continue;
    }

    const wordArgs = words.slice(i + 1);
    return {
      name,
      args: wordArgs.map(w => w.value),
      wordArgs,
      wrapped,
    };
  }

  return null;
}

function shellInlineScript(args) {
  let sawCode = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--' || arg === '-') {
      return sawCode ? (args[i + 1] || null) : null;
    }
    if (!/^[+-]/.test(arg)) {
      return sawCode ? arg : null;
    }
    if (SHELL_OPTIONS_WITH_VALUE.has(arg)) {
      i++;
      continue;
    }
    if (!arg.startsWith('--') && arg.startsWith('-')) {
      const flags = arg.slice(1);
      if (flags.includes('c')) sawCode = true;
      if (flags.endsWith('o') || flags.endsWith('O')) i++;
    }
  }
  return null;
}

function resolveScopeCwd(scope, scopeCwds, fallbackCwd) {
  if (!scope) return fallbackCwd;
  if (scopeCwds.has(scope)) return scopeCwds.get(scope);
  const parentCwd = scope.parent
    ? resolveScopeCwd(scope.parent, scopeCwds, fallbackCwd)
    : fallbackCwd;
  scopeCwds.set(scope, parentCwd);
  return parentCwd;
}

function resolveCdTarget(wordArgs, currentCwd) {
  if (!currentCwd) return currentCwd;
  let targetWord = null;
  for (let i = 0; i < wordArgs.length; i++) {
    const word = wordArgs[i];
    if (word.value === '--') {
      targetWord = wordArgs[i + 1] || null;
      break;
    }
    if (word.value === '-') return currentCwd;
    if (!word.quoted && /^-[LPe@]+$/.test(word.value)) continue;
    targetWord = word;
    break;
  }
  if (!targetWord) return os.homedir();
  if (targetWord.dynamic) return currentCwd;
  const target = targetWord.value;
  if (!target || target === '-') return currentCwd;
  if (target === '~') return os.homedir();
  if (target.startsWith('~/')) return path.join(os.homedir(), target.slice(2));
  return path.resolve(currentCwd, target);
}

function scanCommandSafe(text) {
  try {
    return scanShell(text, createBudget(text.length));
  } catch (err) {
    if (err instanceof RangeError) return { commands: [], nested: [], rootScope: null };
    throw err;
  }
}

function parseInvocationsWithContext(command, baseCwd, depth = 0) {
  const text = String(command || '');
  if (!text.trim() || depth > MAX_PARSE_DEPTH) return [];

  const scan = scanCommandSafe(text);
  const scopeCwds = new Map();
  if (scan.rootScope) scopeCwds.set(scan.rootScope, baseCwd);

  const invocations = [];

  for (const cmd of scan.commands) {
    if (cmd.scopeExit) {
      const closed = cmd.scopeExit;
      if (!closed.isolated && closed.parent && scopeCwds.has(closed)) {
        scopeCwds.set(closed.parent, scopeCwds.get(closed));
      }
      continue;
    }

    const currentCwd = resolveScopeCwd(cmd.scope, scopeCwds, baseCwd);
    const invocation = invocationFromWords(cmd.words);

    if (invocation) {
      invocations.push({ ...invocation, cwd: currentCwd });

      if (
        invocation.name === 'cd' &&
        !invocation.wrapped &&
        !cmd.pipeFrom &&
        !cmd.pipeTo &&
        !cmd.background
      ) {
        scopeCwds.set(cmd.scope, resolveCdTarget(invocation.wordArgs, currentCwd));
      }

      if (SHELL_COMMANDS.has(invocation.name)) {
        const script = shellInlineScript(invocation.args);
        if (script) {
          invocations.push(...parseInvocationsWithContext(script, currentCwd, depth + 1));
        }
      }
    }

    for (const body of cmd.nested) {
      invocations.push(...parseInvocationsWithContext(body, currentCwd, depth + 1));
    }
  }

  return invocations;
}

/**
 * Parse a Bash command into the invocations it performs.
 *
 * Each entry is `{ name, args }` where `name` is the program name without
 * path or `.exe`, and `args` are its unquoted arguments (excluding shell
 * redirections). Invocations inside command substitutions and `sh -c` payloads
 * are included.
 */
function parseInvocations(command, depth = 0) {
  return parseInvocationsWithContext(command, null, depth)
    .map(({ name, args }) => ({ name, args }));
}

/** Invocations of a given program, e.g. `findInvocations(cmd, 'git')`. */
function findInvocations(command, name) {
  return parseInvocations(command).filter(invocation => invocation.name === name);
}

// Git global flags that consume the following token as their value; the
// subcommand is the first bare word that is not one of those values.
const GIT_GLOBAL_FLAGS_WITH_VALUE = new Set([
  '-c',
  '-C',
  '--git-dir',
  '--work-tree',
  '--namespace',
  '--super-prefix',
  '--exec-path',
  '--config-env',
]);

const GIT_PATH_FLAGS = {
  '-C': 'cwd',
  '--git-dir': 'gitDir',
  '--work-tree': 'workTree',
};

function resolveStaticDir(base, value, word) {
  if (!base || !value || (word && word.dynamic)) return null;
  return path.resolve(base, value);
}

function applyGitPathFlag(state, arg, args, i, wordArgs) {
  if (Object.prototype.hasOwnProperty.call(GIT_PATH_FLAGS, arg)) {
    const key = GIT_PATH_FLAGS[arg];
    const resolved = resolveStaticDir(state.cwd, args[i + 1], wordArgs && wordArgs[i + 1]);
    if (resolved) state[key] = resolved;
    return 1;
  }

  const eq = arg.indexOf('=');
  if (eq > 0) {
    const flag = arg.slice(0, eq);
    if (flag === '--git-dir' || flag === '--work-tree') {
      const resolved = resolveStaticDir(state.cwd, arg.slice(eq + 1), wordArgs && wordArgs[i]);
      if (resolved) state[GIT_PATH_FLAGS[flag]] = resolved;
      return 0;
    }
  }

  return -1;
}

function parseGitInvocation(args, baseCwd = null, wordArgs = null) {
  const state = { cwd: baseCwd, gitDir: null, workTree: null };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const pathAdvance = applyGitPathFlag(state, arg, args, i, wordArgs);
    if (pathAdvance >= 0) {
      i += pathAdvance;
      continue;
    }
    if (GIT_GLOBAL_FLAGS_WITH_VALUE.has(arg)) {
      i++;
      continue;
    }
    if (arg.startsWith('-')) continue;

    return {
      name: arg,
      args: args.slice(i + 1),
      cwd: state.cwd,
      gitDir: state.gitDir,
      workTree: state.workTree,
    };
  }

  return null;
}

/**
 * Split `git` arguments into its subcommand and that subcommand's arguments.
 * Returns null when no subcommand is present (`git --version`).
 */
function gitSubcommand(args) {
  const parsed = parseGitInvocation(args);
  return parsed ? { name: parsed.name, args: parsed.args } : null;
}

/** Git subcommands invoked by a command line, as `{ name, args }`. */
function gitSubcommands(command) {
  return parseInvocations(command)
    .filter(invocation => invocation.name.toLowerCase() === 'git')
    .map(invocation => gitSubcommand(invocation.args))
    .filter(Boolean);
}

/**
 * Resolve every git subcommand in `command` together with its effective
 * working directory (accounting for `cd`, subshell isolation, and `git -C`)
 * and optional `--git-dir` / `--work-tree` overrides.
 */
function resolveGitInvocations(command, baseCwd) {
  return parseInvocationsWithContext(command, baseCwd)
    .filter(invocation => invocation.name.toLowerCase() === 'git')
    .map(invocation => parseGitInvocation(invocation.args, invocation.cwd, invocation.wordArgs))
    .filter(Boolean);
}

module.exports = {
  tokenizeShellWords,
  parseInvocations,
  findInvocations,
  gitSubcommand,
  gitSubcommands,
  resolveGitInvocations,
  commandName,
  WRAPPER_COMMANDS,
  SHELL_COMMANDS,
};
