#!/usr/bin/env node
'use strict';

/**
 * Searches the web with [SearXNG](https://docs.searxng.org/dev/search_api.html), and runs the official command lines of [Firecrawl](https://docs.firecrawl.dev/sdks/cli) and [Context7](https://github.com/upstash/context7), in place of their MCP servers.
 *
 * Addresses and keys come from the environment, or from `env` in Claude Code's `settings.json`, so agents that do not read that file use the same ones. The two command lines are installed at a fixed version under `~/.ecc/cli` the first time they are needed.
 */

const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const TOOLS = {
  ctx7: { package: 'ctx7', version: '0.13.9' },
  firecrawl: { package: 'firecrawl-cli', version: '1.32.0' }
};
const SETTINGS = ['SEARXNG_URL', 'FIRECRAWL_API_URL', 'FIRECRAWL_API_KEY', 'CONTEXT7_API_KEY'];
const SNIPPET_LIMIT = 300;
const SEARCH_PATIENCE = 30_000;

const USAGE = `Usage:
  web.js search <words> [--limit 10] [--time day|week|month|year] [--language zh-CN] [--category news|it|science|images]
  web.js firecrawl <arguments of the Firecrawl CLI>   such as: scrape <url> --only-main-content
  web.js ctx7 <arguments of the Context7 CLI>         such as: docs /vercel/next.js "middleware matcher"
`;

/** The environment with the settings above filled in from Claude Code's where it lacks them. */
function withSettings(env, home = os.homedir()) {
  let saved = {};
  try {
    saved = JSON.parse(fs.readFileSync(path.join(env.CLAUDE_CONFIG_DIR || path.join(home, '.claude'), 'settings.json'), 'utf8')).env || {};
  } catch {
    // Without Claude Code the environment has to have them.
  }
  const filled = { ...env };
  for (const name of SETTINGS) if (!filled[name] && saved[name]) filled[name] = saved[name];
  return filled;
}

function parseSearch(args) {
  const options = { limit: '10' };
  const words = [];
  for (let i = 0; i < args.length; i++) {
    const [, name] = /^--(limit|time|language|category)$/.exec(args[i]) || [];
    if (name) options[name] = args[++i];
    else if (args[i].startsWith('--')) throw new Error(`unknown option ${args[i]}`);
    else words.push(args[i]);
  }
  if (!words.length) throw new Error('nothing to search for');
  const limit = Number(options.limit);
  if (!Number.isInteger(limit) || limit < 1) throw new Error('--limit takes a positive number');
  return { query: words.join(' '), ...options, limit };
}

/** The request for a search; a user name and password in the address go into a header, because `fetch` refuses them in a URL. */
function searchRequest(address, { query, time, language, category }) {
  const base = new URL(address);
  const headers = { accept: 'application/json' };
  if (base.username) headers.authorization = `Basic ${Buffer.from(`${decodeURIComponent(base.username)}:${decodeURIComponent(base.password)}`).toString('base64')}`;
  base.username = '';
  base.password = '';
  const url = new URL(`${base.pathname.replace(/\/$/, '')}/search`, base);
  const parameters = { q: query, format: 'json', time_range: time, language, categories: category };
  for (const [name, value] of Object.entries(parameters)) if (value) url.searchParams.set(name, value);
  return { url, headers };
}

function renderResults({ results = [], answers = [], unresponsive_engines: silent = [] }, limit) {
  const lines = answers.map(answer => `Answer: ${answer.answer || answer}`);
  results.slice(0, limit).forEach((result, i) => {
    const text = (result.content || '').replace(/\s+/g, ' ').trim();
    lines.push(
      `${i + 1}. ${result.title}${result.publishedDate ? ` (${result.publishedDate.slice(0, 10)})` : ''}\n   ${result.url}${text ? `\n   ${text.length > SNIPPET_LIMIT ? `${text.slice(0, SNIPPET_LIMIT)}…` : text}` : ''}`
    );
  });
  if (!results.length)
    lines.push(`No results.${silent.length ? ` These engines did not answer: ${silent.map(([name]) => name).join(', ')}.` : ''} Try fewer or more common words, or the other language.`);
  return lines.join('\n');
}

async function search(args, env, fetchPage = fetch) {
  const wanted = parseSearch(args);
  if (!env.SEARXNG_URL) throw new Error('SEARXNG_URL is not set; with a key for Firecrawl\'s own service, use: web.js firecrawl search "<words>"');
  const { url, headers } = searchRequest(env.SEARXNG_URL, wanted);
  const response = await fetchPage(url, { headers, signal: AbortSignal.timeout(SEARCH_PATIENCE) });
  if (!response.ok) throw new Error(`SearXNG answered ${response.status}${response.status === 403 ? '; its settings.yml has to list json under search.formats' : ''}`);
  return renderResults(await response.json(), wanted.limit);
}

/**
 * Returns the script that starts one of the two command lines, installing it first if this version is not there yet.
 *
 * It is started by [Node.js](https://nodejs.org) itself: `npx` takes over a second longer every time, and leaves a broken copy behind when a download is cut off.
 */
function installedTool(name, home, run = spawnSync) {
  const { package: packageName, version } = TOOLS[name];
  const folder = path.join(home, '.ecc', 'cli', `${packageName}-${version}`);
  const entry = () => {
    const root = path.join(folder, 'node_modules', packageName);
    const { bin } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    return path.join(root, typeof bin === 'string' ? bin : bin[name]);
  };
  if (fs.existsSync(folder)) return entry();
  const parent = path.dirname(folder);
  fs.mkdirSync(parent, { recursive: true });
  const temporary = fs.mkdtempSync(path.join(parent, `.${packageName}-`));
  try {
    process.stderr.write(`Installing ${packageName}@${version} into ${folder} (first use)\n`);
    const { status, stderr, error } = run('npm', ['install', '--prefix', temporary, '--no-audit', '--no-fund', '--loglevel=error', `${packageName}@${version}`], {
      encoding: 'utf8',
      shell: process.platform === 'win32'
    });
    if (error || status !== 0) throw new Error(`npm could not install ${packageName}@${version}: ${error ? error.message : stderr.trim()}`);
    try {
      fs.renameSync(temporary, folder);
      const older = fs.readdirSync(parent).filter(entry => entry.startsWith(`${packageName}-`) && entry !== path.basename(folder));
      for (const entry of older) fs.rmSync(path.join(parent, entry), { recursive: true, force: true });
    } catch (failure) {
      // Another session finished the same install first.
      if (!fs.existsSync(folder)) throw failure;
    }
  } finally {
    fs.rmSync(temporary, { recursive: true, force: true });
  }
  return entry();
}

async function main([command, ...args]) {
  const env = withSettings(process.env);
  if (command === 'search') {
    console.log(await search(args, env));
    return 0;
  }
  if (TOOLS[command]) {
    const { status, error } = spawnSync(process.execPath, [installedTool(command, os.homedir()), ...args], { env, stdio: 'inherit' });
    if (error) throw error;
    return status ?? 1;
  }
  (command && !['help', '--help', '-h'].includes(command) ? process.stderr : process.stdout).write(USAGE);
  return command && !['help', '--help', '-h'].includes(command) ? 2 : 0;
}

if (require.main === module) {
  main(process.argv.slice(2)).then(
    code => {
      process.exitCode = code;
    },
    error => {
      console.error(`web.js: ${error.message}`);
      process.exitCode = 1;
    }
  );
}

module.exports = { TOOLS, installedTool, parseSearch, renderResults, search, searchRequest, withSettings };
