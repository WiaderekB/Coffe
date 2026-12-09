import test from 'node:test';
import assert from 'node:assert/strict';
import {validateTimeline,timelineForRecipe,seconds} from '../static/timeline.js';
import {recipe} from '../static/core.js';
const base={volume:200,dose:15,temperature:90,brewer:'aeropress',aeropress:{position:'standard'}};
const timeline=[{start:'1:30',end:'2:00',action:'press'},{start:'0:00',end:'0:15',action:'pour',amount:200},{start:'2:00',action:'dilute',amount:50}];
test('timeline sorts actions, derives pours and legacy pressing metadata',()=>{
 const clean=recipe({...base,timeline});
 assert.equal(clean.timeline[0].action,'pour');
 assert.deepEqual(clean.pours,[{time:'0:00–0:15',amount:200}]);
 assert.deepEqual(clean.aeropress,{position:'standard',press_start:'1:30',press_duration:'0:30',dilution:50});
 assert.deepEqual(recipe(clean),clean);
 assert.throws(()=>recipe({...base,volume:300,timeline}));
});
test('reject invalid times, unknown actions, amounts and inverted intervals',()=>{
 for(const row of [{start:'0:65',action:'wait'},{start:'0:30',end:'0:10',action:'wait'},{start:'0:00',action:'oops'},{start:'0:00',action:'pour',amount:true},{start:'0:00',action:'other'},{start:'0:00',action:'wait',detail:42}]) assert.throws(()=>validateTimeline([row]));
 assert.equal(seconds('3:00–4:00'),null);
});
test('legacy display uses known timing without mutating old recipes',()=>{
 const old={...base,pours:[{time:'0:00–0:15',amount:200}],aeropress:{press_start:'1:30',press_duration:'0:30',dilution:50}};
 const before=JSON.stringify(old),rows=timelineForRecipe(old);
 assert.deepEqual(rows.map(s=>s.action),['pour','wait','press','dilute']);
 assert.equal(rows[2].end,'2:00');assert.equal(JSON.stringify(old),before);
 assert.deepEqual(timelineForRecipe({...old,timeline:[]}),[]);
 assert.equal('timeline' in recipe(base),false);
});
test('hour-based elapsed times support cold brew while preserving minute timings',()=>{
 assert.equal(seconds('18:30:15'),66615);assert.equal(seconds('0:30'),30);
 assert.equal(validateTimeline([{start:'0:30',end:'24:00:00',action:'wait'}])[0].end,'24:00:00');
 for (const time of ['18:60:00','1:00:60','1:2:00','18h','1000:00:00']) assert.equal(seconds(time),null);
 assert.throws(()=>validateTimeline([{start:'18:00:00',end:'17:59:59',action:'wait'}]));
});
