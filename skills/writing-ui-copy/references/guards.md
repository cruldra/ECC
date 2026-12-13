# 跨技术栈界面文案自动守卫蓝图

优先复用目标仓库现有的 linter 或测试框架挂载守卫，保持零额外重型依赖。

## 选型对照表

| 仓库技术栈 / 现有门禁 | 推荐方案 | 接入位置 |
| --- | --- | --- |
| JS / TS / React / Next.js / Vue（已配 ESLint） | 方案 1：ESLint 语法树自定义规则 | `eslint.config.*`（`lint` 脚本） |
| TS / Vite / React / 管理后台（无 ESLint，有 Vitest/Jest） | 方案 2：零依赖 TypeScript 语法树守卫测试 | `src/test/ui-copy-guard.test.ts`（`lint` 脚本） |
| Python 后端（FastAPI / Django / Flask，有 Pytest） | 方案 3：Python `ast` 守卫测试 | `tests/test_ui_copy_guard.py`（`pytest`） |
| 多语言 JSON / YAML / 小程序 / Flutter ARB 文案包 | 方案 4：结构化键值遍历守卫测试 | 单元测试 / CI `lint` |
| 数据库持久化默认文案 | 方案 5：按旧默认值限定的幂等回填 SQL | 发布回填脚本 |

所有守卫共同遵循四项约束：
1. 仅检查字符串字面量、模板字符串或界面文本节点（忽略注释、import、日志与测试文件）。
2. 跳过已登记的豁免路径（营销页、类型声明、生成代码、测试夹具）。
3. 词表（`COLLOQUIAL_PATTERN` 与 `NONSTANDARD_TERMS`）严格取自本项目确认的 `docs/ui-copy.md` 与真实审查结果。
4. 支持带原因的单行豁免注释，便于保留合法特例（如模型探测固定词或引用用户输入）。

---

## 方案 1：ESLint 自定义语法树规则（`eslint.config.mjs`）

```js
// 词表按本项目 docs/ui-copy.md 填充
const COLLOQUIAL_PATTERN =
  /你|咱|弄|搞|办好|办成|没办|里办|啦|哦|呀|嘛|哈(?!希)|就行|就好|网络开小差|再想想|没成功|没取到|没拿到|没加载出来|用不了|打不开/;

const NONSTANDARD_TERMS = new Map([
  // ["<废弃旧称>", "<项目标准名>"],
  ["已失败", "失败"],
]);

const EXEMPT_FILES = [
  // 替换为本项目的营销目录与测试路径
  "src/app/home/**",
  "src/components/marketing/**",
  "**/*.test.{ts,tsx,js,jsx}",
  "**/__tests__/**",
];

const uiCopyPlugin = {
  rules: {
    "no-colloquial": {
      meta: {
        type: "suggestion",
        messages: {
          colloquial: "请将口语词「{{word}}」改为书面用语，见 docs/ui-copy.md",
          term: "请将「{{word}}」改为标准称谓「{{replacement}}」，见 docs/ui-copy.md",
        },
      },
      create: (context) => {
        const check = (node, text) => {
          if (typeof text !== "string" || !/[\u4e00-\u9fff]/.test(text)) return;
          const match = text.match(COLLOQUIAL_PATTERN);
          if (match) context.report({ node, messageId: "colloquial", data: { word: match[0] } });
          for (const [word, replacement] of NONSTANDARD_TERMS) {
            if (text.includes(word)) {
              context.report({ node, messageId: "term", data: { word, replacement } });
            }
          }
        };
        return {
          Literal: (node) => check(node, node.value),
          TemplateElement: (node) => check(node, node.value.cooked ?? node.value.raw),
          JSXText: (node) => check(node, node.value),
        };
      },
    },
  },
};

// 接入配置数组：
// {
//   files: ["src/**/*.{ts,tsx,js,jsx}"],
//   ignores: EXEMPT_FILES,
//   plugins: { "ui-copy": uiCopyPlugin },
//   rules: { "ui-copy/no-colloquial": "error" },
// }
// 单行豁免写法：// eslint-disable-next-line ui-copy/no-colloquial -- <原因>
```

---

## 方案 2：零依赖 TypeScript 语法树守卫测试（Vitest）

适用于已安装 `typescript` 与 `vitest`、未引入 ESLint 的子包；接入 `package.json` 的 `"lint"` 脚本即可随 CI 运行：

```ts
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

const COLLOQUIAL_PATTERN =
  /你|咱|弄|搞|办好|办成|没办|里办|啦|哦|呀|嘛|哈(?!希)|就行|就好|网络开小差|再想想|没成功|没拿到|用不了|打不开/

const NONSTANDARD_TERMS: ReadonlyArray<readonly [string, string]> = [
  // ['<废弃旧称>', '<项目标准名>'],
  ['已失败', '失败'],
]

const CJK = /[\u4e00-\u9fff]/
const ALLOW_MARKER = /\/\/\s*ui-copy-allow\b/

const allSources = import.meta.glob(['../**/*.ts', '../**/*.tsx'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

const isIgnoredFile = (globKey: string): boolean =>
  globKey.startsWith('../test/') ||
  globKey.includes('.test.') ||
  globKey.includes('.spec.') ||
  globKey.endsWith('.d.ts') ||
  globKey.includes('.gen.')

function collectViolations(filePath: string, source: string): string[] {
  const sf = ts.createSourceFile(
    filePath,
    source,
    ts.ScriptTarget.Latest,
    true,
    filePath.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  )
  const lines = source.split('\n')
  const violations: string[] = []

  const checkText = (node: ts.Node, text: string) => {
    if (!CJK.test(text)) return
    const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf))
    if (ALLOW_MARKER.test(lines[line] ?? '') || ALLOW_MARKER.test(lines[line - 1] ?? '')) return
    const rel = filePath.replace(/^\.\.\//, 'src/')
    const hit = text.match(COLLOQUIAL_PATTERN)
    if (hit) violations.push(`${rel}:${line + 1} 含口语词「${hit[0]}」: ${text.trim().slice(0, 60)}`)
    for (const [word, replacement] of NONSTANDARD_TERMS) {
      if (text.includes(word)) {
        violations.push(`${rel}:${line + 1} 请将「${word}」改为「${replacement}」: ${text.trim().slice(0, 60)}`)
      }
    }
  }

  const visit = (node: ts.Node) => {
    if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node) ||
      ts.isJsxText(node)
    ) {
      checkText(node, node.text)
    }
    ts.forEachChild(node, visit)
  }

  visit(sf)
  return violations
}

describe('界面文案规范守卫', () => {
  it('能拦截口语词与旧称，忽略注释与单行豁免', () => {
    expect(collectViolations('../probe.tsx', 'const a = "网络开小差了";')).toHaveLength(1)
    expect(collectViolations('../probe.tsx', 'const a = "已失败";')).toHaveLength(1)
    expect(collectViolations('../probe.tsx', '// 网络开小差\nconst a = "连接异常";')).toEqual([])
    expect(collectViolations('../probe.tsx', '// ui-copy-allow: 固定词\nconst a = "你好";')).toEqual([])
  })

  it('全部业务源码符合 docs/ui-copy.md 规范', () => {
    const violations = Object.entries(allSources)
      .filter(([key]) => !isIgnoredFile(key))
      .flatMap(([key, source]) => collectViolations(key, source))
    expect(violations).toEqual([])
  })
})
```

---

## 方案 3：Python 后端 `ast` 守卫测试（Pytest）

作用于存放面向用户报错、通知模板与校验提示的模块，自动排除文档字符串（docstring）：

```python
import ast
import re
from pathlib import Path

COLLOQUIAL_RE = re.compile(r"你|咱|弄|搞|办好|办成|没办|啦|哦|呀|嘛|哈(?!希)|就行|就好|没成功|打不开|用不了")
CJK_RE = re.compile(r"[\u4e00-\u9fff]")
ALLOW_RE = re.compile(r"#\s*ui-copy-allow\b")
TARGET_PATHS = [Path("src/notifications"), Path("src/errors")]


def collect_py_violations(path: Path) -> list[str]:
    source = path.read_text(encoding="utf-8")
    lines = source.splitlines()
    tree = ast.parse(source, filename=str(path))
    docstring_ids = {
        id(node.body[0].value)
        for node in ast.walk(tree)
        if isinstance(node, (ast.Module, ast.ClassDef, ast.FunctionDef, ast.AsyncFunctionDef))
        and node.body
        and isinstance(node.body[0], ast.Expr)
        and isinstance(node.body[0].value, ast.Constant)
        and isinstance(node.body[0].value.value, str)
    }
    violations: list[str] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Constant) and isinstance(node.value, str) and id(node) not in docstring_ids:
            if not CJK_RE.search(node.value):
                continue
            lno = node.lineno
            if ALLOW_RE.search(lines[lno - 1]) or (lno > 1 and ALLOW_RE.search(lines[lno - 2])):
                continue
            hit = COLLOQUIAL_RE.search(node.value)
            if hit:
                violations.append(f"{path}:{lno} 含口语词「{hit.group(0)}」: {node.value[:50]}")
    return violations
```

---

## 方案 4：多语言文案包（JSON / YAML / ARB）键值守卫

递归扫描叶子字符串值，跳过显式豁免的顶层命名空间（如 `marketing`）：

```ts
function walkLocale(
  obj: unknown,
  keyPath: string[],
  check: (key: string, val: string) => void,
  exemptTopKeys = new Set(['marketing']),
) {
  if (typeof obj === 'string') {
    check(keyPath.join('.'), obj)
    return
  }
  if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      if (keyPath.length === 0 && exemptTopKeys.has(k)) continue
      walkLocale(v, [...keyPath, k], check, exemptTopKeys)
    }
  }
}
```

---

## 方案 5：库内默认文案幂等回填 SQL

当界面默认文案存储在数据库配置表时，仅更新仍等于旧默认值的行，保留管理员手动修改过的配置：

```sql
UPDATE <配置表名>
SET <值列名> = '<新默认书面文案>', updated_at = NOW()
WHERE <键列名> = '<配置键>'
  AND <值列名> = '<旧默认口语文案>';
```
