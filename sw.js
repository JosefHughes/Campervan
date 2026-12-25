// Stillspot service worker. App shell: network first with a short timeout, so weak signal falls back to the cache fast.
// Place tiles and planned routes: served from cache at once and refreshed in the background, so they work offline but never go stale,
// and they outlive app updates (a trip planned last week still replans along the road with no signal).
// Map tiles: cache first (they rarely change), saved without the weekly map version in their address, so an older map still answers.
// The map's index says which version to ask for, so it comes from the network when there is one. Trips and areas kept with one tap (js/keep.js) have caches of their own.
const V = 'still-v173', TILES = 'still-tiles', OLD_TILES = 'rq-tiles'; // OLD_TILES: cache name before the rename, copied over once
const SHELL = ['./', 'index.html', 'css/app.css', 'js/legacy.js', 'js/app.js', 'js/map.js', 'js/icons.js', 'js/trip.js', 'js/edit.js', 'js/been.js', 'js/light.js', 'js/keep.js', 'js/move.js', 'js/lights.js', 'js/park.js', 'js/level.js', 'js/stay.js', 'js/ride.js', 'js/fly.js', 'js/reel.js', 'js/fill.js', 'js/low.js', 'js/leave.js', 'js/under.js', 'js/meet.js', 'js/play.js', 'js/act.js', 'js/tonight.js', 'js/link.js', 'js/spot.js', 'js/search.js', 'js/content.js', 'js/quests.js', 'js/rules.js', 'js/config.js', 'js/wx.js', 'js/sync.js', 'js/account.js', 'js/metrics.js', 'js/i18n.js', 'js/welcome/sv.js', 'js/welcome/de.js', 'js/welcome/fr.js', 'js/welcome/nl.js', 'js/welcome/es.js', 'js/welcome/pt.js', 'js/welcome/it.js', 'js/lang/sv.js', 'js/lang/de.js', 'js/lang/fr.js', 'js/lang/nl.js', 'js/lang/es.js', 'js/lang/pt.js', 'js/lang/it.js', 'vendor/maplibre-gl.js', 'vendor/maplibre-gl.css', 'data/index.json', 'data/towns.json', 'data/towns.sv.json', 'data/towns.de.json', 'data/towns.fr.json', 'data/towns.nl.json', 'data/towns.es.json', 'data/towns.pt.json', 'data/towns.it.json', 'data/trip.sv.json', 'data/trip.de.json', 'data/trip.fr.json', 'data/trip.nl.json', 'data/trip.es.json', 'data/trip.pt.json', 'data/trip.it.json', 'data/ov.json', 'data/photos.json', 'data/why.en.json', 'data/why.sv.json', 'data/why.de.json', 'data/why.fr.json', 'data/why.nl.json', 'data/why.es.json', 'data/why.it.json', 'data/why.pt.json', 'data/photos/lofoten.webp', 'data/countries.json', 'manifest.webmanifest', 'icons/icon-192.png', 'legal.html', 'vendor/fonts/inter-latin.woff2', 'vendor/fonts/fredoka-latin.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
// Keep offline tiles saved under the old cache name, then drop every other old cache.
const moveTiles = () => caches.has(OLD_TILES).then(had => had && Promise.all([caches.open(OLD_TILES), caches.open(TILES)]).then(([o, n]) => o.keys().then(ks => Promise.all(ks.map(k => o.match(k).then(r => r && n.put(k, r)))))));
self.addEventListener('activate', e => { e.waitUntil(moveTiles().catch(() => {}).then(() => caches.keys()).then(ks => Promise.all(ks.filter(k => k !== V && k !== TILES && !k.startsWith('still-map-')).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
const put = (name, req, r) => { if (r.ok) { const copy = r.clone(); caches.open(name).then(c => c.put(req, copy)); } return r; };
self.addEventListener('fetch', e => {
  const req = e.request, u = new URL(req.url);
  if (req.method !== 'GET') return;
  if (u.hash === '#keep') return;
  if (u.hostname.endsWith('openfreemap.org')) {
    const key = req.url.replace(/(\/planet\/)[^/]+\/(?=\d+\/)/, '$1'), net = () => fetch(req).then(r => put(TILES, key, r));
    e.respondWith(u.pathname === '/planet' ? Promise.race([net(), new Promise((ok, no) => setTimeout(no, 2500))]).catch(() => caches.match(key).then(hit => hit || net())) : caches.match(key).then(hit => hit || net()));
  } else if (u.origin === location.origin && /\/data\/(t|photos|limit)\/|\/api\/(route|photo)\//.test(u.pathname)) {
    const net = fetch(req).then(r => put(TILES, req, r));
    e.respondWith(caches.match(req).then(hit => { if (hit) { e.waitUntil(net.catch(() => {})); return hit; } return net; }));
  } else if (u.origin === location.origin) {
    const net = fetch(req).then(r => put(V, req, r));
    const slow = new Promise(ok => setTimeout(ok, 4000));
    const cached = () => caches.match(req, {ignoreSearch: req.mode === 'navigate'}).then(h => h || (req.mode === 'navigate' ? caches.match('index.html') : undefined));
    e.respondWith(Promise.race([net, slow.then(() => cached().then(h => h || net))]).catch(() => cached().then(h => h || Response.error())));
  }
});
