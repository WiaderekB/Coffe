// Keep the live controls in place. Only short-lived visual layers move.
const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const playing = new Set();
const ease = 'cubic-bezier(.2,.72,.28,1)';
reduced?.addEventListener('change', () => {
  if (reduced.matches) for (const animation of playing) animation.cancel();
});

function play(node, frames, duration, cleanup = () => {}) {
  if (reduced?.matches || !node?.animate) return cleanup();
  const animation = node.animate(frames, {duration, easing:ease});
  playing.add(animation);
  const done = () => { playing.delete(animation); cleanup(); };
  animation.finished.then(done, done);
}

function stop(node) {
  for (const animation of node.getAnimations?.() || []) {
    if (playing.has(animation)) animation.cancel();
  }
}

export function reveal(node, direction = 0, duration = 180) {
  if (!node) return;
  stop(node);
  const transform = direction ? `translateX(${12 * direction}px)` : 'translateY(6px)';
  play(node, [{opacity:.35, transform}, {opacity:1, transform:'none'}], duration);
}

// Measure in the scrollable strip's coordinates, including a partially moved indicator.
export function glide(previous, next) {
  if (!next || next === previous) return;
  const strip = next.parentElement;
  const active = strip.querySelector('.moving-indicator');
  const from = (active || previous)?.getBoundingClientRect();
  if (active) {stop(active);active.remove();}
  if (next.offsetLeft < strip.scrollLeft || next.offsetLeft + next.offsetWidth > strip.scrollLeft + strip.clientWidth) {
    strip.scrollLeft = next.offsetLeft - (strip.clientWidth - next.offsetWidth) / 2;
  }
  if (!from?.width || reduced?.matches || !next.animate) return;
  const indicator = document.createElement('i');
  indicator.className = 'moving-indicator';
  indicator.setAttribute('aria-hidden','true');
  next.append(indicator);
  const to = indicator.getBoundingClientRect();
  if (!to.width) return indicator.remove();
  const dx = from.left - to.left;
  const end = from.right - to.right;
  const frame = (left,right) => ({
    transform:`translateX(${left}px) scaleX(${(to.width + right - left) / to.width})`
  });
  const forward = dx + end < 0;
  play(indicator, [
    frame(dx,end),
    {...frame(dx * (forward ? .52 : .22), end * (forward ? .22 : .52)),offset:.62},
    frame(0,0)
  ], 230, () => indicator.remove());
}

export function removeRow(row, addButton) {
  const next = row.nextElementSibling || row.previousElementSibling;
  const target = next?.querySelector('button') || addButton;
  const siblings = reduced?.matches ? [] : [...row.parentElement.children, addButton].filter(el => el && el !== row);
  const before = siblings.map(el => el.getBoundingClientRect().top);
  siblings.forEach(stop);
  row.remove();
  target?.focus({preventScroll:true});
  const offsets = siblings.map((el,i) => before[i] - el.getBoundingClientRect().top);
  siblings.forEach((node,i) => {
    const delta = offsets[i];
    if (delta) play(node, [{transform:`translateY(${delta}px)`},{transform:'none'}], 190);
  });
}

export function dialMotion(input) {
  if (!input) return;
  stop(input);
  play(input, [{transform:'scale(.96)',opacity:.7},{transform:'none',opacity:1}], 140);
}
