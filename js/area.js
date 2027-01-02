// Travel around a country or region, and how long a trip should be. Fetched with js/trip.js, whose trip builder does the planning: an area only
// says which sights come first. Shares the top-level names of js/app.js (classic scripts, one global scope).
// st.area: {name, cc} a country, {name, box: [west, south, east, north]} a region, or {name, lat, lon, km} the land around a point.
const inArea = (a, L) => a.cc ? landOf(L) === a.cc : a.box ? L.lon >= a.box[0] && L.lat >= a.box[1] && L.lon <= a.box[2] && L.lat <= a.box[3] : hav(a, L) <= a.km;
const byCar = L => !C.SEE[L.id]?.[2].includes('x');
const areaSights = a => Object.values(C.LM).filter(L => byCar(L) && inArea(a, L));
const ENOUGH = 3, NEARBY = 150, LONGEST = 21; // fewer sights are no tour; km around a tapped point; days in one area that we recommend at most
const areaName = a => a.cc ? `<span>${esc(a.cc)}</span>` : placeName(a);
// Every country with enough to see, where you are first and then the nearest: [country, its sights].
function lands(at) {
  const by = {}; for (const L of Object.values(C.LM)) if (byCar(L) && landOf(L)) (by[landOf(L)] ||= []).push(L);
  const cc = countryAt(at.lat, at.lon), near = ls => Math.min(...ls.map(L => hav(at, L)));
  return Object.entries(by).filter(([, ls]) => ls.length >= ENOUGH).sort((a, b) => (b[0] === cc) - (a[0] === cc) || near(a[1]) - near(b[1]));
}
// The same as tiles to tap, the first four in sight and the others one tap away.
function landPics(at) {
  const all = lands(at), tile = ([cc, ls]) => { const face = ls.filter(L => C.PH[L.id]).sort((a, b) => sightTier(a) - sightTier(b) || b.name.length - a.name.length)[0] || ls[0]; return `<button data-land="${esc(cc)}">${shot(face, `<b>${esc(cc)}</b><small>${ls.length} places</small>`)}</button>`; };
  return all.length ? `<h3>Travel around a country</h3><div class="pics">${all.slice(0, 4).map(tile).join('')}</div>${all.length > 4 ? `<details class="fold" id="rlands"><summary>All countries</summary><div class="pics">${all.slice(4).map(tile).join('')}</div></details>` : ''}` : '';
}
// What a search finds to travel around: countries by the name on screen, regions by the box the map gives them.
const landHits = q => lands(here()).filter(([cc]) => [cc, window.StillTr?.(cc) || cc].some(n => n.toLowerCase().startsWith(q))).map(([cc]) => ({name: cc, kind: 'Travel around', area: {name: cc, cc}}));
function regionHits(features) {
  return features.filter(f => f.properties.extent && !/^(house|street|locality|district|city|country)$/.test(f.properties.type)).map(f => { const [w, n, e, s] = f.properties.extent, name = f.properties.name; return {name, kind: 'Travel around', area: {name, box: [w, s, e, n]}}; }).filter(x => x.name && areaSights(x.area).length >= ENOUGH);
}
// A tap on the map can mean the point or the land around it, so it is asked once.
function askHere(pt, done) {
  const cc = countryAt(pt.lat, pt.lon), land = lands(pt).find(x => x[0] === cc), near = {name: pt.name, lat: pt.lat, lon: pt.lon, km: NEARBY}, n = areaSights(near).length;
  const ways = [...land ? [[{area: {name: cc, cc}}, `<span>Travel around</span> <span>${esc(cc)}</span>`, `${land[1].length} beautiful places`]] : [], ...n >= ENOUGH ? [[{area: near}, 'Travel around here', `${n} beautiful places within ${NEARBY} km`]] : []];
  if (!ways.length) return done(pt);
  openSheet(`<h2>What do you want to do here?</h2><div class="places" id="rask">${[...ways, [pt, 'Go to this point', '']].map(([, txt, sub], i) => `<button data-i="${i}">${i < ways.length ? ICON.nav : ICON.pin}<span><span>${txt}</span>${sub ? `<small class="muted">${sub}</small>` : ''}</span></button>`).join('')}</div>`);
  $('rask').onclick = e => { const b = e.target.closest('button'); if (b) done([...ways, [pt]][+b.dataset.i][0]); };
}
// ----- how long should it be? -----
// Around an area: the way there, its must-sees at the pace chosen, the way home, and a day in four of that road for what lies along it. To a place: the road and your own stops, and half as many
// days again for the best places on the way. Real road times, like the trip itself. Null where nothing says how long (a round trip with no wishes).
// Gives {n, there, round, back, road, more}: n in all; there, round and back around an area, road to a place, more for places on the way.
let advised = {};
function adviseDays(w) {
  if (!w.from || w.sun || !w.area && !(w.to && w.oneway) && !w.via.length) return null;
  const key = JSON.stringify([w.from, w.oneway && w.to, w.area, w.via, w.dh, w.lf, w.start, S.settings.likes, S.settings.again]);
  if (advised.key !== key) advised = {key, get: advise(w).catch(() => null)}; return advised.get;
}
async function advise(w) {
  await countriesReady.catch(() => {});
  const {from, area, dh} = w, end = w.oneway && w.to || from, mon = new Date(w.start).getMonth() + 1, hrs = {}, own = w.via.map((p, i) => { hrs['via' + i] = p.h || STOPH; return {...p, id: 'via' + i}; });
  const st = {area, hrs, start: w.start}, sights = area ? tripPool(from, MOSTN, dh, mon, end, w.lf, [], 49 - own.length, own, area).filter(L => inArea(area, L)) : []; if (area && !sights.length) return null;
  const table = await roadTable([from, ...own, ...sights, ...end === from ? [] : [end]]); if (!table) return null;
  return onLegs(table, () => {
    if (!area) { let t = []; for (const L of own) t = insertBest(from, t, asStop(L, st), dh, end, w.start) || t; const ds = tripDays(from, t, dh, end, w.start); if (!ds) return null; const more = Math.round(ds.reduce((a, d) => a + d.dh, 0) / dh / 2); return {n: Math.min(MOSTN, Math.max(2, ds.length + more)), road: ds.length, more}; }
    const least = f => Math.min(...sights.map(f).filter(Boolean).map(g => g.h)), way = (least(L => leg(from, L)) + least(L => leg(L, end))) / dh; if (!isFinite(way)) return null;
    const ds = tripDays(from, buildTour(from, Math.ceil(way) + LONGEST, dh, S.settings.likes || [], mon, null, end, w.lf, {st, keep: own, tiers: sights.some(L => sightTier(L) === 1) ? 1 : 2, rest: false}), dh, end, w.start), at = ds?.map(d => d.see.some(L => C.LM[L.id] && inArea(area, L))), there = at?.indexOf(true); if (!(there >= 0)) return null;
    const back = ds.length - 1 - at.lastIndexOf(true), more = Math.round((there + back) / 4); return {n: Math.min(MOSTN, Math.max(2, ds.length + more)), there, round: ds.length - there - back, back, more};
  });
}
const tooFew = (a, n) => a?.there != null && n <= a.there + a.back;
// The line under the number of days. Until the traveller sets the days, they follow what we recommend.
async function paintDays(w, st) {
  const box = $('rtip'), get = box && adviseDays(w); if (!get) return;
  box.innerHTML = 'Working out how long you need…'; const a = await get; if ($('rtip') !== box) return; if (!a) { box.innerHTML = ''; return; }
  const set = () => { w.n = a.n; $('rdays').value = a.n; $('rdays').nextElementSibling.disabled = a.n >= MOSTN; $('rdays').previousElementSibling.disabled = a.n <= 2; if (!st.plan) { $('rgo').textContent = `Plan my ${a.n} days`; st.pick = null; saveTrip(st); } };
  if (w.auto && w.n !== a.n) set();
  const why = a.road ? a.more ? `${a.road} for the road and your stops, ${a.more} for the best places on the way.` : '' : a.there || a.back ? [a.there && `${a.there} to get there`, `${a.round} in the area`, a.back && `${a.back} to get home`, a.more && `${a.more} for places on the way`].filter(Boolean).map(x => `<span>${x}</span>`).join(', ') + '.' : '';
  box.innerHTML = `${tooFew(a, w.n) ? `<span class="warn">Too few: getting there ${a.back ? 'and home ' : ''}takes ${a.there + a.back} days.</span> ` : ''}<span>We recommend ${a.n} days.</span>${why ? ` <span>${why}</span>` : ''}${w.n === a.n ? '' : ` <button class="link" id="radv">Use ${a.n} days</button>`}`;
  if ($('radv')) $('radv').onclick = () => { w.auto = true; set(); paintDays(w, st); };
}
