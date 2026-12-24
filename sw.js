// Keeps a copy of the app so it opens without internet. Gym data is not here; it is in the browser's own database.
const VERSION = '1.0.0', CACHE = 'gym-' + VERSION;
const FILES = ['./', 'index.html', 'css/app.css', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
  ...['app', 'actions', 'demo', 'draw', 'logic', 'logos', 'ops', 'store', 'sync', 'ui', 'vendor/uqr', 'pages/home', 'pages/checkin', 'pages/members', 'pages/member', 'pages/sale', 'pages/bills', 'pages/other', 'pages/reports', 'pages/settings', 'pages/setup'].map(f => `js/${f}.js`),
  ...['anton-latin-400-normal', 'mukta-latin-400-normal', 'mukta-latin-600-normal', 'mukta-latin-700-normal', 'mukta-devanagari-400-normal', 'mukta-devanagari-600-normal', 'mukta-devanagari-700-normal', 'rupee-400', 'rupee-600', 'rupee-700'].map(f => `fonts/${f}.woff2`)];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('gym-') && x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'go') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c => (await c.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' && (await c.match('index.html'))) || fetch(e.request)));
});
