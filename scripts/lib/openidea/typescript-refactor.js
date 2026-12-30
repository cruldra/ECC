'use strict';

/**
 * Works out refactorings of TypeScript and JavaScript files on their syntax trees, and prints the new text of the changed files without writing any.
 *
 * Reads one JSON request from standard input: `library` (the path of [typescript](https://github.com/microsoft/TypeScript)), `references` (`{file, offset}` of uses of the symbol) and `action`:
 *
 * - `inline`: replaces the uses of the function or constant whose name is at `offset` of `path` with its body, and removes it unless `keep` is set
 * - `clean`: after symbols were deleted, drops the imports of them, given as `references`, and the ones only they used; `texts` holds the new text of the files they were in
 *
 * Answers `{files: {path: new text}}`, or `{error: reason}`.
 */

const fs = require('fs');
const path = require('path');

const request = JSON.parse(fs.readFileSync(0, 'utf8'));
const ts = require(request.library);
const { SyntaxKind } = ts;

class RefactoringError extends Error {}

const parsed = new Map();

function parse(file, text = fs.readFileSync(file, 'utf8')) {
  const key = `${file}\0${text}`;
  if (!parsed.has(key)) parsed.set(key, ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true));
  return parsed.get(key);
}

function nodeAt(source, offset) {
  let found = source;
  const visit = node => {
    if (node.getStart(source) <= offset && offset < node.getEnd()) {
      found = node;
      ts.forEachChild(node, visit);
    }
  };
  ts.forEachChild(source, visit);
  return found;
}

const where = (source, node) => `${source.fileName}:${source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1}`;

function walk(node, visit) {
  visit(node);
  ts.forEachChild(node, child => walk(child, visit));
}

/** The names a piece of code takes from outside of it. */
function freeNames(node) {
  const bound = new Set();
  const used = new Map();
  walk(node, current => {
    if (ts.isIdentifier(current)) {
      const { parent } = current;
      const isName =
        (ts.isPropertyAccessExpression(parent) && parent.name === current) ||
        (ts.isQualifiedName(parent) && parent.right === current) ||
        ((ts.isPropertyAssignment(parent) || ts.isMethodDeclaration(parent) || ts.isPropertySignature(parent) || ts.isJsxAttribute(parent)) && parent.name === current) ||
        (ts.isBindingElement(parent) && parent.propertyName === current);
      const declares =
        (ts.isVariableDeclaration(parent) ||
          ts.isParameter(parent) ||
          ts.isBindingElement(parent) ||
          ts.isFunctionDeclaration(parent) ||
          ts.isFunctionExpression(parent) ||
          ts.isTypeParameterDeclaration(parent)) &&
        parent.name === current;
      if (declares) bound.add(current.text);
      else if (!isName) used.set(current.text, [...(used.get(current.text) || []), current]);
    }
  });
  for (const name of bound) used.delete(name);
  return used;
}

const SIMPLE = new Set(
  [
    'Identifier',
    'StringLiteral',
    'NoSubstitutionTemplateLiteral',
    'NumericLiteral',
    'BigIntLiteral',
    'RegularExpressionLiteral',
    'TrueKeyword',
    'FalseKeyword',
    'NullKeyword',
    'ThisKeyword',
    'CallExpression',
    'PropertyAccessExpression',
    'ElementAccessExpression',
    'ParenthesizedExpression',
    'ArrayLiteralExpression',
    'TemplateExpression',
    'NonNullExpression',
    'JsxElement',
    'JsxSelfClosingElement',
    'JsxFragment'
  ].map(name => SyntaxKind[name])
);

/** Whether an expression can take the place of `node` without parentheses around it. */
function fits(expression, node) {
  if (SIMPLE.has(expression.kind)) return true;
  const { parent } = node;
  const startsStatement = ts.isExpressionStatement(parent) || (ts.isArrowFunction(parent) && parent.body === node);
  if (startsStatement) return expression.kind !== SyntaxKind.ObjectLiteralExpression && expression.kind !== SyntaxKind.FunctionExpression;
  return (
    ((ts.isVariableDeclaration(parent) || ts.isPropertyAssignment(parent) || ts.isPropertyDeclaration(parent)) && parent.initializer === node) ||
    ts.isReturnStatement(parent) ||
    ts.isParenthesizedExpression(parent) ||
    ts.isTemplateSpan(parent) ||
    ts.isJsxExpression(parent) ||
    ((ts.isCallExpression(parent) || ts.isNewExpression(parent)) && parent.expression !== node)
  );
}

function readDefinition(source, offset) {
  const name = nodeAt(source, offset);
  const declaration = name.parent;
  if (ts.isFunctionDeclaration(declaration) && declaration.name === name) return { name: name.text, statement: declaration, body: functionBody(declaration, source) };
  if (ts.isVariableDeclaration(declaration) && declaration.name === name) {
    const list = declaration.parent;
    if (!(list.flags & ts.NodeFlags.Const)) throw new RefactoringError(`${name.text} is not a const, so its value may change`);
    if (list.declarations.length > 1) throw new RefactoringError(`${name.text} is declared together with other names`);
    if (!declaration.initializer) throw new RefactoringError(`${name.text} has no value`);
    const { initializer } = declaration;
    const isFunction = ts.isArrowFunction(initializer) || ts.isFunctionExpression(initializer);
    return { name: name.text, statement: list.parent, ...(isFunction ? { body: functionBody(initializer, source) } : { value: initializer }) };
  }
  throw new RefactoringError('only functions and constants can be inlined');
}

/** The parameters of a function and the one expression it evaluates. */
function functionBody(node, source) {
  if (node.asteriskToken || node.modifiers?.some(modifier => modifier.kind === SyntaxKind.AsyncKeyword)) throw new RefactoringError('async functions and generators cannot be inlined');
  const parameters = node.parameters.map(parameter => {
    if (!ts.isIdentifier(parameter.name) || parameter.dotDotDotToken) throw new RefactoringError('a function with rest or destructured parameters cannot be inlined');
    return { name: parameter.name.text, initializer: parameter.initializer };
  });
  let expression = node.body;
  if (!expression) throw new RefactoringError('the function has no body');
  let returns = true;
  if (ts.isBlock(expression)) {
    const [statement, ...rest] = expression.statements;
    if (rest.length || !statement || !(ts.isReturnStatement(statement) || ts.isExpressionStatement(statement)) || !statement.expression) {
      throw new RefactoringError('only a function whose body is one return or one expression can be inlined');
    }
    returns = ts.isReturnStatement(statement);
    ({ expression } = statement);
  }
  walk(expression, current => {
    if (current.kind === SyntaxKind.ThisKeyword || (ts.isIdentifier(current) && current.text === 'arguments')) throw new RefactoringError(`the function uses ${current.getText(source)}`);
  });
  for (const parameter of node.typeParameters || []) {
    if (freeNames(expression).has(parameter.name.text)) throw new RefactoringError(`the body uses the type parameter ${parameter.name.text}`);
  }
  return { parameters, expression, returns, source, defaults: [] };
}

/** The text of a node with some of the nodes inside it replaced; `replace` returns the new text of a node, or `undefined` to keep it. */
function rewrite(source, node, replace) {
  const replacement = replace(node);
  if (replacement !== undefined) return replacement;
  let text = '';
  let at = node.getStart(source);
  ts.forEachChild(node, child => {
    const start = child.getStart(source);
    if (start < at) return;
    text += source.text.slice(at, start) + rewrite(source, child, replace);
    at = child.getEnd();
  });
  return text + source.text.slice(at, node.getEnd());
}

const wrap = (text, expression, node) => (fits(expression, node) ? text : `(${text})`);

function inlineCall(source, call, { parameters, expression, returns, source: origin, defaults }, replace) {
  if (!returns && !ts.isExpressionStatement(call.parent)) throw new RefactoringError(`${where(source, call)} uses the result of a function that returns nothing`);
  if (call.arguments.some(ts.isSpreadElement)) throw new RefactoringError(`${where(source, call)} spreads its arguments`);
  const uses = freeNames(expression);
  const values = new Map(
    parameters.map(({ name, initializer }, index) => {
      const argument = call.arguments[index];
      const count = uses.get(name)?.length || 0;
      if (argument && count !== 1 && !SIMPLE.has(argument.kind)) throw new RefactoringError(`${where(source, argument)} passes an expression for ${name}, which the function uses ${count} times`);
      if (argument && count !== 1 && ts.isCallExpression(argument)) throw new RefactoringError(`${where(source, argument)} passes a call for ${name}, which the function uses ${count} times`);
      if (argument) {
        const text = replace(argument);
        // An argument that is itself a use turns into the inlined expression, which may need parentheses the call did not.
        return [name, text === undefined ? { text: rewrite(source, argument, replace), expression: argument } : { text, expression }];
      }
      if (initializer && count) defaults.push(initializer);
      return [name, initializer ? { text: initializer.getText(origin), expression: initializer } : { text: 'undefined', expression: { kind: SyntaxKind.Identifier } }];
    })
  );
  const text = rewrite(origin, expression, node => {
    if (!ts.isIdentifier(node) || !values.has(node.text) || !uses.get(node.text)?.includes(node)) return undefined;
    const value = values.get(node.text);
    if (ts.isShorthandPropertyAssignment(node.parent)) return `${node.text}: ${value.text}`;
    return wrap(value.text, value.expression, node);
  });
  return wrap(text, expression, call);
}

function specifierOf(node) {
  const { parent } = node;
  return ts.isImportSpecifier(parent) || ts.isExportSpecifier(parent) || ts.isImportClause(parent) ? parent : null;
}

const lineEnd = (text, at) => {
  const newline = text.indexOf('\n', at);
  return newline < 0 ? text.length : newline + 1;
};

/** The edit that removes a statement with the comments above it, and one blank line of the two it leaves. */
function removeStatement(source, statement) {
  const { text } = source;
  const comments = ts.getLeadingCommentRanges(text, statement.getFullStart()) || [];
  const attached = comments.filter(comment => !/\n[ \t]*\r?\n/.test(text.slice(comment.end, statement.getStart(source))));
  const start = attached.length && statement !== source.statements[0] ? attached[0].pos : statement.getStart(source);
  let end = lineEnd(text, statement.getEnd());
  const blank = /^[ \t]*\r?\n/.exec(text.slice(end));
  if (blank) end += blank[0].length;
  return [text.lastIndexOf('\n', start - 1) + 1, end, ''];
}

/** The edits that remove names from import declarations, and the declarations left without any. */
function dropImports(source, specifiers) {
  const edits = [];
  const declarations = new Map();
  for (const specifier of specifiers) {
    let declaration = specifier;
    while (!ts.isImportDeclaration(declaration)) declaration = declaration.parent;
    declarations.set(declaration, [...(declarations.get(declaration) || []), specifier]);
  }
  for (const [declaration, dropped] of declarations) {
    const { importClause } = declaration;
    const named = importClause.namedBindings && ts.isNamedImports(importClause.namedBindings) ? importClause.namedBindings : null;
    const kept = named ? named.elements.filter(element => !dropped.includes(element)) : [];
    const keepsDefault = importClause.name && !dropped.includes(importClause);
    const keepsNamespace = importClause.namedBindings && ts.isNamespaceImport(importClause.namedBindings) && !dropped.includes(importClause.namedBindings);
    if (!kept.length && !keepsDefault && !keepsNamespace) {
      edits.push([declaration.getStart(source), lineEnd(source.text, declaration.getEnd()), '']);
    } else if (named && kept.length !== named.elements.length) {
      if (!kept.length) edits.push([importClause.name.getEnd(), named.getEnd(), '']);
      else {
        const multiline = named.getText(source).includes('\n');
        const names = kept.map(element => element.getText(source));
        edits.push([
          named.getStart(source),
          named.getEnd(),
          multiline ? `{\n${names.map(name => `  ${name}`).join(',\n')}${named.elements.hasTrailingComma ? ',' : ''}\n}` : `{ ${names.join(', ')} }`
        ]);
      }
    }
  }
  return edits;
}

function importedNames(source) {
  const names = new Map();
  for (const declaration of source.statements.filter(ts.isImportDeclaration)) {
    const { importClause, moduleSpecifier } = declaration;
    if (!importClause) continue;
    const add = (name, node, spelled) => names.set(name, { node, module: moduleSpecifier.text, spelled });
    if (importClause.name) add(importClause.name.text, importClause, { default: importClause.name.text });
    const bindings = importClause.namedBindings;
    if (bindings && ts.isNamespaceImport(bindings)) add(bindings.name.text, bindings, { namespace: bindings.name.text });
    for (const element of bindings && ts.isNamedImports(bindings) ? bindings.elements : []) add(element.name.text, element, { named: element.getText(source) });
  }
  return names;
}

function declaredNames(source) {
  const names = new Map();
  for (const statement of source.statements) {
    const exported = Boolean(statement.modifiers?.some(modifier => modifier.kind === SyntaxKind.ExportKeyword));
    if (ts.isVariableStatement(statement)) statement.declarationList.declarations.forEach(({ name }) => ts.isIdentifier(name) && names.set(name.text, exported));
    else if (statement.name && ts.isIdentifier(statement.name)) names.set(statement.name.text, exported);
  }
  return names;
}

/** The import statements another file needs before it can hold the inlined code. */
function neededImports(origin, target, names, moduleOfOrigin) {
  const imports = importedNames(origin);
  const declared = declaredNames(origin);
  const present = importedNames(target);
  const taken = declaredNames(target);
  const statements = [];
  for (const name of names) {
    const source = imports.get(name);
    if (!source && !declared.has(name)) continue;
    let module = moduleOfOrigin;
    if (source) {
      module = source.module;
      if (module.startsWith('.')) {
        const moved = path
          .relative(path.dirname(target.fileName), path.resolve(path.dirname(origin.fileName), module))
          .split(path.sep)
          .join('/');
        module = moved.startsWith('.') ? moved : `./${moved}`;
      }
    } else if (!declared.get(name)) {
      throw new RefactoringError(`the body uses ${name}, which ${origin.fileName} does not export to ${target.fileName}`);
    }
    if (present.has(name) && (present.get(name).module === module || present.get(name).module === moduleOfOrigin)) continue;
    if (present.has(name) || taken.has(name)) throw new RefactoringError(`${target.fileName} already uses the name ${name} for something else`);
    const spelled = source?.spelled || { named: name };
    const clause = spelled.default || (spelled.namespace ? `* as ${spelled.namespace}` : `{ ${spelled.named} }`);
    const quote = /from\s+"/.test(target.text) ? '"' : "'";
    statements.push(`import ${clause} from ${quote}${module}${quote};\n`);
  }
  return statements;
}

function apply(text, edits) {
  return [...edits].sort((a, b) => b[0] - a[0] || b[1] - a[1]).reduce((result, [start, end, replacement]) => result.slice(0, start) + replacement + result.slice(end), text);
}

function inline({ path: file, offset, keep, references }) {
  const origin = parse(file);
  const definition = readDefinition(origin, offset);
  const free = [...freeNames(definition.value || definition.body.expression).keys()].filter(name => !definition.body?.parameters.some(parameter => parameter.name === name));
  if (free.includes(definition.name)) throw new RefactoringError(`${definition.name} calls itself`);
  const byFile = new Map();
  for (const reference of references) byFile.set(reference.file, [...(byFile.get(reference.file) || []), reference.offset]);
  if (!byFile.has(file)) byFile.set(file, []);
  const files = {};
  for (const [target, offsets] of byFile) {
    const source = parse(target);
    if (definition.body) definition.body.defaults.length = 0;
    const targets = new Map();
    const specifiers = [];
    for (const node of offsets.map(at => nodeAt(source, at))) {
      const specifier = specifierOf(node);
      if (specifier) {
        if (ts.isExportSpecifier(specifier)) throw new RefactoringError(`${where(source, node)} exports ${definition.name}`);
        specifiers.push(specifier);
        continue;
      }
      const used = ts.isPropertyAccessExpression(node.parent) && node.parent.name === node ? node.parent : node;
      if (definition.value) targets.set(used, used);
      else if (ts.isCallExpression(used.parent) && used.parent.expression === used) targets.set(used.parent, used.parent);
      else throw new RefactoringError(`${where(source, node)} uses ${definition.name} without calling it`);
    }
    const replace = node => {
      if (!targets.has(node)) return undefined;
      if (!definition.value) return inlineCall(source, node, definition.body, replace);
      const text = definition.value.getText(origin);
      if (ts.isShorthandPropertyAssignment(node.parent)) return `${node.text}: ${text}`;
      return wrap(text, definition.value, node);
    };
    const outermost = [...targets.keys()].filter(node => {
      for (let { parent } = node; parent; parent = parent.parent) if (targets.has(parent)) return false;
      return true;
    });
    const edits = outermost.map(node => [node.getStart(source), node.getEnd(), rewrite(source, node, replace)]);
    if (specifiers.length && !(keep && !targets.size)) edits.push(...dropImports(source, specifiers));
    if (target === file) {
      if (!keep) edits.push(removeStatement(source, definition.statement));
    } else if (targets.size) {
      const imported = specifiers[0] || [...importedNames(source).values()].find(({ module }) => module.startsWith('.'))?.node;
      let declaration = imported;
      while (declaration && !ts.isImportDeclaration(declaration)) declaration = declaration.parent;
      const names = new Set([...free, ...(definition.body?.defaults || []).flatMap(initializer => [...freeNames(initializer).keys()])]);
      const statements = neededImports(origin, source, names, declaration?.moduleSpecifier.text);
      const at = declaration ? declaration.getStart(source) : 0;
      if (statements.length) edits.push([at, at, statements.join('')]);
    }
    if (edits.length) files[target] = apply(source.text, edits);
  }
  return files;
}

function clean({ texts, references }) {
  const files = {};
  for (const [file, text] of Object.entries(texts)) {
    const before = freeNames(parse(file));
    const source = parse(file, text);
    const left = new Set();
    walk(source, node => {
      if (ts.isIdentifier(node) && !specifierOf(node) && !ts.isNamespaceImport(node.parent)) left.add(node.text);
    });
    const unused = [...importedNames(source)].filter(([name]) => !left.has(name) && before.get(name)?.some(node => !specifierOf(node))).map(([, { node }]) => node);
    files[file] = apply(text, dropImports(source, unused));
  }
  const byFile = new Map();
  for (const { file, offset } of references) {
    // The offsets are those of the file on disk, whose text may just have changed; the name leads to the same import in the new one.
    const node = nodeAt(parse(file), offset);
    byFile.set(file, new Set([...(byFile.get(file) || []), node.text]));
  }
  for (const [file, names] of byFile) {
    const source = parse(file, files[file]);
    const specifiers = [...importedNames(source)].filter(([name, { node }]) => names.has(name) || names.has(node.propertyName?.text)).map(([, { node }]) => node);
    if (specifiers.length) files[file] = apply(source.text, dropImports(source, specifiers));
  }
  return files;
}

let answer;
try {
  answer = { files: { inline, clean }[request.action](request) };
} catch (error) {
  if (!(error instanceof RefactoringError)) throw error;
  answer = { error: error.message };
}
process.stdout.write(JSON.stringify(answer));
