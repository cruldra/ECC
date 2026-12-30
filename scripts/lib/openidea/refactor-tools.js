'use strict';

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const { commentsAndStrings, isPlainText, wordOccurrences } = require('./comments');
const { leadStart } = require('./edit-tools');
const { locate, mentions, referencesTo, symbolsOf } = require('./search-tools');
const { containing, describe, flatten } = require('./symbols');
const { Positions, applyEdits, readText, withNewlines } = require('./text');
const { PROJECT_WINDOW } = require('./workspace');

const PYTHON = /\.pyi?$/;
const TYPESCRIPT = /\.[cm]?[jt]sx?$/;
// Decorators that leave a function to be called by name; any other may hand it to a framework, as a route or a task.
const PASSIVE_DECORATORS =
  /^@(?:staticmethod|classmethod|property|override|final|overload|abstractmethod|dataclass|contextmanager|cache|cached_property|lru_cache|(?:abc|functools|typing|contextlib|dataclasses)\.\w+|pytest\.mark\.\w+)$/;
const PYTHON_IMPORT = /^[ \t]*(?:from[ \t]+[\w.]+[ \t]+)?import[ \t]+(?:\([^)]*\)|[^\n]*)/gm;
const SCRIPT_IMPORT = /^[ \t]*import\b[^'"]*?['"][^'"]+['"]/gm;
const USES_SHOWN = 30;

const unique = list => [...new Set(list)];
const place = (workspace, { file, start }) => `${workspace.display(file)}:${start.line + 1}`;

/** Runs one of the helper scripts on a JSON request and returns its answer. */
function runHelper(command, args, request) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ['pipe', 'pipe', 'pipe'] });
    const output = { stdout: [], stderr: [] };
    for (const name of ['stdout', 'stderr']) child[name].on('data', chunk => output[name].push(chunk));
    child.on('error', reject);
    child.stdin.on('error', () => {});
    child.on('close', () => {
      const text = name => Buffer.concat(output[name]).toString('utf8');
      let answer;
      try {
        answer = JSON.parse(text('stdout'));
      } catch {
        reject(new Error(`${path.basename(args[args.length - 1])} failed: ${text('stderr').trim().split('\n').pop() || 'no answer'}`));
        return;
      }
      if (answer.error) reject(new Error(answer.error));
      else resolve(answer);
    });
    child.stdin.end(JSON.stringify(request));
  });
}

async function pythonFilesNaming(workspace, names) {
  const files = (await workspace.files()).filter(file => file.endsWith('.py')).map(file => path.join(workspace.root, file));
  return files.filter(file => {
    const text = fs.readFileSync(file, 'utf8');
    return names.some(name => text.includes(name));
  });
}

async function pythonRefactoring(workspace, request, { withRope = false } = {}) {
  await workspace.start();
  let interpreter = workspace.python.interpreter || (process.platform === 'win32' ? 'python' : 'python3');
  if (withRope) {
    const tool = await workspace.installTool('pylsp');
    interpreter = path.join(path.dirname(tool.path), process.platform === 'win32' ? 'python.exe' : 'python');
  }
  return runHelper(interpreter, ['-I', '-W', 'ignore', path.join(__dirname, 'python-refactor.py')], { root: workspace.root, sources: workspace.python.sources, ...request });
}

async function typescriptRefactoring(workspace, request) {
  await workspace.installTool('vtsls');
  const library = require.resolve('typescript', { paths: [path.join(workspace.home, 'tools', 'node_modules', '@vtsls', 'language-server'), path.join(workspace.home, 'tools')] });
  return runHelper(process.execPath, [path.join(__dirname, 'typescript-refactor.js')], { library, ...request });
}

/** Writes the files a helper answered with, in the line endings each of them has. */
function writeAnswer(workspace, { files }) {
  return workspace.write(new Map(Object.entries(files).map(([file, text]) => [file, fs.existsSync(file) ? withNewlines(text, readText(file)) : text])));
}

const withWarnings = (text, warnings = []) => [text, ...warnings.map(warning => `Check: ${warning}`)].join('\n');

async function movePath(workspace, from, to) {
  if (!fs.existsSync(from)) throw new Error(`${workspace.display(from)} does not exist`);
  if (fs.existsSync(to)) throw new Error(`${workspace.display(to)} already exists`);
  workspace.writable(from);
  workspace.writable(to);
  await workspace.settle();
  await workspace.indexed;
  const moves = [{ from, to }];
  const { edit, errors } = await workspace.client.invoke('refactor_file_move_edits', { request: workspace.client.requestId(), moves }, PROJECT_WINDOW);
  const python = (await workspace.files())
    .map(file => path.join(workspace.root, file))
    .filter(file => file.endsWith('.py') && (file === from || file.startsWith(from + path.sep)))
    .map(file => [file, path.join(to, path.relative(from, file))]);
  let changed = edit.files.filter(change => change.kind === 'edit').map(change => workspace.display(change.path));
  if (python.length) {
    // The server updates the imports of other languages only.
    const names = python.map(([file]) => (path.basename(file) === '__init__.py' ? path.basename(path.dirname(file)) : path.basename(file, '.py')));
    const answer = await pythonRefactoring(workspace, { action: 'relocate', moves: python, files: await pythonFilesNaming(workspace, names) });
    changed = changed.concat(writeAnswer(workspace, answer));
    await workspace.settle();
  }
  fs.mkdirSync(path.dirname(to), { recursive: true });
  await workspace.client.invoke('refactor_move_files', { moves, edit, label: 'Move' }, PROJECT_WINDOW);
  workspace.lastWrite = Date.now();
  const updated = unique(changed).filter(file => file !== workspace.display(to));
  return withWarnings(`Moved ${workspace.display(from)} to ${workspace.display(to)}${updated.length ? ` and updated ${updated.join(', ')}` : ''}.`, errors);
}

async function rename(workspace, args) {
  const file = workspace.writable(args.relative_path);
  if (!args.name_path) {
    if (/[\\/]/.test(args.new_name)) throw new Error('new_name is a name, not a path; use move to change the folder');
    return movePath(workspace, file, path.join(path.dirname(file), args.new_name));
  }
  const { symbol } = await locate(workspace, file, args.name_path);
  const texts = await renamedTexts(workspace, file, symbol, args);
  const changed = workspace.write(new Map([...texts].map(([name, { text, edits }]) => [name, applyEdits(text, edits)])));
  const count = [...texts.values()].reduce((sum, { edits }) => sum + edits.length, 0);
  const left = await mentions(workspace, symbol.name, new Set());
  return [
    `Renamed ${symbol.path} to ${args.new_name} in ${count} places of ${changed.length} files: ${changed.join(', ')}.`,
    ...(left.length ? [`${left.length} lines still contain the word ${symbol.name}:\n${left.slice(0, USES_SHOWN).join('\n')}`] : [])
  ].join('\n');
}

/**
 * The edits that rename a symbol, by file.
 *
 * The references decide which places change. A language server's own rename adds what a plain replacement would get wrong, such as `{ size }` becoming `{ size: width }`, but it is not enough by itself: the Python one leaves out files it has not read yet.
 */
async function renamedTexts(workspace, file, symbol, { new_name: newName, rename_in_comments: inComments, rename_in_text_occurrences: inText }) {
  const references = [{ file, start: symbol.nameStart }, ...(await referencesTo(workspace, file, symbol))];
  const { edit } = await workspace.withDocument(file, PROJECT_WINDOW, document =>
    workspace.client.invoke('lsp_rename', { request: workspace.client.requestId(), doc: document.id, pos: symbol.nameStart, newName }, PROJECT_WINDOW)
  );
  const files = new Map();
  const entry = name => {
    if (!files.has(name)) {
      workspace.writable(name);
      const text = readText(name);
      files.set(name, { text, positions: new Positions(text), edits: [] });
    }
    return files.get(name);
  };
  const add = (target, start, end, text) => {
    if (!target.edits.some(known => start < known[1] && known[0] < end)) target.edits.push([start, end, text]);
  };
  for (const change of edit.files) {
    if (change.kind !== 'edit') throw new Error(`renaming ${symbol.path} would also ${change.kind} a file; rename the file instead`);
    const target = entry(change.path);
    for (const { range, new_text: text } of change.edits) add(target, target.positions.offset(range.start), target.positions.offset(range.end), text);
  }
  for (const reference of references) {
    const target = entry(reference.file);
    const start = target.positions.offset(reference.start);
    // Where the symbol goes by another name (`import x as y`), the reference has that name and keeps it.
    if (target.text.startsWith(symbol.name, start)) add(target, start, start + symbol.name.length, newName);
  }
  if (inComments) {
    for (const [name, target] of files) {
      const prose = commentsAndStrings(name, target.text);
      for (const at of wordOccurrences(target.text, symbol.name)) if (prose.some(([start, end]) => start <= at && at < end)) add(target, at, at + symbol.name.length, newName);
    }
  }
  if (inText) {
    for (const name of (await workspace.files()).filter(isPlainText).map(relative => path.join(workspace.root, relative))) {
      const found = wordOccurrences(readText(name), symbol.name);
      for (const at of found) add(entry(name), at, at + symbol.name.length, newName);
    }
  }
  return new Map([...files].filter(([, { edits }]) => edits.length));
}

/** Restores what TypeScript's own move changes besides moving: the formatting of the code, and the quotes of the imports it adds. */
async function tidyMovedCode(workspace, before, target, symbol, original, comments) {
  const quote = text => /(?:from|import)\s+(['"])/.exec(text)?.[1];
  const usual = quote([...before.values()].join('\n')) || "'";
  const texts = new Map();
  for (const [file, old] of before) {
    const text = readText(file);
    if (text === old) continue;
    const known = new Set(old.split('\n'));
    const wanted = quote(old) || usual;
    texts.set(
      file,
      text
        .split('\n')
        .map(line => (known.has(line) || !/^import\b/.test(line) ? line : line.replace(/(['"])([^'"]*)\1/, `${wanted}$2${wanted}`)))
        .join('\n')
    );
  }
  workspace.write(texts);
  const { symbols, positions } = await symbolsOf(workspace, target);
  const moved = symbols.find(candidate => candidate.name === symbol.name && candidate.kind === symbol.kind);
  if (moved) {
    const start = positions.offset(moved.range.start);
    const exported = positions.slice(moved.range).startsWith('export ') && !original.startsWith('export ');
    let lead = positions.text.slice(0, start);
    if (comments.trim() && lead.trimEnd().endsWith(comments.trim())) {
      const rest = lead.trimEnd().slice(0, -comments.trim().length).trimEnd();
      lead = `${rest}${rest ? '\n\n' : ''}${comments}`;
    }
    const text = `${lead}${exported ? 'export ' : ''}${original}${positions.text.slice(positions.offset(moved.range.end))}`;
    workspace.write(new Map([[target, `${text.trimEnd()}\n`]]));
  }
  return unique([...texts.keys(), target]).map(file => workspace.display(file));
}

async function moveScriptSymbol(workspace, file, symbol, positions, target) {
  const references = await referencesTo(workspace, file, symbol);
  const before = new Map(unique([file, target, ...references.map(reference => reference.file)]).map(name => [name, fs.existsSync(name) ? readText(name) : '']));
  const start = positions.offset(symbol.range.start);
  const comments = positions.text.slice(leadStart(positions, symbol), start);
  await workspace.withDocument(file, PROJECT_WINDOW, async document => {
    const { actions } = await workspace.client.invoke(
      'lsp_code_action_query',
      { request: workspace.client.requestId(), doc: document.id, range: { start: symbol.nameStart, end: symbol.nameStart }, only: ['refactor.move'] },
      PROJECT_WINDOW
    );
    const action = actions.find(candidate => candidate.kind === 'refactor.move.file' && !candidate.disabledReason);
    if (!action) throw new Error(`${symbol.path} cannot be moved; only top-level symbols can`);
    const command = { ...action.command, arguments: [...action.command.arguments, target] };
    await workspace.client.invoke('lsp_execute_code_action', { request: workspace.client.requestId(), doc: document.id, action: { ...action, command }, answers: [] }, PROJECT_WINDOW);
  });
  workspace.lastWrite = Date.now();
  if (readText(file) === before.get(file)) throw new Error('the language server moved nothing');
  const files = await tidyMovedCode(workspace, before, target, symbol, positions.slice(symbol.range), comments);
  return `Moved ${symbol.path} to ${workspace.display(target)}; changed ${files.join(', ')}.`;
}

async function move(workspace, { relative_path: relative, name_path: namePath, target_relative_path: targetPath, target_parent_name_path: targetParent }) {
  const file = workspace.writable(relative);
  if (targetParent) throw new Error('moving a symbol into another symbol is not supported; move it to the top level of a file');
  if (!targetPath) throw new Error('target_relative_path is missing');
  const target = workspace.writable(targetPath);
  const isFolder = fs.existsSync(target) && fs.statSync(target).isDirectory();
  if (!namePath) return movePath(workspace, file, isFolder || !path.extname(target) ? path.join(target, path.basename(file)) : target);
  if (isFolder) throw new Error(`${targetPath} is a folder; name the file the symbol goes to`);
  if (target === file) throw new Error('the symbol is already in that file');
  const { symbol, positions } = await locate(workspace, file, namePath);
  if (symbol.parent) throw new Error(`${symbol.path} is not at the top level of its file; only top-level symbols can be moved`);
  if (PYTHON.test(file) && PYTHON.test(target)) {
    const answer = await pythonRefactoring(workspace, { action: 'move', path: file, target, name: symbol.name, files: await pythonFilesNaming(workspace, [symbol.name]) });
    return withWarnings(`Moved ${symbol.path} to ${workspace.display(target)}; changed ${writeAnswer(workspace, answer).join(', ')}.`, answer.warnings);
  }
  if (TYPESCRIPT.test(file) && TYPESCRIPT.test(target)) return moveScriptSymbol(workspace, file, symbol, positions, target);
  throw new Error(`moving symbols is supported for Python, TypeScript and JavaScript, not for ${path.extname(file) || 'this file'}`);
}

/** Whether a position is inside an import statement, which stops mattering once the symbol it imports is gone. A re-export counts as a use. */
function isImport(file, positions, start) {
  if (path.basename(file) === '__init__.py') return false;
  const pattern = PYTHON.test(file) ? PYTHON_IMPORT : TYPESCRIPT.test(file) ? SCRIPT_IMPORT : null;
  if (!pattern) return false;
  const offset = positions.offset(start);
  return [...positions.text.matchAll(pattern)].some(match => match.index <= offset && offset < match.index + match[0].length);
}

/** Collects what goes when a symbol is deleted, asking for the uses of every symbol at most once. */
class Deletion {
  constructor(workspace) {
    this.workspace = workspace;
    this.symbols = new Map();
    this.sources = new Map();
    this.uses = new Map();
  }

  key(file, symbol) {
    return `${file}\0${symbol.path}`;
  }

  async source(file) {
    if (!this.sources.has(file)) this.sources.set(file, await symbolsOf(this.workspace, file));
    return this.sources.get(file);
  }

  async usesOf(file, symbol) {
    const key = this.key(file, symbol);
    if (!this.uses.has(key)) {
      const references = await referencesTo(this.workspace, file, symbol);
      const uses = [];
      for (const reference of references) {
        const { positions, symbols } = await this.source(reference.file).catch(() => ({ positions: new Positions(readText(reference.file)), symbols: [] }));
        uses.push({ ...reference, isImport: isImport(reference.file, positions, reference.start), owner: containing(symbols, reference.start) });
      }
      this.uses.set(key, uses);
    }
    return this.uses.get(key);
  }

  isGone(file, owner) {
    for (let symbol = owner; symbol; symbol = symbol.parent) if (this.symbols.has(this.key(file, symbol))) return true;
    return false;
  }

  /** The uses of a symbol that would be left dangling. */
  async remainingUses(file, symbol) {
    return (await this.usesOf(file, symbol)).filter(use => !use.isImport && !this.isGone(use.file, use.owner));
  }

  add(file, symbol) {
    this.symbols.set(this.key(file, symbol), { file, symbol });
  }

  /** Whether something the project's code does not show may call an unreferenced symbol: the runtime a program's `main`, a framework what is decorated, exported or overridden for it. */
  async isCalledFromOutside(file, symbol) {
    const { positions } = await this.source(file);
    const lead = positions.text.slice(leadStart(positions, symbol), positions.offset(symbol.nameStart));
    if (!symbol.parent && !symbol.receiver && /^(?:main|init)$/.test(symbol.name) && symbol.kind === 'function') return true;
    const decorators = lead.match(/^[ \t]*@[\w.]+/gm) || [];
    const isRegistered = decorators.some(decorator => !PASSIVE_DECORATORS.test(decorator.trim()));
    const isExported = TYPESCRIPT.test(file) && /(?:^|\n)[ \t]*export\b/.test(lead);
    const isOverride = symbol.parent?.kind === 'class' && /\bclass\s+[\w$]+\s*(?:\(\s*[^)\s]|(?:<[^{]*>)?\s*(?:extends|implements)\b)/.test(positions.slice(symbol.parent.range));
    return (isRegistered || isExported || isOverride) && !(await this.usesOf(file, symbol)).length;
  }

  /** Adds the functions and classes that use the symbol when nothing else uses them; gives up on all of them as soon as one use has to stay. */
  async addDeadUsers(file, symbol) {
    const added = [];
    const queue = [{ file, symbol }];
    for (let next = queue.shift(); next; next = queue.shift()) {
      for (const use of await this.remainingUses(next.file, next.symbol)) {
        const { owner } = use;
        if (!owner || (await this.isCalledFromOutside(use.file, owner))) {
          added.forEach(entry => this.symbols.delete(this.key(entry.file, entry.symbol)));
          return;
        }
        this.add(use.file, owner);
        added.push({ file: use.file, symbol: owner });
        queue.push({ file: use.file, symbol: owner });
      }
    }
  }

  /** Adds the symbols of the same files that only the deleted ones used. */
  async addOrphans() {
    for (let grown = true; grown;) {
      grown = false;
      for (const { file, symbol } of [...this.symbols.values()]) {
        const { positions, symbols } = await this.source(file);
        const words = new Set(positions.slice(symbol.range).match(/[\p{L}\p{N}_$]+/gu));
        for (const candidate of flatten(symbols)) {
          const sibling = !candidate.parent || candidate.parent.kind === 'class';
          if (!sibling || !words.has(candidate.name) || this.isGone(file, candidate) || flatten(candidate.children).includes(symbol)) continue;
          const uses = await this.usesOf(file, candidate);
          if (!uses.length || (await this.remainingUses(file, candidate)).length) continue;
          this.add(file, candidate);
          grown = true;
        }
      }
    }
  }

  /** The new text of every file symbols are deleted from. */
  async texts() {
    const byFile = new Map();
    for (const { file, symbol } of this.symbols.values()) {
      if (symbol.parent && this.isGone(file, symbol.parent)) continue;
      byFile.set(file, [...(byFile.get(file) || []), symbol]);
    }
    const texts = new Map();
    for (const [file, symbols] of byFile) {
      const { positions } = await this.source(file);
      texts.set(file, applyEdits(positions.text, joined(symbols.map(symbol => removal(file, positions, symbol, symbols)))));
    }
    return texts;
  }
}

/** Joins removals that touch: neighbours that both go each take the blank lines between them. */
function joined(edits) {
  const result = [];
  for (const [start, end, text] of [...edits].sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
    const last = result[result.length - 1];
    if (last && start < last[1]) result[result.length - 1] = [last[0], Math.max(last[1], end), last[2] || text];
    else result.push([start, end, text]);
  }
  return result;
}

/** The edit that removes a symbol with the comments above it and the blank lines that set it apart. */
function removal(file, positions, symbol, removed) {
  const { text } = positions;
  const start = leadStart(positions, symbol);
  const end = positions.offset({ line: symbol.range.end.line + 1, col: 0 });
  const siblings = symbol.parent?.children || [];
  const inside = text.slice(positions.offset(symbol.range.start) - symbol.range.start.col, positions.offset(symbol.range.start));
  if (PYTHON.test(file) && symbol.parent && siblings.every(sibling => removed.includes(sibling))) {
    // A Python class or function cannot be left without a body.
    return symbol === siblings[siblings.length - 1] ? [start, end, `${inside}pass\n`] : [start, end, ''];
  }
  const after = /^(?:[ \t]*\r?\n)*/.exec(text.slice(end))[0];
  const last = !text.slice(end + after.length).trim() || /^[ \t]*[}\])]/.test(text.slice(end + after.length));
  if (!last) return [start, end + after.length, ''];
  const blank = /(?:(?<=\n)[ \t]*\r?\n)*$/.exec(text.slice(0, start))[0];
  return [start - blank.length, last && !text.slice(end).trim() ? text.length : end, ''];
}

/** Drops the imports of the deleted symbols and those only they needed. */
async function cleanImports(workspace, deletion, texts) {
  const deleted = [...deletion.symbols.values()].filter(({ symbol }) => !symbol.parent);
  const files = Object.fromEntries(texts);
  const python = Object.fromEntries(Object.entries(files).filter(([file]) => PYTHON.test(file)));
  if (Object.keys(python).length) {
    const names = deleted.filter(({ file }) => PYTHON.test(file)).map(({ file, symbol }) => [file, symbol.name]);
    const answer = await pythonRefactoring(workspace, {
      action: 'clean',
      texts: python,
      names,
      files: await pythonFilesNaming(
        workspace,
        names.map(([, name]) => name)
      )
    });
    Object.assign(files, answer.files);
  }
  const scripts = Object.fromEntries(Object.entries(files).filter(([file]) => TYPESCRIPT.test(file)));
  if (Object.keys(scripts).length) {
    const references = [];
    for (const { file, symbol } of deleted.filter(entry => TYPESCRIPT.test(entry.file))) {
      for (const use of await deletion.usesOf(file, symbol)) {
        if (use.isImport) references.push({ file: use.file, offset: (await deletion.source(use.file)).positions.offset(use.start) });
      }
    }
    Object.assign(files, (await typescriptRefactoring(workspace, { action: 'clean', texts: scripts, references })).files);
  }
  return { files };
}

/** Drops the imports a deletion left unused, which Go refuses to compile. */
async function organizeGoImports(workspace, file) {
  await workspace.useLanguageServer(file);
  await workspace.settle();
  await runCodeAction(workspace, file, { line: 0, col: 0 }, 'source.organizeImports');
}

async function safeDelete(workspace, { relative_path: relative, name_path: namePath, delete_even_if_used: force, propagate }) {
  const file = workspace.writable(relative);
  if (!namePath) return deletePath(workspace, file, force);
  const { symbol } = await locate(workspace, file, namePath);
  const deletion = new Deletion(workspace);
  deletion.add(file, symbol);
  if (propagate) await deletion.addDeadUsers(file, symbol);
  const uses = await deletion.remainingUses(file, symbol);
  const list = unique(uses.map(use => `  ${place(workspace, use)}${use.owner ? ` in ${use.owner.path}` : ''}`));
  const shown = `${list.slice(0, USES_SHOWN).join('\n')}${list.length > USES_SHOWN ? `\n  … and ${list.length - USES_SHOWN} more` : ''}`;
  if (uses.length && !force) throw new Error(`${symbol.path} is still used, nothing was deleted:\n${shown}`);
  if (propagate) await deletion.addOrphans();
  const answer = await cleanImports(workspace, deletion, await deletion.texts());
  const changed = writeAnswer(workspace, answer);
  for (const name of Object.keys(answer.files).filter(edited => /\.go$/.test(edited))) await organizeGoImports(workspace, name);
  const gone = [...deletion.symbols.values()].map(entry => `${describe(entry.symbol)} of ${workspace.display(entry.file)}`);
  const words = symbol.parent ? [] : await mentions(workspace, symbol.name, new Set());
  return [
    `Deleted ${gone.join(', ')}; changed ${changed.join(', ')}.`,
    ...(uses.length ? [`These uses are left and need fixing:\n${shown}`] : []),
    ...(words.length ? [`${words.length} lines still contain the word ${symbol.name}:\n${words.slice(0, USES_SHOWN).join('\n')}`] : [])
  ].join('\n');
}

/** The places outside `paths` that import one of these files. */
async function importersOf(workspace, paths) {
  const python = paths.filter(file => PYTHON.test(file));
  const scripts = paths.filter(file => TYPESCRIPT.test(file));
  const found = [];
  if (python.length) {
    const leaves = python.map(file => (path.basename(file) === '__init__.py' ? path.basename(path.dirname(file)) : path.basename(file).replace(PYTHON, '')));
    const { importers } = await pythonRefactoring(workspace, { action: 'importers', paths: python, files: await pythonFilesNaming(workspace, leaves) });
    found.push(...importers.map(({ file, line }) => ({ file, start: { line: line - 1, col: 0 } })));
  }
  for (const file of scripts) {
    await workspace.ask('get_symbol_info', file, { line: 0, col: 0 }).catch(() => {});
    const locations = await workspace.withDocument(file, PROJECT_WINDOW, document =>
      workspace.client.invoke('lsp_file_references', { request: workspace.client.requestId(), doc: document.id }, PROJECT_WINDOW)
    );
    found.push(...locations.map(location => ({ file: location.path, start: location.range.start })));
  }
  for (const file of paths.filter(name => !PYTHON.test(name) && !TYPESCRIPT.test(name))) {
    const { symbols } = await symbolsOf(workspace, file).catch(() => ({ symbols: [] }));
    for (const symbol of symbols) found.push(...(await referencesTo(workspace, file, symbol).catch(() => [])));
  }
  return found.filter(({ file }) => !paths.includes(file));
}

async function deletePath(workspace, target, force) {
  if (!fs.existsSync(target)) throw new Error(`${workspace.display(target)} does not exist`);
  if (target === workspace.root) throw new Error('that is the project itself');
  await workspace.settle();
  const inside = (await workspace.files()).map(file => path.join(workspace.root, file)).filter(file => file === target || file.startsWith(target + path.sep));
  const uses = unique((await importersOf(workspace, inside)).map(use => `  ${place(workspace, use)}`));
  if (uses.length && !force) throw new Error(`${workspace.display(target)} is still used, nothing was deleted:\n${uses.slice(0, USES_SHOWN).join('\n')}`);
  await workspace.client.invoke('fs_delete', { path: target, permanently: false }, PROJECT_WINDOW);
  workspace.lastWrite = Date.now();
  return [`Moved ${workspace.display(target)} to the trash.`, ...(uses.length ? [`These uses are left and need fixing:\n${uses.slice(0, USES_SHOWN).join('\n')}`] : [])].join('\n');
}

async function inline(workspace, { name_path: namePath, relative_path: relative, keep_definition: keep = false }) {
  const file = workspace.writable(relative);
  const { symbol, positions } = await locate(workspace, file, namePath);
  const offset = positions.offset(symbol.nameStart);
  if (!PYTHON.test(file) && !TYPESCRIPT.test(file)) return inlineWithServer(workspace, file, symbol);
  const references = [];
  for (const { file: name, start } of await referencesTo(workspace, file, symbol))
    references.push({ file: name, line: start.line + 1, column: start.col, offset: new Positions(readText(name)).offset(start) });
  const answer = await (PYTHON.test(file)
    ? inlinePython(workspace, file, symbol, positions, { keep, references })
    : typescriptRefactoring(workspace, { action: 'inline', path: file, offset, keep, references }));
  return withWarnings(`Inlined ${symbol.path}; changed ${writeAnswer(workspace, answer).join(', ')}.`, answer.warnings);
}

async function inlinePython(workspace, file, symbol, positions, request) {
  const line = symbol.nameStart.line + 1;
  try {
    return await pythonRefactoring(workspace, { action: 'inline', path: file, name: symbol.name, line, ...request });
  } catch (error) {
    if (error.message !== 'SEVERAL_STATEMENTS') throw error;
  }
  const lead = positions.text.slice(0, positions.offset(symbol.nameStart)).replace(/\r\n/g, '\n');
  const calls = request.references
    .map(reference => ({ ...reference, positions: new Positions(readText(reference.file)) }))
    .filter(reference => !isImport(reference.file, reference.positions, { line: reference.line - 1, col: reference.column }));
  // rope counts characters, not UTF-16 units.
  return pythonRefactoring(
    workspace,
    { action: 'inline_body', path: file, offset: [...lead].length, keep: request.keep, references: calls.map(({ file: name, line: at }) => ({ file: name, line: at })) },
    { withRope: true }
  );
}

// Language servers such as rust-analyzer offer this themselves, for the definition and all its callers at once.
/** Runs the first action of a kind the language server offers at a place, and saves the file. Answers whether there was one. */
async function runCodeAction(workspace, file, position, kind) {
  const isDone = await workspace.withDocument(file, PROJECT_WINDOW, async document => {
    const query = { request: workspace.client.requestId(), doc: document.id, range: { start: position, end: position }, only: [kind] };
    const { actions } = await workspace.client.invoke('lsp_code_action_query', query, PROJECT_WINDOW);
    const action = actions.find(candidate => !candidate.disabledReason);
    if (!action) return false;
    await workspace.client.invoke('lsp_execute_code_action', { request: workspace.client.requestId(), doc: document.id, action, answers: [] }, PROJECT_WINDOW);
    await workspace.client.invoke('doc_save', { doc: document.id }, PROJECT_WINDOW).catch(() => {});
    return true;
  });
  workspace.lastWrite = Date.now();
  return isDone;
}

async function inlineWithServer(workspace, file, symbol) {
  await workspace.ask('get_symbol_info', file, symbol.nameStart).catch(() => {});
  const before = readText(file);
  if (!(await runCodeAction(workspace, file, symbol.nameStart, 'refactor.inline'))) throw new Error(`the language server cannot inline ${symbol.path}`);
  if (readText(file) === before) throw new Error(`the language server did not inline ${symbol.path}`);
  return `Inlined ${symbol.path}.`;
}

module.exports = { inline, move, rename, safeDelete };
