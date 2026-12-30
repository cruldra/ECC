'use strict';

const fs = require('fs');
const path = require('path');

const ENVIRONMENTS = ['.venv', 'venv'];
const PROJECT_FILES = new Set(['pyproject.toml', 'setup.py', 'setup.cfg']);

function interpreterIn(folder) {
  for (const name of ENVIRONMENTS) {
    const environment = path.join(folder, name);
    if (!fs.existsSync(path.join(environment, 'pyvenv.cfg'))) continue;
    for (const python of ['bin/python', 'Scripts/python.exe']) {
      if (fs.existsSync(path.join(environment, python))) return path.join(environment, python);
    }
  }
  return null;
}

/**
 * Finds the interpreter and the import folders of a repository's Python code, also when they sit below its root (`backend/.venv`, `packages/x/src`).
 *
 * @param files the repository's files, relative to `root`
 * @return `sources`, the folders imports start from, and `interpreter`: the one at the root, else the one whose folder holds the most Python files, else `null`
 */
function findPythonEnvironment(root, files) {
  const python = files.filter(file => file.endsWith('.py'));
  const folders = [...new Set(files.filter(file => PROJECT_FILES.has(path.basename(file))).map(file => path.dirname(file)))].sort();
  const sources = folders.flatMap(folder => {
    const src = path.join(folder, 'src');
    const absolute = path.join(root, folder);
    return python.some(file => file.startsWith(src + path.sep)) ? [path.join(root, src), absolute] : [absolute];
  });
  if (!sources.includes(root)) sources.push(root);
  let interpreter = interpreterIn(root);
  if (!interpreter) {
    const candidates = folders
      .map(folder => ({ found: interpreterIn(path.join(root, folder)), files: python.filter(file => file.startsWith(folder + path.sep)).length }))
      .filter(candidate => candidate.found)
      .sort((a, b) => b.files - a.files);
    interpreter = candidates[0]?.found || null;
  }
  return { interpreter, sources };
}

/** The server settings that make the Python language server resolve imports the way `environment` does. */
function pythonSettings({ interpreter, sources }) {
  const analysis = { extraPaths: sources };
  return {
    languageServers: {
      basedpyright: { settings: { python: { ...(interpreter ? { pythonPath: interpreter } : {}), analysis }, basedpyright: { analysis } } },
      // Its refactorings are done by python-refactor.py, which needs no server running.
      pylsp: { enabled: false }
    }
  };
}

module.exports = { findPythonEnvironment, pythonSettings };
