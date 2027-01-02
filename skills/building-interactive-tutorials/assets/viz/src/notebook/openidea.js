/**
 * 拼出在 [OpenIDEA](https://github.com/l0ng-ai/openidea) 里打开本机文件的链接。
 *
 * 链接带着行号（`#L39`、`#L39-L58`）时，打开后定位到那几行；官方版只认起始行，结束行要打过补丁的版本才认。
 *
 * @param href 源码链接，相对于页面
 * @param pageUrl 页面自己的 `file://` 地址，文件的绝对路径由它推出来
 */
export function openIdeaLink(href, pageUrl) {
  // Windows 的路径在网址里多一个开头的斜杠（`/C:/…`），去掉才是绝对路径
  const { pathname, hash } = new URL(href, pageUrl);
  const path = decodeURIComponent(pathname).replace(/^\/(?=[A-Za-z]:)/, '');
  const [, line, endLine] = /^#L(\d+)(?:-L(\d+))?$/.exec(hash) ?? [];
  return `openidea://open?file=${encodeURIComponent(path)}${line ? `&line=${line}` : ''}${endLine ? `&endLine=${endLine}` : ''}`;
}

/**
 * 把 `root` 里指向仓库源码的相对链接改成在 OpenIDEA 里打开，而不是在浏览器里显示文件内容。
 *
 * 绝对路径由当前页面的位置推出来，所以仓库放在哪台电脑、哪个目录都能用；指向别的 `.html` 页面的链接保持在浏览器里打开。只在页面通过 `file://` 打开时生效，部署到网站上时链接保持原样。
 */
export function openSourceLinksInOpenIdea(root) {
  if (location.protocol !== 'file:') return;
  for (const a of root.querySelectorAll('a[href]')) {
    const href = a.getAttribute('href');
    if (/^([a-z]+:|#)/i.test(href) || /\.html?($|#)/.test(href)) continue;
    a.href = openIdeaLink(href, location.href);
    a.title = '在 OpenIDEA 中打开';
  }
}
