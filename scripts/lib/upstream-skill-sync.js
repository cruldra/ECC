'use strict';

/**
 * Copies skills from an upstream repository into ECC's `skills/` and records where each copy came from; the `scripts/sync-*-skills.js` scripts share it.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const PROVENANCE_FILE = 'UPSTREAM.json';
// Upstream install docs and upstream-only test suites; ECC neither shows nor runs them.
const SKIPPED_ENTRIES = new Set(['README.md', 'test', 'tests', 'node_modules']);
const TEXT_EXTENSIONS = new Set(['.md', '.sh', '.js', '.mjs', '.ts', '.tsx', '.json']);

const keepText = text => text;

function copySkill(sourceDir, targetDir, rewrite) {
  fs.mkdirSync(targetDir, { recursive: true });
  for (const entry of fs.readdirSync(sourceDir, { withFileTypes: true })) {
    if (SKIPPED_ENTRIES.has(entry.name)) continue;
    const from = path.join(sourceDir, entry.name);
    const to = path.join(targetDir, entry.name);
    if (entry.isDirectory()) {
      copySkill(from, to, rewrite);
    } else if (TEXT_EXTENSIONS.has(path.extname(entry.name))) {
      fs.writeFileSync(to, rewrite(fs.readFileSync(from, 'utf8')));
      fs.chmodSync(to, fs.statSync(from).mode);
    } else {
      fs.copyFileSync(from, to);
    }
  }
}

/**
 * Deletes the skills an earlier sync wrote from `repository`, found by their provenance file, so skills removed upstream leave ECC too.
 */
function removeSyncedSkills(skillsDir, repository) {
  for (const entry of fs.readdirSync(skillsDir, { withFileTypes: true })) {
    const provenance = path.join(skillsDir, entry.name, PROVENANCE_FILE);
    if (!entry.isDirectory() || !fs.existsSync(provenance)) continue;
    if (JSON.parse(fs.readFileSync(provenance, 'utf8')).repository === repository) {
      fs.rmSync(path.join(skillsDir, entry.name), { recursive: true, force: true });
    }
  }
}

/**
 * Replaces ECC's copies of one upstream repository's skills with `skills`, and writes a provenance file into each.
 *
 * Skills an earlier sync wrote from the same repository are deleted first; skills from other repositories and ECC's own skills stay.
 *
 * @param repository the upstream repository URL recorded in each provenance file
 * @param commit the upstream commit recorded in each provenance file
 * @param skills the skills to copy, each `{ name, dir, path }`: its ECC name, its directory in the checkout, and that directory relative to the checkout root
 * @param skillsDir ECC's `skills/` directory
 * @param rewrite rewrites the text of every copied text file
 * @param finishSkillMd turns one skill's copied SKILL.md text into the text ECC ships; it gets the text and the skill
 * @return the ECC names of the synced skills
 * @throws [Error] when a skill's directory exists and was not written by a sync of this repository
 */
function syncUpstreamSkills({ repository, commit, skills, skillsDir, rewrite = keepText, finishSkillMd = keepText }) {
  removeSyncedSkills(skillsDir, repository);
  return skills.map(skill => {
    const targetDir = path.join(skillsDir, skill.name);
    if (fs.existsSync(targetDir)) throw new Error(`${targetDir} exists and was not written by this sync`);
    copySkill(skill.dir, targetDir, rewrite);
    const skillFile = path.join(targetDir, 'SKILL.md');
    fs.writeFileSync(skillFile, finishSkillMd(fs.readFileSync(skillFile, 'utf8'), skill));
    const provenance = { repository, commit, path: skill.path };
    fs.writeFileSync(path.join(targetDir, PROVENANCE_FILE), `${JSON.stringify(provenance, null, 2)}\n`);
    return skill.name;
  });
}

/**
 * Reads the `--ref <branch|tag>` and `--source <local checkout>` arguments every sync script takes; an argument not given is `null`.
 *
 * @throws [Error] on any other argument
 */
function parseSyncArgs(argv) {
  const args = { ref: null, source: null };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--ref') args.ref = argv[++i];
    else if (argv[i] === '--source') args.source = argv[++i];
    else throw new Error(`Unknown argument: ${argv[i]}`);
  }
  return args;
}

/**
 * Calls `sync` on a checkout of `repository`: the local checkout `source` when given, otherwise a shallow clone of `ref` deleted afterwards.
 *
 * @param sync gets `{ sourceRoot, commit }`, where `commit` is the checkout's HEAD
 * @return what `sync` returns
 */
function withUpstreamCheckout({ repository, ref, source }, sync) {
  const cloneDir = source ? null : fs.mkdtempSync(path.join(os.tmpdir(), 'ecc-upstream-skills-'));
  const sourceRoot = source ? path.resolve(source) : path.join(cloneDir, 'repo');
  try {
    if (cloneDir) {
      execFileSync('git', ['-c', 'advice.detachedHead=false', 'clone', '--quiet', '--depth', '1', '--branch', ref, `${repository}.git`, sourceRoot], { stdio: 'inherit' });
    }
    const commit = execFileSync('git', ['-C', sourceRoot, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
    return sync({ sourceRoot, commit });
  } finally {
    if (cloneDir) fs.rmSync(cloneDir, { recursive: true, force: true });
  }
}

/**
 * Puts a note under the title of one SKILL.md text, for what ECC does differently from the upstream project. A text that has the note already stays as it is.
 */
function withNote(text, note) {
  return text.includes(note) ? text : text.replace(/^# .*\r?\n\r?\n/m, title => `${title}${note}\n`);
}

module.exports = { syncUpstreamSkills, parseSyncArgs, withUpstreamCheckout, PROVENANCE_FILE, withNote };
