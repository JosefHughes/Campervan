// How long can we stay: until when the van's water, toilet, battery and gas last at this place. The battery is filled by the sun over
// the place's own hills through the forecast clouds, and the gas burns by the forecast temperature. What runs out first gives the answer,
// with the nearest place that fixes it. Everything is worked out on the phone; levels set once are counted down by the hour from then on.
// Shares the top-level names of js/app.js (classic scripts, one global scope).
// Use per person and day: water 17 l without and 42 l with showers (HYMER), less when saving; a 21 l cassette lasts one person 7 days or
// more, two people 3 to 4. Winter heating takes 2.9 kg of gas a day (promobil), an absorber fridge 0.36 kg (CamperStyle). A 12 V fridge
// takes 18 Ah a day in winter and 32 in summer, a 2 kW heater's fan 1.7 A (faroutride.com).
const VANS = {
  van: ['Small van', {ua: 55, water: 40, wc: 12, ah: 100, li: 'li', pv: 100, gas: 3, heat: 'diesel', cool: 'v12'}],
  camper: ['Camper van', {ua: 75, water: 100, wc: 18, ah: 95, li: 'agm', pv: 100, gas: 11, heat: 'gas', cool: 'v12'}],
  home: ['Motorhome', {ua: 100, water: 120, wc: 18, ah: 150, li: 'agm', pv: 150, gas: 22, heat: 'gas', cool: 'gas'}],
};
const vanKit = () => S.settings.kit || {v: 'camper', n: 2, wet: 'mid', watt: 'mid', ...VANS.camper[1]};
const STAY = {days: 7, h: 36e5, wet: {low: 8, mid: 17, high: 42}, watt: {low: 5, mid: 10, high: 20}, wc: 3, warm: 19, night: 15};
const NEEDS = {water: ['Fresh water', '#3aa0ff'], wc: ['Toilet', '#c77dff'], power: ['Battery', '#ffd166'], gas: ['Gas', '#ff9f1c']};
// The forecast at any hour; past its end, or with no signal, the mean cloud (half a sky when nothing is known) and no temperature.
function skyAt(hs) {
  const c = (hs || []).filter(x => x.c != null), mean = c.length ? c.reduce((s, x) => s + x.c, 0) / c.length : 50;
  return t => { const x = hs?.length ? hs.findLast(x => x.t <= t) || hs[0] : null, known = x && t - x.t < 7 * STAY.h; return {c: known && x.c != null ? x.c : mean, T: known ? x.T : null}; };
}
// Sunlight on a flat panel, W per square metre: clear sky (Haurwitz), less through cloud (Kasten and Czeplak); behind a hill only the scattered part.
function sunOn(p, v, t, c) {
  const [el, az] = StillWx.sunAt(t, p.lat, p.lon); if (el <= 0) return 0; const s = Math.sin(el * rad), k = c / 100;
  return 1098 * s * Math.exp(-.057 / s) * (1 - .75 * k ** 3.4) * (v && el < v.at(az) ? .2 + .8 * k : 1);
}
// Heating for an hour in W: what the walls lose, less what people give off.
const heatW = (kit, T, h) => kit.heat === 'none' ? 0 : Math.max(0, ((h >= 7 && h < 23 ? STAY.warm : STAY.night) - T) * kit.ua - 80 * kit.n);
// What an hour takes from each store, in its own unit (l, l, Wh, kg); null when it can't be known without a forecast.
const USE = {
  water: (k, x) => x.day ? k.n * STAY.wet[k.wet] / 16 : 0,
  wc: (k, x) => x.day ? k.n * STAY.wc / 16 : 0,
  power: (k, x) => STAY.watt[k.watt] + (k.cool === 'v12' ? Math.min(17, Math.max(9.6, 9.6 + ((x.T ?? 15) - 5) * .37)) : 0) + (x.T == null ? 0 : 20 * Math.min(1, heatW(k, x.T, x.h) / 2000)) - k.pv * x.sun / 1000 * .65,
  gas: (k, x) => k.heat === 'gas' && x.T == null ? null : .12 / 24 + (k.cool === 'gas' ? .36 / 24 : 0) + (k.heat === 'gas' ? heatW(k, x.T, x.h) / 11500 : 0),
};
const roomOf = {water: k => k.water, wc: k => k.wc, power: k => k.ah * (k.li === 'li' ? 12.8 * .9 : 12 * .5), gas: k => k.gas};
// When the stay begins: now when you sleep here or it is evening, else at six this evening (what you use until then is not used here).
function arrival(p, at, now = Date.now()) { const h = new Date(now).getHours(), bed = bedNow(); return bed && (bed === at || p.k && bed.key === p.k) || h >= 18 || h < 5 ? now : new Date(now).setHours(18, 0, 0, 0); }
// Every store hour by hour: {r, lv: share left at each hour from the start, end: when it is empty (Infinity: lasts a week), at: the place
// has it, ask: a campsite, where it is usual, but nobody has told us}.
const TAG = {water: 'drinking_water', wc: 'sanitary_dump_station', power: 'power_supply'};
function stayPlan(p, kit, levels, hs, start = Date.now()) {
  const sky = skyAt(hs), v = viewOf(p), g = p.g || {}, now = Date.now(), hours = new Map();
  const hour = t => { if (!hours.has(t)) { const h = new Date(t).getHours(), s = sky(t); hours.set(t, {h, day: h >= 7 && h < 23, T: s.T, sun: sunOn(p, v, t + STAY.h / 2, s.c)}); } return hours.get(t); };
  return Object.keys(NEEDS).filter(r => roomOf[r](kit) > 0).map(r => {
    const room = roomOf[r](kit), set = levels[r] || [1, now], lv = []; let left = set[0] * room, end = Infinity;
    // Whole hours back from now, so that what was set two days ago has been used since.
    for (let i = -Math.min(240, Math.round((now - set[1]) / STAY.h)); i < STAY.days * 24; i++) {
      if (i >= 0) lv.push(left / room);
      const u = USE[r](kit, hour((i < 0 ? now : start) + i * STAY.h)); if (u == null) { if (i < 0) continue; return {r, unknown: true, lv: [], end: Infinity}; }
      left = Math.min(room, Math.max(0, left - u)); if (left <= 0 && i >= 0 && end === Infinity) end = start + (i + 1) * STAY.h;
    }
    if (lv[0] <= 0) end = start;
    const at = YES.has(g[TAG[r]]); return {r, lv, end: at ? Infinity : end, at, ask: p.t === 'camp' && r in TAG && g[TAG[r]] == null};
  });
}
// Nights slept before something runs out: mornings at eight that come first.
function nightsTo(end, now = Date.now()) { let n = 0; const d = new Date(now); if (d.getHours() >= 5) d.setDate(d.getDate() + 1); d.setHours(8, 0, 0, 0); while (+d <= end && n < STAY.days) { n++; d.setDate(d.getDate() + 1); } return n; }
const nightsSay = n => n >= STAY.days ? 'A week or more' : n > 1 ? `Good for ${n} nights` : n ? 'Good for one night' : 'Not for a whole night';
// What a place does for the tanks: water (tap: a tap or fountain, where a hose may not fit), wc (empties the toilet), ask (for guests first).
// Springs mapped as drinking water for their minerals are no place to fill a tank.
const MINERAL = /s(au|äu)er|heil|mineral|eisen|schwefel|sulfat/i;
function serves(p) {
  const g = p.g || {}; if (/^(private|no)$/.test(g.access)) return {};
  const hose = YES.has(g.water_point) || !/^w/.test(p.t) && YES.has(g.drinking_water), tap = !hose && (p.t === 'water' || YES.has(g.drinking_water)) && !MINERAL.test(`${p.n} ${g.description || ''}`);
  return {water: hose || tap, tap, wc: p.t === 'dump' || YES.has(g.sanitary_dump_station), ask: p.t === 'camp' || /camp/i.test(g.at) || /^(customers|permit)$/.test(g.access)};
}
// The nearest place that fills what runs out first.
function refill(r, p) {
  const ok = {water: x => serves(x).water, wc: x => serves(x).wc, gas: x => x.t === 'lpg', power: x => C.TYPES[x.t]?.group === 'sleep' && YES.has(x.g?.power_supply) && mayStay(x)}[r];
  let best = null; for (const x of [...POI.values(), ...userPois()]) { const d = hav(p, x); if (d < 60 && x.k !== p.k && (!best || d < best.d) && ok(x)) best = {p: x, d}; } return best;
}
// One choice as a row of buttons; how full a tank is; and the van's own fold, with what counts for the screen that shows it.
const segRow = (id, l, cur, vs) => `<label id="${id}L">${l}</label><div class="seg" id="${id}" role="group" aria-labelledby="${id}L">${vs.map(([v, t]) => `<button data-v="${v}" class="${v === cur ? 'on' : ''}" aria-pressed="${v === cur}">${t}</button>`).join('')}</div>`;
const bindSeg = (id, set, again) => { if ($(id)) $(id).onclick = e => { const v = e.target.closest('button')?.dataset.v; if (v == null) return; set(v); again(`#${id} [data-v="${v}"]`); }; };
const levelRow = (id, r, left) => segRow(id, 'How full is it now?', left == null ? null : Math.round((r === 'wc' ? 1 - left : left) * 4) / 4, [[0, 'Empty'], [.25, '¼'], [.5, '½'], [.75, '¾'], [1, 'Full']]);
const bindLevel = (id, r, lv, again) => bindSeg(id, v => { lv[r] = [r === 'wc' ? 1 - v : +v, Date.now()]; }, again);
function kitFold(kit, open, only) {
  const use = [['low', 'Sparing'], ['mid', 'As usual']], num = (id, l, k) => only && !only.includes(k) ? '' : `<div><label for="${id}">${l}</label><input id="${id}" data-num="${k}" type="number" inputmode="numeric" min="0" max="2000" value="${kit[k]}"></div>`;
  return `<details class="fold" id="stKit"${open ? ' open' : ''}><summary><span><span>Your van</span><small>${VANS[kit.v][0]}</small></span></summary>
        ${segRow('stV', 'Which is closest to yours?', kit.v, Object.entries(VANS).map(([k, [l]]) => [k, l]))}${segRow('stN', 'People on board', kit.n, [1, 2, 3, 4, 5, 6].map(i => [i, i]))}
        ${segRow('stWet', 'Water use', kit.wet, [...use, ['high', 'With showers']])}${only ? '' : segRow('stWatt', 'Power use', kit.watt, [...use, ['high', 'Working on board']]) + segRow('stHeat', 'Heating', kit.heat, [['gas', 'Gas'], ['diesel', 'Diesel or petrol'], ['none', 'No heating']]) + segRow('stCool', 'Fridge', kit.cool, [['v12', '12 V'], ['gas', 'Gas'], ['none', 'No fridge']]) + segRow('stLi', 'Battery type', kit.li, [['li', 'Lithium'], ['agm', 'AGM or gel']])}
        <div class="grid2">${num('stW', 'Fresh water (l)', 'water')}${num('stC', 'Toilet tank (l)', 'wc')}${num('stA', 'Battery (Ah)', 'ah')}${num('stP', 'Solar panels (W)', 'pv')}${num('stG', 'Gas (kg)', 'gas')}</div></details>`;
}
function bindKit(kit, again) {
  bindSeg('stV', v => Object.assign(kit, {v}, VANS[v][1]), again); bindSeg('stN', v => { kit.n = +v; }, again);
  for (const [id, k] of [['stWet', 'wet'], ['stWatt', 'watt'], ['stHeat', 'heat'], ['stCool', 'cool'], ['stLi', 'li']]) bindSeg(id, v => { kit[k] = v; }, again);
  sheet.querySelectorAll('[data-num]').forEach(i => i.onchange = () => { kit[i.dataset.num] = Math.min(2000, Math.max(0, +i.value || 0)); again('#' + i.id); });
}
const dayName = (t, weekday) => new Date(t).toLocaleDateString(document.documentElement.lang || 'en', {weekday});
// A store's week as a picture: how full it is, over the dark of each night.
function weekBar(x, col, p, now) {
  const W = STAY.days * 24, dark = []; for (let i = 0; i < W; i++) if (StillWx.sunEl(now + (i + .5) * STAY.h, p.lat, p.lon) < -.833) dark.push(`M${i} 0h1v30h-1z`);
  const top = x.at ? `0 4L${W} 4` : x.lv.map((l, i) => `${i} ${(30 - l * 26).toFixed(1)}`).join('L') + `L${W} ${(30 - x.lv.at(-1) * 26).toFixed(1)}`;
  const days = []; for (let i = 0; i < W; i++) { const t = now + i * STAY.h; if (new Date(t).getHours() === 12) days.push(`<i style="left:${(i / W * 100).toFixed(1)}%">${dayName(t, 'short')}</i>`); }
  return `<span class="wk" translate="no" aria-hidden="true"><svg viewBox="0 0 ${W} 30" preserveAspectRatio="none"><path d="${dark.join('')}" fill="#0a171b"/><path d="M0 30L${top}V30z" fill="${col}" fill-opacity=".3"/><path d="M${top}" fill="none" stroke="${col}" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg>${days.join('')}</span>`;
}
let stseq = 0;
// at: a spot, or a check-in anywhere.
async function openStay(at) {
  const seq = ++stseq, p = at.key && getPoi(at.key) || at, s = S.settings, title = '<h2>How long can we stay?</h2>'; window.StillMetrics?.hit('stay-long');
  if (!s.kit) {
    openSheet(`${title}<p class="muted" style="margin:4px 0 0">Water, toilet, battery and gas, worked out for this place and its weather.</p><label>Which is closest to yours?</label><div class="morning" id="stVan">${Object.entries(VANS).map(([k, [l]]) => `<button class="btn alt" data-v="${k}">${l}</button>`).join('')}</div>`);
    $('stVan').onclick = e => { const v = e.target.closest('button')?.dataset.v; if (!v) return; s.kit = {v, n: 2, wet: 'mid', watt: 'mid', ...VANS[v][1]}; save(); openStay(at); }; return;
  }
  openSheet(`${title}<p class="muted" id="stLoad">Looking at the weather and the sun…</p>`);
  const [hs] = await Promise.all([StillWx.wind(p.lat, p.lon), loadAround(p.lat, p.lon, 1)]); if (seq !== stseq || !$('stLoad')) return; // closed, or asked again
  const kit = s.kit, lv = s.level ||= {};
  const draw = (keep = []) => {
    const now = arrival(p, at), plan = stayPlan(p, kit, lv, hs, now), ends = xs => Math.min(Infinity, ...xs.map(x => x.end));
    // At a campsite the answer counts on what is usual there but unknown, says so, and gives the answer without it.
    const sure = plan.filter(x => !x.ask), alone = nightsTo(ends(plan), now), n = nightsTo(ends(sure), now), ask = n > alone ? plan.filter(x => x.ask && nightsTo(x.end, now) < n) : [], count = ask.length ? sure : plan, first = count.reduce((a, b) => b.end < a.end ? b : a, count[0]), end = ends(count), low = Math.min(99, ...(hs || []).filter(x => x.t > now - STAY.h && x.t < Math.min(end, now + 72 * STAY.h) && x.T != null).map(x => x.T));
    const fix = n < STAY.days && refill(first.r, p), ov = p.t && OVN[overnightOf(p)], g = p.g || {}, top = sheet.scrollTop;
    // Going easy on what runs out first, when that buys a night.
    const key = {water: 'wet', power: 'watt'}[first?.r], easy = key && n < STAY.days && kit[key] !== 'low' ? nightsTo(ends(stayPlan(p, {...kit, [key]: 'low'}, lv, hs, now).filter(x => count.some(y => y.r === x.r))), now) - n : 0;
    const till = x => x.at ? 'Here at the place' : x.unknown ? 'Needs the forecast' : x.end === Infinity ? 'a week or more' : x.end - now < STAY.h ? 'Empty' : null;
    const row = x => { const [l, col] = NEEDS[x.r], t = till(x);
      return `<details class="fold need" id="st-${x.r}"${keep.includes('st-' + x.r) ? ' open' : ''}><summary><span class="nm"><b>${l}</b> <span class="${x === first && n < STAY.days ? 'out' : 'muted'}">${t ? `<span>${t}</span>` : `<span>until</span> <span translate="no">${dayName(x.end, 'long')}</span>`}</span></span>${x.unknown ? '' : weekBar(x, col, p, now)}</summary>${levelRow('stL-' + x.r, x.r, x.unknown ? null : x.lv[0])}</details>`; };
    openSheet(`${title}<p class="pkway" id="stSay">${nightsSay(n)}</p>${ask.length ? `<p style="margin:4px 0 0" id="stAsk"><span>if the campsite has</span> ${ask.map(x => `<b>${{water: 'drinking water', wc: 'a place to empty the toilet', power: 'power'}[x.r]}</b>`).join(', ')}. <span>Ask when you arrive.</span><br><span class="muted"><span>Without:</span> <span>${nightsSay(alone)}</span></span></p>` : ''}${n < STAY.days ? `<p style="margin:4px 0 0" id="stWhy"><span>${{water: 'The water runs out first.', wc: 'The toilet is full first.', power: 'The battery is empty first.', gas: 'The gas runs out first.'}[first.r]}</span></p>` : ''}
      ${easy > 0 ? `<button class="btn small alt" id="stEasy" style="margin-top:12px">${easy > 1 ? `Go easy on it: ${easy} nights more` : 'Go easy on it: one night more'}</button>` : ''}
      <div class="folds" style="margin-top:12px">${plan.map(row).join('')}</div><p class="small muted" style="margin:10px 0 0">Tap one to say how full it is now. We count down from there.</p>${now > Date.now() ? '<p class="small muted" style="margin:4px 0 0" id="stFrom">Counted from six this evening.</p>' : ''}
      ${n < STAY.days ? `<div class="card ask" id="stFix"><p><b>To stay longer</b>${first.r === 'power' ? '<br><span class="small muted">A longer drive charges the battery, or a night with power:</span>' : first.r === 'gas' ? '<br><span class="small muted">LPG for a fixed tank. Bottles are swapped at many filling stations and campsites.</span>' : ''}</p>${fix ? `<button class="pk" id="stTo"><b>${nameHtml(fix.p)}</b><small><span class="km">${kmTxt(fix.d)}</span> · <span>${esc(C.TYPES[fix.p.t].label)}</span></small></button><a class="btn small" id="stGo" href="https://www.google.com/maps/dir/?api=1&destination=${fix.p.lat},${fix.p.lon}" target="_blank" rel="noopener">${ICON.nav} <span>Navigate</span></a>` : '<p class="small muted">None on our map within 60 km.</p>'}</div>` : ''}
      ${low < 0 ? `<p class="pkl"><i style="background:#6db7ff"></i><span><b>Down to ${Math.round(low)}°.</b> <span>Keep the heating on, or drain the water, so nothing freezes.</span>${kit.gas ? ' <span>Butane gives no gas in frost: use propane.</span>' : ''}</span></p>` : ''}
      ${hs ? '' : '<p class="pkl"><i style="background:var(--mute)"></i><span>No forecast right now: the battery counts on half a sky of cloud.</span></p>'}
      ${ov ? `<p class="pkl"><i style="background:${ov[1]}"></i><span><b>${ov[0]}</b>${g.maxstay ? ` · <span>Max stay</span> <span translate="no">${esc(g.maxstay)}</span>` : ''}. <span>The rules of the place come before what the van can do.</span></span></p>` : ''}
      <div class="folds">${kitFold(kit, keep.includes('stKit'))}</div>
      <p class="small muted" style="margin:14px 0 0">An estimate from typical use, the forecast and the sun over this place.</p>`);
    sheet.scrollTop = top;
    const open = () => [...sheet.querySelectorAll('details[open]')].map(d => d.id), again = sel => { save(); draw(open()); sheet.querySelector(sel)?.focus({preventScroll: true}); };
    for (const r in NEEDS) bindLevel('stL-' + r, r, lv, again);
    bindKit(kit, again);
    if ($('stEasy')) $('stEasy').onclick = () => { kit[key] = 'low'; again('#stSay'); };
    if (fix) $('stTo').onclick = () => { flyTo(fix.p.lon, fix.p.lat, 13); drill(); openPoi(fix.p.k); };
  };
  draw();
}
