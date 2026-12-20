// The brew clock owns progress. The motion clock only advances while visible
// and running, so a pause can hold the exact surface through a gesture.
const {sin,exp,hypot}=Math;
const clamp=(x,low,high)=>Math.max(low,Math.min(x,high));
const axis=()=>({value:0,speed:0});

// A horizontal plane at y cuts off (2 + 3y - y³) / 4 of a unit sphere.
// Invert that fraction so an even pour fills equal volumes per second.
export function waterline(fraction) {
  return 2*sin(Math.asin(2*clamp(fraction,0,1)-1)/3);
}

export function pose(mode,t,progress,remaining=null) {
  const breath=sin(t*1.26);
  let size=.744+.024*breath, width=1,height=1, swell=.026, wave=0, spin=0, taper=0, drop=0;
  switch (mode) {
    case 'ready': case 'done':
      taper=.046;
      width=1.02;
      height=.975;
      if (mode==='done') {size=.77+.013*breath;swell=.012;}
      break;
    case 'countdown':
      size=.77-.16*progress;
      taper=.065*progress;
      break;
    case 'pour': case 'dilute':
      // Round out the drop as it fills. Soften the last crest before the stop.
      size=.62+.17*progress;
      width=.94+.055*progress;
      height=1.04-.044*progress;
      taper=.115-.077*progress;
      wave=.048-.019*progress**4;
      swell=.013;
      break;
    case 'wait': {
      // Draw in just before the next cue. The water still starts on the beat.
      const prepare=remaining==null ? 0 : exp(-(((remaining-.2)/.36)**2));
      size=.64+.027*sin(t*1.1)-.034*prepare;
      height=1-.065*prepare;
      width=1+.046*prepare;
      drop=.023*prepare;
      swell=.014;
      break;
    }
    case 'stir':
      size=.72;
      spin=.073;
      break;
    case 'press':
      size=.74;
      height=1.04-.44*progress;
      width=.875+.28*progress;
      drop=.145*progress;
      swell=.01;
      break;
    case 'filter':
      size=.775-.16*progress;
      wave=.019;
      taper=-.07;
      break;
  }
  return {x:size*width,y:size*height,z:size,swell,wave,spin,taper,drop};
}

// Bound the integration step to keep the rebound stable on slower phones.
export function spring(a,target,dt,stiffness=255,damping=16) {
  while (dt>0) {
    const h=Math.min(dt,1/120);
    a.speed+=((target-a.value)*stiffness-a.speed*damping)*h;
    a.value+=a.speed*h;
    dt-=h;
  }
}

// A gesture is a short impulse into the same springs as a touch. Pick its
// direction and timing once so the surface remains smooth between frames.
function idleGesture(kind,side,time) {
  const bump=(center,width)=>exp(-(((time-center)/width)**2));
  if (kind===0) {
    const dip=bump(.25,.13), hop=bump(.53,.16)+.34*bump(.96,.12);
    return {x:side*.015*hop,y:.015*dip-.039*hop,squash:.047*dip-.032*hop};
  }
  if (kind===1) {
    const lean=bump(.45,.24)-.55*bump(.94,.22);
    return {x:side*.035*lean,y:-.014*lean,squash:-.022*lean};
  }
  const stretch=bump(.66,.32)-.42*bump(1.19,.16);
  return {x:side*.008*stretch,y:-.024*stretch,squash:-.047*stretch};
}

export function orbMotion(random=Math.random) {
  const horizontal=axis(),vertical=axis(),compression=axis(),tilt=axis();
  const body=Object.fromEntries(Object.entries(pose('ready',0,0)).map(([k,value])=>[k,{value,speed:0}]));
  const dimensions=Object.entries(body);
  let mode='',index,age=0,last=null,t=0,speed=1,settling=false;
  let grab=null,contactX=0,contactY=0,pressure=0,ripple=1;
  let previousSpeed=0,previousX=0,width=body.x.value,height=body.y.value,lift=0;
  let nextIdle=null,kind=-1,side=0;

  function idle(remaining) {
    if (nextIdle===null) nextIdle=age+6+random()*6;
    if (age<nextIdle) return;
    if (!side) {
      // Leave room for the rebound before the last three countdown beats.
      if (remaining!=null && remaining<5.5) return;
      kind=kind<0 ? Math.floor(random()*3) : (kind+1+Math.floor(random()*2))%3;
      side=random()<.5 ? -1 : 1;
    }
    if (age-nextIdle<1.8) return idleGesture(kind,side,age-nextIdle);
    nextIdle=age+15+random()*13;
    side=0;
  }

  function bounce(strength) {
    vertical.speed=Math.max(-2.8,vertical.speed-strength);
    compression.speed=Math.min(3,compression.speed+strength);
  }
  function locateContact() {
    const u=2*(grab.pointerX-horizontal.value)/width;
    const v=-2*(grab.pointerY+lift)/height;
    const limit=Math.max(1,hypot(u,v)/.94);
    contactX=u/limit;
    contactY=v/limit;
  }
  function pull(x,y,now=performance.now()) {
    if (!grab) {
      // Grab the current position, including an interrupted return. Touching
      // the edge should make a dent there without pulling the centre to it.
      const reach=clamp(.53-.55*body.x.value,.06,.15);
      grab={x,y,left:horizontal.value,top:vertical.value,at:now,travel:0,reach};
      horizontal.speed=vertical.speed=0;
      ripple=1;
    }
    const dx=x-grab.x,dy=y-grab.y,distance=hypot(dx,dy);
    grab.travel=Math.max(grab.travel,distance);
    const dt=clamp((now-grab.at)/1000,.008,.08);
    grab.at=now;
    function follow(a,value) {
      const rate=clamp((value-a.value)/dt,-1.7,1.7);
      a.speed+=(rate-a.speed)*(1-exp(-dt*48));
      a.value=value;
    }
    const gain=.62/(1+2.6*distance);
    follow(horizontal,clamp(grab.left+dx*gain,-grab.reach,grab.reach));
    follow(vertical,clamp(grab.top+dy*gain,-.15,.095));
    grab.pointerX=x;
    grab.pointerY=y;
    locateContact();
  }
  function release(now=performance.now(),cancel=false) {
    if (grab) {
      // A fling has momentum, a stationary hold doesn't.
      const decay=Math.exp(-Math.max(0,now-grab.at-20)/45);
      horizontal.speed*=cancel ? 0 : decay;
      vertical.speed*=cancel ? 0 : decay;
    } else {
      contactX=contactY=0; // keyboard activation
    }
    if (!cancel) {
      if (!grab || grab.travel<.045) bounce(1.62);
      ripple=0;
    }
    grab=null;
  }
  function update(now,state,still=false) {
    const first=last===null;
    const dt=first ? 0 : clamp((now-last)/1000,0,.08);
    last=now;
    const next=state.phase==='running' ? state.step.action : state.phase;
    const changed=mode!==next || index!==state.index;
    const paused=state.paused;
    if (!paused) settling=false;
    if (changed) {
      mode=next;
      index=state.index;
      settling=paused;
      age=0;
      if (!paused && !still && mode==='done') bounce(2.4);
      else if (!paused && (mode==='pour' || mode==='press')) compression.speed+=.76;
    }
    const pouring=mode==='pour' || mode==='dilute';
    const timed=state.remaining!=null;
    const progress=timed && !still ? state.progress : .5;
    if (!still && !paused) {
      const step=state.step;
      const rate=pouring && timed && step.amount && step.end>step.start ? step.amount/(step.end-step.start) : 0;
      const tempo=pouring ? .83+clamp(rate/15,0,.7) : mode==='wait' ? .74 : 1;
      speed+=(tempo-speed)*(1-exp(-dt*6));
      t+=dt*speed;
      age+=dt;
    }
    const time=still?0:t;
    const resting=mode==='ready' || (mode==='wait' && (!timed || state.remaining>3.5));
    const canIdle=resting && !paused && !still && !grab && ripple===1;
    if (changed || !canIdle) {
      nextIdle=null;
      side=0;
    }
    const target=pose(mode,time,progress,still?null:state.remaining);
    for (const [key,a] of dimensions) {
      if (still || first) {
        a.value=target[key];
        a.speed=0;
      } else if (!paused || settling) spring(a,target[key],dt,305,30);
    }
    if (still) {
      for (const a of [horizontal,vertical,compression,tilt]) a.value=a.speed=0;
      pressure=previousX=previousSpeed=0;
      ripple=1;
    } else {
      const gesture=canIdle ? idle(mode==='wait'?state.remaining:null) : null;
      if (!grab) {
        spring(horizontal,gesture?.x ?? 0,dt);
        spring(vertical,gesture?.y ?? 0,dt);
      }
      spring(compression,grab ? .057 : gesture?.squash ?? 0,dt);
      // The water lags the shell and continues moving when the hand stops.
      if (dt>0) {
        const velocity=clamp((horizontal.value-previousX)/dt,-1.7,1.7);
        tilt.speed-=2.55*(velocity-previousSpeed);
        previousSpeed=velocity;
        previousX=horizontal.value;
      }
      spring(tilt,0,dt,118,8);
      pressure+=((grab ? .13 : 0)-pressure)*(1-exp(-dt*17));
      ripple=Math.min(1,ripple+dt/.82);
    }
    const squash=clamp(compression.value,-.075,.105);
    height=body.y.value*(1-squash);
    width=body.x.value*(1+squash);
    lift=.013*sin(time*1.26)-vertical.value-body.drop.value;
    if (grab) locateContact();
    const filling=timed && !still && (pouring || mode==='filter');
    return {
      t:time,x:width,y:height,z:body.z.value,swell:body.swell.value,wave:body.wave.value,
      spin:body.spin.value,taper:body.taper.value,offset:horizontal.value,lift,
      contactX,contactY,pressure,ripple,tilt:.32*Math.tanh(tilt.value/.32),
      level:filling ? waterline(mode==='filter'?1-progress:progress) : null,
    };
  }
  return {get held(){return !!grab;},pulse(){bounce(.98);},pull,release,update};
}
