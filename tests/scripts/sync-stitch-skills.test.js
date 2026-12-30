#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const {
  eccSkillName,
  buildRewriter,
  syncStitchSkills,
  UPSTREAM_REPO,
  EXCLUDED_SKILLS,
  SCOPE_NOTE,
  scopeDescription,
  CLI_NOTE,
  withCliNote
} = require('../../scripts/sync-stitch-skills');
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

function write(file, text, mode) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  if (mode) fs.chmodSync(file, mode);
}

function skillMd(name, body) {
  return `---\nname: ${name}\ndescription: test skill\n---\n\n# Title\n\n${body}\n`;
}

// Builds a fake upstream checkout with cross-references and excluded skills.
function makeUpstream(root) {
  const design = path.join(root, 'plugins', 'stitch-design', 'skills');
  const utilities = path.join(root, 'plugins', 'stitch-utilities', 'skills');
  write(path.join(design, 'generate-design', 'SKILL.md'), skillMd('stitch::generate-design', [
    'Then run `stitch::upload-to-stitch`.',
    'Read [skills/upload-to-stitch/SKILL.md](../upload-to-stitch/SKILL.md).',
    'Use the `design-md` skill, or the **upload-to-stitch** skill.',
    'See `extract-design-md` for code, and plugins/stitch-design/skills/upload-to-stitch for the script.',
    'A remotion video is out of scope.'
  ].join('\n')));
  write(path.join(design, 'generate-design', 'scripts', 'run.sh'), '#!/bin/bash\ncat ../upload-to-stitch/x\n', 0o755);
  write(path.join(design, 'upload-to-stitch', 'SKILL.md'), skillMd('stitch::upload-to-stitch', 'Upload.'));
  write(path.join(design, 'extract-design-md', 'SKILL.md'), skillMd('stitch::extract-design-md', 'Extract.'));
  write(path.join(utilities, 'design-md', 'SKILL.md'), skillMd('design-md', 'Synthesize.'));
  write(path.join(utilities, 'stitch-loop', 'SKILL.md'), skillMd('stitch-loop', 'Loop.'));
  write(path.join(utilities, 'remotion', 'SKILL.md'), skillMd('remotion', 'Video.'));
}

function withDirs(fn) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sync-stitch-test-'));
  try {
    const sourceRoot = path.join(tmp, 'upstream');
    const skillsDir = path.join(tmp, 'skills');
    makeUpstream(sourceRoot);
    fs.mkdirSync(skillsDir);
    fn({ sourceRoot, skillsDir });
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

const read = (...parts) => fs.readFileSync(path.join(...parts), 'utf8');

console.log('\n=== Testing sync-stitch-skills ===\n');

test('ECC names carry the stitch- prefix exactly once', () => {
  assert.strictEqual(eccSkillName('generate-design'), 'stitch-generate-design');
  assert.strictEqual(eccSkillName('stitch-loop'), 'stitch-loop');
});

test('rewriter renames a skill without touching a longer name that ends with it', () => {
  const rewrite = buildRewriter(['design-md', 'extract-design-md']);
  assert.strictEqual(rewrite('the `design-md` skill and the `extract-design-md` skill'), 'the `stitch-design-md` skill and the `stitch-extract-design-md` skill');
  assert.strictEqual(rewrite('design-md tokens'), 'design-md tokens', 'a bare word that is not a skill reference stays');
});

test('copies every skill but the excluded ones, under ECC names', () => {
  withDirs(({ sourceRoot, skillsDir }) => {
    const names = syncStitchSkills({ sourceRoot, skillsDir, commit: 'abc123' });
    assert.deepStrictEqual(names.sort(), ['stitch-design-md', 'stitch-generate-design', 'stitch-upload-to-stitch']);
    assert.deepStrictEqual(fs.readdirSync(skillsDir).sort(), names.sort());
    assert.ok(EXCLUDED_SKILLS.has('remotion') && EXCLUDED_SKILLS.has('stitch-loop'));
    assert.ok(EXCLUDED_SKILLS.has('extract-design-md'));
  });
});

test('sets the frontmatter name and rewrites references to the new names', () => {
  withDirs(({ sourceRoot, skillsDir }) => {
    syncStitchSkills({ sourceRoot, skillsDir, commit: 'abc123' });
    const body = read(skillsDir, 'stitch-generate-design', 'SKILL.md');
    assert.ok(body.startsWith('---\nname: stitch-generate-design\n'));
    assert.ok(body.includes('Then run `stitch-upload-to-stitch`.'));
    assert.ok(body.includes('Read [skills/stitch-upload-to-stitch/SKILL.md](../stitch-upload-to-stitch/SKILL.md).'));
    assert.ok(body.includes('Use the `stitch-design-md` skill, or the **stitch-upload-to-stitch** skill.'));
    assert.ok(body.includes('See `extract-design-md` for code, and skills/stitch-upload-to-stitch for the script.'));
    assert.ok(body.includes('A remotion video is out of scope.'));
    assert.ok(!/stitch::/.test(body));
    assert.ok(read(skillsDir, 'stitch-generate-design', 'scripts', 'run.sh').includes('../stitch-upload-to-stitch/x'));
  });
});

test('leaves out the skills that move existing code into Stitch, and shadcn/ui', () => {
  for (const name of ['code-to-design', 'extract-static-html', 'extract-design-md', 'shadcn-ui']) {
    assert.ok(EXCLUDED_SKILLS.has(name), `${name} should be excluded`);
  }
  assert.ok(!EXCLUDED_SKILLS.has('upload-to-stitch'), 'generate-design and manage-design-system call its upload script');
});

test('scope note turns every YAML description form into one single-quoted line', () => {
  const quote = value => `'${`${value} ${SCOPE_NOTE}`.replace(/'/g, "''")}'`;
  const cases = [
    ['description: >-\n  Generate new screens\n  from prompts.\nallowed-tools:\n  - "stitch*:*"\n', 'Generate new screens from prompts.'],
    ['description: Analyze Stitch projects — into DESIGN.md files\n', 'Analyze Stitch projects — into DESIGN.md files'],
    ["description: 'It''s quoted'\n", "It's quoted"],
    ['description: "Double \\"quoted\\""\n', 'Double "quoted"']
  ];
  for (const [frontmatter, value] of cases) {
    const out = scopeDescription(`---\nname: x\n${frontmatter}---\n\ndescription: in the body stays\n`);
    assert.ok(out.includes(`\ndescription: ${quote(value)}\n`), out);
    assert.ok(out.endsWith('\ndescription: in the body stays\n'));
  }
  const once = scopeDescription('---\nname: x\ndescription: Plain.\n---\n');
  assert.strictEqual(scopeDescription(once), once, 'a second pass adds nothing');
  assert.ok(scopeDescription('---\nname: x\ndescription: >-\n  A\nallowed-tools:\n  - "stitch*:*"\n---\n').includes(`\nallowed-tools:\n  - "stitch*:*"\n---`));
});

test('every synced skill carries the scope note', () => {
  withDirs(({ sourceRoot, skillsDir }) => {
    for (const name of syncStitchSkills({ sourceRoot, skillsDir, commit: 'abc123' })) {
      assert.ok(read(skillsDir, name, 'SKILL.md').includes(`${SCOPE_NOTE}'\n`), name);
    }
  });
});

test('the Stitch skills in this repo match what a sync writes', () => {
  const skillsDir = path.join(__dirname, '..', '..', 'skills');
  const synced = fs.readdirSync(skillsDir).filter(name => {
    const provenance = path.join(skillsDir, name, PROVENANCE_FILE);
    return fs.existsSync(provenance) && JSON.parse(fs.readFileSync(provenance, 'utf8')).repository === UPSTREAM_REPO;
  });
  assert.deepStrictEqual(synced.sort(), [
    'stitch-design-md', 'stitch-enhance-prompt', 'stitch-generate-design', 'stitch-manage-design-system',
    'stitch-react-components', 'stitch-taste-design', 'stitch-upload-to-stitch'
  ]);
  for (const name of synced) {
    const text = read(skillsDir, name, 'SKILL.md');
    assert.strictEqual(scopeDescription(text), text, `${name} lacks the scope note`);
    assert.strictEqual(withCliNote(text), text, `${name} does not say how its tools are called`);
  }
});

test('a skill that works with the Stitch server says how its tools are called', () => {
  const calls = withCliNote('---\nname: x\n---\n\n# Title\n\nUse Stitch MCP.\n');
  assert.ok(calls.includes(`# Title\n\n${CLI_NOTE}\nUse Stitch MCP.`), calls);
  assert.strictEqual(withCliNote(calls), calls, 'a second pass adds nothing');
  assert.strictEqual(withCliNote('# Title\n\nWords only.\n'), '# Title\n\nWords only.\n');
});

test('records where each skill came from', () => {
  withDirs(({ sourceRoot, skillsDir }) => {
    syncStitchSkills({ sourceRoot, skillsDir, commit: 'abc123' });
    const provenance = JSON.parse(read(skillsDir, 'stitch-design-md', PROVENANCE_FILE));
    assert.deepStrictEqual(provenance, { repository: UPSTREAM_REPO, commit: 'abc123', path: 'plugins/stitch-utilities/skills/design-md' });
  });
});

console.log(`\nResults: Passed: ${passed}, Failed: ${failed}`);
process.exit(failed > 0 ? 1 : 0);
