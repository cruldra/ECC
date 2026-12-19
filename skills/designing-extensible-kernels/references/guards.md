# Guard Tests for Extensible Kernels

Copy-ready guard patterns for [SKILL.md](../SKILL.md). Both guards follow the same rollout rule as `organizing-code`: violations that already exist go into a shrink-only allowlist, new violations fail CI, and fixed entries fail with a reminder to delete them.

## 1. Core Purity Guard (Dynamic Module-Prefix Scan)

Never hardcode a static list of three module prefixes — the fourth module you add will silently leak into the core. Read module names straight from the repository's manifest directory (`mods/*/mod.toml`, `plugins/*/manifest.json`, etc.), plus any removed legacy module names you want to keep banned.

Skip literal asset/source filenames (`.png`, `.toml`, `.lua`, `.json`) so file loaders do not trip the check. Keep the data/engine core allowlist **empty**; allow a shrink-only exception only for documented presentation readout slots whose namespace collides with a module name.

### Rust Pattern (Workspace Integration Test)

```rust
fn discover_mod_prefixes(repo_root: &Path) -> Vec<String> {
    let mut names = BTreeSet::new();
    for entry in fs::read_dir(repo_root.join("mods")).unwrap().flatten() {
        let path = entry.path();
        if path.is_dir() && path.join("mod.toml").is_file() {
            names.insert(path.file_name().unwrap().to_string_lossy().into_owned());
        }
    }
    names.into_iter().map(|name| format!("{name}.")).collect()
}
```

Scan every non-test `.rs` file (skipping line comments, block comments, char literals, and `#[cfg(test)]` blocks) for normal and raw string literals matching `prefixes.iter().any(|p| lit.starts_with(p)) && !is_asset_filename(lit)`.

## 2. Script Hygiene Guard (Declared Keys + Max Lines)

When domain logic moves into scripts (Lua, JS, Python, DSL), compile-time checks disappear. Pair the core purity guard with a script guard that verifies:

1. Every script file stays at or below `MAX_LINES` (800), preventing core complexity from simply relocating into monolithic scripts.
2. Every `<module>.<key>` string literal in scripts exists in either `modules/<module>/defs/*` or a script registration call (`panel`, `readout`, `map_mode`, `event`), catching typos and deleted keys before runtime.

### Python Pattern (Executable Guard Template)

Copy this into `tests/test_kernel_guards.py` and adjust `CORE_DIR`, `MODULES_DIR`, and `MANIFEST_NAME` to match your repository layout.

```python
"""Guard an extensible kernel: core knows no module keys; scripts stay under MAX_LINES and reference declared keys."""

from __future__ import annotations

import re
import tomllib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CORE_DIR = ROOT / "core"
MODULES_DIR = ROOT / "modules"
MANIFEST_NAME = "module.toml"
MAX_SCRIPT_LINES = 800
ASSET_EXTENSIONS = {"png", "jpg", "jpeg", "toml", "lua", "py", "json", "txt", "glb"}
STRING_LITERAL_RE = re.compile(r"""(['"])((?:\\.|(?!\1)[^\\\n])*)\1""")

# Shrink-only allowlists: delete an entry as soon as the violation is fixed.
ALLOWED_CORE_HITS: set[tuple[str, str]] = set()
ALLOWED_LONG_SCRIPTS: set[str] = set()


def discover_modules() -> set[str]:
    return {
        path.parent.name
        for path in MODULES_DIR.glob(f"*/{MANIFEST_NAME}")
        if path.is_file()
    }


def is_asset_filename(literal: str) -> bool:
    return "." in literal and literal.rsplit(".", 1)[1].lower() in ASSET_EXTENSIONS


def strip_line_comments(text: str, marker: str) -> str:
    return "\n".join(line.split(marker, 1)[0] for line in text.splitlines())


def core_violations(modules: set[str]) -> set[tuple[str, str]]:
    prefixes = tuple(f"{name}." for name in sorted(modules))
    found: set[tuple[str, str]] = set()
    for path in sorted(CORE_DIR.rglob("*.py")):
        rel = path.relative_to(ROOT).as_posix()
        code = strip_line_comments(path.read_text(encoding="utf-8"), "#")
        for match in STRING_LITERAL_RE.finditer(code):
            lit = match.group(2)
            if lit.startswith(prefixes) and not is_asset_filename(lit):
                found.add((rel, lit))
    return found


def declared_keys(modules: set[str]) -> set[str]:
    keys: set[str] = set()
    for mod in modules:
        for def_file in (MODULES_DIR / mod / "defs").glob("*.toml"):
            data = tomllib.loads(def_file.read_text(encoding="utf-8"))
            for key in data:
                keys.add(f"{mod}.{key}")
    return keys


def script_key_violations(modules: set[str]) -> list[str]:
    known = declared_keys(modules)
    key_re = re.compile(r"^([a-zA-Z0-9_-]+)\.([a-zA-Z0-9_-]+)$")
    bad: list[str] = []
    for path in sorted(MODULES_DIR.rglob("*.lua")):
        rel = path.relative_to(ROOT).as_posix()
        code = strip_line_comments(path.read_text(encoding="utf-8"), "--")
        for line_no, line in enumerate(code.splitlines(), 1):
            for match in STRING_LITERAL_RE.finditer(line):
                lit = match.group(2)
                m = key_re.match(lit)
                if m and m.group(1) in modules and not is_asset_filename(lit) and lit not in known:
                    bad.append(f"{rel}:{line_no}: undeclared key {lit!r}")
    return bad


def long_script_violations() -> set[str]:
    return {
        path.relative_to(ROOT).as_posix()
        for path in sorted(MODULES_DIR.rglob("*.lua"))
        if len(path.read_text(encoding="utf-8").splitlines()) > MAX_SCRIPT_LINES
    }


def test_core_never_hardcodes_module_keys():
    modules = discover_modules()
    found = core_violations(modules)
    new = found - ALLOWED_CORE_HITS
    stale = ALLOWED_CORE_HITS - found
    assert not new, f"Core code references module keys: {sorted(new)}"
    assert not stale, f"Delete fixed entries from ALLOWED_CORE_HITS: {sorted(stale)}"


def test_scripts_only_reference_declared_keys():
    modules = discover_modules()
    bad = script_key_violations(modules)
    assert not bad, "Undeclared module keys in scripts:\n" + "\n".join(bad)


def test_scripts_stay_within_max_lines():
    found = long_script_violations()
    new = found - ALLOWED_LONG_SCRIPTS
    stale = ALLOWED_LONG_SCRIPTS - found
    assert not new, f"Split scripts over {MAX_SCRIPT_LINES} lines: {sorted(new)}"
    assert not stale, f"Delete fixed entries from ALLOWED_LONG_SCRIPTS: {sorted(stale)}"
```
