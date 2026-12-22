// Make a planned trip your own (js/trip.js builds and draws it): swap, add or remove a place, stay longer, skip where you have
// been, change the order, undo. Each change keeps the rest of the trip as it is and works without signal where it can.
const TRIP = ['pick', 'must', 'no', 'own', 'hrs', 'n', 'from', 'to', 'dh', 'start', 'oneway', 'lf', 'liked', 'road'];
const tripSnap = st => JSON.stringify([TRIP.map(k => st[k] ?? null), S.been || {}]);
function tripBack(st, snap) { const [v, been] = JSON.parse(snap); TRIP.forEach((k, i) => { if (v[i] === null) delete st[k]; else st[k] = v[i]; }); S.been = been; ideas = null; }
// Runs one change: the old plan stays on screen until the new one is ready, at the same scroll position, and comes back if it fails.
async function replan(st, how, top) {
  sheetStack.length = 0; syncLayers(); openRoute(); sheet.scrollTop = top; $('rout').classList.add('busy');
  const ok = await planDays(st, how); if (ok && route === st) sheet.scrollTop = top; return ok;
}
async function tweak(st, change, how = '', top = sheetStack[0]?.top ?? sheet.scrollTop) {
  const snap = tripSnap(st), old = st.note, before = st.pick; st.note = {snap, before}; change(st);
  if (await replan(st, how, top)) return;
  tripBack(st, snap); st.note = old; saveTrip(st); if (route === st) { openRoute(); sheet.scrollTop = top; }
  toast(navigator.onLine ? 'That does not work by road<small>Your trip is as it was.</small>' : 'You are offline<small>Try again when you have signal.</small>');
}
function undoTrip(st) { const {snap} = st.note; delete st.note; tripBack(st, snap); replan(st, '', sheet.scrollTop); }
// The bar that follows a change: what went, what came, whether it still fits the days, and Undo.
function tripNote(st) {
  const x = st.note, over = st.len - st.n, names = ids => ids.map(id => `<b translate="no">${esc(shortName(sightOf(st, id)))}</b>`).join(', ');
  if (!x && over <= 0) return '';
  const gone = x ? x.before.filter(id => !st.pick.includes(id)) : [], came = x ? st.pick.filter(id => !x.before.includes(id)) : [], line = (l, ids) => ids.length ? `<span>${l}</span> ${names(ids)}` : '';
  const been = gone.length && gone.every(id => S.been?.[id]);
  return `<div class="tnote" role="status"><p>${[line(been ? 'Been there:' : 'Out:', gone), line('New:', came)].filter(Boolean).join(' · ') || (x ? '<span>Trip updated.</span>' : '')}</p><p>${over > 0 ? `<span>These places take ${st.len} days, you planned ${st.n}.</span>` : x && over < 0 ? `<span>${over === -1 ? 'One day is free now.' : `${-over} days are free now.`}</span>` : ''}</p>
    <div class="row">${over > 0 ? `<button class="btn small" id="tMore">Make it ${st.len} days</button><button class="btn small alt" id="tFit">Fit into ${st.n} days</button>` : x && over < 0 ? '<button class="btn small" id="tFill">Fill with the best places</button>' : ''}${x ? '<button class="btn small alt" id="tUndo">Undo</button>' : ''}${over > 0 ? '' : '<button class="btn small ghost" id="tOk">Done</button>'}</div></div>`;
}
function bindTrip(st) {
  const on = (id, f) => { if ($(id)) $(id).onclick = f; };
  sheet.querySelectorAll('[data-stop]').forEach(b => b.onclick = () => openStop(st, b.dataset.stop));
  on('tUndo', () => undoTrip(st)); on('tOk', () => { delete st.note; sheet.querySelector('.tnote').remove(); });
  on('tMore', () => tweak(st, () => { st.n = st.len; })); on('tFit', () => tweak(st, () => {}, 'fit')); on('tFill', () => tweak(st, () => {}, 'fill'));
  on('tAdd', () => openAdd(st));
}
// One place of the trip: how long to stay, and everything you may want to do with it.
const STAYH = [[2, '2 h'], [4, 'Half a day'], [8, '1 day'], [16, '2 days'], [24, '3 days']];
function openStop(st, id) {
  const L = sightOf(st, id), i = st.pick.indexOf(id), h = hoursAt(st, id), near = STAYH.reduce((a, x) => Math.abs(x[0] - h) < Math.abs(a[0] - h) ? x : a)[0], stays = STAYH.map(x => x[0] === near ? h < 8 && h !== 4 ? [h, h + ' h'] : [h, x[1]] : x), drop = () => { st.pick = st.pick.filter(x => x !== id); st.must = st.must?.filter(x => x !== id); };
  const move = d => tweak(st, () => { const p = [...st.pick]; [p[i], p[i + d]] = [p[i + d], p[i]]; st.pick = p; });
  drill();
  openSheet(`${shot(L, '{name}', 'big')}<label>Time here</label><div class="seg" id="sStay">${stays.map(([v, l]) => `<button data-v="${v}" class="${v === h ? 'on' : ''}" aria-pressed="${v === h}">${l}</button>`).join('')}</div>
    <button class="btn wide" id="sSwap" style="margin-top:16px">Swap for another place</button>
    <div class="acts">${C.LM[id] ? '<button class="btn alt" id="sBeen">I have been here</button>' : ''}<button class="btn alt" id="sOut">Remove from the trip</button>
    ${i > 0 ? '<button class="btn alt" id="sUp">Go here earlier</button>' : ''}${i < st.pick.length - 1 ? '<button class="btn alt" id="sDown">Go here later</button>' : ''}
    ${C.LM[id] ? '<button class="btn alt" id="sInfo">About this place</button>' : ''}<a class="btn alt" href="https://www.google.com/maps/dir/?api=1&destination=${L.lat},${L.lon}" target="_blank" rel="noopener">${ICON.nav} <span>Navigate</span></a></div>${credits([id])}`);
  $('sStay').onclick = e => { const b = e.target.closest('button'); if (b) tweak(st, () => { st.hrs = {...st.hrs, [id]: +b.dataset.v}; st.must = [...new Set([...st.must || [], id])]; }); };
  $('sSwap').onclick = () => openSwap(st, id);
  $('sOut').onclick = () => tweak(st, () => { drop(); st.no = [...st.no || [], id]; }, st.pick.length > 1 ? '' : 'new');
  if ($('sBeen')) $('sBeen').onclick = () => tweak(st, () => { drop(); S.been = {...S.been, [id]: Date.now()}; ideas = null; }, 'fill');
  if ($('sUp')) $('sUp').onclick = () => move(-1);
  if ($('sDown')) $('sDown').onclick = () => move(1);
  if ($('sInfo')) $('sInfo').onclick = () => { drill(); need('play').then(ok => ok && openLandmark(id)); };
}
// Places that suit this trip, best first: what they are worth against the driving they add. put(tour, stop) says where one would go.
async function choices(st, put) {
  const [from, end] = tripEnds(st), keep = st.pick.map(id => sightOf(st, id)), mon = new Date(st.start).getMonth() + 1;
  const pool = [...new Set([...keep, ...tripPool(from, st.n, st.dh, mon, end, st.lf, st.no)])].slice(0, 49); await fetchLegs([from, ...pool, ...end === from ? [] : [end]]); if (!legs) return null;
  const tour = keep.map(L => asStop(L, st)), drive = t => tripDays(from, t, st.dh, end)?.reduce((a, d) => a + d.dh, 0), h0 = drive(tour);
  return pool.filter(L => !keep.includes(L)).map(L => { const t = put(tour, asStop(L, st), from, end), ds = t && tripDays(from, t, st.dh, end); return ds && {L, t, dh: drive(t) - h0, n: ds.length, v: asStop(L, st).val - 2 * (drive(t) - h0) - (ds.length > Math.max(st.n, st.len) ? 20 : 0)}; })
    .filter(Boolean).sort((a, b) => b.v - a.v).slice(0, 5);
}
const mins = h => { const m = Math.round(Math.abs(h) * 6) * 10; return m < 10 ? 'About the same driving' : `${m < 60 ? m + ' min' : (m / 60).toFixed(1) + ' h'} ${h > 0 ? 'more' : 'less'} driving`; };
async function showChoices(st, box, put) {
  box.innerHTML = '<div class="shot wait"></div>'; await C.photos; const list = await choices(st, put); if (!box.isConnected) return;
  box.innerHTML = !list ? NOROAD : !list.length ? '<p class="muted">No other place fits this trip. Try more days or longer drives.</p>' : list.map((o, i) => `<button class="shot" data-opt="${i}">${C.PH[o.L.id] ? `<img src="data/photos/${o.L.id}.webp" alt="" decoding="async">` : ''}<span class="cap"><b translate="no">${esc(shortName(o.L))}</b><small><span>${worthOf(o.L.id)}</span> · <span>${mins(o.dh)}</span>${o.n > st.n ? ` · <span>${o.n} days</span>` : ''}</small></span></button>`).join('') + credits(list.map(o => o.L.id));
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
  openSheet(`<h2>Add a place</h2><p class="small muted" style="margin:4px 0 10px">A sight, a town or a friend's address. It goes where it costs the least driving.</p><input id="aq" placeholder="Search a place" aria-label="Search a place" autocomplete="off"><div class="results" id="ares"></div><h3 style="margin:18px 0 0">Good places near your route</h3><div id="sList"></div>`);
  geoBox('aq', 'ares', pt => tweak(st, () => {
    const L = Object.values(C.LM).find(L => L.lat === pt.lat && L.lon === pt.lon), id = L ? L.id : 'o' + uid();
    if (!L) { st.own = {...st.own, [id]: {id, name: pt.name, lat: pt.lat, lon: pt.lon}}; st.hrs = {...st.hrs, [id]: 4}; }
    st.no = st.no?.filter(x => x !== id); st.must = [...st.must || [], id]; st.pick = [...st.pick.filter(x => x !== id), id];
  }, 'add'));
  showChoices(st, $('sList'), (t, x, from, end) => insertBest(from, t, x, st.dh, end));
}
