import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseImport,mergeImport,recipe,coffee,removeCoffee,coffeeKey,reconcileSyncedState} from '../static/core.js';
const json = readFileSync(new URL('../examples/parallel-12.json',import.meta.url),'utf8');
const md = readFileSync(new URL('../examples/parallel-12.md',import.meta.url),'utf8');

test('JSON and readable Markdown describe exactly the same coffee',() => {
  assert.deepEqual(parseImport(json),parseImport(md));
  assert.equal(parseImport(md)[0].recipes[0].grind,'Timemore C3S · 17 klików od zera');
});
test('Markdown allows several coffees, volumes and selected coffee imports',() => {
  const variant = '\n## Przepis: 250 ml\nKawa: 15 g\nTemperatura: 92 °C\nMielenie: C3S · 18 klików\n';
  const result = parseImport(md+variant+'\n# Kawa: Inna kawa\n'+variant);
  assert.equal(result.length,2);
  assert.equal(result[0].recipes.length,2);
  assert.equal(result[1].recipes[0].volume,250);
  assert.equal(parseImport(variant,'Wybrana')[0].name,'Wybrana');
  assert.throws(() => parseImport(variant),/zaczynać się/);
});
test('supports direct JSON, fenced JSON and recipe-only JSON',() => {
  const coffee = parseImport(json)[0];
  assert.deepEqual(parseImport(JSON.stringify(coffee)),[coffee]);
  assert.deepEqual(parseImport('Opis\n```json\n'+json+'\n```'),[coffee]);
  assert.deepEqual(parseImport(JSON.stringify({recipes:coffee.recipes}),'Parallel 12')[0].recipes,coffee.recipes);
  assert.throws(() => parseImport(JSON.stringify({recipes:coffee.recipes})),/Otwórz kawę/);
});
test('import is additive and idempotent, retains existing descriptions',() => {
  const incoming = parseImport(json);
  const first = mergeImport([],incoming);
  assert.deepEqual(first.summary,{coffees:1,recipes:1,skipped:0,updated:0});
  const existing = structuredClone(first.coffees);existing[0].description = 'Mój opis';
  const second = mergeImport(existing,incoming);
  assert.deepEqual(second.summary,{coffees:0,recipes:0,skipped:1,updated:0});
  assert.deepEqual(second.coffees,existing);
  incoming[0].name = 'PARALLEL 12';incoming[0].recipes[0].grind = '18 klików';
  const third = mergeImport(existing,incoming);
  assert.equal(third.coffees.length,1);assert.equal(third.coffees[0].recipes.length,2);
  assert.equal(third.coffees[0].description,'Mój opis');
});
test('rejects malformed, oversized and incomplete imports',() => {
  for (const bad of ['{oops}', '{}', '[]', '# Kawa: X\n## Przepis: 500 ml\nKawa: 30', '[null]', 'null', '<script>alert(1)</script>']) assert.throws(() => parseImport(bad));
  assert.throws(() => parseImport('x'.repeat(1500001)),/1,5 MB/);
  assert.throws(() => parseImport('# Kawa: X\n## Przepis: 250 ml\nKawa: 15\nTemperatura: 90\nMielnie: 17'),/Nieznane pole/);
});
test('recipe validation rejects invalid numbers and mismatching pours',() => {
  const source = parseImport(json)[0].recipes[0];
  for (const change of [{volume:NaN},{dose:0},{temperature:101},{temperature:'91'},{pours:[{time:'0:00',amount:10}]},{pours:[null]},{steps:'oops'}]) assert.throws(() => recipe({...source,...change}));
  assert.equal(recipe({...source,pours:[]}).pours.length,0);
});
test('Polish decimal comma is supported in Markdown',() => {
  const result = parseImport('# Kawa: Test\n## Przepis: 250 ml\nKawa: 15,5 g\nTemperatura: 91 °C\n### Zalania\n| Czas | Dolej (g) |\n| --- | --- |\n| 0:00 | 250 |');
  assert.equal(result[0].recipes[0].dose,15.5);
});
test('literal HTML remains data and is never evaluated by parser',() => {
  const result = parseImport(JSON.stringify({name:'<script>x</script>',recipes:[]}));
  assert.equal(result[0].name,'<script>x</script>');
});

test('coffee metadata and a selected accent have identical JSON and Markdown forms',() => {
  const data = {name:'QA',accent:'honey',roaster:'Palarnia',country:'Kolumbia',region:'Huila',variety:'Caturra',process:'Washed',roast:'Jasne',tasting_notes:'Karmel, jabłko',recipes:[]};
  const markdown = '# Kawa: QA\nKolor: honey\nPalarnia: Palarnia\nKraj: Kolumbia\nRegion: Huila\nOdmiana: Caturra\nObróbka: Washed\nPalenie: Jasne\nNuty smakowe: Karmel, jabłko';
  assert.deepEqual(parseImport(JSON.stringify(data)),parseImport(markdown));
  assert.equal(parseImport(markdown)[0].accent,'honey');
});
test('import fills missing coffee facts and never changes existing accent or facts',() => {
  const existing = [{...coffee({name:'QA',accent:'sky',country:'Etiopia',recipes:[]}),id:10}];
  const incoming = parseImport(JSON.stringify({name:'QA',accent:'rose',country:'Kolumbia',roaster:'Nowa palarnia',recipes:[]}));
  const merged = mergeImport(existing,incoming);
  assert.equal(merged.coffees[0].accent,'sky');
  assert.equal(merged.coffees[0].country,'Etiopia');
  assert.equal(merged.coffees[0].roaster,'Nowa palarnia');
  assert.equal(merged.summary.updated,1);
  assert.equal(mergeImport(merged.coffees,incoming).summary.updated,0);
});
test('old files still work and unsupported accent names are rejected',() => {
  assert.equal(coffee({name:'Stara kawa'}).accent,'rose');
  for (const accent of ['#fff','neon','__proto__']) assert.throws(() => coffee({name:'QA',accent}));
  assert.throws(() => coffee({name:'QA',country:42}));
  assert.throws(() => coffee({name:'QA',variety:'x'.repeat(301)}));
});

test('deleting a coffee removes every nested recipe and permits the same import again',() => {
  const incoming = parseImport(json);
  const added = mergeImport([],incoming).coffees;
  const removed = removeCoffee(added,added[0].id);
  assert.deepEqual(removed,{coffees:1,recipes:1});
  assert.deepEqual(added,[]);
  const importedAgain = mergeImport(added,incoming);
  assert.deepEqual(importedAgain.summary,{coffees:1,recipes:1,skipped:0,updated:0});
  assert.equal(importedAgain.coffees[0].recipes.length,1);
});
test('deletion handles legacy same-name coffee entries without touching another coffee',() => {
  const source = parseImport(json)[0];
  const collection = [
    {...structuredClone(source),id:10},
    {...structuredClone(source),name:' PARALLEL\u00a0１２ ',id:11},
    {...structuredClone(source),name:'Inna kawa',id:12},
  ];
  assert.equal(coffeeKey(collection[0].name),coffeeKey(collection[1].name));
  assert.deepEqual(removeCoffee(collection,10),{coffees:2,recipes:2});
  assert.deepEqual(collection.map(c => c.id),[12]);
  assert.equal(collection[0].recipes.length,1);
  const again = mergeImport(collection,[source]);
  assert.equal(again.summary.skipped,0);
  assert.equal(again.summary.recipes,1);
  assert.throws(() => removeCoffee(collection,10),/usunięta/);
});
test('an in-flight save cannot restore a locally deleted coffee',() => {
  const original = parseImport(json);
  const sent = {coffees:original,revision:'v1',changeId:'before-delete',dirty:true};
  const current = {...sent,coffees:[],changeId:'after-delete',pendingLabel:'Usunięto kawę'};
  const next = reconcileSyncedState(current,sent,{coffees:original,revision:'v2'});
  assert.deepEqual(next.coffees,[]);
  assert.equal(next.dirty,true);
  assert.equal(next.revision,'v2');
  assert.equal(mergeImport(next.coffees,original).summary.skipped,0);
});
test('a late acknowledgement cannot move an already saved deletion backwards',() => {
  const sent = {coffees:parseImport(json),revision:'v1',changeId:'old',dirty:true};
  const deleted = {coffees:[],revision:'v3',changeId:'deleted-and-saved',dirty:false};
  assert.equal(reconcileSyncedState(deleted,sent,{coffees:sent.coffees,revision:'v2'}),deleted);
  const reimported = {...deleted,dirty:true,changeId:'reimported',coffees:parseImport(json)};
  assert.equal(reconcileSyncedState(reimported,sent,{coffees:sent.coffees,revision:'v2'}),reimported);
});
test('old reads and responses after logout cannot resurrect deleted data',() => {
  const sent = {coffees:parseImport(json),revision:'v1',changeId:'old',dirty:false};
  const deleted = {coffees:[],revision:'v1',changeId:'deleted',dirty:true};
  assert.equal(reconcileSyncedState(deleted,sent,{coffees:sent.coffees,revision:'v1'}),deleted);
  assert.equal(reconcileSyncedState(null,sent,{coffees:sent.coffees,revision:'v1'}),null);
});

test('curated palette has eight choices and preserves legacy colour identifiers',async () => {
  const {ACCENTS,LEGACY_ACCENTS,resolveAccent}=await import('../static/core.js');
  assert.equal(Object.keys(ACCENTS).length,8);
  for (const [old,current] of Object.entries(LEGACY_ACCENTS)) {
    assert.equal(resolveAccent(old),current);
    assert.ok(Object.hasOwn(ACCENTS,current));
    assert.equal(coffee({name:'Existing coffee',accent:old}).accent,old);
    assert.equal(parseImport(JSON.stringify({name:'Backup',accent:old,recipes:[]}))[0].accent,old);
  }
  assert.equal(resolveAccent('__proto__'),'rose');
});
