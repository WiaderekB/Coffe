import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {configureGrinders,grinderScale} from '../static/grinder.js';
import {measureScale} from '../static/portion.js';

configureGrinders(JSON.parse(readFileSync(new URL('../static/config.json',import.meta.url))));
const ode = grinderScale('Fellow Ode 2','4 + 1');
const clicks = grinderScale('Timemore C3S','17 klików od zera');

async function fixture(t) {
  const preference = {matches:false};
  const frames = new Map();
  let id = 0;
  function element() {
    return Object.assign(new EventTarget(),{
      children:[],classList:{toggle(){}},style:{setProperty(){}},
      append(child){this.children.push(child);this.firstChild ??= child;}
    });
  }
  globalThis.document = {createElement:element};
  globalThis.matchMedia = ()=>preference;
  globalThis.requestAnimationFrame = fn=>{frames.set(++id,fn);return id;};
  globalThis.cancelAnimationFrame = token=>frames.delete(token);
  t.after(()=>{
    for (const key of ['document','matchMedia','requestAnimationFrame','cancelAnimationFrame']) delete globalThis[key];
  });
  const {updateDial} = await import('../static/dial.js?'+encodeURIComponent(t.name));
  const strip = element();
  const host = Object.assign(element(),{
    querySelector:()=>strip,setPointerCapture(){},getBoundingClientRect:()=>({left:0,width:300})
  });
  const input = Object.assign(element(),{
    parentElement:host,isConnected:true,focus(){},
    setCustomValidity(message){this.error=message;},setAttribute(name,value){this[name]=value;}
  });
  const changes = [];
  input.addEventListener('change',()=>changes.push(input.value));
  return {
    input,strip,changes,preference,frames,
    update:(...args)=>updateDial(input,...args),
    pointer:(type,x)=>host.dispatchEvent(Object.assign(new Event('pointer'+type),{pointerId:1,isPrimary:true,button:0,clientX:x})),
    finish(){for (const [token,fn] of [...frames]) {frames.delete(token);fn(performance.now()+500);}},
    centre:()=>strip.children[Math.floor(strip.children.length/2)].firstChild.textContent
  };
}

test('a recipe scale previews a drag, restores precise input on cancel and speaks the unit',async t=>{
  const d=await fixture(t);
  const scale=measureScale('dose',18.3);
  const previews=[];
  scale.preview=n=>previews.push(n===null ? null : scale.format(n));
  d.update(scale,scale.value);
  d.pointer('down',150);
  d.pointer('move',86);
  assert.equal(d.centre(),'18,5');
  assert.deepEqual(d.changes,[]);
  d.pointer('cancel',86);
  d.finish();
  assert.deepEqual(previews,['18,5',null]);
  assert.equal(d.centre(),'18,3');
  d.input.value=String(scale.value+1);
  d.input.dispatchEvent(new Event('input'));
  d.finish();
  assert.equal(d.input['aria-valuetext'],'18,5 g');
});

test('dial previews a drag without saving and commits the nearest Ode step once',async t=>{
  const d = await fixture(t);
  d.update(ode,ode.value,12);
  d.pointer('down',150);
  d.pointer('move',97);
  d.update(ode,ode.value,12);
  assert.equal(d.centre(),'4 + 2');
  assert.deepEqual(d.changes,[]);
  d.pointer('up',97);
  d.finish();
  assert.equal(d.input['aria-valuetext'],'4 + 2');
  assert.deepEqual(d.changes,[11]);
  d.pointer('down',150);
  d.pointer('move',60);
  d.pointer('cancel',60);
  d.finish();
  assert.equal(d.centre(),'4 + 2');
  assert.deepEqual(d.changes,[11]);
});

test('dial can be grabbed mid-snap and reduced motion leaves no pending transition',async t=>{
  const d = await fixture(t);
  d.update(clicks,17);
  d.pointer('down',194);d.pointer('up',194);
  assert.equal(d.frames.size,1);
  const position = d.strip.style.transform;
  d.pointer('down',150);
  assert.equal(d.strip.style.transform,position);
  assert.equal(d.frames.size,0);
  d.preference.matches = true;
  d.pointer('move',200);d.pointer('up',200);
  assert.deepEqual(d.changes,[18,16]);
  assert.equal(d.frames.size,0);
  assert.equal(d.centre(),'16');
});

test('dial keeps empty fields invalid and resets bounds on model changes',async t=>{
  const d = await fixture(t);
  d.update(clicks,null,17);
  assert.ok(d.input.error);
  d.pointer('down',150);d.pointer('up',150);
  assert.equal(d.input.error,'');
  d.update(clicks,1000);
  assert.equal(d.centre(),'1000');
  d.update(ode,0);
  assert.equal(d.input.max,30);
  assert.equal(d.centre(),'1');
  assert.equal(d.strip.children[0].style.visibility,'hidden');
  d.pointer('down',150);d.pointer('move',300);d.pointer('up',300);
  assert.deepEqual(d.changes,[17]);
  d.input.value = '30';
  d.input.dispatchEvent(new Event('input'));
  assert.equal(d.centre(),'11');
  assert.equal(d.strip.children.at(-1).style.visibility,'hidden');
});
