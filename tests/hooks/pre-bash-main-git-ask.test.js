'use strict';

// The machine running the suite may have the prompt switched off in its own settings.
delete process.env.ECC_MAIN_GIT_ASK;
delete process.env.CLAUDE_PLUGIN_OPTION_MAIN_GIT_ASK;

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const hook = require('../../scripts/hooks/pre-bash-main-git-ask');
const dispatcher = path.join(__dirname, '..', '..', 'scripts', 'hooks', 'pre-bash-dispatcher.js');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err) {
    console.log(`  ✗ ${name}`);
    console.log(`    Error: ${err.message}`);
    failed++;
  }
}

function initRepo(branch) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'main-git-ask-'));
  const init = spawnSync('git', ['init', '-b', branch], { cwd: dir, encoding: 'utf8' });
  if (init.status !== 0) {
    spawnSync('git', ['init'], { cwd: dir, encoding: 'utf8' });
    spawnSync('git', ['checkout', '-b', branch], { cwd: dir, encoding: 'utf8' });
  }
  spawnSync('git', ['config', 'user.email', 't@t.t'], { cwd: dir });
  spawnSync('git', ['config', 'user.name', 't'], { cwd: dir });
  return dir;
}

function decision(result) {
  if (!result.stdout) return '';
  return JSON.parse(result.stdout).hookSpecificOutput.permissionDecision;
}

function runDispatcher(input, env = {}) {
  return spawnSync(process.execPath, [dispatcher], {
    input: JSON.stringify(input),
    encoding: 'utf8',
    env: { ...process.env, ECC_HOOK_PROFILE: 'standard', ...env },
    timeout: 10000,
  });
}

console.log('\n=== pre-bash-main-git-ask ===\n');

test('detects git commit', () => {
  assert.strictEqual(hook.isGitCommit('git commit -m "x"'), true);
  assert.strictEqual(hook.isGitCommit('cd foo && git commit'), true);
  assert.strictEqual(hook.isGitCommit('git status'), false);
});

test('ignores git words inside quoted arguments', () => {
  assert.strictEqual(hook.isGitCommit('grep -rn "git add|git commit" vendor/'), false);
  assert.strictEqual(hook.isGitCommit('echo "run git commit later"'), false);
  assert.strictEqual(hook.isGitCommit('rg "git commit" --files-with-matches'), false);
  assert.strictEqual(hook.isBranchCreate('grep -rn "git checkout -b" docs/'), false);
});

test('still detects commits behind wrappers and substitutions', () => {
  assert.strictEqual(hook.isGitCommit('sudo git commit -m x'), true);
  assert.strictEqual(hook.isGitCommit('bash -c "git commit -m x"'), true);
  assert.strictEqual(hook.isGitCommit('git -c user.name=x commit -m y'), true);
  assert.strictEqual(hook.isGitCommit('git push origin commit'), false);
});

test('detects branch create', () => {
  assert.strictEqual(hook.isBranchCreate('git checkout -b feat'), true);
  assert.strictEqual(hook.isBranchCreate('git switch -c feat'), true);
  assert.strictEqual(hook.isBranchCreate('git branch feat'), true);
  assert.strictEqual(hook.isBranchCreate('git worktree add ../wt feat'), true);
  assert.strictEqual(hook.isBranchCreate('git checkout main'), false);
  assert.strictEqual(hook.isBranchCreate('git branch -d feat'), false);
  assert.strictEqual(hook.isBranchCreate('git branch -m old new'), false);
  assert.strictEqual(hook.isBranchCreate('git branch --merged main'), false);
  assert.strictEqual(hook.isBranchCreate('git branch'), false);
  assert.strictEqual(hook.isBranchCreate('git worktree list'), false);
});

test('asks before commit on main', () => {
  const cwd = initRepo('main');
  const result = hook.run({ tool_input: { command: 'git commit -m "x"' }, cwd });
  assert.strictEqual(JSON.parse(result.stdout).hookSpecificOutput.permissionDecision, 'ask');
  assert.ok(result.stdout.includes(hook.COMMIT_REASON));
});

test('allows commit on other branches', () => {
  const cwd = initRepo('feat');
  const result = hook.run({ tool_input: { command: 'git commit -m "x"' }, cwd });
  assert.ok(!result.stdout);
  assert.strictEqual(result.exitCode, 0);
});

test('asks before creating a branch in the primary worktree', () => {
  const cwd = initRepo('main');
  const result = hook.run({ tool_input: { command: 'git checkout -b feat' }, cwd });
  assert.strictEqual(JSON.parse(result.stdout).hookSpecificOutput.permissionDecision, 'ask');
  assert.ok(result.stdout.includes(hook.BRANCH_REASON));
});

test('allows branch create inside a linked worktree', () => {
  const root = initRepo('main');
  fs.writeFileSync(path.join(root, 'README'), 'x');
  spawnSync('git', ['add', 'README'], { cwd: root });
  spawnSync('git', ['commit', '-m', 'init'], { cwd: root });
  const wt = path.join(os.tmpdir(), `main-git-ask-wt-${process.pid}`);
  spawnSync('git', ['worktree', 'add', '-b', 'feat', wt], { cwd: root, encoding: 'utf8' });
  const result = hook.run({ tool_input: { command: 'git checkout -b other' }, cwd: wt });
  assert.ok(!result.stdout, `linked worktree should pass, got: ${result.stdout}`);
});

test('read-only search on main is not treated as a commit', () => {
  const cwd = initRepo('main');
  const result = hook.run({
    tool_input: { command: 'grep -rn "ensure_rewind_git|REWIND_GIT_AUTHOR|git add|git commit" vendor/' },
    cwd,
  });
  assert.ok(!result.stdout, `read-only grep should pass, got: ${result.stdout}`);
});

test('dispatcher surfaces ask for main commit', () => {
  const cwd = initRepo('main');
  const result = runDispatcher({ tool_input: { command: 'git commit -m "x"' }, cwd });
  assert.strictEqual(result.status, 0);
  assert.strictEqual(decision(result), 'ask');
});

test('plugin configure option CLAUDE_PLUGIN_OPTION_MAIN_GIT_ASK=false skips ask', () => {
  const cwd = initRepo('main');
  const prev = process.env.CLAUDE_PLUGIN_OPTION_MAIN_GIT_ASK;
  delete process.env.ECC_MAIN_GIT_ASK;
  process.env.CLAUDE_PLUGIN_OPTION_MAIN_GIT_ASK = 'false';
  try {
    const result = hook.run({ tool_input: { command: 'git commit -m "x"' }, cwd });
    assert.ok(!result.stdout);
    assert.strictEqual(result.exitCode, 0);
  } finally {
    if (prev === undefined) delete process.env.CLAUDE_PLUGIN_OPTION_MAIN_GIT_ASK;
    else process.env.CLAUDE_PLUGIN_OPTION_MAIN_GIT_ASK = prev;
  }
});

test('ECC_MAIN_GIT_ASK=off skips ask on main commit', () => {
  const cwd = initRepo('main');
  const prev = process.env.ECC_MAIN_GIT_ASK;
  process.env.ECC_MAIN_GIT_ASK = 'off';
  try {
    const result = hook.run({ tool_input: { command: 'git commit -m "x"' }, cwd });
    assert.ok(!result.stdout);
    assert.strictEqual(result.exitCode, 0);
  } finally {
    if (prev === undefined) delete process.env.ECC_MAIN_GIT_ASK;
    else process.env.ECC_MAIN_GIT_ASK = prev;
  }
});

test('dispatcher skip when hook disabled', () => {
  const cwd = initRepo('main');
  const result = runDispatcher(
    { tool_input: { command: 'git commit -m "x"' }, cwd },
    { ECC_DISABLED_HOOKS: 'pre:bash:main-git-ask' }
  );
  assert.strictEqual(result.status, 0);
  assert.strictEqual(result.stdout, '');
});

test('ignores read-only git branch with redirections and chained commands (regression)', () => {
  const screenshotCmd = "git fetch origin main -q && git log --oneline -1 origin/main && git branch -r --contains d80a85abd24a2baaff7cce4fbec27d35d5a8b04d 2>/dev/null | head; git log origin/main --oneline --grep='#576\\|#561\\|chat-video' | head -5; echo ---; jks --help 2>&1 | head -40";
  assert.strictEqual(hook.isBranchCreate(screenshotCmd), false);
  assert.strictEqual(hook.isGitCommit(screenshotCmd), false);
  assert.strictEqual(hook.isBranchCreate('git branch 2>&1'), false);
  assert.strictEqual(hook.isBranchCreate('git branch -a 2>/dev/null'), false);
  assert.strictEqual(hook.isBranchCreate('git branch -r 2>/dev/null'), false);
  assert.strictEqual(hook.isBranchCreate('git branch -vv > /tmp/branches.txt'), false);
  assert.strictEqual(hook.isBranchCreate('git branch &>/dev/null'), false);

  const cwd = initRepo('main');
  const result = hook.run({ tool_input: { command: screenshotCmd }, cwd });
  assert.ok(!result.stdout, `read-only git branch chain should pass, got: ${result.stdout}`);
});

test('handles git branch list, combined, and permuted non-create flags', () => {
  assert.strictEqual(hook.isBranchCreate('git branch -a'), false);
  assert.strictEqual(hook.isBranchCreate('git branch -r'), false);
  assert.strictEqual(hook.isBranchCreate('git branch --contains HEAD pattern'), false);
  assert.strictEqual(hook.isBranchCreate('git branch --no-contains HEAD pattern'), false);
  assert.strictEqual(hook.isBranchCreate("git branch --merged main 'feat/*'"), false);
  assert.strictEqual(hook.isBranchCreate('git branch --points-at HEAD'), false);
  assert.strictEqual(hook.isBranchCreate('git branch --contains -r'), false);
  assert.strictEqual(hook.isBranchCreate('git branch -dr origin/feat'), false);
  assert.strictEqual(hook.isBranchCreate('git branch -df feat'), false);
  assert.strictEqual(hook.isBranchCreate("git branch -al 'main*'"), false);
  assert.strictEqual(hook.isBranchCreate("git branch -rl 'origin/*'"), false);
  assert.strictEqual(hook.isBranchCreate('git branch feat -d'), false);
  assert.strictEqual(hook.isBranchCreate('git branch feat -D'), false);
  assert.strictEqual(hook.isBranchCreate('git branch main --unset-upstream'), false);
  assert.strictEqual(hook.isBranchCreate('git branch main -u origin/main'), false);
  assert.strictEqual(hook.isBranchCreate('git branch -uorigin/main'), false);
  assert.strictEqual(hook.isBranchCreate("git branch --format '%(refname:short)'"), false);
  assert.strictEqual(hook.isBranchCreate('git branch --sort -committerdate'), false);
  assert.strictEqual(hook.isBranchCreate('git branch -h'), false);
  assert.strictEqual(hook.isBranchCreate('git branch --help'), false);

  // Still catches real branch creation
  assert.strictEqual(hook.isBranchCreate('git branch -f feat main'), true);
  assert.strictEqual(hook.isBranchCreate('git branch -t feat origin/feat'), true);
  assert.strictEqual(hook.isBranchCreate('git branch -- feat'), true);
});

test('ignores help and dry-run flags across git commit, checkout, switch, and worktree', () => {
  assert.strictEqual(hook.isGitCommit('git commit --help'), false);
  assert.strictEqual(hook.isGitCommit('git commit -h'), false);
  assert.strictEqual(hook.isGitCommit('git commit --dry-run'), false);
  assert.strictEqual(hook.isGitCommit('git commit --dry-run -m "preview"'), false);
  assert.strictEqual(hook.isGitCommit('git commit -m "--dry-run"'), true);
  assert.strictEqual(hook.isGitCommit('git commit -m "--help"'), true);
  assert.strictEqual(hook.isGitCommit('git commit -mhello'), true);
  assert.strictEqual(hook.isGitCommit('git commit --amend --no-edit'), true);

  assert.strictEqual(hook.isBranchCreate('git checkout -- -b'), false);
  assert.strictEqual(hook.isBranchCreate('git checkout -b --help'), false);
  assert.strictEqual(hook.isBranchCreate('git checkout -qb feat'), true);
  assert.strictEqual(hook.isBranchCreate('git checkout -bhotfix'), true);

  assert.strictEqual(hook.isBranchCreate('git switch -- -c'), false);
  assert.strictEqual(hook.isBranchCreate('git switch -c --help'), false);
  assert.strictEqual(hook.isBranchCreate('git switch --force-create feat'), true);
  assert.strictEqual(hook.isBranchCreate('git switch --create=feat'), true);
  assert.strictEqual(hook.isBranchCreate('git switch -chotfix'), true);

  assert.strictEqual(hook.isBranchCreate('git worktree add --help'), false);
  assert.strictEqual(hook.isBranchCreate('git worktree list 2>/dev/null'), false);
});

test('ignores git commands written inside heredoc bodies', () => {
  assert.strictEqual(
    hook.isGitCommit("cat <<'EOF' > doc.md\ngit commit -m \"example\"\nEOF"),
    false
  );
  assert.strictEqual(
    hook.isBranchCreate("gh pr create --title x --body \"$(cat <<'EOF'\n## Steps\ngit checkout -b feat\nEOF\n)\""),
    false
  );
});

test('resolves cd and git -C target directory before checking branch or worktree', () => {
  const root = initRepo('main');
  fs.writeFileSync(path.join(root, 'README'), 'x');
  spawnSync('git', ['add', 'README'], { cwd: root });
  spawnSync('git', ['commit', '-m', 'init'], { cwd: root });
  const wt = path.join(os.tmpdir(), `main-git-ask-wt-cd-${process.pid}`);
  spawnSync('git', ['worktree', 'add', '-b', 'feat', wt], { cwd: root, encoding: 'utf8' });

  // Committing or branching in linked worktree while session cwd is primary main repo
  const dashCCommit = hook.run({ tool_input: { command: `git -C "${wt}" commit -m "x"` }, cwd: root });
  assert.ok(!dashCCommit.stdout, `git -C worktree commit should pass, got: ${dashCCommit.stdout}`);

  const cdCommit = hook.run({ tool_input: { command: `cd "${wt}" && git commit -m "x"` }, cwd: root });
  assert.ok(!cdCommit.stdout, `cd worktree && git commit should pass, got: ${cdCommit.stdout}`);

  const dashCBranch = hook.run({ tool_input: { command: `git -C "${wt}" checkout -b sub` }, cwd: root });
  assert.ok(!dashCBranch.stdout, `git -C worktree branch create should pass, got: ${dashCBranch.stdout}`);

  // Subshell cd does not hide a commit in primary main repo
  const subshellCd = hook.run({ tool_input: { command: `(cd "${wt}" && git status) && git commit -m "x"` }, cwd: root });
  assert.strictEqual(decision(subshellCd), 'ask');

  // Session cwd outside git repo, targeting main repo with -C still asks
  const fromTmp = hook.run({ tool_input: { command: `git -C "${root}" commit -m "x"` }, cwd: os.tmpdir() });
  assert.strictEqual(decision(fromTmp), 'ask');

  fs.rmSync(wt, { recursive: true, force: true });
  fs.rmSync(root, { recursive: true, force: true });
});

console.log(`\nPassed: ${passed}`);
console.log(`Failed: ${failed}`);
process.exit(failed ? 1 : 0);
