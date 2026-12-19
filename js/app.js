// ================= basics =================
const C = window.StillContent, $ = id => document.getElementById(id), API = window.STILL_CONFIG?.api || '';
const WX_CREDIT = API ? 'MET Norway' : 'Open-Meteo'; // forecasts come through our Worker when there is one (js/wx.js), else Open-Meteo
const KEY = 'stillspot.v2';
const COS = Object.fromEntries(C.COSMETICS.map(c => [c.id, c]));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => ymd(new Date());
const addDays = (s, n) => { const [y, m, d] = s.split('-').map(Number); return ymd(new Date(y, m - 1, d + n)); };
const fmtDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString(undefined, {day:'numeric', month:'short', year:'numeric'}); };
const fmt = n => Math.round(n).toLocaleString();
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const R = 6371, rad = Math.PI / 180;
const hav = (a, b) => { const dLa = (b.lat - a.lat) * rad, dLo = (b.lon - a.lon) * rad; const x = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
const road = (a, b) => Math.round(hav(a, b) * 1.3);
const kmTxt = km => km < 1 ? Math.round(km * 1000) + ' m' : km < 10 ? km.toFixed(1) + ' km' : fmt(km) + ' km';
const tileOf = (la, lo) => Math.floor(la * 2) + ':' + Math.floor(lo * 2);
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const ICON = {
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M15 5l-7 7 7 7"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 21s-7-6.5-7-11a7 7 0 0 1 14 0c0 4.5-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>',
  nav: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 11l18-8-8 18-2-8z"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M5 12l5 5L20 7"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg>',
  lock: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
};

// ================= state =================
// Money in the traveller's own currency from the start: kronor in Scandinavia, pounds in the UK, francs in Switzerland, else euros. [symbol, daily budget, fuel per litre]
const LOCAL_CUR = (l => /^(sv|nb|nn|no|da)\b|-(se|no|dk)$/.test(l) ? ['kr', 400, 20] : /-gb$/.test(l) ? ['£', 35, 1.5] : /-ch$/.test(l) ? ['CHF', 45, 1.9] : ['€', 40, 1.7])((navigator.language || '').toLowerCase());
const fresh = () => ({v:3, profile:null, checkins:[], reports:{}, added:[], favs:[], unlocked:['p-sand','r-none','g-none','w-std','d-none'], equipped:{paint:'p-sand', roof:'r-none', gear:'g-none', wheels:'w-std', decal:'d-none'}, settings:{cur: LOCAL_CUR[0], budget: LOCAL_CUR[1], l100:10, fuel: LOCAL_CUR[2], sound:true, easy:false, vLen:0, vHt:0, lang:'auto'}, filters:{top:false, sleep:true, water:true, wc:false, fuel:false, view:false, extra:false}, pins:[], tips:[], sample:false});
let S = fresh(), draft = null;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} window.StillAccount?.saved(); };
function loadState(hot) {
  let st = null;
  try { const raw = localStorage.getItem(KEY); if (raw) st = JSON.parse(raw); } catch (e) {}
  if (!st && hot && hot.S) st = hot.S;
  return st ? loadStateFrom(st) : fresh();
}
// A saved, synced or restored journey on top of today's defaults.
function loadStateFrom(o) {
  const st = Object.assign(fresh(), o);
  for (const k of ['settings', 'equipped', 'filters']) st[k] = Object.assign(fresh()[k], st[k]);
  // v3: Top spots now means cross-checked (few so far); a filter left on from the old score rule would empty the map.
  if (!(st.v >= 3)) { st.filters.top = false; st.v = 3; }
  return st;
}

// ================= photos =================
const idb = (() => { let p; const open = () => p ||= (window.StillLegacy?.photos || Promise.resolve()).then(() => new Promise((res, rej) => { try { const r = indexedDB.open('stillspot', 1); r.onupgradeneeded = () => r.result.createObjectStore('photos'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); } }));
  const tx = async (mode, fn) => { const db = await open(); return new Promise((res, rej) => { const t = db.transaction('photos', mode); const r = fn(t.objectStore('photos')); t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error); }); };
  return {get: k => tx('readonly', s => s.get(k)).catch(() => null), put: (k, v) => tx('readwrite', s => s.put(v, k)).catch(() => null), del: k => tx('readwrite', s => s.delete(k)).catch(() => null)}; })();
const fillPhotos = root => root.querySelectorAll('img[data-photo]').forEach(async im => { const d = await idb.get(im.dataset.photo); if (d) im.src = d; else im.remove(); });

// ================= places data =================
const POI = new Map();            // key -> poi
const tiles = new Map();          // 'la_lo' -> 'loading' | array of keys
let tileIndex = {}, countryFeats = [], countriesReady = Promise.resolve(), bundle = null;
const keyOf = (t, lon, lat) => t + ':' + lon.toFixed(4) + ':' + lat.toFixed(4);
function addPoi(t, lon, lat, n, g, src, q) { const k = keyOf(t, lon, lat); if (!POI.has(k)) POI.set(k, {k, t, lon, lat, n, g: g || {}, src, q: q || 0}); return k; }
async function loadTile(la, lo) {
  const id = la + '_' + lo; if (tiles.has(id) || !tileIndex[id]) return false;
  tiles.set(id, 'loading');
  try { const r = await fetch('data/t/' + id + '.json'); if (!r.ok) throw 0; const arr = await r.json(); tiles.set(id, arr.map(([t, lon, lat, n, g, src, q]) => addPoi(t, lon, lat, n, g, src, q))); return true; }
  catch (e) {
    // preview builds ship every tile in one bundle instead of separate files
    try { bundle ||= fetch('data/all.json').then(r => r.ok ? r.json() : null).catch(() => null); const all = await bundle; if (all && all[id]) { tiles.set(id, all[id].map(([t, lon, lat, n, g, src, q]) => addPoi(t, lon, lat, n, g, src, q))); return true; } } catch (e2) {}
    tiles.delete(id); return false;
  }
}
async function loadAround(lat, lon, rTiles = 1) {
  const jobs = []; for (let a = -rTiles; a <= rTiles; a++) for (let b = -rTiles; b <= rTiles; b++) jobs.push(loadTile(Math.floor(lat) + a, Math.floor(lon) + b));
  const r = await Promise.all(jobs); if (r.some(Boolean)) refreshDetail();
}
const COMM = {reports: new Map(), spots: new Map(), pins: [], boxes: new Set()};
const flagged = id => (S.flags || []).includes(id);
function flag(id) { if (!id || flagged(id)) return; S.flags = [...(S.flags || []).slice(-200), id]; save(); window.StillSync?.addFlag({target: id}); toast('Reported<small>Hidden for you. Posts reported by several travellers are removed for everyone.</small>'); }
const userPois = () => S.added.map(a => ({k: a.k, t: a.t, lon: a.lon, lat: a.lat, n: a.n, g: a.g || {}, src: 'you', mine: true, q: 0})).concat([...COMM.spots.values()].filter(c => !S.added.some(a => a.k === c.k)));
// Can a van sleep here, and may the dog come? Every answer says where it came from, strongest first:
// you, travellers in the last year, the place's own website, OpenStreetMap, then what is usual for the type.
const recentRs = (p, days = 365) => (COMM.reports.get(p.k) || []).filter(r => Date.now() - Date.parse(r.created_at) < days * 864e5);
// Sources are lists of short pieces, each its own text node, so translations stay a handful of phrases.
const byWho = rs => [`${rs.length} traveller${rs.length > 1 ? 's' : ''},`, agoD((Date.now() - Math.max(...rs.map(r => Date.parse(r.created_at)))) / 864e5)];
const edTxt = g => g._ed ? ['OpenStreetMap, edited', agoD((Date.now() - Date.parse(g._ed)) / 864e5)] : ['OpenStreetMap'];
const youOn = r => ['You,', fmtDate(r.date)], newest = rs => rs.reduce((a, b) => Date.parse(b.created_at) > Date.parse(a.created_at) ? b : a);
// Hike-in pitches, shelters and tent fields: no vehicles unless the map says vans or caravans are welcome.
const tentOnly = g => (g.tents === 'only' || g.caravans === 'no' || g.backcountry === 'yes') && !YES.has(g.motorhome) && !YES.has(g.caravans);
function overnightInfo(p) {
  const mine = (S.reports[p.k] || []).at(-1), rs = recentRs(p);
  if (mine && mine.overnight !== 'unsure' && mine.overnight !== 'na') return [mine.overnight === 'yes' ? 'yes' : 'day', youOn(mine)];
  // Experienced travellers' reports weigh more (level 1 counts 1.1, level 20+ counts 3).
  const w = r => 1 + Math.min(+r.lvl || 1, 20) / 10, said = v => rs.filter(r => r.overnight === v), sum = v => said(v).reduce((a, r) => a + w(r), 0);
  const yes = sum('yes'), no = sum('no');
  if (no > yes) return ['day', byWho(said('no'))]; if (yes) return ['yes', byWho(said('yes'))];
  const g = p.g || {};
  if (g.overnight === 'no' || g.maxstay === '0') return ['day', edTxt(g)];
  if (['private', 'no', 'members'].includes(g.access)) return ['private', edTxt(g)];
  if (p.t === 'camp' && tentOnly(g)) return ['tent', edTxt(g)];
  if (g.overnight === 'yes') return ['yes', edTxt(g)];
  // Map data alone never says "allowed": a campsite or motorhome area is likely fine, but nobody has confirmed it.
  if (p.mine && (p.t === 'camp' || p.t === 'mh')) return ['yes', ['You added it']];
  if (g._reg) return ['likely', ['On the official register', `(${g._reg.w}),`, MON[+g._reg.t.slice(5, 7) - 1] + ' ' + g._reg.t.slice(0, 4)]]; // licensed, still not a pitch tonight
  if (g._dir) return ['unknown', ['Only in a business directory, not yet confirmed']]; // no map, register or word saying camping
  if (p.t === 'camp') return ['likely', ['Campsite on the map']];
  if (p.t === 'mh' && g.amenity !== 'parking') return ['likely', ['Motorhome area on the map']]; // a car park open to motorhomes is not a promise of a night
  // A plain car park inside a town or park that bans nights outside motorhome areas and campsites is day only.
  const tw = townAt(p); if (tw && tw[4] !== 'cap') return ['day', ['Local rule:', tw[0]]];
  return ['unknown', ['Not known yet']];
}
// Local overnight rules (data/towns.json, loaded at start): [town, lat, lon, radius km, kind, rule, official source, checked].
// kind "night": no nights on streets outside motorhome areas; "park": none outside campsites; "cap": allowed with limits.
let TOWNS = []; fetch('data/towns.json').then(r => r.json()).then(t => { TOWNS = t; }).catch(() => {});
const townAt = p => TOWNS.filter(t => hav(p, {lat: t[1], lon: t[2]}) <= t[3]).sort((a, b) => a[3] - b[3])[0];
const overnightOf = p => overnightInfo(p)[0];
// A place's name as HTML: its own name, else "Campsite near Albufeira" (tag _near, nearest town), else "Unnamed campsite".
const nameHtml = p => { const L = C.TYPES[p.t]?.label || 'Place'; return p.n ? esc(p.n) : p.g?._near ? `<span>${esc(L)} near</span> <span translate="no">${esc(p.g._near)}</span>` : esc('Unnamed ' + L.toLowerCase()); };
const NOGO = new Set(['day', 'tent', 'private']);
// Top spot = cross-checked: 3+ independent sources agree a van can sleep here, one a traveller who stayed in the last
// year, nobody said no in 90 days and stayers found it quiet. Sources: each traveller (device), you, the official
// register, the place's own website, a dated OpenStreetMap survey. Returns the agreeing sources.
function crossOf(p) {
  const g = p.g || {}, now = Date.now(), mine = (S.reports[p.k] || []).at(-1), rs = recentRs(p).filter(r => !flagged(r.id)), dev = window.StillSync?.device;
  if (mine?.overnight === 'no' || rs.some(r => r.overnight === 'no' && now - Date.parse(r.created_at) < 90 * 864e5)) return [];
  const yes = rs.filter(r => r.overnight === 'yes'), who = new Set(yes.map(r => r.device || r.author || r.id)), ok = d => now - Date.parse(d || '') < 730 * 864e5;
  const src = [...who].filter(d => !dev || d !== dev).map(() => 'traveller');
  if (mine?.overnight === 'yes' && now - mine.t < 365 * 864e5) src.push('you');
  if (ok(g._reg?.t)) src.push('register'); if (now - Date.parse(g._web?.t || '') < 365 * 864e5) src.push('website'); if (ok(g.check_date || g['survey:date'])) src.push('osm');
  const qs = [...yes, mine || {}].map(r => +r.quiet).filter(Boolean);
  return qs.length && qs.reduce((a, b) => a + b) / qs.length < 3 ? [] : src;
}
const isTop = p => { const s = crossOf(p); return s.length >= 3 && s.some(x => x === 'traveller' || x === 'you') && !NOGO.has(overnightOf(p)) && !closedNow(p); };
// Wake-up view 0-100 (GEM+ is great): travellers, else terrain
const GEM = 50, VIEWW = {wow: 90, nice: 60, none: 20};
const viewVotes = p => [p.g || {}, ...(S.reports[p.k] || []), ...recentRs(p, 1095).filter(r => !flagged(r.id))].map(r => r.view).filter(x => VIEWW[x]);
const viewS = p => { const v = viewVotes(p); return v.length ? v.reduce((a, x) => a + VIEWW[x], 0) / v.length : p.g?._view?.s || 0; };
// Freshness: when anyone last confirmed this place (you, the community, or an OSM survey date).
// A note on its own is not a check: it must not make a spot look freshly checked.
const isTip = r => r.overnight === 'unsure' && !r.dog && !r.price && !r.quiet && !r.has?.length && r.sig == null && r.tilt == null && r.db == null;
function lastCheck(p) {
  const ts = [(S.reports[p.k] || []).at(-1)?.t || 0, ...(COMM.reports.get(p.k) || []).filter(r => !isTip(r)).map(r => Date.parse(r.created_at) || 0)];
  const d = Date.parse((p.g || {}).check_date || (p.g || {})['survey:date'] || ''); if (d) ts.push(d);
  return Math.max(0, ...ts);
}
const agoD = d => d < 1 ? 'today' : d < 2 ? 'yesterday' : d < 60 ? Math.round(d) + ' days ago' : d < 730 ? Math.round(d / 30) + ' months ago' : Math.round(d / 365) + ' years ago';
function freshOf(p) {
  const t = lastCheck(p), d = (Date.now() - t) / 864e5;
  if (!t) {
    // No check yet: say honestly when the map entry was last edited in OpenStreetMap, which is weaker than a check.
    const e = Date.parse((p.g || {})._ed || ''), de = (Date.now() - e) / 864e5;
    return e ? ['Map info updated ' + agoD(de), de < 365 ? 'var(--gold)' : 'var(--mute)', de < 365 ? 4 : 0] : ['Not checked yet', 'var(--mute)', 0];
  }
  return d < 30 ? ['Checked ' + agoD(d), 'var(--good)', 30] : d < 365 ? ['Checked ' + agoD(d), 'var(--gold)', 12] : ['Last checked ' + agoD(d), 'var(--mute)', 0];
}
// Season: which months a place is open, from OSM seasonal and opening_hours. 12 booleans, or null when unknown.
const MS = 'janfebmaraprmayjunjulaugsepoctnovdec', SEAS = {spring: [2, 4], summer: [4, 8], autumn: [8, 10], fall: [8, 10], winter: [11, 2]};
const span = (a, b, o = Array(12).fill(false)) => { for (let i = a; ; i = (i + 1) % 12) { o[i] = true; if (i === b) return o; } };
function monthsIn(txt) {
  let o = null; const re = /([a-z]{3,9})\.?\s*\d{0,2}\s*(?:-|–|to)\s*([a-z]{3,9})/gi; let m;
  while ((m = re.exec(txt))) { const a = MS.indexOf(m[1].slice(0, 3).toLowerCase()) / 3, b = MS.indexOf(m[2].slice(0, 3).toLowerCase()) / 3; if (a % 1 || b % 1 || a < 0 || b < 0) continue; o = span(a, b, o || undefined); }
  return o;
}
function openMonths(p) {
  if (p._sea !== undefined) return p._sea; const g = p.g || {}, sv = (g.seasonal || '').toLowerCase(), oh = g.opening_hours || ''; let o = null;
  if (/^(no|all)$/.test(sv) || /^(24\/7|jan\s*-\s*dec)/i.test(oh.trim())) o = Array(12).fill(true);
  else if (oh) {
    let on = null, off = null;
    for (const seg of oh.split(';')) { const m = monthsIn(seg); if (m) /\b(off|closed)\b/i.test(seg) ? off = m.map((x, i) => x || off?.[i]) : on = m.map((x, i) => x || on?.[i]); }
    if (on || off) o = Array.from({length: 12}, (_, i) => (on ? !!on[i] : true) && !(off && off[i]));
  }
  if (!o && sv) { o = monthsIn(sv); for (const w of sv.split(/[^a-z]+/)) if (SEAS[w]) o = span(...SEAS[w], o || undefined); }
  return (p._sea = o);
}
// 1 open, 0 likely closed, -1 seasonal with unknown months and it's winter, null unknown. m is 0-11.
function openIn(p, m = new Date().getMonth()) {
  const o = openMonths(p); if (o) return o[m] ? 1 : 0;
  return /^yes/.test((p.g || {}).seasonal || '') && (m >= 10 || m <= 2) ? -1 : null;
}
const closedNow = (p, m) => openIn(p, m) === 0 && !communityOk(p.k);
const allYear = p => !!openMonths(p)?.every(Boolean);
function seasonTxt(p, m = new Date().getMonth()) {
  const o = openMonths(p), s = openIn(p, m);
  if (o && o.every(Boolean)) return ['Open all year', 'var(--good)'];
  if (s === -1) return ['Seasonal: may be closed in winter', 'var(--gold)'];
  if (!o || !o.some(Boolean)) return null;
  let a = o.findIndex((x, i) => x && !o[(i + 11) % 12]), b = a; while (o[(b + 1) % 12]) b = (b + 1) % 12;
  return s ? [`Open ${MON[a]} to ${MON[b]}`, 'var(--good)'] : [`Likely closed in ${MON[m]}. Usually open ${MON[a]} to ${MON[b]}`, 'var(--bad)'];
}
// Vehicle fit: a reason the van won't fit, or '' (unknown limits count as fitting).
const metres = v => { const m = /^\s*(\d+(?:[.,]\d+)?)\s*m?\s*$/.exec(v || ''); return m ? +m[1].replace(',', '.') : 0; };
function noFit(p) {
  const g = p.g || {}, s = S.settings, h = metres(g.maxheight), l = metres(g.maxlength);
  if (s.vHt && h && s.vHt > h) return `Too low for your van (max ${h} m)`;
  if (s.vLen && l && s.vLen > l) return `Too long for your van (max ${l} m)`;
  if (s.vLen >= 6 && g.motorhome === 'no') return 'No motorhomes allowed';
  return '';
}
// Double XP where the map is thin: fewer than 3 traveller checks within 25 km in the last 90 days.
function sparseAt(p) {
  let n = 0; for (const rs of COMM.reports.values()) for (const r of rs) if (Date.now() - Date.parse(r.created_at) < 90 * 864e5 && hav(p, r) < 25 && ++n >= 3) return false;
  return true;
}
function communityOk(k) { const rs = COMM.reports.get(k) || []; return rs.filter(r => r.overnight === 'yes' && Date.now() - Date.parse(r.created_at) < 90 * 864e5).length; }
async function loadCommunity() {
  if (!window.StillSync?.on || !mapReady || map.getZoom() < 6.5) return;
  const b = map.getBounds(), id = [Math.floor(b.getSouth()), Math.floor(b.getWest()), Math.ceil(b.getNorth()), Math.ceil(b.getEast())].join(',');
  if (COMM.boxes.has(id)) return; COMM.boxes.add(id); setTimeout(() => COMM.boxes.delete(id), 5 * 60e3);
  const bx = {s: b.getSouth() - .2, n: b.getNorth() + .2, w: b.getWest() - .3, e: b.getEast() + .3};
  const [rs, sp, pins] = await Promise.all([StillSync.reportsIn(bx), StillSync.spotsIn(bx), StillSync.pinsIn(bx)]);
  for (const r of rs) { const a = COMM.reports.get(r.spot_key) || []; if (!a.some(x => x.created_at === r.created_at && x.author === r.author)) a.push(r); COMM.reports.set(r.spot_key, a); }
  for (const x of sp) COMM.spots.set(x.key, {k: x.key, t: x.type, lat: x.lat, lon: x.lon, n: x.name || '', g: x.tags || {}, src: 'community', author: x.author, q: 0});
  const seen = new Set(COMM.pins.map(p => p.id)); for (const p of pins) if (!seen.has(p.id)) COMM.pins.push(p);
  refreshDetail(); refreshPins();
  if (selKey && $('commBox')) $('commBox').innerHTML = communityBox(selKey);
  if (selKey && $('notesBox') && getPoi(selKey)) $('notesBox').innerHTML = notesBox(getPoi(selKey));
}
const getPoi = k => POI.get(k) || userPois().find(p => p.k === k);
function countryAt(lat, lon) {
  for (const [dy, dx] of [[0,0],[.05,0],[-.05,0],[0,.05],[0,-.05],[.15,.15],[-.15,-.15],[.15,-.15],[-.15,.15],[.3,0],[-.3,0],[0,.3],[0,-.3]]) {
    const pt = [lon + dx, lat + dy];
    for (const f of countryFeats) if (inFeature(f, pt)) return f.properties.name;
  }
  return '';
}
function inRing(r, [x, y]) { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
// Country outlines (Europe and its neighbours, tools/countries.py) arrive as TopoJSON (quantised, delta-coded arcs shared by neighbours); this is all of topojson.feature the app needs.
function topoFeats(t) {
  const [kx, ky] = t.transform.scale, [dx, dy] = t.transform.translate;
  const arcs = t.arcs.map(a => { let x = 0, y = 0; return a.map(([u, v]) => [(x += u) * kx + dx, (y += v) * ky + dy]); });
  const ring = ids => { const r = []; for (const i of ids) { r.pop(); for (const p of i < 0 ? arcs[~i].slice().reverse() : arcs[i]) r.push(p); } while (r.length < 4) r.push(r[0]); return r; };
  const poly = p => p.map(ring);
  return t.objects.countries.geometries.map(g => ({type: 'Feature', properties: g.properties || {}, geometry: g.type === 'Polygon' ? {type: g.type, coordinates: poly(g.arcs)} : g.type === 'MultiPolygon' ? {type: g.type, coordinates: g.arcs.map(poly)} : null}));
}
function inFeature(f, pt) { const g = f.geometry; if (!g) return false; const b = f.bbox; if (b && (pt[0] < b[0] || pt[0] > b[2] || pt[1] < b[1] || pt[1] > b[3])) return false; const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []; return polys.some(p => inRing(p[0], pt) && !p.slice(1).some(h => inRing(h, pt))); }
const fbbox = f => { let a = 180, b = 90, c = -180, d = -90; const walk = x => { if (typeof x[0] === 'number') { a = Math.min(a, x[0]); c = Math.max(c, x[0]); b = Math.min(b, x[1]); d = Math.max(d, x[1]); } else x.forEach(walk); }; walk(f.geometry.coordinates); return [a, b, c, d]; };

// ================= game rules =================
const xpFor = l => Math.round(150 * (l - 1) ** 1.75);
const levelOf = xp => { let l = 1; while (xpFor(l + 1) <= xp) l++; return l; };
const titleOf = l => { let t = C.levels[0][1]; for (const [n, s] of C.levels) if (l >= n) t = s; return t; };
function seasonOf(dateStr) {
  const [y, m] = dateStr.split('-').map(Number);
  const q = m === 12 || m <= 2 ? 0 : m <= 5 ? 1 : m <= 8 ? 2 : 3;
  const names = ['Frostline', 'Bloom Run', 'Midnight Sun', 'Harvest Roads'];
  const sy = m === 12 ? y : y - (q === 0 ? 1 : 0);
  return {name: names[q], start: [sy + '-12-01', y + '-03-01', y + '-06-01', y + '-09-01'][q], end: [(sy + 1) + '-02-29', y + '-05-31', y + '-08-31', y + '-11-30'][q]};
}
const TIER_XP = 300;
const weekStart = d => { const [y, m, dd] = d.split('-').map(Number); const x = new Date(y, m - 1, dd); const wd = (x.getDay() + 6) % 7; return ymd(new Date(y, m - 1, dd - wd)); };
const MISSIONS = [
  {id:'verify3', t:'Verify 3 spots', n:3, f: w => w.verifies},
  {id:'add1', t:'Add a spot that is missing from the map', n:1, f: w => w.adds},
  {id:'nights3', t:'Spend 3 nights on the road', n:3, f: w => w.nights},
];
const BADGES = [
  ['first','First Night Out','Make your first check-in', s => s.count >= 1],
  ['verify1','First Report','Verify a spot for other travellers', s => s.verifies >= 1],
  ['founder','Founding Roamer','One of the first 1,000 travellers to check a spot', () => !!S.founder],
  ['convoy','Convoy','Bring a friend who checks a spot, or join through a friend', s => (COMM.convoy || 0) > 0 || (!!S.ref && s.verifies + s.adds > 0)],
  ['verify10','Spot Scout','Verify 10 spots', s => s.verifies >= 10],
  ['verify50','Trusted Local','Verify 50 spots', s => s.verifies >= 50],
  ['add1','Pathfinder','Add a missing spot', s => s.adds >= 1],
  ['add10','Mapmaker','Add 10 missing spots', s => s.adds >= 10],
  ['border3','Three Kingdoms','Sleep in Sweden, Norway and Finland', s => ['Sweden','Norway','Finland'].every(c => s.countries.has(c))],
  ['km1k','Thousand Km Club','Drive 1,000 km', s => s.km >= 1000],
  ['km5k','Long Hauler','Drive 5,000 km', s => s.km >= 5000],
  ['n30','Month on Wheels','Spend 30 nights on the road', s => s.nights >= 30],
  ['n100','Full-Timer','Spend 100 nights on the road', s => s.nights >= 100],
  ['wild10','Wild Sleeper','Sleep at free or wild spots 10 nights', s => s.wild >= 10],
  ['tiles25','Cartographer','Discover 25 map tiles', s => s.tiles.size >= 25],
  ['tiles100','Fog Slayer','Discover 100 map tiles', s => s.tiles.size >= 100],
  ['streak7','Week on the Road','Travel 7 days in a row', s => s.bestStreak >= 7],
  ['arctic','Arctic Circle','Sleep north of 66.5°', s => s.maxLat >= 66.56],
  ['nordkapp','Top of Europe','Sleep north of 71°', s => s.maxLat >= 71],
  ['ntr5','Tourist Route Rider','Reach 5 Norwegian tourist routes', s => s.ntr >= 5],
  ['quest1','Quest Starter','Complete a quest', s => s.questsDone >= 1],
  ['quest4','Questmaster','Complete 4 quests', s => s.questsDone >= 4],
  ['story10','Storyteller','Write 10 journal notes', s => s.notes >= 10],
  ['photo5','Shutterbug','Add 5 photos', s => s.photos >= 5],
  ['thrifty','Thrifty Nomad','Average under budget over 7+ days', s => s.budgetDays >= 7 && s.spend / s.budgetDays <= S.settings.budget],
  ['mission5','Mission Runner','Finish 5 weekly missions', s => s.missionsDone >= 5],
].map(([id, name, desc, test], i) => ({id, name, desc, test, hue: (i * 47) % 360}));

function derive() {
  const cs = [...S.checkins].sort((a, b) => a.date.localeCompare(b.date) || (a.t || 0) - (b.t || 0));
  const st = {count: cs.length, countries: new Set(), tiles: new Set(), km: 0, nights: 0, wild: 0, spend: 0, budgetDays: 0, notes: 0, photos: 0, maxLat: -90, per: [], byId: {}, ordered: cs, verifies: 0, adds: S.added.length, contrib: []};
  let xp = 0, coins = 0, prev = null;
  const week = {}; const W = d => week[weekStart(d)] ||= {verifies: 0, adds: 0, nights: 0};
  for (const c of cs) {
    if (!c.cc && countryFeats.length) c.cc = countryAt(c.lat, c.lon);
    const parts = [], add = (n, l) => { if (n > 0) parts.push([l, n]); };
    add(40, 'Check-in');
    const newCountry = c.cc && !st.countries.has(c.cc);
    if (newCountry) { add(250, 'New country'); st.countries.add(c.cc); }
    let nt = 0; const addT = (la, lo) => { const k = tileOf(la, lo); if (!st.tiles.has(k)) { st.tiles.add(k); nt++; } };
    if (prev) { const d = hav(prev, c); if (d < 1500) { const n = Math.ceil(d / 20); for (let i = 1; i < n; i++) addT(prev.lat + (c.lat - prev.lat) * i / n, prev.lon + (c.lon - prev.lon) * i / n); } }
    addT(c.lat, c.lon); add(nt * 15, nt + ' new tile' + (nt > 1 ? 's' : ''));
    const km = +c.km || 0; st.km += km; add(Math.min(60, Math.round(km / 10)), 'Distance');
    const n = +c.nights || 0; st.nights += n; add(n * 15, 'Nights'); W(c.date).nights += n;
    if (c.stay === 'wild') { st.wild += n; add(n * 25, 'Free night'); }
    if (c.spend !== '' && c.spend != null) { st.spend += +c.spend || 0; st.budgetDays += Math.max(1, n); }
    if ((c.note || '').trim().length >= 20) { st.notes++; add(10, 'Story'); }
    if (c.photo) { st.photos++; add(15, 'Photo'); }
    st.maxLat = Math.max(st.maxLat, c.lat);
    const gained = parts.reduce((s, p) => s + p[1], 0);
    xp += gained; coins += Math.round(gained / 3);
    const e = {c, parts, gained, newTiles: nt}; st.per.push(e); st.byId[c.id] = e; prev = c;
  }
  // contributions
  for (const k in S.reports) { let lastT = -1e15; for (const r of S.reports[k]) { const fresh30 = r.t - lastT > 30 * 864e5; const g = fresh30 ? (r.sparse ? 120 : 60) + (r.gap ? 30 : 0) : 5; xp += g; coins += Math.round(g / 2); if (fresh30) { st.verifies++; W(r.date).verifies++; } st.contrib.push({t: r.t, k, g, kind: 'verify'}); lastT = r.t; } }
  const tipAt = {}; for (const x of S.tips || []) { if (x.t - (tipAt[x.k] ?? -1e15) <= 30 * 864e5) continue; tipAt[x.k] = x.t; xp += 10; coins += 5; st.contrib.push({t: x.t, k: x.k, g: 10, kind: 'note'}); }
  for (const a of S.added) { xp += 120; coins += 60; W(a.date || today()).adds++; st.contrib.push({t: a.tm, k: a.k, g: 120, kind: 'add'}); }
  // weekly missions
  st.week = week; st.missionsDone = 0; st.thisWeek = week[weekStart(today())] || {verifies: 0, adds: 0, nights: 0};
  for (const w in week) for (const m of MISSIONS) if (m.f(week[w]) >= m.n) { st.missionsDone++; xp += 150; coins += 80; }
  // streaks
  const days = new Set(); for (const c of cs) { const n = Math.max(1, +c.nights || 0); for (let i = 0; i < n; i++) days.add(addDays(c.date, i)); }
  let best = 0, run = 0, last = null; for (const d of [...days].sort()) { run = last && addDays(last, 1) === d ? run + 1 : 1; best = Math.max(best, run); last = d; }
  let cur = 0, d0 = days.has(today()) ? today() : addDays(today(), -1); while (days.has(d0)) { cur++; d0 = addDays(d0, -1); }
  st.streak = cur; st.bestStreak = best;
  // quests: a landmark counts when you checked in within 15 km of it
  st.lmSeen = new Set(); for (const id in C.LM) { const L = C.LM[id]; if (cs.some(c => hav(c, L) <= 15)) st.lmSeen.add(id); }
  st.ntr = C.QUESTS.filter(q => q.id.startsWith('ntr')).flatMap(q => q.ids).filter(id => st.lmSeen.has(id)).length;
  st.quests = C.QUESTS.map(q => { const got = q.ids.filter(id => st.lmSeen.has(id)); return {q, got, done: got.length >= q.need}; });
  st.questsDone = st.quests.filter(x => x.done).length;
  for (const x of st.quests) if (x.done) { xp += x.q.xp; coins += x.q.coins; }
  // season
  const se = seasonOf(today()); st.season = se;
  st.seasonXp = st.per.filter(e => e.c.date >= se.start && e.c.date <= se.end).reduce((s, e) => s + e.gained, 0) + st.contrib.filter(x => { const d = ymd(new Date(x.t)); return d >= se.start && d <= se.end; }).reduce((s, x) => s + x.g, 0);
  st.tier = Math.min(C.SEASON_TIERS.length, Math.floor(st.seasonXp / TIER_XP));
  for (let i = 0; i < st.tier; i++) if (typeof C.SEASON_TIERS[i] === 'number') coins += C.SEASON_TIERS[i];
  // badges
  coins += 100 * (COMM.convoy || 0) + (S.ref && st.verifies + st.adds > 0 ? 100 : 0);
  st.badges = BADGES.filter(b => b.test(st)).map(b => b.id);
  xp += st.badges.length * 100; coins += st.badges.length * 50;
  const spent = S.unlocked.reduce((s, id) => s + (COS[id]?.price || 0), 0);
  st.xp = xp; st.coins = coins - spent; st.level = levelOf(xp); st.title = titleOf(st.level);
  st.last = cs.at(-1) || null;
  return st;
}
let ST = null;
const refresh = () => (ST = derive());

// ================= feedback =================
let actx = null;
function beep(notes) { if (!S.settings.sound) return; try { actx ||= new (window.AudioContext || window.webkitAudioContext)(); notes.forEach((f, i) => { const o = actx.createOscillator(), g = actx.createGain(), t0 = actx.currentTime + i * .09; o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(.0001, t0); g.gain.exponentialRampToValueAtTime(.16, t0 + .02); g.gain.exponentialRampToValueAtTime(.0001, t0 + .3); o.connect(g).connect(actx.destination); o.start(t0); o.stop(t0 + .32); }); } catch (e) {} }
function toast(html, cls = '') { const t = document.createElement('div'); t.className = 'toast ' + cls; t.innerHTML = html; $('toasts').appendChild(t); setTimeout(() => t.remove(), 4200); }

// ================= map =================
const ONLINE_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
let map = null, mapReady = false, hasGlyphs = false, fogOn = false, pickMode = null, me = null, selKey = null;
const fogCv = $('fog'), fctx = fogCv.getContext('2d');
async function pickStyle() {
  try { const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), 4000); const r = await fetch(ONLINE_STYLE, {signal: ac.signal}); clearTimeout(tm); if (r.ok) { const s = await r.json(); if (s && s.layers) return s; } } catch (e) {}
  await countriesReady.catch(() => {}); // the offline map is drawn from the country outlines
  const span = r => { let a = 999, b = -999; for (const [x] of r) { a = Math.min(a, x); b = Math.max(b, x); } return b - a; };
  const clean = countryFeats.map(f => { const g = f.geometry; if (g.type !== 'MultiPolygon') return f; return {...f, geometry: {type: 'MultiPolygon', coordinates: g.coordinates.filter(p => span(p[0]) < 180 && !p[0].some(([x]) => x < -168 && f.properties.name === 'Russia'))}}; });
  return {version: 8, sources: {land: {type: 'geojson', data: {type: 'FeatureCollection', features: clean}}},
    layers: [{id: 'bg', type: 'background', paint: {'background-color': '#0f3b45'}}, {id: 'land', type: 'fill', source: 'land', paint: {'fill-color': '#e6d6b3'}}, {id: 'borders', type: 'line', source: 'land', paint: {'line-color': '#a08e68', 'line-width': .8}}]};
}
const typeColor = ['match', ['get', 't'], ...Object.entries(C.TYPES).flatMap(([k, v]) => [k, v.color]), '#888'];
async function initMap() {
  // MapLibre (1 MB) is asked for only now, so on a slow first visit it never crowds out the welcome or the phrase table
  if (!window.maplibregl) await new Promise(r => document.head.append(Object.assign(document.createElement('script'), {src: 'vendor/maplibre-gl.js', onload: r})));
  const style = await pickStyle();
  hasGlyphs = !!style.glyphs;
  // Before we know where you are, open where van travellers are this season: the Iberian sun coast in winter, the Nordics in summer.
  const winterView = [10, 11, 0, 1, 2].includes(new Date().getMonth());
  map = new maplibregl.Map({container: 'map', style, center: winterView ? [-3.5, 38.6] : [15, 62.5], zoom: winterView ? 5 : 3.6, maxZoom: 18, attributionControl: false, dragRotate: false, pitchWithRotate: false});
  map.touchZoomRotate.disableRotation(); map.on('dragstart', () => { panned = true; });
  map.addControl(new maplibregl.AttributionControl({compact: true, customAttribution: '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a> · Overture Maps · Weather ' + (WX_CREDIT === 'MET Norway' ? '<a href="https://api.met.no/" target="_blank" rel="noopener">MET Norway</a>' : '<a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>') + ' · <a href="legal.html">Privacy, terms, credits</a>'}), 'bottom-left'); // the right edge holds the thumb buttons
  // MapLibre opens the credits box on first load; on a phone it hides the map, so start it folded.
  const foldCredits = () => document.querySelector('.maplibregl-compact-show')?.classList.remove('maplibregl-compact-show');
  foldCredits(); map.once('idle', foldCredits); map.once('error', foldCredits);
  map.on('load', () => {
    mapReady = true;
    map.addSource('overview', {type: 'geojson', data: {type: 'FeatureCollection', features: []}, cluster: true, clusterRadius: 42, clusterMaxZoom: 8});
    map.addSource('detail', {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
    map.addSource('route', {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
    map.addSource('lm', {type: 'geojson', data: {type: 'FeatureCollection', features: Object.values(C.LM).map(L => ({type: 'Feature', properties: {id: L.id, name: L.name}, geometry: {type: 'Point', coordinates: [L.lon, L.lat]}}))}});
    map.addSource('me', {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
    map.addSource('sun', {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
    map.addSource('pins', {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
    map.addSource('plan', {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
    map.addSource('sel', {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
    map.addLayer({id: 'sun', type: 'circle', source: 'sun', paint: {'circle-color': ['interpolate', ['linear'], ['get', 'h'], 0, '#5b6770', 3, '#a7a27a', 6, '#f2c14e', 9, '#ffb000'], 'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 3, 14, 6, 60, 8, 200], 'circle-opacity': .45, 'circle-blur': .6}});
    map.addLayer({id: 'plan-line', type: 'line', source: 'plan', paint: {'line-color': '#3aa0ff', 'line-width': 5, 'line-opacity': .8}, layout: {'line-cap': 'round', 'line-join': 'round'}});
    map.addLayer({id: 'route-line', type: 'line', source: 'route', filter: ['==', ['geometry-type'], 'LineString'], paint: {'line-color': '#ff5d3a', 'line-width': 3, 'line-opacity': .85}, layout: {'line-cap': 'round', 'line-join': 'round'}});
    map.addLayer({id: 'clusters', type: 'circle', source: 'overview', maxzoom: 8.5, filter: ['has', 'point_count'], paint: {'circle-color': '#ff5d3a', 'circle-opacity': .88, 'circle-stroke-color': '#fff', 'circle-stroke-width': 2, 'circle-radius': ['step', ['get', 'point_count'], 13, 20, 17, 100, 22, 500, 28]}});
    if (hasGlyphs) map.addLayer({id: 'cluster-count', type: 'symbol', source: 'overview', maxzoom: 8.5, filter: ['has', 'point_count'], layout: {'text-field': ['get', 'point_count_abbreviated'], 'text-size': 12, 'text-font': ['Noto Sans Bold']}, paint: {'text-color': '#fff'}});
    map.addLayer({id: 'ov-pts', type: 'circle', source: 'overview', maxzoom: 8.5, filter: ['!', ['has', 'point_count']], paint: {'circle-color': typeColor, 'circle-radius': 5, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5}});
    map.addLayer({id: 'pois', type: 'circle', source: 'detail', minzoom: 7, paint: {'circle-color': typeColor, 'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, ['match', ['get', 'grp'], 'sleep', 5, 3.5], 13, ['match', ['get', 'grp'], 'sleep', 9, 7]], 'circle-stroke-color': ['case', ['get', 'top'], '#ffd166', ['get', 'ver'], '#7fd17a', ['get', 'gem'], '#ff8a5b', '#ffffff'], 'circle-stroke-width': ['case', ['get', 'top'], 3.2, ['get', 'ver'], 3, ['get', 'gem'], 2.6, 1.6], 'circle-opacity': ['case', ['get', 'off'], .35, 1], 'circle-stroke-opacity': ['case', ['get', 'off'], .35, 1]}});
    map.addLayer({id: 'pins', type: 'circle', source: 'pins', paint: {'circle-color': ['match', ['get', 'kind'], 'help', '#ff4d4d', 'offer', '#7fd17a', 'warning', '#ffb020', '#3aa0ff'], 'circle-radius': 10, 'circle-stroke-color': '#fff', 'circle-stroke-width': 3}});
    if (hasGlyphs) map.addLayer({id: 'poi-labels', type: 'symbol', source: 'detail', minzoom: 11.5, filter: ['all', ['==', ['get', 'grp'], 'sleep'], ['!=', ['get', 'n'], '']], layout: {'text-field': ['get', 'n'], 'text-size': 12, 'text-offset': [0, 1.3], 'text-anchor': 'top', 'text-font': ['Noto Sans Regular'], 'text-optional': true}, paint: {'text-color': '#1d2a2e', 'text-halo-color': '#fff', 'text-halo-width': 1.4}});
    map.addLayer({id: 'lm', type: 'circle', source: 'lm', paint: {'circle-color': ['case', ['in', ['get', 'id'], ['literal', []]], '#ffd166', '#0a2126'], 'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 5, 10, 9], 'circle-stroke-color': '#ffd166', 'circle-stroke-width': 2.5}});
    map.addLayer({id: 'checkins', type: 'circle', source: 'route', filter: ['==', ['geometry-type'], 'Point'], paint: {'circle-color': '#fff', 'circle-radius': 5, 'circle-stroke-color': '#ff5d3a', 'circle-stroke-width': 3}});
    map.addLayer({id: 'sel', type: 'circle', source: 'sel', paint: {'circle-color': 'rgba(0,0,0,0)', 'circle-radius': 16, 'circle-stroke-color': '#ffd166', 'circle-stroke-width': 4}});
    map.addLayer({id: 'me', type: 'circle', source: 'me', paint: {'circle-color': '#3aa0ff', 'circle-radius': 8, 'circle-stroke-color': '#fff', 'circle-stroke-width': 3}});
    for (const l of ['pois', 'ov-pts', 'clusters', 'lm', 'checkins', 'pins']) { map.on('mouseenter', l, () => map.getCanvas().style.cursor = 'pointer'); map.on('mouseleave', l, () => map.getCanvas().style.cursor = ''); }
    map.on('click', onMapClick);
    map.on('moveend', onMoveEnd);
    map.on('render', () => drawFog()); // late-bound: js/play.js replaces drawFog
    refreshOverview(); refreshDetail(); refreshRoute(); refreshPins();
    if (ST.last) map.jumpTo({center: [ST.last.lon, ST.last.lat], zoom: 8});
    if (flyPend) { map.jumpTo({center: flyPend.slice(0, 2), zoom: flyPend[2] ?? 11}); flyPend = null; refreshDetail(); } // places loaded before the map
    onMoveEnd();
  });
}
function onMapClick(e) {
  if (pickMode) { const {lng, lat} = e.lngLat; const fn = pickMode; endPick(); fn(lat, lng); return; }
  const f = map.queryRenderedFeatures([[e.point.x - 10, e.point.y - 10], [e.point.x + 10, e.point.y + 10]], {layers: ['pins', 'pois', 'lm', 'clusters', 'ov-pts', 'checkins'].filter(l => map.getLayer(l))});
  if (!f.length) { if ($('sheet').classList.contains('on') && !draft) closeSheet(); return; }
  const top = f.find(x => x.layer.id === 'pins') || f.find(x => x.layer.id === 'pois') || f.find(x => x.layer.id === 'lm') || f[0];
  const p = top.properties;
  if (top.layer.id === 'clusters') { map.easeTo({center: top.geometry.coordinates, zoom: Math.min(map.getZoom() + 2.2, 9.5)}); return; }
  if (top.layer.id === 'ov-pts') { map.easeTo({center: top.geometry.coordinates, zoom: 12}); return; }
  if (top.layer.id === 'lm') return openLandmark(p.id);
  if (top.layer.id === 'pins') return openPin(p.id);
  if (top.layer.id === 'checkins') { setView('journal'); return; }
  if (sheet.classList.contains('on') && sheet.querySelector('.list [data-k]')) drill();
  openPoi(p.k);
}
function onMoveEnd() {
  if (!mapReady) return;
  loadCommunity();
  const z = map.getZoom();
  if (z >= 7.5) { const b = map.getBounds(); const la0 = Math.floor(b.getSouth()), la1 = Math.floor(b.getNorth()), lo0 = Math.floor(b.getWest()), lo1 = Math.floor(b.getEast()); if ((la1 - la0 + 1) * (lo1 - lo0 + 1) <= 16) { const jobs = []; for (let a = la0; a <= la1; a++) for (let o = lo0; o <= lo1; o++) jobs.push(loadTile(a, o)); Promise.all(jobs).then(r => { if (r.some(Boolean)) refreshDetail(); }); } }
}
let overviewData = [];
// data/ov.json (tools/overview.py) to [type, lon, lat, 0, view]
const unpackOv = ({t, a, o, g}) => { let la = 0, lo = 0; g = new Set(g); return a.map((d, i) => [t[i] == 'm' ? 'mh' : 'camp', (lo += o[i]) / 1e3, (la += d) / 1e3, 0, +g.has(i)]); };
// Top spots need live traveller checks, which the zoomed-out overview lacks: they appear once zoomed in.
function refreshOverview() {
  if (!mapReady) return;
  const on = S.filters.sleep;
  map.getSource('overview').setData({type: 'FeatureCollection', features: on ? overviewData.filter(x => !S.filters.top && (!S.filters.gem || x[4])).map(([t, lon, lat]) => ({type: 'Feature', properties: {t}, geometry: {type: 'Point', coordinates: [lon, lat]}})) : []});
}
function refreshDetail() {
  if (!mapReady) return;
  const on = g => S.filters[g];
  const feats = [];
  const push = p => { const grp = C.TYPES[p.t]?.group || 'extra'; if (!on(grp) && !p.mine) return; const top = grp === 'sleep' && isTop(p); if (S.filters.top && grp === 'sleep' && !top && !p.mine) return; const gem = grp === 'sleep' && viewS(p) >= GEM; if (S.filters.gem && grp === 'sleep' && !gem && !p.mine) return; feats.push({type: 'Feature', properties: {k: p.k, t: p.t, grp, n: p.n || '', ver: !!S.reports[p.k] || COMM.reports.has(p.k), top, gem, off: closedNow(p) || grp === 'sleep' && NOGO.has(overnightOf(p))}, geometry: {type: 'Point', coordinates: [p.lon, p.lat]}}); };
  for (const p of POI.values()) push(p);
  userPois().forEach(push);
  map.getSource('detail').setData({type: 'FeatureCollection', features: feats});
  // hide overview where details exist at higher zoom
}
function refreshRoute() {
  if (!mapReady) return;
  const cs = ST.ordered, feats = cs.map(c => ({type: 'Feature', properties: {id: c.id}, geometry: {type: 'Point', coordinates: [c.lon, c.lat]}}));
  if (cs.length > 1) feats.push({type: 'Feature', properties: {}, geometry: {type: 'LineString', coordinates: cs.map(c => [c.lon, c.lat])}});
  map.getSource('route').setData({type: 'FeatureCollection', features: feats});
  map.setPaintProperty('lm', 'circle-color', ['case', ['in', ['get', 'id'], ['literal', [...ST.lmSeen]]], '#ffd166', '#0a2126']);
}
function setSel(lon, lat) { if (mapReady) map.getSource('sel').setData({type: 'FeatureCollection', features: lon == null ? [] : [{type: 'Feature', properties: {}, geometry: {type: 'Point', coordinates: [lon, lat]}}]}); }
// The morning after a check-in at a known spot, ask how it was: one tap helps the next van.
const morningDue = () => { const c = S.checkins.filter(x => x.key && Date.now() - x.t > 6 * 36e5 && Date.now() - x.t < 40 * 36e5).at(-1); return c && !(S.reports[c.key] || []).some(r => r.t > c.t) && !(S.nudged || []).includes(c.id) ? c : null; };
async function morningAfter() {
  const c = morningDue(); if (!c) return;
  await loadAround(c.lat, c.lon, 0); if (!getPoi(c.key)) return;
  S.nudged = [...(S.nudged || []).slice(-20), c.id]; save();
  map.once('moveend', () => morningAsk(c.key)); flyTo(c.lon, c.lat, 13); return true;
}
// Links that open the app somewhere (?s= spot, ?at=, ?trip=, ?go=, ?ref=, ?src=, ?partner=) are handled by js/link.js, fetched only when the address has one.
function openLink() { return location.search.length > 1 ? need('link').then(ok => ok && openLink()) : Promise.resolve(); }
// Founding Roamer (first 1,000 devices to post) and Convoy (friends who joined through your invite link).
async function communityStats(afterPost) {
  if (!window.StillSync?.on) return;
  const mine = Object.fromEntries(Object.entries(S.reports).map(([k, rs]) => [k, rs[0]?.t || 0]));
  const st = await StillSync.stats(mine); COMM.convoy = st.convoy; COMM.helped = st.helped; if (st.sun != null) COMM.sun = st.sun;
  if (st.helped > (S.helped || 0)) { if (S.helped != null) toast(`${st.helped} traveller${st.helped > 1 ? 's' : ''} followed your checks<small>They checked spots after you did. That is how the map stays honest.</small>`); S.helped = st.helped; save(); }
  if (afterPost && !S.founder && st.devices <= 1000) { S.founder = today(); save(); toast('Founding Roamer<small>You are one of the first 1,000 travellers keeping this map honest.</small>'); }
  refresh(); renderHeader();
}
// Shared mission for the winter sun coast launch: 300 checked spots between the Algarve and Valencia.
const SUNGOAL = 300, inSunCoast = c => c.lat >= 36 && c.lat <= 39.8 && c.lon >= -9.1 && c.lon <= .6;
const posted = () => { if (!S.founder) setTimeout(() => communityStats(true), 4000); };
const inviteLink = async () => location.origin + location.pathname + '?ref=' + (await window.StillSync?.me().catch(() => '') || '');
const spotLink = p => location.origin + location.pathname + '?s=' + p.t + ',' + p.lat + ',' + p.lon;
// Asked before the map has loaded (tonight's answer comes first), the map opens there instead.
let flyPend = null;
function flyTo(lon, lat, z) { if (!mapReady) { flyPend = [lon, lat, z]; return; } map.flyTo({center: [lon, lat], zoom: z ?? Math.max(map.getZoom(), 11), duration: reduced() ? 0 : 900, essential: true}); }
function drawFog() { if (fogOn) need('play').then(ok => ok && drawFog()); } // explorer view (fog of war) draws in js/play.js
function startPick(label, fn) { pickMode = fn; $('pickHint').firstChild.textContent = label + ' '; $('pickHint').style.display = 'block'; sheet.classList.remove('on'); }
function endPick() { pickMode = null; $('pickHint').style.display = 'none'; }
$('pickCancel').onclick = () => { endPick(); if (draft) openCheckin(); };
// Last fix, kept on this phone only, for tonight on open.
const HERE = 'stillspot.here';
function locate(cb, fail, quiet) {
  if (!navigator.geolocation) { toast('Location is not available in this browser'); fail && fail(); return; }
  navigator.geolocation.getCurrentPosition(p => { me = {lat: p.coords.latitude, lon: p.coords.longitude, t: Date.now()}; try { localStorage.setItem(HERE, JSON.stringify(me)); } catch (e) {} if (mapReady) map.getSource('me').setData({type: 'FeatureCollection', features: [{type: 'Feature', properties: {}, geometry: {type: 'Point', coordinates: [me.lon, me.lat]}}]}); cb && cb(me); },
    () => { if (!quiet) toast('Could not get your location<small>Allow location for this site, or open Stillspot from its own web address. You can still pick a spot on the map.</small>'); fail && fail(); }, {enableHighAccuracy: true, timeout: 12000, maximumAge: 60000});
}
const here = () => me && Date.now() - me.t < 30 * 60e3 ? me : mapReady ? {lat: map.getCenter().lat, lon: map.getCenter().lng} : {lat: 62, lon: 15};

// ================= sheet =================
const sheet = $('sheet');
// Sheets stack like screens in a native app: a spot opened from a list goes back to that list, scroll position and filters kept.
const sheetStack = [];
const openSheet = html => { sheet.innerHTML = `<button class="x" data-close aria-label="Close">${ICON.x}</button>${sheetStack.length ? `<button class="back" data-back>${ICON.back}Back</button>` : ''}` + html; sheet.classList.add('on'); sheet.scrollTop = 0; };
// k: the spot a form opens from, so Back or saving returns to it
function drill(k = null) { if (sheet.classList.contains('on')) { sheetStack.push({nodes: [...sheet.childNodes], top: sheet.scrollTop, k}); syncLayers(); } }
function sheetBack() { const s = sheetStack.pop(); if (!s) return closeSheet(); sheet.replaceChildren(...s.nodes); selKey = s.k; if (s.k) draft = null; const p = s.k && getPoi(s.k); setSel(p?.lon, p?.lat); requestAnimationFrame(() => { sheet.scrollTop = s.top; }); syncLayers(); }
function closeSheet() { sheetStack.length = 0; sheet.classList.remove('on'); draft = null; selKey = null; setSel(); if (mapReady && map.getSource('sun') && !sunKeep) map.getSource('sun').setData({type: 'FeatureCollection', features: []}); }
let sunKeep = false;
sheet.addEventListener('click', e => { if (e.target.closest('[data-close]')) closeSheet(); else if (e.target.closest('[data-back]')) sheetBack(); });

const YES = new Set(['yes', 'designated', 'customers', 'public']);
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// Is this road usually closed in the given month (1-12)?
const closedIn = (w, m) => w[0] <= w[1] ? m >= w[0] && m <= w[1] : m >= w[0] || m <= w[1];



sheet.addEventListener('click', e => { if (e.target.closest('#pNote') && getPoi(selKey)) { drill(selKey); writeNote(getPoi(selKey)); } });
sheet.addEventListener('click', e => { const b = e.target.closest('[data-flag]'); if (!b) return; flag(b.dataset.flag); b.closest('span, p')?.remove(); refreshPins(); });
// ----- help pins: travellers helping each other -----
const livePins = () => COMM.pins.concat(S.pins || []).filter(p => Date.parse(p.expires_at) > Date.now() && !flagged(p.id));
function refreshPins() { if (!mapReady || !map.getSource('pins')) return; map.getSource('pins').setData({type: 'FeatureCollection', features: livePins().map(p => ({type: 'Feature', properties: {id: p.id, kind: p.kind}, geometry: {type: 'Point', coordinates: [p.lon, p.lat]}}))}); }
const ago = t => { const m = Math.round((Date.now() - Date.parse(t)) / 60e3); return m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; };


// ----- weather: the forecast box and js/wx.js load with the first spot sheet that shows weather -----
function weather(lat, lon) { return load('wx').then(() => weather(lat, lon), () => ''); }


// ----- route planner -----
let route = null; // {from,to,coords,km}

// ----- spot facts shared by the spot sheet, the tonight list (js/tonight.js) and the trip planner -----
// Mobile signal at a spot: the newest traveller report that rated it, within a year. {sig: 0-2, op} or null.
function sigOf(p) {
  const mine = (S.reports[p.k] || []).filter(r => r.sig != null && r.sig !== '').map(r => ({sig: +r.sig, op: r.op, t: r.t}));
  const theirs = (COMM.reports.get(p.k) || []).filter(r => r.sig != null && !flagged(r.id)).map(r => ({sig: r.sig, op: r.op, t: Date.parse(r.created_at)}));
  const r = [...mine, ...theirs].filter(r => Date.now() - r.t < 365 * 864e5).sort((a, b) => b.t - a.t)[0];
  return r || null;
}
const SIGTXT = ['Signal: none', 'Signal: weak', 'Signal: good'];
// Step-free: OpenStreetMap says wheelchair yes/limited, or a traveller ticked Step-free in a check.
function stepFree(g, p) { return YES.has(g.wheelchair) || g.wheelchair === 'limited' || !!p && [...(COMM.reports.get(p.k) || []), ...(S.reports[p.k] || [])].some(r => r.has?.includes('Step-free')); }


const dbWord = db => db < 35 ? 'very quiet' : db < 45 ? 'quiet' : db < 55 ? 'some noise' : 'noisy';


// ----- check-in -----
const STAYS = [['wild', 'Free or wild spot'], ['aire', 'Motorhome parking'], ['campsite', 'Campsite'], ['host', 'Friend or host'], ['other', 'Other']];
function newDraft(c) {
  draft = c ? {editId: c.id, loc: {key: c.key, lat: c.lat, lon: c.lon, name: c.name, cc: c.cc}, date: c.date, nights: c.nights, km: c.km, spend: c.spend, stay: c.stay, note: c.note || '', photo: c.photo || null}
    : {loc: null, date: today(), nights: 1, km: '', spend: '', stay: 'wild', note: '', photo: null};
}

// ================= header =================
function renderHeader() {
  const l = ST.level, a = xpFor(l), b = xpFor(l + 1), f = (ST.xp - a) / (b - a);
  $('lvlNum').textContent = l; $('lvlBtn').setAttribute('aria-label', `Level ${l} · ${ST.title} · ${fmt(b - ST.xp)} XP to level ${l + 1}`);
  $('ringArc').setAttribute('stroke-dashoffset', (113 * (1 - f)).toFixed(1));
}
function renderFilters() {
  $('filters').innerHTML = `<button data-g="top" aria-pressed="${!!S.filters.top}"><i style="background:#ffd166"></i>Top spots only</button><button data-g="gem" aria-pressed="${!!S.filters.gem}"><i style="background:#ff8a5b"></i>Great views only</button>` + C.GROUPS.map(([g, l, col]) => `<button data-g="${g}" aria-pressed="${!!S.filters[g]}"><i style="background:${col}"></i>${l}</button>`).join('');
}
$('filters').onclick = e => { const b = e.target.closest('[data-g]'); if (!b) return; S.filters[b.dataset.g] = !S.filters[b.dataset.g]; save(); renderFilters(); refreshDetail(); if (/^(sleep|top|gem)$/.test(b.dataset.g)) refreshOverview(); if (b.dataset.g === 'top' && S.filters.top) need('tonight').then(ok => ok && topToast()); };

// ----- screens loaded on first use (js/trip.js, js/play.js, js/act.js) -----
// Most visits only need the map and a spot. These stubs fetch the screen file once; its real functions then replace them.
// DEPS: files a screen calls into (forecasts for the trip planner and sky tonight, the spot sheet, country overnight rules).
// Not transitive: list every file a screen reaches, including its dependencies' dependencies.
const LAZY = {}, FILES = {}, DEPS = {trip: ['wx', 'rules'], tonight: ['wx', 'spot', 'rules'], act: ['spot', 'rules'], spot: ['rules'], play: ['rules']};
const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error(src)); }; document.head.append(s); });
const load = f => FILES[f] ||= script('js/' + f + '.js').catch(e => { delete FILES[f]; throw e; });
const need = f => LAZY[f] ||= Promise.all([f, ...(DEPS[f] || [])].map(load)).then(() => true, () => { delete LAZY[f]; toast('Could not open this screen<small>Check your connection and try again.</small>'); return false; });
function shareTrip() { return need('trip').then(ok => ok && shareTrip()); }
function tripCard() { return need('trip').then(ok => ok && tripCard()); }
function openTrip(raw) { return need('trip').then(ok => ok && openTrip(raw)); }
function openSun() { return need('trip').then(ok => ok && openSun()); }
function openRoute(...a) { return need('trip').then(ok => ok && openRoute(...a)); }
function renderQuests() { return need('play').then(ok => ok && renderQuests()); }
function renderJournal() { return need('play').then(ok => ok && renderJournal()); }
function renderGarage() { return need('play').then(ok => ok && renderGarage()); }
function renderMe() { return need('play').then(ok => ok && renderMe()); }
function openLandmark(id) { return need('play').then(ok => ok && openLandmark(id)); }
// Tonight screens (js/tonight.js): sleep spots near you, sky tonight.
function openPoi(k) { return need('spot').then(ok => ok && openPoi(k)); }
function openTonight(at) { return need('tonight').then(ok => ok && openTonight(at)); }
function tonightOnOpen() { return S.profile && need('tonight').then(ok => ok && tonightOnOpen()); }
function sky(lat, lon) { return need('tonight').then(ok => ok && sky(lat, lon)); }
// Contributing screens (js/act.js): verify, quick checks, notes, add a spot, check-in, help pins, owner details, feedback, sample trip.
function openVerify(...a) { return need('act').then(ok => ok && openVerify(...a)); }
function quickReport(...a) { return need('act').then(ok => ok && quickReport(...a)); }
function writeNote(...a) { return need('act').then(ok => ok && writeNote(...a)); }
function startAdd() { return need('act').then(ok => ok && startAdd()); }
function morningAsk(...a) { return need('act').then(ok => ok && morningAsk(...a)); }
function openCheckin(...a) { return need('act').then(ok => ok && openCheckin(...a)); }
function openHelp() { return need('act').then(ok => ok && openHelp()); }
function openPin(...a) { return need('act').then(ok => ok && openPin(...a)); }
function ownerForm(...a) { return need('act').then(ok => ok && ownerForm(...a)); }
function feedback(...a) { return need('act').then(ok => ok && feedback(...a)); }
function loadSample() { return need('act').then(ok => ok && loadSample()); }

// ================= me =================
let installEvt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (view === 'me') renderMe(); });
function applyEasy() { document.documentElement.classList.toggle('easy', !!S.settings.easy); }

// ================= account (js/account.js) =================
const AC = window.StillAccount;

// ================= modal & onboarding =================
const modal = $('modal'), mcard = $('modalCard');
const openModal = html => { mcard.innerHTML = html; modal.classList.add('on'); setTimeout(() => mcard.querySelector('input,button')?.focus(), 30); };
const closeModal = () => modal.classList.remove('on');
// First run goes straight to value: one tap finds sleep spots nearby. Name and van can wait.
function onboarding(edit) {
  const p = S.profile || {name: '', van: ''};
  openModal(`<div class="hero"><h1>Stillspot</h1><p style="margin:6px 0 0;font-weight:600">Sleep somewhere good tonight. Know if it is allowed before you park.</p></div>
    ${edit ? `<label for="oName">Your traveller name</label><input id="oName" maxlength="30" value="${esc(p.name)}" placeholder="Roaming Jo"><p class="small muted" style="margin:4px 0 0">Shown next to what you share. A nickname is best.</p>
    <label for="oVan">Your van's name</label><input id="oVan" maxlength="30" value="${esc(p.van)}" placeholder="The Biscuit Tin">
    <div class="row" style="margin-top:16px"><button class="btn" id="oGo">Save</button></div>`
    : `<ol class="steps"><li><span><b>Can I sleep here?</b> Every place says yes, no or unsure, with where that comes from and when.</span></li><li><span><b>Checked by travellers.</b> Two taps after your night keep it right for the next van.</span></li><li><span><b>Made for the road.</b> Water, toilets and dump stations too, and places you have opened work without signal.</span></li></ol>
    <button class="btn" id="oNear" style="width:100%;justify-content:center;font-size:18px;padding:14px">${ICON.pin}Find sleep spots near me</button>
    <label style="display:flex;gap:10px;align-items:center;color:var(--ink);margin-top:12px"><input type="checkbox" id="oEasy" style="width:22px;height:22px" ${S.settings.easy ? 'checked' : ''}> Large text, no game</label>
    <div class="row" style="margin-top:10px"><button class="btn alt" id="oGo">Just browse the map</button><button class="btn ghost" id="oDemo">See a sample trip</button></div>
    <p class="small muted">Free, no sign-up. Your name, van and trips stay on this phone until you share a check. <a href="legal.html" target="_blank">Privacy and terms</a></p>`}`);
  const take = () => { S.profile = {name: $('oName')?.value.trim() || p.name || 'Traveller', van: $('oVan')?.value.trim() || p.van || 'The Van', created: S.profile?.created || today()}; if ($('oEasy')) { S.settings.easy = $('oEasy').checked; applyEasy(); } };
  $('oGo').onclick = () => { take(); save(); closeModal(); refresh(); renderAll(); };
  if ($('oNear')) $('oNear').onclick = () => { take(); save(); closeModal(); refresh(); renderAll(); locate(m => { flyTo(m.lon, m.lat, 11); openTonight(); }, () => openTonight()); };
  if ($('oDemo')) $('oDemo').onclick = () => { take(); closeModal(); loadSample(); };
}

// ================= navigation =================
let view = 'map', panned = false;
const VIEWS = ['map', 'quests', 'journal', 'garage', 'me'], GAME = ['quests', 'garage'];
function setView(v) {
  if (!VIEWS.includes(v)) v = 'map'; view = v;
  VIEWS.forEach(k => $('v-' + k).classList.toggle('on', k === v));
  const tab = GAME.includes(v) ? 'me' : v; // quests and the van live under Me
  $('nav').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === tab));
  // Like a native app: from the map, a tab is one step forward, so the phone's back button returns to the map instead of closing the app; quests and the van are one step past Me.
  const from = location.hash.slice(1) || 'map';
  if (from !== v) { if (v !== 'map' && (from === 'map' && !layers || from === 'me' && GAME.includes(v) && history.state?.tab)) history.pushState({tab: (history.state?.tab || 0) + 1}, '', '#' + v); else history.replaceState(history.state, '', '#' + v); }
  renderView(); if (v === 'map' && map) requestAnimationFrame(() => map.resize());
}
function renderView() { ({quests: renderQuests, journal: renderJournal, garage: renderGarage, me: renderMe}[view] || (() => {}))(); }
function renderAll() { renderHeader(); renderView(); refreshRoute(); refreshDetail(); if (mapReady) map.triggerRepaint(); }
$('nav').onclick = e => { const b = e.target.closest('button'); if (!b?.dataset.v) return; if (b.dataset.v === 'map' && view !== 'map' && history.state?.tab) return history.go(-history.state.tab); setView(b.dataset.v); };
// Starting something new from the map buttons or the bottom bar clears the way back through earlier sheets.
for (const el of [document.querySelector('.mapbtns'), document.querySelector('.bottom')]) el.addEventListener('click', () => { if (sheetStack.length) { sheetStack.length = 0; syncLayers(); } }, true);
$('q').addEventListener('focus', () => need('search'), {once: true});
$('lvlBtn').onclick = () => setView('me');
addEventListener('hashchange', () => setView(location.hash.slice(1)));
$('checkBtn').onclick = () => { draft = null; openCheckin(); };
// Until the traveller moves the map, "near here" means near them: a first tap should not list spots around the map's default view.
$('tonightBtn').onclick = () => here() === me || panned ? openTonight() : locate(m => { flyTo(m.lon, m.lat, 11); openTonight(); }, () => openTonight());
$('addBtn').onclick = startAdd;
// More: rarer map tools as labelled buttons; a choice or a tap elsewhere folds them away.
// With large text the menu can outgrow the map; it then scrolls below the filter row instead of running off the top.
const dial = open => { const d = $('dial'); $('mapbtns').classList.toggle('open', open); $('moreBtn').setAttribute('aria-expanded', open); d.style.maxHeight = d.style.overflowY = ''; const over = $('filters').getBoundingClientRect().bottom - d.getBoundingClientRect().top; if (open && over > 0) { d.style.maxHeight = d.offsetHeight - over + 'px'; d.style.overflowY = 'auto'; } };
$('moreBtn').onclick = () => dial(!$('mapbtns').classList.contains('open'));
$('dial').addEventListener('click', () => dial(false));
document.addEventListener('pointerdown', e => { if (!e.target.closest('#mapbtns')) dial(false); });
// Trip in the bottom bar opens the planner over the map, from any screen.
$('routeBtn').onclick = () => {
  const go = () => { if (view !== 'map') setView('map'); if (sheetStack.length) { sheetStack.length = 0; syncLayers(); } openRoute(); };
  if (view !== 'map' && history.state?.tab) { addEventListener('popstate', () => setTimeout(go, 60), {once: true}); history.go(-history.state.tab); } else go();
};
$('helpBtn').onclick = openHelp;
$('sunBtn').onclick = openSun;
// Map buttons sit just above Sleep spots and Check in, however tall large text makes them.
new ResizeObserver(([e]) => $('mapbtns').style.setProperty('--bh', e.target.offsetHeight + 'px')).observe(document.querySelector('.bottom'));
$('gpsBtn').onclick = () => locate(m => { flyTo(m.lon, m.lat, 12); loadAround(m.lat, m.lon, 1); });
$('fogBtn').onclick = () => need('play').then(ok => ok && toggleFog());
// ----- phone feel: Android back and swipe down close the top layer, like a native app -----
// Each open layer (sheet, modal, More, map pick, search results) gets a history entry: Back closes it, never the app.
let layers = 0, skipPop = false;
const picking = () => $('pickHint').style.display === 'block', dialOpen = () => $('mapbtns').classList.contains('open'), found = () => !$('qres').hidden;
const openLayers = () => (modal.classList.contains('on') && S.profile ? 1 : 0) + (sheet.classList.contains('on') ? 1 + sheetStack.length : 0) + picking() + dialOpen() + found();
// Wait for a history.go() in flight before pushing, or it takes the new entry.
const syncLayers = () => { if (skipPop) return; const n = openLayers(); while (layers < n) history.pushState({rqLayer: ++layers}, ''); if (n < layers) { skipPop = true; history.go(n - layers); layers = n; } };
new MutationObserver(syncLayers).observe(sheet, {attributes: true, attributeFilter: ['class']});
new MutationObserver(syncLayers).observe(modal, {attributes: true, attributeFilter: ['class']});
new MutationObserver(syncLayers).observe($('mapbtns'), {attributes: true, attributeFilter: ['class']});
new MutationObserver(syncLayers).observe($('pickHint'), {attributes: true, attributeFilter: ['style']});
new MutationObserver(syncLayers).observe($('qres'), {attributes: true, attributeFilter: ['hidden']});
addEventListener('popstate', () => { if (skipPop) { skipPop = false; return syncLayers(); } if (!layers) return; layers--; if (found()) { $('qres').hidden = true; $('q').blur(); } else if (modal.classList.contains('on') && S.profile) closeModal(); else if (sheetStack.length) sheetBack(); else if (sheet.classList.contains('on')) closeSheet(); else if (picking()) $('pickCancel').click(); else if (dialOpen()) dial(false); });
function swipeToClose(el, close, ok = () => true) {
  let y0 = null, dy = 0;
  el.addEventListener('touchstart', e => { y0 = innerWidth < 900 && el.scrollTop <= 0 && ok() && !e.target.closest('input,select,textarea,.filters,.seg') ? e.touches[0].clientY : null; dy = 0; }, {passive: true});
  el.addEventListener('touchmove', e => { if (y0 == null) return; dy = e.touches[0].clientY - y0; if (dy <= 0) { y0 = null; el.style.transform = ''; return; } el.style.transition = 'none'; el.style.transform = `translateY(${dy}px)`; }, {passive: true});
  el.addEventListener('touchend', () => { if (y0 == null) return; el.style.transition = el.style.transform = ''; y0 = null; if (dy > 90) close(); });
}
swipeToClose(sheet, closeSheet);
swipeToClose(mcard, closeModal, () => !!S.profile);
addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (modal.classList.contains('on') && S.profile) closeModal(); else if (pickMode) { endPick(); } else closeSheet(); });
modal.addEventListener('click', e => { if (e.target === modal && S.profile) closeModal(); });

// ================= boot =================
window.claude?.hot?.snapshot?.(() => ({S}));
async function boot(hot) {
  // after load: its install fetches the whole shell (~3 MB), which must not slow the first screen
  if ('serviceWorker' in navigator && isSecureContext && !/claude(usercontent)?\.(ai|com)$/.test(location.hostname)) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}), {once: true});
  await AC?.ready; // a one-time move from the old address lands in local storage first
  S = loadState(hot || {}); refresh(); renderFilters(); applyEasy();
  AC?.bind({get: () => S, set: o => { S = loadStateFrom(o); route = null; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} refresh(); renderAll(); }, changed: () => { if ($('v-me').classList.contains('on') && !modal.classList.contains('on')) renderMe(); }});
  if (AC?.carried) setTimeout(() => toast('Welcome to Stillspot<small>Your journey moved here with you. If you added the app to your home screen, add it again from this address.</small>'), 1500);
  setView(location.hash.slice(1) || 'map'); renderHeader();
  if (!S.profile) onboarding();
  // A returning traveller's answer for tonight needs the place index and tiles, not the map: its screen files come with the index.
  const soon = S.profile && location.search.length < 2 && !morningDue(); if (soon) need('tonight');
  // The small index comes first; the map starts while the big files stream in.
  const get = u => fetch(u).then(r => { if (!r.ok) throw new Error(u); return r.json(); });
  const pIdx = get('data/index.json'), pOv = get('data/ov.json').then(unpackOv);
  countriesReady = get('data/countries.json').then(topo => {
    countryFeats = topoFeats(topo).filter(f => f.properties.name !== 'Antarctica');
    // Drop polygons that wrap the antimeridian (eastern Russia), or they swallow all of northern Finland.
    countryFeats.forEach(f => { const g = f.geometry; if (g?.type === 'MultiPolygon') g.coordinates = g.coordinates.filter(p => { const b = fbbox({geometry: {coordinates: p}}); return b[2] - b[0] < 180; }); f.bbox = fbbox(f); });
  });
  try { tileIndex = (await pIdx).tiles; } catch (e) { console.error(e); toast('Could not load place data'); }
  // The map's 1 MB of code waits until that answer is on screen (at most 0.9 s), so the two never fight over a slow phone.
  if (soon) await Promise.race([tonightOnOpen(), new Promise(r => setTimeout(r, 900))]);
  const mapUp = initMap();
  try { overviewData = await pOv; refreshOverview(); await countriesReady; refresh(); renderAll(); } catch (e) { console.error(e); toast('Could not load place data'); }
  await mapUp;
  if (!soon && !(await openLink()) && !(await morningAfter())) tonightOnOpen(); communityStats();
  window.StillSync?.flush();
}
window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data ?? {});
