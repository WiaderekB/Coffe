import test from 'node:test';
import assert from 'node:assert/strict';
import {FORTNIGHT,sortCoffees,createVisitTracker} from '../static/activity.js';
import {coffee,parseImport} from '../static/core.js';
test('ranking counts unique recent brews, expires old ones and puts unavailable coffees last',()=>{
 const now=2000000000,coffees=[{id:1,name:'A'},{id:2,name:'B'},{id:3,name:'C',out_of_stock:true}];
 const events=[{id:'one',coffee_id:2,at:now-1},{id:'one',coffee_id:2,at:now-1},{id:'two',coffee_id:3,at:now-2},{id:'three',coffee_id:3,at:now-3},{id:'old',coffee_id:1,at:now-FORTNIGHT-1}];
 assert.deepEqual(sortCoffees(coffees,events,now).map(c=>c.id),[2,1,3]);
 assert.deepEqual(sortCoffees(coffees,events,now+FORTNIGHT).map(c=>c.id),[1,2,3]);
 assert.deepEqual(coffees.map(c=>c.id),[1,2,3]);
});
test('a continuous visible minute counts once, resets on hide/navigation, survives rerenders',()=>{
 let now=0,id=0;const tasks=new Map(),counted=[];
 const visit=createVisitTracker({record:id=>counted.push(id),now:()=>now,schedule:fn=>{tasks.set(++id,fn);return id;},cancel:id=>tasks.delete(id)});
 const fire=()=>{const fn=[...tasks.values()][0];tasks.clear();fn();};
 visit(1);now=30000;visit(1);assert.equal(tasks.size,1);
 visit(1,false);assert.equal(tasks.size,0);
 visit(1);now=90000;fire();assert.deepEqual(counted,[1]);
 visit(1);visit(1,false);visit(1);assert.equal(tasks.size,0);
 visit(null);visit(1);now=150000;fire();assert.deepEqual(counted,[1,1]);
 visit(2);now=180000;visit(3);now=240000;fire();assert.deepEqual(counted,[1,1,3]);
});
test('stock flag is optional, strictly boolean and works in Markdown/JSON',()=>{
 assert.equal('out_of_stock' in coffee({name:'Coffee'}),false);
 assert.equal(coffee({name:'Coffee',out_of_stock:true}).out_of_stock,true);
 assert.throws(()=>coffee({name:'Coffee',out_of_stock:'false'}));
 assert.deepEqual(parseImport('# Kawa: Coffee\nBrak kawy: true'),parseImport('{"name":"Coffee","out_of_stock":true,"recipes":[]}'));
});
