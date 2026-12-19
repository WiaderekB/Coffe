import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {brewPlan,brewSession} from '../static/brew-plan.js';
import {createOrb,pose,sphere,spring} from '../static/brew-orb.js';

function example(name) {
  const data=JSON.parse(readFileSync(new URL('../examples/'+name+'.json',import.meta.url)));
  return (data.coffees?.[0] ?? data).recipes[0];
}
function setup(recipe) {
  let ms=1000;
  const session=brewSession(brewPlan(recipe),()=>ms);
  return {...session,advance(delta){ms+=delta;return session.read();}};
}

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

test('poses grow, ripple, breathe, compress and become still on pause',()=>{
  assert.ok(pose('pour',0,1).y>pose('pour',0,0).y);
  assert.ok(pose('pour',0,0).wave>pose('wait',0,0).wave);
  assert.notDeepEqual(pose('wait',0,0),pose('wait',1,0));
  assert.ok(pose('press',0,1).y<pose('press',0,0).y);
  assert.ok(pose('press',0,1).x>pose('press',0,0).x);
  assert.deepEqual(pose('paused',0,0),pose('paused',4,.5));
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
