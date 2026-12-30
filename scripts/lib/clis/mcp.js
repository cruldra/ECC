'use strict';

/**
 * Calls the tools of a remote MCP server from the shell, through [mcporter](https://github.com/openclaw/mcporter), so a server that has no command line of its own costs a session nothing until it is needed.
 */

const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { installedPackage, withSettings } = require('./run');

const MCPORTER = { name: 'mcporter', package: 'mcporter', version: '0.20.1' };
/** Some tools draw for minutes, and a call that is given up is charged and still runs on the server. */
const CALL_PATIENCE = 600_000;
/** The answer with all schemas of one server can take several hundred kilobytes. */
const LARGEST_ANSWER = 64 * 1024 * 1024;

/** Writes the configuration of one server. It names the variable that holds a key, never the key. */
function writeConfig({ name, mcp, header }, home) {
  const access = header ? { headers: { [header.name]: `$env:${header.variable}` } } : { auth: 'oauth' };
  const file = path.join(home, '.ecc', 'clis', 'mcp', `${name}.json`);
  const text = `${JSON.stringify({ mcpServers: { [name]: { url: mcp, ...access } }, imports: [] }, null, 2)}\n`;
  if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== text) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  }
  return file;
}

function typeOf(schema) {
  if (schema.enum) return schema.enum.join(' | ');
  if (schema.type === 'array') return `list of ${typeOf(schema.items || {})}`;
  return [schema.type || 'any'].flat().join(' | ');
}

/** The lines that explain the fields of an object, with the fields of the objects inside them indented below. */
function renderFields(schema, definitions, depth = 0, seen = []) {
  const required = schema.required || [];
  return Object.entries(schema.properties || {}).flatMap(([name, field]) => {
    const inner = field.items || field;
    const reference = inner.$ref && inner.$ref.split('/').pop();
    const target = reference ? { ...definitions[reference], ...(field.items ? {} : { description: field.description }) } : inner;
    const type = reference ? `${field.items ? 'list of ' : ''}object` : typeOf(field);
    const about = (field.description || target.description || '').replace(/\s+/g, ' ').trim();
    const line = `${'  '.repeat(depth)}- ${name} (${type}${required.includes(name) ? ', required' : ''})${about ? `: ${about}` : ''}`;
    if (!target.properties || seen.includes(reference)) return [line];
    return [line, ...renderFields(target, definitions, depth + 1, [...seen, reference])];
  });
}

function renderTool({ name, description = '', inputSchema = {} }, call) {
  const fields = renderFields(inputSchema, inputSchema.$defs || inputSchema.definitions || {});
  return [`# ${name}`, '', description.trim(), '', ...(fields.length ? ['Arguments:', ...fields] : ['No arguments.']), '', `Call it with: ${call} ${name}${fields.length ? ' key=value …' : ''}`].join(
    '\n'
  );
}

function renderTools(tools, call) {
  const lines = tools.map(({ name, description = '' }) => `- ${name}: ${description.trim().split(/\n|(?<=\.)\s/)[0]}`);
  return [...lines, '', `What one takes: ${call} <tool> --help`].join('\n');
}

/** Asks a server for its tools with their schemas; `start` runs mcporter. */
function readServerTools(server, start, hint) {
  const { status, stdout, stderr } = start(['list', server.name, '--json', '--schema'], { encoding: 'utf8', maxBuffer: LARGEST_ANSWER });
  let answer = {};
  try {
    answer = JSON.parse(stdout);
  } catch {
    // Reported below, with what the program said.
  }
  if (answer.tools) return answer.tools;
  const reason = String(answer.error || stderr || stdout || `exit code ${status}`)
    .trim()
    .split('\n')[0];
  throw new Error(`${server.name} did not list its tools: ${reason}${hint ? `. ${hint}` : ''}`);
}

const isHelp = argument => ['--help', '-h'].includes(argument);

/**
 * Runs `clis <server> …`: without arguments it lists the tools of the server, `<tool> --help` explains one, `login` signs in with the browser, and anything else is a call.
 *
 * @param call how `clis` starts this server, for the texts it prints
 * @return the exit code
 */
function runMcp(server, [tool, ...rest], { env, home, print = console.log, run = spawnSync }, call = `clis ${server.name}`) {
  const entry = installedPackage(MCPORTER, home);
  const variables = [...server.env, ...(server.header ? [server.header.variable] : [])];
  const hint = server.header ? '' : `If it asks for authorization, sign in once with: ${call} login`;
  const start = (args, options) => {
    const result = run(process.execPath, [entry, '--config', writeConfig(server, home), ...args], { env: withSettings(variables, env, home), ...options });
    if (result.error) throw result.error;
    return result;
  };

  if (tool === 'login') return start(['auth', server.name, ...rest], { stdio: 'inherit' }).status ?? 1;
  if (!tool || isHelp(tool)) {
    print(renderTools(readServerTools(server, start, hint), call));
    return 0;
  }
  if (rest.some(isHelp)) {
    const wanted = readServerTools(server, start, hint).find(({ name }) => name === tool);
    if (!wanted) throw new Error(`${server.name} has no tool ${tool}; list them with: ${call}`);
    print(renderTool(wanted, call));
    return 0;
  }
  const { status } = start(['call', `${server.name}.${tool}`, '--no-oauth', '--timeout', String(CALL_PATIENCE), ...rest], { stdio: 'inherit' });
  if (status !== 0 && hint) process.stderr.write(`${hint}\n`);
  return status ?? 1;
}

module.exports = { MCPORTER, renderTool, renderTools, runMcp, writeConfig };
