// Where you have been, fetched with the screens that show it: the collection of places with a tick on each, the question
// after a night close by, your own stars. The answer itself, been(id), lives in js/quests.js so the map and trips share it.
// Shares the top-level names of js/app.js (classic scripts, one global scope).

// Newer phrases of these screens and the trip planner live in data/trip.<lang>.json, so the first screen stays fast. need() waits for them.
if (window.StillMore) window.StillWords = fetch(`data/trip.${StillLang.lang}.json`).then(r => r.json()).then(StillMore).catch(() => {});

// Capes and small islands lie outside the simple country outlines, so these are named (tests/smoke.js checks that none is missing).
const CAPES = {sandhamn: 'Sweden', henningsvaer: 'Norway', nagu: 'Finland', grenen: 'Denmark', landsend: 'United Kingdom', slea: 'Ireland'};
const landOf = L => L.cc ||= CAPES[L.id] || countryAt(L.lat, L.lon);
// Every place by country: where you are now first, then where you have seen most, then the nearest. Must-sees lead each country.
function placeGroups() {
  const at = here(), home = countryAt(at.lat, at.lon), by = {};
  for (const L of Object.values(C.LM)) (by[landOf(L) || 'Europe'] ||= []).push(L);
  const near = ls => Math.min(...ls.map(L => hav(at, L))), n = ls => ls.filter(L => been(L.id)).length;
  return Object.entries(by).map(([cc, ls]) => ({cc, n: n(ls), km: near(ls), ls: ls.sort((a, b) => (C.SEE[a.id]?.[0] || 1) - (C.SEE[b.id]?.[0] || 1) || a.name.localeCompare(b.name))}))
    .sort((a, b) => (b.cc === home) - (a.cc === home) || b.n - a.n || a.km - b.km);
}
// Two taps, two meanings: the photo opens the place, the round tick says "I have been here".
const placeTile = L => `<div class="tile${been(L.id) ? ' on' : ''}"><button class="shot" data-see="${L.id}">${C.PH[L.id] ? `<img src="data/photos/${L.id}.webp" alt="" loading="lazy" decoding="async">` : ''}<span class="cap"><b id="pl-${L.id}" translate="no">${esc(shortName(L))}</b></span></button><button class="tick" data-been="${L.id}" aria-pressed="${been(L.id)}" aria-label="I have been here" aria-describedby="pl-${L.id}">${ICON.check}</button></div>`;
const share = (n, of) => `<i class="ring" style="--p:${n / of * 100}%" aria-hidden="true">${n === of ? ICON.check : ''}</i>`;
let groups = [];
function placesHtml() {
  groups = placeGroups(); const all = Object.keys(C.LM).length, ids = beenIds();
  return `<div class="card count"><p><b data-n>${ids.length}</b> <span data-of>of ${all} beautiful places</span></p><div class="qbar"><i style="width:${ids.length / all * 100}%"></i></div><p class="small muted">Tick where you have been. New trips then take you somewhere new.</p></div>
    <div class="folds">${groups.map((g, i) => `<details class="fold" data-g="${i}" ${i ? '' : 'open'}><summary>${share(g.n, g.ls.length)}<span><span>${esc(g.cc)}</span><small>${g.n} of ${g.ls.length}</small></span></summary><div class="pics">${i ? '' : g.ls.map(placeTile).join('')}</div>${i ? '' : credits(g.ls.map(L => L.id))}</details>`).join('')}</div>`;
}
// A tick changes only itself and the counts, so nothing moves under the thumb. see(id) opens a place.
function bindPlaces(root, see) {
  root.querySelectorAll('[data-g]').forEach(d => d.addEventListener('toggle', () => { const p = d.querySelector('.pics'), ls = groups[d.dataset.g].ls; if (d.open && !p.childElementCount) { p.innerHTML = ls.map(placeTile).join(''); p.insertAdjacentHTML('afterend', credits(ls.map(L => L.id))); } }));
  root.addEventListener('click', e => {
    const s = e.target.closest('[data-see]'), b = e.target.closest('[data-been]'); if (s) return see(s.dataset.see); if (!b) return;
    const id = b.dataset.been, on = !been(id), d = b.closest('[data-g]'), g = groups[d.dataset.g]; setBeen(id, on); standBy(id);
    b.setAttribute('aria-pressed', on); b.parentElement.classList.toggle('on', on); g.n += on ? 1 : -1;
    d.querySelector('small').textContent = `${g.n} of ${g.ls.length}`; d.querySelector('.ring').outerHTML = share(g.n, g.ls.length);
    const n = beenIds().length; root.querySelector('[data-n]').textContent = n; root.querySelector('.qbar i').style.width = n / Object.keys(C.LM).length * 100 + '%';
  });
}
async function openPlaces() {
  await Promise.all([C.photos, countriesReady.catch(() => {})]); drill(); draft = null; selKey = null; setSel();
  openSheet(`<h2>Places you have been to</h2><div id="plAll" style="margin-top:14px">${placesHtml()}</div>`);
  bindPlaces($('plAll'), id => { drill(); openLandmark(id); });
}

// A night 3 to 15 km away proves nothing about the sight itself, so ask instead of guessing.
const askNight = id => S.been?.[id] == null && !been(id) && nightBy(id, 15);
const askSeen = id => { const c = askNight(id); return c ? `<div class="card ask" data-ask="${id}"><p><b translate="no">${esc(shortName(C.LM[id]))}</b> <span>is ${hav(c, C.LM[id]).toFixed(0)} km from where you slept. Did you see it?</span></p><div class="row"><button class="btn small alt" data-yes>Yes</button><button class="btn small alt" data-not>Not yet</button></div></div>` : ''; };
function bindAsk(done) {
  const el = sheet.querySelector('[data-ask]'); if (!el) return; const id = el.dataset.ask;
  el.onclick = e => { const y = e.target.closest('[data-yes]'); if (!y && !e.target.closest('[data-not]')) return; setBeen(id, !!y); el.remove(); toast(y ? SAVED : 'Good to know<small>Your trips can still take you there.</small>'); done?.(); };
}
const SAVED = 'Saved to your places<small>New trips take you somewhere new.</small>';

// Your stars, only once the phone or a night has been there: they make the gold, silver and bronze everyone sees.
const rateBox = id => been(id) && ST.lmSeen.has(id) ? `<label>How good was it?</label><div class="seg stars" id="lmStars" role="group">${[1, 2, 3, 4, 5].map(n => `<button data-n="${n}" class="${n <= S.grades?.[id] ? 'on' : ''}" aria-pressed="${S.grades?.[id] === n}" aria-label="${n} of 5">★</button>`).join('')}</div>` : '';
function bindRate(id) {
  if ($('lmStars')) $('lmStars').onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const n = +b.dataset.n, L = C.LM[id]; S.grades = {...S.grades, [id]: n}; save();
    $('lmStars').querySelectorAll('button').forEach(x => { x.classList.toggle('on', +x.dataset.n <= n); x.setAttribute('aria-pressed', x === b); });
    window.StillSync?.addGrade({sight: id, stars: n, lat: L.lat, lon: L.lon, author: S.profile?.name || 'Traveller', lvl: ST.level}); toast('Thank you<small>Your stars help the next traveller choose.</small>'); // the sight's own position, never yours
  };
}
// Ticked while standing there: it counts for the quest lines like a night close by. Never asks for location, only uses it where it is already allowed.
async function standBy(id) {
  const L = C.LM[id], ok = m => { if (hav(m, L) > 5 || !been(id) || ST.lmSeen.has(id)) return; const before = ST; S.stood = {...S.stood, [id]: Date.now()}; save(); refresh(); if (ST.xp > before.xp) need('act').then(y => y && celebrate(before, ST, shortName(L), 1)); if ($('lmBeen')?.dataset.id === id) openLandmark(id); };
  if (!been(id) || ST.lmSeen.has(id)) return; if (me && Date.now() - me.t < 30 * 60e3) return ok(me);
  if ((await navigator.permissions?.query({name: 'geolocation'}).then(r => r.state, () => '')) === 'granted') locate(ok, null, true);
}

// Country outlines behind a set of points, fitted into box [x, y, w, h] and clipped to it across the canvas; returns lon, lat -> pixels.
function drawLand(g, cs, box) {
  let [x0, y0, x1, y1] = [Math.min(...cs.map(c => c.lon)), Math.min(...cs.map(c => c.lat)), Math.max(...cs.map(c => c.lon)), Math.max(...cs.map(c => c.lat))];
  const k = Math.cos((y0 + y1) / 2 * rad), pad = Math.max(.6, (x1 - x0) * .15, (y1 - y0) * .15); x0 -= pad / k; x1 += pad / k; y0 -= pad; y1 += pad;
  const s = Math.min(box[2] / ((x1 - x0) * k), box[3] / (y1 - y0)), W = g.canvas.width;
  const ox = box[0] + (box[2] - (x1 - x0) * k * s) / 2, oy = box[1] + (box[3] - (y1 - y0) * s) / 2, P = (lon, lat) => [ox + (lon - x0) * k * s, oy + (y1 - lat) * s];
  const wx = ox / k / s, wy = oy / s; // the land fills the canvas past the box, not only the points' own rectangle
  g.save(); g.beginPath(); g.rect(0, box[1], W, box[3]); g.clip(); g.fillStyle = '#1f4a52'; g.strokeStyle = '#2f6670'; g.lineWidth = 2;
  for (const f of countryFeats) { const b = f.bbox; if (b[2] < x0 - wx || b[0] > x1 + wx || b[3] < y0 - wy || b[1] > y1 + wy) continue; const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    for (const p of polys) { g.beginPath(); for (const r of p) r.forEach(([lon, lat], i) => { const [x, y] = P(lon, lat); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.fill('evenodd'); g.stroke(); } }
  return P;
}
