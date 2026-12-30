#!/usr/bin/env node
'use strict';

/**
 * Runs every OpenIDEA tool against a real server and real language servers.
 *
 * Skipped unless the pinned server is installed already (a session with the ECC plugin installs it) or `ECC_OPENIDEA_INTEGRATION=1` allows downloading it.
 */

const assert = require('assert');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { suite, withFiles } = require('../lib/openidea/harness');
const { SERVER_VERSION, openideaHome } = require('../../scripts/lib/openidea/server-home');
const { TOOLS } = require('../../scripts/lib/openidea/tools');
const { Workspace } = require('../../scripts/lib/openidea/workspace');

const home = openideaHome();
if (!fs.existsSync(path.join(home, 'server', SERVER_VERSION)) && process.env.ECC_OPENIDEA_INTEGRATION !== '1') {
  console.log('\n=== OpenIDEA with a real server ===\n\n  - skipped: the server is not installed; set ECC_OPENIDEA_INTEGRATION=1 to download it\n\nResults: Passed: 0, Failed: 0');
  process.exit(0);
}

const { test, run } = suite('OpenIDEA with a real server');

const FILES = {
  'pyproject.toml': '[project]\nname = "app"\n',
  'app/__init__.py': '',
  'app/core.py':
    'import functools\n\nLIMIT = 3\n\n\n@functools.cache\ndef cached(x: int) -> int:\n    return helper(x) + LIMIT\n\n\ndef helper(x: int) -> int:\n    return x * 2\n\n\nclass Base:\n    def run(self, n: int) -> int:\n        return cached(n)\n\n\nclass Child(Base):\n    def run(self, n: int) -> int:\n        return super().run(n)\n',
  'app/use.py': 'from app import core\nfrom app.core import Child, helper\n\nNAME = "app.core.helper"\n\n\ndef use(v: int) -> int:\n    return helper(v) + core.helper(v) + Child().run(1)\n',
  'main.py': 'def total(items):\n    result = 0\n    for item in items:\n        result += item\n    return result\n\n\nif __name__ == "__main__":\n    print("sum", total([1, 2, 3]))\n',
  'web/package.json': '{"name":"web"}\n',
  'web/tsconfig.json': '{"compilerOptions":{"strict":true,"module":"esnext","moduleResolution":"bundler","target":"es2022"},"include":["src"]}\n',
  'web/src/a.ts':
    '/** The limit. */\nexport const LIMIT = 3;\n\n/** Area. */\nexport function area(w: number, h: number): number {\n  return w * h * LIMIT;\n}\n\nexport interface Shape {\n  size(): number;\n}\n\nexport class Box implements Shape {\n  size(): number {\n    return area(1, 2);\n  }\n}\n',
  'web/src/b.ts': "import { area, Box } from './a';\n\nexport const total = area(1, 2) + new Box().size();\n",
  'web/src/c.ts': 'export const other = 1;\n'
};

/** Opens a fresh copy of the project and passes a function that calls a tool by name. */
const inProject = use =>
  withFiles(FILES, async (root, read) => {
    const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: root, encoding: 'utf8' });
    git('init', '-q');
    git('add', '-A');
    git('commit', '-qm', 'init');
    const workspace = new Workspace(root, home);
    try {
      await use((name, args) => TOOLS.find(tool => tool.name === name).run(workspace, args), read, { root, git, workspace });
    } finally {
      await workspace.close();
      if (workspace.projectHome) fs.rmSync(workspace.projectHome, { recursive: true, force: true });
    }
  });

test('reads code by symbol without starting a language server', () =>
  inProject(async (call, _read, { workspace }) => {
    assert.match(await call('get_symbols_overview', { relative_path: 'app/core.py' }), /class Child \(20-22\)\n {4}method Child\/run/);
    const area = await call('find_symbol', { name_path_pattern: 'area', include_body: true });
    assert.ok(area.includes('/** Area. */\nexport function area(w: number'), area);
    assert.match(await call('find_symbol', { name_path_pattern: 'help', substring_matching: true }), /function helper \(11-12\)/);
    assert.deepStrictEqual(
      (await workspace.client.invoke('lsp_servers')).filter(({ status }) => status === 'ready'),
      []
    );
  }));

test('leaves only the tools it calls switched on in the server', () =>
  inProject(async (_call, _read, { workspace }) => {
    await workspace.start();
    const { result } = await workspace.mcp.post({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} });
    assert.deepStrictEqual(result.tools.map(({ name }) => name).sort(), ['check_files', 'find_implementations', 'find_references', 'get_call_hierarchy', 'get_symbol_info', 'get_type_hierarchy']);
  }));

test('finds references, declarations, implementations, types and calls', () =>
  inProject(async call => {
    const references = await call('find_referencing_symbols', { name_path: 'helper', relative_path: 'app/core.py' });
    assert.match(references, /app\/use\.py\n {2}top level\n {4}2: from app\.core import Child, helper\n {2}function use/);
    assert.match(references, /app\/use\.py:4: NAME = "app\.core\.helper"/);
    assert.match(await call('find_referencing_symbols', { name_path: 'area', relative_path: 'web/src/a.ts' }), /^3 references to area in 2 files/);
    assert.match(await call('find_declaration', { relative_path: 'app/use.py', regex: 'return (helper)', include_body: true }), /app\/core\.py\n {2}function helper \(11-12\)\ndef helper/);
    assert.match(await call('find_implementations', { name_path: 'Base/run', relative_path: 'app/core.py' }), /method Child\/run/);
    assert.match(await call('find_implementations', { name_path: 'Shape', relative_path: 'web/src/a.ts' }), /class Box/);
    assert.match(await call('type_hierarchy', { name_path: 'Child', relative_path: 'app/core.py' }), /supertypes of Child\n {2}Base — app\/core\.py:15\nsubtypes of Child\n {2}none/);
    assert.match(await call('type_hierarchy', { name_path: 'Shape', relative_path: 'web/src/a.ts', hierarchy_type: 'sub' }), /Box — web\/src\/a\.ts:13/);
    assert.match(await call('call_hierarchy', { name_path: 'helper', relative_path: 'app/core.py' }), /function cached[\s\S]*function use/);
  }));

test('renames in every file, strings on request', () =>
  inProject(async (call, read) => {
    await call('rename', { relative_path: 'app/core.py', name_path: 'helper', new_name: 'assist', rename_in_comments: true });
    assert.ok(read('app/core.py').includes('return assist(x) + LIMIT'));
    assert.strictEqual(read('app/use.py'), FILES['app/use.py'].replace(/helper/g, 'assist'));
    await call('rename', { relative_path: 'web/src/a.ts', name_path: 'area', new_name: 'surface' });
    assert.strictEqual(read('web/src/b.ts'), FILES['web/src/b.ts'].replace(/area/g, 'surface'));
  }));

test('moves symbols, files and folders', () =>
  inProject(async (call, read) => {
    await call('move', { relative_path: 'app/core.py', name_path: 'helper', target_relative_path: 'app/util.py' });
    assert.strictEqual(read('app/util.py'), 'def helper(x: int) -> int:\n    return x * 2\n');
    assert.ok(read('app/use.py').includes('from app.util import helper') && read('app/use.py').includes('util.helper(v)'));
    await call('move', { relative_path: 'web/src/a.ts', name_path: 'area', target_relative_path: 'web/src/c.ts' });
    assert.strictEqual(
      read('web/src/c.ts'),
      "import { LIMIT } from './a';\n\nexport const other = 1;\n\n/** Area. */\nexport function area(w: number, h: number): number {\n  return w * h * LIMIT;\n}\n"
    );
    assert.ok(read('web/src/b.ts').includes("import { area } from './c';"));
    await call('rename', { relative_path: 'app/core.py', new_name: 'base.py' });
    assert.ok(read('app/use.py').includes('from app.base import Child'));
    await call('move', { relative_path: 'web/src/a.ts', target_relative_path: 'web/src/lib' });
    assert.ok(read('web/src/b.ts').includes("from './lib/a'"));
  }));

test('deletes only what is unused, and cleans up after it', () =>
  inProject(async (call, read, { root }) => {
    await assert.rejects(call('safe_delete', { relative_path: 'app/core.py', name_path: 'helper' }), /helper is still used, nothing was deleted:\n {2}app\/core\.py:8 in cached/);
    await assert.rejects(call('safe_delete', { relative_path: 'app/core.py' }), /app\/core\.py is still used/);
    await call('safe_delete', { relative_path: 'app/use.py', name_path: 'use' });
    assert.strictEqual(read('app/use.py'), 'NAME = "app.core.helper"\n');
    await call('safe_delete', { relative_path: 'app/core.py', name_path: 'Base', propagate: true });
    assert.ok(!/class|cached|helper|LIMIT|functools/.test(read('app/core.py')), read('app/core.py'));
    await call('safe_delete', { relative_path: 'web/src/b.ts', name_path: 'total' });
    assert.strictEqual(read('web/src/b.ts').trim(), '');
    assert.ok(fs.existsSync(path.join(root, 'web/src/a.ts')));
  }));

test('inlines in every file', () =>
  inProject(async (call, read) => {
    await call('inline_symbol', { relative_path: 'app/core.py', name_path: 'helper' });
    assert.ok(read('app/use.py').includes('return (v * 2) + (v * 2) + Child().run(1)'), read('app/use.py'));
    await call('inline_symbol', { relative_path: 'web/src/a.ts', name_path: 'area' });
    assert.ok(read('web/src/b.ts').includes('(1 * 2 * LIMIT) + new Box()') && read('web/src/b.ts').includes("import { LIMIT } from './a';"), read('web/src/b.ts'));
  }));

test('reports the problems of what is on disk now', () =>
  inProject(async (call, _read, { root }) => {
    assert.match(await call('run_inspections', { relative_path: 'app/use.py' }), /No problems/);
    fs.writeFileSync(path.join(root, 'app/use.py'), 'def broken() -> int:\n    return missing\n');
    fs.writeFileSync(path.join(root, 'web/src/c.ts'), 'export const other: string = 1;\n');
    await new Promise(resolve => setTimeout(resolve, 500));
    assert.match(await call('run_inspections', { relative_path: 'app/use.py' }), /broken\n {4}2: error basedpyright reportUndefinedVariable/);
    assert.match(await call('run_inspections', { relative_path: 'web/src/c.ts', inspection_names: ['2322'] }), /not assignable/);
    assert.match(await call('list_inspections', { group_path_contains: 'basedpyright' }), /reportUndefinedVariable/);
  }));

test('debugs a program: breakpoint, values, steps, output', () =>
  inProject(async call => {
    const stopped = await call('debug', { action: 'start', relative_path: 'main.py', breakpoints: [{ relative_path: 'main.py', line: 4, condition: 'item == 2' }] });
    assert.match(stopped, /Stopped \(breakpoint\) in total at main\.py:4[\s\S]*result = 1 \(int\)/);
    assert.match(await call('debug', { action: 'evaluate', expression: 'result + item * 10' }), /^21 \(int\)/);
    assert.match(await call('debug', { action: 'step_over' }), /main\.py:3/);
    assert.match(await call('debug', { action: 'stack' }), /0: total at main\.py:3\n1: <module> at main\.py:9/);
    assert.match(await call('debug', { action: 'continue' }), /exited with code 0\.\nOutput:\nsum 6/);
    await assert.rejects(call('debug', { action: 'evaluate', expression: '1' }), /exited with code 0/);
  }));

test('shares one server between sessions, and stops idle language servers until they are asked again', () =>
  inProject(async (call, _read, { root, workspace }) => {
    await call('find_referencing_symbols', { name_path: 'helper', relative_path: 'app/core.py' });
    const other = new Workspace(root, home);
    try {
      await other.start();
      assert.strictEqual(other.mcp.endpoint.pid, workspace.mcp.endpoint.pid);
    } finally {
      await other.close();
    }
    await workspace.stopIdleServers();
    const ready = async () => (await workspace.client.invoke('lsp_servers')).filter(({ status }) => status === 'ready').length;
    assert.ok((await ready()) > 0, 'a server in use keeps running');
    await workspace.stopIdleServers(-1);
    assert.strictEqual(await ready(), 0);
    assert.match(await call('find_referencing_symbols', { name_path: 'helper', relative_path: 'app/core.py' }), /in 2 files/);
  }));

run();
