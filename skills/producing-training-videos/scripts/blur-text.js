/* global window, document, NodeFilter, MutationObserver */
// Blur every on-page occurrence of the given strings while recording, including text rendered later.
// Set the terms first, in the same eval:
//   agent-browser --session S eval "window.__BLUR_TERMS=['Jane Doe','13800000000'];$(cat blur-text.js)"
// Re-run after every full page load; client-side navigation keeps the observer alive.
(() => {
  const terms = window.__BLUR_TERMS || [];
  const wrap = (root) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const hits = [];
    while (walker.nextNode()) {
      const n = walker.currentNode;
      if (n.parentElement && n.parentElement.dataset.recBlur) continue;
      if (terms.some((s) => n.nodeValue.includes(s))) hits.push(n);
    }
    for (const n of hits) {
      for (const s of terms) {
        const i = n.nodeValue.indexOf(s);
        if (i < 0) continue;
        const r = document.createRange();
        r.setStart(n, i);
        r.setEnd(n, i + s.length);
        const span = document.createElement("span");
        span.dataset.recBlur = "1";
        span.style.filter = "blur(6px)";
        try { r.surroundContents(span); } catch (_error) { /* the page re-rendered this node mid-walk; the observer retries */ }
        break;
      }
    }
  };
  wrap(document.body);
  if (!window.__recBlurObserver) {
    window.__recBlurObserver = new MutationObserver(() => wrap(document.body));
    window.__recBlurObserver.observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  return `blurring ${terms.length} term(s)`;
})()
