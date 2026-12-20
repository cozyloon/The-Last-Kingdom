/* The Last Kingdom, offline support. Keeps the game's own files on the device after the first visit.
   BUILD is stamped at build time, so each new release starts a fresh store and drops the old one. */
const BUILD = '__BUILD__', STORE = `tlk-${BUILD}`;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('tlk-') && k !== STORE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
));

self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/') || req.headers.has('range')) return; // accounts and saves always go to the server
  const keep = (res) => { if (res.ok && res.status === 200) { const copy = res.clone(); caches.open(STORE).then((c) => c.put(req, copy)).catch(() => {}); } return res; };
  if (req.mode === 'navigate') { // the page itself: newest when online, the kept copy when not
    e.respondWith(fetch(req).then(keep).catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('./'))));
    return;
  }
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then(keep)));
});
