#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const repoRoot = path.join(__dirname, '..', '..');
const { registerEccMcpServers } = require(path.join(repoRoot, '.pi', 'extensions', 'mcp-servers.js'));

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (error) {
    console.log(`  ✗ ${name}`);
    console.log(`    ${error.message}`);
    failed++;
  }
}

// Records registrations the way Pi's registry takes them; names in `refuse` throw as Pi does for an invalid config.
function fakePi(refuse = new Set()) {
  const registered = {};
  return {
    registered,
    registerMcpServer(name, config) {
      if (refuse.has(name)) throw new Error(`invalid config for ${name}`);
      registered[name] = config;
    }
  };
}

// Runs `fn` with a temporary Pi config directory whose mcp.json defines `mcpServers`; `null` leaves mcp.json out.
function withPiConfig(mcpServers, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pi-mcp-servers-test-'));
  try {
    if (mcpServers) fs.writeFileSync(path.join(dir, 'mcp.json'), JSON.stringify({ mcpServers }));
    fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const eccServers = JSON.parse(fs.readFileSync(path.join(repoRoot, '.mcp.json'), 'utf8')).mcpServers;

console.log('\n=== Testing Pi MCP server registration ===\n');

// An ECC package whose `.mcp.json` has several servers, because the real one has a single one.
function withEccServers(names, fn) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pi-mcp-ecc-root-'));
  try {
    fs.writeFileSync(path.join(root, '.mcp.json'), JSON.stringify({ mcpServers: Object.fromEntries(names.map(name => [name, { command: name }])) }));
    fn(root);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

test("registers every server in this repo's .mcp.json when Pi has no mcp.json", () => {
  withPiConfig(null, piConfigDir => {
    const pi = fakePi();
    assert.deepStrictEqual(registerEccMcpServers(pi, repoRoot, piConfigDir), []);
    assert.deepStrictEqual(Object.keys(pi.registered), Object.keys(eccServers));
  });
});

test("leaves out the servers Pi's mcp.json defines, so Pi reports none as overridden", () => {
  withEccServers(['openidea', 'plain', 'two-words'], eccRoot => {
    withPiConfig({ plain: { command: 'npx' }, two_words: { command: 'x' } }, piConfigDir => {
      const pi = fakePi();
      assert.deepStrictEqual(registerEccMcpServers(pi, eccRoot, piConfigDir), []);
      assert.deepStrictEqual(Object.keys(pi.registered), ['openidea'], 'two_words and two-words differ only in - and _, which Pi treats as one name');
    });
  });
});

test('a server Pi refuses is reported and the others still register', () => {
  withEccServers(['refused', 'other'], eccRoot => {
    withPiConfig(null, piConfigDir => {
      const pi = fakePi(new Set(['refused']));
      assert.deepStrictEqual(registerEccMcpServers(pi, eccRoot, piConfigDir), ['refused: invalid config for refused']);
      assert.deepStrictEqual(Object.keys(pi.registered), ['other']);
    });
  });
});

test('a Pi without registerMcpServer gets nothing and no error', () => {
  withPiConfig(null, piConfigDir => {
    assert.deepStrictEqual(registerEccMcpServers({}, repoRoot, piConfigDir), []);
  });
});

test("fills in the package folder where a server's command names it", () => {
  withPiConfig(null, piConfigDir => {
    const pi = fakePi();
    registerEccMcpServers(pi, repoRoot, piConfigDir);
    assert.strictEqual(pi.registered.openidea.args[2], repoRoot);
    assert.strictEqual(pi.registered.openidea.exposure, 'direct');
    withEccServers(['other'], eccRoot => registerEccMcpServers(pi, eccRoot, piConfigDir));
    assert.strictEqual(pi.registered.other.exposure, undefined);
  });
});

test('an unreadable .mcp.json is reported instead of thrown', () => {
  withPiConfig(null, emptyDir => {
    const failures = registerEccMcpServers(fakePi(), emptyDir, emptyDir);
    assert.strictEqual(failures.length, 1);
    assert.match(failures[0], /^\.mcp\.json: /);
  });
});

test("the Pi adapter registers from the package root against Pi's config dir and reports refusals at session start", () => {
  const source = fs.readFileSync(path.join(repoRoot, '.pi', 'extensions', 'index.ts'), 'utf8');
  assert.ok(source.includes('import { registerEccMcpServers } from "./mcp-servers.js"'));
  assert.ok(source.includes('registerEccMcpServers(pi, ECC_ROOT, resolvePiConfigDir())'));
  assert.ok(/pi\.on\("session_start"[\s\S]*?mcpFailures[\s\S]*?ctx\.ui\.notify/.test(source));
});

console.log(`\nResults: Passed: ${passed}, Failed: ${failed}`);
process.exit(failed > 0 ? 1 : 0);
