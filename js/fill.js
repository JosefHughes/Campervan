// Fill up before you run out: counts the van's water and toilet down over a planned trip and places the stops for them on the road,
// before a tank is empty or the cassette is full. A night at a place with a tap or a dump counts by itself. Worked out on the phone from
// the trip's road and the places kept with it, so it needs no signal. Loaded once a trip is on screen (js/trip.js).
// Shares the top-level names of js/app.js (classic scripts, one global scope).
// Of a day's use, DRIVEN is gone when the drive is over and the evening begins. spare: the share left when it is time to stop. off: the most km a stop may lie beside the road. worth: a night with a tap or a dump counts once less than this share is left.
const FILL = {off: 8, still: 15, driven: .7, spare: .08, near: .15, worth: .7};

// The places that fill or empty along one day: {p, f: share of the drive, off: km beside the road, water, wc, tap, ask}.
async function fillPlaces(st, day, before, mon) {
  const pts = day.pts.filter((p, i, a) => !i || i === a.length - 1 || Math.floor(p.km) > Math.floor(a[i - 1].km)), still = day.km < 5 || pts.length < 2, at = day.night || before?.night || before?.pts.at(-1) || day.pts[0]; if (!at) return [];
  await Promise.all(roadAreas(still ? [at] : pts).map(id => loadTile(...id.split('_').map(Number))));
  // The road as squares of about 10 km, so only places near it are measured.
  const sq = (lat, lon) => Math.floor(lat * 10) + ':' + Math.floor(lon * 5), by = new Set(); (still ? [at] : pts).forEach(p => { for (const a of [-.1, 0, .1]) for (const o of [-.2, 0, .2]) by.add(sq(p.lat + a, p.lon + o)); });
  const all = [...POI.values(), ...userPois()].filter(p => by.has(sq(p.lat, p.lon)) && !st.nofill?.includes(p.k)).map(p => ({p, ...serves(p)})).filter(x => (x.water || x.wc) && !closedNow(x.p, mon));
  // Many dumps are drawn apart from their tap: together within 150 m they are one stop.
  const taps = new Map(); for (const x of all) if (x.water) { const k = x.p.lat.toFixed(2); taps.has(k) ? taps.get(k).push(x.p) : taps.set(k, [x.p]); }
  return all.flatMap(x => {
    const r = still ? {off: hav(at, x.p), km: day.km / 2} : onRoad(pts, x.p, FILL.off); if (!r || r.off > (still ? FILL.still : FILL.off)) return [];
    if (x.wc && !x.water && x.p.g?.water_point !== 'no' && [-.01, 0, .01].some(d => taps.get((x.p.lat + d).toFixed(2))?.some(t => hav(t, x.p) < FILL.near))) x.water = true;
    return [{...x, off: r.off, f: still ? .5 : r.km / day.km}];
  });
}

// The whole trip: {stops: [{d: day, u: share of that day's use, p, water, wc, night, late}], out: {r: day it runs out with no place before}, lines: {r: [[day, share left]]}}.
async function fillPlan(st, kit, levels) {
  const days = rideDays(st), n = days.length, t0 = Date.parse((st.start || today()) + 'T08:00'), mon = new Date(t0).getMonth(), stops = [], out = {}, lines = {}, state = {}, found = new Map(), told = {};
  const all = ['water', 'wc'].filter(r => kit[r] > 0), room = r => kit[r], use = r => useOf(r, kit), last = d => d === n - 1 ? FILL.driven : 1;
  const nights = days.map((x, d) => d < n - 1 && x.night ? serves(x.night) : {}), here = (r, d) => nights[d][r] && !nights[d].tap;
  const places = async d => { if (!found.has(d)) found.set(d, await fillPlaces(st, days[d], days[d - 1], mon)); return found.get(d); };
  // Full when you set off, unless you said how full it is: on the trip, or in the two days before it.
  for (const r of all) {
    const [share, t] = levels[r] || [], day = t ? (t - t0) / 864e5 : -9, d = Math.floor(day), u = Math.min(1, Math.max(0, day - d) * 24 / 15);
    if (day >= -2 && d < n) told[r] = true;
    state[r] = day < -2 || d >= n ? {d: 0, u: 0, m: room(r)} : d < 0 ? {d: 0, u: 0, m: Math.max(0, share * room(r) + day * use(r))} : {d, u, m: share * room(r) + u * use(r)}; // m: what the tank would have held that morning
    lines[r] = [];
  }
  // Follows one tank to where it runs out, or to the end of the trip.
  const follow = r => {
    let {d, u, m} = state[r]; const line = [[d + u, (m - u * use(r)) / room(r)]];
    for (; d < n; d++) {
      const left = m - last(d) * use(r); if (left < FILL.spare * room(r)) { const u1 = Math.max(d === state[r].d ? state[r].u : 0, (m - FILL.spare * room(r)) / use(r)); line.push([d + u1, (m - u1 * use(r)) / room(r)]); return {d, u: u1, from: {d: state[r].d, u: state[r].u, ...line.from}, line}; }
      line.push([d + last(d), left / room(r)]); if (here(r, d) && left < FILL.worth * room(r)) { line.push([d + 1, 1]); line.from = {d: d + 1, u: 0}; m = room(r); } else m = left;
    }
    return {d: n, u: 0, line};
  };
  const leftAt = (line, x) => { const i = line.findIndex(p => p[0] >= x); if (i < 1) return line[Math.max(i, 0)]?.[1] ?? 0; const [a, l] = line[i - 1], [b, k] = line[i]; return b > a ? l + (k - l) * (x - a) / (b - a) : k; };
  for (let turn = 0; turn < 60; turn++) {
    const f = Object.fromEntries(all.map(r => [r, follow(r)])), r = all.filter(r => f[r].d < n && !state[r].end).sort((a, b) => f[a].d + f[a].u - f[b].d - f[b].u)[0]; if (!r) break;
    const {d: d1, u: u1, from} = f[r], other = all.find(x => x !== r); let best = null;
    // From the last possible day backwards: late, close to the road, and both done at once when the other tank needs it too.
    for (let d = d1; d >= from.d && !(best?.c < 4); d--) for (const x of await places(d)) {
      const u = x.f * FILL.driven, pos = d + u; if (!x[r] || pos > d1 + u1 || d === from.d && u <= from.u) continue;
      const c = 2 * x.off + 15 * leftAt(f[r].line, pos) + (x[other] ? -14 * (1 - leftAt(f[other].line, pos)) : 0) + (x.ask ? 8 : 0) + (r === 'water' && x.tap ? 10 : 0); if (!best || c < best.c) best = {c, d, u, x};
    }
    // Nothing in time: say so, and go on from the first place after it.
    if (!best) { out[r] ??= d1; for (let d = d1; d < n && !best; d++) for (const x of await places(d)) { const u = x.f * FILL.driven; if (x[r] && d + u > d1 + u1 && (!best || u < best.u)) best = {d, u, x, late: true}; } }
    if (!best) { state[r].end = true; continue; }
    const {d, u, x, late} = best, does = {}; for (const q of all) if (x[q] && (q === r || leftAt(f[q].line, d + u) < .85) && !state[q].end) { does[q] = true; lines[q].push(...f[q].line.filter(p => p[0] < d + u), [d + u, late && q === r ? 0 : leftAt(f[q].line, d + u)]); state[q] = {d, u, m: room(q) + u * use(q)}; }
    stops.push({d, u, p: x.p, off: x.off, ask: x.ask, tap: does.water && x.tap, late, ...does});
  }
  for (const r of all) lines[r].push(...follow(r).line);
  // The nights counted as a fill are named, so nobody drives on with less than the plan thinks.
  nights.forEach((_, d) => { const does = Object.fromEntries(all.filter(r => here(r, d) && lines[r].length && lines[r][0][0] <= d + 1 && leftAt(lines[r], d + 1) < FILL.worth).map(r => [r, true])); if (does.water || does.wc) stops.push({d, u: 1, p: days[d].night, ask: nights[d].ask, night: true, ...does}); });
  return {stops: stops.sort((a, b) => a.d + a.u - b.d - b.u), out, lines, n, told: Object.keys(told).length > 0};
}

// ----- on the trip -----
let fillAt = null; // the trip on screen and its slots; they are kept while another screen lies over it
const fillRow = (x, sub = '', more = '') => `<li><button data-k="${esc(x.p.k)}">${typeIcon(x.wc ? 'dump' : 'water')}<span><b>${x.p.n ? nameHtml(x.p) : `<span>${esc(C.TYPES[x.p.t].label)}</span>`}</b><small>${sub}<span>${FILLS[fillKind(x)]}</span>${x.night ? ' · <span>where you sleep</span>' : x.off >= .1 ? ` · <span>${kmTxt(x.off)} off the road</span>` : ''}${x.ask ? ' · <span>ask first, it may cost</span>' : ''}${x.tap ? ' · <span>a tap or fountain, bring a can</span>' : ''}</small></span></button>${more}</li>`;
const goPlace = root => root.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { const p = getPoi(b.dataset.k); if (p) { flyTo(p.lon, p.lat, 13); drill(); openPoi(p.k); } });
function fillSay(F, past = 0) {
  const r = F.out.wc != null && !(F.out.water <= F.out.wc) ? 'wc' : 'water', n = F.stops.filter(x => !x.night).length;
  return F.out[r] != null ? r === 'wc' ? `The toilet may be full on day ${F.out.wc + 1 + past}` : `The water may run out on day ${F.out.water + 1 + past}` : n > 1 ? `Water and toilet: ${n} stops` : n ? 'Water and toilet: one stop' : 'Water and toilet last the whole trip';
}
async function paintFill(st) {
  if ($('rfill')) fillAt = {st, box: $('rfill'), days: [...sheet.querySelectorAll('[data-fill]')]};
  const at = fillAt, kit = vanKit(), key = JSON.stringify([kit, S.settings.level, st.nofill]); if (at?.st !== st || !st.drive) return;
  if (st.fill?.drive !== st.drive || st.fill.key !== key) {
    const job = st.filling = fillPlan(st, kit, S.settings.level || {}).then(F => Object.assign(F, {drive: st.drive, key})), F = await job; if (st.filling !== job) return; st.fill = F;
  }
  if (fillAt !== at) return; const F = st.fill;
  at.box.innerHTML = `<button class="keep">${ico('M12 3.5s6 6.7 6 11a6 6 0 0 1-12 0c0-4.3 6-11 6-11z')}<span><b>${fillSay(F, st.past)}</b><small>${Object.keys(F.out).length ? 'Tap to see what helps' : S.settings.kit ? F.stops.length ? 'Placed on your road before you run out' : 'No stop needed on the way' : 'Counted for a camper van and two people. Tap to make it yours.'}</small></span></button>`;
  at.box.firstChild.onclick = () => openFill(st); if (Object.keys(F.out).length) at.box.closest('details')?.querySelector('summary small').replaceChildren(Object.assign(document.createElement('span'), {className: 'warn', textContent: fillSay(F, st.past)}));
  at.days.forEach(b => { const xs = F.stops.filter(x => x.d === +b.dataset.fill && !x.night === !('after' in b.dataset)); b.innerHTML = xs.length && !(xs[0].night && st.drive.nights[xs[0].d + 1] === xs[0].p) ? xs[0].night ? `<p class="small" style="margin:6px 0 0"><span>${FILLS[fillKind(xs[0])]}</span> <span>before you leave.</span></p>` : `<ul class="list">${xs.map(x => fillRow(x)).join('')}</ul>` : ''; goPlace(b); });
}

// ----- its own screen: both tanks over the days, every stop, and the van they are counted for -----
function tripBar(line, col, n, past) {
  const top = line.map(([x, l]) => `${(x * 20).toFixed(1)} ${(30 - Math.max(0, l) * 26).toFixed(1)}`).join('L'), W = n * 20, step = Math.ceil(n / 10);
  return `<span class="wk" translate="no" aria-hidden="true"><svg viewBox="0 0 ${W} 30" preserveAspectRatio="none"><path d="${Array.from({length: n}, (_, i) => `M${i * 20 + 15} 0h5v30h-5z`).join('')}" fill="#0a171b"/><path d="M${(line[0][0] * 20).toFixed(1)} 30L${top}V30z" fill="${col}" fill-opacity=".3"/><path d="M${top}" fill="none" stroke="${col}" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg>${Array.from({length: n}, (_, i) => i % step ? '' : `<i style="left:${((i + .5) / n * 100).toFixed(1)}%">${i + 1 + past}</i>`).join('')}</span>`;
}
function openFill(st) {
  window.StillMetrics?.hit('trip-fill'); drill();
  const kit = {...vanKit()}, lv = S.settings.level ||= {}, soon = Date.parse(st.start + 'T00:00') - Date.now() < 2 * 864e5, past = st.past || 0;
  const draw = (keep = [], top = 0) => {
    const F = st.fill, open = id => keep.includes(id) ? ' open' : '', mon = new Date(st.start + 'T12:00').getMonth(), cold = (mon > 9 || mon < 3) && F.stops.some(x => x.water && !x.night && x.p.lat > 54);
    const row = r => { const [l, col] = NEEDS[r], line = F.lines[r], x = F.stops.find(x => x[r] && x.d >= (st.gone || 0)), t = F.out[r] != null ? `<span class="out">${r === 'wc' ? 'full' : 'empty'} on day ${F.out[r] + 1 + past}</span>` : `<span class="muted">${x ? `next on day ${x.d + 1 + past}` : 'lasts the trip'}</span>`, head = `<span class="nm"><b>${l}</b> ${t}</span>${tripBar(line, col, F.n, past)}`;
      return soon ? `<details class="fold need" id="fl-${r}"${open('fl-' + r)}><summary>${head}</summary>${levelRow('flL-' + r, r, lv[r]?.[1] >= Date.now() - 36e5 ? lv[r][0] : null)}</details>` : `<div class="fold need bar">${head}</div>`; };
    openSheet(`<h2>Water and toilet on this trip</h2><p class="pkway" id="flSay">${Object.keys(F.out).length ? fillSay(F, past) : (n => n > 1 ? `${n} stops are enough` : n ? 'One stop is enough' : 'No stop needed on the way')(F.stops.filter(x => !x.night).length)}</p>
      <p class="muted" style="margin:4px 0 0">${F.told ? 'Counted from what you told us.' : 'Counted from a full tank and an empty toilet when you set off.'}</p>
      <div class="folds" style="margin-top:12px">${Object.keys(F.lines).map(row).join('')}</div>${soon ? '<p class="small muted" style="margin:10px 0 0">Tap one to say how full it is now. We count down from there.</p>' : ''}
      ${Object.keys(F.out).length ? '<p class="small warn" style="margin:12px 0 0">We know of no place in time on this road. Go easy on it, or ask at a campsite or filling station.</p>' : ''}
      ${F.stops.length ? `<ul class="list" id="flList" style="margin-top:14px">${F.stops.map(x => fillRow(x, `<span>Day ${x.d + 1 + past}</span> · `, x.night ? '' : `<button data-no="${esc(x.p.k)}" aria-label="Find another place">${ico('M4 9h13l-3.5-3.5M20 15H7l3.5 3.5')}</button>`)).join('')}</ul>` : ''}
      ${cold ? '<p class="pkl"><i style="background:#6db7ff"></i><span>Outdoor taps in the north are often turned off in winter. Fill up where you can, such as at a campsite.</span></p>' : ''}
      <div class="folds">${kitFold(kit, keep.includes('stKit'))}</div><p class="small muted" style="margin:14px 0 0">An estimate from typical use. Places are from OpenStreetMap and travellers.</p>`);
    sheet.scrollTop = top; goPlace(sheet);
    const again = async sel => { const ids = [...sheet.querySelectorAll('details[open]')].map(d => d.id), y = sheet.scrollTop; save(); const mark = $('flSay'); await paintFill(st); if (mark?.isConnected) { draw(ids, y); sheet.querySelector(sel)?.focus({preventScroll: true}); } };
    bindKit(kit, sel => { S.settings.kit = kit; again(sel); }); for (const r in F.lines) bindLevel('flL-' + r, r, lv, again);
    sheet.querySelectorAll('[data-no]').forEach(b => b.onclick = () => { st.nofill = [...st.nofill || [], b.dataset.no]; saveTrip(st); again('#flList [data-k]'); });
  };
  draw();
}
