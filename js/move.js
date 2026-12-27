// Asked to move: the nearest places meant for a night, by real driving time, one tap from the drive there. The place
// you leave gets a dated "moved on here" for the next van (knocks() in js/spot.js shows it). Works with no signal, by distance along the road (js/roads.js).
// Shares the top-level names of js/app.js (classic scripts, one global scope).
const KWHO = [['police', 'Police or ranger'], ['owner', 'Owner or guard'], ['other', 'Someone else']], KWHEN = [['evening', 'Evening'], ['night', 'Night'], ['morning', 'Morning']];
const partOfDay = (h = new Date().getHours()) => h >= 17 && h < 23 ? 'evening' : h >= 23 || h < 6 ? 'night' : h < 12 ? 'morning' : '';
// Saves and shares that a van was moved on from p. Told more within the day (who, when), the same report is replaced, not counted twice.
function knock(p, who = 'yes', at = '') {
  const rs = S.reports[p.k] ||= [], last = rs.at(-1), more = last?.ko && Date.now() - last.t < 24 * 36e5, now = Date.now();
  const c = S.checkins.filter(c => c.key === p.k && now - c.t < 40 * 36e5).at(-1);
  if (more) Object.assign(last, {ko: who, kt: at}); else { countNight(p.k, 'moved', c); rs.push({overnight: 'no', price: '', amount: '', quiet: 0, has: [], note: '', t: now, date: today(), sparse: sparseAt(p), ko: who, kt: at}); }
  save(); posted();
  window.StillSync?.addReport({spot_key: p.k, lat: p.lat, lon: p.lon, overnight: 'no', price: '', amount: '', quiet: 0, has: [], note: '', ko: who, kt: at, author: S.profile?.name || 'Traveller', lvl: ST.level});
  refresh(); refreshDetail(); // no chime and no confetti: it may be two in the morning
}
// The morning after: the warning is already saved, who and when are extra.
function knockAsk(p) {
  let at = '';
  openSheet(`<h2 style="margin-bottom:4px">Who asked you to move?</h2><p class="small muted" style="margin:0 0 12px">Your warning is saved. This helps the next van a little more.</p>
    <label>When was it?</label><div class="seg" id="kWhen">${KWHEN.map(([k, l]) => `<button data-v="${k}" aria-pressed="false">${l}</button>`).join('')}</div>
    <label>Who was it?</label><div class="morning">${KWHO.map(([k, l]) => `<button class="btn alt" data-who="${k}">${l}</button>`).join('')}</div>
    <div class="row" style="margin-top:10px"><button class="btn ghost small" data-close>Skip</button></div>`);
  $('kWhen').onclick = e => { const b = e.target.closest('button'); if (!b) return; at = b.dataset.v; $('kWhen').querySelectorAll('button').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); };
  sheet.querySelectorAll('[data-who]').forEach(b => b.onclick = () => { knock(p, b.dataset.who, at); toast('Thank you. The next van will know.'); openPoi(p.k); });
}
// Driving minutes from a to each place, at a van's pace; null where no road goes. Nothing at all without signal.
async function minutesTo(a, ps) {
  if (!navigator.onLine || !ps.length) return null;
  try {
    const pts = [a, ...ps].map(p => (+p.lon).toFixed(3) + ',' + (+p.lat).toFixed(3)).join(';'), api = window.STILL_CONFIG?.api;
    const j = await (await fetch(api ? `${api}/table/${pts}` : `https://router.project-osrm.org/table/v1/driving/${pts}?annotations=duration,distance`, {signal: AbortSignal.timeout(2500)})).json();
    return j.code === 'Ok' ? j.durations[0].slice(1).map(s => s == null ? null : Math.max(1, Math.round(s / 60 * 1.2))) : null;
  } catch (e) { return null; }
}
const lateNow = (h = new Date().getHours()) => h >= 21 || h < 7;
// Ranked in minutes. At night a campsite counts 25 min further away (its gate or reception may be shut), a place that may be out of
// season 15, one nobody checked 5. Left out: banned, private, closed or too small, moved on lately, only in a directory (mayStay, js/spot.js).
function waysOut(from, skip) {
  const late = lateNow(), road = roadsFrom(from);
  return [...POI.values(), ...userPois()].filter(p => C.TYPES[p.t]?.group === 'sleep' && p.k !== skip && hav(from, p) <= 80 && hav(from, p) > .3 && mayStay(p))
    .map(p => ({p, d: hav(from, p), by: road ? Math.min(road(p), 999) : hav(from, p) * 1.3, late: late && p.t === 'camp', extra: (late && p.t === 'camp' ? 25 : 0) + (openIn(p) === -1 ? 15 : 0) + (tierOf(p)[0] === 'unchecked' ? 5 : 0)}))
    .sort((a, b) => a.by + a.extra - b.by - b.extra).slice(0, 12);
}
let mvseq = 0;
// k: the spot to leave. Without one it is tonight's check-in. Already driven off: the places are near you, the warning is still for that spot.
async function openMove(k) {
  const seq = ++mvseq, fix = () => me && Date.now() - me.t < 30 * 60e3, bed = bedNow(); window.StillMetrics?.hit('asked-to-move');
  openSheet('<h2>Asked to move?</h2><p class="small muted" id="mLoad">Loading places…</p>');
  if (!k && !bed && !fix()) await new Promise(r => locate(r, r, true));
  const here0 = k && getPoi(k) || (bed && !(fix() && hav(me, bed) > 3) ? bed : here());
  // On a weak signal one piece of the map can hang for ever: after 5 seconds the places already here answer.
  const all = Promise.all([loadAround(here0.lat, here0.lon, 1), loadRoads(here0), bed && loadAround(bed.lat, bed.lon, 0), countriesReady.catch(() => {})]);
  await Promise.race([all, new Promise(r => setTimeout(r, 5000))]);
  if (!waysOut(here0, k || bed?.key).length) await all;
  const p = getPoi(k || bed?.key), cc = countryAt(here0.lat, here0.lon); let list = waysOut(here0, p?.k);
  const min = await minutesTo(here0, list.map(x => x.p));
  if (min) list = list.map((x, i) => ({...x, min: min[i]})).filter(x => x.min != null).sort((a, b) => a.min + a.extra - b.min - b.extra);
  if (seq !== mvseq || !$('mLoad')) return; // closed, or asked again
  const [first, ...rest] = list.slice(0, 4), far = x => x.min ? `${x.min} min drive` : kmTxt(x.d), go = p => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}`;
  const said = x => `${TIERCHIP(x.p)} · <span>${esc(C.TYPES[x.p.t].label)}</span>${x.late ? ' · <span>reception may be closed now</span>' : ''}${[{free: 'free', paid: 'paid'}[feeInfo(x.p)[0]], x.p.t !== 'camp' && hasWc(x.p.g || {}) && 'toilets'].filter(Boolean).map(f => ` · <span>${f}</span>`).join('')}`, why = first && overnightInfo(first.p);
  openSheet(`<h2>Asked to move?</h2><p class="small muted" style="margin:4px 0 0"><span>Stay calm and friendly. These are the nearest places to try.</span>${list.slice(0, 4).some(x => tierOf(x.p)[0] === 'unchecked') ? ' <span>Unchecked means no night confirmed there lately. Read the signs.</span>' : ''}</p>
    ${first ? `<div class="card pick" id="mPick"><p class="small"><b>Best place to go now</b></p><button class="pk" data-k="${esc(first.p.k)}"><b>${nameHtml(first.p)}</b><small><span class="km">${far(first)}</span> · ${said(first)}</small></button>
      <p class="small" style="margin-bottom:10px"><b>${OVN[why[0]][0]}</b> <span class="muted">${why[1].map(x => `<span${/^\(.+\),?$/.test(x) ? ' translate="no"' : ''}>${esc(x)}</span>`).join(' ')}</span></p>
      <div class="row"><a class="btn" id="mGo" href="${go(first.p)}" target="_blank" rel="noopener">${ICON.nav} <span>Navigate</span></a><button class="btn alt" data-k="${esc(first.p.k)}">Details</button></div></div>
    <ul class="list">${rest.map(x => `<li><button data-k="${esc(x.p.k)}">${typeIcon(x.p.t)}<span><b>${nameHtml(x.p)}</b><small>${said(x)}</small></span><span class="km">${far(x)}</span></button></li>`).join('')}</ul>`
    : '<p>No place within 80 km where we can say a night is likely.</p>'}
    <p class="small" style="margin:14px 0 0"><b>Had a drink, or too tired?</b> <span>Do not drive. Say so, and ask to stay until morning.</span></p>
    ${p ? `<div class="card ask" id="mWarn"><p><b>Warn the next van</b><br><span class="small muted">Who asked you to move? Shared with the date, never where you go next.</span></p><div class="seg">${KWHO.map(([w, l]) => `<button data-who="${w}">${l}</button>`).join('')}</div></div>` : ''}
    <div class="folds">${C.OFFICER?.[cc] ? '<button class="fold" id="mCop">Show an officer</button>' : ''}<button class="fold" id="mAll">All sleep spots near here</button></div>`);
  if (first) { $('mGo').onclick = () => sentTo([first.p.k]); navSafe(first.p); }
  sheet.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { const q = getPoi(b.dataset.k); sentTo([q.k]); flyTo(q.lon, q.lat, 13); drill(); openPoi(q.k); });
  sheet.querySelectorAll('[data-who]').forEach(b => b.onclick = () => { knock(p, b.dataset.who, partOfDay()); $('mWarn').innerHTML = '<p role="status"><b>Thank you. The next van will know.</b></p>'; });
  if ($('mCop')) $('mCop').onclick = () => { drill(); officerSheet(cc, p); };
  $('mAll').onclick = () => { drill(); openTonight({lat: here0.lat, lon: here0.lon}); };
}
