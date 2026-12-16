// Roamquest service worker: app shell cache, place data and map tiles cached as you browse.
const V = 'rq-v29';
const SHELL = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/content.js', 'js/config.js', 'js/sync.js', 'js/metrics.js', 'js/i18n.js', 'js/lang/sv.js', 'js/lang/de.js', 'js/lang/fr.js', 'js/lang/nl.js', 'vendor/maplibre-gl.js', 'vendor/maplibre-gl.css', 'vendor/topojson-client.min.js', 'data/index.json', 'data/sleep.json', 'data/countries.json', 'manifest.webmanifest', 'icons/icon-192.png', 'legal.html', 'vendor/fonts/inter-latin.woff2', 'vendor/fonts/fredoka-latin.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== 'rq-tiles').map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  const isTile = u.hostname.endsWith('openfreemap.org');
  const isData = u.origin === location.origin && u.pathname.includes('/data/t/');
  if (isTile || isData) {
    // cache first, then network; keeps maps you have browsed available offline
    e.respondWith(caches.open('rq-tiles').then(async c => { const hit = await c.match(e.request); if (hit) return hit; const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r; }));
    return;
  }
  if (u.origin === location.origin) {
    // network first for the app itself so updates land quickly, cache as fallback
    e.respondWith(fetch(e.request).then(r => { if (r.ok) caches.open(V).then(c => c.put(e.request, r.clone())); return r; }).catch(() => caches.match(e.request).then(h => h || caches.match('index.html'))));
  }
});
