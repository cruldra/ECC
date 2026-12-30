'use strict';

const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const { promisify } = require('util');
const { symbolsOf } = require('./search-tools');
const { containing } = require('./symbols');
const { readText } = require('./text');
const { PROJECT_WINDOW } = require('./workspace');

const run = promisify(execFile);
const SEVERITIES = ['error', 'warning', 'info', 'hint'];
const OUTPUT_LIMIT = 64 * 1024 * 1024;
const PYTHON = /\.pyi?$/;
const SCRIPT = /\.[cm]?[jt]sx?$/;

/** The problems a file has now, as `{line, severity, source, code, message}` with lines counted from 1. */
async function problemsOf(workspace, file) {
  await workspace.useLanguageServer(file);
  await workspace.settle();
  if (SCRIPT.test(file)) {
    // The TypeScript server says nothing about a file without problems, which the general check waits for in vain; asking about the text itself always gets an answer.
    const found = await workspace.loading.answer(() =>
      workspace.client.invoke('lsp_snapshot_diagnostics', { path: file, text: readText(file), request: workspace.client.requestId() }, PROJECT_WINDOW)
    );
    return found.map(({ range, severity, source, code, message }) => ({ line: range.start.line + 1, severity, source, code, message }));
  }
  const answer = JSON.parse(await workspace.loading.answer(() => workspace.mcp.callText('check_files', { filePaths: [workspace.display(file)], errorsOnly: false })));
  const [checked] = answer.files;
  if (!checked.servers?.some(server => server.checked)) {
    const reasons = (checked.servers || []).map(server => `${server.name}: ${server.message || server.status}`);
    throw new Error(`${workspace.display(file)} could not be checked${reasons.length ? ` (${reasons.join('; ')})` : `: ${checked.message || checked.status}`}`);
  }
  return checked.problems.map(({ line, severity, source, code, description }) => ({ line, severity, source, code, message: description }));
}

async function runInspections(workspace, { relative_path: relative, min_severity: minimum = 'warning', inspection_names: names, start_line: from = 1, end_line: to = Infinity }) {
  const file = workspace.resolve(relative);
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) throw new Error(`${relative} is not a file`);
  const limit = SEVERITIES.indexOf(String(minimum).toLowerCase());
  if (limit < 0) throw new Error(`min_severity is one of ${SEVERITIES.join(', ')}`);
  const wanted = names?.length ? new Set(names.map(name => name.toLowerCase())) : null;
  const problems = (await problemsOf(workspace, file)).filter(
    ({ line, severity, source, code }) =>
      SEVERITIES.indexOf(severity) <= limit && line >= (from || 1) && line <= (to || Infinity) && (!wanted || wanted.has(String(code).toLowerCase()) || wanted.has(String(source).toLowerCase()))
  );
  if (!problems.length) return `No problems in ${workspace.display(file)}.`;
  const { symbols } = await symbolsOf(workspace, file).catch(() => ({ symbols: [] }));
  const groups = new Map();
  for (const { line, severity, source, code, message } of problems.sort((a, b) => a.line - b.line)) {
    const owner = containing(symbols, { line: line - 1, col: Number.MAX_SAFE_INTEGER }) || containing(symbols, { line: line - 1, col: 0 });
    const title = owner ? owner.path : 'top level';
    groups.set(title, [...(groups.get(title) || []), `    ${line}: ${severity} ${[source, code].filter(Boolean).join(' ')}: ${message.replace(/\s*\n\s*/g, ' ')}`]);
  }
  return [`${problems.length} problems in ${workspace.display(file)}`, ...[...groups].flatMap(([title, lines]) => [`  ${title}`, ...lines])].join('\n');
}

/** The rules the Python type checker reports by, which it lists nowhere but in its code. */
function pyrightRules({ path: executable }) {
  const packages = path.join(path.dirname(path.dirname(fs.realpathSync(executable))), 'lib');
  const [python] = fs.existsSync(packages) ? fs.readdirSync(packages) : [];
  const code = path.join(packages, String(python), 'site-packages', 'basedpyright', 'dist', 'pyright.js');
  if (!fs.existsSync(code)) return [];
  return [...new Set(fs.readFileSync(code, 'utf8').match(/\breport[A-Z][A-Za-z]+\b/g))].sort().map(name => ({ name }));
}

async function listInspections(workspace, { language, group_path_contains: filter }) {
  await workspace.start();
  const files = await workspace.files();
  const wants = name => !language || name === language.toLowerCase();
  const groups = [];
  if (wants('python') && files.some(file => PYTHON.test(file))) {
    groups.push(['python/basedpyright', pyrightRules(await workspace.installTool('basedpyright'))]);
    const [ruff] = await workspace.client.invoke('tools_list', { names: ['ruff'] }, PROJECT_WINDOW);
    if (ruff?.path) {
      const { stdout } = await run(ruff.path, ['rule', '--all', '--output-format', 'json'], { maxBuffer: OUTPUT_LIMIT });
      for (const { linter, code, name, summary } of JSON.parse(stdout)) {
        const title = `python/ruff/${linter}`;
        let group = groups.find(([known]) => known === title);
        if (!group) groups.push((group = [title, []]));
        group[1].push({ name: code, summary: summary || name });
      }
    }
  }
  if ((wants('typescript') || wants('javascript')) && files.some(file => SCRIPT.test(file))) {
    groups.push(['typescript/typescript', [{ name: 'ts', summary: 'Every check of the TypeScript compiler; its problems are named by number, such as 2322' }]]);
  }
  const shown = groups.filter(([title]) => !filter || title.toLowerCase().includes(filter.toLowerCase()));
  if (!shown.length) return 'No inspections match. The other languages are checked by their language server, whose rules cannot be listed.';
  if (!filter && shown.reduce((sum, [, rules]) => sum + rules.length, 0) > 150) {
    return `Pass group_path_contains to list the inspections of a group:\n${shown.map(([title, rules]) => `  ${title} (${rules.length})`).join('\n')}`;
  }
  return shown.map(([title, rules]) => `${title}\n${rules.map(({ name, summary }) => `  ${name}${summary ? `: ${summary}` : ''}`).join('\n')}`).join('\n');
}

module.exports = { listInspections, problemsOf, runInspections };
