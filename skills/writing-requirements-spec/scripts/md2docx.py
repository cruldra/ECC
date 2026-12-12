# /// script
# requires-python = ">=3.10"
# dependencies = []
# ///
"""把需求说明书 Markdown 转成给甲方的 Word：表格占满版心、带框线、表头浅蓝底，列宽按内容分配，并把编号引用自动做成文档内跳转链接。

用法：uv run --script md2docx.py 需求说明书.md   → 同目录生成同名 .docx
依赖：pandoc。不生成目录，因为 pandoc 的目录域会让 Word 打开时弹“是否更新域”。
"""
from __future__ import annotations

import re
import subprocess
import sys
import tempfile
import unicodedata
import zipfile
from pathlib import Path

MIN_WEIGHT, MAX_WEIGHT = 4, 40
MAX_TOOLTIP_LEN = 80
SEPARATOR = re.compile(r"\|(\s*:?-+:?\s*\|)+")
ID_HEADERS = {"编号", "id"}
ID_CELL = re.compile(r"^[A-Z][A-Z0-9]*-\d+(?:\.\d+)*$")
ID_ROW = re.compile(r"^(\s*\|\s*)([A-Z][A-Z0-9]*-\d+(?:\.\d+)*)(\s*\|)(.*)$")
FENCE = re.compile(r"^\s{0,3}(`{3,}|~{3,})")
HEADING = re.compile(r"^\s{0,3}#{1,6}\s")
LINK_DEF = re.compile(r"^\s{0,3}\[[^\]]+\]:\s")
PROTECTED = re.compile(
    r"(`+)(?:(?!\1).)*?\1"
    r"|!?\[[^\]]*\]\((?:\([^()]*\)|[^)])*\)"
    r"|\[[^\]]*\]\[[^\]]*\]"
    r"|\[[^\]]*\]\{[^}]*\}"
    r"|<[^>]+>"
    r"|https?://[A-Za-z0-9._~:/?#\[\]@!$&'*+,;=%-]+"
)

BORDERS = "<w:tblBorders>" + "".join(
    f'<w:{side} w:val="single" w:sz="4" w:space="0" w:color="A6A6A6"/>'
    for side in ("top", "left", "bottom", "right", "insideH", "insideV")
) + "</w:tblBorders>"

# 插入位置遵循 OOXML 元素顺序：style 里 rPr 在 tblPr 前，tblStylePr 里 rPr 在 tcPr 前，
# tcPr 里 shd 在 tcBorders 后、vAlign 前，Hyperlink rPr 里 u 在 color 后。
STYLE_EDITS = [
    ('<w:qFormat />\n    <w:tblPr>',
     '<w:qFormat />\n    <w:rPr><w:sz w:val="20"/></w:rPr>\n    <w:tblPr>'),
    ('<w:tblStylePr w:type="firstRow">\n      <w:tcPr>',
     '<w:tblStylePr w:type="firstRow">\n      <w:rPr><w:b/></w:rPr>\n      <w:tcPr>'),
    ('        </w:tcBorders>\n        <w:vAlign w:val="bottom"/>',
     '        </w:tcBorders>\n        <w:shd w:val="clear" w:color="auto" w:fill="E7EEF7"/>\n'
     '        <w:vAlign w:val="center"/>'),
    ('<w:style w:type="character" w:styleId="Hyperlink">\n'
     '    <w:name w:val="Hyperlink" />\n'
     '    <w:basedOn w:val="BodyTextChar" />\n'
     '    <w:rPr>\n'
     '      <w:color w:val="4F81BD" w:themeColor="accent1" />\n'
     '    </w:rPr>',
     '<w:style w:type="character" w:styleId="Hyperlink">\n'
     '    <w:name w:val="Hyperlink" />\n'
     '    <w:basedOn w:val="BodyTextChar" />\n'
     '    <w:rPr>\n'
     '      <w:color w:val="4F81BD" w:themeColor="accent1" />\n'
     '      <w:u w:val="single" />\n'
     '    </w:rPr>'),
]


def display_width(text: str) -> int:
    """中日韩全角字符按 2 个宽度算，其余按 1 个。"""
    return sum(2 if unicodedata.east_asian_width(ch) in "WF" else 1 for ch in text.strip())


def cells(row: str) -> list[str]:
    return row.strip().strip("|").split("|")


def column_weight(header: str, body: list[str]) -> int:
    """列宽取表头宽度和单元格平均宽度中较大的，限制在 4 到 40 之间，个别长单元格不会把整列撑宽。"""
    mean = sum(map(display_width, body)) / len(body) if body else 0
    return round(min(max(display_width(header), mean, MIN_WEIGHT), MAX_WEIGHT))


def set_column_widths(markdown: str) -> str:
    """按列内容长短改写 pipe table 分隔行的破折号数；pandoc 据此分配 Word 列宽。"""
    lines = markdown.split("\n")
    i = 1
    while i < len(lines):
        if SEPARATOR.fullmatch(lines[i].strip()) and lines[i - 1].startswith("|"):
            end = i + 1
            while end < len(lines) and lines[end].startswith("|"):
                end += 1
            header = cells(lines[i - 1])
            body = [cells(row) for row in lines[i + 1:end]]
            weights = [column_weight(name, [row[col] for row in body if col < len(row)])
                       for col, name in enumerate(header)]
            lines[i] = "|" + "|".join("-" * weight for weight in weights) + "|"
            i = end
        else:
            i += 1
    return "\n".join(lines)


def anchor_id(item_id: str) -> str:
    """把编号转成 Word 书签允许的字母数字下划线锚点名，避免连字符触发哈希或和标题重名。"""
    return "id_" + re.sub(r"[^a-z0-9]+", "_", item_id.lower()).strip("_")


def make_tooltip(text: str) -> str:
    """清理单元格里的行内格式和竖线，作为 Word 链接悬停提示。"""
    plain = re.sub(r"!?\[([^\]]*)\]\([^)]*\)", r"\1", text)
    plain = re.sub(r"[`*]+", "", plain).replace(r"\|", "/").replace("|", "/")
    plain = re.sub(r"\s+", " ", plain).strip()
    if len(plain) > MAX_TOOLTIP_LEN:
        return plain[:MAX_TOOLTIP_LEN - 1].rstrip() + "…"
    return plain


def format_link(item_id: str, anchor: str, tooltip: str) -> str:
    if not tooltip:
        return f"[{item_id}](#{anchor})"
    escaped = tooltip.replace("\\", "\\\\").replace('"', '\\"')
    return f'[{item_id}](#{anchor} "{escaped}")'


def frontmatter_end(lines: list[str]) -> int:
    """文档以 YAML 元数据块开头时返回其后第一行下标，否则返回 0。"""
    if not lines or lines[0].strip() != "---":
        return 0
    for i in range(1, len(lines)):
        if lines[i].strip() in {"---", "..."}:
            return i + 1
    return 0


def code_line_mask(lines: list[str]) -> list[bool]:
    """标记 YAML frontmatter 和围栏代码块内的行，避免误识别或改写。"""
    skip = [False] * len(lines)
    start = frontmatter_end(lines)
    for i in range(start):
        skip[i] = True
    fence: tuple[str, int] | None = None
    for i in range(start, len(lines)):
        m = FENCE.match(lines[i])
        if fence is None:
            if m:
                fence = (m.group(1)[0], len(m.group(1)))
                skip[i] = True
        else:
            skip[i] = True
            if (m and m.group(1)[0] == fence[0]
                    and len(m.group(1)) >= fence[1]
                    and lines[i][m.end():].strip() == ""):
                fence = None
    return skip


def is_id_table_header(line: str) -> bool:
    row = cells(line)
    return bool(row) and row[0].strip().strip("*").strip().lower() in ID_HEADERS


def collect_definitions(lines: list[str], skip: list[bool]) -> dict[str, tuple[int, str, str]]:
    """收集编号表第一列定义的所有条目，返回 编号 → (定义行号, 锚点名, 悬停提示)。"""
    defs: dict[str, tuple[int, str, str]] = {}
    i = 1
    while i < len(lines):
        if (not skip[i] and not skip[i - 1]
                and SEPARATOR.fullmatch(lines[i].strip())
                and lines[i - 1].startswith("|")
                and is_id_table_header(lines[i - 1])):
            row = i + 1
            while row < len(lines) and not skip[row] and lines[row].startswith("|"):
                parts = re.split(r"(?<!\\)\|", lines[row].strip().strip("|"))
                item_id = parts[0].strip() if parts else ""
                if ID_CELL.fullmatch(item_id) and item_id not in defs:
                    tooltip = make_tooltip(parts[1]) if len(parts) > 1 else ""
                    defs[item_id] = (row, anchor_id(item_id), tooltip)
                row += 1
            i = row
        else:
            i += 1
    return defs


def replace_refs(text: str, ref_re: re.Pattern[str], links: dict[str, str], skip_id: str | None = None) -> str:
    """把不在行内代码、已有链接、标签或网址内的编号替换成内部跳转链接。"""
    def sub_chunk(chunk: str) -> str:
        return ref_re.sub(
            lambda m: m.group(1) if m.group(1) == skip_id else links[m.group(1)],
            chunk,
        )

    out, pos = [], 0
    for match in PROTECTED.finditer(text):
        out.append(sub_chunk(text[pos:match.start()]))
        out.append(match.group(0))
        pos = match.end()
    out.append(sub_chunk(text[pos:]))
    return "".join(out)


def link_references(markdown: str) -> str:
    """给编号表第一列加书签锚点，把全文对这些编号的引用做成文档内跳转链接。"""
    lines = markdown.split("\n")
    skip = code_line_mask(lines)
    defs = collect_definitions(lines, skip)
    if not defs:
        return markdown
    def_rows = {row: item_id for item_id, (row, _, _) in defs.items()}
    links = {item_id: format_link(item_id, anchor, tip) for item_id, (_, anchor, tip) in defs.items()}
    id_pattern = "|".join(re.escape(k) for k in sorted(defs, key=len, reverse=True))
    ref_re = re.compile(rf"(?<![A-Za-z0-9_-])({id_pattern})(?![A-Za-z0-9_-]|\.\d)")

    out = []
    for i, line in enumerate(lines):
        if skip[i] or HEADING.match(line) or LINK_DEF.match(line) or SEPARATOR.fullmatch(line.strip()):
            out.append(line)
        elif i in def_rows:
            own_id = def_rows[i]
            match = ID_ROW.match(line)
            if match:
                _, anchor, _ = defs[own_id]
                rest = replace_refs(match.group(4), ref_re, links, skip_id=own_id)
                out.append(f"{match.group(1)}[{own_id}]{{#{anchor}}}{match.group(3)}{rest}")
            else:
                out.append(line)
        else:
            out.append(replace_refs(line, ref_re, links))
    return "\n".join(out)


def patch_styles(styles: str) -> str:
    for old, new in STYLE_EDITS:
        if styles.count(old) != 1:
            sys.exit(f"pandoc 默认样式和预期不一致，找不到：{old[:50]!r}")
        styles = styles.replace(old, new)
    return styles


def patch_tables(document: str) -> str:
    """每张表直接写框线并占满版心，不认表格样式的预览器（QuickLook、WPS）也能显示框线。"""
    def patch(match: re.Match) -> str:
        tbl_pr = match.group(0).replace('<w:tblW w:type="auto" w:w="0" />', '<w:tblW w:type="pct" w:w="5000" />')
        anchor = "<w:tblLayout" if "<w:tblLayout" in tbl_pr else "<w:tblLook"
        return tbl_pr.replace(anchor, BORDERS + anchor, 1)
    return re.sub(r"<w:tblPr>.*?</w:tblPr>", patch, document)


def rewrite_docx(src: Path, dst: Path, edits: dict) -> None:
    with zipfile.ZipFile(src) as zin, zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED) as zout:
        for item in zin.infolist():
            data = zin.read(item)
            if item.filename in edits:
                data = edits[item.filename](data.decode("utf-8")).encode("utf-8")
            zout.writestr(item, data)


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit("用法：md2docx.py 需求说明书.md")
    source = Path(sys.argv[1]).resolve()
    target = source.with_suffix(".docx")
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        default_ref, ref, md, raw = tmp / "default.docx", tmp / "ref.docx", tmp / "in.md", tmp / "raw.docx"
        default_ref.write_bytes(subprocess.run(
            ["pandoc", "--print-default-data-file", "reference.docx"], check=True, capture_output=True).stdout)
        rewrite_docx(default_ref, ref, {"word/styles.xml": patch_styles})
        prepared = link_references(set_column_widths(source.read_text(encoding="utf-8")))
        md.write_text(prepared, encoding="utf-8")
        subprocess.run(["pandoc", str(md), "-o", str(raw), f"--reference-doc={ref}",
                        f"--resource-path={source.parent}"], check=True)
        rewrite_docx(raw, target, {"word/document.xml": patch_tables})
    print(target)


if __name__ == "__main__":
    main()
