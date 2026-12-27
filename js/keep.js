// Maps on the phone, saved with one tap: a trip (roads, towns and close-ups of every stop and night) or the area around a place, no trip needed.
// OpenFreeMap allows it (openfreemap.org/tos): started by the traveller, at most 3,000 tiles, 50 MB and 4 requests at once per download.
// Each trip or area has its own cache (sw.js answers from it); '#keep' tells sw.js to leave our own requests alone.
const KEPT = 'still-map-', META = location.origin + '/kept.json', STYLE = 'https://tiles.openfreemap.org/styles/liberty', MOST = {tiles: 2900, bytes: 45e6, at: 4}, AREA = 60; // km around you
const plainUrl = u => u.replace(/(\/planet\/)[^/]+\/(?=\d+\/)/, '$1'); // without the weekly map version, as in sw.js
const canKeep = () => !!(window.caches && navigator.serviceWorker?.controller);
let keeping = null; // the download under way: {id, done, all}
const keptMeta = async id => await caches.has(KEPT + id) ? (await (await caches.open(KEPT + id)).match(META))?.json() : null; // opening one that is not there would make it
const keptMaps = async () => window.caches ? (await Promise.all((await caches.keys()).filter(k => k.startsWith(KEPT)).map(k => keptMeta(k.slice(KEPT.length))))).filter(Boolean) : [];
const dropMap = id => { if (keeping?.id === id) keeping.stop = true; return window.caches?.delete(KEPT + id); };

// Tiles, most needed first. A trip: the big picture, then every stop and night down to street level, then the road itself.
// An area: the big picture and the streets around you, every road to the nearest nights, then the smaller roads of the whole area.
function mapTiles({coords, at, area}) {
  const out = new Set(), add = (z, {lat, lon}, km) => {
    const n = 2 ** z, d = km / 111, e = d / Math.cos(lat * rad), X = x => Math.floor((x + 180) / 360 * n), Y = y => Math.floor((1 - Math.asinh(Math.tan(y * rad)) / Math.PI) / 2 * n);
    for (let x = X(lon - e); x <= X(lon + e); x++) for (let y = Y(lat + d); y <= Y(lat - d); y++) out.add(`${z}/${x}/${y}`);
  };
  const road = []; coords.forEach(([lon, lat], i) => { const [o, a] = coords[i - 1] || [lon, lat], n = Math.max(1, Math.ceil(hav({lat: a, lon: o}, {lat, lon}))); for (let k = 1; k <= n; k++) road.push({lat: a + (lat - a) * k / n, lon: o + (lon - o) * k / n}); });
  for (let z = 0; z < 7; z++) road.forEach(p => add(z, p, 60));
  const each = (zs, ps) => zs.forEach(([z, km]) => ps.forEach(p => add(z, p, km)));
  if (area) { each([[7, AREA], [8, AREA], [9, AREA], [10, AREA], [11, AREA], [12, 15], [13, 8], [14, 4]], road); at.forEach(p => each([[12, 3], [13, 1.5], [14, .8]], [p])); each([[12, AREA]], road); }
  else { each([[7, 15], [8, 15], [9, 15], [10, 15], [11, 12], [12, 8], [13, 4], [14, 2]], at); each([[7, 12], [8, 12], [9, 12], [10, 12], [11, 5], [12, 2]], road); }
  return [...out].slice(0, MOST.tiles);
}

// The area around c as something to keep. One already kept (or on its way) that c lies well inside is that one. Nights: the 100 nearest a van may use.
async function areaAt(c, name) {
  const m = [keeping?.st.c && {id: keeping.id, c: keeping.st.c, near: keeping.st.name}, ...await keptMaps()].filter(m => m?.c && hav(m.c, c) <= AREA / 2).sort((a, b) => hav(a.c, c) - hav(b.c, c))[0];
  const st = {id: m?.id || `near-${c.lat.toFixed(2)}_${c.lon.toFixed(2)}`, c: m?.c || {lat: c.lat, lon: c.lon}, name: m?.near || name || ''};
  st.line = {area: true, coords: [[st.c.lon, st.c.lat]], at: [...POI.values(), ...userPois()].filter(p => C.TYPES[p.t]?.group === 'sleep' && !NOGO.has(overnightOf(p)) && !noFit(p)).map(p => [p, hav(st.c, p)]).filter(x => x[1] <= AREA).sort((a, b) => a[1] - b[1]).slice(0, 100).map(x => x[0])};
  return st;
}
// Every place area the sleep list (80 km) can ask for from the middle of a kept area.
function nearAreas({lat, lon}) {
  const d = 80 / 111, e = d / Math.cos(lat * rad), out = []; for (let a = Math.floor(lat - d); a <= lat + d; a++) for (let o = Math.floor(lon - e); o <= lon + e; o++) if (tileIndex[a + '_' + o]) out.push(a + '_' + o);
  return out;
}

async function keepMap(st) {
  const job = keeping = {id: st.id, st, done: 0, all: 1}, room = await navigator.storage?.estimate?.().catch(() => {});
  if (room?.quota - room?.usage < 60e6) { keeping = null; return toast('Not enough room on this phone<small>Free up 60 MB and try again.</small>'); }
  const c = await caches.open(KEPT + st.id), was = await keptMeta(st.id), want = mapTiles(st.line);
  if (st.c && !st.name) st.name = await need('act') && await townName(st.c.lat, st.c.lon) || st.line.at.find(p => p.n)?.n || `${st.c.lat.toFixed(2)}, ${st.c.lon.toFixed(2)}`;
  const meta = {id: st.id, ...st.c ? {c: st.c, near: st.name} : {from: st.from.name, to: st.kind === 'days' ? '' : st.to.name, n: st.kind === 'days' ? st.n : 0}, bytes: was?.bytes || 0, ok: false, full: false};
  const note = () => c.put(META, new Response(JSON.stringify(meta))), size = async r => (await r.blob()).size;
  const take = async url => {
    const key = plainUrl(url); if (await c.match(key)) return;
    let r = await caches.match(key); // seen while browsing, or part of another trip
    for (let n = 0; !r; n++) try { r = await fetch(url + '#keep'); } catch (e) { if (n > 1 || job.stop) throw e; await new Promise(ok => setTimeout(ok, 1500)); }
    const sea = r.status === 404 && key.endsWith('.pbf'); if (r.status === 404 && !sea) return; if (!r.ok && !sea) throw new Error(r.status);
    const b = sea ? new Blob() : await r.blob(); // nothing mapped there: an empty tile, not a missing one
    meta.bytes += b.size; await c.put(key, new Response(b, {headers: {'content-type': b.type}}));
  };
  const json = async url => { const r = await fetch(url + '#keep'); if (!r.ok) throw new Error(r.status); await c.put(url, r.clone()); return r.json(); };
  paintKeep(st); navigator.storage?.persist?.().catch(() => {}); // asks the phone not to clear it when space runs low
  try {
    const style = await json(STYLE), urls = [], layers = [];
    for (const s of Object.values(style.sources)) { const t = s.url ? await json(s.url) : s; if (t.tiles) layers.push([t.tiles[0], t.maxzoom ?? 14]); }
    for (const x of [].concat(style.sprite || [])) for (const e of ['.json', '.png', '@2x.json', '@2x.png']) urls.push((x.url || x) + e);
    if (style.glyphs) for (const f of new Set(['Noto Sans Bold', ...style.layers.flatMap(l => (JSON.stringify(l.layout?.['text-font'] || '').match(/Noto Sans[\w ]*/g) || []))])) for (const r of ['0-255', '256-511', '8192-8447']) urls.push(style.glyphs.replace('{fontstack}', encodeURIComponent(f)).replace('{range}', r));
    for (const t of want) { const [z, x, y] = t.split('/'); for (const [u, max] of layers) if (z <= max) urls.push(u.replace('{z}', z).replace('{x}', x).replace('{y}', y)); }
    // Places first: they are small and matter most. They stay for every map.
    const spots = await caches.open('still-tiles'), near = st.c ? nearAreas(st.c) : roadAreas(st.line.coords.map(([lon, lat]) => ({lon, lat}))), ways = new Set((st.c ? [st.c] : st.line.at).flatMap(p => roadIds(p, ROADS.reach + 30) || []));
    const left = [...[...near.map(id => `data/t/${id}.json`), ...[...ways].map(id => `data/road/${id}.json`)].map(u => () => spots.match(u).then(h => h || spots.add(u))), ...urls.slice(0, MOST.tiles).map(u => () => take(u))];
    // What an earlier version of this map needed and this one does not.
    const now = new Set([STYLE, META, ...Object.values(style.sources).map(s => s.url), ...urls.map(plainUrl)].filter(Boolean).map(u => new URL(u).href));
    for (const r of await c.keys()) if (!now.has(r.url)) { meta.bytes -= await size(await c.match(r)); await c.delete(r); }
    await note(); job.all = left.length;
    await Promise.all(Array.from({length: MOST.at}, async () => {
      while (left.length && !job.stop && !(meta.full = meta.bytes > MOST.bytes)) try { await left.shift()(); job.done++; paintKeep(st); } catch (e) { job.stop = true; throw e; }
    }));
    meta.ok = !job.stop;
  } catch (e) {} // no signal or no room: what is here stays, and the next tap goes on from there
  await note().catch(() => {}); keeping = null;
  paintKeep(st); if (meta.ok) toast(`${st.c ? 'This area works without signal now' : 'Your trip works without signal now'}<small>Map, roads, places and nights are on this phone.</small>`);
}

// The one line that says where a map stands: under a trip's map, or in the sleep list for the area around you.
async function paintKeep(st) {
  const box = $(st.c ? 'akeep' : 'rkeep'); if (!box || (st.c ? box.dataset.id !== st.id : route !== st)) return;
  const show = (icon, title, small, tap, part) => { box.innerHTML = `<${tap ? 'button' : 'div'} class="keep">${icon}<span><b>${title}</b><small>${small}</small></span>${part != null ? `<i style="width:${part}%"></i>` : ''}</${tap ? 'button' : 'div'}>`; if (tap) box.firstChild.onclick = tap; };
  if (keeping?.id === st.id) {
    const p = Math.floor(keeping.done / keeping.all * 100), b = box.querySelector('.keep i');
    if (b) { b.style.width = p + '%'; const t = box.querySelector('b'), s = `Saving the map: ${p}%`; if (t.dataset.s !== s) { t.dataset.s = s; t.textContent = s; } return; }
    return show(ICO.down, `Saving the map: ${p}%`, 'Tap to stop', () => { keeping.stop = true; }, p);
  }
  if (!canKeep() || !st.line) return;
  const m = await keptMeta(st.id), go = () => keeping ? toast('Another map is being saved<small>Try again when it is done.</small>') : keepMap(st);
  if (m && !m.ok) return show(ICO.down, 'The map is not all here yet', 'Tap to go on when you have signal', go);
  if (m && !st.c && navigator.onLine && !m.full) {
    const have = new Set((await (await caches.open(KEPT + st.id)).keys()).map(r => r.url.match(/\/(\d+\/\d+\/\d+)\.pbf$/)?.[1])), want = mapTiles(st.line);
    if (want.filter(t => !have.has(t)).length > want.length * .1) return show(ICO.down, 'Your trip has changed', 'Tap to save the map for the new places', go);
  }
  if (m) return show(ICON.check, 'Ready without signal', `<span>${Math.max(1, Math.round(m.bytes / 1e6))} MB on this phone.</span> <span>You can remove it under Me, Offline.</span>`);
  if (navigator.onLine) show(ICO.down, st.c ? 'Keep this area on your phone' : 'Take the map with you', `${st.c ? `<span>Everything within ${AREA} km.</span> ` : ''}<span>Map, places and nights without signal. Up to 50 MB, best on Wi-Fi.</span>`, go);
}
// The sleep list's own line for the area it is about; Me, Offline comes here too and then shows it (areaAsked).
let areaAsked = false;
async function offerArea(c, name) {
  const box = $('akeep'), st = box && await areaAt(c, name); if (!box?.isConnected) return;
  box.dataset.id = st.id; await paintKeep(st);
  if (areaAsked) box.scrollIntoView({block: 'center'}); areaAsked = false;
}

// Me, Offline: the maps on this phone.
async function keptList() {
  const box = $('kept'), ms = await keptMaps(); if (!box?.isConnected) return;
  const place = n => /^My location$/.test(n) ? n : `<span translate="no">${esc(n)}</span>`;
  box.innerHTML = ms.map(m => `<div class="keep">${ICON.check}<span><b>${m.c ? `<span>Around</span> <span translate="no">${esc(m.near)}</span>` : `<span>${place(m.from)}</span>`}${m.to ? ` · <span>${place(m.to)}</span>` : ''}</b><small>${m.n ? `<span>${m.n} days</span> · ` : ''}<span>${Math.max(1, Math.round(m.bytes / 1e6))} MB</span></small></span><button class="btn small alt" data-drop="${esc(m.id)}">Remove</button></div>`).join('');
  box.querySelectorAll('[data-drop]').forEach(b => b.onclick = async () => { await dropMap(b.dataset.drop); keptList(); });
}
