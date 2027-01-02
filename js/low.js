// Not for your van: every limit on a planned trip's road (low bridges, narrow streets, weak bridges, tight bends) against the size of your van,
// and a way around the ones it is over, which then joins the trip, its map, its guide and the day's navigation.
// The limits, the road and the search for a way around are in js/under.js, shared with Navigate.
// Shares the top-level names of js/app.js (classic scripts, one global scope).

// The trip's own: which day each limit is on, and how far into that day. Kept in st.low until the road changes; null with no signal and no data yet.
async function lowPlan(st) {
  const D = st.drive; if (!D) return null; const heavy = isHeavy(); if (st.low?.drive === D && st.low.heavy === heavy) return st.low;
  const hits = await limOn(D.coords); if (!hits) return null; const days = rideDays(st);
  return st.low = {drive: D, heavy, all: hits.map(x => { let d = days.findIndex(d => d.km && x.km >= d.a - .01 && x.km <= d.a + d.km + .01); if (d < 0) d = days.findLastIndex(d => d.km); return {...x, d, into: x.km - days[d].a}; })};
}

// The road as this van can drive it: every limit it is over is gone around, before the trip is shown. The ways around are kept with the trip.
// What stays is a limit with no way around nearby (st.stuck), one the traveller chose to pass (st.okay), or one that waits for signal.
const limKey = x => (x.kind || 'high') + (+x.lat).toFixed(4) + ',' + (+x.lon).toFixed(4);
async function fitRoad(st, rt, stops) {
  const over = r => overVan({kind: r.kind || 'high', max: r.max ?? r.h}), okay = st.okay || []; let ways = JSON.parse(st.round || '[]').filter(r => over(r) && !okay.includes(limKey(r))); st.stuck ||= new Set();
  const lay = () => { if (ways.length) st.round = JSON.stringify(ways); else delete st.round; st.on = []; return ways.length ? roundRoad(st, rt) : rt; };
  let road = lay();
  for (let k = 0; k < 3; k++) { // a way around can meet the next limit
    const bad = (await limOn(road.coords) || []).filter(x => overVan(x) && !okay.includes(limKey(x)) && !st.stuck.has(limKey(x))).slice(0, 12); if (!bad.length) break;
    const found = await Promise.all(bad.map(x => wayAround({drive: road, line: {at: stops}}, x))); if (found.every(w => w === null)) break;
    found.forEach((w, i) => { if (w) ways.push(w); else if (w === false) st.stuck.add(limKey(bad[i])); });
    const was = ways.length; road = lay(); ways = ways.filter(r => st.on.includes(r) || st.on.some(o => limKey(o) === limKey(r))); if (ways.length < was) road = lay();
  }
  return road;
}

// The trip's road with the chosen ways around in it. One whose ends the road no longer passes waits, in case the trip comes back that way.
function roundRoad(st, rt) {
  if (!rt.exact) return rt; const same = (p, q) => p[0] === q[0] && p[1] === q[1]; let {coords} = rt, {km} = rt;
  st.on = []; for (const r of JSON.parse(st.round)) { const i = coords.findIndex(p => same(p, r.a)), j = coords.findIndex((p, k) => k > i && same(p, r.b)); if (i < 0 || j < 0) continue; coords = [...coords.slice(0, i), ...r.c, ...coords.slice(j + 1)]; km += r.more; st.on.push(r); }
  return {...rt, coords, km, hours: rt.hours * km / rt.km};
}
const setRound = (st, f) => { const l = f(JSON.parse(st.round || '[]')); if (l.length) st.round = JSON.stringify(l); else delete st.round; saveTrip(st); sheetStack.length = 0; syncLayers(); if (st.kind === 'days') replan(st, '', 0); else { openRoute(); planRoute(st); } };

// ----- on the trip -----
const lowSay = n => n > 1 ? `Not for your van: ${n} places` : n ? 'Not for your van: one place' : 'No limit in your way that we know of';
async function paintLow(st) {
  const box = $('rlow'), days = [...sheet.querySelectorAll('[data-low]')], drive = [...sheet.querySelectorAll('[data-go]')], L = await lowPlan(st); if (!box || !L) return;
  const past = st.past || 0, bad = L.all.filter(x => x.d >= (st.gone || 0) && overVan(x)), on = (st.round && st.on || []).length;
  // Nothing in the way needs no words: the van's size is in Settings.
  box.innerHTML = bad.length || on ? `<button class="keep${bad.length ? ' low' : ''}">${LOWI}<span><b>${bad.length ? lowSay(bad.length) : 'The trip goes around the limits'}</b><small>${bad.length ? 'Tap to see where' : lowSay(0)}</small></span></button>` : '';
  if (box.firstChild) box.firstChild.onclick = () => openLow(st); if (bad.length) sheet.querySelector('.cover')?.after(box); else $('rfill')?.before(box); // good news waits with what you want before you set off
  days.forEach(b => { const xs = L.all.filter(x => x.d === +b.dataset.low && overVan(x)); b.innerHTML = xs.map(x => `<p class="small warn"><span>${limName(x)}</span>, <span>${kmFar(x.into)} into the day</span></p>`).join(''); });
  // Navigation knows nothing of limits: the day's link goes past the way around, before the places it has room for (three on a phone).
  const road = rideDays(st), ways = (st.round && st.on || []).map(r => { let b = null; road.forEach((d, i) => { const p = d.pts.length > 1 && onRoad(d.pts, r.via, .5); if (p && (!b || p.off < b.off)) b = {...p, i}; }); return b && {i: b.i, km: b.km, p: r.via}; }).filter(Boolean);
  drive.forEach(a => {
    const i = +a.dataset.go, mine = ways.filter(w => w.i === i).slice(0, 3); if (!mine.length) return;
    const u = new URL(a.href), see = (u.searchParams.get('waypoints') || '').split('|').filter(Boolean).slice(0, 3 - mine.length).map(s => { const [lat, lon] = s.split(',').map(Number); return {p: {lat, lon}, km: onRoad(road[i].pts, {lat, lon})?.km ?? 0}; });
    u.searchParams.set('waypoints', [...see, ...mine].sort((x, y) => x.km - y.km).map(x => x.p.lat.toFixed(5) + ',' + x.p.lon.toFixed(5)).join('|')); a.href = u.href;
  });
}

// ----- its own screen: each limit the van is over, the way around it, and the size it is checked for -----
function openLow(st) {
  window.StillMetrics?.hit('trip-low'); drill(); const ways = new Map(st.low.all.filter(x => st.stuck?.has(limKey(x))).map(x => [x, false]));
  const draw = () => {
    const past = st.past || 0, bad = st.low.all.filter(x => x.d >= (st.gone || 0) && overVan(x)), on = st.round && st.on || [], least = Math.min(...st.low.all.filter(x => x.kind === 'high').map(x => x.max));
    const where = x => `<span>Day ${x.d + 1 + past}</span> · <span>${kmFar(x.into)} into the day</span>`;
    openSheet(`<h2>Does your van fit?</h2><p class="pkway" id="lwSay">${lowSay(bad.length)}</p>
      ${sizeBox()}
      ${bad.map((x, i) => { const w = ways.get(x); return `<section class="day" data-at="${i}"><h3>${limName(x)}</h3><p class="small muted" style="margin:0">${where(x)}</p>
        ${w ? `<p style="margin:10px 0 0"><span>${w.more < .1 ? 'The way around is just as short' : `The way around is ${kmFar(w.more)} longer`}</span></p>` : w === false ? '<p class="small warn" style="margin:10px 0 0">We found no way around nearby. Plan this day another way.</p>' : ''}
        <div class="row" style="margin-top:10px">${w ? `<button class="btn small" data-take="${i}">Take the way around</button>` : w === false ? '' : `<button class="btn small" data-find="${i}">Find a way around</button>`}<button class="btn small alt" data-map="${i}">Show on the map</button></div></section>`; }).join('')}
      ${!bad.length && isFinite(least) ? `<p style="margin:14px 0 0"><span>Lowest on your road: ${least} m</span></p>` : ''}
      ${on.length ? `<h3 style="margin:22px 0 4px">Ways around in this trip</h3><div id="lwOn">${on.map((r, i) => `<div><b>${limName(r)}</b><button class="btn small alt" data-undo="${i}">Undo</button></div>`).join('')}</div>` : ''}
      ${LOWSRC}`);
    const each = (k, f) => sheet.querySelectorAll(`[data-${k}]`).forEach(b => b.onclick = () => f(+b.dataset[k], b));
    onSize(async id => { ways.clear(); sheetStack.at(-1).redo = () => { delete st.stuck; setRound(st, l => l); }; // back on the trip, its road is found anew for this size
      if (!await lowPlan(st)) toast('Limits for a heavier van need signal<small>Try again when you are online.</small>'); if (sheet.querySelector(id)) redraw(id); });
    each('map', i => { flyTo(bad[i].lon, bad[i].lat, 15); setSel(bad[i].lon, bad[i].lat); closeSheet(); });
    each('find', async (i, b) => {
      b.disabled = true; b.textContent = 'Looking for a way around…'; const w = await wayAround(st, bad[i]); if (!b.isConnected) return;
      if (w === null) { b.disabled = false; b.textContent = 'Find a way around'; return toast('Finding a way around needs signal<small>Try again when you are online.</small>'); }
      ways.set(bad[i], w); redraw(`[data-at="${i}"] button`);
    });
    each('take', i => { st.okay = st.okay?.filter(k => k !== limKey(bad[i])); setRound(st, l => [...l, ways.get(bad[i])]); toast('The trip goes around it now<small>The guide and the day\'s navigation go that way too.</small>'); });
    each('undo', i => { st.okay = [...st.okay || [], limKey(on[i])]; setRound(st, l => l); });
  };
  const redraw = sel => { const y = sheet.scrollTop; draw(); sheet.scrollTop = y; sheet.querySelector(sel)?.focus({preventScroll: true}); };
  draw();
}
