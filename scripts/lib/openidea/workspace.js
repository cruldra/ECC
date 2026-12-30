'use strict';

const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const { promisify } = require('util');
const { McpClient } = require('./mcp-client');
const { attach } = require('./server-client');
const { ensureServer, prepareProjectHome, pruneProjectHomes, serverEnvironment } = require('./server-home');
const { findPythonEnvironment, pythonSettings } = require('./python-environment');
const { Positions, applyEdits, readText, writeText } = require('./text');

const run = promisify(execFile);
const GIT_OUTPUT_LIMIT = 256 * 1024 * 1024;
const PROJECT_WINDOW = 'main';
const SYNTAX_WINDOW = 'syntax';
const INDEX_PATIENCE = 20000;
const ENDPOINT_PATIENCE = 10000;
const LOADING_PATIENCE = 120000;
// How long the server's file watcher takes to notice a change, with a margin: about 120 ms was measured.
const WATCHER_DELAY = 400;
const IDLE_CHECK = 5 * 60 * 1000;
const IDLE_LIMIT = 30 * 60 * 1000;
// The language server that answers for a file, installed the first time one is needed.
const LANGUAGE_SERVERS = [
  [/\.pyi?$/, 'basedpyright'],
  [/\.[cm]?[jt]sx?$/, 'vtsls'],
  [/\.go$/, 'gopls'],
  [/\.rs$/, 'rust-analyzer'],
  [/\.java$/, 'jdtls'],
  [/\.kts?$/, 'kotlin-lsp'],
  [/\.(?:c|h|cc|cpp|cxx|hpp|hh|m|mm)$/, 'clangd'],
  [/\.cs$/, 'roslyn-language-server'],
  [/\.php$/, 'intelephense'],
  [/\.rb$/, 'ruby-lsp'],
  [/\.swift$/, 'sourcekit-lsp'],
  [/\.lua$/, 'lua-language-server'],
  [/\.vue$/, 'vue-language-server'],
  [/\.svelte$/, 'svelte-language-server'],
  [/\.dart$/, 'dart'],
  [/\.scala$/, 'metals'],
  [/\.zig$/, 'zls']
];
const SKIPPED_FOLDERS = new Set(['.git', 'node_modules', '.venv', 'venv', '__pycache__', 'dist', 'build', 'target']);

const sleep = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

/** The repository that holds `start`, or `null` outside of any. */
function repositoryOf(start) {
  for (let folder = path.resolve(start); ; folder = path.dirname(folder)) {
    if (fs.existsSync(path.join(folder, '.git'))) return folder;
    if (folder === path.dirname(folder)) return null;
  }
}

function walk(folder, base = folder) {
  return fs.readdirSync(folder, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) return SKIPPED_FOLDERS.has(entry.name) ? [] : walk(full, base);
    return entry.isFile() ? [path.relative(base, full)] : [];
  });
}

/** Notices when a language server loads a project. What it answers meanwhile looks complete but misses the files it has not read yet. */
class LoadingWatch {
  constructor() {
    this.count = 0;
    this.active = new Set();
  }

  observe(event) {
    if (event.type === 'languageServer' && event.status === 'starting') this.count++;
    if (event.type !== 'task' || !/^Initializing\b/.test(event.title || '')) return;
    if (event.done) this.active.delete(event.id);
    else {
      if (!this.active.has(event.id)) this.count++;
      this.active.add(event.id);
    }
  }

  /** Repeats a question until it is answered without anything being loaded in the meantime. */
  async answer(ask) {
    for (const deadline = Date.now() + LOADING_PATIENCE; ;) {
      const before = this.count;
      const answer = await ask();
      while (this.active.size && Date.now() < deadline) await sleep(20);
      if (this.count === before || Date.now() >= deadline) return answer;
    }
  }
}

/** A project opened in [openidea-server](https://openidea.sh/en/guide/remote/server), which starts on the first question asked of it. */
class Workspace {
  /**
   * @param root the project's folder
   * @param home the folder the server and the language servers are installed in
   * @param cwd the folder the session works in, where a path that doesn't exist below the root is looked for next
   */
  constructor(root, home, { env = process.env, cwd = root } = {}) {
    this.given = path.resolve(root);
    this.root = fs.realpathSync(root);
    this.cwd = fs.existsSync(cwd) ? fs.realpathSync(cwd) : this.root;
    this.home = home;
    this.tools = new Map();
    this.env = env;
    this.lastWrite = 0;
    this.started = null;
  }

  /** The files git tracks or would track, relative to the root; without git, all but the usual build folders. */
  async files() {
    try {
      const { stdout } = await run('git', ['ls-files', '-coz', '--exclude-standard'], { cwd: this.root, maxBuffer: GIT_OUTPUT_LIMIT });
      return [...new Set(stdout.split('\0').filter(Boolean))].filter(file => fs.existsSync(path.join(this.root, file)));
    } catch {
      return walk(this.root);
    }
  }

  /** Starts the server and opens the project once; after a lost connection, again. */
  async start() {
    if (this.client?.closed) this.started = null;
    this.started ||= this.open().catch(error => {
      this.started = null;
      throw error;
    });
    return this.started;
  }

  async open() {
    pruneProjectHomes(this.home);
    const binary = await ensureServer(this.home, { env: this.env });
    this.python = findPythonEnvironment(this.root, await this.files());
    this.projectHome = prepareProjectHome(this.home, this.root, pythonSettings(this.python));
    const syntaxRoot = path.join(this.home, 'syntax');
    fs.mkdirSync(syntaxRoot, { recursive: true });
    const client = await attach(binary, this.root, serverEnvironment(this.projectHome, this.env));
    this.loading = new LoadingWatch();
    this.indexed = new Promise(resolve => {
      client.onEvent = event => {
        this.loading.observe(event);
        if (event.type === 'indexState' && !event.indexing && event.files > 0) resolve();
      };
      setTimeout(resolve, INDEX_PATIENCE).unref();
    });
    this.client = client;
    // An empty folder nobody trusts: files opened in this window are parsed, but no language server starts for them.
    await client.invoke('open_project', { path: syntaxRoot }, SYNTAX_WINDOW);
    await client.invoke('project_trust_set', { path: this.root, trusted: true, folder: false }, PROJECT_WINDOW);
    await client.invoke('open_project', { path: this.root }, PROJECT_WINDOW);
    this.mcp = new McpClient(await this.endpoint(), this.root);
    this.lastUse = path.join(this.projectHome, 'last-use');
    clearInterval(this.idleTimer);
    this.idleTimer = setInterval(() => this.stopIdleServers().catch(() => {}), IDLE_CHECK);
    this.idleTimer.unref();
  }

  /** Stops the language servers when no session has asked them anything for half an hour. They take most of the memory, and the next question starts them again. */
  async stopIdleServers(limit = IDLE_LIMIT) {
    if (!fs.existsSync(this.lastUse) || Date.now() - fs.statSync(this.lastUse).mtimeMs < limit || this.debugger?.root) return;
    for (const { id, status } of await this.client.invoke('lsp_servers')) if (status === 'ready') await this.client.invoke('lsp_stop', { server: id });
  }

  /** Makes sure the language server of a file is installed, and notes that it is in use. */
  async useLanguageServer(file) {
    await this.start();
    fs.writeFileSync(this.lastUse, '');
    const [, server] = LANGUAGE_SERVERS.find(([pattern]) => pattern.test(file)) || [];
    if (server) await this.installTool(server);
  }

  // The server writes the address and token of its MCP server a moment after it starts.
  async endpoint() {
    const file = path.join(this.projectHome, 'data', 'mcp', 'server.json');
    const { pid } = (await this.client.invoke('mcp_server_status', {}, PROJECT_WINDOW).catch(() => null)) || {};
    for (const deadline = Date.now() + ENDPOINT_PATIENCE; Date.now() < deadline; await sleep(50)) {
      try {
        const endpoint = JSON.parse(fs.readFileSync(file, 'utf8'));
        process.kill(endpoint.pid, 0);
        if (!pid || pid === endpoint.pid) return endpoint;
      } catch {
        // Not written yet, or left by a server that is gone.
      }
    }
    throw new Error('the MCP server of openidea-server did not start');
  }

  /** Closes the project, so the server can stop once no other session has it open. */
  async close() {
    clearInterval(this.idleTimer);
    if (!this.client || this.client.closed) return;
    const { client } = this;
    await Promise.allSettled([PROJECT_WINDOW, SYNTAX_WINDOW].map(window => client.invoke('close_project', {}, window)));
    client.input.end();
  }

  /** The absolute path of a file named relative to the root, or else to the folder the session works in. */
  resolve(file) {
    if (path.isAbsolute(file)) {
      const relative = path.relative(this.given, file);
      return relative.startsWith('..') || path.isAbsolute(relative) ? path.resolve(file) : path.join(this.root, relative);
    }
    const candidates = [this.root, this.cwd].map(base => path.resolve(base, file));
    return candidates.find(candidate => fs.existsSync(candidate)) || candidates.find(candidate => fs.existsSync(path.dirname(candidate))) || candidates[0];
  }

  /** `file` relative to the root, or absolute when it is outside. */
  display(file) {
    const relative = path.relative(this.root, file);
    return relative.startsWith('..') || path.isAbsolute(relative) ? file : relative || '.';
  }

  /** Runs a command on a document opened for the time of the call. */
  async withDocument(file, window, use) {
    await this.start();
    const document = await this.client.invoke('doc_open', { path: file }, window);
    try {
      return await use(document);
    } finally {
      await this.client.invoke('doc_close', { doc: document.id }, window).catch(() => {});
    }
  }

  /** The symbols of a file, from its syntax alone, with the text they were found in. */
  outline(file) {
    return this.withDocument(file, SYNTAX_WINDOW, async document => ({
      items: await this.client.invoke('doc_outline', { doc: document.id }, SYNTAX_WINDOW),
      positions: new Positions(readText(file)),
      language: document.language
    }));
  }

  /** The files that define a symbol called `name`, or one whose name contains it, below `folder`. */
  async filesDefining(name, folder, contains = false) {
    await this.settle();
    await this.indexed;
    const inside = match => match.path === folder || match.path.startsWith(folder + path.sep);
    const matches = contains
      ? (await this.client.invoke('find_symbols', { query: name, filter: 'all', limit: 1000 }, PROJECT_WINDOW)).filter(match => match.name.toLowerCase().includes(name.toLowerCase()))
      : await this.client.invoke('find_symbols_named', { names: [name], within: folder }, PROJECT_WINDOW);
    return [...new Set(matches.filter(inside).map(match => match.path))];
  }

  /** Waits until the server has seen the last file this session wrote. */
  async settle() {
    await this.start();
    const remaining = this.lastWrite + WATCHER_DELAY - Date.now();
    if (remaining > 0) await sleep(remaining);
  }

  /** Asks a tool of the server's MCP server about a zero-based position. */
  async ask(tool, file, position, args = {}) {
    await this.useLanguageServer(file);
    await this.settle();
    return this.loading.answer(() => this.mcp.callText(tool, { filePath: this.display(file), line: position.line + 1, column: position.col + 1, ...args }));
  }

  /** Like [ask], collecting every page of a tool that answers with `items`. */
  async askAll(tool, file, position, args = {}) {
    const items = [];
    for (let offset = 0; offset !== undefined;) {
      const page = JSON.parse(await this.ask(tool, file, position, { ...args, limit: 500, offset }));
      items.push(...page.items);
      offset = page.more ? page.nextOffset : undefined;
    }
    return items;
  }

  /** Installs a language tool of the server unless it is there already. */
  installTool(name) {
    if (!this.tools.has(name)) {
      const install = async () => {
        await this.start();
        const [tool] = await this.client.invoke('tools_list', { names: [name] });
        if (tool && tool.status !== 'missing') return tool;
        return this.client.invoke('tools_install', { name, request: this.client.requestId(), onEvent: () => {} });
      };
      this.tools.set(
        name,
        install().catch(error => {
          this.tools.delete(name);
          throw new Error(`${name} could not be installed: ${error.message}`);
        })
      );
    }
    return this.tools.get(name);
  }

  /** @throws Error for a path outside the project, which no tool changes */
  writable(file) {
    const absolute = this.resolve(file);
    let existing = absolute;
    while (!fs.existsSync(existing)) existing = path.dirname(existing);
    const real = path.join(fs.realpathSync(existing), path.relative(existing, absolute));
    const relative = path.relative(this.root, real);
    if (relative.startsWith('..') || path.isAbsolute(relative) || relative.split(path.sep)[0] === '.git') throw new Error(`${file} is outside the project ${this.root}`);
    return absolute;
  }

  /** Writes the new text of several files, all of them checked first. */
  write(texts) {
    const files = [...texts].map(([file, text]) => [this.writable(file), text]);
    for (const [file, text] of files) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      writeText(file, text);
    }
    this.lastWrite = Date.now();
    return files.map(([file]) => this.display(file));
  }

  /** Carries out the edit a language server proposed, and returns the files it touched. */
  applyWorkspaceEdit(edit) {
    const texts = new Map();
    const textOf = file => texts.get(file) ?? (fs.existsSync(file) ? readText(file) : '');
    const touched = [];
    for (const change of edit.files) {
      if (change.kind === 'edit') {
        const positions = new Positions(textOf(change.path));
        const edits = change.edits.map(({ range, new_text: text }) => [positions.offset(range.start), positions.offset(range.end), text]);
        texts.set(change.path, applyEdits(positions.text, edits));
      } else if (change.kind === 'create') {
        if (!fs.existsSync(change.path)) texts.set(change.path, textOf(change.path));
      } else {
        throw new Error(`the language server asked to ${change.kind} ${change.path || change.from}`);
      }
    }
    touched.push(...this.write(texts));
    return touched;
  }
}

module.exports = { LoadingWatch, PROJECT_WINDOW, SYNTAX_WINDOW, Workspace, repositoryOf };
