---
description: Check whether the current PR branch conflicts with main; if it does, merge the latest main and resolve the conflicts. Then bring the code the PR changed up to the latest comment, structure, and UI copy conventions, and push.
argument-hint: "[base branch] (default: main)"
---

# PR Sync Command

Brings the PR on the current branch up to date: conflicts with the base branch resolved, the code it changed rewritten to the current `writing-code-comments` and `organizing-code` skills, and the interface text it added written in the product's formal, non-colloquial voice.

**Input**: `$ARGUMENTS` — optional base branch. Empty means `main`.

## 1. Check the Starting Point

```bash
git branch --show-current
git status --short
git fetch origin <base>
```

| Check | Action if it fails |
|---|---|
| The current branch is not `<base>` | Stop: "Switch to the PR branch first." |
| The working tree is clean | Stop and list the uncommitted files. Do not stash them. |
| `git log origin/<base>..HEAD` is not empty | Stop: "This branch has no commits beyond `<base>`." |

## 2. Check for Conflicts

```bash
git merge-tree --write-tree --name-only HEAD origin/<base>
```

This merges in memory and leaves the working tree alone. Exit 0 means no conflict: say so and go to step 4. Exit 1 means conflicts: the lines after the tree id, up to the first blank line, are the conflicted files. Any other exit code is an error: show it and stop.

## 3. Merge the Base Branch and Resolve the Conflicts

Merge, do not rebase: the PR branch is already pushed, and a rebase would need a force push.

```bash
git merge origin/<base>
```

For each conflicted file:

1. Read why each side changed it: `git log --oneline origin/<base> -5 -- <file>` and the PR's own commits for that file.
2. Keep both intents. When the two sides truly cannot both hold, stop and show the two versions side by side with a recommendation; do not pick one silently.
3. Do not merge lockfiles or generated files by hand. Take the base branch's copy, then regenerate them with the project's tool (`uv lock`, `pnpm install`, the codegen script).
4. If the merge leaves database migrations with two heads, create the merge migration with the project's migration script. Do not edit revision files by hand.

Then confirm no conflict markers remain (`git diff --check`), run the project's tests and build, fix what the merge broke, and finish the merge with `git commit --no-edit`.

## 4. Bring the PR's Code Up to the Latest Conventions

The scope is only what this PR changed, measured from the merge base so the base branch's own changes are left out:

```bash
git diff --name-status origin/<base>...HEAD
git diff -U0 origin/<base>...HEAD
```

Skip lockfiles, generated files, vendored code, and migration revision files. When the repo's `CLAUDE.md` or `AGENTS.md` sets its own comment or layout rule, that rule wins over the skill.

### Comments

Load the `writing-code-comments` skill and follow it for every comment and doc comment inside the PR's changed hunks: rewrite it from the code, then check it against every rule in the skill. The skill does not add or delete comments; neither does this step.

### Structure

Load the `organizing-code` skill and check the PR's files against its rules: business then layer then use case, what a file name says, one name per concept, the size and split thresholds, the call direction, and multi-word file names.

- A file the PR added or renamed that breaks a rule: fix it. Move or rename with `git mv` and update every import.
- A file that already existed and that the PR only edited: fix it only when the PR's own change broke the rule, such as pushing the file past the size threshold. Otherwise leave it and list it in the report.

### UI copy

Check every string a user can see that the PR added or changed inside its hunks: button labels, titles, descriptions, status text, empty states, toasts, and error messages, including backend errors the interface shows. Skip comments, logs, test fixtures, prompts sent to models, and pages the repo exempts (marketing pages, usually).

- When the repo has a UI copy guide (for example `docs/ui-copy.md`) or a lint rule for it (for example ESLint `ui-copy/no-colloquial`), follow the guide and run the rule.
- Otherwise apply the baseline: written and concise; no chatty second person (你 / 你们 / 替你 / 等你; use 您 only when addressing the user cannot be avoided); no 办、弄、搞; no filler endings (啦、哦、呀、嘛、就行、就好); standard status words (处理中、已完成、待确认、失败); one name per concept; an error says what happened and what to do next.
- Rewrite only the strings the PR added or changed, and update the tests that assert them. Colloquial strings elsewhere in a touched file stay as they are and go in the report.

Run the project's tests and build again, then commit the changes with the repo's commit message convention. If nothing needed changing, make no commit.

## 5. Push and Report

```bash
git push
```

Never force push. If the push is rejected because the remote branch moved, stop and report it.

Report in this order:

1. Conflicts: none, or the files that conflicted and how each was resolved.
2. Comments: how many were rewritten, in which files.
3. Structure: what was moved or renamed, and the rule violations listed but left alone.
4. UI copy: how many strings were rewritten, in which files, the copy lint result, and the colloquial strings listed but left alone.
5. Tests and build: the commands run and their result.
6. The commits pushed.
