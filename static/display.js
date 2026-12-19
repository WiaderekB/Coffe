// Display old notes and ranges without changing synced data or exported backups.
export function displayText(value) {
  return String(value ?? '')
    .replace(/(\d)[ \t]*[\p{Pd}−][ \t]*(?=\d)/gu,'$1 do ')
    .replace(/^[\p{Pd}−][ \t]+/gmu,'• ')
    .replace(/[ \t]*[–—―][ \t]*|[ \t]+[\p{Pd}−][ \t]+/gu,' · ')
    .replace(/[\p{Pd}−]+/gu,' ');
}

// Keep the original value when a different part of an existing coffee or recipe is edited.
export function displayFields(form) {
  const originals = new WeakMap();
  for (const input of form.querySelectorAll('input:not([type]), textarea')) {
    const visible = displayText(input.value);
    if (visible !== input.value && (input.maxLength < 0 || visible.length <= input.maxLength)) {
      originals.set(input,{visible, original:input.value});
      input.value = visible;
    }
  }
  return input => {
    const saved = originals.get(input);
    return saved && saved.visible === input.value ? saved.original : input.value;
  };
}

const steps = new Intl.PluralRules('pl');
export function stepCount(count) {
  return count + ' ' + ({one:'krok',few:'kroki',many:'kroków'})[steps.select(count)];
}
