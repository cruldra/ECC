#!/usr/bin/env node
'use strict';

const assert = require('assert');
const { spawnSync } = require('child_process');
const path = require('path');
const { suite, withFiles } = require('./harness');

const { test, run } = suite('OpenIDEA refactoring helpers');
const library = path.join(__dirname, '..', '..', '..', 'scripts', 'lib', 'openidea');
const python = process.platform === 'win32' ? 'python' : 'python3';

function answerOf(command, args, request, root) {
  const { stdout, stderr } = spawnSync(command, args, { input: JSON.stringify(request), encoding: 'utf8' });
  assert.ok(stdout, stderr);
  const answer = JSON.parse(stdout);
  if (answer.files) answer.files = Object.fromEntries(Object.entries(answer.files).map(([file, text]) => [path.relative(root, file).split(path.sep).join('/'), text]));
  return answer;
}

const refactorPython = (root, files, request) => {
  const absolute = value => path.join(root, value);
  return answerOf(
    python,
    ['-I', path.join(library, 'python-refactor.py')],
    { root, sources: [root], ...request, files: files.map(absolute), ...Object.fromEntries(['path', 'target'].filter(key => request[key]).map(key => [key, absolute(request[key])])) },
    root
  );
};

const refactorScript = (root, request) => answerOf(process.execPath, [path.join(library, 'typescript-refactor.js')], { library: require.resolve('typescript'), ...request }, root);

/** The offsets of every whole-word occurrence of a name after `from` places. */
const offsetsOf = (text, name) => [...text.matchAll(new RegExp(`\\b${name}\\b`, 'g'))].map(match => match.index);

const PACKAGE = {
  'pkg/__init__.py': '',
  'pkg/a.py':
    '"""Doc."""\n\nfrom __future__ import annotations\n\nimport functools\nfrom typing import Any, TYPE_CHECKING\n\nif TYPE_CHECKING:\n    from pkg.b import use\n\nLIMIT = 3\n\n\n# Doubles.\n@functools.cache\ndef twice(x: Any, app: use) -> int:\n    return x * 2 + LIMIT\n\n\ndef other():\n    return LIMIT\n',
  'pkg/b.py': 'import pkg.a\nfrom pkg.a import (\n    LIMIT,\n    twice as t,\n)\n\n\ndef use(v):\n    return t(v) + pkg.a.twice(v) + LIMIT\n',
  'pkg/c.py': 'from . import a\n\nTARGET = "pkg.a.twice"\nTASK = "pkg.a:twice"\n\n\ndef run():\n    from .a import twice\n\n    return a.twice(1) + twice(2) + a.other()\n'
};

test('moves a Python symbol with its imports, and updates every way of using it', () =>
  withFiles(PACKAGE, root => {
    const { files, warnings } = refactorPython(root, ['pkg/b.py', 'pkg/c.py'], { action: 'move', path: 'pkg/a.py', target: 'pkg/new.py', name: 'twice' });
    assert.strictEqual(
      files['pkg/new.py'],
      'from __future__ import annotations\n\nimport functools\nfrom typing import Any\n\nfrom pkg.a import LIMIT\nfrom pkg.b import use\n\n\n# Doubles.\n@functools.cache\ndef twice(x: Any, app: use) -> int:\n    return x * 2 + LIMIT\n'
    );
    assert.strictEqual(files['pkg/a.py'], '"""Doc."""\n\nfrom __future__ import annotations\n\n\nLIMIT = 3\n\n\ndef other():\n    return LIMIT\n');
    assert.strictEqual(files['pkg/b.py'], 'from pkg.a import (\n    LIMIT,\n)\nimport pkg.new\nfrom pkg.new import twice as t\n\n\ndef use(v):\n    return t(v) + pkg.new.twice(v) + LIMIT\n');
    assert.ok(files['pkg/c.py'].includes('TARGET = "pkg.new.twice"\nTASK = "pkg.new:twice"') && files['pkg/c.py'].includes('new.twice(1) + twice(2) + a.other()'));
    assert.deepStrictEqual(warnings, ['pkg.new imports LIMIT from pkg.a']);
  }));

test('refuses a move that would clash or cannot be done', () =>
  withFiles({ ...PACKAGE, 'pkg/d.py': 'def twice():\n    pass\n', 'pkg/e.py': 'import sys as functools\n\nprint(functools)\n' }, root => {
    const move = (target, name = 'twice') => refactorPython(root, [], { action: 'move', path: 'pkg/a.py', target, name }).error;
    assert.match(move('pkg/d.py'), /already defines twice/);
    assert.match(move('pkg/e.py'), /already uses the name functools for something else/);
    assert.match(move('pkg/new.py', 'nothing'), /not a top-level function/);
  }));

test('moves Python modules: imports, attributes, dotted strings, and the relative imports of the module itself', () =>
  withFiles(
    {
      ...PACKAGE,
      'pkg/sub/__init__.py': '',
      'pkg/sub/deep.py': 'from ..a import LIMIT\nfrom . import near\nfrom .near import X\n',
      'pkg/sub/near.py': 'X = 1\n',
      'top.py': 'from pkg.sub import deep, near as n\n\nprint(deep.LIMIT, n)\n'
    },
    root => {
      const absolute = pairs => pairs.map(pair => pair.map(file => path.join(root, file)));
      const renamed = refactorPython(root, ['pkg/b.py', 'pkg/c.py', 'pkg/sub/deep.py'], { action: 'relocate', moves: absolute([['pkg/a.py', 'pkg/core.py']]) }).files;
      assert.ok(renamed['pkg/b.py'].startsWith('import pkg.core\nfrom pkg.core import (') && renamed['pkg/b.py'].includes('pkg.core.twice(v)'));
      assert.ok(
        renamed['pkg/c.py'].startsWith('from . import core\n') &&
          renamed['pkg/c.py'].includes('"pkg.core.twice"') &&
          renamed['pkg/c.py'].includes('from .core import twice') &&
          renamed['pkg/c.py'].includes('core.other()')
      );
      const folder = ['__init__.py', 'deep.py', 'near.py'].map(name => [`pkg/sub/${name}`, `lib/sub/${name}`]);
      const moved = refactorPython(root, ['top.py', 'pkg/sub/deep.py'], { action: 'relocate', moves: absolute(folder) }).files;
      assert.strictEqual(moved['top.py'], 'from lib.sub import deep, near as n\n\nprint(deep.LIMIT, n)\n');
      assert.strictEqual(moved['pkg/sub/deep.py'], 'from pkg.a import LIMIT\nfrom . import near\nfrom .near import X\n');
    }
  ));

test('lists the importers of Python modules', () =>
  withFiles(PACKAGE, root => {
    const { importers } = refactorPython(root, ['pkg/b.py', 'pkg/c.py'], { action: 'importers', paths: [path.join(root, 'pkg/a.py')] });
    assert.deepStrictEqual(importers.map(({ file, line }) => `${path.basename(file)}:${line}`).sort(), ['b.py:1', 'b.py:2', 'c.py:1', 'c.py:8']);
  }));

test('drops the imports a deleted Python symbol leaves behind', () =>
  withFiles(PACKAGE, (root, read) => {
    const origin = path.join(root, 'pkg/a.py');
    const text = read('pkg/a.py').replace(/# Doubles\.[\s\S]*?LIMIT\n\n\n/, '');
    const { files } = refactorPython(root, ['pkg/b.py'], { action: 'clean', texts: { [origin]: text }, names: [[origin, 'twice']] });
    assert.ok(!/functools|Any|pkg\.b/.test(files['pkg/a.py']) && files['pkg/a.py'].includes('def other'));
    assert.ok(files['pkg/b.py'].includes('from pkg.a import (\n    LIMIT,\n)'));
  }));

test('inlines Python functions and constants, several on one line included', () =>
  withFiles(
    {
      'a.py': 'RATE = 1 + 1\n\n\ndef scale(x, by=RATE):\n    """Doc."""\n    return x * by\n',
      'b.py': 'from a import scale\n\ntotal = scale(1) + scale(2 + 3, by=4)\nprint(scale(scale(5)), scale(scale(5, 6) - 1))\n'
    },
    (root, read) => {
      const references = [];
      read('b.py')
        .split('\n')
        .forEach((line, index) => offsetsOf(line, 'scale').forEach(column => references.push({ file: path.join(root, 'b.py'), line: index + 1, column })));
      const request = { action: 'inline', path: 'a.py', name: 'scale', line: 4, keep: false, references };
      const { files } = refactorPython(root, [], request);
      assert.strictEqual(files['b.py'], 'from a import RATE\n\ntotal = (1 * RATE) + ((2 + 3) * 4)\nprint((5 * RATE) * RATE, ((5 * 6) - 1) * RATE)\n');
      assert.strictEqual(files['a.py'], 'RATE = 1 + 1\n');
      assert.match(refactorPython(root, [], { ...request, references: [{ file: path.join(root, 'b.py'), line: 1, column: 14 }], line: 1, name: 'RATE' }).files['a.py'], /^\n*def scale\(x, by=RATE\)/);
    }
  ));

test('refuses to inline what cannot be told apart safely', () =>
  withFiles({ 'a.py': 'def twice(x):\n    return x + x\n\n\ndef long(x):\n    y = x\n    return y\n\n\nprint(twice(input()), twice)\n' }, (root, read) => {
    const line = read('a.py').split('\n')[9];
    const at = offsetsOf(line, 'twice').map(column => ({ file: path.join(root, 'a.py'), line: 10, column }));
    const inline = request => refactorPython(root, [], { action: 'inline', path: 'a.py', keep: false, ...request }).error;
    assert.match(inline({ name: 'twice', line: 1, references: [at[0]] }), /passes an expression for x, which the function uses 2 times/);
    assert.match(inline({ name: 'twice', line: 1, references: [at[1]] }), /uses twice without calling it/);
    assert.strictEqual(inline({ name: 'long', line: 5, references: [] }), 'SEVERAL_STATEMENTS');
  }));

const SCRIPTS = {
  'a.ts':
    "import { unit } from './unit';\nimport { log } from './log';\n\nexport const LIMIT = 3;\n\n/** Area. */\nexport function area(w: number, h: number): number {\n  return w * h * LIMIT * unit;\n}\n\nexport function noisy(text: string) {\n  log(text);\n}\n",
  'sub/b.ts': "import { area, noisy } from '../a';\n\nexport const total = area(1 + 1, area(2, 3));\nnoisy('x');\n"
};

const references = (root, read, name, files = Object.keys(SCRIPTS)) => files.flatMap(file => offsetsOf(read(file), name).map(offset => ({ file: path.join(root, file), offset })));

test('inlines TypeScript functions across files, bringing the imports they need', () =>
  withFiles(SCRIPTS, (root, read) => {
    const [definition, ...uses] = references(root, read, 'area');
    const { files } = refactorScript(root, { action: 'inline', path: definition.file, offset: definition.offset, keep: false, references: uses });
    assert.strictEqual(
      files['sub/b.ts'],
      "import { LIMIT } from '../a';\nimport { unit } from '../unit';\nimport { noisy } from '../a';\n\nexport const total = (1 + 1) * (2 * 3 * LIMIT * unit) * LIMIT * unit;\nnoisy('x');\n"
    );
    assert.ok(!files['a.ts'].includes('area') && !files['a.ts'].includes('Area.') && files['a.ts'].includes('LIMIT = 3;\n\nexport function noisy'));
  }));

test('inlines a TypeScript constant and a function used as a statement', () =>
  withFiles(SCRIPTS, (root, read) => {
    const [constant, ...uses] = references(root, read, 'LIMIT', ['a.ts']);
    assert.ok(refactorScript(root, { action: 'inline', path: constant.file, offset: constant.offset, keep: true, references: uses }).files['a.ts'].includes('w * h * 3 * unit'));
    const [definition, ...calls] = references(root, read, 'noisy');
    assert.ok(refactorScript(root, { action: 'inline', path: definition.file, offset: definition.offset, keep: false, references: calls }).files['sub/b.ts'].includes("import { log } from '../log';"));
  }));

test('refuses TypeScript functions whose meaning would change', () =>
  withFiles(
    {
      'a.ts': 'let count = 1;\nfunction self() { return this; }\nasync function later() { return 1; }\nfunction twice(x: number) { return x + x; }\nconst n = twice(Math.random());\nconst f = twice;\n'
    },
    (root, read) => {
      const file = path.join(root, 'a.ts');
      const inline = (name, use) => {
        const [offset, ...uses] = offsetsOf(read('a.ts'), name);
        return refactorScript(root, { action: 'inline', path: file, offset, keep: false, references: uses.slice(use, use + 1).map(at => ({ file, offset: at })) }).error;
      };
      assert.match(inline('count', 0), /not a const/);
      assert.match(inline('self', 0), /uses this/);
      assert.match(inline('later', 0), /async/);
      assert.match(inline('twice', 0), /passes a call for x, which the function uses 2 times/);
      assert.match(inline('twice', 1), /without calling it/);
    }
  ));

test('drops the imports a deleted TypeScript symbol leaves behind', () =>
  withFiles(SCRIPTS, (root, read) => {
    const origin = path.join(root, 'a.ts');
    const text = read('a.ts').replace(/\/\*\* Area[\s\S]*?\n}\n\n/, '');
    const used = references(root, read, 'area', ['sub/b.ts']).slice(0, 1);
    const { files } = refactorScript(root, { action: 'clean', texts: { [origin]: text }, references: used });
    assert.ok(!files['a.ts'].includes('unit') && files['a.ts'].includes("from './log'"));
    assert.ok(files['sub/b.ts'].startsWith("import { noisy } from '../a';"));
  }));

run();
