'use strict';

const { debug } = require('./debug-tools');
const { insertAfterSymbol, insertBeforeSymbol, replaceContent, replaceInFiles, replaceSymbolBody } = require('./edit-tools');
const { listInspections, runInspections } = require('./inspect-tools');
const { inline, move, rename, safeDelete } = require('./refactor-tools');
const { callHierarchy, findDeclaration, findImplementations, findReferences, findSymbol, overview, typeHierarchy } = require('./search-tools');

const string = description => ({ type: 'string', description });
const integer = description => ({ type: 'integer', description });
const boolean = description => ({ type: 'boolean', description });
const choice = (values, description) => ({ type: 'string', enum: values, description });

const file = string('Path of the file, relative to the project root or absolute.');
const namePath = string('Name path of the symbol in that file, such as `helper`, `Session/close` or, for one of several with the same name, `Session/size[1]`.');
const mode = choice(
  ['literal', 'regex'],
  'How to read `needle`. A regex is a JavaScript one where `.` also matches line breaks and `^`/`$` match at every line; `$!1` in `repl` stands for its first group.'
);

/** @param writes whether the tool changes files, so it waits for the others that do */
function tool(name, run, writes, description, properties, required = []) {
  return { name, run, writes, description, inputSchema: { type: 'object', properties, required, additionalProperties: false } };
}

const TOOLS = [
  tool(
    'get_symbols_overview',
    overview,
    false,
    'Lists the classes, functions, methods and variables a file defines, with their lines and without their bodies. The cheapest way to learn what is in a file.',
    { relative_path: file, depth: integer('Levels of children to list below the top-level symbols; 1 by default.') },
    ['relative_path']
  ),
  tool(
    'find_symbol',
    findSymbol,
    false,
    'Finds symbols by name in the whole project, a folder or a file, and reads their code with include_body. Prefer it to reading a file when you need one function or class of it.',
    {
      name_path_pattern: string('A name (`close`), a path ending (`Session/close`), or a full path from the top of a file (`/Session/close`).'),
      relative_path: string('File or folder to search; the whole project by default. A folder of an installed library works too.'),
      include_body: boolean('Also return the code of every match.'),
      include_info: boolean('Also return the signature and documentation the language server shows on hover.'),
      depth: integer('Levels of children to list for every match, such as 1 for the methods of a class.'),
      substring_matching: boolean('Match symbols whose name contains the last name of the pattern.'),
      search_deps: boolean('Also search the installed libraries (Python packages and node_modules).'),
      max_matches: integer('Return only the files when more symbols match.')
    },
    ['name_path_pattern']
  ),
  tool(
    'find_referencing_symbols',
    findReferences,
    false,
    'Finds every use of a symbol, grouped by file and by the function or class it is in, with the line of code. Also lists the lines that merely contain the name: strings, comments, documents.',
    { name_path: namePath, relative_path: file },
    ['name_path', 'relative_path']
  ),
  tool(
    'find_declaration',
    findDeclaration,
    false,
    'Goes to the definition of a name used in a file, also when it is in a library.',
    {
      relative_path: file,
      regex: string('A regex that matches one place in the file; its group, if it has one, marks the name, as in `return (helper)\\(`.'),
      include_body: boolean('Also return the code of the definition.')
    },
    ['relative_path', 'regex']
  ),
  tool(
    'find_implementations',
    findImplementations,
    false,
    'Finds the classes that implement an interface or extend a class, or the methods that implement or override one.',
    { name_path: namePath, relative_path: file },
    ['name_path', 'relative_path']
  ),
  tool(
    'type_hierarchy',
    typeHierarchy,
    false,
    'Shows the types a class derives from and the ones that derive from it.',
    {
      name_path: namePath,
      relative_path: file,
      hierarchy_type: choice(['super', 'sub', 'both'], 'Which direction to show; both by default.'),
      depth: integer('Levels to follow; 1 by default, 0 for all.')
    },
    ['name_path', 'relative_path']
  ),
  tool(
    'call_hierarchy',
    callHierarchy,
    false,
    'Lists the functions that call a function, or those it calls.',
    { name_path: namePath, relative_path: file, direction: choice(['incoming', 'outgoing'], 'Callers (incoming, the default) or callees (outgoing).') },
    ['name_path', 'relative_path']
  ),
  tool(
    'replace_symbol_body',
    replaceSymbolBody,
    true,
    'Replaces the whole definition of a symbol: signature, decorators and body. Read it with find_symbol and include_body first. A documentation comment above it (`/** */`) is replaced only when the body starts with one.',
    { name_path: namePath, relative_path: file, body: string('The new definition, its first line without indentation and the others indented as in the file.') },
    ['name_path', 'relative_path', 'body']
  ),
  tool(
    'insert_after_symbol',
    insertAfterSymbol,
    true,
    'Inserts code after the definition of a symbol, set apart by the usual blank lines.',
    { name_path: namePath, relative_path: file, body: string('The code, indented as it should be in the file.') },
    ['name_path', 'relative_path', 'body']
  ),
  tool(
    'insert_before_symbol',
    insertBeforeSymbol,
    true,
    'Inserts code before the definition of a symbol and the comment above it. An import joins the imports before the first symbol.',
    { name_path: namePath, relative_path: file, body: string('The code, indented as it should be in the file.') },
    ['name_path', 'relative_path', 'body']
  ),
  tool(
    'replace_content',
    replaceContent,
    true,
    'Replaces text in one file. With a regex such as `beginning.*?end` a long passage need not be quoted in full; an ambiguous match is refused.',
    { relative_path: file, needle: string('What to replace.'), repl: string('The replacement.'), mode, allow_multiple_occurrences: boolean('Replace every match instead of refusing more than one.') },
    ['relative_path', 'needle', 'repl', 'mode']
  ),
  tool(
    'replace_in_files',
    replaceInFiles,
    true,
    'Replaces text in many files at once. Call it with dry_run first to see every occurrence with its id, then again with the ids to replace or with expected_count.',
    {
      needle: string('What to replace.'),
      repl: string('The replacement.'),
      mode,
      relative_path: string('File or folder to work in; the whole project by default.'),
      paths_include_glob: string('Only files that match, such as `src/**/*.ts` or `*.py`.'),
      paths_exclude_glob: string('Leaves out files that match.'),
      dry_run: boolean('List the occurrences and change nothing.'),
      occurrence_ids: { type: 'array', items: { type: 'integer' }, description: 'Replace only these occurrences of the dry run.' },
      expected_count: integer('Change nothing unless exactly this many occurrences are found.')
    },
    ['needle', 'repl', 'mode']
  ),
  tool(
    'rename',
    rename,
    true,
    'Renames a symbol with all its uses, or a file or folder with the imports of it. Prefer it to replacing text.',
    {
      relative_path: string('File the symbol is in, or the file or folder to rename.'),
      new_name: string('The new name.'),
      name_path: string('Name path of the symbol; leave it out to rename the file or folder.'),
      rename_in_comments: boolean('Also rename the word in comments and strings of the changed files, such as the target of a mock.'),
      rename_in_text_occurrences: boolean('Also rename the word in documents and configuration files.')
    },
    ['relative_path', 'new_name']
  ),
  tool(
    'move',
    move,
    true,
    'Moves a file or folder, or a top-level Python, TypeScript or JavaScript symbol to another file, and updates every import. Prefer it to moving by hand.',
    {
      relative_path: string('File the symbol is in, or the file or folder to move.'),
      name_path: string('Name path of the symbol; leave it out to move the file or folder.'),
      target_relative_path: string('For a symbol the file it goes to, created when missing; for a file or folder the folder it goes into.'),
      target_parent_name_path: string('Not supported: symbols move to the top level of a file.')
    },
    ['relative_path', 'target_relative_path']
  ),
  tool(
    'safe_delete',
    safeDelete,
    true,
    'Deletes a symbol, file or folder if nothing uses it, along with the imports that only it needed; otherwise lists the uses and changes nothing. Files go to the trash.',
    {
      relative_path: string('File the symbol is in, or the file or folder to delete.'),
      name_path: string('Name path of the symbol; leave it out to delete the file or folder.'),
      delete_even_if_used: boolean('Delete anyway and list the uses that are left.'),
      propagate: boolean(
        "Also delete the unused functions that use it (not a program's `main`, nor what only a framework calls, such as a route), and the symbols of the same files that only the deleted ones used."
      )
    },
    ['relative_path']
  ),
  tool(
    'inline_symbol',
    inline,
    true,
    'Replaces every use of a function or constant with its body or value and removes the definition.',
    { name_path: namePath, relative_path: file, keep_definition: boolean('Keep the definition.') },
    ['name_path', 'relative_path']
  ),
  tool(
    'run_inspections',
    runInspections,
    false,
    'Checks a file as it is now with its language server and linters, and returns the problems by function or class.',
    {
      relative_path: file,
      min_severity: choice(['error', 'warning', 'info', 'hint'], 'The least severe problems to return; warning by default.'),
      inspection_names: { type: 'array', items: { type: 'string' }, description: 'Only problems of these rules or tools, such as `F401`, `reportUndefinedVariable` or `ruff`.' },
      start_line: integer('First line to report, from 1.'),
      end_line: integer('Last line to report.')
    },
    ['relative_path']
  ),
  tool('list_inspections', listInspections, false, 'Lists the rules run_inspections can report in this project.', {
    language: string('Only the rules of this language, such as `python`.'),
    group_path_contains: string('Only the groups whose name contains this, such as `ruff/pyupgrade`.')
  }),
  tool(
    'debug',
    debug,
    true,
    'Runs a Python, JavaScript or TypeScript program under the debugger and looks inside it where it stops. Start it with breakpoints; every step answers with the line, the local variables and the new output.',
    {
      action: choice(
        ['start', 'breakpoints', 'continue', 'step_over', 'step_into', 'step_out', 'pause', 'wait', 'evaluate', 'stack', 'frame', 'stop'],
        'What to do. `breakpoints` replaces all of them; `frame` selects a frame of the stack for `evaluate`.'
      ),
      relative_path: string('start: the program, or the test file.'),
      test: string('start: run the file with pytest instead, only the test of this name path, or `*` for all.'),
      args: { type: 'array', items: { type: 'string' }, description: 'start: arguments of the program.' },
      cwd: string('start: folder to run in; the project root by default.'),
      env: { type: 'object', additionalProperties: { type: 'string' }, description: 'start: environment variables to add.' },
      breakpoints: {
        type: 'array',
        items: {
          type: 'object',
          properties: { relative_path: file, line: integer('Line, from 1.'), condition: string('Stop only when this expression is true.') },
          required: ['relative_path', 'line'],
          additionalProperties: false
        },
        description: 'start, breakpoints: where to stop.'
      },
      expression: string('evaluate: the expression, in the language of the program.'),
      frame: integer('frame: number of the frame in the stack, from 0.'),
      timeout: integer('Seconds to wait for the program to stop; 30 by default.')
    },
    ['action']
  )
];

const INSTRUCTIONS = `Reads and changes code by symbol, through OpenIDEA's index and the language servers. It starts by itself; no window has to be open.

- Learn what a file contains with get_symbols_overview, and read single functions with find_symbol and include_body, instead of reading whole files.
- Before changing a function, find its callers with find_referencing_symbols. It resolves imports and types, and also lists the strings and comments that name it.
- Rename, move, inline and delete with rename, move, inline_symbol and safe_delete: they update imports and callers in all files. Then run_inspections on the changed files.
- A name path is the names around a symbol joined with \`/\`, such as \`Session/close\`. Paths are relative to the root of the repository; an absolute path reaches another repository.
- For free text, file names, and small edits inside a function, your own search and edit tools are just as good.`;

module.exports = { INSTRUCTIONS, TOOLS };
