import {displayText,stepCount} from './display.js';
import {brewerType,resolveAccent} from './core.js';
import {clock} from './timeline.js';
import {brewPlan,brewSession} from './brew-plan.js';
import {brewSound} from './brew-sound.js';
import {createOrb} from './brew-orb.js';

const symbol = name => `<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><use href="/icons.svg#${name}"></use></svg>`;
const template = `<div class="brew-scene">
  <div class="brew-bar">
    <button data-brew="close" aria-label="Zamknij asystenta">${symbol('close')}</button>
    <div class="brew-name"></div>
    <button data-brew="audio"></button>
  </div>
  <div class="brew-body">
    <button class="brew-orb" aria-label="Porusz kulką">
      <span class="brew-art" aria-hidden="true">
        <span class="brew-light"></span>
        <span class="brew-shadow"></span>
        <canvas></canvas>
      </span>
    </button>
  </div>
  <div class="brew-dock">
    <div class="brew-ready">
      <h1></h1>
      <p></p>
      <dl>
        <div><dt>Kawa</dt><dd><span></span><small> g</small></dd></div>
        <div><dt>Woda</dt><dd><span></span><small> g</small></dd></div>
        <div><dt>Temperatura</dt><dd><span></span><small>°C</small></dd></div>
      </dl>
      <div class="brew-ready-footer">
        <div>Na początek<strong></strong></div>
        <button data-brew="start">${symbol('play')}Start</button>
      </div>
    </div>
    <div class="brew-live" inert>
      <div class="brew-copy">
        <div aria-live="polite" aria-atomic="true">
          <h1></h1>
          <p></p>
        </div>
        <div class="brew-readout">
          <div class="brew-time" role="timer"></div>
          <span class="brew-target" aria-live="polite"></span>
        </div>
      </div>
      <div class="brew-status">
        <div class="brew-track" aria-hidden="true"></div>
        <div class="brew-route">
          <span class="brew-count"></span>
          <span class="brew-preview"><span class="sr-only"></span><strong></strong></span>
        </div>
      </div>
      <div class="brew-controls">
        <button data-brew="previous" hidden aria-label="Poprzedni krok">${symbol('next')}</button>
        <button data-brew="primary"></button>
        <button data-brew="next" hidden aria-label="Następny krok">${symbol('next')}</button>
        <button data-brew="leave" hidden>Zakończ</button>
      </div>
    </div>
  </div>
</div>`;

// Use the very same plan as the timer, including any waits before the first pour.
export function brewSummary(recipe,method,steps) {
  const technique=recipe.method?.trim();
  const extra=technique && technique.toLowerCase()!==method.toLowerCase() ? technique : '';
  const values=[recipe.dose,recipe.volume,recipe.temperature].map(n=>n.toLocaleString('pl-PL'));
  return {
    before:displayText([method,extra].filter(Boolean).join(' · ')),
    during:displayText(method)+' · '+values[1]+' ml',
    timing:[stepCount(steps.length),displayText(recipe.duration)].filter(Boolean).join(' · '),
    first:displayText(steps[0].title),
    values
  };
}

// The rail represents steps, including the waits inserted between pours.
// Collapse very long sequences into one bar so gaps never overflow a phone.
function progressRail(screen,steps) {
  const count=steps.length;
  const track=screen.querySelector('.brew-track'), counter=screen.querySelector('.brew-count');
  const preview=screen.querySelector('.brew-preview');
  const summary=stepCount(count);
  track.replaceChildren();
  const bars=Array.from({length:count>24?1:count},()=>{
    const segment=document.createElement('span'), fill=document.createElement('i');
    segment.append(fill);
    track.append(segment);
    return fill;
  });
  return ({phase,index,progress},changed)=>{
    const done=phase==='done', running=phase==='running';
    const current=bars.length===1 ? 0 : index;
    if (changed) {
      counter.textContent=running?`${index+1} / ${count}`:summary;
      const upcoming=done ? null : steps[running ? index+1 : 0];
      preview.hidden=!upcoming;
      if (upcoming) {
        preview.firstElementChild.textContent=running?'Następnie':'Na start';
        preview.lastElementChild.textContent=displayText(upcoming.title);
      }
      bars.forEach((bar,i)=>{
        bar.style.transform=i<current || done ? 'scaleX(1)' : 'scaleX(0)';
        bar.parentElement.classList.toggle('is-current',!done && i===current);
      });
    }
    if (running) {
      const fraction=bars.length===1 ? (index+progress)/count : progress;
      bars[current].style.transform=`scaleX(${fraction})`;
    }
  };
}

// Measure the stationary touch target, even mid-transition. The launcher
// may have moved after a rotation or be off screen on a direct link.
function alignDrop(toy,launcher) {
  const rect=launcher?.getBoundingClientRect();
  if (!rect?.width || rect.bottom<=0 || rect.top>=window.innerHeight) {
    toy.style.removeProperty('--launch-pose');
    return;
  }
  const bounds=toy.getBoundingClientRect();
  const x=rect.left+rect.width/2-bounds.left-bounds.width/2;
  const y=rect.top+rect.height/2-bounds.top-bounds.height/2;
  toy.style.setProperty('--launch-pose',`translate(${x}px,${y}px) scale(.12)`);
}

export function openBrew(coffee,recipe,method,exit) {
  const plan=brewPlan(recipe), session=brewSession(plan);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  // Rapid Back / Forward can reverse an unfinished exit. Keep the visual
  // layers in place so CSS can continue from their current position.
  const outgoing=document.querySelector('.brew-screen.is-closing');
  const screen=outgoing || document.createElement('main');
  screen.className='brew-screen coffee-accent-'+resolveAccent(coffee.accent);
  screen.classList.add(outgoing?'is-closing':'is-opening');
  screen.inert=false;
  screen.tabIndex=-1;
  screen.setAttribute('aria-label','Asystent parzenia');
  if (!outgoing) screen.innerHTML=template;
  const find=s=>screen.querySelector(s), control=key=>find(`[data-brew="${key}"]`);
  const sound=brewSound(), progress=progressRail(screen,plan.steps);
  const name=find('.brew-name'), time=find('.brew-time'), copy=find('.brew-copy');
  const card=find('.brew-ready'), live=find('.brew-live'), title=find('.brew-copy h1'), hint=find('.brew-copy p');
  const target=find('.brew-target');
  const primary=control('primary'), prev=control('previous'), next=control('next'), audio=control('audio');
  const lifecycle=new AbortController(), options={signal:lifecycle.signal};
  const shell=document.querySelector('.shell');
  const launcher=()=>shell.querySelector('[data-action="brew"]');
  const summary=brewSummary(recipe,method,plan.steps);
  const icon=symbol('brew-'+brewerType(recipe));
  name.innerHTML=`<div>${icon}<span></span></div><div inert>${icon}<span></span></div>`;
  const [readyLabel,liveLabel]=name.children;
  readyLabel.querySelector('span').textContent=summary.before;
  liveLabel.querySelector('span').textContent=summary.during;
  find('.brew-ready h1').textContent=displayText(coffee.name);
  find('.brew-ready p').textContent=summary.timing;
  card.querySelectorAll('dd span').forEach((value,i)=>value.textContent=summary.values[i]);
  find('.brew-ready-footer strong').textContent=summary.first;
  let frame, tick, lastPaint=-Infinity, changedAt=0, stateKey='', lastTick, primaryAction;
  let confirmation=false, resumeOnCancel=false, wakeLock, requesting=false;
  const active = () => !lifecycle.signal.aborted && !document.hidden;
  function updateSound() {
    audio.innerHTML=symbol(sound.enabled?'sound':'mute');
    audio.setAttribute('aria-label',sound.enabled?'Wycisz sygnały':'Włącz sygnały');
    audio.setAttribute('aria-pressed',String(sound.enabled));
  }
  function needsLock() {
    const {phase,paused}=session.read();
    return active() && !paused && (phase==='countdown' || phase==='running');
  }
  async function keepAwake() {
    if (!needsLock()) {
      if (wakeLock) void wakeLock.release().catch(()=>{});
      wakeLock=null;return;
    }
    if (!navigator.wakeLock || wakeLock || requesting) return;
    requesting=true;
    try {
      const lock=await navigator.wakeLock.request('screen');
      if (!needsLock()) await lock.release();
      else {
        wakeLock=lock;
        lock.addEventListener('release',()=>{if (wakeLock===lock) wakeLock=null;},{once:true});
      }
    } catch { /* Browser policy may disallow a wake lock. */ }
    finally {requesting=false;}
  }
  function panel(state) {
    const {phase,step,index,paused}=state;
    const running=phase==='running', last=index===plan.steps.length-1;
    const mode=running ? step.action : phase;
    screen.dataset.mode=mode;
    screen.dataset.phase=phase;
    screen.classList.toggle('is-paused',paused);
    // Let CSS reverse interrupted transitions. Focus and touch follow the
    // session immediately, even while the outgoing layer is still fading.
    card.inert=readyLabel.inert=phase!=='ready';
    live.inert=liveLabel.inert=phase==='ready';
    if (phase==='ready') {
      void keepAwake();
      return;
    }
    const headings={countdown:'Przygotuj się',running:step.title,done:'Gotowe'};
    title.textContent=confirmation ? 'Zakończyć parzenie?' : displayText(headings[phase]);
    title.classList.toggle('is-long',title.textContent.length>24);
    hint.textContent=running && !confirmation ? displayText(step.hint) : '';
    hint.hidden=!hint.textContent;
    target.textContent=running && !confirmation ? step.target || '' : '';
    target.hidden=!target.textContent;
    prev.hidden=confirmation || !running || (!paused && !(index>0 && step.start==null));
    next.hidden=!paused || confirmation;
    next.setAttribute('aria-label',last?'Zakończ parzenie':'Następny krok');
    prev.setAttribute('aria-label',index===0?'Od początku':'Poprzedni krok');
    prev.innerHTML=symbol(index===0?'history':'next');
    next.innerHTML=symbol(last?'check':'next');
    control('leave').hidden=!confirmation;
    const manual=step.end==null || step.action==='finish';
    const controls={
      countdown:['reset','Anuluj'],
      running:paused ? ['pause','Wznów','play'] : manual ?
        (last ? ['done','Gotowe','check'] : ['next','Dalej','next']) : ['pause','Pauza','pause'],
      done:['leave','Wróć do przepisu']
    };
    const [action,label,icon]=confirmation ? ['resume','Kontynuuj'] : controls[phase];
    primaryAction=action;
    const withText=confirmation || !running || (manual && !paused);
    primary.classList.toggle('with-text',withText);
    primary.innerHTML=(icon ? symbol(icon) : '')+(withText ? label : '');
    primary.setAttribute('aria-label',label);
    time.hidden=confirmation || (running && step.end==null && step.start>0);
    time.setAttribute('aria-label',paused?'Pauza':running && step.end!=null?'Do końca kroku':phase==='countdown'?'Do startu':'Czas parzenia');
    if (active() && !paused) {
      sound.cue(mode);
      if (!reduced.matches && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(10);
    }
    if (!reduced.matches && phase!=='countdown') {
      copy.getAnimations().forEach(a=>a.cancel());
      copy.animate([{opacity:.75,transform:'translateY(6px)'},{opacity:1,transform:'none'}],{duration:230,easing:'cubic-bezier(.2,.72,.28,1)'});
    }
    void keepAwake();
  }
  function render(now,force=false) {
    lastPaint=now;
    const state=session.read(), {phase,step,index,paused,remaining}=state;
    const key=[phase,index,paused,confirmation].join('-');
    const changed=key!==stateKey;
    if (changed) {
      stateKey=key;
      changedAt=now;
      panel(state);
    }
    const counting=phase==='countdown';
    const seconds=remaining==null ? Math.floor(state.time) : Math.ceil(remaining);
    if (phase!=='ready' && (changed || lastTick!==seconds)) {
      lastTick=seconds;
      const label=counting ? String(seconds) : clock(phase==='done' ? Math.floor(state.time) : seconds);
      time.textContent=label;
      if (counting && !reduced.matches) {
        time.getAnimations().forEach(a=>a.cancel());
        time.animate([{opacity:.55,transform:'scale(.88)'},{opacity:1,transform:'none'}],{duration:260,easing:'ease-out'});
      }
      if (!paused && (counting || (step.action==='wait' && phase==='running')) && seconds>=1 && seconds<=3 && !changed) sound.tick();
      if (counting) orb.pulse();
    }
    progress(state,changed);
    const moving=!reduced.matches && (!paused || orb.held || now-changedAt<1200);
    if (changed || force || moving) orb.paint(now,state,reduced.matches);
    if (!active()) return;
    if (moving) {
      frame=requestAnimationFrame(loop);
    } else if (!paused && (counting || phase==='running')) {
      // With reduced motion update the clock at the next second boundary.
      const delay=(Math.floor(state.time)+1-state.time)*1000;
      tick=setTimeout(()=>render(performance.now()),Math.ceil(delay));
    }
  }
  function loop(now) {
    if (!active()) return;
    if (now-lastPaint<16) {frame=requestAnimationFrame(loop);return;}
    render(now);
  }
  function stop() {
    cancelAnimationFrame(frame);
    clearTimeout(tick);
  }
  function refresh() {
    stop();
    render(performance.now(),true);
  }
  function command(action) {
    const state=session.read();
    if (action==='audio') {sound.toggle();updateSound();return;}
    if (action==='close' && state.phase==='running' && !confirmation) {
      confirmation=true;
      resumeOnCancel=!state.paused;
      if (resumeOnCancel) session.perform('pause');
    } else if (action==='resume' || (confirmation && action==='close')) {
      confirmation=false;
      if (resumeOnCancel) session.perform('pause');
    } else if (action==='close' || action==='leave') {
      exit();return;
    } else {
      if (action==='start') {
        sound.unlock();
        if (document.fullscreenEnabled && !document.fullscreenElement && screen.requestFullscreen && !matchMedia('(display-mode: standalone)').matches) {
          void screen.requestFullscreen({navigationUI:'hide'}).catch(()=>{});
        }
      }
      session.perform(action);
    }
    refresh();
    if (action==='start') primary.focus({preventScroll:true});
    if (action==='reset') control('start').focus({preventScroll:true});
  }
  function visibility() {
    if (!active()) {release();stop();sound.close();}
    else {
      if (session.read().phase!=='ready') sound.unlock();
      refresh();
    }
    void keepAwake();
  }
  screen.addEventListener('click',event=>{
    const action=event.target.closest('[data-brew]')?.dataset.brew;
    if (action) command(action==='primary'?primaryAction:action);
  },options);
  if (!outgoing) document.body.append(screen);
  const accent=getComputedStyle(screen).getPropertyValue('--coffee-color').trim() || '#a3d477';
  const orb=createOrb(find('canvas'),find('.brew-shadow'),find('.brew-light'),accent);
  const toy=find('.brew-orb');
  let grab;
  function showReaction() {
    changedAt=performance.now();
    refresh();
  }
  function pull(event) {
    if (!grab || event.pointerId!==grab.id) return;
    const {left,top,width,height}=grab.bounds;
    orb.pull((event.clientX-left)/width-.5,(event.clientY-top)/height-.5,event.timeStamp);
  }
  toy.addEventListener('pointerdown',event=>{
    if (grab || event.button!==0) return;
    grab={id:event.pointerId,bounds:toy.getBoundingClientRect()};
    toy.setPointerCapture(event.pointerId);
    pull(event);
    if (!reduced.matches) navigator.vibrate?.(8);
    showReaction();
  },options);
  toy.addEventListener('pointermove',pull,options);
  function release(event) {
    if (!grab || (event && event.pointerId!==grab.id)) return;
    grab=null;
    orb.release(event?.timeStamp,event?.type!=='pointerup');
    showReaction();
  }
  toy.addEventListener('pointerup',release,options);
  toy.addEventListener('lostpointercapture',release,options);
  toy.addEventListener('pointercancel',release,options);
  toy.addEventListener('click',event=>{
    if (event.detail!==0) return;
    orb.release();
    showReaction();
  },options);
  document.addEventListener('keydown',event=>{
    if (event.key==='Escape') {event.preventDefault();command('close');}
  },options);
  document.addEventListener('visibilitychange',visibility,options);
  reduced.addEventListener('change',()=>{
    if (reduced.matches) {
      for (const element of [time,copy]) element.getAnimations().forEach(a=>a.cancel());
    }
    refresh();
  },options);
  shell.inert=true;
  document.documentElement.classList.add('brewing');
  updateSound();
  refresh();
  if (!reduced.matches && !outgoing) {
    alignDrop(toy,launcher());
    // Commit the starting transform before allowing the transition to run.
    void toy.offsetWidth;
  }
  screen.classList.remove('is-opening','is-closing');
  screen.focus({preventScroll:true});
  return ()=>{
    lifecycle.abort();
    stop();sound.close();orb.close();
    void keepAwake();
    if (document.fullscreenElement===screen) void document.exitFullscreen().catch(()=>{});
    screen.inert=true;
    shell.inert=false;
    document.documentElement.classList.remove('brewing');
    const button=launcher();
    button?.focus({preventScroll:true});
    // Release the recipe immediately. Only the outgoing image stays alive.
    if (reduced.matches || document.hidden) return screen.remove();
    alignDrop(toy,button);
    screen.classList.add('is-closing');
    const transitions=find('.brew-art').getAnimations();
    Promise.allSettled(transitions.map(a=>a.finished)).then(()=>{
      if (screen.inert) screen.remove();
    });
  };
}
