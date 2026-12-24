#!/bin/bash
# Scroll the page's main scroll area smoothly; a plain scroll jumps in one frame, which no frame rate can make smooth.
#   glide.sh <session> <pixels, negative for up> [milliseconds, default 1400]
agent-browser --session "$1" eval "(() => {
  const root = document.scrollingElement;
  const area = [root, ...document.querySelectorAll('*')]
    .filter(e => e.scrollHeight > e.clientHeight + 60 && (e === root || /auto|scroll/.test(getComputedStyle(e).overflowY)))
    .sort((a, b) => b.clientHeight * b.clientWidth - a.clientHeight * a.clientWidth)[0];
  if (!area) return 'nothing to scroll';
  const from = area.scrollTop, began = performance.now(), ms = ${3:-1400};
  return new Promise(done => (function step() {
    const k = Math.min(1, (performance.now() - began) / ms);
    area.scrollTop = from + $2 * (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
    k < 1 ? requestAnimationFrame(step) : done('scrolled to ' + Math.round(area.scrollTop));
  })());
})()"
