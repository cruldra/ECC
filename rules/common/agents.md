# Agent Orchestration

## Available Agents

ECC agents come either from the `ecc@ecc` plugin (plugin-scoped names, `ecc:<name>`) or from a manual install into `~/.claude/agents/` (bare names, `<name>`). Use the name that matches the install you have; the manual installer strips the `ecc:` prefix from copied files.
They are invoked through the Agent tool with that `subagent_type`:

```text
Agent(subagent_type: "ecc:code-reviewer", prompt: "...")
```

| Agent | Purpose | When to Use |
|-------|---------|-------------|
| ecc:code-architect | Feature architecture from existing patterns | Before building a feature |
| ecc:code-explorer | Trace how existing code works | Understanding a feature or module |
| ecc:tdd-guide | Test-driven development | New features, bug fixes |
| ecc:code-reviewer | Code review | After writing code |
| ecc:security-reviewer | Security analysis | Before commits |
| ecc:python-reviewer / ecc:fastapi-reviewer / ecc:typescript-reviewer / ecc:react-reviewer / ecc:go-reviewer / ecc:rust-reviewer / ecc:csharp-reviewer | Language-specific review | Code in that language |
| ecc:database-reviewer | SQL, schema and migration review | Database changes |
| ecc:a11y-architect | Accessibility | UI work |
| ecc:commit-reviewer | Commit message review | Before committing |
| ecc:pr-test-analyzer | Test coverage of a PR | Reviewing a PR |
| ecc:silent-failure-hunter | Swallowed errors, bad fallbacks, lost error propagation | Reviewing a PR |

The full roster is the `agents/` directory.

## Immediate Agent Usage

No user prompt needed:
1. Code just written/modified - Use **ecc:code-reviewer** agent
2. Bug fix or new feature - Use **ecc:tdd-guide** agent
3. Architectural decision for a feature - Use **ecc:code-architect** agent

## Parallel Task Execution

ALWAYS use parallel Task execution for independent operations:

```markdown
# GOOD: Parallel execution
Launch 3 agents in parallel:
1. Agent 1: Security analysis of auth module
2. Agent 2: Performance review of cache system
3. Agent 3: Type checking of utilities

# BAD: Sequential when unnecessary
First agent 1, then agent 2, then agent 3
```

## Delegation Completion Contract

Applies to every agent at every depth (parent, child, grandchild):

1. **Your final message IS the deliverable.** Never end your turn with "waiting for background agents" — a spawned task is not a completed task. Ending your turn while children are running orphans their results (completed children cannot notify a parent whose turn has ended).
2. **If you delegate, you own collection.** Wait for results, integrate them, then return. Fire-and-forget delegation is forbidden.
3. **Decompose only when the work cannot fit in one context.** Do not re-delegate a task already sized for a single agent — depth is an outcome, not a plan.

> Rationale: observed failure mode — research agents followed "Parallel Task Execution" above, spawned children, and returned "waiting" as their final answer. All children completed successfully but their results were orphaned. The parallel rule without a completion contract produces zombie tasks.

## Multi-Perspective Analysis

For complex problems, use split role sub-agents:
- Factual reviewer
- Senior engineer
- Security expert
- Consistency reviewer
- Redundancy checker
