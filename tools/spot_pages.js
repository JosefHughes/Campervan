// Build a small static web page for every named sleep spot, plus country index pages and sitemaps,
// so travellers searching "overnight parking <place>" land on Stillspot.
// Runs in the Pages deploy (node tools/spot_pages.js _site https://host/path/). Output is never committed.
const fs = require('fs'), path = require('path');
const topojson = require('../vendor/topojson-client.min.js');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || path.join(ROOT, '_site'), BASE = (process.argv[3] || 'https://stillspot.app/').replace(/\/?$/, '/');
const LABEL = {camp: 'Campsite', mh: 'Motorhome parking'};
const YES = new Set(['yes', 'designated', 'customers', 'public']);
const FAC = [['sanitary_dump_station', 'Dump station', 'Tömningsstation'], ['drinking_water', 'Drinking water', 'Dricksvatten'], ['toilets', 'Toilets', 'Toaletter'], ['shower', 'Showers', 'Duschar'], ['power_supply', 'Electricity', 'El'], ['internet_access', 'Wi-Fi', 'Wi-Fi'], ['wheelchair', 'Wheelchair accessible', 'Tillgänglig för rullstol']];
const LEN = {type: LABEL, free: 'Free', paid: 'Paid', ok: 'Overnight stays allowed', day: 'Day parking only, no overnight stays', unk: 'Motorhome parking. Overnight stays not confirmed yet: check the signs.', tent: 'Tents only: no vans, motorhomes or caravans', likely: 'Overnight stays likely (campsite or motorhome area on the map), not confirmed by a traveller yet.', private: 'Private: not open to the public',
  reg: w => `On the official tourism register (${w}). Overnight stays likely, not confirmed by a traveller yet.`,
  dogs: {yes: 'Dogs allowed', leashed: 'Dogs allowed on a lead', no: 'No dogs'}, site: 'its own website', maxstay: 'max stay', fac: 'Facilities', open: 'Open', web: 'Website',
  checked: (a, n) => `Last checked by a traveller ${a} (${n} report${n === 1 ? '' : 's'} this year).`, surveyed: a => `Last surveyed by OpenStreetMap mappers ${a}. Not checked by a Stillspot traveller yet.`, edited: a => `Map details last edited in OpenStreetMap ${a}. Not checked by a traveller yet. Been here? Check it in the app.`, unchecked: 'Not checked by a traveller yet. Been here? Check it in the app.',
  top: q => `Stillspot top spot: better than ${q}% of spots for facilities and scenery.`, openApp: 'Open in Stillspot', dir: 'Directions', near: 'Nearby places to sleep', all: c => `All overnight spots in ${c}`,
  pitch: 'Stillspot shows when travellers last confirmed this place, plus weather, water, dump stations and toilets nearby. Free, no sign-up.'};
const LSV = {type: {camp: 'Camping', mh: 'Ställplats'}, free: 'Gratis', paid: 'Betald', ok: 'Övernattning tillåten', day: 'Bara dagparkering, ingen övernattning', unk: 'Parkering för husbil. Övernattning är inte bekräftad än: kolla skyltarna.', tent: 'Bara tält: inga husbilar, campervans eller husvagnar', likely: 'Övernattning troligen tillåten (camping eller ställplats på kartan), inte bekräftad av en resenär än.', private: 'Privat: inte öppen för allmänheten',
  reg: w => `Finns i det officiella turistregistret (${w}). Övernattning troligen tillåten, inte bekräftad av en resenär än.`,
  dogs: {yes: 'Hundar tillåtna', leashed: 'Hundar tillåtna i koppel', no: 'Inga hundar'}, site: 'platsens egen webbplats', maxstay: 'max', fac: 'Faciliteter', open: 'Öppet', web: 'Webbplats',
  checked: (a, n) => `Senast kontrollerad av en resenär ${a} (${n} ${n === 1 ? 'rapport' : 'rapporter'} i år).`, surveyed: a => `Senast inventerad av OpenStreetMap-kartläggare ${a}. Ingen Stillspot-resenär har kontrollerat den än.`, edited: a => `Kartuppgifterna ändrades senast i OpenStreetMap ${a}. Ingen resenär har kontrollerat den än. Varit här? Kontrollera den i appen.`, unchecked: 'Inte kontrollerad av en resenär än. Varit här? Kontrollera den i appen.',
  top: q => `Stillspot-toppställe: bättre än ${q}% av platserna för faciliteter och natur.`, openApp: 'Öppna i Stillspot', dir: 'Vägbeskrivning', near: 'Sovplatser i närheten', all: c => `Alla övernattningsplatser i ${c}`,
  pitch: 'Stillspot visar när resenärer senast bekräftade platsen, plus väder, vatten, tömning och toaletter i närheten. Gratis, utan konto.'};
const REGW = {'es-an': 'Junta de Andalucía', 'es-vc': 'Generalitat Valenciana', pt: 'Turismo de Portugal'};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const slug = s => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ø/g, 'o').replace(/æ/g, 'ae').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'spot';
const hav = (a, b) => { const R = 6371, r = Math.PI / 180, dl = (b.lat - a.lat) * r, dn = (b.lon - a.lon) * r; const x = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };

// Countries, with polygons that wrap the antimeridian removed.
const topo = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/countries.json')));
const bboxOf = c => { let a = 180, b = 90, x = -180, d = -90; const w = v => { if (typeof v[0] === 'number') { a = Math.min(a, v[0]); x = Math.max(x, v[0]); b = Math.min(b, v[1]); d = Math.max(d, v[1]); } else v.forEach(w); }; w(c); return [a, b, x, d]; };
const feats = topojson.feature(topo, topo.objects.countries).features.filter(f => f.geometry).map(f => {
  const polys = (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).filter(p => { const b = bboxOf(p); return b[2] - b[0] < 180; });
  return {name: f.properties.name, polys: polys.map(p => ({p, b: bboxOf(p)}))};
});
const inRing = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
const countryAt = (lat, lon) => {
  for (const [dy, dx] of [[0, 0], [.05, 0], [-.05, 0], [0, .05], [0, -.05], [.15, .15], [-.15, -.15], [.15, -.15], [-.15, .15], [.3, 0], [-.3, 0], [0, .3], [0, -.3]]) {
    const x = lon + dx, y = lat + dy;
    for (const f of feats) for (const {p, b} of f.polys) if (x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && inRing(p[0], x, y) && !p.slice(1).some(h => inRing(h, x, y))) return f.name;
  }
  return '';
};

// Traveller reports (merged by the community workflow) and the overnight rules from the app.
const comm = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'data/community.json'))); } catch (e) { return {}; } })();
const reports = new Map(); for (const r of comm.reports || []) (reports.get(r.spot_key) || reports.set(r.spot_key, []).get(r.spot_key)).push(r);
global.window = {}; require('../js/content.js'); const RULES = window.StillContent.RULES;
const SV_RULES = {
  short: 'Övernatta där skyltarna tillåter. Allemansrätten gäller tält, inte fordon.',
  body: ['Allemansrätten låter dig vandra och tälta en natt eller två på avstånd från bostäder. Den gäller inte motorfordon.',
    'Du kan oftast sova i husbilen på allmänna parkeringar och rastplatser om ingen skylt förbjuder det. En natt och sedan vidare är normen.',
    'Terrängkörning på barmark är förbjuden, så håll dig på vägar och riktiga parkeringsytor.',
    'Många kustorter förbjuder övernattning på sommaren. Håll utkik efter "Förbud mot camping" eller tidsgränser på parkeringsskyltar.',
    'Töm grå- och svartvatten vid tömningsstationer. Att tömma i naturen eller på rastplatser är olagligt och ger böter.']};
const ago = (ms, sv) => { const d = Math.max(0, Math.round((Date.now() - ms) / 864e5)); return sv ? (d < 1 ? 'i dag' : d < 2 ? 'i går' : d < 60 ? `för ${d} dagar sedan` : d < 730 ? `för ${Math.round(d / 30)} månader sedan` : `för ${Math.round(d / 365)} år sedan`) : (d < 1 ? 'today' : d < 2 ? 'yesterday' : d < 60 ? `${d} days ago` : d < 730 ? `${Math.round(d / 30)} months ago` : `${Math.round(d / 365)} years ago`); };
// Same logic as the app: traveller reports first, then OSM tags.
function status(s) {
  const all = (reports.get(`${s.t}:${s.lon.toFixed(4)}:${s.lat.toFixed(4)}`) || []).filter(r => Date.now() - Date.parse(r.created_at) < 365 * 864e5);
  // A note on its own (overnight "unsure", nothing else) is shown but is not a check.
  const rs = all.filter(r => !(r.overnight === 'unsure' && !r.dog && !r.price && !r.quiet && !r.has?.length && r.sig == null && r.tilt == null && r.db == null));
  const notes = all.filter(r => r.note).sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, 5);
  const yes = rs.filter(r => r.overnight === 'yes').length, no = rs.filter(r => r.overnight === 'no').length, g = s.g;
  const last = Math.max(0, ...rs.map(r => Date.parse(r.created_at)));
  const tentOnly = (g.tents === 'only' || g.caravans === 'no' || g.backcountry === 'yes') && !YES.has(g.motorhome) && !YES.has(g.caravans);
  const ov = no > yes ? 'day' : yes ? 'yes' : g.overnight === 'no' || g.maxstay === '0' ? 'day' : ['private', 'no', 'members'].includes(g.access) ? 'private' : s.t === 'camp' && tentOnly ? 'tent' : g.overnight === 'yes' ? 'yes' : g.amenity === 'parking' ? 'unk' : 'likely';
  // Dogs: newest traveller answer, then the place's own website, then OpenStreetMap.
  const dr = rs.filter(r => ['yes', 'leashed', 'no'].includes(r.dog)).sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0];
  const dog = dr ? [dr.dog] : g._web?.dog ? [g._web.dog, g._web.q] : {yes: ['yes'], leashed: ['leashed'], no: ['no']}[g.dog] || null;
  const survey = Date.parse(g.check_date || g['survey:date'] || '') || 0;
  return {ov, dog, last, survey, ed: Date.parse(g._ed || '') || 0, n: rs.length, notes};
}

// Load every named sleep spot.
const spots = [], dumps = [];
for (const f of fs.readdirSync(path.join(ROOT, 'data/t'))) {
  for (const [t, lon, lat, n, g, , q] of JSON.parse(fs.readFileSync(path.join(ROOT, 'data/t', f)))) {
    if ((t === 'camp' || t === 'mh') && n) spots.push({t, lon, lat, n, g: g || {}, q: q || 0});
    if (t === 'dump' || ((t === 'camp' || t === 'mh') && YES.has((g || {}).sanitary_dump_station))) dumps.push({t, lon, lat, n: n || '', fee: (g || {}).fee});
  }
}
const grid = new Map(), cell = (lat, lon) => Math.floor(lat * 4) + ':' + Math.floor(lon * 2);
for (const s of spots) {
  s.cc = countryAt(s.lat, s.lon) || 'Europe';
  s.file = slug(s.n) + '-' + Math.round(s.lat * 1e3) + '-' + Math.round(s.lon * 1e3) + '.html';
  const c = cell(s.lat, s.lon); grid.has(c) ? grid.get(c).push(s) : grid.set(c, [s]);
}
const near = s => { const out = []; const a = Math.floor(s.lat * 4), b = Math.floor(s.lon * 2); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of grid.get((a + i) + ':' + (b + j)) || []) if (o !== s) out.push([o, hav(s, o)]); return out.sort((x, y) => x[1] - y[1]).slice(0, 6); };

const page = (title, desc, canon, body, ld, lang = 'en') => `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${canon}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${canon}"><meta property="og:image" content="${BASE}icons/og.jpg"><meta name="twitter:card" content="summary_large_image"><link rel="stylesheet" href="s.css">${ld ? `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>` : ''}</head><body><header><a href="${BASE}" class="logo">Stillspot</a></header><main>${body}</main><footer>Place data © OpenStreetMap contributors (ODbL) via Overture Maps. ${lang === 'sv' ? 'Stillspot är gratis: färska övernattningsplatser kontrollerade av resenärer.' : 'Stillspot is free: fresh overnight spots checked by travellers.'}</footer></body></html>`;

const dir = path.join(OUT, 's'); fs.mkdirSync(dir, {recursive: true});
fs.writeFileSync(path.join(dir, 's.css'), '.bad{color:#ff8a7a;font-weight:600}body{margin:0;font:17px/1.55 system-ui,sans-serif;background:#0f2a30;color:#f3efe6}header,main,footer{max-width:760px;margin:0 auto;padding:14px 18px}.logo{font-weight:700;color:#ffb020;text-decoration:none;font-size:20px}h1{font-size:28px;line-height:1.2;margin:8px 0}a{color:#7fd1e0}.ok{color:#7fd17a;font-weight:600}.btn{display:inline-block;background:#ff5d3a;color:#fff;padding:12px 18px;border-radius:12px;text-decoration:none;font-weight:600;margin:6px 8px 6px 0}.alt{background:#1f4a52}ul{padding-left:20px}footer{color:#9bb;font-size:13px}');
const byCountry = new Map();
for (const s of spots) {
  const g = s.g, sv = s.cc === 'Sweden', L = sv ? LSV : LEN, label = L.type[s.t], fac = FAC.filter(([k]) => YES.has(g[k]) || /^\d/.test(g[k] || '')).map(x => sv ? x[2] : x[1]);
  const fee = g.fee === 'no' ? L.free : g.fee === 'yes' ? L.paid : '', st = status(s), cc = sv ? 'Sverige' : s.cc;
  const app = `${BASE}?s=${s.t},${s.lat},${s.lon}`, canon = BASE + 's/' + s.file;
  const title = sv ? `${s.n}: ${s.t === 'mh' ? 'ställplats för husbil' : 'camping'} i Sverige | Stillspot` : `${s.n}: ${s.t === 'mh' ? 'motorhome overnight parking' : 'campsite'} in ${s.cc} | Stillspot`;
  const desc = sv ? `${s.n} är en ${label.toLowerCase()} i Sverige.${fee ? ' ' + fee + '.' : ''}${fac.length ? ' ' + fac.join(', ') + '.' : ''} Se om övernattning är tillåten, färska kontroller från resenärer, väder och platser i närheten.`
    : `${s.n} is a ${label.toLowerCase()} in ${s.cc}.${fee ? ' ' + fee + '.' : ''}${fac.length ? ' ' + fac.join(', ') + '.' : ''} See if overnight stays are allowed, recent traveller checks, weather and nearby spots.`;
  const fresh = st.last ? L.checked(ago(st.last, sv), st.n) : st.survey ? L.surveyed(ago(st.survey, sv)) : st.ed ? L.edited(ago(st.ed, sv)) : L.unchecked;
  const body = `<p>${label} · ${esc(cc)}${fee ? ' · ' + fee : ''}</p><h1>${esc(s.n)}</h1>
<p class="${st.ov === 'yes' ? 'ok' : ['day', 'tent', 'private'].includes(st.ov) ? 'bad' : ''}">${st.ov === 'likely' && REGW[g._reg?.s] ? L.reg(REGW[g._reg.s]) : L[st.ov === 'yes' ? 'ok' : st.ov]}${g.maxstay && g.maxstay !== '0' ? ` (${L.maxstay} ${esc(g.maxstay)})` : ''}</p><p>${fresh}</p>
${st.dog ? `<p class="${st.dog[0] === 'no' ? 'bad' : 'ok'}">${L.dogs[st.dog[0]]}${st.dog[1] ? ` (${L.site}: "${esc(st.dog[1])}")` : ''}</p>` : ''}${fac.length ? `<p><b>${L.fac}:</b> ${esc(fac.join(', '))}</p>` : ''}${g.opening_hours ? `<p><b>${L.open}:</b> ${esc(g.opening_hours)}</p>` : ''}${g.website ? `<p><a href="${esc(g.website)}" rel="nofollow noopener">${L.web}</a></p>` : ''}
${s.q >= 85 ? `<p>${L.top(s.q)}</p>` : ''}
${st.notes.length ? `<h2>${sv ? 'Anteckningar från resenärer' : 'Traveller notes'}</h2><ul>${st.notes.map(r => `<li>${esc(r.note)} <small>(${ago(Date.parse(r.created_at), sv)})</small></li>`).join('')}</ul>` : ''}
<p><a class="btn" href="${app}">${L.openApp}</a><a class="btn alt" href="https://www.google.com/maps/dir/?api=1&amp;destination=${s.lat},${s.lon}">${L.dir}</a></p>
<p>${L.pitch}</p>
${near(s).length ? `<h2>${L.near}</h2><ul>${near(s).map(([o, d]) => `<li><a href="${o.file}">${esc(o.n)}</a> · ${d.toFixed(1)} km</li>`).join('')}</ul>` : ''}
<details><summary>${sv ? 'Äger du platsen? Lägg till en Stillspot-skylt på din webbplats' : 'Own this place? Add a Stillspot badge to your website'}</summary><p>${sv ? 'Klistra in koden på din webbplats. Gäster ser att platsen kontrolleras av resenärer.' : 'Paste this code on your website so guests can see the place is checked by travellers.'}</p><textarea readonly rows="3" style="width:100%">&lt;a href="${canon}"&gt;&lt;img src="${BASE}icons/badge.svg" width="200" height="56" alt="${esc(s.n)} on Stillspot"&gt;&lt;/a&gt;</textarea></details>
<p><a href="${slug(s.cc)}.html">${L.all(esc(cc))}</a>${sv ? ` · <a href="var-far-man-sova-med-husbil-i-sverige.html">Var får man sova med husbil i Sverige?</a>` : RULES[s.cc] ? ` · <a href="overnight-rules-${slug(s.cc)}.html">Overnight rules in ${esc(s.cc)}</a>` : ''}</p>`;
  const ld = {'@context': 'https://schema.org', '@type': s.t === 'camp' ? 'Campground' : 'ParkingFacility', name: s.n, url: canon, geo: {'@type': 'GeoCoordinates', latitude: s.lat, longitude: s.lon}, address: {'@type': 'PostalAddress', addressCountry: s.cc}};
  if (g.website) ld.sameAs = g.website;
  fs.writeFileSync(path.join(dir, s.file), page(title, desc, canon, body, ld, sv ? 'sv' : 'en'));
  (byCountry.get(s.cc) || byCountry.set(s.cc, []).get(s.cc)).push(s);
}
const countries = [...byCountry.keys()].sort();
for (const cc of countries) {
  const list = byCountry.get(cc).sort((a, b) => b.q - a.q), file = slug(cc) + '.html';
  fs.writeFileSync(path.join(dir, file), page(`Overnight spots and campsites in ${cc} | Stillspot`, `${list.length} campsites and motorhome parkings in ${cc}, with facilities, overnight rules and recent traveller checks.`, BASE + 's/' + file,
    `<h1>Overnight spots in ${esc(cc)}</h1><p>${list.length} campsites and motorhome parkings, best first. <a class="btn" href="${BASE}">Open the map</a></p><ul>${list.map(s => `<li><a href="${s.file}">${esc(s.n)}</a> · ${LABEL[s.t]}</li>`).join('')}</ul>`));
}
// Guides: the questions people actually type into Google.
const guides = [];
const guide = (file, lang, title, desc, h1, body) => { fs.writeFileSync(path.join(dir, file), page(title, desc, BASE + 's/' + file, `<h1>${esc(h1)}</h1>${body}`, null, lang)); guides.push([file, h1]); };
const li = list => `<ul>${list.map(s => `<li><a href="${s.file}">${esc(s.n)}</a> · ${s.t === 'mh' ? (s.cc === 'Sweden' ? 'Ställplats' : 'Motorhome parking') : (s.cc === 'Sweden' ? 'Camping' : 'Campsite')}${s.g.fee === 'no' ? (s.cc === 'Sweden' ? ' · gratis' : ' · free') : ''}</li>`).join('')}</ul>`;
const cta = sv => `<p><a class="btn" href="${BASE}">${sv ? 'Öppna kartan' : 'Open the map'}</a></p>`;
for (const cc of Object.keys(RULES)) {
  const R = RULES[cc], top = (byCountry.get(cc) || []).slice(0, 25), free = (byCountry.get(cc) || []).filter(s => s.g.fee === 'no');
  guide(`overnight-rules-${slug(cc)}.html`, 'en', `Where can you sleep in a campervan in ${cc}? Overnight rules | Stillspot`, `${R.short} Plain-language overnight parking rules for campervans and motorhomes in ${cc}, plus the best spots.`,
    `Where can you sleep in a campervan in ${cc}?`, `<p><b>${esc(R.short)}</b></p><ul>${R.body.map(b => `<li>${esc(b)}</li>`).join('')}</ul><p>A plain summary, not legal advice. Local signs always win.</p>${cta()}<h2>Top places to sleep in ${esc(cc)}</h2>${li(top)}${free.length ? `<h2>Free spots in ${esc(cc)} (${free.length})</h2>${li(free.slice(0, 100))}` : ''}`);
}
const se = byCountry.get('Sweden') || [], seFree = se.filter(s => s.g.fee === 'no');
guide('var-far-man-sova-med-husbil-i-sverige.html', 'sv', 'Var får man sova med husbil i Sverige? Regler och bästa platserna | Stillspot', 'Var får man övernatta med husbil eller campervan i Sverige? Regler i klartext, allemansrätten, och de bästa ställplatserna.',
  'Var får man sova med husbil i Sverige?', `<p><b>${SV_RULES.short}</b></p><ul>${SV_RULES.body.map(b => `<li>${esc(b)}</li>`).join('')}</ul><p>En enkel sammanfattning, inte juridisk rådgivning. Lokala skyltar gäller alltid.</p>${cta(1)}<h2>Bästa platserna att sova på</h2>${li(se.slice(0, 40))}<p><a href="gratis-stallplatser-i-sverige.html">Gratis ställplatser i Sverige</a> · <a href="tomningsstationer-husbil-sverige.html">Tömningsstationer för husbil</a></p>`);
guide('gratis-stallplatser-i-sverige.html', 'sv', `Gratis ställplatser och camping i Sverige (${seFree.length} platser) | Stillspot`, `${seFree.length} gratis ställplatser, rastplatser och enkla campingar i Sverige, med faciliteter och färska kontroller från resenärer.`,
  'Gratis ställplatser i Sverige', `<p>${seFree.length} platser där det är gratis att stå enligt OpenStreetMap. Kontrollera skyltar på plats, och hjälp nästa resenär genom att bekräfta platsen i appen.</p>${cta(1)}${li(seFree)}`);
const seDump = dumps.filter(d => d.lat > 55 && d.lat < 69.1 && d.lon > 10.9 && d.lon < 24.2 && countryAt(d.lat, d.lon) === 'Sweden').sort((a, b) => a.lat - b.lat);
guide('tomningsstationer-husbil-sverige.html', 'sv', `Tömningsstationer för husbil i Sverige (${seDump.length}) | Stillspot`, `Karta och lista över ${seDump.length} tömningsstationer för gråvatten och toalettkassett i Sverige, från söder till norr.`,
  'Tömningsstationer för husbil i Sverige', `<p>${seDump.length} platser där du kan tömma gråvatten och toalettkassett, från söder till norr. Att tömma i naturen eller på rastplatser är olagligt och ger böter.</p>${cta(1)}<ul>${seDump.map(d => `<li><a href="${BASE}?s=${d.t},${d.lat},${d.lon}">${esc(!d.n || /dump/i.test(d.n) ? 'Tömningsstation' + (d.n && !/^dump station$/i.test(d.n) ? ' · ' + d.n.replace(/\s*dump station/i, '') : '') : d.n)}</a>${d.fee === 'no' ? ' · gratis' : ''} · <a href="https://www.google.com/maps?q=${d.lat},${d.lon}" rel="nofollow">karta</a></li>`).join('')}</ul>`);

// Town pages: "Ställplatser och camping nära Smögen" / "Campervan spots near Lofoten". Nordic towns from Overture divisions.
const CCN = {SE: 'Sweden', NO: 'Norway', FI: 'Finland', DK: 'Denmark'};
const towns = JSON.parse(fs.readFileSync(path.join(__dirname, 'towns.json'))), usedSlug = new Set(), townPages = [];
for (const [name, c2, rank, lon, lat] of towns.sort((a, b) => b[2] - a[2])) {
  const R = [12, 20, 25][rank], need = rank ? 3 : 5, me = {lat, lon}, a = Math.floor(lat * 4), b = Math.floor(lon * 2), list = [];
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const o of grid.get((a + i) + ':' + (b + j)) || []) { const d = hav(me, o); if (d <= R) list.push([o, d]); }
  if (list.length < need) continue;
  list.sort((x, y) => (y[0].q - y[1] * 2) - (x[0].q - x[1] * 2));
  const sv = c2 === 'SE', cc = CCN[c2]; let f = (sv ? 'nara-' : 'near-') + slug(name) + (sv ? '' : '-' + slug(cc)); if (usedSlug.has(f)) f += '-' + Math.round(lat * 100); usedSlug.add(f); f += '.html';
  const free = list.filter(([o]) => o.g.fee === 'no').length;
  const title = sv ? `Ställplatser och camping nära ${name} (${list.length}) | Stillspot` : `Campervan and motorhome spots near ${name}, ${cc} (${list.length}) | Stillspot`;
  const desc = sv ? `${list.length} ställplatser och campingar inom ${R} km från ${name}${free ? `, varav ${free} gratis` : ''}. Faciliteter, regler och färska kontroller från resenärer.` : `${list.length} campsites and motorhome parkings within ${R} km of ${name}${free ? `, ${free} of them free` : ''}. Facilities, overnight rules and recent traveller checks.`;
  const body = `<h1>${sv ? 'Ställplatser och camping nära' : 'Places to sleep near'} ${esc(name)}</h1><p>${esc(desc.replace(/ \| Stillspot$/, ''))}</p><p><a class="btn" href="${BASE}?at=${lat},${lon}">${sv ? 'Öppna kartan' : 'Open the map'}</a></p>
<ul>${list.slice(0, 60).map(([o, d]) => `<li><a href="${o.file}">${esc(o.n)}</a> · ${d.toFixed(0)} km${o.g.fee === 'no' ? (sv ? ' · gratis' : ' · free') : ''}${o.q >= 85 ? ' · ★' : ''}</li>`).join('')}</ul>
<p>${sv ? '<a href="var-far-man-sova-med-husbil-i-sverige.html">Var får man sova med husbil i Sverige?</a>' : RULES[cc] ? `<a href="overnight-rules-${slug(cc)}.html">Overnight rules in ${esc(cc)}</a>` : ''}</p>`;
  fs.writeFileSync(path.join(dir, f), page(title, desc, BASE + 's/' + f, body, null, sv ? 'sv' : 'en'));
  townPages.push([f, name, cc, lat, lon]);
}

fs.writeFileSync(path.join(dir, 'index.html'), page('Campsites and overnight parking across Europe | Stillspot', 'Find a fresh place to sleep tonight: campsites and motorhome parkings across Europe, checked by travellers.', BASE + 's/',
  `<h1>Overnight spots by country</h1><h2>Towns</h2><p>${townPages.map(([f, n]) => `<a href="${f}">${esc(n)}</a>`).join(' · ')}</p><h2>Guides</h2><ul>${guides.map(([f, h]) => `<li><a href="${f}">${esc(h)}</a></li>`).join('')}</ul><h2>Countries</h2><ul>${countries.map(cc => `<li><a href="${slug(cc)}.html">${esc(cc)}</a> · ${byCountry.get(cc).length}</li>`).join('')}</ul>`));

const urls = [BASE, BASE + 's/', ...townPages.map(([f]) => BASE + 's/' + f), ...guides.map(([f]) => BASE + 's/' + f), ...countries.map(cc => BASE + 's/' + slug(cc) + '.html'), ...spots.map(s => BASE + 's/' + s.file)];
const maps = [];
for (let i = 0; i < urls.length; i += 45000) { const f = `sitemap-${maps.length + 1}.xml`; maps.push(f); fs.writeFileSync(path.join(OUT, f), `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.slice(i, i + 45000).map(u => `<url><loc>${esc(u)}</loc></url>`).join('')}</urlset>`); }
fs.writeFileSync(path.join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${maps.map(f => `<sitemap><loc>${BASE}${f}</loc></sitemap>`).join('')}</sitemapindex>`);
fs.writeFileSync(path.join(OUT, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${BASE}sitemap.xml\n`);
console.log(`${spots.length} spot pages, ${countries.length} countries`);
