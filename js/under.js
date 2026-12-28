// Does the van fit: every limit on a road (height, width, length, weight) against your van, and a way around the ones it is over.
// Used by the trip (js/low.js) and by Navigate: before you drive to a place, the road there is checked, and the link to Google Maps,
// which knows no van's size, goes around. Limits are from OpenStreetMap (tools/limits.py, data/limit/), checked on the phone.
// Shares the top-level names of js/app.js (classic scripts, one global scope).
// off: km a limit may lie from the road's line, both drawn from the same map. turn: degrees between them, so a road crossing on a bridge is not taken for one below it. room: metres to spare in height.
const LOW = {off: .012, turn: 30, room: .1, around: [1.2, 3, 6]};
// What a van is measured in: the setting, sizes by kind of van until it is set (van, camper, home), what a van can be, the limit's name.
const SIZES = {
  high: {set: 'vHt', by: [2, 2.8, 3.1], min: 1, max: 5, label: 'Height (m)', name: m => `Height limit ${m} m`},
  wide: {set: 'vWd', by: [2, 2.05, 2.3], min: 1.5, max: 2.6, label: 'Width (m)', name: m => `Width limit ${m} m`},
  long: {set: 'vLen', by: [6, 6, 7], min: 2, max: 15, label: 'Length (m)', name: m => `Length limit ${m} m`},
  heavy: {set: 'vWt', by: [3.5, 3.5, 3.5], min: 1, max: 7.5, label: 'Weight (t)', name: m => `Weight limit ${m} t`}};
const vanIs = k => S.settings[SIZES[k].set] || SIZES[k].by[Math.max(0, ['van', 'camper', 'home'].indexOf(S.settings.kit?.v || 'camper'))];
const vanSize = () => `${vanIs('long')} m long, ${vanIs('wide')} m wide, ${vanIs('high')} m high`;
const vanKey = () => Object.keys(SIZES).map(vanIs).join();
const ptOf = (c, i) => ({lon: c[i][0], lat: c[i][1]});
const runKm = c => { const out = [0]; for (let i = 1; i < c.length; i++) out.push(out[i - 1] + hav(ptOf(c, i - 1), ptOf(c, i))); return out; };

// ----- the limits along a road -----
// One 10 x 10 degree square of limits, sorted into squares of 0.01 degrees. No file: outside Europe. No signal: null, and asked again next time.
const limCells = {};
const limCell = id => limCells[id] ||= fetch(`data/limit/${id}.json`).then(r => r.ok ? r.json() : r.status === 404 ? {} : Promise.reject()).then(all => {
  const by = new Map();
  for (const [kind, {a, o, m, b}] of Object.entries(all)) { let la = 0, lo = 0; a.forEach((d, i) => { la += d; lo += o[i]; const p = {kind, lat: la / 1e5, lon: lo / 1e5, max: m[i] / 100, b: b[i] * 3}, k = limSq(p.lat, p.lon); by.has(k) ? by.get(k).push(p) : by.set(k, [p]); }); }
  return by;
}).catch(() => { delete limCells[id]; return null; });
// The squares for these ids; weight limits from 3.5 t up are files of their own, read only for a heavier van.
const isHeavy = () => vanIs('heavy') > 3.5, limAll = ids => Promise.all([...ids].flatMap(id => isHeavy() ? [id, id + 't'] : [id]).map(limCell));
const limSq = (lat, lon) => Math.floor(lat * 100) + ':' + Math.floor(lon * 100);
// Every limit on the line, in the order it is driven: {kind, max, lat, lon, km}. Points of one stretch, or both ends of one bridge, count once.
async function limOn(coords) {
  const ids = new Set(), hits = []; for (const [lon, lat] of coords) ids.add(`${Math.floor(lat / 10) * 10}_${Math.floor(lon / 10) * 10}`);
  const all = await limAll(ids); if (all.includes(null)) return null;
  let km = 0;
  for (let i = 1; i < coords.length; i++) {
    const [ax, ay] = coords[i - 1], [bx, by] = coords[i], cx = 111.2 * Math.cos(ay * rad), dx = (bx - ax) * cx, dy = (by - ay) * 111.2, len = Math.hypot(dx, dy), way = Math.atan2(dx, dy) / rad, seen = new Set(); if (!len) continue;
    // The squares this piece runs through, a little to each side.
    for (let k = 0, n = Math.ceil(len / .3); k <= n; k++) for (const e of [-2e-4, 2e-4]) for (const f of [-3e-4, 3e-4]) seen.add(limSq(ay + (by - ay) * k / n + e, ax + (bx - ax) * k / n + f));
    for (const s of seen) for (const cell of all) for (const p of cell.get(s) || []) {
      const turn = Math.abs((way - p.b + 450) % 180 - 90); if (turn > LOW.turn) continue;
      const px = (p.lon - ax) * cx, py = (p.lat - ay) * 111.2, t = Math.min(1, Math.max(0, (px * dx + py * dy) / (len * len))); if (Math.hypot(px - dx * t, py - dy * t) <= LOW.off) hits.push({kind: p.kind, max: p.max, lat: p.lat, lon: p.lon, km: km + len * t});
    }
    km += hav(ptOf(coords, i - 1), ptOf(coords, i));
  }
  const out = []; for (const x of hits.sort((a, b) => a.km - b.km)) { const l = out.findLast(y => y.kind === x.kind); if (l && x.km - l.end < .4) { l.end = x.km; if (x.max < l.max) Object.assign(l, {lat: x.lat, lon: x.lon, max: x.max, km: x.km}); } else out.push({...x, end: x.km}); }
  return out.sort((a, b) => a.km - b.km);
}
const overVan = x => x.max < vanIs(x.kind) + (x.kind === 'high' ? LOW.room : 0) - 1e-6;
// A way around kept with an older trip has only h, a height.
const limName = x => SIZES[x.kind || 'high'].name(x.max ?? x.h), LOWI = ico('M4 20V9a8 8 0 0 1 16 0v11M2 20h5M17 20h5M12 10v8M9.5 12.5 12 10l2.5 2.5');
const kmFar = km => km >= 1.5 ? Math.round(km) + ' km' : km >= .95 ? '1 km' : Math.max(1, Math.round(km * 10)) * 100 + ' m';

// ----- the road -----
const VAN = 1.2; // how much longer a van takes than the car the road times are for
async function fetchRoute(...ps) {
  try {
    const ac = new AbortController(); setTimeout(() => ac.abort(), 12000);
    const pts = ps.map(p => (+p.lon).toFixed(3) + ',' + (+p.lat).toFixed(3)).join(';');
    const r = await fetch(API ? `${API}/route/${pts}` : `https://router.project-osrm.org/route/v1/driving/${pts}?overview=full&geometries=geojson`, {signal: ac.signal});
    const j = await r.json(); const rt = j.routes?.[0]; if (!rt) throw 0;
    return {coords: rt.geometry.coordinates, km: rt.distance / 1000, hours: rt.duration / 3600 * VAN, exact: true};
  } catch (e) {
    const coords = [], n = 40; let km = 0;
    for (let k = 1; k < ps.length; k++) { const a = ps[k - 1], b = ps[k]; km += hav(a, b) * 1.3; for (let i = k > 1 ? 1 : 0; i <= n; i++) coords.push([a.lon + (b.lon - a.lon) * i / n, a.lat + (b.lat - a.lat) * i / n]); }
    return {coords, km, hours: km / 70, exact: false};
  }
}

// ----- a way around -----
// Over a bend to one side or the other, wider until one is free of limits your van is over. A spur down to the bend's point and back is cut off.
async function wayAround(st, x) {
  const c = st.drive.coords, km = runKm(c), must = [...st.line.at.map(p => { let b = 0; c.forEach((_, i) => { if (hav(ptOf(c, i), p) < hav(ptOf(c, b), p)) b = i; }); return km[b]; }), 0, km.at(-1)];
  // Leaves the road and joins it again between the trip's own stops, at points that stay on the road when rounded (fetchRoute rounds to about 100 m).
  const lo = Math.max(...must.filter(m => m <= x.km)), hi = Math.min(...must.filter(m => m > x.km)), off = i => hav(ptOf(c, i), {lon: +c[i][0].toFixed(3), lat: +c[i][1].toFixed(3)});
  const join = (from, to, want) => { let b = -1; const far = i => Math.abs(km[i] - want) + 20 * off(i); for (let i = 0; i < c.length; i++) if (km[i] >= from && km[i] <= to && (b < 0 || far(i) < far(b))) b = i; return b; };
  for (const w of LOW.around) {
    const out = 2.5 * w, p = Math.max(lo, x.km - out), q = Math.min(hi, x.end + out), a = join(lo, p, p), b = join(q, hi, q); if (a < 0 || b <= a) continue;
    const A = ptOf(c, a), B = ptOf(c, b), k = Math.cos(x.lat * rad), dx = (B.lon - A.lon) * k, dy = B.lat - A.lat, l = Math.hypot(dx, dy) || 1, found = [];
    for (const s of [1, -1]) {
      const via = {lat: x.lat - s * dx / l * w / 111.2, lon: x.lon + s * dy / l * w / 111.2 / k}, r = await fetchRoute(A, via, B); if (!r.exact) return null;
      let v = 0; r.coords.forEach((_, i) => { if (hav(ptOf(r.coords, i), via) < hav(ptOf(r.coords, v), via)) v = i; });
      let n = 0; while (v - n > 0 && v + n < r.coords.length - 1 && hav(ptOf(r.coords, v - n), ptOf(r.coords, v + n)) < .02) n++;
      const way = [c[a], ...r.coords.slice(0, v - n + 1), ...r.coords.slice(v + n), c[b]], lows = await limOn(way), more = runKm(way).at(-1) - (km[b] - km[a]);
      if (lows && !lows.some(y => overVan(y)) && more < 60) found.push({c: way.map(p => p.map(z => +z.toFixed(5))), more});
    }
    const best = found.sort((p, q) => p.more - q.more)[0]; if (!best) continue;
    // What navigation is sent past: the point of the new way that lies furthest from the old road.
    const old = c.slice(a, b + 1).map(([lon, lat]) => ({lon, lat})); let far = null; for (const [lon, lat] of best.c) { const d = Math.min(...old.map(o => hav(o, {lon, lat}))); if (!far || d > far.d) far = {lon, lat, d}; }
    return {a: c[a], b: c[b], c: best.c, more: Math.max(0, best.more), via: {lon: far.lon, lat: far.lat}, kind: x.kind, max: x.max, lat: x.lat, lon: x.lon};
  }
  return false;
}

// ----- the size of the van, and where the limits come from: on both screens -----
const sizeBox = (title = 'Your van') => `<h3 style="margin:18px 0 0">${title}</h3><div class="grid2" id="lwVan">${Object.entries(SIZES).map(([k, z]) => `<div><label for="lw-${k}">${z.label}</label><input id="lw-${k}" type="number" inputmode="decimal" step="0.05" value="${S.settings[z.set] || ''}" placeholder="${vanIs(k)}"></div>`).join('')}</div>
      <p class="small muted" style="margin:6px 0 0">Measure with roof boxes and air conditioning; we keep 10 cm to spare in height. The weight is the most it may weigh, from its papers.</p>`;
// Centimetres and kilograms are understood too.
const onSize = then => $('lwVan').onchange = e => { const z = SIZES[e.target.id.slice(3)], v = +e.target.value, n = v < 100 ? v : v / (z === SIZES.heavy ? 1000 : 100); S.settings[z.set] = n >= z.min && n <= z.max ? n : 0; save(); refresh(); then('#' + e.target.id); };
const LOWSRC = '<p class="small muted" style="margin:18px 0 0">Limits are from OpenStreetMap, and some are missing. The sign at the road always decides: some weight limits are for lorries only. Google Maps does not know the size of your van.</p>';

// The van on a screen of its own, from the trip form: its kind sets the usual size, and each measure can be set by hand.
async function openVan() {
  if (!await need('kit')) return; const kit = {...vanKit()};
  openSheet(`<h2>Your van</h2><p class="small muted" style="margin:4px 0 0">Every trip goes around roads too low, narrow, short or weak for it, where we know the limit.</p>
    ${segRow('vnKind', 'Which is closest to yours?', kit.v, Object.entries(VANS).map(([k, [l]]) => [k, l]))}${sizeBox('Its size')}${LOWSRC}`);
  const again = sel => { const y = sheet.scrollTop; openVan().then(() => { sheet.scrollTop = y; sheet.querySelector(sel)?.focus({preventScroll: true}); }); };
  bindSeg('vnKind', v => { S.settings.kit = {...kit, v, ...VANS[v][1]}; Object.values(SIZES).forEach(z => { S.settings[z.set] = 0; }); save(); refresh(); }, again); onSize(again);
}

// ----- Navigate -----
// Only from where you are (GPS), and only when some limit the van is over lies on or near the straight line there: most drives ask nothing of the
// road service. Nothing found, or no signal: Navigate stays as it was, and nothing is claimed.
const NAV = {far: 300, ways: 3}, navs = new Map();
async function limNear(a, b) {
  const d = hav(a, b), reach = d * 1.3 + 2, ids = new Set(), pad = (reach - d) / 2 / 111.2 + .01, padX = pad / Math.cos(Math.max(a.lat, b.lat) * rad), ten = x => Math.floor(x / 10) * 10;
  for (let la = ten(Math.min(a.lat, b.lat) - pad); la <= Math.max(a.lat, b.lat) + pad; la += 10) for (let lo = ten(Math.min(a.lon, b.lon) - padX); lo <= Math.max(a.lon, b.lon) + padX; lo += 10) ids.add(`${la}_${lo}`);
  const cells = await limAll(ids); if (cells.includes(null)) return null;
  for (const cell of cells) for (const ps of cell.values()) for (const p of ps) if (overVan(p) && hav(a, p) + hav(p, b) <= reach) return true;
  return false;
}
// The road from a to b: bad = the limits on it that the van is over, via = points that lead navigation around them, more = km added,
// left = how many no way around was found for (null: no signal). step runs when the limits are known, before the ways around are.
async function roadTo(a, b, step) {
  const out = {bad: [], via: [], more: 0, left: 0}; if (hav(a, b) > NAV.far) return out;
  const near = await limNear(a, b), rt = near && await fetchRoute(a, b), hits = rt?.exact ? await limOn(rt.coords) : null; if (near === false) return out; if (!hits) return {...out, left: null};
  const end = runKm(rt.coords).at(-1); out.bad = hits.filter(x => overVan(x)).map(x => ({...x, to: Math.max(0, end - x.km)})); if (!out.bad.length) return out;
  step(out);
  const st = {drive: rt, line: {at: []}}, tried = new Set(), same = x => x.kind + x.lat + ':' + x.lon;
  while (out.left !== null) {
    const x = (await limOn(st.drive.coords)).find(x => overVan(x) && !tried.has(same(x))); if (!x) break; tried.add(same(x));
    const w = out.via.length < NAV.ways && await wayAround(st, x); if (w === null) { out.left = null; break; } if (!w) { out.left++; continue; }
    const c = st.drive.coords; st.drive = {coords: [...c.slice(0, c.indexOf(w.a)), ...w.c, ...c.slice(c.indexOf(w.b) + 1)]}; st.line.at.push(w.via); out.via.push(w.via); out.more += w.more;
  }
  return out;
}
const wayTxt = r => !r.done ? 'Looking for a way around…' : r.left === null ? 'Finding a way around needs signal' : r.left ? 'We found no way around nearby' : r.more < .1 ? 'Navigate goes around, just as short' : `Navigate goes around, ${kmFar(r.more)} longer`;
// The Navigate link to p on the sheet: when the van is over a limit on the road there, a line below it says so and the link goes around.
async function checkNav(p) {
  const a = sheet.querySelector(`a[href*="destination=${p.lat},${p.lon}"]`), from = me && here() === me && me; if (!a || !from) return;
  const box = document.createElement('div'), plain = a.href; box.setAttribute('role', 'status'); (a.closest('.row') || a).after(box);
  const paint = r => {
    a.href = plain + (r.via.length ? '&waypoints=' + r.via.map(v => v.lat.toFixed(5) + ',' + v.lon.toFixed(5)).join('%7C') : '');
    box.innerHTML = !r.bad.length ? '' : `<button class="keep low nav">${LOWI}<span><b><span>${limName(r.bad[0])}</span> <span>on the road there</span></b><small>${wayTxt(r)}</small></span></button>`;
    if (box.firstChild) box.firstChild.onclick = () => openUnder(r, f => { seen = f; }, look);
  };
  // Asked again when the size of the van changes; the line and the link are the same ones, also while its page waits under another screen.
  let turn = 0, seen = null;
  async function look() {
    const n = ++turn, key = [p.lat, p.lon, from.lat.toFixed(3), from.lon.toFixed(3), vanKey()].join(), show = r => { if (n === turn) { paint(r); seen?.(r); } };
    const kept = navs.get(key); if (kept) return show(kept);
    const r = await roadTo(from, p, show); r.done = true; if (r.left !== null) navs.set(key, r); show(r);
  }
  look().catch(() => {});
}
// Its own screen; follow(f) keeps it up to date while ways around are looked for.
function openUnder(r, follow, look) {
  window.StillMetrics?.hit('trip-low'); drill(selKey);
  const draw = r => {
    openSheet(`<h2>Does your van fit?</h2><p class="pkway" id="lwSay">${r.bad.length || r.left === null ? wayTxt(r) : 'No limit in your way that we know of'}</p>
      ${sizeBox()}
      ${r.bad.map((x, i) => `<section class="day"><h3>${limName(x)}</h3><p class="small muted" style="margin:0"><span>${kmFar(x.to)} before the place</span></p><div class="row" style="margin-top:10px"><button class="btn small alt" data-map="${i}">Show on the map</button></div></section>`).join('')}
      ${LOWSRC}`);
    sheet.querySelectorAll('[data-map]').forEach(b => b.onclick = () => { const x = r.bad[+b.dataset.map]; flyTo(x.lon, x.lat, 15); setSel(x.lon, x.lat); closeSheet(); });
    onSize(look); own = $('lwVan');
  };
  let own; draw(r);
  follow(r => { if (!own.isConnected) return; const y = sheet.scrollTop, on = own.contains(document.activeElement) && document.activeElement.id; draw(r); sheet.scrollTop = y; if (on) $(on).focus({preventScroll: true}); });
}
