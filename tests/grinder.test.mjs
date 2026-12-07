import test from 'node:test';
import assert from 'node:assert/strict';
import {parseGrind,grinderStatus,clickSetting} from '../static/grinder.js';
import {reconcileSyncedState} from '../static/core.js';

test('extracts an explicit grinder and preserves reference point',() => {
  assert.deepEqual(parseGrind('Timemore C3S · 17 klików od zera'),{name:'Timemore C3S',setting:'17 klików od zera'});
  assert.deepEqual(parseGrind('Timemore C3S 17 klików od zera'),{name:'Timemore C3S',setting:'17 klików od zera'});
  assert.deepEqual(parseGrind('Comandante: 22 kliki'),{name:'Comandante',setting:'22 kliki'});
  for (const value of ['',null,'17 klików','średnio','Timemore C3S']) assert.equal(parseGrind(value),null);
});
test('only reports matching settings for the same grinder and reference',() => {
  const items=[{name:' timemore   c3s ',setting:'17 klikow od zera'}];
  assert.equal(grinderStatus('Timemore C3S · 17 klików od zera',items).kind,'ok');
  assert.equal(grinderStatus('Timemore C3S · 18 klików od zera',items).kind,'warning');
  assert.equal(grinderStatus('Timemore C3S · 17 klików od pierwszego oporu',items).kind,'warning');
  assert.equal(grinderStatus('Timemore C3S · 17 klików',items).kind,'warning');
  assert.equal(grinderStatus('Inny młynek · 17 klików od zera',items).kind,'unknown');
  assert.equal(grinderStatus('17 klików',items).kind,'unknown');
});
test('stepper preserves units and avoids interpreting generic dial scales',() => {
  assert.deepEqual(clickSetting('17 klików od zera'),{value:17,suffix:' klików od zera'});
  for (const value of ['2.5 obrotu','średnio','1500 klików','17–19 klików']) assert.equal(clickSetting(value),null);
});
test('grinder sync acknowledgement retains changes made during a save',() => {
  const sent={grinders:[{name:'C3S',setting:'17'}],revision:'a',dirty:true,changeId:'first'};
  const newer={...sent,grinders:[{name:'C3S',setting:'18'}],changeId:'second'};
  const result=reconcileSyncedState(newer,sent,{grinders:sent.grinders,revision:'b'});
  assert.equal(result.grinders[0].setting,'18');
  assert.equal(result.dirty,true);assert.equal(result.revision,'b');
  assert.equal(reconcileSyncedState(null,sent,{revision:'b'}),null);
});

test('Ode 2 uses 31 discrete dial positions independently of click grinders',async () => {
  const {readFileSync}=await import('node:fs');
  const {configureGrinders,grinderScale,grinderKey}=await import('../static/grinder.js');
  configureGrinders(JSON.parse(readFileSync(new URL('../static/config.json',import.meta.url),'utf8')));
  const dial=grinderScale('Fellow Ode Gen 2','3 + 2');
  assert.equal(dial.options.length,31);
  assert.equal(dial.format(dial.value+1),'4');
  assert.equal(dial.options[0].setting,'1');assert.equal(dial.options.at(-1).setting,'11');
  assert.equal(grinderScale('Fellow Ode 2','4.1').format(10),'4 + 1');
  for(const setting of ['0','11 + 1','12','3.7','3 kliki']) assert.equal(grinderScale('Fellow Ode 2',setting).value,null);
  assert.equal(grinderKey('Fellow Ode Gen 2'),grinderKey('Fellow Ode 2'));
  const items=[{name:'Timemore C3S',setting:'17 klików od zera'},{name:'Fellow Ode 2',setting:'4 + 1'}];
  assert.equal(grinderStatus('Fellow Ode Gen 2 · 4.1',items).kind,'ok');
  assert.equal(grinderStatus('Fellow Ode 2 · 5',items).kind,'warning');
  assert.equal(grinderStatus('Timemore C3S · 17 klików od zera',items).kind,'ok');
});
test('configuration rejects invalid or ambiguous grinder presets',async()=>{
 const {configureGrinders}=await import('../static/grinder.js');
 const preset={name:'Custom',aliases:[],scale:{type:'stepped',min:1,max:11,subdivisions:3}};
 for(const grinders of [[{...preset,name:''}],[{...preset,aliases:['']}],[{...preset,scale:{...preset.scale,subdivisions:1.5}}],[{...preset,scale:{...preset.scale,min:12}}], [preset,{...preset,name:'Other',aliases:['Custom']}]]) assert.throws(()=>configureGrinders({grinders}));
});
