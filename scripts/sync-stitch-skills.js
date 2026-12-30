#!/usr/bin/env node
'use strict';

/**
 * Copies the [Google Stitch skills](https://github.com/google-labs-code/stitch-skills) into `skills/stitch-*`, so ECC ships them and an upstream update is one command.
 *
 * Every skill is renamed to `stitch-<name>` to keep the group together in ECC's flat skill list, and the references between them are rewritten to the new names.
 * Every description gets [SCOPE_NOTE], so the skills stay out of prototypes of pages that already have code. Skills that call Stitch get [CLI_NOTE], because ECC registers no Stitch MCP server.
 *
 * Usage: `node scripts/sync-stitch-skills.js [--ref <branch|tag>] [--source <local checkout>]`
 */

const fs = require('fs');
const path = require('path');
const { syncUpstreamSkills, parseSyncArgs, withNote, withUpstreamCheckout } = require('./lib/upstream-skill-sync');

const UPSTREAM_REPO = 'https://github.com/google-labs-code/stitch-skills';
// Upstream skills left out of ECC, so their descriptions do not take context: React Native and Web3 dashboards, from-scratch multi-page sites, Remotion videos, which `remotion-video-creation` covers, the skills that move existing front-end code into Stitch, whose screens then drift from that code, and the shadcn/ui guide, which is not about Stitch.
const EXCLUDED_SKILLS = new Set([
  'react-native', 'react-vite-dashboard', 'stitch-loop', 'site-md', 'remotion',
  'code-to-design', 'extract-static-html', 'extract-design-md', 'shadcn-ui'
]);
// Stitch cannot read code, so a screen it draws of an existing page drifts from that page; this sentence on every description keeps it to new projects and visual specs.
const SCOPE_NOTE = 'Use only for a new project that has no UI code yet, or for the look of a visual spec (DESIGN.md and a component sheet); a prototype of an existing page is drawn from its code with OP Studio through the ui-prototyping skill.';
const CLI_NOTE = `> ECC calls the tools of the Stitch MCP server from the shell. Where this skill names a tool, run it by that name, without a prefix: \`clis stitch list_projects\`, \`clis stitch get_project name=projects/123\` (\`~/.ecc/bin/clis\` where \`clis\` is not found). The server has the V1 tools, so follow the V1 instructions. \`clis help stitch\` explains long texts, lists and waiting; \`clis stitch <tool> --help\` lists the arguments of one tool.\n`;
const NAME_END = '(?![\\w-])';

/**
 * Returns the ECC directory and frontmatter name for an upstream skill directory name.
 */
function eccSkillName(upstreamName) {
  return upstreamName.startsWith('stitch-') ? upstreamName : `stitch-${upstreamName}`;
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Builds the function that rewrites references to the upstream skills in one file's text.
 *
 * It rewrites only the forms that name a skill: `stitch::<name>`, skill paths (`../<name>`, `skills/<name>`, `plugins/<plugin>/skills/<name>`), and "`<name>` skill" mentions; a bare word such as `remotion` elsewhere stays as written.
 *
 * @param upstreamNames every upstream skill directory name in this sync
 */
function buildRewriter(upstreamNames) {
  const renamed = upstreamNames.filter(name => eccSkillName(name) !== name).sort((a, b) => b.length - a.length);
  if (renamed.length === 0) return text => text;
  const names = `(${renamed.map(escapeRegExp).join('|')})`;
  const rules = [
    [new RegExp(`stitch::${names}${NAME_END}`, 'g'), (_, name) => eccSkillName(name)],
    [new RegExp(`plugins/stitch-[a-z]+/skills/${names}${NAME_END}`, 'g'), (_, name) => `skills/${eccSkillName(name)}`],
    [new RegExp(`(\\.\\./|skills/)${names}${NAME_END}`, 'g'), (_, prefix, name) => prefix + eccSkillName(name)],
    [new RegExp(`(^|[^\\w/.:-])([\`*]*)${names}([\`*]*) skill`, 'gm'), (_, before, open, name, close) => `${before}${open}${eccSkillName(name)}${close} skill`]
  ];
  return text => rules.reduce((result, [pattern, replace]) => result.replace(pattern, replace), text);
}

function setFrontmatterName(text, name) {
  return text.replace(/^(---\r?\n[\s\S]*?^)name:.*$/m, `$1name: ${name}`);
}

/**
 * Appends [SCOPE_NOTE] to the frontmatter description of one SKILL.md text and writes the description as one single-quoted line, whatever YAML form upstream used.
 *
 * A description that already ends with the note stays as it is.
 *
 * @throws [Error] when the frontmatter has no description
 */
function scopeDescription(text) {
  const frontmatter = text.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n/);
  const field = frontmatter && frontmatter[0].match(/^description:[ \t]*(.*)\r?\n((?:[ \t]+\S.*\r?\n)*)/m);
  if (!field) throw new Error('SKILL.md frontmatter has no description');
  const [whole, head, block] = field;
  const parts = [head.trim(), ...block.split(/\r?\n/).map(line => line.trim()).filter(Boolean)];
  let value;
  if (/^[>|][-+]?$/.test(parts[0])) value = parts.slice(1).join(' ');
  else if (parts[0].startsWith("'")) value = parts.join(' ').slice(1, -1).replace(/''/g, "'");
  else if (parts[0].startsWith('"')) value = JSON.parse(parts.join(' '));
  else value = parts.join(' ');
  if (value.endsWith(SCOPE_NOTE)) return text;
  const line = `description: '${`${value} ${SCOPE_NOTE}`.replace(/'/g, "''")}'\n`;
  return text.replace(frontmatter[0], () => frontmatter[0].replace(whole, () => line));
}

/** Adds [CLI_NOTE] to a skill that works with the Stitch server. */
function withCliNote(text) {
  return /\bMCP\b/.test(text) ? withNote(text, CLI_NOTE) : text;
}

/**
 * Lists the upstream skills as `{ name, dir, path }`, where `name` is the skill's directory under `plugins/<plugin>/skills/` and `path` is that directory relative to the checkout root.
 */
function findUpstreamSkills(sourceRoot) {
  const pluginsDir = path.join(sourceRoot, 'plugins');
  return fs.readdirSync(pluginsDir, { withFileTypes: true })
    .filter(plugin => plugin.isDirectory())
    .flatMap(plugin => {
      const skillsDir = path.join(pluginsDir, plugin.name, 'skills');
      if (!fs.existsSync(skillsDir)) return [];
      return fs.readdirSync(skillsDir, { withFileTypes: true })
        .filter(skill => skill.isDirectory() && fs.existsSync(path.join(skillsDir, skill.name, 'SKILL.md')))
        .map(skill => ({
          name: skill.name,
          dir: path.join(skillsDir, skill.name),
          path: `plugins/${plugin.name}/skills/${skill.name}`
        }));
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Replaces ECC's copies of the Stitch skills with the ones in `sourceRoot`, leaving out [EXCLUDED_SKILLS].
 *
 * @param sourceRoot a checkout of the upstream repository
 * @param skillsDir ECC's `skills/` directory
 * @param commit the upstream commit recorded in each skill's provenance file
 * @return the ECC names of the synced skills
 */
function syncStitchSkills({ sourceRoot, skillsDir, commit }) {
  const upstreamSkills = findUpstreamSkills(sourceRoot);
  if (upstreamSkills.length === 0) throw new Error(`No skills found under ${path.join(sourceRoot, 'plugins')}`);
  return syncUpstreamSkills({
    repository: UPSTREAM_REPO,
    commit,
    skills: upstreamSkills
      .filter(skill => !EXCLUDED_SKILLS.has(skill.name))
      .map(skill => ({ ...skill, name: eccSkillName(skill.name) })),
    skillsDir,
    rewrite: buildRewriter(upstreamSkills.map(skill => skill.name)),
    finishSkillMd: (text, skill) => withCliNote(scopeDescription(setFrontmatterName(text, skill.name)))
  });
}

function main() {
  const args = parseSyncArgs(process.argv.slice(2));
  withUpstreamCheckout({ repository: UPSTREAM_REPO, ref: args.ref || 'main', source: args.source }, ({ sourceRoot, commit }) => {
    const names = syncStitchSkills({ sourceRoot, skillsDir: path.join(__dirname, '..', 'skills'), commit });
    console.log(`Synced ${names.length} Stitch skills at ${commit}:\n  ${names.join('\n  ')}`);
  });
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(`[sync-stitch-skills] ${error.message}`);
    process.exit(1);
  }
}

module.exports = { eccSkillName, buildRewriter, scopeDescription, withCliNote, syncStitchSkills, UPSTREAM_REPO, EXCLUDED_SKILLS, SCOPE_NOTE, CLI_NOTE };
