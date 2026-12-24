/* global window, document, requestAnimationFrame, innerWidth, innerHeight, addEventListener */
// A drawn cursor for recordings: an automated mouse jumps from point to point, this one glides there and ripples on a click.
// On a phone-sized page it is a touch dot. Its position survives page loads.
(() => {
  if (window.top !== window || window.__recCursor) return;
  window.__recCursor = true;
  const KEY = '__recCursor';
  const ARROW =
    '<svg width="30" height="34" viewBox="0 0 24 27" style="position:absolute;left:-2px;top:-2px;filter:drop-shadow(0 2px 3px rgba(0,0,0,.45))">' +
    '<path d="M3 2v19l5-4.6 3.2 7.4 3.4-1.5-3.2-7.2H18z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  const DOT =
    '<div style="position:absolute;left:-17px;top:-17px;width:34px;height:34px;border-radius:50%;box-sizing:border-box;' +
    'background:rgba(255,255,255,.55);border:2px solid rgba(40,40,40,.55);box-shadow:0 2px 8px rgba(0,0,0,.4)"></div>';

  const start = () => {
    if (!document.body) {
      requestAnimationFrame(start);
      return;
    }
    const host = document.createElement('div');
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;z-index:2147483647;pointer-events:none;will-change:transform';
    host.innerHTML = innerWidth < 500 ? DOT : ARROW;
    document.documentElement.appendChild(host);

    let at = { x: innerWidth * 0.62, y: innerHeight * 0.6 };
    try {
      at = JSON.parse(sessionStorage.getItem(KEY)) || at;
    } catch (_error) {
      /* storage is blocked on this page: start from the default spot */
    }
    let from = at;
    let to = at;
    let began = 0;
    let duration = 1;
    let moving = false;
    const draw = () => {
      host.style.transform = `translate(${at.x}px,${at.y}px)`;
    };
    const step = () => {
      const k = Math.min(1, (performance.now() - began) / duration);
      const eased = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
      at = { x: from.x + (to.x - from.x) * eased, y: from.y + (to.y - from.y) * eased };
      draw();
      moving = k < 1;
      if (moving) requestAnimationFrame(step);
    };
    draw();

    addEventListener(
      'mousemove',
      e => {
        if (Math.abs(e.clientX - to.x) + Math.abs(e.clientY - to.y) < 1) return;
        from = at;
        to = { x: e.clientX, y: e.clientY };
        began = performance.now();
        duration = Math.min(700, Math.max(260, Math.hypot(to.x - from.x, to.y - from.y) * 0.8));
        try {
          sessionStorage.setItem(KEY, JSON.stringify(to));
        } catch (_error) {
          /* storage is blocked on this page: the next page starts from the default spot */
        }
        if (!moving) {
          moving = true;
          requestAnimationFrame(step);
        }
      },
      true
    );
    addEventListener(
      'mousedown',
      e => {
        const ring = document.createElement('div');
        ring.style.cssText =
          `position:fixed;left:${e.clientX - 22}px;top:${e.clientY - 22}px;width:44px;height:44px;border-radius:50%;box-sizing:border-box;` +
          'background:rgba(64,140,255,.35);border:2px solid rgba(64,140,255,.9);z-index:2147483646;pointer-events:none';
        document.documentElement.appendChild(ring);
        const ripple = [
          { transform: 'scale(.3)', opacity: 1 },
          { transform: 'scale(1.15)', opacity: 0 }
        ];
        ring.animate(ripple, { duration: 480, easing: 'ease-out' }).onfinish = () => ring.remove();
      },
      true
    );
  };
  start();
})();
