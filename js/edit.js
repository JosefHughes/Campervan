// Make a planned trip your own (js/trip.js builds and draws it): swap, add or remove a place, stay longer, skip where you have
// been, change the order, undo. Each change keeps the rest of the trip as it is and works without signal where it can.
const TRIP = ['pick', 'must', 'no', 'own', 'hrs', 'n', 'from', 'to', 'dh', 'start', 'oneway', 'lf', 'liked', 'road', 'nights', 'past', 'round', 'sun', 'cast', 'at', 'via', 'slow', 'alt', 'alts', 'okay', 'area', 'auto'];
const tripSnap = st => JSON.stringify([TRIP.map(k => st[k] ?? null), S.been || {}]);
function tripBack(st, snap) { const [v, been] = JSON.parse(snap); TRIP.forEach((k, i) => { if (v[i] === null) delete st[k]; else st[k] = v[i]; }); S.been = been; refresh(); refreshRoute(); }
// Runs one change: the old plan stays on screen until the new one is ready, at the same scroll position, and comes back if it fails.
async function replan(st, how, top) {
  sheetStack.length = 0; syncLayers(); openRoute(); sheet.scrollTop = top; $('rout').classList.add('busy');
  const ok = await planDays(st, how); if (ok && route === st) sheet.scrollTop = top; return ok;
}
async function tweak(st, change, how = '', top = sheetStack[0]?.top ?? sheet.scrollTop) {
  const snap = tripSnap(st), old = st.note, before = st.pick; st.note = {snap, before, free: st.n - st.len}; change(st);
  if (await replan(st, how, top)) return;
  tripBack(st, snap); st.note = old; saveTrip(st); if (route === st) { openRoute(); sheet.scrollTop = top; }
  toast(navigator.onLine ? 'That does not work by road<small>Your trip is as it was.</small>' : 'You are offline<small>Try again when you have signal.</small>');
}
function undoTrip(st) { const {snap} = st.note; delete st.note; tripBack(st, snap); replan(st, '', sheet.scrollTop); }
// The bar that follows a change: what went, what came, whether it still fits the days, and Undo.
function tripNote(st) {
  const x = st.note, over = st.len - st.n, names = ids => ids.map(id => `<b translate="no">${esc(shortName(sightOf(st, id)))}</b>`).join(', ');
  // Places seen since this trip was planned, on days still ahead: offer new ones, never change the trip unasked.
  const old = x || S.settings.again ? [] : st.pick.filter(id => C.LM[id] && been(id) && !st.must?.includes(id) && !dayCame(st, id));
  if (old.length) return `<div class="tnote" role="status"><p><span>You have already been to</span> ${names(old)}.</p><div class="row"><button class="btn small" id="tNew">Find somewhere new</button><button class="btn small alt" id="tKeep">Keep in the trip</button></div></div>`;
  // A new trip with days to spare says so: everything that fits takes less time than asked for.
  if (!x && over < -1 && !st.sun && !st.gone && !st.past) return `<div class="tnote" role="status"><p>${-over} days are free now.</p><div class="row"><button class="btn small" id="tMore">Make it ${st.len} days</button></div></div>`;
  if (!x && over <= 0) return '';
  const gone = x ? x.before.filter(id => !st.pick.includes(id)) : [], came = x ? st.pick.filter(id => !x.before.includes(id)) : [], line = (l, ids) => ids.length ? `<span>${l}</span> ${names(ids)}` : '';
  const left = gone.length && gone.every(id => C.LM[id] && been(id));
  return `<div class="tnote" role="status"><p>${[line(left ? 'Been there:' : 'Out:', gone), line('New:', came)].filter(Boolean).join(' · ') || (x ? '<span>Trip updated.</span>' : '')}</p><p>${over > 0 ? `<span>These places take ${st.len} days, you planned ${st.n}.</span>` : x && over < 0 && -over > x.free ? `<span>${over === -1 ? 'One day is free now.' : `${-over} days are free now.`}</span>` : ''}</p>
    <div class="row">${over > 0 ? `<button class="btn small" id="tMore">Make it ${st.len} days</button><button class="btn small alt" id="tFit">Fit into ${st.n} days</button>` : x && over < 0 && -over > x.free ? '<button class="btn small" id="tFill">Fill with the best places</button>' : ''}${x ? '<button class="btn small alt" id="tUndo">Undo</button>' : ''}${over > 0 ? '' : '<button class="btn small ghost" id="tOk">Done</button>'}</div></div>`;
}
// Its day in this trip is today or behind you: "I have been here" then ticks it off instead of taking it out.
const dayCame = (st, id) => st.start <= today() && st.dayOf?.[id] <= st.gone;
// Home again: one card asks which places you really saw, all of them ticked to begin with, and they join your collection.
const tripOver = st => st.done || !st.gone || st.gone < st.len ? '' : `<div class="card ask" id="tOver"><h3>Welcome back. What did you see?</h3><p class="small muted">Untick what you missed: a later trip can take you there.</p><div class="seg" id="oSeen">${st.pick.filter(id => C.LM[id]).map(id => `<button data-v="${id}" class="on" aria-pressed="true" translate="no">${esc(shortName(C.LM[id]))}</button>`).join('')}</div><button class="btn wide" id="oSave">Save to my places</button></div>`;
const chip = (b, on) => { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); };
function bindTrip(st) {
  const on = (id, f) => { if ($(id)) $(id).onclick = f; };
  on('oSeen', e => { const b = e.target.closest('button'); if (b) chip(b, !b.classList.contains('on')); });
  on('oSave', () => { const ids = v => [...$('oSeen').children].filter(b => b.classList.contains('on') === v).map(b => b.dataset.v), saw = ids(true); setBeen(saw); setBeen(ids(false), false); st.done = 1; replan(st, '', 0); toast(`${saw.length} ${saw.length === 1 ? 'place' : 'places'} saved<small>Find them in your Journal, under Places.</small>`); });
  on('tNew', () => tweak(st, () => { const out = st.pick.filter(id => C.LM[id] && been(id) && !st.must?.includes(id) && !dayCame(st, id)); st.pick = st.pick.filter(id => !out.includes(id)); }, 'fill'));
  on('tKeep', () => { st.must = [...new Set([...st.must || [], ...st.pick.filter(id => C.LM[id] && been(id))])]; saveTrip(st); sheet.querySelector('.tnote').remove(); });
  sheet.querySelectorAll('[data-stop]').forEach(b => b.onclick = () => openStop(st, b.dataset.stop));
  on('tUndo', () => undoTrip(st)); on('tOk', () => { delete st.note; sheet.querySelector('.tnote').remove(); });
  on('tMore', () => tweak(st, () => { st.n = st.len; })); on('tFit', () => tweak(st, () => {}, 'fit')); on('tFill', () => tweak(st, () => {}, 'fill'));
  on('tAdd', () => openAdd(st)); on('tRest', () => openRest(st)); on('tSun', () => tweak(st, () => { st.pick = st.sunny.ids; }));
  sheet.querySelectorAll('[data-alt]').forEach(b => b.onclick = () => takeAlt(st, b.dataset.alt));
  sheet.querySelectorAll('[data-night]').forEach(b => b.onclick = () => openNights(st, +b.dataset.night));
}
// One place of the trip: how long to stay, and everything you may want to do with it.
function openStop(st, id) {
  const L = sightOf(st, id), i = st.pick.indexOf(id), h = hoursAt(st, id), stays = stayList(h).filter(x => x[0] <= 24 || x[0] === h), drop = () => { st.pick = st.pick.filter(x => x !== id); st.must = st.must?.filter(x => x !== id); };
  const came = dayCame(st, id), out = () => tweak(st, () => { drop(); st.no = [...st.no || [], id]; }, st.pick.length > 1 && !st.sun ? '' : 'new'), move = d => tweak(st, () => { const p = [...st.pick]; [p[i], p[i + d]] = [p[i + d], p[i]]; st.pick = p; });
  drill();
  openSheet(`${shot(L, `{name}${whyOf(id)}`, 'big')}${st.sun ? '' : `<label>Time here</label><div class="seg" id="sStay">${stays.map(([v, l]) => `<button data-v="${v}" class="${v === h ? 'on' : ''}" aria-pressed="${v === h}">${l}</button>`).join('')}</div>`}
    <button class="btn wide" id="sSwap" style="margin-top:16px">Swap for another place</button>
    <div class="acts">${C.LM[id] ? `<button class="btn alt" id="sBeen">${came && been(id) ? 'Not been here after all' : 'I have been here'}</button>` : ''}${st.sun ? '' : '<button class="btn alt" id="sOut">Remove from the trip</button>'}
    ${i > 0 && !st.sun ? '<button class="btn alt" id="sUp">Go here earlier</button>' : ''}${i < st.pick.length - 1 && !st.sun ? '<button class="btn alt" id="sDown">Go here later</button>' : ''}
    ${C.LM[id] ? '<button class="btn alt" id="sInfo">About this place</button>' : ''}<a class="btn alt" href="https://www.google.com/maps/dir/?api=1&destination=${L.lat},${L.lon}" target="_blank" rel="noopener">${ICON.nav} <span>Navigate</span></a></div>`);
  if ($('sStay')) $('sStay').onclick = e => { const b = e.target.closest('button'); if (b) tweak(st, () => { st.hrs = {...st.hrs, [id]: +b.dataset.v}; st.must = [...new Set([...st.must || [], id])]; }); };
  $('sSwap').onclick = () => st.sun ? out() : openSwap(st, id); // on a sun trip the forecast picks the next one
  if ($('sOut')) $('sOut').onclick = out;
  if ($('sBeen')) $('sBeen').onclick = () => { if (!came) return tweak(st, () => { drop(); setBeen(id); }, 'fill'); const y = !been(id), top = sheetStack[0].top; setBeen(id, y); replan(st, '', top); if (y) { toast(SAVED); standBy(id); } };
  if ($('sUp')) $('sUp').onclick = () => move(-1);
  if ($('sDown')) $('sDown').onclick = () => move(1);
  if ($('sInfo')) $('sInfo').onclick = () => { drill(); need('play').then(ok => ok && openLandmark(id)); };
}
// Places that suit this trip, best first: what they are worth against the driving they add. put(tour, stop) says where one would go.
async function choices(st, put, most) {
  const [from, end] = tripEnds(st), keep = st.pick.map(id => sightOf(st, id)), mon = new Date(st.start).getMonth() + 1;
  const pool = [...new Set([...keep, ...tripPool(from, st.n, st.dh, mon, end, st.lf, st.no, 49, keep.filter(L => st.must?.includes(L.id)), st.area)])].slice(0, 49); await fetchLegs([from, ...pool, ...end === from ? [] : [end]]); if (!legs) return null;
  const start = st.sun ? null : st.start, tour = keep.map(L => asStop(L, st)), drive = t => tripDays(from, t, st.dh, end, start)?.reduce((a, d) => a + d.dh, 0), h0 = drive(tour);
  return pool.filter(L => !keep.includes(L)).map(L => { const t = put(tour, asStop(L, st), from, end), ds = t && tripDays(from, t, st.dh, end, start); return ds && {L, t, dh: drive(t) - h0, n: ds.length, v: asStop(L, st).val - 2 * (drive(t) - h0) - (ds.length > Math.max(st.n, st.len) ? 20 : 0)}; })
    .filter(Boolean).sort((a, b) => (a.dh > most) - (b.dh > most) || b.v - a.v).slice(0, 5);
}
const mins = h => { const m = Math.round(Math.abs(h) * 6) * 10; return m < 10 ? 'About the same driving' : `${m < 60 ? m + ' min' : (m / 60).toFixed(1) + ' h'} ${h > 0 ? 'more' : 'less'} driving`; };
async function showChoices(st, box, put, most = 99) {
  box.innerHTML = '<div class="shot wait"></div>'; await C.photos; const list = await choices(st, put, most); if (!box.isConnected) return;
  box.innerHTML = !list ? NOROAD : !list.length ? '<p class="muted">No other place fits this trip. Try more days or longer drives.</p>' : list.map((o, i) => `<button class="shot" data-opt="${i}">${C.PH[o.L.id] ? `<img src="data/photos/${o.L.id}.webp" alt="" decoding="async">` : ''}<span class="cap"><b translate="no">${esc(shortName(o.L))}</b>${whyOf(o.L.id)}<small><span>${worthOf(o.L.id)}</span> · <span>${mins(o.dh)}</span>${o.n > st.n ? ` · <span>${o.n} days</span>` : ''}</small></span></button>`).join('');
  box.querySelectorAll('[data-opt]').forEach(b => b.onclick = () => { const o = list[+b.dataset.opt]; tweak(st, () => { st.pick = o.t.map(x => x.L.id); st.must = [...st.must || [], o.L.id]; }); });
}
function openSwap(st, id) {
  const i = st.pick.indexOf(id); drill();
  openSheet(`<h2>Swap for another place</h2><p class="small muted" style="margin:4px 0 0"><span>Instead of</span> <b translate="no">${esc(shortName(sightOf(st, id)))}</b>. <span>The rest of the trip stays.</span></p><div id="sList"></div>`);
  showChoices(st, $('sList'), (t, x) => t.map((y, j) => j === i ? x : y));
}
// Add a sight, or any town or address of your own: it goes where it costs the least driving.
function openAdd(st) {
  drill();
  openSheet(`<h2>Add a place</h2><p class="small muted" style="margin:4px 0 10px">${st.sun ? "A sight, a town or a friend's address. The rest still follows the sun." : "A sight, a town or a friend's address. It goes where it costs the least driving."}</p><input id="aq" placeholder="Search a place" aria-label="Search a place" autocomplete="off"><div class="places" id="ares"></div>${st.sun ? '' : '<h3 style="margin:18px 0 0">Good places for this trip</h3><div id="sList"></div>'}`);
  geoBox('aq', 'ares', pt => tweak(st, () => { const id = takeStop(st, pt); st.pick = [...st.pick.filter(x => x !== id), id]; }, 'add'));
  if ($('sList')) showChoices(st, $('sList'), (t, x, from, end) => insertBest(from, t, x, st.dh, end, st.start), 2); // those within 2 h more driving come first
}
// ----- other trips: the same start, days and own places, travelled another way -----
const ALTS = {top: 'The highlights', slow: 'Take it slow', other: 'Other places'};
// Works out the two the traveller is not looking at. Each is left out when it would be the same trip again, or next to nothing.
async function otherTrips(st, tour, pickAs, roads, [from, end]) {
  const was = legs, ids = t => t.map(x => x.L.id), km = t => [from, ...t.map(x => x.L), end].reduce((a, p, i, ps) => i ? a + (leg(ps[i - 1], p)?.km || 0) : 0, 0), out = [], add = (k, t) => out.push({k, pick: ids(t), km: Math.round(km(t))});
  add(st.alt ||= 'top', tour);
  for (const k of Object.keys(ALTS)) {
    if (k === st.alt) continue; const top = out.find(x => x.k === 'top') || out[0], s = {...st, slow: k === 'slow'}; legs = was;
    if (k === 'other') { s.no = [...st.no || [], ...top.pick.filter(id => !st.must?.includes(id))]; await roads(s.no); if (!legs) continue; }
    const {tour: t} = await pickAs(s, false); if (!t?.length || k === 'other' && t.length < top.pick.length / 2 || out.some(x => x.pick.length === t.length && ids(t).every(id => x.pick.includes(id)) && k === 'other')) continue;
    add(k, t);
  }
  legs = was; if (out.length > 1) st.alts = JSON.stringify(Object.keys(ALTS).map(k => out.find(x => x.k === k)).filter(Boolean));
}
// The trip chosen is as long as its real road, ways around included, like on the map: never two lengths for one trip.
function roadKm(st, km) { const all = JSON.parse(st.alts); all.find(x => x.k === st.alt).km = Math.round(km); st.alts = JSON.stringify(all); }
const altBar = st => !st.alts ? '' : `<div class="alts" id="ralts" role="group" aria-label="Choose your trip">${JSON.parse(st.alts).map(x => { const on = x.k === st.alt, n = (on ? st.pick : x.pick).length; return `<button data-alt="${x.k}" class="${on ? 'on' : ''}" aria-pressed="${on}"><b>${ALTS[x.k]}</b><small><span>${n} ${n === 1 ? 'place' : 'places'}</span><span>${fmt(x.km)} km</span></small></button>`; }).join('')}</div>`;
// The trip left behind keeps the changes made to it, so going back finds it as it was.
async function takeAlt(st, k) {
  if (k === st.alt) return; const top = sheet.scrollTop;
  await tweak(st, () => { const all = JSON.parse(st.alts), x = all.find(x => x.k === k); Object.assign(all.find(x => x.k === st.alt) || {}, {pick: st.pick}); Object.assign(st, {alts: JSON.stringify(all), alt: k, slow: k === 'slow', pick: x.pick}); }, '', top);
  if (st.note && st.len <= st.n) { delete st.note; sheet.querySelector('.tnote')?.remove(); }
}
// Another night for the same stretch: the next best ones, one tap to take it.
function openNights(st, i) {
  const pt = st.nightAt[i], mon = monthOn(st, i), now = nightFor(st, pt, mon), list = nightsNear(pt, mon).filter(p => p.k !== now?.k).slice(0, 8);
  drill();
  openSheet(`<h2>Other nights here</h2><p class="small muted" style="margin:4px 0 8px">${list.length ? 'Tap one to sleep there instead.' : `No other night within ${AWAY} km on our map yet.`}</p><ul class="list">${list.map(p => nightRow(pt, p, {attr: 'data-take', mon})).join('')}</ul>${now ? `<h3 style="margin:18px 0 4px">Now in your trip</h3><ul class="list">${nightRow(pt, now, {mon})}</ul>` : ''}`);
  bindPlanList();
  sheet.querySelectorAll('[data-take]').forEach(b => b.onclick = () => tweak(st, () => { st.nights = {...st.nights, [nightKey(pt)]: b.dataset.take}; }));
}
// On the road plans slip: what is seen is ticked off, the rest is planned again from where the van is, in the days that are left.
function openRest(st) {
  const left = Math.max(1, st.len - st.gone), seen = new Set(st.pick.filter(id => st.lastOf[id] < st.gone || C.LM[id] && been(id) && dayCame(st, id) || C.LM[id] && S.checkins.some(c => c.date >= st.start && hav(c, C.LM[id]) <= 15))); let n = left;
  drill();
  openSheet(`<h2>Plan the rest from here</h2><p class="small muted" style="margin:4px 0 0">Late, early or somewhere else? We plan the days you have left from where you are now.</p>
    <label>Tap what you have already seen</label><div class="seg" id="eSeen">${st.pick.map(id => `<button data-v="${esc(id)}" class="${seen.has(id) ? 'on' : ''}" aria-pressed="${seen.has(id)}" translate="no">${esc(shortName(sightOf(st, id)))}</button>`).join('')}</div>
    <label>Days left, today included</label><div class="seg" id="eDays">${[...new Set([Math.max(1, left - 2), Math.max(1, left - 1), left, left + 1, left + 2])].map(d => `<button data-v="${d}" class="${d === left ? 'on' : ''}" aria-pressed="${d === left}">${d} days</button>`.replace('>1 days', '>1 day')).join('')}</div>
    <button class="btn wide" id="eGo" style="margin-top:18px">${ICON.pin} <span>Plan from where I am</span></button>`);
  $('eSeen').onclick = e => { const b = e.target.closest('button'); if (!b) return; const id = b.dataset.v; if (!seen.delete(id)) seen.add(id); chip(b, seen.has(id)); };
  $('eDays').onclick = e => { const b = e.target.closest('button'); if (!b) return; n = +b.dataset.v; $('eDays').querySelectorAll('button').forEach(x => chip(x, x === b)); };
  $('eGo').onclick = () => locate(m => tweak(st, () => {
    setBeen([...seen].filter(id => C.LM[id])); st.no = [...st.no || [], ...seen]; st.pick = st.pick.filter(id => !seen.has(id)); st.must = st.must?.filter(id => !seen.has(id));
    if (!st.oneway || !st.to) { st.oneway = true; st.to = {...st.from, home: true}; }
    st.past = (st.past || 0) + st.gone; st.start = today(); st.n = n; st.from = {name: 'My location', lat: m.lat, lon: m.lon};
  }, 'rest', 0));
}
// Rain on its way: the same places, days and about the same driving, in an order that meets more sun. Only days a week ahead count, further
// forecasts change too much. Null unless a rainy day (3 mm) is ahead at a place and the gain is clear: six hours of sun, rain counted against it.
function sunnier(st, tour, days, sky, off, end) {
  const fixed = tour.filter(x => st.dayOf[x.L.id] <= Math.max(0, -off) - (off > 0 ? 1 : 0)), rest = tour.slice(fixed.length); if (rest.length < 2 || rest.length > 6) return null;
  const at = (L, i) => { const w = sky.get(L), j = off + i; return w && j >= 0 && j < 8 && w.sunshine_duration[j] != null ? {sun: w.sunshine_duration[j] / 3600, rain: w.precipitation_sum[j] || 0} : null; };
  const score = ds => { const met = new Set(); let s = 0; ds.forEach((d, i) => d.see.forEach(L => { if (met.has(L)) return; met.add(L); const w = at(L, i); if (w) s += Math.min(10, w.sun) - 1.5 * Math.min(10, w.rain); })); return s; }, drive = ds => ds.reduce((a, d) => a + d.dh, 0);
  const wet = rest.filter(x => at(x.L, st.dayOf[x.L.id])?.rain >= 3).sort((a, b) => at(b.L, st.dayOf[b.L.id]).rain - at(a.L, st.dayOf[a.L.id]).rain)[0]; if (!wet) return null;
  const now = score(days), h0 = drive(days); let best = null;
  const walk = (t, left) => { if (left.length) return left.forEach(x => walk([...t, x], left.filter(y => y !== x))); const ds = tripDays(st.from, t, st.dh, end, st.start); if (!ds || ds.length > days.length || drive(ds) > h0 + 1.5) return; const v = score(ds); if (v >= now + 6 && (!best || v > best[0])) best = [v, t]; };
  walk(fixed, rest); return best && {ids: best[1].map(x => x.L.id), wet: wet.L};
}
