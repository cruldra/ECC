"""Works out refactorings of Python files, touching only the lines that change, and prints the new text of the changed files without writing any.

Reads one JSON request from standard input. `action` is one of:

- `move`: moves the top-level symbol `name` from `path` to `target` and updates every import and use of it
- `clean`: after symbols were deleted, drops the imports of them and the ones only they used; `texts` holds the new text of the files they were in, `names` the deleted symbols as `[path, name]`
- `relocate`: updates every import and dotted string for the files `moves` (`[from, to]`) before they are moved
- `importers`: lists where the modules `paths` are imported, as `importers`
- `inline`: replaces the uses of the function or variable `name` of `path`, given as `references` (`{file, line, column}`), with what it returns or holds, and removes it unless `keep` is set
- `inline_body`: the same for a function of several statements, through [rope](https://github.com/python-rope/rope)

`sources` are the folders imports start from and `files` the Python files that mention the symbol.
Answers `{"files": {path: new text}, "warnings": [...]}`, or `{"error": reason}`.
"""

import ast
import builtins
import json
import re
import symtable
import sys
from pathlib import Path

LINE_LENGTH = 88
DEFINITIONS = (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)


class RefactoringError(Exception):
    """The refactoring cannot be done; the message says why."""


class Source:
    """A Python file with edits collected against its original text."""

    def __init__(self, path, sources, text=None):
        self.path = Path(path)
        self.exists = self.path.exists()
        self.text = text if text is not None else self.path.read_bytes().decode("utf-8") if self.exists else ""
        self.newline = "\r\n" if "\r\n" in self.text else "\n"
        self.text = self.text.replace("\r\n", "\n")
        self.lines = self.text.split("\n")
        self.starts = [0]
        for line in self.lines:
            self.starts.append(self.starts[-1] + len(line) + 1)
        try:
            self.tree = ast.parse(self.text)
        except SyntaxError as error:
            raise RefactoringError(f"{path}:{error.lineno} does not parse: {error.msg}") from error
        self.module = module_name(self.path, sources)
        self.is_package = self.path.name == "__init__.py"
        self.edits = []
        self.added = {}
        self.statements = []
        self.imports = {}
        self.header = ""
        self.body = ""

    def offset(self, line, column):
        """The index in `text` of a syntax-tree position, whose column counts UTF-8 bytes."""
        return self.starts[line - 1] + len(self.lines[line - 1].encode()[:column].decode())

    def span(self, node):
        return self.offset(node.lineno, node.col_offset), self.offset(node.end_lineno, node.end_col_offset)

    def edit(self, start, end, text):
        self.edits.append((start, end, text))

    def absolute(self, node):
        """The dotted module an `ImportFrom` names, with a relative one resolved."""
        if not node.level:
            return node.module or ""
        if self.module is None:
            return None
        parts = self.module.split(".")
        drop = node.level - 1 if self.is_package else node.level
        if drop > len(parts):
            return None
        base = parts[: len(parts) - drop]
        return ".".join([*base, *([node.module] if node.module else [])])

    def result(self):
        """The text with every edit and every added import applied."""
        for statement in self.added.values():
            self.place_import(statement)
        self.place_statements()
        self.rewrite_imports()
        text = self.text
        for start, end, replacement in sorted(self.edits, key=lambda edit: (edit[0], edit[1]), reverse=True):
            text = text[:start] + replacement + text[end:]
        if not self.text.startswith("\n"):
            text = text.lstrip("\n")
        if self.body:
            text = "\n\n\n".join(filter(None, [self.header + text.rstrip(), self.body])) + "\n"
        return text.replace("\n", self.newline)

    def imported(self, node):
        """The names import statement `node` ends up with, spelled as in the source; change the list to change the statement."""
        return self.imports.setdefault(id(node), (node, [spell(a) for a in node.names]))[1]

    def rewrite_imports(self):
        """Writes the import statements whose names changed, and removes those left without any."""
        uses = [n for n in ast.walk(self.tree) if isinstance(n, ast.Name) and n.id == "TYPE_CHECKING"]
        for block in self.tree.body:
            emptied = isinstance(block, ast.If) and not block.orelse and all(id(s) in self.imports and not self.imports[id(s)][1] for s in block.body)
            if emptied and uses == [block.test]:
                for node in self.tree.body:
                    if isinstance(node, ast.ImportFrom):
                        drop_aliases(self, node, [a for a in node.names if a.name == "TYPE_CHECKING"])
        for node, names in list(self.imports.values()):
            if names and names != [spell(a) for a in node.names]:
                self.edit(*self.span(node), spell_import(self, node, names) if isinstance(node, ast.ImportFrom) else f"import {', '.join(names)}")
        self.drop_statements([node for node, names in self.imports.values() if not names])

    def import_name(self, module, name, alias, style=None):
        """Imports `name` from `module` at the top level, in the relative form when `style` is a relative import that can still reach it."""
        self.added.setdefault((module, name, alias), (module, name, alias, style))

    def place_import(self, statement):
        """Adds a name to the import of its module, or notes that a new import is needed."""
        module, name, alias, style = statement
        wanted = f"{name} as {alias}" if alias and alias != name else name
        for node in self.tree.body:
            if isinstance(node, ast.ImportFrom) and self.absolute(node) == module and not any(a.name == "*" for a in node.names):
                names = self.imported(node)
                if wanted not in names:
                    names[:] = sorted([*names, wanted], key=import_order)
                return
        self.statements.append((self.spell_module(module, style), wanted))

    def drop_statements(self, statements):
        """Removes whole statements, and the block they leave empty."""
        parents = {id(child): node for node in ast.walk(self.tree) for child in ast.iter_child_nodes(node)}
        gone = {id(s) for s in statements}
        for statement in statements:
            parent = parents[id(statement)]
            alone = not isinstance(parent, ast.Module) and all(id(s) in gone for s in getattr(parent, "body", []))
            if alone and statement is not parent.body[0]:
                continue
            if alone and not (isinstance(parent, ast.If) and not parent.orelse):
                self.edit(*self.span(statement), "pass")
                continue
            whole = parent if alone else statement
            end = whole.end_lineno
            if alone and whole.lineno > 1 and not self.lines[whole.lineno - 2].strip():
                while end < len(self.lines) - 1 and not self.lines[end].strip():
                    end += 1
            self.edit(self.starts[whole.lineno - 1], min(self.starts[end], len(self.text)), "")

    def spell_module(self, module, style):
        package = self.module if self.is_package else (self.module or "").rpartition(".")[0]
        if style and package and module == package:
            return "."
        if style and package and module.startswith(package + "."):
            return module[len(package) :]
        return module

    def place_statements(self):
        """Puts the new imports after the ones the module starts with, or after its docstring when it has none."""
        if not self.statements:
            return
        names = {}
        for module, wanted in self.statements:
            names.setdefault(module, set()).add(wanted)
        blocks = {}
        for module, wanted in sorted(names.items(), key=lambda item: (None not in item[1], item[0])):
            block = blocks.setdefault(import_section(module), [])
            if None in wanted:
                block.append(f"import {module}")
            if wanted - {None}:
                block.append(one_import(module, sorted(wanted - {None}, key=import_order)))
        first, last, standard = None, None, None
        for index, node in enumerate(self.tree.body):
            if index == 0 and isinstance(node, ast.Expr) and isinstance(node.value, ast.Constant) and isinstance(node.value.value, str):
                last = node, True
            elif isinstance(node, ast.ImportFrom) and node.module == "__future__":
                last = node, True
            elif isinstance(node, (ast.Import, ast.ImportFrom)):
                first, last = first or node, (node, False)
                if import_section(node.names[0].name if isinstance(node, ast.Import) else "." * node.level + (node.module or "")) == 0:
                    standard = node
            else:
                break
        if first and not standard and 0 in blocks:
            position = self.starts[first.lineno - 1]
            self.edit(position, position, "\n".join(blocks.pop(0)) + "\n\n")
        elif standard and 0 in blocks:
            position = min(self.starts[standard.end_lineno], len(self.text))
            self.edit(position, position, "\n".join(blocks.pop(0)) + "\n")
        if not blocks:
            return
        added = [block for _, block in sorted(blocks.items())]
        if last is None:
            position = self.starts[min(leading_comments(self.lines), len(self.lines) - 1)]
            self.edit(position, position, "\n\n".join("\n".join(b) for b in added) + ("\n\n" if self.text[position:].strip() else "\n"))
            return
        node, apart = last
        position = min(self.starts[node.end_lineno], len(self.text))
        lead = ("" if self.text[:position].endswith("\n") else "\n") + ("\n" if apart else "")
        self.edit(position, position, lead + ("\n\n" if apart else "\n").join("\n".join(b) for b in added) + "\n")


def leading_comments(lines):
    """The number of lines the shebang, the encoding line and the comments right below them take."""
    count = 0
    while count < len(lines) and lines[count].startswith("#"):
        count += 1
    return count


def module_name(path, sources):
    """The dotted name `path` is imported by, from the closest of `sources` that holds it; `None` when none does."""
    holding = [Path(s) for s in sources if Path(s) in path.parents]
    if not holding:
        return None
    parts = list(path.relative_to(max(holding, key=lambda s: len(s.parts))).with_suffix("").parts)
    if parts[-1] == "__init__":
        parts.pop()
    return ".".join(parts) if parts and all(p.isidentifier() for p in parts) else None


def import_section(module):
    """The block an import belongs to: the standard library first, relative imports last."""
    return 2 if module.startswith(".") else 0 if module.split(" ")[0].split(".")[0] in sys.stdlib_module_names else 1


def one_import(module, names):
    line = f"from {module} import {', '.join(names)}"
    return line if len(line) <= LINE_LENGTH else f"from {module} import (\n" + "".join(f"    {name},\n" for name in names) + ")"


def spell(alias):
    return f"{alias.name} as {alias.asname}" if alias.asname else alias.name


def import_order(spelled):
    """Constants, then classes, then the rest, each by name: the order isort and Ruff keep names in."""
    name = spelled.split(" ")[0]
    return (0 if name.isupper() and len(name) > 1 else 1 if name[:1].isupper() else 2), name.lower(), spelled


def spell_import(source, node, names):
    """`node` with `names` instead of its own, on one line or one name per line as it was written."""
    module = "." * node.level + (node.module or "")
    start, end = source.span(node)
    if "\n" in source.text[start:end]:
        indent = " " * node.col_offset
        return f"from {module} import (\n" + "".join(f"{indent}    {name},\n" for name in names) + f"{indent})"
    return f"from {module} import {', '.join(names)}"


def bound_names(statement):
    """The names a statement binds in its scope, as `(name, node)`."""
    if isinstance(statement, DEFINITIONS):
        return [(statement.name, statement)]
    if isinstance(statement, ast.Assign):
        return [(n.id, statement) for t in statement.targets for n in ast.walk(t) if isinstance(n, ast.Name) and isinstance(n.ctx, ast.Store)]
    if isinstance(statement, (ast.AnnAssign, ast.AugAssign)) and isinstance(statement.target, ast.Name):
        return [(statement.target.id, statement)]
    if hasattr(ast, "TypeAlias") and isinstance(statement, ast.TypeAlias):
        return [(statement.name.id, statement)]
    return []


def top_level(tree):
    """The statements of a module, those inside its `if` and `try` blocks included."""
    for statement in tree.body:
        yield statement
        if isinstance(statement, (ast.If, ast.Try)):
            yield from top_level(ast.Module([*statement.body, *getattr(statement, "orelse", []), *getattr(statement, "finalbody", [])], []))


def annotation_names(tree):
    """The names in annotations written as strings."""
    for node in ast.walk(tree):
        quoted = [getattr(node, "annotation", None), getattr(node, "returns", None)]
        for annotation in quoted:
            for part in ast.walk(annotation) if annotation else []:
                if isinstance(part, ast.Constant) and isinstance(part.value, str):
                    try:
                        yield from used_names(ast.parse(part.value, mode="eval"))
                    except SyntaxError:
                        continue


def used_names(tree):
    return {n.id for n in ast.walk(tree) if isinstance(n, ast.Name)}


def all_names(tree):
    return used_names(tree) | set(annotation_names(tree))


def outer_names(text):
    """The names a piece of code takes from the module around it; arguments and locals of the same name don't count."""
    names, tables = set(), [symtable.symtable(text, "<moved>", "exec")]
    while tables:
        table = tables.pop()
        tables.extend(table.get_children())
        names.update(s.get_name() for s in table.get_symbols() if s.is_referenced() and (s.is_global() or table.get_type() == "module"))
    return names | set(annotation_names(ast.parse(text)))


def find_definition(source, name):
    found = [s for s in source.tree.body if any(n == name for n, _ in bound_names(s))]
    if not found:
        nested = any(n == name for s in top_level(source.tree) for n, _ in bound_names(s))
        raise RefactoringError(f"{name} is defined inside an if or try block; move it by hand" if nested else f"{name} is not a top-level function, class or variable")
    if any(isinstance(s, ast.Assign) and len({n for n, _ in bound_names(s)}) > 1 for s in found):
        raise RefactoringError(f"{name} is assigned together with other names; split the assignment first")
    return found


def definition_lines(source, statement):
    """The first and last line of a definition, with its decorators and the comment right above it."""
    first = min([statement.lineno, *(d.lineno for d in getattr(statement, "decorator_list", []))])
    while first > 1 and source.lines[first - 2].startswith("#") and not source.lines[first - 2].startswith("#!"):
        first -= 1
    return first, statement.end_lineno


def cut(source, first, last):
    """Removes lines and the blank lines after them, so the neighbours keep the distance they had."""
    after = last
    while after < len(source.lines) and not source.lines[after].strip():
        after += 1
    start = source.starts[first - 1]
    if after >= len(source.lines):
        before = first - 1
        while before > 0 and not source.lines[before - 1].strip():
            before -= 1
        source.edit(source.starts[before], len(source.text), "")
    else:
        source.edit(start, source.starts[after], "")


def drop_aliases(source, node, unwanted):
    """Removes names from an import statement."""
    names = source.imported(node)
    names[:] = [n for n in names if n not in {spell(a) for a in unwanted}]


def in_all(tree, name):
    return any(
        isinstance(s, ast.Assign) and any(isinstance(t, ast.Name) and t.id == "__all__" for t in s.targets) and any(isinstance(c, ast.Constant) and c.value == name for c in ast.walk(s.value))
        for s in tree.body
    )


def move_definition(origin, target, name, warnings):
    """Takes the definition out of `origin` and appends it, with the imports it needs, to `target`."""
    if target.exists and any(n == name for s in top_level(target.tree) for n, _ in bound_names(s)):
        raise RefactoringError(f"{target.path} already defines {name}")
    definition = find_definition(origin, name)
    spans = [definition_lines(origin, s) for s in definition]
    moved = ast.Module(definition, [])
    rest = ast.Module([s for s in origin.tree.body if s not in definition], [])
    body = "\n\n\n".join("\n".join(origin.lines[first - 1 : last]) for first, last in spans)
    needed = outer_names(body) - {name}
    left = all_names(rest)
    provided = {}
    for statement in top_level(rest):
        if isinstance(statement, (ast.Import, ast.ImportFrom)):
            for alias in statement.names:
                provided.setdefault(alias.asname or alias.name.split(".")[0], (statement, alias))
        else:
            for bound, _ in bound_names(statement):
                provided[bound] = None
    taken = {}
    for statement in top_level(target.tree):
        if isinstance(statement, (ast.Import, ast.ImportFrom)):
            for alias in statement.names:
                taken[alias.asname or alias.name.split(".")[0]] = (target.absolute(statement) if isinstance(statement, ast.ImportFrom) else None, alias.name)
        else:
            taken.update((bound, "defined") for bound, _ in bound_names(statement))

    unused = {}
    borrowed = []
    for used in sorted(needed & provided.keys()):
        source_of = provided[used]
        if source_of is None:
            wanted = (origin.module, used)
        elif isinstance(source_of[0], ast.ImportFrom):
            wanted = (origin.absolute(source_of[0]), source_of[1].name)
        else:
            wanted = (None, source_of[1].name)
        if used in taken and taken[used] != wanted and not (wanted[0] == target.module and taken[used] == "defined"):
            raise RefactoringError(f"{target.path} already uses the name {used} for something else")
        if used not in taken:
            if wanted[0] is None:
                target.statements.append((spell(source_of[1]), None))
            elif wanted[0] != target.module:
                if source_of is None:
                    borrowed.append(used)
                target.import_name(*wanted, used, bool(source_of and source_of[0].level))
        if source_of and used not in left and not in_all(origin.tree, used):
            unused.setdefault(id(source_of[0]), (source_of[0], []))[1].append(source_of[1])
    for statement, aliases in unused.values():
        drop_aliases(origin, statement, aliases)
    for missing in sorted(needed - provided.keys() - set(dir(builtins)) - {"__file__", "__name__"}):
        warnings.append(f"{name} uses {missing}, which {origin.module} does not define")

    for first, last in spans:
        cut(origin, first, last)
    if not target.exists:
        future = next((s for s in origin.tree.body if isinstance(s, ast.ImportFrom) and s.module == "__future__"), None)
        target.header = f"{ast.unparse(future)}\n\n" if future else ""
    target.body = body
    if borrowed:
        warnings.append(f"{target.module} imports {', '.join(borrowed)} from {origin.module}")
    if name in left:
        origin.import_name(target.module, name, name)
        if borrowed:
            warnings.append(f"{origin.module} and {target.module} import each other")
    if in_all(origin.tree, name):
        warnings.append(f"{origin.module}.__all__ still lists {name}")


def dotted(node):
    """The dotted text of a chain of attributes on a name, or `None`."""
    parts = []
    while isinstance(node, ast.Attribute):
        parts.append(node.attr)
        node = node.value
    return ".".join([node.id, *reversed(parts)]) if isinstance(node, ast.Name) else None


def update_uses(source, origin, target, name, warnings):
    """Points the imports, the module attributes and the dotted strings that name the moved symbol at its new module."""
    old_package, _, old_leaf = origin.module.rpartition(".")
    new_package, _, new_leaf = target.module.rpartition(".")
    aliases, imported, rewritten = {}, {}, {}
    for node in ast.walk(source.tree):
        if isinstance(node, ast.ImportFrom):
            module = source.absolute(node)
            if module == origin.module:
                if any(a.name == "*" for a in node.names):
                    warnings.append(f"{source.path}:{node.lineno} imports * from {origin.module}; import {name} there yourself if it is used")
                hits = [a for a in node.names if a.name == name]
                if hits and node in source.tree.body:
                    drop_aliases(source, node, hits)
                    for alias in hits:
                        if source.module != target.module:
                            source.import_name(target.module, name, alias.asname or name, node.level > 0)
                elif hits:
                    relocate_nested(source, node, hits, target, name)
            elif module == old_package:
                for alias in node.names:
                    if alias.name == old_leaf:
                        aliases[alias.asname or old_leaf] = ("from", new_leaf, node.level > 0)
                        imported[alias.asname or old_leaf] = node, alias
        elif isinstance(node, ast.Import):
            for alias in node.names:
                if alias.name == origin.module:
                    aliases[alias.asname or alias.name] = ("import", alias.asname, False)
                    imported[alias.asname or alias.name] = node, alias
    for node in ast.walk(source.tree):
        if isinstance(node, ast.Attribute) and node.attr == name and dotted(node.value) in aliases:
            kind, spelled, relative = aliases[dotted(node.value)]
            start, end = source.span(node.value)
            rewritten[dotted(node.value)] = rewritten.get(dotted(node.value), 0) + 1
            if kind == "from" and new_package:
                source.import_name(new_package, new_leaf, new_leaf, relative)
                source.edit(start, end, spelled)
            else:
                source.edit(start, end, target.module)
                if not any(isinstance(n, ast.Import) and any(a.name == target.module and not a.asname for a in n.names) for n in source.tree.body):
                    source.statements.append((target.module, None))
        elif isinstance(node, ast.Constant) and isinstance(node.value, str) and re.fullmatch(rf"{re.escape(origin.module)}[.:]{re.escape(name)}(\..+)?", node.value):
            start, end = source.span(node)
            source.edit(start, end, source.text[start:end].replace(origin.module, target.module, 1))
        elif isinstance(node, ast.Call) and len(node.args) > 1 and dotted(node.args[0]) in aliases and isinstance(node.args[1], ast.Constant) and node.args[1].value == name:
            warnings.append(f"{source.path}:{node.lineno} looks {name} up by name on {origin.module}")


    for spelled, count in rewritten.items():
        root = spelled.split(".")[0]
        node, alias = imported[spelled]
        if node in source.tree.body and count == sum(isinstance(n, ast.Name) and n.id == root for n in ast.walk(source.tree)) and not in_all(source.tree, root):
            drop_aliases(source, node, [alias])


def use_directly(target, origin, name):
    """Makes the module the symbol moved into use it by its own name instead of importing it."""
    spelled = {origin.module}
    for node in ast.walk(target.tree):
        if isinstance(node, ast.ImportFrom) and target.absolute(node) == origin.module:
            hits = [a for a in node.names if a.name == name]
            if hits:
                drop_aliases(target, node, hits)
                aliases = {a.asname for a in hits if a.asname and a.asname != name}
                for use in ast.walk(target.tree):
                    if isinstance(use, ast.Name) and use.id in aliases:
                        target.edit(*target.span(use), name)
        elif isinstance(node, ast.ImportFrom) and target.absolute(node) == origin.module.rpartition(".")[0]:
            spelled.update(a.asname or a.name for a in node.names if a.name == origin.module.rpartition(".")[2])
        elif isinstance(node, ast.Import):
            spelled.update(a.asname for a in node.names if a.name == origin.module and a.asname)
    for node in ast.walk(target.tree):
        if isinstance(node, ast.Attribute) and node.attr == name and dotted(node.value) in spelled:
            target.edit(*target.span(node), name)


def relocate_nested(source, node, hits, target, name):
    """Splits an import inside a function, which stays where it is."""
    kept = [spell(a) for a in node.names if a not in hits]
    moved = f"from {target.module} import {', '.join(spell(a) for a in hits)}"
    start, end = source.span(node)
    source.edit(start, end, f"{spell_import(source, node, kept)}\n{' ' * node.col_offset}{moved}" if kept else moved)


def changed_files(files):
    """The new text of the files that change, refused when one of them no longer parses."""
    changed = {str(s.path): s for s in files if s.edits or s.added or s.statements or s.imports or s.body}
    texts = {path: s.result() for path, s in changed.items()}
    for path, text in texts.items():
        try:
            ast.parse(text)
        except SyntaxError as error:
            raise RefactoringError(f"{path}:{error.lineno} would no longer parse ({error.msg}); nothing was changed") from error
    return {path: text for path, text in texts.items() if text != changed[path].text.replace("\n", changed[path].newline)}


def move(request, warnings):
    sources, name = request["sources"], request["name"]
    origin, target = Source(request["path"], sources), Source(request["target"], sources)
    for source in (origin, target):
        if source.module is None:
            raise RefactoringError(f"{source.path} is not importable from any source folder")
    move_definition(origin, target, name, warnings)
    others = [Source(p, sources) for p in request["files"] if Path(p) not in (origin.path, target.path)]
    for source in others:
        update_uses(source, origin, target, name, warnings)
    if target.exists:
        use_directly(target, origin, name)
    return changed_files([origin, target, *others])


def clean(request, warnings):
    sources, texts = request["sources"], request["texts"]
    deleted = {(Source(path, sources, "").module, name) for path, name in request["names"]}
    changed = [Source(path, sources, text) for path, text in texts.items()]
    for source in changed:
        left, before = all_names(source.tree), all_names(Source(source.path, sources).tree)
        for node in top_level(source.tree):
            if isinstance(node, (ast.Import, ast.ImportFrom)):
                bound = {a: a.asname or a.name.split(".")[0] for a in node.names}
                drop_aliases(source, node, [a for a, name in bound.items() if name not in left and name in before and not in_all(source.tree, name)])
    others = [Source(p, sources) for p in request["files"] if p not in texts]
    for source in [*changed, *others]:
        for node in ast.walk(source.tree):
            if isinstance(node, ast.ImportFrom):
                drop_aliases(source, node, [a for a in node.names if (source.absolute(node), a.name) in deleted])
    return {**texts, **changed_files([*changed, *others])}


def relocate(request, warnings):
    sources = request["sources"]
    moved = {}
    for old, new in request["moves"]:
        before, after = Source(old, sources, "").module, Source(new, sources, "").module
        if before and after and before != after:
            moved[before] = after
    homes = {old: new for old, new in request["moves"]}
    files = [Source(path, sources) for path in {*request["files"], *homes}]
    strings = re.compile("(" + "|".join(re.escape(m) for m in sorted(moved, key=len, reverse=True)) + r")(?=$|[.:])") if moved else None
    for source in files:
        # A file that moves itself is written for the place it moves to.
        place = Source(homes[str(source.path)], sources, "") if str(source.path) in homes else source
        renamed = {}
        for node in ast.walk(source.tree):
            if isinstance(node, ast.ImportFrom):
                relocate_from(source, place, node, moved, renamed)
            elif isinstance(node, ast.Import):
                for alias in [a for a in node.names if a.name in moved]:
                    names = source.imported(node)
                    names[names.index(spell(alias))] = f"{moved[alias.name]} as {alias.asname}" if alias.asname else moved[alias.name]
            elif strings and isinstance(node, ast.Constant) and isinstance(node.value, str) and strings.match(node.value):
                start, end = source.span(node)
                old = strings.match(node.value)[1]
                source.edit(start, end, source.text[start:end].replace(old, moved[old], 1))
        plain = {a.name for n in ast.walk(source.tree) if isinstance(n, ast.Import) for a in n.names if not a.asname}
        for node in ast.walk(source.tree):
            if isinstance(node, ast.Attribute) and dotted(node) in moved and dotted(node) in plain:
                source.edit(*source.span(node), moved[dotted(node)])
            elif isinstance(node, ast.Name) and node.id in renamed:
                source.edit(*source.span(node), renamed[node.id])
    return changed_files(files)


def relocate_from(source, place, node, moved, renamed):
    """Points one `from … import …` at the new modules. `place` is the file as it will be after the move."""
    module = source.absolute(node)
    if module is None:
        return
    start, end = source.span(node)
    spelled = re.compile(r"from\s+([.\w]+)\s+import")

    def written(target):
        return place.spell_module(target, node.level > 0) if node.level else target

    parts = [a for a in node.names if f"{module}.{a.name}" in moved]
    base = moved.get(module, module)
    kept = [a for a in node.names if a not in parts]
    lines = {}
    for alias in parts:
        package, _, leaf = moved[f"{module}.{alias.name}"].rpartition(".")
        bound = alias.asname or alias.name
        if leaf != alias.name and not alias.asname:
            if any(isinstance(n, ast.Name) and n.id == leaf for n in ast.walk(source.tree)):
                leaf = f"{leaf} as {bound}"
            else:
                renamed[bound] = leaf
        elif alias.asname:
            leaf = f"{leaf} as {alias.asname}"
        lines.setdefault(package, []).append(leaf)
    if not parts:
        if base != module or (node.level and place is not source):
            text = source.text[start:end]
            match = spelled.match(text)
            source.edit(start, end, text[: match.start(1)] + written(base) + text[match.end(1) :])
        return
    statements = [spell_import(source, ast.copy_location(ast.ImportFrom(written(base), node.names, 0), node), [spell(a) for a in kept])] if kept else []
    for package, names in lines.items():
        if kept and package == base:
            statements[0] = spell_import(source, ast.copy_location(ast.ImportFrom(written(base), node.names, 0), node), sorted([*(spell(a) for a in kept), *names], key=import_order))
        else:
            statements.append(f"from {written(package)} import {', '.join(sorted(names, key=import_order))}")
    source.edit(start, end, f"\n{' ' * node.col_offset}".join(statements))


def importers(request):
    """Where the modules of `paths` are imported, by themselves or for what they define."""
    modules = {Source(path, request["sources"], "").module for path in request["paths"]} - {None}
    found = []
    for path in request["files"]:
        source = Source(path, request["sources"])
        for node in ast.walk(source.tree):
            if isinstance(node, ast.Import):
                named = {a.name for a in node.names}
            elif isinstance(node, ast.ImportFrom):
                module = source.absolute(node)
                named = {module, *(f"{module}.{a.name}" for a in node.names)}
            else:
                continue
            if named & modules:
                found.append({"file": path, "line": node.lineno})
    return found


SIMPLE = (ast.Name, ast.Constant, ast.Attribute, ast.Subscript, ast.Call, ast.List, ast.Dict, ast.Set, ast.ListComp, ast.SetComp, ast.DictComp, ast.GeneratorExp, ast.JoinedStr)


def find_nested(source, line):
    """The function or assignment that starts at `line`, with the block it is in."""
    for block in ast.walk(source.tree):
        for statement in getattr(block, "body", []) if not isinstance(block, (ast.Lambda, ast.IfExp)) else []:
            if statement.lineno == line and isinstance(statement, (ast.FunctionDef, ast.AsyncFunctionDef, ast.Assign, ast.AnnAssign)):
                return statement, block
    raise RefactoringError("only functions, methods and variables can be inlined")


def inlined_value(statement, block):
    """The expression a use of the definition stands for, and the parameters in it; a function of several statements has none."""
    if isinstance(statement, (ast.Assign, ast.AnnAssign)):
        if statement.value is None or (isinstance(statement, ast.Assign) and (len(statement.targets) != 1 or not isinstance(statement.targets[0], ast.Name))):
            raise RefactoringError("only a plain assignment of one name can be inlined")
        return statement.value, None
    if isinstance(statement, ast.AsyncFunctionDef) or statement.decorator_list:
        raise RefactoringError("async and decorated functions cannot be inlined")
    if isinstance(block, ast.ClassDef):
        return None, None
    arguments = statement.args
    if arguments.vararg or arguments.kwarg:
        raise RefactoringError("a function that takes *args or **kwargs cannot be inlined")
    body = statement.body[1:] if len(statement.body) > 1 and isinstance(statement.body[0], ast.Expr) and isinstance(statement.body[0].value, ast.Constant) else statement.body
    if len(body) != 1 or not isinstance(body[0], ast.Return) or body[0].value is None:
        return None, None
    if any(isinstance(n, (ast.Yield, ast.YieldFrom, ast.Await)) for n in ast.walk(body[0])):
        raise RefactoringError("generators cannot be inlined")
    return body[0].value, arguments


def bind(arguments, call, place):
    """The expression every parameter stands for in a call."""
    if any(isinstance(a, ast.Starred) for a in call.args) or any(k.arg is None for k in call.keywords):
        raise RefactoringError(f"{place} unpacks its arguments")
    positional = [*arguments.posonlyargs, *arguments.args]
    values = {p.arg: value for p, value in zip(positional, call.args)}
    values.update({k.arg: k.value for k in call.keywords})
    defaults = dict(zip([p.arg for p in positional][len(positional) - len(arguments.defaults) :], arguments.defaults))
    defaults.update({p.arg: d for p, d in zip(arguments.kwonlyargs, arguments.kw_defaults) if d is not None})
    missing = [p.arg for p in [*positional, *arguments.kwonlyargs] if p.arg not in values and p.arg not in defaults]
    if missing or len(call.args) > len(positional):
        raise RefactoringError(f"{place} does not pass the arguments the function takes")
    return values, {name: d for name, d in defaults.items() if name not in values}


class Inliner:
    """Writes the text of nodes with the uses of one definition replaced by its value."""

    def __init__(self, origin, value, arguments):
        self.origin, self.value, self.arguments = origin, value, arguments
        self.defaults = []

    def text(self, source, node, replacements):
        """The source text of `node`, with `replacements` (nodes by id, to a function giving their text) applied inside it."""
        if id(node) in replacements:
            return replacements[id(node)]()
        start, end = source.span(node)
        text, at = "", start
        for child in sorted((c for c in self.pieces(node)), key=lambda c: source.span(c)[0]):
            first, last = source.span(child)
            if first < at:
                continue
            text += source.text[at:first] + self.text(source, child, replacements)
            at = last
        return text + source.text[at:end]

    def pieces(self, node):
        for child in ast.iter_child_nodes(node):
            if hasattr(child, "lineno") and not isinstance(child, ast.JoinedStr):
                yield child
            else:
                yield from self.pieces(child)

    def wrapped(self, text, node, parent):
        alone = isinstance(parent, (ast.Assign, ast.AnnAssign, ast.Return, ast.Expr, ast.keyword)) or (isinstance(parent, ast.Call) and node is not parent.func)
        if isinstance(node, SIMPLE) or (alone and not isinstance(node, (ast.Starred, ast.NamedExpr, ast.Yield))):
            return text
        return f"({text})"

    def call(self, source, call, parent, replacements, place):
        values, defaults = bind(self.arguments, call, place)
        uses = {}
        for node in ast.walk(self.value):
            if isinstance(node, ast.Name) and (node.id in values or node.id in defaults):
                uses.setdefault(node.id, []).append(node)
        for name, value in values.items():
            count = len(uses.get(name, []))
            if count != 1 and not isinstance(value, (ast.Name, ast.Constant, ast.Attribute)):
                raise RefactoringError(f"{place} passes an expression for {name}, which the function uses {count} times")
        inner = {}
        parents = {id(c): n for n in ast.walk(self.value) for c in ast.iter_child_nodes(n)}
        for name, nodes in uses.items():
            for node in nodes:
                holder = parents.get(id(node))
                if name in values:
                    # An argument that is itself a use turns into the inlined expression, which may need parentheses the call did not.
                    shape = self.value if id(values[name]) in replacements else values[name]
                    inner[id(node)] = lambda v=values[name], s=shape, h=holder: self.wrapped(self.text(source, v, replacements), s, h)
                else:
                    self.defaults.append(defaults[name])
                    inner[id(node)] = lambda v=defaults[name], h=holder: self.wrapped(self.origin.text[slice(*self.origin.span(v))], v, h)
        return self.wrapped(self.text(self.origin, self.value, inner), self.value, parent)


def inline(request, warnings):
    sources, name = request["sources"], request["name"]
    origin = Source(request["path"], sources)
    statement, block = find_nested(origin, request["line"])
    value, arguments = inlined_value(statement, block)
    if value is None:
        raise RefactoringError("SEVERAL_STATEMENTS")
    if isinstance(block, ast.ClassDef):
        raise RefactoringError("a class attribute cannot be inlined")
    if any(isinstance(n, ast.Name) and n.id == name for n in ast.walk(value)):
        raise RefactoringError(f"{name} uses itself")
    local = not isinstance(block, ast.Module)
    inliner = Inliner(origin, value, arguments)
    parameters = {a.arg for a in [*arguments.posonlyargs, *arguments.args, *arguments.kwonlyargs]} if arguments is not None else set()
    places = {}
    for reference in request["references"]:
        places.setdefault(reference["file"], set()).add((reference["line"], reference["column"]))
    places.setdefault(str(origin.path), set())
    changed = []
    for path, wanted in places.items():
        source = origin if Path(path) == origin.path else Source(path, sources)
        changed.append(source)
        parents = {id(c): n for n in ast.walk(source.tree) for c in ast.iter_child_nodes(n)}
        replacements, outer = {}, []
        inliner.defaults.clear()
        for node in ast.walk(source.tree):
            if not isinstance(node, (ast.Name, ast.Attribute)) or not hasattr(node, "end_lineno"):
                continue
            end = source.offset(node.end_lineno, node.end_col_offset)
            leaf = node.id if isinstance(node, ast.Name) else node.attr
            line, column = node.end_lineno, len(source.lines[node.end_lineno - 1].encode()[: node.end_col_offset].decode()) - len(leaf)
            if (line, utf16(source.lines[line - 1][:column])) not in wanted or not isinstance(node.ctx, ast.Load):
                continue
            place, parent = f"{path}:{node.lineno}", parents[id(node)]
            if arguments is None:
                target, holder = node, parent
                text = lambda h=parent: inliner.wrapped(origin.text[slice(*origin.span(value))], value, h)
            elif isinstance(parent, ast.Call) and parent.func is node:
                target, holder = parent, parents[id(parent)]
                text = lambda c=parent, h=holder, p=place: inliner.call(source, c, h, replacements, p)
            else:
                raise RefactoringError(f"{place} uses {name} without calling it")
            replacements[id(target)] = text
            outer.append(target)
        for node in outer:
            above = parents.get(id(node))
            while above is not None and id(above) not in replacements:
                above = parents.get(id(above))
            if above is None:
                source.edit(*source.span(node), replacements[id(node)]())
        if source is not origin and outer:
            names = outer_names(origin.text[slice(*origin.span(value))]) - parameters
            for default in inliner.defaults:
                names |= outer_names(origin.text[slice(*origin.span(default))])
            bring_names(origin, source, names - set(dir(builtins)))
        if not request["keep"] or outer:
            for node in ast.walk(source.tree):
                if isinstance(node, ast.ImportFrom) and source.absolute(node) == origin.module and not (source is not origin and source.is_package):
                    drop_aliases(source, node, [a for a in node.names if a.name == name])
    if not request["keep"]:
        first, last = definition_lines(origin, statement)
        if local and len(block.body) == 1:
            origin.edit(*origin.span(statement), "pass")
        elif local:
            origin.edit(origin.starts[first - 1], origin.starts[last], "")
        else:
            cut(origin, first, last)
    return changed_files(changed)


def utf16(text):
    return len(text.encode("utf-16-le")) // 2


def bring_names(origin, source, needed):
    """Imports into `source` the names the inlined code takes from the module it was defined in."""
    provided = {}
    for statement in top_level(origin.tree):
        if isinstance(statement, (ast.Import, ast.ImportFrom)):
            provided.update({a.asname or a.name.split(".")[0]: (statement, a) for a in statement.names})
        else:
            provided.update({bound: None for bound, _ in bound_names(statement)})
    taken = {bound for s in top_level(source.tree) for bound, _ in bound_names(s)}
    for used in sorted(needed & provided.keys()):
        if used in taken:
            raise RefactoringError(f"{source.path} already uses the name {used} for something else")
        if provided[used] is None:
            source.import_name(origin.module, used, used)
        elif isinstance(provided[used][0], ast.ImportFrom):
            source.import_name(origin.absolute(provided[used][0]), provided[used][1].name, used)
        elif used not in {a.asname or a.name.split(".")[0] for s in source.tree.body if isinstance(s, ast.Import) for a in s.names}:
            source.statements.append((spell(provided[used][1]), None))


def inline_body(request, warnings):
    from rope.base import exceptions
    from rope.base.change import ChangeContents
    from rope.base.project import Project
    from rope.refactor.inline import InlineMethod, create_inline

    lines = [(r["file"], r["line"]) for r in request["references"]]
    for file, line in lines:
        # Every call becomes statements of its own in front of its line, so rope repeats a line with two calls.
        if lines.count((file, line)) > 1:
            raise RefactoringError(f"{file}:{line} calls it more than once; split the line first")
    root = Path(request["root"])

    def inside(path):
        return Path(path).relative_to(root).as_posix() if Path(path) != root else ""

    project = Project(str(root), ropefolder=None, source_folders=[inside(s) for s in request["sources"]], python_path=[], save_history=False)
    try:
        inliner = create_inline(project, project.get_file(inside(request["path"])), request["offset"])
        if not isinstance(inliner, InlineMethod):
            raise RefactoringError("only functions, methods and variables can be inlined")
        files = {request["path"], *(r["file"] for r in request["references"])}
        change = inliner.get_changes(remove=not request["keep"], resources=[project.get_file(inside(p)) for p in files])
        return {part.resource.real_path: part.new_contents for part in change.changes if isinstance(part, ChangeContents)}
    except (exceptions.RopeError, SyntaxError) as error:
        raise RefactoringError(str(error) or type(error).__name__) from error
    finally:
        project.close()


def main():
    request = json.load(sys.stdin)
    warnings = []
    try:
        if request["action"] == "importers":
            answer = {"importers": importers(request)}
        else:
            files = {"move": move, "clean": clean, "inline": inline, "inline_body": inline_body, "relocate": relocate}[request["action"]](request, warnings)
            answer = {"files": files, "warnings": sorted(set(warnings))}
    except RefactoringError as error:
        answer = {"error": str(error)}
    json.dump(answer, sys.stdout)


if __name__ == "__main__":
    main()
