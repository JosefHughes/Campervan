// Meet another van: a place to sleep on the road between two vans that neither drives much further to than the other. The other van's
// place is typed, or comes from a link they send (?meet=, js/link.js); a link says where a van is to about 1 km, and nothing is kept.
// Shares the top-level names of js/app.js (classic scripts, one global scope).
let mt = {}, mtseq = 0; // {a: you, b: the other van}, each {lat, lon, name}
const kmRound = x => Math.round(x * 100) / 100, hm = m => m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
// The places on the middle of the road (all of a short one), at most 48, spread along it so one good area does not hide the rest.
// w: km from the road. Minutes a place is worth: evidence, a view, a sight or no fee make a slightly longer drive fine.
function betweenPlaces(rt, w) {
  const at = [0]; for (let i = 1; i < rt.coords.length; i++) at.push(at[i - 1] + hav({lon: rt.coords[i - 1][0], lat: rt.coords[i - 1][1]}, {lon: rt.coords[i][0], lat: rt.coords[i][1]}));
  const L = at.at(-1), near = L < 40, lo = near ? 0 : L * .3, hi = near ? L : L * .7, pts = []; let next = lo;
  rt.coords.forEach(([lon, lat], i) => { if (at[i] >= next && at[i] <= hi) { pts.push({lon, lat, s: (at[i] - lo) / (hi - lo || 1)}); next = at[i] + (hi - lo) / 60; } });
  const tiles = new Set(), dy = w / 111, list = () => {
    const [s, n] = [Math.min, Math.max].map((f, i) => f(...pts.map(p => p.lat)) + (i ? dy : -dy)), parts = Array.from({length: 16}, () => []);
    for (const p of [...POI.values(), ...userPois()]) {
      if (C.TYPES[p.t]?.group !== 'sleep' || p.lat < s || p.lat > n) continue;
      let d = w, q = null; for (const x of pts) { if (Math.abs(x.lat - p.lat) > dy) continue; const v = hav(x, p); if (v < d) { d = v; q = x; } }
      if (!q || !mayStay(p)) continue;
      const extra = (tierOf(p)[0] === 'unchecked' ? 10 : 0) + (openIn(p) === -1 ? 15 : 0) + nightK(p) - crossOf(p).length * 3 - (viewS(p) >= GEM ? 6 : 0) - (feeInfo(p)[0] === 'free' ? hasWc(p.g || {}) ? 8 : 5 : 0) - (sightNear(p) ? 6 : 0);
      parts[near ? 0 : Math.min(15, Math.floor(q.s * 16))].push({p, extra, v: d * 1.6 + extra + (near ? Math.abs(q.s - .5) * L : 0)});
    }
    return parts.flatMap(x => x.sort((a, b) => a.v - b.v).slice(0, near ? 48 : 3));
  };
  for (const p of pts) { const dx = dy / Math.cos(p.lat * rad); for (const a of [-dy, 0, dy]) for (const b of [-dx, 0, dx]) tiles.add(Math.floor(p.lat + a) + ',' + Math.floor(p.lon + b)); }
  return Promise.all([...tiles].map(t => loadTile(...t.split(',').map(Number)))).then(list);
}
// Up to four places, fairest first: the longer of the two drives counts, and how much longer it is. byKm: no signal, so the line and its km decide.
async function halfway(a, b) {
  const [p, q] = [a, b].sort((x, y) => x.lon - y.lon || x.lat - y.lat), [rt] = await Promise.all([fetchRoute(p, q), countriesReady.catch(() => {})]);
  let list = await betweenPlaces(rt, Math.min(25, Math.max(12, rt.km * .06))); if (!list.length) list = await betweenPlaces(rt, 40);
  refreshDetail();
  const ps = list.map(x => x.p), [ma, mb] = await Promise.all([minutesTo(a, ps), minutesTo(b, ps)]), byKm = !ma || !mb, five = m => m == null ? null : m < 20 ? m : Math.round(m / 5) * 5;
  const all = list.map((x, i) => ({...x, a: byKm ? road(a, x.p) : five(ma[i]), b: byKm ? road(b, x.p) : five(mb[i])})).filter(x => x.a != null && x.b != null)
    .map(x => ({...x, v: Math.max(x.a, x.b) * 1.4 - Math.min(x.a, x.b) * .1 + x.extra})).sort((x, y) => x.v - y.v), out = [];
  for (const x of all) if (out.length < 4 && !out.some(o => hav(o.p, x.p) < 2)) out.push(x);
  return {byKm, list: out};
}
// Opened from the tools (it asks for your location, the tap was for that) or from a friend's link (it waits for your tap).
function openMeet(b) {
  mt = {b, a: here() === me ? {lat: kmRound(me.lat), lon: kmRound(me.lon)} : null}; draft = null; setSel(); paintMeet();
  if (!mt.a && !b) meetHere();
}
const meetHere = () => { const m = mt; locate(f => { if (m !== mt) return; m.a = {lat: kmRound(f.lat), lon: kmRound(f.lon)}; if ($('mtWay')) paintMeet(); }); };
const trans = x => window.StillTr ? StillTr(x) : x; // a message is sent, not shown, so it is translated here
async function meetShare(txt, done) {
  try { if (navigator.share) await navigator.share({text: txt}); else { await navigator.clipboard.writeText(txt); toast(done); } } catch (e) { if (e.name !== 'AbortError') toast(esc(txt)); }
}
async function paintMeet() {
  const m = mt, {a, b} = m, seq = ++mtseq, mine = () => seq === mtseq && $('mtWay');
  const van = (k, l, x, none) => `<button data-van="${k}"><i></i><span><small>${l}</small><b id="mt-${k}"${x?.name ? ' translate="no"' : x ? '' : ' class="muted"'}>${x ? esc(x.name) || (k === 'a' ? 'My location' : 'On the map') : none}</b></span>${ICON.back}</button>`;
  const top = `<h2>Meet another van</h2>${a && b ? '' : '<p class="small muted" style="margin:4px 0 0">A place to sleep between you, so neither van drives much further than the other.</p>'}
    <div class="way" id="mtWay">${van('a', 'You', a, 'Choose a place')}${van('b', 'The other van', b, 'Choose a place')}</div>`;
  const show = html => {
    openSheet(top + html);
    $('mtWay').onclick = e => { const k = e.target.closest('button')?.dataset.van; if (k) pickPlace(k === 'a' ? 'from' : 'van', false, x => { m[k] = {...x, name: /^(My location|Point in )/.test(x.name) ? '' : x.name, lat: kmRound(x.lat), lon: kmRound(x.lon)}; mt = m; paintMeet(); }, paintMeet); };
  };
  // Places without a name get their town's, once it is known.
  for (const k of ['a', 'b']) if (m[k] && !m[k].name) townName(m[k].lat, m[k].lon).then(t => { if (!t) return; m[k].name = t; const e = $('mt-' + k); if (mt === m && e) { e.translate = false; e.textContent = t; } });
  if (!a || !b) {
    show(a ? `<button class="btn wide" id="mtAsk">Send a link to the other van</button><p class="small muted">They open it on their phone and see places halfway. The link shows where you are to about 1 km, so send it only to them.</p>`
      : `<button class="btn wide" id="mtMe">${ICON.pin} <span>Use my location</span></button><p class="small muted">Your location stays on this phone until you send a place back.</p>`);
    if (a) $('mtAsk').onclick = () => meetShare(`${trans('Shall we meet for a night? Open this to see places to sleep halfway between us:')}\n${location.origin + location.pathname}?meet=${a.lat},${a.lon}${lq()}`, 'Link copied'); else $('mtMe').onclick = meetHere;
    return;
  }
  show('<p class="muted" id="mtLoad" role="status">Looking halfway between you…</p>');
  const r = await halfway(a, b).catch(() => null); if (!mine() || !$('mtLoad')) return; // closed, or asked again
  const [best, ...rest] = r?.list || [], t = x => r.byKm ? kmTxt(x) : hm(x), facts = p => `${TIERCHIP(p)} · <span>${esc(C.TYPES[p.t].label)}</span>${(f => f && ' · ' + f)(rowFacts(p))}`;
  if (!best) return show('<div class="card" id="mtNone" style="margin-top:14px"><b>No place between you where a night is likely.</b><p class="small muted" style="margin:4px 0 0">Choose another place for one of the vans, or check your connection.</p></div>');
  show(`<div class="card pick" id="mtPick"><p class="small"><b>Best place to meet</b></p><button class="pk" data-k="${esc(best.p.k)}"><b>${nameHtml(best.p)}</b><small>${facts(best.p)}</small></button>
      <div class="half" style="--at:${Math.round(Math.min(.8, Math.max(.2, best.a / (best.a + best.b || 1))) * 100)}%"><i></i><p><span><small>You</small><b>${t(best.a)}</b></span><span><small>The other van</small><b>${t(best.b)}</b></span></p></div>
      <div class="row"><button class="btn" id="mtSend">Send this place</button><a class="btn alt" id="mtGo" href="https://www.google.com/maps/dir/?api=1&destination=${best.p.lat},${best.p.lon}" target="_blank" rel="noopener">${ICON.nav} <span>Navigate</span></a></div></div>
    ${rest.length ? `<h3 style="margin:18px 0 4px">Also between you</h3><ul class="list">${rest.map(x => `<li><button data-k="${esc(x.p.k)}">${typeIcon(x.p.t)}<span><b>${nameHtml(x.p)}</b><small class="vs"><span><span>You</span> <span>${t(x.a)}</span></span> · <span><span>The other van</span> <span>${t(x.b)}</span></span></small><small>${facts(x.p)}</small></span></button></li>`).join('')}</ul>` : ''}
    <p class="small muted" style="margin:14px 0 0">${r.byKm ? 'No driving times right now, so this goes by distance.' : 'Driving times at the pace of a van, without breaks.'}${!r.byKm && Math.max(best.a, best.b) > 360 ? ' <span>That is a long way for one day. Take a night on the road, or meet tomorrow.</span>' : ''}</p>`);
  $('mtSend').onclick = () => { sentTo([best.p.k]); meetShare([trans('Shall we meet here for the night?'), best.p.n || trans(C.TYPES[best.p.t].label), ...(r.byKm ? [] : [`${trans('Your drive')}: ${trans(hm(best.b))}`, `${trans('My drive')}: ${trans(hm(best.a))}`]), spotLink(best.p)].join('\n'), 'Place copied'); };
  $('mtGo').onclick = () => sentTo([best.p.k]); navSafe(best.p);
  sheet.querySelectorAll('[data-k]').forEach(x => x.onclick = () => { const p = getPoi(x.dataset.k); sentTo([p.k]); flyTo(p.lon, p.lat, 12); drill(); openPoi(p.k); });
}
