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

console.log('\n=== Testing Pi MCP server registration ===\n');

test('registers every server in this repo\'s .mcp.json, fast-anything included', () => {
  const pi = fakePi();
  assert.deepStrictEqual(registerEccMcpServers(pi, repoRoot), []);
  const expected = JSON.parse(fs.readFileSync(path.join(repoRoot, '.mcp.json'), 'utf8')).mcpServers;
  assert.deepStrictEqual(pi.registered, expected);
  assert.deepStrictEqual(pi.registered['fast-anything'], { command: 'npx', args: ['-y', '@el4cteo/fast-anything@3.0.0', 'mcp'] });
});

test('a server Pi refuses is reported and the others still register', () => {
  const pi = fakePi(new Set(['stitch']));
  const failures = registerEccMcpServers(pi, repoRoot);
  assert.deepStrictEqual(failures, ['stitch: invalid config for stitch']);
  assert.ok(pi.registered['fast-anything']);
  assert.ok(!pi.registered.stitch);
});

test('a Pi without registerMcpServer gets nothing and no error', () => {
  assert.deepStrictEqual(registerEccMcpServers({}, repoRoot), []);
});

test('an unreadable .mcp.json is reported instead of thrown', () => {
  const emptyRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'pi-mcp-servers-test-'));
  try {
    const failures = registerEccMcpServers(fakePi(), emptyRoot);
    assert.strictEqual(failures.length, 1);
    assert.match(failures[0], /^\.mcp\.json: /);
  } finally {
    fs.rmSync(emptyRoot, { recursive: true, force: true });
  }
});

test('the Pi adapter registers the servers from the package root and reports refusals at session start', () => {
  const source = fs.readFileSync(path.join(repoRoot, '.pi', 'extensions', 'index.ts'), 'utf8');
  assert.ok(source.includes('import { registerEccMcpServers } from "./mcp-servers.js"'));
  assert.ok(source.includes('registerEccMcpServers(pi, ECC_ROOT)'));
  assert.ok(/pi\.on\("session_start"[\s\S]*?mcpFailures[\s\S]*?ctx\.ui\.notify/.test(source));
});

console.log(`\nResults: Passed: ${passed}, Failed: ${failed}`);
process.exit(failed > 0 ? 1 : 0);
