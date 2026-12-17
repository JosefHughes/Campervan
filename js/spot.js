// Stillspot spot sheet: everything shown when a place is opened (Can I stay here?, facts, score, traveller checks
// and notes, photos). Loaded on first use, like js/act.js: a plain script sharing app.js's top-level names; its
// openPoi replaces the stub in app.js. communityBox/notesBox are only called while a spot sheet is open.
// Truth tiers and the dog and price answers: used by the spot sheet, the sleep list (js/tonight.js) and verify (js/act.js), which load this file first.
const TIERCHIP = p => { const t = TIER[tierOf(p)[0]]; return `<span class="small" style="color:${t[1]};font-weight:600">${t[0].split(':')[0]}</span>`; };
// Truth tier of a spot: Verified = a dated check within 12 months (you, a traveller, an OSM survey); Likely = the place's
// own website within 12 months; Unchecked = map data only. Counts and claims anywhere quote only Verified.
function tierOf(p) {
  const yr = Date.now() - 365 * 864e5, g = p.g || {}, rs = [...(S.reports[p.k] || []).filter(r => !isTip(r)).map(r => r.t), ...(COMM.reports.get(p.k) || []).filter(r => !isTip(r) && !flagged(r.id)).map(r => Date.parse(r.created_at))];
  const d = Math.max(0, ...rs, Date.parse(g.check_date || g['survey:date'] || '') || 0);
  if (d > yr) return ['verified', d];
  const lk = Math.max(Date.parse(g._web?.t || '') || 0, Date.parse(g._reg?.t || '') || 0); // own website or official register
  if (lk > yr) return ['likely', lk];
  return ['unchecked', 0];
}
const TIER = {verified: ['Verified', 'var(--good)'], likely: ['Likely', 'var(--gold)'], unchecked: ['Unchecked: map data only', 'var(--mute)']};
const DOG = {yes: ['Dogs allowed', 'var(--good)'], leashed: ['Dogs allowed on a lead', 'var(--good)'], no: ['No dogs', 'var(--bad)']};
const dogNorm = v => ({yes: 'yes', permissive: 'yes', unleashed: 'yes', designated: 'yes', leashed: 'leashed', no: 'no'})[v];
const monTxt = d => MON[+d.slice(5, 7) - 1] + ' ' + d.slice(0, 4);
// [answer or '', source, quote from the website]
function dogInfo(p) {
  const mine = (S.reports[p.k] || []).filter(r => r.dog).at(-1); if (mine) return [mine.dog, youOn(mine)];
  const rs = recentRs(p, 730).filter(r => dogNorm(r.dog)); if (rs.length) { const r = newest(rs); return [dogNorm(r.dog), byWho([r])]; }
  const g = p.g || {}, wb = g._web;
  if (wb?.dog) return [wb.dog, ['Its own website, checked', monTxt(wb.t)], wb.q];
  if (dogNorm(g.dog)) return [dogNorm(g.dog), edTxt(g)];
  return ['', ['Not known yet']];
}
// Older reports stored a bare number in the phone's own currency.
const amountTxt = a => !a ? '' : /^[\d.,]+$/.test(a) ? a + ' ' + S.settings.cur : a;
function feeInfo(p) {
  const mine = (S.reports[p.k] || []).filter(r => r.price).at(-1); if (mine) return [mine.price, youOn(mine), amountTxt(mine.amount)];
  const rs = recentRs(p).filter(r => r.price === 'free' || r.price === 'paid'); if (rs.length) { const r = newest(rs); return [r.price, byWho([r]), r.amount || '']; }
  const g = p.g || {}; if (g.fee === 'no') return ['free', edTxt(g)]; if (g.fee === 'yes' || g.charge) return ['paid', edTxt(g), g.charge || ''];
  return ['', ['Not known yet']];
}
function facts(g, stay) {
  const out = [], yn = (k, label) => { if (g[k] == null) return; const y = YES.has(g[k]) || /^\d/.test(g[k]); out.push(`<span class="${y ? 'yes' : g[k] === 'no' ? 'no' : ''}">${label}${y ? '' : `<span>: ${g[k] === 'no' ? 'no' : esc(g[k])}</span>`}</span>`); };
  if (stay) {} else if (g.fee === 'no') out.push('<span class="yes">Free</span>'); else if (g.fee === 'yes') out.push(`<span>Paid${g.charge ? ': ' + esc(g.charge) : ''}</span>`); else if (g.charge) out.push(`<span>${esc(g.charge)}</span>`);
  yn('sanitary_dump_station', 'Dump station'); yn('drinking_water', 'Water'); yn('toilets', 'Toilets'); yn('shower', 'Showers'); yn('power_supply', 'Power'); yn('internet_access', 'Wi-Fi'); if (!stay) yn('dog', 'Dogs');
  yn('motorhome', 'Motorhomes'); yn('caravans', 'Caravans'); yn('tents', 'Tents'); yn('fireplace', 'Fire pit'); yn('bin', 'Bins');
  if (g.wheelchair) out.push({yes: '<span class="yes">Wheelchair accessible</span>', designated: '<span class="yes">Wheelchair accessible</span>', limited: '<span>Partly wheelchair accessible</span>', no: '<span class="no">Not wheelchair accessible</span>'}[g.wheelchair] || '');
  if (g.camp_site) out.push(`<span>${esc({basic: 'Basic site', standard: 'Standard site', serviced: 'Serviced site', deluxe: 'Deluxe site'}[g.camp_site] || g.camp_site)}</span>`);
  if (g.capacity || g['capacity:caravans']) out.push(`<span>${esc(g['capacity:caravans'] || g.capacity)} places</span>`);
  if (g.maxstay) out.push(`<span>Max stay ${esc(g.maxstay)}</span>`);
  if (g.seasonal && g.seasonal !== 'no') out.push(`<span>Seasonal${g.seasonal !== 'yes' ? ': ' + esc(g.seasonal) : ''}</span>`);
  if (g.at) out.push(`<span>At ${esc(g.at)}</span>`);
  if (KIDTXT[g._kid]) out.push(`<span class="yes">${KIDTXT[g._kid]}</span>`);
  return out.join('');
}
// "Can I stay here?": the three answers a traveller needs before driving there, each with its source.
// Unknowns invite whoever is there to answer, for bonus XP.
function stayBox(p) {
  const [ov, os] = overnightInfo(p), [dg, ds, dq] = dogInfo(p), [fe, fs, fa] = feeInfo(p), gap = ov === 'unknown' || ov === 'likely' || !dg || !fe;
  const row = (a, col, src, q) => `<li><b style="color:${col}">${[a].flat().map(x => `<span>${esc(x)}</span>`).join(' ')}</b> ${src[0] === 'Not known yet' ? '' : `<span class="small muted">· ${src.map(x => `<span>${esc(x)}</span>`).join(' ')}</span>`}${q ? `<br><span class="small" translate="no">"${esc(q)}"</span>` : ''}</li>`;
  const [tr] = tierOf(p), tw = townAt(p);
  return `<p class="small" style="margin:10px 0 0;font-weight:600;color:${TIER[tr][1]}"><span>${TIER[tr][0]}</span> <span class="muted" style="font-weight:400">· <span>${freshOf(p)[0]}</span></span></p>${crossLine(p)}<ul class="stay" style="margin-top:6px">${row(OVN[ov][0], OVN[ov][1], os)}${row(dg ? DOG[dg][0] : 'Dogs: not known yet', dg ? DOG[dg][1] : 'var(--mute)', ds, dq)}${row(fe === 'free' ? 'Free' : fe === 'paid' ? (fa ? ['Paid:', fa] : 'Paid') : 'Price: not known yet', fe === 'free' ? 'var(--good)' : fe ? 'var(--ink)' : 'var(--mute)', fs)}</ul>${tw ? `<p class="small" style="margin:8px 0 0"><b>Local rule, <span translate="no">${esc(tw[0])}</span>:</b> <span lang="en">${esc(tw[5])}</span> <a class="tap" href="${esc(tw[6])}" target="_blank" rel="noopener">Source</a></p>` : ''}${gap ? '<p class="small" style="margin:4px 0 0"><button class="link" id="pGap">Been here? Fill in what is missing</button> <span style="color:var(--gold)">+30 XP bonus</span></p>' : ''}`;
}
// Which independent sources agree a van can sleep here; three, one of them a traveller who stayed, make a top spot.
const XSRC = {traveller: 'a traveller who stayed', you: 'you', register: 'the official register', website: 'its own website', osm: 'an OpenStreetMap survey'};
function crossLine(p) {
  const s = crossOf(p); if (!s.length) return '';
  const n = s.filter(x => x === 'traveller').length, list = [...new Set(s)].map(x => x === 'traveller' && n > 1 ? n + ' travellers who stayed' : XSRC[x]);
  return `<p class="small" style="margin:4px 0 0">${isTop(p) ? '<b style="color:var(--gold)">★ <span>Top spot</span></b> · ' : ''}<span>${s.length > 1 ? s.length + ' sources agree:' : '1 source so far:'}</span> ${list.map(x => `<span>${esc(x)}</span>`).join(', ')}${isTop(p) ? '' : ' <span class="muted">· <span>A top spot needs 3, one of them a traveller who stayed.</span></span>'}</p>`;
}
function reportSummary(k) {
  const rs = S.reports[k]; if (!rs?.length) return '';
  const r = rs.at(-1), ok = {yes: 'Overnight OK', no: 'No overnight', unsure: 'Overnight unclear'}[r.overnight] || '';
  return `<div class="fresh"><i style="background:${r.overnight === 'no' ? 'var(--bad)' : 'var(--good)'}"></i><div><b>You checked this ${fmtDate(r.date)}</b><br>${[ok, r.price === 'free' ? 'free' : r.price === 'paid' ? 'paid' + (r.amount ? ' ' + esc(amountTxt(r.amount)) : '') : '', r.quiet ? 'quiet ' + r.quiet + '/5' : '', (r.has || []).join(', ')].filter(Boolean).join(' · ')}${r.note ? `<br><span class="muted">"${esc(r.note)}"</span>` : ''}</div></div>`;
}
// Free, openly licensed photos taken within 250 m, from Wikimedia Commons (CORS-enabled API, no key).
const PH = new Map();
function commonsPhotos(p) {
  if (PH.has(p.k)) return PH.get(p.k); if (!navigator.onLine) return Promise.resolve([]);
  const u = `https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=geosearch&ggscoord=${p.lat}|${p.lon}&ggsradius=250&ggsnamespace=6&ggslimit=8&prop=imageinfo&iiprop=url|mime|extmetadata&iiurlwidth=480&iiextmetadatafilter=Artist|LicenseShortName`;
  const txt = h => (new DOMParser().parseFromString(h || '', 'text/html').body.textContent || '').trim().slice(0, 40);
  const pr = fetch(u).then(r => r.json()).then(j => Object.values(j.query?.pages || {}).map(x => x.imageinfo?.[0]).filter(i => i && i.mime === 'image/jpeg' && i.thumburl)
    .slice(0, 3).map(i => ({src: i.thumburl, page: i.descriptionurl, by: txt(i.extmetadata?.Artist?.value) || 'Unknown', lic: txt(i.extmetadata?.LicenseShortName?.value) || 'see source'}))).catch(() => []);
  PH.set(p.k, pr); return pr;
}
function openPoi(k) {
  window.StillMetrics?.hit('spot-open');
  const p = getPoi(k); if (!p) return;
  if (sheetStack.at(-1)?.k === k) { sheetStack.pop(); syncLayers(); } // back on the spot a form was opened from (after saving): no second copy beneath it
  draft = null; selKey = k; setSel(p.lon, p.lat);
  const T = C.TYPES[p.t] || {label: p.t, color: '#888'}, g = p.g || {}, from = here(), d = hav(from, p), cc = countryAt(p.lat, p.lon);
  const isSleep = T.group === 'sleep', fav = S.favs.includes(k);
  const site = g.website ? (/^https?:\/\//.test(g.website) ? g.website : 'https://' + g.website) : '';
  openSheet(`<span class="tag" style="background:${T.color};color:#0b2228">${esc(T.label)}</span>${p.mine ? ' <span class="tag">Added by you</span>' : ''}
    <h2 style="margin:10px 0 4px">${nameHtml(p)}</h2>
    <p class="muted small" style="margin:0">${esc(cc || '')}${cc ? ' · ' : ''}${kmTxt(d)} ${me && from === me ? 'from you' : 'from map centre'}</p>
    <div class="row" style="margin-top:10px"><a class="btn" href="https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}" target="_blank" rel="noopener">${ICON.nav} Navigate</a>
    ${isSleep ? `<button class="btn alt" id="pCheck">${ICON.pin} Sleep here</button>` : ''}
    <button class="btn alt" id="pVerify">${ICON.check} Verify<span class="xpb" style="color:var(--gold)"> +${sparseAt(p) ? 120 : 60} XP</span></button>
    <button class="btn ghost" id="pFav" aria-pressed="${fav}">${fav ? 'Saved' : 'Save'}</button></div>
    ${isSleep ? stayBox(p) + (C.OFFICER?.[cc] ? '<p style="margin:8px 0 0"><button class="btn small ghost" id="pCop">Show an officer</button></p>' : '') : `<p style="margin:10px 0 0;font-weight:600"><span style="color:${freshOf(p)[1]}">${freshOf(p)[0]}</span></p>`}${seasonTxt(p) ? `<p style="margin:6px 0 0;font-weight:600;color:${seasonTxt(p)[1]}">${seasonTxt(p)[0]}</p>` : ''}${noFit(p) ? `<p style="margin:6px 0 0;font-weight:600;color:var(--bad)">${esc(noFit(p))}</p>` : ''}
    <div class="wph" id="wph"></div>
    <div class="facts">${facts(g, isSleep) || '<span class="muted">No details yet. Be the first to verify it.</span>'}</div>
    <div class="fresh" id="wx" style="display:none"></div><div class="fresh" id="sky" style="display:none"></div>
    ${scoreBox(p)}<div id="commBox">${communityBox(k)}</div>${reportSummary(k)}<div id="notesBox">${notesBox(p)}</div>
    <div class="card" style="margin-top:14px;padding:12px"><b>Been here today?</b><div class="row" style="margin-top:8px"><button class="btn small" data-quick="yes">${ICON.check} Still good</button><button class="btn small alt" data-quick="changed">Something changed</button><button class="btn small ghost" data-quick="no">${isSleep ? 'No overnight or closed' : 'Closed or broken'}</button></div></div>
    ${site || g.phone || g.opening_hours ? `<p class="small" style="margin:14px 0 0">${site ? `<a class="tap" href="${esc(site)}" target="_blank" rel="noopener">Website</a>` : ''}${g.phone ? ` · ${esc(g.phone)}` : ''}${g.opening_hours ? ` · Open ${esc(g.opening_hours)}` : ''}</p>` : ''}
    ${isSleep ? ruleBox(cc) : ''}
    <div id="ownBox"></div>
    <p class="small" style="margin:14px 0 0">Emergency: <b>112</b> anywhere in Europe. <button class="btn small ghost" id="pShare">Share this spot</button></p>
    ${isSleep && !p.mine ? '<p class="small muted" style="margin:10px 0 0">Do you run this place? <button class="link" id="pOwn">Add your details for free</button></p>' : ''}
    <p class="small muted" style="margin-top:14px">${p.mine ? 'Stored on this device.' : `Source: OpenStreetMap contributors via Overture Maps${g.check_date || g['survey:date'] ? `, last surveyed ${esc(g.check_date || g['survey:date'])}` : ', November 2026'}. Is something wrong? Verify it.`}</p>`);
  if ($('pGap')) $('pGap').onclick = () => { drill(k); openVerify(k); };
  $('pShare').onclick = async () => { const ov = overnightOf(p), txt = `${p.n || T.label}${ov === 'yes' ? ': overnight OK' : ov === 'day' ? ': day parking only' : ''} (${freshOf(p)[0].toLowerCase()} on Stillspot)\n${spotLink(p)}\nGoogle Maps: https://www.google.com/maps?q=${p.lat},${p.lon}`; try { if (navigator.share) await navigator.share({text: txt}); else { await navigator.clipboard.writeText(txt); toast('Location copied'); } } catch (e) { toast(esc(txt)); } };
  if ($('pCop')) $('pCop').onclick = () => { drill(k); officerSheet(cc, p); };
  if ($('pOwn')) $('pOwn').onclick = () => { drill(k); ownerForm(p); };
  window.StillSync?.owner(k).then(o => { if (o && selKey === k && $('ownBox')) $('ownBox').innerHTML = ownerBox(o); });
  if ($('pCheck')) $('pCheck').onclick = () => { newDraft(); draft.loc = {key: k, lat: p.lat, lon: p.lon, name: p.n || T.label, cc}; drill(k); openCheckin(); };
  $('pVerify').onclick = () => { drill(k); openVerify(k); };
  if (T.group === 'sleep' || T.group === 'view') commonsPhotos(p).then(ph => { const el = $('wph'); if (el && selKey === k && ph.length) el.innerHTML = ph.map(x => `<a href="${esc(x.page)}" target="_blank" rel="noopener"><img src="${esc(x.src)}" alt="Photo near this spot" loading="lazy"><small>${esc(x.by)} · ${esc(x.lic)}</small></a>`).join('') + '<p class="small muted">Photos taken near here, from Wikimedia Commons. They may not show the spot itself.</p>'; });
  sheet.querySelectorAll('[data-quick]').forEach(b => b.onclick = () => { const v = b.dataset.quick; if (v === 'changed') { drill(k); return openVerify(k); } quickReport(p, v); });
  weather(p.lat, p.lon).then(w => { const el = $('wx'); if (!w || !el || selKey !== k) return; el.style.display = 'flex'; el.innerHTML = w; });
  if (isSleep) sky(p.lat, p.lon).then(w => { const el = $('sky'); if (!w || !el || selKey !== k) return; el.style.display = 'flex'; el.innerHTML = w; });
  $('pFav').onclick = () => { S.favs = fav ? S.favs.filter(x => x !== k) : [...S.favs, k]; save(); openPoi(k); };
}
// ----- quality score and community freshness -----
function scoreBox(p) {
  if (C.TYPES[p.t]?.group !== 'sleep' || p.mine) return '';
  const q = p.q || 0, c = communityOk(p.k), col = q >= 85 ? 'var(--gold)' : q >= 50 ? 'var(--good)' : 'var(--mute)';
  const why = []; const g = p.g || {};
  if (['toilets', 'shower', 'drinking_water', 'power_supply', 'sanitary_dump_station'].filter(k => YES.has(g[k]) || /^\d/.test(g[k] || '')).length >= 3) why.push('good facilities');
  if (g._scenic) why.push(...g._scenic.replace(/^near a /, '').split(/, | and /).map(x => 'near a ' + x));
  if (g.website || g.phone) why.push('contact details');
  if (c) why.push(`${c} recent traveller OK${c > 1 ? 's' : ''}`);
  return `<div class="fresh"><b style="font:600 24px Fredoka,system-ui,sans-serif;color:${col};min-width:48px;text-align:center">${q}</b><div><b>Stillspot score: better than ${Math.max(0, q - 1)}% of spots</b>${isTop(p) ? ' · <b>Top spot</b>' : ''}<br><span class="muted">${why.length ? why.map(w => `<span>${esc(w)}</span>`).join(', ') : 'Little is known yet. Verify it to raise the score.'}</span></div></div>`;
}
function communityBox(k) {
  const rs = (COMM.reports.get(k) || []).filter(r => !flagged(r.id) && !isTip(r)).sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)); if (!rs.length) return '';
  const days = Math.max(0, Math.round((Date.now() - Date.parse(rs[0].created_at)) / 864e5)), ok = rs.filter(r => r.overnight === 'yes').length, no = rs.filter(r => r.overnight === 'no').length;
  const sigs = rs.filter(r => r.sig != null).slice(0, 5), SIG = ['no signal', 'weak signal', 'good signal'];
  const sig = sigs.length ? `<br>${[...new Map(sigs.map(r => [r.op || '', r])).values()].map(r => (r.op ? esc(r.op) + ': ' : '') + SIG[r.sig]).join(', ')}` : '';
  const med = f => { const xs = rs.map(r => r[f]).filter(x => x != null).sort((a, b) => a - b); return xs.length ? xs[xs.length >> 1] : null; }, tl = med('tilt'), db = med('db');
  const meas = tl != null || db != null ? `<br>Measured by phone: ${[tl != null && `${tl < 1 ? 'level' : tl.toFixed(1) + '° slope'}`, db != null && `${db} dB (${dbWord(db)})`].filter(Boolean).join(', ')}` : '';
  return `<div class="fresh"><i style="background:${no > ok ? 'var(--bad)' : 'var(--good)'}"></i><div><b>Checked by ${rs.length} traveller${rs.length > 1 ? 's' : ''}, last ${days ? days + ' day' + (days > 1 ? 's' : '') + ' ago' : 'today'}</b><br>${ok} said overnight OK${no ? `, ${no} said no` : ''}${sig}${meas}</div></div>`;
}
// Written traveller notes, newest first and dated, so an old note reads as old. Notes from checks and notes on their own.
function notesBox(p) {
  const mine = (S.tips || []).filter(x => x.k === p.k), dev = window.StillSync?.device;
  const ns = [...mine.map(x => ({note: x.note, by: 'You', t: x.t})), ...(COMM.reports.get(p.k) || []).filter(r => r.note && !flagged(r.id) && !(dev && r.device === dev && mine.some(x => x.note === r.note)))
    .map(r => ({note: r.note, by: r.author || 'Traveller', t: Date.parse(r.created_at) || 0, id: r.id}))].sort((a, b) => b.t - a.t);
  const li = n => `<p class="small" style="margin:10px 0 0"><span style="white-space:pre-wrap">${esc(n.note)}</span><br><small class="muted"><span>${agoD((Date.now() - n.t) / 864e5)}</span> · <span>${esc(n.by)}</span>${n.id ? ` · <button class="linkbtn" data-flag="${esc(n.id)}">Report</button>` : ''}</small></p>`;
  return `<div class="card" style="margin-top:14px;padding:12px"><b>${ns.length ? `Traveller notes (${ns.length})` : 'Traveller notes'}</b>${ns.length ? ns.slice(0, 3).map(li).join('') : '<p class="small muted" style="margin:6px 0 0">No notes yet. What should the next traveller know?</p>'}
    ${ns.length > 3 ? `<details><summary class="small" style="margin-top:10px">Show all notes</summary>${ns.slice(3, 50).map(li).join('')}</details>` : ''}<div class="row" style="margin-top:10px"><button class="btn small alt" id="pNote">Write a note</button></div></div>`;
}

// Owners add their own details for free. They show only after the owner's website links to the spot
// (checked weekly by tools/community.py), and never change the ranking.
const ownerBox = o => `<div class="card" style="margin-top:14px;padding:12px"><b>${ICON.check} From the owner</b>${o.note ? `<p style="margin:6px 0">${esc(o.note)}</p>` : ''}
  <p class="small muted" style="margin:0">${[o.price && `<span>Price</span>: ${esc(o.price)}`, o.season && `<span>Open</span>: ${esc(o.season)}`, o.late && '<span>Late arrivals welcome</span>'].filter(Boolean).join(' · ')}</p>
  <p class="small" style="margin:6px 0 0"><a class="tap" href="${esc(o.web)}" target="_blank" rel="noopener">Owner's website</a>${o.phone ? ` · <a class="tap" href="tel:${esc(o.phone.replace(/[^+\d]/g, ''))}">${esc(o.phone)}</a>` : ''}</p>
  <p class="small muted" style="margin:6px 0 0">Verified: the owner's website links to this page. Owners can't buy a better place in the list.</p></div>`;
// "Show an officer": the law in the officer's language, big and calm; the traveller's own language says what it promises.
function officerSheet(cc, p) {
  const o = C.OFFICER[cc], ov = p && overnightOf(p), stop = ov === 'no' || ov === 'day';
  window.StillMetrics?.hit('officer');
  openSheet(`<h2 style="margin:0 0 6px">Show this to an officer</h2>
    ${stop ? '<p style="font-weight:600;color:var(--bad)">This place is marked day only or no overnight. Please find another spot instead.</p>' : ''}
    <p class="small muted" style="margin:0 0 10px">If someone knocks at night, show this screen. It says politely, in the local language, that you are parked, not camping, quotes the law and promises to leave if a local rule forbids it here.</p>
    <div class="cop" lang="${o.lang}" translate="no">${o.lines.map((l, i) => `<p${i === 2 ? ' class="law"' : ''}>${esc(l)}</p>`).join('')}<p class="small"><a class="tap" href="${esc(o.src)}" target="_blank" rel="noopener">${esc(new URL(o.src).hostname)}</a></p></div>
    <p class="small" style="margin:12px 0 4px"><b>Make it true first:</b></p>
    <ul class="small" style="margin:0;padding-left:18px"><li>Nothing outside the van: no awning, chairs, table or levelling legs.</li><li>No water, waste or noise outside.</li><li>${esc(o.note)}</li></ul>
    <p class="small muted" style="margin-top:10px">Signs and local rules win. If one bans overnight here, drive on. Not legal advice; law checked December 2026.</p>`);
}
