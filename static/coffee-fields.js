import {illustrations,artwork} from './menu/art.js';
import {displayText} from './display.js';
import {icon} from './navigation.js';
import {reveal} from './motion.js';

const key=value=>value.trim().toLocaleLowerCase('pl');
const fold=value=>key(value).normalize('NFD').replace(/\p{M}/gu,'').replaceAll('ł','l');
const separators=/[,;·•\n]/u;

export function splitNotes(raw) {
  const seen=new Set();
  return raw.split(separators).map(note=>note.trim()).filter(note=>{
    if (!note || seen.has(key(note))) return false;
    seen.add(key(note));
    return true;
  });
}

// Show familiar values from the local collection. A suggestion never
// restricts what can be typed, including blends or less common varieties.
export function suggestions(input,values) {
  input.list?.remove();
  input.removeAttribute('list');
  const choices=new Map();
  for (const raw of values) {
    const text=displayText(raw).trim();
    if (text) choices.set(key(text),text);
  }
  if (!choices.size) return;
  const list=document.createElement('datalist');
  list.id=input.name+'-values';
  input.setAttribute('list',list.id);
  for (const value of choices.values()) list.append(new Option(value,value));
  input.after(list);
}

function button(text) {
  const el=document.createElement('button');
  el.type='button';
  el.textContent=text;
  return el;
}

function groupFor(input) {
  const group=document.createElement('fieldset');
  const label=input.closest('label');
  group.className='profile-field wizard-wide';
  const legend=document.createElement('legend');
  legend.textContent=label.firstChild.textContent;
  input.setAttribute('aria-label',legend.textContent);
  label.replaceWith(group);
  group.append(legend,input);
  return group;
}

export function profileChoice(input,choices,other,placeholder,haptic) {
  const group=groupFor(input);
  const options=document.createElement('div');
  options.className='profile-options '+input.name+'-options';
  input.before(options);
  const match=choices.find(value=>key(value)===key(input.value));
  let selected=match || (input.value ? other : '');
  let custom=match ? '' : input.value;
  input.placeholder=placeholder;
  function show() {
    for (const item of options.children) item.setAttribute('aria-pressed',String(item.value===selected));
    input.hidden=selected!==other;
  }
  for (const value of [...choices,other]) {
    const item=button(value);
    item.value=value;
    if (input.name==='roast') item.insertAdjacentHTML('afterbegin',icon(value===other?'edit':'bean'));
    item.onclick=()=>{
      if (selected===other) custom=input.value;
      selected=selected===value ? '' : value;
      input.value=selected===other ? custom : selected;
      show();
      input.dispatchEvent(new Event('input',{bubbles:true}));
      if (!input.hidden) {
        input.focus();
        reveal(input);
      }
      haptic();
    };
    options.append(item);
  }
  show();
}

const favourites=['cocoa','berry','lemon','peach','honey','flowers','nuts','caramel'];
export function noteOptions(notes,query='') {
  const used=new Set(notes.map(fold));
  const ids=query.trim() ? Object.keys(illustrations) : favourites;
  return ids.filter(id=>!used.has(fold(illustrations[id])) && fold(illustrations[id]).includes(fold(query)));
}

export function tastingNotes(input,haptic) {
  const group=groupFor(input);
  input.hidden=true;
  const list=document.createElement('div'), tags=document.createElement('div'), entry=document.createElement('input');
  list.className='note-list';
  tags.className='note-tags';
  entry.type='text';
  entry.placeholder='Dodaj nutę…';
  entry.setAttribute('aria-label','Dodaj nutę smakową');
  entry.autocomplete='off';
  entry.enterKeyHint='done';
  const quick=document.createElement('div');
  quick.className='note-suggestions';
  const limit=document.createElement('span');
  limit.className='note-limit';
  limit.setAttribute('role','alert');
  list.append(tags,entry);
  group.append(list,limit,quick);
  // Keep the original text verbatim until the user edits a note. Include
  // unfinished text in quick save as well as in the automatic illustration.
  let notes=splitNotes(input.defaultValue);
  function sync() {
    const text=splitNotes([...notes,entry.value].join(', ')).join(', ');
    limit.textContent=text.length>input.maxLength ? 'Nuty smakowe mogą mieć do '+input.maxLength+' znaków.' : '';
    entry.setCustomValidity(limit.textContent);
    input.value=text;
    input.dispatchEvent(new Event('input',{bubbles:true}));
  }
  function suggest() {
    quick.replaceChildren(...noteOptions(notes,entry.value).map(id=>{
      const item=button(illustrations[id]);
      item.prepend(artwork(id));
      item.onclick=()=>{
        const index=Array.from(quick.children).indexOf(item);
        commit(illustrations[id]);
        (quick.children[index] || quick.lastElementChild || entry).focus({preventScroll:true});
        haptic();
      };
      return item;
    }));
    quick.hidden=!quick.childElementCount;
  }
  function render() {
    tags.replaceChildren(...notes.map((note,index)=>{
      const item=button(displayText(note));
      item.setAttribute('aria-label','Usuń nutę '+displayText(note));
      item.insertAdjacentHTML('beforeend',icon('close'));
      item.onclick=()=>{
        notes.splice(index,1);
        render();
        sync();
        (tags.children[index] || tags.lastElementChild || entry).focus({preventScroll:true});
        haptic();
      };
      return item;
    }));
    suggest();
  }
  function commit(value) {
    const count=notes.length;
    notes=splitNotes([...notes,value].join(', '));
    entry.value='';
    render();
    sync();
    if (notes.length>count) reveal(tags.lastElementChild,0,145);
  }
  entry.addEventListener('keydown',event=>{
    if (event.key!=='Enter' || event.isComposing) return;
    event.preventDefault();
    event.stopPropagation();
    commit(entry.value);
  });
  entry.addEventListener('input',event=>{
    if (!event.isComposing && separators.test(entry.value)) commit(entry.value);
    else {sync();suggest();}
  });
  render();
}

export function coffeeFields(form,coffees,haptic) {
  for (const name of ['roaster','country','region','variety']) {
    suggestions(form.elements[name],coffees.map(coffee=>coffee[name]));
  }
  profileChoice(form.elements.roast,['Jasne','Średnie','Ciemne'],'Inne','np. Średnio jasne',haptic);
  profileChoice(form.elements.process,['Myta','Naturalna','Honey'],'Inna','np. Anaerobic natural',haptic);
  tastingNotes(form.elements.tasting_notes,haptic);
}
