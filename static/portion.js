import {dialInput,updateDial} from './dial.js';
import {icon} from './navigation.js';
import {reveal} from './motion.js';

const number = new Intl.NumberFormat('pl-PL',{maximumFractionDigits:2});
const ratio = new Intl.NumberFormat('pl-PL',{maximumFractionDigits:1});

export function waterChoices(brewer) {
  switch (brewer) {
    case 'aeropress': return [150,180,200,250];
    case 'french_press': return [300,500,750,1000];
    case 'cold_brew': return [500,750,1000,1500];
    default: return [200,250,300,500];
  }
}

// Keep the scale on whole degrees and half grams. Insert a tick for an
// exact value from the keyboard or an import, without rounding that recipe.
export function measureScale(name,value,cold=false) {
  const isDose=name==='dose';
  const step=isDose ? .5 : 1, min=isDose ? .1 : 0, max=isDose ? 1000 : 100;
  const extra=value!=null && value!==min && value%step!==0 ? value : null;
  const index=extra==null ? Infinity : Math.ceil(extra/step);
  const read=n=>n===index ? extra : n===0 ? min : (n>index ? n-1 : n)*step;
  return {
    type:'measure',unit:isDose?'g':'°C',min:0,max:max/step+Number(extra!=null),
    pitch:isDose ? 64 : 48,extra,read,format:n=>number.format(read(n)),
    suggested:isDose ? (cold ? 50 : 15)/step : cold ? 4 : 91,
    value:value==null ? null : value===min ? 0 : Math.ceil(value/step)
  };
}

const valid=input=>input.value!=='' && input.validity.valid ? input.valueAsNumber : null;
export function proportion(water,dose) {
  return water>0 && dose>0 ? '1:'+ratio.format(water/dose) : '';
}

export function portionDefaults(brewer, water) {
  const cold = brewer === 'cold_brew';
  // The explicitly accepted dose follows the chosen water quantity.
  return {dose:Math.max(.5,Math.round(water * (cold ? .1 : .06) * 2) / 2),temperature:cold ? 4 : 91};
}

export function portionEditor(form,haptic) {
  const {volume,dose,temperature,brewer}=form.elements;
  const box=document.createElement('div');
  box.className='portion wizard-wide';
  const output=document.createElement('output');
  output.className='portion-ratio';
  function updateRatio() {
    const text=proportion(valid(volume),valid(dose));
    if (text===output.value) return;
    output.value=text;
    if (text) reveal(output,0,140);
  }
  function choose(input,value) {
    if (input.value!=='' && input.valueAsNumber===value) return;
    input.value=String(value);
    input.dispatchEvent(new Event('input',{bubbles:true}));
    input.dispatchEvent(new Event('change',{bubbles:true}));
    haptic();
  }
  function row(input,symbol,title,unit) {
    const section=document.createElement('div');
    section.className='measure';
    const label=input.closest('label');
    label.innerHTML=icon(symbol)+'<span>'+title+'</span><span class="measure-value"><small>'+unit+'</small></span>';
    label.lastChild.prepend(input);
    input.placeholder='Wpisz';
    input.addEventListener('focus',()=>input.select());
    section.append(label);
    box.append(section);
    return section;
  }
  const water=row(volume,'water','Woda','g');
  const presets=document.createElement('div');
  presets.className='water-choices';
  water.append(presets);
  function selectedWater() {
    for (const button of presets.children) {
      button.setAttribute('aria-pressed',String(Number(button.value)===valid(volume)));
    }
    updateRatio();
  }
  function options() {
    presets.replaceChildren(...waterChoices(brewer.value).map(amount=>{
      const button=document.createElement('button');
      button.type='button';
      button.value=amount;
      button.textContent=number.format(amount)+' g';
      button.onclick=()=>choose(volume,amount);
      return button;
    }));
    selectedWater();
  }
  volume.addEventListener('input',selectedWater);
  brewer.addEventListener('change',options);
  options();

  function addScale(input,symbol,title,unit) {
    const section=row(input,symbol,title,unit);
    section.insertAdjacentHTML('beforeend',dialInput(input.name+'-dial',null,'Skala · '+title));
    const dial=section.querySelector('[type=range]');
    const readout=section.querySelector('.measure-value');
    let scale,committing=false;
    function preview(index) {
      if (index===null) delete readout.dataset.preview;
      else readout.dataset.preview=scale.format(index);
    }
    function sync() {
      // Keep an extra fractional tick in place for the whole gesture.
      if (committing) return;
      scale=measureScale(input.name,valid(input),brewer.value==='cold_brew');
      if (input===dose && valid(volume) && scale.value===null) scale.suggested=portionDefaults(brewer.value,valid(volume)).dose*2;
      scale.preview=preview;
      updateDial(dial,scale,scale.value);
    }
    dial.addEventListener('input',()=>{
      committing=true;
      choose(input,scale.read(Number(dial.value)));
      committing=false;
    });
    if (input===dose) volume.addEventListener('input',sync);
    input.addEventListener('input',sync);
    brewer.addEventListener('change',sync);
    sync();
  }
  addScale(dose,'bean','Kawa','g');
  addScale(temperature,'heat','Temperatura','°C');
  dose.addEventListener('input',updateRatio);
  const summary=document.createElement('div');
  summary.className='measure-summary';
  summary.append('Proporcja',output);
  const accept=document.createElement('button');
  accept.type='button';
  accept.className='button subtle accept-portion';
  function suggest() {
    const water=valid(volume);
    const defaults=portionDefaults(brewer.value,water);
    const values=[];
    if (!dose.value && !dose.validity.badInput) values.push(number.format(defaults.dose)+' g');
    if (!temperature.value && !temperature.validity.badInput) values.push(defaults.temperature+'°C');
    accept.hidden=!water || !values.length;
    accept.textContent='Użyj '+values.join(' i ');
  }
  accept.onclick=()=>{
    const defaults=portionDefaults(brewer.value,valid(volume));
    for (const input of [dose,temperature]) {
      if (!input.value && !input.validity.badInput) choose(input,defaults[input.name]);
    }
  };
  for (const input of [volume,dose,temperature]) input.addEventListener('input',suggest);
  brewer.addEventListener('change',suggest);
  suggest();
  box.append(accept,summary);
  return box;
}
