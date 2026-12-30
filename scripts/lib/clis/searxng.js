#!/usr/bin/env node
'use strict';

/** Searches the web through the [search API of SearXNG](https://docs.searxng.org/dev/search_api.html). */

const SNIPPET_LIMIT = 300;
const SEARCH_PATIENCE = 30_000;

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
  if (!env.SEARXNG_URL) throw new Error('SEARXNG_URL is not set; with a key for Firecrawl\'s own service, use: clis firecrawl search "<words>"');
  const { url, headers } = searchRequest(env.SEARXNG_URL, wanted);
  const response = await fetchPage(url, { headers, signal: AbortSignal.timeout(SEARCH_PATIENCE) });
  if (!response.ok) throw new Error(`SearXNG answered ${response.status}${response.status === 403 ? '; its settings.yml has to list json under search.formats' : ''}`);
  return renderResults(await response.json(), wanted.limit);
}

if (require.main === module) {
  search(process.argv.slice(2), process.env).then(console.log, error => {
    console.error(`search: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { parseSearch, renderResults, search, searchRequest };
