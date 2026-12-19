// The guest page has no owner store, recipe routes or visit tracking.
import {artwork} from './art.js';
import {displayText} from '../display.js';
import {profile} from './profile.js';
import {reveal} from '../motion.js';

const list = document.querySelector('.guest-coffees');
const status = document.querySelector('[role="status"]');
const dialog = document.querySelector('.coffee-details');
const scroller = dialog.querySelector('.detail-scroll');
const content = dialog.querySelector('.detail-content');
const nav = dialog.querySelector('nav');
const [previous, next] = nav.querySelectorAll('button');
const position = nav.querySelector('span');
let menu = [], selected = 0;

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = displayText(text);
  if (className) node.className = className;
  return node;
}

function heading(index, detailed=false) {
  const {coffee, taste} = menu[index];
  const box = element('div',null,'coffee-heading-guest');
  const label = detailed ? dialog.querySelector('.taste-caption') : element('div',null,'taste-caption');
  const number = element('span',String(index+1).padStart(2,'0'));
  number.setAttribute('aria-hidden','true');
  label.replaceChildren(number,element('span',taste.caption));
  if (!detailed) box.append(label);
  const title = element('h2');
  if (detailed) {
    title.id = 'coffee-name';
    title.textContent = displayText(coffee.name);
  } else {
    const trigger = element('button',coffee.name,'expand-coffee');
    trigger.setAttribute('aria-haspopup','dialog');
    trigger.setAttribute('aria-label','Powiększ kartę kawy '+displayText(coffee.name));
    trigger.onclick = ()=>openDetails(index,trigger);
    title.append(trigger);
  }
  box.append(title);
  const summary = detailed ? coffee.roaster : taste.intro;
  if (summary) box.append(element('p',summary));
  box.append(artwork(taste.art));
  return box;
}

function card(_,index) {
  const {coffee,taste} = menu[index];
  const item = element('article',null,'coffee-accent-'+coffee.accent);
  const footer = element('div',null,'coffee-foot');
  const arrow = element('span',null,'expand-icon');
  arrow.setAttribute('aria-hidden','true');
  arrow.innerHTML = '<svg viewBox="0 0 24 24"><path d="M5 19 19 5M6 5h13v13"/></svg>';
  footer.append(element('span',taste.footer || 'O kawie'),arrow);
  item.append(heading(index),footer);
  return item;
}

function showCoffee(index, direction=0) {
  selected = index;
  const {coffee,taste} = menu[index];
  const body = element('div',null,'coffee-story');
  if (taste.notes.length) {
    const profileList = element('ul');
    profileList.setAttribute('aria-label','Nuty smakowe');
    for (const note of taste.notes) profileList.append(element('li',note));
    body.append(profileList);
  }
  if (coffee.description) body.append(element('p',coffee.description));
  const details = element('dl');
  for (const [label,value] of [['Pochodzenie',taste.origin],['Odmiana',coffee.variety],['Obróbka',coffee.process],['Palenie',coffee.roast]]) {
    if (!value) continue;
    const row = element('div');
    row.append(element('dt',label),element('dd',value));
    details.append(row);
  }
  if (details.children.length) body.append(details);
  dialog.className = 'coffee-details coffee-accent-'+coffee.accent;
  content.replaceChildren(heading(index,true));
  if (body.children.length) content.append(body);
  nav.hidden = menu.length < 2;
  position.textContent = (index+1)+' z '+menu.length;
  position.setAttribute('aria-label',displayText(coffee.name)+', '+position.textContent);
  scroller.scrollTop = 0;
  if (direction) reveal(content,direction);
}

function openDetails(index, trigger) {
  const source = trigger.closest('article').getBoundingClientRect();
  showCoffee(index);
  dialog.showModal();
  const box = dialog.getBoundingClientRect();
  dialog.style.transformOrigin = (source.left+source.width/2-box.left)+'px '+(source.top+source.height/2-box.top)+'px';
}

function move(direction) {
  if (menu.length>1) showCoffee((selected+direction+menu.length)%menu.length,direction);
}

previous.onclick = ()=>move(-1);
next.onclick = ()=>move(1);
dialog.querySelector('.dismiss').onclick = ()=>dialog.close();
dialog.addEventListener('keydown',event=>{
  if (event.key==='ArrowRight') move(1);
  if (event.key==='ArrowLeft') move(-1);
});
dialog.addEventListener('click',event=>{
  if (event.target!==dialog) return;
  const box = dialog.getBoundingClientRect();
  if (event.clientX<box.left || event.clientX>box.right || event.clientY<box.top || event.clientY>box.bottom) dialog.close();
});

function display(coffees) {
  const openCoffee = dialog.open && menu[selected].coffee;
  const focused = document.activeElement.closest('.guest-coffees article');
  const focusName = focused && menu[Array.from(list.children).indexOf(focused)].coffee.name;
  coffees.sort((a,b)=>a.name.localeCompare(b.name,'pl'));
  menu = coffees.map(coffee=>({coffee,taste:profile(coffee)}));
  list.replaceChildren(...menu.map(card));
  if (openCoffee) {
    const index = coffees.findIndex(coffee=>coffee.name===openCoffee.name);
    if (index<0) {
      dialog.close();
      content.replaceChildren();
    }
    else {
      const top = scroller.scrollTop;
      showCoffee(index);
      scroller.scrollTop = top;
    }
  } else if (focusName) {
    const index = coffees.findIndex(coffee=>coffee.name===focusName);
    list.children[index]?.querySelector('button').focus({preventScroll:true});
  }
  status.hidden = true;
}

let last,controller,timer;
function message(text) {
  dialog.close();
  menu=[];
  content.replaceChildren();
  list.replaceChildren();
  last=null;
  status.hidden=false;
  status.textContent=text;
}

async function refresh() {
  clearTimeout(timer);
  controller?.abort();
  const token=location.hash.slice(1);
  if (!/^[\w-]{32}$/.test(token)) return message('Ten link do menu jest nieaktywny.');
  if (document.hidden) return;
  const request=new AbortController();
  controller=request;
  const {signal}=request;
  const timeout=setTimeout(()=>request.abort(),10000);
  try {
    const response=await fetch('/api/menu',{headers:{'X-Bloom-Menu':token},credentials:'omit',cache:'no-store',signal});
    if (controller!==request) return;
    if (response.status===404) return message('Ten link do menu jest nieaktywny.');
    if (!response.ok) throw Error();
    const coffees=await response.json();
    if (signal.aborted) return;
    if (!coffees.length) message('Dziś nie ma dostępnych kaw.');
    else {
      const current=JSON.stringify(coffees);
      if (current!==last) {
        display(coffees);
        last=current;
      }
    }
  } catch {
    if (controller!==request || document.hidden) return;
    message('Nie udało się pobrać menu. Sprawdź połączenie z internetem.');
  } finally {clearTimeout(timeout);}
  timer=setTimeout(refresh,30000);
}
window.addEventListener('hashchange',()=>{message('Wczytuję menu…');refresh();});
window.addEventListener('online',refresh);
document.addEventListener('visibilitychange',refresh);
window.addEventListener('pageshow',event=>{if (event.persisted) refresh();});
refresh();
