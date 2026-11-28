// Moving focus through a menu with a controller's d-pad or stick, or the arrow keys.
// pickNext is pure (rects in, index out) so node can test it; the rest touches the page.

const FOCUSABLE = 'button:not([disabled]), select:not([disabled]), input:not([disabled]):not([type=hidden]), textarea:not([disabled]), a[href], [tabindex="0"]';

// The rect to move to from rects[cur] in dir ('up' | 'down' | 'left' | 'right'), or -1 if there is none.
// The nearest rect in that direction wins, and sideways drift costs double so a row beats a far-off column.
export function pickNext(rects, cur, dir) {
  const ctr = (r) => [r.x + r.w / 2, r.y + r.h / 2];
  const [cx, cy] = ctr(rects[cur]);
  const horiz = dir === 'left' || dir === 'right';
  const sign = dir === 'left' || dir === 'up' ? -1 : 1;
  let best = -1, bestScore = Infinity;
  rects.forEach((r, i) => {
    if (i === cur) return;
    const [x, y] = ctr(r);
    const along = (horiz ? x - cx : y - cy) * sign, across = Math.abs(horiz ? y - cy : x - cx);
    if (along < 1 || across > along * 3 + 40) return; // behind us, or more sideways than forward
    const score = along + across * 2;
    if (score < bestScore) { bestScore = score; best = i; }
  });
  return best;
}

// Visible controls inside a screen element.
export function focusables(scr) {
  return [...scr.querySelectorAll(FOCUSABLE)].filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
  });
}

// Move focus one step in dir within scr. The first press lands on the screen's main (hot) button.
export function moveFocus(scr, dir) {
  const list = focusables(scr);
  if (!list.length) return null;
  document.body.classList.add('padnav');
  const cur = list.indexOf(document.activeElement);
  let next;
  if (cur < 0) next = Math.max(0, list.findIndex((el) => el.classList.contains('hot')));
  else {
    const rects = list.map((el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
    next = pickNext(rects, cur, dir);
    if (next < 0) return list[cur];
  }
  list[next].focus();
  return list[next];
}

// A sideways press on a focused slider or picker changes its value; returns true if it did.
export function nudge(el, dir) {
  if (!el || (dir !== 'left' && dir !== 'right')) return false;
  const d = dir === 'left' ? -1 : 1;
  if (el.tagName === 'INPUT' && el.type === 'range') {
    const step = +el.step || 1, min = +el.min || 0, max = el.max === '' ? 100 : +el.max;
    el.value = Math.min(max, Math.max(min, +el.value + d * step));
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }
  if (el.tagName === 'SELECT') {
    const i = el.selectedIndex + d;
    if (i >= 0 && i < el.options.length) {
      el.selectedIndex = i;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
    return true;
  }
  return false;
}
