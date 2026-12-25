// The van as the trip counts it: its kind, who is on board, the water tank and the toilet, and what a place does for them.
// Shares the top-level names of js/app.js (classic scripts, one global scope).
// Use per person and day: water 17 l without and 42 l with showers (HYMER), less when saving; a 21 l cassette lasts one person 7 days or
// more, two people 3 to 4.
const VANS = {van: ['Small van', {water: 40, wc: 12}], camper: ['Camper van', {water: 100, wc: 18}], home: ['Motorhome', {water: 120, wc: 18}]};
const vanKit = () => S.settings.kit || {v: 'camper', n: 2, wet: 'mid', ...VANS.camper[1]};
const NEEDS = {water: ['Fresh water', '#3aa0ff'], wc: ['Toilet', '#c77dff']}, WET = {low: 8, mid: 17, high: 42};
const useOf = (r, kit) => kit.n * (r === 'wc' ? 3 : WET[kit.wet]); // litres a day
// What a place does for the tanks: water (tap: a tap or fountain, where a hose may not fit), wc (empties the toilet), ask (for guests first).
// Springs mapped as drinking water for their minerals are no place to fill a tank.
const MINERAL = /s(au|äu)er|heil|mineral|eisen|schwefel|sulfat/i;
function serves(p) {
  const g = p.g || {}; if (/^(private|no)$/.test(g.access)) return {};
  const hose = YES.has(g.water_point) || !/^w/.test(p.t) && YES.has(g.drinking_water), tap = !hose && (p.t === 'water' || YES.has(g.drinking_water)) && !MINERAL.test(`${p.n} ${g.description || ''}`);
  return {water: hose || tap, tap, wc: p.t === 'dump' || YES.has(g.sanitary_dump_station), ask: p.t === 'camp' || /camp/i.test(g.at) || /^(customers|permit)$/.test(g.access)};
}
// One choice as a row of buttons; how full a tank is; and the van's own fold.
const segRow = (id, l, cur, vs) => `<label id="${id}L">${l}</label><div class="seg" id="${id}" role="group" aria-labelledby="${id}L">${vs.map(([v, t]) => `<button data-v="${v}" class="${v === cur ? 'on' : ''}" aria-pressed="${v === cur}">${t}</button>`).join('')}</div>`;
const bindSeg = (id, set, again) => { if ($(id)) $(id).onclick = e => { const v = e.target.closest('button')?.dataset.v; if (v == null) return; set(v); again(`#${id} [data-v="${v}"]`); }; };
const levelRow = (id, r, left) => segRow(id, 'How full is it now?', left == null ? null : Math.round((r === 'wc' ? 1 - left : left) * 4) / 4, [[0, 'Empty'], [.25, '¼'], [.5, '½'], [.75, '¾'], [1, 'Full']]);
const bindLevel = (id, r, lv, again) => bindSeg(id, v => { lv[r] = [r === 'wc' ? 1 - v : +v, Date.now()]; }, again);
function kitFold(kit, open) {
  const num = (id, l, k) => `<div><label for="${id}">${l}</label><input id="${id}" data-num="${k}" type="number" inputmode="numeric" min="0" max="2000" value="${kit[k]}"></div>`;
  return `<details class="fold" id="stKit"${open ? ' open' : ''}><summary><span><span>Your van</span><small>${VANS[kit.v][0]}</small></span></summary>
        ${segRow('stV', 'Which is closest to yours?', kit.v, Object.entries(VANS).map(([k, [l]]) => [k, l]))}${segRow('stN', 'People on board', kit.n, [1, 2, 3, 4, 5, 6].map(i => [i, i]))}
        ${segRow('stWet', 'Water use', kit.wet, [['low', 'Sparing'], ['mid', 'As usual'], ['high', 'With showers']])}
        <div class="grid2">${num('stW', 'Fresh water (l)', 'water')}${num('stC', 'Toilet tank (l)', 'wc')}</div></details>`;
}
function bindKit(kit, again) {
  bindSeg('stV', v => Object.assign(kit, {v}, VANS[v][1]), again); bindSeg('stN', v => { kit.n = +v; }, again); bindSeg('stWet', v => { kit.wet = v; }, again);
  sheet.querySelectorAll('[data-num]').forEach(i => i.onchange = () => { kit[i.dataset.num] = Math.min(2000, Math.max(0, +i.value || 0)); again('#' + i.id); });
}
const dayName = (t, weekday) => new Date(t).toLocaleDateString(document.documentElement.lang || 'en', {weekday});
