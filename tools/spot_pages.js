// Build a small static web page for every named sleep spot, plus country index pages and sitemaps,
// so travellers searching "overnight parking <place>" land on Roamquest.
// Runs in the Pages deploy (node tools/spot_pages.js _site https://host/path/). Output is never committed.
const fs = require('fs'), path = require('path');
const topojson = require('../vendor/topojson-client.min.js');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || path.join(ROOT, '_site'), BASE = (process.argv[3] || 'https://josefhughes.github.io/Campervan/').replace(/\/?$/, '/');
const LABEL = {camp: 'Campsite', mh: 'Motorhome parking'};
const YES = new Set(['yes', 'designated', 'customers', 'public']);
const FAC = [['sanitary_dump_station', 'Dump station'], ['drinking_water', 'Drinking water'], ['toilets', 'Toilets'], ['shower', 'Showers'], ['power_supply', 'Electricity'], ['internet_access', 'Wi-Fi'], ['dog', 'Dogs allowed']];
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

// Load every named sleep spot.
const spots = [];
for (const f of fs.readdirSync(path.join(ROOT, 'data/t'))) {
  for (const [t, lon, lat, n, g, , q] of JSON.parse(fs.readFileSync(path.join(ROOT, 'data/t', f)))) {
    if ((t === 'camp' || t === 'mh') && n) spots.push({t, lon, lat, n, g: g || {}, q: q || 0});
  }
}
const grid = new Map(), cell = (lat, lon) => Math.floor(lat * 4) + ':' + Math.floor(lon * 2);
for (const s of spots) {
  s.cc = countryAt(s.lat, s.lon) || 'Europe';
  s.file = slug(s.n) + '-' + Math.round(s.lat * 1e3) + '-' + Math.round(s.lon * 1e3) + '.html';
  const c = cell(s.lat, s.lon); grid.has(c) ? grid.get(c).push(s) : grid.set(c, [s]);
}
const near = s => { const out = []; const a = Math.floor(s.lat * 4), b = Math.floor(s.lon * 2); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of grid.get((a + i) + ':' + (b + j)) || []) if (o !== s) out.push([o, hav(s, o)]); return out.sort((x, y) => x[1] - y[1]).slice(0, 6); };

const page = (title, desc, canon, body, ld) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${canon}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${canon}"><meta property="og:image" content="${BASE}icons/og.jpg"><meta name="twitter:card" content="summary_large_image"><link rel="stylesheet" href="s.css">${ld ? `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>` : ''}</head><body><header><a href="${BASE}" class="logo">Roamquest</a></header><main>${body}</main><footer>Place data © OpenStreetMap contributors (ODbL) via Overture Maps. Roamquest is free: fresh overnight spots checked by travellers.</footer></body></html>`;

const dir = path.join(OUT, 's'); fs.mkdirSync(dir, {recursive: true});
fs.writeFileSync(path.join(dir, 's.css'), 'body{margin:0;font:17px/1.55 system-ui,sans-serif;background:#0f2a30;color:#f3efe6}header,main,footer{max-width:760px;margin:0 auto;padding:14px 18px}.logo{font-weight:700;color:#ffb020;text-decoration:none;font-size:20px}h1{font-size:28px;line-height:1.2;margin:8px 0}a{color:#7fd1e0}.ok{color:#7fd17a;font-weight:600}.btn{display:inline-block;background:#ff5d3a;color:#fff;padding:12px 18px;border-radius:12px;text-decoration:none;font-weight:600;margin:6px 8px 6px 0}.alt{background:#1f4a52}ul{padding-left:20px}footer{color:#9bb;font-size:13px}');
const byCountry = new Map();
for (const s of spots) {
  const g = s.g, label = LABEL[s.t], fac = FAC.filter(([k]) => YES.has(g[k]) || /^\d/.test(g[k] || '')).map(x => x[1]);
  const fee = g.fee === 'no' ? 'Free' : g.fee === 'yes' ? 'Paid' : '';
  const app = `${BASE}?s=${s.t},${s.lat},${s.lon}`, canon = BASE + 's/' + s.file;
  const title = `${s.n}: ${s.t === 'mh' ? 'motorhome overnight parking' : 'campsite'} in ${s.cc} | Roamquest`;
  const desc = `${s.n} is a ${label.toLowerCase()} in ${s.cc}.${fee ? ' ' + fee + '.' : ''}${fac.length ? ' ' + fac.join(', ') + '.' : ''} See if overnight stays are allowed, recent traveller checks, weather and nearby spots.`;
  const body = `<p>${label} · ${esc(s.cc)}${fee ? ' · ' + fee : ''}</p><h1>${esc(s.n)}</h1>
<p class="ok">Overnight stays allowed${g.maxstay ? ' (max stay ' + esc(g.maxstay) + ')' : ''}</p>
${fac.length ? `<p><b>Facilities:</b> ${esc(fac.join(', '))}</p>` : ''}${g.opening_hours ? `<p><b>Open:</b> ${esc(g.opening_hours)}</p>` : ''}${g.website ? `<p><a href="${esc(g.website)}" rel="nofollow noopener">Website</a></p>` : ''}
${s.q >= 85 ? `<p>Roamquest top spot: better than ${s.q}% of spots for facilities and scenery.</p>` : ''}
<p><a class="btn" href="${app}">Open in Roamquest</a><a class="btn alt" href="https://www.google.com/maps/dir/?api=1&amp;destination=${s.lat},${s.lon}">Directions</a></p>
<p>Roamquest shows when travellers last confirmed this place, plus weather, water, dump stations and toilets nearby. Free, no sign-up.</p>
${near(s).length ? `<h2>Nearby places to sleep</h2><ul>${near(s).map(([o, d]) => `<li><a href="${o.file}">${esc(o.n)}</a> · ${d.toFixed(1)} km</li>`).join('')}</ul>` : ''}
<p><a href="${slug(s.cc)}.html">All overnight spots in ${esc(s.cc)}</a></p>`;
  const ld = {'@context': 'https://schema.org', '@type': s.t === 'camp' ? 'Campground' : 'ParkingFacility', name: s.n, url: canon, geo: {'@type': 'GeoCoordinates', latitude: s.lat, longitude: s.lon}, address: {'@type': 'PostalAddress', addressCountry: s.cc}};
  if (g.website) ld.sameAs = g.website;
  fs.writeFileSync(path.join(dir, s.file), page(title, desc, canon, body, ld));
  (byCountry.get(s.cc) || byCountry.set(s.cc, []).get(s.cc)).push(s);
}
const countries = [...byCountry.keys()].sort();
for (const cc of countries) {
  const list = byCountry.get(cc).sort((a, b) => b.q - a.q), file = slug(cc) + '.html';
  fs.writeFileSync(path.join(dir, file), page(`Overnight spots and campsites in ${cc} | Roamquest`, `${list.length} campsites and motorhome parkings in ${cc}, with facilities, overnight rules and recent traveller checks.`, BASE + 's/' + file,
    `<h1>Overnight spots in ${esc(cc)}</h1><p>${list.length} campsites and motorhome parkings, best first. <a class="btn" href="${BASE}">Open the map</a></p><ul>${list.map(s => `<li><a href="${s.file}">${esc(s.n)}</a> · ${LABEL[s.t]}</li>`).join('')}</ul>`));
}
fs.writeFileSync(path.join(dir, 'index.html'), page('Campsites and overnight parking across Europe | Roamquest', 'Find a fresh place to sleep tonight: campsites and motorhome parkings across Europe, checked by travellers.', BASE + 's/',
  `<h1>Overnight spots by country</h1><ul>${countries.map(cc => `<li><a href="${slug(cc)}.html">${esc(cc)}</a> · ${byCountry.get(cc).length}</li>`).join('')}</ul>`));

const urls = [BASE, BASE + 's/', ...countries.map(cc => BASE + 's/' + slug(cc) + '.html'), ...spots.map(s => BASE + 's/' + s.file)];
const maps = [];
for (let i = 0; i < urls.length; i += 45000) { const f = `sitemap-${maps.length + 1}.xml`; maps.push(f); fs.writeFileSync(path.join(OUT, f), `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.slice(i, i + 45000).map(u => `<url><loc>${esc(u)}</loc></url>`).join('')}</urlset>`); }
fs.writeFileSync(path.join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${maps.map(f => `<sitemap><loc>${BASE}${f}</loc></sitemap>`).join('')}</sitemapindex>`);
console.log(`${spots.length} spot pages, ${countries.length} countries`);
