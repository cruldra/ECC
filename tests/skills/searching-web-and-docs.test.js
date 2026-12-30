#!/usr/bin/env node
'use strict';

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const skill = path.join(__dirname, '..', '..', 'skills', 'searching-web-and-docs');
const script = path.join(skill, 'scripts', 'web.js');
const { TOOLS, installedTool, parseSearch, renderResults, search, searchRequest, withSettings } = require(script);

const tests = [];
const test = (name, body) => tests.push({ name, body });

function withHome(use) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'ecc-web-'));
  const clean = () => fs.rmSync(home, { recursive: true, force: true });
  try {
    const result = use(home);
    clean();
    return result;
  } catch (error) {
    clean();
    throw error;
  }
}

test('the Chinese translation is of this version of the skill', () => {
  const source = fs.readFileSync(path.join(skill, 'SKILL.md'));
  const translation = fs.readFileSync(path.join(skill, 'i18n', 'zh-CN.md'), 'utf8');
  assert.ok(translation.includes(`source_hash: ${crypto.createHash('sha256').update(source).digest('hex')}`), 'update i18n/zh-CN.md and its source_hash');
});

test("addresses and keys come from the environment first, then from Claude Code's settings, and nothing else does", () =>
  withHome(home => {
    fs.mkdirSync(path.join(home, '.claude'));
    fs.writeFileSync(path.join(home, '.claude', 'settings.json'), JSON.stringify({ env: { SEARXNG_URL: 'http://saved', CONTEXT7_API_KEY: 'saved', ANTHROPIC_AUTH_TOKEN: 'private' } }));
    assert.deepStrictEqual(withSettings({ PATH: '/bin', SEARXNG_URL: 'http://own' }, home), { PATH: '/bin', SEARXNG_URL: 'http://own', CONTEXT7_API_KEY: 'saved' });
    assert.strictEqual(withSettings({ CLAUDE_CONFIG_DIR: path.join(home, '.claude') }, '/nowhere').SEARXNG_URL, 'http://saved');
    assert.deepStrictEqual(withSettings({ A: '1' }, path.join(home, 'empty')), { A: '1' });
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

test('a command line is installed once, and only a finished install is kept', () =>
  withHome(home => {
    const cli = path.join(home, '.ecc', 'cli');
    const calls = [];
    const npm = (_command, args) => {
      calls.push(args[args.length - 1]);
      const root = path.join(args[args.indexOf('--prefix') + 1], 'node_modules', 'ctx7');
      fs.mkdirSync(root, { recursive: true });
      fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ bin: { ctx7: 'dist/index.js' } }));
      return { status: 0, stderr: '' };
    };
    const write = process.stderr.write;
    process.stderr.write = () => true;
    try {
      assert.throws(() => installedTool('ctx7', home, () => ({ status: 1, stderr: 'network down\n' })), /could not install ctx7@.*: network down/);
      assert.deepStrictEqual(fs.readdirSync(cli), []);
      fs.mkdirSync(path.join(cli, 'ctx7-0.0.1'));
      fs.mkdirSync(path.join(cli, 'firecrawl-cli-0.0.1'));
      const entry = installedTool('ctx7', home, npm);
      assert.strictEqual(entry, path.join(cli, `ctx7-${TOOLS.ctx7.version}`, 'node_modules', 'ctx7', 'dist/index.js'));
      assert.strictEqual(installedTool('ctx7', home, npm), entry);
    } finally {
      process.stderr.write = write;
    }
    assert.deepStrictEqual(calls, [`ctx7@${TOOLS.ctx7.version}`]);
    assert.deepStrictEqual(fs.readdirSync(cli).sort(), [`ctx7-${TOOLS.ctx7.version}`, 'firecrawl-cli-0.0.1'], 'the older version of the same tool is gone');
  }));

(async () => {
  console.log('\n=== searching-web-and-docs ===\n');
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
