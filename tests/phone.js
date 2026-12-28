// A phone with every outside service answered by a realistic fake, shared by personas.js and journeys.js.
const BASE = process.env.BASE || 'http://localhost:8765/';
const days = n => Array.from({ length: n }, (_, i) => new Date(Date.now() + i * 864e5).toISOString().slice(0, 10));
function meteo(u) {
  const q = new URL(u).searchParams, lats = (q.get('latitude') || '0').split(','), n = +(q.get('forecast_days') || 3);
  const one = (lat, i) => q.get('hourly')
    ? { hourly: { time: Array.from({ length: 48 }, (_, h) => new Date(Date.now() + h * 36e5).toISOString().slice(0, 13) + ':00'), cloud_cover: Array(48).fill(20), is_day: Array.from({ length: 48 }, (_, h) => +(h % 24 > 7 && h % 24 < 16)) } }
    : { daily: { time: days(n), temperature_2m_min: Array(n).fill(-2), temperature_2m_max: Array(n).fill(6), precipitation_sum: Array(n).fill(0.4), wind_speed_10m_max: Array(n).fill(6), wind_gusts_10m_max: Array(n).fill(11), sunrise: days(n).map(d => d + 'T08:30'), sunset: days(n).map(d => d + 'T15:10'), sunshine_duration: Array.from({ length: n }, (_, d) => 3600 * ((i * 7 + d * 3) % 9)) } };
  return lats.length > 1 ? lats.map(one) : one(lats[0], 0);
}
// The sun forecast (/api/sun, tools/sun.py): ten days of sunny patches that move on each day, then little sun anywhere.
const sky = () => { const ny = 74, nx = 89, all = f => Array.from({ length: 15 }, (_, d) => { let s = ''; for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) s += String.fromCharCode(35 + f((x * 7 + y * 5 + d * 11) % 40 < 20 && d < 10)); return s; });
  return { run: days(1)[0], days: 15, lat: 71.5, lon: -11, step: .5, ny, nx, sun: all(v => v ? 16 : 3), odds: all(v => v ? 16 : 2), rain: all(v => v ? 0 : 9), temp: all(v => v ? 24 : 16) }; };
// MET Norway as our Worker trims it (/api/wx): hourly for 60 h, then every 6 h to 9 days.
function met() {
  const t0 = Math.floor(Date.now() / 36e5) * 36e5, o = { t0, t: [], T: [], c: [], w: [], g: [], d: [], p: [] };
  for (let h = 0; h <= 216; h += h < 60 ? 1 : 6) { o.t.push(h); o.T.push(h % 24 < 12 ? -2 : 6); o.c.push(20); o.w.push(6); o.g.push(11); o.d.push(220); o.p.push(0.1); }
  return o;
}
function osrm(u) {
  const pts = new URL(u).pathname.split('/').pop().split(';').map(s => s.split(',').map(Number)), coords = [];
  for (let k = 1; k < pts.length; k++) for (let i = 0; i <= 60; i++) coords.push([pts[k - 1][0] + (pts[k][0] - pts[k - 1][0]) * i / 60, pts[k - 1][1] + (pts[k][1] - pts[k - 1][1]) * i / 60 + Math.sin(i / 9) * .05]);
  const km = coords.reduce((a, c, i) => i ? a + Math.hypot((c[0] - coords[i - 1][0]) * 55, (c[1] - coords[i - 1][1]) * 111) : 0, 0) * 1.15;
  return { routes: [{ geometry: { type: 'LineString', coordinates: coords }, distance: km * 1000, duration: km / 75 * 3600 }] };
}
// OSRM table: road km about 1.25 x the line at 80 km/h.
const table = u => { const ps = decodeURIComponent(new URL(u).pathname.split('/').pop()).split(';').map(x => x.split(',').map(Number)), d = (a, b) => Math.hypot((a[0] - b[0]) * 111 * Math.cos(a[1] * Math.PI / 180), (a[1] - b[1]) * 111) * 1.25;
  return { code: 'Ok', distances: ps.map(a => ps.map(b => d(a, b) * 1000)), durations: ps.map(a => ps.map(b => d(a, b) / 80 * 3600)) }; };
const PLACES = { montpellier: [43.61, 3.88, 'Montpellier', 'Occitania', 'France'], lofoten: [68.2, 13.6, 'Lofoten', 'Nordland', 'Norway'], 'gotland': [57.5, 18.5, 'Gotland', 'Gotland', 'Sweden'], berlin: [52.52, 13.405, 'Berlin', 'Berlin', 'Germany'] };
const photon = u => { const q = new URL(u).searchParams.get('q').toLowerCase(), hit = Object.entries(PLACES).filter(([k]) => k.startsWith(q.slice(0, 5))); return { features: hit.map(([, [lat, lon, name, state, country]]) => ({ geometry: { coordinates: [lon, lat] }, properties: { name, state, country, type: 'city' } })) }; };

async function phone(browser, device, { at, locale = 'en-GB', url = '', base = BASE }) {
  // One pixel per CSS pixel: every size measured is the same, and a machine without a graphics card draws the map 7 times faster.
  const ctx = await browser.newContext({ ...device, deviceScaleFactor: 1, locale, geolocation: { latitude: at[0], longitude: at[1] }, permissions: ['geolocation'] });
  const posts = [];
  await ctx.route(/\/api\/wx\?/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(met()) }));
  await ctx.route(u => !u.href.startsWith(base), r => {
    const u = r.request().url(), json = b => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(b) });
    if (u.includes('ntfy.sh')) { if (r.request().method() === 'POST') posts.push(JSON.parse(r.request().postData() || '{}')); return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: '' }); }
    if (u.includes('open-meteo')) return json(meteo(u));
    if (u.includes('/table/v1/')) return json(table(u));
    if (u.includes('project-osrm')) return json(osrm(u));
    if (u.includes('photon')) return json(photon(u));
    if (u.includes('swpc.noaa')) return json(Array.from({ length: 24 }, (_, i) => ({ time_tag: new Date((Math.floor(Date.now() / 108e5) + i) * 108e5).toISOString().slice(0, 19), kp: 4 })));
    return r.abort();
  });
  // Our own server (worker/index.js) passes routing and search through and takes shared posts.
  await ctx.route(base + 'api/**', r => {
    const u = r.request().url(), json = b => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
    if (/\/api\/(post|m)$/.test(u) && r.request().method() === 'POST') { posts.push(JSON.parse(r.request().postData() || '{}')); return json({ id: 'w' + posts.length }); }
    if (u.includes('/api/route/')) return json(osrm(u));
    if (u.includes('/api/table/')) return json(table(u));
    if (u.includes('/api/ferry/')) return json(osrm(u));
    if (u.includes('/api/geo')) return json(photon(u));
    if (u.includes('/api/rev')) return json({ features: [{ properties: { osm_key: 'place', name: 'Svolvær' } }] });
    if (u.includes('/api/posts')) return r.fulfill({ status: 200, body: '' });
    if (u.endsWith('/api/sun')) return json(sky());
    if (u.includes('/api/wx')) return r.fallback();
    return r.fulfill({ status: 404, body: '{}' });
  });
  const page = await ctx.newPage(); page.errors = []; page.posts = posts; page.taps = 0;
  page.on('pageerror', e => page.errors.push(e.message));
  page.on('console', m => /Content Security Policy/.test(m.text()) && page.errors.push(m.text()));
  await page.goto(base + url); await page.waitForSelector('#modal.on', { timeout: 10000 });
  return { ctx, page };
}
// English left on screen for a traveller who picked language l: any phrase its tables translate but the screen still shows
// in English (numbers and country names swapped for # and %), and English words that language never uses.
// Spot names, landmarks, credits and anything marked translate=no are skipped.
function englishIn(l) {
  const words = s => s.toLowerCase().match(/[a-z']{4,}/g) || [];
  const { dict, countries } = require('./words.js')(l), en = new Set(), own = new Set();
  for (const [k, v] of Object.entries(dict)) { words(k).forEach(w => en.add(w)); words(String(v)).forEach(w => own.add(w)); }
  const arg = [[...en].filter(w => !own.has(w)), Object.keys(dict).filter(k => dict[k] !== k), Object.keys(countries), Object.keys(countries).filter(c => countries[c] !== c)];
  return page => page.evaluate(([EN, KEYS, CN, CX]) => {
    const S = new Set(EN), K = new Set(KEYS), out = [], bad = t => { const ws = t.toLowerCase().match(/[a-z']{4,}/g) || [], hit = ws.filter(w => S.has(w)).length;
      return K.has(t.replace(/(?<!\w)-?\d+(?:[.,]\d+)?|\d+(?:[.,]\d+)?/g, '#').replace(new RegExp(`\\b(${CN.join('|')})\\b`, 'g'), '%')) || hit >= 2 || (hit && ws.length === 1) || t === 'and' || CX.includes(t); };
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) { const t = n.nodeValue.trim(), el = n.parentElement; if (t && el.offsetParent && !el.closest('.maplibregl-ctrl-attrib,[lang=en],[translate=no],[data-k] b,#sheet h2,.stop') && bad(t)) out.push(t.slice(0, 70)); }
    for (const e of document.querySelectorAll('[placeholder],[aria-label]')) for (const a of ['placeholder', 'aria-label']) { const t = e.getAttribute(a); if (t && e.offsetParent && bad(t)) out.push(`${a}="${t.slice(0, 60)}"`); }
    return out; }, arg);
}
// Text a traveller who picked language l sees exactly as the English traveller saw it on the same screen (en: everything shown,
// to compare against). Catches English no phrase table knows, like a label never added to js/lang. Words the language itself
// uses (any word of its own phrase table's translations and country names), numbers with units and the app's name are fine.
function sameAsEnglish(l) {
  let own = [];
  if (l !== 'en') { const t = require('./words.js')(l); own = [...Object.values(t.dict).map(String), ...Object.values(t.countries)]; }
  return (page, en = []) => page.evaluate(([EN, OWN]) => {
    const O = new Set(OWN.flatMap(o => o.toLowerCase().match(/\p{L}{2,}/gu) || [])), out = new Set(); // every word this language itself uses
    const words = t => (t.replace(/\b(km|mm|cm|kg|m\/s|XP|Kp|min|kWh|SEK|NOK|DKK|EUR|Stillspot)\b/g, '').toLowerCase().match(/\p{L}{2,}/gu) || []);
    const add = t => { t = t.trim(); if (t && (EN.length ? EN.includes(t) && words(t).some(w => !O.has(w)) : words(t).length)) out.add(t); };
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) { const el = n.parentElement; if (el.offsetParent && !el.closest('.maplibregl-ctrl-attrib,body [lang=en],[translate=no],[data-k] b,#sheet h2,.stop')) add(n.nodeValue); }
    for (const e of document.querySelectorAll('[placeholder],[aria-label]')) if (e.offsetParent && !e.closest('[translate=no]')) ['placeholder', 'aria-label'].forEach(a => e.getAttribute(a) && add(e.getAttribute(a)));
    return [...out]; }, [en, own]);
}
module.exports = { phone, englishIn, sameAsEnglish, BASE };
