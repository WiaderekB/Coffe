const CACHE = 'bloom-shell-v69';
const SHELL = ['/', '/index.html', '/style.css', '/equipment.css', '/experience.css', '/navigation.css', '/navigation.js', '/brew.css', '/brew.js', '/brew-orb.js', '/brew-motion.js', '/brew-plan.js', '/brew-sound.js', '/config.json', '/app.js', '/sample.json', '/workspace.js', '/vendor/uqr-0.1.3.js', '/core.js', '/timeline.js', '/activity.js', '/ui.js', '/motion.js', '/dial.js', '/grinder.js', '/store.js', '/art-picker.js', '/fields.css', '/coffee-fields.js', '/portion.js', '/display.js', '/menu/art.js', '/menu/coffee.svg', '/bloom.svg', '/icons.svg', '/bloom-180.png', '/bloom-192.png', '/bloom-512.png', '/bloom-maskable-512.png', '/manifest.webmanifest', '/ai-instructions.md', '/fonts/BarlowCondensed-ExtraBold.ttf'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => (key.startsWith('moja-kawa-shell-') || key.startsWith('bloom-shell-')) && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  // API always reaches the server. Offline records and pending edits live in IndexedDB.
  if (url.origin !== self.location.origin || event.request.method !== 'GET' || url.pathname.startsWith('/api/') || url.pathname === '/health') return;
  // Guest links must never be replaced with the owner's PWA shell.
  if (event.request.mode === 'navigate' && (url.pathname === '/' || url.pathname === '/index.html')) {
    event.respondWith(caches.open(CACHE).then(async cache => (await cache.match('/index.html')) || fetch(event.request)));
  } else if (SHELL.includes(url.pathname)) {
    event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(url.pathname)) || fetch(event.request)));
  }
});
