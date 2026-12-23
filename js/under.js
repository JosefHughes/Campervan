// Under a low bridge: every height limit on a road (bridges, tunnels, barriers) against the height of your van, and a way around the ones
// it does not fit under. Used by the trip (js/low.js) and by Navigate: before you drive to a place, the road there is checked, and the link
// to Google Maps, which knows no heights, goes around. Limits are from OpenStreetMap (tools/heights.py, data/low/), checked on the phone.
// Shares the top-level names of js/app.js (classic scripts, one global scope).
// off: km a limit may lie from the road's line, both drawn from the same map. turn: degrees between them, so a road crossing on a bridge is not taken for one below it. room: metres to spare.
const LOW = {off: .012, turn: 30, room: .1, van: {van: 2, camper: 2.8, home: 3.1}, around: [1.2, 3, 6]};
const vanHt = () => S.settings.vHt || LOW.van[S.settings.kit?.v || 'camper'];
const ptOf = (c, i) => ({lon: c[i][0], lat: c[i][1]});
const runKm = c => { const out = [0]; for (let i = 1; i < c.length; i++) out.push(out[i - 1] + hav(ptOf(c, i - 1), ptOf(c, i))); return out; };

// ----- the limits along a road -----
// One 10 x 10 degree square of limits, sorted into squares of 0.01 degrees. No file: outside Europe. No signal: null, and asked again next time.
const lowCells = {};
const lowCell = id => lowCells[id] ||= fetch(`data/low/${id}.json`).then(r => r.ok ? r.json() : r.status === 404 ? {a: []} : Promise.reject()).then(({a, o, h, b}) => {
  const by = new Map(); let la = 0, lo = 0;
  a.forEach((d, i) => { la += d; lo += o[i]; const p = {lat: la / 1e5, lon: lo / 1e5, h: h[i] / 100, b: b[i] * 3}, k = lowSq(p.lat, p.lon); by.has(k) ? by.get(k).push(p) : by.set(k, [p]); }); return by;
}).catch(() => { delete lowCells[id]; return null; });
const lowSq = (lat, lon) => Math.floor(lat * 100) + ':' + Math.floor(lon * 100);
// Every limit on the line, in the order it is driven: {lat, lon, h, km}. Points of one stretch, or both ends of one bridge, count once.
async function lowOn(coords) {
  const cells = new Map(), hits = []; for (const [lon, lat] of coords) cells.set(`${Math.floor(lat / 10) * 10}_${Math.floor(lon / 10) * 10}`, null);
  await Promise.all([...cells.keys()].map(async id => cells.set(id, await lowCell(id)))); const all = [...cells.values()]; if (all.includes(null)) return null;
  let km = 0;
  for (let i = 1; i < coords.length; i++) {
    const [ax, ay] = coords[i - 1], [bx, by] = coords[i], cx = 111.2 * Math.cos(ay * rad), dx = (bx - ax) * cx, dy = (by - ay) * 111.2, len = Math.hypot(dx, dy), way = Math.atan2(dx, dy) / rad, seen = new Set(); if (!len) continue;
    // The squares this piece runs through, a little to each side.
    for (let k = 0, n = Math.ceil(len / .3); k <= n; k++) for (const e of [-2e-4, 2e-4]) for (const f of [-3e-4, 3e-4]) seen.add(lowSq(ay + (by - ay) * k / n + e, ax + (bx - ax) * k / n + f));
    for (const s of seen) for (const cell of all) for (const p of cell.get(s) || []) {
      const turn = Math.abs((way - p.b + 450) % 180 - 90); if (turn > LOW.turn) continue;
      const px = (p.lon - ax) * cx, py = (p.lat - ay) * 111.2, t = Math.min(1, Math.max(0, (px * dx + py * dy) / (len * len))); if (Math.hypot(px - dx * t, py - dy * t) <= LOW.off) hits.push({lat: p.lat, lon: p.lon, h: p.h, km: km + len * t});
    }
    km += hav(ptOf(coords, i - 1), ptOf(coords, i));
  }
  const out = []; for (const x of hits.sort((a, b) => a.km - b.km)) { const l = out.at(-1); if (l && x.km - l.end < .4) { l.end = x.km; if (x.h < l.h) Object.assign(l, {lat: x.lat, lon: x.lon, h: x.h, km: x.km}); } else out.push({...x, end: x.km}); }
  return out;
}
const tooLow = (x, ht = vanHt()) => x.h < ht + LOW.room - 1e-6;
const lowName = h => `Height limit ${h} m`, LOWI = ico('M4 20V9a8 8 0 0 1 16 0v11M2 20h5M17 20h5M12 10v8M9.5 12.5 12 10l2.5 2.5');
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
// Over a bend to one side or the other, wider until one is free of limits your van is too high for. A spur down to the bend's point and back is cut off.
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
      const way = [c[a], ...r.coords.slice(0, v - n + 1), ...r.coords.slice(v + n), c[b]], lows = await lowOn(way), more = runKm(way).at(-1) - (km[b] - km[a]);
      if (lows && !lows.some(y => tooLow(y)) && more < 60) found.push({c: way.map(p => p.map(z => +z.toFixed(5))), more});
    }
    const best = found.sort((p, q) => p.more - q.more)[0]; if (!best) continue;
    // What navigation is sent past: the point of the new way that lies furthest from the old road.
    const old = c.slice(a, b + 1).map(([lon, lat]) => ({lon, lat})); let far = null; for (const [lon, lat] of best.c) { const d = Math.min(...old.map(o => hav(o, {lon, lat}))); if (!far || d > far.d) far = {lon, lat, d}; }
    return {a: c[a], b: c[b], c: best.c, more: Math.max(0, best.more), via: {lon: far.lon, lat: far.lat}, h: x.h, lat: x.lat, lon: x.lon};
  }
  return false;
}

// ----- the height of the van, and where the limits come from: on both screens -----
const heightBox = () => `<label for="lwH">Height of your van (m)</label><input id="lwH" type="number" inputmode="decimal" min="1.5" max="4.5" step="0.05" value="${S.settings.vHt || ''}" placeholder="${vanHt()}">
      <p class="small muted" style="margin:6px 0 0">Measure to the highest point, with roof boxes and air conditioning. We keep 10 cm to spare.</p>`;
const onHeight = then => { $('lwH').onchange = e => { const v = +e.target.value; S.settings.vHt = v >= 1 && v <= 5 ? v : 0; save(); refresh(); then(); }; };
const LOWSRC = '<p class="small muted" style="margin:18px 0 0">Limits are from OpenStreetMap, and some are missing. The sign at the road always decides. Google Maps does not know how high your van is.</p>';

// ----- Navigate -----
// Only from where you are (GPS), and only when some limit too low for the van lies on or near the straight line there: most drives ask nothing of the
// road service. Nothing found, or no signal: Navigate stays as it was, and nothing is claimed.
const NAV = {far: 300, ways: 3}, navs = new Map();
async function lowNear(a, b) {
  const d = hav(a, b), reach = d * 1.3 + 2, ids = new Set(), pad = (reach - d) / 2 / 111.2 + .01, padX = pad / Math.cos(Math.max(a.lat, b.lat) * rad), ten = x => Math.floor(x / 10) * 10;
  for (let la = ten(Math.min(a.lat, b.lat) - pad); la <= Math.max(a.lat, b.lat) + pad; la += 10) for (let lo = ten(Math.min(a.lon, b.lon) - padX); lo <= Math.max(a.lon, b.lon) + padX; lo += 10) ids.add(`${la}_${lo}`);
  const cells = await Promise.all([...ids].map(lowCell)), ht = vanHt(); if (cells.includes(null)) return null;
  for (const cell of cells) for (const ps of cell.values()) for (const p of ps) if (tooLow(p, ht) && hav(a, p) + hav(p, b) <= reach) return true;
  return false;
}
// The road from a to b: bad = the limits on it that are too low, via = points that lead navigation around them, more = km added,
// left = how many no way around was found for (null: no signal). step runs when the limits are known, before the ways around are.
async function roadTo(a, b, step) {
  const out = {bad: [], via: [], more: 0, left: 0}; if (hav(a, b) > NAV.far) return out;
  const near = await lowNear(a, b), rt = near && await fetchRoute(a, b), hits = rt?.exact ? await lowOn(rt.coords) : null; if (near === false) return out; if (!hits) return {...out, left: null};
  const end = runKm(rt.coords).at(-1); out.bad = hits.filter(x => tooLow(x)).map(x => ({...x, to: Math.max(0, end - x.km)})); if (!out.bad.length) return out;
  step(out);
  const st = {drive: rt, line: {at: []}}, tried = new Set(), same = x => x.lat + ':' + x.lon;
  while (out.left !== null) {
    const x = (await lowOn(st.drive.coords)).find(x => tooLow(x) && !tried.has(same(x))); if (!x) break; tried.add(same(x));
    const w = out.via.length < NAV.ways && await wayAround(st, x); if (w === null) { out.left = null; break; } if (!w) { out.left++; continue; }
    const c = st.drive.coords; st.drive = {coords: [...c.slice(0, c.indexOf(w.a)), ...w.c, ...c.slice(c.indexOf(w.b) + 1)]}; st.line.at.push(w.via); out.via.push(w.via); out.more += w.more;
  }
  return out;
}
const wayTxt = r => !r.done ? 'Looking for a way around…' : r.left === null ? 'Finding a way around needs signal' : r.left ? 'We found no way around nearby' : r.more < .1 ? 'Navigate goes around, just as short' : `Navigate goes around, ${kmFar(r.more)} longer`;
// The Navigate link to p on the sheet: when a limit on the road there is too low, a line below it says so and the link goes around.
async function checkNav(p) {
  const a = sheet.querySelector(`a[href*="destination=${p.lat},${p.lon}"]`), from = me && here() === me && me; if (!a || !from) return;
  const box = document.createElement('div'), plain = a.href; box.setAttribute('role', 'status'); (a.closest('.row') || a).after(box);
  const paint = r => {
    a.href = plain + (r.via.length ? '&waypoints=' + r.via.map(v => v.lat.toFixed(5) + ',' + v.lon.toFixed(5)).join('%7C') : '');
    box.innerHTML = !r.bad.length ? '' : `<button class="keep low nav">${LOWI}<span><b>${lowName(Math.min(...r.bad.map(x => x.h)))} on the road there</b><small>${wayTxt(r)}</small></span></button>`;
    if (box.firstChild) box.firstChild.onclick = () => openUnder(r, f => { seen = f; }, look);
  };
  // Asked again when the height of the van changes; the line and the link are the same ones, also while its page waits under another screen.
  let turn = 0, seen = null;
  async function look() {
    const n = ++turn, key = [p.lat, p.lon, from.lat.toFixed(3), from.lon.toFixed(3), vanHt()].join(), show = r => { if (n === turn) { paint(r); seen?.(r); } };
    const kept = navs.get(key); if (kept) return show(kept);
    const r = await roadTo(from, p, show); r.done = true; if (r.left !== null) navs.set(key, r); show(r);
  }
  look().catch(() => {});
}
// Its own screen; follow(f) keeps it up to date while ways around are looked for.
function openUnder(r, follow, look) {
  window.StillMetrics?.hit('trip-low'); drill(selKey);
  const draw = r => {
    openSheet(`<h2>Does the van fit under?</h2><p class="pkway" id="lwSay">${r.bad.length || r.left === null ? wayTxt(r) : 'No road too low that we know of'}</p>
      ${heightBox()}
      ${r.bad.map((x, i) => `<section class="day"><h3>${lowName(x.h)}</h3><p class="small muted" style="margin:0"><span>${kmFar(x.to)} before the place</span></p><div class="row" style="margin-top:10px"><button class="btn small alt" data-map="${i}">Show on the map</button></div></section>`).join('')}
      ${LOWSRC}`);
    sheet.querySelectorAll('[data-map]').forEach(b => b.onclick = () => { const x = r.bad[+b.dataset.map]; flyTo(x.lon, x.lat, 15); setSel(x.lon, x.lat); closeSheet(); });
    onHeight(look); own = $('lwH');
  };
  let own; draw(r);
  follow(r => { if (!own.isConnected) return; const y = sheet.scrollTop, on = document.activeElement === own; draw(r); sheet.scrollTop = y; if (on) own.focus({preventScroll: true}); });
}
