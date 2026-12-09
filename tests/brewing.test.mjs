import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {recipe,parseImport,brewerType,mergeImport} from '../static/core.js';
const base={volume:200,dose:15,temperature:90,brewer:'aeropress',method:'AeroPress',grind:'Fellow Ode 2 · 3 + 1',
 aeropress:{position:'standard',press_start:'1:30',press_duration:'0:30',dilution:50},pours:[{time:'0:00',amount:200}],steps:[]};
test('AeroPress fields survive validation and merging without changing V60 records',()=>{
 assert.deepEqual(recipe(base).aeropress,base.aeropress);
 const old=recipe({volume:500,dose:30,temperature:91});assert.equal('brewer' in old,false);assert.equal('aeropress' in old,false);
 assert.equal(brewerType({method:'AeroPress'}),'aeropress');assert.equal(brewerType({dripper:'French press'}),'french_press');
 const merged=mergeImport([],[{name:'Coffee',recipes:[recipe(base)]}]);
 assert.equal(mergeImport(merged.coffees,[{name:'Coffee',recipes:[recipe(base)]}]).summary.skipped,1);
 for(const aeropress of [null,[],{position:'sideways'},{dilution:-1},{dilution:true},{press_start:42}]) assert.throws(()=>recipe({...base,aeropress}));
 assert.throws(()=>recipe({...base,brewer:'pour_over'}));assert.throws(()=>recipe({...base,brewer:'unknown'}));
});
test('structured Markdown supports AeroPress without optional pour schedules',()=>{
 const source='# Kawa: Example\n## Przepis: 200 ml\nKawa: 15 g\nTemperatura: 90 °C\nSposób parzenia: aeropress\nMetoda: AeroPress\nMielenie: Fellow Ode 2 · 3 + 1\nUłożenie: standard\nPrzeciskanie od: 1:30\nCzas przeciskania: 0:30\nDolewka: 50 g';
 const result=parseImport(source)[0].recipes[0];assert.deepEqual(result.aeropress,base.aeropress);assert.equal(result.brewer,'aeropress');assert.deepEqual(result.pours,[]);
});
test('AeroPress JSON and Markdown examples are identical',()=>{
 const load=name=>readFileSync(new URL('../examples/'+name,import.meta.url),'utf8');
 assert.deepEqual(parseImport(load('aeropress.json')),parseImport(load('aeropress.md')));
});
test('Cold brew supports long timelines, filtration and matching JSON/Markdown examples',()=>{
 const load=name=>readFileSync(new URL('../examples/'+name,import.meta.url),'utf8');
 const result=parseImport(load('cold-brew.json'));
 assert.deepEqual(result,parseImport(load('cold-brew.md')));
 const cold=result[0].recipes[0];
 assert.equal(cold.brewer,'cold_brew');assert.equal(cold.timeline[1].end,'18:00:00');
 assert.equal(cold.timeline[2].action,'filter');
 assert.equal(recipe({...cold,temperature:0}).temperature,0);
 assert.equal(brewerType({method:'Cold brew'}),'cold_brew');
 assert.equal(brewerType({dripper:'Cold-brew pot'}),'cold_brew');
 assert.throws(()=>recipe({...cold,temperature:-1}));
});
