import test from 'node:test';
import assert from 'node:assert/strict';
import {glide,removeRow,reveal} from '../static/motion.js';

test('a deep-linked variant is brought into view even without animation', () => {
  const strip = {clientWidth:300, scrollLeft:0, querySelector:() => null};
  const tab = {parentElement:strip, offsetLeft:350, offsetWidth:100};
  glide(null,tab);
  assert.equal(strip.scrollLeft,250);
  tab.offsetLeft = 280;
  glide(null,tab);
  assert.equal(strip.scrollLeft,250);
});

test('removing a row immediately focuses a neighbour or the add button', () => {
  const parentElement = {children:[]};
  const focused = [];
  const add = {focus:() => focused.push('add'),getBoundingClientRect:() => ({top:100})};
  const next = {querySelector:() => ({focus:() => focused.push('next')})};
  const row = {parentElement,nextElementSibling:next,remove:() => focused.push('removed')};
  removeRow(row,add);
  row.nextElementSibling = null;
  removeRow(row,add);
  assert.deepEqual(focused,['removed','next','removed','add']);
});

test('a second reveal interrupts the first, without cancelling unrelated animations', () => {
  const unrelated = {cancel:() => assert.fail('unrelated animation cancelled')};
  const animations = [unrelated];
  const cancelled = [];
  const node = {
    getAnimations:() => animations,
    animate(frames) {
      const current = {finished:Promise.resolve(),cancel:() => cancelled.push(frames[0].transform)};
      animations.push(current);
      return current;
    }
  };
  reveal(node,1);
  reveal(node,-1);
  assert.equal(cancelled.length,1);
});

test('enabling reduced motion stops active feedback and suppresses further movement',async t => {
  let onChange,started=0,cancelled=0;
  const preference = {matches:false,addEventListener:(_,listener) => {onChange=listener;}};
  globalThis.matchMedia = () => preference;
  t.after(() => {delete globalThis.matchMedia;});
  const motion = await import('../static/motion.js?reduced');
  const input = {
    animate() {
      started++;
      return {finished:Promise.resolve(), cancel:() => cancelled++};
    }
  };
  motion.dialMotion(input);
  preference.matches = true;
  onChange();
  motion.dialMotion(input);
  motion.reveal(input,1);
  assert.deepEqual({started,cancelled},{started:1,cancelled:1});
});
