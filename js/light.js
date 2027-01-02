// A trip day by the clock and the light, fetched with js/trip.js: when to leave so the places are seen in daylight, when you are
// at each and when the sun sets. Worked out on the phone from the sun's position, so it needs no signal and any date works.
// Clock times are the place's own: Central European Time unless the country is listed.
const ZONE = {Finland: 'Europe/Helsinki', Estonia: 'Europe/Tallinn', Latvia: 'Europe/Riga', Lithuania: 'Europe/Vilnius', Greece: 'Europe/Athens', Bulgaria: 'Europe/Sofia', Romania: 'Europe/Bucharest',
  Ukraine: 'Europe/Kyiv', Moldova: 'Europe/Chisinau', Turkey: 'Europe/Istanbul', Portugal: 'Europe/Lisbon', 'United Kingdom': 'Europe/London', Ireland: 'Europe/Dublin', Iceland: 'Atlantic/Reykjavik'};
const zoneH = (z, t) => Math.round((Date.parse(new Date(t).toLocaleString('sv-SE', {timeZone: z}).replace(' ', 'T') + 'Z') - t) / 9e5) / 4;
const zoneOf = p => ZONE[countryAt(p.lat, p.lon)] || 'Europe/Stockholm';
const LIT = -6, UP = -.833; // sun height in degrees: light enough to be out (civil twilight), and sunrise or lightset
const clock = h => { const m = Math.round(h * 60); return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
// The sun's height every five minutes of a date (YYYY-MM-DD) at a place, by the clock of zone z.
function sunDay(date, p, z) {
  const t0 = Date.parse(date + 'T00:00Z') - zoneH(z, Date.parse(date + 'T12:00Z')) * 36e5, el = Array.from({length: 289}, (_, i) => StillWx.sunEl(t0 + i * 3e5, p.lat, p.lon));
  const first = min => { const i = el.findIndex((e, i) => i && e > min && el[i - 1] <= min); return i < 0 ? null : i / 12; }, last = min => { for (let i = 288; i > 144; i--) if (el[i] <= min && el[i - 1] > min) return i / 12; return null; };
  return {el, low: Math.max(...el) <= UP, dawn: first(LIT), dusk: last(LIT), set: last(UP), dark: (a, b) => { let n = 0; for (let i = Math.round(a * 12); i < b * 12; i++) if (!(el[Math.min(i, 288)] > LIT)) n++; return n / 12; }};
}
const tookH = x => x.L ? x.h : x.h + Math.floor(x.h / 2) * .5; // by the clock: a drive takes half an hour's break every two hours
// The light at a sight outdoors on a date, {dawn, dusk, set} by the clock; null for a town or your own stop, and where the evening does not get dark.
const lights = new Map();
function outLight(L, date) {
  if (!C.SEE[L.id] || inTown(L)) return null; const key = L.id + date;
  if (!lights.has(key)) { const s = sunDay(date, L, zoneOf(L)); lights.set(key, s.dusk == null ? null : {dawn: s.dawn ?? 0, dusk: s.dusk, set: s.set ?? s.dusk}); }
  return lights.get(key);
}
// The hours of light left at L when a day has done acts since 7: {out: hours until dark, sun: hours until lightset, all: a whole day's sun}. null when the dark does not matter.
function lightLeft(acts, L, date) {
  const s = outLight(L, date); if (!s) return null; let t = 7;
  for (const x of acts) { const o = x.L && outLight(x.L, date); if (o) t = Math.max(t, o.dawn); t += tookH(x); }
  t = Math.max(t, s.dawn); return {out: s.dusk - t, sun: s.set - t, all: s.set - s.dawn};
}
// acts: the day in order, {h} a drive and {h, L} time at a place.
// Leaves between 7 and 11, as near 9 as the light allows; from = the earliest hour left of today. null when the day no longer fits.
// at(t) gives the same day for any other hour to leave, with what the dark costs it (js/leave.js adds the weather).
function dayByLight(acts, date, end, from = 0) {
  acts = acts.filter(x => !x.L || x.h >= .5); if (!acts.length) return null; // the last few minutes of a stay are not a visit
  const seen = acts.filter(x => x.L), at = seen.at(-1)?.L || end, z = zoneOf(at), sun = sunDay(date, at, z), suns = new Map(seen.map(x => [x.L, sunDay(date, x.L, z)]));
  const run = t => acts.map(x => { const a = t; t += tookH(x); return {L: x.L, a, b: t}; });
  const cost = r => r.reduce((c, x) => c + (x.L ? suns.get(x.L).dark(x.a, x.b) * (inTown(x.L) ? .5 : 3) : sun.dark(x.a, x.b)), Math.abs(r[0].a - 9) * .4);
  const lateIn = r => r.filter(x => x.L && !inTown(x.L) && x.b - x.a - suns.get(x.L).dark(x.a, x.b) < Math.min(2, (x.b - x.a) / 2)).map(x => x.L);
  const leaving = t => { const segs = run(t); return {segs, sun, z, c: cost(segs), late: lateIn(segs), at: leaving}; };
  let best = null; for (let t = from > 7 ? from : 7; t <= Math.max(from, 11); t += .5) { const d = leaving(t); if (d.segs.at(-1).b <= 23 && (!best || d.c < best.c - .01)) best = d; }
  return best;
}
const inTown = L => C.SEE[L.id]?.[2].replace(/[xy]/g, '') === 't'; // an old town or a museum is fine after dark
// The day drawn: the sky's light from 5 to 23, the drives as a line and the places numbered as on the trip's map. num gives a place its number.
function lightRow(d, id, num) {
  if (!d) return ''; const X = h => ((h - 5) * 20).toFixed(1), {segs, sun} = d, q = h => clock(Math.round(h * 4) / 4);
  const sky = e => e > 8 ? '#ffd166' : e > 2 ? '#f4a950' : e > UP ? '#e9814f' : e > LIT ? '#74608f' : e > -12 ? '#2c3f63' : '#152a3a';
  const stops = Array.from({length: 37}, (_, i) => `<stop offset="${(i / .36).toFixed(1)}%" stop-color="${sky(sun.el[60 + i * 6])}"/>`).join('');
  const line = segs.filter(x => !x.L).map(x => `<path d="M${X(x.a)} 14H${X(x.b)}"/>`).join(''), go = !segs[0].L, stay = !segs.at(-1).L;
  const dots = segs.filter(x => x.L).map(x => { const w = Math.max(20, (x.b - x.a) * 20), l = Math.min(+X(x.a), 360 - w); return `<rect x="${l}" y="4" width="${w}" height="20" rx="10" fill="#d23f1b" stroke="#0a171b" stroke-width="2"/><text x="${l + w / 2}" y="18.5" fill="#fff" font-size="13" font-weight="600">${num(x.L)}</text>`; }).join('');
  const bits = [go && `<span>Leave</span> <b>${clock(segs[0].a)}</b>`, ...segs.filter(x => x.L).map(x => `<span translate="no">${esc(shortName(x.L))}</span> <b>${q(x.a)}–${q(x.b)}</b>`), stay && `<span>Arrive</span> <b>${q(segs.at(-1).b)}</b>`,
    sun.low ? `<span>no sunrise, light</span> <b>${clock(sun.dawn ?? 12)}–${clock(sun.dusk ?? 12)}</b>` : sun.set == null ? '<span>the sun is up past midnight</span>' : `<span>sunset</span> <b>${clock(sun.set)}</b>`].filter(Boolean);
  return `<div class="light"><svg viewBox="0 0 360 42" aria-hidden="true"><defs><linearGradient id="${id}">${stops}</linearGradient></defs><rect width="360" height="28" rx="9" fill="url(#${id})"/><g stroke="#0a171b" stroke-width="7" stroke-linecap="round">${line}</g><g stroke="#fff" stroke-width="3" stroke-linecap="round">${line}</g>${dots}<g fill="#9fb8b8" font-size="11">${[8, 12, 16, 20].map(h => `<text x="${X(h)}" y="40">${h}</text>`).join('')}</g></svg>
    <p class="small">${bits.map(b => `<span class="bit">${b}</span>`).join(' ')}</p>${d.late.length ? `<p class="small warn"><span>Little daylight left at</span> ${d.late.map(L => `<b translate="no">${esc(shortName(L))}</b>`).join(', ')}</p>` : ''}</div>`;
}
// What is left of today, for a trip that starts now: the next half hour. 0 for any other day.
const hoursLeft = (date, p) => date === today() ? (t => Math.ceil(((t / 36e5 + zoneH(zoneOf(p), t)) % 24) * 2) / 2)(Date.now()) : 0;
