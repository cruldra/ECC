'use strict';

/**
 * The tools `clis` knows, each a Markdown file named after it: how it is started in the front matter, how it is used in the text.
 *
 * ECC ships some in `tools/`; the ones of this computer are in `~/.config/clis` and win over a shipped one with the same name.
 */

const fs = require('fs');
const path = require('path');

const SHIPPED = path.join(__dirname, 'tools');
const FIELDS = ['use', 'command', 'npm', 'script', 'mcp', 'header', 'install', 'env', 'help'];
const NAME = /^[a-z0-9][a-z0-9._-]*$/;
const PACKAGE = /^((?:@[\w.-]+\/)?[\w.-]+)@(\d+\.\d+\.\d+(?:-[\w.]+)?)$/;
/** The commands of `clis` itself, which no tool can be named after. */
const RESERVED = ['add', 'help', 'list', 'remove'];

function personalFolder(env, home) {
  return path.join(env.XDG_CONFIG_HOME || path.join(home, '.config'), 'clis');
}

/**
 * Reads a tool from the text of its file.
 *
 * @return `use` says when to reach for the tool. One with `npm` (`package@version`), `script` (a Node.js file next to its own) or `mcp` (the address of a remote MCP server) is started through `clis`, with the variables in `env` filled in. `header` is what an MCP server wants its key in, as `Name: VARIABLE`; without it the server is signed in to with the browser. Any other tool is started by its `command`. `help` is the command that lists its options, if that is not `--help`.
 * @throws Error when a field is missing or unknown, so a typo does not silently drop a tool
 */
function parseTool(name, text, folder) {
  const [, front, usage] = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text) || [];
  if (front === undefined) throw new Error('has no front matter between two lines of ---');
  const fields = {};
  for (const line of front.split(/\r?\n/).filter(part => part.trim())) {
    const [, field, value] = /^(\w+):\s*(.*?)\s*$/.exec(line) || [];
    if (!FIELDS.includes(field)) throw new Error(`has a line that is none of ${FIELDS.join(', ')}: ${line}`);
    fields[field] = value;
  }
  if (!fields.use) throw new Error('has no `use`, which says when to reach for the tool');
  const tool = { name, use: fields.use, usage: usage.trim(), install: fields.install, help: fields.help, env: (fields.env || '').split(/[\s,]+/).filter(Boolean) };
  if (fields.npm) {
    const [, packageName, version] = PACKAGE.exec(fields.npm) || [];
    if (!version) throw new Error(`needs an exact version in \`npm\`, such as ${fields.npm.replace(/(.)@.*$/, '$1')}@1.2.3`);
    return { ...tool, package: packageName, version };
  }
  if (fields.mcp) {
    if (!/^https:\/\/\S+$/.test(fields.mcp)) throw new Error('needs an https address in `mcp`');
    const [, header, variable] = /^([\w-]+):\s*([A-Z][A-Z0-9_]*)$/.exec(fields.header || '') || [];
    if (fields.header && !variable) throw new Error('needs the name of a header and of a variable in `header`, such as Authorization: MY_KEY');
    return { ...tool, mcp: fields.mcp, header: header && { name: header, variable } };
  }
  if (fields.script) return { ...tool, script: path.join(folder, fields.script) };
  return { ...tool, command: fields.command || name };
}

/** Every tool by name, and what is wrong with the files that could not be read. */
function readTools(env, home) {
  const tools = new Map();
  const problems = [];
  for (const folder of [SHIPPED, personalFolder(env, home)]) {
    const files = fs.existsSync(folder) ? fs.readdirSync(folder) : [];
    for (const file of files.filter(entry => entry.endsWith('.md')).sort()) {
      const name = file.slice(0, -3);
      try {
        if (!NAME.test(name) || RESERVED.includes(name)) throw new Error('cannot be the name of a tool');
        tools.set(name, { ...parseTool(name, fs.readFileSync(path.join(folder, file), 'utf8'), folder), isPersonal: folder !== SHIPPED });
      } catch (error) {
        problems.push(`${path.join(folder, file)} ${error.message}`);
      }
    }
  }
  return { tools, problems };
}

/** Writes the file of a tool of this computer, after checking that it can be read back. */
function addTool(name, fields, usage, { env, home, replace = false }) {
  if (!NAME.test(name) || RESERVED.includes(name)) throw new Error(`${name} cannot be the name of a tool`);
  const folder = personalFolder(env, home);
  const file = path.join(folder, `${name}.md`);
  if (fs.existsSync(file) && !replace) throw new Error(`${name} is registered already; edit ${file}, or pass --replace`);
  const front = FIELDS.filter(field => fields[field]).map(field => `${field}: ${String(fields[field]).replace(/\s+/g, ' ').trim()}`);
  const text = `---\n${front.join('\n')}\n---\n${usage.trim() ? `\n${usage.trim()}\n` : ''}`;
  try {
    parseTool(name, text, folder);
  } catch (error) {
    throw new Error(`${name} ${error.message}`, { cause: error });
  }
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(file, text);
  return file;
}

function removeTool(name, { env, home }) {
  const file = path.join(personalFolder(env, home), `${name}.md`);
  if (!NAME.test(name) || !fs.existsSync(file)) throw new Error(`${name} is not a tool registered on this computer`);
  fs.rmSync(file);
  return file;
}

module.exports = { addTool, parseTool, personalFolder, readTools, removeTool };
