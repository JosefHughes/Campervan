// A guide for the road: says out loud what is coming up on a trip's day, in time to turn off: the day's stops and why, sights you
// would pass without knowing, viewpoints, a new country's rule for the night, the last drinking water and tonight's place.
// All of it is worked out on the phone from the planned road and the places kept with it, and read by the phone's own voice, so it
// needs no signal. Your position never leaves the phone.
// Shares the top-level names of js/app.js (classic scripts, one global scope).
// Place names are read by a voice from the country they are in, when the phone has one.
const TONGUE = {Sweden: 'sv', Norway: 'nb|no', Denmark: 'da', Finland: 'fi', Germany: 'de', Austria: 'de', France: 'fr', Spain: 'es', Portugal: 'pt', Italy: 'it', Netherlands: 'nl', Poland: 'pl'};
const voiceFor = re => { const vs = (window.speechSynthesis?.getVoices() || []).filter(v => new RegExp(`^(${re})([-_]|$)`, 'i').test(v.lang)); return vs.find(v => v.localService) || vs[0]; };
const kmFar = km => km >= 1.5 ? Math.round(km) + ' km' : km >= .95 ? '1 km' : Math.max(1, Math.round(km * 10)) * 100 + ' m';
let ride = null; // the guide on screen: {st, i, road, cues, el, on, s, watch, lock, timer, token}

// ----- the road of one day -----
// st.drive (js/trip.js) has the trip's road line and its days. Each day is a stretch of that line, from a to b km.
function rideDays(st) {
  const D = st.drive; if (D.days) return D.days;
  const pts = []; let km = 0;
  D.coords.forEach(([lon, lat], i) => { if (i) km += hav({lat: D.coords[i - 1][1], lon: D.coords[i - 1][0]}, {lat, lon}); if (!i || i === D.coords.length - 1 || km - pts.at(-1).km > .12) pts.push({lat, lon, km}); });
  let cut = D.cut?.map(([a, b]) => [a * km / D.km, b * km / D.km]);
  if (!cut) {
    // Where each stop lies along the line: the road passes some places twice, so the leg's length decides which pass it is.
    const all = D.legs.reduce((a, x) => a + x, 0) || 1, at = [0]; let sum = 0;
    D.legs.forEach((l, i) => { sum += l; const L = D.stops[i + 1], want = sum / all * km; let best = null; for (const p of pts) { if (p.km < at[i]) continue; const c = hav(p, L) + Math.abs(p.km - want) * .05; if (!best || c < best.c) best = {c, km: p.km}; } at.push(i === D.legs.length - 1 ? km : best.km); });
    const on = ([l, f]) => at[l] + (at[l + 1] - at[l]) * f;
    cut = D.plan.map(d => d.parts?.length ? [on(d.parts[0]), on([d.parts.at(-1)[0], d.parts.at(-1)[2]])] : [0, 0]);
  }
  return D.days = cut.map(([a, b], i) => ({i, a, km: b - a, see: D.see[i], night: D.nights[i], pts: pts.filter(p => p.km >= a && p.km <= b).map(p => ({...p, km: p.km - a}))}));
}
// The point of the road nearest to p: {km along it, off: km beside it, side: 1 right, -1 left}. With a guess, a road driven twice gives the right pass.
function onRoad(pts, p, max = 1e9, guess = null) {
  const cx = 111.2 * Math.cos(p.lat * rad), cy = 111.2; let best = null;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i]; if (Math.min(Math.abs(a.lat - p.lat), Math.abs(b.lat - p.lat)) * cy > max + 5) continue;
    const ax = (a.lon - p.lon) * cx, ay = (a.lat - p.lat) * cy, dx = (b.lon - a.lon) * cx, dy = (b.lat - a.lat) * cy, l2 = dx * dx + dy * dy, f = l2 ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / l2)) : 0;
    const x = ax + dx * f, y = ay + dy * f, off = Math.hypot(x, y); if (off > max) continue;
    const km = a.km + (b.km - a.km) * f, c = off + (guess == null ? 0 : Math.abs(km - guess) * .02);
    if (!best || c < best.c) best = {c, km, off, side: Math.sign(x * dy - y * dx) * -1};
  }
  return best;
}

// ----- what there is to say -----
// kind: low (js/low.js: too low for your van), stop (planned today), both, fresh or wc (js/fill.js: fill or empty here), see (a sight you pass), view, land (a new country), water, night.
function rideCues(st, day) {
  const {pts, see, night} = day, mon = new Date(st.start || Date.now()).getMonth(), end = pts.at(-1).km, out = [], box = [90, 180, -90, -180];
  for (const p of pts) { box[0] = Math.min(box[0], p.lat); box[1] = Math.min(box[1], p.lon); box[2] = Math.max(box[2], p.lat); box[3] = Math.max(box[3], p.lon); }
  const close = p => p.lat > box[0] - .1 && p.lat < box[2] + .1 && p.lon > box[1] - .2 && p.lon < box[3] + .2, all = [...POI.values()].filter(p => close(p) && !closedNow(p, mon));
  const put = (kind, p, max, more) => { const r = onRoad(pts, p, max); if (r && r.km > .5) out.push({kind, p, ...r, ...more}); };
  see.forEach(L => put('stop', L, 25, {L}));
  const fills = (st.fill?.stops || []).filter(x => x.d === day.i && !x.night); fills.forEach(x => put(fillKind(x), x.p, 9));
  (st.low?.all || []).filter(x => x.d === day.i && tooLow(x)).forEach(x => out.push({kind: 'low', p: x, h: x.h, km: x.into, off: 0, side: 0}));
  Object.values(C.LM).filter(L => C.SEE[L.id] && C.WHY[L.id] && close(L) && !see.includes(L) && !(st.pick || []).includes(L.id) && !beenTo(L.id) && inSeason(C.SEE[L.id], mon + 1)).forEach(L => put('see', L, 8, {L}));
  // The country every 2 km, changed only when it stays changed: outlines are rough along a border and out at sea.
  let cc = null, next = null, n = 0, from = 0;
  for (let i = 0, last = -9; i < pts.length; i++) { if (pts[i].km - last < 2) continue; last = pts[i].km; const c = countryAt(pts[i].lat, pts[i].lon); if (!c || c === cc) { if (c) next = null; continue; } if (!cc) { cc = c; continue; } if (c !== next) { next = c; n = 0; from = last; } if (++n > 4) { out.push({kind: 'land', cc: c, km: from, off: 0, side: 0}); cc = c; next = null; } }
  if (night) {
    const r = onRoad(pts, night, 25), stop = Math.max(0, ...out.filter(c => c.kind === 'stop').map(c => c.km)), on = r && r.km > end - 15 && r.km > stop + .3;
    out.push({kind: 'night', p: night, ...on ? r : {km: end, off: 0, side: 0, after: stop > end - 1}}); // after: near the day's last stop, but not further along the road
    if (!YES.has(night.g?.drinking_water)) { let w = null; for (const p of all) if (p.t === 'water' || p.t !== 'camp' && YES.has(p.g?.drinking_water)) { const r = onRoad(pts, p, 1); if (r && r.km > 2 && (!w || r.km > w.km)) w = {kind: 'water', p, ...r}; } if (w && !fills.some(x => x.p === w.p)) out.push(w); }
  }
  // Viewpoints with a name right by the road fill the quiet stretches, never closer than 12 km to anything else.
  for (const p of all) if (p.t === 'view' && p.n) { const r = onRoad(pts, p, .25); if (r && out.every(x => Math.abs(x.km - r.km) > 12)) out.push({kind: 'view', p, ...r}); }
  return out.sort((a, b) => a.km - b.km);
}
// What a stop for the tanks is for (js/fill.js).
const FILLS = {both: 'Fill water and empty the toilet', fresh: 'Fill water', wc: 'Empty the toilet'}, fillKind = x => x.water && x.wc ? 'both' : x.water ? 'fresh' : 'wc';
const KIND = {...FILLS, low: 'Too low for your van', stop: 'Your stop', see: 'Worth a look', view: 'Viewpoint', land: 'New country', water: 'Last drinking water before tonight', night: 'Tonight\'s place'};
// A sentence is a list of parts: a phrase to translate, {n, cc} a name in its own language, {w} text already in yours.
const cueName = c => c.h ? [lowName(c.h)] : c.L ? [{n: shortName(c.L), cc: countryAt(c.p.lat, c.p.lon)}] : c.p?.n ? [{n: c.p.n, cc: countryAt(c.p.lat, c.p.lon)}] : c.cc ? [c.cc] : c.kind === 'night' ? [C.TYPES[c.p.t].label] : [];
const cueSide = c => c.off > .15 ? [c.side > 0 ? 'on the right' : 'on the left', ...c.off >= 1.5 ? [`${kmFar(c.off)} off the road`] : []] : [];
const cueText = (c, where) => [[c.after ? 'After that' : where, ...cueSide(c)], [KIND[c.kind], ...cueName(c)], ...c.L && C.WHY[c.L.id] ? [[{w: C.WHY[c.L.id]}]] : c.cc && C.RULES[c.cc] ? [[C.RULES[c.cc].short]] : []];
const inWords = x => x.n || x.w || window.StillTr?.(x) || x, inHtml = x => x.n || x.w ? `<span translate="no">${esc(x.n || x.w)}</span>` : `<span>${esc(x)}</span>`;

// ----- the voice -----
// Resolves when it has been said. Each name is its own utterance, in its own voice; a voice that never reports back is not waited for.
function speak(sentences) {
  const own = voiceFor(window.StillLang?.lang || 'en'); ride.words = sentences;
  if (!own) return new Promise(ok => setTimeout(ok, 4000)); // nothing here speaks your language: time to read it
  const parts = []; sentences.forEach(s => s.forEach((x, i) => { const v = x.n && voiceFor(TONGUE[x.cc] || '-') || own, t = inWords(x).replace(/\.$/, '') + (i < s.length - 1 ? ', ' : '. '); if (parts.at(-1)?.v === v) parts.at(-1).t += t; else parts.push({v, t}); }));
  return parts.reduce((job, {v, t}) => { const u = new SpeechSynthesisUtterance(t); u.voice = v; u.lang = v.lang; return Promise.all([job, new Promise(ok => { u.onend = u.onerror = ok; speechSynthesis.speak(u); setTimeout(ok, 3000 + parts.reduce((a, p) => a + p.t.length, 0) * 110); })]); }, Promise.resolve());
}
async function tell(sentences, c) {
  const me = ride; me.busy = true; if (c) rideNow(c, sentences); await speak(sentences); me.busy = false;
}

// ----- the screen -----
const rideAlive = () => ride && (ride.el.isConnected && sheet.classList.contains('on') || sheetStack.some(s => s.nodes.includes(ride.el)));
function rideStop() { if (!ride) return; ride.on = ''; ride.token = {}; navigator.geolocation?.clearWatch(ride.watch); clearInterval(ride.timer); ride.lock?.release?.().catch(() => {}); ride.lock = null; window.speechSynthesis?.cancel(); }
const rq = q => ride.el.querySelector(q);
function openRide(st) {
  rideStop(); const days = rideDays(st).filter(d => d.km >= 5 && d.pts.length > 1); if (!days.length) return toast('There is no drive to guide on this trip');
  window.speechSynthesis?.getVoices(); // some phones only load their voices once asked
  drill(); openSheet('<h2>A guide for the road</h2><div id="ride"></div>');
  ride = {st, el: $('ride'), on: ''}; const now = days.find(d => d.i >= (st.gone || 0)) || days.at(-1);
  const show = async i => {
    rideStop(); const d = days.find(x => x.i === i), mine = ride, token = ride.token = {}; ride.el.innerHTML = '<p class="muted">Loading places…</p>';
    await Promise.all([st.filling, C.photos, C.why, countriesReady.catch(() => {}), ...roadAreas(d.pts).map(id => loadTile(...id.split('_').map(Number)))]); if (ride !== mine || ride.token !== token) return; // closed, or another day picked
    Object.assign(ride, {i, road: d.pts, km: d.pts.at(-1).km, cues: rideCues(st, d), s: 0, night: !!d.night});
    ride.el.innerHTML = `${days.length > 1 ? `<select id="rdDay" aria-label="Which day">${days.map(x => `<option value="${x.i}" ${x.i === i ? 'selected' : ''}>Day ${x.i + 1 + (st.past || 0)}</option>`).join('')}</select>` : ''}
      <div id="rdNow"><p class="muted" style="margin:14px 0 0">Tells you out loud what is coming up, in time to turn off: your stops and why, sights you would drive past, the last water and tonight's place. It works without signal.</p></div>
      <div id="rdBtns"></div><h3 style="margin:22px 0 4px"><span>${fmt(ride.km)} km</span></h3>
      <ul class="list" id="rdList">${ride.cues.map((c, j) => `<li><button data-c="${j}">${c.kind === 'land' || c.h ? `<i class="ti" style="--c:var(--${c.h ? 'bad' : 'gold'})">${c.h ? LOWI : ICO.road}</i>` : typeIcon(c.L ? 'view' : c.p.t)}<span><b>${cueName(c).map(inHtml).join('') || `<span>${KIND[c.kind]}</span>`}</b><small>${cueName(c).length ? `<span>${KIND[c.kind]}</span>` : ''}${cueSide(c).map(x => ` · <span>${x}</span>`).join('')}</small></span><span class="km">${kmFar(c.km)}</span></button></li>`).join('')}</ul>
      ${ride.cues.length ? '' : '<p class="muted">A quiet road: we know of nothing to point out on it yet.</p>'}
      <p class="small muted" style="margin:16px 0 0">Keep Stillspot on the screen with the sound on, and let the car or another phone show the way. Start it before you set off, or hand it to a passenger. Your position stays on this phone.</p>${credits(ride.cues.filter(c => c.L).map(c => c.L.id))}`;
    if (rq('#rdDay')) rq('#rdDay').onchange = async e => { await show(+e.target.value); $('rdDay')?.focus({preventScroll: true}); };
    rq('#rdList').onclick = e => { const c = ride.cues[e.target.closest('[data-c]')?.dataset.c]; if (!c) return; if (c.kind === 'land' || c.h) return tell(cueText(c, `After ${kmFar(c.km)}`), c); drill(); c.L ? openLandmark(c.L.id) : openPoi(c.p.k); };
    rideBtns();
  };
  show(now.i);
}
function rideBtns() {
  rq('#rdBtns').innerHTML = `${ride.on && !voiceFor(window.StillLang?.lang || 'en') ? '<p class="small warn">This phone has no voice for your language, so read along instead.</p>' : ''}<div class="row" style="margin-top:14px">${ride.on ? `<button class="btn" id="rdStop">Stop</button><button class="btn alt" id="rdAgain">Say it again</button>` : `<button class="btn" id="rdGo">Start the guide</button>${ride.cues.length ? '<button class="btn alt" id="rdTry">Hear it now</button>' : ''}`}</div>`;
  const on = (id, f) => { const b = rq('#' + id); if (b) b.onclick = f; };
  on('rdGo', rideGo); on('rdTry', rideTry); on('rdStop', () => { rideStop(); rideBtns(); rq('#rdGo').focus({preventScroll: true}); });
  on('rdAgain', () => { if (ride.words && !ride.busy) tell(ride.words); });
}
// What is being said, large enough for a glance: a sight fills the card with its photo.
function rideNow(c, [[...where], what, why]) {
  const L = c.L, top = `<small>${where.map(inHtml).join(' · ')}</small>`, name = `<b>${what.slice(1).map(inHtml).join('') || inHtml(what[0])}</b>`, sub = why || c.h ? `<small class="why">${(why || [what[0]]).map(inHtml).join('')}</small>` : '';
  rq('#rdNow').innerHTML = `<div class="shot rd" data-kind="${c.kind}">${L && C.PH[L.id] ? `<img src="data/photos/${L.id}.webp" alt="" decoding="async">` : ''}<span class="cap">${top}${name}${sub}</span></div>`;
  rq('#rdList').querySelectorAll('button').forEach((b, j) => b.classList.toggle('now', ride.cues[j] === c));
}
const rideNote = (txt, small = '') => { rq('#rdNow').innerHTML = `<p class="pkway" style="margin-top:14px">${txt}</p>${small ? `<p class="muted" style="margin:6px 0 0">${small}</p>` : ''}`; };

// At home, or before you set off: the whole day, one after another.
async function rideTry() {
  rideStop(); ride.on = 'try'; const token = ride.token = {}; rideBtns(); rq('#rdStop').focus({preventScroll: true}); sheet.scrollTo({top: 0}); window.StillMetrics?.hit('road-guide-try');
  for (const c of ride.cues) { await tell(cueText(c, `After ${kmFar(c.km)}`), c); await new Promise(ok => setTimeout(ok, 700)); if (ride?.token !== token || !rideAlive()) { if (ride?.token === token) rideStop(); return; } }
  rideStop(); rideBtns();
}
// On the road.
async function rideGo() {
  if (!navigator.geolocation) return toast('Location is not available in this browser');
  rideStop(); window.StillMetrics?.hit('road-guide'); Object.assign(ride, {on: 'go', s: null, at: null, v: 60, dusk: false, away: null}); ride.cues.forEach(c => { c.said = c.close = false; });
  const token = ride.token = {}, awake = () => ride?.token === token && navigator.wakeLock?.request('screen').then(l => { if (ride?.token === token) ride.lock = l; else l.release(); }, () => {});
  rideBtns(); rq('#rdStop').focus({preventScroll: true}); sheet.scrollTo({top: 0}); rideNote('The guide is on', 'Looking for you on the road…'); awake();
  tell([['The guide is on']]); // said at once: the sound works, and phones that need a tap before they speak have had it
  document.addEventListener('visibilitychange', function back() { if (ride?.token !== token) document.removeEventListener('visibilitychange', back); else if (!document.hidden) awake(); });
  ride.watch = navigator.geolocation.watchPosition(p => { if (ride?.token === token) rideAt({lat: p.coords.latitude, lon: p.coords.longitude, v: p.coords.speed, t: p.timestamp, r: p.coords.accuracy}); },
    e => { if (ride?.token === token && e.code === 1) { rideStop(); rideBtns(); rideNote('The guide needs your location', 'Allow location for this site, then start it again.'); } }, {enableHighAccuracy: true, maximumAge: 5000});
  ride.timer = setInterval(() => rideAlive() ? rideSay() : rideStop(), 1000);
}
// A new position: where on the day's road it is, and how fast it goes.
function rideAt(q) {
  if (q.r > 500) return; const last = ride.at, moved = last ? hav(last, q) : 0, h = last ? (q.t - last.t) / 36e5 : 0;
  const r = onRoad(ride.road, q, 2, ride.s == null ? null : ride.s + moved); ride.at = q; me = {lat: q.lat, lon: q.lon, t: Date.now()};
  if (q.v != null && q.v >= 0) ride.v = q.v * 3.6; else if (h > 0) ride.v = Math.min(120, moved / h);
  const away = !r; if (r) ride.s = r.km;
  if (away !== ride.away) { ride.away = away; if (away) rideNote('Not on this day\'s road', 'The guide goes on by itself when you are back on it.'); else if (!ride.busy) rideNext(); }
  if (!r) return;
  rq('#rdList').querySelectorAll('.km').forEach((e, j) => { const c = ride.cues[j], d = c.km - r.km; e.closest('li').classList.toggle('past', d < -.3); const t = d < -.3 ? '' : kmFar(d); if (e.dataset.t !== t) { e.dataset.t = t; e.textContent = t; } });
  rideSay();
}
const rideNext = () => { const c = ride.cues.find(c => c.km > ride.s + .3); c ? rideNow(c, [['Next', `in ${kmFar(c.km - ride.s)}`], [KIND[c.kind], ...cueName(c)]]) : rideNote('The road is yours', 'Nothing more to point out today.'); };
// Says the next thing that is due: about six minutes ahead (3 to 10 km), once more when you are nearly at a stop, and the light before it goes.
function rideSay() {
  if (ride.on !== 'go' || ride.busy || ride.away || ride.s == null) return;
  const s = ride.s, left = ride.km - s, lead = Math.min(10, Math.max(3, ride.v / 10)), stop = c => /^(stop|night|low)$/.test(c.kind) && !c.after;
  const near = ride.cues.find(c => stop(c) && !c.close && c.km > s - .3 && c.km - s <= .8), c = near || ride.cues.find(c => !c.said && c.km > s && c.km - s <= lead);
  if (c) { const close = c === near; c.said = true; if (close) c.close = true; const words = cueText(c, `In ${kmFar(c.km - s)}`); return void tell(close ? [['Almost there', ...cueSide(c)], words[1]] : words, c); }
  if (!ride.dusk && left > 15) {
    const {lat, lon} = ride.at, up = t => StillWx.sunEl(t, lat, lon) > UP, now = Date.now();
    if (up(now) && !up(now + 40 * 6e4)) { ride.dusk = true; return void tell([['The sun sets soon', `${kmFar(left)} left today`], ...['Sweden', 'Norway', 'Finland'].includes(countryAt(lat, lon)) ? [['Watch for moose and deer: they cross most at dusk']] : []]); }
  }
  if (left < .3) { const night = ride.night; tell([['That is all for today'], ...night ? [['Sleep well']] : []]); rideStopSoon(); }
}
// The last words are heard out before everything is switched off.
async function rideStopSoon() { const token = ride.token; ride.on = 'end'; rideNote('That is all for today', ride.night ? 'Sleep well' : ''); while (ride?.token === token && ride.busy) await new Promise(ok => setTimeout(ok, 300)); if (ride?.token === token) { rideStop(); rideBtns(); } }
