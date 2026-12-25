// The native range owns keyboard input, validation and accessibility. Pointer
// gestures move the numbered strip underneath a stationary tuning needle.
export function dialInput(id,name,caption='Ustawienie młynka') {
  return `<span class="grind-dial">
    <input id="${id}" type="range" step="1" ${name ? `name="${name}"` : ''} aria-label="${caption}">
    <span class="dial-window" aria-hidden="true"><span class="dial-strip"></span></span>
  </span>`;
}

const dials = new WeakMap();
const radius = 7; // enough ticks to cover a 520px window in either direction
const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const clamp = (scale,n) => Math.max(scale.min,Math.min(scale.max,n));
const label = (scale,n) => scale.type === 'clicks' ? String(n) : scale.format(n);

// Only mount the neighbourhood of the needle, even on a 1000-click grinder.
function draw(dial,position) {
  const {strip,scale,pitch,target} = dial;
  const nearest = Math.round(position);
  dial.position = position;
  if (nearest !== dial.nearest) {
    dial.nearest = nearest;
    for (let i=0;i<strip.children.length;i++) {
      const tick = strip.children[i], n = nearest + i - radius;
      // Out-of-range positions still occupy space at either end of the strip.
      const visible = n >= scale.min && n <= scale.max;
      tick.style.visibility = visible ? '' : 'hidden';
      if (!visible) continue;
      tick.firstChild.textContent = label(scale,n);
      tick.classList.toggle('is-target',n === target);
      tick.classList.toggle('is-first',n === scale.min);
      tick.classList.toggle('is-last',n === scale.max);
    }
  }
  strip.style.transform = `translate3d(${(nearest-position-radius-.5)*pitch}px,0,0)`;
  // Cross-fade neighbouring numbers as they pass the needle.
  for (let i=radius-1;i<=radius+1;i++) {
    const strength = Math.max(0,1-Math.abs(nearest+i-radius-position));
    strip.children[i].style.setProperty('--weight',strength);
  }
}

function settle(dial,end,animate=true) {
  cancelAnimationFrame(dial.frame);
  const from = dial.position;
  if (!animate || reduced?.matches || from === end || Math.abs(end-from)>20) {
    draw(dial,end);
    return;
  }
  const start = performance.now(), duration = Math.min(230,135+Math.abs(from-end)*30);
  function frame(now) {
    if (!dial.input.isConnected || reduced?.matches) return draw(dial,end);
    const t = Math.min(1,Math.max(0,(now-start)/duration));
    draw(dial,end+(from-end)*(1-t)**3);
    if (t<1) dial.frame = requestAnimationFrame(frame);
  }
  dial.frame = requestAnimationFrame(frame);
}

function showValue(dial,value) {
  const {input,scale} = dial;
  dial.value = value;
  input.value = value ?? dial.target ?? scale.suggested ?? scale.min;
  // For a recipe quantity, the adjacent number input owns form validation.
  input.setCustomValidity(value == null && !scale.unit ? 'Wybierz ustawienie młynka.' : '');
  input.setAttribute('aria-valuetext',value == null ? 'Nie ustawiono' : label(scale,value)+(scale.unit ? ' '+scale.unit : ''));
  input.parentElement.classList.toggle('is-empty',value == null);
}

function bind(dial) {
  const {input} = dial, host = input.parentElement;
  input.addEventListener('input',()=>{
    if (dial.drag || Number(input.value) === dial.value) return;
    showValue(dial,Number(input.value));
    settle(dial,dial.value);
  });
  host.addEventListener('pointerdown',event=>{
    if (input.disabled || dial.drag || !event.isPrimary || event.button!==0) return;
    host.setPointerCapture(event.pointerId);
    input.focus({preventScroll:true});
    cancelAnimationFrame(dial.frame);
    dial.drag = {id:event.pointerId,x:event.clientX,from:dial.position,moved:false};
  });
  host.addEventListener('pointermove',event=>{
    const {drag} = dial;
    if (event.pointerId !== drag?.id) return;
    const dx = event.clientX-drag.x;
    if (!drag.moved && Math.abs(dx)<4) return;
    drag.moved = true;
    const previous=dial.nearest;
    draw(dial,clamp(dial.scale,drag.from-dx/dial.pitch));
    if (previous!==dial.nearest) dial.scale.preview?.(dial.nearest);
  });
  host.addEventListener('pointerup',event=>{
    const {drag} = dial;
    if (event.pointerId !== drag?.id) return;
    const bounds = host.getBoundingClientRect();
    const offset = drag.moved ? drag.x-event.clientX : event.clientX-bounds.left-bounds.width/2;
    const value = clamp(dial.scale,Math.round(drag.from+offset/dial.pitch));
    dial.drag = null;
    dial.scale.preview?.(null);
    settle(dial,value);
    if (value === dial.value) return;
    showValue(dial,value);
    input.dispatchEvent(new Event('input',{bubbles:true}));
    input.dispatchEvent(new Event('change',{bubbles:true}));
  });
  // A vertical scroll, OS gesture or interrupted drag must not save a preview.
  function cancel(event) {
    if (event.pointerId !== dial.drag?.id) return;
    dial.drag = null;
    dial.scale.preview?.(null);
    settle(dial,Number(input.value));
  }
  host.addEventListener('pointercancel',cancel);
  host.addEventListener('lostpointercapture',cancel);
}

export function updateDial(input,scale,value,target=null) {
  let dial = dials.get(input);
  const key = [scale.type,scale.min,scale.max,scale.options?.[0]?.setting,scale.options?.at(-1)?.setting,scale.suggested,scale.extra].join(':');
  const same = dial?.key === key;
  if (same && dial.target === target && (dial.drag || dial.value === value)) return;
  if (dial?.drag) dial.scale.preview?.(null);
  if (!dial) {
    const strip = input.parentElement.querySelector('.dial-strip');
    for (let i=0;i<2*radius+1;i++) {
      const tick = document.createElement('span');
      tick.append(document.createElement('b'));
      strip.append(tick);
    }
    dial = {input,strip};
    dials.set(input,dial);
    bind(dial);
  }
  Object.assign(dial,{key,scale,target,drag:null,nearest:null,pitch:scale.pitch ?? (scale.type==='stepped' ? 66 : 44)});
  dial.strip.style.setProperty('--pitch',dial.pitch+'px');
  input.min = scale.min;
  input.max = scale.max;
  showValue(dial,value);
  settle(dial,Number(input.value),same);
}
