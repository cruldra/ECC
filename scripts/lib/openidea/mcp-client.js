'use strict';

const http = require('http');

const PROTOCOL_VERSION = '2025-06-18';

// Slow answers come as an event stream, quick ones as plain JSON.
function parseAnswer(contentType, body) {
  if (!String(contentType).includes('text/event-stream')) return JSON.parse(body);
  const messages = body
    .split(/\r?\n\r?\n/)
    .map(event =>
      event
        .split(/\r?\n/)
        .filter(line => line.startsWith('data:'))
        .map(line => line.slice(5).trimStart())
        .join('\n')
    )
    .filter(Boolean)
    .map(data => JSON.parse(data));
  return messages.find(message => message.result !== undefined || message.error) || { error: { message: 'openidea-server ended the stream without an answer' } };
}

/** Calls the [MCP server](https://openidea.sh/en/guide/mcp) built into [openidea-server](https://openidea.sh/en/guide/remote/server), whose tools wait until the language servers have loaded the project. */
class McpClient {
  /**
   * @param endpoint the `address`, `port` and `token` the server writes to its `mcp/server.json`
   * @param project the open project the calls work in
   */
  constructor(endpoint, project) {
    this.endpoint = endpoint;
    this.project = project;
    this.nextId = 1;
  }

  post(message) {
    const body = Buffer.from(JSON.stringify(message));
    return new Promise((resolve, reject) => {
      const request = http.request(
        {
          host: this.endpoint.address || '127.0.0.1',
          port: this.endpoint.port,
          path: `/mcp?project=${encodeURIComponent(this.project)}`,
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'content-length': body.length,
            accept: 'application/json, text/event-stream',
            'mcp-protocol-version': PROTOCOL_VERSION,
            authorization: `Bearer ${this.endpoint.token}`
          }
        },
        response => {
          const chunks = [];
          response.on('data', chunk => chunks.push(chunk));
          response.on('error', reject);
          response.on('end', () => {
            const text = Buffer.concat(chunks).toString('utf8');
            try {
              resolve(parseAnswer(response.headers['content-type'], text));
            } catch {
              reject(new Error(`openidea-server answered ${response.statusCode}: ${text.slice(0, 300)}`));
            }
          });
        }
      );
      request.on('error', reject);
      request.end(body);
    });
  }

  /**
   * Calls a tool and returns its text.
   *
   * @throws Error when the tool fails, with the reason it gave
   */
  async callText(name, args) {
    const answer = await this.post({ jsonrpc: '2.0', id: this.nextId++, method: 'tools/call', params: { name, arguments: args } });
    if (answer.error) throw new Error(answer.error.message);
    const text = (answer.result.content || []).map(part => part.text || '').join('');
    if (answer.result.isError) throw new Error(text || `${name} failed`);
    return text;
  }

  /** Like [callText], for a tool that answers in JSON. */
  async callJson(name, args) {
    return JSON.parse(await this.callText(name, args));
  }
}

module.exports = { McpClient, parseAnswer };
