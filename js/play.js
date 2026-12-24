// Game and profile screens, fetched on first use: quests, journal, van garage, Me.
// Shares the top-level names of js/app.js (classic scripts, one global scope); its functions replace the stubs there.

// ================= quests =================
// Quest line blurbs, kept out of the first screen's content.js.
const QB = {
  'ntr-north': 'Drive Norway\'s official National Tourist Routes above the Arctic Circle and along the northern coast.',
  'ntr-fjord': 'Hairpins, glaciers and fjords on the most famous mountain roads.',
  'ntr-south': 'High plateaus, waterfalls and the long sandy coast of Jæren.',
  'se-coast': 'From the cliffs of Skåne to the High Coast and Gotland.',
  'se-wild': 'Forests, fells and the E45 up to Lapland.',
  'fi': 'A thousand lakes, an archipelago and the fells of Lapland.',
  'pt-algarve': 'Golden cliffs, sea caves and the Ria Formosa lagoon, from Europe\'s south-west corner to Spain.',
  'es-andalucia': 'Mountain towns, the Alhambra, the El Chorro gorge walk and the windy beaches of Tarifa.',
  'es-levante': 'Rice fields by a lagoon, a rock rising from the sea, a castle village and Europe\'s largest palm grove.',
  'dk': 'Where two seas meet, a moving dune and white chalk cliffs.',
  'fr-west': 'A tidal abbey, chalk arches, a walled corsair city, pink granite and thousands of standing stones.',
  'fr-provence': 'Europe\'s grandest canyon, lavender fields, a hill village, a Roman aqueduct, white cliffs and wild horses.',
  'fr-southwest': 'Europe\'s tallest dune, surf towns, a mountain amphitheatre, a medieval fortress and the cliff villages of the Dordogne.',
  'fr-alps': 'Mont Blanc, clear alpine lakes, the Vercors cliffs and the red gorges behind Nice.',
  'it-dolomites': 'Emerald lakes under pale peaks, the Tre Cime, Val Gardena and the olive shores of Garda.',
  'it-tuscany': 'Cypress roads of the Val d\'Orcia, towered towns, the Leaning Tower and five cliff villages by the sea.',
  'it-south': 'The Amalfi coast, Pompeii, the cave city of Matera, cone-roofed trulli and the sea cliffs of Puglia.',
  'it-sicily': 'Europe\'s tallest active volcano, Greek temples, white marl cliffs and warm winter beaches.',
  'adriatic': 'Terraced waterfalls, walled Dubrovnik, the harbour towns of Istria, Lake Bled and the emerald Soča.',
  'alps': 'A valley of waterfalls, the Matterhorn, Lucerne, the Rhine Falls and lakeside Hallstatt.',
  'de': 'A fairy-tale castle, a walled medieval town, alpine Königssee, the Rhine and Moselle and the sandstone Bastei.',
  'benelux': 'A village of canals, a row of old windmills, heath and forest, medieval Bruges and the island of Texel.',
  'gb-scotland': 'Glencoe, the Old Man of Storr, a castle on a loch, Loch Ness, the far north coast and the Cairngorms.',
  'gb-england': 'Lakes and fells, Snowdon, Land\'s End, the Jurassic Coast, the Peak District and Stonehenge.',
  'ie': 'The Cliffs of Moher, the Giant\'s Causeway, Dingle, Kerry, Connemara and the monastic valley of Glendalough.',
  'es-north': 'The Picos de Europa, San Sebastián, a chapel on a sea rock, the cathedral beach, Santiago and a desert.',
  'pt-north': 'Nazaré\'s giant waves, the palaces of Sintra, a walled village, Douro vineyards and Portugal\'s wildest mountains.',
  'gr': 'Monasteries on rock towers, Delphi, Olympia, the theatre of Epidaurus and a perfect horseshoe beach.',
  'central': 'Sandstone gorges and arches, a castle town on a river bend, a salt mine, old Kraków and the lakes of the Tatras.',
};
const qNear = q => Math.min(...q.ids.map(id => hav(here(), C.LM[id]))); // quest lines closest to the traveller come first
// Quests and the van sit one step past Me: Back (on screen or the phone's) returns there.
const BACK_ME = `<button class="back" data-me>${ICON.back}Back</button>`;
for (const id of ['questsOut', 'garageOut']) $(id).addEventListener('click', e => { if (e.target.closest('[data-me]')) history.state?.tab > 1 ? history.back() : setView('me'); });
function renderQuests() {
  const w = ST.thisWeek;
  $('questsOut').innerHTML = `${BACK_ME}<div class="sectionhead"><div><h2>Quests</h2><p class="muted" style="margin:4px 0 0">Weekly missions keep the map fresh. Quest lines take you to the best places on the road, nearest first.</p></div></div>
  ${sunMission() ? `<div style="margin-bottom:22px">${sunMission()}</div>` : ''}<h3 style="margin:0 0 10px">This week's missions</h3>
  <div class="card missions">${MISSIONS.map(m => { const v = Math.min(m.n, m.f(w)), done = v >= m.n; return `<div><i class="ring" style="--p:${v / m.n * 100}%" aria-hidden="true">${done ? ICON.check : ''}</i><span><b>${esc(m.t)}</b><small>+150 XP, +80 coins</small></span><span class="tag">${done ? 'Done' : v + '/' + m.n}</span></div>`; }).join('')}</div>
  <h3 style="margin:28px 0 10px">Quest lines · ${ST.questsDone} of ${C.QUESTS.length} complete</h3>
  <div class="cards">${[...ST.quests].sort((a, b) => qNear(a.q) - qNear(b.q)).map(({q, got, done}) => { const ids = [...q.ids].sort((a, b) => !!C.PH?.[b] - !!C.PH?.[a] || hav(here(), C.LM[a]) - hav(here(), C.LM[b])), top = C.PH?.[ids[0]] && C.LM[ids[0]];
    return `<section class="card quest" style="--q:${q.color}">${top ? `<figure class="shot"><img src="data/photos/${top.id}.webp" alt="" decoding="async" loading="lazy"><figcaption class="cap"><b>${esc(q.name)}</b></figcaption></figure>` : `<h3>${esc(q.name)}</h3>`}
    <div class="qbar"><i style="width:${Math.min(100, got.length / q.need * 100)}%"></i></div>
    <p class="small" style="margin:0;display:flex;justify-content:space-between;gap:10px"><b>${done ? 'Complete' : `${Math.min(got.length, q.need)}/${q.need}`}</b><span class="muted"><span>+${q.xp} XP</span> · <span>${q.coins} coins</span></span></p>
    <p class="small muted" style="margin:8px 0 0"><span>${esc(QB[q.id])}</span> <span>Sleep within 15 km of any ${q.need} of ${q.ids.length}.</span></p>
    <div class="stops">${q.ids.map(id => `<button class="stop ${ST.lmSeen.has(id) ? 'done' : been(id) ? 'been' : ''}" data-lm="${id}">${esc(shortName(C.LM[id]))}</button>`).join('')}</div></section>`; }).join('')}</div>${credits(ST.quests.flatMap(({q}) => q.ids))}`;
  if (!C.PH) C.photos?.then(() => view === 'quests' && renderQuests());
}
$('questsOut').addEventListener('click', e => { const s = e.target.closest('[data-lm]'); if (!s) return; const L = C.LM[s.dataset.lm]; setView('map'); flyTo(L.lon, L.lat, 9); openLandmark(L.id); });

// ================= journal =================
let jTab = 'nights';
function renderJournal() {
  const es = [...ST.per].reverse(), cur = S.settings.cur, tab = (id, l) => `<button data-j="${id}" class="${jTab === id ? 'on' : ''}" aria-pressed="${jTab === id}">${l}</button>`;
  const head = `<div class="sectionhead"><h2>Journal</h2></div><div class="tabs2">${tab('nights', 'Nights')}${tab('places', 'Places')}</div>`;
  if (jTab === 'places') {
    $('journalOut').innerHTML = `${head}<div id="jPlaces">${placesHtml()}</div>`;
    return bindPlaces($('jPlaces'), id => { setView('map'); openPlaces().then(() => { drill(); openLandmark(id); }); });
  }
  $('journalOut').innerHTML = `${head}${ST.count ? `<p class="muted" style="margin:0 0 12px"><span>${ST.count} check-ins</span> · ${fmt(ST.km)} km · <span>${ST.nights} nights</span> · ${fmt(ST.spend)} ${esc(cur)} <span>spent</span></p>
  <button class="btn wide" id="jNew" style="margin-top:0">${ICON.pin} Check in</button><div class="acts4" style="margin-bottom:14px"><button id="jShare">${ICO.share}<span>Share with family</span></button><button id="jCard">${ICO.pic}<span>Trip card</span></button></div>` : ''}
  ${es.length ? es.map(({c, parts, gained}) => `<article class="card night">${c.photo ? `<img data-photo="${esc(c.photo)}" alt="Photo from ${esc(c.name)}">` : ''}
    <div class="row" style="justify-content:space-between;flex-wrap:nowrap;align-items:baseline"><b translate="no">${esc(c.name)}</b><span class="small muted" style="flex:none">${fmtDate(c.date)}</span></div>
    <p class="small muted" style="margin:2px 0 0">${c.cc ? `<span>${esc(c.cc)}</span> · ` : ''}<span>${c.nights} night${c.nights == 1 ? '' : 's'}</span> · <span>${(STAYS.find(s => s[0] === c.stay) || ['', 'Other'])[1]}</span>${c.km !== '' ? ' · ' + fmt(c.km) + ' km' : ''}${c.spend !== '' ? ' · ' + fmt(c.spend) + ' ' + esc(cur) : ''}</p>
    ${c.note ? `<p style="margin:8px 0 0;white-space:pre-wrap" translate="no">${esc(c.note)}</p>` : ''}
    <details class="fold"><summary><span class="xpb">+${gained} XP</span><span class="muted">More</span></summary><div class="xpchips">${parts.map(p => `<span>${esc(p[0])} +${p[1]}</span>`).join('')}</div>
    <div class="row" style="margin-top:8px"><button class="btn small alt" data-show="${c.id}">Show on map</button><button class="btn small alt" data-edit="${c.id}">Edit</button><button class="btn small ghost" data-del="${c.id}">Delete</button></div></details></article>`).join('')
  : '<div class="card empty"><h3>No nights logged yet</h3><p class="muted">Check in where you sleep tonight. Stillspot turns it into a journal, a travel map and XP.</p><button class="btn wide" id="jNew">Check in</button><button class="btn alt wide" id="jFind">Find a place to sleep</button></div>'}`;
  fillPhotos($('journalOut'));
}
$('journalOut').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.j) { jTab = b.dataset.j; return renderJournal(); }
  if (b.id === 'jNew') { draft = null; openCheckin(); return; }
  if (b.id === 'jFind') { setView('map'); $('tonightBtn').click(); return; }
  if (b.id === 'jShare') { shareTrip(); return; }
  if (b.id === 'jCard') { tripCard(); return; }
  const c = S.checkins.find(x => x.id === (b.dataset.edit || b.dataset.del || b.dataset.show)); if (!c) return;
  if (b.dataset.edit) openCheckin(c);
  if (b.dataset.show) { setView('map'); flyTo(c.lon, c.lat, c.key ? 13 : 11); if (c.key) loadAround(c.lat, c.lon, 0).then(() => getPoi(c.key) && openPoi(c.key)); }
  if (b.dataset.del) confirmBox(`Delete the check-in at ${esc(c.name)}?`, 'The XP it earned goes with it.', 'Delete', () => { S.checkins = S.checkins.filter(x => x !== c); if (c.photo) idb.del(c.photo); save(); refresh(); renderAll(); });
});

// ================= garage =================
let slot = 'paint';
function vanSVG(eq) {
  const P = COS[eq.paint] || COS['p-sand'], body = P.hex2 ? 'url(#vp)' : P.hex, roof = eq.roof, gear = eq.gear, wh = eq.wheels, dc = eq.decal;
  const wheel = cx => `<g><circle cx="${cx}" cy="172" r="${wh === 'w-at' ? 29 : 26}" fill="#1d1f22"/>${wh === 'w-at' ? Array.from({length: 12}, (_, i) => `<rect x="${cx - 2}" y="141" width="4" height="7" fill="#1d1f22" transform="rotate(${i * 30} ${cx} 172)"/>`).join('') : ''}<circle cx="${cx}" cy="172" r="13" fill="${wh === 'w-gold' ? '#e8c060' : '#b9c0c6'}"/><circle cx="${cx}" cy="172" r="4" fill="#1d1f22"/></g>`;
  const decal = {'d-stripes': '<g><rect x="42" y="128" width="300" height="6" fill="#ff5d3a"/><rect x="42" y="136" width="304" height="6" fill="#ffd166"/><rect x="42" y="144" width="308" height="6" fill="#2ec4b6"/></g>', 'd-mtn': '<path d="M60 150 L95 112 L118 134 L148 98 L190 150 Z" fill="#0b2228" opacity=".55"/><path d="M148 98 L158 110 L140 110 Z" fill="#fff" opacity=".8"/>', 'd-waves': '<path d="M44 140 q15 -14 30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 V152 H44 Z" fill="#2b7bb9" opacity=".8"/>', 'd-aurora': '<path d="M50 130 C100 95 150 150 200 110 S300 120 330 100 L330 118 C300 138 250 130 200 128 S100 150 50 146 Z" fill="url(#au)" opacity=".85"/>'}[dc] || '';
  const roofs = {'r-box': '<rect x="120" y="50" width="140" height="24" rx="12" fill="#2a2d31"/>', 'r-solar': '<g fill="#1f3d7a" stroke="#9cb4e8" stroke-width="1.5"><path d="M78 70 L84 60 H170 L164 70 Z"/><path d="M180 70 L186 60 H272 L266 70 Z"/></g>', 'r-poptop': '<path d="M62 74 L92 34 H282 L292 74 Z" fill="#f6efe2" stroke="#0b2228" stroke-width="2"/><rect x="130" y="44" width="50" height="18" rx="4" fill="#23414a"/>', 'r-tent': '<rect x="88" y="42" width="180" height="32" rx="8" fill="#6e7d45"/><path d="M96 58 H260" stroke="#e9d3a8" stroke-width="2" stroke-dasharray="5 4"/>'}[roof] || '';
  const hi = ['r-box', 'r-poptop', 'r-tent'].includes(roof), gy = hi ? (roof === 'r-poptop' ? 26 : 36) : 60;
  const gears = {'g-surf': `<ellipse cx="190" cy="${gy}" rx="120" ry="7" fill="#ffd166" stroke="#0b2228" stroke-width="2"/><path d="M80 ${gy} H300" stroke="#ff5d3a" stroke-width="2"/>`, 'g-kayak': `<path d="M70 ${gy} Q190 ${gy - 18} 315 ${gy} Q190 ${gy + 12} 70 ${gy} Z" fill="#ff5d3a" stroke="#0b2228" stroke-width="2"/><ellipse cx="190" cy="${gy - 3}" rx="20" ry="4" fill="#0b2228"/>`, 'g-bikes': '<g fill="none" stroke="#0b2228" stroke-width="3"><circle cx="18" cy="128" r="15"/><circle cx="12" cy="134" r="15" opacity=".6"/><path d="M18 128 L30 104 H44 M30 104 L40 128"/></g>', 'g-ladder': '<g stroke="#2a2d31" stroke-width="3"><path d="M34 76 V160 M44 76 V160"/><path d="M34 90 H44 M34 106 H44 M34 122 H44 M34 138 H44"/></g><rect x="10" y="132" width="20" height="28" rx="3" fill="#c0392b"/>'}[gear] || '';
  return `<svg viewBox="0 0 400 210" role="img" aria-label="Your van"><defs><linearGradient id="vp" x1="0" x2="1"><stop offset="0" stop-color="${P.hex}"/><stop offset="1" stop-color="${P.hex2 || P.hex}"/></linearGradient><linearGradient id="au" x1="0" x2="1"><stop offset="0" stop-color="#7cffcb"/><stop offset=".5" stop-color="#5aa9ff"/><stop offset="1" stop-color="#d58cff"/></linearGradient></defs>
  <ellipse cx="200" cy="198" rx="190" ry="9" fill="#00000040"/>${roofs}${gears}
  <path d="M40 170 V94 Q40 72 62 72 H292 Q306 72 316 84 L354 128 Q362 136 362 150 V170 Z" fill="${body}" stroke="#0b2228" stroke-width="3"/>${decal}
  <path d="M40 152 H362 V170 H40 Z" fill="#0b2228" opacity=".18"/><path d="M302 88 L342 132 H302 Z" fill="#23414a" stroke="#0b2228" stroke-width="2"/>
  <rect x="64" y="88" width="72" height="34" rx="7" fill="#23414a"/><rect x="152" y="88" width="94" height="34" rx="7" fill="#23414a"/>
  <path d="M70 94 L86 94 L74 112 Z" fill="#ffffff30"/><path d="M160 94 L182 94 L166 116 Z" fill="#ffffff30"/><path d="M258 80 V166 M290 80 V166" stroke="#0b2228" stroke-width="2" opacity=".45"/>
  <rect x="350" y="140" width="14" height="8" rx="3" fill="#ffd166"/><rect x="36" y="128" width="8" height="12" rx="2" fill="#ff5d3a"/>${wheel(105)}${wheel(300)}</svg>`;
}
const SLOTS = [['paint', 'Paint'], ['roof', 'Roof'], ['gear', 'Gear'], ['wheels', 'Wheels'], ['decal', 'Decals']];
function renderGarage() {
  const items = C.COSMETICS.filter(c => c.slot === slot);
  $('garageOut').innerHTML = `${BACK_ME}<div class="sectionhead"><div><h2>${esc(S.profile?.van || 'Your van')}</h2><p class="muted" style="margin:4px 0 0">Coins come from nights on the road, verifying spots and quests.</p></div><span class="chip" style="font-size:16px">${fmt(ST.coins)} coins</span></div>
  <div class="garage"><div class="stage"><svg viewBox="0 0 400 120" style="position:absolute;left:0;right:0;bottom:0;width:100%" aria-hidden="true"><circle cx="300" cy="40" r="28" fill="#ffe3a3"/><path d="M0 120 L60 60 L110 95 L170 40 L240 100 L300 70 L400 115 V120 Z" fill="#5a2f5e"/><path d="M0 120 L80 90 L140 110 L220 80 L300 104 L400 92 V120 Z" fill="#3e2147"/></svg><div style="position:relative;width:100%">${vanSVG(S.equipped)}</div></div>
  <div><div class="slots" role="tablist">${SLOTS.map(([k, l]) => `<button role="tab" aria-selected="${k === slot}" class="${k === slot ? 'on' : ''}" data-slot="${k}">${l}</button>`).join('')}</div>
  <div class="items">${items.map(c => { const own = S.unlocked.includes(c.id) || (c.season && ST.tier >= c.season), eq = S.equipped[c.slot] === c.id, lockedLv = !own && ST.level < c.lvl, sl = c.season && ST.tier < c.season;
    const sub = eq ? 'Equipped' : own ? 'Tap to equip' : sl ? `Season tier ${c.season}` : lockedLv ? `Level ${c.lvl}` : `${fmt(c.price)} coins`;
    return `<button class="item ${eq ? 'eq' : ''}" data-item="${c.id}">${c.hex ? `<div class="sw" style="background:${c.hex2 ? `linear-gradient(90deg,${c.hex},${c.hex2})` : c.hex}"></div>` : ''}<b>${esc(c.name)}</b><small>${(!own && (lockedLv || sl)) ? ICON.lock + ' ' : ''}${sub}</small></button>`; }).join('')}</div></div></div>`;
}
$('garageOut').addEventListener('click', e => {
  const s = e.target.closest('[data-slot]'); if (s) { slot = s.dataset.slot; renderGarage(); return; }
  const b = e.target.closest('[data-item]'); if (!b) return; const c = COS[b.dataset.item];
  const own = S.unlocked.includes(c.id) || (c.season && ST.tier >= c.season);
  if (own) { S.equipped[c.slot] = c.id; save(); renderGarage(); return; }
  if (c.season) return toast(`Reach season tier ${c.season} to unlock`);
  if (ST.level < c.lvl) return toast(`Reach level ${c.lvl} to unlock`);
  if (ST.coins < c.price) return toast(`You need ${fmt(c.price - ST.coins)} more coins`);
  S.unlocked.push(c.id); S.equipped[c.slot] = c.id; save(); refresh(); renderGarage(); beep([523, 784]); toast(`Unlocked ${esc(c.name)}`);
});
// ================= me =================
const badgeSVG = (b, got) => `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 3 L42 13 V35 L24 45 L6 35 V13 Z" fill="hsl(${b.hue} 70% ${got ? 60 : 40}%)" stroke="#0b2228" stroke-width="2.5"/><path d="M24 13 L27 21 L35 21 L29 26 L31 34 L24 29 L17 34 L19 26 L13 21 L21 21 Z" fill="#fff" opacity=".9"/></svg>`;
// Demand test for Plus (business plan prices): taps are counted anonymously by id, nothing is sold.
const meOpen = new Set(); // parts of Me the traveller has unfolded, kept over a redraw
// One line icon per row of Me.
const MI = {quests: 'M6 21V4M6 5h11l-2.5 3.5L17 12H6', van: 'M3 17V8a2 2 0 0 1 2-2h10l5 5.5V17h-2M8 17h7M3 17h1M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM13 6v5h6.5', meRules: 'M12 3l8 3v6c0 4.5-3.5 7.5-8 9-4.5-1.5-8-4.5-8-9V6zM9 12l2.2 2.200L15.5 10', meBadges: 'M12 14.500a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11zM8.5 13.500L7 21l5-2.500L17 21l-1.5-7.5', meNum: 'M5 20v-7M12 20V4M19 20v-11',
  meAcc: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.500c1-4 4-5.5 7.5-5.500s6.5 1.5 7.5 5.5', meSet: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.500a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM9 19.500a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z', meOff: 'M12 4v11M7.5 11L12 15.5 16.5 11M5 20h14', meBak: 'M4 12a8 8 0 1 0 2.5-5.800M4 4v4.500h4.500M12 8v4.500l3 2',
  meInv: 'M10 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM3 20.500c1-4 3.5-5.5 7-5.5 1.5 0 3 .3 4 1M18.5 14v6M15.5 17h6', meTest: 'M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2', mePlus: 'M12 4l2.5 5.2 5.5.8-4 4 1 5.7-5-2.7-5 2.7 1-5.7-4-4 5.5-.8z', meFb: 'M4 5h16v11H10l-4 4v-4H4z', mePriv: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3'};
const PLUS = {plusM: '€1.99 a month', plusY: '€12.99 a year', plusL: '€39 once', plusN: 'Not for me'};
function renderMe() {
  const s = S.settings, se = ST.season, avg = ST.budgetDays ? ST.spend / ST.budgetDays : 0;
  const favs = S.favs.map(getPoi).filter(Boolean), at = here(), cc = countryAt(at.lat, at.lon); // your country's rules first
  // Impact first: what your checks did for others, then the way in for a new traveller. Levels stay one quiet line.
  const n = ST.verifies, impact = COMM.helped ? `<b>${COMM.helped} traveller${COMM.helped > 1 ? 's' : ''} followed your checks</b><span>They used and checked spots after you did.</span>`
    : n ? `<b>You checked ${n} spot${n > 1 ? 's' : ''} for the next van</b><span>Thank you. Every check keeps the map honest.</span>`
    : `<b>Your first check helps the next van</b><span>Tell others a place is still good, in two taps.</span><button class="btn small alt" style="margin-top:10px" id="meCheck">Find a spot to check</button>`;
  // Me is one short list: each part unfolds where it stands.
  const part = (id, title, body, cls = '') => `<details class="fold ${cls}" id="${id}" ${meOpen.has(id) ? 'open' : ''}><summary><i class="mi">${ico(MI[id])}</i>${title}</summary>${body}</details>`;
  const nums = [[ST.countries.size, 'country', 'countries'], [ST.nights, 'night', 'nights'], [beenIds().length, 'place', 'places'], [n, 'spots verified', 'spots verified']].filter(([b]) => b > 0);
  const more = [[ST.km, 'km driven'], [ST.adds, 'spots added'], [ST.tiles.size, 'map tiles found'], [ST.bestStreak, 'best streak (days)'], [avg, 'average per day']].filter(([b]) => b > 0);
  const lv = xpFor(ST.level), fav = p => `<li><button data-fav="${esc(p.k)}">${typeIcon(p.t)}<span><b>${nameHtml(p)}</b><small>${esc(C.TYPES[p.t].label)}</small></span><span class="km">${kmTxt(hav(here(), p))}</span></button></li>`;
  $('meOut').innerHTML = `<div class="hero me"><div class="row"><h1 translate="no">${esc(S.profile?.name || 'Traveller')}</h1><button class="btn small dark" id="editProf">Edit profile</button></div><p class="xpb">Level ${ST.level} · ${esc(ST.title)} · ${fmt(xpFor(ST.level + 1) - ST.xp)} XP to level ${ST.level + 1}</p><span class="bar xpb"><i style="width:${(ST.xp - lv) / (xpFor(ST.level + 1) - lv) * 100}%"></i></span></div>
  ${nums.length ? `<div class="nums">${nums.map(([b, one, l]) => `<div class="stat"><b>${fmt(b)}</b><span>${b === 1 ? one : l}</span></div>`).join('')}</div>` : ''}
  <div class="acts4 me4"><button data-places>${ICON.pin}<span>My places</span></button><button class="game" data-view="quests">${ico(MI.quests)}<span>Quests</span></button><button class="game" data-view="garage">${ico(MI.van)}<span>The Van</span></button></div>
  <div class="impact">${impact}</div>
  ${installEvt ? '<div class="card" style="margin-bottom:14px;border-color:var(--gold)"><b>Install Stillspot</b><p class="small muted" style="margin:4px 0 8px">Add it to your home screen for full-screen use and offline maps of places you have browsed.</p><button class="btn" id="install">Install app</button></div>' : ''}
  ${favs.length ? `<h3 id="meFav">Saved places</h3><ul class="list">${favs.slice(0, 3).map(fav).join('')}</ul>${favs.length > 3 ? `<details class="fold more"><summary>All ${favs.length} saved places</summary><ul class="list">${favs.slice(3).map(fav).join('')}</ul></details>` : ''}` : ''}
  <div class="folds" id="meMenu">${part('meRules', 'Overnight rules', `${Object.keys(C.RULES).sort((a, b) => (b === cc) - (a === cc)).map(ruleBox).join('')}`)}
  ${part('meBadges', `<span>Badges and season</span> <span class="muted">${ST.badges.length}/${BADGES.length}</span>`, `<h3 style="margin:14px 0 4px">Season: <span>${esc(se.name)}</span></h3><p class="small muted" style="margin:0 0 10px"><span>${fmtDate(se.start)}</span> – <span>${fmtDate(se.end)}</span>. <span>${fmt(ST.seasonXp)} season XP, tier ${ST.tier} of ${C.SEASON_TIERS.length}. Every ${TIER_XP} XP this season unlocks a tier.</span></p>
  <div class="season" tabindex="0" aria-label="Season tiers">${C.SEASON_TIERS.map((r, i) => `<div class="tier ${ST.tier > i ? 'got' : ''}"><b>${i + 1}</b>${typeof r === 'number' ? r + ' coins' : esc(COS[r].name.replace(' (season)', ''))}</div>`).join('')}</div>
  <h3 style="margin:18px 0 10px">Badges · ${ST.badges.length} of ${BADGES.length}</h3>
  <div class="badges">${BADGES.map(b => { const g = ST.badges.includes(b.id); return `<div class="badge ${g ? '' : 'lock'}">${badgeSVG(b, g)}<h4>${esc(b.name)}</h4><p>${esc(b.desc)}</p></div>`; }).join('')}</div>`, 'game')}
  ${more.length ? part('meNum', 'More numbers', `<ul class="kv">${more.map(([b, l]) => `<li><span>${l}</span><b>${fmt(b)}${l === 'average per day' ? ' ' + esc(s.cur) : ''}</b></li>`).join('')}</ul>`) : ''}
  <h3>This phone</h3>
  ${AC?.on ? part('meAcc', `<span>Your account<small>${AC.signedIn ? 'Your journey is safe.' : 'Keep your trips if you lose your phone'}</small></span>`, accountCard()) : ''}
  ${part('meSet', 'Settings', `<div class="grid2"><div><label for="sCur">Currency</label><select id="sCur">${['kr', '€', '£', '$', 'CHF'].map(c => `<option ${c === s.cur ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
  <div><label for="sBud">Daily budget</label><input id="sBud" type="number" min="0" value="${s.budget}"></div>
  <div><label for="sL">Fuel use (L/100 km)</label><input id="sL" type="number" min="1" step="0.1" value="${s.l100}"></div>
  <div><label for="sF">Fuel price per litre</label><input id="sF" type="number" min="0" step="0.01" value="${s.fuel}"></div></div>
  <label for="sLang">Language</label><select id="sLang">${[['auto', 'Phone language'], ['en', 'English'], ['sv', 'Svenska'], ['de', 'Deutsch'], ['fr', 'Français'], ['nl', 'Nederlands'], ['es', 'Español'], ['pt', 'Português'], ['it', 'Italiano']].map(([v, l]) => `<option value="${v}" ${v === (s.lang || 'auto') ? 'selected' : ''}>${l}</option>`).join('')}</select>
  <div class="grid2"><div><label for="sVL">Vehicle length (m)</label><input id="sVL" type="number" min="0" step="0.1" placeholder="Not set" value="${s.vLen || ''}"></div>
  <div><label for="sVH">Vehicle height (m)</label><input id="sVH" type="number" min="0" step="0.1" placeholder="Not set" value="${s.vHt || ''}"></div>
  <div><label for="sVW">Vehicle width (m)</label><input id="sVW" type="number" min="0" step="0.05" placeholder="Not set" value="${s.vWd || ''}"></div>
  <div><label for="sVT">Vehicle weight (t)</label><input id="sVT" type="number" min="0" step="0.1" placeholder="Not set" value="${s.vWt || ''}"></div></div>
  <p class="small muted" style="margin:4px 0 8px">Places with a lower height or length limit are left out of your sleep list.</p>
  <label style="display:flex;gap:10px;align-items:center;color:var(--ink)"><input type="checkbox" id="sEasy" style="width:22px;height:22px" ${s.easy ? 'checked' : ''}> Simple mode: bigger text, no game elements</label>
  <label style="display:flex;gap:10px;align-items:center;color:var(--ink)"><input type="checkbox" id="sSnd" style="width:22px;height:22px" ${s.sound ? 'checked' : ''}> Sound effects</label>`)}
  ${part('meOff', 'Offline', `<p class="small muted" style="margin:0 0 12px">Save every place in a country to this device, so the list and spot pages work without signal. To take the map too, keep the area around you, or plan a trip and tap Take the map with you.</p><div id="kept"></div>${canKeep() && navigator.onLine ? '<button class="btn" id="offNear" style="margin-bottom:12px">The map around you</button>' : ''}
  <div class="row">${['Sweden', 'Norway', 'Finland', 'Denmark', 'Germany', 'France', 'Spain', 'Portugal', 'Italy', 'Croatia'].map(c => `<button class="btn small alt" data-off="${c}">${c}</button>`).join('')}</div><p class="small" id="offOut"></p>`)}
  ${part('meBak', 'Backup', `<p class="small muted" style="margin-top:0">Your journey and saved trips live on this device. Save a backup file now and then (to Drive, email or your files), and open it to restore on a new phone. Photos stay on this device.</p>
  <p class="small" style="margin:0 0 10px">${S.lastBackup ? 'Last backup ' + (Date.now() - S.lastBackup < 864e5 ? 'today' : Math.floor((Date.now() - S.lastBackup) / 864e5) + ' days ago') : 'No backup yet'}</p>
  <div class="row"><button class="btn" id="bFile">Save backup file</button><label class="btn alt" for="bOpen" style="cursor:pointer">Restore from file</label><input type="file" id="bOpen" accept=".json,application/json" hidden></div>
  <details class="fold"><summary>Copy and paste instead</summary><div class="row" style="margin-top:8px"><button class="btn small alt" id="bCopy">Copy backup</button></div>
  <label for="bIn">Restore from a backup</label><textarea id="bIn" rows="3" placeholder="Paste a backup here"></textarea><button class="btn small alt" style="margin-top:8px" id="bLoad">Restore</button></details>
  <div class="row" style="margin-top:12px"><button class="btn small ghost" id="bReset">Reset everything</button></div>`)}
  <h3>Stillspot</h3>
  ${part('meInv', 'Invite a friend', `<p class="small muted" style="margin-top:0">When a friend joins through your link and checks their first spot, you both get 100 coins and the Convoy badge.${COMM.convoy ? ` ${COMM.convoy} friend${COMM.convoy > 1 ? 's' : ''} joined so far.` : ''}</p><button class="btn alt" id="inv">Share invite link</button>`)}
  ${window.STILL_CONFIG?.androidTestLive ? `<details class="fold" id="meTest"><summary><i class="mi">${ico(MI.meTest)}</i>Help Stillspot reach Google Play</summary><p class="small muted" style="margin-top:0" id="atWhy">Google lets a new app into the Play Store only after at least 12 people have tested it for 14 days.</p>${/Android/.test(navigator.userAgent) && !/src=android/.test(location.search) && !document.referrer.startsWith('android-app://') ? `<p class="small muted">Stillspot is coming to Google Play. Join the test group, install the app and keep it for two weeks: that is what gets it into the store for everyone.</p><div class="row"><a class="btn alt" id="atJoin" href="${esc(window.STILL_CONFIG.androidTest)}" target="_blank" rel="noopener">1. Join the test group</a><a class="btn alt" id="atPlay" href="https://play.google.com/apps/testing/app.stillspot" target="_blank" rel="noopener">2. Install from Google Play</a></div>` : ''}
  <p class="small muted">Know someone with an Android phone? Send them the tester page: two minutes, no cost.</p><button class="btn" id="atShare">Send the tester page</button></details>` : ''}
  ${part('mePlus', 'Stillspot Plus', `<p class="small muted" style="margin-top:0">The map, checks, rules and trip planner stay free with no ads, for good. Plus is planned for summer 2027, for people often on the road: more trip-planner options, extra van styles and a printed trip book. Would you pay for it?</p>
  ${S.plusVote ? `<p class="small" style="margin:0">Thanks, you answered: <b>${esc(PLUS[S.plusVote])}</b>. Nothing is charged, Plus isn't on sale yet.</p>` : `<div class="row" id="plusR">${Object.entries(PLUS).map(([id, l]) => `<button class="btn small ${id === 'plusN' ? 'ghost' : 'alt'}" id="${id}">${l}</button>`).join('')}</div>`}`)}
  ${part('meFb', 'Feedback', `<p class="small muted" style="margin-top:0">What should we fix or add? Every message is read, and the app changes every week.</p><button class="btn alt" id="fbOpen">Send feedback</button>`)}
  ${part('mePriv', 'Privacy', `<p class="small muted" style="margin-top:0">No ads, no tracking. Your journey stays on this phone, unless you make an account: then a copy is kept on our server in the EU so you can get it back. Checks, spots and pins you share are public under a nickname you choose.</p>
  <label style="display:flex;gap:10px;align-items:center;color:var(--ink);margin-bottom:10px"><input type="checkbox" id="sStats" style="width:22px;height:22px" ${window.StillMetrics?.optedOut ? '' : 'checked'}> Count which buttons I use, anonymously (no ID) <a class="tap" href="metrics.html">See the numbers</a></label>
  <div class="row"><a class="btn small alt" href="legal.html">Privacy, terms and credits</a><button class="btn small ghost" id="bForget">Delete what I shared</button></div>`)}
  </div>
  <p class="small muted" style="margin-top:24px">Place data <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a> (ODbL) via Overture Maps. Map tiles by OpenFreeMap. Weather by ${WX_CREDIT} (CC BY 4.0). Stillspot is in early access.</p>`;
  const upd = () => { s.cur = $('sCur').value; s.budget = Math.max(0, +$('sBud').value || 0); s.l100 = Math.max(1, +$('sL').value || 10); s.fuel = Math.max(0, +$('sF').value || 0); s.sound = $('sSnd').checked; s.easy = $('sEasy').checked; s.vLen = Math.max(0, +$('sVL').value || 0); s.vHt = Math.max(0, +$('sVH').value || 0); s.vWd = Math.max(0, +$('sVW').value || 0); s.vWt = Math.max(0, +$('sVT').value || 0); applyEasy(); save(); refresh(); };
  ['sCur', 'sBud', 'sL', 'sF', 'sSnd', 'sEasy', 'sVL', 'sVH'].forEach(id => $(id).addEventListener('change', upd));
  $('sLang').onchange = () => { s.lang = $('sLang').value; save(); location.reload(); };
  keptList(); if ($('offNear')) $('offNear').onclick = () => { areaAsked = true; setView('map'); $('tonightBtn').click(); };
  $('editProf').onclick = () => onboarding(true);
  $('meOut').querySelector('[data-places]').onclick = () => { jTab = 'places'; setView('journal'); };
  $('meOut').querySelectorAll('[data-view]').forEach(b => b.onclick = () => setView(b.dataset.view));
  $('meMenu').querySelectorAll('details[id]').forEach(d => d.ontoggle = () => d.open ? meOpen.add(d.id) : meOpen.delete(d.id));
  if ($('meCheck')) $('meCheck').onclick = () => { setView('map'); $('tonightBtn').click(); };
  $('fbOpen').onclick = () => feedback('me');
  if ($('plusR')) $('plusR').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.plusVote = b.id; save(); renderMe(); toast('Thank you<small>Plus is not on sale yet and nothing is charged. This helps us decide what to build.</small>'); };
  $('sStats').onchange = () => window.StillMetrics?.optOut(!$('sStats').checked);
  $('inv').onclick = async () => { const txt = `Join me on Stillspot, the free app for finding a fresh place to sleep in a campervan:\n${await inviteLink()}`; try { if (navigator.share) await navigator.share({text: txt}); else { await navigator.clipboard.writeText(txt); toast('Invite link copied'); } } catch (e) {} };
  if ($('atShare')) $('atShare').onclick = async () => { const url = window.STILL_CONFIG.home + 'test.html', text = $('meTest').querySelector('summary').textContent + '. ' + $('atWhy').textContent; try { if (navigator.share) await navigator.share({text, url}); else { await navigator.clipboard.writeText(text + '\n' + url); toast('Link copied'); } } catch (e) {} };
  $('meOut').querySelectorAll('[data-off]').forEach(b => b.onclick = () => saveOffline(b.dataset.off));
  if ($('install')) $('install').onclick = async () => { installEvt.prompt(); await installEvt.userChoice.catch(() => {}); installEvt = null; renderMe(); };
  $('meOut').querySelectorAll('[data-fav]').forEach(b => b.onclick = () => { const p = getPoi(b.dataset.fav); setView('map'); flyTo(p.lon, p.lat, 13); openPoi(p.k); });
  $('bCopy').onclick = async () => { try { await navigator.clipboard.writeText(JSON.stringify(S)); toast('Backup copied'); } catch (e) { $('bIn').value = JSON.stringify(S); $('bIn').select(); toast('Copy is blocked here. The backup is in the box below.'); } };
  const restore = txt => { try { const o = JSON.parse(txt); if (!Array.isArray(o.checkins)) throw 0; S = loadStateFrom(o); route = null; save(); refresh(); renderAll(); toast('Backup restored'); } catch (e) { toast('That does not look like a Stillspot backup'); } };
  $('bLoad').onclick = () => restore($('bIn').value);
  $('bForget').onclick = () => confirmBox('Delete what you shared?', "Your checks, added spots and help pins leave the shared map, usually within an hour, and your invite link stops working. Your journal on this phone stays. Open-data copies others already downloaded carry no name but can't be recalled.", 'Delete', async () => { const ok = await window.StillSync?.forget(); if (ok) { for (const t of S.tips || []) if (t.pic) { idb.del('pic_' + t.id); delete t.pic; } save(); } toast(ok ? 'Deleted<small>Your shared posts leave the map, usually within an hour.</small>' : 'You are offline<small>Try again when you have signal.</small>'); });
  $('bOpen').onchange = e => e.target.files[0]?.text().then(restore);
  $('bFile').onclick = async () => {
    S.lastBackup = Date.now(); save(); const name = `stillspot-backup-${today()}.json`, file = new File([JSON.stringify(S)], name, {type: 'application/json'});
    try { if (navigator.canShare?.({files: [file]})) { await navigator.share({files: [file], title: name}); toast('Backup saved'); return renderMe(); } } catch (e) { if (e.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast('Backup saved'); renderMe();
  };
  wireAccount();
  $('bReset').onclick = () => confirmBox('Reset everything?', 'This deletes all check-ins, verifications, coins and unlocks on this device.', 'Reset', () => { keptMaps().then(ms => ms.forEach(m => dropMap(m.id))); S = fresh(); save(); refresh(); renderAll(); onboarding(); });
}
async function saveOffline(cc) {
  const f = countryFeats.find(x => x.properties.name === cc); if (!f) return;
  const [w, so, e, n] = f.bbox, ids = Object.keys(tileIndex).filter(id => { const [la, lo] = id.split('_').map(Number); return la + 1 > so && la < n && lo + 1 > w && lo < e && countryAt(la + .5, lo + .5) === cc || (la + 1 > so && la < n && lo + 1 > w && lo < e && inFeature(f, [lo + .5, la + .5])); });
  let done = 0; const out = $('offOut'); out.textContent = `Saving ${cc}: 0 of ${ids.length} areas`;
  for (const id of ids) { try { await fetch('data/t/' + id + '.json'); } catch (e) {} done++; if (out.isConnected) out.textContent = `Saving ${cc}: ${done} of ${ids.length} areas`; }
  if (out.isConnected) out.textContent = `${cc} is saved for offline use.`;
  toast(`${esc(cc)} saved for offline`);
}

// ----- quest landmark sheet -----
function openLandmark(id) {
  const L = C.LM[id], qs = C.QUESTS.filter(q => q.ids.includes(id)), was = been(id), night = nightBy(id, 15);
  draft = null; setSel(L.lon, L.lat);
  const [tier] = C.SEE[id] || [1], short = shortName(L), title = `<h2 translate="no"><span>${esc(short)}</span>${esc(L.name.slice(short.length))}</h2>`;
  openSheet(`${C.PH[id] ? shot(L, title, 'big') : ''}<p class="tags"><span class="tag now">${tier === 2 ? 'Hidden gem' : 'Must-see'}</span> <span class="tag">${worthOf(id)}</span></p>
    ${C.PH[id] ? '' : title}${whyOf(id, 'p')}${askSeen(id)}
    <a class="btn wide" href="https://www.google.com/maps/dir/?api=1&destination=${L.lat},${L.lon}" target="_blank" rel="noopener">${ICON.nav} <span>Navigate</span></a>
    <div class="acts4"><button id="lmNear">${ICO.moon}<span>Sleep spots nearby</span></button><button id="lmTrip">${ICO.road}<span>Trip here</span></button><button id="lmBeen" data-id="${id}" aria-pressed="${was}">${ICON.check}<span>I have been here</span></button></div>
    ${was && night ? `<p class="small" style="margin:14px 0 0"><span>You slept near here:</span> <b translate="no">${esc(night.name)}</b>, <span>${fmtDate(night.date)}</span></p>` : ''}${rateBox(id)}
    <p class="small" style="margin:18px 0 6px">${medalChip(id) || '<span class="muted">No medal yet: it comes from the stars of travellers who have been here.</span>'}</p><p class="muted small" style="margin:0 0 10px"><span>${kmTxt(hav(here(), L))} away</span></p>
    ${qs.map(q => `<p>Part of <b style="color:${q.color}">${esc(q.name)}</b>: <span>${esc(QB[q.id])}</span></p>`).join('')}${qs.length ? `<p class="small muted game">${ST.lmSeen.has(id) ? 'This place counts for your quest line.' : 'It counts for the quest line when you sleep within 15 km, or tap I have been here while you are there.'}</p>` : ''}${winterNote(id)}${credits([id])}`);
  navSafe(L);
  const again = () => { const y = sheet.scrollTop; openLandmark(id); sheet.scrollTop = y; };
  $('lmBeen').onclick = () => { setBeen(id, !was); again(); toast(was ? 'Taken off your places<small>Trips can take you there again.</small>' : SAVED); standBy(id); };
  bindAsk(again); bindRate(id);
  $('lmTrip').onclick = () => tripTo(L.name, L);
  $('lmNear').onclick = () => { flyTo(L.lon, L.lat, 10); openTonight({lat: L.lat, lon: L.lon}); };
}

// Account card and sign-in screens (js/account.js does the work; only the Me screen shows them).
function accountCard() {
  if (!AC?.on) return '';
  if (!AC.signedIn) return `<p class="small muted">Keep your trips, XP and badges safe if you lose or change your phone. Free, with no email and no password: you confirm with your fingerprint, face or screen lock.</p>
  <div class="row"><button class="btn" id="acNew">Keep my journey safe</button><button class="btn alt" id="acIn">I have an account</button></div>`;
  const when = AC.lastSync && new Date(AC.lastSync), state = AC.pending ? (navigator.onLine ? 'Saving…' : 'Saved on this phone. It goes to your account when you have signal.') : when ? `Last saved ${ymd(when) === today() ? 'today' : fmtDate(ymd(when))} at ${pad(when.getHours())}:${pad(when.getMinutes())}.` : 'Saving…';
  return `<p class="small"><b>Your journey is safe.</b> It saves itself to your account, and comes back when you sign in on a new phone.</p><p class="small muted" id="acState">${state}</p>
  <details class="fold"><summary>Account settings</summary><div class="row" style="margin-top:8px">${AC.canPasskey() ? '<button class="btn small alt" id="acKey">Add a passkey on this phone</button>' : ''}<button class="btn small alt" id="acCode">New recovery code</button><button class="btn small alt" id="acDl">Download my data</button><button class="btn small alt" id="acOut">Sign out</button><button class="btn small ghost" id="acDel">Delete account</button></div></details>`;
}
const acErr = e => toast(e?.name === 'NotAllowedError' || e?.name === 'AbortError' ? 'Cancelled' : /unknown passkey/.test(e?.message) ? 'That passkey has no account<small>It may belong to an account that was deleted.</small>' : /unknown code/.test(e?.message) ? "That code doesn't match an account<small>Check the letters and try again.</small>" : navigator.onLine ? 'That did not work<small>Please try again in a minute.</small>' : 'You are offline<small>Try again when you have signal.</small>');
function showCode(code, first) {
  openModal(`<h2>${first ? 'Your journey is safe' : 'Your new recovery code'}</h2>${first ? `<p class="muted">From now on it saves itself whenever you have signal. On a new phone, open Me, tap <b>I have an account</b> and ${AC.canPasskey() ? 'use your passkey' : 'enter this code'}.</p>` : '<p class="muted">Your old code no longer works.</p>'}
  <p class="muted">Keep this recovery code somewhere safe: a photo, your password manager or paper. It is the only way back in ${AC.canPasskey() ? 'if you lose your passkey' : 'on a new phone'}, and we can't show it again.</p>
  <p id="acShow" style="font:700 22px/1.4 ui-monospace,monospace;letter-spacing:1px;text-align:center;user-select:all;overflow-wrap:anywhere">${esc(code)}</p>
  <div class="row"><button class="btn alt" id="acCopy">Copy code</button><button class="btn" id="acDone">Done</button></div>`);
  $('acCopy').onclick = () => navigator.clipboard.writeText(code).then(() => toast('Code copied'), () => toast('Copy is blocked here. Write the code down.'));
  $('acDone').onclick = closeModal;
}
function signInBox() {
  openModal(`<h2>Sign in</h2><p class="muted">Your journey comes back, and anything new on this phone is kept too.</p>
  ${window.PublicKeyCredential ? '<button class="btn" id="acPk" style="width:100%">Use my passkey</button><p class="small muted" style="text-align:center">or</p>' : ''}
  <label for="acIn2">Recovery code</label><input id="acIn2" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXXX-XXXXX-XXXXX-XXXXX">
  <div class="row" style="margin-top:10px"><button class="btn alt" id="acGo">Sign in with code</button><button class="btn ghost" id="acNo">Cancel</button></div>`);
  const done = () => { closeModal(); toast('Signed in<small>Your journey is back on this phone.</small>'); renderMe(); };
  if ($('acPk')) $('acPk').onclick = () => AC.signIn().then(done, acErr);
  $('acGo').onclick = () => AC.recover($('acIn2').value).then(() => { done(); if (AC.canPasskey()) setTimeout(() => toast('Tip<small>Add a passkey in Account settings, then you won’t need the code next time.</small>'), 800); }, acErr);
  $('acNo').onclick = closeModal;
}
function wireAccount() {
  if (!AC?.on) return;
  const on = (id, fn) => { if ($(id)) $(id).onclick = fn; };
  on('acNew', () => AC.create(S.profile?.name).then(code => { showCode(code, true); renderMe(); }, acErr));
  on('acIn', signInBox);
  on('acKey', () => AC.addPasskey().then(() => toast('Passkey added<small>Sign in with your fingerprint, face or screen lock next time.</small>'), acErr));
  on('acCode', () => AC.newCode().then(code => showCode(code), acErr));
  on('acDl', () => AC.exportAll().then(d => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(d, null, 1)], {type: 'application/json'})); a.download = `stillspot-account-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }, acErr));
  on('acOut', () => confirmBox('Sign out on this phone?', 'Your journey stays on this phone and in your account. Changes made while signed out are not saved to your account.', 'Sign out', () => AC.signOut().then(renderMe)));
  on('acDel', () => confirmBox('Delete your account?', 'Your account and the copy of your journey on our server are deleted at once, and your passkey stops working. The journey on this phone stays. Things you shared on the map are separate: use Delete what I shared for those.', 'Delete', () => AC.remove().then(() => { toast('Account deleted'); renderMe(); }, acErr)));
}
// ----- explorer view: fog of war over the map, cleared along your check-ins -----
function drawFog() {
  const r = fogCv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
  if (fogCv.width !== Math.round(r.width * dpr) || fogCv.height !== Math.round(r.height * dpr)) { fogCv.width = Math.round(r.width * dpr); fogCv.height = Math.round(r.height * dpr); }
  fctx.setTransform(1, 0, 0, 1, 0, 0); fctx.clearRect(0, 0, fogCv.width, fogCv.height);
  if (!fogOn || !mapReady) return;
  fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  fctx.globalCompositeOperation = 'source-over'; fctx.fillStyle = 'rgba(8,22,27,.72)'; fctx.fillRect(0, 0, r.width, r.height);
  fctx.globalCompositeOperation = 'destination-out'; fctx.lineCap = fctx.lineJoin = 'round'; fctx.strokeStyle = '#000';
  const cs = ST.ordered, P = c => { const p = map.project([c.lon, c.lat]); return [p.x, p.y]; };
  const kmPx = (km, lat) => { const a = map.project([0, lat]), b = map.project([0, lat + km / 111.2]); return Math.abs(a.y - b.y); };
  for (let i = 1; i < cs.length; i++) { const a = cs[i - 1], b = cs[i]; if (hav(a, b) > 1500) continue; fctx.lineWidth = Math.max(10, kmPx(60, a.lat)); fctx.beginPath(); fctx.moveTo(...P(a)); fctx.lineTo(...P(b)); fctx.stroke(); }
  for (const c of cs) { const [x, y] = P(c), rr = Math.max(16, kmPx(80, c.lat)); const g = fctx.createRadialGradient(x, y, rr * .35, x, y, rr); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)'); fctx.fillStyle = g; fctx.beginPath(); fctx.arc(x, y, rr, 0, 7); fctx.fill(); }
  fctx.globalCompositeOperation = 'source-over';
}

// Shared by the Me and quest screens
function confirmBox(title, body, ok, fn) { openModal(`<h2>${title}</h2><p class="muted">${esc(body)}</p><div class="row"><button class="btn" id="mOk">${esc(ok)}</button><button class="btn alt" id="mNo">Cancel</button></div>`); $('mOk').onclick = () => { closeModal(); fn(); }; $('mNo').onclick = closeModal; }
function winterNote(id, date = new Date()) {
  const w = C.WINTER[id]; if (!w) return '';
  const now = closedIn(w, date.getMonth() + 1), soon = !now && closedIn(w, (date.getMonth() + 1) % 12 + 1);
  return `<p class="small" style="margin:8px 0;${now || soon ? 'color:var(--bad);font-weight:600' : ''}">${now ? 'Usually closed for winter right now' : soon ? 'Usually closes for winter next month' : 'Closes for winter'}: typically ${MON[w[0] - 1]} to ${MON[w[1] - 1]}. <a href="${w[2]}" target="_blank" rel="noopener">Check road status</a> before you drive.</p>`;
}
function toggleFog() { fogOn = !fogOn; $('fogBtn').classList.toggle('on', fogOn); $('fogBtn').setAttribute('aria-pressed', fogOn); if (fogOn && !ST.count) toast('Explorer view<small>Fog clears where you check in. Your first night lifts the first patch.</small>'); if (mapReady) map.triggerRepaint(); };
