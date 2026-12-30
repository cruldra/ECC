'use strict';

const { spawn } = require('child_process');

// The version of the JSON-RPC protocol spoken by the [openidea-server](https://openidea.sh/en/guide/remote/server) release ECC pins.
const PROTOCOL_VERSION = 5;
const HEADER_END = Buffer.from('\r\n\r\n');
const METHOD_NOT_FOUND = -32601;
const STDERR_KEPT = 4000;

/** An error [openidea-server](https://openidea.sh/en/guide/remote/server) answered a command with; `kind` is its category, such as `notFound`. */
class ServerError extends Error {
  constructor(message, kind) {
    super(message);
    this.name = 'ServerError';
    this.kind = kind;
  }
}

// Commands report their errors as JSON inside the message of the JSON-RPC error.
function toServerError(error) {
  try {
    const { message, kind } = JSON.parse(error.message);
    if (message) return new ServerError(message, kind);
  } catch {
    // The message is plain text: the request itself was refused.
  }
  return new ServerError(error.message || 'openidea-server refused the request', 'protocol');
}

/** A session's connection to the shared [openidea-server](https://openidea.sh/en/guide/remote/server) daemon. Sessions that open the same project share its index and language servers. */
class ServerClient {
  /**
   * @param input the stream to the server
   * @param output the stream from the server
   * @param name tells this client apart from the others; a second client of the same name replaces the first
   */
  constructor(input, output, name) {
    this.input = input;
    this.name = name;
    this.nextId = 1;
    this.waiting = new Map();
    this.channels = new Map();
    this.buffer = Buffer.alloc(0);
    this.closed = null;
    this.onEvent = () => {};
    output.on('data', chunk => this.receive(chunk));
    output.on('close', () => this.fail(new Error('openidea-server closed the connection')));
    input.on('error', error => this.fail(error));
  }

  receive(chunk) {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    for (;;) {
      const headerEnd = this.buffer.indexOf(HEADER_END);
      if (headerEnd < 0) return;
      const length = Number(/content-length:\s*(\d+)/i.exec(this.buffer.toString('latin1', 0, headerEnd))?.[1]);
      const start = headerEnd + HEADER_END.length;
      if (!Number.isInteger(length)) return this.fail(new Error('openidea-server sent a message without a length'));
      if (this.buffer.length < start + length) return;
      const message = JSON.parse(this.buffer.toString('utf8', start, start + length));
      this.buffer = this.buffer.subarray(start + length);
      this.dispatch(message);
    }
  }

  dispatch(message) {
    if (message.method && message.id !== undefined) {
      this.send({ id: message.id, error: { code: METHOD_NOT_FOUND, message: `${message.method} is not available without a window` } });
    } else if (message.method === 'channel') {
      this.channels.get(message.params.id)?.(message.params.data);
    } else if (message.method === 'channelEnd') {
      this.channels.delete(message.params.id);
    } else if (message.method === 'event') {
      this.onEvent(message.params.event);
    } else if (this.waiting.has(message.id)) {
      const { resolve, reject } = this.waiting.get(message.id);
      this.waiting.delete(message.id);
      if (message.error) reject(toServerError(message.error));
      else resolve(message.result);
    }
  }

  fail(error) {
    if (this.closed) return;
    this.closed = error;
    for (const { reject } of this.waiting.values()) reject(error);
    this.waiting.clear();
  }

  send(message) {
    const body = Buffer.from(JSON.stringify({ jsonrpc: '2.0', ...message }));
    this.input.write(`Content-Length: ${body.length}\r\n\r\n`);
    this.input.write(body);
  }

  request(method, params) {
    if (this.closed) return Promise.reject(this.closed);
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      this.send({ id, method, params });
    });
  }

  initialize() {
    return this.request('initialize', { version: PROTOCOL_VERSION, client: this.name });
  }

  /**
   * Runs a server command in one of this client's windows.
   *
   * @param command the command's name, such as `doc_outline`
   * @param args its arguments; a function becomes a channel that receives the values the command streams
   * @param window the window to run it in; a client may have several, each on one project
   */
  invoke(command, args = {}, window = 'main') {
    const sent = {};
    const opened = [];
    for (const [key, value] of Object.entries(args)) {
      if (typeof value === 'function') {
        const id = this.nextId++;
        this.channels.set(id, value);
        opened.push(id);
        sent[key] = { $channel: id };
      } else {
        sent[key] = value;
      }
    }
    return this.request('invoke', { window, cmd: command, args: sent }).finally(() => opened.forEach(id => this.channels.delete(id)));
  }

  /** A new id for a command that takes a `request` argument, which cancels it. */
  requestId() {
    return this.nextId++;
  }
}

/**
 * Connects to the daemon through `openidea-server --attach`, which starts it when it isn't running.
 *
 * @param binary the `openidea-server` executable
 * @param project the folder to attach for
 * @param env the environment that selects the server's home
 * @return the client, already introduced to the server
 */
async function attach(binary, project, env) {
  const child = spawn(binary, ['--attach', project], { env, stdio: ['pipe', 'pipe', 'pipe'] });
  let stderr = '';
  child.stderr.on('data', chunk => {
    stderr = (stderr + chunk).slice(-STDERR_KEPT);
  });
  const client = new ServerClient(child.stdin, child.stdout, `ecc-${process.pid}-${Date.now().toString(36)}`);
  client.child = child;
  child.on('error', error => client.fail(error));
  try {
    await client.initialize();
  } catch (error) {
    child.kill();
    throw new Error(`openidea-server did not start: ${error.message}${stderr ? `\n${stderr.trim()}` : ''}`);
  }
  return client;
}

module.exports = { PROTOCOL_VERSION, ServerClient, ServerError, attach };
