#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { syncUpstreamSkills, parseSyncArgs, withUpstreamCheckout, PROVENANCE_FILE } = require('../../scripts/lib/upstream-skill-sync');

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

const REPO = 'https://example.com/upstream';

function write(file, text, mode) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  if (mode) fs.chmodSync(file, mode);
}

const skillMd = (name, body) => `---\nname: ${name}\ndescription: test skill\n---\n\n${body}\n`;
const read = (...parts) => fs.readFileSync(path.join(...parts), 'utf8');

// Builds one upstream skill with upstream-only files, a binary asset and an executable script.
function withDirs(fn) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'upstream-skill-sync-test-'));
  try {
    const sourceDir = path.join(tmp, 'upstream', 'skills', 'alpha');
    const skillsDir = path.join(tmp, 'skills');
    write(path.join(sourceDir, 'SKILL.md'), skillMd('alpha', 'See beta.'));
    write(path.join(sourceDir, 'README.md'), 'upstream install docs');
    write(path.join(sourceDir, 'tests', 'a.test.mjs'), 'upstream test');
    write(path.join(sourceDir, 'scripts', 'run.sh'), '#!/bin/bash\necho beta\n', 0o755);
    write(path.join(sourceDir, 'assets', 'logo.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    write(path.join(sourceDir, 'agents', 'openai.yaml'), 'interface:\n  display_name: "beta"\n');
    fs.mkdirSync(skillsDir);
    const skills = [{ name: 'up-alpha', dir: sourceDir, path: 'skills/alpha' }];
    fn({ tmp, skills, skillsDir });
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

console.log('\n=== Testing upstream-skill-sync ===\n');

test('copies each skill under its ECC name and records where it came from', () => {
  withDirs(({ skills, skillsDir }) => {
    assert.deepStrictEqual(syncUpstreamSkills({ repository: REPO, commit: 'abc123', skills, skillsDir }), ['up-alpha']);
    assert.ok(read(skillsDir, 'up-alpha', 'SKILL.md').includes('See beta.'));
    assert.deepStrictEqual(JSON.parse(read(skillsDir, 'up-alpha', PROVENANCE_FILE)), { repository: REPO, commit: 'abc123', path: 'skills/alpha' });
  });
});

test('skips upstream docs and tests, keeps binaries, other files and the executable bit', () => {
  withDirs(({ skills, skillsDir }) => {
    syncUpstreamSkills({ repository: REPO, commit: 'abc123', skills, skillsDir });
    const dir = path.join(skillsDir, 'up-alpha');
    assert.ok(!fs.existsSync(path.join(dir, 'README.md')));
    assert.ok(!fs.existsSync(path.join(dir, 'tests')));
    assert.deepStrictEqual([...fs.readFileSync(path.join(dir, 'assets', 'logo.png'))], [0x89, 0x50, 0x4e, 0x47]);
    assert.ok(read(dir, 'agents', 'openai.yaml').includes('display_name: "beta"'));
    assert.ok(fs.statSync(path.join(dir, 'scripts', 'run.sh')).mode & 0o100);
  });
});

test('rewrites text files and finishes SKILL.md with the skill it belongs to', () => {
  withDirs(({ skills, skillsDir }) => {
    syncUpstreamSkills({
      repository: REPO,
      commit: 'abc123',
      skills,
      skillsDir,
      rewrite: text => text.replace(/beta/g, 'up-beta'),
      finishSkillMd: (text, skill) => `${text}<!-- ${skill.name} -->\n`
    });
    assert.ok(read(skillsDir, 'up-alpha', 'SKILL.md').endsWith('See up-beta.\n<!-- up-alpha -->\n'));
    assert.ok(read(skillsDir, 'up-alpha', 'scripts', 'run.sh').includes('echo up-beta'));
    assert.ok(read(skillsDir, 'up-alpha', 'agents', 'openai.yaml').includes('"beta"'), 'only text extensions are rewritten');
  });
});

test('a new sync drops skills removed upstream and leaves other repositories and own skills alone', () => {
  withDirs(({ skills, skillsDir }) => {
    write(path.join(skillsDir, 'up-old', PROVENANCE_FILE), JSON.stringify({ repository: REPO }));
    write(path.join(skillsDir, 'other-repo', PROVENANCE_FILE), JSON.stringify({ repository: 'https://example.com/other' }));
    write(path.join(skillsDir, 'own-skill', 'SKILL.md'), skillMd('own-skill', 'Ours.'));
    syncUpstreamSkills({ repository: REPO, commit: 'abc123', skills, skillsDir });
    assert.ok(!fs.existsSync(path.join(skillsDir, 'up-old')));
    assert.ok(fs.existsSync(path.join(skillsDir, 'other-repo', PROVENANCE_FILE)));
    assert.ok(fs.existsSync(path.join(skillsDir, 'own-skill', 'SKILL.md')));
  });
});

test('refuses to overwrite a skill it did not write', () => {
  withDirs(({ skills, skillsDir }) => {
    write(path.join(skillsDir, 'up-alpha', 'SKILL.md'), skillMd('up-alpha', 'Hand-written.'));
    assert.throws(() => syncUpstreamSkills({ repository: REPO, commit: 'abc123', skills, skillsDir }), /was not written by this sync/);
    assert.ok(read(skillsDir, 'up-alpha', 'SKILL.md').includes('Hand-written.'));
  });
});

test('reads --ref and --source and rejects anything else', () => {
  assert.deepStrictEqual(parseSyncArgs([]), { ref: null, source: null });
  assert.deepStrictEqual(parseSyncArgs(['--ref', 'v1.0.0', '--source', '/tmp/x']), { ref: 'v1.0.0', source: '/tmp/x' });
  assert.throws(() => parseSyncArgs(['--force']), /Unknown argument: --force/);
});

test('a local checkout is passed to the sync with its HEAD commit and left in place', () => {
  withDirs(({ tmp }) => {
    const checkout = path.join(tmp, 'checkout');
    write(path.join(checkout, 'file.txt'), 'x');
    const git = args =>
      require('child_process')
        .execFileSync('git', ['-C', checkout, ...args], { encoding: 'utf8' })
        .trim();
    git(['init', '--quiet']);
    git(['add', '.']);
    git(['-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '--quiet', '-m', 'init']);
    const result = withUpstreamCheckout({ repository: REPO, ref: null, source: checkout }, ({ sourceRoot, commit }) => ({ sourceRoot, commit }));
    assert.deepStrictEqual(result, { sourceRoot: checkout, commit: git(['rev-parse', 'HEAD']) });
    assert.ok(fs.existsSync(path.join(checkout, 'file.txt')));
  });
});

console.log(`\nResults: Passed: ${passed}, Failed: ${failed}`);
process.exit(failed > 0 ? 1 : 0);
