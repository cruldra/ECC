'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const repoRoot = path.resolve(__dirname, '..', '..');
const source = fs.readFileSync(path.join(repoRoot, 'commands', 'pr-sync.md'), 'utf8');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (error) {
    console.log(`  ✗ ${name}`);
    console.log(`    Error: ${error.message}`);
    failed++;
  }
}

console.log('\n=== Testing /pr-sync command prompt ===\n');

test('checks for conflicts in memory before touching the working tree', () => {
  assert.ok(source.includes('git merge-tree --write-tree --name-only HEAD origin/<base>'));
  assert.ok(source.includes('Exit 0 means no conflict'));
  assert.ok(source.includes('Exit 1 means conflicts'));
});

test('merges the base branch and never rewrites pushed history', () => {
  assert.ok(source.includes('git merge origin/<base>'));
  assert.ok(source.includes('Merge, do not rebase'));
  assert.ok(source.includes('Never force push'));
  assert.ok(!/git push\s+(-f|--force)/.test(source));
});

test('does not stash or discard uncommitted work', () => {
  assert.ok(source.includes('Do not stash them.'));
});

test('regenerates lockfiles and migrations instead of hand-merging them', () => {
  assert.ok(source.includes('Do not merge lockfiles or generated files by hand'));
  assert.ok(source.includes("project's migration script"));
});

test('limits the convention pass to what the PR changed, from the merge base', () => {
  assert.ok(source.includes('git diff --name-status origin/<base>...HEAD'));
  assert.ok(source.includes('git diff -U0 origin/<base>...HEAD'));
});

test('applies the current comment and structure skills', () => {
  assert.ok(source.includes('Load the `writing-code-comments` skill'));
  assert.ok(source.includes('Load the `organizing-code` skill'));
  assert.ok(source.includes('fix it only when the PR\'s own change broke the rule'));
});

test('checks the interface text the PR added for colloquial wording', () => {
  assert.ok(source.includes('### UI copy'));
  assert.ok(source.includes('`docs/ui-copy.md`'));
  assert.ok(source.includes('ESLint `ui-copy/no-colloquial`'));
  assert.ok(source.includes('Load the `writing-ui-copy` skill and follow it'));
  assert.ok(!source.includes('no chatty second person'), 'the copy rules live only in writing-ui-copy');
  assert.ok(source.includes('Rewrite only the strings the PR added or changed'));
  assert.ok(source.includes('4. UI copy:'));
});

test('is registered in agent.yaml and classified for pi', () => {
  const agentYaml = fs.readFileSync(path.join(repoRoot, 'agent.yaml'), 'utf8');
  assert.ok(/^ {2}- pr-sync$/m.test(agentYaml));

  const piCore = JSON.parse(fs.readFileSync(path.join(repoRoot, 'manifests', 'pi-core.json'), 'utf8'));
  assert.ok(Object.prototype.hasOwnProperty.call(piCore.commands.exclude, 'pr-sync.md'));
});

console.log(`\nResults: Passed: ${passed}, Failed: ${failed}`);
process.exit(failed > 0 ? 1 : 0);
