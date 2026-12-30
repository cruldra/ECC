#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { suite, withFiles } = require('./harness');
const { globPattern, insertAfterSymbol, insertBeforeSymbol, replaceContent, replaceInFiles, replaceSymbolBody } = require('../../../scripts/lib/openidea/edit-tools');
const { overview, findSymbol } = require('../../../scripts/lib/openidea/search-tools');
const { Positions } = require('../../../scripts/lib/openidea/text');
const { Workspace } = require('../../../scripts/lib/openidea/workspace');

const { test, run } = suite('OpenIDEA editing tools');

// Reads the outline of simple Python code from its indentation, in place of the server.
function outlineOf(text) {
  const positions = new Positions(text);
  const lines = text.split('\n').map(line => line.replace(/\r$/, ''));
  const items = (from, to, indent) => {
    const found = [];
    for (let i = from; i < to; i++) {
      const match = new RegExp(`^ {${indent}}(?:(def|class) (\\w+)|(\\w+) =)`).exec(lines[i]);
      if (!match) continue;
      let end = i;
      for (let j = i + 1; j < to && (!lines[j].trim() || lines[j].startsWith(' '.repeat(indent + 1))); j++) if (lines[j].trim()) end = j;
      const name = match[2] || match[3];
      const col = lines[i].indexOf(name);
      found.push({
        name,
        kind: match[1] === 'def' ? 'function' : match[1] || 'variable',
        detail: null,
        children: match[1] === 'class' ? items(i + 1, end + 1, indent + 4) : [],
        range: { start: { line: i, col: indent }, end: { line: end, col: lines[end].length } },
        selection_range: { start: { line: i, col }, end: { line: i, col: col + name.length } }
      });
    }
    return found;
  };
  return { items: items(0, lines.length, 0), positions, language: 'python' };
}

class OfflineWorkspace extends Workspace {
  async start() {}
  async outline(file) {
    return outlineOf(fs.readFileSync(file, 'utf8'));
  }
  async filesDefining(name, folder) {
    return (await this.files()).map(file => path.join(this.root, file)).filter(file => file.startsWith(folder) && fs.readFileSync(file, 'utf8').includes(name));
  }
}

const SOURCE = 'import os\n\nLIMIT = 1\n\n\ndef first():\n    return 1\n\n\nclass Box:\n    def size(self):\n        return 2\n';
const inProject = (files, use) => withFiles(files, (root, read) => use(new OfflineWorkspace(root, path.join(root, 'home')), read, root));

test('replaces the definition and nothing around it', () =>
  inProject({ 'a.py': SOURCE }, async (workspace, read) => {
    await replaceSymbolBody(workspace, { name_path: 'first', relative_path: 'a.py', body: 'def first():\n    return 9\n' });
    assert.strictEqual(read('a.py'), SOURCE.replace('return 1', 'return 9'));
  }));

test('keeps Windows line endings, permissions and symbolic links', () =>
  inProject({ 'real.py': SOURCE.replace(/\n/g, '\r\n') }, async (workspace, read, root) => {
    fs.chmodSync(path.join(root, 'real.py'), 0o755);
    fs.symlinkSync('real.py', path.join(root, 'a.py'));
    await replaceSymbolBody(workspace, { name_path: 'first', relative_path: 'a.py', body: 'def first():\n    return 9' });
    assert.strictEqual(read('real.py'), SOURCE.replace('return 1', 'return 9').replace(/\n/g, '\r\n'));
    assert.ok(fs.lstatSync(path.join(root, 'a.py')).isSymbolicLink());
    if (process.platform !== 'win32') assert.strictEqual(fs.statSync(path.join(root, 'real.py')).mode & 0o777, 0o755);
  }));

test('inserts with the blank lines the place calls for', () =>
  inProject({ 'a.py': SOURCE }, async (workspace, read) => {
    await insertAfterSymbol(workspace, { name_path: 'first', relative_path: 'a.py', body: '\n\ndef second():\n    return 2\n\n' });
    await insertAfterSymbol(workspace, { name_path: 'Box/size', relative_path: 'a.py', body: '    def area(self):\n        return 3' });
    await insertAfterSymbol(workspace, { name_path: 'LIMIT', relative_path: 'a.py', body: 'OTHER = 2' });
    await insertBeforeSymbol(workspace, { name_path: 'LIMIT', relative_path: 'a.py', body: 'import sys' });
    await insertBeforeSymbol(workspace, { name_path: 'first', relative_path: 'a.py', body: 'def zero():\n    return 0' });
    assert.strictEqual(
      read('a.py'),
      'import os\nimport sys\n\nLIMIT = 1\nOTHER = 2\n\n\ndef zero():\n    return 0\n\n\ndef first():\n    return 1\n\n\ndef second():\n    return 2\n\n\nclass Box:\n    def size(self):\n        return 2\n\n    def area(self):\n        return 3\n'
    );
  }));

test('says what the file defines when a symbol is not there', () =>
  inProject({ 'a.py': SOURCE }, async workspace => {
    await assert.rejects(replaceSymbolBody(workspace, { name_path: 'third', relative_path: 'a.py', body: 'x' }), /has no symbol third; its top-level symbols are LIMIT, first, Box/);
  }));

test('replaces by literal and by regex, with groups written $!1', () =>
  inProject({ 'a.py': SOURCE }, async (workspace, read) => {
    await replaceContent(workspace, { relative_path: 'a.py', needle: 'def (\\w+)\\(\\):.*?return (\\d)', repl: 'def $!1(a="$1"):\n    return $!2$!2', mode: 'regex' });
    assert.ok(read('a.py').includes('def first(a="$1"):\n    return 11'));
    await assert.rejects(replaceContent(workspace, { relative_path: 'a.py', needle: 'return', repl: '', mode: 'literal' }), /2 places in a.py match, on lines 7, 12/);
    await assert.rejects(replaceContent(workspace, { relative_path: 'a.py', needle: 'import.*?size', repl: '$!4', mode: 'regex' }), /no group 4/);
    await assert.rejects(replaceContent(workspace, { relative_path: 'a.py', needle: 'nothing', repl: '', mode: 'literal' }), /nothing in a.py matches/);
  }));

test('refuses a regex whose match holds a shorter one', () =>
  inProject({ 'a.txt': 'start\nx\nstart\ny\nend\n' }, async workspace => {
    await assert.rejects(replaceContent(workspace, { relative_path: 'a.txt', needle: 'start.*?end', repl: '', mode: 'regex' }), /shorter match/);
  }));

test('replaces across files: dry run, chosen occurrences, expected count and globs', () =>
  inProject({ 'src/a.py': 'x = 1\nx = 2\n', 'src/b.ts': 'x\n', 'docs/x.md': 'x\n' }, async (workspace, read) => {
    const base = { needle: '\\bx\\b', repl: 'y', mode: 'regex' };
    const dry = await replaceInFiles(workspace, { ...base, dry_run: true });
    assert.match(dry, /^4 occurrences, nothing written:\n\[0\] docs\/x.md:1/);
    await assert.rejects(replaceInFiles(workspace, { ...base, expected_count: 3 }), /found 4; nothing was written/);
    await replaceInFiles(workspace, { ...base, occurrence_ids: [2] });
    assert.strictEqual(read('src/a.py'), 'x = 1\ny = 2\n');
    await replaceInFiles(workspace, { ...base, paths_include_glob: 'src/**', paths_exclude_glob: '*.ts' });
    assert.deepStrictEqual([read('src/a.py'), read('src/b.ts'), read('docs/x.md')], ['y = 1\ny = 2\n', 'x\n', 'x\n']);
    assert.strictEqual(await replaceInFiles(workspace, { needle: 'zzz', repl: '', mode: 'literal' }), 'Nothing matches.');
  }));

test('globs match names anywhere and paths from the root', () => {
  assert.ok(globPattern('*.py').test('a/b/c.py') && globPattern('src/**/*.{ts,tsx}').test('src/a.tsx') && globPattern('src/**/*.{ts,tsx}').test('src/x/y/a.ts'));
  assert.ok(!globPattern('src/*.ts').test('src/x/a.ts') && !globPattern('*.py').test('a.pyi'));
});

test('never writes outside the project or into .git', () =>
  inProject({ 'a.py': SOURCE }, async (workspace, _read, root) => {
    for (const file of ['../out.py', '.git/config', path.join(path.dirname(root), 'other.py')])
      await assert.rejects(replaceContent(workspace, { relative_path: file, needle: 'a', repl: 'b', mode: 'literal' }), /outside the project/);
    fs.symlinkSync(path.dirname(root), path.join(root, 'link'));
    assert.throws(() => workspace.writable('link/x.py'), /outside the project/);
  }));

test('lists and reads symbols', () =>
  inProject({ 'a.py': SOURCE, 'b.py': 'def first():\n    pass\n' }, async workspace => {
    assert.strictEqual(await overview(workspace, { relative_path: 'a.py' }), 'a.py\n  variable LIMIT (3)\n  function first (6-7)\n  class Box (10-12)\n    function Box/size (11-12)');
    assert.strictEqual(await findSymbol(workspace, { name_path_pattern: 'Box/size', include_body: true }), 'a.py\n  function Box/size (11-12)\ndef size(self):\n        return 2');
    assert.match(await findSymbol(workspace, { name_path_pattern: 'first', max_matches: 1 }), /^2 symbols match, more than the 1 allowed. They are in:\na.py\nb.py$/);
    assert.strictEqual(await findSymbol(workspace, { name_path_pattern: 'nope' }), 'No symbol matches nope.');
    assert.strictEqual(await findSymbol(workspace, { name_path_pattern: 'Box/*' }), 'a.py\n  function Box/size (11-12)');
    await assert.rejects(findSymbol(workspace, { name_path_pattern: '*' }), /name at least one symbol/);
  }));

run();
