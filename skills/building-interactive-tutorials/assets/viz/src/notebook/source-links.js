import { readFile, stat } from 'node:fs/promises';

const KEYWORDS = 'def|class|function\\*?|const|let|var|type|interface|enum|struct|trait|fn|func';
const LINES = /^L(\d+)(?:-L(\d+))?$/;

/**
 * 找出 `name` 在源码里定义在第几行，从 1 数起；同名的有几处时取缩进最少的那处，嵌在别的函数里的排在后面。
 *
 * @return 行号；源码里没有定义它时为 `undefined`
 */
export function definitionLine(source, name) {
  const escaped = name.replace(/[$]/g, '\\$&');
  const definition = new RegExp(`^(\\s*)(?:(?:export|default|declare|abstract|async|pub(?:\\([^)]*\\))?|unsafe)\\s+)*(?:${KEYWORDS})\\s+${escaped}(?![\\w$])`);
  let found;
  for (const [i, text] of source.split('\n').entries()) {
    const indent = definition.exec(text)?.[1].length;
    if (indent !== undefined && (found === undefined || indent < found.indent)) found = { line: i + 1, indent };
  }
  return found?.line;
}

/**
 * 把 `#` 后面的函数名换成它现在的行号 `L42`；`L42-L58` 这样的行号范围原样返回。
 *
 * @param path 源码文件，相对于打包时所在的目录
 * @throws [Error] 文件不存在、文件里没有这个名字，或者行号超出了文件
 */
async function pinLine(path, fragment) {
  const source = await readFile(path, 'utf8');
  const lines = LINES.exec(fragment);
  if (lines) {
    const [start, end = start] = lines.slice(1).filter(Boolean).map(Number);
    if (start < 1 || end < start || end > source.split('\n').length) throw new Error(`${path}#${fragment} 的行号不在文件里`);
    return fragment;
  }
  const line = definitionLine(source, fragment);
  if (line === undefined) throw new Error(`${path} 里没有定义 ${fragment}`);
  return `L${line}`;
}

/**
 * 打包时把源码链接里的函数名换成它现在的行号：`../src/train.py#train` 变成 `../src/train.py#L42`。
 *
 * 代码挪了位置，重新打包链接就跟着对上。
 *
 * @param page 页面正文，或者写着演示说明的脚本；脚本里的链接要把路径写全，不能用变量拼
 * @throws [Error] 链接的文件或行号对不上，见 [pinLine]
 */
export async function pinSourceLines(page) {
  const links = [...new Set([...page.matchAll(/href="([^"#:]+#[^"]+)"/g)].map((m) => m[1]))].filter((href) => !/\.html?#/.test(href));
  const pinned = new Map(await Promise.all(links.map(async (href) => {
    const [path, fragment] = href.split('#');
    return [href, `${path}#${await pinLine(decodeURIComponent(path), decodeURIComponent(fragment))}`];
  })));
  return page.replace(/href="([^"#:]+#[^"]+)"/g, (whole, href) => `href="${pinned.get(href) ?? href}"`);
}

/**
 * 给组件图里每个组件的 `code` 配上源码链接，让读者从说明框直接打开那段代码。
 *
 * 只写了路径、仓库里又没有这个文件的（改版前的旧文件、目录）没有链接，照样显示成文字；写了函数名就必须找得到。
 *
 * @param graphs 各张组件图
 * @param root 从页面所在目录到仓库根目录的相对路径，如 `../`
 * @return 以 `code` 原文为键的链接，相对于页面；没有链接的为 `null`
 * @throws [Error] 写了函数名，但文件或函数对不上，见 [pinLine]
 */
export async function codeLinks(graphs, root) {
  const codes = new Set(graphs.flatMap((graph) => graph.nodes).map((node) => node.code).filter(Boolean));
  const links = await Promise.all([...codes].map(async (code) => {
    const [path, fragment] = code.split('#');
    const href = root + path.split('/').map(encodeURIComponent).join('/');
    if (fragment) return [code, `${href}#${await pinLine(root + path, fragment)}`];
    const isFile = await stat(root + path).then((s) => s.isFile(), () => false);
    return [code, isFile ? href : null];
  }));
  return Object.fromEntries(links);
}
