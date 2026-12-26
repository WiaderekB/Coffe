import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {morePanel,devicePanel,syncPanel,syncName,syncState} from '../static/navigation.js';
import {stepCount} from '../static/display.js';

const actions = html => Array.from(html.matchAll(/data-action="([^"]+)"/g), match => match[1]);
const options = {install:true,logout:true,persist:true,update:true,status:'pending'};

test('the floating bar keeps collection, add and More, with import inside More', () => {
  const page = readFileSync(new URL('../static/index.html',import.meta.url),'utf8');
  const bar = page.match(/<nav class="bottom-nav"[\s\S]*?<\/nav>/)[0];
  assert.match(bar,/<a href="#" class="nav-home"/);
  assert.deepEqual(actions(bar),['add-coffee','settings']);
  assert.equal((bar.match(/<(?:a|button)\s/g) || []).length,3);
  assert.ok(actions(morePanel({status:'saved'})).includes('import'));
});

test('More has two shortcuts and one path per tool, without repeating the bottom bar', () => {
  const panel = morePanel(options);
  assert.deepEqual(actions(panel),['share-menu','grinders','sync','history','import','ai','device']);
  assert.match(panel,/Oczekuje/);
  assert.match(panel,/Aktualizacja/);
  assert.doesNotMatch(panel,/undefined/);
  assert.deepEqual(actions(devicePanel(options)),['update','install','persist','logout']);
});

test('an installed app can reopen the sample without any other device actions', () => {
  assert.ok(actions(morePanel({sample:true,status:'saved'})).includes('device'));
  assert.deepEqual(actions(devicePanel({sample:true})), ['try-sample']);
});

test('device settings only offer actions available in this session', () => {
  const installed = {status:'saved',logout:true};
  assert.deepEqual(actions(devicePanel(installed)),['logout']);
  assert.ok(actions(morePanel(installed)).includes('device'));
  assert.ok(!actions(morePanel({status:'saved'})).includes('device'));
  for (const action of ['update','install','persist']) {
    assert.ok(actions(morePanel({status:'offline',[action]:true})).includes('device'));
    assert.deepEqual(actions(devicePanel({[action]:true})),[action]);
  }
});

test('the header always shows the status requiring the most attention from either store', () => {
  const states = ['auth','conflict','rejected','pending','syncing','offline','loading','saved'];
  for (const first of states) {
    assert.ok(syncName(first));
    for (const second of states.slice(states.indexOf(first))) {
      assert.equal(syncState(first,second),first);
      assert.equal(syncState(second,first),first);
    }
  }
});

test('conflicts offer independent recovery actions, without suggesting JSON can restore a grinder', () => {
  assert.deepEqual(actions(syncPanel('saved','saved')),[]);
  assert.deepEqual(actions(syncPanel('rejected','saved')),['export']);
  assert.deepEqual(actions(syncPanel('conflict','saved')),['export','resolve']);
  assert.deepEqual(actions(syncPanel('saved','conflict')),['grinder']);
  assert.deepEqual(actions(syncPanel('conflict','conflict')),['export','resolve','grinder']);
  assert.doesNotMatch(syncPanel('saved','rejected'),/kopię/);
  assert.equal(syncPanel('offline','offline').match(/Po odzyskaniu/g).length,1);
});

test('every navigation icon exists in the shared offline sprite', () => {
  const read = path => readFileSync(new URL('../static/'+path,import.meta.url),'utf8');
  const sprite = read('icons.svg');
  const views = read('index.html') + morePanel(options) + devicePanel(options) + syncPanel('conflict','conflict');
  for (const [,name] of views.matchAll(/href="\/icons\.svg#([^"]+)"/g)) {
    assert.ok(sprite.includes('id="'+name+'"'),name);
  }
});

test('the preparation panel and brew assistant use the same Polish step labels', () => {
  assert.deepEqual([0,1,2,5,12,22].map(stepCount),['0 kroków','1 krok','2 kroki','5 kroków','12 kroków','22 kroki']);
});
