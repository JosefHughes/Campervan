// Contributing screens, fetched on first use: verify, quick checks, notes, add a spot, check-in, help pins, owner details, feedback, sample trip.
// Shares the top-level names of js/app.js (classic scripts, one global scope); its functions replace the stubs there.
const shrink = (file, q = .74) => new Promise(res => { const img = new Image(), url = URL.createObjectURL(file); img.onload = () => { const k = Math.min(1, 900 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', q)); }; img.onerror = () => res(null); img.src = url; });

// A place to sleep gets a review: stars for the night with the date slept, a few words, or both. Any other place gets a note.
// Each post carries only the hash (rid) of a random id kept on this phone: sending the id back takes that one post away again.
// Its photo waits on this phone (S.tips pic: 1 to send, 2 sent) and on our server until somebody has looked at it; nobody else sees it before.
async function sendPics() {
  const api = STILL_CONFIG.api, id = await window.StillSync?.me(); if (!api || !id || sendPics.on) return; sendPics.on = true;
  try {
    for (const t of S.tips.filter(x => x.pic === 1)) {
      const d = await idb.get('pic_' + t.id); if (!d) continue; // written on another phone, which sends it
      const r = await fetch(api + '/photo', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({id: t.id, device: id, data: d.split(',')[1]})}); if (!r.ok && r.status !== 400) break;
      const x = S.tips.find(x => x.id === t.id); if (x) { x.pic = r.ok ? 2 : 0; save(); } else StillSync.takeBack(t.id); // deleted while it was being sent
    }
  } catch (e) {} finally { sendPics.on = false; }
}
addEventListener('online', sendPics);
function writeNote(p, id) {
  const bed = C.TYPES[p.t]?.group === 'sleep', old = (S.tips || []).find(x => id ? x.id === id : bed && x.k === p.k && x.stars), min = addDays(today(), -730), last = sleptAt(p.k).at(-1)?.date;
  let stars = old?.stars || 0;
  openModal(`<h2>${bed ? 'Your review' : 'Note for other travellers'}</h2>${p.n ? `<p class="small" style="margin:4px 0 0"><b translate="no">${esc(p.n)}</b></p>` : ''}
    ${bed ? `<label>How was the night?</label><div class="seg stars" id="nStars" role="group">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-n="${n}" aria-label="${n} of 5">★</button>`).join('')}</div>
    <div id="nSlept"><label for="nDay">Night you slept here</label><input type="date" id="nDay" required min="${min}" max="${today()}" value="${old?.slept || (last >= min ? last : addDays(today(), -1))}"></div>` : ''}
    <label for="nTx">Your note</label><textarea id="nTx" rows="3" maxlength="500" placeholder="Barrier closes at 22. Flattest spots by the lake.">${esc(old?.note || '')}</textarea>
    ${STILL_CONFIG.api ? '<label for="nPic">Photo of the place</label><input type="file" id="nPic" accept="image/*"><div id="nShot"></div><p class="small muted" style="margin:8px 0 0">We look at each photo before others see it. Show the place, not people or number plates.</p>' : ''}
    <p class="small muted" style="margin:8px 0 0"><span>Shared publicly with your traveller name and today's date, under an open licence. Don't include personal details.</span> <a class="tap" href="legal.html#share" target="_blank">How sharing works</a></p>
    <div class="row" style="margin-top:12px"><button class="btn" id="nOk">${old ? 'Save changes' : bed ? 'Share review' : 'Share note'}</button>${old ? '<button class="btn alt" id="nDel">Delete</button>' : ''}<button class="btn alt" id="nNo">Cancel</button></div>`);
  const paint = () => { $('nStars').querySelectorAll('button').forEach(b => { b.classList.toggle('on', +b.dataset.n <= stars); b.setAttribute('aria-pressed', +b.dataset.n === stars); }); $('nSlept').hidden = !stars; };
  if (bed) { paint(); $('nStars').onclick = e => { const n = +e.target.closest('button')?.dataset.n; if (n) { stars = n === stars ? 0 : n; paint(); } }; }
  let pic = null; // the photo as it will be sent
  const showPic = d => { pic = d; if (!$('nShot')) return; $('nShot').innerHTML = d ? `<img class="pic" src="${d}" alt="Photo of the place"><button class="btn small alt" type="button">Remove photo</button>` : ''; if (d) $('nShot').lastChild.onclick = () => { $('nPic').value = ''; showPic(null); $('nPic').focus(); }; };
  if ($('nPic')) $('nPic').onchange = async e => { const f = e.target.files[0]; if (!f) return; let d = await shrink(f); if (d?.length > 4e5) d = await shrink(f, .4); if (d) showPic(d); else { e.target.value = ''; toast("This photo can't be opened"); } };
  if (old?.pic) idb.get('pic_' + old.id).then(async d => d || shrink(await (await fetch(picUrl(old.rid))).blob())).then(d => d && !pic && showPic(d)).catch(() => {});
  const takeBack = () => { if (!old) return; idb.del('pic_' + old.id); S.tips = S.tips.filter(x => x.id !== old.id); COMM.reports.set(p.k, (COMM.reports.get(p.k) || []).filter(r => r.rid !== old.rid)); window.StillSync?.takeBack(old.id); };
  $('nNo').onclick = closeModal;
  if (old) $('nDel').onclick = () => { takeBack(); save(); closeModal(); refresh(); openPoi(p.k); toast('Deleted<small>It leaves the shared map, usually within an hour.</small>'); };
  $('nOk').onclick = async e => {
    const note = $('nTx').value.trim().replace(/\s+\n/g, '\n'), nid = crypto.randomUUID(); if (!stars && note.length < 3) return toast(bed ? 'Give stars or write a few words first' : 'Write a few words first');
    if (stars && !$('nDay').reportValidity()) return;
    const night = {...(stars && {stars, slept: $('nDay').value}), ...(pic && {pic: 1})}, before = ST; e.currentTarget.disabled = true;
    const rid = await window.StillSync?.ridOf(nid); if (pic) await idb.put('pic_' + nid, pic); takeBack();
    S.tips = [...(S.tips || []).slice(-300), {id: nid, rid, k: p.k, t: Date.now(), note, ...night}]; save(); closeModal();
    posted(); window.StillSync?.addReport({spot_key: p.k, lat: p.lat, lon: p.lon, overnight: 'unsure', price: '', amount: '', quiet: 0, has: [], note, stars: night.stars, slept: night.slept, rid, author: S.profile?.name || 'Traveller', lvl: ST.level}); sendPics();
    refresh(); if (old) toast('Saved'); else celebrate(before, ST, stars ? 'Review shared with other travellers' : 'Note shared with other travellers'); openPoi(p.k);
  };
}

const PINK = [['help', 'I need help', '#ff4d4d'], ['offer', 'I can help or share', '#7fd17a'], ['warning', 'Warning for others', '#ffb020'], ['meetup', 'Meet up', '#3aa0ff']];

function openPin(id) {
  const p = livePins().find(x => x.id === id); if (!p) return; const K = PINK.find(x => x[0] === p.kind);
  draft = null; setSel(p.lon, p.lat);
  openSheet(`<span class="tag" style="background:${K[2]};color:#0b2228">${K[1]}</span><h2 style="margin:10px 0 4px">${esc(p.title)}</h2>
    <p class="small muted" style="margin:0 0 10px">${esc(p.author || 'Traveller')} · ${ago(p.created_at)} · ${kmTxt(hav(here(), p))} away</p>${p.body ? `<p>${esc(p.body)}</p>` : ''}
    <div class="row"><a class="btn" href="https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}" target="_blank" rel="noopener">${ICON.nav} Navigate</a></div>
    <p class="small muted">Meet in public places and trust your instincts. Emergencies: call 112.${(S.pins || []).some(x => x.id === p.id) ? '' : ' <button class="linkbtn" data-flag="' + esc(p.id) + '">Report this pin</button>'}</p>`);
}
function openHelp() {
  draft = null; setSel();
  const c = here(), near = livePins().map(p => [p, hav(c, p)]).filter(x => x[1] < 150).sort((a, b) => a[1] - b[1]);
  openSheet(`<h2>Help on the road</h2><a class="sos" href="tel:112"><span>In danger or hurt?</span><b>Call 112</b></a><button class="btn alt wide" id="hMove">Asked to move tonight?</button><p class="small muted" style="margin:12px 0 4px">Ask for a hand, offer one, or warn others. Pins disappear after a day.${window.StillSync?.on ? '' : ' Community sharing switches on soon: your pins are kept and sent automatically when it does.'}</p>
    <ul class="list">${near.map(([p, d]) => { const K = PINK.find(x => x[0] === p.kind); return `<li><button data-pin="${esc(p.id)}"><i style="background:${K[2]}"></i><span><b>${esc(p.title)}</b><small>${K[1]} · ${esc(p.author || 'Traveller')} · ${ago(p.created_at)}</small></span><span class="km">${kmTxt(d)}</span></button></li>`; }).join('') || '<li class="muted" style="padding:10px 0">No pins within 150 km right now.</li>'}</ul>
    <h3 style="margin:16px 0 4px">Drop a pin</h3>
    <div class="seg" id="pk">${PINK.map(([k, l], i) => `<button data-v="${k}" class="${i ? '' : 'on'}">${l}</button>`).join('')}</div>
    <label for="pt">What's up?</label><input id="pt" maxlength="80" placeholder="Flat battery, need a jump start"><p class="small muted" style="margin:8px 0 0">Shared publicly with your traveller name, under an open licence. Don't include personal details. <a href="legal.html#share" target="_blank">How sharing works</a></p>
    <label for="pb">Details</label><textarea id="pb" rows="2" maxlength="300" placeholder="Silver Fiat Ducato at the lay-by. Have cables."></textarea>
    <label>How long should it show?</label><div class="seg" id="pd"><button data-v="6">6 hours</button><button data-v="24" class="on">1 day</button><button data-v="72">3 days</button></div>
    <div class="row" style="margin-top:14px"><button class="btn" id="pGo">${ICON.pin} Pin at my location</button><button class="btn alt" id="pPick">Pick on map</button></div>`);
  $('hMove').onclick = () => { drill(); openMove(); };
  let kind = 'help', hrs = 24;
  $('pk').onclick = e => { const b = e.target.closest('button'); if (!b) return; kind = b.dataset.v; $('pk').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); };
  $('pd').onclick = e => { const b = e.target.closest('button'); if (!b) return; hrs = +b.dataset.v; $('pd').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); };
  sheet.querySelectorAll('[data-pin]').forEach(b => b.onclick = () => { const p = livePins().find(x => x.id === b.dataset.pin); flyTo(p.lon, p.lat, 12); drill(); openPin(p.id); });
  const drop = (lat, lon) => {
    const title = $('pt')?.value.trim() || pinDraft.title; if (title.length < 3) { toast('Write a short title first'); return; }
    const pin = {id: 'p' + uid(), kind: pinDraft.kind || kind, title: title.slice(0, 80), body: ($('pb')?.value.trim() || pinDraft.body || '').slice(0, 300), lat: +lat.toFixed(5), lon: +lon.toFixed(5), author: S.profile?.name || 'Traveller', created_at: new Date().toISOString(), expires_at: new Date(Date.now() + (pinDraft.hrs || hrs) * 36e5).toISOString()};
    (S.pins ||= []).push(pin); S.pins = S.pins.filter(p => Date.parse(p.expires_at) > Date.now()); save();
    window.StillSync?.addPin(pin);
    refreshPins(); toast(pin.kind === 'help' ? 'Pin dropped<small>Travellers nearby can see it. Stay safe, and call 112 in an emergency.</small>' : 'Pin dropped<small>Thanks for looking out for others.</small>'); openPin(pin.id);
  };
  let pinDraft = {};
  $('pGo').onclick = () => { if ($('pt').value.trim().length < 3) return toast('Write a short title first'); pinDraft = {}; locate(m => drop(m.lat, m.lon)); };
  $('pPick').onclick = () => { if ($('pt').value.trim().length < 3) return toast('Write a short title first'); pinDraft = {kind, hrs, title: $('pt').value.trim(), body: $('pb').value.trim()}; startPick('Tap where the pin goes', (lat, lon) => drop(lat, lon)); };
}

function quickReport(p, v, x = {}, line) {
  const before = ST, rec = {overnight: v === 'yes' ? 'yes' : 'no', price: '', amount: '', quiet: 0, has: [], note: v === 'no' ? 'Closed or no overnight' : '', ...x, t: Date.now(), date: today(), sparse: sparseAt(p)};
  (S.reports[p.k] ||= []).push(rec); save();
  posted(); window.StillSync?.addReport({spot_key: p.k, lat: p.lat, lon: p.lon, overnight: rec.overnight, price: '', amount: '', quiet: rec.quiet, has: [], note: rec.note, author: S.profile?.name || 'Traveller', lvl: ST.level});
  refresh(); refreshDetail(); celebrate(before, ST, line || (v === 'yes' ? 'Confirmed for other travellers' : 'Warning saved for other travellers')); openPoi(p.k);
}
// The morning after a check-in: one tap says how the night went, and it counts as a check of the spot.
async function morningAfter() {
  const c = morningDue(); if (!c) return;
  await loadAround(c.lat, c.lon, 0); if (!getPoi(c.key)) return;
  S.nudged = [...(S.nudged || []).slice(-20), c.id]; save();
  map.once('moveend', () => morningAsk(c.key)); flyTo(c.lon, c.lat, 13); return true;
}
// Good nights, the number Stillspot is run by: each night is counted once, with no place or name, as well, noisy or moved on, and as
// "pick" when Stillspot sent the traveller there or "own" when they found it themselves (js/metrics.js, shown on metrics.html).
function countNight(k, how, c = lastNight(k)) {
  if (!c || c.told) return;
  c.told = how; window.StillMetrics?.hit(`night-${how}-${c.pick ? 'pick' : 'own'}`);
}
const NIGHTS = {well: ['yes', {quiet: 5}], noisy: ['yes', {quiet: 2}]};
function morningAsk(k) {
  const p = getPoi(k), sn = p && sightNear(p)?.[0]; if (!p) return;
  openSheet(`<h2 style="margin-bottom:4px">How was the night?</h2><p style="margin:0 0 4px">${p.n ? `<b translate="no">${esc(p.n)}</b>` : `<b>${esc(C.TYPES[p.t]?.label || '')}</b>`}</p><p class="small muted" style="margin:0 0 12px">One tap helps the next van.</p>
    <div class="morning"><button class="btn" data-night="well">Slept well</button><button class="btn alt" data-night="noisy">Noisy night</button><button class="btn alt" data-night="moved">Moved on or not allowed</button></div>
    ${sn ? askSeen(sn.id) : ''}<div class="row" style="margin-top:10px"><button class="btn ghost small" data-more>More details</button><button class="btn ghost small" data-close>Not now</button></div>`);
  sheet.querySelectorAll('[data-night]').forEach(b => b.onclick = () => { const how = b.dataset.night; if (how === 'moved') return need('move').then(ok => { if (ok) knock(p), knockAsk(p); }); const [v, x] = NIGHTS[how]; countNight(k, how); quickReport(p, v, x, 'Thank you. The next van will know.'); });
  sheet.querySelector('[data-more]').onclick = () => openVerify(k); bindAsk();
}

// ----- verify -----
// Prices are paid where the spot is, so a reported amount is in that country's money, whatever the phone's region.
const CUR = {Sweden: 'kr', Norway: 'kr', Denmark: 'kr', Iceland: 'kr', 'United Kingdom': '£', Switzerland: 'CHF', Poland: 'zł', Czechia: 'Kč', Hungary: 'Ft', Romania: 'lei', Bulgaria: 'лв', Serbia: 'RSD', 'Bosnia and Herz.': 'KM', Albania: 'L', Macedonia: 'MKD', Moldova: 'MDL', Turkey: '₺', Morocco: 'MAD', Ukraine: '₴'};
const curAt = p => CUR[countryAt(p.lat, p.lon)] || '€';
const HAS = ['Water', 'Toilets', 'Dump', 'Power', 'Showers', 'Bins', 'Wi-Fi', 'Step-free'];
function openVerify(k, focus) {
  const p = getPoi(k); if (!p) return; const T = C.TYPES[p.t];
  const v = {overnight: T.group === 'sleep' ? '' : 'na', price: '', amount: '', quiet: 0, has: [], note: ''};
  // Answering what nobody knows yet earns a bonus: overnight, dogs or price still unknown for this spot.
  const unk = T.group === 'sleep' ? {overnight: ['unknown', 'likely'].includes(overnightOf(p)), dog: !dogInfo(p)[0], price: !feeInfo(p)[0]} : {};
  const last = (S.reports[k] || []).at(-1), recent = last && Date.now() - last.t < 30 * 864e5;
  openSheet(`<h2>Verify this ${esc(T.label.toLowerCase())}</h2><p class="small muted" style="margin:4px 0 0">${p.n ? `<span translate="no">${esc(p.n)}</span> · ` : ''}<span>What did you see today?</span> <span>${recent ? 'You verified it recently, so this one earns +5 XP.' : sparseAt(p) ? 'Few fresh checks around here, so this one earns double: +120 XP.' : 'Earns +60 XP.'}</span></p>${!recent && Object.values(unk).some(Boolean) ? '<p class="small" style="margin:4px 0 0;color:var(--gold)">Nobody knows yet if dogs, vans or fees are OK here. Answer a question marked ★ for +30 XP more.</p>' : ''}
    ${T.group === 'sleep' ? `<label>Can you stay overnight here in a van?${unk.overnight ? ' <span>★</span>' : ''}</label><div class="seg" data-q="overnight"><button data-v="yes">Yes</button><button data-v="no">No</button><button data-v="unsure">Not sure</button></div>
    <label>Are dogs allowed?${unk.dog ? ' <span>★</span>' : ''}</label><div class="seg" data-q="dog"><button data-v="yes">Yes</button><button data-v="leashed">On a lead</button><button data-v="no">No</button></div>
    <label>Price per night${unk.price ? ' <span>★</span>' : ''}</label><div class="seg" data-q="price"><button data-v="free">Free</button><button data-v="paid">Paid</button></div><input id="vAmt" type="number" min="0" placeholder="Amount in ${esc(curAt(p))} (optional)" style="margin-top:8px" hidden>
    <details class="fold" id="vMore"><summary>Quiet, view, signal and what is here</summary><label>How quiet was it?</label><div class="seg" data-q="quiet">${[1, 2, 3, 4, 5].map(n => `<button data-v="${n}">${n}</button>`).join('')}</div>
    <label>The view when you wake up?</label><div class="seg" data-q="view"><button data-v="wow">Amazing</button><button data-v="nice">Nice</button><button data-v="none">Nothing special</button></div>` : `<label>Is it working and open?</label><div class="seg" data-q="overnight"><button data-v="yes">Yes</button><button data-v="no">No</button><button data-v="unsure">Not sure</button></div>`}
    ${T.group === 'sleep' ? '' : '<details class="fold" id="vMore"><summary>What is here?</summary>'}<label>What is here?</label><div class="seg" data-q="has" data-multi="1">${HAS.map(h => `<button data-v="${h}">${h}</button>`).join('')}</div>
    ${T.group === 'sleep' ? `<label>Mobile signal here?</label><div class="seg" data-q="sig"><button data-v="0">None</button><button data-v="1">Weak</button><button data-v="2">Good, can stream</button></div>
    <input id="vOp" maxlength="20" placeholder="Network, e.g. Telia, Telenor, Elisa (optional)" style="margin-top:8px" list="ops"><datalist id="ops">${['Telia', 'Tele2', 'Telenor', 'Tre', 'Ice', 'Elisa', 'DNA', 'TDC', 'Vodafone', 'Orange', 'O2', 'Movistar', 'MEO', 'NOS', 'Digi', 'Yoigo', 'Bouygues', 'SFR', 'Starlink'].map(o => `<option>${o}</option>`).join('')}</datalist>` : ''}
    ${T.group === 'sleep' ? `<label>Measure it with your phone <span class="muted">(optional)</span></label><div class="row"><button class="btn small alt" id="mLvl">Phone flat, top to the front: level</button><button class="btn small alt" id="mDb">Listen 4 s: noise</button></div><p class="small muted" id="mOut" style="margin:6px 0 0"></p>` : ''}</details>
    <label for="vNote">Anything others should know?</label><textarea id="vNote" rows="2" maxlength="300" placeholder="Gate closes at 22, flat spots by the lake"></textarea><p class="small muted" style="margin:8px 0 0">Shared publicly with your traveller name, under an open licence. Don't include personal details. <a href="legal.html#share" target="_blank">How sharing works</a></p>
    <div class="row stick"><button class="btn" id="vSave">Send verification</button></div>`);
  sheet.querySelectorAll('.seg[data-q]').forEach(sg => sg.onclick = e => { const b = e.target.closest('button'); if (!b) return; const q = sg.dataset.q; if (sg.dataset.multi) { b.classList.toggle('on'); v.has = [...sg.querySelectorAll('.on')].map(x => x.dataset.v); } else { sg.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); v[q] = q === 'quiet' ? +b.dataset.v : b.dataset.v; } });
  sheet.querySelector('[data-q=price]')?.addEventListener('click', () => { $('vAmt').hidden = v.price !== 'paid'; });
  if (focus) $('vMore').open = true, sheet.querySelector(`[data-q=${focus}]`)?.scrollIntoView({block: 'center'});
  const mShow = () => { $('mOut').innerHTML = measured(v.tilt, v.db); };
  if ($('mLvl')) $('mLvl').onclick = async () => { $('mOut').textContent = 'Hold still…'; try { await need('level'); v.tilt = await measureLevel(); mShow(); } catch (e) { $('mOut').textContent = e.message; } };
  if ($('mDb')) $('mDb').onclick = async () => { $('mOut').textContent = 'Listening… nothing is recorded or sent, only the level.'; try { v.db = await measureNoise(); mShow(); } catch (e) { $('mOut').textContent = 'Microphone not available'; } };
  $('vSave').onclick = () => {
    if (!v.overnight) return toast('Answer the first question, even with "Not sure"');
    const before = ST; v.amount = $('vAmt')?.value ? $('vAmt').value + ' ' + curAt(p) : ''; v.op = ($('vOp')?.value || '').trim().slice(0, 20); v.note = $('vNote').value.trim().slice(0, 300);
    const gap = (unk.overnight && /^(yes|no)$/.test(v.overnight)) || (unk.dog && v.dog) || (unk.price && v.price);
    if (v.overnight === 'no' || v.quiet) countNight(k, v.overnight === 'no' ? 'moved' : v.quiet < 3 ? 'noisy' : 'well');
    (S.reports[k] ||= []).push({...v, t: Date.now(), date: today(), sparse: sparseAt(p), ...(gap && {gap: 1})}); save();
    posted(); window.StillSync?.addReport({spot_key: k, lat: p.lat, lon: p.lon, overnight: v.overnight, price: v.price || '', amount: String(v.amount || '').slice(0, 19), quiet: v.quiet || 0, has: v.has, note: v.note, ...(v.dog && {dog: v.dog}), ...(v.view && {view: v.view}), ...(v.sig != null && v.sig !== '' && {sig: +v.sig}), ...(v.op && {op: v.op}), ...(v.tilt != null && {tilt: v.tilt}), ...(v.db != null && {db: v.db}), author: S.profile?.name || 'Traveller', lvl: ST.level}); refresh(); refreshDetail();
    celebrate(before, ST, 'Thanks for keeping the map fresh'); openPoi(k);
  };
}

// ----- measured, not guessed: the phone as a sound meter (as a spirit level: js/level.js) -----
async function measureNoise() {
  const st = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: false, noiseSuppression: false, autoGainControl: false}});
  const ac = new (window.AudioContext || window.webkitAudioContext)(), an = ac.createAnalyser(), buf = new Float32Array(2048), lv = [];
  ac.createMediaStreamSource(st).connect(an);
  await new Promise(r => { const id = setInterval(() => { an.getFloatTimeDomainData(buf); lv.push(Math.sqrt(buf.reduce((a, x) => a + x * x, 0) / buf.length)); if (lv.length >= 40) { clearInterval(id); r(); } }, 100); });
  st.getTracks().forEach(t => t.stop()); ac.close();
  lv.sort((a, b) => a - b); // median ignores a single slammed door
  return Math.max(20, Math.min(100, Math.round(20 * Math.log10(lv[20] || 1e-6) + 100))); // rough dB(A), uncalibrated
}

// ----- add spot -----
function startAdd() {
  startPick('Tap where the spot is', (lat, lon) => {
    setSel(lon, lat); const cc = countryAt(lat, lon); let t = 'mine';
    const OPTS = [['mine', 'Free or wild spot'], ['mh', 'Motorhome parking'], ['camp', 'Campsite'], ['water', 'Drinking water'], ['dump', 'Dump station'], ['wc', 'Toilet'], ['view', 'Viewpoint']];
    openSheet(`<h2>Add a missing spot</h2><p class="small muted" style="margin:4px 0 0"><span>${esc(cc || 'Unknown country')}</span> · <span translate="no">${lat.toFixed(4)}, ${lon.toFixed(4)}</span> · <span>Earns +120 XP.</span></p>
      <label>What is it?</label><div class="seg" id="aT">${OPTS.map(([k, l]) => `<button data-v="${k}" class="${k === t ? 'on' : ''}">${l}</button>`).join('')}</div>
      <label for="aN">Name</label><input id="aN" maxlength="60" placeholder="Lakeside gravel parking"><p class="small muted" style="margin:8px 0 0">Shared publicly with your traveller name, under an open licence. Don't include personal details. <a href="legal.html#share" target="_blank">How sharing works</a></p>
      <label>Details</label><div class="seg" id="aH">${['Amazing view', 'Free', 'Water', 'Toilets', 'Dump', 'Bins', 'Quiet', 'Flat'].map(h => `<button data-v="${h}">${h}</button>`).join('')}</div>
      <label for="aNote">Notes</label><textarea id="aNote" rows="2" maxlength="300"></textarea>
      <div class="row" style="margin-top:14px"><button class="btn" id="aSave">Add spot</button><button class="btn alt" data-close>Cancel</button></div>`);
    $('aT').onclick = e => { const b = e.target.closest('button'); if (!b) return; t = b.dataset.v; $('aT').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); };
    $('aH').onclick = e => { const b = e.target.closest('button'); if (b) b.classList.toggle('on'); };
    $('aSave').onclick = () => {
      const hs = [...$('aH').querySelectorAll('.on')].map(x => x.dataset.v), g = {};
      if (hs.includes('Free')) g.fee = 'no'; if (hs.includes('Water')) g.drinking_water = 'yes'; if (hs.includes('Toilets')) g.toilets = 'yes'; if (hs.includes('Dump')) g.sanitary_dump_station = 'yes'; if (hs.includes('Bins')) g.bin = 'yes'; if (hs.includes('Amazing view')) g.view = 'wow'; if (hs.includes('Quiet')) g.quiet = 'yes'; if (hs.includes('Flat')) g.flat = 'yes';
      if ($('aNote').value.trim()) g.description = $('aNote').value.trim().slice(0, 300);
      const before = ST, k = keyOf(t, lon, lat) + ':u';
      S.added.push({k, t, lat: +lat.toFixed(5), lon: +lon.toFixed(5), n: $('aN').value.trim().slice(0, 60), g, date: today(), tm: Date.now()});
      posted(); window.StillSync?.addSpot({key: k, type: t, lat: +lat.toFixed(5), lon: +lon.toFixed(5), name: $('aN').value.trim().slice(0, 60), tags: g, author: S.profile?.name || 'Traveller', lvl: ST.level});
      save(); refresh(); refreshDetail(); celebrate(before, ST, 'New spot on the map'); openPoi(k);
    };
  });
}

function locFromPoint(lat, lon) {
  let best = null, bd = .25; for (const p of [...POI.values(), ...userPois()]) { if (C.TYPES[p.t]?.group !== 'sleep') continue; const d = hav({lat, lon}, p); if (d < bd) { bd = d; best = p; } }
  const cc = countryAt(lat, lon);
  if (best) return {key: best.k, lat: best.lat, lon: best.lon, name: best.n || C.TYPES[best.t].label, cc};
  let lm = null, ld = 40; for (const L of Object.values(C.LM)) { const d = hav({lat, lon}, L); if (d < ld) { ld = d; lm = L; } }
  return {key: null, lat: +lat.toFixed(5), lon: +lon.toFixed(5), name: lm ? 'Near ' + lm.name : cc ? 'Somewhere in ' + cc : 'Unnamed spot', cc};
}
// The town at a point, looked up to about 1 km; '' when it is not known or there is no signal.
const townName = async (lat, lon) => { if (!API || !navigator.onLine) return ''; try { const r = await fetch(`${API}/rev?lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}`), q = r.ok && (await r.json()).features?.[0]?.properties; return String(q && (q.osm_key === 'place' ? q.name : q.city || q.town || q.village || q.locality || q.district) || '').slice(0, 60); } catch (e) { return ''; } };
function openCheckin(c) {
  if (c) newDraft(c); else if (!draft) newDraft();
  setView('map');
  const d = draft, L = d.loc, sn = L && !d.editId && sightNear(L)?.[0];
  if (L && d.km === '' && ST.last && !d.editId) d.km = road(ST.last, L);
  // Sleeping at a known campsite or motorhome parking says what kind of night it is.
  if (L?.key && !d.editId && !d.stayPicked) d.stay = {camp: 'campsite', mh: 'aire'}[getPoi(L.key)?.t] || d.stay;
  // Two taps a night: the sheet finds where you are by itself, so Check in is the only other tap.
  const auto = !L && !d.editId && !d.tried; if (auto) d.tried = d.finding = true;
  if (L) setSel(L.lon, L.lat);
  // A place without a spot is named after its town (looked up to about 1 km), not "Somewhere in Portugal".
  if (L && !L.key && !L.near) { L.near = 1; townName(L.lat, L.lon).then(t => { if (!t || d.loc !== L) return; L.name = t; L.town = 1; for (const e of [$('cLoc'), $('cname')]) if (e) { e.translate = false; e.id === 'cLoc' ? e.textContent = L.name : e.placeholder = L.name; } }); }
  openSheet(`<h2 style="margin-bottom:6px">${d.editId ? 'Edit check-in' : 'Where are you sleeping tonight?'}</h2><p class="muted small" style="margin:0 0 8px">Check in each night. Your journal, map and XP build themselves.</p>
    ${L ? `<div class="card" style="padding:10px 12px;display:flex;justify-content:space-between;gap:8px;align-items:center"><div><b id="cLoc"${L.key || L.town ? ' translate="no"' : ''}>${esc(L.name)}</b><div class="small muted"><span>${esc(L.cc || 'Unknown country')}</span> · <span>${L.lat.toFixed(3)}, ${L.lon.toFixed(3)}</span></div></div><button class="btn small ghost" id="chg">Change</button></div>
      ${!L.key ? `<label for="cname">Name this place</label><input id="cname"${L.town ? ' translate="no"' : ''} value="${esc(L.label || '')}" placeholder="${esc(L.name)}" maxlength="60">` : ''}`
    : `${d.finding ? '<p class="small muted" id="cFind" role="status">Finding where you are…</p>' : ''}<div class="row"><button class="btn" id="useGps">${ICON.pin} Use my location</button><button class="btn alt" id="pick">Pick on the map</button></div>`}
    ${sn ? `<label><span>Rate this place:</span> <b translate="no">${esc(sn.name)}</b></label><div class="seg stars" id="fstars" role="group">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-n="${n}" class="${n <= d.stars ? 'on' : ''}" aria-pressed="${d.stars === n}" aria-label="${n} of 5">★</button>`).join('')}</div>` : ''}
    <details class="fold" id="fmore" ${d.editId || d.more ? 'open' : ''}><summary>Nights, km, spend, note and photo</summary>
    <div class="grid2"><div><label for="fdate">Date</label><input type="date" id="fdate" value="${esc(d.date)}" max="${today()}"></div>
    <div><label for="fnights">Nights here</label><input type="number" id="fnights" min="0" max="60" value="${esc(d.nights)}"></div>
    <div><label for="fkm">Km driven to get here</label><input type="number" id="fkm" min="0" value="${esc(d.km)}"></div>
    <div><label for="fspend">Spent today (${esc(S.settings.cur)})</label><input type="number" id="fspend" min="0" value="${esc(d.spend)}" placeholder="0"></div></div>
    <label>Where did you sleep?</label><div class="seg" id="fstay">${STAYS.map(([k, l]) => `<button type="button" data-k="${k}" class="${d.stay === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <label for="fnote">Journal note</label><textarea id="fnote" rows="3" placeholder="What happened today?">${esc(d.note)}</textarea>
    <label for="fphoto">Photo</label><input type="file" id="fphoto" accept="image/*">${d.photo ? '<p class="small muted" style="margin:4px 0">Photo attached</p>' : ''}</details>
    <div class="row stick"><button class="btn" id="fsave" ${L ? '' : 'disabled'}>${d.editId ? 'Save changes' : 'Check in'}</button><button class="btn alt" data-close>Cancel</button></div>`);
  const sync = () => { for (const k of ['date', 'nights', 'km', 'spend', 'note']) { const el = $('f' + k); if (el) d[k] = el.value; } if ($('cname') && d.loc) d.loc.label = $('cname').value.trim(); };
  sheet.querySelectorAll('input,textarea').forEach(el => el.addEventListener('input', sync));
  $('fstay').onclick = e => { const b = e.target.closest('button'); if (!b) return; d.stay = b.dataset.k; d.stayPicked = true; $('fstay').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); };
  $('fphoto').onchange = async e => { const f = e.target.files[0]; if (!f) return; const data = await shrink(f); if (!data) return; const id = 'ph_' + uid(); await idb.put(id, data); d.photo = id; toast('Photo ready'); };
  if ($('chg')) $('chg').onclick = () => { sync(); d.loc = null; d.km = ''; openCheckin(); };
  if ($('pick')) $('pick').onclick = () => { sync(); startPick('Tap where you are sleeping', async (lat, lon) => { await loadAround(lat, lon, 0); d.loc = locFromPoint(lat, lon); openCheckin(); }); };
  if ($('useGps')) $('useGps').onclick = () => { sync(); locate(async m => { await loadAround(m.lat, m.lon, 0); d.loc = locFromPoint(m.lat, m.lon); flyTo(m.lon, m.lat, 12); openCheckin(); }); };
  if ($('fstars')) $('fstars').onclick = e => { const b = e.target.closest('button'); if (!b) return; d.stars = +b.dataset.n; d.sight = sn.id; $('fstars').querySelectorAll('button').forEach(x => { x.classList.toggle('on', +x.dataset.n <= d.stars); x.setAttribute('aria-pressed', x === b); }); };
  $('fmore').ontoggle = () => { d.more = $('fmore').open; };
  $('fsave').onclick = () => { sync(); submitCheckin(); };
  if (auto) autoLocate(d);
}
// A recent position is used at once; otherwise ask the phone, unless location is blocked. Taps on Pick on the map win.
async function autoLocate(d) {
  const still = () => draft === d && !d.loc && !pickMode && sheet.querySelector('#fsave');
  const put = async m => { if (!still()) return; await loadAround(m.lat, m.lon, 0); if (!still()) return; d.loc = locFromPoint(m.lat, m.lon); d.finding = false; flyTo(m.lon, m.lat, 12); openCheckin(); };
  const done = () => { d.finding = false; $('cFind')?.remove(); };
  if (me && Date.now() - me.t < 10 * 60e3) return put(me);
  const st = await navigator.permissions?.query({name: 'geolocation'}).then(r => r.state, () => '');
  if (st === 'denied' || !navigator.geolocation) return done();
  locate(put, done, true);
}
function submitCheckin() {
  const d = draft; if (!d?.loc) return;
  const before = ST;
  const rec = {id: d.editId || uid(), t: Date.now(), key: d.loc.key || null, lat: d.loc.lat, lon: d.loc.lon, name: (d.loc.label || d.loc.name || '').slice(0, 60) || 'Unnamed spot', cc: d.loc.cc || countryAt(d.loc.lat, d.loc.lon), date: d.date || today(), nights: Math.max(0, Math.min(60, +d.nights || 0)), km: d.km === '' ? '' : Math.max(0, +d.km || 0), spend: d.spend === '' ? '' : Math.max(0, +d.spend || 0), stay: d.stay, note: (d.note || '').slice(0, 2000), photo: d.photo};
  if (d.editId) { const i = S.checkins.findIndex(c => c.id === d.editId); if (i >= 0) S.checkins[i] = {...S.checkins[i], ...rec, t: S.checkins[i].t}; } else { const m = S.checkins.at(-1); if (m?.told === 'moved' && m.date === rec.date) m.nights = 0; /* asked to leave there and slept here: one night, not two */ S.checkins.push({...rec, ...(S.sent?.[rec.key] && {pick: 1})}); }
  save(); refresh(); closeSheet();
  if (!d.editId) celebrate(before, ST, rec.name, 1); else toast('Check-in updated');
  // A star rating of the sight nearby feeds its medal (gold, silver, bronze) for everyone.
  if (d.stars && d.sight) { (S.grades ||= {})[d.sight] = d.stars; setBeen(d.sight); window.StillSync?.addGrade({sight: d.sight, stars: d.stars, lat: rec.lat, lon: rec.lon, author: S.profile?.name || 'Traveller', lvl: ST.level}); }
  renderAll(); flyTo(rec.lon, rec.lat);
  if (!d.editId && rec.key && !S.reports[rec.key]) setTimeout(() => { openVerify(rec.key); }, 900);
}

function ownerForm(p) {
  const g = p.g || {}, link = `https://stillspot.app/?s=${p.t},${p.lat.toFixed(4)},${p.lon.toFixed(4)}`;
  const snippet = `<a href="${link}"><img src="https://stillspot.app/icons/badge.svg" width="200" height="56" alt="${(p.n || 'Our place').replace(/[<>"&]/g, '')} on Stillspot"></a>`;
  openModal(`<h2>Your details on Stillspot</h2><p class="small muted">Free for every campsite and parking. Travellers see your note, price and season on this spot. Owners can't pay for a better place in the list.</p>
    <label for="oN">Note to travellers</label><textarea id="oN" rows="3" maxlength="300" placeholder="Motorhomes welcome all year. Late arrivals: pay at the honesty box."></textarea>
    <div class="grid2"><div><label for="oP">Price per night</label><input id="oP" maxlength="30" placeholder="250 kr, power incl."></div><div><label for="oS">Open</label><input id="oS" maxlength="40" placeholder="May to September"></div></div>
    <label for="oW">Your website</label><input id="oW" type="url" maxlength="120" value="${esc(g.website || g['contact:website'] || '')}" placeholder="https://">
    <label for="oT">Phone for guests</label><input id="oT" type="tel" maxlength="24" value="${esc(g.phone || '')}">
    <label style="display:flex;gap:10px;align-items:center;color:var(--ink);margin-top:10px"><input type="checkbox" id="oL" style="width:22px;height:22px"> Late arrivals welcome</label>
    <p class="small"><b>To show it, put this badge on your website</b> (it links here, which proves the site is yours). We check once a day.</p>
    <textarea id="oB" rows="3" readonly>${esc(snippet)}</textarea>
    <p class="small muted">Published openly like other posts. Use business contact details only. <a href="legal.html#share" target="_blank">How sharing works</a></p>
    <div class="row"><button class="btn" id="oSend">Send</button><button class="btn alt" id="oCopy">Copy badge code</button><button class="btn ghost" id="oNo">Cancel</button></div>`);
  $('oNo').onclick = closeModal;
  $('oCopy').onclick = () => navigator.clipboard?.writeText(snippet).then(() => toast('Badge code copied'), () => $('oB').select());
  $('oSend').onclick = async () => {
    const web = $('oW').value.trim(); if (!/^https?:\/\/[\w.-]+\.[a-z]{2,}(\/|$)/i.test(web)) return toast('Add your website, starting with https://');
    window.StillSync?.addOwner({spot_key: p.k, lat: p.lat, lon: p.lon, name: p.n || '', note: $('oN').value.trim(), price: $('oP').value.trim(), season: $('oS').value.trim(), web, phone: $('oT').value.trim(), late: $('oL').checked, author: p.n || 'Owner'});
    closeModal(); toast('Sent<small>Your details show on the spot once the badge is on your website. We check once a day.</small>');
  };
}
// Feedback goes to the team as an anonymous message; e-mail addresses and phone numbers are removed before it leaves.
function feedback(where) {
  let rate = 0;
  openModal(`<h2>How is Stillspot for you?</h2><div class="seg" id="fbR" role="group" aria-label="Rating">${['Bad', 'OK', 'Good', 'Great'].map((l, i) => `<button data-v="${i + 1}" aria-pressed="false">${l}</button>`).join('')}</div>
    <label for="fbT">What should we fix or add?</label><textarea id="fbT" rows="4" maxlength="600" placeholder="For example: a spot was closed, a button was hard to find, I wish it could…"></textarea>
    <p class="small muted">Anonymous: no name, no position. It may be shown on our public numbers page, so leave out personal details. <a href="legal.html#privacy">Privacy</a></p>
    <div class="row"><button class="btn" id="fbSend">Send</button><button class="btn alt" id="fbNo">Cancel</button></div>`);
  $('fbR').onclick = e => { const b = e.target.closest('button'); if (!b) return; rate = +b.dataset.v; $('fbR').querySelectorAll('button').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); };
  $('fbNo').onclick = closeModal;
  $('fbSend').onclick = async () => {
    const t = $('fbT').value.trim(); if (!rate && t.length < 3) return toast('Pick a rating or write a few words');
    $('fbSend').disabled = true;
    if (await window.StillMetrics?.feedback(rate, t, view === 'map' ? where : view)) { closeModal(); toast('Thank you<small>Your message reached the team.</small>'); }
    else { $('fbSend').disabled = false; toast('Not sent<small>No signal right now. Your text is still here, try again soon.</small>'); }
  };
}

function loadSample() {
  const route = ['smogen', 'jaeren', 'ryfylke', 'hardanger', 'vidda', 'aurland', 'sognefjell', 'strynefjell', 'trollstigen', 'atlantic', 'helgeland', 'lofoten', 'andoya', 'senja', 'abisko', 'jukkas', 'rovaniemi'];
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const nights = route.map((_, i) => i === route.length - 1 ? 1 : 1 + Math.floor(rnd() * 2));
  let date = addDays(today(), -nights.reduce((a, b) => a + b, 0) + 1), prev = null;
  const notes = {jaeren: 'Long sandy beach and wind that never stops. Parked behind the dunes.', trollstigen: 'Eleven hairpins in fog. Waterfall right next to the road.', atlantic: 'Waves crashing over the rocks at the Storseisundet bridge.', lofoten: 'Midnight light gone for the season but the peaks are unreal.', abisko: 'Northern lights at 23:00 from the parking. Minus 14.'};
  const stays = ['wild', 'aire', 'campsite', 'wild', 'wild'];
  S.checkins = route.map((id, i) => { const L = C.LM[id], lat = L.lat + .02, lon = L.lon + .02; const r = {id: 'demo' + i, t: i, key: null, lat, lon, name: 'Near ' + L.name, cc: countryAt(lat, lon), date, nights: nights[i], km: prev ? road(prev, {lat, lon}) : 0, spend: Math.round(150 + rnd() * 350) * nights[i], stay: stays[Math.floor(rnd() * stays.length)], note: notes[id] || '', photo: null}; prev = {lat, lon}; date = addDays(date, nights[i]); return r; });
  S.sample = true; save(); refresh(); renderAll();
  if (mapReady) { fogOn = true; $('fogBtn').classList.add('on'); map.flyTo({center: [16, 64], zoom: 4.2, duration: reduced() ? 0 : 1200}); }
  toast('Sample trip loaded<small>Fog of war is on. Clear it any time in Me > Reset, or open the Journal.</small>');
}

// ----- rewards after a contribution: toasts, level-ups, confetti -----
function confetti() {
  if (reduced()) return;
  const c = $('confetti'), x = c.getContext('2d'); c.width = innerWidth; c.height = innerHeight;
  const cols = ['#ffd166', '#ff5d3a', '#7cc7c0', '#d58cff', '#fff']; const ps = Array.from({length: 140}, () => ({x: innerWidth / 2, y: innerHeight / 3, vx: (Math.random() - .5) * 14, vy: Math.random() * -12 - 2, r: Math.random() * 6 + 3, c: cols[Math.random() * 5 | 0], a: Math.random() * 6}));
  let f = 0; const step = () => { x.clearRect(0, 0, c.width, c.height); for (const p of ps) { p.x += p.vx; p.y += p.vy; p.vy += .35; p.a += .2; x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.fillStyle = p.c; x.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); x.restore(); } if (++f < 110) requestAnimationFrame(step); else x.clearRect(0, 0, c.width, c.height); }; step();
}
function celebrate(before, after, line, name) { // name: line is a place's own name, never translated
  const sm = `<small${name ? ' translate="no"' : ''}>${esc(line)}</small>`;
  if (S.settings.easy) { toast('Saved' + sm); return; }
  toast(`+${fmt(after.xp - before.xp)} XP · +${fmt(after.coins - before.coins)} coins${sm}`);
  let big = false;
  if (after.level > before.level) { toast(`<span>Level ${after.level}</span>: <span>${esc(after.title)}</span>`, 'lv'); big = true; }
  for (const b of after.badges) if (!before.badges.includes(b)) { const B = BADGES.find(x => x.id === b); toast(`<span>Badge unlocked:</span> <span>${esc(B.name)}</span><small>${esc(B.desc)}</small>`); big = true; }
  after.quests.forEach((x, i) => { if (x.done && !before.quests[i].done) { toast(`<span>Quest complete:</span> <span>${esc(x.q.name)}</span><small>+${x.q.xp} XP, +${x.q.coins} coins</small>`, 'lv'); big = true; } });
  if (after.missionsDone > before.missionsDone) toast('Weekly mission complete<small>+150 XP, +80 coins</small>');
  if (after.countries.size > before.countries.size) toast(`<span>New country:</span> <span>${esc([...after.countries].find(c => !before.countries.has(c)))}</span>`);
  if (after.tier > before.tier) toast(`Season tier ${after.tier} reached`);
  beep(big ? [523, 659, 784, 1047] : [660, 880]); if (big) confetti();
}
// Reward sounds and reports of other travellers' posts.
let actx = null;
function beep(notes) { if (!S.settings.sound) return; try { actx ||= new (window.AudioContext || window.webkitAudioContext)(); notes.forEach((f, i) => { const o = actx.createOscillator(), g = actx.createGain(), t0 = actx.currentTime + i * .09; o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(.0001, t0); g.gain.exponentialRampToValueAtTime(.16, t0 + .02); g.gain.exponentialRampToValueAtTime(.0001, t0 + .3); o.connect(g).connect(actx.destination); o.start(t0); o.stop(t0 + .32); }); } catch (e) {} }
function flag(id) { if (!id || flagged(id)) return; S.flags = [...(S.flags || []).slice(-200), id]; save(); window.StillSync?.addFlag({target: id}); toast('Reported<small>Hidden for you. Posts reported by several travellers are removed for everyone.</small>'); }
