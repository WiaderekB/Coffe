import {illustrations} from './menu/art.js';
import {validateTimeline,timelinePours,seconds,clock} from './timeline.js';
export const ACCENTS = {cream:"Kremowy",honey:"Miodowy",coral:"Terakota",rose:"Różowy",lime:"Pistacjowy",teal:"Morski",sky:"Błękitny",lavender:"Lawendowy"};
export const LEGACY_ACCENTS = {"pearl":"cream","yellow":"honey","orange":"coral","red":"rose","burgundy":"rose","forest":"lime","blue":"sky","indigo":"lavender","plum":"lavender"};
export function resolveAccent(accent) {
  return Object.hasOwn(ACCENTS,accent) ? accent : Object.hasOwn(LEGACY_ACCENTS,accent) ? LEGACY_ACCENTS[accent] : 'rose';
}
export const COFFEE_FIELDS = {roaster:'Palarnia',country:'Kraj pochodzenia',region:'Region',variety:'Odmiana',process:'Obróbka',roast:'Stopień palenia',tasting_notes:'Nuty smakowe'};
export function defaultAccent(coffeeId = 1) { return ['rose','lime','sky','honey','lavender'][(coffeeId-1) % 5] || 'rose'; }
export function coffeeInfo(data) {
  const accent = data.accent ?? 'rose';
  if (typeof accent !== 'string' || (!Object.hasOwn(ACCENTS,accent) && !Object.hasOwn(LEGACY_ACCENTS,accent))) throw Error('Wybierz kolor z dostępnej palety.');
  if (data.illustration !== undefined && data.illustration !== 'auto' &&
      (typeof data.illustration !== 'string' || !Object.hasOwn(illustrations,data.illustration))) throw Error('Wybierz ilustrację z biblioteki.');
  if (data.out_of_stock !== undefined && typeof data.out_of_stock !== 'boolean') throw Error('Dostępność kawy musi być wartością true lub false.');
  return {...(data.illustration !== undefined ? {illustration:data.illustration} : {}),
    ...(data.out_of_stock !== undefined ? {out_of_stock:data.out_of_stock} : {}),name:text(data.name,'Nazwa kawy',true,120),description:text(data.description ?? '','Opis',false,1000),accent,
    ...Object.fromEntries(Object.entries(COFFEE_FIELDS).map(([key,label]) => [key,text(data[key] ?? '',label,false,300)]))};
}
// Shared validation for the form, import and offline storage. No HTML is rendered from imports.
export function text(value, label, required = false, max = 300) {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim())) throw Error(`Sprawdź pole: ${label}.`);
  return value.trim();
}
function number(value, label, min, max) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) throw Error(`${label}: podaj liczbę od ${min} do ${max}.`);
  return value;
}
export const BREWERS = {pour_over:'Przelew / V60',aeropress:'AeroPress',french_press:'French press',cold_brew:'Cold brew',other:'Inna metoda'};
export function brewerType(recipe) {
  if (recipe.brewer) return recipe.brewer;
  const description = `${recipe.method || ''} ${recipe.dripper || ''}`.toLowerCase();
  if (/cold[\s-]*brew/u.test(description)) return 'cold_brew';
  if (/aero\s*press/u.test(description)) return 'aeropress';
  if (/french\s*press|cafeti[eè]re/u.test(description)) return 'french_press';
  return 'pour_over';
}
export function aeropressData(data={}) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('Nieprawidłowe dane AeroPress.');
  const position = data.position ?? 'standard';
  if (!['standard','inverted'].includes(position)) throw Error('Wybierz ułożenie AeroPressu.');
  return {position,press_start:text(data.press_start ?? '','Początek przeciskania',false,100),
    press_duration:text(data.press_duration ?? '','Czas przeciskania',false,100),dilution:number(data.dilution ?? 0,'Dolewka',0,10000)};
}
export function recipe(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('Nieprawidłowy przepis.');
  if (data.timeline !== undefined) {
    const timeline = validateTimeline(data.timeline);
    data = {...data,timeline,pours:timelinePours(timeline)};
  }
  const result = {volume:number(data.volume,'Woda',1,10000),dose:number(data.dose,'Kawa',.1,1000),temperature:number(data.temperature,'Temperatura',0,100)};
  for (const key of ['grind','dripper','method','duration','yield','notes']) result[key] = text(data[key] ?? '',key,false,key === 'notes' ? 10000 : 300);
  if (!Array.isArray(data.pours ?? []) || (data.pours?.length ?? 0) > 50) throw Error('Maksymalnie 50 zalań.');
  result.pours = (data.pours ?? []).map(p => ({time:text(p?.time,'Czas zalania',true,100),amount:number(p?.amount,'Dolej',.1,10000)}));
  if (result.pours.length && Math.abs(result.pours.reduce((sum,p) => sum+p.amount,0)-result.volume) > .01) throw Error('Suma zalań musi być równa ilości wody.');
  if (!Array.isArray(data.steps ?? []) || (data.steps?.length ?? 0) > 100) throw Error('Maksymalnie 100 kroków.');
  result.steps = (data.steps ?? []).map(s => text(s,'Krok',true,3000));
  if (data.title !== undefined) {const title=text(data.title,'Nazwa przepisu',false,120);if(title)result.title=title;}
  if (data.brewer !== undefined) {
    if (!Object.hasOwn(BREWERS,data.brewer)) throw Error('Nieznany sposób parzenia.');
    result.brewer = data.brewer;
  }
  if (data.aeropress !== undefined) {
    if (brewerType(data) !== 'aeropress') throw Error('Pola AeroPress wymagają metody AeroPress.');
    result.aeropress = aeropressData(data.aeropress);
    if (data.timeline !== undefined) {
      const presses = data.timeline.filter(s => s.action === 'press');
      result.aeropress.press_start = presses[0]?.start || '';
      result.aeropress.press_duration = presses.length === 1 && presses[0].end ? clock(seconds(presses[0].end)-seconds(presses[0].start)) : '';
      result.aeropress.dilution = data.timeline.filter(s => s.action === 'dilute').reduce((n,s) => n+s.amount,0);
      if (result.aeropress.dilution > 10000) throw Error('Dolewka: maksymalnie 10000 g.');
    }
  }
  if (data.timeline !== undefined) result.timeline = data.timeline;
  return result;
}
export function coffee(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('Nieprawidłowa kawa.');
  if (!Array.isArray(data.recipes ?? []) || (data.recipes?.length ?? 0) > 100) throw Error('Maksymalnie 100 przepisów na kawę.');
  return {...coffeeInfo(data),recipes:(data.recipes ?? []).map(recipe)};
}
export function parseImport(source, selectedName = '') {
  if (typeof source !== 'string' || new TextEncoder().encode(source).length > 1500000) throw Error('Plik może mieć najwyżej 1,5 MB.');
  let value;
  const fenced = source.match(/```json\s*\n([\s\S]*?)\n```/i);
  if (fenced || /^[\s]*[\[{]/.test(source)) {
    try { value = JSON.parse(fenced ? fenced[1] : source); } catch { throw Error('Niepoprawny JSON. Sprawdź przecinki i cudzysłowy.'); }
  } else value = parseMarkdown(source, selectedName);
  if (Array.isArray(value)) value = {coffees:value};
  if (value && Array.isArray(value.recipes) && !value.name && !value.coffees) {
    if (!selectedName) throw Error('Otwórz kawę, do której chcesz dodać przepisy, albo podaj obiekt coffees.');
    value = {coffees:[{name:selectedName,recipes:value.recipes}]};
  } else if (value?.name) value = {coffees:[value]};
  if (!Array.isArray(value?.coffees) || !value.coffees.length || value.coffees.length > 1000) throw Error('Podaj niepustą tablicę coffees.');
  return value.coffees.map(coffee);
}
function parseMarkdown(source, selectedName) {
  const coffees = [];
  let current, r, section = '';
  const numeric = value => Number(value.replace(',','.').replace(/\s*(?:g|ml|°c)\s*$/i,''));
  const coffeeFields = {'brak kawy':'out_of_stock','opis':'description','kolor':'accent','ilustracja':'illustration','palarnia':'roaster','kraj':'country','kraj pochodzenia':'country','region':'region','odmiana':'variety','obróbka':'process','palenie':'roast','stopień palenia':'roast','nuty':'tasting_notes','nuty smakowe':'tasting_notes'};
  const fields = {'kawa':'dose','temperatura':'temperature','mielenie':'grind','dripper':'dripper','metoda':'method','czas':'duration','napar':'yield','sposób parzenia':'brewer','nazwa':'title'};
  for (let raw of source.replace(/\r/g,'').split('\n')) {
    const line = raw.trim();
    if (!line || /^<!--.*-->$/.test(line)) continue;
    let match;
    if ((match = line.match(/^# Kawa:\s*(.+)$/i))) { current = {name:match[1],description:'',recipes:[]}; coffees.push(current); r = null; section = ''; }
    else if ((match = line.match(/^## Przepis:\s*([\d.,]+)\s*ml$/i))) {
      if (!current && selectedName) { current = {name:selectedName,description:'',recipes:[]}; coffees.push(current); }
      if (!current) throw Error('Markdown musi zaczynać się od # Kawa: nazwa.');
      r = {volume:numeric(match[1]),pours:[],steps:[],notes:''}; current.recipes.push(r); section = '';
    } else if ((match = line.match(/^### (Zalania|Oś czasu|Przygotowanie|Uwagi)$/i))) section = match[1].toLowerCase();
    else if (current && !r && (match = line.match(/^([^:]+):\s*(.*)$/))) {
      const key = coffeeFields[match[1].toLowerCase()];
      if (!key) throw Error(`Nieznane pole kawy: ${match[1]}.`);
      if (key === 'out_of_stock' && !['true','false'].includes(match[2])) throw Error('Brak kawy: użyj true lub false.');
      current[key] = key === 'out_of_stock' ? match[2] === 'true' : match[2];
    }
    else if (r && section === 'oś czasu') {
      r.timeline ||= [];
      if (/^\|?\s*(Od|:?-{2,})/i.test(line)) continue;
      const cells = line.replace(/^\|/,'').replace(/\|$/,'').split('|').map(c => c.trim());
      if (cells.length !== 5) throw Error('Oś czasu: Od | Do | Działanie | Ilość (g) | Opis.');
      r.timeline.push({start:cells[0],end:cells[1],action:cells[2],amount:numeric(cells[3]),detail:cells[4]});
    }
    else if (r && section === 'zalania') {
      if (/^\|?\s*(Czas|:?-{2,})/i.test(line)) continue;
      const cells = line.replace(/^\|/,'').replace(/\|$/,'').split('|').map(c => c.trim());
      if (cells.length !== 2) throw Error('Zalania: użyj tabeli Czas | Dolej (g).');
      r.pours.push({time:cells[0],amount:numeric(cells[1])});
    } else if (r && section === 'przygotowanie') r.steps.push(line.replace(/^(?:\d+[.)]|[-*])\s+/,''));
    else if (r && section === 'uwagi') r.notes += (r.notes ? '\n' : '') + line;
    else if (r && (match = line.match(/^([^:]+):\s*(.*)$/))) {
      const key = fields[match[1].toLowerCase()];
      const aeroFields = {'ułożenie':'position','przeciskanie od':'press_start','czas przeciskania':'press_duration','dolewka':'dilution'};
      if (aeroFields[match[1].toLowerCase()]) {
        const field = aeroFields[match[1].toLowerCase()];
        r.aeropress ||= {}; r.aeropress[field] = field === 'dilution' ? numeric(match[2]) : match[2];
        continue;
      }
      if (!key) throw Error(`Nieznane pole Markdown: ${match[1]}.`);
      r[key] = ['dose','temperature'].includes(key) ? numeric(match[2]) : match[2];
    } else throw Error(`Nieznana linia Markdown: ${line.slice(0,70)}`);
  }
  return {coffees};
}
export function id() { const bytes = crypto.getRandomValues(new Uint32Array(2)); return bytes[0] * 65536 + (bytes[1] & 65535) || 1; }
export function coffeeKey(name) { return name.normalize('NFKC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('pl'); }
export function removeCoffee(collection, coffeeId) {
  const coffee = collection.find(c => c.id === coffeeId);
  if (!coffee) throw Error('Ta kawa została już usunięta. Odśwież listę kaw.');
  const key = coffeeKey(coffee.name);
  // Import identifies coffee by its name. Remove every legacy duplicate of that coffee,
  // including its nested recipes, so a later import starts with an empty coffee.
  const removed = collection.filter(c => coffeeKey(c.name) === key);
  const remaining = collection.filter(c => coffeeKey(c.name) !== key);
  collection.splice(0,collection.length,...remaining);
  return {coffees:removed.length,recipes:removed.reduce((sum,c) => sum+c.recipes.length,0)};
}
export function mergeImport(existing, incoming) {
  const result = structuredClone(existing);
  const summary = {coffees:0,recipes:0,skipped:0,updated:0};
  for (const item of incoming) {
    let target = result.find(c => coffeeKey(c.name) === coffeeKey(item.name));
    if (!target) { target = {...coffeeInfo(item),id:id(),recipes:[]}; result.push(target); summary.coffees++; }
    else {
      let updated = false;
      // Imports fill missing facts, never replace a chosen accent or existing facts.
      for (const key of ['description',...Object.keys(COFFEE_FIELDS)]) {
        if (!target[key] && item[key]) { target[key] = item[key]; updated = true; }
      }
      if (updated) summary.updated++;
    }
    for (const r of item.recipes) {
      if (target.recipes.some(old => JSON.stringify(recipe(old)) === JSON.stringify(r))) { summary.skipped++; continue; }
      target.recipes.push({...r,id:id()}); summary.recipes++;
    }
  }
  if (result.length > 1000 || result.some(c => c.recipes.length > 100)) throw Error('Limit: 1000 kaw i 100 przepisów na kawę.');
  return {coffees:result,summary};
}

// Compare-and-swap reconciliation for delayed responses from another tab.
export function reconcileSyncedState(current,sent,remote) {
  if (!current) return null;
  if (current.changeId === sent.changeId) return {...current,...remote,dirty:false,changeId:crypto.randomUUID(),pendingLabel:''};
  if (sent.dirty && current.dirty && current.revision === sent.revision) return {...current,revision:remote.revision};
  return current;
}
