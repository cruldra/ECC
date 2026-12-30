#!/usr/bin/env node
'use strict';

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const path = require('path');
const zlib = require('zlib');
const { PassThrough } = require('stream');
const { suite, withFiles } = require('./harness');
const { McpClient, parseAnswer } = require('../../../scripts/lib/openidea/mcp-client');
const { findPythonEnvironment, pythonSettings } = require('../../../scripts/lib/openidea/python-environment');
const { ServerClient } = require('../../../scripts/lib/openidea/server-client');
const { SERVER_VERSION, ensureServer, openideaHome, platformName, prepareProjectHome, pruneProjectHomes, serverEnvironment, toToml } = require('../../../scripts/lib/openidea/server-home');
const { LoadingWatch } = require('../../../scripts/lib/openidea/workspace');

const { test, run } = suite('OpenIDEA server connection');

const frame = message => {
  const body = Buffer.from(JSON.stringify(message));
  return Buffer.concat([Buffer.from(`Content-Length: ${body.length}\r\n\r\n`), body]);
};

/** A client whose other end answers with what `respond` returns. */
function clientWith(respond) {
  const input = new PassThrough();
  const output = new PassThrough();
  const client = new ServerClient(input, output, 'test');
  const sent = [];
  input.on('data', chunk => {
    for (const part of chunk
      .toString()
      .split(/Content-Length: \d+\r\n\r\n/)
      .filter(Boolean)) {
      const message = JSON.parse(part);
      sent.push(message);
      for (const answer of [respond(message)].flat().filter(Boolean)) output.write(frame(answer));
    }
  });
  return { client, output, sent };
}

test('reads messages however the stream cuts them, and tells errors by kind', async () => {
  const { client, output } = clientWith(() => null);
  const first = client.request('one');
  const second = client.request('two');
  const bytes = Buffer.concat([frame({ id: 1, result: '结果' }), frame({ id: 2, error: { code: 1, message: JSON.stringify({ kind: 'notFound', message: 'no such file' }) } })]);
  for (let i = 0; i < bytes.length; i += 7) output.write(bytes.subarray(i, i + 7));
  assert.strictEqual(await first, '结果');
  await assert.rejects(second, error => error.kind === 'notFound' && error.message === 'no such file');
});

test('streams channel values to a callback, passes events on, and declines requests that need a window', async () => {
  const { client, sent } = clientWith(message => {
    if (message.method !== 'invoke') return null;
    const channel = message.params.args.onEvent.$channel;
    return [
      { method: 'channel', params: { id: channel, data: 'half' } },
      { method: 'event', params: { event: { type: 'x' } } },
      { id: 'ask', method: 'plugin_secret', params: {} },
      { id: message.id, result: 'done' }
    ];
  });
  const seen = [];
  client.onEvent = event => seen.push(event.type);
  assert.strictEqual(await client.invoke('install', { name: 'a', onEvent: value => seen.push(value) }, 'other'), 'done');
  assert.deepStrictEqual(seen, ['half', 'x']);
  assert.strictEqual(sent[0].params.window, 'other');
  assert.strictEqual(sent[1].error.code, -32601);
  assert.strictEqual(client.channels.size, 0);
});

test('fails what is waiting, and what comes later, when the connection ends', async () => {
  const { client, output } = clientWith(() => null);
  const waiting = client.request('one');
  output.destroy();
  await assert.rejects(waiting, /closed the connection/);
  await assert.rejects(client.request('two'), /closed the connection/);
});

test('reads MCP answers sent as JSON or as an event stream', () => {
  assert.strictEqual(parseAnswer('application/json', '{"result":1}').result, 1);
  assert.strictEqual(parseAnswer('text/event-stream', 'event: message\ndata: {"method":"progress"}\n\nevent: message\ndata: {"result":2}\n\n').result, 2);
  assert.ok(parseAnswer('text/event-stream', ': ping\n\n').error);
});

test('calls MCP tools with the token and the project, and throws what a tool reports as failed', async () => {
  const requests = [];
  const server = http.createServer((request, response) => {
    let body = '';
    request.on('data', chunk => (body += chunk));
    request.on('end', () => {
      const { params, id } = JSON.parse(body);
      requests.push([request.url, request.headers.authorization, params.name]);
      const result = params.name === 'bad' ? { isError: true, content: [{ type: 'text', text: 'not ready' }] } : { content: [{ type: 'text', text: '{"items":[]}' }] };
      response.setHeader('content-type', 'application/json');
      response.end(params.name === 'broken' ? '<html>' : JSON.stringify({ id, result }));
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const client = new McpClient({ address: '127.0.0.1', port: server.address().port, token: 't' }, '/a b');
    assert.deepStrictEqual(await client.callJson('good', {}), { items: [] });
    await assert.rejects(client.callText('bad', {}), /^Error: not ready$/);
    await assert.rejects(client.callText('broken', {}), /answered 200: <html>/);
    assert.deepStrictEqual(requests[0], ['/mcp?project=%2Fa%20b', 'Bearer t', 'good']);
  } finally {
    server.close();
  }
});

test('downloads the server once, and only keeps it when the checksum is right', () =>
  withFiles({}, async home => {
    const archive = zlib.gzipSync('#!/bin/sh\n');
    const checksum = crypto.createHash('sha256').update(archive).digest('hex');
    let downloads = 0;
    const fetchFile = async (url, target) => {
      downloads++;
      assert.ok(url.endsWith(`/v${SERVER_VERSION}/openidea-server-linux-x86_64.gz`));
      fs.writeFileSync(target, archive);
    };
    const options = { env: {}, platform: 'linux-x86_64', fetchFile };
    for (const folder of ['server', 'projects']) fs.mkdirSync(path.join(home, folder, '0.0.1'), { recursive: true });
    await assert.rejects(ensureServer(home, options), /has checksum/);
    assert.ok(fs.existsSync(path.join(home, 'server', '0.0.1')), 'a failed download leaves the old version alone');
    assert.deepStrictEqual(fs.readdirSync(path.join(home, 'server', SERVER_VERSION)), []);
    const [binary, same] = await Promise.all([ensureServer(home, { ...options, checksum }), ensureServer(home, { ...options, checksum })]);
    assert.strictEqual(same, binary);
    assert.strictEqual(fs.readFileSync(binary, 'utf8'), '#!/bin/sh\n');
    if (process.platform !== 'win32') assert.ok(fs.statSync(binary).mode & 0o100);
    assert.strictEqual(await ensureServer(home, { ...options, checksum }), binary);
    assert.strictEqual(downloads, 2);
    assert.ok(!fs.existsSync(path.join(home, 'server', '0.0.1')) && !fs.existsSync(path.join(home, 'projects', '0.0.1')));
    assert.strictEqual(await ensureServer(home, { env: { ECC_OPENIDEA_SERVER: '/x/server' } }), path.resolve('/x/server'));
  }));

test('knows the platforms the server exists for', () => {
  assert.strictEqual(platformName('darwin', 'arm64'), 'macos-aarch64');
  assert.throws(() => platformName('sunos', 'x64'), /no server for sunos x64/);
  assert.strictEqual(openideaHome({ HOME: '/home/a' }), path.join('/home/a', '.ecc', 'openidea'));
});

test('gives every project a folder of its own that shares the language servers, and drops those of deleted projects', () =>
  withFiles({ 'one/a': '', 'two/a': '' }, root => {
    const home = path.join(root, 'home');
    const one = prepareProjectHome(home, path.join(root, 'one'), { languageServers: { pylsp: { enabled: false } } });
    const two = prepareProjectHome(home, path.join(root, 'two'));
    assert.notStrictEqual(one, two);
    assert.strictEqual(prepareProjectHome(home, path.join(root, 'one')), one);
    assert.strictEqual(fs.realpathSync(path.join(one, 'data', 'tools')), fs.realpathSync(path.join(home, 'tools')));
    const settings = fs.readFileSync(path.join(two, 'config', 'settings.toml'), 'utf8');
    assert.ok(settings.includes('disabledTools = ["apply_patch"') && settings.includes('"run_command"'));
    fs.rmSync(path.join(root, 'two'), { recursive: true });
    pruneProjectHomes(home);
    assert.ok(fs.existsSync(one) && !fs.existsSync(two));
    assert.strictEqual(serverEnvironment(one, { A: '1' }).OPENIDEA_SERVER_HOME, one);
  }));

test('writes nested settings as TOML tables', () => {
  assert.strictEqual(toToml({ a: { x: 1, b: { y: ['p"q'], z: true } } }), '[a]\nx = 1\n\n[a.b]\ny = ["p\\"q"]\nz = true\n\n');
});

test('finds the interpreter and the import folders below the root of a repository', () =>
  withFiles({ 'backend/.venv/pyvenv.cfg': '', 'backend/.venv/bin/python': '', 'tool/.venv/pyvenv.cfg': '', 'tool/.venv/bin/python': '' }, root => {
    const files = ['backend/pyproject.toml', 'backend/src/app/a.py', 'backend/tests/test_a.py', 'tool/pyproject.toml', 'tool/run.py', 'lib/x/pyproject.toml', 'lib/x/src/x/__init__.py'].map(file =>
      file.split('/').join(path.sep)
    );
    const environment = findPythonEnvironment(root, files);
    assert.strictEqual(environment.interpreter, path.join(root, 'backend/.venv/bin/python'));
    assert.deepStrictEqual(
      environment.sources.map(folder => path.relative(root, folder).split(path.sep).join('/')),
      ['backend/src', 'backend', 'lib/x/src', 'lib/x', 'tool', '']
    );
    assert.strictEqual(pythonSettings(environment).languageServers.basedpyright.settings.python.pythonPath, environment.interpreter);
    assert.deepStrictEqual(findPythonEnvironment(root, ['a.py']), { interpreter: null, sources: [root] });
  }));

test('asks again when a language server was loading the project while it answered', async () => {
  const watch = new LoadingWatch();
  const answers = [];
  const answer = await watch.answer(async () => {
    answers.push(answers.length);
    if (answers.length === 1) {
      watch.observe({ type: 'languageServer', status: 'starting' });
      watch.observe({ type: 'task', id: 1, title: "Initializing 'tsconfig.json'", done: false });
      setTimeout(() => watch.observe({ type: 'task', id: 1, title: "Initializing 'tsconfig.json'", done: true }), 30);
    }
    if (answers.length === 2) assert.strictEqual(watch.active.size, 0, 'the second question waits until loading is over');
    return answers.length;
  });
  assert.strictEqual(answer, 2);
});

run();
