#!/usr/bin/env node
'use strict';

const assert = require('assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const { main, parseAdd } = require(path.join(ROOT, 'scripts', 'clis.js'));
const { callName, installLauncher, refreshBrief, renderBrief } = require(path.join(ROOT, 'scripts', 'lib', 'clis', 'brief'));
const { addTool, parseTool, personalFolder, readTools } = require(path.join(ROOT, 'scripts', 'lib', 'clis', 'registry'));
const { MCPORTER, renderTool, runMcp } = require(path.join(ROOT, 'scripts', 'lib', 'clis', 'mcp'));
const { installedPackage, withSettings } = require(path.join(ROOT, 'scripts', 'lib', 'clis', 'run'));
const { parseSearch, renderResults, search, searchRequest } = require(path.join(ROOT, 'scripts', 'lib', 'clis', 'searxng'));

const isWindows = process.platform === 'win32';
const tests = [];
const test = (name, body) => tests.push({ name, body });

/** Runs `use` with an empty home, whose `bin` folder is the whole `PATH`. */
function withHome(use) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'ecc-clis-'));
  const bin = path.join(home, 'bin');
  fs.mkdirSync(bin);
  const program = name => fs.writeFileSync(path.join(bin, isWindows ? `${name}.cmd` : name), '', { mode: 0o755 });
  try {
    return use(home, { PATH: bin }, program);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
}

/** What a `clis` command prints. */
function run(args, home, env) {
  const lines = [];
  main(args, { env, home, print: text => void lines.push(text) });
  return lines.join('\n');
}

test('the tools ECC ships can all be read, and say when to use them', () =>
  withHome((home, env) => {
    const { tools, problems } = readTools(env, home);
    assert.deepStrictEqual(problems, []);
    assert.deepStrictEqual([...tools.keys()], ['agent-browser', 'ctx7', 'firecrawl', 'search', 'spx', 'stitch', 'tripo']);
    for (const { name, use, script, usage } of tools.values()) {
      assert.ok(use.length < 320, `${name}: every session pays for this line`);
      assert.ok(usage, `${name} has no usage`);
      assert.ok(!script || fs.existsSync(script), `${name} starts a file that does not exist`);
    }
  }));

test('a file that cannot be read is reported and the others stay', () => {
  const front = lines => `---\n${lines}\n---\nText`;
  assert.throws(() => parseTool('a', 'no front matter', '/f'), /no front matter/);
  assert.throws(() => parseTool('a', front('command: a'), '/f'), /no `use`/);
  assert.throws(() => parseTool('a', front('use: x\nusee: y'), '/f'), /a line that is none of .*: usee: y/);
  assert.throws(() => parseTool('a', front('use: x\nnpm: @s/a@latest'), '/f'), /exact version in `npm`, such as @s\/a@1\.2\.3/);
  assert.strictEqual(parseTool('a', front('use: x\nnpm: @s/a@1.2.3'), '/f').package, '@s/a');
  assert.throws(() => parseTool('a', front('use: x\nmcp: http://s/mcp'), '/f'), /an https address/);
  assert.throws(() => parseTool('a', front('use: x\nmcp: https://s/mcp\nheader: Authorization: secret-value'), '/f'), /name of a header and of a variable/);
  assert.strictEqual(parseTool('a', '---\r\nuse: x: y\r\n---\r\n', '/f').use, 'x: y');
  withHome((home, env) => {
    const folder = personalFolder(env, home);
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, 'broken.md'), 'nothing');
    fs.writeFileSync(path.join(folder, 'help.md'), front('use: x'));
    fs.writeFileSync(path.join(folder, 'spx.md'), front('use: mine'));
    const { tools, problems } = readTools(env, home);
    assert.strictEqual(problems.length, 2);
    assert.match(problems.join('\n'), /broken\.md has no front matter[\s\S]*help\.md cannot be the name of a tool/);
    assert.strictEqual(tools.get('spx').use, 'mine', 'a tool of this computer wins over the shipped one');
    assert.match(renderBrief(env, home), /could not be read: .*broken\.md has no front matter/);
  });
});

test('a tool is added, explained, seen by new sessions and removed', () =>
  withHome((home, env, program) => {
    const help = path.join(home, 'help.md');
    fs.writeFileSync(help, 'Choose the account: `ve configure list`.');
    const added = run(['add', 've', '--use', '火山引擎:  everything\nthere', '--install', 'npm i -g ve', '--help-file', help], home, env);
    const file = path.join(home, '.config', 'clis', 've.md');
    assert.ok(added.includes(file));
    assert.match(run([], home, env), /^- ve \(not installed\): 火山引擎: everything there$/m);
    assert.match(run(['help', 've'], home, env), /Start it with: ve <arguments>\nIt is not installed here\. Install it with: npm i -g ve\n\nChoose the account[\s\S]*All its options: ve --help/);
    program('ve');
    assert.match(run([], home, env), /Started by their own name:\n- ve: 火山引擎/);
    assert.doesNotMatch(run(['help', 've'], home, env), /not installed/);
    assert.match(fs.readFileSync(path.join(home, '.ecc', 'clis', 'brief.md'), 'utf8'), /- ve: /);
    assert.throws(() => run(['add', 've', '--use', 'x'], home, env), /registered already/);
    run(['add', 've', '--use', 'x', '--command', 'volc', '--help', 'volc help', '--replace'], home, env);
    assert.match(run(['help', 've'], home, env), /Start it with: volc <arguments>[\s\S]*All its options: volc help$/);
    assert.throws(() => run(['ve', 'ecs', 'list'], home, env), /started by its own name: volc ecs list/, 'clis never runs what it only points to');
    run(['remove', 've'], home, env);
    assert.ok(!fs.existsSync(file));
    assert.throws(() => run(['help', 've'], home, env), /no tool ve; the tools are agent-browser, ctx7/);
    assert.throws(() => run(['remove', 'spx'], home, env), /not a tool registered on this computer/);
  }));

test('a wrong command says what is missing, and writes nothing', () =>
  withHome((home, env) => {
    assert.match(run(['--help'], home, env), /^Usage:/);
    assert.match(run(['help'], home, env), /^Usage:/);
    assert.match(run(['add'], home, env), /--use <text>/);
    assert.throws(() => parseAdd(['--use', 'x']), /one name/);
    assert.throws(() => parseAdd(['a', '--use']), /--use needs a value/);
    assert.throws(() => parseAdd(['a', '--what', 'x']), /unknown option --what/);
    for (const name of ['add', 'Bad Name', '../x']) assert.throws(() => addTool(name, { use: 'x' }, '', { env, home }), /cannot be the name/);
    assert.throws(() => addTool('a', { command: 'a' }, '', { env, home }), /no `use`/);
    assert.throws(() => run(['remove', '../x'], home, env), /not a tool/);
    assert.ok(!fs.existsSync(path.join(home, '.config')));
  }));

test('a shipped program that is not here is left out of the list', () =>
  withHome((home, env, program) => {
    assert.doesNotMatch(renderBrief(env, home), /spx|Started by their own name/);
    program('spx');
    assert.match(renderBrief(env, home), /Started by their own name:\n- spx: /);
  }));

if (!isWindows) {
  test('the launcher points to the newest copy of ECC, and is called by name when the PATH finds it', () =>
    withHome((home, env) => {
      const copy = (name, version) => {
        const root = path.join(home, name);
        fs.mkdirSync(path.join(root, 'scripts'), { recursive: true });
        fs.writeFileSync(path.join(root, 'VERSION'), version);
        fs.writeFileSync(path.join(root, 'scripts', 'clis.js'), '');
        return root;
      };
      const launcher = path.join(home, '.ecc', 'bin', 'clis');
      const target = () => /'(.*)\/scripts/.exec(fs.readFileSync(launcher, 'utf8'))[1];
      const [older, newer] = [copy('older', '2.2.99\n'), copy('newer', '2.2.120\n')];
      installLauncher(home, older);
      assert.strictEqual(target(), older);
      installLauncher(home, newer);
      installLauncher(home, older);
      assert.strictEqual(target(), newer);
      fs.rmSync(newer, { recursive: true });
      installLauncher(home, older);
      assert.strictEqual(target(), older, 'a copy that is gone is replaced');

      fs.rmSync(launcher);
      refreshBrief(env, home);
      assert.strictEqual(callName(env, home), '~/.ecc/bin/clis');
      fs.symlinkSync(launcher, path.join(home, 'bin', 'clis'));
      assert.strictEqual(callName(env, home), 'clis');
      const { status, stdout, stderr } = spawnSync(launcher, ['help', 'search'], { encoding: 'utf8', env: { ...process.env, HOME: home } });
      assert.strictEqual(status, 0, stderr);
      assert.match(stdout, /^# search\n/);
    }));

  test('without a place to write, the list still comes and names the script itself', () =>
    withHome((home, env) => {
      fs.writeFileSync(path.join(home, '.ecc'), 'a file where the folder should be');
      assert.match(refreshBrief(env, home), /run `node ".*clis\.js" help <name>`/);
    }));
}

test('a session and a subagent get the list, unless the harness adds it itself', () =>
  withHome((home, env) => {
    const hook = (script, more = {}) => {
      const { stdout, stderr } = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'hooks', script)], {
        cwd: home,
        encoding: 'utf8',
        input: JSON.stringify({ hook_event_name: 'SessionStart', source: 'startup', session_id: 'clis-test' }),
        env: { ...process.env, ...env, PATH: `${env.PATH}${path.delimiter}${process.env.PATH}`, HOME: home, USERPROFILE: home, CLAUDE_CONFIG_DIR: path.join(home, '.claude'), ...more }
      });
      assert.ok(stdout, stderr);
      return JSON.parse(stdout).hookSpecificOutput;
    };
    const session = hook('session-start.js');
    assert.ok(session.additionalContext.startsWith('# Command-line tools\n'));
    assert.doesNotMatch(hook('session-start.js', { ECC_SESSION_START_CLIS: 'off' }).additionalContext, /Command-line tools/);
    const subagent = hook('subagent-start-clis.js');
    assert.strictEqual(subagent.hookEventName, 'SubagentStart');
    assert.ok(session.additionalContext.startsWith(subagent.additionalContext));
  }));

test("addresses and keys come from the environment first, then from Claude Code's settings, and nothing else does", () =>
  withHome(home => {
    const names = ['SEARXNG_URL', 'CONTEXT7_API_KEY'];
    fs.mkdirSync(path.join(home, '.claude'));
    fs.writeFileSync(path.join(home, '.claude', 'settings.json'), JSON.stringify({ env: { SEARXNG_URL: 'http://saved', CONTEXT7_API_KEY: 'saved', ANTHROPIC_AUTH_TOKEN: 'private' } }));
    assert.deepStrictEqual(withSettings(names, { PATH: '/bin', SEARXNG_URL: 'http://own' }, home), { PATH: '/bin', SEARXNG_URL: 'http://own', CONTEXT7_API_KEY: 'saved' });
    assert.strictEqual(withSettings(names, { CLAUDE_CONFIG_DIR: path.join(home, '.claude') }, '/nowhere').SEARXNG_URL, 'http://saved');
    assert.deepStrictEqual(withSettings(names, { A: '1' }, path.join(home, 'empty')), { A: '1' });
  }));

test('a package is installed once, and only a finished install is kept', () =>
  withHome(home => {
    const cli = path.join(home, '.ecc', 'cli');
    const tool = { name: 'tool', package: '@scope/tool', version: '1.10.0' };
    const calls = [];
    const npm = (_command, args) => {
      calls.push(args[args.length - 1]);
      const root = path.join(args[args.indexOf('--prefix') + 1], 'node_modules', '@scope', 'tool');
      fs.mkdirSync(root, { recursive: true });
      fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ bin: { other: 'other.js', tool: 'dist/index.js' } }));
      return { status: 0, stderr: '' };
    };
    const write = process.stderr.write;
    process.stderr.write = () => true;
    try {
      assert.throws(() => installedPackage(tool, home, () => ({ status: 1, stderr: 'network down\n' })), /could not install @scope\/tool@1\.10\.0: network down/);
      assert.deepStrictEqual(fs.readdirSync(cli), []);
      for (const other of ['scope-tool-1.9.0', 'scope-tool-box-1.0.0']) fs.mkdirSync(path.join(cli, other));
      const entry = installedPackage(tool, home, npm);
      assert.strictEqual(entry, path.join(cli, 'scope-tool-1.10.0', 'node_modules', '@scope/tool', 'dist/index.js'));
      assert.strictEqual(installedPackage(tool, home, npm), entry);
    } finally {
      process.stderr.write = write;
    }
    assert.deepStrictEqual(calls, ['@scope/tool@1.10.0']);
    assert.deepStrictEqual(fs.readdirSync(cli).sort(), ['scope-tool-1.10.0', 'scope-tool-box-1.0.0'], 'only the older version of the same package is gone');
  }));

test('the tools of a remote MCP server are listed, explained and called without their key on the command line or on disk', () =>
  withHome(home => {
    const root = path.join(home, '.ecc', 'cli', `mcporter-${MCPORTER.version}`, 'node_modules', 'mcporter');
    fs.mkdirSync(root, { recursive: true });
    fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ bin: { mcporter: 'cli.js' } }));
    const tools = [
      {
        name: 'draw',
        description: 'Draws a screen. It takes minutes.\nMore.',
        inputSchema: {
          required: ['size'],
          properties: { size: { $ref: '#/$defs/Size', description: 'How large.' }, tags: { type: 'array', items: { type: 'string' } } },
          $defs: { Size: { properties: { unit: { enum: ['px', 'pt'] }, inner: { $ref: '#/$defs/Size' } } } }
        }
      },
      { name: 'list', description: 'Lists them' }
    ];
    const calls = [];
    const printed = [];
    let answer = { status: 0, stdout: JSON.stringify({ tools }) };
    const place = { env: { DRAW_KEY: 'private' }, home, print: text => void printed.push(text), run: (_node, args, options) => calls.push({ args, options }) && answer };
    const keyed = { ...parseTool('board', '---\nuse: x\nmcp: https://s.example/mcp\nheader: X-Key: DRAW_KEY\n---\n', '/f') };
    const signedIn = { ...parseTool('studio', '---\nuse: x\nmcp: https://t.example/mcp\n---\n', '/f') };

    assert.strictEqual(runMcp(keyed, [], place), 0);
    assert.match(printed.pop(), /^- draw: Draws a screen\.\n- list: Lists them\n\nWhat one takes: clis board <tool> --help$/);
    runMcp(keyed, ['draw', '--help'], place, '~/.ecc/bin/clis board');
    assert.match(
      printed.pop(),
      /- size \(object, required\): How large\.\n {2}- unit \(px \| pt\)\n {2}- inner \(object\)\n- tags \(list of string\)\n\nCall it with: ~\/\.ecc\/bin\/clis board draw key=value …$/
    );
    assert.match(renderTool(tools[1], 'clis board'), /No arguments\.\n\nCall it with: clis board list$/);
    assert.throws(() => runMcp(keyed, ['nope', '--help'], place), /board has no tool nope/);

    calls.length = 0;
    answer = { status: 3 };
    assert.strictEqual(runMcp(keyed, ['draw', 'tags=a'], place), 3, 'the exit code of the call');
    const [{ args, options }] = calls;
    assert.deepStrictEqual(args.slice(3), ['call', 'board.draw', '--no-oauth', '--timeout', '600000', 'tags=a']);
    assert.strictEqual(options.env.DRAW_KEY, 'private');
    const config = fs.readFileSync(args[2], 'utf8');
    assert.deepStrictEqual(JSON.parse(config), { mcpServers: { board: { url: 'https://s.example/mcp', headers: { 'X-Key': '$env:DRAW_KEY' } } }, imports: [] });

    answer = { status: 1, stdout: '', stderr: 'Authorization required\n at x' };
    assert.throws(() => runMcp(signedIn, [], place), /studio did not list its tools: Authorization required\. If it asks for authorization, sign in once with: clis studio login$/);
    answer = { status: 0 };
    runMcp(signedIn, ['login'], place);
    assert.deepStrictEqual(calls.at(-1).args.slice(3), ['auth', 'studio']);
    assert.strictEqual(JSON.parse(fs.readFileSync(calls.at(-1).args[2], 'utf8')).mcpServers.studio.auth, 'oauth');
  }));

test('search words and options may come in any order', () => {
  assert.deepStrictEqual(parseSearch(['tmux', '--limit', '3', '3.6', '--time', 'year']), { query: 'tmux 3.6', limit: 3, time: 'year' });
  assert.strictEqual(parseSearch(['a']).limit, 10);
  assert.throws(() => parseSearch(['--limit', '3']), /nothing to search for/);
  assert.throws(() => parseSearch(['a', '--limit', 'x']), /positive number/);
  assert.throws(() => parseSearch(['a', '--page', '2']), /unknown option --page/);
});

test('a user name and password in the address go into a header', () => {
  const { url, headers } = searchRequest('http://li%40x:p%3Aw@10.0.0.1:18101/base/', { query: '中文 a&b', time: 'day', category: 'news' });
  assert.strictEqual(url.href, 'http://10.0.0.1:18101/base/search?q=%E4%B8%AD%E6%96%87+a%26b&format=json&time_range=day&categories=news');
  assert.strictEqual(Buffer.from(headers.authorization.split(' ')[1], 'base64').toString(), 'li@x:p:w');
  assert.strictEqual(searchRequest('https://s.example', { query: 'a' }).headers.authorization, undefined);
});

test('results are short, and an empty answer names the engines that failed', () => {
  const text = renderResults(
    {
      answers: [{ answer: '42' }],
      results: [
        { title: 'A', url: 'https://a', content: `x\n ${'y'.repeat(400)}`, publishedDate: '2026-12-01T00:00:00' },
        { title: 'B', url: 'https://b' },
        { title: 'C', url: 'https://c' }
      ]
    },
    2
  );
  assert.ok(text.startsWith('Answer: 42\n1. A (2026-12-01)\n   https://a\n   x yyy') && text.endsWith('2. B\n   https://b') && text.includes('y…'));
  assert.match(renderResults({ results: [], unresponsive_engines: [['yahoo', 'HTTP error 500']] }, 5), /No results\. These engines did not answer: yahoo\./);
});

test('a search says what is missing or refused', async () => {
  const answer =
    (status, body) =>
    async (url, { headers }) => ({ ok: status === 200, status, json: async () => ({ ...body, url, headers }) });
  assert.match(await search(['a'], { SEARXNG_URL: 'http://s' }, answer(200, { results: [{ title: 'T', url: 'u' }] })), /1\. T/);
  await assert.rejects(search(['a'], { SEARXNG_URL: 'http://s' }, answer(403)), /answered 403; its settings\.yml has to list json/);
  await assert.rejects(search(['a'], {}), /SEARXNG_URL is not set/);
});

(async () => {
  console.log('\n=== clis ===\n');
  let failed = 0;
  for (const { name, body } of tests) {
    try {
      await body();
      console.log(`  ✓ ${name}`);
    } catch (error) {
      failed++;
      console.log(`  ✗ ${name}\n    ${error.stack}`);
    }
  }
  console.log(`\nResults: Passed: ${tests.length - failed}, Failed: ${failed}`);
  process.exit(failed ? 1 : 0);
})();
