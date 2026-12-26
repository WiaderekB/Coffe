import test from 'node:test';
import assert from 'node:assert/strict';
import {workspace,watchDraft,duplicateRecipe,sameVersion} from '../static/workspace.js';
import {configureGrinders,grinderStatus,updateGrinders} from '../static/grinder.js';
import {portionDefaults} from '../static/portion.js';
import {fieldHint} from '../static/ui.js';
import {readFileSync} from 'node:fs';

function device() {
  const values = new Map();
  return () => ({
    get length() { return values.size; },
    key:i=>[...values.keys()][i],
    setItem:(key,value)=>values.set(key,value),
    getItem:key=>values.get(key) ?? null,
    removeItem:key=>values.delete(key)
  });
}

test('direct variant links override per-coffee choices, stale IDs fall back safely', () => {
  const db = device(), local = workspace('A',db);
  const a = {id:1,recipes:[{id:2},{id:3}]}, b = {id:10,recipes:[{id:4},{id:5}]};
  local.remember(1,3);
  local.remember(10,5);
  a.recipes.unshift({id:9});
  assert.equal(workspace('A',db).selection(a).id,3);
  assert.equal(local.selection(a,2).id,2);
  assert.equal(local.selection(a,123).id,3);
  assert.equal(workspace('B',db).selection(a).id,9);
  a.recipes.pop();
  assert.equal(local.selection(a).id,9);
  assert.equal(local.selection({id:1,recipes:[]}),undefined);
  assert.equal(local.selection(b).id,5);
  local.removeCoffee(1);
  assert.equal(local.selection(b).id,5);
  local.clear();
  assert.equal(local.selection(b).id,4);
});

test('unfinished rows, zero temperature and active step survive until save, discard or logout', () => {
  const db=device(), local=workspace('A',db);
  const record={step:3,base:{id:4},fields:{temperature:'0',pours:[{time:'',amount:''}],actions:[{kind:'wait',end:'1:'}]}};
  for (const key of ['new:coffee','1:coffee','1:recipe:4','1:recipe:new','10:coffee']) local.saveDraft(key,record);
  assert.deepEqual(workspace('A',db).draft('1:recipe:4'),record);
  assert.equal(workspace('B',db).draft('1:recipe:4'),null);
  local.saveDraft('1:recipe:4',null);
  assert.equal(local.draft('1:recipe:4'),null);
  assert.deepEqual(local.draft('1:recipe:new'),record);
  local.removeCoffee(1);
  assert.equal(local.draft('1:coffee'),null);
  assert.equal(local.draft('1:recipe:new'),null);
  assert.deepEqual(local.draft('10:coffee'),record);
  local.clear();
  assert.equal(db().length,0);
});

test('wizard writes only on changes, records step moves, and removes reverted edits', () => {
  const form=Object.assign(new EventTarget(),{wizardStep:0,isConnected:true});
  const writes=[];
  let name='Kenia';
  const dirty=watchDraft(form,null,()=>({name}),d=>writes.push(d),assert.fail);
  form.dispatchEvent(new Event('click'));
  assert.equal(writes.length,0);
  name='Kenia Nyeri';
  form.dispatchEvent(new Event('input'));
  form.dispatchEvent(new Event('change'));
  assert.equal(writes.length,1);
  assert.equal(dirty(),true);
  form.wizardStep=2;
  form.dispatchEvent(new Event('click'));
  assert.deepEqual(writes.at(-1),{fields:{name:'Kenia Nyeri'},step:2});
  name='Kenia';
  form.dispatchEvent(new Event('input'));
  assert.equal(writes.at(-1),null);
  assert.equal(dirty(),false);
});

test('blocked storage cannot break recipe selection or falsely report a saved draft', () => {
  const local=workspace('A',()=>{throw Error('Storage disabled');});
  local.remember(1,4);
  assert.equal(local.selection({id:1,recipes:[{id:3}]}).id,3);
  assert.equal(local.draft('1:recipe:4'),null);
  const form=Object.assign(new EventTarget(),{wizardStep:0,isConnected:true});
  let name='', warnings=0;
  const dirty=watchDraft(form,null,()=>({name}),d=>local.saveDraft('new:coffee',d),()=>warnings++);
  name='Rwanda';
  form.dispatchEvent(new Event('input'));
  form.dispatchEvent(new Event('change'));
  assert.equal(dirty(),false);
  assert.equal(warnings,1);
});

test('duplicate recipes do not reuse IDs, names, stale portions or nested data references', () => {
  const source={id:17,volume:500,grind:'Fellow Ode 2 · 4 + 1',method:'4:6',
    pours:[{amount:500}],timeline:[{action:'pour',amount:500}],notes:'test',steps:['Wlej']};
  const copy=duplicateRecipe(source);
  assert.equal('id' in copy,false);
  assert.equal(copy.title,'Kopia');
  assert.equal(duplicateRecipe(source,[copy]).title,'Kopia 2');
  assert.equal(copy.grind,source.grind);
  assert.equal(copy.notes,source.notes);
  copy.timeline[0].amount=200;
  copy.pours[0].amount=200;
  copy.steps.push('Przelej');
  assert.equal(source.timeline[0].amount,500);
  assert.equal(source.pours[0].amount,500);
  assert.equal(source.steps.length,1);
  assert.equal(duplicateRecipe({title:'x'.repeat(120)}).title.length,120);
});

test('draft baselines ignore key order but distinguish changed recipes and availability', () => {
  assert.ok(sameVersion({a:[{dose:10,volume:150}]},{a:[{volume:150,dose:10}]}));
  assert.ok(!sameVersion({a:[{dose:10}]},{a:[{dose:11}]}));
  assert.ok(!sameVersion({out_of_stock:false},{out_of_stock:true}));
});

test('display names leave the calibrated grinder and recipe setting intact', () => {
  configureGrinders(JSON.parse(readFileSync(new URL('../static/config.json',import.meta.url))));
  const grind='Fellow Ode 2 · 4 + 1';
  const old=updateGrinders([],'Fellow Ode 2',{create:true,setting:'4 + 1'});
  const renamed=updateGrinders(old,'Ode 2',{label:' Kuchnia '});
  assert.equal(renamed[0].label,'Kuchnia');
  assert.equal(old[0].label,undefined);
  assert.equal(grinderStatus(grind,renamed).kind,'ok');
  const moved=updateGrinders(renamed,'Ode 2',{setting:'5'});
  assert.equal(moved[0].label,'Kuchnia');
  assert.equal(grinderStatus(grind,moved).kind,'warning');
  assert.throws(()=>updateGrinders(moved,'Ode 2',{create:true,setting:'4'}));
  assert.throws(()=>updateGrinders(moved,'KUCHNIA',{create:true,setting:'4'}));
  assert.throws(()=>updateGrinders(moved,'Ode 2',{label:'x'.repeat(121)}));
  const two=updateGrinders(moved,'Timemore C3S',{setting:'17 klików'});
  assert.throws(()=>updateGrinders(two,'Timemore C3S',{label:'ode 2'}));
  assert.deepEqual(updateGrinders(renamed,'Ode 2',{label:''}),old);
  const removed=updateGrinders(renamed,'Ode 2',{remove:true});
  assert.deepEqual(removed,[]);
  assert.equal(grinderStatus(grind,removed).kind,'unknown');
  assert.throws(()=>updateGrinders(removed,'Ode 2',{label:'Test'}));
});

test('portion suggestions follow water and method, wizard hints explain the specific error', () => {
  assert.deepEqual(portionDefaults('pour_over',250),{dose:15,temperature:91});
  assert.deepEqual(portionDefaults('pour_over',500),{dose:30,temperature:91});
  assert.deepEqual(portionDefaults('cold_brew',500),{dose:50,temperature:4});
  assert.equal(fieldHint({name:'dose',validity:{valueMissing:true}}),'Podaj ilość kawy');
  assert.match(fieldHint({name:'temperature',min:'0',max:'100',validity:{rangeOverflow:true}}),/100 °C/);
  assert.match(fieldHint({name:'action-start',validity:{patternMismatch:true}}),/m:ss/);
  assert.equal(fieldHint({validity:{customError:true},validationMessage:'Zalania · 500 z 250 g'}),'Zalania · 500 z 250 g');
});
