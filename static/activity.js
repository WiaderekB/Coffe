export const FORTNIGHT = 14 * 24 * 60 * 60 * 1000;
export function recentBrews(events,now=Date.now()) {
  const counts = new Map(), seen = new Set();
  for (const event of events || []) {
    if (seen.has(event.id) || event.at < now-FORTNIGHT || event.at > now) continue;
    seen.add(event.id); counts.set(event.coffee_id,(counts.get(event.coffee_id) || 0)+1);
  }
  return counts;
}
export function sortCoffees(coffees,events,now=Date.now()) {
  const counts = recentBrews(events,now);
  return [...coffees].sort((a,b) => Number(!!a.out_of_stock)-Number(!!b.out_of_stock) || (counts.get(b.id)||0)-(counts.get(a.id)||0) || a.name.localeCompare(b.name,'pl'));
}
// Rendering and switching recipe variants do not restart a coffee visit.
export function createVisitTracker({record,delay=60000,now=()=>performance.now(),schedule=setTimeout,cancel=clearTimeout}) {
  let coffeeId=null, timer=null, counted=false, started=0;
  return function update(id,visible=true) {
    if (id !== coffeeId) {coffeeId=id;counted=false;cancel(timer);timer=null;}
    if (!visible || !id) {cancel(timer);timer=null;return;}
    if (counted || timer !== null) return;
    started=now();
    timer=schedule(() => {
      timer=null;
      if (now()-started < delay) return;
      counted=true;void record(coffeeId);
    },delay);
  };
}
