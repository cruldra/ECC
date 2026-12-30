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

test("registers every server in this repo's .mcp.json when Pi has no mcp.json", () => {
  withPiConfig(null, piConfigDir => {
    const pi = fakePi();
    assert.deepStrictEqual(registerEccMcpServers(pi, repoRoot, piConfigDir), []);
    assert.deepStrictEqual(Object.keys(pi.registered), Object.keys(eccServers));
    assert.deepStrictEqual(pi.registered.stitch, eccServers.stitch);
    assert.deepStrictEqual(pi.registered['fast-anything'], { command: 'npx', args: ['-y', '@el4cteo/fast-anything@3.0.0', 'mcp'] });
  });
});

test("leaves out the servers Pi's mcp.json defines, so Pi reports none as overridden", () => {
  withPiConfig({ context7: { command: 'npx' }, searxng: { command: 'npx' }, fast_anything: { command: 'x' } }, piConfigDir => {
    const pi = fakePi();
    assert.deepStrictEqual(registerEccMcpServers(pi, repoRoot, piConfigDir), []);
    const expected = Object.keys(eccServers).filter(name => !['context7', 'searxng', 'fast-anything'].includes(name));
    assert.deepStrictEqual(Object.keys(pi.registered), expected);
    assert.ok(!pi.registered['fast-anything'], 'fast_anything and fast-anything differ only in - and _, which Pi treats as one name');
    assert.ok(pi.registered.firecrawl);
  });
});

test('a server Pi refuses is reported and the others still register', () => {
  withPiConfig(null, piConfigDir => {
    const pi = fakePi(new Set(['stitch']));
    assert.deepStrictEqual(registerEccMcpServers(pi, repoRoot, piConfigDir), ['stitch: invalid config for stitch']);
    assert.ok(pi.registered['fast-anything']);
    assert.ok(!pi.registered.stitch);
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
    assert.strictEqual(pi.registered.context7.exposure, undefined);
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
