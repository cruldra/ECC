'use strict';

const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const { promisify } = require('util');
const { commentsAndStrings, wordOccurrences } = require('./comments');
const { PROJECT_WINDOW } = require('./workspace');
const { Positions, readText } = require('./text');
const { buildSymbols, containing, describe, flatten, matches, parsePattern } = require('./symbols');

const run = promisify(execFile);
const MAX_FILES = 200;
const MENTIONS_SHOWN = 15;
const LINE_LIMIT = 200;
const OUTPUT_LIMIT = 64 * 1024 * 1024;
const LIBRARY_FOLDERS = /[\\/](?:site-packages|node_modules)[\\/]/;

const SCRIPT = /\.[cm]?[jt]sx?$/;
const LOOSE_LIMIT = 200;
const PLACES_TRIED = 5;

const isPython = file => /\.pyi?$/.test(file);
const isFile = file => fs.existsSync(file) && fs.statSync(file).isFile();
const shorten = line => (line.trim().length > LINE_LIMIT ? `${line.trim().slice(0, LINE_LIMIT)}…` : line.trim());

/** The symbols of a file with the text they came from. */
async function symbolsOf(workspace, file) {
  if (!isFile(file)) throw new Error(`${workspace.display(file)} is not a file`);
  const { items, positions } = await workspace.outline(file);
  return { file, positions, symbols: buildSymbols(items, positions, { isGo: /\.go$/.test(file) }) };
}

/**
 * Finds the one symbol a name path names in a file.
 *
 * @throws Error naming the candidates when several match, or what the file does define when none does
 */
async function locate(workspace, file, namePath) {
  const found = await symbolsOf(workspace, file);
  const pattern = parsePattern(namePath);
  let hits = flatten(found.symbols).filter(symbol => matches(symbol, pattern));
  if (hits.length > 1) {
    const depth = symbol => symbol.path.split('/').length;
    const shallowest = Math.min(...hits.map(depth));
    const top = hits.filter(symbol => depth(symbol) === shallowest);
    if (top.length === 1) hits = top;
  }
  if (hits.length === 1) return { ...found, symbol: hits[0] };
  const name = workspace.display(file);
  if (hits.length) throw new Error(`${namePath} matches several symbols in ${name}: ${hits.map(describe).join(', ')}`);
  const known = found.symbols.map(symbol => symbol.path);
  throw new Error(`${name} has no symbol ${namePath}${known.length ? `; its top-level symbols are ${known.slice(0, 40).join(', ')}` : ''}`);
}

function renderChildren(symbols, depth, indent) {
  if (depth <= 0) return [];
  return symbols.flatMap(symbol => [`${indent}${describe(symbol)}`, ...renderChildren(symbol.children, depth - 1, `${indent}  `)]);
}

async function overview(workspace, { relative_path: relative, depth = 1 }) {
  const file = workspace.resolve(relative);
  const { symbols } = await symbolsOf(workspace, file);
  if (!symbols.length) return `${workspace.display(file)} defines no symbols.`;
  return [workspace.display(file), ...renderChildren(symbols, depth + 1, '  ')].join('\n');
}

// Where a library keeps its code, seen from the project: the interpreter's packages and the `node_modules` folders.
async function libraryFilesDefining(workspace, name, folder) {
  const roots = [];
  if (workspace.python?.interpreter) {
    const { stdout } = await run(workspace.python.interpreter, ['-Ic', 'import sysconfig; print(sysconfig.get_paths()["purelib"])']);
    roots.push(stdout.trim());
  }
  const files = await workspace.files();
  for (const manifest of files.filter(file => path.basename(file) === 'package.json')) roots.push(path.join(workspace.root, path.dirname(manifest), 'node_modules'));
  const existing = [...new Set(roots)].filter(root => fs.existsSync(root));
  if (!existing.length) return [];
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = `^[[:space:]]*(export[[:space:]]+|declare[[:space:]]+|default[[:space:]]+|abstract[[:space:]]+|async[[:space:]]+)*(class|def|function|interface|type|const|enum)[[:space:]]+${escaped}([^[:alnum:]_]|$)`;
  const { stdout } = await run('grep', ['-rlE', '--include=*.py', '--include=*.pyi', '--include=*.d.ts', '--include=*.d.mts', pattern, ...existing], { maxBuffer: OUTPUT_LIMIT }).catch(error => {
    // grep answers 1 when nothing matches, and 2 when it could not read some file while still listing the others.
    if (typeof error.stdout === 'string') return error;
    throw error;
  });
  return stdout.split('\n').filter(file => file && (!folder || file.startsWith(folder)));
}

async function candidateFiles(workspace, pattern, target, { contains, libraries }) {
  const named = pattern.parts.filter(({ name }) => name !== '*');
  if (!named.length && !(target && isFile(target))) throw new Error('name at least one symbol, or pass the file as relative_path');
  const { name } = named[named.length - 1] || {};
  if (target && isFile(target)) return [target];
  if (target && !fs.existsSync(target)) throw new Error(`${workspace.display(target)} does not exist`);
  if (target && LIBRARY_FOLDERS.test(target + path.sep)) return libraryFilesDefining(workspace, name, target);
  const found = await workspace.filesDefining(name, target || workspace.root, contains);
  return libraries ? [...found, ...(await libraryFilesDefining(workspace, name, null))] : found;
}

async function findSymbol(workspace, args) {
  const pattern = parsePattern(args.name_path_pattern);
  const contains = Boolean(args.substring_matching);
  const target = args.relative_path ? workspace.resolve(args.relative_path) : null;
  const files = await candidateFiles(workspace, pattern, target, { contains, libraries: args.search_deps });
  const sections = [];
  let count = 0;
  for (const file of files.slice(0, MAX_FILES)) {
    const { symbols, positions } = await symbolsOf(workspace, file);
    const hits = flatten(symbols).filter(symbol => matches(symbol, pattern, contains));
    if (!hits.length) continue;
    count += hits.length;
    const lines = [workspace.display(file)];
    for (const symbol of hits) {
      lines.push(`  ${describe(symbol)}`, ...renderChildren(symbol.children, args.depth || 0, '    '));
      if (args.include_info) lines.push(await describeWithServer(workspace, file, symbol));
      if (args.include_body) lines.push(positions.slice(symbol.documented), '');
    }
    sections.push(lines.join('\n').trimEnd());
  }
  if (args.max_matches > 0 && count > args.max_matches) {
    return `${count} symbols match, more than the ${args.max_matches} allowed. They are in:\n${sections.map(section => section.split('\n')[0]).join('\n')}`;
  }
  if (!count) return `No symbol matches ${args.name_path_pattern}${target ? ` in ${workspace.display(target)}` : ''}.`;
  const more = files.length > MAX_FILES ? [`${files.length - MAX_FILES} more files define this name; pass relative_path to narrow the search.`] : [];
  return [...sections, ...more].join('\n\n');
}

async function describeWithServer(workspace, file, symbol) {
  const answer = await workspace.ask('get_symbol_info', file, symbol.nameStart).catch(error => error.message);
  try {
    const { documentation, info } = JSON.parse(answer);
    return documentation || info || answer;
  } catch {
    return answer;
  }
}

/** The lines that name a symbol without being found as a reference: strings, comments, documents, and other symbols called the same. */
async function mentions(workspace, name, known) {
  const { stdout } = await run('git', ['grep', '-nwIFz', '--untracked', '-e', name, '--', '.'], { cwd: workspace.root, maxBuffer: OUTPUT_LIMIT }).catch(error => {
    // git grep answers 1 when nothing matches, and fails outside a repository, where the references stand on their own.
    if (typeof error.stdout === 'string') return error;
    throw error;
  });
  return stdout
    .split('\n')
    .map(line => line.split('\0'))
    .filter(([file, line]) => file && line && !known.has(`${file}:${line}`))
    .map(([file, line, ...text]) => `${file}:${line}: ${shorten(text.join(''))}`);
}

/** The files of the project a word occurs in; none outside a git repository. */
async function filesNaming(workspace, word) {
  const { stdout } = await run('git', ['grep', '-lwIFz', '--untracked', '-e', word, '--', '.'], { cwd: workspace.root, maxBuffer: OUTPUT_LIMIT }).catch(() => ({ stdout: '' }));
  return stdout
    .split('\0')
    .filter(Boolean)
    .map(name => path.join(workspace.root, name));
}

/** The references to a symbol, its own declaration left out. */
async function referencesTo(workspace, file, symbol) {
  const ask = async (from, position, includeDeclaration) =>
    (await workspace.askAll('find_references', from, position, { includeDeclaration })).map(item => ({
      file: workspace.resolve(item.filePath),
      start: { line: item.startLine - 1, col: item.startColumn - 1 },
      end: { line: item.endLine - 1, col: item.endColumn - 1 },
      access: item.access
    }));
  const found = await ask(file, symbol.nameStart, false);
  return SCRIPT.test(file) ? [...found, ...(await looseReferences(workspace, file, symbol, found, ask))] : found;
}

/**
 * The references in scripts that no `tsconfig.json` or `jsconfig.json` covers together with the file of the symbol.
 *
 * The TypeScript server gives each of those a project of its own, which reaches what the script imports but not what imports it. So the scripts that contain the name are asked where theirs leads.
 */
async function looseReferences(workspace, file, symbol, found, ask) {
  const known = new Set([file, ...found.map(reference => reference.file)]);
  const candidates = (await filesNaming(workspace, symbol.name)).filter(name => SCRIPT.test(name) && !known.has(name)).slice(0, LOOSE_LIMIT);
  const isDeclaration = ({ file: name, start }) => name === file && start.line === symbol.nameStart.line && start.col === symbol.nameStart.col;
  const loose = [];
  for (const candidate of candidates) {
    const positions = new Positions(readText(candidate));
    const prose = commentsAndStrings(candidate, positions.text);
    const places = wordOccurrences(positions.text, symbol.name).filter(at => !prose.some(([start, end]) => start <= at && at < end));
    // The first few places tell; a script that means something else by the name does so throughout.
    for (const at of places.slice(0, PLACES_TRIED)) {
      const items = await ask(candidate, positions.position(at), true).catch(() => []);
      if (!items.some(isDeclaration)) continue;
      loose.push(...items.filter(item => !known.has(item.file)));
      break;
    }
    loose.forEach(({ file: name }) => known.add(name));
  }
  return loose;
}

async function findReferences(workspace, { name_path: namePath, relative_path: relative }) {
  const file = workspace.resolve(relative);
  const { symbol } = await locate(workspace, file, namePath);
  const references = await referencesTo(workspace, file, symbol);
  const byFile = new Map();
  for (const reference of references) byFile.set(reference.file, [...(byFile.get(reference.file) || []), reference]);
  const known = new Set([`${workspace.display(file)}:${symbol.nameStart.line + 1}`]);
  const sections = [];
  for (const [target, found] of byFile) {
    const { symbols, positions } = await symbolsOf(workspace, target).catch(() => ({ symbols: [], positions: new Positions(readText(target)) }));
    const groups = new Map();
    for (const { start } of found) {
      known.add(`${workspace.display(target)}:${start.line + 1}`);
      const around = containing(symbols, start);
      const title = around ? `${around.kind} ${around.path}` : 'top level';
      groups.set(title, new Set([...(groups.get(title) || []), `    ${start.line + 1}: ${shorten(positions.lineText(start.line))}`]));
    }
    sections.push([workspace.display(target), ...[...groups].flatMap(([title, lines]) => [`  ${title}`, ...lines])].join('\n'));
  }
  const others = await mentions(workspace, symbol.name, known);
  const head = references.length ? `${references.length} references to ${symbol.path} in ${byFile.size} files` : `No references to ${symbol.path}`;
  const tail = others.length
    ? [
        `${others.length} other lines contain the word ${symbol.name} (strings, comments, documents or other symbols of that name)${others.length > MENTIONS_SHOWN ? `; the first ${MENTIONS_SHOWN}` : ''}:\n${others.slice(0, MENTIONS_SHOWN).join('\n')}`
      ]
    : [];
  return [head, ...sections, ...tail].join('\n\n');
}

/** Describes places in files by the symbol found there. */
async function renderPlaces(workspace, places, includeBody = false) {
  const files = new Map();
  for (const { file, start } of places) files.set(file, [...(files.get(file) || []), start]);
  const sections = [];
  for (const [file, starts] of files) {
    const { symbols, positions } = await symbolsOf(workspace, file).catch(() => ({ symbols: [], positions: new Positions(readText(file)) }));
    const all = flatten(symbols);
    const lines = starts.flatMap(start => {
      const symbol = all.find(candidate => candidate.nameStart.line === start.line && candidate.nameStart.col === start.col) || containing(symbols, start);
      if (!symbol) return [`  ${start.line + 1}: ${shorten(positions.lineText(start.line))}`];
      return [`  ${describe(symbol)}`, ...(includeBody ? [positions.slice(symbol.documented)] : [])];
    });
    sections.push([workspace.display(file), ...new Set(lines)].join('\n'));
  }
  return sections.join('\n');
}

/** The position of the text a regular expression captures in its one group, or of all it matches without one. */
function captured(text, pattern) {
  const found = [...text.matchAll(new RegExp(pattern, 'dgms'))];
  if (found.length !== 1) throw new Error(found.length ? `the regex matches ${found.length} places; make it match one` : 'the regex matches nothing in the file');
  const [match] = found;
  if (match.length > 2) throw new Error('the regex must have at most one group');
  return (match.indices[1] || match.indices[0])[0];
}

/** Where the definition of the name at a position is. */
function jump(workspace, file, position) {
  return workspace.withDocument(file, PROJECT_WINDOW, document => workspace.client.invoke('lsp_goto', { doc: document.id, pos: position, kind: 'definition', exact: true }, PROJECT_WINDOW));
}

async function findDeclaration(workspace, { relative_path: relative, regex, include_body: includeBody }) {
  const file = workspace.resolve(relative);
  const positions = new Positions(readText(file));
  const position = positions.position(captured(positions.text, regex));
  // Asking for the documentation first waits until the language server has loaded the project; the jump itself does not.
  await workspace.ask('get_symbol_info', file, position).catch(() => {});
  const places = await jump(workspace, file, position);
  if (!places.length) return 'No declaration found.';
  return renderPlaces(
    workspace,
    places.map(place => ({ file: place.path, start: place.range.start })),
    includeBody
  );
}

async function findImplementations(workspace, { name_path: namePath, relative_path: relative }) {
  const file = workspace.resolve(relative);
  const { symbol } = await locate(workspace, file, namePath);
  if (isPython(file)) return pythonImplementations(workspace, file, symbol);
  const items = await workspace.askAll('find_implementations', file, symbol.nameStart);
  const places = items
    .map(item => ({ file: workspace.resolve(item.filePath), start: { line: item.startLine - 1, col: item.startColumn - 1 } }))
    .filter(place => place.file !== file || place.start.line !== symbol.nameStart.line);
  return places.length ? renderPlaces(workspace, places) : `No implementations of ${symbol.path} found.`;
}

// The Python language server knows no type hierarchy, so it is read from the class statements in the server's index. A base is resolved by asking where its name leads.
class ClassTree {
  constructor(workspace) {
    this.workspace = workspace;
    this.classes = null;
    this.resolved = new Map();
  }

  async load() {
    await this.workspace.settle();
    await this.workspace.indexed;
    this.classes ||= await this.workspace.client.invoke('nav_inheritance', {}, PROJECT_WINDOW);
    return this.classes;
  }

  key({ path: file, line, col }) {
    return `${file}:${line}:${col}`;
  }

  async supertypes(entry) {
    if (!this.resolved.has(this.key(entry))) this.resolved.set(this.key(entry), this.resolveBases(entry));
    return this.resolved.get(this.key(entry));
  }

  async resolveBases(entry) {
    const { workspace } = this;
    const positions = new Positions(readText(entry.path));
    const found = [];
    for (const base of entry.bases) {
      const name = base.split('[')[0].trim();
      const at = positions.text.indexOf(name, positions.offset(entry) + entry.name.length);
      if (at < 0) continue;
      const position = positions.position(at + name.lastIndexOf('.') + 1);
      const [target] = await jump(workspace, entry.path, position);
      if (!target) continue;
      const known = this.classes.find(candidate => candidate.path === target.path && candidate.line === target.range.start.line);
      found.push(known || { name: name.split('.').pop(), path: target.path, ...target.range.start, bases: [] });
    }
    return found;
  }

  async subtypes(entry) {
    const classes = await this.load();
    const candidates = classes.filter(candidate => candidate.bases.some(base => base.split('[')[0].split('.').pop().trim() === entry.name));
    const found = [];
    for (const candidate of candidates) {
      const bases = await this.supertypes(candidate);
      if (bases.some(base => base.path === entry.path && base.line === entry.line)) found.push(candidate);
    }
    return found;
  }

  async entryOf(file, symbol) {
    const classes = await this.load();
    const entry = classes.find(candidate => candidate.path === file && candidate.name === symbol.name && candidate.line === symbol.nameStart.line);
    if (!entry) throw new Error(`${symbol.path} is not a class`);
    // Loads the project into the language server, so the jumps to the bases find their targets.
    await this.workspace.ask('get_symbol_info', file, symbol.nameStart).catch(() => {});
    return entry;
  }
}

async function pythonImplementations(workspace, file, symbol) {
  const tree = new ClassTree(workspace);
  const owner = symbol.parent?.kind === 'class' ? symbol.parent : symbol;
  const queue = [await tree.entryOf(file, owner)];
  const places = [];
  const seen = new Set();
  for (let entry = queue.shift(); entry; entry = queue.shift()) {
    for (const subtype of await tree.subtypes(entry)) {
      if (seen.has(tree.key(subtype))) continue;
      seen.add(tree.key(subtype));
      queue.push(subtype);
      if (owner === symbol) places.push({ file: subtype.path, start: { line: subtype.line, col: subtype.col } });
      else {
        const { symbols } = await symbolsOf(workspace, subtype.path);
        const own = flatten(symbols).find(candidate => candidate.name === symbol.name && candidate.parent?.name === subtype.name && candidate.parent.nameStart.line === subtype.line);
        if (own) places.push({ file: subtype.path, start: own.nameStart });
      }
    }
  }
  return places.length ? renderPlaces(workspace, places) : `No implementations of ${symbol.path} found.`;
}

async function typeHierarchy(workspace, { name_path: namePath, relative_path: relative, hierarchy_type: type = 'both', depth = 1 }) {
  const file = workspace.resolve(relative);
  const { symbol } = await locate(workspace, file, namePath);
  const steps = await hierarchySteps(workspace, file, symbol);
  await workspace.ask('get_symbol_info', file, symbol.nameStart).catch(() => {});
  const limit = depth > 0 ? depth : Infinity;
  const render = async (entry, direction, level, seen) => {
    if (level > limit) return [];
    const lines = [];
    for (const next of await steps[direction](entry)) {
      const key = `${next.path}:${next.line}`;
      lines.push(`${'  '.repeat(level)}${next.name} — ${workspace.display(next.path)}:${next.line + 1}`);
      if (!seen.has(key)) lines.push(...(await render(next, direction, level + 1, new Set([...seen, key]))));
    }
    return lines;
  };
  const sections = [];
  for (const [direction, wanted] of [
    ['supertypes', type !== 'sub'],
    ['subtypes', type !== 'super']
  ]) {
    if (!wanted) continue;
    const lines = await render(steps.root, direction, 1, new Set([`${steps.root.path}:${steps.root.line}`]));
    sections.push(`${direction} of ${symbol.path}\n${lines.join('\n') || '  none'}`);
  }
  return sections.join('\n');
}

const place = item => ({ name: item.name, line: item.startLine - 1, col: item.startColumn - 1 });

async function hierarchySteps(workspace, file, symbol) {
  if (isPython(file)) {
    const tree = new ClassTree(workspace);
    return { root: await tree.entryOf(file, symbol), supertypes: entry => tree.supertypes(entry), subtypes: entry => tree.subtypes(entry) };
  }
  const root = { name: symbol.name, path: file, line: symbol.nameStart.line, col: symbol.nameStart.col };
  const ask = async (entry, direction) => (await workspace.askAll('get_type_hierarchy', entry.path, entry, { direction })).map(item => ({ ...place(item), path: workspace.resolve(item.filePath) }));
  const supported = await ask(root, 'supertypes').then(
    () => true,
    error => {
      if (/support type hierarchy/.test(error.message)) return false;
      throw error;
    }
  );
  if (supported) return { root, supertypes: entry => ask(entry, 'supertypes'), subtypes: entry => ask(entry, 'subtypes') };
  const supertypes = entry => declaredSupertypes(workspace, entry);
  return { root, supertypes, subtypes: entry => declaredSubtypes(workspace, entry, supertypes) };
}

/** The types the `extends` and `implements` clauses of a declaration name, for a language server without a type hierarchy. */
async function declaredSupertypes(workspace, entry) {
  const positions = new Positions(readText(entry.path));
  const from = positions.offset(entry) + entry.name.length;
  const heading = positions.text.slice(from, positions.text.indexOf('{', from));
  const clause = /\b(?:extends|implements)\b/.exec(heading);
  if (!clause) return [];
  // Type arguments name types too, but not supertypes; blanking them keeps every index in place.
  let clauses = heading.slice(clause.index);
  while (/<[^<>]*>/.test(clauses)) clauses = clauses.replace(/<[^<>]*>/g, text => ' '.repeat(text.length));
  const found = [];
  for (const match of clauses.matchAll(/(?:[\w$]+\.)*([\w$]+)/g)) {
    if (match[1] === 'extends' || match[1] === 'implements') continue;
    const at = positions.position(from + clause.index + match.index + match[0].length - match[1].length);
    const [target] = await jump(workspace, entry.path, at);
    if (target) found.push({ name: match[1], path: target.path, ...target.range.start });
  }
  return found;
}

async function declaredSubtypes(workspace, entry, supertypes) {
  const items = await workspace.askAll('find_implementations', entry.path, entry);
  const found = [];
  for (const item of items) {
    const file = workspace.resolve(item.filePath);
    const { symbols } = await symbolsOf(workspace, file);
    const symbol = flatten(symbols).find(candidate => candidate.nameStart.line === item.startLine - 1 && candidate.nameStart.col === item.startColumn - 1);
    if (!symbol || (file === entry.path && symbol.nameStart.line === entry.line)) continue;
    const candidate = { name: symbol.name, path: file, line: symbol.nameStart.line, col: symbol.nameStart.col };
    if ((await supertypes(candidate)).some(base => base.path === entry.path && base.line === entry.line)) found.push(candidate);
  }
  return found;
}

async function callHierarchy(workspace, { name_path: namePath, relative_path: relative, direction = 'incoming' }) {
  const file = workspace.resolve(relative);
  const { symbol } = await locate(workspace, file, namePath);
  const items = await workspace.askAll('get_call_hierarchy', file, symbol.nameStart, { direction });
  if (!items.length) return `No ${direction} calls of ${symbol.path} found.`;
  return renderPlaces(
    workspace,
    items.map(item => ({ file: workspace.resolve(item.filePath), start: { line: item.startLine - 1, col: item.startColumn - 1 } }))
  );
}

module.exports = { callHierarchy, captured, findDeclaration, findImplementations, findReferences, findSymbol, locate, mentions, overview, referencesTo, symbolsOf, typeHierarchy };
