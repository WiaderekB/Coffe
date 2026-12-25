import {artwork, gallery, illustrationFor, illustrations} from './menu/art.js';
import {resolveAccent} from './core.js';
import {reveal} from './motion.js';

export function illustrationPicker(form, coffee) {
  const box = document.createElement('div');
  box.innerHTML = `
    <input type="hidden" name="illustration">
    <span id="art-label">Ilustracja</span>
    <button type="button" class="art-toggle" aria-controls="art-gallery" aria-expanded="false" aria-labelledby="art-label art-value">
      <span class="art-copy"><strong aria-hidden="true"></strong><span id="art-value"></span></span>
      <span class="art-preview"></span>
    </button>
    <div id="art-gallery" role="group" aria-labelledby="art-label" hidden></div>`;
  const field = box.querySelector('input');
  const trigger = box.querySelector('.art-toggle');
  const panel = box.querySelector('#art-gallery');
  const name = trigger.querySelector('#art-value');
  const preview = trigger.querySelector('.art-preview');
  const title = trigger.querySelector('strong');
  const coffeeName = form.elements.name;
  const updateTitle = () => { title.textContent=coffeeName.value.trim() || 'Nowa kawa'; };
  coffeeName.addEventListener('input',updateTitle);
  updateTitle();
  const notes = form.elements.tasting_notes;
  field.value = coffee.illustration || 'auto';

  function refresh() {
    box.className = 'illustration-picker wizard-wide coffee-accent-' + resolveAccent(form.elements.accent.value);
    const auto = illustrationFor({tasting_notes:notes.value});
    const id = field.value === 'auto' ? auto : field.value;
    if (preview.dataset.art !== id) {
      preview.dataset.art = id;
      preview.replaceChildren(artwork(id));
    }
    name.textContent = (field.value === 'auto' ? 'Auto · ' : '') + illustrations[id];
    const reset = panel.querySelector('.art-auto');
    if (reset) {
      reset.hidden = field.value === 'auto';
      if (!reset.hidden) reset.replaceChildren(artwork(auto),'Automatycznie');
    }
    for (const option of panel.querySelectorAll('.art-choice')) {
      option.setAttribute('aria-pressed',String(field.value === option.value));
    }
  }

  function expand(open) {
    panel.hidden = !open;
    trigger.setAttribute('aria-expanded',String(open));
    if (open) reveal(panel);
    else trigger.focus({preventScroll:true});
    trigger.scrollIntoView({block:open ? 'start' : 'nearest'});
  }

  function choice(key, label) {
    const button = document.createElement('button');
    button.type = 'button';
    button.value = key;
    button.className = key === 'auto' ? 'art-auto' : 'art-choice';
    if (key !== 'auto') button.append(artwork(key), label);
    button.onclick = () => {
      field.value = key;
      refresh();
      expand(false);
      reveal(preview);
    };
    return button;
  }

  trigger.onclick = () => {
    if (!panel.childElementCount) {
      panel.append(choice('auto'));
      for (const [title, options] of Object.entries(gallery)) {
        const group = document.createElement('fieldset');
        group.style.setProperty('--choices',Math.min(8,Object.keys(options).length));
        const legend = document.createElement('legend');
        legend.textContent = title;
        group.append(legend,...Object.entries(options).map(([key,label])=>choice(key,label)));
        panel.append(group);
      }
      refresh();
    }
    expand(panel.hidden);
  };
  box.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !panel.hidden) {
      event.stopPropagation();
      expand(false);
    }
  });
  form.addEventListener('change', event => { if (event.target.name === 'accent') refresh(); });
  notes.addEventListener('input',refresh);
  refresh();
  return box;
}
