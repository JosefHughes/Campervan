// Tonight screens, fetched on first use: the sleep-spot list near you with its filters, and the sky tonight on a spot sheet.
// Shares the top-level names of js/app.js (classic scripts, one global scope); its functions replace the stubs there.

const SITE = new Set(['Its own website, checked', 'Listed by']); // sources whose price is an amount we can compare; a traveller's own answer goes before them
// What counts as a cheap night, in the traveller's own money and about the same in the others.
const CHEAP = S.settings.cur === 'kr' ? ['Max 300 kr', {SEK: 300, NOK: 300, DKK: 300, EUR: 27}] : ['Max 30 €', {SEK: 330, NOK: 340, DKK: 225, EUR: 30}];
const TFILTERS = [['ver', 'Verified', (g, p) => tierOf(p)[0] === 'verified'], ['view', 'Great view', (g, p) => viewS(p) >= GEM], ['quiet', 'Quiet', (g, p) => noiseOf(p)?.lvl === 0], ['free', 'Free', (g, p) => feeInfo(p)[0] === 'free'], ['cheap', CHEAP[0], (g, p) => { const [f, s] = feeInfo(p), [n, cu] = SITE.has(s[0]) && askFee(g) || []; return f === 'free' || n <= CHEAP[1][cu]; }], ['wc', 'Toilets', hasWc], ['dump', 'Dump', g => YES.has(g.sanitary_dump_station)], ['water', 'Water', g => YES.has(g.drinking_water)], ['shower', 'Showers', g => YES.has(g.shower)], ['power', 'Power', g => YES.has(g.power_supply) || /^\d/.test(g.power_supply || '')], ['dog', 'Dogs OK', (g, p) => ['yes', 'leashed'].includes(dogInfo(p)[0])], ['mh', 'Motorhomes OK', g => YES.has(g.motorhome) || YES.has(g.caravans)], ['acc', 'Step-free', stepFree], ['sig', 'Good signal', (g, p) => sigOf(p)?.sig === 2], ['kids', 'Families', g => !!g._kid]];
// The Top spots chip says what a top spot is, and plainly when none is in view yet (only places a traveller checked can be one).
function topToast() {
  const b = mapReady && map.getBounds(), any = [...POI.values(), ...userPois()].some(p => (S.reports[p.k] || COMM.reports.has(p.k)) && C.TYPES[p.t]?.group === 'sleep' && (!b || b.contains([p.lon, p.lat])) && isTop(p));
  toast(`Top spots only<small>${any ? 'Three sources agree on each, one of them a traveller who stayed.' : 'No top spot here yet. A top spot needs three sources that agree, one of them a traveller who stayed. Check in where you sleep to make one.'}</small>`);
}
// Your three for tonight: after 3 check-ins the list learns what kind of night you choose (campsite, motorhome parking,
// free), from your last 20 nights, on this phone only. A place like your nights ranks 10 km closer and says so.
const taste = () => { const cs = S.checkins.filter(c => !/^demo/.test(c.id) && ['wild', 'aire', 'campsite'].includes(c.stay)).slice(-20); if (cs.length < 3) return null;
  const n = f => cs.filter(f).length / cs.length; return {n: cs.length, camp: n(c => c.stay === 'campsite'), mh: n(c => c.stay === 'aire'), free: n(c => c.stay === 'wild' || c.spend === 0)}; };
let tst = null;
const fits = p => !!tst && (p.t === 'camp' && tst.camp >= .5 || p.t === 'mh' && tst.mh >= .5 || tst.free >= .5 && feeInfo(p)[0] === 'free');
// Free, what its website asks a night, or only that it costs something.
const feeTag = p => { const [f, s, a, q] = feeInfo(p); return q ? webFee(p.g._web).map(x => `<span>${x}</span>`).join(' ') : SITE.has(s[0]) && askFee(p.g) ? `<span>${esc(a[0])}</span>` : f; };
// What a row says about a place beyond its name: price, services, season and a traveller's last check (when the map was edited is on the place's page).
const rowFacts = (p, mine) => { const winter = [10, 11, 0, 1, 2].includes(new Date().getMonth()), sn = sightNear(p); return [knocks(p).length ? 'a van was moved on lately' : '', rateTag(p), mine === true && fits(p) ? 'like your nights' : '', sn && mine !== 2 ? `near <span translate="no">${esc(shortName(sn[0]))}</span>` : '', viewTag(p), noiseTag(p, mine), feeTag(p), p.t !== 'camp' && hasWc(p.g || {}) ? 'toilets' : '', YES.has(p.g?.sanitary_dump_station) ? 'dump' : '', YES.has(p.g?.shower) ? 'showers' : '', stepFree(p.g || {}, p) ? 'step-free' : '', sleptAt(p.k).length ? 'you slept here' : S.reports[p.k] ? 'verified by you' : '', cutNow(p) ? 'road closed for winter' : closedNow(p) ? 'likely closed now' : winter && allYear(p) ? 'open all year' : openIn(p) === -1 ? 'may be closed in winter' : '', communityOk(p.k) ? communityOk(p.k) + ' recent OK' : '', lastCheck(p) && freshOf(p)[2] ? freshOf(p)[0].toLowerCase() : ''].filter(Boolean).map(x => `<span>${x}</span>`).join(' · '); };
// The first answer to "where can I sleep tonight": the best-ranked place as a card, one tap from the drive there. The photo of a sight nearby
// comes after Navigate, so the answer fits the first screen of a small phone, and its distance is from the place, not from you.
// A place with no name of its own is titled by its type, so the line below doesn't say it again.
const pickCard = (p, d) => { const T = C.TYPES[p.t], you = fits(p), sn = sightNear(p)?.[0], fs = rowFacts(p, sn && C.PH[sn.id] ? 2 : 1); // the photo already names the sight, and the title says it is like your nights
  const say = cutNow(p) ? cutTxt(p) : openIn(p) === -1 ? 'It may be closed for winter. Ask before you drive there.' : tierOf(p)[0] === 'unchecked' ? 'No night confirmed here lately. Read the signs.' : '', raw = say && `<p class="small muted" id="pkRaw" style="margin:10px 0 0">${say}</p>`;
  return `<div class="card pick" id="pick"><p class="small"><b>${you ? 'Picked for you tonight' : 'Best bet tonight'}</b></p>
  <button class="pk" data-k="${esc(p.k)}"><b>${isTop(p) ? '<span style="color:var(--gold)">★</span> ' : ''}${nameHtml(p)}</b><small><span class="km">${kmTxt(d)}</span> · ${TIERCHIP(p)}${p.n ? ' · ' + esc(T.label) : ''}${fs ? ' · ' + fs : ''}</small></button>
  <div class="row"><a class="btn" href="https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}" target="_blank" rel="noopener">${ICON.nav} <span>Navigate</span></a><button class="btn alt" data-k="${esc(p.k)}">Details</button></div>${you ? `<p class="small muted" style="margin:10px 0 0">learned from your ${tst.n} check-ins</p>` : ''}${sn && C.PH[sn.id] ? shot(sn, `<small>Near here</small>{name}<small>${kmTxt(hav(p, sn))} from this place</small>`) : ''}</div>${raw}`; };
// Straight lines lie across water. overWater(c, r) lays a 1 km grid of land over the country outlines, walks it from c (a strait of up
// to about 2 km counts as bridged) and answers for a place within r km: out of reach by land, or only by a long way round. No signal needed.
function overWater(c, r) {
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
  const round = (x, y, f, s = 1) => { for (let b = Math.max(0, y - s); b <= Math.min(n - 1, y + s); b++) for (let a = Math.max(0, x - s); a <= Math.min(n - 1, x + s); a++) if (f(b * n + a)) return true; };
  const q = [h * n + h]; far[q[0]] = 0;
  for (const at of q) round(at % n, at / n | 0, k => { if (far[k] < 0 && (land[k] || round(k % n, k / n | 0, m => land[m]))) { far[k] = far[at] + 1; q.push(k); } });
  return p => { const x = Math.round(X(p.lon)), y = Math.round(Y(p.lat)), km = Math.max(Math.abs(x - h), Math.abs(y - h)); return !(x >= 0 && y >= 0 && x < n && y < n) || !round(x, y, k => far[k] >= 0 && far[k] <= km * 1.6 + 8, 2); }; // the outlines are up to 2 km off
}
// The place put first is one we have evidence for (Likely or Verified) whenever one is at most 15 km further than the best-ranked one, else
// one meant for a night. Never across water or a border, and never a kind of night other than the one learned from you. rows: ranked [place, km].
function bestBet(rows, home, wet) {
  const here = ([p]) => home(p) && !wet(p), top = rows.find(here); if (!top) return rows[0];
  const ok = x => x[1] <= top[1] + 15 && mayStay(x[0]) && (!fits(top[0]) || fits(x[0])) && here(x);
  return rows.find(x => tierOf(x[0])[0] !== 'unchecked' && openIn(x[0]) !== -1 && ok(x)) || rows.find(ok) || top;
}
// The photographed sights within 100 km that you have not seen, nearest first, none out of season or by boat only. With none that near,
// those within 250 km, and the title says so.
function sightStrip(c) {
  const m = new Date().getMonth() + 1;
  const all = !C.SEE ? [] : Object.keys(C.PH).map(id => C.LM[id]).filter(L => { const s = C.SEE[L?.id]; return s && !s[2].includes('x') && (!s[3] || closedIn([s[3], s[4]], m)) && !been(L.id); }).map(L => [L, hav(c, L)]).filter(x => x[1] <= 250).sort((a, b) => a[1] - b[1]), near = all.filter(x => x[1] <= 100), ls = (near.length ? near : all).slice(0, 8);
  return !ls.length ? '' : `<h3 style="margin:20px 0 0">${near.length ? 'Beautiful places near here' : 'Worth a longer drive'}</h3><div class="strip">${ls.map(([L, d]) => `<button data-lm="${L.id}">${shot(L, `{name}<small>${kmTxt(d)} away</small>`)}</button>`).join('')}</div>`;
}
let tf = new Set(), tbest = false, tscroll = 0, tseq = 0;
// A searched place is named in the title; its name sits in its own element so translations swap the words around it.
const nearTitle = (at, c) => `<h2>${at?.name ? `Sleep spots near <span>${esc(at.name)}</span>` : `Sleep spots near ${at && !at.self ? 'there' : me && (c === me || at?.self) ? 'you' : 'here'}`}</h2>`;
async function openTonight(at) {
  const c = at || here(), R = at?.r || 80, seq = ++tseq; draft = null; selKey = null; setSel();
  // A plain-words ask from the search bar arrives with its filters; they apply once, then the chips take over.
  if (at?.f) { tf = new Set(at.f.filter(f => f !== 'best')); tbest = at.f.includes('best'); delete at.f; }
  openSheet(`${nearTitle(at, c)}<p class="small muted" style="margin:4px 0 8px" id="tLoad">Loading places…</p>`);
  // On a weak signal one piece of the map can hang for ever: after 5 seconds the places already here answer.
  let full = false; const places = loadAround(c.lat, c.lon, 1).then(() => { full = true; });
  // The sheet shows first (within a frame of the tap), then the list is built: places, the country (it names its overnight rule) and a paint.
  await Promise.all([Promise.race([places, new Promise(r => setTimeout(r, 5000))]), countriesReady.catch(() => {}), new Promise(r => setTimeout(r)), Promise.race([Promise.all([C.photos, reportsIn({s: c.lat - R / 111, n: c.lat + R / 111, w: c.lon - R / 111 / Math.cos(c.lat * rad), e: c.lon + R / 111 / Math.cos(c.lat * rad)}).catch(() => {})]), new Promise(r => setTimeout(r, 300))])]);
  if (!full && ![...POI.values()].some(p => C.TYPES[p.t]?.group === 'sleep' && hav(c, p) <= R)) await places;
  // Place tiles read before the service worker took over were never saved: save them now, so the next answer works offline too.
  window.caches?.open('still-tiles').then(t => tiles.forEach((v, id) => Array.isArray(v) && t.match('data/t/' + id + '.json').then(h => h || t.add('data/t/' + id + '.json')))).catch(() => {});
  // Closed with Back, another screen opened, or a newer list asked for (a town searched while the last one loaded): this answer is stale.
  if (seq !== tseq || !sheet.classList.contains('on') || !$('tLoad')) return;
  const near = [...POI.values(), ...userPois()].filter(p => C.TYPES[p.t]?.group === 'sleep' && !NOGO.has(overnightOf(p)) && hav(c, p) <= R);
  const all = near.filter(p => !noFit(p)).map(p => [p, hav(c, p)]), tooBig = near.length - all.length;
  const fl = TFILTERS.filter(f => tf.has(f[0])), mon = new Date().getMonth();
  const winter = mon >= 10 || mon <= 2, sea = p => (closedNow(p) ? 500 : openIn(p) === -1 ? 15 : winter && allYear(p) ? -8 : 0) + (p.g?._dir ? 12 : 0); // unconfirmed listings after confirmed ones
  // Places that more sources agree on come first: each agreeing source is worth 4 km, a top spot 15 km more.
  // A great view is worth 6 km; with the view filter on, the view itself leads (best view = 25 km closer).
  tst = taste();
  // Each place is scored once (not on every comparison of the sort), so the list answers within a frame on a slow phone.
  // Free nights are what most van travellers look for (Josef, 2026-12-20): a free place counts 5 km closer, 8 km with toilets.
  const freeK = p => feeInfo(p)[0] === 'free' ? (hasWc(p.g || {}) ? 8 : 5) : 0;
  // A night within 15 km of a must-see counts 12 km closer, of a smaller gem 8 km: the trip is the places, not the car parks.
  const sightK = p => { const s = sightNear(p); return s ? (s[1] === 1 ? 12 : 8) : 0; };
  // A place abroad across the sea (Copenhagen seen from Malmö) counts 40 km further: a toll bridge or a ferry lies between.
  const cc = countryAt(c.lat, c.lon), home = p => !cc || (p._cc ||= countryAt(p.lat, p.lon)) === cc, wet = overWater(c, R);
  const rank = ([p, d]) => d + (wet(p) && !home(p) ? 40 : 0) + nightK(p) - freeK(p) - sightK(p) - freshOf(p)[2] / 6 + sea(p) - (fits(p) ? 10 : 0) - crossOf(p).length * 4 - (isTop(p) ? 15 : 0) - (tf.has('view') ? viewS(p) / 4 : viewS(p) >= GEM ? 6 : 0);
  const rows = all.filter(([p]) => fl.every(f => f[2](p.g || {}, p)) && (!tbest || isTop(p))).map(x => [x, rank(x)]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
  const bet = bestBet(rows, home, wet), list = rows.length ? [bet, ...rows.filter(x => x !== bet).slice(0, 49)] : [];
  // An empty list says which single filter to turn off, and how many places that brings back.
  const ok = (p, skip) => fl.every(f => f === skip || f[2](p.g || {}, p)) && (skip === 'best' || !tbest || isTop(p));
  // Verified alone and nothing verified here: say so plainly and offer every place, rather than a list of filters to turn off.
  const nver = all.filter(([p]) => tierOf(p)[0] === 'verified').length, onlyVer = fl.length === 1 && tf.has('ver') && !tbest && !nver;
  const relax = list.length ? [] : onlyVer ? (all.length ? [['all', 'All places', all.length]] : []) : [...fl, ...(tbest ? ['best'] : [])].map(f => [f === 'best' ? 'best' : f[0], f === 'best' ? 'Top spots' : f[1], all.filter(([p]) => ok(p, f)).length]).filter(x => x[2]);
  if (!list.length && fl.length + tbest > 1 && all.length) relax.push(['all', 'All filters', all.length]);
  // The sun coast mission sits after the first three places, so the answer to "where tonight" always comes first.
  const mis = inSunCoast(c) && sunMission() ? `<li style="padding:10px 0">${sunMission()}</li>` : '';
  window.StillMetrics?.country(cc); if (!list.length) window.StillMetrics?.hit('tonight-empty');
  const bed = at && !at.self ? null : bedNow();
  const around = `${sightStrip(c)}${cc && C.RULES[cc] ? `<p class="small" style="margin:14px 0 0"><b>${esc(cc)}:</b> ${esc(C.RULES[cc].short)}</p>` : ''}<div id="akeep"></div>`;
  openSheet(`${nearTitle(at, c)}<p class="small muted" style="margin:4px 0 8px"><span>${all.length} within ${R} km${cc && !C.RULES[cc] ? ' in ' + esc(cc) + ' and around' : ''}.</span> ${nver ? `<span>${nver} of them verified.</span> ` : ''}${me ? '' : '<span>Tap the location button to search around you.</span>'}</p>
    <div class="seg" id="tfil"><button data-f="best" class="${tbest ? 'on' : ''}" aria-pressed="${tbest}">Top spots</button>${TFILTERS.map(([id, l]) => `<button data-f="${id}" class="${tf.has(id) ? 'on' : ''}" aria-pressed="${tf.has(id)}">${l}</button>`).join('')}</div>
    ${bed ? `<div class="card ask"><p><span>You sleep here tonight:</span> <b translate="no">${esc(bed.name)}</b></p><div class="folds"><button class="fold" id="tPark">Which way to park tonight</button><button class="fold" id="tLevel">Level the van</button><button class="fold" id="tStay">How long can we stay?</button><button class="fold" id="tMove">Asked to move?</button></div></div>` : ''}${list.length ? pickCard(...list[0]) : ''}<ul class="list">${list.slice(1).map(([p, d], i) => { const T = C.TYPES[p.t]; const fs = rowFacts(p, i < 2); return `${i === 2 ? mis : ''}${i === 3 ? `<li style="padding-bottom:16px">${around}</li>` : ''}<li><button data-k="${esc(p.k)}">${typeIcon(p.t)}<span><b>${isTop(p) ? '<span style="color:var(--gold)">★</span> ' : ''}${nameHtml(p)}</b><small>${tierOf(p)[0] === 'unchecked' ? '' : TIERCHIP(p) + ' · '}<span>${esc(T.label)}</span>${fs ? ' · ' + fs : ''}</small></span><span class="km">${kmTxt(d)}</span></button></li>`; }).join('') || (list.length ? '' : '<li class="muted" style="padding:12px 0">' + (relax.length ? `${onlyVer ? 'No place here is verified yet. Check in where you sleep and it will be.' : 'No place matches every filter. Turn one off:'}<div class="seg" id="relax" style="margin-top:8px">${relax.map(([f, l, n]) => `<button data-f="${f}">${esc(l)} <span>· ${n}</span></button>`).join('')}</div>` : (tbest && !fl.length ? 'No top spot here yet. A top spot needs three sources that agree, one of them a traveller who stayed. Check in where you sleep to make one.' : 'Nothing matches. Remove a filter, or add a spot you know.')) + '</li>')}${list.length <= 3 ? mis : ''}</ul>${list.length <= 4 ? around : ''}${tooBig ? `<p class="small muted">${tooBig} more are hidden because their length or height limit is below your vehicle.</p>` : ''}<p class="small muted">Missing something? <button class="link" id="tfb">Tell us</button></p>`);
  sheet.querySelectorAll('[data-lm]').forEach(b => b.onclick = () => { const L = C.LM[b.dataset.lm]; flyTo(L.lon, L.lat, 9); drill(); openLandmark(L.id); });
  if (bed) $('tPark').onclick = () => { drill(); openPark(bed); };
  if (bed) $('tLevel').onclick = () => { drill(); openLevel(bed); };
  if (bed) $('tStay').onclick = () => { drill(); openStay(bed); };
  if (bed) $('tMove').onclick = () => { drill(); openMove(); };
  if (list.length) navSafe(list[0][0]);
  // The rest arrived after all: the whole list, unless this one is already in use.
  if (!full) { let used = false; sheet.addEventListener('pointerdown', () => { used = true; }, {once: true}); places.then(() => !used && seq === tseq && sheet.classList.contains('on') && $('tfil') && !sheetStack.length && openTonight(at)); }
  if (navigator.serviceWorker?.controller) Promise.all([need('been'), need('keep')]).then(ok => ok.every(Boolean) && offerArea(c, at?.name)); // been.js brings the line's words
  $('tfb').onclick = () => feedback('tonight');
  if ($('relax')) $('relax').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.f === 'best' || b.dataset.f === 'all') tbest = false; if (b.dataset.f === 'all') tf.clear(); else tf.delete(b.dataset.f); openTonight(at); };
  // Filters are one row that scrolls sideways, so places show first; it keeps its scroll when a filter is tapped.
  $('tfil').scrollLeft = tscroll;
  $('tfil').onclick = e => { const b = e.target.closest('button'); if (!b) return; tscroll = $('tfil').scrollLeft; if (b.dataset.f === 'best') tbest = !tbest; else tf.has(b.dataset.f) ? tf.delete(b.dataset.f) : tf.add(b.dataset.f); openTonight(at); };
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

// ----- sky tonight: darkness, cloud, moon and aurora chance (MET Norway + NOAA Kp, both free) -----
let kpP = null;
const kpForecast = () => kpP ||= fetch('https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json').then(r => r.ok ? r.json() : []).then(rows => rows.map(r => Array.isArray(r) ? {t: r[0], kp: +r[1]} : {t: r.time_tag, kp: +r.kp}).filter(r => r.t && !isNaN(r.kp)).map(r => ({t: Date.parse(r.t.replace(' ', 'T') + (/Z|[+-]\d\d:?\d\d$/.test(r.t) ? '' : 'Z')), kp: r.kp}))).catch(() => { kpP = null; return []; });
const moonLit = t => { const age = ((t / 864e5 - 10962.7604) % 29.530589 + 29.530589) % 29.530589; return (1 - Math.cos(2 * Math.PI * age / 29.530589)) / 2; };
// Rough equatorward edge of a visible aurora in northern Europe, in geographic latitude.
const auroraLat = kp => 67 - 2.1 * kp;
// How it shows at a latitude: 0 not at all, 1 low in the north, 2 high.
const auroraAt = (lat, kp) => kp == null || lat < auroraLat(kp) - 1 ? 0 : lat < auroraLat(kp) + 2 ? 1 : 2;
async function sky(lat, lon) {
  const [w, kp] = await Promise.all([StillWx.hourly(lat, lon), kpForecast()]);
  const h = w; if (!h) return '';
  const now = Date.now(), night = h.time.map((t, i) => ({t: Date.parse(t + 'Z'), c: h.cloud_cover[i], d: h.is_day[i]})).filter(x => !x.d && x.t > now - 36e5 && x.t < now + 22 * 36e5);
  const runs = []; night.forEach((x, i) => i && x.t - night[i - 1].t <= 36e5 ? runs.at(-1).push(x) : runs.push([x]));
  // Tonight, not the last hours before this morning's dawn (which made a December morning in Faro a "light night").
  const dark = runs.find(r => r.length >= 2 && r.at(-1).t > now + 4 * 36e5) || runs.find(r => r.length >= 2) || [];
  if (dark.length < 2) return `<summary><i style="background:#9ec7ff"></i><span>Light night</span></summary><p class="small muted">The sun barely sets here now: no stars or aurora, but easy late arrivals.</p>`;
  const clear = dark.filter(x => x.c < 40).length / dark.length, moon = moonLit(dark[0].t + dark.length * 18e5);
  const kmax = Math.max(0, ...kp.filter(k => k.t >= dark[0].t - 3 * 36e5 && k.t <= dark.at(-1).t).map(k => k.kp));
  const hrs = t => new Date(t).toLocaleTimeString(undefined, {hour: '2-digit', minute: '2-digit'});
  const aur = !kp.length ? '' : ['', 'possible low on the northern horizon', 'likely overhead or high in the north'][auroraAt(lat, kmax)];
  const good = clear >= .6, tone = aur && good ? '#7cf2a0' : good ? 'var(--gold)' : 'var(--mute)';
  return `<summary><i style="background:${tone}"></i><span>${aur && good ? 'Aurora chance tonight' : good ? 'Clear night for stars' : 'Cloudy night'}</span></summary><p class="small muted"><span>Dark ${hrs(dark[0].t)}–${hrs(dark.at(-1).t + 36e5)}</span> · <span>${Math.round(clear * 100)}% of it clear</span> · <span>moon ${Math.round(moon * 100)}% lit</span>${kp.length ? ` · Kp ${kmax.toFixed(1)}${aur ? `: <span>aurora ${aur}</span>` : ''}` : ''}</p><button class="btn small alt" id="pChase">Find a clear sky nearby</button>`;
}
