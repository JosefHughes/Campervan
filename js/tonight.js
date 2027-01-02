// Tonight screens, fetched on first use: the sleep-spot list near you with its filters, and tonight's northern lights on a spot sheet.
// Shares the top-level names of js/app.js (classic scripts, one global scope); its functions replace the stubs there.

// What counts as a cheap night, in the traveller's own money and about the same in the others.
const CHEAP = S.settings.cur === 'kr' ? ['Max 300 kr', {SEK: 300, NOK: 300, DKK: 300, EUR: 27}] : ['Max 30 €', {SEK: 330, NOK: 340, DKK: 225, EUR: 30}];
const TFILTERS = [['view', 'Great view', (g, p) => viewS(p) >= GEM], ['quiet', 'Quiet', (g, p) => noiseOf(p)?.lvl === 0], ['free', 'Free', (g, p) => feeInfo(p)[0] === 'free'], ['cheap', CHEAP[0], (g, p) => { const [f, s] = feeInfo(p), [n, cu] = SITE.has(s[0]) && askFee(g) || []; return f === 'free' || n <= CHEAP[1][cu]; }], ['wc', 'Toilets', hasWc], ['dump', 'Dump', g => YES.has(g.sanitary_dump_station)], ['water', 'Water', g => YES.has(g.drinking_water)], ['shower', 'Showers', g => YES.has(g.shower)], ['power', 'Power', g => YES.has(g.power_supply) || /^\d/.test(g.power_supply || '')], ['dog', 'Dogs OK', (g, p) => ['yes', 'leashed'].includes(dogInfo(p)[0])], ['mh', 'Motorhomes OK', g => YES.has(g.motorhome) || YES.has(g.caravans)], ['acc', 'Step-free', stepFree], ['sig', 'Good signal', (g, p) => sigOf(p)?.sig === 2]];
// The filters everyone needs are on the list; asking for any other in the search bar ("dog friendly near Mora") adds it while it is on.
const MAIN = new Set(['free', 'wc', 'power', 'quiet']);
// Your three for tonight: after 3 check-ins the list learns what kind of night you choose (campsite, motorhome parking,
// free), from your last 20 nights, on this phone only. A place like your nights ranks 10 km closer and says so.
const taste = () => { const cs = S.checkins.filter(c => ['wild', 'aire', 'campsite'].includes(c.stay)).slice(-20); if (cs.length < 3) return null;
  const n = f => cs.filter(f).length / cs.length; return {n: cs.length, camp: n(c => c.stay === 'campsite'), mh: n(c => c.stay === 'aire'), free: n(c => c.stay === 'wild' || c.spend === 0)}; };
let tst = null;
const fits = p => !!tst && (p.t === 'camp' && tst.camp >= .5 || p.t === 'mh' && tst.mh >= .5 || tst.free >= .5 && feeInfo(p)[0] === 'free');
// What shuts a place now: it takes the place of "may I stay" in its row.
const shutTxt = p => cutNow(p) ? 'road usually closed now' : closedNow(p) ? 'likely closed now' : '';
// What to know before going there: first what could spoil the night, each time (noteLine says itself that a place may be closed in winter), then what speaks for it, one to three things as the screen has room (the rest is on the place's page).
// two: the row stands for both parts of a rest area. best: 'card' on the best bet (whose photo already names a sight, and whose title says it is like your nights), true for the first rows.
function rowNotes(p, d, by, best, two) {
  const winter = [10, 11, 0, 1, 2].includes(new Date().getMonth()), sn = sightNear(p), card = best === 'card', lvl = noiseOf(p)?.lvl, maybe = !closedNow(p) && openIn(p) === -1 || unsaid(p), noise = noiseTag(p, best);
  const bad = [knocks(p).length ? 'a van was moved on lately' : '', byRoad(d, by), lvl === 2 && noise].filter(Boolean), beside = lvl === 1 && noise; // a road whose traffic nobody knows: said each time, but no warning
  const good = [rateTag(p), winter && allYear(p) && !closedNow(p) && !maybe ? 'open all year' : '', sleptAt(p.k).length ? 'you slept here' : S.reports[p.k] ? 'verified by you' : '', communityOk(p.k) ? communityOk(p.k) + ' recent OK' : '', best === true && fits(p) ? 'like your nights' : '', viewTag(p), !lvl && noise,
    sn && !(card && C.PH[sn[0].id] && !picId(p)) ? `near <span translate="no">${esc(shortName(sn[0]))}</span>` : '', lastCheck(p) && freshOf(p)[2] ? freshOf(p)[0].toLowerCase() : '', stepFree(p.g || {}, p) ? 'step-free' : ''].filter(Boolean);
  return [...bad.map(x => `<span class="heed">${x}</span>`), ...[two && 'two here', beside, ...good.slice(0, Math.max(0, (!card ? 2 : innerHeight < 700 ? 1 : 3) - bad.length - maybe - !!two - !!beside))].filter(Boolean).map(x => `<span>${x}</span>`)].join(' · ');
}
// The first answer to "where can I sleep tonight": the best-ranked place as a card, one tap from the drive there, or from asking a place that may be closed. A photo of the place itself lies
// behind its name, as tall as the screen has room for; the photo of a sight nearby comes after Navigate. So the answer fits the first screen of a small phone. The sight's distance is from the place, not from you.
const pickCard = (p, d, by, k, two) => { const you = fits(p), ask = closedNow(p) || openIn(p) === -1, pic = picId(p), sn = !pic && sightNear(p)?.[0], notes = rowNotes(p, d, by, 'card', two);
  const say = cutNow(p) ? cutTxt(p) : closedNow(p) ? openRow(p)?.[0] || '' : openIn(p) === -1 ? 'It may be closed for winter. Ask before you drive there.' : !mayStay(p) ? 'No night confirmed here lately. Read the signs.' : '', raw = say && `<p class="small muted" id="pkRaw" style="margin:10px 0 0">${say}</p>`;
  const top = `<span class="bet">${ask ? 'May be closed tonight' : you ? 'Picked for you tonight' : d > 100 ? 'Worth a longer drive' : 'Best bet tonight'}</span>`, name = `<b>${isTop(p) ? '<span style="color:var(--gold)">★</span> ' : ''}${nameHtml(p)}</b>`;
  return `<div class="card pick" id="pick">${pic ? '' : top}
  <button class="pk" data-k="${esc(p.k)}">${pic ? `<span class="own"><img src="data/photos/${pic}.webp" alt="Photo of this place" decoding="async">${top}${name}</span>` : name}<small><span class="km">${kmTxt(d)}</span> · ${stayLine(p, shutTxt(p))}</small>${ansLine(p, notes)}</button>
  <div class="row">${ask && askBtn(p.g || {}, 'btn') || `<a class="btn" href="https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}" target="_blank" rel="noopener">${ICON.nav} <span>Navigate</span></a>`}<button class="btn alt" data-k="${esc(p.k)}">Details</button></div>${you ? `<p class="small muted" style="margin:10px 0 0">learned from your ${tst.n} check-ins</p>` : ''}${questLine([sightNear(p)?.[0].id], 'After a night here')}${sn && C.PH[sn.id] ? shot(sn, `<small>Near here</small>{name}<small>${kmTxt(hav(p, sn))} from this place</small>`) : ''}</div>${raw}`; };
// Straight lines lie across water. Where js/roads.js knows the roads it answers; elsewhere, and for a country across the sea, overWater(c, r) lays a 1 km grid of land over the country outlines, walks it from c (a strait of up
// to about 2 km counts as bridged) and answers for a place within r km: out of reach by land, or only by a long way round. road (roadsTo) lays the roads known around c over it, so a bridge the outlines lack leads on to what lies further than the roads are known. No signal needed.
function overWater(c, r, road) {
  const h = Math.ceil(r) + 15, n = 2 * h + 1, kx = 111.2 * Math.cos(c.lat * rad), X = lon => h + (lon - c.lon) * kx, Y = lat => h + (lat - c.lat) * 111.2, land = new Uint8Array(n * n), far = new Int16Array(n * n).fill(-1);
  const box = [c.lon - h / kx, c.lat - h / 111.2, c.lon + h / kx, c.lat + h / 111.2];
  for (const {bbox: b, geometry: g} of countryFeats) if (b[0] <= box[2] && b[2] >= box[0] && b[1] <= box[3] && b[3] >= box[1]) {
    const cuts = Array.from({length: n}, () => []);
    for (const ring of g.type === 'Polygon' ? g.coordinates : g.coordinates.flat()) for (let i = 1; i < ring.length; i++) {
      const y0 = Y(ring[i - 1][1]), y1 = Y(ring[i][1]), x0 = X(ring[i - 1][0]), x1 = X(ring[i][0]);
      for (let y = Math.max(0, Math.ceil(Math.min(y0, y1))), e = Math.min(n, Math.ceil(Math.max(y0, y1))); y < e; y++) cuts[y].push(x0 + (x1 - x0) * (y - y0) / (y1 - y0));
    }
    cuts.forEach((xs, y) => { xs.sort((a, b) => a - b); for (let i = 1; i < xs.length; i += 2) for (let x = Math.max(0, Math.ceil(xs[i - 1])); x <= Math.min(n - 1, xs[i]); x++) land[y * n + x] = 1; });
  }
  road?.each((lat, lon) => { const x = Math.round(X(lon)), y = Math.round(Y(lat)); if (x >= 0 && y >= 0 && x < n && y < n) land[y * n + x] = 1; });
  const round = (x, y, f, s = 1) => { for (let b = Math.max(0, y - s); b <= Math.min(n - 1, y + s); b++) for (let a = Math.max(0, x - s); a <= Math.min(n - 1, x + s); a++) if (f(b * n + a)) return true; };
  // A sight by the shore can stand in the sea of these outlines: then the walk starts from the land nearest to it, up to 8 km away.
  const q = [h * n + h]; for (let s = 1; s <= 8 && !land[q[0]]; s++) if (round(h, h, k => land[k], s)) { round(h, h, k => { if (land[k]) q.push(k); }, s + 1); break; }
  for (const k of q) far[k] = 0;
  for (const at of q) round(at % n, at / n | 0, k => { if (far[k] < 0 && (land[k] || round(k % n, k / n | 0, m => land[m]))) { far[k] = far[at] + 1; q.push(k); } });
  return p => { const x = Math.round(X(p.lon)), y = Math.round(Y(p.lat)), km = Math.max(Math.abs(x - h), Math.abs(y - h)); return !(x >= 0 && y >= 0 && x < n && y < n) || !round(x, y, k => far[k] >= 0 && far[k] <= km * 1.6 + 8, 2); }; // the outlines are up to 2 km off
}
const priced = p => { const [f, , a] = feeInfo(p); return f === 'free' || !!a?.[0]; };
// The place put first is a campsite or motorhome place not known to close for winter, before a rest area, whenever one is at most 15 km further than the best-ranked one, else
// one meant for a night. Never across water or a border, and never a kind of night other than the one learned from you. With none that near, the first one not known to close that a road
// leads to, over a border too: up to 50 km further than a campsite that may be closed for winter (beyond that, asking it beats the drive), at any distance when all are closed.
// In the cold months a paid place nobody has told us the winter of gives way to one known to be open at most 15 km further. rows: ranked [place, km, km by road, km it counts as].
const openNight = p => mayStay(p) && openIn(p) !== -1;
function bestBet(rows, home, wet) {
  const here = x => home(x[0]) && !wet(x), top = rows.find(here); if (!top) return rows.find(x => openNight(x[0]) && !wet(x)) || rows[0];
  const near = x => x[3] <= top[3] + 15 && (!fits(top[0]) || fits(x[0])) && here(x);
  const told = x => x[0].t !== 'rest' && openNight(x[0]) && near(x); let bet = rows.find(told), b; const maybe = rows.find(x => mayStay(x[0]) && near(x));
  const sure = bet => bet && waits(bet[0]) && rows.find(x => x[3] <= bet[3] + 15 && openIn(x[0]) === 1 && mayStay(x[0]) && here(x) && (!fits(bet[0]) || fits(x[0]))) || bet;
  const rest = rows.filter(x => openNight(x[0]) && near(x)); // one rest area with toilets before one without
  if (!bet) return rest.find(x => hasWc(x[0].g || {}) && (noiseOf(x[0])?.lvl !== 2 || noiseOf(rest[0][0])?.lvl === 2)) || rest[0] || sure(rows.find(x => openNight(x[0]) && !wet(x) && (!maybe || x[3] <= maybe[3] + ASK_KM)) || maybe || top);
  bet = sure(bet);
  // A night gives way to a nearer one that is surer to take vans (its own word before the map's, the map's before none), unless only the farther one says what it costs, or the nearer one is loud or a campsite nobody says is open.
  while (b = rows.find(x => x[3] < bet[3] && told(x) && !(waits(x[0]) && !waits(bet[0])) && vanSaid(x[0]) > vanSaid(bet[0]) && (priced(x[0]) || !priced(bet[0])) && noiseOf(x[0])?.lvl !== 2 && (x[0].t === 'mh' || openIn(x[0]) === 1))) bet = b;
  return bet;
}
// The photographed sights within 100 km that you have not seen, nearest first, none out of season or by boat only. With none that near,
// those within 250 km, and the title says so. With a distance chosen, those within it; over 100 km the must-sees first.
function sightStrip(c, r) {
  const m = new Date().getMonth() + 1;
  const all = !C.SEE ? [] : Object.keys(C.PH).map(id => C.LM[id]).filter(L => { const s = C.SEE[L?.id]; return s && !s[2].includes('x') && (!s[3] || closedIn([s[3], s[4]], m)) && !been(L.id); }).map(L => [L, hav(c, L)]).filter(x => x[1] <= (r || 250)).sort((a, b) => (r > 100 ? C.SEE[a[0].id][0] - C.SEE[b[0].id][0] : 0) || a[1] - b[1]), near = r > 100 ? [] : all.filter(x => x[1] <= 100), ls = (near.length ? near : all).slice(0, 8);
  return !ls.length ? '' : `<h3 style="margin:20px 0 0">${near.length ? 'Beautiful places near here' : 'Worth a longer drive'}</h3><div class="strip">${ls.map(([L, d]) => `<button data-lm="${L.id}">${shot(L, `{name}<small>${kmTxt(d)} away</small>`)}</button>`).join('')}</div>`;
}
// A day's drive on there may be no signal: once the list is up, the places and roads that far ahead are saved quietly (in the Nordics 0.2 to 0.5 MB, at most about 1.6),
// so the next list is as whole as this one. A phone that saves data keeps only what this list used. Saved ones are renewed after a month.
const DAY_ON = 300;
let savedAt = null;
const aheadUrls = (c, km = DAY_ON) => [...areasIn(c, km).map(id => `data/t/${id}.json`), ...roadIds(c, km, true).map(id => `data/road/${id}.json`)];
async function saveAhead(c) {
  if (!window.caches || !navigator.onLine || savedAt && hav(savedAt, c) < 50) return; savedAt = c;
  try {
    const box = await caches.open('still-tiles'), left = aheadUrls(c, navigator.connection?.saveData ? ROADS.reach : DAY_ON);
    const next = async () => { for (let u; u = left.shift();) { const had = await box.match(u); if (!had || Date.now() - Date.parse(had.headers.get('date')) > 30 * 864e5) await box.add(new Request(u, {priority: 'low'})); } };
    await Promise.all([1, 2, 3, 4].map(next));
  } catch (e) { savedAt = null; } // the signal went, or the phone is full: the next list tries again
}
// Places within km of c that are not on this phone, because their part of the map could not be read: [how many, km to the nearest], or null.
async function notHere(c, km) {
  const gone = new Set(areasIn(c, km).filter(id => !Array.isArray(tiles.get(id)))); if (!gone.size) return null;
  const all = overviewData.length ? overviewData : await fetch('data/ov.json').then(r => r.json()).then(unpackOv, () => []);
  const ds = all.filter(([, lon, lat]) => gone.has(Math.floor(lat) + '_' + Math.floor(lon))).map(([, lon, lat]) => hav(c, {lon, lat})).filter(d => d <= km);
  return ds.length ? [ds.length, Math.max(1, Math.round(ds.reduce((a, b) => Math.min(a, b))))] : null;
}
// How far the traveller is ready to go: the stops of the slider, finer where it matters most. null until it is moved: 80 km, or 150 when nothing is that near.
const KM_STOPS = [5, 10, 20, 30, 40, 50, 60, 80, 100, 150, 200, 300, 400, 500, 600, 700, 800];
let tkm = null, tf = new Set(), tbest = false, tmore = false, tscroll = 0, tseq = 0;
// A searched place is named in the title; its name sits in its own element so translations swap the words around it.
const nearTitle = (at, c) => `<h2>${at?.name ? `Sleep spots near <span>${esc(at.name)}</span>` : `Sleep spots near ${at && !at.self ? 'there' : me && (c === me || at?.self) ? 'you' : 'here'}`}</h2>`;
// stay: the distance was changed, so the list stands until the new one is ready.
async function openTonight(at, stay) {
  const c = at || here(), R = at?.r || tkm || 80, seq = ++tseq; draft = null; selKey = null; setSel();
  // A plain-words ask from the search bar arrives with its filters; they apply once, then the chips take over.
  if (at?.f) { tf = new Set(at.f.filter(f => f !== 'best')); tbest = at.f.includes('best'); delete at.f; }
  if (stay) $('tCnt').innerHTML = '<span id="tLoad">Loading places…</span>'; else openSheet(`${nearTitle(at, c)}<p class="small muted" style="margin:4px 0 8px" id="tLoad">Loading places…</p>`);
  // On a weak signal one piece of the map can hang for ever: after 5 seconds the places already here answer.
  let full = false; const places = Promise.all([...areasIn(c, R).map(id => loadTile(...id.split('_').map(Number))), loadRoads(c, Math.max(ROADS.reach, Math.min(R, ROADS.upto)))]).then(() => { full = true; refreshDetail(); });
  // The sheet shows first (within a frame of the tap), then the list is built: places, the country (it names its overnight rule) and a paint.
  await Promise.all([Promise.race([places, new Promise(r => setTimeout(r, 5000))]), countriesReady.catch(() => {}), new Promise(r => setTimeout(r)), Promise.race([Promise.all([C.photos, reportsIn({s: c.lat - R / 111, n: c.lat + R / 111, w: c.lon - R / 111 / Math.cos(c.lat * rad), e: c.lon + R / 111 / Math.cos(c.lat * rad)}).catch(() => {})]), new Promise(r => setTimeout(r, 300))])]);
  if (!full && ![...POI.values()].some(p => C.TYPES[p.t]?.group === 'sleep' && hav(c, p) <= R)) await places;
  const miss = await notHere(c, R);
  // Closed with Back, another screen opened, or a newer list asked for (a town searched while the last one loaded): this answer is stale.
  if (seq !== tseq || !sheet.classList.contains('on') || !$('tLoad')) return;
  const near = [...POI.values(), ...userPois()].filter(p => C.TYPES[p.t]?.group === 'sleep' && !NOGO.has(overnightOf(p)) && hav(c, p) <= R);
  if (!near.length && !miss && !at?.r && !tkm) return openTonight({...at || {...c, self: true}, r: 150}); // nothing verified within 80 km: look further once
  // Sorted by the road, not the line: a detour counts for what it is longer than usual (a road is about 1.4 times the line).
  // Whoever is ready to go further than 80 km cares less about each km: a night by a must-see far away then beats a plain one near by. The roads are known up to road.reach.
  const ease = Math.min(1, 80 / (tkm || 80)) ** 2, road = roadsTo(c, R), all = near.filter(p => !noFit(p)).map(p => { const d = hav(c, p), by = d <= road?.reach ? road(p) : undefined; return [p, d, by, ease * (by === undefined ? d : Math.max(d, Math.min(by, Math.max(300, d * 2.5)) / 1.4))]; }), tooBig = near.length - all.length;
  const fl = TFILTERS.filter(f => tf.has(f[0])), mon = new Date().getMonth();
  const winter = mon >= 10 || mon <= 2, sea = p => (closedNow(p) ? 500 : openIn(p) === -1 ? 15 : winter && openIn(p) === 1 ? -8 : 0) + (p.g?._dir ? 12 : 0); // unconfirmed listings after confirmed ones
  // Places that more sources agree on come first: each agreeing source is worth 4 km, a top spot 15 km more.
  // A great view is worth 6 km; with the view filter on, the view itself leads (best view = 25 km closer).
  tst = taste();
  // Each place is scored once (not on every comparison of the sort), so the list answers within a frame on a slow phone.
  // Free nights are what most van travellers look for (Josef, 2026-12-20): a free place counts 5 km closer, 8 km with toilets.
  const freeK = p => feeInfo(p)[0] === 'free' ? (hasWc(p.g || {}) ? 8 : 5) : 0;
  // A night within 15 km of a must-see counts 12 km closer, of a smaller gem 8 km: the trip is the places, not the car parks.
  const sightK = p => { const s = sightNear(p); return s ? (s[1] === 1 ? 12 : 8) : 0; };
  // A place abroad across the sea (Copenhagen seen from Malmö) counts 40 km further: a toll bridge or a ferry lies between.
  const cc = countryAt(c.lat, c.lon), home = p => !cc || (p._cc ||= countryAt(p.lat, p.lon)) === cc, abroad = overWater(c, R), past = road?.reach < R ? overWater(c, R, road) : abroad, wet = ([p, d, by]) => by !== undefined ? roundabout(d, by) : past(p);
  const rank = ([p, , , d]) => d + (!home(p) && abroad(p) ? 40 : 0) + nightK(p) - freeK(p) - sightK(p) - freshOf(p)[2] / 6 + sea(p) - (fits(p) ? 10 : 0) - crossOf(p).length * 4 - (isTop(p) ? 15 : 0) - (tf.has('view') ? viewS(p) / 4 : viewS(p) >= GEM ? 6 : 0);
  const rows = all.filter(([p]) => fl.every(f => f[2](p.g || {}, p)) && (!tbest || isTop(p))).map(x => [x, rank(x)]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
  const bet = bestBet(rows, home, wet);
  if (bet && !mayStay(bet[0]) && !miss && !at?.r && !tkm) return openTonight({...at || {...c, self: true}, r: 150}); // none open within 80 km: look further once
  const list = rows.length ? [bet] : [];
  // Over a long distance the list is for choosing where to go, so it names one place per 20 km, not five on the same bay.
  for (const x of rows) {
    if (list.length >= 50 || x === bet) continue;
    const tn = list.find(y => isTwin(x[0], y[0])); if (tn) { tn[4] = true; continue; }
    if (ease === 1 || !list.some(y => hav(x[0], y[0]) < 20)) list.push(x);
  }
  for (const x of list) if (x[2] === undefined && x[1] > ROADS.reach && past(x[0])) x[2] = 'water';
  // An empty list says which single filter to turn off, and how many places that brings back.
  const ok = (p, skip) => fl.every(f => f === skip || f[2](p.g || {}, p)) && (skip === 'best' || !tbest || isTop(p));
  const relax = list.length ? [] : [...fl, ...(tbest ? ['best'] : [])].map(f => [f === 'best' ? 'best' : f[0], f === 'best' ? 'Top spots' : f[1], all.filter(([p]) => ok(p, f)).length]).filter(x => x[2]);
  if (!list.length && fl.length + tbest > 1 && all.length) relax.push(['all', 'All filters', all.length]);
  // The sun coast mission sits after the first three places, so the answer to "where tonight" always comes first.
  const mis = inSunCoast(c) && sunMission() ? `<li style="padding:10px 0">${sunMission()}</li>` : '';
  window.StillMetrics?.country(cc); if (!list.length) window.StillMetrics?.hit('tonight-empty');
  const bed = at && !at.self ? null : bedNow();
  // Ten are enough to choose from; the rest wait for a tap.
  const top = list.length > 12 ? 10 : 12, strip = sightStrip(c, tkm), around = `${cc && C.RULES[cc] ? `<p class="small" style="margin:14px 0 0"><b>${esc(cc)}:</b> ${esc(C.RULES[cc].short)}</p>` : ''}<div id="akeep"></div>`;
  openSheet(`${nearTitle(at, c)}<div class="far"><p class="small muted${me && list.length ? ' cnt' : ''}" id="tCnt"><span>${all.length} within ${R} km${cc && !C.RULES[cc] ? ' in ' + esc(cc) + ' and around' : ''}.</span> ${me ? '' : '<span>Tap the location button to search around you.</span>'}</p><input id="tKm" type="range" min="0" max="${KM_STOPS.length - 1}" value="${KM_STOPS.findIndex(k => k >= R)}" aria-label="How far away" aria-valuetext="0–${R} km"></div>${miss ? `<p class="small heed" id="tMiss" style="margin:0 0 8px">Not on this phone yet: about ${miss[0]} more, the nearest ${miss[1]} km away. They come with signal.</p>` : ''}
    <div class="seg" id="tfil">${tbest ? '<button data-f="best" class="on" aria-pressed="true">Top spots</button>' : ''}${TFILTERS.filter(([id]) => tmore || MAIN.has(id) || tf.has(id)).map(([id, l]) => `<button data-f="${id}" class="${tf.has(id) ? 'on' : ''}" aria-pressed="${tf.has(id)}">${l}</button>`).join('')}${tmore ? '' : '<button data-f="more">More</button>'}</div>
    ${bed ? `<div class="card ask"><p><span>You sleep here tonight:</span> <b translate="no">${esc(bed.name)}</b></p><button class="btn small alt" id="tMove">Asked to move?</button></div>` : ''}${list.length ? pickCard(...list[0]) : ''}<ul class="list">${list.slice(1).map(([p, d, by, , two], i) => `${i === 2 ? mis : ''}${i === 3 && strip ? `<li style="padding-bottom:16px">${strip}</li>` : ''}${nightItem(p, kmTxt(d), {shut: shutTxt(p), notes: rowNotes(p, d, by, i < 2, two)}).replace('<li>', i + 1 < top ? '<li>' : '<li hidden>')}`).join('') || (list.length ? '' : miss && !all.length ? '' : '<li class="muted" style="padding:12px 0">' + (!all.length && tkm && R < 800 ? 'No verified place this near. Slide to look further away.' : !all.length ? 'No verified place here yet. We show a place only when two sources agree on it, or someone was there.' : relax.length ? `No place matches every filter. Turn one off:<div class="seg" id="relax" style="margin-top:8px">${relax.map(([f, l, n]) => `<button data-f="${f}">${esc(l)} <span>· ${n}</span></button>`).join('')}</div>` : (tbest && !fl.length ? 'No top spot here yet. A top spot needs three sources that agree, one of them a traveller who stayed. Check in where you sleep to make one.' : 'Nothing matches. Remove a filter, or add a spot you know.')) + '</li>')}${list.length <= 3 ? mis : ''}</ul>${list.length <= 4 ? strip : ''}${list.length > top ? `<button class="btn alt wide" id="tAll">Show ${list.length - top} more</button>` : ''}${around}${tooBig ? `<p class="small muted">${tooBig} more are hidden because their length or height limit is below your vehicle.</p>` : ''}<p class="small muted">Missing something? <button class="link" id="tfb">Tell us</button></p>`);
  sheet.querySelectorAll('[data-lm]').forEach(b => b.onclick = () => { const L = C.LM[b.dataset.lm]; flyTo(L.lon, L.lat, 9); drill(); openLandmark(L.id); });
  if ($('tAll')) $('tAll').onclick = () => { const more = sheet.querySelectorAll('.list>li[hidden]'); more.forEach(e => { e.hidden = false; }); $('tAll').remove(); more[0].firstChild.focus({preventScroll: true}); };
  if (bed) $('tMove').onclick = () => { drill(); openMove(); };
  if (list.length) navSafe(list[0][0]);
  // The rest arrived after all: the whole list, unless this one is already in use. With places missing, as soon as there is signal, also in use.
  const again = () => seq === tseq && sheet.classList.contains('on') && $('tfil') && !sheetStack.length && openTonight(at);
  if (!full) { let used = false; sheet.addEventListener('pointerdown', () => { used = true; }, {once: true}); places.then(() => !used && again()); }
  else if (miss) addEventListener('online', again, {once: true});
  else saveAhead(c);
  if (navigator.serviceWorker?.controller) Promise.all([need('been'), need('keep')]).then(ok => ok.every(Boolean) && offerArea(c, at?.name)); // been.js brings the line's words
  $('tfb').onclick = () => feedback('tonight');
  // The distance shows while the thumb moves; the list follows when it is let go, also when it ends where it began. An answer still on its way is dropped, so it never takes the slider from under the finger.
  const kmAt = $('tKm'), go = async () => { if (!kmAt.dataset.moved) return; delete kmAt.dataset.moved; const f = document.activeElement === kmAt; tkm = KM_STOPS[kmAt.value]; await openTonight(at && {...at, r: 0}, true); if (f) $('tKm')?.focus({preventScroll: true}); };
  kmAt.oninput = () => { tseq++; kmAt.dataset.moved = 1; const t = `0–${KM_STOPS[kmAt.value]} km`; $('tCnt').innerHTML = `<b>${t}</b>`; kmAt.setAttribute('aria-valuetext', t); };
  kmAt.onchange = go; kmAt.onpointerup = () => setTimeout(go);
  if ($('relax')) $('relax').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.f === 'best' || b.dataset.f === 'all') tbest = false; if (b.dataset.f === 'all') tf.clear(); else tf.delete(b.dataset.f); openTonight(at); };
  // Filters are one row that scrolls sideways, so places show first; it keeps its scroll when a filter is tapped.
  $('tfil').scrollLeft = tscroll;
  $('tfil').onclick = e => { const b = e.target.closest('button'); if (!b) return; tscroll = $('tfil').scrollLeft; if (b.dataset.f === 'more') tmore = true; else if (b.dataset.f === 'best') tbest = !tbest; else tf.has(b.dataset.f) ? tf.delete(b.dataset.f) : tf.add(b.dataset.f); openTonight(at); };
  sheet.querySelectorAll('.list, #pick').forEach(el => el.onclick = e => { if (e.target.closest('a')) return sentTo([list[0][0].k]); const b = e.target.closest('[data-k]'); if (!b) return; const p = getPoi(b.dataset.k); sentTo([p.k]); flyTo(p.lon, p.lat, 13); drill(); openPoi(p.k); });
}

// The answer, not an app: a returning traveller opens straight onto tonight's best places near them, with Navigate one tap away.
// Never a location prompt: this phone's last fix from the past 3 hours answers at once (a GPS fix can take seconds), and a fresh
// fix, only when location is already allowed, moves the answer if the van is 5 km or more from there and the list is untouched.
// Not after a check-in in the last 14 hours (that night is settled), and never over a screen, sheet or map the traveller already touched.
async function tonightOnOpen() {
  if (!S.profile || S.checkins.some(c => Date.now() - c.t < 14 * 36e5 && c.told !== 'moved')) return;
  const free = () => view === 'map' && !panned && !sheet.classList.contains('on') && !modal.classList.contains('on') && !found();
  let at = null, shown = null, touched = false;
  const go = c => { at = c; flyTo(c.lon, c.lat, 11); shown = openTonight({lat: c.lat, lon: c.lon, self: true}); };
  let c = null; try { c = JSON.parse(localStorage.getItem(HERE)); } catch (e) {}
  if (c && Date.now() - c.t < 3 * 36e5 && free()) { go(c); sheet.addEventListener('pointerdown', () => { touched = true; }, {once: true}); }
  const st = await navigator.permissions?.query({name: 'geolocation'}).then(r => r.state, () => '');
  if (st === 'granted' && (at || free())) locate(async f => { if (at) await shown; if (at ? !touched && !panned && hav(at, f) >= 5 && sheet.classList.contains('on') && $('tfil') && !sheetStack.length : free()) go(f); }, null, true);
  return shown;
}

// ----- tonight's sky: a line on a place's page when the northern lights may show (MET Norway + NOAA Kp, both free) -----
let kpP = null;
const kpForecast = () => kpP ||= fetch('https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json').then(r => r.ok ? r.json() : []).then(rows => rows.map(r => Array.isArray(r) ? {t: r[0], kp: +r[1]} : {t: r.time_tag, kp: +r.kp}).filter(r => r.t && !isNaN(r.kp)).map(r => ({t: Date.parse(r.t.replace(' ', 'T') + (/Z|[+-]\d\d:?\d\d$/.test(r.t) ? '' : 'Z')), kp: r.kp}))).catch(() => { kpP = null; return []; });
// Rough equatorward edge of a visible aurora in northern Europe, in geographic latitude.
const auroraLat = kp => 67 - 2.1 * kp;
// How it shows at a latitude: 0 not at all, 1 low in the north, 2 high.
const auroraAt = (lat, kp) => kp == null || lat < auroraLat(kp) - 1 ? 0 : lat < auroraLat(kp) + 2 ? 1 : 2;
async function sky(lat, lon) {
  const [h, kp] = await Promise.all([StillWx.hourly(lat, lon), kpForecast()]); if (!h || !kp.length) return '';
  const now = Date.now(), night = h.time.map((t, i) => ({t: Date.parse(t + 'Z'), c: h.cloud_cover[i]})).filter(x => x.t > now - 36e5 && StillWx.sunEl(x.t, lat, lon) < -6); // the dusk is over
  const runs = []; night.forEach((x, i) => i && x.t - night[i - 1].t <= 36e5 ? runs.at(-1).push(x) : runs.push([x]));
  // Tonight, not the last hours before this morning's dawn.
  const dark = runs.find(r => r.length >= 2 && r.at(-1).t > now + 4 * 36e5) || []; if (dark.filter(x => x.c < 40).length < dark.length * .6 || !dark.length) return '';
  const aur = ['', 'Aurora possible low on the northern horizon', 'Aurora likely overhead or high in the north'][auroraAt(lat, Math.max(0, ...kp.filter(k => k.t >= dark[0].t - 3 * 36e5 && k.t <= dark.at(-1).t).map(k => k.kp)))];
  const hrs = t => new Date(t).toLocaleTimeString(undefined, {hour: '2-digit', minute: '2-digit'});
  return aur && `<b style="color:#7cf2a0">${aur}</b> · <span>${dark.length > 23 ? 'Dark all day' : `Dark ${hrs(dark[0].t)}–${hrs(dark.at(-1).t)}`}</span>`;
}
