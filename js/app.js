{
// ================= basics =================
const C = window.StillContent, $ = id => document.getElementById(id), API = window.STILL_CONFIG?.api || '';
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
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 21s-7-6.5-7-11a7 7 0 0 1 14 0c0 4.5-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>',
  nav: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 11l18-8-8 18-2-8z"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M5 12l5 5L20 7"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg>',
  lock: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
};

// ================= state =================
const fresh = () => ({v:2, profile:null, checkins:[], reports:{}, added:[], favs:[], unlocked:['p-sand','r-none','g-none','w-std','d-none'], equipped:{paint:'p-sand', roof:'r-none', gear:'g-none', wheels:'w-std', decal:'d-none'}, settings:{cur:'kr', budget:400, l100:10, fuel:20, sound:true, easy:false, vLen:0, vHt:0, lang:'auto'}, filters:{top:false, sleep:true, water:true, wc:false, fuel:false, view:false, extra:false}, pins:[], tips:[], sample:false});
let S = fresh(), draft = null;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} window.StillAccount?.saved(); };
function loadState(hot) {
  let st = null;
  try { const raw = localStorage.getItem(KEY); if (raw) st = JSON.parse(raw); } catch (e) {}
  if (!st && hot && hot.S) st = hot.S;
  const f = fresh();
  if (!st) return f;
  st = Object.assign(f, st);
  for (const k of ['settings', 'equipped', 'filters']) st[k] = Object.assign(fresh()[k], st[k]);
  return st;
}

// ================= photos =================
const idb = (() => { let p; const open = () => p ||= (window.StillLegacy?.photos || Promise.resolve()).then(() => new Promise((res, rej) => { try { const r = indexedDB.open('stillspot', 1); r.onupgradeneeded = () => r.result.createObjectStore('photos'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); } }));
  const tx = async (mode, fn) => { const db = await open(); return new Promise((res, rej) => { const t = db.transaction('photos', mode); const r = fn(t.objectStore('photos')); t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error); }); };
  return {get: k => tx('readonly', s => s.get(k)).catch(() => null), put: (k, v) => tx('readwrite', s => s.put(v, k)).catch(() => null), del: k => tx('readwrite', s => s.delete(k)).catch(() => null)}; })();
const shrink = file => new Promise(res => { const img = new Image(), url = URL.createObjectURL(file); img.onload = () => { const k = Math.min(1, 900 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', .74)); }; img.onerror = () => res(null); img.src = url; });
const fillPhotos = root => root.querySelectorAll('img[data-photo]').forEach(async im => { const d = await idb.get(im.dataset.photo); if (d) im.src = d; else im.remove(); });

// ================= places data =================
const POI = new Map();            // key -> poi
const tiles = new Map();          // 'la_lo' -> 'loading' | array of keys
let tileIndex = {}, dataSource = '', countryFeats = [], countriesReady = Promise.resolve(), bundle = null;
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
function overnightOf(p) {
  const mine = (S.reports[p.k] || []).at(-1), rs = (COMM.reports.get(p.k) || []).filter(r => Date.now() - Date.parse(r.created_at) < 365 * 864e5);
  // Experienced travellers' reports weigh more (level 1 counts 1.1, level 20+ counts 3).
  const w = r => 1 + Math.min(+r.lvl || 1, 20) / 10, sum = v => rs.filter(r => r.overnight === v).reduce((a, r) => a + w(r), 0);
  const yes = sum('yes') + (mine?.overnight === 'yes' ? 3 : 0), no = sum('no') + (mine?.overnight === 'no' ? 3 : 0);
  if (no > yes) return 'day'; if (yes) return 'yes';
  const g = p.g || {}; if (g.overnight === 'no' || g.maxstay === '0') return 'day';
  if (g.overnight === 'yes' || p.t === 'camp' || (p.t === 'mh' && g.amenity !== 'parking')) return 'yes'; // a car park open to motorhomes is not a promise of a night
  return 'unknown';
}
const OVN = {yes: ['Overnight allowed', 'var(--good)'], day: ['Day parking only', 'var(--bad)'], unknown: ['Overnight unknown', 'var(--mute)']};
const isTop = p => (p.q || 0) >= 85 || communityOk(p.k) >= 2;
// Freshness: when anyone last confirmed this place (you, the community, or an OSM survey date).
// A note on its own is not a check: it must not make a spot look freshly checked.
const isTip = r => r.overnight === 'unsure' && !r.price && !r.quiet && !r.has?.length && r.sig == null && r.tilt == null && r.db == null;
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
  for (const k in S.reports) { let lastT = -1e15; for (const r of S.reports[k]) { const fresh30 = r.t - lastT > 30 * 864e5; const g = fresh30 ? (r.sparse ? 120 : 60) : 5; xp += g; coins += Math.round(g / 2); if (fresh30) { st.verifies++; W(r.date).verifies++; } st.contrib.push({t: r.t, k, g, kind: 'verify'}); lastT = r.t; } }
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
function confetti() {
  if (reduced()) return;
  const c = $('confetti'), x = c.getContext('2d'); c.width = innerWidth; c.height = innerHeight;
  const cols = ['#ffd166', '#ff5d3a', '#7cc7c0', '#d58cff', '#fff']; const ps = Array.from({length: 140}, () => ({x: innerWidth / 2, y: innerHeight / 3, vx: (Math.random() - .5) * 14, vy: Math.random() * -12 - 2, r: Math.random() * 6 + 3, c: cols[Math.random() * 5 | 0], a: Math.random() * 6}));
  let f = 0; const step = () => { x.clearRect(0, 0, c.width, c.height); for (const p of ps) { p.x += p.vx; p.y += p.vy; p.vy += .35; p.a += .2; x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.fillStyle = p.c; x.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); x.restore(); } if (++f < 110) requestAnimationFrame(step); else x.clearRect(0, 0, c.width, c.height); }; step();
}
function celebrate(before, after, line) {
  if (S.settings.easy) { toast('Saved<small>' + esc(line) + '</small>'); return; }
  toast(`+${fmt(after.xp - before.xp)} XP · +${fmt(after.coins - before.coins)} coins<small>${esc(line)}</small>`);
  let big = false;
  if (after.level > before.level) { toast(`Level ${after.level}: ${esc(after.title)}`, 'lv'); big = true; }
  for (const b of after.badges) if (!before.badges.includes(b)) { const B = BADGES.find(x => x.id === b); toast(`Badge unlocked: ${esc(B.name)}<small>${esc(B.desc)}</small>`); big = true; }
  after.quests.forEach((x, i) => { if (x.done && !before.quests[i].done) { toast(`Quest complete: ${esc(x.q.name)}<small>+${x.q.xp} XP, +${x.q.coins} coins</small>`, 'lv'); big = true; } });
  if (after.missionsDone > before.missionsDone) toast('Weekly mission complete<small>+150 XP, +80 coins</small>');
  if (after.countries.size > before.countries.size) toast(`New country: ${esc([...after.countries].find(c => !before.countries.has(c)))}`);
  if (after.tier > before.tier) toast(`Season tier ${after.tier} reached`);
  beep(big ? [523, 659, 784, 1047] : [660, 880]); if (big) confetti();
}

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
  // MapLibre (1 MB) loads async so the first screen never waits for it
  if (!window.maplibregl) await new Promise(r => $('mlJs').addEventListener('load', r, {once: true}));
  const style = await pickStyle();
  hasGlyphs = !!style.glyphs;
  map = new maplibregl.Map({container: 'map', style, center: [15, 62.5], zoom: 3.6, maxZoom: 18, attributionControl: false, dragRotate: false, pitchWithRotate: false});
  map.touchZoomRotate.disableRotation(); map.on('dragstart', () => { panned = true; });
  map.addControl(new maplibregl.AttributionControl({compact: true, customAttribution: '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a> · Overture Maps · Weather ' + (StillWx.credit === 'MET Norway' ? '<a href="https://api.met.no/" target="_blank" rel="noopener">MET Norway</a>' : '<a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>') + ' · <a href="legal.html">Privacy, terms, credits</a>'}), 'bottom-left'); // the right edge holds the thumb buttons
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
    map.addLayer({id: 'pois', type: 'circle', source: 'detail', minzoom: 7, paint: {'circle-color': typeColor, 'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, ['match', ['get', 'grp'], 'sleep', 5, 3.5], 13, ['match', ['get', 'grp'], 'sleep', 9, 7]], 'circle-stroke-color': ['case', ['get', 'top'], '#ffd166', ['get', 'ver'], '#7fd17a', '#ffffff'], 'circle-stroke-width': ['case', ['get', 'top'], 3.2, ['get', 'ver'], 3, 1.6], 'circle-opacity': ['case', ['get', 'off'], .35, 1], 'circle-stroke-opacity': ['case', ['get', 'off'], .35, 1]}});
    map.addLayer({id: 'pins', type: 'circle', source: 'pins', paint: {'circle-color': ['match', ['get', 'kind'], 'help', '#ff4d4d', 'offer', '#7fd17a', 'warning', '#ffb020', '#3aa0ff'], 'circle-radius': 10, 'circle-stroke-color': '#fff', 'circle-stroke-width': 3}});
    if (hasGlyphs) map.addLayer({id: 'poi-labels', type: 'symbol', source: 'detail', minzoom: 11.5, filter: ['all', ['==', ['get', 'grp'], 'sleep'], ['!=', ['get', 'n'], '']], layout: {'text-field': ['get', 'n'], 'text-size': 12, 'text-offset': [0, 1.3], 'text-anchor': 'top', 'text-font': ['Noto Sans Regular'], 'text-optional': true}, paint: {'text-color': '#1d2a2e', 'text-halo-color': '#fff', 'text-halo-width': 1.4}});
    map.addLayer({id: 'lm', type: 'circle', source: 'lm', paint: {'circle-color': ['case', ['in', ['get', 'id'], ['literal', []]], '#ffd166', '#0a2126'], 'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 5, 10, 9], 'circle-stroke-color': '#ffd166', 'circle-stroke-width': 2.5}});
    map.addLayer({id: 'checkins', type: 'circle', source: 'route', filter: ['==', ['geometry-type'], 'Point'], paint: {'circle-color': '#fff', 'circle-radius': 5, 'circle-stroke-color': '#ff5d3a', 'circle-stroke-width': 3}});
    map.addLayer({id: 'sel', type: 'circle', source: 'sel', paint: {'circle-color': 'rgba(0,0,0,0)', 'circle-radius': 16, 'circle-stroke-color': '#ffd166', 'circle-stroke-width': 4}});
    map.addLayer({id: 'me', type: 'circle', source: 'me', paint: {'circle-color': '#3aa0ff', 'circle-radius': 8, 'circle-stroke-color': '#fff', 'circle-stroke-width': 3}});
    for (const l of ['pois', 'ov-pts', 'clusters', 'lm', 'checkins', 'pins']) { map.on('mouseenter', l, () => map.getCanvas().style.cursor = 'pointer'); map.on('mouseleave', l, () => map.getCanvas().style.cursor = ''); }
    map.on('click', onMapClick);
    map.on('moveend', onMoveEnd);
    map.on('render', drawFog);
    refreshOverview(); refreshDetail(); refreshRoute(); refreshPins();
    if (ST.last) map.jumpTo({center: [ST.last.lon, ST.last.lat], zoom: 8});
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
  openPoi(p.k);
}
function onMoveEnd() {
  if (!mapReady) return;
  loadCommunity();
  const z = map.getZoom();
  if (z >= 7.5) { const b = map.getBounds(); const la0 = Math.floor(b.getSouth()), la1 = Math.floor(b.getNorth()), lo0 = Math.floor(b.getWest()), lo1 = Math.floor(b.getEast()); if ((la1 - la0 + 1) * (lo1 - lo0 + 1) <= 16) { const jobs = []; for (let a = la0; a <= la1; a++) for (let o = lo0; o <= lo1; o++) jobs.push(loadTile(a, o)); Promise.all(jobs).then(r => { if (r.some(Boolean)) refreshDetail(); }); } }
}
let overviewData = [];
function refreshOverview() {
  if (!mapReady) return;
  const on = S.filters.sleep;
  map.getSource('overview').setData({type: 'FeatureCollection', features: on ? overviewData.filter(x => !S.filters.top || (x[3] || 0) >= 85).map(([t, lon, lat]) => ({type: 'Feature', properties: {t}, geometry: {type: 'Point', coordinates: [lon, lat]}})) : []});
}
function refreshDetail() {
  if (!mapReady) return;
  const on = g => S.filters[g];
  const feats = [];
  const push = p => { const grp = C.TYPES[p.t]?.group || 'extra'; if (!on(grp) && !p.mine) return; const top = grp === 'sleep' && isTop(p); if (S.filters.top && grp === 'sleep' && !top && !p.mine) return; feats.push({type: 'Feature', properties: {k: p.k, t: p.t, grp, n: p.n || '', ver: !!S.reports[p.k] || COMM.reports.has(p.k), top, off: closedNow(p)}, geometry: {type: 'Point', coordinates: [p.lon, p.lat]}}); };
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
// Links: ?s=type,lat,lon opens a spot (shared links and the public spot pages); ?src= remembers the channel.
// The morning after a check-in at a known spot, ask how it was: two taps help the next van.
async function morningAfter() {
  const c = S.checkins.filter(x => x.key && Date.now() - x.t > 6 * 36e5 && Date.now() - x.t < 40 * 36e5).at(-1);
  if (!c || (S.reports[c.key] || []).some(r => r.t > c.t) || (S.nudged ||= []).includes(c.id)) return;
  await loadAround(c.lat, c.lon, 0); if (!getPoi(c.key)) return;
  S.nudged = [...S.nudged.slice(-20), c.id]; save();
  map.once('moveend', () => openPoi(c.key)); flyTo(c.lon, c.lat, 13); toast(`How was the night at ${esc(c.name)}?<small>Two taps below help the next van.</small>`);
}
// Family follow-along: the whole trip travels inside the link (no server), read-only for whoever opens it.
const b64 = s => { const u = new TextEncoder().encode(s); let b = ''; for (const x of u) b += String.fromCharCode(x); return btoa(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
async function shareTrip() {
  const cs = [...S.checkins].sort((a, b) => a.date < b.date ? -1 : 1).slice(-150);
  const url = location.origin + location.pathname + '?trip=' + b64(JSON.stringify({n: S.profile?.name || 'Traveller', v: S.profile?.van || '', c: cs.map(c => [+c.lat.toFixed(3), +c.lon.toFixed(3), c.date, c.nights, (c.name || '').slice(0, 40)])}));
  const txt = `Follow our trip on Stillspot:\n${url}`;
  try { if (navigator.share) await navigator.share({text: txt}); else { await navigator.clipboard.writeText(txt); toast('Trip link copied<small>Anyone with the link sees your nights on a map. It updates when you share a new link.</small>'); } } catch (e) {}
}
// A 1080x1350 image of the trip (map, route, stats) for Instagram and family chats.
async function tripCard() {
  const cs = [...S.checkins].sort((a, b) => a.date < b.date ? -1 : 1); if (!cs.length) return;
  const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  g.fillStyle = '#0a2126'; g.fillRect(0, 0, W, H);
  let [x0, y0, x1, y1] = [Math.min(...cs.map(c => c.lon)), Math.min(...cs.map(c => c.lat)), Math.max(...cs.map(c => c.lon)), Math.max(...cs.map(c => c.lat))];
  const k = Math.cos((y0 + y1) / 2 * rad), pad = Math.max(.6, (x1 - x0) * .15, (y1 - y0) * .15); x0 -= pad / k; x1 += pad / k; y0 -= pad; y1 += pad;
  const box = [60, 260, W - 120, 820], s = Math.min(box[2] / ((x1 - x0) * k), box[3] / (y1 - y0));
  const ox = box[0] + (box[2] - (x1 - x0) * k * s) / 2, oy = box[1] + (box[3] - (y1 - y0) * s) / 2, P = (lon, lat) => [ox + (lon - x0) * k * s, oy + (y1 - lat) * s];
  g.save(); g.beginPath(); g.rect(0, box[1], W, box[3]); g.clip(); g.fillStyle = '#1f4a52'; g.strokeStyle = '#2f6670'; g.lineWidth = 2;
  for (const f of countryFeats) { const b = f.bbox; if (b[2] < x0 || b[0] > x1 || b[3] < y0 || b[1] > y1) continue; const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    for (const p of polys) { g.beginPath(); for (const r of p) r.forEach(([lon, lat], i) => { const [x, y] = P(lon, lat); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.fill('evenodd'); g.stroke(); } }
  g.strokeStyle = '#ffb020'; g.lineWidth = 7; g.lineJoin = g.lineCap = 'round'; g.setLineDash([18, 14]); g.beginPath(); cs.forEach((c, i) => { const [x, y] = P(c.lon, c.lat); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); g.setLineDash([]);
  cs.forEach((c, i) => { const [x, y] = P(c.lon, c.lat); g.fillStyle = i === cs.length - 1 ? '#ff5d3a' : '#fff'; g.beginPath(); g.arc(x, y, i === cs.length - 1 ? 16 : 9, 0, 7); g.fill(); });
  g.restore();
  g.fillStyle = '#ffb020'; g.font = '700 64px Fredoka, system-ui, sans-serif'; g.fillText(S.profile?.van || 'Our trip', 60, 120);
  g.fillStyle = '#f3efe6'; g.font = '500 38px Inter, system-ui, sans-serif'; g.fillText(`${fmtDate(cs[0].date)} to ${fmtDate(cs.at(-1).date)}`, 60, 185);
  const stats = [[fmt(ST.km), 'km'], [ST.nights, 'nights'], [ST.countries.size, ST.countries.size === 1 ? 'country' : 'countries'], [ST.verifies, 'spots checked']];
  stats.forEach(([v, l], i) => { const x = 60 + i * 250; g.fillStyle = '#fff'; g.font = '700 64px Fredoka, system-ui, sans-serif'; g.fillText(v, x, 1180); g.fillStyle = '#9fc3c3'; g.font = '500 30px Inter, system-ui, sans-serif'; g.fillText(l, x, 1225); });
  g.fillStyle = '#ffb020'; g.font = '700 36px Fredoka, system-ui, sans-serif'; g.fillText('Stillspot', 60, 1300); g.fillStyle = '#9fc3c3'; g.font = '500 26px Inter, system-ui, sans-serif'; g.fillText('Free campervan map · stillspot.app', 260, 1298);
  const blob = await new Promise(r => cv.toBlob(r, 'image/png')), file = new File([blob], 'stillspot-trip.png', {type: 'image/png'});
  try { if (navigator.canShare?.({files: [file]})) return await navigator.share({files: [file], text: 'Our trip on Stillspot'}); } catch (e) { return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'stillspot-trip.png'; a.click(); toast('Trip card saved');
}
function openTrip(raw) {
  let tr; try { tr = JSON.parse(unb64(raw)); } catch (e) { toast('This trip link is broken'); return; }
  const cs = (tr.c || []).filter(c => isFinite(c[0]) && isFinite(c[1])); if (!cs.length) return;
  closeModal(); setView('map');
  map.getSource('plan').setData({type: 'FeatureCollection', features: [{type: 'Feature', properties: {}, geometry: {type: 'LineString', coordinates: cs.map(c => [c[1], c[0]])}}]});
  const lo = cs.map(c => c[1]), la = cs.map(c => c[0]); map.fitBounds([[Math.min(...lo), Math.min(...la)], [Math.max(...lo), Math.max(...la)]], {padding: 60, maxZoom: 11, duration: 0});
  let km = 0; for (let i = 1; i < cs.length; i++) km += road({lat: cs[i - 1][0], lon: cs[i - 1][1]}, {lat: cs[i][0], lon: cs[i][1]});
  openSheet(`<h2>${esc(tr.n || 'Traveller')}'s trip</h2><p class="small muted" style="margin:4px 0 8px">${cs.length} stops · about ${fmt(km)} km${tr.v ? ' · in ' + esc(tr.v) : ''}. Latest stop first.</p>
    <ul class="list">${cs.map((c, i) => [c, i]).reverse().map(([c, i]) => `<li><button data-i="${i}"><i style="background:var(--acc)"></i><span><b>${esc(c[4] || 'Night ' + (i + 1))}</b><small>${esc(fmtDate(c[2]))} · ${c[3]} night${c[3] == 1 ? '' : 's'}</small></span></button></li>`).join('')}</ul>
    <p class="small muted">Shared from Stillspot, the free campervan app. <a href="${location.pathname}">Start your own trip</a></p>`);
  sheet.querySelector('.list').onclick = e => { const b = e.target.closest('[data-i]'); if (b) { const c = cs[+b.dataset.i]; flyTo(c[1], c[0], 11); } };
}
async function openLink() {
  const q = new URLSearchParams(location.search);
  try { const src = (q.get('src') || (q.get('partner') ? 'p-' + q.get('partner') : '')).slice(0, 30); if (src && !localStorage.getItem('stillspot.src')) localStorage.setItem('stillspot.src', src); } catch (e) {}
  const partner = (q.get('partner') || '').trim().slice(0, 40); if (partner) toast(`Welcome, ${esc(partner)} guest<small>Tap "Sleep spots near here" to find tonight's spot. Free, no sign-up.</small>`);
  const ref = (q.get('ref') || '').slice(0, 24); if (ref && !S.ref && ref !== window.StillSync?.device && !ST.verifies) { S.ref = ref; save(); toast('Welcome to the convoy<small>Check your first spot and you and your friend both get 100 coins.</small>'); }
  if (q.has('ref') || q.has('src') || q.has('partner')) history.replaceState(null, '', location.pathname + location.hash);
  // home-screen shortcuts (long-press the app icon): ?go=tonight | checkin | trip
  const go = q.get('go'); if (go) { history.replaceState(null, '', location.pathname + '#map'); setView('map'); if (!S.profile) return true; closeModal(); ({tonight: () => $('tonightBtn').click(), checkin: () => $('checkBtn').click(), trip: () => $('routeBtn').click()})[go]?.(); return true; }
  if (q.get('trip')) { const raw = q.get('trip'); history.replaceState(null, '', location.pathname); if (!mapReady) await new Promise(r => map.once('load', r)); openTrip(raw); return true; }
  const at = (q.get('at') || '').split(',').map(Number); if (at.length === 2 && at.every(isFinite)) { history.replaceState(null, '', location.pathname); closeModal(); flyTo(at[1], at[0], 10); openTonight({lat: at[0], lon: at[1]}); return true; }
  const [t, lat, lon] = (q.get('s') || '').split(','); if (!C.TYPES[t] || !isFinite(+lat) || !isFinite(+lon)) return;
  history.replaceState(null, '', location.pathname + location.hash);
  const waitMap = () => new Promise(r => mapReady ? r() : map.once('load', r));
  await Promise.all([loadAround(+lat, +lon, 0), waitMap()]); const k = keyOf(t, +lon, +lat);
  if (!getPoi(k)) { flyTo(+lon, +lat, 13); return true; }
  setView('map'); closeModal(); map.once('moveend', () => openPoi(k)); flyTo(+lon, +lat, 13); return true;
}
// Founding Roamer (first 1,000 devices to post) and Convoy (friends who joined through your invite link).
async function communityStats(afterPost) {
  if (!window.StillSync?.on) return;
  const mine = Object.fromEntries(Object.entries(S.reports).map(([k, rs]) => [k, rs[0]?.t || 0]));
  const st = await StillSync.stats(mine); COMM.convoy = st.convoy; COMM.helped = st.helped;
  if (st.helped > (S.helped || 0)) { if (S.helped != null) toast(`${st.helped} traveller${st.helped > 1 ? 's' : ''} followed your checks<small>They checked spots after you did. That is how the map stays honest.</small>`); S.helped = st.helped; save(); }
  if (afterPost && !S.founder && st.devices <= 1000) { S.founder = today(); save(); toast('Founding Roamer<small>You are one of the first 1,000 travellers keeping this map honest.</small>'); }
  refresh(); renderHeader();
}
const posted = () => { if (!S.founder) setTimeout(() => communityStats(true), 4000); };
const inviteLink = async () => location.origin + location.pathname + '?ref=' + (await window.StillSync?.me().catch(() => '') || '');
const spotLink = p => location.origin + location.pathname + '?s=' + p.t + ',' + p.lat + ',' + p.lon;
function flyTo(lon, lat, z) { if (!mapReady) return; map.flyTo({center: [lon, lat], zoom: z ?? Math.max(map.getZoom(), 11), duration: reduced() ? 0 : 900, essential: true}); }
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
function startPick(label, fn) { pickMode = fn; $('pickHint').firstChild.textContent = label + ' '; $('pickHint').style.display = 'block'; sheet.classList.remove('on'); }
function endPick() { pickMode = null; $('pickHint').style.display = 'none'; }
$('pickCancel').onclick = () => { endPick(); if (draft) openCheckin(); };
function locate(cb, fail) {
  if (!navigator.geolocation) { toast('Location is not available in this browser'); fail && fail(); return; }
  navigator.geolocation.getCurrentPosition(p => { me = {lat: p.coords.latitude, lon: p.coords.longitude, t: Date.now()}; if (mapReady) map.getSource('me').setData({type: 'FeatureCollection', features: [{type: 'Feature', properties: {}, geometry: {type: 'Point', coordinates: [me.lon, me.lat]}}]}); cb && cb(me); },
    () => { toast('Could not get your location<small>Allow location for this site, or open Stillspot from its own web address. You can still pick a spot on the map.</small>'); fail && fail(); }, {enableHighAccuracy: true, timeout: 12000, maximumAge: 60000});
}
const here = () => me && Date.now() - me.t < 30 * 60e3 ? me : mapReady ? {lat: map.getCenter().lat, lon: map.getCenter().lng} : {lat: 62, lon: 15};

// ================= sheet =================
const sheet = $('sheet');
const openSheet = html => { sheet.innerHTML = `<button class="x" data-close aria-label="Close">${ICON.x}</button>` + html; sheet.classList.add('on'); sheet.scrollTop = 0; };
function closeSheet() { sheet.classList.remove('on'); draft = null; selKey = null; setSel(); if (mapReady && map.getSource('sun') && !sunKeep) map.getSource('sun').setData({type: 'FeatureCollection', features: []}); }
let sunKeep = false;
sheet.addEventListener('click', e => { if (e.target.closest('[data-close]')) closeSheet(); });

const YES = new Set(['yes', 'designated', 'customers', 'public']);
function facts(g) {
  const out = [], yn = (k, label) => { if (g[k] == null) return; const y = YES.has(g[k]) || /^\d/.test(g[k]); out.push(`<span class="${y ? 'yes' : g[k] === 'no' ? 'no' : ''}">${label}${y ? '' : `<span>: ${g[k] === 'no' ? 'no' : esc(g[k])}</span>`}</span>`); };
  if (g.fee === 'no') out.push('<span class="yes">Free</span>'); else if (g.fee === 'yes') out.push(`<span>Paid${g.charge ? ': ' + esc(g.charge) : ''}</span>`); else if (g.charge) out.push(`<span>${esc(g.charge)}</span>`);
  yn('sanitary_dump_station', 'Dump station'); yn('drinking_water', 'Water'); yn('toilets', 'Toilets'); yn('shower', 'Showers'); yn('power_supply', 'Power'); yn('internet_access', 'Wi-Fi'); yn('dog', 'Dogs');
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
function reportSummary(k) {
  const rs = S.reports[k]; if (!rs?.length) return '';
  const r = rs.at(-1), ok = {yes: 'Overnight OK', no: 'No overnight', unsure: 'Overnight unclear'}[r.overnight] || '';
  return `<div class="fresh"><i style="background:${r.overnight === 'no' ? 'var(--bad)' : 'var(--good)'}"></i><div><b>You checked this ${fmtDate(r.date)}</b><br>${[ok, r.price === 'free' ? 'free' : r.price === 'paid' ? 'paid' + (r.amount ? ' ' + esc(r.amount) + ' ' + esc(S.settings.cur) : '') : '', r.quiet ? 'quiet ' + r.quiet + '/5' : '', (r.has || []).join(', ')].filter(Boolean).join(' · ')}${r.note ? `<br><span class="muted">"${esc(r.note)}"</span>` : ''}</div></div>`;
}
function ruleBox(cc) { const r = C.RULES[cc]; return r ? `<details class="card rules" style="margin-top:12px;padding:12px"><summary><b>Overnight rules in ${esc(cc)}</b><br><span class="small muted">${esc(r.short)}</span></summary>${r.body.map(p => `<p class="small">${esc(p)}</p>`).join('')}<p class="small muted">A plain summary, not legal advice. Local signs always win.</p></details>` : ''; }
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
  draft = null; selKey = k; setSel(p.lon, p.lat);
  const T = C.TYPES[p.t] || {label: p.t, color: '#888'}, g = p.g || {}, from = here(), d = hav(from, p), cc = countryAt(p.lat, p.lon);
  const isSleep = T.group === 'sleep', fav = S.favs.includes(k);
  const site = g.website ? (/^https?:\/\//.test(g.website) ? g.website : 'https://' + g.website) : '';
  openSheet(`<span class="tag" style="background:${T.color};color:#0b2228">${esc(T.label)}</span>${p.mine ? ' <span class="tag">Added by you</span>' : ''}
    <h2 style="margin:10px 0 4px">${esc(p.n || 'Unnamed ' + T.label.toLowerCase())}</h2>
    <p class="muted small" style="margin:0">${esc(cc || '')}${cc ? ' · ' : ''}${kmTxt(d)} ${me && from === me ? 'from you' : 'from map centre'}</p>
    <p style="margin:10px 0 0;font-weight:600">${isSleep ? `<span style="color:${OVN[overnightOf(p)][1]}">${OVN[overnightOf(p)][0]}</span> · ` : ''}<span style="color:${freshOf(p)[1]}">${freshOf(p)[0]}</span></p>${seasonTxt(p) ? `<p style="margin:6px 0 0;font-weight:600;color:${seasonTxt(p)[1]}">${seasonTxt(p)[0]}</p>` : ''}${noFit(p) ? `<p style="margin:6px 0 0;font-weight:600;color:var(--bad)">${esc(noFit(p))}</p>` : ''}
    <div class="wph" id="wph"></div>
    <div class="facts">${facts(g) || '<span class="muted">No details yet. Be the first to verify it.</span>'}</div>
    ${scoreBox(p)}<div id="commBox">${communityBox(k)}</div>${reportSummary(k)}<div id="notesBox">${notesBox(p)}</div>
    <div class="fresh" id="wx" style="display:none"></div><div class="fresh" id="sky" style="display:none"></div>
    <div class="row" style="margin-top:6px"><a class="btn" href="https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}" target="_blank" rel="noopener">${ICON.nav} Navigate</a>
    ${isSleep ? `<button class="btn alt" id="pCheck">${ICON.pin} Sleep here</button>` : ''}
    <button class="btn alt" id="pVerify">${ICON.check} Verify<span class="xpb" style="color:var(--gold)"> +${sparseAt(p) ? 120 : 60} XP</span></button>
    <button class="btn ghost" id="pFav" aria-pressed="${fav}">${fav ? 'Saved' : 'Save'}</button></div>
    <div class="card" style="margin-top:14px;padding:12px"><b>Been here today?</b><div class="row" style="margin-top:8px"><button class="btn small" data-quick="yes">${ICON.check} Still good</button><button class="btn small alt" data-quick="changed">Something changed</button><button class="btn small ghost" data-quick="no">${isSleep ? 'No overnight or closed' : 'Closed or broken'}</button></div></div>
    ${site || g.phone || g.opening_hours ? `<p class="small" style="margin:14px 0 0">${site ? `<a class="tap" href="${esc(site)}" target="_blank" rel="noopener">Website</a>` : ''}${g.phone ? ` · ${esc(g.phone)}` : ''}${g.opening_hours ? ` · Open ${esc(g.opening_hours)}` : ''}</p>` : ''}
    ${isSleep ? ruleBox(cc) : ''}
    <div id="ownBox"></div>
    <p class="small" style="margin:14px 0 0">Emergency: <b>112</b> anywhere in Europe. <button class="btn small ghost" id="pShare">Share this spot</button></p>
    ${isSleep && !p.mine ? '<p class="small muted" style="margin:10px 0 0">Do you run this place? <button class="link" id="pOwn">Add your details for free</button></p>' : ''}
    <p class="small muted" style="margin-top:14px">${p.mine ? 'Stored on this device.' : `Source: OpenStreetMap contributors via Overture Maps${g.check_date || g['survey:date'] ? `, last surveyed ${esc(g.check_date || g['survey:date'])}` : ', November 2026'}. Is something wrong? Verify it.`}</p>`);
  $('pShare').onclick = async () => { const ov = overnightOf(p), txt = `${p.n || T.label}${ov === 'yes' ? ': overnight OK' : ov === 'day' ? ': day parking only' : ''} (${freshOf(p)[0].toLowerCase()} on Stillspot)\n${spotLink(p)}\nGoogle Maps: https://www.google.com/maps?q=${p.lat},${p.lon}`; try { if (navigator.share) await navigator.share({text: txt}); else { await navigator.clipboard.writeText(txt); toast('Location copied'); } } catch (e) { toast(esc(txt)); } };
  if ($('pOwn')) $('pOwn').onclick = () => ownerForm(p);
  window.StillSync?.owner(k).then(o => { if (o && selKey === k && $('ownBox')) $('ownBox').innerHTML = ownerBox(o); });
  if ($('pCheck')) $('pCheck').onclick = () => { newDraft(); draft.loc = {key: k, lat: p.lat, lon: p.lon, name: p.n || T.label, cc}; openCheckin(); };
  $('pVerify').onclick = () => openVerify(k);
  if (T.group === 'sleep' || T.group === 'view') commonsPhotos(p).then(ph => { const el = $('wph'); if (el && selKey === k && ph.length) el.innerHTML = ph.map(x => `<a href="${esc(x.page)}" target="_blank" rel="noopener"><img src="${esc(x.src)}" alt="Photo near this spot" loading="lazy"><small>${esc(x.by)} · ${esc(x.lic)}</small></a>`).join('') + '<p class="small muted">Photos taken near here, from Wikimedia Commons. They may not show the spot itself.</p>'; });
  sheet.querySelectorAll('[data-quick]').forEach(b => b.onclick = () => { const v = b.dataset.quick; if (v === 'changed') return openVerify(k); quickReport(p, v); });
  weather(p.lat, p.lon).then(w => { const el = $('wx'); if (!w || !el || selKey !== k) return; el.style.display = 'flex'; el.innerHTML = w; });
  if (isSleep) sky(p.lat, p.lon).then(w => { const el = $('sky'); if (!w || !el || selKey !== k) return; el.style.display = 'flex'; el.innerHTML = w; });
  $('pFav').onclick = () => { S.favs = fav ? S.favs.filter(x => x !== k) : [...S.favs, k]; save(); openPoi(k); };
}
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// Is this road usually closed in the given month (1-12)?
const closedIn = (w, m) => w[0] <= w[1] ? m >= w[0] && m <= w[1] : m >= w[0] || m <= w[1];
function winterNote(id, date = new Date()) {
  const w = C.WINTER[id]; if (!w) return '';
  const now = closedIn(w, date.getMonth() + 1), soon = !now && closedIn(w, (date.getMonth() + 1) % 12 + 1);
  return `<p class="small" style="margin:8px 0;${now || soon ? 'color:var(--bad);font-weight:600' : ''}">${now ? 'Usually closed for winter right now' : soon ? 'Usually closes for winter next month' : 'Closes for winter'}: typically ${MON[w[0] - 1]} to ${MON[w[1] - 1]}. <a href="${w[2]}" target="_blank" rel="noopener">Check road status</a> before you drive.</p>`;
}
function openLandmark(id) {
  const L = C.LM[id], qs = C.QUESTS.filter(q => q.ids.includes(id)), seen = ST.lmSeen.has(id);
  draft = null; setSel(L.lon, L.lat);
  openSheet(`<span class="tag" style="background:var(--gold);color:#1a1a1a">Quest landmark</span>${seen ? ' <span class="tag">Reached</span>' : ''}
    <h2 style="margin:10px 0 4px">${esc(L.name)}</h2><p class="muted small" style="margin:0 0 10px">${kmTxt(hav(here(), L))} away. Check in within 15 km to count it.</p>
    ${qs.map(q => `<p>Part of <b style="color:${q.color}">${esc(q.name)}</b>: ${esc(q.blurb)}</p>`).join('')}${winterNote(id)}
    <div class="row"><a class="btn" href="https://www.google.com/maps/dir/?api=1&destination=${L.lat},${L.lon}" target="_blank" rel="noopener">${ICON.nav} Navigate</a><button class="btn alt" id="lmNear">Sleep spots nearby</button></div>`);
  $('lmNear').onclick = () => { flyTo(L.lon, L.lat, 10); openTonight({lat: L.lat, lon: L.lon}); };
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
  return `<div class="fresh"><b style="font:600 24px Fredoka,system-ui,sans-serif;color:${col};min-width:48px;text-align:center">${q}</b><div><b>Stillspot score: better than ${Math.max(0, q - 1)}% of spots${q >= 85 || c >= 2 ? ' · Top spot' : ''}</b><br><span class="muted">${why.length ? why.map(w => `<span>${esc(w)}</span>`).join(', ') : 'Little is known yet. Verify it to raise the score.'}</span></div></div>`;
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
function writeNote(p) {
  openModal(`<h2>Note for other travellers</h2><p class="small muted" style="margin:4px 0 10px">${p.n ? `<b>${esc(p.n)}</b><br>` : ''}Tips that help: gate times, flat pitches, noise, how to pay, where the signal is.</p>
    <label for="nTx">Your note</label><textarea id="nTx" rows="3" maxlength="280" placeholder="Barrier closes at 22. Flattest spots by the lake."></textarea>
    <p class="small muted" style="margin:8px 0 0">Shared publicly with your traveller name and today's date, under an open licence. Don't include personal details. <a href="legal.html#share" target="_blank">How sharing works</a></p>
    <div class="row" style="margin-top:12px"><button class="btn" id="nOk">Share note</button><button class="btn alt" id="nNo">Cancel</button></div>`);
  $('nNo').onclick = closeModal;
  $('nOk').onclick = () => {
    const note = $('nTx').value.trim().replace(/\s+\n/g, '\n').slice(0, 280); if (note.length < 3) return toast('Write a few words first');
    const before = ST; S.tips = [...(S.tips || []).slice(-300), {k: p.k, t: Date.now(), note}]; save(); closeModal();
    posted(); window.StillSync?.addReport({spot_key: p.k, lat: p.lat, lon: p.lon, overnight: 'unsure', price: '', amount: '', quiet: 0, has: [], note, author: S.profile?.name || 'Traveller', lvl: ST.level});
    refresh(); renderHeader(); celebrate(before, ST, 'Note shared with other travellers'); openPoi(p.k);
  };
}

sheet.addEventListener('click', e => { if (e.target.closest('#pNote') && getPoi(selKey)) writeNote(getPoi(selKey)); });
sheet.addEventListener('click', e => { const b = e.target.closest('[data-flag]'); if (!b) return; flag(b.dataset.flag); b.closest('span, p')?.remove(); refreshPins(); });
// ----- help pins: travellers helping each other -----
const PINK = [['help', 'I need help', '#ff4d4d'], ['offer', 'I can help or share', '#7fd17a'], ['warning', 'Warning for others', '#ffb020'], ['meetup', 'Meet up', '#3aa0ff']];
const livePins = () => COMM.pins.concat(S.pins || []).filter(p => Date.parse(p.expires_at) > Date.now() && !flagged(p.id));
function refreshPins() { if (!mapReady || !map.getSource('pins')) return; map.getSource('pins').setData({type: 'FeatureCollection', features: livePins().map(p => ({type: 'Feature', properties: {id: p.id, kind: p.kind}, geometry: {type: 'Point', coordinates: [p.lon, p.lat]}}))}); }
const ago = t => { const m = Math.round((Date.now() - Date.parse(t)) / 60e3); return m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; };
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
  openSheet(`<h2>Help on the road</h2><p style="margin:6px 0 0"><b>In danger or hurt?</b> <a class="btn small" href="tel:112">Call 112</a></p><p class="small muted" style="margin:4px 0 8px">Ask for a hand, offer one, or warn others. Pins disappear after a day.${window.StillSync?.on ? '' : ' Community sharing switches on soon: your pins are kept and sent automatically when it does.'}</p>
    <ul class="list">${near.map(([p, d]) => { const K = PINK.find(x => x[0] === p.kind); return `<li><button data-pin="${esc(p.id)}"><i style="background:${K[2]}"></i><span><b>${esc(p.title)}</b><small>${K[1]} · ${esc(p.author || 'Traveller')} · ${ago(p.created_at)}</small></span><span class="km">${kmTxt(d)}</span></button></li>`; }).join('') || '<li class="muted" style="padding:10px 0">No pins within 150 km right now.</li>'}</ul>
    <h3 style="margin:16px 0 4px">Drop a pin</h3>
    <div class="seg" id="pk">${PINK.map(([k, l], i) => `<button data-v="${k}" class="${i ? '' : 'on'}">${l}</button>`).join('')}</div>
    <label for="pt">What's up?</label><input id="pt" maxlength="80" placeholder="Flat battery, need a jump start"><p class="small muted" style="margin:8px 0 0">Shared publicly with your traveller name, under an open licence. Don't include personal details. <a href="legal.html#share" target="_blank">How sharing works</a></p>
    <label for="pb">Details</label><textarea id="pb" rows="2" maxlength="300" placeholder="Silver Fiat Ducato at the lay-by. Have cables."></textarea>
    <label>How long should it show?</label><div class="seg" id="pd"><button data-v="6">6 hours</button><button data-v="24" class="on">1 day</button><button data-v="72">3 days</button></div>
    <div class="row" style="margin-top:14px"><button class="btn" id="pGo">${ICON.pin} Pin at my location</button><button class="btn alt" id="pPick">Pick on map</button></div>`);
  let kind = 'help', hrs = 24;
  $('pk').onclick = e => { const b = e.target.closest('button'); if (!b) return; kind = b.dataset.v; $('pk').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); };
  $('pd').onclick = e => { const b = e.target.closest('button'); if (!b) return; hrs = +b.dataset.v; $('pd').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); };
  sheet.querySelectorAll('[data-pin]').forEach(b => b.onclick = () => { const p = livePins().find(x => x.id === b.dataset.pin); flyTo(p.lon, p.lat, 12); openPin(p.id); });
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


// ----- chase the sun: sunshine forecast on a grid, best places and a 5-day sun trail -----
const sunState = {day: 0, radius: 400, grid: null, center: null};
async function sunGrid(c, radius) {
  const n = 9, pts = [], dLat = radius / 111, dLon = radius / (111 * Math.cos(c.lat * rad));
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const lat = c.lat - dLat + 2 * dLat * i / (n - 1), lon = c.lon - dLon + 2 * dLon * j / (n - 1); if (hav(c, {lat, lon}) <= radius * 1.05 && lat < 72 && lat > 34) pts.push({lat: +lat.toFixed(3), lon: +lon.toFixed(3)}); }
  const ds = await StillWx.daily(pts, 7), out = pts.map((p, i) => ({...p, d: ds[i]})).filter(p => p.d);
  if (!out.length) throw new Error('weather'); return out;
}
const sunOf = (p, d) => ({sun: (p.d.sunshine_duration[d] || 0) / 3600, rain: p.d.precipitation_sum[d] || 0, temp: p.d.temperature_2m_max[d], wind: p.d.wind_speed_10m_max[d]});
const sunScore = s => s.sun * 2 - s.rain * 1.5 - Math.max(0, s.wind - 10) + Math.min(s.temp, 24) * .15;
function drawSun() {
  if (!mapReady || !map.getSource('sun')) return; const g = sunState.grid || [];
  map.getSource('sun').setData({type: 'FeatureCollection', features: g.map(p => { const s = sunOf(p, sunState.day); return {type: 'Feature', properties: {h: Math.round(s.sun), r: s.rain}, geometry: {type: 'Point', coordinates: [p.lon, p.lat]}}; })});
}
async function openSun() {
  draft = null; setSel();
  const c = sunState.center || here(), st = sunState;
  const dayName = d => d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : new Date(Date.now() + d * 864e5).toLocaleDateString(undefined, {weekday: 'short', day: 'numeric'});
  const head = `<h2>Chase the sun</h2><p class="small muted" style="margin:4px 0 8px">Hours of sunshine forecast around ${me && c === me ? 'you' : 'the map centre'}. Yellow is sunny, grey is cloudy.</p>
    <div class="seg" id="sday">${[0, 1, 2, 3, 4, 5, 6].map(d => `<button data-v="${d}" class="${st.day === d ? 'on' : ''}">${dayName(d)}</button>`).join('')}</div>
    <label>Search within</label><div class="seg" id="srad">${[200, 400, 800].map(k => `<button data-v="${k}" class="${st.radius === k ? 'on' : ''}">${k} km</button>`).join('')}</div>`;
  openSheet(head + '<p class="muted">Fetching the forecast…</p>');
  if (!st.grid || !st.center || hav(st.center, c) > 30 || st.r0 !== st.radius) {
    try { st.grid = await sunGrid(c, st.radius); st.center = c; st.r0 = st.radius; } catch (e) { openSheet(head + '<p class="muted">The forecast could not be loaded right now. Check your connection and try again.</p>'); bindSun(); return; }
  }
  drawSun();
  const ranked = st.grid.map(p => [p, sunOf(p, st.day)]).sort((a, b) => sunScore(b[1]) - sunScore(a[1]));
  const hereS = ranked.slice().sort((a, b) => hav(c, a[0]) - hav(c, b[0]))[0];
  openSheet(head + `${hereS ? `<p class="small" style="margin:12px 0 0">Where you are: <b>${hereS[1].sun.toFixed(1)} h sun</b>, ${Math.round(hereS[1].temp)}°, ${hereS[1].rain ? hereS[1].rain.toFixed(1) + ' mm rain' : 'dry'}.</p>` : ''}
    <h3 style="margin:14px 0 4px">Sunniest places ${dayName(st.day).toLowerCase()}</h3>
    <ul class="list">${ranked.slice(0, 6).map(([p, s], i) => `<li><button data-sun="${i}"><i style="background:#ffd166"></i><span><b>${s.sun.toFixed(1)} h sun · ${Math.round(s.temp)}°</b><small>${esc(countryAt(p.lat, p.lon) || 'Sea or border')} · ${s.rain ? s.rain.toFixed(1) + ' mm rain' : 'dry'} · wind ${Math.round(s.wind)} m/s</small></span><span class="km">${kmTxt(hav(c, p))}</span></button></li>`).join('')}</ul>
    <div class="row" style="margin-top:12px"><button class="btn" id="strail">Plan a 5-day sun trail</button></div><div id="sout"></div>`);
  bindSun();
  sheet.querySelectorAll('[data-sun]').forEach(b => b.onclick = () => { const p = ranked[+b.dataset.sun][0]; flyTo(p.lon, p.lat, 8.5); openTonight({lat: p.lat, lon: p.lon}); });
  $('strail').onclick = () => {
    // greedy: each day move to the sunniest grid point within a comfortable day's drive
    let cur = c; const steps = [];
    for (let d = st.day; d < Math.min(7, st.day + 5); d++) {
      const opts = st.grid.filter(p => hav(cur, p) <= 300).map(p => [p, sunOf(p, d)]).sort((a, b) => (sunScore(b[1]) - hav(cur, b[0]) / 60) - (sunScore(a[1]) - hav(cur, a[0]) / 60));
      if (!opts.length) break; const [p, s] = opts[0]; steps.push({d, p, s, km: road(cur, p)}); cur = p;
    }
    if (mapReady) map.getSource('plan').setData({type: 'FeatureCollection', features: [{type: 'Feature', properties: {}, geometry: {type: 'LineString', coordinates: [[c.lon, c.lat], ...steps.map(x => [x.p.lon, x.p.lat])]}}]});
    $('sout').innerHTML = `<h3 style="margin:14px 0 4px">Your sun trail</h3><ul class="list">${steps.map((x, i) => `<li><button data-trail="${i}"><i style="background:#ffd166"></i><span><b>${dayName(x.d)}: ${x.s.sun.toFixed(1)} h sun, ${Math.round(x.s.temp)}°</b><small>${esc(countryAt(x.p.lat, x.p.lon) || '')} · drive about ${fmt(x.km)} km</small></span><span class="km">Sleep spots</span></button></li>`).join('')}</ul><p class="small muted">Forecasts beyond three days change often. Check again each morning.</p>`;
    $('sout').querySelectorAll('[data-trail]').forEach(b => b.onclick = () => { const p = steps[+b.dataset.trail].p; flyTo(p.lon, p.lat, 8.5); openTonight({lat: p.lat, lon: p.lon}); });
  };
}
function bindSun() {
  $('sday').onclick = e => { const b = e.target.closest('button'); if (!b) return; sunState.day = +b.dataset.v; openSun(); };
  $('srad').onclick = e => { const b = e.target.closest('button'); if (!b) return; sunState.radius = +b.dataset.v; sunState.grid = null; openSun(); };
}

// ----- weather (MET Norway via js/wx.js) -----
const wxCache = new Map();
async function weather(lat, lon) {
  const key = lat.toFixed(2) + ',' + lon.toFixed(2);
  if (!wxCache.has(key)) wxCache.set(key, StillWx.daily([{lat, lon}], 3).then(a => a[0] && {daily: a[0]}));
  const w = await wxCache.get(key); if (!w?.daily) return '';
  const d = w.daily, t = s => (s || '').slice(11, 16);
  const days = [0, 1, 2].map(i => `<span style="white-space:nowrap"><b>${i ? new Date(d.time[i] + 'T12:00').toLocaleDateString(document.documentElement.lang, {weekday: 'short'}) : 'Tonight'}</b> ${Math.round(d.temperature_2m_min[i])}…${Math.round(d.temperature_2m_max[i])}°, <span>${d.precipitation_sum[i] ? d.precipitation_sum[i].toFixed(1) + ' mm' : 'dry'}</span>, <span>wind ${Math.round(d.wind_speed_10m_max[i])} m/s</span></span>`);
  const gust = Math.round(Math.max(...(d.wind_gusts_10m_max || [0]).slice(0, 2))), windy = d.wind_speed_10m_max[0] >= 14 || gust >= 17, cold = d.temperature_2m_min[0] <= -15;
  const storm = gust >= 20 ? `<p style="margin:0 0 6px;color:var(--bad);font-weight:600">Storm warning: gusts up to ${gust} m/s in the next two days. Pick a sheltered spot, park nose into the wind, and keep the awning and roof closed.</p>` : '';
  return `<i style="background:${windy || cold ? 'var(--bad)' : 'var(--gold)'}"></i><div>${storm}${days.join('<br>')}<br><span class="muted"><span>Sun ${t(d.sunrise[0])}–${t(d.sunset[0])}</span>${windy ? ' · <span>strong wind, park sheltered</span>' : ''}${cold ? ' · <span>very cold night</span>' : ''}</span></div>`;
}

// ----- sky tonight: darkness, cloud, moon and aurora chance (MET Norway + NOAA Kp, both free) -----
let kpP = null;
const kpForecast = () => kpP ||= fetch('https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json').then(r => r.ok ? r.json() : []).then(rows => rows.map(r => Array.isArray(r) ? {t: r[0], kp: +r[1]} : {t: r.time_tag, kp: +r.kp}).filter(r => r.t && !isNaN(r.kp)).map(r => ({t: Date.parse(r.t.replace(' ', 'T') + (/Z|[+-]\d\d:?\d\d$/.test(r.t) ? '' : 'Z')), kp: r.kp}))).catch(() => []);
const moonLit = t => { const age = ((t / 864e5 - 10962.7604) % 29.530589 + 29.530589) % 29.530589; return (1 - Math.cos(2 * Math.PI * age / 29.530589)) / 2; };
// Rough equatorward edge of a visible aurora in northern Europe, in geographic latitude.
const auroraLat = kp => 67 - 2.1 * kp;
async function sky(lat, lon) {
  const [w, kp] = await Promise.all([StillWx.hourly(lat, lon), kpForecast()]);
  const h = w; if (!h) return '';
  const now = Date.now(), night = h.time.map((t, i) => ({t: Date.parse(t + 'Z'), c: h.cloud_cover[i], d: h.is_day[i]})).filter(x => !x.d && x.t > now - 36e5 && x.t < now + 22 * 36e5);
  const gap = night.findIndex((x, i) => i && x.t - night[i - 1].t > 36e5), dark = gap < 0 ? night : night.slice(0, gap); // first continuous night
  if (dark.length < 2) return `<i style="background:#9ec7ff"></i><div><b>Light night</b><br><span class="muted">The sun barely sets here now: no stars or aurora, but easy late arrivals.</span></div>`;
  const clear = dark.filter(x => x.c < 40).length / dark.length, moon = moonLit(dark[0].t + dark.length * 18e5);
  const kmax = Math.max(0, ...kp.filter(k => k.t >= dark[0].t - 3 * 36e5 && k.t <= dark.at(-1).t).map(k => k.kp)), edge = auroraLat(kmax);
  const hrs = t => new Date(t).toLocaleTimeString(undefined, {hour: '2-digit', minute: '2-digit'});
  const aur = !kp.length ? '' : lat >= edge + 2 ? 'likely overhead or high in the north' : lat >= edge - 1 ? 'possible low on the northern horizon' : '';
  const good = clear >= .6, tone = aur && good ? '#7cf2a0' : good ? 'var(--gold)' : 'var(--mute)';
  return `<i style="background:${tone}"></i><div><b>${aur && good ? 'Aurora chance tonight' : good ? 'Clear night for stars' : 'Cloudy night'}</b><br><span class="muted"><span>Dark ${hrs(dark[0].t)}–${hrs(dark.at(-1).t + 36e5)}</span> · <span>${Math.round(clear * 100)}% of it clear</span> · <span>moon ${Math.round(moon * 100)}% lit</span>${kp.length ? ` · Kp ${kmax.toFixed(1)}${aur ? `: <span>aurora ${aur}</span>` : ''}` : ''}</span></div>`;
}

// ----- route planner -----
let route = null; // {from,to,coords,km}
const DAYKM = [150, 250, 350, 450];
async function fetchRoute(...ps) {
  try {
    const ac = new AbortController(); setTimeout(() => ac.abort(), 12000);
    const pts = ps.map(p => (+p.lon).toFixed(3) + ',' + (+p.lat).toFixed(3)).join(';');
    const r = await fetch(API ? `${API}/route/${pts}` : `https://router.project-osrm.org/route/v1/driving/${pts}?overview=full&geometries=geojson`, {signal: ac.signal});
    const j = await r.json(); const rt = j.routes?.[0]; if (!rt) throw 0;
    return {coords: rt.geometry.coordinates, km: rt.distance / 1000, hours: rt.duration / 3600, exact: true};
  } catch (e) {
    const coords = [], n = 40; let km = 0;
    for (let k = 1; k < ps.length; k++) { const a = ps[k - 1], b = ps[k]; km += hav(a, b) * 1.3; for (let i = k > 1 ? 1 : 0; i <= n; i++) coords.push([a.lon + (b.lon - a.lon) * i / n, a.lat + (b.lat - a.lat) * i / n]); }
    return {coords, km, hours: km / 70, exact: false};
  }
}
// Saved trips: several trips, stops on the way and a start date, kept on this device.
const newTrip = () => ({id: uid(), from: null, via: [], to: null, day: 250, start: today()});
function tripName(st) { return st.to ? (st.from ? st.from.name.replace(/^My location$/, 'Here') + ' to ' : 'To ') + st.to.name : 'New trip'; }
function saveTrip(st) {
  const {plan, stops, ahead, ...keep} = st; S.trips = (S.trips || []).filter(x => x.id !== st.id);
  if (st.from || st.to) S.trips.unshift(keep); S.trips = S.trips.slice(0, 12); S.tripId = st.id; save();
}
function placeSearch(q) {
  const ql = q.trim().toLowerCase(); if (ql.length < 2) return [];
  const out = Object.values(C.LM).filter(L => L.name.toLowerCase().includes(ql)).map(L => ({name: L.name, lat: L.lat, lon: L.lon, kind: 'Quest landmark'}));
  for (const p of POI.values()) { if (out.length > 25) break; if (p.n && C.TYPES[p.t]?.group === 'sleep' && p.n.toLowerCase().includes(ql)) out.push({name: p.n, lat: p.lat, lon: p.lon, kind: C.TYPES[p.t].label}); }
  return out.slice(0, 25);
}
function openRoute() {
  draft = null; setSel();
  const st = route || (S.trips || []).find(x => x.id === S.tripId) || newTrip();
  st.via ||= []; st.start ||= today(); st.id ||= uid(); route = st;
  const loc = x => x ? `<b>${esc(x.name)}</b>` : '<span class="muted">Not set</span>';
  const trips = (S.trips || []).filter(x => x.id !== st.id);
  openSheet(`<h2>Plan a trip</h2>${trips.length || st.from || st.to ? `<div class="row" style="margin:6px 0"><select id="rtrip" aria-label="Saved trips" style="flex:1"><option value="${esc(st.id)}">${esc(tripName(st))}</option>${trips.map(x => `<option value="${esc(x.id)}">${esc(tripName(x))}</option>`).join('')}</select><button class="btn small alt" id="rnew">New trip</button></div>` : ''}<p class="small muted" style="margin:4px 0 8px">The best place to sleep each night, sights and water stops on the way, and the weather for every night.</p>
    <label>From</label><div class="row" style="justify-content:space-between"><span>${loc(st.from)}</span><span class="row"><button class="btn small alt" data-set="from" data-how="me">My location</button><button class="btn small ghost" data-set="from" data-how="pick">Pick on map</button></span></div>
    ${st.via.length ? `<label>Stops on the way</label>${st.via.map((v, i) => `<div class="row" style="justify-content:space-between"><span>${i + 1}. ${esc(v.name)}</span><button class="btn small ghost" data-unvia="${i}" aria-label="Remove ${esc(v.name)}">Remove</button></div>`).join('')}` : ''}
    <label for="rq">To</label><div class="row" style="justify-content:space-between"><span>${loc(st.to)}</span><button class="btn small ghost" data-set="to" data-how="pick">Pick on map</button></div>
    ${st.to ? `<div class="seg" id="rmode"><button data-v="to" class="${st.mode !== 'via' ? 'on' : ''}">Search sets destination</button><button data-v="via" class="${st.mode === 'via' ? 'on' : ''}">Add a stop on the way</button></div>` : ''}
    <input id="rq" placeholder="Where to? e.g. Provence, Lofoten, Montpellier" autocomplete="off" style="margin-top:8px"><div class="results" id="rres"></div>
    <label for="rstart">Start date</label><input id="rstart" type="date" value="${esc(st.start)}" min="${today()}">
    <label>Driving per day</label><div class="seg" id="rday">${DAYKM.map(k => `<button data-v="${k}" class="${st.day === k ? 'on' : ''}">${k} km</button>`).join('')}</div>
    <div class="row" style="margin-top:14px"><button class="btn" id="rgo" ${st.from && st.to ? '' : 'disabled'}>Plan my trip</button>${st.plan ? '<button class="btn ghost" id="rclr">Clear route</button>' : ''}</div>
    <div id="rout">${st.plan ? st.plan : ''}</div>`);
  sheet.querySelectorAll('[data-set]').forEach(b => b.onclick = () => {
    const which = b.dataset.set;
    if (b.dataset.how === 'me') return locate(m => { st[which] = {name: 'My location', lat: m.lat, lon: m.lon}; st.plan = null; saveTrip(st); openRoute(); });
    startPick(which === 'from' ? 'Tap where you start' : 'Tap where you are going', (lat, lon) => { st[which] = {name: `${lat.toFixed(3)}, ${lon.toFixed(3)}`, lat, lon}; const cc = countryAt(lat, lon); if (cc) st[which].name = 'Point in ' + cc; st.plan = null; saveTrip(st); openRoute(); });
  });
  let rqT; const pick = r => { $('rres').innerHTML = r.map((x, i) => `<button data-i="${i}"><span>${esc(x.name)}</span><span class="small muted">${esc(x.kind)}</span></button>`).join(''); $('rres').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; const x = r[+b.dataset.i], pt = {name: x.name, lat: x.lat, lon: x.lon}; if (st.mode === 'via' && st.to) (st.via = st.via || []).push(pt); else st.to = pt; if (!st.from) st.from = me ? {name: 'My location', lat: me.lat, lon: me.lon} : (ST.last ? {name: ST.last.name, lat: ST.last.lat, lon: ST.last.lon} : null); st.plan = null; saveTrip(st); openRoute(); }; };
  // Any town, region or address in the world via Photon (free OpenStreetMap geocoder, through our server), after our own landmarks and spots.
  $('rq').oninput = e => { const q = e.target.value.trim(), local = placeSearch(q); pick(local); clearTimeout(rqT); if (q.length < 3) return; rqT = setTimeout(() => fetch(API ? `${API}/geo?q=${encodeURIComponent(q)}` : `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=6`).then(r => r.json()).then(j => { if ($('rq')?.value.trim() !== q) return; pick([...j.features.map(f => ({name: [f.properties.name, f.properties.state, f.properties.country].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join(', '), lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], kind: f.properties.type || 'Place'})), ...local].slice(0, 25)); }).catch(() => {}), 350); };
  $('rday').onclick = e => { const b = e.target.closest('button'); if (!b) return; st.day = +b.dataset.v; st.plan = null; saveTrip(st); openRoute(); };
  $('rstart').onchange = e => { st.start = e.target.value || today(); st.plan = null; saveTrip(st); openRoute(); };
  if ($('rmode')) $('rmode').onclick = e => { const b = e.target.closest('button'); if (b) { st.mode = b.dataset.v; openRoute(); } };
  sheet.querySelectorAll('[data-unvia]').forEach(b => b.onclick = () => { st.via.splice(+b.dataset.unvia, 1); st.plan = null; saveTrip(st); openRoute(); });
  if ($('rtrip')) $('rtrip').onchange = e => { const x = S.trips.find(y => y.id === e.target.value); if (x) { route = {...x}; S.tripId = x.id; save(); if (mapReady) map.getSource('plan').setData({type: 'FeatureCollection', features: []}); openRoute(); } };
  if ($('rnew')) $('rnew').onclick = () => { route = newTrip(); if (mapReady) map.getSource('plan').setData({type: 'FeatureCollection', features: []}); openRoute(); };
  if ($('rclr')) $('rclr').onclick = () => { route = null; if (mapReady) map.getSource('plan').setData({type: 'FeatureCollection', features: []}); openRoute(); };
  $('rgo').onclick = () => planRoute(st);
  bindPlanList();
}
function bindPlanList() { sheet.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { const p = getPoi(b.dataset.k); if (p) { flyTo(p.lon, p.lat, 12); openPoi(p.k); } }); if ($('rahead')) $('rahead').onclick = () => locate(openAhead, () => openAhead(null)); if ($('rre')) $('rre').onclick = () => locate(m => { route.from = {name: 'My location', lat: m.lat, lon: m.lon}; openRoute(); planRoute(route); }); }
// Along-route finder: the next services ahead of you on the planned route, by road distance.
const AHEAD = [['Drinking water', p => p.t === 'water' || YES.has(p.g?.drinking_water) && p.t !== 'camp', 3], ['Dump station', p => p.t === 'dump' || YES.has(p.g?.sanitary_dump_station), 5], ['LPG', p => p.t === 'lpg', 4], ['Fuel', p => p.t === 'fuel', 2], ['Toilet', p => p.t === 'wc', 2]];
function openAhead(pos) {
  const r5 = route?.ahead; if (!r5?.length) return;
  const d2 = (a, b) => { const x = (b.lon - a.lon) * Math.cos(a.lat * rad), y = b.lat - a.lat; return Math.sqrt(x * x + y * y) * 111; };
  let i0 = 0; if (pos) { let best = 1e9; r5.forEach((q, i) => { const d = d2(q, pos); if (d < best) { best = d; i0 = i; } }); if (best > 30) i0 = 0; }
  const myKm = r5[i0].km, rest = r5.slice(i0), all = [...POI.values(), ...userPois()];
  const rows = AHEAD.map(([label, test, maxOff]) => {
    const hits = [];
    for (const p of all) { if (!test(p) || closedNow(p)) continue; let b = null; for (const q of rest) { if (Math.abs(q.lat - p.lat) > maxOff / 111) continue; const d = d2(q, p); if (d <= maxOff && (!b || d < b.off)) b = {off: d, km: q.km - myKm}; } if (b) hits.push({p, ...b}); }
    hits.sort((a, b) => a.km - b.km);
    return `<h3 style="margin:14px 0 4px">${label}</h3>` + (hits.length ? `<ul class="list">${hits.slice(0, 2).map(h => `<li><button data-k="${esc(h.p.k)}"><i style="background:${C.TYPES[h.p.t].color}"></i><span><b>${esc(h.p.n || C.TYPES[h.p.t].label)}</b><small>${kmTxt(h.off)} off the road${h.p.t === 'wc' && stepFree(h.p.g || {}, h.p) ? ' · step-free' : ''}</small></span><span class="km">${kmTxt(h.km)} ahead</span></button></li>`).join('')}</ul>` : '<p class="small muted" style="margin:0">None found near the route.</p>');
  });
  openSheet(`<h2>Ahead on your route</h2><p class="small muted" style="margin:4px 0 0">${pos && i0 ? 'From where you are now' : 'From the start of the trip'}, ${kmTxt(r5.at(-1).km - myKm)} to go. Distances are along the road.</p>${rows.join('')}<div class="row" style="margin-top:14px"><button class="btn alt" id="aBack">Back to the trip</button></div>`);
  sheet.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { const p = getPoi(b.dataset.k); if (p) { flyTo(p.lon, p.lat, 13); openPoi(p.k); } });
  $('aBack').onclick = openRoute;
}
async function planRoute(st) {
    $('rout').innerHTML = '<p class="muted">Routing and searching for spots…</p>';
  const rt = await fetchRoute(st.from, ...(st.via || []), st.to); saveTrip(st);
  if (mapReady) { map.getSource('plan').setData({type: 'FeatureCollection', features: [{type: 'Feature', properties: {}, geometry: {type: 'LineString', coordinates: rt.coords}}]}); const b = rt.coords.reduce((bb, c) => bb.extend(c), new maplibregl.LngLatBounds(rt.coords[0], rt.coords[0])); map.fitBounds(b, {padding: 60, duration: reduced() ? 0 : 900}); }
  // cumulative distance along the line
  const pts = rt.coords.map(([lon, lat]) => ({lon, lat})); const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + hav(pts[i - 1], pts[i]));
  const total = cum.at(-1) || 1, scale = rt.km / total;
  const tilesNeeded = new Set(); pts.forEach((p, i) => { if (i % 3 === 0 || i === pts.length - 1) tilesNeeded.add(Math.floor(p.lat) + '_' + Math.floor(p.lon)); });
  await Promise.all([...tilesNeeded].slice(0, 60).map(id => { const [a, o] = id.split('_').map(Number); return loadTile(a, o); })); refreshDetail();
  const at = km => { const t = km / scale; let i = cum.findIndex(c => c >= t); if (i < 0) i = pts.length - 1; return pts[i]; };
  // Trip autopilot: each night is the best-rated spot in a window around the day's target, not the nearest one.
  const route5 = []; for (let i = 0, last = -9; i < pts.length; i++) if (cum[i] * scale - last >= 4 || i === pts.length - 1) { last = cum[i] * scale; route5.push({...pts[i], km: last}); }
  st.ahead = route5;
  const fast = (a, b) => { const x = (b.lon - a.lon) * Math.cos(a.lat * rad), y = b.lat - a.lat; return Math.sqrt(x * x + y * y) * 111; };
  const onRoute = (p, maxOff) => { let best = null; for (const q of route5) { if (Math.abs(q.lat - p.lat) > maxOff / 111) continue; const d = fast(q, p); if (d <= maxOff && (!best || d < best.off)) best = {km: q.km, off: d}; } return best; };
  const mon = new Date(st.start || Date.now()).getMonth();
  const near = (grp, maxOff) => [...POI.values(), ...userPois()].filter(p => grp(p)).map(p => ({p, ...onRoute(p, maxOff)})).filter(x => x.km != null);
  const sleepers = near(p => C.TYPES[p.t]?.group === 'sleep', 12), sights = near(p => p.t === 'view' && p.n, 4), dumps = near(p => (p.t === 'dump' || YES.has(p.g?.sanitary_dump_station)) && !closedNow(p, mon), 4);
  const score = x => { const p = x.p, g = p.g || {}, ov = overnightOf(p); let s = (p.q || 0) * .6 + communityOk(p.k) * 10 + freshOf(p)[2] - x.off * 1.5; if (ov === 'yes') s += 25; if (ov === 'day') s -= 80; if (noFit(p)) s -= 200; const o = openIn(p, mon); if (o === 0 && !communityOk(p.k)) s -= 150; else if (o === -1) s -= 20; else if (allYear(p) && (mon >= 10 || mon <= 2)) s += 6; if (g.fee === 'no') s += 5; if (YES.has(g.sanitary_dump_station)) s += 4; if (YES.has(g.drinking_water)) s += 3; if (g._scenic) s += 8; if (S.favs.includes(p.k) || p.mine) s += 15; return s; };
  const stops = []; let pos = 0, sinceDump = 0;
  while (pos < rt.km - st.day * .35 && stops.length < 30) {
    const last = rt.km - pos <= st.day * 1.15, lo = last ? rt.km - 15 : pos + st.day * .75, hi = last ? rt.km + 1 : pos + st.day * 1.1, target = last ? rt.km : pos + st.day;
    const opts = sleepers.filter(x => x.km >= lo && x.km <= hi).map(x => [x, score(x) - Math.abs(x.km - target) * .08]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
    const end = opts[0]?.km ?? Math.min(rt.km, target), seg = x => x.km > pos && x.km <= end;
    const sight = sights.filter(seg).sort((a, b) => (b.p.q || 0) + (b.p.n ? 20 : 0) - a.off * 5 - ((a.p.q || 0) + (a.p.n ? 20 : 0) - b.off * 5))[0];
    const stopDump = opts[0] && YES.has(opts[0].p.g?.sanitary_dump_station); sinceDump = stopDump ? 0 : sinceDump + 1;
    const dump = sinceDump >= 2 ? dumps.filter(seg).sort((a, b) => a.off - b.off)[0] : null; if (dump) sinceDump = 0;
    stops.push({from: pos, km: end, opts: opts.slice(0, 3), sight, dump, pt: opts[0]?.p || at(end), hrs: rt.hours * (end - pos) / rt.km}); pos = end;
  }
  if (!stops.length || stops.at(-1).km < rt.km - 20) stops.push({from: pos, km: rt.km, opts: [], pt: st.to, hrs: rt.hours * (rt.km - pos) / rt.km});
  const days = stops.length;
  // Weather and sunset for every night, in one free call.
  const off = Math.max(0, Math.round((Date.parse(st.start || today()) - Date.parse(today())) / 864e5));
  let wx = null; if (off + 1 <= 16) wx = (await StillWx.daily(stops.map(x => x.pt), Math.min(16, off + days))).map(d => d && {daily: d});
  const item = (p, sub, off) => `<li><button data-k="${esc(p.k)}"><i style="background:${C.TYPES[p.t].color}"></i><span><b>${esc(p.n || 'Unnamed ' + C.TYPES[p.t].label.toLowerCase())}</b><small>${sub}</small></span><span class="km">${kmTxt(off)} off</span></button></li>`;
  const rows = stops.map((x, i) => {
    const d = wx?.[i]?.daily, j = off + i, w = d && j < d.time.length ? {sun: d.sunshine_duration[j] / 3600, rain: d.precipitation_sum[j], tmin: d.temperature_2m_min[j], gust: d.wind_gusts_10m_max[j], set: d.sunset[j]?.slice(11, 16), date: d.time[j]} : null;
    const arrive = 9 + x.hrs * 1.15 + Math.floor(x.hrs / 2) * .5, [sh, sm] = (w?.set || '23:59').split(':').map(Number), dark = arrive > sh + sm / 60;
    const p = x.opts[0]?.p, ov = p ? overnightOf(p) : '';
    return `<h3 style="margin:16px 0 4px">${i === days - 1 ? 'Arrive' : 'Night ' + (i + 1)} · ${fmt(x.km - x.from)} km, about ${x.hrs.toFixed(1)} h</h3>
      ${x.opts.length ? `<ul class="list">${x.opts.map((o, j) => item(o.p, `${j ? 'Alternative' : 'Best pick'} · ${esc(C.TYPES[o.p.t].label)}${overnightOf(o.p) === 'yes' ? ' · overnight OK' : ''}${o.p.g?.fee === 'no' ? ' · free' : ''}${o.p.q ? ' · score ' + o.p.q : ''}`, o.off)).join('')}</ul>` : i === days - 1 ? '' : '<p class="small muted">No sleep spot found near this stretch. Add one when you find it.</p>'}
      ${x.sight ? `<p class="small" style="margin:6px 0 0">On the way: <button class="linkbtn" data-k="${esc(x.sight.p.k)}">${esc(x.sight.p.n || 'Viewpoint')}</button>, ${kmTxt(x.sight.off)} off the road</p>` : ''}
      ${(sg => sg ? `<p class="small" style="margin:6px 0 0"><span>${SIGTXT[sg.sig]}</span>${sg.op ? ` (${esc(sg.op)})` : ''}</p>` : '')(x.opts[0] && sigOf(x.opts[0].p))}
      ${x.dump ? `<p class="small" style="margin:6px 0 0">Water and dump: <button class="linkbtn" data-k="${esc(x.dump.p.k)}">${esc(x.dump.p.n || 'Dump station')}</button></p>` : ''}
      ${w ? `<p class="small muted" style="margin:6px 0 0">${w.sun.toFixed(0)} h sun, ${w.rain ? w.rain.toFixed(1) + ' mm rain' : 'dry'}, night ${Math.round(w.tmin)}°${w.gust >= 17 ? `, <b style="color:var(--bad)">gusts ${Math.round(w.gust)} m/s</b>` : ''} · sunset ${w.set}${dark ? ` · <b style="color:var(--bad)">you'd arrive after dark if you leave at 9</b>` : ''}</p>` : ''}`;
  });
  st.stops = stops.map(x => x.opts[0]?.p.k).filter(Boolean);
  st.plan = `<div class="card" style="margin-top:14px;padding:12px"><b>${fmt(rt.km)} km · about ${rt.hours.toFixed(1)} h driving · ${days} day${days > 1 ? 's' : ''}</b><br><span class="small muted">Fuel about ${fmt(rt.km * S.settings.l100 / 100 * S.settings.fuel)} ${esc(S.settings.cur)} at ${S.settings.l100} L/100 km.${rt.exact ? ' Road route by OSRM.' : ' Road routing was unavailable, so this is a straight-line estimate.'}</span></div>` + rows.join('');
  // Stickers, vignettes and tolls for every country the route crosses.
  const crossed = [...new Set(route5.filter((q, i) => i % 6 === 0 || i === route5.length - 1).map(q => countryAt(q.lat, q.lon)).filter(c => C.ROAD[c]))];
  if (crossed.length) st.plan += `<div class="card" style="margin-top:14px;padding:12px"><b>Stickers, vignettes and tolls</b>${crossed.map(c => `<p class="small" style="margin:6px 0 0"><b>${esc(c)}:</b> ${esc(C.ROAD[c][0])} <a href="${C.ROAD[c][1]}" target="_blank" rel="noopener">Official site</a></p>`).join('')}</div>`;
  // Mountain passes on the way that are usually closed in the month you start.
  const m = mon + 1, shut = Object.keys(C.WINTER).filter(id => closedIn(C.WINTER[id], m) && pts.some((q, i) => i % 5 === 0 && hav(q, C.LM[id]) < 8));
  if (shut.length) st.plan = `<p style="color:var(--bad);font-weight:600;margin:12px 0 0">This route may cross ${shut.map(id => esc(C.LM[id].name)).join(', ')}, usually closed in ${MON[m - 1]}. Check road status before you go; the road planner does not know about winter closures.</p>` + st.plan;
  st.plan += `<div class="row" style="margin-top:14px"><button class="btn" id="rahead">Next water, dump, LPG and fuel ahead</button><button class="btn alt" id="rre">Replan from where I am now</button></div><p class="small muted">Plans use spot scores, traveller checks, your van size and the forecast. Replan each morning: it adapts to weather and new checks.</p>`;
  $('rout').innerHTML = st.plan; bindPlanList();
}

function quickReport(p, v) {
  const before = ST, rec = {overnight: v === 'yes' ? 'yes' : 'no', price: '', amount: '', quiet: 0, has: [], note: v === 'no' ? 'Closed or no overnight' : '', t: Date.now(), date: today(), sparse: sparseAt(p)};
  (S.reports[p.k] ||= []).push(rec); save();
  posted(); window.StillSync?.addReport({spot_key: p.k, lat: p.lat, lon: p.lon, overnight: rec.overnight, price: '', amount: '', quiet: 0, has: [], note: rec.note, author: S.profile?.name || 'Traveller', lvl: ST.level});
  refresh(); renderHeader(); refreshDetail(); celebrate(before, ST, v === 'yes' ? 'Confirmed for other travellers' : 'Warning saved for other travellers'); openPoi(p.k);
}

// ----- tonight list -----
// Mobile signal at a spot: the newest traveller report that rated it, within a year. {sig: 0-2, op} or null.
function sigOf(p) {
  const mine = (S.reports[p.k] || []).filter(r => r.sig != null && r.sig !== '').map(r => ({sig: +r.sig, op: r.op, t: r.t}));
  const theirs = (COMM.reports.get(p.k) || []).filter(r => r.sig != null && !flagged(r.id)).map(r => ({sig: r.sig, op: r.op, t: Date.parse(r.created_at)}));
  const r = [...mine, ...theirs].filter(r => Date.now() - r.t < 365 * 864e5).sort((a, b) => b.t - a.t)[0];
  return r || null;
}
const SIGTXT = ['Signal: none', 'Signal: weak', 'Signal: good'];
const KIDTXT = {p: 'playground nearby', s: 'swimming nearby', ps: 'playground and swimming nearby'};
const TFILTERS = [['free', 'Free', g => g.fee === 'no'], ['dump', 'Dump', g => YES.has(g.sanitary_dump_station)], ['shower', 'Showers', g => YES.has(g.shower)], ['power', 'Power', g => YES.has(g.power_supply) || /^\d/.test(g.power_supply || '')], ['dog', 'Dogs OK', g => YES.has(g.dog) || g.dog === 'leashed'], ['mh', 'Motorhomes OK', g => YES.has(g.motorhome) || YES.has(g.caravans)], ['acc', 'Step-free', stepFree], ['sig', 'Good signal', (g, p) => sigOf(p)?.sig === 2], ['kids', 'Families', g => !!g._kid]];
// Step-free: OpenStreetMap says wheelchair yes/limited, or a traveller ticked Step-free in a check.
function stepFree(g, p) { return YES.has(g.wheelchair) || g.wheelchair === 'limited' || !!p && [...(COMM.reports.get(p.k) || []), ...(S.reports[p.k] || [])].some(r => r.has?.includes('Step-free')); }
let tf = new Set(), tbest = false;
async function openTonight(at) {
  const c = at || here(); draft = null; selKey = null; setSel();
  openSheet(`<h2>Sleep spots near ${at ? 'there' : me && c === me ? 'you' : 'here'}</h2><p class="small muted" style="margin:4px 0 8px">Loading places…</p>`);
  await loadAround(c.lat, c.lon, 1);
  const near = [...POI.values(), ...userPois()].filter(p => C.TYPES[p.t]?.group === 'sleep' && overnightOf(p) !== 'day' && hav(c, p) <= 80);
  const all = near.filter(p => !noFit(p)).map(p => [p, hav(c, p)]), tooBig = near.length - all.length;
  const fl = TFILTERS.filter(f => tf.has(f[0])), mon = new Date().getMonth();
  const winter = mon >= 10 || mon <= 2, sea = p => closedNow(p) ? 500 : openIn(p) === -1 ? 15 : winter && allYear(p) ? -8 : 0;
  const list = all.filter(([p]) => fl.every(f => f[2](p.g || {}, p)) && (!tbest || isTop(p))).sort((a, b) => tbest ? ((b[0].q || 0) + freshOf(b[0])[2] - b[1] * 1.5 - sea(b[0])) - ((a[0].q || 0) + freshOf(a[0])[2] - a[1] * 1.5 - sea(a[0])) : (a[1] - freshOf(a[0])[2] / 6 + sea(a[0])) - (b[1] - freshOf(b[0])[2] / 6 + sea(b[0]))).slice(0, 50);
  // An empty list says which single filter to turn off, and how many places that brings back.
  const ok = (p, skip) => fl.every(f => f === skip || f[2](p.g || {}, p)) && (skip === 'best' || !tbest || isTop(p));
  const relax = list.length ? [] : [...fl, ...(tbest ? ['best'] : [])].map(f => [f === 'best' ? 'best' : f[0], f === 'best' ? 'Top spots' : f[1], all.filter(([p]) => ok(p, f)).length]).filter(x => x[2]);
  if (!list.length && fl.length + tbest > 1 && all.length) relax.push(['all', 'All filters', all.length]);
  const cc = countryAt(c.lat, c.lon); window.StillMetrics?.country(cc); if (!list.length) window.StillMetrics?.hit('tonight-empty');
  openSheet(`<h2>Sleep spots near ${at ? 'there' : me && c === me ? 'you' : 'here'}</h2><p class="small muted" style="margin:4px 0 8px"><span>${all.length} within 80 km${cc ? ' in ' + esc(cc) + ' and around' : ''}.</span> ${me ? '' : '<span>Tap the location button to search around you.</span>'}</p>
    <div class="seg" id="tfil"><button data-f="best" class="${tbest ? 'on' : ''}" aria-pressed="${tbest}">Top spots</button>${TFILTERS.map(([id, l]) => `<button data-f="${id}" class="${tf.has(id) ? 'on' : ''}" aria-pressed="${tf.has(id)}">${l}</button>`).join('')}</div>
    ${cc && C.RULES[cc] ? `<p class="small" style="margin:10px 0 0"><b>${esc(cc)}:</b> ${esc(C.RULES[cc].short)}</p>` : ''}
    <ul class="list">${list.map(([p, d]) => { const T = C.TYPES[p.t]; const fs = [p.g?.fee === 'no' ? 'free' : p.g?.fee === 'yes' ? 'paid' : '', YES.has(p.g?.sanitary_dump_station) ? 'dump' : '', YES.has(p.g?.shower) ? 'showers' : '', stepFree(p.g || {}, p) ? 'step-free' : '', S.reports[p.k] ? 'verified by you' : '', closedNow(p) ? 'likely closed now' : winter && allYear(p) ? 'open all year' : '', communityOk(p.k) ? communityOk(p.k) + ' recent OK' : '', freshOf(p)[2] ? freshOf(p)[0].toLowerCase() : ''].filter(Boolean).map(x => `<span>${x}</span>`).join(' · '); return `<li><button data-k="${esc(p.k)}"><i style="background:${T.color}"></i><span><b>${isTop(p) ? '<span style="color:var(--gold)">★</span> ' : ''}${esc(p.n || 'Unnamed ' + T.label.toLowerCase())}${p.q ? ` <span class="small" style="color:var(--gold)">${p.q}</span>` : ''}</b><small>${esc(T.label)}${fs ? ' · ' + fs : ''}</small></span><span class="km">${kmTxt(d)}</span></button></li>`; }).join('') || '<li class="muted" style="padding:12px 0">' + (relax.length ? `No place matches every filter. Turn one off:<div class="seg" id="relax" style="margin-top:8px">${relax.map(([f, l, n]) => `<button data-f="${f}">${esc(l)} <span>· ${n}</span></button>`).join('')}</div>` : 'Nothing matches. Remove a filter, or add a spot you know.') + '</li>'}</ul>${tooBig ? `<p class="small muted">${tooBig} more are hidden because their length or height limit is below your vehicle.</p>` : ''}<p class="small muted">Missing something? <button class="link" id="tfb">Tell us</button></p>`);
  $('tfb').onclick = () => feedback('tonight');
  if ($('relax')) $('relax').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.f === 'best' || b.dataset.f === 'all') tbest = false; if (b.dataset.f === 'all') tf.clear(); else tf.delete(b.dataset.f); openTonight(at); };
  $('tfil').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.f === 'best') tbest = !tbest; else tf.has(b.dataset.f) ? tf.delete(b.dataset.f) : tf.add(b.dataset.f); openTonight(at); };
  sheet.querySelector('.list').onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; const p = getPoi(b.dataset.k); flyTo(p.lon, p.lat, 13); openPoi(p.k); };
}

// ----- verify -----
const HAS = ['Water', 'Toilets', 'Dump', 'Power', 'Showers', 'Bins', 'Wi-Fi', 'Step-free'];
function openVerify(k) {
  const p = getPoi(k); if (!p) return; const T = C.TYPES[p.t];
  const v = {overnight: T.group === 'sleep' ? '' : 'na', price: '', amount: '', quiet: 0, has: [], note: ''};
  const last = (S.reports[k] || []).at(-1), recent = last && Date.now() - last.t < 30 * 864e5;
  openSheet(`<h2>Verify this ${esc(T.label.toLowerCase())}</h2><p class="small muted" style="margin:4px 0 0">${esc(p.n || '')} · What did you see today? ${recent ? 'You verified it recently, so this one earns +5 XP.' : sparseAt(p) ? 'Few fresh checks around here, so this one earns double: +120 XP.' : 'Earns +60 XP.'}</p>
    ${T.group === 'sleep' ? `<label>Can you stay overnight here?</label><div class="seg" data-q="overnight"><button data-v="yes">Yes</button><button data-v="no">No</button><button data-v="unsure">Not sure</button></div>
    <label>Price per night</label><div class="seg" data-q="price"><button data-v="free">Free</button><button data-v="paid">Paid</button></div><input id="vAmt" type="number" min="0" placeholder="Amount in ${esc(S.settings.cur)} (optional)" style="margin-top:8px">
    <label>How quiet was it?</label><div class="seg" data-q="quiet">${[1, 2, 3, 4, 5].map(n => `<button data-v="${n}">${n}</button>`).join('')}</div>` : `<label>Is it working and open?</label><div class="seg" data-q="overnight"><button data-v="yes">Yes</button><button data-v="no">No</button><button data-v="unsure">Not sure</button></div>`}
    <label>What is here?</label><div class="seg" data-q="has" data-multi="1">${HAS.map(h => `<button data-v="${h}">${h}</button>`).join('')}</div>
    ${T.group === 'sleep' ? `<label>Mobile signal here?</label><div class="seg" data-q="sig"><button data-v="0">None</button><button data-v="1">Weak</button><button data-v="2">Good, can stream</button></div>
    <input id="vOp" maxlength="20" placeholder="Network, e.g. Telia, Telenor, Elisa (optional)" style="margin-top:8px" list="ops"><datalist id="ops">${['Telia', 'Tele2', 'Telenor', 'Tre', 'Ice', 'Elisa', 'DNA', 'TDC', 'Vodafone', 'Orange', 'O2', 'Starlink'].map(o => `<option>${o}</option>`).join('')}</datalist>` : ''}
    ${T.group === 'sleep' ? `<label>Measure it with your phone <span class="muted">(optional)</span></label><div class="row"><button class="btn small alt" id="mLvl">Phone flat, top to the front: level</button><button class="btn small alt" id="mDb">Listen 4 s: noise</button></div><p class="small muted" id="mOut" style="margin:6px 0 0"></p>` : ''}
    <label for="vNote">Anything others should know?</label><textarea id="vNote" rows="2" maxlength="300" placeholder="Gate closes at 22, flat spots by the lake"></textarea><p class="small muted" style="margin:8px 0 0">Shared publicly with your traveller name, under an open licence. Don't include personal details. <a href="legal.html#share" target="_blank">How sharing works</a></p>
    <div class="row" style="margin-top:14px"><button class="btn" id="vSave">Send verification</button><button class="btn alt" data-close>Cancel</button></div>
    <p class="small muted">Shared with every traveller under your name, and kept on this device.</p>`);
  sheet.querySelectorAll('.seg[data-q]').forEach(sg => sg.onclick = e => { const b = e.target.closest('button'); if (!b) return; const q = sg.dataset.q; if (sg.dataset.multi) { b.classList.toggle('on'); v.has = [...sg.querySelectorAll('.on')].map(x => x.dataset.v); } else { sg.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); v[q] = q === 'quiet' ? +b.dataset.v : b.dataset.v; } });
  const mShow = () => { $('mOut').textContent = [v.tilt != null && `Slope ${v.tilt}°${v.lvl || ''}`, v.db != null && `${v.db} dB, ${dbWord(v.db)}`].filter(Boolean).join(' · '); };
  if ($('mLvl')) $('mLvl').onclick = async () => { $('mOut').textContent = 'Hold still…'; try { const m = await measureLevel(); v.tilt = m.tilt; v.lvl = m.tilt < 1 ? ', level' : `: raise the ${m.b > 0 ? 'rear' : 'front'} about ${m.front} cm${m.side > 2 ? ` and the ${m.g > 0 ? 'right' : 'left'} side ${m.side} cm` : ''}`; mShow(); } catch (e) { $('mOut').textContent = e.message; } };
  if ($('mDb')) $('mDb').onclick = async () => { $('mOut').textContent = 'Listening… nothing is recorded or sent, only the level.'; try { v.db = await measureNoise(); mShow(); } catch (e) { $('mOut').textContent = 'Microphone not available'; } };
  $('vSave').onclick = () => {
    if (!v.overnight) return toast('Answer the first question, even with "Not sure"');
    const before = ST; v.amount = $('vAmt')?.value || ''; v.op = ($('vOp')?.value || '').trim().slice(0, 20); v.note = $('vNote').value.trim().slice(0, 300);
    (S.reports[k] ||= []).push({...v, t: Date.now(), date: today(), sparse: sparseAt(p)}); save();
    posted(); window.StillSync?.addReport({spot_key: k, lat: p.lat, lon: p.lon, overnight: v.overnight, price: v.price || '', amount: String(v.amount || '').slice(0, 19), quiet: v.quiet || 0, has: v.has, note: v.note, ...(v.sig != null && v.sig !== '' && {sig: +v.sig}), ...(v.op && {op: v.op}), ...(v.tilt != null && {tilt: v.tilt}), ...(v.db != null && {db: v.db}), author: S.profile?.name || 'Traveller', lvl: ST.level}); refresh(); renderHeader(); refreshDetail();
    celebrate(before, ST, 'Thanks for keeping the map fresh'); openPoi(k);
  };
}

// ----- measured, not guessed: the phone as a spirit level and a sound meter -----
async function measureLevel() {
  const DOE = window.DeviceOrientationEvent; if (!DOE) throw new Error('No tilt sensor on this device');
  if (DOE.requestPermission) await DOE.requestPermission().catch(() => {}); // iPhone asks; elsewhere readings decide
  const xs = []; const on = e => e.beta != null && xs.push([e.beta, e.gamma]);
  addEventListener('deviceorientation', on); await new Promise(r => setTimeout(r, 2500)); removeEventListener('deviceorientation', on);
  if (xs.length < 3) throw new Error('No tilt readings. Allow motion access, or try on a phone');
  const [b, g] = [0, 1].map(i => xs.reduce((a, x) => a + x[i], 0) / xs.length), wb = (S.settings.vLen || 6) * .6, cm = (deg, m) => Math.round(Math.tan(Math.abs(deg) * rad) * m * 100);
  return {tilt: +Math.hypot(b, g).toFixed(1), front: cm(b, wb), side: cm(g, 1.7), b, g};
}
async function measureNoise() {
  const st = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: false, noiseSuppression: false, autoGainControl: false}});
  const ac = new (window.AudioContext || window.webkitAudioContext)(), an = ac.createAnalyser(), buf = new Float32Array(2048), lv = [];
  ac.createMediaStreamSource(st).connect(an);
  await new Promise(r => { const id = setInterval(() => { an.getFloatTimeDomainData(buf); lv.push(Math.sqrt(buf.reduce((a, x) => a + x * x, 0) / buf.length)); if (lv.length >= 40) { clearInterval(id); r(); } }, 100); });
  st.getTracks().forEach(t => t.stop()); ac.close();
  lv.sort((a, b) => a - b); // median ignores a single slammed door
  return Math.max(20, Math.min(100, Math.round(20 * Math.log10(lv[20] || 1e-6) + 100))); // rough dB(A), uncalibrated
}
const dbWord = db => db < 35 ? 'very quiet' : db < 45 ? 'quiet' : db < 55 ? 'some noise' : 'noisy';

// ----- add spot -----
function startAdd() {
  startPick('Tap where the spot is', (lat, lon) => {
    setSel(lon, lat); const cc = countryAt(lat, lon); let t = 'mine';
    const OPTS = [['mine', 'Free or wild spot'], ['mh', 'Motorhome parking'], ['camp', 'Campsite'], ['water', 'Drinking water'], ['dump', 'Dump station'], ['wc', 'Toilet'], ['view', 'Viewpoint']];
    openSheet(`<h2>Add a missing spot</h2><p class="small muted" style="margin:4px 0 0">${esc(cc || 'Unknown country')} · ${lat.toFixed(4)}, ${lon.toFixed(4)}. Earns +120 XP.</p>
      <label>What is it?</label><div class="seg" id="aT">${OPTS.map(([k, l]) => `<button data-v="${k}" class="${k === t ? 'on' : ''}">${l}</button>`).join('')}</div>
      <label for="aN">Name</label><input id="aN" maxlength="60" placeholder="Lakeside gravel parking"><p class="small muted" style="margin:8px 0 0">Shared publicly with your traveller name, under an open licence. Don't include personal details. <a href="legal.html#share" target="_blank">How sharing works</a></p>
      <label>Details</label><div class="seg" id="aH">${['Free', 'Water', 'Toilets', 'Dump', 'Bins', 'Quiet', 'Flat'].map(h => `<button data-v="${h}">${h}</button>`).join('')}</div>
      <label for="aNote">Notes</label><textarea id="aNote" rows="2" maxlength="300"></textarea>
      <div class="row" style="margin-top:14px"><button class="btn" id="aSave">Add spot</button><button class="btn alt" data-close>Cancel</button></div>`);
    $('aT').onclick = e => { const b = e.target.closest('button'); if (!b) return; t = b.dataset.v; $('aT').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); };
    $('aH').onclick = e => { const b = e.target.closest('button'); if (b) b.classList.toggle('on'); };
    $('aSave').onclick = () => {
      const hs = [...$('aH').querySelectorAll('.on')].map(x => x.dataset.v), g = {};
      if (hs.includes('Free')) g.fee = 'no'; if (hs.includes('Water')) g.drinking_water = 'yes'; if (hs.includes('Toilets')) g.toilets = 'yes'; if (hs.includes('Dump')) g.sanitary_dump_station = 'yes'; if (hs.includes('Bins')) g.bin = 'yes';
      if ($('aNote').value.trim()) g.description = $('aNote').value.trim().slice(0, 300);
      const before = ST, k = keyOf(t, lon, lat) + ':u';
      S.added.push({k, t, lat: +lat.toFixed(5), lon: +lon.toFixed(5), n: $('aN').value.trim().slice(0, 60), g, date: today(), tm: Date.now()});
      posted(); window.StillSync?.addSpot({key: k, type: t, lat: +lat.toFixed(5), lon: +lon.toFixed(5), name: $('aN').value.trim().slice(0, 60), tags: g, author: S.profile?.name || 'Traveller', lvl: ST.level});
      save(); refresh(); renderHeader(); refreshDetail(); celebrate(before, ST, 'New spot on the map'); openPoi(k);
    };
  });
}

// ----- check-in -----
const STAYS = [['wild', 'Free or wild spot'], ['aire', 'Motorhome parking'], ['campsite', 'Campsite'], ['host', 'Friend or host'], ['other', 'Other']];
function newDraft(c) {
  draft = c ? {editId: c.id, loc: {key: c.key, lat: c.lat, lon: c.lon, name: c.name, cc: c.cc}, date: c.date, nights: c.nights, km: c.km, spend: c.spend, stay: c.stay, note: c.note || '', photo: c.photo || null}
    : {loc: null, date: today(), nights: 1, km: '', spend: '', stay: 'wild', note: '', photo: null};
}
function locFromPoint(lat, lon) {
  let best = null, bd = .25; for (const p of [...POI.values(), ...userPois()]) { if (C.TYPES[p.t]?.group !== 'sleep') continue; const d = hav({lat, lon}, p); if (d < bd) { bd = d; best = p; } }
  const cc = countryAt(lat, lon);
  if (best) return {key: best.k, lat: best.lat, lon: best.lon, name: best.n || C.TYPES[best.t].label, cc};
  let lm = null, ld = 40; for (const L of Object.values(C.LM)) { const d = hav({lat, lon}, L); if (d < ld) { ld = d; lm = L; } }
  return {key: null, lat: +lat.toFixed(5), lon: +lon.toFixed(5), name: lm ? 'Near ' + lm.name : cc ? 'Somewhere in ' + cc : 'Unnamed spot', cc};
}
function openCheckin(c) {
  if (c) newDraft(c); else if (!draft) newDraft();
  setView('map');
  const d = draft, L = d.loc;
  if (L && d.km === '' && ST.last && !d.editId) d.km = road(ST.last, L);
  if (L) setSel(L.lon, L.lat);
  openSheet(`<h2 style="margin-bottom:6px">${d.editId ? 'Edit check-in' : 'Where are you sleeping tonight?'}</h2><p class="muted small" style="margin:0 0 8px">Check in each night. Your journal, map and XP build themselves.</p>
    ${L ? `<div class="card" style="padding:10px 12px;display:flex;justify-content:space-between;gap:8px;align-items:center"><div><b>${esc(L.name)}</b><div class="small muted">${esc(L.cc || 'Unknown country')} · ${L.lat.toFixed(3)}, ${L.lon.toFixed(3)}</div></div><button class="btn small ghost" id="chg">Change</button></div>
      ${!L.key ? `<label for="cname">Name this place</label><input id="cname" value="${esc(L.name)}" maxlength="60">` : ''}`
    : `<div class="row"><button class="btn" id="useGps">${ICON.pin} Use my location</button><button class="btn alt" id="pick">Pick on the map</button></div>`}
    <div class="grid2"><div><label for="fdate">Date</label><input type="date" id="fdate" value="${esc(d.date)}" max="${today()}"></div>
    <div><label for="fnights">Nights here</label><input type="number" id="fnights" min="0" max="60" value="${esc(d.nights)}"></div>
    <div><label for="fkm">Km driven to get here</label><input type="number" id="fkm" min="0" value="${esc(d.km)}"></div>
    <div><label for="fspend">Spent today (${esc(S.settings.cur)})</label><input type="number" id="fspend" min="0" value="${esc(d.spend)}" placeholder="0"></div></div>
    <label>Where did you sleep?</label><div class="seg" id="fstay">${STAYS.map(([k, l]) => `<button type="button" data-k="${k}" class="${d.stay === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <label for="fnote">Journal note</label><textarea id="fnote" rows="3" placeholder="What happened today?">${esc(d.note)}</textarea>
    <label for="fphoto">Photo</label><input type="file" id="fphoto" accept="image/*">${d.photo ? '<p class="small muted" style="margin:4px 0">Photo attached</p>' : ''}
    <div class="row" style="margin-top:16px"><button class="btn" id="fsave" ${L ? '' : 'disabled'}>${d.editId ? 'Save changes' : 'Check in'}</button><button class="btn alt" data-close>Cancel</button></div>`);
  const sync = () => { for (const k of ['date', 'nights', 'km', 'spend', 'note']) { const el = $('f' + k); if (el) d[k] = el.value; } if ($('cname') && d.loc) d.loc.name = $('cname').value; };
  sheet.querySelectorAll('input,textarea').forEach(el => el.addEventListener('input', sync));
  $('fstay').onclick = e => { const b = e.target.closest('button'); if (!b) return; d.stay = b.dataset.k; $('fstay').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); };
  $('fphoto').onchange = async e => { const f = e.target.files[0]; if (!f) return; const data = await shrink(f); if (!data) return; const id = 'ph_' + uid(); await idb.put(id, data); d.photo = id; toast('Photo ready'); };
  if ($('chg')) $('chg').onclick = () => { sync(); d.loc = null; d.km = ''; openCheckin(); };
  if ($('pick')) $('pick').onclick = () => { sync(); startPick('Tap where you are sleeping', async (lat, lon) => { await loadAround(lat, lon, 0); d.loc = locFromPoint(lat, lon); openCheckin(); }); };
  if ($('useGps')) $('useGps').onclick = () => { sync(); locate(async m => { await loadAround(m.lat, m.lon, 0); d.loc = locFromPoint(m.lat, m.lon); flyTo(m.lon, m.lat, 12); openCheckin(); }); };
  $('fsave').onclick = () => { sync(); submitCheckin(); };
}
function submitCheckin() {
  const d = draft; if (!d?.loc) return;
  const before = ST;
  const rec = {id: d.editId || uid(), t: Date.now(), key: d.loc.key || null, lat: d.loc.lat, lon: d.loc.lon, name: (d.loc.name || '').slice(0, 60) || 'Unnamed spot', cc: d.loc.cc || countryAt(d.loc.lat, d.loc.lon), date: d.date || today(), nights: Math.max(0, Math.min(60, +d.nights || 0)), km: d.km === '' ? '' : Math.max(0, +d.km || 0), spend: d.spend === '' ? '' : Math.max(0, +d.spend || 0), stay: d.stay, note: (d.note || '').slice(0, 2000), photo: d.photo};
  if (d.editId) { const i = S.checkins.findIndex(c => c.id === d.editId); if (i >= 0) { rec.t = S.checkins[i].t; S.checkins[i] = rec; } } else S.checkins.push(rec);
  save(); refresh(); closeSheet();
  if (!d.editId) celebrate(before, ST, rec.name); else toast('Check-in updated');
  renderAll(); flyTo(rec.lon, rec.lat);
  if (!d.editId && rec.key && !S.reports[rec.key]) setTimeout(() => { openVerify(rec.key); }, 900);
}

// ================= header =================
function renderHeader() {
  const l = ST.level, a = xpFor(l), b = xpFor(l + 1), f = (ST.xp - a) / (b - a);
  $('lvlNum').textContent = l; $('lvlTitle').textContent = `${ST.title} · ${fmt(ST.xp - a)} / ${fmt(b - a)} XP`;
  $('xpBar').style.width = (f * 100).toFixed(1) + '%'; $('ringArc').setAttribute('stroke-dashoffset', (113 * (1 - f)).toFixed(1));
  $('coins').textContent = fmt(ST.coins); $('streak').textContent = ST.streak;
}
function renderFilters() {
  $('filters').innerHTML = `<button data-g="top" aria-pressed="${!!S.filters.top}"><i style="background:#ffd166"></i>Top spots only</button>` + C.GROUPS.map(([g, l, col]) => `<button data-g="${g}" aria-pressed="${!!S.filters[g]}"><i style="background:${col}"></i>${l}</button>`).join('');
}
$('filters').onclick = e => { const b = e.target.closest('[data-g]'); if (!b) return; S.filters[b.dataset.g] = !S.filters[b.dataset.g]; save(); renderFilters(); refreshDetail(); if (b.dataset.g === 'sleep' || b.dataset.g === 'top') refreshOverview(); if (b.dataset.g === 'top' && S.filters.top) toast('Top spots only<small>Campsites and parkings scoring 85+ (the best 15%) or with several recent traveller OKs.</small>'); };

// ================= quests =================
function renderQuests() {
  const w = ST.thisWeek;
  $('questsOut').innerHTML = `<div class="sectionhead"><div><h2>Quests</h2><p class="muted" style="margin:4px 0 0">Weekly missions keep the map fresh. Quest lines take you to the best roads in the north.</p></div></div>
  <h3 style="margin:0 0 10px">This week's missions</h3>
  <div class="cards" style="margin-bottom:22px">${MISSIONS.map(m => { const v = Math.min(m.n, m.f(w)); const done = v >= m.n; return `<div class="card" style="${done ? 'border-color:var(--good)' : ''}"><div class="qhead"><b>${esc(m.t)}</b><span class="tag" style="${done ? 'background:var(--good);color:#0b2228' : ''}">${done ? 'Done' : v + '/' + m.n}</span></div><div class="qbar"><i style="width:${v / m.n * 100}%;background:var(--good)"></i></div><span class="small" style="color:var(--gold)">+150 XP, +80 coins</span></div>`; }).join('')}</div>
  <h3 style="margin:0 0 10px">Quest lines · ${ST.questsDone} of ${C.QUESTS.length} complete</h3>
  <div class="cards">${ST.quests.map(({q, got, done}) => `<div class="card" style="${done ? 'border-color:' + q.color : ''}">
    <div class="qhead"><h3 style="color:${q.color}">${esc(q.name)}</h3><span class="tag" style="${done ? `background:${q.color};color:#0b2228` : ''}">${done ? 'Complete' : `${Math.min(got.length, q.need)}/${q.need}`}</span></div>
    <p class="small muted" style="margin:6px 0 0">${esc(q.blurb)} Sleep within 15 km of any ${q.need} of ${q.ids.length}.</p>
    <div class="qbar"><i style="width:${Math.min(100, got.length / q.need * 100)}%;background:${q.color}"></i></div>
    <div class="small"><b style="color:var(--gold)">+${q.xp} XP</b> and <b style="color:var(--gold)">${q.coins} coins</b></div>
    <div class="stops">${q.ids.map(id => `<button class="stop ${ST.lmSeen.has(id) ? 'done' : ''}" data-lm="${id}">${esc(C.LM[id].name)}</button>`).join('')}</div></div>`).join('')}</div>`;
}
$('questsOut').addEventListener('click', e => { const s = e.target.closest('[data-lm]'); if (!s) return; const L = C.LM[s.dataset.lm]; setView('map'); flyTo(L.lon, L.lat, 9); openLandmark(L.id); });

// ================= journal =================
function renderJournal() {
  const es = [...ST.per].reverse(), cur = S.settings.cur;
  $('journalOut').innerHTML = `<div class="sectionhead"><div><h2>Journal</h2><p class="muted" style="margin:4px 0 0">${ST.count} check-ins · ${fmt(ST.km)} km · ${ST.nights} nights · ${fmt(ST.spend)} ${esc(cur)} spent · ${ST.verifies} spots verified</p></div><button class="btn" id="jNew">${ICON.pin} Check in</button>${ST.count ? '<button class="btn alt" id="jShare">Share with family</button><button class="btn alt" id="jCard">Trip card</button>' : ''}</div>
  ${es.length ? es.map(({c, parts, gained}) => `<div class="entry"><span class="dot"></span><div>
    <div class="row" style="justify-content:space-between"><div><b style="font-size:17px">${esc(c.name)}</b> <span class="muted small">${esc(c.cc || '')}</span></div><span class="small muted">${fmtDate(c.date)}</span></div>
    <div class="small muted">${c.nights} night${c.nights == 1 ? '' : 's'} · ${(STAYS.find(s => s[0] === c.stay) || ['', 'Other'])[1]}${c.km !== '' ? ' · ' + fmt(c.km) + ' km' : ''}${c.spend !== '' ? ' · ' + fmt(c.spend) + ' ' + esc(cur) : ''}</div>
    ${c.note ? `<p style="margin:6px 0;white-space:pre-wrap">${esc(c.note)}</p>` : ''}${c.photo ? `<img data-photo="${esc(c.photo)}" alt="Photo from ${esc(c.name)}">` : ''}
    <div class="xpchips"><span style="background:var(--gold);color:#1a1a1a;font-weight:700">+${gained} XP</span>${parts.map(p => `<span>${esc(p[0])} +${p[1]}</span>`).join('')}</div>
    <div class="row" style="margin-top:8px"><button class="btn small ghost" data-edit="${c.id}">Edit</button><button class="btn small ghost" data-del="${c.id}">Delete</button><button class="btn small ghost" data-show="${c.id}">Show on map</button></div></div></div>`).join('')
  : '<div class="card"><h3>No nights logged yet</h3><p class="muted">Check in where you sleep tonight. Stillspot turns it into a journal, a travel map and XP.</p></div>'}`;
  fillPhotos($('journalOut'));
}
$('journalOut').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'jNew') { draft = null; openCheckin(); return; }
  if (b.id === 'jShare') { shareTrip(); return; }
  if (b.id === 'jCard') { tripCard(); return; }
  const c = S.checkins.find(x => x.id === (b.dataset.edit || b.dataset.del || b.dataset.show)); if (!c) return;
  if (b.dataset.edit) openCheckin(c);
  if (b.dataset.show) { setView('map'); flyTo(c.lon, c.lat, 11); }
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
  $('garageOut').innerHTML = `<div class="sectionhead"><div><h2>${esc(S.profile?.van || 'Your van')}</h2><p class="muted" style="margin:4px 0 0">Coins come from nights on the road, verifying spots and quests.</p></div><span class="chip" style="font-size:16px">${fmt(ST.coins)} coins</span></div>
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
  S.unlocked.push(c.id); S.equipped[c.slot] = c.id; save(); refresh(); renderHeader(); renderGarage(); beep([523, 784]); toast(`Unlocked ${esc(c.name)}`);
});

// ================= me =================
let installEvt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (view === 'me') renderMe(); });
const badgeSVG = (b, got) => `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 3 L42 13 V35 L24 45 L6 35 V13 Z" fill="hsl(${b.hue} 70% ${got ? 60 : 40}%)" stroke="#0b2228" stroke-width="2.5"/><path d="M24 13 L27 21 L35 21 L29 26 L31 34 L24 29 L17 34 L19 26 L13 21 L21 21 Z" fill="#fff" opacity=".9"/></svg>`;
// Demand test for Plus (business plan prices): taps are counted anonymously by id, nothing is sold.
const PLUS = {plusM: '€1.99 a month', plusY: '€12.99 a year', plusL: '€39 once', plusN: 'Not for me'};
function renderMe() {
  const s = S.settings, se = ST.season, avg = ST.budgetDays ? ST.spend / ST.budgetDays : 0;
  const favs = S.favs.map(getPoi).filter(Boolean);
  $('meOut').innerHTML = `<div class="hero" style="margin:0 0 16px"><div class="row" style="justify-content:space-between"><div><h1 style="font-size:34px">${esc(S.profile?.name || 'Traveller')}</h1><p style="margin:4px 0 0;font-weight:600">Level ${ST.level} · ${esc(ST.title)} · ${fmt(xpFor(ST.level + 1) - ST.xp)} XP to level ${ST.level + 1}</p></div><button class="btn small" style="background:#0b2228" id="editProf">Edit profile</button></div></div>
  ${installEvt ? '<div class="card" style="margin-bottom:14px;border-color:var(--gold)"><b>Install Stillspot</b><p class="small muted" style="margin:4px 0 8px">Add it to your home screen for full-screen use and offline maps of places you have browsed.</p><button class="btn" id="install">Install app</button></div>' : ''}
  <div class="stats">${[[ST.countries.size, 'countries'], [fmt(ST.km), 'km driven'], [ST.nights, 'nights on the road'], [ST.verifies, 'spots verified'], [ST.adds, 'spots added'], [ST.tiles.size, 'map tiles found'], [ST.bestStreak, 'best streak (days)'], [fmt(avg) + ' ' + s.cur, 'average per day']].map(([b, l]) => `<div class="stat"><b>${b}</b><span>${l}</span></div>`).join('')}</div>
  ${favs.length ? `<h3 style="margin:22px 0 4px">Saved places</h3><ul class="list">${favs.map(p => `<li><button data-fav="${esc(p.k)}"><i style="background:${C.TYPES[p.t].color}"></i><span><b>${esc(p.n || C.TYPES[p.t].label)}</b><small>${esc(C.TYPES[p.t].label)}</small></span><span class="km">${kmTxt(hav(here(), p))}</span></button></li>`).join('')}</ul>` : ''}
  <h3 style="margin:22px 0 4px">Season: ${esc(se.name)}</h3><p class="small muted" style="margin:0 0 10px">${fmtDate(se.start)} to ${fmtDate(se.end)}. ${fmt(ST.seasonXp)} season XP, tier ${ST.tier} of ${C.SEASON_TIERS.length}. Every ${TIER_XP} XP this season unlocks a tier.</p>
  <div class="season" tabindex="0" aria-label="Season tiers">${C.SEASON_TIERS.map((r, i) => `<div class="tier ${ST.tier > i ? 'got' : ''}"><b>${i + 1}</b>${typeof r === 'number' ? r + ' coins' : esc(COS[r].name.replace(' (season)', ''))}</div>`).join('')}</div>
  <h3 style="margin:22px 0 10px">Badges · ${ST.badges.length} of ${BADGES.length}</h3>
  <div class="badges">${BADGES.map(b => { const g = ST.badges.includes(b.id); return `<div class="badge ${g ? '' : 'lock'}">${badgeSVG(b, g)}<h4>${esc(b.name)}</h4><p>${esc(b.desc)}</p></div>`; }).join('')}</div>
  <h3 style="margin:22px 0 8px">Overnight rules</h3>${Object.keys(C.RULES).map(ruleBox).join('')}
  ${COMM.helped ? `<div class="card" style="margin-top:16px"><b>${COMM.helped} traveller${COMM.helped > 1 ? 's' : ''} followed your checks</b><p class="small muted" style="margin:4px 0 0">They used and checked spots after you did.</p></div>` : ''}
  <h3 style="margin:22px 0 8px">Invite a friend</h3>
  <div class="card"><p class="small muted" style="margin-top:0">When a friend joins through your link and checks their first spot, you both get 100 coins and the Convoy badge.${COMM.convoy ? ` ${COMM.convoy} friend${COMM.convoy > 1 ? 's' : ''} joined so far.` : ''}</p><button class="btn alt" id="inv">Share invite link</button></div>
  <h3 style="margin:22px 0 8px">Settings</h3>
  <div class="card"><div class="grid2"><div><label for="sCur">Currency</label><select id="sCur">${['kr', '€', '£', '$', 'CHF'].map(c => `<option ${c === s.cur ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
  <div><label for="sBud">Daily budget</label><input id="sBud" type="number" min="0" value="${s.budget}"></div>
  <div><label for="sL">Fuel use (L/100 km)</label><input id="sL" type="number" min="1" step="0.1" value="${s.l100}"></div>
  <div><label for="sF">Fuel price per litre</label><input id="sF" type="number" min="0" step="0.01" value="${s.fuel}"></div></div>
  <label for="sLang">Language</label><select id="sLang">${[['auto', 'Phone language'], ['en', 'English'], ['sv', 'Svenska'], ['de', 'Deutsch'], ['fr', 'Français'], ['nl', 'Nederlands']].map(([v, l]) => `<option value="${v}" ${v === (s.lang || 'auto') ? 'selected' : ''}>${l}</option>`).join('')}</select>
  <div class="grid2"><div><label for="sVL">Vehicle length (m)</label><input id="sVL" type="number" min="0" step="0.1" placeholder="Not set" value="${s.vLen || ''}"></div>
  <div><label for="sVH">Vehicle height (m)</label><input id="sVH" type="number" min="0" step="0.1" placeholder="Not set" value="${s.vHt || ''}"></div></div>
  <p class="small muted" style="margin:4px 0 8px">Places with a lower height or length limit are left out of your sleep list.</p>
  <label style="display:flex;gap:10px;align-items:center;color:var(--ink)"><input type="checkbox" id="sEasy" style="width:22px;height:22px" ${s.easy ? 'checked' : ''}> Simple mode: bigger text, no game elements</label>
  <label style="display:flex;gap:10px;align-items:center;color:var(--ink)"><input type="checkbox" id="sSnd" style="width:22px;height:22px" ${s.sound ? 'checked' : ''}> Sound effects</label></div>
  <h3 style="margin:22px 0 8px">Offline</h3>
  <div class="card"><p class="small muted" style="margin-top:0">Save every place in a country to this device, so the list and spot pages work without signal. Map backgrounds are saved as you browse them.</p>
  <div class="row">${['Sweden', 'Norway', 'Finland', 'Denmark', 'Germany', 'France', 'Spain', 'Portugal', 'Italy', 'Croatia'].map(c => `<button class="btn small alt" data-off="${c}">${c}</button>`).join('')}</div><p class="small" id="offOut"></p></div>
  ${accountCard()}
  <h3 style="margin:22px 0 8px">Backup</h3>
  <div class="card"><p class="small muted" style="margin-top:0">Your journey and saved trips live on this device. Save a backup file now and then (to Drive, email or your files), and open it to restore on a new phone. Photos stay on this device.</p>
  <p class="small" style="margin:0 0 10px">${S.lastBackup ? 'Last backup ' + (Date.now() - S.lastBackup < 864e5 ? 'today' : Math.floor((Date.now() - S.lastBackup) / 864e5) + ' days ago') : 'No backup yet'}</p>
  <div class="row"><button class="btn" id="bFile">Save backup file</button><label class="btn alt" for="bOpen" style="cursor:pointer">Restore from file</label><input type="file" id="bOpen" accept=".json,application/json" hidden></div>
  <details style="margin-top:12px"><summary class="small">Copy and paste instead</summary><div class="row" style="margin-top:8px"><button class="btn small alt" id="bCopy">Copy backup</button></div>
  <label for="bIn">Restore from a backup</label><textarea id="bIn" rows="3" placeholder="Paste a backup here"></textarea><button class="btn small alt" style="margin-top:8px" id="bLoad">Restore</button></details>
  <div class="row" style="margin-top:12px"><button class="btn small ghost" id="bReset">Reset everything</button></div></div>
  <h3 style="margin:22px 0 8px">Stillspot Plus</h3>
  <div class="card"><p class="small muted" style="margin-top:0">The map, checks, rules and trip planner stay free with no ads, for good. Plus is planned for summer 2027, for people often on the road: offline map backgrounds, more trip-planner options, extra van styles and a printed trip book. Would you pay for it?</p>
  ${S.plusVote ? `<p class="small" style="margin:0">Thanks, you answered: <b>${esc(PLUS[S.plusVote])}</b>. Nothing is charged, Plus isn't on sale yet.</p>` : `<div class="row" id="plusR">${Object.entries(PLUS).map(([id, l]) => `<button class="btn small ${id === 'plusN' ? 'ghost' : 'alt'}" id="${id}">${l}</button>`).join('')}</div>`}</div>
  <h3 style="margin:22px 0 8px">Feedback</h3>
  <div class="card"><p class="small muted" style="margin-top:0">What should we fix or add? Every message is read, and the app changes every week.</p><button class="btn alt" id="fbOpen">Send feedback</button></div>
  <h3 style="margin:22px 0 8px">Privacy</h3>
  <div class="card"><p class="small muted" style="margin-top:0">No ads, no tracking. Your journey stays on this phone, unless you make an account: then a copy is kept on our server in the EU so you can get it back. Checks, spots and pins you share are public under a nickname you choose.</p>
  <label style="display:flex;gap:10px;align-items:center;color:var(--ink);margin-bottom:10px"><input type="checkbox" id="sStats" style="width:22px;height:22px" ${window.StillMetrics?.optedOut ? '' : 'checked'}> Count which buttons I use, anonymously (no ID) <a href="metrics.html">See the numbers</a></label>
  <div class="row"><a class="btn small alt" href="legal.html">Privacy, terms and credits</a><button class="btn small ghost" id="bForget">Delete what I shared</button></div></div>
  <p class="small muted" style="margin-top:24px">Place data <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a> (ODbL) via Overture Maps. Map tiles by OpenFreeMap. Weather by ${StillWx.credit} (CC BY 4.0). Stillspot is in early access.</p>`;
  const upd = () => { s.cur = $('sCur').value; s.budget = Math.max(0, +$('sBud').value || 0); s.l100 = Math.max(1, +$('sL').value || 10); s.fuel = Math.max(0, +$('sF').value || 0); s.sound = $('sSnd').checked; s.easy = $('sEasy').checked; s.vLen = Math.max(0, +$('sVL').value || 0); s.vHt = Math.max(0, +$('sVH').value || 0); applyEasy(); save(); refresh(); renderHeader(); };
  ['sCur', 'sBud', 'sL', 'sF', 'sSnd', 'sEasy', 'sVL', 'sVH'].forEach(id => $(id).addEventListener('change', upd));
  $('sLang').onchange = () => { s.lang = $('sLang').value; save(); location.reload(); };
  $('editProf').onclick = () => onboarding(true);
  $('fbOpen').onclick = () => feedback('me');
  if ($('plusR')) $('plusR').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.plusVote = b.id; save(); renderMe(); toast('Thank you<small>Plus is not on sale yet and nothing is charged. This helps us decide what to build.</small>'); };
  $('sStats').onchange = () => window.StillMetrics?.optOut(!$('sStats').checked);
  $('inv').onclick = async () => { const txt = `Join me on Stillspot, the free app for finding a fresh place to sleep in a campervan:\n${await inviteLink()}`; try { if (navigator.share) await navigator.share({text: txt}); else { await navigator.clipboard.writeText(txt); toast('Invite link copied'); } } catch (e) {} };
  $('meOut').querySelectorAll('[data-off]').forEach(b => b.onclick = () => saveOffline(b.dataset.off));
  if ($('install')) $('install').onclick = async () => { installEvt.prompt(); await installEvt.userChoice.catch(() => {}); installEvt = null; renderMe(); };
  $('meOut').querySelectorAll('[data-fav]').forEach(b => b.onclick = () => { const p = getPoi(b.dataset.fav); setView('map'); flyTo(p.lon, p.lat, 13); openPoi(p.k); });
  $('bCopy').onclick = async () => { try { await navigator.clipboard.writeText(JSON.stringify(S)); toast('Backup copied'); } catch (e) { $('bIn').value = JSON.stringify(S); $('bIn').select(); toast('Copy is blocked here. The backup is in the box below.'); } };
  const restore = txt => { try { const o = JSON.parse(txt); if (!Array.isArray(o.checkins)) throw 0; S = loadStateFrom(o); route = null; save(); refresh(); renderAll(); toast('Backup restored'); } catch (e) { toast('That does not look like a Stillspot backup'); } };
  $('bLoad').onclick = () => restore($('bIn').value);
  $('bForget').onclick = () => confirmBox('Delete what you shared?', "Your checks, added spots and help pins leave the shared map, usually within an hour, and your invite link stops working. Your journal on this phone stays. Open-data copies others already downloaded carry no name but can't be recalled.", 'Delete', async () => { toast(await window.StillSync?.forget() ? 'Deleted<small>Your shared posts leave the map, usually within an hour.</small>' : 'You are offline<small>Try again when you have signal.</small>'); });
  $('bOpen').onchange = e => e.target.files[0]?.text().then(restore);
  $('bFile').onclick = async () => {
    S.lastBackup = Date.now(); save(); const name = `stillspot-backup-${today()}.json`, file = new File([JSON.stringify(S)], name, {type: 'application/json'});
    try { if (navigator.canShare?.({files: [file]})) { await navigator.share({files: [file], title: name}); toast('Backup saved'); return renderMe(); } } catch (e) { if (e.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast('Backup saved'); renderMe();
  };
  wireAccount();
  $('bReset').onclick = () => confirmBox('Reset everything?', 'This deletes all check-ins, verifications, coins and unlocks on this device.', 'Reset', () => { S = fresh(); save(); refresh(); renderAll(); onboarding(); });
}
async function saveOffline(cc) {
  const f = countryFeats.find(x => x.properties.name === cc); if (!f) return;
  const [w, so, e, n] = f.bbox, ids = Object.keys(tileIndex).filter(id => { const [la, lo] = id.split('_').map(Number); return la + 1 > so && la < n && lo + 1 > w && lo < e && countryAt(la + .5, lo + .5) === cc || (la + 1 > so && la < n && lo + 1 > w && lo < e && inFeature(f, [lo + .5, la + .5])); });
  let done = 0; const out = $('offOut'); out.textContent = `Saving ${cc}: 0 of ${ids.length} areas`;
  for (const id of ids) { try { await fetch('data/t/' + id + '.json'); } catch (e) {} done++; if (out.isConnected) out.textContent = `Saving ${cc}: ${done} of ${ids.length} areas`; }
  if (out.isConnected) out.textContent = `${cc} is saved for offline use.`;
  toast(`${esc(cc)} saved for offline`);
}
function applyEasy() { document.documentElement.classList.toggle('easy', !!S.settings.easy); }
const loadStateFrom = o => { const f = fresh(); const st = Object.assign(f, o); for (const k of ['settings', 'equipped', 'filters']) st[k] = Object.assign(fresh()[k], st[k]); return st; };

// ================= account (js/account.js) =================
const AC = window.StillAccount;
function accountCard() {
  if (!AC?.on) return '';
  if (!AC.signedIn) return `<h3 style="margin:22px 0 8px">Your account</h3><div class="card"><p class="small muted" style="margin-top:0">Keep your trips, XP and badges safe if you lose or change your phone. Free, with no email and no password: you confirm with your fingerprint, face or screen lock.</p>
  <div class="row"><button class="btn" id="acNew">Keep my journey safe</button><button class="btn alt" id="acIn">I have an account</button></div></div>`;
  const when = AC.lastSync && new Date(AC.lastSync), state = AC.pending ? (navigator.onLine ? 'Saving…' : 'Saved on this phone. It goes to your account when you have signal.') : when ? `Last saved ${ymd(when) === today() ? 'today' : fmtDate(ymd(when))} at ${pad(when.getHours())}:${pad(when.getMinutes())}.` : 'Saving…';
  return `<h3 style="margin:22px 0 8px">Your account</h3><div class="card"><p class="small" style="margin-top:0"><b>Your journey is safe.</b> It saves itself to your account, and comes back when you sign in on a new phone.</p><p class="small muted" id="acState">${state}</p>
  <details><summary class="small">Account settings</summary><div class="row" style="margin-top:8px">${AC.canPasskey() ? '<button class="btn small alt" id="acKey">Add a passkey on this phone</button>' : ''}<button class="btn small alt" id="acCode">New recovery code</button><button class="btn small alt" id="acDl">Download my data</button><button class="btn small alt" id="acOut">Sign out</button><button class="btn small ghost" id="acDel">Delete account</button></div></details></div>`;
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

// ================= modal & onboarding =================
const modal = $('modal'), mcard = $('modalCard');
const openModal = html => { mcard.innerHTML = html; modal.classList.add('on'); setTimeout(() => mcard.querySelector('input,button')?.focus(), 30); };
const closeModal = () => modal.classList.remove('on');
function confirmBox(title, body, ok, fn) { openModal(`<h2>${title}</h2><p class="muted">${esc(body)}</p><div class="row"><button class="btn" id="mOk">${esc(ok)}</button><button class="btn alt" id="mNo">Cancel</button></div>`); $('mOk').onclick = () => { closeModal(); fn(); }; $('mNo').onclick = closeModal; }
// Owners add their own details for free. They show only after the owner's website links to the spot
// (checked weekly by tools/community.py), and never change the ranking.
const ownerBox = o => `<div class="card" style="margin-top:14px;padding:12px"><b>${ICON.check} From the owner</b>${o.note ? `<p style="margin:6px 0">${esc(o.note)}</p>` : ''}
  <p class="small muted" style="margin:0">${[o.price && `<span>Price</span>: ${esc(o.price)}`, o.season && `<span>Open</span>: ${esc(o.season)}`, o.late && '<span>Late arrivals welcome</span>'].filter(Boolean).join(' · ')}</p>
  <p class="small" style="margin:6px 0 0"><a class="tap" href="${esc(o.web)}" target="_blank" rel="noopener">Owner's website</a>${o.phone ? ` · <a class="tap" href="tel:${esc(o.phone.replace(/[^+\d]/g, ''))}">${esc(o.phone)}</a>` : ''}</p>
  <p class="small muted" style="margin:6px 0 0">Verified: the owner's website links to this page. Owners can't buy a better place in the list.</p></div>`;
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
// First run goes straight to value: one tap finds sleep spots nearby. Name and van can wait.
function onboarding(edit) {
  const p = S.profile || {name: '', van: ''};
  openModal(`<div class="hero"><h1>Stillspot</h1><p style="margin:6px 0 0;font-weight:600">Find a good place to sleep tonight, and turn every road into a level.</p></div>
    ${edit ? `<label for="oName">Your traveller name</label><input id="oName" maxlength="30" value="${esc(p.name)}" placeholder="Roaming Jo"><p class="small muted" style="margin:4px 0 0">Shown next to what you share. A nickname is best.</p>
    <label for="oVan">Your van's name</label><input id="oVan" maxlength="30" value="${esc(p.van)}" placeholder="The Biscuit Tin">
    <div class="row" style="margin-top:16px"><button class="btn" id="oGo">Save</button></div>`
    : `<ol class="steps"><li><span><b>${fmt(C_COUNT.sleep)} places to sleep</b>, ${fmt(C_COUNT.water)} water points and ${fmt(C_COUNT.wc)} toilets across Europe.</span></li><li><span><b>Verify spots</b> you visit to keep the map fresh and earn XP.</span></li><li><span><b>Check in each night</b> to build your journal, clear the fog and finish quests.</span></li></ol>
    <button class="btn" id="oNear" style="width:100%;justify-content:center;font-size:18px;padding:14px">${ICON.pin}Find sleep spots near me</button>
    <label style="display:flex;gap:10px;align-items:center;color:var(--ink);margin-top:12px"><input type="checkbox" id="oEasy" style="width:22px;height:22px" ${S.settings.easy ? 'checked' : ''}> Large text, no game</label>
    <div class="row" style="margin-top:10px"><button class="btn alt" id="oGo">Just browse the map</button><button class="btn ghost" id="oDemo">See a sample trip</button></div>
    <p class="small muted">Free, no sign-up. Your name, van and trips stay on this phone until you share a check. <a href="legal.html" target="_blank">Privacy and terms</a></p>`}`);
  const take = () => { S.profile = {name: $('oName')?.value.trim() || p.name || 'Traveller', van: $('oVan')?.value.trim() || p.van || 'The Van', created: S.profile?.created || today()}; if ($('oEasy')) { S.settings.easy = $('oEasy').checked; applyEasy(); } };
  $('oGo').onclick = () => { take(); save(); closeModal(); refresh(); renderAll(); };
  if ($('oNear')) $('oNear').onclick = () => { take(); save(); closeModal(); refresh(); renderAll(); locate(m => { flyTo(m.lon, m.lat, 11); openTonight(); }, () => openTonight()); };
  if ($('oDemo')) $('oDemo').onclick = () => { take(); closeModal(); loadSample(); };
}
let C_COUNT = {sleep: 11000, water: 6000, wc: 24000};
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

// ================= navigation =================
let view = 'map', panned = false;
const VIEWS = ['map', 'quests', 'journal', 'garage', 'me'];
function setView(v) {
  if (!VIEWS.includes(v)) v = 'map'; view = v;
  VIEWS.forEach(k => $('v-' + k).classList.toggle('on', k === v));
  $('nav').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  if (location.hash.slice(1) !== v) history.replaceState(null, '', '#' + v);
  renderView(); if (v === 'map' && map) requestAnimationFrame(() => map.resize());
}
function renderView() { ({quests: renderQuests, journal: renderJournal, garage: renderGarage, me: renderMe}[view] || (() => {}))(); }
function renderAll() { renderHeader(); renderView(); refreshRoute(); refreshDetail(); if (mapReady) map.triggerRepaint(); }
$('nav').onclick = e => { const b = e.target.closest('button'); if (b) setView(b.dataset.v); };
$('lvlBtn').onclick = () => setView('me');
addEventListener('hashchange', () => setView(location.hash.slice(1)));
$('checkBtn').onclick = () => { draft = null; openCheckin(); };
// Until the traveller moves the map, "near here" means near them: a first tap should not list spots around the map's default view.
$('tonightBtn').onclick = () => here() === me || panned ? openTonight() : locate(m => { flyTo(m.lon, m.lat, 11); openTonight(); }, () => openTonight());
$('addBtn').onclick = startAdd;
$('routeBtn').onclick = openRoute;
$('helpBtn').onclick = openHelp;
$('sunBtn').onclick = openSun;
$('gpsBtn').onclick = () => locate(m => { flyTo(m.lon, m.lat, 12); loadAround(m.lat, m.lon, 1); });
$('fogBtn').onclick = () => { fogOn = !fogOn; $('fogBtn').classList.toggle('on', fogOn); $('fogBtn').setAttribute('aria-pressed', fogOn); if (fogOn && !ST.count) toast('Explorer view<small>Fog clears where you check in. Your first night lifts the first patch.</small>'); if (mapReady) map.triggerRepaint(); };
// ----- phone feel: Android back and swipe down close the top layer, like a native app -----
// Each open layer (sheet, closable modal) gets a history entry, so the back button closes it instead of leaving the app.
let layers = 0, skipPop = false;
const openLayers = () => (modal.classList.contains('on') && S.profile ? 1 : 0) + (sheet.classList.contains('on') ? 1 : 0);
const syncLayers = () => { const n = openLayers(); while (layers < n) history.pushState({rqLayer: ++layers}, ''); if (n < layers) { skipPop = true; history.go(n - layers); layers = n; } };
new MutationObserver(syncLayers).observe(sheet, {attributes: true, attributeFilter: ['class']});
new MutationObserver(syncLayers).observe(modal, {attributes: true, attributeFilter: ['class']});
addEventListener('popstate', () => { if (skipPop) { skipPop = false; return; } if (!layers) return; layers--; if (modal.classList.contains('on') && S.profile) closeModal(); else if (sheet.classList.contains('on')) closeSheet(); });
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
  // register first, so a slow or failed map load still leaves the app installable and offline-ready
  if ('serviceWorker' in navigator && isSecureContext && !/claude(usercontent)?\.(ai|com)$/.test(location.hostname)) navigator.serviceWorker.register('sw.js').catch(() => {});
  await AC?.ready; // a one-time move from the old address lands in local storage first
  S = loadState(hot || {}); refresh(); renderFilters(); applyEasy();
  AC?.bind({get: () => S, set: o => { S = loadStateFrom(o); route = null; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} refresh(); renderAll(); }, changed: () => { if ($('v-me').classList.contains('on') && !modal.classList.contains('on')) renderMe(); }});
  if (AC?.carried) setTimeout(() => toast('Welcome to Stillspot<small>Your journey moved here with you. If you added the app to your home screen, add it again from this address.</small>'), 1500);
  setView(location.hash.slice(1) || 'map'); renderHeader();
  if (!S.profile) onboarding();
  // The small index comes first; the map starts while the big files (sleep spots 420 kB, countries 230 kB) stream in.
  const get = u => fetch(u).then(r => { if (!r.ok) throw new Error(u); return r.json(); });
  const pIdx = get('data/index.json'), pOv = get('data/sleep.json');
  countriesReady = get('data/countries.json').then(topo => {
    countryFeats = topojson.feature(topo, topo.objects.countries).features.filter(f => f.properties.name !== 'Antarctica');
    // Drop polygons that wrap the antimeridian (eastern Russia), or they swallow all of northern Finland.
    countryFeats.forEach(f => { const g = f.geometry; if (g?.type === 'MultiPolygon') g.coordinates = g.coordinates.filter(p => { const b = fbbox({geometry: {coordinates: p}}); return b[2] - b[0] < 180; }); f.bbox = fbbox(f); });
  });
  try {
    const idx = await pIdx; tileIndex = idx.tiles; dataSource = idx.source;
    const tot = {}; for (const id in tileIndex) for (const t in tileIndex[id]) tot[t] = (tot[t] || 0) + tileIndex[id][t];
    C_COUNT = {sleep: (tot.camp || 0) + (tot.mh || 0), water: tot.water || 0, wc: tot.wc || 0};
    if (!S.profile && modal.classList.contains('on')) onboarding();
  } catch (e) { console.error(e); toast('Could not load place data'); }
  const mapUp = initMap();
  try { overviewData = await pOv; await countriesReady; refresh(); renderAll(); refreshOverview(); } catch (e) { console.error(e); toast('Could not load place data'); }
  await mapUp;
  if (!(await openLink())) morningAfter(); communityStats();
  window.StillSync?.flush();
}
window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data ?? {});
}
