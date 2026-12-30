'use strict';

const CONTAINERS = new Set(['class', 'interface', 'struct', 'enum', 'trait', 'function', 'method', 'constructor', 'namespace', 'module']);
const DECLARATION_LEAD = /^[ \t]*(?:(?:(?:export|default|declare|abstract|async)[ \t]+)+(?:(?:const|let|var)[ \t]+)?|(?:const|let|var)[ \t]+)$/;
const LINE_REST = /^;[ \t]*(?:\/\/[^\n]*)?(?:\r?\n|$)/;

const before = (a, b) => a.line - b.line || a.col - b.col;
const holds = (range, position) => before(range.start, position) <= 0 && before(position, range.end) <= 0;

// The outline leaves out the words in front of a declaration (`export const`, `export default`) and the semicolon after it, which belong to what is read, replaced or deleted.
function wholeRange(item, positions) {
  const { text } = positions;
  const start = positions.offset(item.range.start);
  const lineStart = positions.offset({ line: item.range.start.line, col: 0 });
  const lead = text.slice(lineStart, start);
  const end = positions.offset(item.range.end);
  return {
    start: DECLARATION_LEAD.test(lead) ? positions.position(lineStart + lead.length - lead.trimStart().length) : item.range.start,
    end: text[end] === ';' && LINE_REST.test(text.slice(end, end + 200)) ? positions.position(end + 1) : item.range.end
  };
}

/** Where the documentation comment right above a symbol starts, or where the symbol does without one. In Go every comment line right above a declaration documents it. */
function docStart(range, positions, { isGo }) {
  const { text } = positions;
  const start = positions.offset(range.start);
  let { line } = range.start;
  if (line === 0 || text.slice(positions.offset({ line, col: 0 }), start).trim()) return range.start;
  if (/\*\/\s*$/.test(positions.lineText(line - 1))) {
    const opening = text.lastIndexOf('/*', start);
    return isGo || text.startsWith('/**', opening) ? positions.position(opening) : range.start;
  }
  const comment = isGo ? /^\s*\/\// : /^\s*\/\/\//;
  while (line > 0 && comment.test(positions.lineText(line - 1))) line--;
  return line === range.start.line ? range.start : { line, col: /^\s*/.exec(positions.lineText(line))[0].length };
}

/** The type a Go method belongs to, or `null` for anything else. */
function receiverOf(item, positions) {
  const [, type] = /^func\s*\(\s*(?:[\p{L}\p{N}_]+\s+)?\*?\s*([\p{L}\p{N}_]+)/u.exec(positions.slice(item.range)) || [];
  return type || null;
}

/**
 * Turns the outline of a file into symbols that know their name path, in the order they are written.
 *
 * A name path is the names of the symbols around a symbol and its own, joined with `/`: `Session/close`. A Go method stands outside of its type, and its path starts with that type all the same. Symbols that would share a path get an index: `Session/size[1]`.
 *
 * @param isGo whether the file is a Go one
 */
function buildSymbols(items, positions, { isGo = false } = {}, parent = null) {
  const ordered = [...items].sort((a, b) => before(a.selection_range.start, b.selection_range.start)).map(item => ({ item, receiver: isGo && !parent ? receiverOf(item, positions) : null }));
  const plainPath = ({ item, receiver }) => [parent?.path || receiver, item.name].filter(Boolean).join('/');
  const total = new Map();
  for (const entry of ordered) total.set(plainPath(entry), (total.get(plainPath(entry)) || 0) + 1);
  const seen = new Map();
  return ordered.map(entry => {
    const { item, receiver } = entry;
    const path = plainPath(entry);
    const index = seen.get(path) || 0;
    seen.set(path, index + 1);
    const symbol = { name: item.name, kind: item.kind, detail: item.detail, path: total.get(path) > 1 ? `${path}[${index}]` : path, parent, receiver, index, nameStart: item.selection_range.start };
    symbol.range = wholeRange(item, positions);
    symbol.documented = { start: docStart(symbol.range, positions, { isGo }), end: symbol.range.end };
    symbol.children = buildSymbols(item.children, positions, { isGo }, symbol);
    return symbol;
  });
}

/** Every symbol of a tree, parents before their children. */
function flatten(symbols) {
  return symbols.flatMap(symbol => [symbol, ...flatten(symbol.children)]);
}

/** Splits a name path pattern into its names; a leading `/` ties it to the top level of the file, and `*` stands for any one name. */
function parsePattern(pattern) {
  const absolute = pattern.startsWith('/');
  const parts = pattern
    .split('/')
    .filter(Boolean)
    .map(part => {
      const [, name, index] = /^(.*?)(?:\[(\d+)\])?$/.exec(part);
      return { name, index: index === undefined ? null : Number(index) };
    });
  if (!parts.length) throw new Error('the name path is empty');
  return { absolute, parts };
}

/** Whether a symbol answers to a pattern: its last names are the pattern's, and with `contains` its own name only has to contain the last one. */
function matches(symbol, { absolute, parts }, contains = false) {
  let current = symbol;
  for (let i = parts.length - 1; i >= 0; i--) {
    if (!current) return false;
    const { name, index } = parts[i];
    const same = contains && i === parts.length - 1 ? current.name.toLowerCase().includes(name.toLowerCase()) : name === '*' || current.name === name;
    if (!same || (index !== null && index !== current.index)) return false;
    current = current.parent || (current.receiver ? { name: current.receiver, index: 0, parent: null } : null);
  }
  return !absolute || !current;
}

/** The innermost class, function or the like around a position, or `null` at the top level of the file. */
function containing(symbols, position) {
  let found = null;
  for (let level = symbols; ; level = found.children) {
    const next = level.find(symbol => CONTAINERS.has(symbol.kind) && holds(symbol.range, position));
    if (!next) return found;
    found = next;
  }
}

function lineSpan({ range }) {
  return range.start.line === range.end.line ? `${range.start.line + 1}` : `${range.start.line + 1}-${range.end.line + 1}`;
}

/** One line about a symbol: its kind, name path and lines. */
function describe(symbol) {
  return `${symbol.kind} ${symbol.path} (${lineSpan(symbol)})`;
}

module.exports = { buildSymbols, containing, describe, flatten, lineSpan, matches, parsePattern };
