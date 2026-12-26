import {icon,morePanel,devicePanel,syncPanel,syncName,syncState} from './navigation.js';
import {artwork,illustrationFor} from './menu/art.js';
import {illustrationPicker} from './art-picker.js';
import {coffeeFields,suggestions} from './coffee-fields.js';
import {portionEditor} from './portion.js';
import {displayText,displayFields,stepCount} from './display.js';
import {openBrew} from './brew.js';
import {dialInput,updateDial} from './dial.js';
import {glide,removeRow,reveal} from './motion.js';
import {matchesCoffee,viewContent,mountWizard,latestWriter,coffeeLayout,settledStatus} from './ui.js';
import {sortCoffees,createVisitTracker} from './activity.js';
import {ACTIONS,timelineForRecipe,seconds} from './timeline.js';
import {grinderKey, parseGrind, clickSetting, grinderStatus, grinderScale, configureGrinders} from './grinder.js';
import {workspace,sameVersion,watchDraft,duplicateRecipe} from './workspace.js';
import * as Store from './store.js';
import {recipe as validateRecipe, coffee as validateCoffee, parseImport, mergeImport, id, ACCENTS, resolveAccent, COFFEE_FIELDS, coffeeInfo, coffeeKey, removeCoffee, BREWERS, brewerType, aeropressData} from './core.js';
const app = document.querySelector('#app');
const page = document.querySelector('.page-scroll');
const nav = document.querySelector('.bottom-nav');
let collectionScroll = 0;
const dialog = document.querySelector('#editor');
const modalEditor = document.querySelector('#editor-body');
const flow = document.querySelector('#flow-view');
let editor = modalEditor;
let flowOpen = false;
let coffees = [], loading = true, loadError = '', search = '', toastTimeout, installPrompt, registration;
let installedThisSession = false;
let persistentStorage = false;
const visit = createVisitTracker({record:coffeeId => Store.recordBrew(coffeeId).catch(() => {})});
function trackVisit() {visit(Store.access === 'ready' && !flowOpen ? selection().coffee?.id || null : null,document.visibilityState === 'visible');}
function haptic() {try {if (!matchMedia('(prefers-reduced-motion: reduce)').matches) navigator.vibrate?.(8);} catch {}}
let appConfig = {grinders:[],brewers:BREWERS};
function isInstalled() {
  return installedThisSession || navigator.standalone === true || ['standalone','fullscreen','minimal-ui'].some(mode => matchMedia(`(display-mode: ${mode})`).matches);
}
function refreshInstallActions() {
  if (isInstalled()) installPrompt = null;
  refreshSettings();
}

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const shown = value => esc(displayText(value));
const fmt = n => new Intl.NumberFormat('pl-PL',{maximumFractionDigits:1}).format(n);
const lines = s => s.split('\n').map(s => s.trim()).filter(Boolean);
const button = (label, action, cls = 'subtle') => `<button type="button" class="button ${cls}" data-action="${action}">${label}</button>`;
const coffeePlural = n => n === 1 ? 'kawa' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'kawy' : 'kaw';
const plural = n => n === 1 ? 'przepis' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'przepisy' : 'przepisów';
function toast(message) {
  const element = dialog.open ? dialog.querySelector('.dialog-status') : document.querySelector('#toast');
  document.querySelectorAll('#toast.visible,.dialog-status.visible').forEach(node => {
    node.classList.remove('visible');
    node.textContent='';
  });
  element.textContent = message;
  element.classList.add('visible');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {element.classList.remove('visible');element.textContent='';},4000);
}
const local = () => workspace(Store.auth.username);
function selection() {
  const match = location.hash.match(/^#coffee\/(\d+)(?:\/(\d+)(?:\/brew)?)?$/);
  const coffee = match && coffees.find(c => c.id === Number(match[1]));
  if (!coffee) return {coffee};
  // Keep the open tab on the variant the user sees, even if a different tab
  // has since remembered another choice for this coffee.
  const selected = match[2] || app.querySelector(`[data-coffee="${coffee.id}"] .volume.selected`)?.dataset.recipe;
  return {coffee,recipe:local().selection(coffee,Number(selected))};
}
// Do not flash a pending label between a local write and a fast server acknowledgement.
const headerStatus = settledStatus(combined => {
  const status = document.querySelector('#connection');
  status.textContent = syncName(combined);
  status.dataset.status = combined;
  status.setAttribute('aria-label',`Synchronizacja: ${syncName(combined)}. Pokaż szczegóły`);
  refreshSettings();
});
function connection() {
  headerStatus(syncState(Store.status,Store.grinderSyncStatus));
  if (dialog.open && modalEditor.querySelector('.sync-view')) refreshSettings();
}
function setText(node,value) {
  value = displayText(value);
  if (node.textContent !== value) node.textContent = value;
}
const fragments = new WeakMap();
function setMarkup(node,html) {
  if (fragments.get(node) === html) return;
  node.innerHTML = html;
  fragments.set(node,html);
}
let currentLayout, assistant, sample;
async function loadSample() {
  if (!sample) {
    const response = await fetch('/sample.json');
    if (!response.ok) throw Error('Nie można otworzyć przykładu.');
    sample = validateCoffee(await response.json());
  }
  return sample;
}
async function sampleAction(trigger, keep) {
  trigger.disabled = true;
  try {
    const example = await loadSample();
    if (!trigger.isConnected || Store.access !== 'ready') return;
    if (keep) {
      const coffeeId = id();
      await Store.edit(all => {
        if (all.some(c => coffeeKey(c.name) === coffeeKey(example.name))) throw Error('Ta kawa jest już w kolekcji.');
        all.push({...example, id:coffeeId, recipes:example.recipes.map(recipe => ({...recipe,id:id()}))});
      },'Dodano przykładową kawę');
      location.hash = 'coffee/' + coffeeId;
    } else {
      if (dialog.open) closeEditor();
      history.pushState({fromRecipe:true},'', '#sample/brew');
      trackVisit();
      syncAssistant();
    }
  } catch (error) {
    toast(error instanceof TypeError ? 'Połącz się z siecią, by pobrać przykład.' : error.message);
  } finally { trigger.disabled = false; }
}
function syncAssistant(coffee,recipe) {
  const demo = Store.access === 'ready' && sample && location.hash === '#sample/brew';
  if (demo) {
    coffee = sample;
    recipe = sample.recipes[0];
  }
  const route=demo ? '#sample' : recipe && `#coffee/${coffee.id}/${recipe.id}`;
  if (assistant && (route!==assistant.route || location.hash!==route+'/brew')) {
    assistant.close();
    assistant=null;
  }
  if (!assistant && route && location.hash===route+'/brew') {
    // Capture the active recipe once. Background synchronisation cannot restart a brew.
    const close=openBrew(coffee,recipe,appConfig.brewers[brewerType(recipe)],()=>{
      if (history.state?.fromRecipe) history.back();
      else location.replace(demo ? '#' : route);
    });
    assistant={route,close};
  }
}
function coffeeTone(coffee) { return `coffee-accent-${resolveAccent(coffee.accent)}`; }
function render() {
  trackVisit();
  connection();
  page.querySelector('header').hidden = Store.access === 'login';
  document.querySelector('#header-grinders').hidden = loading || !!loadError || Store.access !== 'ready';
  nav.hidden = loading || !!loadError || Store.access !== 'ready';
  document.querySelector('#connection').hidden = Store.access !== 'ready';
  if (loading) return;
  if (Store.access === 'login') {syncAssistant();dismissEditors();renderLogin();return;}
  if (loadError) { app.innerHTML = `<div class="empty"><h2>Otwórz przepiśnik online</h2><p>${esc(loadError)}</p>${button('Spróbuj ponownie','retry','')}</div>`; return; }
  const {coffee,recipe} = selection();
  syncAssistant(coffee,recipe);
  const home = nav.querySelector('.nav-home');
  if (coffee) home.removeAttribute('aria-current');
  else home.setAttribute('aria-current','page');
  const title = coffee ? `${displayText(coffee.name)} · Bloom` : 'Bloom';
  if (document.title !== title) document.title = title;
  if (!coffee) return renderHome();
  let current = app.querySelector(`[data-coffee="${coffee.id}"]`);
  if (!current) {
    app.innerHTML = `<div data-coffee="${coffee.id}"><a href="#" class="back">${icon('chevron-left')}Twoje kawy</a>
      <section class="coffee-heading"><h1></h1><span class="stock-badge">Brak kawy</span><p class="coffee-description"></p><button class="heading-edit" data-action="edit-coffee" aria-label="Edytuj kawę">${icon('edit')}</button></section>
      <details class="panel coffee-info"><summary>O kawie</summary><div></div></details>
      <section class="volume-area" aria-label="Wybierz wariant przepisu"><div class="volume-options"></div></section>
      <div class="empty"><p>Brak przepisów</p>${button(icon('plus')+'Dodaj przepis','add-recipe','')}</div>
      ${recipeShell()}
      <div class="detail-actions">${button(icon('plus')+'Nowy wariant','add-recipe')}${button(icon('copy')+'Duplikuj przepis','copy-recipe')}${button(icon('upload')+'Import do tej kawy','import')}${button('','toggle-stock')}</div></div>`;
    current = app.firstElementChild;
    currentLayout = null;
  }
  const layout = coffeeLayout(coffee);
  if (layout !== currentLayout) {
    currentLayout = layout;
    current.className = `detail-content ${coffeeTone(coffee)}`;
    setText(current.querySelector('h1'),coffee.name);
    const description = current.querySelector('.coffee-description');
    setText(description,[coffee.roaster,coffee.country].filter(Boolean).join(' · '));
    description.hidden = !description.textContent;
    const info = current.querySelector('.coffee-info');
    const facts = coffeeFacts(coffee);
    info.hidden = !facts;
    setMarkup(info.querySelector('div'),facts);
    current.querySelector('.volume-area').hidden = !recipe;
    current.querySelector('[data-recipe-view]').hidden = !recipe;
    current.querySelector('.empty').hidden = !!recipe;
    current.querySelector('.detail-actions [data-action="add-recipe"]').hidden = !recipe;
    current.querySelector('[data-action="copy-recipe"]').hidden = !recipe;
    const strip = current.querySelector('.volume-options');
    const focused = strip.contains(document.activeElement);
    setMarkup(strip,`${coffee.recipes.map(r => `<button class="volume" data-recipe="${r.id}" aria-label="${shown(variantLabel(r))}" aria-pressed="false">${methodIcon(r)}<span><strong>${shown(r.title || `${fmt(r.volume)} ml`)}</strong><small>${shown([r.title ? `${fmt(r.volume)} ml` : '',variantTechnique(r)].filter(Boolean).join(' · '))}</small></span></button>`).join('')}<button class="volume add" data-action="add-recipe" aria-label="Dodaj wariant">${icon('plus')}</button>`);
    if (focused && recipe) strip.querySelector(`[data-recipe="${recipe.id}"]`).focus({preventScroll:true});
  }
  current.querySelector('.stock-badge').hidden = !coffee.out_of_stock;
  setText(current.querySelector('[data-action="toggle-stock"]'),coffee.out_of_stock ? '✓ Mam znowu' : 'Oznacz brak');
  if (recipe) updateRecipe(current,recipe);
}
function renderHome() {
  if (!coffees.length) {
    search = '';
    if (app.querySelector('.welcome')) return;
    app.innerHTML = `<section class="welcome coffee-accent-honey">
      <div class="welcome-preview">
        <div><p>Przykładowe parzenie</p><h2>Parallel 12</h2><span>V60 · 500 ml · 4:6</span></div>
        ${artwork('flowers').outerHTML}
        ${button(icon('play')+'Wypróbuj parzenie','try-sample','')}
      </div>
      <div class="welcome-start">
        <h1>Twoja pierwsza kawa</h1>
        <p>Dodaj swoje ziarna i przepis albo poznaj Bloom na przykładzie.</p>
        ${button(icon('plus')+'Dodaj swoją kawę','add-coffee','')}
        <div>${button(icon('upload')+'Importuj','import')}${button(icon('copy')+'Zachowaj przykład','save-sample')}</div>
      </div>
    </section>`;
    return;
  }
  if (app.querySelector('.home-layout')) { renderCards();return; }
  app.innerHTML = `<div class="home-layout"><section class="coffee-collection">
    <div class="collection-top">
      <h1>Twoje kawy <span class="count"></span></h1>
      <label class="search">${icon('search')}<span class="sr-only">Szukaj kawy</span><input id="search" type="search" value="${esc(search)}" placeholder="Szukaj" autocomplete="off"></label>
    </div><div id="coffee-grid"></div></section></div>`;
  renderCards();
  const field = app.querySelector('#search');
  field.addEventListener('input', () => {search = field.value;renderCards();});
}
function renderCards() {
  app.querySelector('.search').hidden = coffees.length < 2 && !search;
  const filtered = sortCoffees(coffees,Store.brewActivity.events).filter(c => matchesCoffee(c,search));
  setText(app.querySelector('.count'),String(filtered.length).padStart(2,'0'));
  const container = document.querySelector('#coffee-grid');
  if (!filtered.length) {
    setMarkup(container,`<div class="empty"><p>Nie znaleziono kawy.</p>${button('Wyczyść wyszukiwanie','clear-search')}</div>`);
    return;
  }
  let grid = container.querySelector('.grid');
  if (!grid) {
    grid = document.createElement('div');
    grid.className = 'grid';
    container.replaceChildren(grid);
    fragments.delete(container);
  }
  // Sorting and narrowing a search should keep existing images and focused links alive.
  const cards = new Map([...grid.children].map(card => [card.hash,card]));
  const visible = new Set(filtered.map(c => `#coffee/${c.id}`));
  for (const [hash,card] of cards) if (!visible.has(hash)) card.remove();
  for (const [index,c] of filtered.entries()) {
    const hash = `#coffee/${c.id}`;
    const card = cards.get(hash) || document.createElement('a');
    if (!card.hash) card.href = hash;
    const cls = `coffee-card ${coffeeTone(c)} ${c.out_of_stock ? 'out-of-stock' : ''}`;
    if (card.className !== cls) card.className = cls;
    setMarkup(card,`<h2>${shown(c.name)}</h2><p class="card-description">${shown([c.roaster,c.country].filter(Boolean).join(' · ') || c.description || '')}</p><div class="card-art">${artwork(illustrationFor(c)).outerHTML}</div><div class="card-bottom"><span class="card-status">${c.out_of_stock ? `${icon('stock-empty')}Brak kawy` : `${c.recipes.length} ${plural(c.recipes.length)}`}</span><span class="arrow" aria-hidden="true">↗</span></div>`);
    if (grid.children[index] !== card) grid.insertBefore(card,grid.children[index] || null);
  }
}
function methodIcon(recipe) {return icon('brew-'+brewerType(recipe));}
function variantTechnique(recipe) {
  const label=appConfig.brewers[brewerType(recipe)] || BREWERS[brewerType(recipe)];
  return recipe.method?.trim().toLowerCase() === label.toLowerCase() ? '' : recipe.method || '';
}
function recipeMethodLabel(recipe) {
  const type = brewerType(recipe), label = appConfig.brewers[type] || BREWERS[type];
  if (type === 'pour_over') return recipe.method || label;
  return recipe.method && recipe.method.toLowerCase() !== label.toLowerCase() ? `${label} · ${recipe.method}` : label;
}
function variantLabel(recipe) {
  return [recipe.title,`${fmt(recipe.volume)} ml`,recipeMethodLabel(recipe)].filter(Boolean).join(' · ');
}
function brewingTable(recipe,type,aero) {
  const actions = timelineForRecipe(recipe);
  return `${aero ? `<p class="brew-position">${aero.position === 'inverted' ? 'Odwrócony AeroPress' : 'Klasyczny AeroPress'}</p>` : ''}${actions.length ? `<table class="brew-table" aria-label="Etapy parzenia"><thead><tr><th scope="col">CZAS</th><th scope="col">DZIAŁANIE</th><th scope="col">DOLEJ</th></tr></thead><tbody>${actions.map(step => `<tr><td class="${[step.start,step.end].some(t => t?.split(':').length === 3) ? 'long-time' : ''}">${shown(step.start)}${step.end ? `<span class="brew-time-end"> do ${shown(step.end)}</span>` : ''}</td><td>${shown(type === 'french_press' && step.action === 'press' ? 'Opuść tłok' : ACTIONS[step.action])}${step.detail ? `<p class="brew-detail">${shown(step.detail)}</p>` : ''}</td><td>${step.amount ? `${fmt(step.amount)} g` : ''}</td></tr>`).join('')}</tbody></table>` : button(icon('plus')+'Dodaj działania','edit-brewing','subtle small')}`;
}
function recipeShell() {
  return `<section data-recipe-view>
    <div class="recipe-top"><h2></h2><button class="edit-recipe" data-action="edit-recipe">Edytuj przepis ${icon('edit')}</button></div>
    <section class="grinder grinder-memory" aria-label="Ustawienie młynka">
      <div class="grinder-info"><button type="button" class="grinder-summary" data-action="grinder">
        <span class="grinder-symbol">${icon('grinder')}</span>
        <span class="grinder-copy"><span class="grinder-title"><strong></strong><span class="grinder-result"></span></span><span class="grinder-comparison"></span><span class="grinder-sync-note" hidden></span></span>
        <span class="grinder-chevron" aria-hidden="true">${icon('chevron-right')}</span>
      </button>
      <button type="button" class="button subtle small inline-grinder-match" data-action="grinder-match" hidden></button></div>
      <div class="grinder-inline"></div>
    </section>
    <div class="stats"></div>
    <div class="equipment"></div>
    <div class="recipe-columns"></div>
  </section>`;
}
function updateRecipe(root,r) {
  const previous = root.querySelector('.volume.selected');
  const next = root.querySelector(`[data-recipe="${r.id}"]`);
  if (previous !== next) {
    previous?.classList.remove('selected');
    previous?.setAttribute('aria-pressed','false');
    next.classList.add('selected');
    next.setAttribute('aria-pressed','true');
    local().remember(Number(root.dataset.coffee),r.id);
    const strip = next.parentElement;
    const rect = next.getBoundingClientRect(), bounds = strip.getBoundingClientRect();
    if (rect.left < bounds.left || rect.right > bounds.right) {
      strip.scrollLeft += rect.left - bounds.left - (bounds.width - rect.width) / 2;
    }
    glide(previous,next);
  }
  const view = root.querySelector('[data-recipe-view]');
  updateGrinder(view,r);
  const content = JSON.stringify(r);
  if (fragments.get(view) === content) return;
  fragments.set(view,content);
  let total = 0;
  const type = brewerType(r), aero = type === 'aeropress' && r.aeropress ? aeropressData(r.aeropress) : null;
  view.setAttribute('aria-label',`Przepis na ${fmt(r.volume)} ml`);
  setMarkup(view.querySelector('.recipe-top h2'),`${shown(r.title || 'Przepis')}<span class="tag">${methodIcon(r)}${shown(recipeMethodLabel(r))}</span>`);
  setMarkup(view.querySelector('.stats'),`<div class="stat"><span>Kawa</span><strong>${fmt(r.dose)}<small> g</small></strong></div><div class="stat"><span>Woda</span><strong>${fmt(r.volume)}<small> g</small></strong></div><div class="stat"><span>Temp.</span><strong>${fmt(r.temperature)}<small> °C</small></strong></div><div class="stat"><span>Proporcja</span><strong>1:${fmt(r.volume/r.dose)}</strong></div>`);
  setMarkup(view.querySelector('.equipment'),`${[[type === 'pour_over' ? 'Dripper' : 'Sprzęt',r.dripper],['Czas',r.duration],['Napar',r.yield]].filter(([,v]) => v).map(([k,v]) => `<span>${k}: <b>${shown(v)}</b></span>`).join('')}`);
  const columns = view.querySelector('.recipe-columns');
  columns.classList.toggle('single',!r.steps.length && !r.notes);
  const expanded = [...columns.querySelectorAll('details[open]')].map(panel => panel.dataset.panel);
  setMarkup(columns,`<section class="panel"><div class="brew-panel-head"><h2>${type === 'pour_over' && r.timeline === undefined ? 'Zalania' : 'Parzenie'}</h2><button type="button" class="brew-launch" data-action="brew">${icon('play')}Asystent parzenia</button></div>${type !== 'pour_over' || r.timeline !== undefined ? brewingTable(r,type,aero) : r.pours.length ? `<table><thead><tr><th scope="col">CZAS</th><th scope="col">DOLEJ</th><th scope="col">SUMA</th></tr></thead><tbody>${r.pours.map(p => {total += p.amount; return `<tr><td>${shown(p.time)}</td><td>${fmt(p.amount)} g</td><td>${fmt(total)} g</td></tr>`;}).join('')}${r.duration ? `<tr class="finish"><td>${shown(r.duration)}</td><td colspan="2">Koniec parzenia</td></tr>` : ''}</tbody></table>` : button(icon('plus')+'Dodaj zalania','edit-brewing','subtle small')}</section><div class="instructions">${r.steps.length ? `<details class="panel" data-panel="steps"><summary>Przygotowanie <small>${stepCount(r.steps.length)}</small></summary><ol class="steps">${r.steps.map(s => `<li>${shown(s)}</li>`).join('')}</ol></details>` : ''}${r.notes ? `<details class="panel" data-panel="notes"><summary>Uwagi</summary><div class="notes">${shown(r.notes)}</div></details>` : ''}</div>`);
  for (const panel of columns.querySelectorAll('details')) {
    if (expanded.includes(panel.dataset.panel)) panel.open = true;
  }
}
function grinderSyncLabel() {
  return {loading:'Odczytuję pamięć…',saved:'Pamięć młynka zsynchronizowana.',syncing:'Synchronizuję ustawienie…',pending:'Ustawienie młynka czeka na synchronizację.',offline:'Ostatnie zapamiętane ustawienie · offline.',conflict:'Dwa urządzenia zapisały różne ustawienia.',auth:'Zaloguj się ponownie, aby wysłać ustawienie.',rejected:'Nie udało się zsynchronizować ustawienia. Spróbuj ponownie.'}[Store.grinderSyncStatus] || '';
}

// Keep free-form and legacy settings editable without silently clamping them.
function scaleLabel(scale,value) {return scale.type === 'clicks' ? String(value) : scale.format(value);}
function dialScale(name,setting) {
  const scale = grinderScale(name,setting);
  if (!scale || (setting && (scale.value == null || scale.value < scale.min || scale.value > scale.max))) return null;
  return scale;
}
function updateGrinderNote(note) {
  const message = {conflict:'Sprawdź zapis z drugiego urządzenia',auth:'Zaloguj się ponownie',rejected:'Sprawdź synchronizację'}[Store.grinderSyncStatus];
  note.hidden = !message;
  setText(note,message || '');
}
function updateGrinder(view,recipe) {
  const status = grinderStatus(recipe.grind,Store.grinderMemory?.grinders);
  const conflict = Store.grinderSyncStatus === 'conflict';
  const kind = conflict ? 'warning' : status.kind;
  const label = conflict ? 'Porównaj' : kind === 'ok' ? 'Zgodne' : kind === 'warning' ? 'Przestaw' : 'Sprawdź';
  const numeric = status.target && dialScale(status.target.name,status.current?.setting || status.target.setting);
  const targetClicks = status.target && dialScale(status.target.name,status.target.setting);
  const sameScale = numeric && numeric.value !== null && targetClicks && numeric.type === targetClicks.type && numeric.suffix === targetClicks.suffix;
  const comparison = status.current && sameScale ? `Teraz ${scaleLabel(numeric,numeric.value)} · przepis ${scaleLabel(targetClicks,targetClicks.value)}` :
    status.target ? `${status.current ? 'Teraz '+status.current.setting : 'Nie zapamiętano'} · przepis ${status.target.setting}` : recipe.grind ? 'Dodaj model i ustawienie w edycji przepisu' : 'Dodaj ustawienie w przepisie';
  const card = view.querySelector('.grinder-memory');
  const cls = `grinder grinder-memory grinder-${kind}`;
  if (card.className !== cls) card.className = cls;
  const summary = card.querySelector('.grinder-summary');
  const inline = card.querySelector('.grinder-inline');
  const match = card.querySelector('.inline-grinder-match');
  // A recipe without a model needs an assignment, not an arbitrary device adjustment.
  const unassigned = !status.target && !conflict;
  summary.dataset.action = unassigned ? 'edit-equipment' : 'grinder';
  inline.hidden = unassigned;
  summary.querySelector('.grinder-result').hidden = unassigned;
  summary.querySelector('.grinder-comparison').hidden = unassigned && !recipe.grind;
  if (unassigned) {
    match.hidden = true;
    setMarkup(inline,'');
    setText(summary.querySelector('strong'),recipe.grind || 'Dodaj ustawienie młynka');
    setText(summary.querySelector('.grinder-comparison'),'Wybierz model w przepisie');
    summary.querySelector('.grinder-sync-note').hidden = true;
    summary.removeAttribute('aria-label');
    return;
  }
  const name = status.current?.label || status.target?.name || recipe.grind || 'Młynek';
  const accessible = displayText(`${name}. ${comparison}. ${label}. Zmień ustawienie`);
  if (summary.getAttribute('aria-label') !== accessible) summary.setAttribute('aria-label',accessible);
  setText(summary.querySelector('strong'),name);
  const result = summary.querySelector('.grinder-result');
  if (kind !== 'ok') result.classList.remove('just-aligned');
  else if (result.textContent && !result.querySelector('svg')) result.classList.add('just-aligned');
  const mark = kind === 'ok'
    ? '<svg aria-hidden="true" viewBox="0 0 18 18"><circle cx="9" cy="9" r="7" pathLength="1"/><path d="m5.7 9 2.2 2.2 4.4-4.5" pathLength="1"/></svg>'
    : kind === 'warning' ? '!' : '○';
  setMarkup(result,`${mark} ${label}`);
  setMarkup(summary.querySelector('.grinder-comparison'),status.current && sameScale
    ? `<span class="grinder-mobile-current">Teraz ${esc(scaleLabel(numeric,numeric.value))} · </span>Przepis: ${esc(scaleLabel(targetClicks,targetClicks.value))}`
    : shown(comparison));
  updateGrinderNote(summary.querySelector('.grinder-sync-note'));

  match.hidden = !numeric || conflict || kind === 'ok' || !targetClicks;
  if (!match.hidden) setText(match,`Ustaw ${scaleLabel(targetClicks,targetClicks.value)}`);
  if (!numeric || conflict) {
    setMarkup(inline,button(conflict ? 'Porównaj ustawienia' : 'Zapisz ustawienie','grinder','subtle small'));
    return;
  }
  setMarkup(inline,dialInput('inline-grinder-value'));
  updateDial(inline.querySelector('input'),numeric,status.current ? numeric.value : null,targetClicks?.value);
}

async function setInlineGrinder(match=false) {
  const {recipe} = selection();
  if (!recipe) return;
  const status = grinderStatus(recipe.grind,Store.grinderMemory?.grinders);
  if (!status.target || Store.grinderMemory?.conflict) return grinderEditor();
  const input = document.getElementById('inline-grinder-value');
  const scale = dialScale(status.target.name,status.current?.setting || status.target.setting);
  if (!scale || !input || (!match && !input.reportValidity())) return;
  const setting = match ? status.target.setting : scale.format(Number(input.value));
  if (match) input.focus({preventScroll:true});
  try {
    await Store.saveGrinder(status.target.name,setting);
  } catch (error) {toast(error.message);}
  const view = app.querySelector('[data-recipe-view]');
  if (view && selection().recipe?.id === recipe.id) updateGrinder(view,selection().recipe);
}

function knownGrinders() {
  const map = new Map();
  for (const item of [...(Store.grinderMemory?.grinders || []),...coffees.flatMap(c => c.recipes.map(r => parseGrind(r.grind)).filter(Boolean))]) {
    if (!map.has(grinderKey(item.name))) map.set(grinderKey(item.name),item);
  }
  return [...map.values()];
}
function savedGrinder(name) {
  return Store.grinderMemory?.grinders.find(g => grinderKey(g.name) === grinderKey(name));
}
function grindersEditor() {
  openEditor(`<h2>Młynki</h2><div class="equipment-list"></div>${button(icon('plus')+'Dodaj młynek','add-grinder','')}`,moreParent('grinders'));
  refreshGrinderDialog();
  editor.querySelector('.equipment-list').onclick = event => {
    const row = event.target.closest('[data-grinder-edit]');
    if (row) grinderEditor(row.dataset.grinderEdit);
  };
}
function refreshGrinderDialog() {
  if (!dialog.open) return;
  const list = modalEditor.querySelector('.equipment-list');
  if (list) {
    const active = document.activeElement?.dataset.grinderEdit;
    const items = Store.grinderMemory?.grinders || [];
    setMarkup(list,items.map(item => {
      const details = [item.label && item.name,item.setting].filter(Boolean).join(' · ');
      return `<button type="button" class="version-row" data-grinder-edit="${esc(item.name)}"><span><strong>${shown(item.label || item.name)}</strong><small>${shown(details)}</small></span>${icon('chevron-right')}</button>`;
    }).join('') || '<p class="intro">Dodaj młynek, żeby porównywać jego ustawienie z przepisem.</p>');
    if (active) list.querySelector(`[data-grinder-edit="${CSS.escape(active)}"]`)?.focus({preventScroll:true});
    return;
  }
  const label = editor.querySelector('[data-grinder-sync]');
  if (!label) return;
  label.hidden = !['auth','conflict','rejected'].includes(Store.grinderSyncStatus);
  setText(label,label.hidden ? '' : grinderSyncLabel());
  const conflict = editor.querySelector('[data-grinder-conflict]');
  conflict.hidden = !Store.grinderMemory?.conflict;
  if (!conflict.hidden) {
    const remote = Store.grinderMemory.conflict.grinders || [];
    conflict.querySelector('[data-remote-grinders]').textContent = remote.map(item => displayText(`${item.name}: ${item.setting}`)).join(' · ') || 'Brak ustawień na serwerze.';
    conflict.querySelector('[data-local-grinders]').textContent = (Store.grinderMemory.grinders || []).map(item => displayText(`${item.name}: ${item.setting}`)).join(' · ');
  }
  const manage = editor.querySelector('[data-manage-grinder]');
  if (manage) {
    const item = savedGrinder(manage.dataset.manageGrinder);
    const targetButton = editor.querySelector('#use-recipe-setting');
    if (targetButton) targetButton.hidden = grinderStatus(selection().recipe?.grind,Store.grinderMemory?.grinders).kind === 'ok';
    manage.hidden = !item || !conflict.hidden;
    if (item) setText(dialog.querySelector('#dialog-title'),item.label || item.name);
  }
  const done=editor.querySelector('#grinder-save');if(done)done.disabled = !conflict.hidden;
}
function manageGrinder(name,remove) {
  const item = savedGrinder(name);
  if (!item) return grindersEditor();
  const title = item.label || item.name;
  const parent = {label:title,show:()=>grinderEditor(name)};
  openEditor(`<h2>${remove ? 'Usunąć młynek?' : 'Zmień nazwę'}</h2>
    <form id="manage-grinder">
      ${remove ? `<p class="intro">Usuniesz z pamięci ${shown(title)} i jego ustawienie. Przepisy pozostaną bez zmian.</p>`
        : `${field('Nazwa młynka','label',item.label || item.name,'maxlength="120" autocomplete="off"')}
          <p class="help">Model i skala · ${shown(item.name)}</p>`}
      <p class="error" role="alert"></p>
      <div class="form-actions">${button('Anuluj','cancel')}<button type="submit" class="button ${remove ? 'danger' : ''}">${remove ? 'Usuń z pamięci' : 'Zapisz'}</button></div>
    </form>`,parent);
  const form = editor.querySelector('#manage-grinder');
  form.onsubmit = async event => {
    event.preventDefault();
    await save(form,async()=>{
      await Store.editGrinder(name,remove ? {remove:true} : {label:form.elements.label.value});
      if (!dialog.open || !form.isConnected) return;
      grindersEditor();
      toast(remove ? 'Usunięto młynek z pamięci.' : 'Zmieniono nazwę młynka.');
    });
  };
}
function grinderEditor(selectedName,adding=false) {
  const target = parseGrind(selection().recipe?.grind);
  const known = knownGrinders().map(item => item.name);
  const name = adding ? '' : selectedName || target?.name || known[0] || '';
  if (!name) adding = true;
  const parent = dialog.open && editor.querySelector('.sync-view')
    ? {label:'Synchronizacja',show:syncEditor,focus:'[data-action="grinder"]'}
    : {label:'Młynki',show:grindersEditor,focus:adding ? '[data-action="add-grinder"]' : `[data-grinder-edit="${CSS.escape(name)}"]`};
  const presets = new Map([...appConfig.grinders.map(g=>g.name),...known].map(n=>[grinderKey(n),n]));
  openEditor(`<h2>${adding ? 'Dodaj młynek' : shown(savedGrinder(name)?.label || name)}</h2>
    ${adding ? `<div class="grinder-presets">${[...presets.values()].filter(n => !savedGrinder(n)).map(n => `<button type="button" class="button subtle small" data-grinder-preset="${esc(n)}">${shown(n)}</button>`).join('')}</div>` : ''}
    <form id="grinder-form">
      ${adding ? field('Model','grinder-name','','required maxlength="120" placeholder="np. Timemore C3S" autocomplete="off"') : `<input type="hidden" name="grinder-name" value="${esc(name)}">`}
      <div id="grinder-control"></div>
      <p class="help" data-grinder-sync role="status" hidden></p>
      <div class="warning grinder-conflict" data-grinder-conflict hidden>
        <strong>Sprawdź fizyczne ustawienie młynka</strong>
        <p>To urządzenie: <span data-local-grinders></span></p><p>Serwer: <span data-remote-grinders></span></p>
        <div class="form-actions">${button('Wczytaj z serwera','grinder-server')}${button('Zachowaj zapis z tego urządzenia','grinder-local','')}</div>
      </div>
      <p class="error" role="alert"></p>
      ${adding ? `<div class="form-actions">${button('Anuluj','cancel')}<button class="button" id="grinder-save" type="submit">Dodaj młynek</button></div>`
        : `<div class="form-actions grinder-actions" data-manage-grinder="${esc(name)}" hidden>${button(icon('edit')+'Zmień nazwę','rename-grinder')}${button('Usuń z pamięci','remove-grinder','danger')}</div>`}
    </form>`,parent);
  const form = editor.querySelector('#grinder-form');
  const nameInput = form.elements['grinder-name'];
  for (const action of ['rename-grinder','remove-grinder']) {
    form.querySelector(`[data-action="${action}"]`)?.addEventListener('click',()=>manageGrinder(name,action === 'remove-grinder'));
  }
  let activeScale = null;
  const persist=latestWriter(value=>Store.saveGrinder(value.name,value.setting),error=>{form.querySelector('.error').textContent=error.message;});
  const remember=()=>{
    const input=form.elements['grinder-setting'];
    if(adding || !input || !input.validity.valid || !input.value.trim() || Store.grinderMemory?.conflict)return Promise.resolve();
    form.querySelector('.error').textContent='';
    return persist({name:nameInput.value,setting:activeScale ? activeScale.format(Number(input.value)) : input.value.trim()});
  };
  const loadSetting = () => {
    const current = Store.grinderMemory?.grinders.find(item => grinderKey(item.name) === grinderKey(nameInput.value));
    const expected = target && grinderKey(target.name) === grinderKey(nameInput.value) ? target : null;
    const expectedScale = expected && dialScale(expected.name,expected.setting);
    const numeric = expected && !expectedScale ? null : dialScale(nameInput.value,current?.setting || expected?.setting || '');
    activeScale = numeric;
    const value = current?.setting || '';
    form.querySelector('#grinder-control').innerHTML = `${numeric ? `<div class="grinder-dial"><span class="dial-prompt">Wybierz ustawienie</span>${dialInput('grinder-value','grinder-setting')}</div>` : field('Aktualne ustawienie','grinder-setting',value,'id="grinder-value" required maxlength="180" placeholder="np. 17 klików od zera"')}${expected ? `<div class="grinder-target"><button class="button subtle small" type="button" id="use-recipe-setting">Z przepisu: ${shown(clickSetting(expected.setting)?.value ?? expected.setting)}</button></div>` : ''}`;
    const settingInput = form.elements['grinder-setting'];
    if (numeric) updateDial(settingInput,numeric,current ? numeric.value : null,expectedScale?.value);
    form.querySelector('#use-recipe-setting')?.addEventListener('click',() => {
      const input = form.elements['grinder-setting'];
      if (numeric) {
        activeScale = expectedScale;
        updateDial(input,activeScale,activeScale.value,activeScale.value);
      } else input.value = expected.setting;
      haptic();void remember();
    });
  };
  nameInput.addEventListener('change',() => {loadSetting();haptic();});
  editor.querySelectorAll('[data-grinder-preset]').forEach(button => button.onclick = () => {nameInput.value = button.dataset.grinderPreset;loadSetting();haptic();});
  let rememberTimer;
  form.addEventListener('input',event=>{if(event.target.name==='grinder-setting' && event.target.type!=='range' && !adding){clearTimeout(rememberTimer);rememberTimer=setTimeout(()=>{if(form.isConnected)void remember();},550);}});
  form.addEventListener('change',event => {if (event.target.name === 'grinder-setting') {clearTimeout(rememberTimer);haptic();void remember();}});
  loadSetting(); refreshGrinderDialog();
  form.onsubmit = async event => {
    event.preventDefault();
    await save(form,async () => {
      const setting = form.elements['grinder-setting'].value.trim();
      if(adding)await Store.saveGrinder(nameInput.value,activeScale ? activeScale.format(Number(setting)) : setting,{create:true});
      else {await remember();if(form.querySelector('.error').textContent)throw Error(form.querySelector('.error').textContent);}
      if (!dialog.open || !form.isConnected) return;
      if (adding) goBack(); else closeEditor();
      toast(adding ? 'Dodano młynek.' : 'Zapamiętano ustawienie młynka.');
    });
    refreshGrinderDialog();
  };
  for (const [action,keep] of [['grinder-server',false],['grinder-local',true]]) {
    form.querySelector(`[data-action="${action}"]`).onclick = async () => {
      await save(form,async () => {await Store.resolveGrinders(keep);loadSetting();refreshGrinderDialog();});
      refreshGrinderDialog();
    };
  }
  void Store.syncGrinders();
}

let opener;
function restoreOpener() {
  const action=opener?.dataset.action;
  const control=opener?.isConnected ? opener : action && app.querySelector(`[data-action="${action}"]`);
  control?.focus({preventScroll:true});
  opener=null;
}
function positionDialog() {
  if (flowOpen || !opener?.isConnected || dialog.classList.contains('bottom-sheet')) {
    dialog.style.removeProperty('transform-origin');
    return;
  }
  const source = opener.getBoundingClientRect();
  const box = dialog.getBoundingClientRect();
  const x = Math.max(0,Math.min(box.width,source.left + source.width/2 - box.left));
  const y = Math.max(0,Math.min(box.height,source.top + source.height/2 - box.top));
  dialog.style.transformOrigin = `${x}px ${y}px`;
}
let parentSheet, goingBack = false;
function closeEditor() {
  if (dialog.open) {
    positionDialog();
    dialog.close();
    parentSheet = null;
    // Keep the QR in place until the dialog has finished closing.
    const share = modalEditor.querySelector('.menu-share');
    if (share) Promise.allSettled(dialog.getAnimations().map(a=>a.finished)).then(()=>share.remove());
    if (flowOpen) {
      editor = flow.querySelector('.flow-body');
      editor.querySelector('[data-delete]')?.focus({preventScroll:true});
      return;
    }
  } else if (flowOpen) {
    const draftSaved = flow.querySelector('form')?.hasDraft?.();
    flowOpen = false;
    flow.hidden = true;
    flow.querySelector('.flow-body').replaceChildren();
    document.querySelector('.shell').hidden = false;
    editor = modalEditor;
    page.scrollTop = flowScroll;
    trackVisit();
    if (draftSaved && Store.access === 'ready') toast('Szkic zachowany');
  } else return;
  opener?.removeAttribute('aria-expanded');
  restoreOpener();
}
function dismissEditors() {
  if (dialog.open) closeEditor();
  if (flowOpen) closeEditor();
}

let flowScroll = 0;
function moreParent(action) {
  return opener?.dataset.action === 'settings' ? {label:'Więcej',show:settingsEditor,focus:`[data-action="${action}"]`} : null;
}
function goBack() {
  if (!parentSheet) return closeEditor();
  const {show, focus} = parentSheet;
  goingBack = true;
  try { show(); } finally { goingBack = false; }
  const control = focus && modalEditor.querySelector(focus);
  if (control) {
    control.focus({preventScroll:true});
    control.scrollIntoView({block:'nearest'});
  }
}
function openEditor(content, parent=null) {
  const replacing = dialog.open;
  const fullPage = /id="(?:coffee|recipe)-form"/.test(content);
  if (fullPage) {
    flowScroll = page.scrollTop;
    flowOpen = true;
    trackVisit();
    flow.hidden = false;
    document.querySelector('.shell').hidden = true;
    editor = flow.querySelector('.flow-body');
    modalEditor.replaceChildren();
  } else {
    editor = modalEditor;
    dialog.querySelector('.dialog-status').textContent = '';
    dialog.classList.toggle('bottom-sheet', !flowOpen);
    parentSheet = parent;
  }
  editor.innerHTML = content;
  const surface = fullPage ? flow : dialog;
  const top = surface.querySelector('.dialog-top');
  top.querySelectorAll('h2,.dialog-back').forEach(element=>element.remove());
  const heading = editor.querySelector('h2');
  const close = top.querySelector('[data-close-editor]');
  if (heading) {heading.id=fullPage?'flow-title':'dialog-title';top.insertBefore(heading,close);}
  if (!fullPage && parent) {
    top.insertAdjacentHTML('afterbegin',`<button type="button" class="icon-button dialog-back" aria-label="Wróć: ${esc(parent.label)}">${icon('chevron-left')}</button>`);
    top.querySelector('.dialog-back').onclick = goBack;
  }
  if (fullPage) {
    window.scrollTo(0,0);
    close.focus({preventScroll:true});
    reveal(flow.querySelector('.flow-inner'),1);
  } else {
    if (!replacing) dialog.showModal();
    dialog.scrollTop = 0;
    if (!replacing) {
      positionDialog();
      if (opener?.hasAttribute('aria-haspopup')) opener.setAttribute('aria-expanded','true');
    } else {
      (top.querySelector('.dialog-back') || close).focus({preventScroll:true});
      reveal(modalEditor,goingBack ? -1 : 1);
    }
  }
}
function field(label,name,value='',options='') { return `<label>${label}<input name="${name}" value="${esc(value)}" ${options}></label>`; }
function formEnd(isEdit,entity) {
  return `<p class="error" id="form-error" role="alert"></p><div class="form-actions">${isEdit ? `<button type="button" class="button danger" data-delete="${entity}">Usuń</button>` : ''}${button('Zamknij','cancel')}<button class="button" type="submit">Zapisz</button></div></form>`;
}
async function save(form,operation) {
  const error = form.querySelector('.error'); error.textContent = '';
  const buttons = form.querySelectorAll('button:enabled');
  const submit = form.querySelector('button[type="submit"]:not([hidden])');
  submit?.setAttribute('aria-busy','true');
  buttons.forEach(b => b.disabled = true);
  try { await operation(); } catch (err) {
    error.textContent = err.message;
    if (error.isConnected) error.scrollIntoView({block:'nearest'});
  }
  finally { submit?.removeAttribute('aria-busy');buttons.forEach(b => b.disabled = false); }
}
function messageSaved() {
  // The new content and the header already confirm a routine save visually.
  const feedback = document.querySelector('#saved-status');
  feedback.textContent = '';
  requestAnimationFrame(() => {feedback.textContent = 'Zapisano.';});
}
function requireCoffee(all,coffeeId) { const c = all.find(c => c.id === coffeeId); if (!c) throw Error('Ta kawa została usunięta w innej karcie.'); return c; }
// New variants and duplicates of the same coffee share one creation slot.
// Editing an existing record always has a separate draft.
function withDraft(key,base,heading,launch) {
  const device = local();
  const draft = device.draft(key);
  function open(saved) {
    const changed = !!saved && !sameVersion(saved.base,base);
    const original = saved ? saved.base : base;
    const session = {
      fields:saved?.fields,step:saved?.step,changed,original,
      watch(form,read) {
        form.hasDraft = watchDraft(form,saved,read,
          data => device.saveDraft(key,data && {...data,base:original}),
          () => toast('Brak miejsca na szkic. Zapisz zmiany przed zamknięciem.'));
      },
      finish(form) {
        form.hasDraft = null;
        device.saveDraft(key,null);
      }
    };
    launch(session);
  }
  if (!draft) return open(null);
  const changed = !sameVersion(draft.base,base);
  const label = draft.fields.name || draft.fields.title || heading;
  openEditor(`<h2>Wrócić do szkicu?</h2><p class="intro">${shown(label)}</p>
    ${changed ? '<p class="warning">Oryginał zmienił się od ostatniej edycji. Szkic możesz zapisać jako kopię.</p>' : ''}
    <div class="form-actions">${button('Odrzuć','discard-draft','danger')}${button(changed ? 'Wznów jako kopię' : 'Wznów','resume-draft','')}</div>`);
  function choose(saved) {
    if (!saved) device.saveDraft(key,null);
    const trigger = opener;
    closeEditor();
    opener = trigger;
    open(saved);
  }
  editor.querySelector('[data-action="resume-draft"]').onclick = () => choose(draft);
  editor.querySelector('[data-action="discard-draft"]').onclick = () => choose(null);
}
function coffeeEditor(coffee) {
  withDraft((coffee?.id || 'new') + ':coffee',coffee ? coffeeInfo(coffee) : null,coffee?.name || 'Nowa kawa',
    session => editCoffee(session.changed ? null : coffee, session));
}
function editCoffee(coffee,session) {
  const current = session.fields || coffee || {accent:'rose'};
  if (session.changed && current.name === session.original.name) current.name = ('Kopia · ' + current.name).slice(0,120);
  openEditor(`<h2>${coffee ? 'Edytuj kawę' : 'Nowa kawa'}</h2><form id="coffee-form">${field('Nazwa kawy','name',current.name,'required maxlength="120" placeholder="np. Parallel 12"')}
    <label class="stock-toggle"><span>Brak kawy</span><input type="checkbox" name="out_of_stock" ${current.out_of_stock ? 'checked' : ''}><span class="stock-switch" aria-hidden="true"></span></label>
    <fieldset class="accent-picker"><legend>Kolor kawy</legend><div class="accent-options">${Object.entries(ACCENTS).map(([key,label]) => `<label class="accent-choice coffee-accent-${key}"><input type="radio" name="accent" value="${key}" ${resolveAccent(current.accent) === key ? 'checked' : ''} required><span class="accent-swatch" aria-hidden="true"></span><span>${label}</span></label>`).join('')}</div></fieldset>
    ${Object.entries(COFFEE_FIELDS).map(([key,label])=>field(label,key,current[key],'maxlength="300"')).join('')}
    <label class="form-section">Opis<textarea name="description" maxlength="1000" rows="2" placeholder="Dodatkowe uwagi o kawie…">${esc(current.description)}</textarea></label>${formEnd(!!coffee,'coffee')}`);
  const form = document.querySelector('#coffee-form');
  const readField = displayFields(form);
  const readCoffee = () => {
    const fields = Object.fromEntries(new FormData(form));
    for (const key of ['name','description',...Object.keys(COFFEE_FIELDS)]) fields[key] = readField(form.elements[key]);
    return {...fields,out_of_stock:form.elements.out_of_stock.checked};
  };
  form.onsubmit = async event => {
    event.preventDefault();
    await save(event.currentTarget,async () => {
      const data = validateCoffee(readCoffee());
      const newId = coffee?.id || id();
      await Store.edit(all => {
        if (all.some(c => c.id !== newId && coffeeKey(c.name) === coffeeKey(data.name))) throw Error('Ta kawa już istnieje. Otwórz ją i dodaj do niej kolejny wariant przepisu.');
        if (coffee) {
          const existing = requireCoffee(all,coffee.id);
          if (!sameVersion(coffeeInfo(existing),session.original)) throw Error('Kawa zmieniła się podczas edycji. Zamknij kreator i wznów szkic jako kopię.');
          Object.assign(existing,coffeeInfo(data));
        } else all.push({...data,id:newId});
      },coffee ? 'Edytowano kawę' : 'Dodano kawę');
      session.finish(form);
      search = '';
      closeEditor(); location.hash = `coffee/${newId}`; render(); messageSaved();
    });
  };
  const control=name=>form.elements[name].closest('label');
  const wide=node=>{node.classList.add('wizard-wide');return node;};
  mountWizard(form,[
    {title:'Kawa',nodes:[wide(control('name')),illustrationPicker(form,current),wide(form.querySelector('.accent-picker')),wide(form.querySelector('.stock-toggle'))]},
    {title:'Pochodzenie',nodes:['roaster','country','region','variety'].map(name=>wide(control(name)))},
    {title:'Profil',nodes:[control('roast'),control('process'),control('tasting_notes'),wide(control('description'))]}
  ],session.step);
  coffeeFields(form,coffees,haptic);
  session.watch(form,readCoffee);
  if (coffee) editor.querySelector('[data-delete]').onclick = () => confirmDelete('coffee',coffee.id);
}
function coffeeFacts(coffee) {
  const entries = Object.entries(COFFEE_FIELDS).filter(([key]) => coffee[key]);
  if (!entries.length && !coffee.description) return '';
  return `${coffee.description ? `<p class="coffee-facts-description">${shown(coffee.description)}</p>` : ''}<dl>${entries.map(([key,label]) => `<div><dt>${label}</dt><dd>${shown(coffee[key])}</dd></div>`).join('')}</dl>`;
}
function renderLogin() {
  document.title = 'Zaloguj się · Bloom';
  if (app.querySelector('#login-form')) {
    app.querySelector('[data-action="update"]').hidden = !registration?.waiting;
    return;
  }
  app.innerHTML = `<section class="login-screen"><div class="login-card"><div class="brand"><img class="brand-icon" src="/bloom.svg" alt="" width="40" height="40">Bloom</div><h1>Zaloguj się</h1><form id="login-form">${field('Login','username',Store.state?.username || '','required autocomplete="username" maxlength="300" autocapitalize="none" spellcheck="false"')}${field('Hasło','password','','type="password" required autocomplete="current-password" maxlength="1000"')}<p class="error" role="alert"></p><button class="button login-submit" type="submit">Zaloguj się ${icon('chevron-right')}</button></form><button type="button" class="button subtle small" data-action="update" ${registration?.waiting ? '' : 'hidden'}>Aktualizuj aplikację</button></div></section>`;
  document.querySelector('#login-form').onsubmit = async event => {
    event.preventDefault();
    const form = event.currentTarget;
    await save(form,async () => {
      const data = new FormData(form);
      try {await Store.login(data.get('username').trim(),data.get('password'));}
      catch (error) {if (error instanceof TypeError || error.name === 'AbortError') throw Error('Połącz się z serwerem, aby się zalogować.');throw error;}
      render();
    });
  };
}
function logoutEditor() {
  openEditor(`<h2>Wylogować się?</h2><p class="${Store.state?.dirty || Store.grinderMemory?.dirty ? 'warning' : 'intro'}">${Store.state?.dirty ? 'Masz niewysłane przepisy. Pobierz kopię, zanim się wylogujesz. ' : ''}${Store.grinderMemory?.dirty ? 'Ustawienie młynka czeka na wysłanie. Zsynchronizuj je lub zanotuj przed wylogowaniem. ' : ''}Wylogowanie usuwa lokalne przepisy, szkice i pamięć młynków. Dane zapisane na serwerze pozostaną.</p><form id="logout-form"><p class="error" role="alert"></p><div class="form-actions">${Store.state?.dirty ? button('Pobierz kopię JSON','export') : ''}${button('Anuluj','cancel')}<button class="button danger" type="submit">Wyloguj się</button></div></form>`,{label:'Aplikacja',show:deviceEditor});
  document.querySelector('#logout-form').onsubmit = async event => {
    event.preventDefault();
    await save(event.currentTarget,async () => {
      try {await Store.logout();}
      catch (error) {if (error instanceof TypeError || error.name === 'AbortError') throw Error('Połącz się z serwerem, aby zakończyć sesję i wylogować się.');throw error;}
      closeEditor(); search = ''; location.hash = ''; render();
    });
  };
}
function pourRow(p={}) {
  return `<div class="pour-row">
    ${field('<span class="sr-only">Czas</span>','pour-time',p.time,'required maxlength="100" placeholder="0:00 do 0:15"')}
    ${field('<span class="sr-only">Dolej (g)</span>','pour-amount',p.amount,'type="number" inputmode="decimal" required min="0.1" max="10000" step="any" placeholder="75"')}
    <button class="icon-button" type="button" data-remove-pour aria-label="Usuń zalanie">${icon('close')}</button>
  </div>`;
}
function recipeGrinderFields(recipe) {
  const parsed = parseGrind(recipe.grind);
  const names = new Map([...appConfig.grinders,...knownGrinders(),...(parsed ? [parsed] : [])].map(g => [grinderKey(g.name),g.name]));
  const selected = parsed ? names.get(grinderKey(parsed.name)) : '';
  return `<div class="full"><div class="form-grid"><label>Młynek<select name="grinder-model"><option value="">Bez modelu</option>${[...names.values()].map(name => `<option value="${esc(name)}" ${name === selected ? 'selected' : ''}>${shown(savedGrinder(name)?.label || name)}</option>`).join('')}<option value="__custom">Inny młynek…</option></select></label><div id="recipe-grind-setting"></div><label class="full" id="recipe-custom-model" hidden>Model<input name="grinder-custom" maxlength="120"></label></div></div>`;
}
function timelineRow(step={start:'0:00',end:'',action:'pour',detail:''}) {
  const pattern='(?:[0-9]{1,3}:[0-5][0-9]:[0-5][0-9]|[0-9]{1,3}:[0-5][0-9])';
  const water=['pour','dilute'].includes(step.action);
  return `<div class="timeline-row">
    <div class="timeline-action">
      <label><span class="sr-only">Działanie</span><select name="action-kind">${Object.entries(ACTIONS).map(([key,label])=>`<option value="${key}" ${step.action===key?'selected':''}>${label}</option>`).join('')}</select></label>
      <label class="timeline-amount" ${water?'':'hidden'}><span class="sr-only">Woda</span><input name="action-amount" required ${water?'':'disabled'} value="${esc(step.amount)}" type="number" min="0.1" max="10000" step="any" inputmode="decimal">g</label>
      <button type="button" class="icon-button" data-remove-action aria-label="Usuń działanie">${icon('close')}</button>
    </div>
    <div class="timeline-time">
      <label>Od<input name="action-start" value="${esc(step.start)}" placeholder="0:00" required pattern="${pattern}"></label>
      <label>Do<input name="action-end" value="${esc(step.end)}" pattern="${pattern}"></label>
    </div>
    <details class="timeline-more" ${step.detail?'open':''}><summary>Opis</summary>
      <label><span class="sr-only">Opis działania</span><input name="action-detail" ${step.action==='other'?'required':''} value="${esc(step.detail)}" maxlength="300" placeholder="Własne wskazówki"></label>
    </details>
  </div>`;
}
function recipeEditor(coffee,r,step,source) {
  const key = coffee.id + ':recipe:' + (r?.id || 'new');
  withDraft(key,r || null,coffee.name, session => {
    const initial = session.fields || (source ? duplicateRecipe(source,coffee.recipes) : r || {});
    editRecipe(coffee,session.changed ? null : r,initial,session.step ?? step,session);
  });
}
function editRecipe(coffee,r,recipe,step,session) {
  const type = brewerType(recipe), aero = aeropressData(recipe.aeropress);
  openEditor(`<h2>${r ? 'Edytuj przepis' : 'Nowy wariant'}</h2><p class="intro">${shown(coffee.name)}</p><form id="recipe-form">
    <fieldset class="method-picker"><legend>Metoda parzenia</legend><div class="brew-methods">${Object.entries(appConfig.brewers).map(([key,label])=>`<button type="button" data-brewer="${key}" aria-pressed="${key===type}">${icon('brew-'+key)}<span>${esc(label)}</span></button>`).join('')}</div>
      <select name="brewer" hidden>${Object.entries(appConfig.brewers).map(([key,label]) => `<option value="${key}" ${key === type ? 'selected' : ''}>${esc(label)}</option>`).join('')}</select>
    </fieldset>
    ${field('Nazwa wariantu','title',recipe.title,'maxlength="120" placeholder="np. Poranny przelew"')}
    ${field('Technika','method',recipe.method,'maxlength="300" placeholder="np. 4:6"')}
    ${field('Woda','volume',recipe.volume,'type="number" inputmode="decimal" min="1" max="10000" step="any" required')}
    ${field('Kawa','dose',recipe.dose,'type="number" inputmode="decimal" min="0.1" max="1000" step="any" required')}
    ${field('Temperatura','temperature',recipe.temperature,'type="number" inputmode="decimal" min="0" max="100" step="any" required')}
    ${recipeGrinderFields(recipe)}
    <div class="form-grid brew-equipment">
      <fieldset class="full" id="aeropress-options"><legend>Ułożenie AeroPressu</legend>
        <div>${[['standard','Klasyczne'],['inverted','Odwrócone']].map(([value,label])=>`<label><input type="radio" name="aero-position" value="${value}" ${aero.position===value?'checked':''}>${icon('brew-aeropress')}${label}</label>`).join('')}</div>
      </fieldset>
      ${field('Sprzęt','dripper',recipe.dripper,'maxlength="300"')}
      ${field('Docelowy czas','duration',recipe.duration,'maxlength="300"')}
      ${field('Gotowy napar','yield',recipe.yield,'maxlength="300" placeholder="np. 440 ml"')}
    </div>
    <div class="brew-schedule">
      <div class="pour-heading"><h3>Zalania</h3><output id="pour-total"></output></div>
      <div class="pour-meter" aria-hidden="true"><span></span></div>
      <div id="pours-editor">
        <div class="pour-labels" aria-hidden="true"><span>Czas</span><span>Dolej (g)</span></div>
        <div id="pours">${(recipe.pours || []).map(pourRow).join('')}</div>
        <button class="button subtle small" type="button" id="add-pour">${icon('plus')}Dodaj zalanie</button>
      </div>
      <div id="timeline-editor"><div id="timeline-rows">${(recipe.actions ?? timelineForRecipe(recipe)).map(timelineRow).join('')}</div><button class="button subtle small" type="button" id="add-action">${icon('plus')}Dodaj działanie</button></div>
    </div>
    <label class="form-section">Przygotowanie<textarea name="steps" rows="4" placeholder="Każdy krok w osobnej linii">${esc((recipe.steps || []).join('\n'))}</textarea></label>
    <label class="form-section">Uwagi<textarea name="notes" maxlength="10000" rows="2">${esc(recipe.notes)}</textarea></label>${formEnd(!!r,'recipe')}`);
  const form = document.querySelector('#recipe-form');
  const readField = displayFields(form);
  let recipeScale = null;
  const model = () => form.elements['grinder-model'].value === '__custom' ? form.elements['grinder-custom'].value.trim() : form.elements['grinder-model'].value;
  const renderSetting = (setting='') => {
    recipeScale = dialScale(model(),setting);
    const control = form.querySelector('#recipe-grind-setting');
    if (recipeScale) {
      control.innerHTML = `<label><span class="dial-prompt">Wybierz ustawienie</span><span class="dial-caption">Ustawienie</span>${dialInput('recipe-grind-value','grinder-setting')}</label>`;
      const input = form.elements['grinder-setting'];
      // Start at the remembered position without assigning it to the recipe.
      const memory = Store.grinderMemory?.grinders.find(g => grinderKey(g.name) === grinderKey(model()));
      const suggested = memory && dialScale(model(),memory.setting);
      const target = !setting && suggested?.type === recipeScale.type ? suggested.value : null;
      updateDial(input,recipeScale,setting ? recipeScale.value : null,target);
    } else {
      control.innerHTML = field('Ustawienie','grinder-setting',setting,'id="recipe-grind-value" maxlength="180" placeholder="np. 17 klików od zera"');
    }
    // Unassigned legacy grind text remains optional; selecting a model requires its setting.
    form.elements['grinder-setting'].required = form.elements['grinder-model'].value !== '';
  };
  const models = form.elements['grinder-model'];
  if (session.fields) {
    // A previously selected grinder may have been removed while the form was closed.
    if (![...models.options].some(o => o.value === recipe.model)) models.add(new Option(displayText(recipe.model),recipe.model));
    models.value = recipe.model;
    form.elements['grinder-custom'].value = recipe.custom;
  }
  const chooseModel = setting => {
    form.querySelector('#recipe-custom-model').hidden = models.value !== '__custom';
    form.elements['grinder-custom'].required = models.value === '__custom';
    renderSetting(setting);
  };
  chooseModel(session.fields ? recipe.setting : (parseGrind(recipe.grind)?.setting || recipe.grind || ''));
  models.onchange = () => chooseModel('');
  const explicitTimeline = recipe.explicitTimeline ?? (recipe.timeline !== undefined);
  const timelineMode = () => form.elements.brewer.value !== 'pour_over' || explicitTimeline;
  document.querySelector('#add-action').onclick = () => {
    if (form.querySelectorAll('.timeline-row').length >= 100) return toast('Maksymalnie 100 działań.');
    const lastRow = form.querySelector('.timeline-row:last-child');
    const last = lastRow?.querySelector('[name="action-end"]').value || lastRow?.querySelector('[name="action-start"]').value || '0:00';
    document.querySelector('#timeline-rows').insertAdjacentHTML('beforeend',timelineRow({start:last,end:'',action:lastRow ? 'wait' : 'pour',amount:lastRow ? undefined : Number(form.elements.volume.value) || undefined,detail:''}));
    if (form.elements.brewer.value === 'cold_brew') {
      form.querySelector('.timeline-row:last-child [name="action-start"]').placeholder='0:00:00';
      form.querySelector('.timeline-row:last-child [name="action-end"]').placeholder='18:00:00';
    }
    form.querySelector('.timeline-row:last-child option[value="press"]').textContent = form.elements.brewer.value === 'french_press' ? 'Opuść tłok' : ACTIONS.press;
    updateTotal();
    reveal(form.querySelector('.timeline-row:last-child'));
  };
  form.addEventListener('click',event => {
    const row=event.target.closest('[data-remove-action]')?.closest('.timeline-row');
    if(row){removeRow(row,form.querySelector('#add-action'));updateTotal();}
  });
  form.addEventListener('change',event => {
    if (event.target.name !== 'action-kind') return;
    const row = event.target.closest('.timeline-row'), water = ['pour','dilute'].includes(event.target.value);
    row.querySelector('.timeline-amount').hidden = !water;
    row.querySelector('[name="action-amount"]').disabled = !water;
    const custom = event.target.value === 'other';
    row.querySelector('[name="action-detail"]').required = custom;
    if (custom) row.querySelector('.timeline-more').open = true;
    updateTotal();
  });
  const recipes=coffees.flatMap(c=>c.recipes);
  const updateBrewer = () => {
    form.dataset.brewer=form.elements.brewer.value;
    schedule.querySelector('h3').textContent=timelineMode() ? 'Oś czasu' : 'Zalania';
    form.querySelectorAll('[data-brewer]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.brewer===form.elements.brewer.value)));
    for (const [selector,active] of [['#pours-editor',!timelineMode()],['#timeline-editor',timelineMode()]]) {
      const container = form.querySelector(selector); container.hidden = !active;
      container.querySelectorAll('input,select').forEach(input => input.disabled = !active || (input.name === 'action-amount' && input.closest('label').hidden));
    }
    const active = form.elements.brewer.value === 'aeropress';
    const cold = form.elements.brewer.value === 'cold_brew';
    const similar=recipes.filter(r=>brewerType(r)===form.elements.brewer.value);
    for (const name of ['method','dripper']) suggestions(form.elements[name],similar.map(r=>r[name]));
    form.elements.duration.placeholder = cold ? '12 do 18 h' : active ? 'np. 2:00' : '4:00 do 4:40';
    form.elements.yield.placeholder = active ? 'np. 180 ml' : 'np. 440 ml';
    form.elements.method.placeholder = {pour_over:'np. 4:6',aeropress:'np. Krótkie parzenie',french_press:'np. Klasyczna',cold_brew:'np. Maceracja'}[form.elements.brewer.value] || 'Technika parzenia';
    form.elements.dripper.placeholder = cold ? 'Dzbanek / filtr' : active ? 'AeroPress' : form.elements.brewer.value === 'french_press' ? 'French press' : 'Hario V60 02';
    form.querySelectorAll('[name="action-start"]').forEach(input => input.placeholder = cold ? '0:00:00' : '0:00');
    form.querySelectorAll('[name="action-end"]').forEach(input => input.placeholder = cold ? '18:00:00' : '');
    form.querySelectorAll('[name="action-kind"] option[value="press"]').forEach(option => option.textContent = form.elements.brewer.value === 'french_press' ? 'Opuść tłok' : ACTIONS.press);
    document.querySelector('#aeropress-options').hidden = !active;
    form.querySelectorAll('#aeropress-options input').forEach(input=>input.disabled=!active);
  };
  form.elements.brewer.onchange = updateBrewer;
  form.querySelectorAll('[data-brewer]').forEach(button=>button.onclick=()=>{
    form.elements.brewer.value=button.dataset.brewer;
    form.elements.brewer.dispatchEvent(new Event('change',{bubbles:true}));
    haptic();
  });
  const schedule=form.querySelector('.brew-schedule');
  let mismatch;
  const grams=new Intl.NumberFormat('pl-PL',{maximumFractionDigits:2});
  const updateTotal = () => {
    // As in timelinePours, water added after brewing is not a pour.
    const amounts=timelineMode() ? [...schedule.querySelectorAll('[name="action-kind"]')]
      .filter(select=>select.value==='pour').map(select=>select.closest('.timeline-row').querySelector('[name="action-amount"]'))
      : [...schedule.querySelectorAll('[name="pour-amount"]')];
    const water=Number(form.elements.volume.value);
    const sum=amounts.reduce((n,input)=>n+Number(input.value),0);
    schedule.classList.toggle('has-pours',amounts.length>0);
    schedule.classList.toggle('overfilled',sum>water+.01);
    schedule.querySelector('#pour-total').value=`${grams.format(sum)} / ${grams.format(water)} g`;
    schedule.querySelector('.pour-meter span').style.transform=`scaleX(${water>0 ? Math.min(1,Math.max(0,sum/water)) : 0})`;
    mismatch?.setCustomValidity('');
    mismatch=null;
    if (amounts.length && water && Math.abs(sum-water)>.01 && amounts.every(input=>input.validity.valid)) {
      mismatch=amounts.at(-1);
      mismatch.setCustomValidity(`Zalania · ${grams.format(sum)} z ${grams.format(water)} g`);
    }
  };
  document.querySelector('#add-pour').onclick = () => {
    if (form.querySelectorAll('.pour-row').length >= 50) return toast('Maksymalnie 50 zalań.');
    document.querySelector('#pours').insertAdjacentHTML('beforeend',pourRow()); updateTotal();
    reveal(form.querySelector('.pour-row:last-child'));
  };
  function checkTime(row) {
    const start = seconds(row.querySelector('[name="action-start"]').value);
    const input = row.querySelector('[name="action-end"]');
    const end = seconds(input.value);
    input.setCustomValidity(start !== null && end !== null && end < start ? 'Koniec wypada przed początkiem' : '');
  }
  schedule.querySelectorAll('.timeline-row').forEach(checkTime);
  schedule.addEventListener('input',event=>{
    if (['action-start','action-end'].includes(event.target.name)) checkTime(event.target.closest('.timeline-row'));
    if (['pour-amount','action-amount'].includes(event.target.name)) updateTotal();
  });
  form.elements.volume.addEventListener('input',updateTotal);
  form.elements.brewer.addEventListener('change',updateTotal);
  form.addEventListener('click',event => {
    const row=event.target.closest('[data-remove-pour]')?.closest('.pour-row');
    if(row){removeRow(row,form.querySelector('#add-pour'));updateTotal();}
  });
  updateBrewer();
  updateTotal();
  const rawRecipe = () => {
    const value = name => readField(form.elements[name]);
    const input = form.elements['grinder-setting'];
    const setting = recipeScale ? (input.validity.valid ? recipeScale.format(Number(input.value)) : '') : input.value;
    const rows = (selector,prefix,fields) => [...form.querySelectorAll(selector)].map(row =>
      Object.fromEntries(fields.map(key => [key,readField(row.querySelector('[name="'+prefix+key+'"]'))])));
    return {
      ...Object.fromEntries(['title','method','brewer','volume','dose','temperature','dripper','duration','yield','notes'].map(key => [key,value(key)])),
      steps:value('steps').split('\n'),
      model:models.value,custom:value('grinder-custom'),setting,grind:recipe.grind,
      aeropress:{position:form.elements['aero-position'].value},
      pours:rows('.pour-row','pour-',['time','amount']),
      actions:rows('.timeline-row','action-',['start','end','kind','amount','detail']).map(({kind,...row})=>({...row,action:kind})),
      // Preserve the choice of timeline vs legacy pours when switching methods.
      explicitTimeline
    };
  };
  const readRecipe = () => {
    const data = rawRecipe();
    for (const key of ['volume','dose','temperature']) data[key] = Number(data[key]);
    data.pours = data.pours.map(row => ({...row,amount:Number(row.amount)}));
    data.steps = lines(data.steps.join('\n'));
    const setting = data.setting.trim();
    const original = parseGrind(recipe.grind);
    data.grind = setting ? model() ? `${model()} · ${setting}` : setting : '';
    if (original && grinderKey(original.name) === grinderKey(model()) && original.setting === setting) data.grind = recipe.grind;
    if (data.brewer !== 'aeropress') delete data.aeropress;
    if (timelineMode()) data.timeline = data.actions.map(row => ({...row,amount:Number(row.amount)}));
    return validateRecipe(data);
  };
  form.beforeWizardNext=(from,to)=>{if(to>3)readRecipe();};
  form.onsubmit = async event => {
    event.preventDefault();
    await save(form,async () => {
      const clean = readRecipe(), recipeId = r?.id || id();
      await Store.edit(all => {
        const target = requireCoffee(all,coffee.id);
        if (r) {
          const index = target.recipes.findIndex(item => item.id === r.id);
          if (index < 0) throw Error('Ten przepis został usunięty w innej karcie.');
          if (!sameVersion(target.recipes[index],session.original)) throw Error('Przepis zmienił się podczas edycji. Zamknij kreator i wznów szkic jako kopię.');
          target.recipes[index] = {...clean,id:recipeId};
        } else target.recipes.push({...clean,id:recipeId});
      },r ? 'Edytowano przepis' : 'Dodano przepis');
      session.finish(form);
      closeEditor(); location.hash = `coffee/${coffee.id}/${recipeId}`; render(); messageSaved();
    });
  };
  const label=name=>form.elements[name].closest('label');
  const wide=node=>{node.classList.add('wizard-wide');return node;};
  const grinderFields=form.querySelector('#recipe-grind-setting').parentElement.parentElement;
  const equipmentFields=form.querySelector('.brew-equipment');
  mountWizard(form,[
    {title:'Metoda',nodes:[wide(form.querySelector('.method-picker')),wide(label('title')),wide(label('method'))]},
    {id:'edit-portion',title:'Porcja',nodes:[portionEditor(form,haptic)]},
    {id:'edit-equipment',title:'Sprzęt',nodes:[wide(grinderFields),wide(equipmentFields)]},
    {id:'edit-brewing',title:'Parzenie',nodes:[wide(schedule)]},
    {title:'Wskazówki',nodes:[wide(label('steps')),wide(label('notes'))]}
  ],step);
  session.watch(form,rawRecipe);
  if (r) editor.querySelector('[data-delete]').onclick = () => confirmDelete('recipe',r.id);
}
function confirmDelete(type,entityId) {
  const coffee = type === 'coffee' ? coffees.find(c => c.id === entityId) : selection().coffee;
  const recipe = type === 'recipe' && coffee?.recipes.find(r => r.id === entityId);
  if (!coffee || (type === 'recipe' && !recipe)) return toast('Ten wpis już nie istnieje.');
  const duplicates = type === 'coffee' ? coffees.filter(c => coffeeKey(c.name) === coffeeKey(coffee.name)).length : 0;
  openEditor(`<h2>${type === 'coffee' ? 'Usunąć kawę?' : 'Usunąć przepis?'}</h2><p class="intro">${type === 'coffee' ? `${shown(coffee.name)} i wszystkie jej przepisy.` : `${shown(coffee.name)} · ${shown(variantLabel(recipe))}.`} ${duplicates > 1 ? `Znaleziono ${duplicates} wpisy o tej samej nazwie. Usuniemy je razem z ich przepisami. ` : ''}</p><form id="delete-form"><p class="error" role="alert"></p><div class="form-actions">${button('Anuluj','cancel')}<button class="button danger" type="submit">Usuń</button></div></form>`);
  document.querySelector('#delete-form').onsubmit = async event => {
    event.preventDefault(); await save(event.currentTarget,async () => {
      await Store.edit(all => {
        if (type === 'coffee') removeCoffee(all,entityId);
        else { const c = requireCoffee(all,coffee.id); c.recipes = c.recipes.filter(r => r.id !== entityId); }
      },type === 'coffee' ? 'Usunięto kawę i jej przepisy' : 'Usunięto przepis');
      flow.querySelector('form').hasDraft = null;
      if (type === 'coffee') local().removeCoffee(entityId);
      else local().saveDraft(coffee.id + ':recipe:' + entityId,null);
      dismissEditors(); location.hash = type === 'coffee' ? '' : `coffee/${coffee.id}`; render(); messageSaved();
    });
  };
}
function download(name,body,type='application/json') {
  const url = URL.createObjectURL(new Blob([body],{type}));
  const anchor = document.createElement('a');anchor.href = url;anchor.download = name;anchor.click();setTimeout(() => URL.revokeObjectURL(url),5000);
}
function exportData() {
  download('bloom.json',JSON.stringify({version:2,coffees:coffees.map(({id,...c}) => ({...c,recipes:c.recipes.map(({id,...r}) => r)}))},null,2));
  toast('Pobrano kopię JSON.');
}
function importEditor(source='') {
  const selected = selection().coffee;
  openEditor(`<h2>Import przepisów</h2>${selected ? `<p class="intro">${shown(selected.name)}</p>` : ''}<form id="import-form"><label>JSON / Markdown<textarea class="import-text" name="source" required spellcheck="false">${esc(source)}</textarea></label><div class="import-actions"><label class="button subtle small file-label">${icon('upload')}Wybierz plik<input id="import-file" type="file" accept=".json,.md,.markdown,.txt,application/json,text/markdown,text/plain" aria-label="Wybierz plik JSON lub Markdown"></label>${button('Instrukcja dla AI','ai','subtle small')}</div><p class="error" role="alert"></p><div class="form-actions"><button class="button" type="submit">Podgląd ${icon('chevron-right')}</button></div></form>`,moreParent('import'));
  const form = document.querySelector('#import-form');
  form.querySelector('[data-action="ai"]').onclick = event => { event.stopPropagation(); aiEditor(form.elements.source.value); };
  document.querySelector('#import-file').onchange = async event => {
    const file = event.target.files[0]; if (!file) return;
    const error = form.querySelector('.error'); error.textContent = '';
    if (file.size > 1500000) {error.textContent = 'Plik może mieć najwyżej 1,5 MB.';return;}
    try { form.elements.source.value = await file.text(); } catch {error.textContent = 'Nie udało się odczytać pliku.';}
  };
  form.onsubmit = async event => {
    event.preventDefault();
    await save(form,async () => {
      const source = form.elements.source.value;
      const incoming = parseImport(source,selected?.name);
      // Re-read IndexedDB: another tab may have just deleted this coffee.
      const current = await Store.readCoffees();
      if (!dialog.open || !form.isConnected) return;
      const merged = mergeImport(current,incoming);
      importPreview(incoming,merged.summary,source);
    });
  };
}
function importPreview(incoming,summary,source) {
  openEditor(`<h2>Podgląd importu</h2><p class="intro">${[[summary.coffees,'Nowe kawy'],[summary.recipes,'Nowe przepisy'],[summary.skipped,'Duplikaty'],[summary.updated,'Uzupełnione kawy']].filter(([count]) => count).map(([count,label]) => `${label}: ${count}`).join(' · ') || 'Brak nowych danych'}</p>${incoming.map(c => `<div class="preview-item"><strong>${shown(c.name)}</strong><span>${shown([c.roaster,c.country,c.process,c.tasting_notes].filter(Boolean).join(' · '))}${[c.roaster,c.country,c.process,c.tasting_notes].some(Boolean) ? '<br>' : ''}Kolor: ${shown(ACCENTS[resolveAccent(c.accent)])}<br>${c.recipes.map(r => `${fmt(r.volume)} ml · ${shown(r.grind || 'brak ustawienia młynka')}`).join('<br>') || 'Kawa bez przepisów'}</span></div>`).join('')}<form id="import-confirm"><p class="error" role="alert"></p><div class="form-actions"><button class="button" type="submit" ${summary.coffees+summary.recipes+summary.updated ? '' : 'disabled'}>Dodaj do przepiśnika</button></div></form>`,{label:'Import',show:()=>importEditor(source)});
  document.querySelector('#import-confirm').onsubmit = async event => {
    event.preventDefault(); await save(event.currentTarget,async () => {
      await Store.edit(all => {const merged = mergeImport(all,incoming);all.splice(0,all.length,...merged.coffees);},'Zaimportowano kawy i przepisy');
      closeEditor(); render(); messageSaved();
    });
  };
}
async function aiEditor(source) {
  openEditor(`<h2>Instrukcja dla AI</h2><p class="intro">Dołącz do wiadomości z przepisem.</p><pre id="ai-content">Wczytuję…</pre><p id="ai-error" class="error" role="alert"></p><div class="form-actions"><button class="button" id="copy-ai" disabled>Kopiuj instrukcję</button></div>`,source === undefined ? moreParent('ai') : {label:'Import',show:()=>importEditor(source)});
  const content = editor.querySelector('#ai-content');
  const error = editor.querySelector('#ai-error');
  try {
    const response = await fetch('/ai-instructions.md'); if (!response.ok) throw Error('Nie można wczytać instrukcji.');
    const instructions = await response.text();
    if (!content.isConnected || !dialog.open) return;
    content.textContent = instructions;
    const copy = document.querySelector('#copy-ai'); copy.disabled = false;
    copy.onclick = async () => {
      try { await navigator.clipboard.writeText(instructions); if (dialog.open && copy.isConnected) toast('Instrukcja skopiowana.'); }
      catch {error.textContent = 'Nie można skopiować automatycznie. Zaznacz tekst instrukcji i skopiuj ręcznie.';}
    };
  } catch (err) { content.textContent = err instanceof TypeError ? 'Nie udało się pobrać instrukcji. Sprawdź połączenie.' : err.message; }
}
function panelState() {
  return {
    sample:coffees.length > 0,
    status:document.querySelector('#connection').dataset.status || syncState(Store.status,Store.grinderSyncStatus),
    install:!isInstalled(),
    persist:!persistentStorage && typeof navigator.storage?.persist === 'function',
    update:!!registration?.waiting,
    logout:Store.auth.required
  };
}
function refreshSettings() {
  if (!dialog.open) return;
  const state = panelState();
  const more = modalEditor.querySelector('.more-panel');
  const device = modalEditor.querySelector('.device-panel');
  const sync = modalEditor.querySelector('.sync-details-view');
  if (more) {
    // Keep the focused button mounted across background sync events.
    const layout = JSON.stringify([state.install,state.persist,state.update,state.logout,state.sample]);
    if (fragments.get(more) !== layout) {
      more.innerHTML = morePanel(state);
      fragments.set(more,layout);
    }
    const row = more.querySelector('[data-action="sync"]');
    row.dataset.status = state.status;
    setText(row.querySelector('small'),syncName(state.status));
  }
  if (device) setMarkup(device,devicePanel(state));
  if (sync) setMarkup(sync,syncPanel(Store.status,Store.grinderSyncStatus));
}
function settingsEditor() {
  openEditor('<h2>Więcej</h2><div class="more-panel"></div>');
  refreshSettings();
}
function syncEditor() {
  openEditor(`<h2>Synchronizacja</h2><div class="sync-view">
    <div class="sync-details-view" aria-live="polite"></div>
    ${button(icon('refresh')+'Synchronizuj teraz','sync-now','')}
  </div>`,moreParent('sync'));
  refreshSettings();
}
function deviceEditor() {
  openEditor('<h2>Aplikacja</h2><div class="device-panel"></div>',moreParent('device'));
  refreshSettings();
}
async function shareMenu() {
  openEditor('<h2>Menu dla gości</h2><div class="menu-share"><p class="intro" role="status">Przygotowuję kod QR…</p></div>',moreParent('share-menu'));
  const view=editor.querySelector('.menu-share');
  let token;
  try {
    ({token}=await Store.menuLink());
  } catch (error) {
    if (!dialog.open || !view.isConnected) return;
    view.innerHTML=`<p class="intro" role="alert">${error.status===401 ? 'Zaloguj się ponownie, żeby otworzyć menu.' : 'Połącz się z serwerem, żeby udostępnić menu.'}</p>${button('Spróbuj ponownie','share-menu')}`;
    return;
  }
  if (!dialog.open || !view.isConnected) return;
  const link=new URL('/menu/',location.origin);
  link.hash=token;
  const local=['localhost','127.0.0.1','[::1]'].includes(link.hostname);
  view.innerHTML=`
    <div class="menu-qr"></div>
    <p class="intro">${local ? 'Podgląd lokalny działa tylko na tym urządzeniu.' : 'Każdy z linkiem zobaczy dostępne kawy i ich profile.'}</p>
    ${Store.state?.dirty ? '<p class="warning">Ostatnie zmiany pojawią się po synchronizacji.</p>' : ''}
    <div class="menu-links">
      <button type="button" class="button" data-copy aria-live="polite">${icon('copy')}Kopiuj link</button>
      <a class="button subtle" target="_blank" rel="noopener noreferrer">Podgląd ${icon('external')}</a>
    </div>
    <input type="text" aria-label="Link do menu" readonly hidden>
    <button type="button" class="menu-revoke">Wyłącz link</button>
    <div class="menu-confirm" hidden>
      <p class="intro">Ten link i kod QR przestaną działać.</p>
      <div class="menu-links">${button('Anuluj','cancel-revoke')}<button type="button" class="button danger">Wyłącz link</button></div>
    </div>`;
  view.querySelector('a').href=link.href;
  const copy=view.querySelector('[data-copy]'), input=view.querySelector('input');
  let feedback;
  copy.onclick=async()=>{
    clearTimeout(feedback);
    try {
      await navigator.clipboard.writeText(link.href);
      input.hidden=true;
      copy.innerHTML=icon('check')+'Skopiowano';
      feedback=setTimeout(()=>{copy.innerHTML=icon('copy')+'Kopiuj link';},2000);
    } catch {
      copy.innerHTML=icon('copy')+'Kopiuj link';
      input.hidden=false;
      input.value=link.href;
      input.focus();
      input.select();
    }
  };
  const revoke=view.querySelector('.menu-revoke'), confirm=view.querySelector('.menu-confirm');
  const cancel=confirm.querySelector('[data-action="cancel-revoke"]'), disable=confirm.querySelector('.danger');
  revoke.onclick=()=>{revoke.hidden=true;confirm.hidden=false;cancel.focus();};
  cancel.onclick=()=>{confirm.hidden=true;revoke.hidden=false;revoke.focus();};
  disable.onclick=async()=>{
    disable.disabled=cancel.disabled=true;
    try {
      await Store.revokeMenuLink(token);
      if (!dialog.open || !view.isConnected) return;
      view.innerHTML=`<p role="status">Link do menu jest wyłączony.</p>${button('Utwórz nowy link','share-menu','')}`;
      view.querySelector('button').focus();
    } catch {
      confirm.querySelector('p').textContent='Nie udało się wyłączyć linku. Spróbuj ponownie.';
      disable.disabled=cancel.disabled=false;
    }
  };
  const qr=view.querySelector('.menu-qr');
  try {
    const {renderSVG}=await import('./vendor/uqr-0.1.3.js');
    qr.setAttribute('role','img');
    qr.setAttribute('aria-label','Kod QR do menu kaw');
    qr.innerHTML=renderSVG(link.href,{border:4,ecc:'M',blackColor:'#132119'});
  } catch {qr.textContent='Kod QR jest niedostępny. Skopiuj link.';}
}
const versionDate = value => new Intl.DateTimeFormat('pl-PL',{dateStyle:'short',timeStyle:'short'}).format(new Date(value));
async function historyEditor(returnTo) {
  openEditor(`<h2>Kopie i historia</h2>
    <div class="option-group"><button class="option-row" data-action="export">${icon('download')}<span>Pobierz kopię JSON</span></button></div>
    <div id="version-list"><h3>Historia wersji</h3><div id="versions"><p class="loading">Wczytuję…</p></div></div>`,moreParent('history'));
  const list = editor.querySelector('#versions');
  try {
    const versions = await Store.getHistory();
    if (!dialog.open || !list.isConnected) return;
    list.innerHTML = versions.length ? versions.map(v => `<button type="button" class="version-row" data-version="${v.id}"><span><strong>${shown(v.label)}</strong><small>${esc(versionDate(v.created_at))} · ${v.coffee_count} ${coffeePlural(v.coffee_count)} · ${v.recipe_count} ${plural(v.recipe_count)}</small></span>${icon('chevron-right')}</button>`).join('') : '<p class="intro">Nie ma jeszcze zapisanych wersji.</p>';
    list.querySelectorAll('[data-version]').forEach(b => b.onclick = () => void versionPreview(Number(b.dataset.version)));
    if (returnTo) list.querySelector(`[data-version="${returnTo}"]`)?.focus();
  } catch (error) {
    if (list.isConnected) list.innerHTML = `<p class="error">${esc(error instanceof TypeError || error.name === 'AbortError' ? 'Połącz się z serwerem, aby otworzyć historię.' : error.message)}</p>`;
  }
}
async function versionPreview(versionId) {
  openEditor('<h2>Podgląd wersji</h2><div id="version-preview"><p class="loading">Wczytuję…</p></div>',{label:'Kopie i historia',show:()=>historyEditor(versionId)});
  const target = editor.querySelector('#version-preview');
  try {
    const version = await Store.getHistory(versionId);
    if (!dialog.open || !target.isConnected) return;
    target.innerHTML = `<p class="intro">${shown(versionDate(version.created_at))} · ${shown(version.label)}</p><div class="version-coffees">${version.coffees.map(c => `<div class="preview-item"><strong>${shown(c.name)}</strong><span>${c.recipes.length} ${plural(c.recipes.length)}${c.recipes.length ? ' · '+c.recipes.map(r => fmt(r.volume)+' ml').join(', ') : ''}</span></div>`).join('') || '<p class="intro">Pusty przepiśnik.</p>'}</div><p class="warning">Zastąpi obecne kawy i przepisy, także niewysłane zmiany.</p><form id="restore-form"><p class="error" role="alert"></p><div class="form-actions">${button('Pobierz obecną kopię','export')}<button class="button" type="submit">Przywróć tę wersję</button></div></form>`;
    const form = editor.querySelector('#restore-form');
    form.onsubmit = async event => {
      event.preventDefault();
      await save(form,async () => {
        await Store.edit(all => all.splice(0,all.length,...structuredClone(version.coffees)),`Przywrócono wersję #${version.id}`);
        closeEditor(); location.hash = ''; render(); messageSaved();
      });
    };
  } catch (error) {
    if (target.isConnected) target.innerHTML = `<p class="error">${esc(error instanceof TypeError || error.name === 'AbortError' ? 'Połącz się z serwerem, aby otworzyć wersję.' : error.message)}</p>`;
  }
}

function resolveEditor() {
  openEditor(`<h2>Wersja z serwera</h2><p class="warning">Zastąpi obecne przepisy i niewysłane zmiany.</p><div class="form-actions">${button('Pobierz moją kopię','export','')}${button('Anuluj','cancel')}<button class="button danger" id="use-server">Zastąp lokalną wersję</button></div><p class="error" role="alert"></p>`,{label:'Synchronizacja',show:syncEditor});
  document.querySelector('#use-server').onclick = async event => {
    const trigger = event.currentTarget;
    trigger.disabled = true;
    try {
      await Store.useServer();
      if (dialog.open && trigger.isConnected) closeEditor();
      render();
      toast('Wczytano wersję z serwera.');
    } catch (err) {
      if (dialog.open && trigger.isConnected) {
        modalEditor.querySelector('.error').textContent = err.message;
        trigger.disabled = false;
      }
    }
  };
}
async function install() {
  if (isInstalled()) {refreshInstallActions();return;}
  if (installPrompt) {
    const prompt = installPrompt; installPrompt = null;
    await prompt.prompt();
    return;
  }
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  openEditor(`<h2>Zainstaluj Bloom</h2><p class="intro">${ios ? 'W Safari: <strong>Udostępnij → Dodaj do ekranu początkowego</strong>.' : 'W menu przeglądarki wybierz <strong>Zainstaluj aplikację</strong> lub <strong>Dodaj do ekranu głównego</strong>.'}</p>`,{label:'Aplikacja',show:deviceEditor});
}

document.addEventListener('click',async event => {
  const trigger = event.target.closest('[data-action]');
  const action = trigger?.dataset.action;
  if (trigger && !dialog.open && !flowOpen) opener=trigger;
  const {coffee,recipe} = selection();
  if (action && !event.target.closest('button:disabled')) haptic();
  if (action === 'clear-search') {
    search = '';
    const field = app.querySelector('#search');
    field.value = '';
    renderCards();
    field.focus();
  }
  if (event.target.closest('.nav-home,.brand') && !coffee) page.scrollTop = 0;
  if (action === 'toggle-stock' && coffee) {
    try {await Store.edit(all => {const target=requireCoffee(all,coffee.id);target.out_of_stock=!target.out_of_stock;},coffee.out_of_stock ? 'Uzupełniono kawę' : 'Oznaczono brak kawy');}
    catch (error) {toast(error.message);}
  }
  if (action === 'try-sample' || action === 'save-sample') await sampleAction(trigger,action === 'save-sample');
  if (action === 'copy-recipe' && recipe) recipeEditor(coffee,null,'edit-portion',recipe);
  if (action === 'add-coffee' && Store.state) coffeeEditor();
  if (action === 'edit-coffee' && coffee) coffeeEditor(coffee);
  if (action === 'add-recipe' && coffee) recipeEditor(coffee);
  if (action === 'grinder' && Store.access === 'ready') grinderEditor();
  if (action === 'grinders' && Store.access === 'ready') grindersEditor();
  if (action === 'add-grinder' && Store.access === 'ready') grinderEditor('',true);
  if (action === 'grinder-match') await setInlineGrinder(true);
  if (recipe && ['edit-recipe','edit-brewing','edit-equipment'].includes(action)) recipeEditor(coffee,recipe,action);
  if (action === 'brew' && recipe) {
    history.pushState({fromRecipe:true},'',`#coffee/${coffee.id}/${recipe.id}/brew`);
    syncAssistant(coffee,recipe);
  }
  if (action === 'cancel') goBack();
  if (action === 'retry') await boot();
  if (action === 'import' && Store.state) importEditor();
  if (action === 'ai') void aiEditor();
  if (action === 'share-menu' && Store.access === 'ready') void shareMenu();
  if (action === 'settings' && Store.access === 'ready') settingsEditor();
  if (action === 'sync' && Store.access === 'ready') syncEditor();
  if (action === 'device' && Store.access === 'ready') deviceEditor();
  if (action === 'logout') logoutEditor();
  if (action === 'history' && Store.access === 'ready') void historyEditor();
  if (action === 'sync-now') {
    if (trigger.hasAttribute('aria-busy')) return;
    trigger.setAttribute('aria-busy','true');
    try { await Store.sync(); }
    catch { if (dialog.open && trigger.isConnected) toast('Nie udało się zsynchronizować danych.'); return; }
    finally { trigger.removeAttribute('aria-busy'); }
    if (dialog.open && trigger.isConnected && Store.access === 'ready') {
      refreshSettings();
      if (syncState(Store.status,Store.grinderSyncStatus) === 'saved') toast('Zsynchronizowano.');
    }
  }
  if (action === 'export') exportData();
  if (action === 'install') await install();
  if (action === 'resolve') resolveEditor();
  if (action === 'persist') {
    try { persistentStorage = !!(await navigator.storage?.persist?.());if (persistentStorage) refreshSettings();toast(persistentStorage ? 'Ochrona pamięci włączona.' : 'Przeglądarka nie przyznała ochrony pamięci. Zachowaj kopię JSON.'); }
    catch {toast('Nie można zmienić ustawienia pamięci. Możesz pobrać kopię JSON.');}
  }
  if (action === 'update' && registration?.waiting) { updateRequested = true; registration.waiting.postMessage({type:'SKIP_WAITING'}); }
  const recipeId = event.target.closest('[data-recipe]')?.dataset.recipe;
  if (recipeId && coffee && String(recipe?.id) !== recipeId) location.hash = `coffee/${coffee.id}/${recipeId}`;
});
document.addEventListener('change',event => {
  if (event.target.id === 'inline-grinder-value') {
    haptic();
    void setInlineGrinder();
  }
});
document.querySelector('#close-dialog').onclick = () => closeEditor();
document.addEventListener('keydown',event => {
  if (flowOpen && !dialog.open && event.key === 'Escape' && !event.defaultPrevented) closeEditor();
});
dialog.addEventListener('cancel',event => {event.preventDefault();goBack();});
dialog.addEventListener('click',event => {
  if (event.target !== dialog) return;
  const rect=dialog.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closeEditor();
});
let previousRoute = location.hash;
window.addEventListener('hashchange',() => {
  const previousCoffee = previousRoute.match(/^#coffee\/(\d+)/)?.[1];
  const currentCoffee = location.hash.match(/^#coffee\/(\d+)/)?.[1];
  previousRoute = location.hash;
  dismissEditors();
  if (!previousCoffee && currentCoffee) collectionScroll = page.scrollTop;
  render();
  if (currentCoffee !== previousCoffee) {
    page.scrollTop = currentCoffee ? 0 : collectionScroll;
    reveal(app,currentCoffee ? 1 : -1,200);
  }
});
window.addEventListener('beforeinstallprompt',event => {event.preventDefault();if (!isInstalled()) installPrompt = event;});
window.addEventListener('appinstalled',() => {installedThisSession = true;refreshInstallActions();toast('Zainstalowano Bloom.');});
for (const mode of ['standalone','fullscreen','minimal-ui']) matchMedia(`(display-mode: ${mode})`).addEventListener('change',refreshInstallActions);
window.addEventListener('pageshow',() => {refreshInstallActions();trackVisit();});
window.addEventListener('pagehide',() => visit(selection().coffee?.id || null,false));
document.addEventListener('visibilitychange',trackVisit);
void navigator.storage?.persisted?.().then(value => {persistentStorage = value;if (value) refreshSettings();}).catch(() => {});
let lastContent = '', lastAccess = Store.access;
Store.subscribe(() => {
  coffees = structuredClone(Store.state?.coffees || []).sort((a,b) => a.name.localeCompare(b.name,'pl'));
  coffees.forEach(c => c.recipes.sort((a,b) => a.volume-b.volume || a.id-b.id));
  const content = viewContent(coffees,Store.grinderMemory,Store.grinderSyncStatus,Store.brewActivity.events);
  refreshGrinderDialog();
  if (content !== lastContent || lastAccess !== Store.access) { lastContent = content; lastAccess = Store.access; render(); } else connection();
});
async function boot() {
  loadError = ''; loading = true;
  try {
    const response = await fetch('/config.json');
    if (!response.ok) throw Error('Nie można wczytać konfiguracji aplikacji.');
    appConfig = await response.json();configureGrinders(appConfig);
    if (!appConfig.brewers || Object.keys(appConfig.brewers).length !== Object.keys(BREWERS).length || Object.keys(BREWERS).some(key => typeof appConfig.brewers[key] !== 'string' || !appConfig.brewers[key].trim())) throw Error('Sprawdź metody parzenia w config.json.');
    await Store.init();
    if (location.hash === '#sample/brew') {
      try { await loadSample(); }
      catch { location.replace('#'); }
    }
  } catch (err) {loadError = err instanceof TypeError || err.name === 'AbortError' ? 'Połącz się z serwerem podczas pierwszego uruchomienia. Potem przepisy będą dostępne offline.' : err.message;}
  loading = false; render();
}
let updateRequested = false;
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('controllerchange',() => {if (updateRequested) location.reload();});
  navigator.serviceWorker.register('/sw.js').then(reg => {
    registration = reg;
    if (reg.waiting) {refreshSettings();if (!loading && Store.access === 'login') renderLogin();}
    reg.addEventListener('updatefound',() => {reg.installing?.addEventListener('statechange',() => {if (reg.waiting && navigator.serviceWorker.controller) {refreshSettings();toast('Nowa wersja jest gotowa.');if (Store.access === 'login') render();}});});
  }).catch(() => toast('Nie można przygotować PWA. Sprawdź HTTPS i ustawienia przeglądarki.'));
}
void boot();
