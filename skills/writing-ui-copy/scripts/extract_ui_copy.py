# /// script
# requires-python = ">=3.10"
# dependencies = []
# ///
"""Extract user-facing CJK UI copy lines across frontend, mobile, mini-program, backend, and i18n files.

Zero external dependencies (Python 3.10+ stdlib only).
Filters out comments, docstrings, test files, generated files, and obvious debug logging lines,
then optionally balances output into N sharded audit files for parallel review.
"""

from __future__ import annotations

import argparse
import fnmatch
import json
import re
import sys
from collections import Counter
from pathlib import Path

CJK_RE = re.compile(r"[\u4e00-\u9fff]")
JSX_COMMENT_RE = re.compile(r"\{\s*/\*.*?\*/\s*\}")
HTML_COMMENT_RE = re.compile(r"<!--.*?-->")

DEFAULT_SKIP_DIRS = {
    ".git",
    ".hg",
    ".svn",
    ".next",
    ".nuxt",
    ".output",
    ".svelte-kit",
    ".turbo",
    ".venv",
    "venv",
    "__pycache__",
    "node_modules",
    "dist",
    "build",
    "out",
    "target",
    "coverage",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    "vendor",
    "Pods",
}

DEFAULT_EXTS = {
    ".ts",
    ".tsx",
    ".js",
    ".jsx",
    ".vue",
    ".svelte",
    ".wxml",
    ".html",
    ".dart",
    ".swift",
    ".kt",
    ".java",
    ".go",
    ".py",
    ".json",
    ".yaml",
    ".yml",
}

C_STYLE_EXTS = {".ts", ".tsx", ".js", ".jsx", ".dart", ".swift", ".kt", ".java", ".go"}
MARKUP_EXTS = {".vue", ".svelte", ".wxml", ".html"}
LOCALE_EXTS = {".json", ".yaml", ".yml"}

LOG_LINE_RE = re.compile(
    r"\b(?:console\.(?:log|debug|info|warn|error)|logger\.(?:debug|info|warning|error|exception)|logging\.(?:debug|info|warning|error)|log\.(?:Print|Printf|Println|Debug|Info|Warn|Error)|fmt\.Print)\b"
)


def is_test_or_generated(rel_posix: str) -> bool:
    parts = rel_posix.split("/")
    name = parts[-1]
    if any(p in {"__tests__", "tests", "test", "__mocks__", "fixtures", "__fixtures__"} for p in parts[:-1]):
        return True
    if any(tok in name for tok in (".test.", ".spec.", "_test.", ".stories.", ".mock.", ".fixture.")):
        return True
    if name.startswith("test_") and name.endswith(".py"):
        return True
    if name.endswith((".d.ts", ".gen.ts", ".gen.tsx", ".min.js", "package-lock.json", "pnpm-lock.yaml")):
        return True
    if name in {"package.json", "tsconfig.json", "jsconfig.json", "composer.json"}:
        return True
    return False


def matches_exclude(rel_posix: str, excludes: list[str]) -> bool:
    for pat in excludes:
        norm = pat.strip().strip("/")
        if not norm:
            continue
        if rel_posix == norm or rel_posix.startswith(norm + "/"):
            return True
        if fnmatch.fnmatch(rel_posix, pat) or fnmatch.fnmatch(rel_posix, f"*/{pat}"):
            return True
    return False


def strip_trailing_c_comment(line: str) -> str:
    if "//" not in line or "http://" in line or "https://" in line:
        return line
    m = re.search(r"(^|\s)//.*$", line)
    if not m:
        return line
    before = line[: m.start()]
    if before.count('"') % 2 == 0 and before.count("'") % 2 == 0 and before.count("`") % 2 == 0:
        return before
    return line


def strip_trailing_hash_comment(line: str) -> str:
    if "#" not in line:
        return line
    m = re.search(r"(^|\s)#.*$", line)
    if not m:
        return line
    before = line[: m.start()]
    if before.count('"') % 2 == 0 and before.count("'") % 2 == 0:
        return before
    return line


def extract_c_style(lines: list[str]) -> list[str]:
    out: list[str] = []
    in_block = False
    for idx, raw in enumerate(lines, 1):
        s = raw.strip()
        if in_block:
            if "*/" in s:
                in_block = False
                after = s.split("*/", 1)[1].strip()
                if after and CJK_RE.search(after) and not LOG_LINE_RE.search(after):
                    out.append(f"L{idx}: {after}")
            continue
        if s.startswith("/*"):
            if "*/" not in s:
                in_block = True
            else:
                after = s.split("*/", 1)[1].strip()
                if after and CJK_RE.search(after) and not LOG_LINE_RE.search(after):
                    out.append(f"L{idx}: {after}")
            continue
        if s.startswith(("//", "*")):
            continue
        cleaned = JSX_COMMENT_RE.sub("", raw)
        cleaned = strip_trailing_c_comment(cleaned)
        if not CJK_RE.search(cleaned) or LOG_LINE_RE.search(cleaned):
            continue
        out.append(f"L{idx}: {cleaned.strip()}")
    return out


def extract_markup(lines: list[str]) -> list[str]:
    out: list[str] = []
    in_html_comment = False
    in_c_block = False
    for idx, raw in enumerate(lines, 1):
        s = raw.strip()
        if in_html_comment:
            if "-->" in s:
                in_html_comment = False
            continue
        if in_c_block:
            if "*/" in s:
                in_c_block = False
            continue
        if s.startswith("<!--"):
            if "-->" not in s:
                in_html_comment = True
            continue
        if s.startswith("/*"):
            if "*/" not in s:
                in_c_block = True
            continue
        if s.startswith(("//", "*")):
            continue
        cleaned = HTML_COMMENT_RE.sub("", raw)
        cleaned = strip_trailing_c_comment(cleaned)
        if not CJK_RE.search(cleaned) or LOG_LINE_RE.search(cleaned):
            continue
        out.append(f"L{idx}: {cleaned.strip()}")
    return out


def extract_python(lines: list[str]) -> list[str]:
    out: list[str] = []
    in_docstring: str | None = None
    for idx, raw in enumerate(lines, 1):
        s = raw.strip()
        if in_docstring:
            if in_docstring in s:
                in_docstring = None
            continue
        if s.startswith("#"):
            continue
        for quote in ('"""', "'''"):
            if s.startswith(quote):
                rest = s[3:]
                if quote not in rest:
                    in_docstring = quote
                s = ""
                break
        if not s:
            continue
        cleaned = strip_trailing_hash_comment(raw)
        if not CJK_RE.search(cleaned) or LOG_LINE_RE.search(cleaned):
            continue
        out.append(f"L{idx}: {cleaned.strip()}")
    return out


def extract_locale(lines: list[str], ext: str) -> list[str]:
    out: list[str] = []
    for idx, raw in enumerate(lines, 1):
        s = raw.strip()
        if ext in {".yaml", ".yml"} and s.startswith("#"):
            continue
        if CJK_RE.search(raw):
            out.append(f"L{idx}: {s}")
    return out


def extract_file(path: Path) -> list[str]:
    try:
        text = path.read_text(encoding="utf-8", errors="ignore")
    except OSError:
        return []
    if not CJK_RE.search(text):
        return []
    lines = text.splitlines()
    ext = path.suffix.lower()
    if ext in C_STYLE_EXTS:
        return extract_c_style(lines)
    if ext in MARKUP_EXTS:
        return extract_markup(lines)
    if ext == ".py":
        return extract_python(lines)
    if ext in LOCALE_EXTS:
        return extract_locale(lines, ext)
    return [f"L{i}: {l.strip()}" for i, l in enumerate(lines, 1) if CJK_RE.search(l)]


def walk_files(roots: list[Path], cwd: Path, exts: set[str], excludes: list[str]) -> list[tuple[str, Path]]:
    found: list[tuple[str, Path]] = []
    seen: set[Path] = set()
    for root in roots:
        if not root.exists():
            continue
        candidates = [root] if root.is_file() else sorted(root.rglob("*"))
        for p in candidates:
            if not p.is_file():
                continue
            resolved = p.resolve()
            if resolved in seen:
                continue
            if any(part in DEFAULT_SKIP_DIRS for part in p.relative_to(root).parts):
                continue
            if p.suffix.lower() not in exts:
                continue
            try:
                rel = p.resolve().relative_to(cwd.resolve()).as_posix()
            except ValueError:
                rel = p.as_posix()
            if is_test_or_generated(rel) or matches_exclude(rel, excludes):
                continue
            seen.add(resolved)
            found.append((rel, p))
    return sorted(found, key=lambda x: x[0])


def main() -> int:
    parser = argparse.ArgumentParser(description="Extract CJK UI copy lines across stacks for auditing.")
    parser.add_argument("--root", action="append", default=[], help="Root directory or file to scan (repeatable; default '.')")
    parser.add_argument("--exclude", action="append", default=[], help="Relative prefix or glob to exclude (repeatable)")
    parser.add_argument("--ext", action="append", default=[], help="Extra file extensions to include (e.g. .mdx)")
    parser.add_argument("--shards", type=int, default=1, help="Number of balanced output shard files (default 1)")
    parser.add_argument("--out-dir", type=Path, help="Directory to write shard files and summary.json")
    parser.add_argument("--stats-only", action="store_true", help="Print file/line counts by extension and top folder only")
    args = parser.parse_args()

    cwd = Path.cwd()
    roots = [Path(r) for r in args.root] if args.root else [cwd]
    exts = set(DEFAULT_EXTS) | {e if e.startswith(".") else f".{e}" for e in args.ext}
    shards_n = max(1, args.shards)

    files = walk_files(roots, cwd, exts, args.exclude)
    extracted: list[tuple[str, list[str]]] = []
    ext_counts: Counter[str] = Counter()
    dir_counts: Counter[str] = Counter()
    total_lines = 0

    for rel, path in files:
        hits = extract_file(path)
        if not hits:
            continue
        extracted.append((rel, hits))
        ext_counts[path.suffix.lower()] += len(hits)
        parts = rel.split("/")
        bucket = "/".join(parts[:2]) if len(parts) >= 2 else parts[0]
        dir_counts[bucket] += len(hits)
        total_lines += len(hits)

    summary = {
        "files_with_cjk": len(extracted),
        "total_lines": total_lines,
        "by_ext": dict(ext_counts.most_common()),
        "by_folder": dict(dir_counts.most_common(30)),
    }

    if args.stats_only or not args.out_dir:
        print(json.dumps(summary, ensure_ascii=False, indent=2))
        if not args.stats_only and not args.out_dir:
            for rel, hits in extracted:
                print(f"\n=== {rel} ===")
                print("\n".join(hits))
        return 0

    args.out_dir.mkdir(parents=True, exist_ok=True)

    # Group files by top-level bucket to keep related modules together, then greedily balance across shards
    buckets: dict[str, list[tuple[str, list[str]]]] = {}
    for rel, hits in extracted:
        parts = rel.split("/")
        key = "/".join(parts[:3]) if len(parts) >= 3 else parts[0]
        buckets.setdefault(key, []).append((rel, hits))

    ordered_groups = sorted(buckets.values(), key=lambda g: sum(len(h) for _, h in g), reverse=True)
    shard_items: list[list[tuple[str, list[str]]]] = [[] for _ in range(shards_n)]
    shard_sizes = [0] * shards_n

    for group in ordered_groups:
        target = min(range(shards_n), key=lambda i: shard_sizes[i])
        shard_items[target].extend(group)
        shard_sizes[target] += sum(len(h) for _, h in group)

    shard_meta = []
    for i, items in enumerate(shard_items, 1):
        items.sort(key=lambda x: x[0])
        out_path = args.out_dir / f"shard_{i}.txt"
        body = "".join(f"\n=== {rel} ===\n" + "\n".join(hits) + "\n" for rel, hits in items)
        out_path.write_text(body, encoding="utf-8")
        shard_meta.append({
            "file": str(out_path),
            "files": len(items),
            "lines": sum(len(h) for _, h in items),
        })

    summary["shards"] = shard_meta
    (args.out_dir / "summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
