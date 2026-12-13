'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const test = require('node:test');

const command = path.resolve(__dirname, '../../scripts/dev/generate-skill-triggers.js');

test('trigger generation rejects batch sizes that cannot advance', () => {
  for (const value of ['0', '-1', 'NaN', '1.5', '9007199254740992']) {
    const result = spawnSync(process.execPath, [command, '--batch', value, '--dry-run'], {
      encoding: 'utf8', timeout: 5000,
    });
    assert.equal(result.status, 1, `${value}: ${result.stderr}`);
    assert.match(result.stderr, /--batch must be a positive integer/);
  }
});

test('--sync-registry drops triggers of removed skills and recomputes both digests', () => {
  const { syncTriggerManifest } = require(command);
  const { digestObject } = require('../../scripts/lib/context-profile-support');
  const manifest = {
    schemaVersion: 1, id: 'skill-triggers@1', registryDigest: 'old', model: { id: 'm' }, generatedAt: 'then',
    coverage: { skills: 2, withTriggers: 2 },
    triggers: { 'skill:kept': ['keep me'], 'skill:removed': ['drop me'] }, triggersDigest: 'old',
  };
  const registry = { registryDigest: 'new', entries: [{ id: 'skill:kept' }, { id: 'skill:added' }, { id: 'agent:other' }] };
  const synced = syncTriggerManifest(manifest, registry);
  assert.deepEqual(synced.triggers, { 'skill:kept': ['keep me'] });
  assert.equal(synced.registryDigest, 'new');
  assert.equal(synced.triggersDigest, digestObject({ 'skill:kept': ['keep me'] }));
  assert.deepEqual(synced.coverage, { skills: 2, withTriggers: 1 });
  assert.equal(synced.generatedAt, 'then', 'the run that wrote the remaining triggers stays recorded');
});
