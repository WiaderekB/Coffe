// Recipe text stays compatible with existing imports. Only compare explicit model + setting.
export function grinderKey(name) {
  return (grinderProfile(name)?.name || name).normalize('NFKC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('pl');
}
// The model is the stable link to recipe text and to a calibrated dial.
// A personal name can change without rewriting every historical recipe.
export function updateGrinders(items,name,{setting,create=false,label,remove=false}) {
  name = name.trim();
  const match = items.find(item => grinderKey(item.name) === grinderKey(name));
  if (match && create) throw Error('Ten młynek już istnieje. Wybierz go na liście.');
  if (!match && (remove || label !== undefined)) throw Error('Tego młynka nie ma już w pamięci.');
  if (remove) return items.filter(item => item !== match);
  const updated = {...match,name:match?.name || name,setting:(setting ?? match?.setting ?? '').trim()};
  if (!name || name.length>120 || !updated.setting || updated.setting.length>180) throw Error('Podaj model młynka i jego ustawienie.');
  if (label !== undefined) {
    const value = label.trim();
    if (value.length>120) throw Error('Nazwa może mieć do 120 znaków.');
    if (value && value !== updated.name) updated.label = value;
    else delete updated.label;
  }
  const key = grinderKey(updated.label || updated.name);
  if (items.some(item => item!==match && [item.name,item.label].some(n => n && grinderKey(n)===key))) {
    throw Error('Ta nazwa jest już zajęta przez inny młynek.');
  }
  if (!match && items.length>=20) throw Error('Maksymalnie 20 młynków.');
  return match ? items.map(item => item===match ? updated : item) : [...items,updated];
}

export function parseGrind(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  let match = value.trim().match(/^(.+?)\s*[·:]\s*(.+)$/u);
  if (!match) match = value.trim().match(/^(.+?)\s+(\d+(?:[.,]\d+)?\s+klik(?:ów|ow|i)?\b.*)$/iu);
  if (!match || !match[1].trim() || !match[2].trim()) return null;
  return {name:match[1].trim(),setting:match[2].trim()};
}
export function clickSetting(setting) {
  const match = setting.match(/^(\d+)\s+(klik(?:ów|ow|i)?)(\b.*)$/iu);
  if (!match || Number(match[1]) > 1000) return null;
  return {value:Number(match[1]),suffix:' '+match[2]+match[3]};
}
function settingKey(value) {
  return value.normalize('NFKC').toLocaleLowerCase('pl').normalize('NFD').replace(/\p{Diacritic}/gu,'')
    .replace(/\bklik(?:ow|i)?\b/gu,'klik').replace(/\s+/gu,' ').trim().replace(/^(\d+)/u,n => String(Number(n)));
}
export function grinderStatus(grind,items=[]) {
  const target = parseGrind(grind);
  if (!target) return {kind:'unknown',target:null,current:null};
  const current = items.find(item => grinderKey(item.name) === grinderKey(target.name));
  if (!current) return {kind:'unknown',target,current:null};
  const scale = grinderScale(target.name,target.setting), actual = grinderScale(target.name,current.setting);
  const matches = scale?.type === 'stepped' ? scale.value !== null && actual?.value != null && scale.value === actual.value : settingKey(current.setting) === settingKey(target.setting);
  return {kind:matches ? 'ok' : 'warning',target,current};
}

let profiles = [];
export function configureGrinders(config) {
  const items = config.grinders;
  if (!Array.isArray(items) || items.length > 100) throw Error('Sprawdź listę grinders w config.json.');
  for (const p of items) {
    const scale = p?.scale;
    if (typeof p?.name !== 'string' || !p.name.trim() || p.name.length > 120 || !Array.isArray(p.aliases || []) || !(p.aliases || []).every(a => typeof a === 'string' && a.trim() && a.length <= 120) ||
      !scale || !['clicks','stepped'].includes(scale.type) || !Number.isInteger(scale.min) || !Number.isInteger(scale.max) || scale.min < 0 || scale.max <= scale.min || scale.max > 1000 ||
      (scale.type === 'stepped' && (!Number.isInteger(scale.subdivisions) || scale.subdivisions < 1 || scale.subdivisions > 10)) ||
      (scale.type === 'clicks' && scale.suffix !== undefined && typeof scale.suffix !== 'string')) throw Error('Nieprawidłowa skala młynka w config.json.');
  }
  const used = new Map();
  items.forEach((p,index) => {
    for (const name of [p.name,...(p.aliases || [])]) {
      const key = name.normalize('NFKC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('pl');
      if (used.has(key) && used.get(key) !== index) throw Error('Powtórzona nazwa młynka w config.json.');
      used.set(key,index);
    }
  });
  profiles = items;
}
export function grinderProfile(name) {
  const key = name.normalize('NFKC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('pl');
  return profiles.find(p => [p.name,...(p.aliases || [])].some(alias => alias.normalize('NFKC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('pl') === key));
}
export function grinderScale(name,setting='') {
  const profile = grinderProfile(name);
  if (profile?.scale.type === 'stepped') {
    const {min,max,subdivisions} = profile.scale;
    const options = Array.from({length:(max-min)*subdivisions+1},(_,index) => {
      const whole = min + Math.floor(index/subdivisions), part = index%subdivisions;
      return {value:index,setting:String(whole)+(part ? ` + ${part}` : '')};
    });
    const match = setting.trim().match(/^(\d+)(?:\s*\+\s*(\d+)|[.,](\d+))?$/u);
    const part = match ? Number(match[2] || match[3] || 0) : 0;
    const index = match && Number(match[1]) >= min && Number(match[1]) <= max && part < subdivisions ? (Number(match[1])-min)*subdivisions+part : null;
    const value = index !== null && index >= 0 && index < options.length ? index : null;
    return {type:'stepped',min:0,max:options.length-1,value,options,format:n => options[n]?.setting};
  }
  const clicks = clickSetting(setting);
  if (clicks || (!setting && profile?.scale.type === 'clicks')) {
    const suffix = clicks?.suffix || profile.scale.suffix || ' klików';
    return {type:'clicks',min:profile?.scale.min ?? 0,max:profile?.scale.max ?? 1000,value:clicks?.value ?? null,suffix,format:n => n+suffix};
  }
  return null;
}
