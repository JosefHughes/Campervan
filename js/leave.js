// When to set off: tries every hour to leave on a trip's next days and follows the van along its road, ten minutes at a time, through the
// hourly forecast there: gusts against the heading of the road, snow, a wet road that freezes, heavy rain, the dark, and a low sun straight
// in the driver's eyes. The best hour goes on the day; its own screen shows what any other hour would meet, and where.
// Worked out on the phone. With no signal it uses the forecast last seen for this road (kept by sw.js), or else answers for the light alone.
// Shares the top-level names of js/app.js (classic scripts, one global scope).
// side: gusts across the road, in m/s, that push hard and that are too much. The Great Belt bridge warns from 10 and holds back trailers and
// light vans from about 15; a small van stands lower, a motorhome is a bigger sail. storm: too much from any side, where that bridge closes. every: km between forecasts. low: a sun this near the horizon, in degrees.
const GO = {every: 30, most: 10, slice: 1 / 6, side: {van: [18, 24], camper: [16, 22], home: [14, 20]}, storm: 25, low: 12, ahead: 25};
// What a kind costs: once for meeting it, and per hour of it. Counted like the light (js/light.js): an hour's drive in the dark is 1.
// An hour of sleep lost before 7 is 1.5, and an hour on the road after 20 is 1.
const MET = {
  gale: ['Too much wind', 9, 12, 'bad'], side: ['Strong side wind', 2, 4, 'bad'], ice: ['Wet road may freeze', 1, 4, 'bad'], snow: ['Snow on the road', .5, 2.5, 'bad'],
  rain: ['Heavy rain', .3, 1.5, 'gold'], glare: ['Low sun in your eyes', .2, 1.5, 'gold'], dark: ['Driving in the dark', 0, 0, 'gold'], // the dark is already in the light's cost
};
const METI = {
  gale: 'M3 8h11a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7a2.5 2.5 0 1 1-2.5 2.5', snow: 'M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9', ice: 'M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9',
  rain: 'M7 14a4 4 0 0 1 .5-8A5.5 5.5 0 0 1 18 7.5a3.3 3.3 0 0 1-.5 6.5M8 17l-1 3M12.5 17l-1 3M17 17l-1 3', glare: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10M12 1.5v2M12 20.5v2M1.5 12h2M20.5 12h2M4.6 4.6 6 6M18 18l1.4 1.4M19.4 4.6 18 6M6 18l-1.4 1.4', dark: MOON,
}; METI.side = METI.gale;

// ----- one day -----
// The days worth asking about: a real drive, today or in the two days after it, that can still be made. Today's is left out once you are on the road.
function leaveDays(st) {
  const D = st.drive; if (!D?.lit) return [];
  return rideDays(st).filter(d => {
    const [acts, date, end] = D.lit[d.i] || [], off = date && Math.round((Date.parse(date) - Date.parse(today())) / 864e5); if (!acts?.length || d.km < 20 || !(off >= 0 && off <= 2)) return false;
    return off || !(me && here() === me && hav(me, d.pts[0]) > 5) && dayByLight(acts, date, end, hoursLeft(date, end));
  });
}
// The drive in slices of ten minutes, each with its place, its heading and the forecast nearest to it.
function leaveRoad(day, acts, wx) {
  const pts = day.pts, at = km => { let i = pts.findIndex(p => p.km >= km); if (i < 1) i = 1; const a = pts[i - 1], b = pts[i], f = b.km > a.km ? (km - a.km) / (b.km - a.km) : 0; return {lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f, km}; };
  const drives = acts.filter(x => !x.L), all = drives.reduce((s, x) => s + x.h, 0), end = pts.at(-1).km, out = []; let gone = 0;
  drives.forEach((x, leg) => { for (let n = Math.ceil(x.h / GO.slice), k = 0; k < n; k++) {
    const p = at((gone + x.h * (k + .5) / n) / all * end), a = at(Math.max(0, p.km - 1)), b = at(Math.min(end, p.km + 1));
    out.push({...p, leg, f: k / n, to: (k + 1) / n, h: x.h / n, way: Math.atan2((b.lon - a.lon) * Math.cos(p.lat * rad), b.lat - a.lat) / rad, hs: wx[Math.round(p.km / end * (wx.length - 1))]});
  } gone += x.h; });
  return out;
}
const hourOf = (hs, t) => { const x = hs?.findLast(x => x.t <= t + 18e5); return x && !x.long && t - x.t < 72e5 ? x : null; };
const turnOf = (a, b) => ((a - b) % 360 + 540) % 360 - 180; // degrees from b to a, right is positive
// What a slice meets at time t: {kind: how much}. from: the side the wind comes from, 1 right, -1 left.
function meets(s, t, [hard, most]) {
  const x = hourOf(s.hs, t), [el, az] = StillWx.sunAt(t, s.lat, s.lon), out = {};
  if (x) {
    if (x.g != null && x.d != null) { const turn = turnOf(x.d, s.way), g = x.g * Math.abs(Math.sin(turn * rad)); if (g >= hard || x.g >= GO.storm) { const gale = g >= most || x.g >= GO.storm; out[gale ? 'gale' : 'side'] = gale ? x.g : g; out.from = Math.sign(turn); } }
    if (x.T <= .5 && x.p >= .2) out.snow = x.p; else if (x.p >= 3) out.rain = x.p;
    if (x.T <= 0 && !out.snow && s.hs.reduce((n, y) => n + (y.t < t && t - y.t <= 6 * 36e5 && y.T > 0 ? y.p : 0), 0) >= .3) out.ice = x.T;
  }
  if (el < LIT) out.dark = 1; else if (el > UP && el < GO.low && Math.abs(turnOf(az, s.way)) < GO.ahead && !(x?.c > 60)) out.glare = 1;
  return out;
}
// A day with its forecasts: every hour to leave as {t, c: cost, day: its hours by js/light.js, met: [{kind, a, b, x: most of it, from, p: where}]}, and the best.
async function leavePlan(st, day) {
  const [acts0, date, end] = st.drive.lit[day.i], acts = acts0.filter(x => !x.L || x.h >= .5), light = dayByLight(acts, date, end, hoursLeft(date, end)); if (!light) return null;
  const n = Math.min(GO.most, Math.ceil(day.km / GO.every)), km = day.pts.at(-1).km, wx = await Promise.all(Array.from({length: n + 1}, (_, k) => { const p = day.pts.find(p => p.km >= km * k / n - .01) || day.pts.at(-1); return StillWx.wind(p.lat, p.lon); }));
  const t0 = Date.parse(date + 'T00:00Z') - zoneH(light.z, Date.parse(date + 'T12:00Z')) * 36e5, known = wx.every(Boolean), till = known ? Math.min(...wx.map(hs => (hs.find(x => x.long) || hs.at(-1)).t)) : Infinity;
  const road = leaveRoad(day, acts, known ? wx : [null]), side = GO.side[vanKit().v], opts = [];
  for (let t = Math.max(hoursLeft(date, end), 5); t <= 21; t += .5) {
    const d = light.at(t), legs = d.segs.filter(x => !x.L), met = [], open = {}, hours = {}; if (d.segs.at(-1).b > 23.5 || t0 + legs.at(-1).b * 36e5 > till) break;
    for (const s of road) {
      const g = legs[s.leg], a = g.a + (g.b - g.a) * s.f, b = g.a + (g.b - g.a) * s.to, m = meets(s, t0 + (a + b) / 2 * 36e5, side);
      for (const k in MET) if (m[k] != null) {
        hours[k] = (hours[k] || 0) + s.h; const o = open[k];
        // The same thing again within half an hour is one stretch, told by where it is worst.
        if (o && a - o.b < .5) { o.b = b; if (k !== 'ice' ? m[k] > o.x : m[k] < o.x) Object.assign(o, {x: m[k], from: m.from, p: s}); } else met.push(open[k] = {kind: k, a, b, x: m[k], from: m.from, p: s});
      }
    }
    opts.push({t, day: d, met, c: d.c + Math.max(0, 7 - t) * 1.5 + Math.max(0, d.segs.at(-1).b - 20) + Object.entries(hours).reduce((c, [k, h]) => c + MET[k][1] + MET[k][2] * h, 0)});
  }
  if (!opts.length) return null;
  const best = opts.reduce((a, b) => b.c < a.c - .01 ? b : a), has = (o, k) => o.met.some(x => x.kind === k);
  // Missed by leaving then, among the hours most people would leave at.
  const miss = Object.keys(MET).filter(k => !has(best, k) && opts.some(o => o.t >= 7 && o.t <= 15 && has(o, k)));
  return {i: day.i, date, opts, best, miss, known, gale: has(best, 'gale'), meet: Object.keys(MET).filter(k => k !== 'dark' && has(best, k))};
}
// Kept with the day for half an hour: forecasts change.
const leaveOf = (st, day) => { const key = [vanKit().v, st.drive.lit[day.i][1], Math.floor(Date.now() / 18e5)].join(), by = day.leave ||= {}; return by[key] ||= leavePlan(st, day).then(P => { if (!P?.known) delete by[key]; return P; }); };

// ----- on the trip -----
const leaveDay = date => `<span translate="no">${dayName(Date.parse(date + 'T12:00'), 'long')}</span>`, kinds = ks => ks.map(k => `<span>${MET[k][0]}</span>`).join(', ');
const GOI = ico('M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7.5V12l3 2');
const leaveSay = P => P.gale ? 'Too much wind at any hour' : `Leave at ${clock(P.best.t)}`;
let leaveAt = null; // the trip on screen and its slots; they are kept while another screen lies over it
async function paintLeave(st) {
  if ($('rlow')) leaveAt = {st, days: [...sheet.querySelectorAll('[data-when]')]};
  const at = leaveAt, days = leaveDays(st); if (at?.st !== st || !days.length) return;
  const all = (await Promise.all(days.map(d => leaveOf(st, d)))).filter(Boolean), P = all[0], of = i => at.days.find(b => +b.dataset.when === i); if (!P || leaveAt !== at) return;
  const box = of(P.i); box.innerHTML = `<button class="keep${P.gale ? ' low' : ''}">${GOI}<span><b>${leaveSay(P)}</b><small>${leaveDay(P.date)} · ${P.gale ? '<span>tap to see other days</span>' : P.miss.length ? `<span>avoids:</span> ${kinds(P.miss.slice(0, 1))}` : P.meet.length ? `<span>on the road:</span> ${kinds(P.meet.slice(0, 1))}` : P.known ? '<span>good on the road all day</span>' : '<span>for the light alone, no forecast now</span>'}</small></span></button>`;
  box.firstChild.onclick = () => openLeave(st, P.i);
  // Too much wind is said on the day's own line too, folded or not.
  for (const x of all) if (x.gale) of(x.i)?.closest('.day').querySelector('.dt').insertAdjacentHTML('beforeend', `<small class="warn"><span>${MET.gale[0]}</span></small>`);
  // The day's own line of light and hours follows the weather too.
  for (const x of all) of(x.i)?.closest('.day').querySelector('.light')?.replaceWith(document.createRange().createContextualFragment(lightRow(x.best.day, 'sky' + x.i, L => (st.pick || []).indexOf(L.id) + 1)));
}

// ----- its own screen: the best hour, a slider over all the others, and what each one meets -----
const metSub = x => x.kind === 'side' || x.kind === 'gale' ? `<span>gusts ${Math.round(x.x)} m/s</span> <span>${x.from > 0 ? 'from the right' : 'from the left'}</span>` : x.kind === 'ice' ? `${Math.round(x.x)}°` : x.kind === 'snow' || x.kind === 'rain' ? `${x.x.toFixed(1)} mm/h` : '';
function leaveBars(P, sel) {
  const top = Math.max(6, ...P.opts.map(o => o.c)), w = 100 / P.opts.length, hue = o => o.met.some(x => x.kind === 'gale') ? 'var(--bad)' : o.c - P.best.c > 2.5 ? '#ff9f1c' : o.c - P.best.c > 1 ? 'var(--gold)' : 'var(--good)';
  return `<span id="gwBars" aria-hidden="true">${P.opts.map(o => `<i style="height:${(12 + 88 * Math.min(1, o.c / top)).toFixed(0)}%;background:${hue(o)}"${o === sel ? ' class="on"' : ''}></i>`).join('')}</span>`;
}
let gwseq = 0;
async function openLeave(st, i) {
  window.StillMetrics?.hit('trip-leave'); drill(); const days = leaveDays(st);
  const show = async (i, back) => {
    const seq = ++gwseq, day = days.find(d => d.i === i); if (!back) openSheet('<h2>When to set off</h2><p class="muted" id="gwLoad">Following your road through the forecast…</p>');
    const P = await leaveOf(st, day), next = P?.gale && days.find(d => d.i !== i && d.i > i); if (seq !== gwseq || !sheet.classList.contains('on') || !($('gwLoad') || $('gwSay'))) return;
    const pick = (id, l, now, vs) => `<label id="${id}L">${l}</label><div class="seg" id="${id}" role="group" aria-labelledby="${id}L">${vs.map(([v, t]) => `<button data-v="${v}" class="${v === now ? 'on' : ''}" aria-pressed="${v === now}">${t}</button>`).join('')}</div>`, top = sheet.scrollTop;
    openSheet(`<h2>When to set off</h2>${days.length > 1 ? pick('gwDay', 'Which day', i, days.map(d => [d.i, leaveDay(st.drive.lit[d.i][1])])) : ''}<p class="pkway" id="gwSay">${P ? leaveSay(P) : 'No forecast that far ahead yet'}</p>
      ${P ? `<p class="muted" style="margin:4px 0 0">${P.gale ? 'Every hour of this day has gusts that are too much for your van. Stay put if you can.' : P.miss.length ? `<span>That way you avoid:</span> ${kinds(P.miss)}` : P.meet.length ? 'No hour of this day is free of it, and this one has the least.' : P.known ? 'No hour of this day looks bad on your road.' : 'No forecast right now, so this is for the light alone.'}</p>
      ${next ? `<button class="btn wide" id="gwNext" style="margin-top:12px">Look at the day after</button>` : ''}
      <label for="gwAt">Slide to try another hour</label>${leaveBars(P, P.best)}<input id="gwAt" type="range" min="0" max="${P.opts.length - 1}" step="1" value="${P.opts.indexOf(P.best)}"><div id="gwOut" role="status"></div>` : ''}
      ${pick('gwVan', 'Your van', vanKit().v, Object.entries(VANS).map(([k, [l]]) => [k, l]))}
      <p class="small muted" style="margin:16px 0 0">Side wind is the forecast gust across the heading of your road. Forest and hills shelter you; bridges and open coast do not, and a bridge can close sooner. Times include a break of half an hour every two hours.</p>`);
    if (back) sheet.scrollTop = top;
    if (P) {
      const at = $('gwAt'), draw = () => {
        const o = P.opts[at.value], here = o === P.best; at.setAttribute('aria-valuetext', clock(o.t)); [...$('gwBars').children].forEach((b, k) => b.classList.toggle('on', k === +at.value));
        $('gwOut').innerHTML = `<p style="margin:10px 0 0"><b>${clock(o.t)}–${clock(Math.round(o.day.segs.at(-1).b * 12) / 12)}</b>${here ? ' · <span>the best hour</span>' : ''}</p>${o.met.length ? `<ul class="list">${o.met.map((x, k) => `<li><button data-met="${k}"><i class="ti" style="--c:var(--${MET[x.kind][3]})">${ico(METI[x.kind])}</i><span><b>${MET[x.kind][0]}</b><small><span>${clock(Math.round(x.a * 12) / 12)}–${clock(Math.round(x.b * 12) / 12)}</span>${metSub(x) ? ' · ' + metSub(x) : ''}</small></span><span class="km">${kmFar(x.p.km)}</span></button></li>`).join('')}</ul>` : `<p class="gwok">${P.known ? 'Nothing on the road to worry about.' : 'Daylight all the way, and no low sun ahead.'}</p>`}`;
        $('gwOut').querySelectorAll('[data-met]').forEach(b => b.onclick = () => { const {p} = o.met[b.dataset.met]; flyTo(p.lon, p.lat, 11); setSel(p.lon, p.lat); closeSheet(); });
      };
      at.oninput = draw; draw();
    }
    if (next) $('gwNext').onclick = () => show(next.i, true);
    if ($('gwDay')) $('gwDay').onclick = async e => { const v = e.target.closest('button')?.dataset.v; if (v == null) return; await show(+v, true); $('gwDay')?.querySelector('.on').focus({preventScroll: true}); };
    $('gwVan').onclick = async e => { const v = e.target.closest('button')?.dataset.v; if (!v) return; const kit = S.settings.kit; S.settings.kit = kit ? {...kit, v} : {...vanKit(), v, ...VANS[v][1]}; save(); await show(i, true); $('gwVan')?.querySelector('.on').focus({preventScroll: true}); paintLeave(st); };
  };
  await show(i);
}
