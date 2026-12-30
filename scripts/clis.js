#!/usr/bin/env node
'use strict';

/**
 * `clis` is the register of the command-line tools that agents use here. It does no job itself: it tells a session which tools there are, prints how one is used, and starts the ones that need an install, keys or an MCP client.
 */

const fs = require('fs');
const os = require('os');
const { callName, refreshBrief } = require('./lib/clis/brief');
const { addTool, readTools, removeTool } = require('./lib/clis/registry');
const { runMcp } = require('./lib/clis/mcp');
const { findProgram, runTool } = require('./lib/clis/run');

const USAGE = `Usage:
  clis                          the tools, as every session sees them
  clis help <name>              how a tool is used
  clis <name> <arguments>       start a tool that clis installs or gives its keys
  clis add <name> --use <when to reach for it> [options]
  clis remove <name>            forget a tool of this computer
`;

const ADD_USAGE = `Usage: clis add <name> --use <when to reach for it> [options]

  --use <text>        the line every session sees; name the jobs and the words people use for them
  --command <program> the program, if it is not called <name>
  --npm <pkg@1.2.3>   an npm package that clis installs on first use and starts as: clis <name>
  --mcp <address>     a remote MCP server, whose tools clis calls as: clis <name> <tool> key=value
  --header <H: VAR>   the header and the variable with its key; without it, clis <name> login opens the browser
  --env <A,B>         variables it needs, filled in from env in ~/.claude/settings.json (with --npm)
  --install <text>    how to install the program
  --help <command>    the command that lists its options, if that is not <program> --help
  --help-file <file>  Markdown with the usual commands, shown by clis help <name>; - reads standard input
  --replace           overwrite the tool if it is registered already

The tool becomes a Markdown file in ~/.config/clis, which can also be edited by hand.
Cloud and billing tools belong here without --npm: clis then only points to them and never runs them, so a permission for clis does not cover them.
`;

function parseAdd(args) {
  const fields = {};
  const names = [];
  const options = { replace: false, helpFile: undefined };
  for (let i = 0; i < args.length; i++) {
    const [, field] = /^--(use|command|npm|mcp|header|install|env|help|help-file)$/.exec(args[i]) || [];
    if (args[i] === '--replace') options.replace = true;
    else if (field) {
      const value = args[++i];
      if (value === undefined) throw new Error(`--${field} needs a value`);
      if (field === 'help-file') options.helpFile = value;
      else fields[field] = value;
    } else if (args[i].startsWith('--')) throw new Error(`unknown option ${args[i]}; see: clis add --help`);
    else names.push(args[i]);
  }
  if (names.length !== 1) throw new Error('give the tool one name; see: clis add --help');
  return { name: names[0], fields, ...options };
}

function renderHelp(tool, { env, home }) {
  const call = callName(env, home);
  const start = tool.command || `${call} ${tool.name}`;
  const isMissing = tool.command && !findProgram(tool.command, env);
  return [
    `# ${tool.name}`,
    '',
    tool.use,
    '',
    `Start it with: ${start} ${tool.mcp ? '<tool> key=value …' : '<arguments>'}`,
    ...(isMissing ? [`It is not installed here.${tool.install ? ` Install it with: ${tool.install}` : ''}`] : []),
    ...(tool.usage ? ['', tool.usage.replace(/\bclis (?=[a-z<])/g, `${call} `)] : []),
    ...(tool.mcp ? ['', `Its tools: ${start}`, `What one takes: ${start} <tool> --help`] : []),
    ...(tool.script || tool.mcp ? [] : ['', `All its options: ${tool.help || `${start} --help`}`])
  ].join('\n');
}

const isHelp = argument => ['--help', '-h'].includes(argument);

/** The commands of `clis` itself. Each gets its arguments and where it runs, and returns what to print. */
const COMMANDS = {
  add(args, { env, home }) {
    if (!args.length || isHelp(args[0])) return ADD_USAGE;
    const { name, fields, replace, helpFile } = parseAdd(args);
    const usage = helpFile ? fs.readFileSync(helpFile === '-' ? 0 : helpFile, 'utf8') : '';
    const file = addTool(name, fields, usage, { env, home, replace });
    refreshBrief(env, home);
    return `Registered in ${file}. New sessions see it.`;
  },
  help: ([name], place) => (name ? renderHelp(findTool(name, place), place) : USAGE),
  list: (_args, { env, home }) => refreshBrief(env, home),
  remove([name], { env, home }) {
    if (!name || isHelp(name)) return USAGE;
    const file = removeTool(name, { env, home });
    refreshBrief(env, home);
    return `Deleted ${file}`;
  }
};

/** Looks a tool up by name, and says on the error output which files of tools are broken. */
function findTool(name, { env, home }) {
  const { tools, problems } = readTools(env, home);
  for (const problem of problems) process.stderr.write(`clis: ${problem}\n`);
  if (!tools.has(name)) throw new Error(`there is no tool ${name}; the tools are ${[...tools.keys()].join(', ')}`);
  return tools.get(name);
}

function main([name = 'list', ...args], { env = process.env, home = os.homedir(), print = console.log } = {}) {
  const place = { env, home };
  const command = isHelp(name) ? COMMANDS.help : Object.hasOwn(COMMANDS, name) && COMMANDS[name];
  if (command) {
    print(command(args, place));
    return 0;
  }
  const tool = findTool(name, place);
  if (tool.command) throw new Error(`${name} is started by its own name: ${[tool.command, ...args].join(' ')}`);
  return tool.mcp ? runMcp(tool, args, { ...place, print }, `${callName(env, home)} ${name}`) : runTool(tool, args, place);
}

if (require.main === module) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    console.error(`clis: ${error.message}`);
    process.exitCode = 1;
  }
}

module.exports = { main, parseAdd, renderHelp };
