/* Relaxo service worker: always loads the newest version when online,
   and falls back to the saved copy when the visitor is offline.
   Shop data (products, orders, chat) always comes from the server. */
const CACHE = 'relaxo-v43';
const V = '?v=43';
const SHELL = ['/photos.js', '/styles.css' + V, '/supabase-config.js' + V, '/backend.js' + V, '/data.js' + V, '/bd-geo.js' + V, '/app.js' + V, '/vendor/supabase-2.45.4.js',
  '/fonts/poppins-latin-400-normal.woff2', '/fonts/poppins-latin-500-normal.woff2', '/manifest.json', '/logo-wide.png', '/icons/mark.png'];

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
  if (url.pathname.startsWith('/db/')) return; // shop data always comes fresh from the server
  if (/^\/(img|p)\//.test(url.pathname)) return; // photos are kept by the browser itself
  if (/^\/(vendor|fonts)\//.test(url.pathname) || /[?&]v=\d+/.test(url.search)) { // these never change under the same name
    e.respondWith(caches.open(CACHE).then((c) => c.match(e.request).then((hit) => hit || fetch(e.request).then((res) => { if (res && res.ok) c.put(e.request, res.clone()); return res; }).catch(() => c.match(e.request, { ignoreSearch: true })))));
    return;
  }
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })  // always ask the server whether the file changed
      .then((res) => {
        if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(url.pathname === '/' ? './' : e.request, copy)); }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || caches.match(url.pathname === '/admin' ? '/admin' : './')))
  );
});
