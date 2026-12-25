import test from 'node:test';
import assert from 'node:assert/strict';
import {measureScale,proportion,waterChoices} from '../static/portion.js';
import {noteOptions,splitNotes} from '../static/coffee-fields.js';
import {illustrationFor} from '../static/menu/art.js';
import {coffeeInfo,recipe} from '../static/core.js';

test('the water shortcuts reflect the method and do not limit manually entered portions',()=>{
  assert.deepEqual(waterChoices('aeropress'),[150,180,200,250]);
  assert.deepEqual(waterChoices('cold_brew'),[500,750,1000,1500]);
  assert.notDeepEqual(waterChoices('pour_over'),waterChoices('french_press'));
  const {volume,dose}=recipe({volume:315,dose:18.9,temperature:91.5});
  assert.equal(proportion(volume,dose),'1:16,7');
  assert.equal(proportion(0,20),'');
  assert.equal(proportion(250,null),'');
});

test('initial positions remain suggestions until selected and cold brew permits zero',()=>{
  for (const [cold,dose,temp] of [[true,50,4],[false,15,91]]) {
    for (const [name,n] of [['dose',dose],['temperature',temp]]) {
      const scale=measureScale(name,null,cold);
      assert.equal(scale.value,null);
      assert.equal(scale.read(scale.suggested),n);
    }
  }
  const ice=measureScale('temperature',0,true);
  assert.equal(ice.value,0);
  assert.equal(ice.read(ice.value),0);
});

test('manual precision survives round trips and keeps the neighbouring ticks in order',()=>{
  for (const [name,values,lo,hi,step] of [
    ['dose',[.1,.2,.5,16.75,18.3,999.99,1000],.1,1000,.5],
    ['temperature',[0,.1,4,91.3,99.9,100],0,100,1]
  ]) {
    for (const value of values) {
      const scale=measureScale(name,value);
      assert.equal(scale.read(scale.value),value);
      assert.equal(scale.read(scale.min),lo);
      assert.equal(scale.read(scale.max),hi);
      for (let i=1;i<=scale.max;i++) {
        const diff=scale.read(i)-scale.read(i-1);
        assert.ok(diff>0 && diff<=step);
      }
    }
  }
  const scale=measureScale('dose',18.3);
  assert.deepEqual([-1,0,1].map(n=>scale.format(scale.value+n)),['18','18,3','18,5']);
});

test('notes retain order and spelling, accept pasted lists and feed the same artwork selector',()=>{
  const notes=splitNotes('  Śliwka · kakao; śliwka, jagody • miód\n');
  assert.deepEqual(notes,['Śliwka','kakao','jagody','miód']);
  const coffee=coffeeInfo({name:'Demo',tasting_notes:notes.join(', '),process:'Natural Reposado',roast:'Średnio jasne'});
  assert.equal(illustrationFor(coffee),'plum');
  assert.equal(coffee.process,'Natural Reposado');
  assert.equal(coffee.roast,'Średnio jasne');
  assert.ok(!noteOptions(notes).includes('berry'));
  assert.deepEqual(noteOptions(notes,'miod'),[]);
  assert.deepEqual(noteOptions([],'miod'),['honey']);
});
