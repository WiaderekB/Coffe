import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {coffeeInfo,mergeImport,parseImport} from '../static/core.js';
import {illustrations,illustrationFor} from '../static/menu/art.js';
import {displayText,displayFields} from '../static/display.js';
import {brewPlan} from '../static/brew-plan.js';
import {profile} from '../static/menu/profile.js';

test('menu illustrations and captions follow the tasting notes across accent colours', () => {
  const drawings = readFileSync(new URL('../static/menu/coffee.svg',import.meta.url), 'utf8');
  for (const [notes, art, label] of [
    ['Lawenda, trawa cytrynowa, grejpfrut','grapefruit','Kwiaty i cytrusy'],
    ['Śliwka, winogrona, kakao','plum','Ciemne owoce i kakao'],
    ['Jagody • kwiaty • czerwone wino','berry','Owoce leśne i kwiaty'],
    ['Czarna herbata; BERGAMOTKA','bergamot','Herbata i cytrusy'],
    ['Grapefruit','grapefruit','Cytrusy'],
    ['Winogrona','grapes','Ciemne owoce'],
    ['Maliny','raspberry','Owoce leśne'],
    ['Czekolada, migdały','cocoa','Czekolada i orzechy'],
    ['Orzechy laskowe, czekolada','nuts','Czekolada i orzechy'],
    ['Jaśmin','flowers','Kwiaty'],
    ['Herbata','leaves','Herbata'],
    ['Karmel','caramel','Słodycz'],
    ['','coffee','Kawa']
  ]) {
    const data = profile({tasting_notes:notes,accent:'sky'});
    assert.deepEqual(data,profile({tasting_notes:notes,accent:'lime'}));
    assert.equal(data.art,art);
    assert.equal(data.caption,label);
    assert.ok(drawings.includes('id="'+art+'"'));
  }
});

test('a guest card previews the opening sentence and keeps all notes for the expanded view', () => {
  const coffee = {name:'Brunca',country:'Kostaryka',region:'Brunca',description:'Owocowa, np. z nutą śliwki. W finiszu kakao.',tasting_notes:'Śliwka; winogrona\nkakao, '};
  const p = profile(coffee);
  assert.equal(p.intro,'Owocowa, np. z nutą śliwki.');
  assert.deepEqual(p.notes,['Śliwka','winogrona','kakao']);
  assert.equal(p.origin,'Kostaryka · Brunca');
  assert.ok(coffee.description.endsWith('W finiszu kakao.'));
});

test('unknown or missing tasting notes do not invent a flavour or expose recipe notes', () => {
  const p = profile({name:'Kawa',country:'Kenia',roaster:'Palarnia',tasting_notes:'szałwia',recipes:[{notes:'prywatne'}]});
  assert.equal(p.caption,'Kenia');
  assert.equal(p.intro,'Palarnia');
  assert.equal(p.footer,'szałwia');
  assert.equal(p.art,'coffee');
  assert.ok(!JSON.stringify(p).includes('prywatne'));
  assert.equal(profile({name:'Kawa'}).intro,'');
});

test('the installed PWA serves its offline shell only for the owner, never for a guest link', async () => {
  const origin = 'https://bloom.example';
  const listeners = {};
  const self = {location:{origin}, addEventListener:(name, fn) => {listeners[name] = fn;}};
  const caches = {open:async () => ({match:async path => path})};
  runInNewContext(readFileSync(new URL('../static/sw.js',import.meta.url), 'utf8'), {self,caches,URL});
  function cached(path, mode='navigate') {
    let response;
    listeners.fetch({
      request:{url:origin + path, method:'GET', mode},
      respondWith:value => {response = value;}
    });
    return response;
  }
  assert.equal(await cached('/'), '/index.html');
  assert.equal(await cached('/index.html'), '/index.html');
  for (const asset of ['/workspace.js','/sample.json','/navigation.js','/navigation.css','/icons.svg','/art-picker.js','/display.js','/menu/art.js','/menu/coffee.svg']) {
    assert.equal(await cached(asset,'cors'),asset);
  }
  assert.equal(cached('/menu/'), undefined);
  assert.equal(cached('/menu/index.html'), undefined);
  assert.equal(cached('/api/menu', 'cors'), undefined);
});

test('all built-in choices have a distinct SVG scene and a public API ID', () => {
  const sprite = readFileSync(new URL('../static/menu/coffee.svg',import.meta.url), 'utf8');
  const ids = [...sprite.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length);
  for (const [,id] of sprite.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(id),id);
  const api = JSON.parse(readFileSync(new URL('../static/openapi.json',import.meta.url))).components.schemas;
  assert.deepEqual(['auto',...Object.keys(illustrations).sort()],api.Illustration.enum);
  for (const [id,label] of Object.entries(illustrations)) {
    assert.ok(ids.includes(id),id);
    assert.equal(illustrationFor({tasting_notes:label}),id,label);
  }
});

test('manual art follows the coffee without changing the flavour label and resets to automatic', () => {
  const coffee = {name:'Brunca',tasting_notes:'Truskawki, miód',illustration:'hibiscus'};
  assert.equal(profile(coffee).art,'hibiscus');
  assert.equal(profile(coffee).caption,profile({...coffee,illustration:'auto'}).caption);
  assert.equal(illustrationFor({...coffee,tasting_notes:'Kiwi'}),'hibiscus');
  assert.equal(illustrationFor({...coffee,illustration:'auto'}),'strawberry');
  assert.equal(illustrationFor({...coffee,illustration:'bad'}),'strawberry');
  for (const bad of [false,null,{},'__proto__','leaf','unknown','/photo.jpg']) {
    assert.throws(()=>coffeeInfo({...coffee,illustration:bad}),/ilustrację/);
  }
  const md = parseImport('# Kawa: Brunca\nIlustracja: hibiscus\nNuty smakowe: Truskawki, miód');
  assert.deepEqual(parseImport(JSON.stringify(coffee)),md);
  const {coffees} = mergeImport([],md);
  assert.equal(coffees[0].illustration,'hibiscus');
  assert.equal(mergeImport(coffees,[{...md[0],illustration:'auto'}]).coffees[0].illustration,'hibiscus');
});

test('legacy punctuation is presented without dashes and unchanged recipe input roundtrips', () => {
  assert.equal(displayText('Jabłko — kakao - orzechy'),'Jabłko · kakao · orzechy');
  assert.equal(displayText('0:00–0:15, 440-450 ml'),'0:00 do 0:15, 440 do 450 ml');
  assert.equal(displayText('- Zaparz\n- Odczekaj 4–5 minut'),'• Zaparz\n• Odczekaj 4 do 5 minut');
  const input = {value:'4:00–4:40',maxLength:300};
  const read = displayFields({querySelectorAll:()=>[input]});
  assert.equal(input.value,'4:00 do 4:40');
  assert.equal(read(input),'4:00–4:40');
  input.value='5:00';
  assert.equal(read(input),'5:00');
  const make = sep => brewPlan({volume:200,pours:[{time:'0:00'+sep+'0:15',amount:200}],duration:'3:00'+sep+'3:30'});
  for (const sep of [' do ','-','—',' → ']) assert.deepEqual(make(sep),make('–'));
});
