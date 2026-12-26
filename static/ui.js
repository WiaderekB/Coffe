import {glide,reveal} from './motion.js';
import {BREWERS,brewerType} from './core.js';
export function matchesCoffee(coffee,query) {
  const normalise=value=>String(value || '').normalize('NFD').replace(/\p{M}/gu,'').replace(/ł/g,'l').replace(/Ł/g,'L').toLocaleLowerCase('pl');
  const haystack=normalise([coffee.name,coffee.roaster,coffee.country,coffee.region,coffee.tasting_notes,...(coffee.recipes || []).flatMap(r=>[r.title,r.method,BREWERS[brewerType(r)]])].join(' '));
  return normalise(query).trim().split(/\s+/).every(word=>haystack.includes(word));
}
export function viewContent(coffees,memory,status,events) {
  const visibleStatus=['loading','saved','syncing','pending'].includes(status) ? 'quiet' : status;
  return JSON.stringify([coffees,memory?.grinders,memory?.conflict,visibleStatus,events]);
}

// Only the heading, coffee facts and variant labels determine the page structure.
export function coffeeLayout({recipes,out_of_stock,...details}) {
  return JSON.stringify([details,recipes.map(r => [r.id,r.title,r.volume,r.method,brewerType(r)])]);
}

// Fast sync cycles should not briefly resize the header or a grinder sheet.
// Only transient labels wait. Values, errors and confirmations are immediate.
export function settledStatus(show,schedule=setTimeout,cancel=clearTimeout) {
  let latest, visible, timer;
  return status => {
    if (latest === status) return;
    latest = status;
    cancel(timer);
    if (visible === status) return;
    const publish = () => {visible = status; show(status);};
    if (status === 'pending' || status === 'syncing') timer = schedule(publish,250);
    else publish();
  };
}
// Latest setting wins; writes remain ordered even when storage is slow.
export function latestWriter(write,onError=()=>{}) {
  let pending=null,running=null;
  return value=>{
    pending=value;
    if (!running) running=(async()=>{
      while (pending !== null) {
        const next=pending;pending=null;
        try {await write(next);} catch(error) {onError(error);}
      }
    })().finally(()=>{running=null;});
    return running;
  };
}
function incomplete(field) {
  return !field.disabled && field.willValidate &&
    (!field.validity.valid || (field.required && !field.value.trim()));
}
export function wizardReady(fields) {
  return !Array.from(fields).some(incomplete);
}

export function fieldHint(input) {
  if (input.validity.customError) return input.validationMessage;
  if (input.validity.badInput) return 'Wpisz liczbę';
  if (input.validity.patternMismatch) return 'Podaj czas w formacie m:ss lub h:mm:ss';
  if (input.validity.rangeOverflow || input.validity.rangeUnderflow) {
    const unit = input.name === 'temperature' ? '°C' : 'g';
    return `Podaj wartość od ${input.min.replace('.',',')} do ${input.max} ${unit}`;
  }
  return ({
    name:'Wpisz nazwę kawy',volume:'Podaj ilość wody',dose:'Podaj ilość kawy',temperature:'Ustaw temperaturę',
    'grinder-custom':'Wpisz model młynka','grinder-setting':'Wybierz ustawienie młynka',
    'pour-amount':'Podaj ilość wody','pour-time':'Podaj czas zalania','action-start':'Podaj czas rozpoczęcia',
    'action-amount':'Podaj ilość wody','action-detail':'Opisz działanie'
  })[input.name] || 'Sprawdź wartość pola';
}

export function mountWizard(form,steps,initialStep) {
  const error=form.querySelector('.error'),actions=form.querySelector('.form-actions');
  const submit=actions.querySelector('[type="submit"]');
  const cancel=actions.querySelector('[data-action="cancel"]');
  const hint=document.createElement('button');
  hint.type='button';
  hint.className='wizard-hint';
  hint.id='wizard-hint';
  hint.setAttribute('aria-live','polite');
  actions.prepend(hint);
  const nav=document.createElement('nav');nav.className='wizard-nav';nav.setAttribute('aria-label','Kroki kreatora');
  const pages=steps.map((step,index)=>{
    const page=document.createElement('section');page.className='wizard-page';page.setAttribute('aria-label',step.title);
    page.append(...step.nodes.filter(Boolean));
    const button=document.createElement('button');button.type='button';button.textContent=step.title;button.onclick=()=>go(index);nav.append(button);
    if (step.id) button.dataset.step=step.id;
    return page;
  });
  const back=document.createElement('button');back.type='button';back.className='button subtle wizard-back';back.textContent='Wstecz';
  const next=document.createElement('button');next.type='button';next.className='button wizard-next';next.textContent='Dalej';
  submit.before(back,next);
  form.noValidate=true;
  form.replaceChildren(nav,...pages,error,actions);
  let current=Number.isInteger(initialStep) && pages[initialStep] ? initialStep : Math.max(0,steps.findIndex(step => step.id === initialStep));
  let problem;
  hint.onclick=()=>{if(problem)showProblem(problem);};
  function refreshSave() {
    if (submit.hasAttribute('aria-busy')) return;
    const issues=Array.from(form.elements).filter(incomplete);
    problem=issues[0];
    const index=problem ? pages.indexOf(problem.closest('.wizard-page')) : -1;
    submit.disabled=!!problem;
    hint.hidden=!problem;
    const message=problem ? (index!==current && index>=0 ? steps[index].title+' · ' : '')+fieldHint(problem) : '';
    if (hint.textContent!==message) hint.textContent=message;
    for (const field of form.querySelectorAll('[aria-describedby="wizard-hint"]')) {
      if (field!==problem) { field.removeAttribute('aria-describedby');field.removeAttribute('aria-invalid'); }
    }
    if (problem) problem.setAttribute('aria-describedby','wizard-hint');
    [...nav.children].forEach((button,i)=>{
      const pending=issues.some(field=>pages[i].contains(field));
      button.classList.toggle('needs-value',pending);
      button.setAttribute('aria-label',steps[i].title+(pending ? ', do uzupełnienia' : ''));
    });
    next.classList.toggle('subtle',!submit.disabled);
  }
  function display(index,focus=true) {
    const previous=current;
    form.wizardStep=current=index;
    pages.forEach((page,i)=>page.hidden=i!==index);
    [...nav.children].forEach((button,i)=>{if(i===index)button.setAttribute('aria-current','step');else button.removeAttribute('aria-current');});
    back.hidden=index===0;cancel.hidden=index>0;next.hidden=index===pages.length-1;
    refreshSave();
    const remove=actions.querySelector('[data-delete]');if(remove)remove.hidden=index!==pages.length-1;
    error.textContent='';const surface=form.closest('[data-editor-surface]');if(surface?.tagName==='DIALOG')surface.scrollTop=0;else window.scrollTo(0,0);
    const selected=nav.children[index];
    if(focus)selected.focus({preventScroll:true});
    nav.scrollLeft=selected.offsetLeft-(nav.clientWidth-selected.offsetWidth)/2;
    if(index!==previous) {
      glide(nav.children[previous],nav.children[index]);
      if(focus)reveal(pages[index],Math.sign(index-previous));
    }
  }
  function showProblem(input) {
    const index=pages.indexOf(input.closest('.wizard-page'));
    if (index!==current) display(index,false);
    input.closest('details')?.setAttribute('open','');
    input.setAttribute('aria-invalid','true');
    input.focus({preventScroll:true});
    input.scrollIntoView({block:'center'});
  }
  function validate(index) {
    const invalid=Array.from(pages[index].querySelectorAll('input,select,textarea')).find(incomplete);
    if (!invalid) return true;
    showProblem(invalid);
    return false;
  }
  function go(index) {
    if(index>current) {
      for(let i=0;i<index;i++)if(!validate(i))return;
      try {form.beforeWizardNext?.(current,index);} catch(e){error.textContent=e.message;error.scrollIntoView({block:'nearest'});return;}
    }
    display(index);
  }
  back.onclick=()=>go(current-1);next.onclick=()=>go(current+1);
  form.addEventListener('input',refreshSave);
  form.addEventListener('change',refreshSave);
  // Method changes and adding/removing a row can change required fields without an input event.
  form.addEventListener('click',event=>{
    if (event.target.closest('button[type="button"]')) refreshSave();
  });
  form.addEventListener('keydown',event=>{
    if (event.key==='Enter' && !event.isComposing && event.target.tagName==='INPUT' && !next.hidden) {
      event.preventDefault();
      next.click();
    }
  });
  form.addEventListener('submit',event=>{
    if(submit.disabled){event.preventDefault();event.stopImmediatePropagation();return;}
    for(let i=0;i<pages.length;i++)if(!validate(i)){event.preventDefault();event.stopImmediatePropagation();return;}
  },true);
  display(current,false);
}
