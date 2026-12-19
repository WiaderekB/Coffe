import {brewerType} from './core.js';
import {ACTIONS,seconds,timelineForRecipe,rangeSeparator} from './timeline.js';

export const COUNTDOWN = 5;
const fmt = new Intl.NumberFormat('pl-PL',{maximumFractionDigits:2});
const grams = amount => fmt.format(amount) + ' g';
function duration(text) {
  const values = (text || '').trim().split(rangeSeparator).map(s => {
    const time = seconds(s);
    if (time !== null) return time;
    const match = /^(?:(\d+)\s*h\s*)?(?:(\d+)\s*min\s*)?(?:(\d+)\s*s)?$/i.exec(s);
    return match && s ? (+match[1]||0)*3600+(+match[2]||0)*60+(+match[3]||0) : null;
  });
  const [min,max=min] = values;
  return values.length <= 2 && min > 0 && max >= min ? {min,max} : null;
}

function instruction({action,amount,detail},type,pour,total) {
  let title = ACTIONS[action], hint = detail || '';
  if (action === 'pour') {
    title = (pour===1 ? 'Wlej ' : 'Dolej ')+grams(amount);
    return {action,title,hint,amount,total,target:pour===1?'':'Łącznie '+grams(total)};
  }
  if (action === 'dilute') return {action,title:'Dolej '+grams(amount),hint,amount};
  if (action === 'press' && type === 'french_press') title = 'Opuść tłok';
  if (action === 'other') {title=detail;hint='';}
  return {action,title,hint};
}

// Interpret a snapshot. Never add waits to the user's recipe or guess a pour rate.
export function brewPlan(recipe) {
  const type = brewerType(recipe);
  const target = duration(recipe.duration);
  const rows = timelineForRecipe(recipe).map(row=>({...row,start:seconds(row.start),end:seconds(row.end)}));
  const timed = rows.length && rows.every(a=>a.start!==null && (a.end===null || a.end>=a.start));
  if (timed) rows.sort((a,b)=>a.start-b.start);
  let pour=0,total=0;
  const actions = rows.map(row=>{
    if (row.action === 'pour') {pour++;total+=row.amount;}
    return {...instruction(row,type,pour,total),start:row.start,end:row.end};
  });
  const steps = [];
  function wait(start,end) {
    if (end>start) steps.push({start,end,action:'wait',title:'Poczekaj',hint:''});
  }
  // Old recipes allow text in place of timestamps. Keep all instructions in order.
  if (!timed) {
    const manual = actions.length ? actions : (recipe.steps || []).map(detail=>instruction({action:'other',detail},type));
    if (manual.length) {
      for (const step of manual) steps.push({...step,start:null,end:null});
    } else {
      steps.push({action:'other',title:'Parzenie',hint:recipe.duration || '',start:0,end:target?.max ?? null});
    }
  } else {
    wait(0,actions[0].start);
    // Keep simultaneous instructions together, e.g. dilution and serving at 2:00.
    const groups = [];
    for (const item of actions) {
      const prev = groups.at(-1);
      if (prev?.start !== item.start) { groups.push(item); continue; }
      prev.hint = [prev.hint,item.title,item.hint].filter(Boolean).join(' · ');
      if (item.end != null) prev.end = Math.max(prev.end || 0,item.end);
    }
    groups.forEach((step,i)=>{
      const next = groups[i+1]?.start;
      const limit = next ?? (target?.min > step.start ? target.min : null);
      const end = step.end > step.start ? Math.min(step.end,next ?? Infinity) : limit;
      steps.push({...step,end});
      if (end != null && limit > end) wait(end,limit);
    });
    const last = steps.at(-1);
    // For a drawdown window prompt at its start and let the user finish early.
    if (target && target.max > target.min && last.end === target.min) {
      const title = type === 'pour_over' ? 'Zdejmij dripper' : 'Zakończ parzenie';
      const hint = type === 'pour_over' ? 'Gdy napar zacznie kapać' : '';
      steps.push({action:'finish',start:target.min,end:target.max,title,hint});
    }
  }
  return {steps};
}

// Elapsed time is derived from the origin, not the number of frames received.
// This also catches up after sleep without replaying expired instructions.
export function brewSession(plan,now=Date.now) {
  let phase='ready', paused=false, anchor=0, frozen=0, index=0;
  const {steps} = plan;
  function read() {
    let time = phase==='ready' || paused || phase==='done' ? frozen : (now()-anchor)/1000;
    if (phase==='countdown' && time>=0) phase='running';
    if (phase==='running') {
      while (steps[index].end != null && time>=steps[index].end) {
        if (index+1 < steps.length) index++;
        else {phase='done'; paused=false; time=frozen=steps[index].end; break;}
      }
    }
    const step = steps[index];
    // A final serving cue has a timestamp, but no duration. Waiting for the
    // user to confirm it must not extend the brew itself.
    if (phase==='running' && step.end==null && step.start>0) time=step.start;
    const remaining = phase==='countdown' ? -time : step.end == null ? null : Math.max(0,step.end-time);
    const duration = phase==='countdown' ? COUNTDOWN : step.end-step.start;
    const progress = phase==='done' ? 1 : remaining==null || duration<=0 ? 0 : Math.max(0,1-remaining/duration);
    return {phase,paused,index,step,time,remaining,progress};
  }
  function perform(command) {
    const state = read();
    if (command==='start') {
      index=0; paused=false; anchor=now()+COUNTDOWN*1000; phase='countdown';
    } else if (command==='reset') {
      phase='ready'; index=0; paused=false; frozen=0;
    } else if (phase==='running') {
      if (command==='pause') {
        if (paused) anchor=now()-frozen*1000;
        else frozen=state.time;
        paused=!paused;
      } else if (command==='done' || (command==='next' && index===steps.length-1)) {
        phase='done'; frozen=state.time; paused=false;
      } else if (command==='next' || command==='previous') {
        index=Math.max(0,index+(command==='next' ? 1 : -1));
        frozen=steps[index].start ?? state.time;
        anchor=now()-frozen*1000;
      }
    }
    return read();
  }
  return {read,perform};
}
