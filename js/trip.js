// Trip screens, fetched on first use: family follow-along link, trip card image, route planner.
// js/edit.js changes a planned trip. Shares the top-level names of js/app.js (classic scripts, one global scope); its functions replace the stubs there.

const SIGTXT = ['Signal: none', 'Signal: weak', 'Signal: good'];

// Road charges and low-emission zones per country, for the trip planner. Official sites only. Over 3.5 t, most vignettes become distance tolls.
C.ROAD = {
  Germany: ['Low-emission zones (Umweltzonen) in about 35 cities need the green Umweltplakette sticker, foreign vans too. Get it at a TÜV or DEKRA station before you go.', 'https://www.umweltbundesamt.de/en/topics/air/particulate-matter-pm10/low-emission-zones-in-germany'],
  France: ["Low-emission zones (ZFE) in Paris, Lyon, Grenoble, Strasbourg and other cities need a Crit'Air sticker. Order it only from the official site, it takes days to arrive. Many motorways are tolled, pay at the booth.", 'https://www.certificat-air.gouv.fr/en/'],
  Belgium: ['Brussels, Antwerp and Ghent have low-emission zones. Foreign vehicles must register for free before driving in.', 'https://lez.brussels/mytax/en'],
  Netherlands: ['Some cities ban older diesels from their centres (milieuzones). Check your van before driving into a city.', 'https://www.milieuzones.nl/english'],
  Denmark: ['Copenhagen, Aarhus, Odense and Aalborg have environmental zones for diesel vans and vehicles over 3.5 t. The Great Belt and Øresund bridges are tolled.', 'https://miljoezoner.dk/en/'],
  Sweden: ['Stockholm and Gothenburg charge a congestion tax by number plate camera; foreign vehicles get an invoice through Epass24. Motala and Sundsvall bridges are tolled the same way.', 'https://www.transportstyrelsen.se/en/road/road-tolls/'],
  Norway: ['Most roads, tunnels and many ferries have automatic AutoPASS tolls. Register your plate with Epass24 to get one bill instead of a fee per letter.', 'https://www.epass24.com'],
  Switzerland: ['Motorways need a vignette, bought online as an e-vignette for your plate. Over 3.5 t you pay the heavy vehicle charge instead.', 'https://via.admin.ch'],
  Austria: ['Motorways need a vignette, digital ones for your plate are sold online. Over 3.5 t you need a GO-Box for distance tolls.', 'https://shop.asfinag.at'],
  Slovenia: ['Motorways need an e-vignette for your plate. Over 3.5 t: DarsGo distance tolls.', 'https://evinjeta.dars.si'],
  Czechia: ['Motorways need an e-vignette for your plate.', 'https://edalnice.cz/en/'],
  Slovakia: ['Motorways need an e-vignette for your plate.', 'https://eznamka.sk/en'],
  Hungary: ['Motorways need an e-vignette (e-matrica) for your plate.', 'https://ematrica.nemzetiutdij.hu/en'],
  Romania: ['National roads outside towns need a rovinieta e-vignette.', 'https://www.erovinieta.ro'],
  Bulgaria: ['Main roads need an e-vignette for your plate.', 'https://web.bgtoll.bg'],
  Italy: ['Most historic centres are ZTL limited traffic zones with cameras and fines by post. Never pass a ZTL sign. Motorways are tolled, pay at the booth.', 'https://www.autostrade.it/en'],
  Spain: ['Madrid, Barcelona and over 50 cities have low-emission zones (ZBE) that use the DGT label. Some motorways are tolled.', 'https://www.dgt.es/en/'],
  Portugal: ['Some motorways only have electronic tolls with no booths. Register your card or buy a toll pass before you drive them.', 'https://www.portugaltolls.com'],
  Poland: ['Over 3.5 t you need e-TOLL for motorways and main roads. Warsaw and Kraków have clean transport zones.', 'https://etoll.gov.pl/en/'],
};

// Family follow-along: the whole trip travels inside the link (no server), read-only for whoever opens it.
const b64 = s => { const u = new TextEncoder().encode(s); let b = ''; for (const x of u) b += String.fromCharCode(x); return btoa(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
async function shareTrip() {
  const cs = [...S.checkins].sort((a, b) => a.date < b.date ? -1 : 1).slice(-150);
  const url = location.origin + location.pathname + '?trip=' + b64(JSON.stringify({n: S.profile?.name || 'Traveller', v: S.profile?.van || '', c: cs.map(c => [+c.lat.toFixed(3), +c.lon.toFixed(3), c.date, c.nights, (c.name || '').slice(0, 40)])})) + lq();
  const txt = `Follow our trip on Stillspot:\n${url}`;
  try { if (navigator.share) await navigator.share({text: txt}); else { await navigator.clipboard.writeText(txt); toast('Trip link copied<small>Anyone with the link sees your nights on a map. It updates when you share a new link.</small>'); } } catch (e) {}
}
// A 1080x1350 image of the trip (map, route, stats) for Instagram and family chats.
async function tripCard() {
  const cs = [...S.checkins].sort((a, b) => a.date < b.date ? -1 : 1); if (!cs.length) return;
  const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  g.fillStyle = '#0a2126'; g.fillRect(0, 0, W, H);
  const P = drawLand(g, cs, [60, 260, W - 120, 820]);
  g.strokeStyle = '#ffb020'; g.lineWidth = 7; g.lineJoin = g.lineCap = 'round'; g.setLineDash([18, 14]); g.beginPath(); cs.forEach((c, i) => { const [x, y] = P(c.lon, c.lat); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); g.setLineDash([]);
  cs.forEach((c, i) => { const [x, y] = P(c.lon, c.lat); g.fillStyle = i === cs.length - 1 ? '#ff5d3a' : '#fff'; g.beginPath(); g.arc(x, y, i === cs.length - 1 ? 16 : 9, 0, 7); g.fill(); });
  g.restore();
  g.fillStyle = '#ffb020'; g.font = '700 64px Fredoka, system-ui, sans-serif'; g.fillText(S.profile?.van || 'Our trip', 60, 120);
  g.fillStyle = '#f3efe6'; g.font = '500 38px Inter, system-ui, sans-serif'; g.fillText(`${fmtDate(cs[0].date)} to ${fmtDate(cs.at(-1).date)}`, 60, 185);
  const stats = [[fmt(ST.km), 'km'], [ST.nights, 'nights'], [ST.countries.size, ST.countries.size === 1 ? 'country' : 'countries'], [ST.verifies, 'spots checked']];
  stats.forEach(([v, l], i) => { const x = 60 + i * 250; g.fillStyle = '#fff'; g.font = '700 64px Fredoka, system-ui, sans-serif'; g.fillText(v, x, 1180); g.fillStyle = '#9fc3c3'; g.font = '500 30px Inter, system-ui, sans-serif'; g.fillText(l, x, 1225); });
  g.fillStyle = '#ffb020'; g.font = '700 36px Fredoka, system-ui, sans-serif'; g.fillText('Stillspot', 60, 1300); g.fillStyle = '#9fc3c3'; g.font = '500 26px Inter, system-ui, sans-serif'; g.fillText('Free campervan map · stillspot.app', 260, 1298);
  const blob = await new Promise(r => cv.toBlob(r, 'image/png')), file = new File([blob], 'stillspot-trip.png', {type: 'image/png'});
  try { if (navigator.canShare?.({files: [file]})) return await navigator.share({files: [file], text: 'Our trip on Stillspot'}); } catch (e) { return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'stillspot-trip.png'; a.click(); toast('Trip card saved');
}
// A planned trip as a link: its places, days and dates. The start is rounded to about 10 km (own stops to 1 km), so a link never gives away a home.
async function sharePlan(st) {
  const r1 = p => [+p.lat.toFixed(1), +p.lon.toFixed(1)], ids = st.shown, n = ids.slice(0, 3).map(id => shortName(sightOf(st, id))).join(' · ');
  const url = location.origin + location.pathname + '?trip=' + b64(JSON.stringify({n, d: st.n, dh: st.dh, s: st.start, f: r1(st.from), p: ids, ...(ids.some(id => st.own?.[id]) ? {o: Object.fromEntries(ids.filter(id => st.own?.[id]).map(id => [id, [+st.own[id].lat.toFixed(2), +st.own[id].lon.toFixed(2), st.own[id].name]]))} : {}), ...(st.hrs || st.rest || st.slow ? {h: Object.fromEntries(ids.map(id => [id, hoursAt(st, id)]))} : {}), ...(st.sun ? {u: 1} : {}), ...(st.area ? {a: st.area} : {}), ...(st.oneway && st.to && !st.to.home ? {to: [...r1(st.to), st.to.name]} : {})})) + lq();
  try { if (navigator.share) await navigator.share({text: `${n}\n${url}`}); else { await navigator.clipboard.writeText(url); toast('Link copied'); } } catch (e) {}
}
// An area from a link, only when it has the shape of one.
const areaOf = a => { const name = String(a?.name || '').slice(0, 80), num = xs => xs.every(x => typeof x === 'number' && isFinite(x)); return !name ? undefined : typeof a.cc === 'string' ? {name, cc: a.cc.slice(0, 80)} : a.box?.length === 4 && num(a.box) ? {name, box: a.box} : num([a.lat, a.lon, a.km]) ? {name, lat: a.lat, lon: a.lon, km: a.km} : undefined; };
// A friend's planned trip opens as the same story, with nights and weather worked out afresh.
async function openPlan(tr) {
  const at = a => ({lat: +a[0], lon: +a[1]}), own = Object.fromEntries(Object.entries(tr.o || {}).filter(([id, a]) => /^o\w+$/.test(id) && Array.isArray(a) && isFinite(a[0]) && isFinite(a[1])).map(([id, a]) => [id, {id, name: String(a[2]).slice(0, 80), ...at(a)}])),
    hrs = Object.fromEntries(Object.entries(tr.h || {}).filter(([, h]) => h > 0 && h <= 80)), ids = tr.p.filter(id => C.LM[id] || own[id]); if (!ids.length || !tr.f?.every(isFinite)) { toast('This trip link is broken'); return; }
  closeModal(); setView('map'); route = {...newTrip(), n: Math.min(MOSTN, Math.max(1, +tr.d || 7)), dh: DRIVE.includes(tr.dh) ? tr.dh : 4, start: /^\d{4}-\d\d-\d\d$/.test(tr.s) && tr.s > today() ? tr.s : firstDay(), from: {name: 'Start', ...at(tr.f)}, pick: ids, own, hrs, sun: !!tr.u, area: areaOf(tr.a), ...(tr.to ? {oneway: true, to: {name: String(tr.to[2]).slice(0, 80), ...at(tr.to)}} : {})};
  openSheet(`<h2>Your trip</h2><div id="rout"></div>`); await planDays(route);
}
function openTrip(raw) {
  let tr; try { tr = JSON.parse(unb64(raw)); } catch (e) { toast('This trip link is broken'); return; }
  if (Array.isArray(tr.p)) return openPlan(tr);
  const cs = (tr.c || []).filter(c => isFinite(c[0]) && isFinite(c[1])); if (!cs.length) return;
  closeModal(); setView('map');
  map.getSource('plan').setData({type: 'FeatureCollection', features: [{type: 'Feature', properties: {}, geometry: {type: 'LineString', coordinates: cs.map(c => [c[1], c[0]])}}]});
  const lo = cs.map(c => c[1]), la = cs.map(c => c[0]); map.fitBounds([[Math.min(...lo), Math.min(...la)], [Math.max(...lo), Math.max(...la)]], {padding: 60, maxZoom: 11, duration: 0});
  let km = 0; for (let i = 1; i < cs.length; i++) km += road({lat: cs[i - 1][0], lon: cs[i - 1][1]}, {lat: cs[i][0], lon: cs[i][1]});
  openSheet(`<h2>${esc(tr.n || 'Traveller')}'s trip</h2><p class="small muted" style="margin:4px 0 8px">${cs.length} stops · about ${fmt(km)} km${tr.v ? ' · in ' + esc(tr.v) : ''}. Latest stop first.</p>
    <ul class="list">${cs.map((c, i) => [c, i]).reverse().map(([c, i]) => `<li><button data-i="${i}"><i style="background:var(--acc)"></i><span><b>${esc(c[4] || 'Night ' + (i + 1))}</b><small>${esc(fmtDate(c[2]))} · ${c[3]} night${c[3] == 1 ? '' : 's'}</small></span></button></li>`).join('')}</ul>
    <p class="small muted">Shared from Stillspot, the free campervan app. <a href="${location.pathname}">Start your own trip</a></p>`);
  sheet.querySelector('.list').onclick = e => { const b = e.target.closest('[data-i]'); if (b) { const c = cs[+b.dataset.i]; flyTo(c[1], c[0], 11); } };
}
// ----- route planner (state `route` lives in app.js) -----
const DRIVE = [2, 3, 4, 6]; // hours of driving a day; six is the most anyone should plan (Josef)
const KINDS = [['c', 'Coast'], ['l', 'Lakes'], ['m', 'Mountains'], ['f', 'Nature and hikes'], ['t', 'Towns and culture']];
// A trip's road, led around every limit the van is over (js/low.js).
const tripRoad = async (st, ...ps) => { const rt = await fetchRoute(...ps); return rt.exact && await need('low') ? fitRoad(st, rt, ps) : rt; };
// The door to js/ride.js on a planned trip.
const RIDE = `<button class="keep" id="rride">${ico('M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11')}<span><b>A guide for the road</b><small>Tells you out loud what is coming up</small></span></button>`;
// The route's map on a planned trip with its facts under it; with a real road the whole card is the door to the flight over it (js/fly.js).
const flyMap = (st, src, facts) => { const body = `<img class="rmap" src="${src}" alt="Map of the route" width="720" height="440"><span class="mapsum"><span>${facts}</span>`; return st.drive ? `<button class="cover" id="rfly">${body}</span><span class="play" role="img" aria-label="Fly over your trip">${ico('M8 5.5v13l10.5-6.5z')}</span></button>` : `<div class="cover">${body}</span></div>`; };
// What you want once, before you go: water, the map without signal, the guide, tolls and how the trip was made. One line until it is asked for.
const prep = more => `<details class="fold" id="rprep" data-day="prep"><summary><span>Before you set off<small>Water, map without signal, road guide</small></span></summary><div id="rfill"></div><div id="rkeep"></div>${more}</details>`;
const MOON = 'M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z';
const daysTxt = (a, b) => a === b ? `Day ${a}` : `Days ${a} to ${b}`, dateTxt = date => new Date(date).toLocaleDateString(undefined, {weekday: 'short', day: 'numeric', month: 'short'});
const pic = L => L && C.PH[L.id] ? `<img src="data/photos/${L.id}.webp" alt="" decoding="async" loading="lazy">` : ico('M7 21 10 3M17 21 14 3M12 5v2M12 11v2M12 17v2');
// A stop of a trip as one line: its picture (or the road), when, where, how far, the night and the weather. A tap unfolds the day, or every day there, under it.
// L: the place it is about. num: its number on the map. sky: {sun, rain, temp} with far for an early hint. end: where a day without a night ends. to: the last day of several.
const dayFold = (i, {when, date, to = date, L, num, name, km, p, more, ask, end, sky, lat}, body) => `<details class="day fold" data-day="${i}"><summary><span class="dp">${pic(L)}${num ? `<b>${num}</b>` : ''}</span>
  <span class="dt"><small>${date <= today() && to >= today() ? '<span class="tag now">Today</span> ' : ''}<span>${when}</span> · <span>${dateTxt(date)}</span></small><h3>${name}</h3>
  <small>${km >= 5 ? `<span>${fmt(km)} km</span>` : '<span>No driving</span>'}${p ? ` · <span class="dn">${ico(MOON)}&#8288;<span${p.n ? ' translate="no"' : ''}>${esc(p.n || C.TYPES[p.t].label)}</span>${more ? `&nbsp;+${more}` : ''}</span>` : end ? ' · ' + end : ''}</small>${ask ? '<small class="heed">may be closed in winter</small>' : ''}</span>${sky ? `<span class="dw${sky.far ? ' far' : ''}">${sunIcon(sky, lat, date)}<b>${sky.say}</b></span>` : ''}</summary>${body}</details>`;
// The days of a trip as its stops: days on end at one place, or on the road, are one line. rows: {i, h: what dayFold shows, key: what the day is about, land, body}.
// A long trip through several countries shows the countries first, and each unfolds into its stops. Chasing the sun, every day shows its own sky.
function dayList(rows, past, sun) {
  const stops = [], lands = []; for (const r of rows) { const s = stops.at(-1); r.key && s?.[0].key === r.key ? s.push(r) : stops.push([r]); }
  const one = s => { const [a, z] = [s[0], s.at(-1)], none = s.some(r => !r.h.p && r.h.end === NONIGHT), more = new Set(s.map(r => r.h.p?.k).filter(Boolean)).size - 1; return dayFold(a.i, {...a.h, when: daysTxt(a.i + 1 + past, z.i + 1 + past), to: z.h.date, ask: s.some(r => r.h.ask), km: s.reduce((n, r) => n + r.h.km, 0), more, ...(none ? {p: null, end: NONIGHT} : a.key === 'road' && s.length > 1 ? {p: null, end: ''} : {})}, s.map((r, k) => `<div class="in" id="day${r.i}">${s.length > 1 ? `<h4><span>Day ${r.i + 1 + past}</span> · <span>${dateTxt(r.h.date)}</span></h4>` : ''}${r.body}</div>`).join('')); };
  for (const s of stops) lands.at(-1)?.[0][0].land === s[0].land ? lands.at(-1).push(s) : lands.push([s]);
  if (sun || rows.length < 11 || lands.length < 2) return stops.map(one).join('');
  return lands.map(l => { const Ls = l.map(s => s[0].h.L).filter(Boolean); return l.length < 2 ? one(l[0]) : `<details class="day chap fold" data-day="c${l[0][0].i}"><summary><span class="dp">${pic(Ls.find(L => C.PH[L.id]) || Ls[0])}</span><span class="dt"><small>${daysTxt(l[0][0].i + 1 + past, l.at(-1).at(-1).i + 1 + past)}</small><h3>${esc(l[0][0].land)}</h3><small translate="no">${Ls.slice(0, 3).map(L => esc(shortName(L))).join(', ')}${Ls.length > 3 ? `&nbsp;+${Ls.length - 3}` : ''}</small></span></summary>${l.map(one).join('')}</details>`; }).join('');
}
const HOME = '<span>Back to the start</span>', ROAD = '<span>On the road</span>', NONIGHT = '<span class="warn">No night found yet</span>';
// The days the traveller has unfolded stay so while the trip is changed. A trip opened again unfolds today; one just planned shows as a whole.
let unfolded = {key: '', days: new Set()};
// Saved trips: several trips, stops on the way and a start date, kept on this device.
// From the afternoon on, a new trip starts tomorrow: too little of today is left for a day of it.
const firstDay = () => addDays(today(), new Date().getHours() >= 15 ? 1 : 0);
const newTrip = () => ({id: uid(), kind: 'days', n: 7, from: null, via: [], to: null, dh: 4, start: firstDay()});
const placeName = p => `<span${/^(My location|Point in )/.test(p.name) ? '' : ' translate="no"'}>${esc(p.name)}</span>`; // a town's own name is not translated
const tripTitle = st => st.area ? `${areaName(st.area)}, <span>${st.n} days</span>` : st.kind === 'days' && st.from ? `${st.from.name === 'My location' ? `<span>${st.n} ${st.n === 1 ? 'day' : 'days'} from here</span>` : `<span>${st.n} ${st.n === 1 ? 'day' : 'days'} from</span> ${placeName(st.from)}`}${st.oneway && st.to && !st.to.home ? ` <span>towards</span> ${placeName(st.to)}` : ''}` : st.to ? `<span>To</span> ${placeName(st.to)}` : '<span>New trip</span>';
function saveTrip(st) {
  const {plan, drive, fill, filling, low, on, line, stops, ahead, shown, note, wish, len, sunny, drawn, dayOf, lastOf, nightAt, nightOf, gone, stuck, ...keep} = st; S.trips = (S.trips || []).filter(x => x.id !== st.id);
  if (st.from || st.to) S.trips.unshift(keep); S.trips = S.trips.slice(0, 12); S.tripId = st.id; save();
}
function placeSearch(q) {
  const ql = q.trim().toLowerCase(); if (ql.length < 2) return [];
  const out = Object.values(C.LM).filter(L => L.name.toLowerCase().includes(ql)).map(L => ({name: L.name, lat: L.lat, lon: L.lon, kind: 'Sight'}));
  for (const p of POI.values()) { if (out.length > 25) break; if (p.n && C.TYPES[p.t]?.group === 'sleep' && p.n.toLowerCase().includes(ql)) out.push({name: p.n, lat: p.lat, lon: p.lon, kind: C.TYPES[p.t].label}); }
  return out.slice(0, 25);
}
// The places a traveller wants in the trip, in the form: st.via for the road there, their own places (st.must) in a trip through the best ones.
const STOPH = 8, MOSTN = 60, STAYH = [[2, '2 h'], [4, 'Half a day'], [8, '1 day'], [16, '2 days'], [24, '3 days'], [32, '4 days'], [40, '5 days'], [56, '1 week']];
const stayList = h => STAYH.some(x => x[0] === h) ? STAYH : [...STAYH, [h, h + ' h']].sort((a, b) => a[0] - b[0]);
const ownStops = st => st.kind === 'days' && st.pick ? st.pick.filter(id => st.must?.includes(id)).map(id => { const {name, lat, lon} = sightOf(st, id); return {name, lat, lon, h: hoursAt(st, id)}; }) : [...st.via];
// A place the traveller chose, as a place of the trip: a sight we know, or a town or address of their own.
function takeStop(st, {name, lat, lon, h}) {
  const near = (id, o) => o && o.lat === lat && o.lon === lon && id, id = Object.keys(C.LM).find(id => near(id, C.LM[id])) || Object.keys(st.own || {}).find(id => near(id, st.own[id])) || 'o' + uid();
  if (!C.LM[id]) st.own = {...st.own, [id]: {id, name, lat, lon}};
  if (h || !C.LM[id]) st.hrs = {...st.hrs, [id]: h || STOPH};
  st.no = st.no?.filter(x => x !== id); st.must = [...new Set([...st.must || [], id])]; return id;
}
const takeStops = st => { st.must = []; st.via.forEach(p => takeStop(st, p)); };
let moreOpen = false; // the planner's "More choices" stays as the traveller left it
// sun: 'sun' from the map's tools opens the sun trip under way or ahead, else a new one.
function openRoute(sun) {
  draft = null; setSel();
  if (sun === 'sun' && !route?.sun) { const x = (S.trips || []).find(x => x.sun && x.pick && addDays(x.start, x.n) > today()); route = x ? {...x} : {...newTrip(), sun: true}; S.tripId = route.id; }
  const st = route || (S.trips || []).find(x => x.id === S.tripId) || newTrip();
  st.via ||= []; st.start ||= today(); st.id ||= uid(); route = st; st.n ||= 7;
  st.dh ||= st.day ? DRIVE.reduce((a, h) => Math.abs(h - st.day / 70) < Math.abs(a - st.day / 70) ? h : a) : 4; // trips saved with km a day
  if (!st.pick && !st.plan && (st.start < today() || !st.dated && st.start === today())) st.start = firstDay();
  if (!st.from && here() === me) st.from = {name: 'My location', lat: me.lat, lon: me.lon};
  const trips = (S.trips || []).filter(x => x.id !== st.id), likes = S.settings.likes || [];
  const saved = trips.length ? `<details class="fold" id="rtrips"><summary>Saved trips</summary><div class="places">${trips.map(x => `<button data-trip="${esc(x.id)}"><span>${tripTitle(x)}${x.pick?.length ? `<small class="muted" translate="no">${x.pick.map(id => sightOf(x, id)).filter(Boolean).slice(0, 3).map(L => esc(shortName(L))).join(', ')}</small>` : ''}</span></button>`).join('')}</div></details>` : '';
  // A saved trip opens as the trip it was, places and changes kept.
  if (st.plan && st.kind === 'days' && st.drawn !== today()) st.plan = null; // a new day: today moves on and the forecast is fresh
  if (st.kind === 'days' && st.pick && st.from && !st.plan) { openSheet(`<h2 class="rp">${tripTitle(st)}</h2><div id="rout"></div>`); return planDays(st, ''); }
  // With a plan on screen, new wishes wait in `w` until "Update my trip", so a tap in the form never loses a trip; without one they are the trip.
  const w = st.plan ? st.wish ||= Object.fromEntries(['kind', 'n', 'dh', 'start', 'from', 'to', 'via', 'oneway', 'lf', 'sun', 'area', 'auto'].map(k => [k, k === 'via' ? ownStops(st) : st[k]])) : st;
  // No place to go to is a round trip. With one, the trip is either the road there or days through the best places towards it.
  const round = !w.to || w.kind === 'days' && !w.oneway || !!w.to.home; if (!w.to) { w.kind = 'days'; w.oneway = false; } if (w.area) { w.kind = 'days'; w.sun = false; }
  const days = w.kind === 'days', seen = beenIds().length;
  // Every choice redraws the form where it stands: same scroll, same button in focus.
  const edited = (top = sheet.scrollTop) => {
    const a = document.activeElement, at = a?.dataset?.v != null && a.parentElement.id ? `#${a.parentElement.id} [data-v="${a.dataset.v}"]` : a?.dataset?.place ? `[data-place="${a.dataset.place}"]` : '';
    if (!st.plan) { st.pick = null; saveTrip(st); } openRoute(); if ($('redit')) $('redit').open = true; sheet.scrollTop = top; if (at) sheet.querySelector(at)?.focus({preventScroll: true});
  };
  const loc = x => `<b>${placeName(x)}</b>`;
  const stop = (which, label, txt) => `<button data-place="${which}"><i></i><span><small>${label}</small>${txt}</span>${ICON.back}</button>`;
  const seg = (id, vs, on) => `<div class="seg" id="${id}">${vs.map(([v, l]) => `<button data-v="${v}" class="${on(v) ? 'on' : ''}" aria-pressed="${!!on(v)}">${l}</button>`).join('')}</div>`;
  const form = `<div class="way">${stop('from', 'From', w.from ? loc(w.from) : '<b class="muted">Choose a place</b>')}${w.area ? `
    <div><i></i><span><small>Travel around</small><b>${areaName(w.area)}</b>${w.area.km ? `<small>within ${w.area.km} km</small>` : ''}</span><button id="runarea" aria-label="Remove">${ICON.x}</button></div>` : ''}
    ${w.via.map((v, i) => `<div><i></i><span>${loc(v)}${days && !w.sun ? `<select data-stay="${i}" aria-label="Time here">${stayList(v.h || STOPH).map(([h, l]) => `<option value="${h}"${h === (v.h || STOPH) ? ' selected' : ''}>${l}</option>`).join('')}</select>` : '<small>Stop on the way</small>'}</span><button data-unvia="${i}" aria-label="Remove">${ICON.x}</button></div>`).join('')}
    <button data-place="via" class="more"><i></i><span>Add a stop on the way</span></button>
    ${stop('to', 'To', round ? '<b>Back to the start</b>' : loc(w.to))}</div>
    ${days && w.via.length > 1 ? '<p class="small muted" style="margin:8px 2px 0">We visit them in the order with the least driving.</p>' : ''}${w.area ? '' : `<div style="margin-top:14px">${seg('rkind', [...round ? [] : [['ab', 'Straight there']], ['days', 'Through the best places'], ['sun', 'Chase the sun']], v => v === (days && w.sun ? 'sun' : w.kind))}</div>`}
    ${days && w.sun ? '<p class="small muted" style="margin:10px 0 0">Each day goes to the sunniest place within that day\'s drive. The forecast reaches 15 days ahead.</p>' : ''}
    ${days ? `<div class="step" id="rn"><span>How many days</span><button data-v="-1" aria-label="Fewer days" ${w.n > 2 ? '' : 'disabled'}>−</button><input id="rdays" type="number" inputmode="numeric" min="2" max="${MOSTN}" value="${w.n}" aria-label="How many days"><button data-v="1" aria-label="More days" ${w.n < MOSTN ? '' : 'disabled'}>+</button></div><p class="small muted" id="rtip" role="status"></p>` : ''}
    <label class="step" for="rstart"><span>Start date</span><input id="rstart" type="date" value="${esc(w.start)}" min="${today()}"></label>
    <details class="fold" id="rmore" ${moreOpen ? 'open' : ''}><summary><span>More choices<small>${[...days ? KINDS.filter(([k]) => likes.includes(k)).map(([, l]) => `<span>${l}</span>`) : [], `<span>up to ${w.dh} h driving a day</span>`].join(', ')}</small></span></summary>
    ${days ? `<label>What you love</label>${seg('rlike', KINDS, k => likes.includes(k))}` : ''}
    <label>Driving per day, at most</label>${seg('rday', DRIVE.map(h => [h, h + ' h']), h => w.dh === h)}
    ${days ? `<label>Ferries</label>${seg('rlf', [[0, 'Short crossings only'], [1, 'Long ones too (over 2 h)']], v => !!v === !!w.lf)}` : ''}
    ${days && seen ? `<label>Places you have been to</label>${seg('rbeen', [[0, 'Skip them'], [1, 'Gladly again']], v => !!v === !!S.settings.again)}` : ''}
    <button class="keep" id="rvan">${LOWI}<span><b>Your van</b><small>${vanSize()}</small></span><span class="edit">Change</span></button></details>
    <button class="btn wide" id="rgo">${st.plan ? 'Update my trip' : days ? `Plan my ${w.n} days` : 'Plan my trip'}</button>${st.plan ? '<button class="btn ghost wide" id="rclr">Delete this trip</button>' : ''}`;
  openSheet(st.plan ? `<h2 class="rp">${tripTitle(st)}</h2><div class="row" style="margin-top:8px"><details id="redit"><summary class="btn small alt">Change the trip</summary>${form}</details><button class="btn small alt" id="rnew">New trip</button></div>${tripOver(st)}<div id="rout">${st.plan}</div>${saved}${st.kind === 'days' ? tripNote(st) : ''}`
    : `<h2 class="rp">Plan a trip</h2>${form}<div id="rout"></div>${saved}${round && !w.area ? '<div id="rideas"></div>' : ''}`);
  const on = (id, fn) => { if ($(id)) $(id).onclick = e => { const b = e.target.closest('button'); if (b) { fn(b.dataset.v); edited(); } }; };
  sheet.querySelectorAll('[data-place]').forEach(b => b.onclick = () => { const which = b.dataset.place, top = sheet.scrollTop;
    pickPlace(which, !round, pt => {
      if (which === 'from') w.from = pt; else if (pt?.area) { w.area = pt.area; w.auto = true; if (which === 'to') w.to = null; } else if (which === 'via') w.via.push(pt); else if (!pt) w.to = null; else { w.to = pt; w.oneway = w.auto = true; }
      w.from ||= me ? {name: 'My location', lat: me.lat, lon: me.lon} : ST.last ? {name: ST.last.name, lat: ST.last.lat, lon: ST.last.lon} : null; edited(top);
    }, () => { openRoute(); if ($('redit')) $('redit').open = true; sheet.scrollTop = top; });
  });
  on('rkind', v => { w.sun = v === 'sun'; w.kind = w.sun ? 'days' : v; w.oneway = !round; });
  on('rn', v => { w.n += +v; w.auto = false; });
  if ($('runarea')) $('runarea').onclick = () => { w.area = null; edited(); };
  if ($('rdays')) $('rdays').onchange = e => { w.n = Math.min(MOSTN, Math.max(2, Math.round(+e.target.value) || w.n)); w.auto = false; edited(); };
  sheet.querySelectorAll('[data-stay]').forEach(x => x.onchange = () => { w.via[+x.dataset.stay] = {...w.via[+x.dataset.stay], h: +x.value}; edited(); });
  $('rvan').onclick = () => { const top = sheet.scrollTop; drill(); sheetStack.at(-1).redo = () => { openRoute(); if ($('redit')) $('redit').open = true; sheet.scrollTop = top; }; openVan(); };
  on('rlike', k => { S.settings.likes = likes.includes(k) ? likes.filter(x => x !== k) : [...likes, k]; });
  on('rlf', v => { w.lf = v === '1'; });
  on('rbeen', v => { S.settings.again = v === '1'; });
  on('rday', v => { w.dh = +v; });
  $('rstart').onchange = e => { w.start = e.target.value || today(); w.dated = true; edited(); };
  $('rmore').ontoggle = e => { moreOpen = e.target.open; };
  sheet.querySelectorAll('[data-unvia]').forEach(b => b.onclick = () => { w.via.splice(+b.dataset.unvia, 1); edited(); });
  bindTrips();
  if ($('rclr')) $('rclr').onclick = () => { S.trips = (S.trips || []).filter(x => x.id !== st.id); S.tripId = null; dropMap(st.id); save(); showTrip(newTrip()); toast('Trip deleted'); };
  if (days) paintDays(w, st);
  $('rgo').onclick = async () => {
    if (!w.from) return sheet.querySelector('[data-place=from]').click();
    if (w.area && tooFew(await adviseDays(w), w.n)) { $('rn').scrollIntoView({block: 'center'}); return toast('Too few days to get there'); }
    if (days && !st.plan) takeStops(st); if (!st.plan) return days ? planDays(st, 'new') : planRoute(st);
    const same = k => JSON.stringify(w[k]) === JSON.stringify(k === 'via' ? ownStops(st) : st[k]), both = days && st.pick; delete st.wish;
    if (!both) { Object.assign(st, w, {plan: null, pick: null}); if (days) takeStops(st); openRoute(); return days ? planDays(st, 'new') : planRoute(st); }
    // New places only when where or what you love changed; else the trip keeps its places and fits them to the new days.
    const how = !['from', 'to', 'via', 'oneway', 'lf', 'sun', 'area'].every(same) || String(st.liked || '') !== String(likes) ? 'new' : w.n > st.n || w.dh > st.dh ? 'fill' : 'fit';
    tweak(st, () => { Object.assign(st, w); if (how === 'new') takeStops(st); }, how, 0);
  };
  bindPlanList(); if ($('rideas') && !w.sun) tripIdeas(st); if ($('rsun') && st.plan) sunNews(st); sheet.querySelectorAll('[data-day]').forEach(d => { d.open = unfolded.days.has(d.dataset.day); d.ontoggle = () => unfolded.days[d.open ? 'add' : 'delete'](d.dataset.day); }); if ($('rshare')) $('rshare').onclick = () => sharePlan(st); bindTrip(st); paintKeep(st); if (st.drive) need('fill').then(ok => ok && paintFill(st)).then(() => need('low')).then(ok => ok && paintLow(st)).then(() => need('leave')).then(ok => ok && paintLeave(st)); if ($('rfilm')) $('rfilm').onclick = () => need('reel').then(ok => ok && openReel(st)); if ($('rfly')) $('rfly').onclick = () => need('fly').then(ok => ok && openFly(st)); if ($('rride')) $('rride').onclick = () => need('low').then(ok => ok && lowPlan(st).then(() => openRide(st)));
}
// Another trip on screen: a saved one or a new one, with the last one's line off the map.
function showTrip(st) { route = st; S.tripId = st.id; save(); if (mapReady) map.getSource('plan').setData({type: 'FeatureCollection', features: []}); openRoute(); }
function bindTrips() {
  sheet.querySelectorAll('[data-trip]').forEach(b => b.onclick = () => { const x = S.trips.find(y => y.id === b.dataset.trip); if (x) showTrip({...x}); });
  if ($('rnew')) $('rnew').onclick = () => showTrip(newTrip());
}
// One screen to choose a place: type it, or tap your location, the map or a place from an earlier trip.
async function pickPlace(which, clear, done, undo) {
  await Promise.race([Promise.all([C.photos, countriesReady.catch(() => {})]), new Promise(r => setTimeout(r, 300))]);
  const leave = () => { sheetStack.pop(); syncLayers(); }, seen = new Set(), last = (S.trips || []).flatMap(x => [x.to, ...(x.via || []), x.from]).filter(p => p?.name && !p.home && !/^(My location|Point in )/.test(p.name) && !seen.has(p.name) && seen.add(p.name)).slice(0, 5);
  const row = (at, icon, txt) => `<button ${at}>${icon}<span>${txt}</span></button>`, base = route?.from || here(), favs = S.favs.map(getPoi).filter(Boolean).slice(0, 5), m1 = new Date(route?.start || Date.now()).getMonth() + 1;
  // Somewhere to dream of, not an empty page: the finest places in season, nearest first, must-sees from twice as far.
  const fine = which === 'from' ? [] : Object.keys(C.PH || {}).map(id => C.LM[id]).filter(L => L && C.SEE[L.id] && !C.SEE[L.id][2].includes('x') && inSeason(C.SEE[L.id], m1) && !beenTo(L.id) && hav(base, L) > 25).sort((a, b) => hav(base, a) * sightTier(a) - hav(base, b) * sightTier(b)).slice(0, 12);
  drill(); openSheet(`<h2>${{from: 'Where do you start?', to: 'Where to?', via: 'Add a stop on the way'}[which]}</h2><input id="rq" type="search" placeholder="${which === 'from' ? 'Town, region or sight' : 'Country, region, town or sight'}" aria-label="${which === 'from' ? 'Town, region or sight' : 'Country, region, town or sight'}" autocomplete="off" enterkeyhint="search" style="margin-top:14px"><div class="places" id="rres"></div>
    <div class="places" id="rquick">${which === 'from' ? row('data-how="me"', ICON.nav, 'My location') : clear && which === 'to' ? row('data-how="home"', ICON.back, 'Back to the start') : ''}${row('data-how="pick"', ICON.pin, 'Pick on map')}
    ${which === 'to' ? landPics(base) : ''}
    ${last.length ? `<h3>From your trips</h3>${last.map((p, i) => row(`data-last="${i}"`, ICON.pin, `<span translate="no">${esc(p.name)}</span>`)).join('')}` : ''}
    ${favs.length ? `<h3>Saved spots</h3>${favs.map((p, i) => row(`data-fav="${i}"`, ICON.star, nameHtml(p))).join('')}` : ''}
    ${fine.length ? `<h3>Beautiful places</h3><div class="pics">${fine.map(L => `<button data-lm="${L.id}">${shot(L, `{name}<small>${kmTxt(hav(base, L))} away</small>`)}</button>`).join('')}</div>` : ''}</div>`);
  const set = pt => { leave(); done(pt); };
  geoBox('rq', 'rres', set, which !== 'from'); $('rq').addEventListener('input', e => { $('rquick').hidden = e.target.value.trim().length > 1; }); if (!fine.length) $('rq').focus(); // with photos to tap, the keyboard waits for a tap in the field
  $('rquick').onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const {how, last: i, fav, lm, land} = b.dataset;
    if (land) return set({area: {name: land, cc: land}});
    if (lm) { const {name, lat, lon} = C.LM[lm]; return set({name, lat, lon}); }
    if (fav) { const {lat, lon} = favs[+fav]; return set({name: b.textContent.trim(), lat, lon}); }
    if (i) { const {name, lat, lon} = last[+i]; return set({name, lat, lon}); }
    if (how === 'home') return set(null);
    if (how === 'me') return locate(m => { if (b.isConnected) set({name: 'My location', lat: m.lat, lon: m.lon}); });
    leave(); startPick(which === 'from' ? 'Tap where you start' : 'Tap where you are going', (lat, lon) => { const cc = countryAt(lat, lon), pt = {name: cc ? 'Point in ' + cc : `${lat.toFixed(3)}, ${lon.toFixed(3)}`, lat, lon}; which === 'from' ? done(pt) : askHere(pt, done); }, undo);
  };
}
// Any town, region or address in the world via Photon (free OpenStreetMap geocoder, through our server), after our own landmarks and spots.
function geoBox(q0, res, set, areas) { // areas: countries and regions to travel around come first
  let T; const pick = r => { $(res).innerHTML = r.map((x, i) => `<button data-i="${i}"><span>${esc(x.name)}</span><span class="small muted">${esc(x.kind)}</span></button>`).join(''); $(res).onclick = ev => { const b = ev.target.closest('button'); if (!b) return; const x = r[+b.dataset.i]; $(q0).value = ''; set(x.area ? {area: x.area} : {name: x.name, lat: x.lat, lon: x.lon}); }; };
  $(q0).oninput = e => { const q = e.target.value.trim(), land = areas && q.length > 1 ? landHits(q.toLowerCase()) : [], local = placeSearch(q); pick([...land, ...local]); clearTimeout(T); if (q.length < 3) return; T = setTimeout(() => fetch(API ? `${API}/geo?q=${encodeURIComponent(q)}` : `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=6`).then(r => r.json()).then(j => { if ($(q0)?.value.trim() !== q) return; const towns = j.features.filter(f => !areas || f.properties.type !== 'country' || !land.length).map(f => ({name: [f.properties.name, f.properties.state, f.properties.country].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join(', '), lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], kind: ''})), best = towns.find(x => x.name.toLowerCase().startsWith(q.toLowerCase())); // the place typed, then our sights, then the rest
    pick([...land, ...(areas ? regionHits(j.features) : []), ...(best ? [best] : []), ...local.filter(x => x.kind === 'Sight').slice(0, 3), ...towns.filter(x => x !== best), ...local.filter(x => x.kind !== 'Sight')].slice(0, 25)); }).catch(() => {}), 350); };
}
// Shows a finished plan from its top, unless the traveller has left the planner meanwhile.
const showPlan = st => { if ($('rout') && route === st) openRoute(); };
// While a trip is worked out its shape stands alone on the screen, the form out of sight (css .plans) until there is a trip or a reason why not.
const working = txt => { if (!$('rout')) return; sheet.querySelector('h2').innerHTML = tripTitle(route); $('rout').innerHTML = `<div class="plans"><div class="shot wait"><p role="status">${txt}</p></div>${'<i></i>'.repeat(route.kind === 'days' ? Math.min(route.n, 7) : 3)}</div>`; sheet.scrollTop = 0; };
// Ready trips from where the traveller is, so the planner opens on places to go and not on a form: a long weekend, a week, and
// five days of other places. One tap opens the finished plan. Location is asked for only by the button, never by the screen.
let ideas = null; // {at, mon, list} kept while the traveller stays within 20 km
const IDEAS = [[3, 'A long weekend'], [7, 'A week on the road'], [5, 'Five days, other places']];
async function tripIdeas(st) {
  const box = $('rideas'), at = st.from || here() === me && {name: 'My location', lat: me.lat, lon: me.lon}, mon = new Date(st.start).getMonth() + 1, mine = () => $('rideas') === box;
  await C.photos; if (!mine()) return;
  if (!at) {
    box.innerHTML = `<button class="shot big" id="rnear"><img src="data/photos/lofoten.webp" alt=""><span class="cap"><b>Three trips from where you are</b><small>Real places, nights close to them and the drive between, ready in seconds.</small><span class="btn">${ICON.pin} <span>Use my location</span></span></span></button>`;
    $('rnear').onclick = () => locate(m => { st.from = {name: 'My location', lat: m.lat, lon: m.lon}; saveTrip(st); openRoute(); }, () => sheet.querySelector('[data-place=from]')?.click());
    if ((await navigator.permissions?.query({name: 'geolocation'}).then(x => x.state, () => '')) === 'granted' && mine()) locate(() => { if (mine() && !st.from) tripIdeas(st); }, null, true);
    return;
  }
  const seenNow = beenIds().filter(beenTo).join();
  if (!ideas || hav(ideas.at, at) > 20 || ideas.mon !== mon || ideas.seen !== seenNow) {
    box.innerHTML = '<div class="shot big wait"></div><p class="small muted" style="margin:8px 0 0">Finding the best places near you…</p>';
    await need('trip'); const pool = tripPool(at, 7, 4, mon); await fetchLegs([at, ...pool]); if (!mine()) return;
    if (!legs) { box.innerHTML = ''; return; }
    const seen = {}, list = [];
    for (const [n, title] of IDEAS) { const {tour} = await pickTour(at, at, n, 4, S.settings.likes || [], mon, seen, false, {st: {start: st.start}}); if (!mine()) return; if (!tour?.length) continue;
      tour.forEach(x => { seen[x.L.id] = .25; }); const km = [at, ...tour.map(x => x.L), at].reduce((a, p, i, ps) => i ? a + (leg(ps[i - 1], p)?.km || 0) : 0, 0); list.push({n, title, km, ids: tour.map(x => x.L.id), rest: restOf(tour)}); }
    ideas = {at, mon, list, seen: seenNow};
  }
  // The finest place of a trip gives it its picture: a must-see with a photo first, then the longest stay.
  const face = ids => ids.map(id => C.LM[id]).sort((a, b) => !!C.PH[b.id] - !!C.PH[a.id] || sightTier(a) - sightTier(b) || C.SEE[b.id]?.[1] - C.SEE[a.id]?.[1])[0];
  box.innerHTML = (ideas.list.length ? '<h3 style="margin:28px 0 0">Or take a ready trip</h3><p class="small muted" style="margin:4px 0 0">Seen some of these? <button class="link" data-places>Tick off where you have been</button></p>' : '') + ideas.list.map((x, i) => { const f = face(x.ids), rest = x.ids.filter(id => id !== f.id).slice(0, 3); return `<button class="shot${i ? '' : ' big'}" data-idea="${i}">${C.PH[f.id] ? `<img src="data/photos/${f.id}.webp" alt="">` : ''}<span class="cap"><small><b>${x.title}</b></small><b translate="no">${esc(shortName(f))}</b><small><span>${x.n} days</span> · <span>${fmt(x.km)} km</span>${rest.length ? ` · <span translate="no">${rest.map(id => `<span>${esc(shortName(C.LM[id]))}</span>`).join(', ')}</span>` : ''}</small></span></button>`; }).join('');
  box.querySelector('[data-places]')?.addEventListener('click', openPlaces);
  box.querySelectorAll('[data-idea]').forEach(b => b.onclick = () => { const x = ideas.list[+b.dataset.idea]; Object.assign(st, {from: st.from || at, n: x.n, dh: 4, oneway: false, pick: x.ids, rest: x.rest}); b.classList.add('wait'); planDays(st, ''); });
}
function bindPlanList() { sheet.querySelectorAll('[data-see]').forEach(b => b.onclick = () => { drill(); openLandmark(b.dataset.see); }); sheet.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { const p = getPoi(b.dataset.k); if (p) { flyTo(p.lon, p.lat, 12); drill(); openPoi(p.k); } }); if ($('rahead')) $('rahead').onclick = () => locate(openAhead, () => openAhead(null)); if ($('rre')) $('rre').onclick = () => locate(m => { route.from = {name: 'My location', lat: m.lat, lon: m.lon}; openRoute(); planRoute(route); }); }
// Along-route finder: the next services ahead of you on the planned route, by road distance.
const AHEAD = [['Drinking water', p => p.t === 'water' || YES.has(p.g?.drinking_water) && p.t !== 'camp', 3], ['Dump station', p => p.t === 'dump' || YES.has(p.g?.sanitary_dump_station), 5], ['LPG', p => p.t === 'lpg', 4], ['Fuel', p => p.t === 'fuel', 2], ['Toilet', p => p.t === 'wc', 2]];
function openAhead(pos) {
  const r5 = route?.ahead; if (!r5?.length) return;
  const d2 = (a, b) => { const x = (b.lon - a.lon) * Math.cos(a.lat * rad), y = b.lat - a.lat; return Math.sqrt(x * x + y * y) * 111; };
  let i0 = 0; if (pos) { let best = 1e9; r5.forEach((q, i) => { const d = d2(q, pos); if (d < best) { best = d; i0 = i; } }); if (best > 30) i0 = 0; }
  const myKm = r5[i0].km, rest = r5.slice(i0), all = [...POI.values(), ...userPois()];
  const rows = AHEAD.map(([label, test, maxOff]) => {
    const hits = [];
    for (const p of all) { if (!test(p) || closedNow(p)) continue; let b = null; for (const q of rest) { if (Math.abs(q.lat - p.lat) > maxOff / 111) continue; const d = d2(q, p); if (d <= maxOff && (!b || d < b.off)) b = {off: d, km: q.km - myKm}; } if (b) hits.push({p, ...b}); }
    hits.sort((a, b) => a.km - b.km);
    return `<h3 style="margin:14px 0 4px">${label}</h3>` + (hits.length ? `<ul class="list">${hits.slice(0, 2).map(h => `<li><button data-k="${esc(h.p.k)}">${typeIcon(h.p.t)}<span><b>${h.p.n ? nameHtml(h.p) : esc(C.TYPES[h.p.t].label)}</b><small>${kmTxt(h.off)} off the road${h.p.t === 'wc' && stepFree(h.p.g || {}, h.p) ? ' · step-free' : ''}</small></span><span class="km">${kmTxt(h.km)} ahead</span></button></li>`).join('')}</ul>` : '<p class="small muted" style="margin:0">None found near the route.</p>');
  });
  openSheet(`<h2>Ahead on your route</h2><p class="small muted" style="margin:4px 0 0">${pos && i0 ? 'From where you are now' : 'From the start of the trip'}, ${kmTxt(r5.at(-1).km - myKm)} to go. Distances are along the road.</p>${rows.join('')}<div class="row" style="margin-top:14px"><button class="btn alt" id="aBack">Back to the trip</button></div>`);
  sheet.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { const p = getPoi(b.dataset.k); if (p) { flyTo(p.lon, p.lat, 13); drill(); openPoi(p.k); } });
  $('aBack').onclick = openRoute;
}
// Every place area within 15 km of the road: night picks near an area's edge are never missed, and the whole way is kept for offline use.
function roadAreas(pts, d = .14) {
  const want = new Set(); pts.forEach(p => { const e = d / Math.cos(p.lat * rad); for (const a of [-d, 0, d]) for (const o of [-e, -e / 2, 0, e / 2, e]) want.add(Math.floor(p.lat + a) + '_' + Math.floor(p.lon + o)); });
  return [...want].filter(id => tileIndex[id]);
}
// Stickers, vignettes and tolls for every country the road crosses.
const roadCharges = pts => { const step = Math.ceil(pts.length / 200), ccs = [...new Set(pts.filter((q, i) => i % step === 0 || i === pts.length - 1).map(q => countryAt(q.lat, q.lon)).filter(c => C.ROAD[c]))];
  return ccs.length ? `<details class="fold"><summary>Stickers, vignettes and tolls</summary>${ccs.map(c => `<p class="small" style="margin:6px 0 0"><b>${esc(c)}:</b> ${esc(C.ROAD[c][0])} <a href="${C.ROAD[c][1]}" target="_blank" rel="noopener">Official site</a></p>`).join('')}</details>` : ''; };
async function planRoute(st) {
  working('Routing and searching for spots…');
  const rt = await tripRoad(st, st.from, ...(st.via || []), st.to); saveTrip(st); await Promise.all([C.photos, C.why]);
  if (mapReady) { map.getSource('plan').setData({type: 'FeatureCollection', features: [{type: 'Feature', properties: {}, geometry: {type: 'LineString', coordinates: rt.coords}}]}); const b = rt.coords.reduce((bb, c) => bb.extend(c), new maplibregl.LngLatBounds(rt.coords[0], rt.coords[0])); map.fitBounds(b, {padding: 60, duration: reduced() ? 0 : 900}); }
  // cumulative distance along the line
  const pts = rt.coords.map(([lon, lat]) => ({lon, lat})); const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + hav(pts[i - 1], pts[i]));
  const total = cum.at(-1) || 1, scale = rt.km / total;
  const ids = roadAreas(pts);
  await Promise.all(ids.slice(0, 150).map(id => { const [a, o] = id.split('_').map(Number); return loadTile(a, o); })); refreshDetail();
  const kept = navigator.serviceWorker?.controller && ids.every(id => Array.isArray(tiles.get(id)));
  const at = km => { const t = km / scale; let i = cum.findIndex(c => c >= t); if (i < 0) i = pts.length - 1; return pts[i]; };
  // Trip autopilot: each night is the best-rated spot in a window around the day's target, not the nearest one.
  const route5 = []; for (let i = 0, last = -9; i < pts.length; i++) if (cum[i] * scale - last >= 4 || i === pts.length - 1) { last = cum[i] * scale; route5.push({...pts[i], km: last}); }
  st.ahead = route5;
  const fast = (a, b) => { const x = (b.lon - a.lon) * Math.cos(a.lat * rad), y = b.lat - a.lat; return Math.sqrt(x * x + y * y) * 111; };
  const onRoute = (p, maxOff) => { let best = null; for (const q of route5) { if (Math.abs(q.lat - p.lat) > maxOff / 111) continue; const d = fast(q, p); if (d <= maxOff && (!best || d < best.off)) best = {km: q.km, off: d}; } return best; };
  const mon = new Date(st.start || Date.now()).getMonth();
  const near = (grp, maxOff) => [...POI.values(), ...userPois()].filter(p => grp(p)).map(p => ({p, ...onRoute(p, maxOff)})).filter(x => x.km != null);
  const sleeps = p => C.TYPES[p.t]?.group === 'sleep', sleepers = near(sleeps, 12), sights = near(p => p.t === 'view' && p.n, 4);
  // Beautiful places within 15 km of the road, open in the month of the trip.
  const lms = Object.keys(C.PH).map(id => C.LM[id]).filter(L => L && C.SEE[L.id] && inSeason(C.SEE[L.id], mon + 1)).map(L => ({L, ...onRoute(L, 15)})).filter(x => x.km != null);
  const dk = (st.dh || 4) * rt.km / Math.max(rt.hours, .1); // a day's driving in km at this route's van speed
  const stops = []; let pos = 0;
  while ((pos < rt.km - 20 || !stops.length) && stops.length < 30) {
    const mon = monthOn(st, stops.length), open = x => x && openIn(x.p, mon) !== -1;
    const last = rt.km - pos <= dk * 1.1, lo = last ? rt.km - 15 : pos + dk * .75, hi = last ? rt.km + 1 : pos + dk, target = last ? rt.km : pos + dk;
    // The nights off the road between lo and hi, best first. How far off is by road: 9 km across a fjord can be 84 on the road. Where the roads are not known, the line has to do.
    const beside = async (lo, hi, xs, late, most) => {
      const c = at(Math.max(0, (lo + hi) / 2)), line = pts.filter((p, i) => cum[i] * scale > lo - 15 && cum[i] * scale < hi + 15); if (rt.exact) await loadRoads(c);
      const way = rt.exact ? roadsFrom(c, line, most) : null, off = ({p, km}) => { const off = onRoad(line, p)?.off ?? hav(c, p), by = way?.(p) ?? off; return {p, km, off, by: by > off + 1 ? by : off}; };
      return xs.filter(x => x.km >= lo && x.km <= hi && canSleep(x.p, mon)).map(off).filter(x => !roundabout(x.off, x.by)).map(x => [x, x.by + nightCost(x.p, mon) + Math.abs(x.km - target) * late]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
    };
    let opts = await beside(lo, hi, sleepers, .08);
    // None there, or only one that may be closed for winter: up to 40 km off, and the day may end after 40% of its driving or 10% later; a km less driven weighs a quarter of a km off the road. Then the nearest within AWAY.
    if (!open(opts[0])) {
      const from = last ? lo : pos + dk * .4, to = last ? hi : pos + dk * 1.1, km = Math.min(rt.km, target), pt = at(km);
      await Promise.all(roadAreas(pts.filter((p, i) => cum[i] * scale >= from && cum[i] * scale <= to), .37).map(id => loadTile(...id.split('_').map(Number)))); refreshDetail();
      const more = await beside(from, to, near(sleeps, 40), .25, 50); if (!opts.length || open(more[0])) opts = more;
      if (!opts.length && !last) { await nightLoad(pt, mon); opts = await beside(lo, hi, nightsNear(pt, mon).map(p => ({p, km})), 0, AWAY); }
    }
    const end = opts[0]?.km ?? Math.min(rt.km, target), seg = x => x.km > pos && x.km <= end;
    const sight = sights.filter(seg).sort((a, b) => (b.p.q || 0) + (b.p.n ? 20 : 0) - a.off * 5 - ((a.p.q || 0) + (a.p.n ? 20 : 0) - b.off * 5))[0];
    const see = lms.filter(seg).sort((a, b) => sightTier(a.L) - sightTier(b.L) || a.off - b.off)[0];
    stops.push({from: pos, km: end, opts: opts.slice(0, 3), sight, see, pt: opts[0]?.p || at(end), hrs: rt.hours * (end - pos) / rt.km}); pos = end;
  }
  const days = stops.length, fr = await ferriesOn([st.from, ...(st.via || []), st.to]) || [];
  // Weather and sunset for every night, in one free call.
  const off = Math.max(0, Math.round((Date.parse(st.start || today()) - Date.parse(today())) / 864e5));
  let wx = null; if (off + 1 <= 16) wx = (await StillWx.daily(stops.map(x => x.pt), Math.min(16, off + days))).map(d => d && {daily: d});
  const lit = stops.map((x, i) => { const date = addDays(st.start || today(), i); return [[{h: x.hrs}], date, x.pt, i ? 0 : hoursLeft(date, st.from)]; });
  const rows = stops.map((x, i) => {
    const d = wx?.[i]?.daily, j = off + i, w = d && j < d.time.length ? {sun: d.sunshine_duration[j] / 3600, rain: d.precipitation_sum[j], tmin: d.temperature_2m_min[j], temp: d.temperature_2m_max[j], say: Math.round(d.temperature_2m_max[j]) + '°', gust: d.wind_gusts_10m_max[j]} : null;
    const p = x.opts[0]?.p, ov = p ? overnightOf(p) : '';
    const row = (o, j) => nightItem(o.p, `<span>${kmTxt(o.by)} off</span>`, {lead: j ? 'Alternative' : 'Best pick', mon: monthOn(st, i)}), last = i === days - 1;
    return dayFold(i, {when: last ? 'Arrive' : 'Night ' + (i + 1), date: lit[i][1], L: last ? null : x.see?.L, name: last ? placeName(st.to) : x.see ? `<span translate="no">${esc(shortName(x.see.L))}</span>` : ROAD, km: x.km - x.from, p, ask: p && openIn(p, monthOn(st, i)) === -1, end: NONIGHT, sky: w, lat: x.pt.lat}, `<p class="small muted" style="margin:0"><span>about ${x.hrs.toFixed(1)} h driving</span>${w ? ` · <span>${w.sun.toFixed(0)} h sun</span>, <span>${w.rain ? w.rain.toFixed(1) + ' mm rain' : 'dry'}</span>, <span>night ${Math.round(w.tmin)}°</span>` : ''}</p>
      <div data-when="${i}"></div>${lightRow(dayByLight(...lit[i]))}
      ${w?.gust >= 17 ? `<p class="small warn"><span>gusts ${Math.round(w.gust)} m/s</span></p>` : ''}
      ${x.see ? `<button class="shot" data-see="${x.see.L.id}">${C.PH[x.see.L.id] ? `<img src="data/photos/${x.see.L.id}.webp" alt="" decoding="async" loading="lazy">` : ''}<span class="cap"><small><b>On the way</b></small><b translate="no">${esc(shortName(x.see.L))}</b>${whyOf(x.see.L.id)}<small><span>${kmTxt(x.see.off)} off the road</span></small></span></button>` : ''}
      <div data-low="${i}"></div><div data-fill="${i}"></div>${x.opts.length ? `<ul class="list">${row(x.opts[0], 0)}</ul><div data-fill="${i}" data-after></div>${x.opts.length > 1 ? `<details class="fold more"><summary>Other nights here</summary><ul class="list">${x.opts.slice(1).map(o => row(o, 1)).join('')}</ul></details>` : ''}` : noNight(x.pt, last ? 40 : AWAY)}
      ${fr.filter(f => f[4] >= x.from && (f[4] < x.km || last)).map(ferryNote).join('')}
      ${x.sight && !x.see ? `<p class="small" style="margin:6px 0 0">On the way: <button class="linkbtn" data-k="${esc(x.sight.p.k)}">${nameHtml(x.sight.p)}</button>, <span>${kmTxt(x.sight.off)} off the road</span></p>` : ''}
      ${(sg => sg ? `<p class="small" style="margin:6px 0 0"><span>${SIGTXT[sg.sig]}</span>${sg.op ? ` (${esc(sg.op)})` : ''}</p>` : '')(x.opts[0] && sigOf(x.opts[0].p))}
      <div class="row" style="margin-top:10px"><a class="btn alt small" href="https://www.google.com/maps/dir/?api=1&destination=${(+x.pt.lat).toFixed(5)},${(+x.pt.lon).toFixed(5)}" target="_blank" rel="noopener" data-go="${i}">${ICON.nav} <span>Drive day ${i + 1}</span></a></div>`);
  });
  st.stops = stops.map(x => x.opts[0]?.p.k).filter(Boolean); sentTo(stops.flatMap(x => x.opts.map(o => o.p.k)));
  st.line = rt.exact ? {coords: rt.coords, at: [st.from, ...st.via || [], st.to, ...stops.flatMap(x => [x.opts[0]?.p, x.see?.L].filter(Boolean))]} : null;
  st.drive = rt.exact ? {coords: rt.coords, km: rt.km, cut: stops.map(x => [x.from, x.km]), see: stops.map(() => []), way: stops.map(x => x.see?.L), nights: stops.map(x => x.opts[0]?.p), lit} : null;
  st.plan = `${flyMap(st, routeMap(rt.coords, st.from, st.via || [], st.to), `<b>${fmt(rt.km)}</b> km<span> · </span><b>${rt.hours.toFixed(0)}</b> <span>h driving</span>`)}<div id="rlow"></div><div class="days">${rows.join('')}</div>`;
  if (unfolded.key !== st.id) unfolded = {key: st.id, days: new Set()};
  const charges = roadCharges(route5);
  // Mountain passes on the way that are usually closed in the month you start.
  const m = mon + 1, shut = Object.keys(C.WINTER).filter(id => closedIn(C.WINTER[id], m) && pts.some((q, i) => i % 5 === 0 && hav(q, C.LM[id]) < 8));
  if (shut.length) st.plan = `<p style="color:var(--bad);font-weight:600;margin:12px 0 0">This route may cross ${shut.map(id => esc(C.LM[id].name)).join(', ')}, usually closed in ${MON[m - 1]}. Check road status before you go; the road planner does not know about winter closures.</p>` + st.plan;
  st.plan += prep(`${st.drive ? RIDE : ''}${charges}<button class="btn alt wide" id="rahead">Next water, dump, LPG and fuel ahead</button><button class="btn alt wide" id="rre">Replan from where I am now</button><p class="small muted"><span>Fuel about</span> ${fmt(rt.km * S.settings.l100 / 100 * S.settings.fuel)} ${esc(S.settings.cur)} <span>at ${S.settings.l100} L/100 km.</span> <span>${rt.exact ? 'Road route by OSRM.' : 'Road routing was unavailable, so this is a straight-line estimate.'}</span>${kept ? ' <span id="rkept">Every place within 15 km of the road is saved on this phone, so the trip works without signal.</span>' : ''}</p>`);
  showPlan(st);
}
// ----- trip builder: N days from a start, round trip through the best sights (js/quests.js LM + SEE) -----
// Legs are real road times (OSRM table, which never plans a ferry) at van speed: car time x1.2. A day drives at most the chosen
// hours (10% more only to finish a leg, never past six) inside 9 active hours. Without road times no trip is planned: a straight
// line hops seas (Josef: from Stockholm you can't end up in Poland without a ferry); 1.3 x the line at 70 km/h is for tests only.
// Sights earn 10 (must-see) or 6 (gem) for a day there (more for longer stays), +60% for each kind you love, +30/15/5% for a
// gold/silver/bronze medal from travellers, scaled by the forecast when it is known.
// Greedy: must-sees first, then gems; each time the sight with the most value per added hour, where it fits best, until none fits or the trip has
// all the road it should have (PACE, DETOUR). The days left over are spent at the best places (restDays).
const KMH = 70, DAYH = 9;
let legs = null; const NOROAD = '<p class="muted">Planning days needs real road times, and they could not be loaded. Try again with signal.</p>';
function leg(a, b) {
  const i = legs?.ids.get(a), j = legs?.ids.get(b);
  if (i != null && j != null) { const h = legs.h[i][j]; return h == null ? null : {km: legs.km[i][j], h}; }
  if (legs) return null; // never guess beside real road times
  const km = hav(a, b) * 1.3; return {km, h: km / KMH};
}
// One free call for every road time between the start and the sights (cached for a month by stillspot.app).
async function fetchLegs(ps) { legs = null; legs = await roadTable(ps); }
// Works something out on other road times than those of the trip at hand.
const onLegs = (table, f) => { const was = legs; legs = table; try { return f(); } finally { legs = was; } };
async function roadTable(ps) {
  try {
    const ac = new AbortController(); setTimeout(() => ac.abort(), 12000);
    const pts = ps.map(p => (+p.lon).toFixed(3) + ',' + (+p.lat).toFixed(3)).join(';');
    const j = await (await fetch(API ? `${API}/table/${pts}` : `https://router.project-osrm.org/table/v1/driving/${pts}?annotations=duration,distance`, {signal: ac.signal})).json();
    if (j.code !== 'Ok' || !j.durations) return null;
    return {ids: new Map(ps.map((p, i) => [p, i])), h: j.durations.map(r => r.map(x => x == null ? null : x / 3600 * VAN)), km: j.distances.map(r => r.map(x => x == null ? null : x / 1000))};
  } catch (e) { return null; }
}
// Ferries on the chosen legs: OSRM's steps name each crossing and its time. Over 2 h is a long crossing, used only when the
// traveller turns long ferries on; shorter ones stay in the plan, each with a note to book it. Returns [[leg, name, h, at, km]]: at = share of the leg before it, km = road km from the start.
const LONGF = 2;
async function ferriesOn(ps) {
  try {
    const ac = new AbortController(); setTimeout(() => ac.abort(), 12000);
    const pts = ps.map(p => (+p.lon).toFixed(3) + ',' + (+p.lat).toFixed(3)).join(';');
    const j = await (await fetch(API ? `${API}/ferry/${pts}` : `https://router.project-osrm.org/route/v1/driving/${pts}?overview=false&steps=true`, {signal: ac.signal})).json();
    let all = 0; return (j.routes?.[0]?.legs || []).flatMap((l, i) => { const out = []; let km = 0; for (const x of l.steps) { if (x.mode === 'ferry') out.push([i, x.name || '', x.duration / 3600, km / Math.max(l.distance, 1), (all + km) / 1000]); km += x.distance; } all += l.distance; return out; });
  } catch (e) { return null; }
}
const ferryNote = f => `<p class="small" style="margin:6px 0 0"><span>Ferry:</span> ${f[1] ? `<b translate="no">${esc(f[1])}</b>, ` : ''}<span>${f[2] >= 1.5 ? `about ${f[2].toFixed(1)} h` : `about ${Math.max(5, Math.round(f[2] * 60 / 5) * 5)} min`}</span> · <span>${f[2] > LONGF ? 'Book ahead.' : f[2] > .75 ? 'Book ahead in summer.' : 'Usually turn up and go; in summer book ahead or come early.'}</span></p>`;
// A day's drives and stays in order, for the clock (js/light.js); a drive past no place is one drive.
const act = (d, h, L) => { const a = d.acts ||= []; if (a.length && a.at(-1).L === L) a.at(-1).h += h; else a.push({h, L}); };
// start: the first day's date. Then a sight outdoors is seen by daylight: a stay ends when it gets dark, and one that would have less than half of its
// time (or half of a short winter day) before sunset waits for the morning, with the night beside it.
function tripDays(from, tour, dh, end = from, start) {
  const cap = Math.min(6, dh * 1.1), days = [{km: 0, h: 0, dh: 0, see: [], to: null}], d = () => days.at(-1), next = at => days.push({km: 0, h: 0, dh: 0, see: [], to: null, from: at});
  let at = from, li = -1;
  for (const x of [...tour, {L: end, h: 0, home: 1}]) {
    const lg = leg(at, x.L); li++; if (!lg) return null;
    let rem = lg.h; const all = rem, kmh = lg.km / Math.max(lg.h, .01);
    // A leg one fresh day can drive starts fresh: the night is at the sight just seen, not in a lay-by halfway.
    if (at !== from && d().h && rem > Math.min(dh - d().dh, DAYH - d().h) && rem <= dh) { d().sleep = at; d().near = at; next(at); }
    while (rem > .02) {
      const room = Math.min(dh - d().dh, DAYH - d().h);
      if (room < .3) { const f = 1 - rem / all; if (!f && at !== from) d().near = at; d().sleep = {lat: at.lat + (x.L.lat - at.lat) * f, lon: at.lon + (x.L.lon - at.lon) * f}; next(d().sleep); continue; }
      const t = rem <= Math.min(cap - d().dh, DAYH - d().h) ? rem : Math.min(rem, room); (d().parts ||= []).push([li, 1 - rem / all, 1 - (rem - t) / all]); d().dh += t; d().h += t; d().km += t * kmh; rem -= t; d().to = x.L; act(d(), t);
    }
    at = x.L; if (x.home) break;
    let v = x.h;
    while (v > .1) {
      const room = DAYH - d().h, t = Math.min(v, room), lit = start && lightLeft(d().acts || [], x.L, addDays(start, days.length - 1));
      if (room < 1 || lit && d().acts && lit.sun < Math.min(t, lit.all) / 2) { d().sleep = x.L; d().near = x.L; next(x.L); continue; }
      d().h += t; v -= t; act(d(), lit ? Math.min(t, lit.out) : t, x.L); if (!d().see.includes(x.L)) d().see.push(x.L);
    }
    if (d().h >= DAYH - 1) { d().sleep = x.L; d().near = x.L; next(x.L); }
  }
  return days;
}
// The sights worth asking the road about: in season, not seen before (unless you would gladly go again), reachable without a ferry (kind x), the 49 nearest (all one road-time
// call takes), must-sees from twice as far as gems, so gems close by never crowd the great places out.
// One way, the sights within a detour of the line to where you are heading.
const NOSEE = [2, 8, '']; // a place nobody has judged yet is a gem of a day, never a must-see
const sightTier = L => (C.SEE[L.id] || NOSEE)[0];
const beenTo = id => !S.settings.again && been(id);
const inSeason = (s, mon) => !s[3] || (s[3] <= s[4] ? mon >= s[3] && mon <= s[4] : mon >= s[3] || mon <= s[4]);
const tripPool = (from, n, dh, mon, end = from, lf = false, no = [], most = 49, own = [], area) => { const B = Math.max(Math.min(dh * KMH * n * .75, 2400), hav(from, end) * 1.15), off = L => hav(from, L) + hav(L, end);
  const all = Object.values(C.LM).filter(L => { const s = C.SEE[L.id] || NOSEE; return !s[2].includes('x') && (lf || !s[2].includes('y')) && inSeason(s, mon) && !(C.WINTER[L.id] && closedIn(C.WINTER[L.id], mon)) && !beenTo(L.id) && !no?.includes(L.id) && (area || off(L) <= B); })
    .sort((a, b) => off(a) * sightTier(a) - off(b) * sightTier(b)); if (area) return aroundPool(from, own, all, most, area); return end === from && !own.length ? all.slice(0, most) : alongWay(from, own, end, all, B).slice(0, most); };
// Around an area: its must-sees, then its gems, and what lies on the way there when the trip starts outside it.
function aroundPool(from, own, all, most, area) {
  const inside = all.filter(L => inArea(area, L)).sort((a, b) => sightTier(a) - sightTier(b)); if (!inside.length || inArea(area, from)) return inside.slice(0, most);
  const avg = k => inside.reduce((a, L) => a + L[k], 0) / inside.length, mid = {lat: avg('lat'), lon: avg('lon')}, way = hav(from, mid);
  return [...inside.slice(0, most - 15), ...alongWay(from, own, mid, all.filter(L => !inArea(area, L) && hav(from, L) + hav(L, mid) <= way * 1.15), way * 1.15)].slice(0, most);
}
// A trip to somewhere has its places all along the way, not only where our map is richest: the way (through the traveller's own places) is cut
// into parts of 150 km, and each part gives its best one in turn, by how far round it leads.
function alongWay(from, own, end, all, most) {
  let way = [from, end]; const round = (a, L, b) => hav(a, L) + hav(L, b) - hav(a, b), best = (L, f) => way.slice(1).reduce((m, b, i) => { const d = f(way[i], b); return !m || d < m.d ? {d, i: i + 1} : m; }, null);
  for (const L of own) way.splice(best(L, (a, b) => round(a, L, b)).i, 0, L);
  const at = [0]; way.slice(1).forEach((b, i) => at.push(at[i] + hav(way[i], b))); const parts = new Map(), room = Math.max(150, (most - at.at(-1)) * .75);
  for (const L of all) { const {d, i} = best(L, (a, b) => round(a, L, b)), a = way[i - 1], b = way[i]; if (d > room) continue;
    const k = Math.floor((at[i - 1] + (at[i] - at[i - 1]) * hav(a, L) / Math.max(1, hav(a, L) + hav(L, b))) / 150); (parts.get(k) || parts.set(k, []).get(k)).push([L, (d + 20) * sightTier(L)]); }
  const lists = [...parts.values()].map(l => l.sort((a, b) => a[1] - b[1]).map(x => x[0])), out = [];
  for (let j = 0; lists.some(l => l[j]); j++) out.push(...lists.map(l => l[j]).filter(Boolean)); return out;
}
// A day is not a good one because it is full of road: of the most a day may drive, a trip uses this share on average. A must-see (worth 10 a day) is worth a detour of four hours, a gem of half a day one and a half.
const PACE = .6, DETOUR = 2.5;
// A place as a stop: hours there (the traveller's own choice first) and what it is worth.
const sightOf = (st, id) => C.LM[id] || st.own?.[id], hoursAt = (st, id) => st.hrs?.[id] ?? (C.SEE[id] || NOSEE)[1] * (st.slow ? 2 : 1) + (st.rest?.[id] || 0);
const asStop = (L, st = {}, wet, likes = S.settings.likes || []) => { const see = C.SEE[L.id] || NOSEE; return {L, see, h: hoursAt(st, L.id), val: (see[0] === 1 ? 10 : 6) * (see[1] / 8) ** .7 * (1 + .6 * [...see[2]].filter(k => likes.includes(k)).length) * (wet?.[L.id] ?? 1) * ({Gold: 1.3, Silver: 1.15, Bronze: 1.05}[medalOf(L.id)?.name] || 1)}; };
// Hours a tour takes, driving counted twice; null when there is no road, or more than n days are needed.
const tourCost = (from, t, dh, end, n = 1e9, start) => { const ds = tripDays(from, t, dh, end, start); return !ds || ds.length > n ? null : ds.length * DAYH * 2 - ds.at(-1).h + ds.reduce((a, d) => a + d.dh, 0); };
function insertBest(from, tour, x, dh, end, start) {
  let best = null; for (let i = 0; i <= tour.length; i++) { const t = [...tour.slice(0, i), x, ...tour.slice(i)], c = tourCost(from, t, dh, end, 1e9, start); if (c != null && (!best || c < best[0])) best = [c, t]; }
  return best?.[1] || null;
}
// st: the trip's own hours and first day, and keep = places that stay in; fixed keeps their order too (new ones only go in between).
function buildTour(from, n, dh, likes, mon, wet, end = from, lf = false, {st = {}, keep = [], fixed = false, tiers = 9, rest = true} = {}) {
  const area = st.area, cand = tripPool(from, n, dh, mon, end, lf, st.no, 49, keep, area).filter(L => { const g = leg(from, L), b = leg(L, end); return g && b && g.h + b.h <= n * dh; }).map(L => asStop(L, st, wet, likes));
  const cost = t => tourCost(from, t, dh, end, n, st.start), far = !area && (end !== from || keep.length), near = (x, t) => far ? 1 + .3 * t.filter(y => hav(x.L, y.L) < 80).length : 1; // on the way somewhere, a second place next to another counts for less
  // Must-sees first, then gems fill the time left (Josef: the trip centres on the top places, smaller gems around them). Around an area its own come before any on the way.
  const outside = L => area && !inArea(area, L), rank = x => x.see[0] + (outside(x.L) ? 2 : 0);
  let mine = []; for (const L of keep) { const x = asStop(L, st); mine = !fixed && insertBest(from, mine, x, dh, end, st.start) || [...mine, x]; }
  const cMine = cost(mine); if (cMine == null) return mine;
  // The hours of driving the trip may hold: what it takes to get there and back, and of the days left the share PACE of the most a day may drive.
  const hrs = (a, b) => leg(a, b)?.h ?? 1e9, drive = t => [...t.map(x => x.L), end].reduce((a, L, i) => a + hrs(i ? t[i - 1].L : from, L), 0), least = f => Math.min(...cand.filter(x => inArea(area, x.L)).map(x => f(x.L)));
  const base = Math.max(drive(mine), area && cand.length ? least(L => hrs(from, L)) + least(L => hrs(L, end)) : 0), most = base + PACE * (st.slow ? .7 : n < 5 ? .83 : 1) * dh * Math.max(0, n - base / dh);
  const fill = ranks => {
    let tour = mine, c0 = cMine; const shorter = t => { if (drive(t) > drive(tour) - .05) return false; const c = cost(t); if (c == null) return false; tour = t; c0 = c; return true; };
    for (const now of ranks) for (;;) {
      let best = null; const d0 = drive(tour);
      for (const x of cand) if (now.includes(rank(x)) && !tour.some(y => y.L === x.L)) for (let i = 0; i <= tour.length; i++) {
        const a = tour[i - 1]?.L || from, b = tour[i]?.L || end, more = hrs(a, x.L) + hrs(x.L, b) - (a === b ? 0 : hrs(a, b)); if (d0 + more > most || !st.roam && (far || outside(x.L)) && more > x.val / DETOUR) continue;
        const t = [...tour.slice(0, i), x, ...tour.slice(i)], c = cost(t); if (c != null) { const r = x.val / (c - c0 + 1) / near(x, tour); if (!best || r > best[0]) best = [r, t, c]; } }
      if (!best) break; [, tour, c0] = best;
      // Reverse any stretch, or move any place, that shortens the trip
      for (let more = !fixed; more;) { more = false; for (let i = 0; i < tour.length; i++) for (let j = 0; j < tour.length; j++) if (i !== j) { const rest = tour.filter((x, k) => k !== i); if (i < j && shorter([...tour.slice(0, i), ...tour.slice(i, j + 1).reverse(), ...tour.slice(j + 1)]) || shorter([...rest.slice(0, j), tour[i], ...rest.slice(j)])) more = true; } }
    }
    return tour;
  };
  // On a short round trip a few gems close by can beat one must-see far away, so both are tried: what the places are worth, less the road to them.
  const ways = [[[1], [2], [3], [4]].slice(0, tiers), ...!far && !area && n < 9 && tiers > 1 ? [[[1, 2]]] : []].map(fill), worth = t => t.reduce((a, x) => a + x.val, 0) - drive(t) * .8;
  const tour = ways.length > 1 && worth(ways[1]) > worth(ways[0]) ? ways[1] : ways[0];
  return rest ? restDays(from, tour, dh, end, n, st) : tour;
}
// Days to spare are for staying, not for more road: a day more at the best places, those with the least time for what they are worth first, until the trip fills its days.
// What the traveller chose for a place stays. rest: place -> hours more than it asks for.
function restDays(from, tour, dh, end, n, st) {
  const fits = t => tripDays(from, t, dh, end, st.start)?.length <= n, short = t => tripDays(from, t, dh, end, st.start)?.length < n;
  for (const top of [1, 3]) for (const full = new Set();;) { // first no more than doubles a stay; longer only where days would stay empty
    const x = tour.filter(x => !full.has(x.L) && !st.hrs?.[x.L.id] && (x.more || 0) + 8 <= Math.max(8, x.h - (x.more || 0)) * top).sort((a, b) => b.val / (b.h + 4) - a.val / (a.h + 4))[0]; if (!x || top > 1 && !short(tour)) break;
    const t = tour.map(y => y === x ? {...x, h: x.h + 8, more: (x.more || 0) + 8} : y); if (fits(t)) tour = t; else full.add(x.L);
  }
  return tour;
}
const restOf = tour => { const r = tour.filter(x => x.more).map(x => [x.L.id, x.more]); return r.length ? Object.fromEntries(r) : undefined; };
// Nights within 15 km of a point, best first: likely or confirmed overnight, open, fits the van; free (with toilets), cross-checked and great views count.
// How near is by road (js/roads.js): a place across a fjord is not near. Only when none of them is both, those within 40 km, and then within AWAY: a night an hour away is an answer, none is not.
const AWAY = 100, noNight = (at, km) => `<p class="small muted" style="margin:6px 0 0"><span>No sleep spot within ${km} km on our map yet.</span>${['Norway', 'Sweden', 'Finland'].includes(countryAt(at.lat, at.lon)) ? ' <span>Lay-bys are fine in Norway, Sweden and Finland unless signed.</span>' : ''}</p>`;
// pt.line: the road that passes a night on the way, where a place further along it is no detour and one beside it is.
const roadBy = new WeakMap(), roadFrom = pt => { if (!roadBy.has(pt)) { const by = roadsFrom(pt); if (!by) return null; roadBy.set(pt, by); } return roadBy.get(pt); };
async function nightLoad(pt, mon, no) {
  const get = km => Promise.all(areasIn(pt, km).map(id => loadTile(...id.split('_').map(Number))));
  await Promise.all([get(40), loadRoads(pt)]); if (!nightsIn(pt, mon, 40).some(x => x.ok && x.p.k !== no)) await get(AWAY); refreshDetail();
}
const offRoad = (pt, p) => (pt.line ? onRoad(pt.line, p)?.off : null) ?? hav(pt, p);
// The month (0-11) of day i of a trip: one that starts in October may end in November, when campsites have closed.
const monthOn = (st, i) => new Date(addDays(st.start || today(), i)).getMonth();
const canSleep = (p, mon) => !NOGO.has(overnightOf(p)) && !closedNow(p, mon) && !noFit(p), sureNight = p => overnightOf(p) !== 'unknown' && !p.g?._dir && !knocks(p).length;
// What speaks against a night, in km of driving. Every trip weighs its nights with this.
const nightCost = (p, mon) => nightK(p) + (sureNight(p) ? 0 : cold(mon) ? 30 : 15) + (openIn(p, mon) === -1 ? ASK_KM : waits(p, mon) ? 15 : 0) - (feeInfo(p)[0] === 'free' ? (hasWc(p.g || {}, mon) ? 8 : 5) : 0) - crossOf(p).length * 4 - (viewS(p) >= GEM ? 6 : 0) - freshOf(p)[2] / 6 - (S.favs.includes(p.k) || p.mine ? 10 : 0);
// The places within km of pt that take a van. ok: we know so, it is not one that may be closed for winter, and no long way round leads there.
function nightsIn(pt, mon, km) {
  const road = roadFrom(pt);
  return [...POI.values(), ...userPois()].filter(p => C.TYPES[p.t]?.group === 'sleep' && Math.abs(p.lat - pt.lat) * 111 < km && hav(pt, p) <= km && canSleep(p, mon)).map(p => { const d = hav(pt, p), by = road?.(p) ?? d, far = roundabout(d, by); return {p, d, by, far, ok: !far && sureNight(p) && openIn(p, mon) !== -1}; });
}
function nightsNear(pt, mon, no) { // no: a place that has had all its nights
  let all; for (const km of [15, 40, AWAY]) if ((all = nightsIn(pt, mon, km).filter(x => x.p.k !== no)).some(x => x.ok && !(km === 15 && waits(x.p, mon)))) break;
  const way = x => { const w = Math.max(x.d, Math.min(x.by, 300) / 1.4); return pt.line ? Math.max(offRoad(pt, x.p), w * .4) : w; };
  return all.map(x => [x.p, way(x) + (x.far ? 10 : 0) + nightCost(x.p, mon)]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
}
// A night in a trip, its distance from the place of the day, or in words how far off the road it is on the way. A long way round is said in yellow.
const nightRow = (pt, p, o) => { const by = roadFrom(pt)?.(p), say = by == null ? '' : byRoad(hav(pt, p), by);
  return nightItem(p, pt.line ? '' : kmTxt(hav(pt, p)), {...o, notes: say ? `<span class="heed">${say}</span>` : pt.line ? `<span>${kmTxt(offRoad(pt, p))} off the road</span>` : ''}); };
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
// The trip's road as points about 120 m apart, and where on it a share f of leg l lies. The road passes some places twice, so the leg's length decides which pass it is.
function roadPts(coords) {
  const pts = []; let km = 0;
  coords.forEach(([lon, lat], i) => { if (i) km += hav({lat: coords[i - 1][1], lon: coords[i - 1][0]}, {lat, lon}); if (!i || i === coords.length - 1 || km - pts.at(-1).km > .12) pts.push({lat, lon, km}); });
  return pts;
}
function legsOn(pts, stops, legs) {
  const km = pts.at(-1).km, all = legs.reduce((a, x) => a + x, 0) || 1, at = [0]; let sum = 0;
  legs.forEach((l, i) => { sum += l; const L = stops[i + 1], want = sum / all * km; let best = null; for (const p of pts) { if (p.km < at[i]) continue; const c = hav(p, L) + Math.abs(p.km - want) * .05; if (!best || c < best.c) best = {c, km: p.km}; } at.push(i === legs.length - 1 ? km : best.km); });
  return (l, f) => at[l] + (at[l + 1] - at[l]) * f;
}
// A night on the way is where the day's driving ends on the road, never on a line between two places: that line crosses the sea, fjords and mountains.
// On a ferry, back to the last place with a road.
async function wayNight(pts, km, mon) {
  const at = k => pts.find(p => p.km >= k) || pts.at(-1); let first = null;
  for (const back of [0, 5, 10, 20, 30, 45, 60]) {
    const c = at(Math.max(0, km - back)), pt = {lat: c.lat, lon: c.lon, line: pts.filter(p => Math.abs(p.km - c.km) < 45).filter((p, i, a) => i % 9 === 0 || i === a.length - 1).map(p => ({lat: +p.lat.toFixed(4), lon: +p.lon.toFixed(4)}))}; first ||= pt;
    await nightLoad(pt, mon); if (!roadIds(pt)?.length || roadFrom(pt)) return pt;
  }
  return first;
}
const nightKey = pt => pt.id || pt.lat.toFixed(1) + ',' + pt.lon.toFixed(1);
// Nights in a row a place allows: its own limit on the map, else one at a rest area (every country's rule in REST is for a short stop, Sweden's says 24 hours).
function maxNights(p) {
  const [, n, u] = /^(\d+) *([hdnw])/.exec(p.g?.maxstay || '') || [];
  return u ? Math.max(1, Math.floor(u === 'h' ? n / 24 : u === 'w' ? n * 7 : +n)) : p.t === 'rest' ? 1 : Infinity;
}
// The place of every night of a trip, in order: {p, n: its nights there so far, no: the place that has had all its nights, left: the same when the van moves for that reason alone, key}.
// A night the traveller picked holds for its stretch of the trip (key), whatever else changes, but never past a place's limit.
async function tripNights(st, pts) {
  await Promise.all(pts.map((pt, i) => nightLoad(pt, monthOn(st, i)))); const out = [];
  for (const [i, pt] of pts.entries()) {
    const mon = monthOn(st, i), was = out[i - 1], at = nightKey(pt), same = was?.at === at, full = was?.p && was.n >= maxNights(was.p) ? was.p : null, no = full?.k, part = same ? was.part + (full ? 1 : 0) : 0, key = at + (part ? '+' + part : ''), mine = st.nights?.[key];
    if (full) await nightLoad(pt, mon, no);
    const p = mine && mine !== no && getPoi(mine) || (same && !full && was.p && mon === was.mon ? was.p : nightsNear(pt, mon, no)[0]) || null;
    out.push({p, n: p && p.k === was?.p?.k ? was.n + 1 : 1, no, left: same && full, at, part, key, mon});
  }
  return out;
}
// The best tour for the days, on roads and short ferries. Long crossings stay out unless turned on: a leg that needs one is
// struck off and the tour built again. tour is undefined when even the way there needs one.
async function pickTour(from, end, n, dh, likes, mon, wet, lf, own = {}) {
  let tour, fr = []; const struck = [], mine = new Set(own.keep); // a crossing to a place the traveller chose stays
  for (let k = 0; k < 4; k++) {
    tour = buildTour(from, n, dh, likes, mon, wet, end, lf, own); const ps = [from, ...tour.map(x => x.L), end];
    fr = await ferriesOn(ps) || []; const long = lf ? [] : fr.filter(f => { const [a, b] = [ps[f[0]], ps[f[0] + 1]], ok = p => p === from || p === end || mine.has(p); return f[2] > LONGF && !((mine.has(a) || mine.has(b)) && ok(a) && ok(b)); }); if (!long.length) break;
    for (const [i] of long) { const a = legs.ids.get(ps[i]), b = legs.ids.get(ps[i + 1]); if (a == null || b == null) return {fr}; struck.push([a, b, legs.h[a][b], legs.h[b][a]]); legs.h[a][b] = legs.h[b][a] = null; }
  }
  for (const [a, b, h, back] of struck.reverse()) { legs.h[a][b] = h; legs.h[b][a] = back; } // other plans may still ask about these legs
  return {tour, fr, cut: struck.length > 0};
}
// The road times between a trip's own places stay with the trip, so it opens, and takes most changes, without signal.
const roadAt = st => JSON.stringify([st.from, st.oneway && st.to].map(p => p && [p.lat, p.lon]));
// Kept as one string, so an account merge of two phones takes one side whole and never mixes the tables.
const roads = new Map(), roadOf = st => { if (!st.road) return null; if (!roads.has(st.road)) roads.set(st.road, JSON.parse(st.road)); const r = roads.get(st.road); return r.at === roadAt(st) ? r : null; };
const tripEnds = st => [st.from, st.oneway && st.to ? roadOf(st)?.end || st.to : st.from];
function useRoad(st, from, keep, end) {
  const all = [from, ...keep, end]; if (legs && all.every(p => legs.ids.has(p))) return true;
  const r = roadOf(st), at = r && keep.map(L => r.ids.indexOf(L.id)); if (!r || at.includes(-1)) return false;
  legs = {ids: new Map([[end, end === from ? 0 : r.h.length - 1], [from, 0], ...keep.map((L, i) => [L, at[i] + 1])]), h: r.h, km: r.km}; return true;
}
// The most a trip can keep within its days: places the traveller chose first, then what is worth most. Up to 12 places every
// combination is tried; a longer trip first drops its least places.
function fitDays(st, tour, fits) {
  const worth = x => x.val + (st.must?.includes(x.L.id) ? 99 : 0);
  while (tour.length > 12 && !fits(tour)) { const low = Math.min(...tour.map(worth)), i = tour.findIndex(x => worth(x) === low); tour = tour.filter((x, j) => j !== i); }
  if (fits(tour)) return tour; let best = [-1, tour.slice(0, 1)];
  for (let m = 1; m < 1 << tour.length; m++) { const t = tour.filter((x, i) => m >> i & 1), v = t.reduce((a, x) => a + worth(x), 0); if (v > best[0] && fits(t)) best = [v, t]; }
  return best[1];
}
// how: '' draws the trip with the places it has, 'new' picks them, 'fill' adds what fits, 'rest' does both in the best order from here, 'fit' drops what does not, 'add' puts the
// last one where it costs the least driving. True when the plan is on screen.
async function planDays(st, how = st.pick ? '' : 'new') {
  const made = how === 'new' || !st.road;
  if (!$('rout')?.classList.contains('busy')) working('Choosing places and nights…'); await Promise.all([countriesReady.catch(() => {}), C.photos, C.why]);
  const from = st.from, n = st.n || 7, likes = S.settings.likes || [], start = st.start || today(), mon = new Date(start).getMonth() + 1, sun = st.sun, picks = !sun && /^(new|fill|rest)$/.test(how);
  // Forecast for the nearest sights when the trip starts within two weeks: sunnier sights weigh more (one free call).
  const off = Math.round((Date.parse(start) - Date.parse(today())) / 864e5), ahead = off + n > 0 && off + n <= 16; let wet = null;
  if (!sun && how && st.cast) { delete st.hrs; delete st.cast; delete st.at; } // the sun no longer sets how long to stay
  const dh = st.dh ||= 4, one = !!(st.oneway && st.to); const fail = html => { if ($('rout') && route === st) $('rout').innerHTML = html; return false; };
  if (sun && !await sunCast() && how) return fail('<p class="muted">The sun forecast could not be loaded. Try again with signal.</p>');
  if (sun && how && daysTo(cast.run, start) >= cast.days) return fail(`<p class="muted"><span>The forecast does not reach that far yet. Plan this trip from</span> ${sunDate(addDays(start, 1 - cast.days))}.</p>`);
  const keep = [...new Set(how === 'new' ? st.must : st.pick)].map(id => sightOf(st, id)).filter(Boolean), pool = (no = st.no) => picks ? [...new Set([...keep, ...tripPool(from, n, dh, mon, end, st.lf, no, 49, keep, st.area)])].slice(0, 49) : keep;
  let end = how === 'new' ? one ? st.to : from : tripEnds(st)[1], short = end.short || false;
  const free = sun && how && !one; // js/sun.js asks for the roads it needs
  if (!free && (picks || !useRoad(st, from, keep, end))) await fetchLegs([from, ...pool(), ...one ? [end] : []]);
  if (!free && !legs) return fail(NOROAD);
  if (one && !short) {
    // Heading somewhere further than the days allow: plan towards it, ending as far as the days reach on land.
    const g = leg(from, end); if (!g) return fail('<p class="muted">We found no way there by road or car ferry. Pick another place.</p>');
    if (g.h > n * dh * .85 && !st.area) {
      // The end is the point on the real road that the days reach (never a point on a line across the sea).
      const r0 = await fetchRoute(from, end); if (!r0.exact) return fail(NOROAD);
      const want = r0.km * n * dh * .7 / g.h; let km = 0, c = r0.coords[0]; for (let i = 1; i < r0.coords.length && km < want; i++) { km += hav({lat: c[1], lon: c[0]}, {lat: r0.coords[i][1], lon: r0.coords[i][0]}); c = r0.coords[i]; }
      end = {lat: c[1], lon: c[0], name: countryAt(c[1], c[0]) || '', short: true}; short = true; await fetchLegs([from, ...pool(), end]); if (!legs) return fail(NOROAD);
    }
  }
  if (picks && ahead && off >= 0) { const ps = pool(), w = ps.length ? await StillWx.daily(ps, off + n) : []; if (w.some(Boolean)) wet = {}; wet && ps.forEach((L, i) => { const d = w[i]; if (!d) return; const sun = d.sunshine_duration.slice(off).reduce((a, x) => a + x / 3600, 0) / n, rain = d.precipitation_sum.slice(off).reduce((a, x) => a + x, 0) / n; wet[L.id] = .8 + .25 * Math.min(1, sun / 8) - (rain > 4 ? .1 : 0); }); }
  let tour, fr = null, boat = false;
  if (how === 'new') { st.alt = 'top'; delete st.slow; }
  if (how && how !== 'add' || sun) delete st.rest; // days to spare are shared out again
  if (how) delete st.alts;
  tour = keep.map(L => asStop(L, st));
  const pickAs = (s, fixed) => pickTour(from, end, n, dh, likes, mon, wet, st.lf, {st: {...s, start}, keep, fixed});
  if (picks) ({tour, fr, cut: boat} = await pickAs(st, how === 'fill'));
  if (picks && tour) st.rest = restOf(tour);
  if (picks && tour?.length && off >= 0 && !st.past) await otherTrips(st, tour, pickAs, no => fetchLegs([from, ...pool(no), ...one ? [end] : []]));
  if (sun && how) { const t = await sunTour({...st, n, start}, from, end, mon, how); if (!legs) return fail(NOROAD); if (!t.tour) return fail(`<p class="muted">No sight we know of fits ${n} days from here yet. We are adding places from Sweden outwards; try more days or longer drives.</p>`); ({tour, fr} = t); st.hrs = t.hrs; st.cast = cast.run; }
  if (picks && how === 'new' && st.area && !tour?.some(x => C.LM[x.L.id] && inArea(st.area, x.L))) { if (boat) tour = null; else return fail('<p class="muted">These days do not reach the area. Give the trip more days.</p>'); }
  if (!tour) return fail('<p class="muted">Getting there needs a long ferry (over 2 hours). Turn on long ferries to plan it, or pick a place on this side of the sea.</p>');
  if (how === 'add' && !sun) tour = insertBest(from, tour.slice(0, -1), tour.at(-1), dh, end, start) || tour;
  if ((how === 'fit' || how === 'rest') && !sun) { tour = restDays(from, fitDays(st, tour, t => tripDays(from, t, dh, end, start)?.length <= n), dh, end, n, {...st, start}); st.rest = restOf(tour); }
  if (!picks && how !== 'fit' && !sun) { // a change that needs the room takes it from the days to spare, never from the trip
    const long = () => tripDays(from, tour, dh, end, start)?.length > n, spare = Object.keys(st.rest || {}).filter(id => !st.hrs?.[id]);
    while (spare.length && long()) { const {[spare.pop()]: _, ...left} = st.rest; st.rest = left; tour = tour.map(x => asStop(x.L, st)); }
  }
  const days = tripDays(from, tour, dh, end, sun ? null : start) || []; // on a sun trip js/sun.js has set the days
  if (!tour.length && !one) return fail(`<p class="muted">No sight we know of fits ${n} days from here yet. We are adding places from Sweden outwards; try more days or longer drives.</p>`);
  if (!days.length) return fail(`<p class="muted">We found no way there by road or car ferry. Pick another place.</p>`);
  const stops = [from, ...tour.map(x => x.L), end], seq = tour.map(x => x.L.id).join(), old = roadOf(st)?.seq === seq ? roadOf(st).fr : null;
  fr ||= old || await ferriesOn(stops); const ix = (one ? stops : stops.slice(0, -1)).map(p => legs.ids.get(p)), cut = (m, k) => ix.map(a => ix.map(b => m[a][b] == null ? null : +m[a][b].toFixed(k)));
  st.pick = tour.map(x => x.L.id); const was = roadOf(st), kept = {at: roadAt(st), ids: st.pick, seq, dh, h: cut(legs.h, 2), km: cut(legs.km, 0), fr, ...(one ? {end} : {})}; fr ||= []; st.len = days.length; st.liked = [...likes];
  const rt = await tripRoad(st, ...stops); const legKm = stops.slice(1).map((_, i) => kept.km[i][(i + 1) % kept.km.length]);
  // Kept with the trip, so without signal the nights stay where they were.
  const onWay = days.slice(0, -1).map((d, i) => d.sleep && !d.near && d.parts ? i : -1).filter(i => i >= 0), same = !rt.exact && was?.seq === seq && was.dh === dh && Object.keys(was.on || {}).join() === onWay.join() ? was.on : null, on = {};
  if (rt.exact && onWay.length) { const pts = roadPts(rt.coords), km = legsOn(pts, stops, legKm); for (const i of onWay) { const [l, , f] = days[i].parts.at(-1); on[i] = days[i].sleep = await wayNight(pts, km(l, f), monthOn(st, i)); } } else onWay.forEach(i => { if (same?.[i]) days[i].sleep = on[i] = same[i]; });
  kept.on = on; st.road = JSON.stringify(kept); roads.set(st.road, kept); saveTrip(st);
  if (mapReady) { map.getSource('plan').setData({type: 'FeatureCollection', features: [{type: 'Feature', properties: {}, geometry: {type: 'LineString', coordinates: rt.coords}}]}); const b = rt.coords.reduce((bb, c) => bb.extend(c), new maplibregl.LngLatBounds(rt.coords[0], rt.coords[0])); map.fitBounds(b, {padding: 60, duration: 600}); }
  const nights = days.slice(0, -1).map(d => d.near || d.sleep || d.to || from), gone = Math.min(Math.max(0, -off), days.length), live = off < 0 && gone < days.length; // gone: days of this trip already behind
  st.nightOf = await tripNights(st, nights);
  const spots = st.nightOf.map(x => x.p), ps = tour.map(x => x.L), fc = ahead && !sun ? await StillWx.daily([...days.map((d, i) => nights[i] || d.to || from), ...ps], Math.min(16, off + days.length)) : null;
  const shown = new Set(), met = new Set(), sky = new Map(ps.map((L, i) => [L, fc?.[days.length + i]])); st.dayOf = {}; st.lastOf = {};
  const where = days.map(d => d.near || d.see.at(-1) || d.to || end); if (sun) st.at = days.map(d => d.see.at(-1)?.id || null);
  const lit = days.map((d, i) => [d.acts || [], addDays(start, i), nights[i] || end, i ? 0 : hoursLeft(start, from)]);
  const rows = days.map((d, i) => {
    const w = fc?.[i], j = off + i, c = sun ? cast?.at(where[i], addDays(start, i)) : null, skyTxt = sun ? castTxt(c, addDays(start, i)) : w && w.sunshine_duration[j] != null ? `<span>${Math.round(w.sunshine_duration[j] / 3600)} h sun</span>, <span>${w.precipitation_sum[j] ? w.precipitation_sum[j].toFixed(1) + ' mm rain' : 'dry'}</span>` : '';
    const night = spots[i], last = i === days.length - 1, boats = fr.filter(f => !shown.has(f) && (d.parts || []).some(([l, a, b]) => l === f[0] && f[3] >= a - 1e-6 && f[3] <= b + 1e-6)); boats.forEach(f => shown.add(f));
    // A place shows its photo the day it is first reached; a later day there only names it.
    const left = st.nightOf[i]?.left, fresh = d.see.filter(L => !met.has(L)), again = d.see.filter(L => met.has(L)); d.see.forEach(L => { st.lastOf[L.id] = i; }); fresh.forEach(L => { met.add(L); st.dayOf[L.id] = i; });
    const light = lightRow(dayByLight(...lit[i]));
    const seen = fresh.length ? fresh : again, there = short ? st.to.home ? ROAD : `<span>towards</span> ${placeName(st.to)}` : one && !st.to.home ? placeName(st.to) : HOME;
    const sky = c ? {...c, far: c.i >= HINT, say: Math.round(c.sun) + ' h'} : w?.sunshine_duration[j] != null ? {sun: w.sunshine_duration[j] / 3600, rain: w.precipitation_sum[j] || 0, temp: w.temperature_2m_max[j], say: Math.round(w.temperature_2m_max[j]) + '°'} : null;
    const about = last && !fresh.length ? [] : seen, stay = !sun && night && night === spots[i - 1] && !fresh.length && !last, spot = about[0] || where[i], land = !seen.length && !last ? '' : countryAt(spot.lat, spot.lon); // the last day, with nothing new to see, is the way home
    return {i, land: land || '', key: sun || last ? '' : fresh.length > 1 ? fresh.at(-1).id : seen[0]?.id || 'road', h: {date: addDays(start, i), L: about[0], num: about[0] && st.pick.indexOf(about[0].id) + 1, name: about.length ? `<span translate="no">${about.map(L => esc(shortName(L))).join(', ')}</span>` : last ? there : ROAD, km: d.km, p: last ? null : night, ask: !last && night && openIn(night, monthOn(st, i)) === -1, end: !last ? NONIGHT : about.length ? there : '', sky, lat: where[i].lat}, body: `<p class="small muted" style="margin:0">${d.km >= 5 ? `<span>about ${d.dh.toFixed(1)} h driving</span>` : ''}${d.km >= 5 && skyTxt ? ' · ' : ''}${skyTxt}</p><div data-when="${i}"></div>${light}${boats.map(ferryNote).join('')}
      ${again.length && !light ? `<p class="small" style="margin:6px 0 0"><span>More time at</span> ${again.map(L => `<b translate="no">${esc(shortName(L))}</b>`).join(', ')}</p>` : ''}
      ${fresh.map(L => stopCard(st, L, mon)).join('')}
      <div data-low="${i}"></div><div data-fill="${i}"></div>${last ? one && !st.to.home ? `<p class="small muted" style="margin:6px 0 0">${short ? `<span>As far as ${n} days take you towards</span> <b translate="no">${esc(st.to.name)}</b>` : `<span>Arrive in</span> <b translate="no">${esc(st.to.name)}</b>`}</p>` : `<p class="small muted" style="margin:6px 0 0">${short ? 'These days do not reach home. Give the trip more days.' : 'Back where you started.'}</p>` : night ? `${left ? `<p class="small" style="margin:6px 0 0"><span>${maxNights(left) > 1 ? `New place tonight: at most ${maxNights(left)} nights in a row at` : 'New place tonight: at most one night in a row at'}</span> ${nameHtml(left)}.</p>` : ''}${stay ? '' : `<ul class="list">${nightRow(nights[i], night, {mon: monthOn(st, i)})}</ul>`}<div data-fill="${i}" data-after></div>` : noNight(nights[i], AWAY)}
      <div class="row" style="margin-top:10px">${dayLink(d, i, st.past || 0, last ? end : night || nights[i], left)}${night && !stay ? `<button class="btn alt small" data-night="${i}">Other nights here</button>` : ''}</div>`};
  });
  st.stops = spots.filter(Boolean).map(p => p.k); sentTo(st.stops); st.nightAt = nights; st.line = rt.exact ? {coords: rt.coords, at: [...stops, ...nights, ...spots.filter(Boolean)]} : null; st.gone = gone; st.drawn = today();
  st.drive = rt.exact ? {coords: rt.coords, stops, legs: legKm, plan: days, see: days.map(d => d.see), nights: spots, lit} : null;
  st.sunny = fc ? sunnier(st, tour, days, sky, off, end) : null;
  const key = st.id + today(); if (unfolded.key !== key || how === 'new') unfolded = {key, days: new Set(live || !made && !off ? [String(gone)] : [])};
  const list = rows => dayList(rows, st.past || 0, sun), note = `<p class="small muted" style="margin:14px 0 0"><span>${sun ? 'Chosen for the sun. Forecast:' : likes.length ? 'Chosen for what you love and the season.' : 'Chosen for the season.'}</span>${sun ? ' ECMWF.' : ''}${wet ? ' <span>Sunnier places weigh more in the forecast.</span>' : ''} <span>Driving times are road times for a van.</span> <span>The road is checked for a van of</span> <span>${vanSize()}</span>.${fr.length ? ` <span>${fr.length === 1 ? 'One ferry on the way, shown on its day.' : fr.length + ' ferries on the way, each shown on its day.'}</span>` : st.lf ? '' : ' <span>No crossing over 2 hours.</span>'} <span>Fuel about</span> ${fmt(rt.km * S.settings.l100 / 100 * S.settings.fuel)} ${esc(S.settings.cur)} <span>at ${S.settings.l100} L/100 km.</span></p>`;
  // On the road the trip opens on today; the days behind fold away.
  st.plan = `${live ? '' : altBar(st)}${live ? `<div class="days">${list(rows.slice(gone, gone + 1))}</div>${st.drive ? RIDE : ''}<button class="btn alt wide" id="tRest">Plan the rest from here</button>` : ''}${flyMap(st, routeMap(rt.coords, from, tour.map(x => x.L), end), `<b>${tour.length}</b> <span>${tour.length === 1 ? 'place' : 'places'}</span> · <b>${fmt(rt.km)}</b> km`)}${sun ? `${sunSum({...st, start}, where)}<div id="rsun"></div>` : ''}<div id="rlow"></div>
    ${st.sunny ? `<div class="card" style="margin-top:14px;padding:14px"><b><span>Rain is on its way to</span> <span translate="no">${esc(shortName(st.sunny.wet))}</span>.</b><p class="small muted" style="margin:4px 0 10px">The same places in another order get more sun, by the forecast.</p><button class="btn small" id="tSun">Use the sunnier order</button></div>` : ''}
    <div class="days">${list(rows.slice(live ? gone + 1 : gone))}</div><button class="btn alt wide" id="tAdd">Add a place</button>${questLine(tour.map(x => x.L.id), 'After this trip')}
    ${prep(`${st.drive && !live ? RIDE : ''}${rt.exact && new Set(rows.map(r => r.land)).size > 1 ? roadCharges(rt.coords.map(([lon, lat]) => ({lon, lat}))) : ''}${note}`)}<div class="row"><button class="btn alt" id="rshare">Share this trip</button>${st.drive && 'VideoEncoder' in window ? '<button class="btn alt" id="rfilm">Make a video</button>' : ''}</div>${gone ? `<details class="fold"><summary>Days behind you</summary>${list(rows.slice(0, gone))}</details>` : ''}`;
  st.shown = st.pick; showPlan(st); return true;
}
// A place on its day: the photo opens everything you can change about it.
const stayTxt = h => h < 8 ? `${h} h here` : h < 16 ? 'A day here' : `${h / 8} days here`;
function stopCard(st, L, mon) {
  const s = C.SEE[L.id] || [], own = st.hrs?.[L.id];
  return `<button class="shot" data-stop="${esc(L.id)}">${C.PH[L.id] ? `<img src="data/photos/${L.id}.webp" alt="" decoding="async">` : ''}${been(L.id) ? `<span class="seen">${ICON.check}<span>Been here</span></span>` : ''}<span class="edit">Change</span><span class="cap">${medalChip(L.id)}<b translate="no">${esc(shortName(L))}</b>${whyOf(L.id)}<small><span>${!st.sun && (own || st.slow || st.rest?.[L.id]) ? stayTxt(hoursAt(st, L.id)) : worthOf(L.id)}</span>${inSeason(s, mon) ? '' : ` · <span>Best from ${MON[s[3] - 1]} to ${MON[s[4] - 1]}</span>`}</small></span></button>`;
}
// The day's drive in Google Maps: from where you are, past the day's places, to the night. Phones take three stops on the way.
const dayLink = (d, i, past, to, moved) => { const pt = p => p.lat.toFixed(5) + ',' + p.lon.toFixed(5), via = d.see.filter(L => hav(L, to) > .5).slice(0, 3); return d.km < 5 && !moved ? '' : `<a class="btn alt small" href="https://www.google.com/maps/dir/?api=1&destination=${pt(to)}${via.length ? '&waypoints=' + via.map(pt).join('%7C') : ''}" target="_blank" rel="noopener" data-go="${i}">${ICON.nav} <span>Drive day ${i + 1 + past}</span></a>`; };
// The whole trip as a small picture: land, the road and its places numbered in order. Drawn on the phone, so it works offline.
function routeMap(coords, from, stops, end) {
  const cv = document.createElement('canvas'); cv.width = 720; cv.height = 440; const g = cv.getContext('2d'); g.fillStyle = '#0d2a31'; g.fillRect(0, 0, 720, 440);
  const P = drawLand(g, coords.map(([lon, lat]) => ({lon, lat})), [50, 0, 620, 440]);
  g.lineJoin = g.lineCap = 'round'; for (const [c, w] of [['#0a171b', 13], ['#ffd166', 6]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); coords.forEach(([lon, lat], i) => { const [x, y] = P(lon, lat); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); }
  const used = []; // on a long trip numbers would hide each other: a place too close to a numbered one is a small dot
  const dot = (p, r, c, txt) => { const [x, y] = P(p.lon, p.lat); g.fillStyle = c; g.strokeStyle = '#0a171b'; g.lineWidth = 4; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); g.fill(); if (txt) { g.fillStyle = '#fff'; g.font = '600 24px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, x, y + 1); } };
  [from, end].forEach(p => dot(p, 11, '#fff')); stops.filter(p => { const [x, y] = P(p.lon, p.lat), ok = stops.length < 9 || used.every(([a, b]) => Math.hypot(a - x, b - y) > 38); if (ok) used.push([x, y, p]); return !ok; }).forEach(p => dot(p, 8, '#d23f1b')); used.forEach(([, , p]) => dot(p, 20, '#d23f1b', String(stops.indexOf(p) + 1))); g.restore();
  return cv.toDataURL('image/webp', .8);
}
