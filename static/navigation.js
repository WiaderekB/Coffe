// The same priority and names drive the header, More and the sync details.
const syncNames = {
  auth:'Zaloguj się', conflict:'Dwie wersje', rejected:'Błąd zapisu',
  pending:'Oczekuje', syncing:'W toku', offline:'Offline', loading:'Otwieram…', saved:'Zapisano'
};

export function syncState(recipes, grinders) {
  return Object.keys(syncNames).find(status => status === recipes || status === grinders) || 'loading';
}
export const syncName = state => syncNames[state];

export const icon = name => `<svg class="ui-icon" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="/icons.svg#${name}"></use></svg>`;

// Only static labels and known action IDs are used in these templates.
function row(action, symbol, label, {hint='', next=false, danger=false}={}) {
  return `<button type="button" class="option-row${danger ? ' destructive' : ''}" data-action="${action}">
    ${icon(symbol)}<span>${label}</span>${hint ? `<small>${hint}</small>` : ''}${next ? icon('chevron-right') : ''}
  </button>`;
}

function shortcut(action,symbol,label,accent) {
  return `<button type="button" class="shortcut coffee-accent-${accent}" data-action="${action}">
    ${icon(symbol)}${icon('chevron-right')}<span>${label}</span>
  </button>`;
}

export function morePanel({status,install,persist,update,logout,sample}) {
  const hasDevice = install || persist || update || logout || sample;
  return `<div class="shortcuts">
      ${shortcut('share-menu','qr','Menu dla gości','honey')}
      ${shortcut('grinders','grinder','Młynki','teal')}
    </div>
    <div class="option-group">
      ${row('sync','refresh','Synchronizacja',{hint:syncName(status),next:true})}
      ${row('history','history','Kopie i historia',{next:true})}
      ${row('import','upload','Import przepisów',{next:true})}
      ${row('ai','file','Instrukcja dla AI',{next:true})}
      ${hasDevice ? row('device','device','Aplikacja',{hint:update ? 'Aktualizacja' : '',next:true}) : ''}
    </div>`;
}

export function devicePanel({install,persist,update,logout,sample}) {
  const actions = [
    sample && row('try-sample','play','Wypróbuj parzenie'),
    update && row('update','refresh','Aktualizuj aplikację'),
    install && row('install','install','Zainstaluj Bloom'),
    persist && row('persist','offline','Zabezpiecz dane offline')
  ].filter(Boolean);
  return `${actions.length ? `<div class="option-group">${actions.join('')}</div>` : ''}
    ${logout ? `<div class="option-group">${row('logout','logout','Wyloguj się',{danger:true,next:true})}</div>` : ''}
    ${!logout && !actions.length ? '<p class="intro">Brak dodatkowych ustawień.</p>' : ''}`;
}

export function syncPanel(recipes, grinders) {
  const issue = {
    conflict:'Zmiany na tym urządzeniu i na serwerze różnią się. Pobierz kopię przed zastąpieniem przepisów.',
    rejected:'Serwer odrzucił zmiany. Pobierz kopię i sprawdź wersję aplikacji.',
    pending:'Zmiany czekają na wysłanie.',
    offline:'Po odzyskaniu połączenia Bloom spróbuje ponownie.'
  };
  const grinderIssue = {
    conflict:'W młynkach wybierz, które ustawienia zachować.',
    rejected:'Nie udało się zapisać ustawień młynków na serwerze. Sprawdź ustawienia i spróbuj ponownie.'
  };
  const notices = new Set([issue[recipes],grinderIssue[grinders] || issue[grinders]].filter(Boolean));
  return `<dl class="sync-details">
    <div><dt>Kawy i przepisy</dt><dd data-status="${recipes}">${syncName(recipes)}</dd></div>
    <div><dt>Młynki</dt><dd data-status="${grinders}">${syncName(grinders)}</dd></div>
    </dl>
    ${[...notices].map(text => `<p class="intro">${text}</p>`).join('')}
    <div class="option-group">
      ${['conflict','rejected'].includes(recipes) ? row('export','download','Pobierz kopię JSON') : ''}
      ${recipes === 'conflict' ? row('resolve','server','Wczytaj wersję z serwera',{danger:true,next:true}) : ''}
      ${grinders === 'conflict' ? row('grinder','grinder','Porównaj ustawienia',{next:true}) : ''}
    </div>`;
}
