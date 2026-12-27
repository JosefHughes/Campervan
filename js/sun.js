// Chase the sun, fetched with js/trip.js: a trip whose every day goes to the sunniest place within that day's drive. The forecast is
// ECMWF's ensemble, 50 forecasts for the next 15 days, worked up each morning by tools/sun.py. No day is ever filled with an average:
// where the forecast does not reach, the plan says so. The result is an ordinary trip (places in order, hours at each), so nights,
// ferries, the light, the guide and offline all work as on any other.
let cast = null; // {t: when it was read, run, days, at(place, date) -> {i: days after the run, sun: h, odds: 0-1, rain: mm, temp: °C} or null}
async function sunCast() {
  if (cast && Date.now() - cast.t < 18e5) return cast;
  try {
    const o = await (await fetch(API ? `${API}/sun` : 'https://raw.githubusercontent.com/JosefHughes/campervan/weather/sun.json', {signal: AbortSignal.timeout(15000)})).json(), n = (k, i, c) => o[k][i].charCodeAt(c) - 35;
    if (o.sun?.length === o.days) cast = {t: Date.now(), run: o.run, days: o.days, at(p, date) {
      const i = daysTo(o.run, date), y = Math.round((o.lat - p.lat) / o.step), x = Math.round((p.lon - o.lon) / o.step), c = y * o.nx + x;
      return i < 0 || i >= o.days || y < 0 || y >= o.ny || x < 0 || x >= o.nx || n('sun', i, c) < 0 ? null : {i, sun: n('sun', i, c) / 2, odds: n('odds', i, c) / 20, rain: n('rain', i, c) / 2, temp: n('temp', i, c) * 2 - 34};
    }};
  } catch (e) {}
  return cast;
}
const daysTo = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
// Hours from sunrise to sunset.
const dayLong = (lat, date) => { const d = 23.44 * Math.sin((daysTo(date.slice(0, 4) + '-01-01', date) - 80) * 2 * Math.PI / 365.25) * rad, x = (Math.sin(-.833 * rad) - Math.sin(lat * rad) * Math.sin(d)) / (Math.cos(lat * rad) * Math.cos(d)); return 24 / Math.PI * Math.acos(Math.max(-1, Math.min(1, x))); };
// How far each day of the forecast is worth following, days 0 to 14: 17 past runs against the cloud reported by 204 weather stations
// (2025). The sunniest tenth of the map really was clearer up to a week ahead, a little to day 11, and by chance after that.
const SKILL = [1, 1, 1, .95, .9, .8, .65, .6, .45, .4, .4, .25, .1, .1, .1], HINT = 8;
// What a day at a place is worth, in hours of sun: the expected hours (at most 14 count, nobody is out all midsummer night), more when
// a sunny day is likely, less for rain. An hour at the wheel has to earn over half an hour of sun.
const sunWorth = (c, lat, date) => c ? SKILL[c.i] * (c.sun * Math.min(1, 14 / Math.max(1, dayLong(lat, date))) + 3 * c.odds - .3 * Math.min(10, c.rain)) : 0, WHEEL = .6;
// Days a drive takes: one more is spent on the road for each day's hours it is over (js/trip.js lets the last bit run 10% long).
const sunTakes = (h, dh) => 1 + Math.max(0, Math.ceil((h - Math.min(6, dh * 1.1)) / dh - 1e-9));
// The best way through n days, tried day by day over every place at once: from each place reached so far, stay (a little less each day) or drive on, keeping the
// best few ways to each place each evening. A drive over the day's hours takes more days. at: the place of each day already behind.
// go(a, b) = hours by road or null. Gives ways {v, days: [place or null], h: hours driven on each day of arrival, last: hours home}, best first.
function chase({from, end, n, dh, start, pool, must = [], at = []}, go, keep) {
  const dates = Array.from({length: n}, (_, d) => addDays(start, d)), takes = h => sunTakes(h, dh);
  const N = pool.map(L => ({L, home: go(L, end), like: Math.min(3, asStop(L).val / 10) + (must.includes(L.id) ? 60 : 0), sun: dates.map(d => sunWorth(cast?.at(L, d), L.lat, d))}));
  const roads = new Map(), near = a => { if (!roads.has(a)) roads.set(a, N.map(b => ({b, h: b === a ? 0 : go(a ? a.L : from, b.L)})).filter(x => x.h != null && takes(x.h) <= 3)); return roads.get(a); };
  const eve = Array.from({length: n + 1}, () => new Map()), done = []; eve[0].set(null, [{v: 0, count: 0}]);
  const been = (s, b) => { for (; s; s = s.was) if (s.b === b) return true; return false; };
  for (let d = 0; d < n; d++) for (const [a, ways] of eve[d]) for (const {b, h} of near(a)) {
    const k = takes(h), e = d + k - 1, left = n - 1 - e; if (left < 0 || b.home == null || takes(b.home) > left && !(left === 0 && h - (k - 1) * dh + b.home <= dh)) continue;
    let ok = true; for (let x = d; x <= e; x++) if (x < at.length && at[x] !== (x === e ? b.L.id : null)) ok = false; if (!ok) continue;
    for (const s of ways) {
      const stay = a === b; if (!stay && (s.count >= 22 || been(s, b))) continue; // 22 places: the most one road request can carry
      const w = {b, was: s, e, h, count: s.count + !stay, days: stay ? s.days + 1 : 1, v: s.v + b.sun[e] + (stay ? -.7 * s.days : b.like - WHEEL * h)}, home = left === 0 || takes(b.home) === left;
      if (home) done.push({...w, v: w.v - WHEEL * b.home, last: left === 0});
      if (left === 0) continue; const l = eve[e + 1].get(b) || []; if (l.length === keep && l.at(-1).v >= w.v) continue;
      eve[e + 1].set(b, [...l, w].sort((x, y) => y.v - x.v).slice(0, keep));
    }
  }
  return done.sort((a, b) => b.v - a.v).slice(0, 2000).map(w => { const days = Array(n).fill(null), hs = []; for (let s = w; s.b; s = s.was) { days[s.e] = s.b.L; hs[s.e] = s.h; } return {v: w.v, days, h: hs, home: w.b.home, last: w.last}; });
}
// A way as a trip: its places in order and the hours at each that make js/trip.js's days come out the same.
function sunHours({days, h, home, last}, dh) {
  const hrs = {}, ids = [];
  days.forEach((L, d) => { if (!L) return; if (ids.at(-1) !== L.id) { ids.push(L.id); hrs[L.id] = (sunTakes(h[d], dh) - 1) * dh - h[d]; } hrs[L.id] += DAYH; });
  if (last) hrs[ids.at(-1)] -= Math.max(home, 1) + .1; // the drive home the same day
  for (const id of ids) hrs[id] = Math.max(1, Math.floor(hrs[id] * 10) / 10);
  return {ids, hrs};
}
// Plans a trip: first with rough road times over every sight in reach, then on real roads between the best 49 of them, without long
// ferries unless they are wanted. how 'sun' also keeps today's place. Gives {tour, fr, hrs, v}; tour is undefined when nothing fits.
async function sunTour(st, from, end, mon, how) {
  const {n, dh, start} = st, off = daysTo(start, today()), at = (st.at || []).slice(0, Math.max(0, how === 'sun' && off >= 0 ? off + 1 : off)), must = [...st.must || [], ...at.filter(Boolean)];
  const own = must.map(id => sightOf(st, id)).filter(Boolean), arg = {from, end, n, dh, start, must: st.must || [], at};
  const all = [...new Set([...own, ...tripPool(from, n, dh, mon, end, st.lf, st.no, 999)])], rough = (a, b) => hav(a, b) * 1.3 / KMH, first = chase({...arg, pool: all}, rough, 2);
  const pool = new Set(own); for (const w of first) { if (pool.size > 47) break; w.days.forEach(L => L && pool.size < 49 && pool.add(L)); }
  if (!pool.size) return {};
  await fetchLegs([from, ...pool, ...end === from ? [] : [end]]); if (!legs) return {};
  for (let k = 0; k < 5; k++) {
    const w = chase({...arg, pool: [...pool]}, (a, b) => leg(a, b)?.h, 6)[0]; if (!w) return {};
    const {ids, hrs} = sunHours(w, dh), stops = [from, ...ids.map(id => sightOf(st, id)), end], fr = await ferriesOn(stops) || [], long = st.lf ? [] : fr.filter(f => f[2] > LONGF && !own.includes(stops[f[0]]) && !own.includes(stops[f[0] + 1]));
    if (!long.length) return {tour: ids.map(id => asStop(sightOf(st, id), {hrs})), fr, hrs, v: w.v};
    for (const [i] of long) { const a = legs.ids.get(stops[i]), b = legs.ids.get(stops[i + 1]); legs.h[a][b] = legs.h[b][a] = null; }
  }
  return {};
}

// ----- a sun trip on screen -----
const sunIcon = (c, lat, date) => { const up = dayLong(lat, date), x = c.sun / Math.max(1, up); return wxIcon(x >= .55 ? 'sun' : x >= .25 ? 'part' : c.rain >= 1 ? c.temp <= 1 ? 'snow' : 'rain' : 'cloud'); };
const sunDate = d => `<span translate="no">${new Date(d + 'T12:00').toLocaleDateString(document.documentElement.lang || 'en', {weekday: 'short', day: 'numeric', month: 'short'})}</span>`;
// What a day's row says of its weather (a millimetre of rain is about a centimetre of snow); for a day the forecast does not reach, when it will.
function castTxt(c, date) {
  if (!c) return date > today() ? `<span>No forecast for this day yet. It comes on</span> ${sunDate(addDays(date, 1 - (cast?.days || 15)))}` : '';
  return `<span>${Math.round(c.sun)} h sun</span>, <span>${c.rain < 1 ? 'dry' : c.temp <= 1 ? Math.round(c.rain) + ' cm snow' : c.rain.toFixed(1) + ' mm rain'}</span>, ${c.temp}°${c.i ? ` · <span>${Math.round(c.odds * 20) * 5}% chance of a sunny day</span>` : ''}`;
}
// The whole trip at a glance, a week to a row, and what the chase wins over staying where you start.
function sunStrip(st, where) {
  const ds = where.map((p, i) => { const date = addDays(st.start, i); return {date, c: cast?.at(p, date), lat: p.lat, home: cast?.at(st.from, date)}; }), sum = f => Math.round(ds.reduce((a, d) => a + (d.c ? f(d) : 0), 0));
  const all = sum(d => d.c.sun), more = ds.every(d => !d.c || d.home) ? all - sum(d => d.home.sun) : 0; if (!ds.some(d => d.c)) return '';
  return `<div class="suns">${ds.map(({date, c, lat}, i) => `<button data-sun="${i}"${!c || c.i >= HINT ? ' class="far"' : ''}><small translate="no">${new Date(date + 'T12:00').toLocaleDateString(document.documentElement.lang || 'en', {weekday: 'short'})}</small>${c ? sunIcon(c, lat, date) : '<i></i>'}<b>${c ? Math.round(c.sun) + ' h' : '–'}</b></button>`).join('')}</div>
    <p class="small" style="margin:10px 0 0"><b>${all} h of sun</b>${more >= 2 && !st.oneway ? `, <span>${more} h more than staying where you start</span>` : ''}</p>${ds.some(d => !d.c || d.c.i >= HINT) ? '<p class="small muted" style="margin:4px 0 0">Faint days are an early hint. The forecast firms up as they come closer.</p>' : ''}`;
}
// A newer forecast may know a sunnier way for the days ahead. It is offered, never taken unasked, and today's place stays.
async function sunNews(st) {
  const box = $('rsun'); if (!box || !st.at || !cast || cast.run <= st.cast || daysTo(st.start, today()) >= st.n - 2) return;
  const was = legs, mon = +st.start.slice(5, 7), end = tripEnds(st)[1], t = await sunTour(st, st.from, end, mon, 'sun'), go = (a, b) => leg(a, b)?.h;
  const now = t.tour && chase({from: st.from, end, n: st.n, dh: st.dh, start: st.start, pool: st.pick.map(id => sightOf(st, id)).filter(L => legs.ids.has(L)), must: st.must || [], at: st.at}, go, 1)[0]; legs = was;
  if (!now || t.v < now.v + 3) { if (t.tour && now) { st.cast = cast.run; saveTrip(st); } return; }
  if (!box.isConnected) return;
  box.innerHTML = `<div class="card" style="margin-top:14px;padding:14px"><b>The forecast has changed.</b><p class="small muted" style="margin:4px 0 10px">Another way through the days ahead gets more sun.</p><button class="btn small" id="tSun">Follow the sun</button></div>`;
  $('tSun').onclick = () => tweak(st, () => {}, 'sun');
}
