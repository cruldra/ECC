'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');
const { fileURLToPath } = require('url');
const { version } = require('../../../package.json');
const { ensureServer, openideaHome } = require('./server-home');
const { INSTRUCTIONS, TOOLS } = require('./tools');
const { Workspace, repositoryOf } = require('./workspace');

const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const MAX_ANSWER = 100000;
const ROOTS_PATIENCE = 2000;
const CLOSE_PATIENCE = 3000;
const LIBRARY = /[\\/](?:site-packages|node_modules)[\\/]/;
const PATH_ARGUMENTS = ['relative_path', 'cwd'];

/** Picks the project a call works in: the repository of the path it names, or the one the session was started in. */
class Workspaces {
  /** @param create makes the workspace of a root; replaced in tests */
  constructor({ home, cwd, create = (root, options) => new Workspace(root, home, options) }) {
    this.cwd = cwd;
    this.create = create;
    this.open = new Map();
  }

  /** The root of the session's own project, or `null` when it was started in a folder that only holds others. */
  defaultRoot() {
    const repository = repositoryOf(this.cwd);
    if (repository) return repository;
    const holdsRepositories = fs.readdirSync(this.cwd, { withFileTypes: true }).some(entry => entry.isDirectory() && fs.existsSync(path.join(this.cwd, entry.name, '.git')));
    return holdsRepositories || [os.homedir(), path.parse(this.cwd).root].includes(this.cwd) ? null : this.cwd;
  }

  rootFor(args) {
    const own = this.defaultRoot();
    const named = PATH_ARGUMENTS.map(key => args[key]).find(Boolean);
    if (!named || (own && !path.isAbsolute(named))) {
      if (own) return own;
      throw new Error(`${this.cwd} holds several projects; pass relative_path to say which one, such as \`<project>/<file>\``);
    }
    const absolute = path.resolve(this.cwd, named);
    if (own && (absolute === own || absolute.startsWith(own + path.sep) || LIBRARY.test(absolute))) return own;
    let existing = absolute;
    while (!fs.existsSync(existing)) existing = path.dirname(existing);
    const repository = repositoryOf(existing);
    if (repository) return repository;
    if (own) return own;
    throw new Error(`${named} is not in a git repository`);
  }

  for(args) {
    const root = fs.realpathSync(this.rootFor(args));
    if (!this.open.has(root)) this.open.set(root, this.create(root, { cwd: this.cwd }));
    return this.open.get(root);
  }

  close() {
    return Promise.allSettled([...this.open.values()].map(workspace => workspace.close()));
  }
}

function checkArguments(tool, args) {
  const { properties, required } = tool.inputSchema;
  const missing = required.filter(name => args[name] === undefined || args[name] === null);
  if (missing.length) throw new Error(`missing ${missing.join(', ')}`);
  const unknown = Object.keys(args).filter(name => !properties[name]);
  if (unknown.length) throw new Error(`unknown argument ${unknown.join(', ')}; ${tool.name} takes ${Object.keys(properties).join(', ')}`);
}

/** Speaks the [Model Context Protocol](https://modelcontextprotocol.io) over a pair of streams. */
class McpServer {
  constructor({ input, output, workspaces, prepare = () => {} }) {
    this.output = output;
    this.input = input;
    this.workspaces = workspaces;
    this.prepare = prepare;
    this.nextId = 1;
    this.waiting = new Map();
    this.writing = Promise.resolve();
    this.located = Promise.resolve();
  }

  send(message) {
    this.output.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
  }

  /** Reads messages until the client closes the stream. */
  listen() {
    const lines = readline.createInterface({ input: this.input, crlfDelay: Infinity });
    lines.on('line', line => {
      if (!line.trim()) return;
      let message;
      try {
        message = JSON.parse(line);
      } catch {
        this.send({ id: null, error: { code: -32700, message: 'Parse error' } });
        return;
      }
      this.receive(message);
    });
    return new Promise(resolve => lines.on('close', resolve));
  }

  receive(message) {
    if (message.method === undefined) {
      this.waiting.get(message.id)?.(message.result);
      this.waiting.delete(message.id);
      return;
    }
    if (message.id === undefined) {
      if (message.method === 'notifications/initialized') this.begin();
      return;
    }
    this.answer(message).then(
      result => this.send({ id: message.id, result }),
      error => this.send({ id: message.id, error: { code: error.code || -32603, message: error.message } })
    );
  }

  begin() {
    if (this.clientHasRoots) this.located = this.locate();
    this.prepare();
  }

  // A client may start its servers outside the project, and names the project's folder when asked.
  async locate() {
    const id = `roots-${this.nextId++}`;
    const answer = await new Promise(resolve => {
      this.waiting.set(id, resolve);
      setTimeout(resolve, ROOTS_PATIENCE).unref();
      this.send({ id, method: 'roots/list' });
    });
    const uri = answer?.roots?.[0]?.uri;
    if (uri?.startsWith('file:') && fs.existsSync(fileURLToPath(uri))) this.workspaces.cwd = fs.realpathSync(fileURLToPath(uri));
  }

  async answer({ method, params = {} }) {
    if (method === 'initialize') {
      this.clientHasRoots = Boolean(params.capabilities?.roots) && !this.workspaces.fixed;
      return {
        protocolVersion: PROTOCOL_VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : PROTOCOL_VERSIONS[0],
        capabilities: { tools: {} },
        serverInfo: { name: 'openidea', version },
        instructions: INSTRUCTIONS
      };
    }
    if (method === 'ping') return {};
    if (method === 'tools/list') {
      return { tools: TOOLS.map(({ name, description, inputSchema, writes }) => ({ name, description, inputSchema, annotations: { readOnlyHint: !writes, openWorldHint: false } })) };
    }
    if (method === 'tools/call') return this.call(params);
    throw Object.assign(new Error(`Method not found: ${method}`), { code: -32601 });
  }

  async call({ name, arguments: args = {} }) {
    const tool = TOOLS.find(candidate => candidate.name === name);
    if (!tool) throw Object.assign(new Error(`Unknown tool: ${name}`), { code: -32602 });
    try {
      checkArguments(tool, args);
      await this.located;
      const workspace = this.workspaces.for(args);
      const text = await this.inTurn(tool, () => tool.run(workspace, args));
      const shown = text.length > MAX_ANSWER ? `${text.slice(0, MAX_ANSWER)}\n… ${text.length - MAX_ANSWER} more characters; narrow the question to see them.` : text;
      return { content: [{ type: 'text', text: shown }] };
    } catch (error) {
      return { content: [{ type: 'text', text: `Error: ${error.message}` }], isError: true };
    }
  }

  /** Runs changes one after the other; a question waits for the changes asked for before it. */
  inTurn(tool, run) {
    const turn = this.writing.then(run);
    if (tool.writes) this.writing = turn.catch(() => {});
    return turn;
  }
}

/** Serves the tools on standard input and output until the session ends. */
async function main(env = process.env) {
  const home = openideaHome(env);
  const fixed = env.ECC_OPENIDEA_PROJECT;
  const workspaces = new Workspaces({ home, cwd: fs.realpathSync(fixed || process.cwd()) });
  workspaces.fixed = Boolean(fixed);
  const server = new McpServer({
    input: process.stdin,
    output: process.stdout,
    workspaces,
    // The first download takes a while; starting it now keeps the first call from waiting for all of it.
    prepare: () => ensureServer(home, { env }).catch(() => {})
  });
  let closing = null;
  const close = () => (closing ||= Promise.race([workspaces.close(), new Promise(resolve => setTimeout(resolve, CLOSE_PATIENCE))]));
  for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(signal, () => close().then(() => process.exit(0)));
  await server.listen();
  await close();
  process.exit(0);
}

module.exports = { McpServer, Workspaces, checkArguments, main };
