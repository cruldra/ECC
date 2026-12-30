'use strict';

const fs = require('fs');
const path = require('path');
const { locate } = require('./search-tools');
const { Positions, applyEdits, newlineOf, readText, withNewlines } = require('./text');

const SPACED = new Set(['class', 'interface', 'struct', 'enum', 'trait', 'function', 'method', 'constructor', 'module', 'namespace']);
const MAX_LISTED = 200;
const LINE_LIMIT = 160;

const trimBlankLines = text => text.replace(/^(?:[ \t]*\r?\n)+/, '').replace(/\s+$/, '');

function saved(workspace, file, text) {
  return workspace.write(new Map([[file, text]]))[0];
}

async function replaceSymbolBody(workspace, { name_path: namePath, relative_path: relative, body }) {
  const file = workspace.writable(relative);
  const { symbol, positions } = await locate(workspace, file, namePath);
  // A body without a documentation comment leaves the one there is alone.
  const documented = (/\.go$/.test(file) ? /^\/[/*]/ : /^(?:\/\*\*|\/\/\/)/).test(body.trim());
  const start = positions.offset((documented ? symbol.documented : symbol.range).start);
  const text = applyEdits(positions.text, [[start, positions.offset(symbol.range.end), withNewlines(body.trim(), positions.text)]]);
  return `Replaced ${symbol.path} in ${saved(workspace, file, text)}.`;
}

// Python separates top-level definitions with two blank lines; everything else that spans lines gets one.
function blankLines(file, symbol, body) {
  if (!SPACED.has(symbol.kind) && !trimBlankLines(body).includes('\n')) return 0;
  return /\.pyi?$/.test(file) && !symbol.parent ? 2 : 1;
}

async function insertAfterSymbol(workspace, { name_path: namePath, relative_path: relative, body }) {
  const file = workspace.writable(relative);
  const { symbol, positions } = await locate(workspace, file, namePath);
  const newline = newlineOf(positions.text);
  const end = positions.offset({ line: symbol.range.end.line + 1, col: 0 });
  const rest = positions.text.slice(end);
  const gap = newline.repeat(blankLines(file, symbol, body) + 1);
  const lead = positions.text.slice(0, end).endsWith('\n') ? gap.slice(newline.length) : gap;
  // Whatever followed keeps its distance: the blank lines in front of it now separate it from the new code.
  const tail = rest.trim() && !/^\s*(?:\n|[}\])])/.test(rest) ? gap : newline;
  const text = applyEdits(positions.text, [[end, end, `${lead}${withNewlines(trimBlankLines(body), positions.text)}${tail}`]]);
  return `Inserted after ${symbol.path} in ${saved(workspace, file, text)}.`;
}

// The comment and decorator lines directly above a symbol belong to it.
function leadStart(positions, symbol) {
  let { line } = symbol.range.start;
  while (line > 0 && /^\s*(?:#(?!!)|\/\/|\/?\*|@)/.test(positions.lineText(line - 1))) line--;
  return positions.offset({ line, col: 0 });
}

async function insertBeforeSymbol(workspace, { name_path: namePath, relative_path: relative, body }) {
  const file = workspace.writable(relative);
  const { symbol, positions } = await locate(workspace, file, namePath);
  const newline = newlineOf(positions.text);
  const isImport = /^\s*(?:import|from|use|#include|using|package)\b/.test(body);
  let start = leadStart(positions, symbol);
  // An import joins the ones above instead of clinging to the symbol.
  if (isImport) start -= /(?:(?<=\n)[ \t]*\r?\n)*$/.exec(positions.text.slice(0, start))[0].length;
  const gap = newline.repeat((isImport ? 0 : blankLines(file, symbol, body)) + 1);
  const text = applyEdits(positions.text, [[start, start, `${withNewlines(trimBlankLines(body), positions.text)}${gap}`]]);
  return `Inserted before ${symbol.path} in ${saved(workspace, file, text)}.`;
}

function compile(needle, mode) {
  if (mode === 'literal') return new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
  if (mode !== 'regex') throw new Error('mode must be "literal" or "regex"');
  return new RegExp(needle, 'gms');
}

// `$!1` rather than JavaScript's `$1`, so replacements may hold shell and template variables as they are.
function expand(match, replacement, mode) {
  if (mode === 'literal') return replacement;
  return replacement.replace(/\$!(\d+)/g, (_, group) => {
    if (Number(group) >= match.length) throw new Error(`the pattern has no group ${group}`);
    return match[Number(group)] ?? '';
  });
}

function occurrences(text, needle, replacement, mode) {
  const unix = !/\r/.test(needle) && text.includes('\r\n');
  const pattern = compile(unix ? needle.replace(/\n/g, mode === 'regex' ? '\\r?\n' : '\r\n') : needle, mode);
  return [...text.matchAll(pattern)]
    .filter(match => match[0])
    .map(match => ({ start: match.index, end: match.index + match[0].length, found: match[0], replacement: withNewlines(expand(match, replacement, mode), text) }));
}

// `start.*?end` also matches from an earlier `start`: the match then holds a shorter one, and which was meant is unclear.
function assertUnambiguous({ found }, needle, mode) {
  if (mode === 'regex' && found.includes('\n') && new RegExp(needle, 'ms').test(found.slice(1))) {
    throw new Error('the match contains a shorter match of the same regex; make the beginning of the regex more specific');
  }
}

async function replaceContent(workspace, { relative_path: relative, needle, repl, mode, allow_multiple_occurrences: many }) {
  const file = workspace.writable(relative);
  const text = readText(file);
  const found = occurrences(text, needle, repl, mode);
  if (!found.length) throw new Error(`nothing in ${relative} matches`);
  if (found.length > 1 && !many) {
    const positions = new Positions(text);
    throw new Error(
      `${found.length} places in ${relative} match, on lines ${found.map(({ start }) => positions.position(start).line + 1).join(', ')}; make the needle more specific or set allow_multiple_occurrences`
    );
  }
  found.forEach(occurrence => assertUnambiguous(occurrence, needle, mode));
  const name = saved(
    workspace,
    file,
    applyEdits(
      text,
      found.map(({ start, end, replacement }) => [start, end, replacement])
    )
  );
  return `Replaced ${found.length} occurrence${found.length > 1 ? 's' : ''} in ${name}.`;
}

/** Turns a glob into a regular expression over `/`-separated paths; a pattern without `/` matches file names in every folder. */
function globPattern(glob) {
  const source = glob
    .replace(/[.+^$()|[\]\\]/g, '\\$&')
    .replace(/\*\*\/|\*\*|\*|\?/g, part => ({ '**/': '(?:.*/)?', '**': '.*', '*': '[^/]*', '?': '[^/]' })[part])
    .replace(/\{([^}]*)\}/g, (_, choices) => `(?:${choices.split(',').join('|')})`);
  return new RegExp(`^${glob.includes('/') ? '' : '(?:.*/)?'}${source}$`);
}

async function replaceInFiles(workspace, args) {
  const { needle, repl, mode } = args;
  const scope = args.relative_path ? workspace.writable(args.relative_path) : workspace.root;
  if (!fs.existsSync(scope)) throw new Error(`${args.relative_path} does not exist`);
  const include = args.paths_include_glob ? globPattern(args.paths_include_glob) : null;
  const exclude = args.paths_exclude_glob ? globPattern(args.paths_exclude_glob) : null;
  const wanted = args.occurrence_ids ? new Set(args.occurrence_ids) : null;
  const listed = [];
  const texts = new Map();
  let count = 0;
  for (const relative of (await workspace.files()).sort()) {
    const file = path.join(workspace.root, relative);
    const slashed = relative.split(path.sep).join('/');
    if ((file !== scope && !file.startsWith(scope + path.sep)) || (include && !include.test(slashed)) || exclude?.test(slashed)) continue;
    let text;
    try {
      text = readText(file);
    } catch {
      continue;
    }
    const found = occurrences(text, needle, repl, mode);
    if (!found.length) continue;
    const positions = new Positions(text);
    const chosen = found.filter(occurrence => {
      assertUnambiguous(occurrence, needle, mode);
      const id = count++;
      const { line } = positions.position(occurrence.start);
      const show = value => JSON.stringify(value.length > LINE_LIMIT ? `${value.slice(0, LINE_LIMIT)}…` : value);
      listed.push(`[${id}] ${slashed}:${line + 1}: ${positions.lineText(line).trim().slice(0, LINE_LIMIT)}\n     ${show(occurrence.found)} -> ${show(occurrence.replacement)}`);
      return !wanted || wanted.has(id);
    });
    if (chosen.length) {
      texts.set(
        file,
        applyEdits(
          text,
          chosen.map(({ start, end, replacement }) => [start, end, replacement])
        )
      );
    }
  }
  if (!count) return 'Nothing matches.';
  if (args.dry_run) return `${count} occurrences, nothing written:\n${listed.slice(0, MAX_LISTED).join('\n')}${count > MAX_LISTED ? `\n… and ${count - MAX_LISTED} more` : ''}`;
  if (args.expected_count >= 0 && args.expected_count !== undefined && args.expected_count !== count)
    throw new Error(`expected ${args.expected_count} occurrences but found ${count}; nothing was written`);
  const files = workspace.write(texts);
  return `Replaced ${wanted ? wanted.size : count} occurrences in ${files.length} files:\n${files.join('\n')}`;
}

module.exports = { globPattern, insertAfterSymbol, insertBeforeSymbol, leadStart, replaceContent, replaceInFiles, replaceSymbolBody };
