// Fly over your trip: the planned road from the air, day by day, over the real hills, with every stop in its photo, the clock and the
// light of that day, and the night at the end. Opened from a planned trip, also one a friend shared (js/trip.js).
// The road, places and times are the plan's own. The hills come from open terrain tiles; without them the map is flat, without
// signal it is whatever map is on the phone. Shares the top-level names of js/app.js (classic scripts, one global scope).
const HILLS = 'https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{x}/{y}.png';
let fly = null; // the flight on screen: {st, el, map, shots, i, t, on, cam}
const ease = u => u * u * (3 - 2 * u), mix = (a, b, u) => a + (b - a) * u, part = (x, a, b) => Math.min(1, Math.max(0, (x - a) / (b - a)));
const PLAY = ico('M8 5.5v13l10.5-6.5z'), HOLD = ico('M8.5 5.5v13M15.5 5.5v13');

// ----- the film -----
// Shots in order: all (the whole trip), go (a stretch of a day's road), see (a place), night, end. Each knows its day, its seconds
// (s), where it is (p) and, when the day's light is worked out (js/light.js), its hours by the clock (h).
function flyShots(st) {
  const D = st.drive, days = rideDays(st), out = [{kind: 'all', s: 3.2, day: -1}], met = new Set(); let slept = null;
  for (const d of days) {
    const places = [...d.see, D.way?.[d.i]].filter(L => L && !met.has(L)), drives = d.km >= 5 && d.pts.length > 1, light = D.lit?.[d.i] && dayByLight(...D.lit[d.i]); places.forEach(L => met.add(L));
    let km = 0, h = light?.segs[0].a ?? null; const at = light ? L => light.segs.find(x => x.L === L) : () => null, shot = (kind, s, x) => out.push({kind, s, day: d.i, d, light, ...x});
    const go = (to, till) => { if (to - km < 2) { h = till ?? h; return; } shot('go', Math.min(8, 2.5 + (to - km) / 45), {from: km, to, h: h == null ? null : [h, till ?? h]}); km = to; h = till ?? h; };
    for (const L of places) {
      const x = at(L); if (drives) go(Math.max(km, onRoad(d.pts, L, 60, km)?.km ?? km), x?.a);
      shot('see', 5, {p: L, L, h: x ? [x.a, x.b] : null}); h = x?.b ?? h;
    }
    const end = light?.segs.at(-1).b; if (drives) go(d.pts.at(-1).km, end);
    // The van stays: the same night twice is shown once. The light is that of the evening there, however early you arrive.
    if (d.night && d.night !== slept) shot('night', 4.5, {p: d.night, h: light ? [Math.max(end, Math.min(light.sun.dusk ?? 23, 23)), null] : null});
    slept = d.night;
  }
  return [...out, {kind: 'end', s: 0, day: days.length}];
}
// Where the camera looks t seconds into a shot: {lon, lat, zoom, pitch, turn, van}. It leaves the road for a place and comes back to it.
const kmAt = (pts, km) => { let a = 0, b = pts.length - 1; while (b - a > 1) { const m = a + b >> 1; pts[m].km <= km ? a = m : b = m; } const f = part(km, pts[a].km, pts[b].km); return {lat: mix(pts[a].lat, pts[b].lat, f), lon: mix(pts[a].lon, pts[b].lon, f)}; };
const roadMid = (pts, km, w) => { let lat = 0, lon = 0; for (let i = -3; i <= 3; i++) { const p = kmAt(pts, km + i * w / 3); lat += p.lat / 7; lon += p.lon / 7; } return {lat, lon}; };
const bearing = (a, b) => Math.atan2((b.lon - a.lon) * Math.cos(a.lat * rad), b.lat - a.lat) / rad;
const NEAR = 11.7, TILT = 71;
// The way to look at a place with no hill in between: near the heading the camera has, as low as the hills allow. [turn, pitch]
function openTo(p, turn) {
  const up = (o, km) => fly.map.queryTerrainElevation([p.lon + Math.sin(o * rad) * km / 111.2 / Math.cos(p.lat * rad), p.lat + Math.cos(o * rad) * km / 111.2]) || 0, z = up(0, 0); let best = null;
  for (let by = 0; by < 360; by += 30) {
    const hills = [.3, .7, 1.2, 2, 3, 4.5, 6.5, 9].map(km => [km, Math.max(...[0, 12, 25].map(o => up(turn + by + 180 + o, km))) - z]); // the camera turns 25 degrees meanwhile
    for (const pitch of [TILT, 60, 50, 40]) { const over = Math.max(0, ...hills.map(([km, h]) => h + 60 - km * 1000 * Math.tan((90 - pitch) * rad))), cost = over * 3 + Math.min(by, 360 - by) + (TILT - pitch) * 5; if (!best || cost < best[0]) best = [cost, turn + by, pitch]; }
  }
  return best.slice(1);
}
function flyCam(x, t) {
  const n = fly.shots.indexOf(x), prev = fly.shots[n - 1], next = fly.shots[n + 1];
  if (x.kind !== 'go') { const o = prev?.p || x.p, f = fly.still || fly.leap === n ? 1 : ease(part(t, 0, 1.6)); return {lat: mix(o.lat, x.p.lat, f), lon: mix(o.lon, x.p.lon, f), zoom: NEAR + t * .04, pitch: x.view?.[1] ?? TILT, turn: (x.view?.[0] ?? 20) + 5 * t}; } // from a place to the night beside it
  const {d: {pts}, from, to} = x, all = to - from, u = ease(t / x.s), km = mix(from, to, u), w = Math.max(1, all * .05);
  // High enough that the ground passes at half a screen a second.
  const high = Math.min(11, Math.log2(78 * Math.cos(pts[0].lat * rad) * innerWidth / (all / x.s * 2))), up = Math.min(1, 1.5 * Math.sin(Math.PI * u));
  let p = roadMid(pts, km, w * up); const pull = (o, f) => { p = {lat: mix(p.lat, o.lat, f), lon: mix(p.lon, o.lon, f)}; };
  if (prev?.p) pull(prev.p, 1 - ease(part(u, 0, .25))); if (next?.p) pull(next.p, ease(part(u, .75, 1)));
  return {...p, zoom: mix(NEAR, high, up), pitch: mix(TILT, 62, up), turn: bearing(roadMid(pts, km - 2 * w, w), roadMid(pts, km + 2 * w, w)), van: kmAt(pts, km)};
}

// ----- the light of the day -----
// How high the sun is at the shot's hour, in degrees: the film goes through the same light as the day will.
const sunUp = (x, t) => { if (!x.h) return 30; const h = x.h[1] == null ? x.h[0] : mix(x.h[0], x.h[1], x.s ? t / x.s : 0), {sun, z} = x.light; return [sun.el[Math.min(288, Math.max(0, Math.round(h * 12)))], h, z]; };
const DAYS = [[-12, '#0a1530', '#1d2a4d', '#0d1a3a', .62], [-6, '#1a2a55', '#8d5f86', '#26305c', .45], [0, '#4a6aa5', '#ff9a5c', '#a8566a', .28], [6, '#6fa6d6', '#ffd29a', '#ff9a4a', .12], [14, '#6db3e8', '#dcefff', '#ffd9a0', 0]];
const hex = (a, b, f) => '#' + [1, 3, 5].map(i => Math.round(mix(parseInt(a.slice(i, i + 2), 16), parseInt(b.slice(i, i + 2), 16), f)).toString(16).padStart(2, '0')).join('');
function flyLight(el, az) {
  const k = Math.round(el); if (fly.sky === k) return; fly.sky = k;
  const i = Math.max(1, DAYS.findIndex(x => x[0] >= k)), b = k >= 14 ? DAYS.at(-1) : DAYS[i], a = DAYS[DAYS.indexOf(b) - 1], f = part(k, a[0], b[0]), [sky, rim, veil] = [1, 2, 3].map(n => hex(a[n], b[n], f));
  fly.map.setSky({'sky-color': sky, 'horizon-color': rim, 'fog-color': rim, 'sky-horizon-blend': .6, 'horizon-fog-blend': .6, 'fog-ground-blend': .75});
  const v = fly.el.querySelector('.veil'); fly.veil = [veil, mix(a[4], b[4], f), rim]; if (v) [v.style.background, v.style.opacity] = fly.veil;
  if (fly.map.getLayer('hills')) fly.map.setPaintProperty('hills', 'hillshade-illumination-direction', Math.round(az));
}

// ----- the screen -----
const flyDay = x => `<span>Day ${x.day + 1 + (fly.st.past || 0)}</span>`;
// What the card says: a drive in one line, a place with its photo and why, the night, the whole trip at both ends.
function flyCard(x) {
  const st = fly.st, sum = `<span>${fly.days} ${fly.days === 1 ? 'day' : 'days'}</span> · <span>${fly.places} ${fly.places === 1 ? 'place' : 'places'}</span> · <span>${fmt(fly.km)} km</span>`;
  const cap = (small, big, more = '') => `<small>${small}</small><b>${big}</b>${more}`, name = s => `<span translate="no">${esc(s)}</span>`;
  if (x.kind === 'go') return `<p class="cap line"><b>${flyDay(x)}</b><span>${fmt(Math.max(1, x.d.km))} km</span></p>`;
  if (x.kind === 'see') return `<figure class="shot">${C.PH[x.L.id] ? `<img src="data/photos/${x.L.id}.webp" alt="">` : ''}<figcaption class="cap">${cap(flyDay(x), name(shortName(x.L)), whyOf(x.L.id))}</figcaption></figure>`;
  if (x.kind === 'night') return `<div class="cap">${cap(`${flyDay(x)} · <span>Tonight's place</span>`, nameHtml(x.p), `<small><span>${esc(C.TYPES[x.p.t].label)}</span>${feeInfo(x.p)[0] === 'free' ? ' · <span>free</span>' : ''}</small>`)}</div>`;
  return `<div class="cap">${cap(sum, x.kind === 'all' ? '<span>Your trip from the air</span>' : '<span>That is your trip</span>')}${x.kind === 'end' ? `<div class="row"><button class="btn" data-fly="film">Make a video</button><button class="btn alt" data-fly="share">Share this trip</button><button class="btn ghost" data-fly="again">Watch again</button></div>` : ''}</div>`;
}
function flyTurn(i, t = 0) {
  const x = fly.shots[i], was = fly.shots[fly.i]; Object.assign(fly, {i, t}); if (x !== was) { fly.cut = true; x.seen = 0; } if (fly.leap !== i) fly.leap = null;
  // The next photo is on the phone before it is shown.
  const soon = fly.shots.slice(i + 1).find(y => y.L && C.PH[y.L.id]); if (soon) new Image().src = `data/photos/${soon.L.id}.webp`;
  fly.el.querySelector('.fcard').innerHTML = flyCard(x);
  if (x.kind === 'end') flyPlay(false); if (i) fly.el.querySelector('.maplibregl-compact-show')?.classList.remove('maplibregl-compact-show'); // the map's credits fold away after the first picture
  fly.el.querySelectorAll('.fbar i').forEach((b, n) => { b.firstChild.style.width = n < x.day ? '100%' : '0'; });
}
function flyPlay(on) { fly.on = on; const b = fly.el.querySelector('[data-fly=play]'); b.innerHTML = on ? HOLD : PLAY; b.setAttribute('aria-label', on ? 'Pause' : 'Play'); b.hidden = fly.shots[fly.i].kind === 'end'; }
// One step on or back: a place, a night or the end, not the road between.
function flyStep(n) { let i = fly.i + n; while (fly.shots[i]?.kind === 'go') i += n; if (!fly.shots[i]) return; fly.leap = i; flyTurn(i); if (n < 0 && !fly.still) flyPlay(true); fly.cam = null; }

async function openFly(st) {
  if (!window.maplibregl) return toast('The map is not here yet<small>Try again in a moment.</small>');
  drill(); openSheet(`<div id="fly" aria-label="Fly over your trip" role="region"><div class="fmap"></div><div class="veil"></div><div class="fbar" aria-hidden="true">${st.drive.see.map(() => '<i><b></b></i>').join('')}</div><p class="fclock" aria-hidden="true"></p>
    <div class="flow"><div class="fcard" aria-live="polite"></div><div class="fbtn"><button data-fly="back" aria-label="One stop back">${ICON.back}</button><button data-fly="play" aria-label="Pause">${HOLD}</button><button data-fly="next" aria-label="Next stop">${ICON.back}</button></div></div></div>`);
  const mine = fly = {st, el: $('fly'), i: 0, t: 0, on: false, cam: null, still: reduced(), days: st.drive.see.length, slow: 0};
  await Promise.all([C.photos, C.why, countriesReady.catch(() => {})]); const style = await pickStyle(); if (fly !== mine || !mine.el.isConnected) return;
  fly.shots = flyShots(st); fly.places = fly.shots.filter(x => x.L).length; fly.km = rideDays(st).reduce((a, d) => a + d.km, 0);
  const m = fly.map = new maplibregl.Map({container: mine.el.querySelector('.fmap'), style: flyStyle(style), interactive: false, attributionControl: {compact: true}, maxPitch: 80, fadeDuration: 0, centerClampedToGround: false, ...flyAll()});
  m.on('error', () => {}); // no signal: the flight goes on over the map there is
  m.once('style.load', () => { // not 'load', which waits for every tile
    if (fly !== mine) return;
    const pt = (p, night) => ({type: 'Feature', properties: {night}, geometry: {type: 'Point', coordinates: [p.lon, p.lat]}});
    m.addSource('trip', {type: 'geojson', data: {type: 'Feature', properties: {}, geometry: {type: 'LineString', coordinates: st.drive.coords}}}); m.addSource('stops', {type: 'geojson', data: {type: 'FeatureCollection', features: fly.shots.filter(x => x.p).map(x => pt(x.p, x.kind === 'night'))}});
    const wide = (a, b) => ['interpolate', ['linear'], ['zoom'], 6, a, 12, b], line = {'line-cap': 'round', 'line-join': 'round'};
    m.addLayer({id: 'trip-edge', type: 'line', source: 'trip', layout: line, paint: {'line-color': '#0a171b', 'line-width': wide(5, 11)}}); m.addLayer({id: 'trip', type: 'line', source: 'trip', layout: line, paint: {'line-color': '#ffd166', 'line-width': wide(2.5, 6)}});
    m.addLayer({id: 'stops', type: 'circle', source: 'stops', paint: {'circle-color': ['case', ['get', 'night'], '#2c3f63', '#d23f1b'], 'circle-radius': wide(5, 10), 'circle-stroke-color': '#fff', 'circle-stroke-width': 2.5}});
    const van = document.createElement('div'); van.className = 'fvan'; van.innerHTML = ico(C.TYPES.mh.icon); fly.van = new maplibregl.Marker({element: van}).setLngLat(st.drive.coords[0]).addTo(m);
    flyTurn(0); flyPlay(!fly.still); fly.last = performance.now(); fly.wait = fly.last + 5000; requestAnimationFrame(now => flyLoop(mine, now));
  });
  mine.el.onclick = e => {
    const b = e.target.closest('[data-fly]')?.dataset.fly; if (!b || !fly.shots) return;
    if (b === 'share') return sharePlan(st); if (b === 'film') return need('reel').then(ok => ok && openReel(st)); if (b === 'again') { flyTurn(0); fly.cam = null; return flyPlay(!fly.still); }
    b === 'play' ? flyPlay(!fly.on) : flyStep(b === 'next' ? 1 : -1);
  };
  navigator.wakeLock?.request('screen').then(l => { if (fly === mine && mine.el.isConnected) mine.lock = l; else l.release(); }, () => {});
  window.StillMetrics?.hit('fly-trip');
}
// The map to fly over: hills under it, shaded by the sun, and only the names that tell where you are.
function flyStyle(s) {
  s.layers = s.layers.filter(l => l.type !== 'symbol' || /water|label_(city|town|village|country|state)|peak/.test(l.id));
  if (navigator.onLine && !navigator.connection?.saveData) {
    s.sources.hills = {type: 'raster-dem', tiles: [HILLS], encoding: 'terrarium', tileSize: 256, maxzoom: 11, attribution: '<a href="legal.html">Terrain Tiles</a>'}; s.terrain = {source: 'hills', exaggeration: 1.4};
    const i = s.layers.findIndex(l => l.type === 'symbol' || /^(road|tunnel|bridge|boundary|building|borders)/.test(l.id));
    s.layers.splice(i < 0 ? s.layers.length : i, 0, {id: 'hills', type: 'hillshade', source: 'hills', paint: {'hillshade-exaggeration': .55, 'hillshade-shadow-color': '#3d4b5c', 'hillshade-highlight-color': '#fff8e6', 'hillshade-accent-color': '#5d6b6e', 'hillshade-illumination-anchor': 'map'}});
  }
  return s;
}
const flyAll = () => { const b = fly.st.drive.coords.reduce((bb, c) => bb.extend(c), new maplibregl.LngLatBounds()); return {bounds: b, fitBoundsOptions: {padding: {top: 110, bottom: 210, left: 36, right: 36}}}; };
function flyLoop(mine, now) {
  if (fly !== mine || !mine.el.isConnected || !sheet.classList.contains('on')) return flyStop(mine);
  requestAnimationFrame(n => flyLoop(mine, n));
  // A phone that can't keep up draws fewer pixels after three slow seconds, then a flat map.
  const gap = (now - fly.last) / 1000; if (fly.on && gap < 2) { fly.slow = Math.max(0, fly.slow + (gap > .07 ? gap : -gap / 2)); if (fly.slow > 3) { fly.slow = 0; fly.map.getPixelRatio() > 1 ? fly.map.setPixelRatio(1) : fly.map.setTerrain(null); } }
  let dt = Math.min(.25, gap), x = fly.shots[fly.i]; fly.last = now; const m = fly.map, here = m.areTilesLoaded();
  // Weak signal: the first picture waits for the map (5 s at most), after that the flight slows down until the map has caught up.
  if (!here) dt *= x.kind === 'all' ? +(now > fly.wait) : .45;
  if (fly.on) { fly.t += dt; if (fly.t >= x.s) { flyTurn(fly.i + 1); x = fly.shots[fly.i]; } }
  else if (fly.cam && !fly.cut && (!x.p || x.seen > 15)) return;
  const t = Math.min(fly.t, x.s); fly.cut = false;
  const same = fly.shots.filter(y => y.day === x.day), all = same.reduce((a, y) => a + y.s, 0) || 1, done = same.slice(0, same.indexOf(x)).reduce((a, y) => a + y.s, 0) + t, bar = fly.el.querySelectorAll('.fbar i')[x.day]; if (bar) bar.firstChild.style.width = done / all * 100 + '%';
  const [el, h] = [].concat(x.light ? sunUp(x, t) : 30), txt = h == null ? '' : clock(Math.round(h * 4) / 4), ck = fly.el.querySelector('.fclock'); if (ck.textContent !== txt) ck.textContent = txt;
  if (!x.d) {
    flyLight(30, 315); fly.van.getElement().hidden = true;
    if (fly.whole !== fly.i) { fly.whole = fly.i; const {bounds, fitBoundsOptions} = flyAll(); m.fitBounds(bounds, {...fitBoundsOptions, bearing: 0, pitch: x.kind === 'end' && !fly.still ? 35 : 0, duration: x.kind === 'end' && !fly.still ? 2500 : 0}); }
    fly.cam = null; return;
  }
  if (x.p && !(x.seen > 15)) { x.view = openTo(x.p, x.view?.[0] ?? fly.cam?.turn ?? 20); x.seen = here ? (x.seen || 0) + 1 : 0; } // looked at again until the hills around it have come for good
  fly.whole = null; const c = flyCam(x, t), was = fly.cam, p = x.p || c;
  flyLight(el, h == null ? 315 : StillWx.sunAt(Date.parse(fly.st.drive.lit[x.day][1] + 'T00:00Z') + (h - zoneH(x.light.z, Date.parse(fly.st.drive.lit[x.day][1] + 'T12:00Z'))) * 36e5, p.lat, p.lon)[1]);
  // The turn follows the road softly; from the whole trip the camera comes down in the first shot's own time.
  const soft = was ? 1 - Math.exp(-dt * 1.8) : 1, by = was ? ((c.turn - was.turn) % 360 + 540) % 360 - 180 : 0;
  // The ground under the camera's aim, followed softly so it never bobs with every ridge.
  const land = m.queryTerrainElevation([c.lon, c.lat]) || 0;
  fly.cam = {land: was && x.seen !== 0 ? mix(was.land, land, 1 - Math.exp(-dt * 3)) : land, turn: was ? was.turn + Math.max(-50 * dt, Math.min(50 * dt, by * soft)) : c.turn, zoom: was ? mix(was.zoom, c.zoom, 1 - Math.exp(-dt * 4)) : c.zoom, pitch: was ? mix(was.pitch, c.pitch, soft) : c.pitch};
  m.jumpTo({center: [c.lon, c.lat], elevation: fly.cam.land, zoom: fly.cam.zoom, pitch: fly.cam.pitch, bearing: fly.cam.turn, padding: {bottom: 120, top: 0, left: 0, right: 0}});
  fly.van.getElement().hidden = !c.van; if (c.van) fly.van.setLngLat([c.van.lon, c.van.lat]);
}
function flyStop(f) { f.lock?.release?.().catch(() => {}); f.map?.remove(); if (fly === f) fly = null; }
