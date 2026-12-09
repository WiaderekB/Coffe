import test from 'node:test';
import assert from 'node:assert/strict';
import {matchesCoffee,viewContent,latestWriter} from '../static/ui.js';
import {recipe,parseImport} from '../static/core.js';
const coffee={name:'Rwanda',roaster:'Palarnia Łódź',country:'Rwanda',region:'Gicumbi',tasting_notes:'Jaśmin',recipes:[{brewer:'aeropress',method:'Klasyczny',title:'Poranna kawa'}]};
test('search covers coffee, roaster, origin, recipe names and methods without diacritics',()=>{
 for(const query of ['lodz','PALARNIA','gicumbi','jasmin','aeropress','poranna','rwanda lodz'])assert.equal(matchesCoffee(coffee,query),true,query);
 assert.equal(matchesCoffee(coffee,'french press'),false);assert.equal(matchesCoffee(coffee,''),true);
});
test('routine synchronization states and revisions do not invalidate the visible view',()=>{
 const memory={grinders:[{name:'Ode',setting:'4'}],revision:'one',dirty:false};
 const before=viewContent([coffee],memory,'saved',[]);
 assert.equal(before,viewContent([coffee],{...memory,revision:'two',dirty:true},'syncing',[]));
 assert.notEqual(before,viewContent([coffee],memory,'conflict',[]));
 assert.notEqual(before,viewContent([coffee],{grinders:[{name:'Ode',setting:'5'}]},'saved',[]));
});
test('autosave serializes writes and coalesces rapid changes to the latest setting',async()=>{
 const values=[],releases=[];
 const write=latestWriter(async value=>{values.push(value);await new Promise(resolve=>releases.push(resolve));});
 const first=write('4');write('4 + 1');const last=write('4 + 2');
 releases.shift()();await new Promise(resolve=>setTimeout(resolve,0));
 assert.deepEqual(values,['4','4 + 2']);releases.shift()();await Promise.all([first,last]);
 await write(null); // Null is a no-op, useful when no setting was chosen.
});
test('recipe titles round-trip in JSON/Markdown and empty titles keep old recipe shapes',()=>{
 const base={volume:200,dose:15,temperature:90};
 assert.equal('title' in recipe({...base,title:''}),false);
 assert.equal(recipe({...base,title:' Poranna kawa '}).title,'Poranna kawa');
 assert.throws(()=>recipe({...base,title:'x'.repeat(121)}));
 assert.equal(parseImport('# Kawa: Rwanda\n## Przepis: 200 ml\nKawa: 15 g\nTemperatura: 90 °C\nNazwa: Poranna kawa')[0].recipes[0].title,'Poranna kawa');
});
