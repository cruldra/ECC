#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { PassThrough } = require('stream');
const { pathToFileURL } = require('url');
const { suite, withFiles } = require('./harness');
const { McpServer, Workspaces, checkArguments } = require('../../../scripts/lib/openidea/mcp-server');
const { TOOLS } = require('../../../scripts/lib/openidea/tools');

const { test, run } = suite('OpenIDEA MCP server');

const REPOSITORIES = { 'one/.git/HEAD': '', 'one/src/a.py': 'x = 1\n', 'two/.git/HEAD': '', 'two/b.py': '', 'plain/c.py': '' };
const workspacesAt = (cwd, closed = []) => new Workspaces({ cwd, create: root => ({ root, close: async () => closed.push(root) }) });

test('works in the repository of the session, or in the one an absolute path is in', () =>
  withFiles(REPOSITORIES, async root => {
    const closed = [];
    const workspaces = workspacesAt(path.join(root, 'one', 'src'), closed);
    const own = workspaces.for({ relative_path: 'a.py' });
    assert.strictEqual(own.root, path.join(root, 'one'));
    assert.strictEqual(workspaces.for({}), own);
    assert.strictEqual(workspaces.for({ relative_path: path.join(root, 'two', 'b.py') }).root, path.join(root, 'two'));
    assert.strictEqual(workspaces.for({ relative_path: '/x/site-packages/y.py' }), own);
    await workspaces.close();
    assert.deepStrictEqual(closed.sort(), [path.join(root, 'one'), path.join(root, 'two')]);
  }));

test('does not open a folder of many repositories, but finds the one a path is in', () =>
  withFiles(REPOSITORIES, root => {
    const workspaces = workspacesAt(root);
    assert.throws(() => workspaces.for({}), /holds several projects; pass relative_path/);
    assert.strictEqual(workspaces.for({ relative_path: 'two/new/file.py' }).root, path.join(root, 'two'));
    assert.throws(() => workspaces.for({ relative_path: 'plain/c.py' }), /not in a git repository/);
    assert.strictEqual(workspacesAt(path.join(root, 'plain')).for({}).root, path.join(root, 'plain'));
  }));

test('every tool describes itself, and arguments are checked against it', () => {
  assert.strictEqual(new Set(TOOLS.map(({ name }) => name)).size, TOOLS.length);
  for (const { description, inputSchema } of TOOLS) {
    assert.ok(description.length > 30);
    for (const name of inputSchema.required) assert.ok(inputSchema.properties[name], name);
  }
  const tool = TOOLS.find(({ name }) => name === 'rename');
  assert.throws(() => checkArguments(tool, { relative_path: 'a' }), /missing new_name/);
  assert.throws(() => checkArguments(tool, { relative_path: 'a', new_name: 'b', path: 'c' }), /unknown argument path; rename takes relative_path, new_name/);
});

/** Talks to a server as a client would. */
function connect(workspaces) {
  const input = new PassThrough();
  const output = new PassThrough();
  const server = new McpServer({ input, output, workspaces });
  const ended = server.listen();
  const waiting = new Map();
  const requests = [];
  let nextId = 1;
  output.on('data', chunk => {
    for (const line of chunk.toString().split('\n').filter(Boolean)) {
      const message = JSON.parse(line);
      if (message.method) requests.push(message);
      else waiting.get(message.id)?.(message);
    }
  });
  const send = message => input.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
  return {
    server,
    requests,
    send,
    request: (method, params) =>
      new Promise(resolve => {
        const id = nextId++;
        waiting.set(id, resolve);
        send({ id, method, params });
      }),
    end: () => {
      input.end();
      return ended;
    }
  };
}

test('introduces itself, lists the tools, and declines methods it does not know', () =>
  withFiles(REPOSITORIES, async root => {
    const client = connect(workspacesAt(path.join(root, 'one')));
    // Newer clients probe with this first and fall back to initialize when it is unknown.
    assert.strictEqual((await client.request('server/discover', {})).error.code, -32601);
    const { result } = await client.request('initialize', { protocolVersion: '2025-06-18', capabilities: {} });
    assert.strictEqual(result.protocolVersion, '2025-06-18');
    assert.match(result.instructions, /find_symbol/);
    assert.strictEqual((await client.request('initialize', { protocolVersion: '1999-01-01' })).result.protocolVersion, '2025-11-25');
    const { tools } = (await client.request('tools/list', {})).result;
    assert.strictEqual(tools.length, TOOLS.length);
    assert.strictEqual(tools.find(({ name }) => name === 'find_symbol').annotations.readOnlyHint, true);
    assert.deepStrictEqual((await client.request('ping', {})).result, {});
    await client.end();
  }));

test('takes the project folder from the client when it can name one', () =>
  withFiles(REPOSITORIES, async root => {
    const workspaces = workspacesAt(root);
    const client = connect(workspaces);
    await client.request('initialize', { capabilities: { roots: {} } });
    client.send({ method: 'notifications/initialized' });
    while (!client.requests.length) await new Promise(resolve => setTimeout(resolve, 5));
    assert.strictEqual(client.requests[0].method, 'roots/list');
    client.send({ id: client.requests[0].id, result: { roots: [{ uri: pathToFileURL(path.join(root, 'two')).href }] } });
    await client.server.located;
    assert.strictEqual(workspaces.for({}).root, path.join(root, 'two'));
    await client.end();
  }));

test('runs changes one at a time, lets questions wait for them, and reports a failure as the answer', () =>
  withFiles(REPOSITORIES, async root => {
    const client = connect(workspacesAt(path.join(root, 'one')));
    const order = [];
    const stub = (name, run) => {
      const tool = TOOLS.find(candidate => candidate.name === name);
      const original = tool.run;
      tool.run = run;
      return () => (tool.run = original);
    };
    const restore = [
      stub('rename', async (_workspace, { new_name: name }) => {
        order.push(`${name} starts`);
        await new Promise(resolve => setTimeout(resolve, 20));
        order.push(`${name} ends`);
        if (name === 'bad') throw new Error('it is taken');
        return 'x'.repeat(200000);
      }),
      stub('get_symbols_overview', async () => {
        order.push('question');
        return 'answer';
      })
    ];
    try {
      const call = (name, args) => client.request('tools/call', { name, arguments: args });
      const [bad, good, question] = await Promise.all([
        call('rename', { relative_path: 'a', new_name: 'bad' }),
        call('rename', { relative_path: 'a', new_name: 'good' }),
        call('get_symbols_overview', { relative_path: 'a' })
      ]);
      assert.deepStrictEqual(order, ['bad starts', 'bad ends', 'good starts', 'good ends', 'question']);
      assert.deepStrictEqual(bad.result, { content: [{ type: 'text', text: 'Error: it is taken' }], isError: true });
      assert.match(good.result.content[0].text, /100000 more characters; narrow the question/);
      assert.strictEqual(question.result.content[0].text, 'answer');
      assert.match((await call('rename', { relative_path: 'a' })).result.content[0].text, /missing new_name/);
      assert.strictEqual((await call('nope', {})).error.code, -32602);
    } finally {
      restore.forEach(undo => undo());
    }
    await client.end();
  }));

test('answers a line that is not JSON with a parse error', () =>
  withFiles(REPOSITORIES, async root => {
    const input = new PassThrough();
    const output = new PassThrough();
    const ended = new McpServer({ input, output, workspaces: workspacesAt(root) }).listen();
    input.end('{oops\n\n');
    await ended;
    assert.strictEqual(JSON.parse(output.read().toString()).error.code, -32700);
    assert.ok(fs.existsSync(root));
  }));

run();
