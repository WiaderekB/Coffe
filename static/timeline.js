export const ACTIONS = {pour:'Zalej wodą',stir:'Zamieszaj',wait:'Poczekaj',press:'Przeciskaj',dilute:'Dolej wody',filter:'Przefiltruj',serve:'Przelej napar',other:'Działanie'};
// Accept the current wording as well as ranges from older recipes and imports.
export const rangeSeparator = /\s*[\p{Pd}−→]\s*|\s+do\s+/iu;
export function seconds(value) {
  if (typeof value !== 'string' || !/^(?:[0-9]{1,3}:[0-5][0-9]:[0-5][0-9]|[0-9]{1,3}:[0-5][0-9])$/.test(value)) return null;
  const parts=value.split(':').map(Number);
  return parts.at(-2)*60+parts.at(-1)+(parts.length === 3 ? parts[0]*3600 : 0);
}
export function clock(value) {
  const tail=String(value%60).padStart(2,'0');
  return value >= 3600 ? `${Math.floor(value/3600)}:${String(Math.floor(value/60)%60).padStart(2,'0')}:${tail}` : `${Math.floor(value/60)}:${tail}`;
}
export function validateTimeline(value) {
  if (!Array.isArray(value) || value.length > 100) throw Error('Maksymalnie 100 działań.');
  return value.map(step => {
    if (!step || !Object.hasOwn(ACTIONS,step.action)) throw Error('Wybierz działanie.');
    const start = seconds(step.start), end = step.end ? seconds(step.end) : null;
    if (start === null || (step.end && (end === null || end < start))) throw Error('Podaj początek i koniec w formacie m:ss lub h:mm:ss.');
    const detail = step.detail ?? '';
    if (typeof detail !== 'string' || detail.length > 300 || (step.action === 'other' && !detail.trim())) throw Error('Uzupełnij opis działania (do 300 znaków).');
    const result = {start:clock(start),end:end === null ? '' : clock(end),action:step.action,detail:detail.trim()};
    if (['pour','dilute'].includes(step.action)) {
      if (typeof step.amount !== 'number' || !Number.isFinite(step.amount) || step.amount < .1 || step.amount > 10000) throw Error('Podaj ilość wody od 0,1 do 10000 g.');
      result.amount = step.amount;
    }
    return result;
  }).sort((a,b) => seconds(a.start)-seconds(b.start));
}
export function timelinePours(timeline) {
  return timeline.filter(s => s.action === 'pour').map(s => ({time:s.start+(s.end ? '–'+s.end : ''),amount:s.amount}));
}
// Older recipes retain their stored shape. Only known timings are converted for display.
export function timelineForRecipe(recipe) {
  if (recipe.timeline !== undefined) return recipe.timeline;
  const rows = [];
  for (const pour of recipe.pours || []) {
    const [start,end=''] = pour.time.split(rangeSeparator);
    if (seconds(start) !== null && (!end || seconds(end) !== null)) rows.push({start,end,action:'pour',amount:pour.amount,detail:''});
    else rows.push({start:'',end:'',action:'pour',amount:pour.amount,detail:pour.time});
  }
  const aero = recipe.aeropress;
  if (aero && seconds(aero.press_start) !== null) {
    const start = seconds(aero.press_start), duration = seconds(aero.press_duration);
    const last = rows.at(-1), previous = last && seconds(last.end);
    if (previous !== null && previous !== undefined && previous < start) rows.push({start:clock(previous),end:clock(start),action:'wait',detail:''});
    rows.push({start:clock(start),end:duration === null ? '' : clock(start+duration),action:'press',detail:''});
  }
  if (aero?.dilution) rows.push({start:rows.at(-1)?.end || '',end:'',action:'dilute',amount:aero.dilution,detail:''});
  return rows;
}
