import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {brewSummary} from '../static/brew.js';
import {brewPlan,brewSession} from '../static/brew-plan.js';
import {createOrb,sphere} from '../static/brew-orb.js';
import {orbMotion,pose,spring,waterline} from '../static/brew-motion.js';

function example(name) {
  const data=JSON.parse(readFileSync(new URL('../examples/'+name+'.json',import.meta.url)));
  return (data.coffees?.[0] ?? data).recipes[0];
}
function setup(recipe) {
  let ms=1000;
  const session=brewSession(brewPlan(recipe),()=>ms);
  return {...session,advance(delta){ms+=delta;return session.read();}};
}

test('the start card previews the complete V60 plan, including waits',()=>{
  const recipe=example('parallel-12');
  assert.deepEqual(brewSummary(recipe,'Przelew / V60',brewPlan(recipe).steps),{
    before:'Przelew / V60 · 4:6',during:'Przelew / V60 · 500 ml',
    timing:'11 kroków · 4:00 do 4:40',first:'Wlej 75 g',values:['30','500','91']
  });
});

test('the start card shows the brewer once and excludes dilution from brew water',()=>{
  const recipe=example('aeropress');
  const card=brewSummary(recipe,'AeroPress',brewPlan(recipe).steps);
  assert.equal(card.before,'AeroPress');
  assert.equal(card.first,'Wlej 200 g');
  assert.equal(card.values[1],'200');
});

test('the start card respects an initial wait, missing duration and zero degrees',()=>{
  const recipe={brewer:'cold_brew',dose:12.5,temperature:0,volume:200,
    timeline:[{action:'filter',start:'2:00',end:'2:30'}]};
  assert.deepEqual(brewSummary(recipe,'Cold brew',brewPlan(recipe).steps),{
    before:'Cold brew',during:'Cold brew · 200 ml',
    timing:'2 kroki',first:'Poczekaj',values:['12,5','200','0']
  });
});

test('countdown can be cancelled and always gives five full seconds on restart',()=>{
  const {perform,advance}=setup(example('parallel-12'));
  assert.equal(perform('start').remaining,5);
  assert.equal(advance(4999).phase,'countdown');
  assert.equal(perform('reset').phase,'ready');
  assert.equal(advance(20000).phase,'ready');
  perform('start');
  assert.equal(advance(4999).phase,'countdown');
  const first=advance(1);
  assert.equal(first.phase,'running');
  assert.equal(first.time,0);
  assert.equal(first.step.title,'Wlej 75 g');
  assert.equal(first.remaining,15);
});

test('V60 counts the gaps, cumulative scale weights and the drawdown window',()=>{
  const recipe=example('parallel-12');
  const original=structuredClone(recipe);
  const {steps}=brewPlan(recipe);
  assert.deepEqual(recipe,original);
  assert.equal(steps.length,11);
  const pours=steps.filter(s=>s.action==='pour');
  assert.deepEqual(pours.map(s=>s.title),['Wlej 75 g','Dolej 125 g','Dolej 100 g','Dolej 100 g','Dolej 100 g']);
  assert.deepEqual(pours.map(s=>s.target),['','Łącznie 200 g','Łącznie 300 g','Łącznie 400 g','Łącznie 500 g']);
  const {perform,advance}=setup(recipe);
  perform('start');
  assert.equal(advance(12500).progress,.5);
  assert.equal(advance(7500).step.action,'wait');
  assert.equal(advance(35000).index,2);
  assert.equal(advance(190000).step.title,'Zdejmij dripper');
  const end=advance(42000);
  assert.equal(end.phase,'done');
  assert.equal(end.time,280);
  assert.equal(end.progress,1);
});

test('pause, step changes and resumption preserve elapsed time without drift',()=>{
  const {perform,advance}=setup(example('parallel-12'));
  perform('start');
  advance(9000);
  const pause=perform('pause');
  assert.equal(pause.remaining,11);
  assert.deepEqual(advance(200000),pause);
  assert.equal(perform('next').time,15);
  assert.equal(advance(20000).remaining,35);
  assert.equal(perform('previous').time,0);
  assert.equal(perform('previous').index,0);
  assert.equal(perform('pause').paused,false);
  assert.equal(advance(15000).step.action,'wait');
  assert.equal(perform('done').phase,'done');
  assert.equal(advance(15000).time,15);
});

test('AeroPress keeps press, dilution and serving separate from the pour total',()=>{
  const recipe=example('aeropress');
  recipe.timeline.push({action:'serve',start:'2:00'});
  const {perform,advance}=setup(recipe);
  perform('start');
  assert.equal(advance(20000).step.action,'stir');
  assert.equal(advance(10000).step.action,'wait');
  assert.equal(advance(65000).step.action,'press');
  const last=advance(30000);
  assert.equal(last.step.title,'Dolej 50 g');
  assert.equal(last.step.hint,'Przelej napar');
  assert.equal(last.remaining,null);
  assert.equal(advance(30000).time,120);
  assert.equal(perform('done').phase,'done');
});

test('French press uses a plunger instruction and honours a delayed first step',()=>{
  const {steps}=brewPlan({brewer:'french_press',timeline:[{start:'4:00',action:'press',end:'4:30'}]});
  assert.equal(steps[0].action,'wait');
  assert.equal(steps[0].end,240);
  assert.equal(steps[1].title,'Opuść tłok');
});

test('cold brew catches up from the real clock after a long background interval',()=>{
  const {perform,advance}=setup(example('cold-brew'));
  perform('start');
  assert.equal(advance(5000+18*3600*1000).step.action,'filter');
  assert.equal(advance(179999).step.action,'filter');
  assert.equal(advance(1).step.action,'serve');
  assert.equal(perform('done').time,18*3600+180);
});

test('old pours are sorted before accumulating and do not mutate a recipe',()=>{
  const recipe={pours:[{time:'1:00–1:10',amount:150},{time:'0:00–0:15',amount:50}],duration:'2 min'};
  const {steps}=brewPlan(recipe);
  assert.equal(steps[0].title,'Wlej 50 g');
  assert.equal(steps[2].title,'Dolej 150 g');
  assert.equal(steps[2].target,'Łącznie 200 g');
  assert.equal(steps[3].end,120);
  assert.equal(recipe.pours[0].amount,150);
});

test('untimed recipes remain manual, including legacy free-form pours',()=>{
  const {perform,advance}=setup({steps:['Wsyp kawę','Zamieszaj']});
  perform('start');
  assert.equal(advance(90000).step.title,'Wsyp kawę');
  assert.equal(perform('next').step.title,'Zamieszaj');
  assert.equal(perform('next').phase,'done');
  const {steps}=brewPlan({pours:[{time:'Po opadnięciu wody',amount:90}]});
  assert.equal(steps[0].hint,'Po opadnięciu wody');
  assert.equal(steps[0].end,null);
  assert.equal(brewPlan({duration:'3 min 10 s'}).steps[0].end,190);
});

test('the 3D surface has unit-length input directions and valid triangle indices',()=>{
  const {vertices,indices}=sphere();
  for(let i=0;i<vertices.length;i+=3) {
    assert.ok(Math.abs(Math.hypot(vertices[i],vertices[i+1],vertices[i+2])-1)<1e-6);
  }
  assert.ok(indices.length>0 && indices.length%3===0);
  assert.ok(indices.every(i=>i<vertices.length/3));
});

test('poses grow, ripple, breathe and compress towards the base',()=>{
  assert.ok(pose('pour',0,1).y>pose('pour',0,0).y);
  assert.ok(pose('pour',0,0).wave>pose('wait',0,0).wave);
  assert.notDeepEqual(pose('wait',0,0),pose('wait',1,0));
  assert.ok(pose('press',0,1).y<pose('press',0,0).y);
  assert.ok(pose('press',0,1).x>pose('press',0,0).x);
  assert.ok(pose('press',0,1).drop>pose('press',0,0).drop);
});

test('waiting gestures are small, spaced apart and settle before the next cue',()=>{
  const wait={phase:'running',step:{action:'wait'},index:1};
  // Select the shortest possible rest interval and group each rebound
  // with the gesture that caused it.
  const orb=orbMotion(()=>0);
  const gestures=[];
  for (let ms=0;ms<50000;ms+=20) {
    const state={...wait,remaining:50-ms/1000,progress:ms/50000};
    const p=orb.update(ms,state);
    assert.equal(p.level,null);
    assert.ok(Math.abs(p.lift)<.065 && Math.abs(p.offset)<.04);
    if (Math.abs(p.offset)<.001) continue;
    assert.ok(ms>=6000 && state.remaining>3);
    const last=gestures.at(-1);
    if (!last || ms-last.end>1000) {
      if (last) assert.ok(ms-last.end>=15000);
      gestures.push({end:ms,peak:0});
    }
    const current=gestures.at(-1);
    current.end=ms;
    current.peak=Math.max(current.peak,Math.abs(p.offset));
  }
  assert.equal(gestures.length,3);
  assert.equal(new Set(gestures.map(g=>g.peak.toFixed(3))).size,3);
});

test('idle movement stays clear of short waits, pours, pause, touch and reduced motion',()=>{
  const orb=orbMotion(()=>0);
  const state={phase:'running',step:{action:'wait'},index:0};
  for (let ms=0;ms<10000;ms+=20) {
    assert.equal(orb.update(ms,{...state,remaining:10-ms/1000}).offset,0);
  }
  const pour={...state,step:{action:'pour',amount:100,start:10,end:20},index:1};
  for (let ms=10000;ms<20000;ms+=20) {
    const p=orb.update(ms,{...pour,progress:(ms-10000)/10000,remaining:20-ms/1000});
    assert.equal(p.offset,0);
  }
  for (let ms=20000;ms<30000;ms+=20) assert.equal(orb.update(ms,{...state,paused:true}).offset,0);
  for (let ms=30000;ms<40000;ms+=20) assert.equal(orb.update(ms,state,true).offset,0);
  orb.pull(0,0,40000);
  for (let ms=40000;ms<50000;ms+=20) assert.equal(orb.update(ms,state).offset,0);
  orb.release(50000,true);
  for (let ms=50000;ms<55000;ms+=20) assert.equal(orb.update(ms,state).offset,0);
});

test('equal pour intervals fill equal volumes with no overshoot',()=>{
  for (let i=0;i<=100;i++) {
    const h=waterline(i/100);
    assert.ok(Math.abs((2+3*h-h**3)/4-i/100)<1e-8);
  }
  assert.equal(waterline(-.1),waterline(0));
  assert.equal(waterline(1.1),waterline(1));
});

test('pausing holds the waterline and surface, even across a long interruption',()=>{
  const session=setup(example('parallel-12'));
  const orb=orbMotion();
  session.perform('start');
  session.advance(5000);
  for(let i=1;i<=75;i++) orb.update(100*i,session.advance(100));
  const paused=session.perform('pause');
  const before=orb.update(7500,paused);
  const after=orb.update(97500,session.advance(90000));
  assert.equal(after.level,0);
  assert.equal(after.t,before.t);
  assert.equal(after.z,before.z);
  assert.equal(orb.update(97600,session.perform('next')).level,null);
  assert.equal(orb.update(97700,session.perform('previous')).level,waterline(0));
  session.perform('pause');
  assert.equal(orb.update(97800,session.advance(3750)).level,waterline(.25));
});

test('drag starts at the contact, reverses and leaves a damped wave without advancing the recipe',()=>{
  const session=setup(example('parallel-12')),orb=orbMotion();
  session.perform('start');
  session.advance(12500);
  const state=session.perform('pause');
  orb.update(0,state);
  orb.pull(-.1,.1,0);
  const contact=orb.update(16,state);
  assert.equal(contact.offset,0);
  assert.ok(contact.pressure>0 && contact.contactX<0 && contact.contactY<0);
  orb.pull(.22,0,20);
  const right=orb.update(32,state);
  assert.ok(right.offset>0 && right.tilt<0);
  orb.pull(-.25,0,35);
  assert.ok(orb.update(48,state).offset<0);
  orb.release(50);
  const rebound=orb.update(64,state);
  assert.ok(rebound.ripple>0 && rebound.ripple<1);
  assert.equal(rebound.level,0);
  let rest;
  for(let i=5;i<=150;i++) rest=orb.update(i*16,state);
  assert.equal(rest.ripple,1);
  assert.ok(Math.abs(rest.tilt)<.001 && Math.abs(rest.offset)<.001);
  assert.deepEqual(session.read(),state);
});

test('manual pours never pretend to measure water, filtering drains and reduced motion holds still',()=>{
  const orb=orbMotion();
  const state={phase:'running',step:{action:'pour',amount:50},remaining:null,progress:0};
  assert.equal(orb.update(0,state).level,null);
  state.step.action='filter';
  state.remaining=3;
  state.progress=.75;
  assert.equal(orb.update(150,state).level,waterline(.25));
  const still=orb.update(300,state,true);
  orb.pull(.15,0,315);
  orb.pull(.25,0,330);
  orb.release(350);
  const stopped=orb.update(410,state,true);
  assert.equal(stopped.ripple,1);
  assert.equal(stopped.tilt,0);
  assert.equal(stopped.t,still.t);
  assert.equal(stopped.x,still.x);
  assert.equal(stopped.level,null);
});

test('a quick flick carries velocity, a long hold and a cancelled press do not',()=>{
  const state={phase:'ready',index:0,progress:0};
  function drag(end,cancel=false) {
    const orb=orbMotion();
    orb.update(0,state);
    orb.pull(0,0,0);
    orb.pull(.25,0,42);
    const held=orb.update(42,state);
    for(let i=58;i<end;i+=16) orb.update(i,state);
    orb.release(end,cancel);
    const released=orb.update(end+16,state);
    return {travel:released.offset-held.offset,ripple:released.ripple};
  }
  assert.ok(drag(42).travel>0);
  assert.ok(drag(542).travel<0);
  assert.equal(drag(42,true).ripple,1);
  assert.ok(drag(42,true).travel<0);
});

test('the first frame of a fast tap keeps the location even without a pointermove',()=>{
  const orb=orbMotion(),state={phase:'ready',index:0,progress:0};
  orb.update(0,state);
  orb.pull(.2,-.12,3);
  orb.release(8);
  const f=orb.update(16,state);
  assert.ok(f.contactX>0 && f.contactY>0 && f.ripple<1);
});

function fallbackCanvas() {
  const fills=[];
  const ctx={
    setTransform(){}, clearRect(){}, scale(){}, beginPath(){}, closePath(){},
    lineTo(){}, arc(){}, fill(){}, save(){}, clip(){}, stroke(){}, fillRect(){}, restore(){},
    createRadialGradient(){return {addColorStop(){}};},
    set fillStyle(value){fills.push(value);}
  };
  const canvas={style:{},clientWidth:350,parentElement:{},getContext:key=>key==='2d'?ctx:null,removeEventListener(){}};
  return {canvas,fills};
}

test('resizing redraws the last static frame at the new pixel density and stops on close',t=>{
  let resize,observed;
  globalThis.devicePixelRatio=3;
  globalThis.ResizeObserver=class {
    constructor(callback){resize=callback;}
    observe(target){observed=target;}
    disconnect(){observed=null;}
  };
  t.after(()=>{delete globalThis.devicePixelRatio;delete globalThis.ResizeObserver;});
  const {canvas,fills}=fallbackCanvas();
  const orb=createOrb(canvas,{style:{}},{style:{}},'#a3d477');
  assert.equal(observed,canvas.parentElement);
  assert.deepEqual([canvas.width,canvas.height],[1050,1050]);
  orb.paint(0,{phase:'ready',progress:0},true);
  const count=fills.length;
  canvas.clientWidth=510;
  resize();
  assert.deepEqual([canvas.width,canvas.height],[1280,1280]);
  assert.equal(fills.length,count*2);
  resize();
  assert.equal(fills.length,count*2);
  orb.close();
  assert.equal(observed,null);
});

test('the 2D fallback draws water and the touch highlight inside the clipped shape',()=>{
  const {canvas,fills}=fallbackCanvas();
  const orb=createOrb(canvas,{style:{}},{style:{}},'#a3d477');
  const session=setup(example('parallel-12'));
  session.perform('start');
  const state=session.advance(12500);
  orb.paint(0,state,false);
  assert.equal(fills.length,2);
  orb.release(1);
  orb.paint(16,state,false);
  assert.equal(fills.length,5);
  orb.paint(32,state,true);
  assert.equal(fills.length,6);
  orb.close();
});

test('a quick reversal and a dropped frame still let the orb settle',()=>{
  const axis={value:0,speed:0};
  spring(axis,.15,.13);
  assert.ok(axis.value>0);
  spring(axis,-.15,.22);
  assert.ok(axis.value<0);
  spring(axis,0,.9);
  assert.ok(Math.abs(axis.value)<.001);
});

test('without WebGL, dragging moves only the drawing and reduced motion stops it',()=>{
  const canvas={style:{},width:800,getContext:()=>null,removeEventListener(){}};
  const shadow={style:{}};
  const orb=createOrb(canvas,shadow,{style:{}},'#a3d477');
  const session=setup(example('parallel-12'));
  session.perform('start');
  const initial=session.advance(8500);
  orb.pull(0,0);
  orb.pull(.35,-.2);
  orb.paint(100,initial,false);
  assert.equal(orb.held,true);
  assert.notEqual(canvas.style.transform,'translate(0%,0%)');
  orb.release();
  orb.paint(120,initial,true);
  assert.equal(orb.held,false);
  assert.equal(canvas.style.transform,'translate(0%,0%)');
  orb.paint(200,initial,true);
  assert.equal(canvas.style.transform,'translate(0%,0%)');
  assert.deepEqual(session.read(),initial);
  orb.close();
});
