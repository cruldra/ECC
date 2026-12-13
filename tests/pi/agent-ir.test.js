const AGENT_COUNT = require('fs').readdirSync(require('path').join(__dirname,'../../agents')).filter(f => f.endsWith('.md')).length;
/**
 * Tests for the ECC Agent IR parser (scripts/lib/agent-ir.js).
 *
 * Verifies the canonical-agent parse path: every Claude-format agent under
 * agents/ must parse into a valid ecc.agent-ir.v1 object, deterministically,
 * with lossless frontmatter retention.
 */

const assert = require("assert")
const fs = require("fs")
const path = require("path")

const { parseAgentFile, parseAllAgents, IR_SCHEMA_CONST } = require("../../scripts/lib/agent-ir")

const REPO_ROOT = path.join(__dirname, "..", "..")
const AGENTS_DIR = path.join(REPO_ROOT, "agents")

/**
 * Reads one top-level frontmatter field straight from `agents/<id>.md`, so
 * the parser can be checked against the source text instead of a hard-coded
 * count.
 *
 * @return the field's value, or `undefined` when the agent does not set it.
 */
function sourceField(id, key) {
  const source = fs.readFileSync(path.join(AGENTS_DIR, `${id}.md`), "utf8")
  const frontmatter = source.match(/^---\r?\n([\s\S]*?)\r?\n---/)[1]
  const line = frontmatter.match(new RegExp(`^${key}:\\s*(.+?)\\s*$`, "m"))
  return line ? line[1] : undefined
}

function runTest(name, fn) {
  try {
    fn()
    console.log(`  ✓ ${name}`)
    return true
  } catch (error) {
    console.log(`  ✗ ${name}`)
    console.error(`    ${error.message}`)
    return false
  }
}

function main() {
  let passed = 0
  let failed = 0

  const tests = [
    ["parses all AGENT_COUNT agents", () => {
      const agents = parseAllAgents()
      assert.strictEqual(agents.length, AGENT_COUNT, "expected AGENT_COUNT agents")
      for (const ir of agents) {
        assert.strictEqual(ir.schema, IR_SCHEMA_CONST, `${ir.id}: wrong schema const`)
        assert.ok(/^[a-z0-9-]+$/.test(ir.id), `${ir.id}: id must be kebab-case`)
        assert.ok(ir.name.length > 0, `${ir.id}: empty name`)
        assert.ok(ir.description.length > 0, `${ir.id}: empty description`)
        assert.ok(Array.isArray(ir.tools) && ir.tools.length > 0, `${ir.id}: empty tools`)
        assert.ok(ir.body.length > 0, `${ir.id}: empty body`)
      }
    }],

    ["is deterministic (stable key order + sorted ids)", () => {
      const a = JSON.stringify(parseAllAgents())
      const b = JSON.stringify(parseAllAgents())
      assert.strictEqual(a, b, "parseAllAgents must be deterministic")
    }],

    ["retains every agent's model tier from its source frontmatter", () => {
      const agents = parseAllAgents()
      for (const ir of agents) {
        assert.ok(ir.model, `${ir.id}: missing model tier`)
        assert.strictEqual(ir.model, sourceField(ir.id, "model"), `${ir.id}: model tier changed`)
      }
    }],

    ["retains source-only color metadata", () => {
      const agents = parseAllAgents()
      const withColor = agents.filter(ir => ir.color)
      const sourceWithColor = agents.filter(ir => sourceField(ir.id, "color"))
      assert.strictEqual(withColor.length, sourceWithColor.length, "color count must match the source agents")
      for (const ir of withColor) {
        assert.strictEqual(ir.color, sourceField(ir.id, "color"), `${ir.id}: bad color`)
      }

      const colorPath = path.join(__dirname, "..", "fixtures", "agent-with-color.md")
      fs.mkdirSync(path.dirname(colorPath), { recursive: true })
      fs.writeFileSync(colorPath, "---\nname: tinted\ndescription: x\ntools: Read\nmodel: haiku\ncolor: teal\n---\n\nbody\n")
      try {
        assert.strictEqual(parseAgentFile(colorPath).color, "teal", "color must survive the parse")
      } finally {
        fs.rmSync(colorPath, { force: true })
      }
    }],

    ["parses a known agent losslessly", () => {
      const ir = parseAgentFile(path.join(AGENTS_DIR, "code-explorer.md"))
      assert.strictEqual(ir.id, "code-explorer")
      assert.strictEqual(ir.name, "code-explorer")
      assert.strictEqual(ir.model, "sonnet")
      assert.deepStrictEqual(ir.tools, ["Read", "Grep", "Glob"])
      assert.ok(ir.frontmatter, "raw frontmatter must be retained")
      assert.strictEqual(ir.frontmatter.name, "code-explorer", "frontmatter.name lossless")
      assert.ok(ir.body.includes("You deeply analyze codebases"), "body preserved")
    }],

    ["throws on a missing frontmatter block", () => {
      const badPath = path.join(__dirname, "..", "fixtures", "agent-no-frontmatter.md")
      fs.mkdirSync(path.dirname(badPath), { recursive: true })
      fs.writeFileSync(badPath, "# no frontmatter here\n")
      try {
        assert.throws(() => parseAgentFile(badPath), /missing frontmatter/)
      } finally {
        fs.rmSync(badPath, { force: true })
      }
    }],

    ["throws on an invalid model tier instead of silently dropping it", () => {
      const badPath = path.join(__dirname, "..", "fixtures", "agent-invalid-model.md")
      fs.mkdirSync(path.dirname(badPath), { recursive: true })
      fs.writeFileSync(badPath, "---\nname: x\ndescription: x\ntools: Read\nmodel: sonnet4\n---\n\nbody\n")
      try {
        assert.throws(() => parseAgentFile(badPath), /invalid model tier 'sonnet4'/)
      } finally {
        fs.rmSync(badPath, { force: true })
      }
    }],

    ["throws when the agents directory is absent", () => {
      const missingDir = path.join(__dirname, "..", "fixtures", "agents-does-not-exist")
      assert.throws(() => parseAllAgents(missingDir), /agents directory not found/)
    }],
  ]

  for (const [name, fn] of tests) {
    if (runTest(name, fn)) {
      passed += 1
    } else {
      failed += 1
    }
  }

  console.log(`\nPassed: ${passed}`)
  console.log(`Failed: ${failed}`)
  process.exit(failed > 0 ? 1 : 0)
}

main()
