#!/usr/bin/env node
'use strict';

const assert = require('assert');
const { suite } = require('./harness');
const { commentsAndStrings, isPlainText, wordOccurrences } = require('../../../scripts/lib/openidea/comments');
const { buildSymbols, containing, describe, flatten, matches, parsePattern } = require('../../../scripts/lib/openidea/symbols');
const { Positions, applyEdits, withNewlines } = require('../../../scripts/lib/openidea/text');

const { test, run } = suite('OpenIDEA symbols and text');

// An outline item for the text between two markers, named by the first occurrence of `name` in it.
function item(positions, kind, name, from, to, children = []) {
  const start = positions.text.indexOf(from);
  const end = positions.text.indexOf(to, start) + to.length;
  const at = positions.text.indexOf(name, start);
  return {
    name,
    kind,
    detail: null,
    children,
    range: { start: positions.position(start), end: positions.position(end) },
    selection_range: { start: positions.position(at), end: positions.position(at + name.length) }
  };
}

const SOURCE = `/** Limit of it all. */
export const LIMIT = 3;

/**
 * Area.
 */
export async function area(w) {
  return w * LIMIT;
}

class Box {
  size() { return 1; }
  size(a) { return a; }
}
`;

function symbols() {
  const positions = new Positions(SOURCE);
  const sizes = [item(positions, 'method', 'size', 'size(a)', 'a; }'), item(positions, 'method', 'size', 'size()', '1; }')];
  const items = [item(positions, 'class', 'Box', 'class Box', 'a; }\n}', sizes), item(positions, 'function', 'area', 'function area', '\n}'), item(positions, 'constant', 'LIMIT', 'LIMIT', '3')];
  return { positions, tree: buildSymbols(items, positions) };
}

test('symbols come in the order they are written, and equal names get an index', () => {
  const { tree } = symbols();
  assert.deepStrictEqual(
    flatten(tree).map(symbol => symbol.path),
    ['LIMIT', 'area', 'Box', 'Box/size[0]', 'Box/size[1]']
  );
  assert.strictEqual(describe(tree[2]), 'class Box (11-14)');
});

test('a declaration includes the words before it, its semicolon, and on request its documentation', () => {
  const { positions, tree } = symbols();
  assert.strictEqual(positions.slice(tree[0].range), 'export const LIMIT = 3;');
  assert.strictEqual(positions.slice(tree[0].documented), '/** Limit of it all. */\nexport const LIMIT = 3;');
  assert.ok(positions.slice(tree[1].range).startsWith('export async function area'));
  assert.ok(positions.slice(tree[1].documented).startsWith('/**\n * Area.'));
  assert.deepStrictEqual(tree[2].documented, tree[2].range);
});

test('name path patterns match by ending, from the top, by index and by part of the name', () => {
  const all = flatten(symbols().tree);
  const find = (pattern, contains) => all.filter(symbol => matches(symbol, parsePattern(pattern), contains)).map(symbol => symbol.path);
  assert.deepStrictEqual(find('size'), ['Box/size[0]', 'Box/size[1]']);
  assert.deepStrictEqual(find('Box/size[1]'), ['Box/size[1]']);
  assert.deepStrictEqual(find('/size'), []);
  assert.deepStrictEqual(find('*/size[0]'), ['Box/size[0]']);
  assert.deepStrictEqual(find('/Box'), ['Box']);
  assert.deepStrictEqual(find('are', true), ['area']);
  assert.throws(() => parsePattern('/'), /empty/);
});

test('a Go method goes by its type, and the comment above a Go declaration documents it', () => {
  const source = '// Box holds.\ntype Box struct{}\n\n// Area of it.\n//\n// More.\nfunc (b *Box) Area() int { return 1 }\n\nfunc (c Circle) Area() int { return 2 }\n\nfunc Area() {}\n';
  const positions = new Positions(source);
  const items = [
    item(positions, 'struct', 'Box', 'type Box', '{}'),
    item(positions, 'method', 'Area', 'func (b', '1 }'),
    item(positions, 'method', 'Area', 'func (c', '2 }'),
    item(positions, 'function', 'Area', 'func Area', '{}')
  ];
  items[1].selection_range.start = positions.position(source.indexOf('Area()'));
  const tree = buildSymbols(items, positions, { isGo: true });
  assert.deepStrictEqual(
    tree.map(symbol => symbol.path),
    ['Box', 'Box/Area', 'Circle/Area', 'Area']
  );
  assert.ok(positions.slice(tree[1].documented).startsWith('// Area of it.\n//\n// More.\nfunc (b *Box)'));
  assert.ok(positions.slice(tree[0].documented).startsWith('// Box holds.'));
  const find = pattern => tree.filter(symbol => matches(symbol, parsePattern(pattern))).map(symbol => symbol.path);
  assert.deepStrictEqual([find('Box/Area'), find('/Area'), find('Area').length], [['Box/Area'], ['Area'], 3]);
});

test('containing finds the innermost definition around a position', () => {
  const { positions, tree } = symbols();
  const at = text => positions.position(positions.text.indexOf(text));
  assert.strictEqual(containing(tree, at('return a')).path, 'Box/size[1]');
  assert.strictEqual(containing(tree, at('LIMIT = 3')), null);
});

test('positions survive a byte order mark, characters outside the basic plane and Windows line endings', () => {
  const positions = new Positions('\uFEFFab\r\n𝒳y\r\n');
  assert.strictEqual(positions.offset({ line: 0, col: 1 }), 2);
  assert.strictEqual(positions.text[positions.offset({ line: 1, col: 2 })], 'y');
  assert.deepStrictEqual(positions.position(positions.text.indexOf('y')), { line: 1, col: 2 });
  assert.strictEqual(positions.lineText(1), '𝒳y');
  assert.strictEqual(withNewlines('a\nb', 'x\r\n'), 'a\r\nb');
});

test('edits apply in any order and refuse to overlap', () => {
  assert.strictEqual(
    applyEdits('abcdef', [
      [4, 5, 'X'],
      [0, 1, 'Y'],
      [2, 2, '-']
    ]),
    'Yb-cdXf'
  );
  assert.throws(
    () =>
      applyEdits('abcdef', [
        [0, 3, ''],
        [2, 4, '']
      ]),
    /overlap/
  );
});

test('comments and strings are told from code, per language', () => {
  const inside = (file, text) => commentsAndStrings(file, text).map(([start, end]) => text.slice(start, end));
  assert.deepStrictEqual(inside('a.py', 'x = "a#b" # c\n"""d\ne"""'), ['"a#b"', '# c', '"""d\ne"""']);
  assert.deepStrictEqual(inside('a.ts', "f('//x') // y\n/* z */ `t`"), ["'//x'", '// y', '/* z */', '`t`']);
  assert.deepStrictEqual(inside('a.md', '"x"'), []);
  assert.ok(isPlainText('docs/a.md') && isPlainText('a.yaml') && !isPlainText('a.py'));
  assert.deepStrictEqual(wordOccurrences('area areas _area area', 'area'), [0, 17]);
});

run();
