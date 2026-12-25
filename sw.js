/* Relaxo service worker: always loads the newest version when online,
   and falls back to the saved copy when the visitor is offline.
   Shop data (products, orders, chat) always comes from the server. */
const CACHE = 'relaxo-v36';
const SHELL = ['./', 'index.html', 'styles.css', 'supabase-config.js', 'backend.js', 'data.js', 'bd-geo.js', 'app.js',
  'manifest.json', 'logo-wide.png', 'logo-full.png', 'icons/mark.png', 'logos/bkash.png', 'logos/nagad.png', 'logos/cod.png', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return; // database, fonts and libraries go straight to the network
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })  // always ask the server whether the file changed
      .then((res) => {
        if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || caches.match(url.pathname === '/admin' ? 'admin' : 'index.html')))
  );
});
