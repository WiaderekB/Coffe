// Device-only state stays outside snapshots, exports, activity and guest menus.
const prefix = 'bloom:workspace:1:';
export function workspace(username, storage = () => globalThis.localStorage) {
  const scope = prefix + encodeURIComponent(username || '') + ':';
  function read(key) {
    try { return JSON.parse(storage().getItem(scope + key)); }
    catch { return null; }
  }
  function write(key, value) {
    try {
      if (value == null) storage().removeItem(scope + key);
      else storage().setItem(scope + key, JSON.stringify(value));
      return true;
    } catch { return false; }
  }
  function clear(start = '') {
    try {
      const db = storage();
      for (let i = db.length - 1; i >= 0; i--) {
        const key = db.key(i);
        if (key?.startsWith(scope + start)) db.removeItem(key);
      }
    } catch { /* Storage can be disabled by the browser. */ }
  }
  return {
    selection(coffee, explicit) {
      const find = id => coffee.recipes.find(recipe => recipe.id === id);
      return find(explicit) || find(read(coffee.id + ':last')) || coffee.recipes[0];
    },
    remember(coffeeId, recipeId) { write(coffeeId + ':last', recipeId); },
    draft(key) {
      const item = read(key);
      return item?.fields && Number.isInteger(item.step) ? item : null;
    },
    saveDraft:write,
    removeCoffee(id) { clear(id + ':'); },
    clear
  };
}

export function sameVersion(a, b) {
  // JSON returned by the server can have a different key order.
  const sorted = value => JSON.stringify(value, (key, item) =>
    item && typeof item === 'object' && !Array.isArray(item)
      ? Object.fromEntries(Object.keys(item).sort().map(k => [k, item[k]])) : item);
  return sorted(a) === sorted(b);
}

export function duplicateRecipe(source, siblings=[]) {
  const copy = structuredClone(source);
  delete copy.id;
  // Volume and technique already appear on the variant chip.
  const title = copy.title ? 'Kopia · ' + copy.title : 'Kopia';
  copy.title = title.slice(0,120);
  for (let i=2; siblings.some(r => r.title === copy.title); i++) {
    const suffix = ' ' + i;
    copy.title = title.slice(0,120-suffix.length) + suffix;
  }
  return copy;
}

// Persist raw values, including unfinished rows. Validation happens only when
// submitting. A clean wizard never creates a draft just by changing steps.
export function watchDraft(form, initial, readFields, save, warn) {
  const pristine = initial ? null : JSON.stringify(readFields());
  let last = pristine ?? JSON.stringify(readFields()), step = form.wizardStep;
  let active = !!initial, failed = false;
  function capture() {
    if (!form.isConnected) return;
    const fields = readFields();
    const snapshot = JSON.stringify(fields);
    if (snapshot === last && (!active || step === form.wizardStep)) return;
    const dirty = snapshot !== pristine;
    if (!save(dirty ? {fields, step:form.wizardStep} : null)) {
      if (!failed) warn();
      failed = true;
      return;
    }
    last = snapshot;
    step = form.wizardStep;
    active = dirty;
    failed = false;
  }
  form.addEventListener('input',capture);
  form.addEventListener('change',capture);
  form.addEventListener('click',capture);
  return () => active && !failed;
}
