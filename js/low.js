// Too low for the van: every height limit on a planned trip's road (low bridges, tunnels, barriers) against the height of your van,
// and a way around the ones it does not fit under, which then joins the trip, its map, its guide and the day's navigation.
// Limits are from OpenStreetMap (tools/heights.py, data/low/). Checked on the phone; only the way around needs signal.
// Shares the top-level names of js/app.js (classic scripts, one global scope).
// off: km a limit may lie from the road's line, both drawn from the same map. turn: degrees between them, so a road crossing on a bridge is not taken for one below it. room: metres to spare.
const LOW = {off: .012, turn: 30, room: .1, van: {van: 2, camper: 2.8, home: 3.1}, around: [1.2, 3, 6]};
const vanHt = () => S.settings.vHt || LOW.van[vanKit().v];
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
// The trip's own: which day each limit is on, and how far into that day. Kept in st.low until the road changes; null with no signal and no data yet.
async function lowPlan(st) {
  const D = st.drive; if (!D) return null; if (st.low?.drive === D) return st.low;
  const hits = await lowOn(D.coords); if (!hits) return null; const days = rideDays(st);
  return st.low = {drive: D, all: hits.map(x => { let d = days.findIndex(d => d.km && x.km >= d.a - .01 && x.km <= d.a + d.km + .01); if (d < 0) d = days.findLastIndex(d => d.km); return {...x, d, into: x.km - days[d].a}; })};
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
// The trip's road with the chosen ways around in it. One whose ends the road no longer passes waits, in case the trip comes back that way.
function roundRoad(st, rt) {
  if (!rt.exact) return rt; const same = (p, q) => p[0] === q[0] && p[1] === q[1]; let {coords} = rt, {km} = rt;
  st.on = []; for (const r of JSON.parse(st.round)) { const i = coords.findIndex(p => same(p, r.a)), j = coords.findIndex((p, k) => k > i && same(p, r.b)); if (i < 0 || j < 0) continue; coords = [...coords.slice(0, i), ...r.c, ...coords.slice(j + 1)]; km += r.more; st.on.push(r); }
  return {...rt, coords, km, hours: rt.hours * km / rt.km};
}
const setRound = (st, f) => { const l = f(JSON.parse(st.round || '[]')); if (l.length) st.round = JSON.stringify(l); else delete st.round; saveTrip(st); sheetStack.length = 0; syncLayers(); if (st.kind === 'days') replan(st, '', 0); else { openRoute(); planRoute(st); } };

// ----- on the trip -----
const lowName = h => `Height limit ${h} m`, LOWI = ico('M4 20V9a8 8 0 0 1 16 0v11M2 20h5M17 20h5M12 10v8M9.5 12.5 12 10l2.5 2.5');
const lowSay = n => n > 1 ? `Too low for your van: ${n} places` : n ? 'Too low for your van: one place' : 'No road too low that we know of';
async function paintLow(st) {
  const box = $('rlow'), days = [...sheet.querySelectorAll('[data-low]')], drive = [...sheet.querySelectorAll('[data-go]')], L = await lowPlan(st); if (!box || !L) return;
  const past = st.past || 0, bad = L.all.filter(x => x.d >= (st.gone || 0) && tooLow(x)), on = (st.round && st.on || []).length;
  box.innerHTML = `<button class="keep${bad.length ? ' low' : ''}">${LOWI}<span><b>${lowSay(bad.length)}</b><small>${bad.length ? 'Tap to find a way around' : on ? 'The trip goes around what is too low' : S.settings.vHt ? `Checked for a van ${S.settings.vHt} m high` : `Checked for a van ${vanHt()} m high. Tap to set yours.`}</small></span></button>`;
  box.firstChild.onclick = () => openLow(st);
  days.forEach(b => { const xs = L.all.filter(x => x.d === +b.dataset.low && tooLow(x)); b.innerHTML = xs.map(x => `<p class="small warn"><span>${lowName(x.h)}</span>, <span>${kmFar(x.into)} into the day</span></p>`).join(''); });
  // Navigation knows nothing of heights: the day's link goes past the way around, before the places it has room for (three on a phone).
  const road = rideDays(st), ways = (st.round && st.on || []).map(r => { let b = null; road.forEach((d, i) => { const p = d.pts.length > 1 && onRoad(d.pts, r.via, .5); if (p && (!b || p.off < b.off)) b = {...p, i}; }); return b && {i: b.i, km: b.km, p: r.via}; }).filter(Boolean);
  drive.forEach(a => {
    const i = +a.dataset.go, mine = ways.filter(w => w.i === i).slice(0, 3); if (!mine.length) return;
    const u = new URL(a.href), see = (u.searchParams.get('waypoints') || '').split('|').filter(Boolean).slice(0, 3 - mine.length).map(s => { const [lat, lon] = s.split(',').map(Number); return {p: {lat, lon}, km: onRoad(road[i].pts, {lat, lon})?.km ?? 0}; });
    u.searchParams.set('waypoints', [...see, ...mine].sort((x, y) => x.km - y.km).map(x => x.p.lat.toFixed(5) + ',' + x.p.lon.toFixed(5)).join('|')); a.href = u.href;
  });
}

// ----- its own screen: each limit that is too low, the way around it, and the height it is checked for -----
function openLow(st) {
  window.StillMetrics?.hit('trip-low'); drill(); const ways = new Map();
  const draw = () => {
    const past = st.past || 0, bad = st.low.all.filter(x => x.d >= (st.gone || 0) && tooLow(x)), on = st.round && st.on || [], least = Math.min(...st.low.all.map(x => x.h));
    const where = x => `<span>Day ${x.d + 1 + past}</span> · <span>${kmFar(x.into)} into the day</span>`;
    openSheet(`<h2>Does the van fit under?</h2><p class="pkway" id="lwSay">${lowSay(bad.length)}</p>
      <label for="lwH">Height of your van (m)</label><input id="lwH" type="number" inputmode="decimal" min="1.5" max="4.5" step="0.05" value="${S.settings.vHt || ''}" placeholder="${vanHt()}">
      <p class="small muted" style="margin:6px 0 0">Measure to the highest point, with roof boxes and air conditioning. We keep 10 cm to spare.</p>
      ${bad.map((x, i) => { const w = ways.get(x); return `<section class="day" data-at="${i}"><h3>${lowName(x.h)}</h3><p class="small muted" style="margin:0">${where(x)}</p>
        ${w ? `<p style="margin:10px 0 0"><span>${w.more < .1 ? 'The way around is just as short' : `The way around is ${kmFar(w.more)} longer`}</span></p>` : w === false ? '<p class="small warn" style="margin:10px 0 0">We found no way around nearby. Plan this day another way.</p>' : ''}
        <div class="row" style="margin-top:10px">${w ? `<button class="btn small" data-take="${i}">Take the way around</button>` : w === false ? '' : `<button class="btn small" data-find="${i}">Find a way around</button>`}<button class="btn small alt" data-map="${i}">Show on the map</button></div></section>`; }).join('')}
      ${!bad.length && isFinite(least) ? `<p style="margin:14px 0 0"><span>Lowest on your road: ${least} m</span></p>` : ''}
      ${on.length ? `<h3 style="margin:22px 0 4px">Ways around in this trip</h3><ul class="list" id="lwOn">${on.map((r, i) => `<li><b>${lowName(r.h)}</b><button class="btn small alt" data-undo="${i}">Undo</button></li>`).join('')}</ul>` : ''}
      <p class="small muted" style="margin:18px 0 0">Limits are from OpenStreetMap, and some are missing. The sign at the road always decides. Google Maps does not know how high your van is.</p>`);
    const each = (k, f) => sheet.querySelectorAll(`[data-${k}]`).forEach(b => b.onclick = () => f(+b.dataset[k], b));
    $('lwH').onchange = e => { const v = +e.target.value; S.settings.vHt = v >= 1 && v <= 5 ? v : 0; save(); refresh(); ways.clear(); redraw('#lwH'); };
    each('map', i => { flyTo(bad[i].lon, bad[i].lat, 15); setSel(bad[i].lon, bad[i].lat); closeSheet(); });
    each('find', async (i, b) => {
      b.disabled = true; b.textContent = 'Looking for a way around…'; const w = await wayAround(st, bad[i]); if (!b.isConnected) return;
      if (w === null) { b.disabled = false; b.textContent = 'Find a way around'; return toast('Finding a way around needs signal<small>Try again when you are online.</small>'); }
      ways.set(bad[i], w); redraw(`[data-at="${i}"] button`);
    });
    each('take', i => { setRound(st, l => [...l, ways.get(bad[i])]); toast('The trip goes around it now<small>The guide and the day\'s navigation go that way too.</small>'); });
    each('undo', i => setRound(st, l => l.filter(r => JSON.stringify(r) !== JSON.stringify(on[i]))));
  };
  const redraw = sel => { const y = sheet.scrollTop; draw(); sheet.scrollTop = y; sheet.querySelector(sel)?.focus({preventScroll: true}); };
  draw();
}
