#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { syncFastAnythingSkills, pinnedReleaseTag, UPSTREAM_REPO } = require('../../scripts/sync-fast-anything-skills');
const { PROVENANCE_FILE } = require('../../scripts/lib/upstream-skill-sync');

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

function write(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

const skillMd = (name, body) => `---\nname: ${name}\ndescription: test skill\n---\n\n${body}\n`;
const read = (...parts) => fs.readFileSync(path.join(...parts), 'utf8');

// Builds a fake upstream checkout with the repository's `skills/<name>` layout and a directory that is not a skill.
function withDirs(fn) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sync-fast-anything-test-'));
  try {
    const sourceRoot = path.join(tmp, 'upstream');
    const skillsDir = path.join(tmp, 'skills');
    write(path.join(sourceRoot, 'skills', 'fast-anything', 'SKILL.md'), skillMd('fast-anything', 'Run `fast_inspect` first.'));
    write(path.join(sourceRoot, 'skills', 'fast-anything', 'agents', 'openai.yaml'), 'interface:\n  default_prompt: "Use $fast-anything"\n');
    write(path.join(sourceRoot, 'skills', 'fast-verify', 'SKILL.md'), skillMd('fast-verify', 'Run `fast_verify`.'));
    write(path.join(sourceRoot, 'skills', 'drafts', 'notes.md'), 'not a skill');
    fs.mkdirSync(skillsDir);
    fn({ sourceRoot, skillsDir });
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

console.log('\n=== Testing sync-fast-anything-skills ===\n');

test('copies every upstream skill under its upstream name and text', () => {
  withDirs(({ sourceRoot, skillsDir }) => {
    assert.deepStrictEqual(syncFastAnythingSkills({ sourceRoot, skillsDir, commit: 'abc123' }), ['fast-anything', 'fast-verify']);
    assert.strictEqual(read(skillsDir, 'fast-anything', 'SKILL.md'), read(sourceRoot, 'skills', 'fast-anything', 'SKILL.md'));
    assert.ok(read(skillsDir, 'fast-anything', 'agents', 'openai.yaml').includes('$fast-anything'), 'Codex metadata ships too');
    assert.ok(!fs.existsSync(path.join(skillsDir, 'drafts')));
  });
});

test('records the upstream repository, commit and skill path', () => {
  withDirs(({ sourceRoot, skillsDir }) => {
    syncFastAnythingSkills({ sourceRoot, skillsDir, commit: 'abc123' });
    assert.deepStrictEqual(JSON.parse(read(skillsDir, 'fast-verify', PROVENANCE_FILE)), { repository: UPSTREAM_REPO, commit: 'abc123', path: 'skills/fast-verify' });
  });
});

test('fails when the checkout has no skills', () => {
  withDirs(({ sourceRoot, skillsDir }) => {
    fs.rmSync(path.join(sourceRoot, 'skills'), { recursive: true });
    assert.throws(() => syncFastAnythingSkills({ sourceRoot, skillsDir, commit: 'abc123' }), /No skills found/);
  });
});

test('the version .mcp.json pins maps to its release tag', () => {
  const config = args => ({ mcpServers: { 'fast-anything': { command: 'npx', args } } });
  assert.strictEqual(pinnedReleaseTag(config(['-y', '@el4cteo/fast-anything@3.0.0', 'mcp'])), 'v3.0.0');
  assert.strictEqual(pinnedReleaseTag(config(['-y', '@el4cteo/fast-anything@3.1.0-beta.2', 'mcp'])), 'v3.1.0-beta.2');
  assert.throws(() => pinnedReleaseTag(config(['-y', '@el4cteo/fast-anything', 'mcp'])), /does not pin/);
  assert.throws(() => pinnedReleaseTag({ mcpServers: {} }), /does not pin/);
});

test('the Fast Anything skills in this repo match what a sync writes', () => {
  const skillsDir = path.join(__dirname, '..', '..', 'skills');
  const synced = fs.readdirSync(skillsDir).filter(name => {
    const provenance = path.join(skillsDir, name, PROVENANCE_FILE);
    return fs.existsSync(provenance) && JSON.parse(fs.readFileSync(provenance, 'utf8')).repository === UPSTREAM_REPO;
  });
  assert.deepStrictEqual(synced.sort(), ['fast-anything', 'fast-optimize', 'fast-port', 'fast-verify']);
});

test('.mcp.json starts the pinned fast-anything MCP server through npx, without a CLI install', () => {
  const mcp = JSON.parse(read(__dirname, '..', '..', '.mcp.json'));
  assert.deepStrictEqual(mcp.mcpServers['fast-anything'], { command: 'npx', args: ['-y', '@el4cteo/fast-anything@3.0.0', 'mcp'] });
  assert.strictEqual(pinnedReleaseTag(mcp), 'v3.0.0');
});

console.log(`\nResults: Passed: ${passed}, Failed: ${failed}`);
process.exit(failed > 0 ? 1 : 0);
