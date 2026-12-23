// Chase the northern lights: tonight's hourly cloud (js/wx.js) and aurora strength (NOAA Kp) at the places to sleep within 150 km, so
// the answer is where to park, when to look up and whether the drive is worth it. Too far south for the lights, it finds the clearest stars.
// Shares the top-level names of js/app.js (classic scripts, one global scope).
const CHASE = {km: 150, dark: -9, clear: 40}; // sun height in degrees when faint lights show, and the most cloud (%) that counts as clear
const hour24 = t => { const d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
// Nights run from solar noon to solar noon, so an evening and its small hours belong together, in polar night too.
function nightStart(p, now = Date.now()) {
  const off = (12 - p.lon / 15) * 36e5, s = Math.floor((now - off) / 864e5) * 864e5 + off; let left = 0;
  for (let t = now; t < s + 864e5; t += 36e5) left += StillWx.sunEl(t, p.lat, p.lon) < CHASE.dark;
  return left < 2 && now > s + 432e5 ? s + 864e5 : s; // the last dark hour before dawn is not worth a drive: show the coming night
}
const kpAt = (kp, t) => kp.find(k => k.t <= t && t < k.t + 3 * 36e5)?.kp;
// The dark hours of a night at a place: {t, c: cloud %, a: how the lights show there, 0 no, 1 low in the north, 2 high}.
const darkHours = (w, p, s, kp) => w.time.map((x, i) => ({t: Date.parse(x + 'Z'), c: w.cloud_cover[i]})).filter(x => x.t >= s && x.t < s + 864e5 && x.t + 36e5 > Date.now() && x.c != null && StillWx.sunEl(x.t + 18e5, p.lat, p.lon) < CHASE.dark).map(x => ({...x, a: auroraAt(p.lat, kpAt(kp, x.t))}));
// The clear spell most worth waiting for, two hours at least, from the hour you can be there. top = the hour to look up: when the
// lights reach highest, else nearest to an hour before midnight by the sun, when they are most often seen.
function clearSpell(hs, lon, from = 0) {
  const runs = []; for (const x of hs) { if (x.c > CHASE.clear || x.t < from) continue; const r = runs.at(-1); if (r && x.t - r.at(-1).t <= 36e5) r.push(x); else runs.push([x]); }
  const val = r => r.reduce((v, x) => v + 1 + x.a, 0), r = runs.filter(r => r.length > 1).sort((a, b) => val(b) - val(a))[0]; if (!r) return null;
  const off = x => Math.abs(((x.t / 36e5 + lon / 15 + 13) % 24 + 24) % 24 - 12), top = [...r].sort((a, b) => b.a - a.a || off(a) - off(b))[0];
  return {a: r[0].t, b: r.at(-1).t + 36e5, n: r.length, lit: top.a, top: top.t};
}
// The highest hills between north-west and north-east, in degrees; null where the terrain is not worked out.
const northHills = p => { const v = viewOf(p); return v ? Math.max(...[-40, -30, -20, -10, 0, 10, 20, 30, 40].map(a => v.at(a + 360))) : null; };
// One place to stay per patch of about 40 km, the nearest 24 patches: clouds do not change faster than that, and each costs one forecast.
function chasePlaces(c) {
  const cells = new Map(), kx = 111 * Math.cos(c.lat * rad);
  for (const p of [...POI.values(), ...userPois()]) {
    if (C.TYPES[p.t]?.group !== 'sleep') continue; const d = hav(c, p); if (d > CHASE.km || !mayStay(p)) continue;
    const k = Math.round((p.lat - c.lat) * 111 / 40) + ':' + Math.round((p.lon - c.lon) * kx / 40), v = d / 20 + (tierOf(p)[0] === 'unchecked') + (openIn(p) === -1 ? 3 : 0) + (p.t === 'camp' ? 1 : 0) + (northHills(p) >= 8 ? 1 : 0);
    if (!(cells.get(k)?.v <= v)) cells.set(k, {p, d, v});
  }
  return [...cells.values()].sort((a, b) => a.d - b.d).slice(0, 24);
}
let chase = null, chseq = 0;
async function chaseData(c) {
  if (chase && hav(chase.c, c) < 5 && Date.now() - chase.at < (navigator.onLine ? 30 * 60e3 : 6 * 36e5)) return chase;
  const dx = CHASE.km / (111 * Math.cos(c.lat * rad)), dy = CHASE.km / 111, jobs = [countriesReady.catch(() => {})];
  for (let a = Math.floor(c.lat - dy); a <= c.lat + dy; a++) for (let b = Math.floor(c.lon - dx); b <= c.lon + dx; b++) jobs.push(loadTile(a, b));
  await Promise.all(jobs); refreshDetail();
  const list = chasePlaces(c), [kp, min, w, ...ws] = await Promise.all([kpForecast(), minutesTo(c, list.map(x => x.p)), ...[c, ...list.map(x => x.p)].map(p => StillWx.hourly(p.lat, p.lon))]);
  if (!w) return null; // min is null without driving times (distance then counts), min[i] is null where no road goes
  return chase = {c, at: Date.now(), kp, w, list: list.map((x, i) => ({...x, w: ws[i], min: min?.[i]})).filter(x => x.w && x.min !== null)};
}
// The places of one night, best first: clear dark hours count for you (up to six), more where the lights reach, the drive counts against.
function chaseRank(D, s) {
  const list = D.list.map(x => { const hs = darkHours(x.w, x.p, s, D.kp); return {...x, hs, go: clearSpell(hs, x.p.lon, Date.now() + (x.min ?? x.d * 1.3) * 6e4)}; }).filter(x => x.go), aurora = list.some(x => x.go.lit);
  const worth = x => Math.min(6, x.go.n) * (aurora ? [.1, .6, 1][x.go.lit] : 1) - (x.min ?? x.d * 1.3) / 45 - (aurora && x.go.lit < 2 && northHills(x.p) >= 8 ? 1.5 : 0) - (tierOf(x.p)[0] === 'unchecked' ? .3 : 0);
  return {aurora, list: list.map(x => ({...x, v: worth(x)})).sort((a, b) => b.v - a.v)};
}
// One place's night as a bar, an hour a block: grey cloud, blue clear, green when the lights can show.
const skyBar = (hs, s, e) => `<svg viewBox="0 0 ${(e - s) / 36e5 * 10} 10" preserveAspectRatio="none" aria-hidden="true">${hs.map(x => `<rect x="${(x.t - s) / 36e5 * 10 + .4}" width="9.2" height="10" fill="${x.c > CHASE.clear ? '#34474e' : ['#6db7ff', '#4fc98a', '#7cf2a0'][x.a]}"/>`).join('')}</svg>`;
async function openLights(at, night = 0) {
  const seq = ++chseq, c = at || here(), wait = '<h2>Northern lights and stars</h2>'; draft = null; setSel();
  openSheet(`${wait}<p class="muted" id="cLoad">Looking for a clear, dark sky near you…</p>`);
  const D = await chaseData(c).catch(() => null); if (seq !== chseq || !$('cLoad')) return; // closed, or asked again
  if (!D) { $('cLoad').textContent = 'The forecast could not be loaded right now. Check your connection and try again.'; return; }
  const s0 = nightStart(c), s = s0 + night * 864e5, {aurora, list} = chaseRank(D, s), [best, ...rest] = list.slice(0, 4), mine = darkHours(D.w, c, s, D.kp), own = clearSpell(mine, c.lon), dark = [...mine, ...best?.hs || []].map(x => x.t);
  const from = Math.min(...dark), to = Math.max(...dark) + 36e5, kps = mine.map(x => kpAt(D.kp, x.t)).filter(k => k != null), moon = moonLit(s + 432e5);
  const span = g => `<b>${hour24(g.a)}–${hour24(g.b)}</b>`, far = x => x.min ? x.min < 60 ? `${x.min} min drive` : `${(x.min / 60).toFixed(1)} h drive` : kmTxt(x.d), nh = x => northHills(x.p);
  const lit = g => ['', 'low in the north', 'high in the sky'][g.lit], said = x => `${TIERCHIP(x.p)} · <span>${esc(C.TYPES[x.p.t].label)}</span>${feeInfo(x.p)[0] === 'free' ? ' · <span>free</span>' : ''}${aurora && nh(x) != null ? nh(x) <= 3 ? ' · <span>open sky to the north</span>' : nh(x) >= 8 ? ' · <span>hills to the north</span>' : '' : ''}`;
  const calm = !best && mine.length && !night && chaseRank(D, s0 + 864e5).list.length;
  openSheet(`${wait}<div class="seg" id="cNight" style="margin-top:8px">${['Tonight', 'Tomorrow night'].map((l, i) => `<button data-v="${i}" class="${i === night ? 'on' : ''}" aria-pressed="${i === night}">${l}</button>`).join('')}</div>
    ${!mine.length ? '<p style="margin-top:14px">It does not get dark here at this time of year. The lights and the stars come back in late summer.</p>' : `
    <p class="small" style="margin:12px 0 0">${own ? `<span>Here the sky is clear</span> ${span(own)}${own.lit ? ` · <span>lights ${lit(own)}</span>` : ''}${best && own.lit >= best.go.lit && own.n >= Math.min(3, best.go.n) ? '. <span>No need to drive for it.</span>' : ''}` : '<span>Here it stays cloudy.</span>'}</p>
    ${best ? `<div class="card pick${aurora ? ' aur' : ''}" id="cPick"><p class="small"><b>${best.go.lit ? 'Best chance of northern lights' : 'Clearest sky for stars'}</b></p><button class="pk" data-k="${esc(best.p.k)}"><b>${nameHtml(best.p)}</b><small><span class="km">${far(best)}</span> · ${said(best)}</small></button>
      <p class="look"><span>Look up around</span> <b>${hour24(best.go.top)}</b>${best.go.lit ? ` · <span>lights ${lit(best.go)}</span>` : ''}<br><span class="small muted"><span>Clear</span> ${span(best.go)}</span></p>
      <div class="row"><a class="btn" id="cGo" href="https://www.google.com/maps/dir/?api=1&destination=${best.p.lat},${best.p.lon}" target="_blank" rel="noopener">${ICON.nav} <span>Navigate</span></a><button class="btn alt" data-k="${esc(best.p.k)}">Details</button></div>
      <div class="nights"><small>Here</small>${skyBar(mine, from, to)}<small>There</small>${skyBar(best.hs, from, to)}<p class="small muted" aria-hidden="true"><span>${hour24(from)}</span><span>${hour24((from + to) / 2)}</span><span>${hour24(to)}</span></p></div></div>
    ${rest.length ? `<h3 style="margin:18px 0 4px">Also clear</h3><ul class="list">${rest.map(x => `<li><button data-k="${esc(x.p.k)}">${typeIcon(x.p.t)}<span><b>${nameHtml(x.p)}</b><small><span>Clear</span> <span>${hour24(x.go.a)}–${hour24(x.go.b)}</span> · ${said(x)}</small></span><span class="km">${far(x)}</span></button></li>`).join('')}</ul>` : ''}`
    : `<div class="card" id="cNone" style="margin-top:14px"><b>${D.list.length ? 'No clear sky worth driving to.' : `No place to stay on our map within ${CHASE.km} km.`}</b>${D.list.length ? `<p class="small muted" style="margin:4px 0 0">We looked at ${D.list.length} places up to ${CHASE.km} km away. A good night to sleep.</p>` : ''}${calm ? '<button class="btn small" id="cNext" style="margin-top:10px">Tomorrow looks clearer</button>' : ''}</div>`}
    <p class="small muted" style="margin:14px 0 0">${kps.length ? `<span>Aurora strength up to Kp ${Math.max(...kps).toFixed(1)}</span>${aurora || !best ? '' : ', <span>too weak to reach this far south</span>'} · ` : '<span>No aurora forecast right now, only clouds.</span> · '}<span>moon ${Math.round(moon * 100)}% lit</span>${moon > .7 ? ', <span>so faint lights are harder to see</span>' : ''}</p>
    ${best ? '<p class="small muted" style="margin:6px 0 0">A forecast, not a promise. Check the road and the weather before a long drive in the dark, and turn your lights off when you are parked.</p>' : ''}`}`);
  $('cNight').onclick = e => { const b = e.target.closest('button'); if (b) openLights(at, +b.dataset.v); };
  if ($('cNext')) $('cNext').onclick = () => openLights(at, 1);
  if ($('cGo')) $('cGo').onclick = () => sentTo([best.p.k]);
  sheet.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { const p = getPoi(b.dataset.k); sentTo([p.k]); flyTo(p.lon, p.lat, 12); drill(); openPoi(p.k); });
}
