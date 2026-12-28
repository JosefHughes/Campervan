// Build a small static web page for every named sleep spot, plus country index pages and sitemaps,
// so travellers searching "overnight parking <place>" land on Stillspot.
// Runs in the Pages deploy (node tools/spot_pages.js _site https://host/path/). Output is never committed.
const fs = require('fs'), path = require('path');
const topojson = require('../vendor/topojson-client.min.js');
const ROOT = path.join(__dirname, '..'), OUT = process.argv[2] || path.join(ROOT, '_site'), BASE = (process.argv[3] || 'https://stillspot.app/').replace(/\/?$/, '/');
const LABEL = {camp: 'Campsite', mh: 'Motorhome parking'};
const YES = new Set(['yes', 'designated', 'customers', 'public']);
// [tag, en, sv, de, nl, fr]
const FAC = [['sanitary_dump_station', 'Dump station', 'Tömningsstation', 'Entsorgungsstation', 'Lozingspunt', 'Aire de vidange'], ['drinking_water', 'Drinking water', 'Dricksvatten', 'Trinkwasser', 'Drinkwater', 'Eau potable'], ['toilets', 'Toilets', 'Toaletter', 'Toiletten', 'Toiletten', 'Toilettes'], ['shower', 'Showers', 'Duschar', 'Duschen', 'Douches', 'Douches'], ['power_supply', 'Electricity', 'El', 'Strom', 'Stroom', 'Électricité'], ['internet_access', 'Wi-Fi', 'Wi-Fi', 'WLAN', 'Wifi', 'Wi-Fi'], ['wheelchair', 'Wheelchair accessible', 'Tillgänglig för rullstol', 'Rollstuhlgerecht', 'Rolstoeltoegankelijk', 'Accessible en fauteuil roulant']];
const FI = {en: 1, sv: 2, de: 3, nl: 4, fr: 5};
const LEN = {type: LABEL, free: 'Free', paid: 'Paid', ok: 'Overnight stays allowed', day: 'Day parking only, no overnight stays', unk: 'Motorhome parking. Overnight stays not confirmed yet: check the signs.', tent: 'Tents only: no vans, motorhomes or caravans', likely: 'Overnight stays likely (campsite or motorhome area on the map), not confirmed by a traveller yet.', private: 'Private: not open to the public', dogs: {yes: 'Dogs allowed', leashed: 'Dogs allowed on a lead', no: 'No dogs'}, site: 'its own website', src: 'Source', maxstay: 'max stay', fac: 'Facilities', open: 'Open', web: 'Website',
  reg: w => `On the official tourism register (${w}). Overnight stays likely, not confirmed by a traveller yet.`,
  official: a => `Its official tourism register entry and its own website, showing this season, agree (checked ${a}). Not yet checked by a Stillspot traveller.`, checked: (a, n) => `Last checked by a traveller ${a} (${n} report${n === 1 ? '' : 's'} this year).`, surveyed: a => `Last surveyed by OpenStreetMap mappers ${a}. Not checked by a Stillspot traveller yet.`, edited: a => `Map details last edited in OpenStreetMap ${a}. Not checked by a traveller yet. Been here? Check it in the app.`, unchecked: 'Not checked by a traveller yet. Been here? Check it in the app.',
  top: n => `Stillspot top spot: ${n} independent sources agree, including a traveller who stayed.`, openApp: 'Open in Stillspot', dir: 'Directions', near: 'Nearby places to sleep', all: c => `All overnight spots in ${c}`,
  pitch: 'Stillspot shows when travellers last confirmed this place, plus weather, water, dump stations and toilets nearby. Free, no sign-up.'};
const LSV = {type: {camp: 'Camping', mh: 'Ställplats'}, free: 'Gratis', paid: 'Betald', ok: 'Övernattning tillåten', day: 'Bara dagparkering, ingen övernattning', unk: 'Parkering för husbil. Övernattning är inte bekräftad än: kolla skyltarna.', tent: 'Bara tält: inga husbilar, campervans eller husvagnar', likely: 'Övernattning troligen tillåten (camping eller ställplats på kartan), inte bekräftad av en resenär än.', private: 'Privat: inte öppen för allmänheten', dogs: {yes: 'Hundar tillåtna', leashed: 'Hundar tillåtna i koppel', no: 'Inga hundar'}, site: 'platsens egen webbplats', src: 'Källa', maxstay: 'max', fac: 'Faciliteter', open: 'Öppet', web: 'Webbplats',
  reg: w => `Finns i det officiella turistregistret (${w}). Övernattning troligen tillåten, inte bekräftad av en resenär än.`,
  official: a => `Det officiella turistregistret och platsens egen webbplats, med årets säsong, stämmer överens (kontrollerat ${a}). Ännu inte kontrollerad av en Stillspot-resenär.`, checked: (a, n) => `Senast kontrollerad av en resenär ${a} (${n} ${n === 1 ? 'rapport' : 'rapporter'} i år).`, surveyed: a => `Senast inventerad av OpenStreetMap-kartläggare ${a}. Ingen Stillspot-resenär har kontrollerat den än.`, edited: a => `Kartuppgifterna ändrades senast i OpenStreetMap ${a}. Ingen resenär har kontrollerat den än. Varit här? Kontrollera den i appen.`, unchecked: 'Inte kontrollerad av en resenär än. Varit här? Kontrollera den i appen.',
  top: n => `Stillspot-toppställe: ${n} oberoende källor är överens, bland dem en resenär som sov här.`, openApp: 'Öppna i Stillspot', dir: 'Vägbeskrivning', near: 'Sovplatser i närheten', all: c => `Alla övernattningsplatser i ${c}`,
  pitch: 'Stillspot visar när resenärer senast bekräftade platsen, plus väder, vatten, tömning och toaletter i närheten. Gratis, utan konto.'};
// German and Dutch for the Iberian winter sun coast, where most overwinterers are German and Dutch.
const LDE = {type: {camp: 'Campingplatz', mh: 'Wohnmobilstellplatz'}, free: 'Kostenlos', paid: 'Kostenpflichtig', ok: 'Übernachten erlaubt', day: 'Nur Tagesparken, kein Übernachten', unk: 'Parkplatz für Wohnmobile. Übernachten noch nicht bestätigt: Schilder beachten.', tent: 'Nur Zelte: keine Wohnmobile, Vans oder Wohnwagen', likely: 'Übernachten wahrscheinlich (Campingplatz oder Stellplatz laut Karte), noch nicht von Reisenden bestätigt.', private: 'Privat: nicht öffentlich', dogs: {yes: 'Hunde erlaubt', leashed: 'Hunde an der Leine erlaubt', no: 'Keine Hunde'}, site: 'eigene Website', src: 'Quelle', maxstay: 'max.', fac: 'Ausstattung', open: 'Geöffnet', web: 'Webseite',
  reg: w => `Im amtlichen Tourismusregister (${w}). Übernachten wahrscheinlich, noch von keinem Reisenden bestätigt.`,
  official: a => `Amtliches Tourismusregister und die eigene Website mit der aktuellen Saison stimmen überein (geprüft ${a}). Noch von keinem Stillspot-Reisenden geprüft.`, checked: (a, n) => `Zuletzt von Reisenden geprüft: ${a} (${n} ${n === 1 ? 'Meldung' : 'Meldungen'} in diesem Jahr).`, surveyed: a => `Zuletzt von OpenStreetMap-Kartierern erfasst: ${a}. Noch von keinem Stillspot-Reisenden geprüft.`, edited: a => `Kartendaten zuletzt in OpenStreetMap geändert: ${a}. Noch nicht von Reisenden geprüft. Warst du hier? Prüfe den Platz in der App.`, unchecked: 'Noch nicht von Reisenden geprüft. Warst du hier? Prüfe den Platz in der App.',
  top: n => `Stillspot-Top-Platz: ${n} unabhängige Quellen stimmen überein, darunter Reisende, die hier übernachtet haben.`, openApp: 'In Stillspot öffnen', dir: 'Route', near: 'Schlafplätze in der Nähe', all: c => `Alle Übernachtungsplätze in ${c}`,
  pitch: 'Stillspot zeigt, wann Reisende den Platz zuletzt bestätigt haben, dazu Wetter, Wasser, Entsorgung und Toiletten in der Nähe. Kostenlos, ohne Anmeldung.', notes: 'Notizen von Reisenden', rules: c => `Wo darf man mit dem Wohnmobil in ${c} übernachten?`, map: 'Karte öffnen', freeL: 'kostenlos'};
const LNL = {type: {camp: 'Camping', mh: 'Camperplaats'}, free: 'Gratis', paid: 'Betaald', ok: 'Overnachten toegestaan', day: 'Alleen dagparkeren, niet overnachten', unk: 'Parkeerplaats voor campers. Overnachten nog niet bevestigd: let op de borden.', tent: 'Alleen tenten: geen campers of caravans', likely: 'Overnachten waarschijnlijk (camping of camperplaats op de kaart), nog niet bevestigd door een reiziger.', private: 'Privé: niet openbaar', dogs: {yes: 'Honden toegestaan', leashed: 'Honden aangelijnd toegestaan', no: 'Geen honden'}, site: 'eigen website', src: 'Bron', maxstay: 'max.', fac: 'Voorzieningen', open: 'Open', web: 'Website',
  reg: w => `In het officiële toeristenregister (${w}). Overnachten waarschijnlijk, nog niet bevestigd door een reiziger.`,
  official: a => `Het officiële toerismeregister en de eigen website met dit seizoen komen overeen (gecontroleerd ${a}). Nog niet gecontroleerd door een Stillspot-reiziger.`, checked: (a, n) => `Laatst gecontroleerd door een reiziger: ${a} (${n} ${n === 1 ? 'melding' : 'meldingen'} dit jaar).`, surveyed: a => `Laatst opgemeten door OpenStreetMap-mappers: ${a}. Nog niet gecontroleerd door een Stillspot-reiziger.`, edited: a => `Kaartgegevens laatst bewerkt in OpenStreetMap: ${a}. Nog niet gecontroleerd door een reiziger. Ben je hier geweest? Controleer de plek in de app.`, unchecked: 'Nog niet gecontroleerd door een reiziger. Ben je hier geweest? Controleer de plek in de app.',
  top: n => `Stillspot-topplek: ${n} onafhankelijke bronnen zijn het eens, waaronder een reiziger die hier sliep.`, openApp: 'Openen in Stillspot', dir: 'Route', near: 'Slaapplekken in de buurt', all: c => `Alle overnachtingsplekken in ${c}`,
  pitch: 'Stillspot laat zien wanneer reizigers de plek voor het laatst bevestigden, plus weer, water, lozingspunten en toiletten in de buurt. Gratis, zonder account.', notes: 'Notities van reizigers', rules: c => `Waar mag je met de camper overnachten in ${c}?`, map: 'Kaart openen', freeL: 'gratis'};
// French: France sends the most motorhomes to Spain and Portugal in winter.
const inC = c => (c === 'Portugal' ? 'au ' : 'en ') + c;
const LFR = {type: {camp: 'Camping', mh: 'Aire de camping-car'}, free: 'Gratuit', paid: 'Payant', ok: 'Nuit autorisée', day: 'Stationnement de jour uniquement, pas de nuit', unk: 'Parking pour camping-cars. Nuit pas encore confirmée : vérifiez les panneaux.', tent: 'Tentes uniquement : pas de camping-cars, vans ni caravanes', likely: 'Nuit probablement autorisée (camping ou aire sur la carte), pas encore confirmée par un voyageur.', private: 'Privé : non ouvert au public', dogs: {yes: 'Chiens acceptés', leashed: 'Chiens acceptés en laisse', no: 'Chiens interdits'}, site: 'son propre site', src: 'Source', maxstay: 'max.', fac: 'Équipements', open: 'Ouvert', web: 'Site web',
  reg: w => `Inscrit au registre officiel du tourisme (${w}). Nuit probablement autorisée, pas encore confirmée par un voyageur.`,
  official: a => `Le registre officiel du tourisme et le site du lieu, qui affiche cette saison, concordent (vérifié ${a}). Pas encore vérifié par un voyageur Stillspot.`, checked: (a, n) => `Dernière vérification par un voyageur : ${a} (${n} ${n === 1 ? 'signalement' : 'signalements'} cette année).`, surveyed: a => `Dernier relevé par les contributeurs OpenStreetMap : ${a}. Pas encore vérifié par un voyageur Stillspot.`, edited: a => `Données cartographiques modifiées sur OpenStreetMap : ${a}. Pas encore vérifié par un voyageur. Vous y êtes passé ? Vérifiez-le dans l'appli.`, unchecked: "Pas encore vérifié par un voyageur. Vous y êtes passé ? Vérifiez-le dans l'appli.",
  top: n => `Top spot Stillspot : ${n} sources indépendantes concordent, dont un voyageur qui y a dormi.`, openApp: 'Ouvrir dans Stillspot', dir: 'Itinéraire', near: 'Où dormir à proximité', all: c => `Tous les lieux pour la nuit ${inC(c)}`,
  pitch: "Stillspot indique quand des voyageurs ont confirmé ce lieu pour la dernière fois, ainsi que la météo, l'eau, les aires de vidange et les toilettes à proximité. Gratuit, sans inscription.", notes: 'Notes de voyageurs', rules: c => `Où dormir en camping-car ${inC(c)} ?`, map: 'Ouvrir la carte', freeL: 'gratuit'};
// Tier words, the same as the app's phrase tables (js/lang). Every list row and spot page carries one.
const TW = {en: {verified: 'Verified', likely: 'Likely', unchecked: 'Unchecked', long: 'Unchecked: map data only'}, sv: {verified: 'Verifierad', likely: 'Trolig', unchecked: 'Okontrollerad', long: 'Okontrollerad: bara kartdata'},
  de: {verified: 'Bestätigt', likely: 'Wahrscheinlich', unchecked: 'Ungeprüft', long: 'Ungeprüft: nur Kartendaten'}, fr: {verified: 'Vérifié', likely: 'Probable', unchecked: 'Non vérifié', long: 'Non vérifié : données cartographiques seulement'}, nl: {verified: 'Geverifieerd', likely: 'Waarschijnlijk', unchecked: 'Niet gecontroleerd', long: 'Niet gecontroleerd: alleen kaartgegevens'}};
const chip = (o, lang) => ` · <span class="t-${o.st.tr}">${TW[lang][o.st.tr]}</span>`, tierLine = (st, lang) => `<b class="t-${st.tr}">${TW[lang][st.tr === 'unchecked' ? 'long' : st.tr]}</b> · `;
const CNAME = {de: {Spain: 'Spanien', Portugal: 'Portugal'}, fr: {Spain: 'Espagne', Portugal: 'Portugal'}, nl: {Spain: 'Spanje', Portugal: 'Portugal'}, sv: {Spain: 'Spanien', Portugal: 'Portugal', Sweden: 'Sverige'}};
const REGW = {'es-an': 'Junta de Andalucía', 'es-vc': 'Generalitat Valenciana', pt: 'Turismo de Portugal'};
const SUN = new Set(['Spain', 'Portugal']), SUNL = {de: LDE, nl: LNL, fr: LFR}; // countries that also get German, Dutch and French pages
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
global.window = {}; require('../js/content.js'); require('../js/rules.js'); const RULES = window.StillContent.RULES;
// Its website, or where that one is gone the page that lists the place, as in the app (js/spot.js siteOf).
const siteOf = g => g.website && !g._gone ? g.website : (g._gone || g._list?.own) && g._list?.u || '';
const TOWNS = fs.existsSync(path.join(ROOT, 'data/towns.json')) ? JSON.parse(fs.readFileSync(path.join(ROOT, 'data/towns.json'))) : [], townAt = s => TOWNS.filter(t => hav(s, {lat: t[1], lon: t[2]}) <= t[3] && (!t[8] || inRing(t[8], s.lon, s.lat))).sort((a, b) => a[3] - b[3])[0];
const SV_RULES = {
  short: 'Övernatta där skyltarna tillåter. Allemansrätten gäller tält, inte fordon.',
  body: ['Allemansrätten låter dig vandra och tälta en natt eller två på avstånd från bostäder. Den gäller inte motorfordon.',
    'Du kan oftast sova i husbilen på allmänna parkeringar och rastplatser om ingen skylt förbjuder det. En natt och sedan vidare är normen.',
    'Terrängkörning på barmark är förbjuden, så håll dig på vägar och riktiga parkeringsytor.',
    'Många kustorter förbjuder övernattning på sommaren. Håll utkik efter "Förbud mot camping" eller tidsgränser på parkeringsskyltar.',
    'Töm grå- och svartvatten vid tömningsstationer. Att tömma i naturen eller på rastplatser är olagligt och ger böter.']};
const AGO = {de: d => d < 1 ? 'heute' : d < 2 ? 'gestern' : d < 60 ? `vor ${d} Tagen` : d < 730 ? `vor ${Math.round(d / 30)} Monaten` : `vor ${Math.round(d / 365)} Jahren`, fr: d => d < 1 ? "aujourd'hui" : d < 2 ? 'hier' : d < 60 ? `il y a ${d} jours` : d < 730 ? `il y a ${Math.round(d / 30)} mois` : `il y a ${Math.round(d / 365)} ans`, nl: d => d < 1 ? 'vandaag' : d < 2 ? 'gisteren' : d < 60 ? `${d} dagen geleden` : d < 730 ? `${Math.round(d / 30)} maanden geleden` : `${Math.round(d / 365)} jaar geleden`};
const ago = (ms, sv) => { const d = Math.max(0, Math.round((Date.now() - ms) / 864e5)); if (AGO[sv]) return AGO[sv](d); return sv ? (d < 1 ? 'i dag' : d < 2 ? 'i går' : d < 60 ? `för ${d} dagar sedan` : d < 730 ? `för ${Math.round(d / 30)} månader sedan` : `för ${Math.round(d / 365)} år sedan`) : (d < 1 ? 'today' : d < 2 ? 'yesterday' : d < 60 ? `${d} days ago` : d < 730 ? `${Math.round(d / 30)} months ago` : `${Math.round(d / 365)} years ago`); };
// Same logic as the app: traveller reports first, then OSM tags.
function status(s) {
  const all = (reports.get(`${s.t}:${s.lon.toFixed(4)}:${s.lat.toFixed(4)}`) || []).filter(r => Date.now() - Date.parse(r.created_at) < 365 * 864e5);
  // A note on its own (overnight "unsure", nothing else) is shown but is not a check.
  const rs = all.filter(r => !(r.overnight === 'unsure' && !r.dog && !r.price && !r.quiet && !r.has?.length && r.sig == null && r.tilt == null && r.db == null));
  const notes = all.filter(r => r.note).sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, 5);
  const yes = rs.filter(r => r.overnight === 'yes').length, no = rs.filter(r => r.overnight === 'no').length, g = s.g;
  const last = Math.max(0, ...rs.map(r => Date.parse(r.created_at)));
  const tentOnly = (g._foot || g.tents === 'only' || g.caravans === 'no' || g.backcountry === 'yes') && !YES.has(g.motorhome) && !YES.has(g.caravans), tw = townAt(s);
  const ov = no > yes ? 'day' : yes ? 'yes' : g.overnight === 'no' || g.maxstay === '0' ? 'day' : ['private', 'no', 'members'].includes(g.access) ? 'private' : s.t === 'camp' && tentOnly ? 'tent' : g.overnight === 'yes' ? 'yes' : g._list ? 'likely' : g.amenity !== 'parking' && (s.t === 'camp' || !(tw?.[8] && tw[4] === 'park')) ? 'likely' : tw && !/cap|short/.test(tw[4]) ? 'day' : 'unk';
  // Dogs: newest traveller answer, then the place's own website, then OpenStreetMap.
  const dr = rs.filter(r => ['yes', 'leashed', 'no'].includes(r.dog)).sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0];
  const dog = dr ? [dr.dog] : g._web?.dog ? [g._web.dog, g._web.q] : {yes: ['yes'], leashed: ['leashed'], no: ['no']}[g.dog] || null;
  const survey = Date.parse(g.check_date || g['survey:date'] || '') || 0, ok2 = d => Date.now() - Date.parse(d || '') < 730 * 864e5;
  // Truth tier, as in the app (js/spot.js tierOf): Verified = a traveller check or an OSM survey within 12 months;
  // Likely = its own website or an official register or tourist board's list read within 12 months; Unchecked = map data only.
  const yr = Date.now() - 365 * 864e5, lv = g._live || {}, lt = Date.parse(lv.t || '') || 0;
  // ...or the official register and its own website showing this season agree (tools/verify.py)
  const official = lt > yr && !lv.gone && ok2(g._reg?.t) && (lv.all || lv.y >= new Date(lt - 90 * 864e5).getFullYear()) ? lt : 0;
  const tr = Math.max(last, survey, official) > yr ? 'verified' : Math.max(Date.parse(g._web?.t || '') || 0, Date.parse(g._reg?.t || '') || 0, Date.parse(g._list?.t || '') || 0) > yr ? 'likely' : 'unchecked';
  // Top spot, as in the app (js/app.js crossOf/isTop): 3+ agreeing sources, one a traveller who stayed, no "no" in 90 days, quiet.
  const ys = rs.filter(r => r.overnight === 'yes'), who = new Set(ys.map(r => r.device || r.author || r.id)).size;
  const src = who + ok2(g._reg?.t) + (Date.parse((lv.gone ? 0 : lv.t) || g._web?.t || '') > yr) + ok2(g.check_date || g['survey:date']), qs = ys.map(r => +r.quiet).filter(Boolean);
  const top = who && src >= 3 && !rs.some(r => r.overnight === 'no' && Date.now() - Date.parse(r.created_at) < 90 * 864e5) && !['day', 'tent', 'private'].includes(ov) && !(qs.length && qs.reduce((a, b) => a + b) / qs.length < 3) ? src : 0;
  // A municipality's rule for its streets says nothing new where the motorhome place's own page or its town already takes vans (js/spot.js ruleShut).
  const shut = s.t === 'mh' && tw?.[8] && tr !== 'unchecked' && (g._list || g._web?.pr);
  return {ov, dog, tw: shut || s.t === 'camp' && tw?.[4] !== 'park' ? null : tw, last, survey, official, ed: Date.parse(g._ed || '') || 0, n: rs.length, notes, tr, top};
}

// Load every named sleep spot.
const spots = [], dumps = [];
for (const f of fs.readdirSync(path.join(ROOT, 'data/t'))) {
  for (const [t, lon, lat, n, g, , q] of JSON.parse(fs.readFileSync(path.join(ROOT, 'data/t', f)))) {
    if ((t === 'camp' || t === 'mh') && n && !g?._dir) spots.push({t, lon, lat, n, g: g || {}, q: q || 0}); // no public page for an unconfirmed directory listing
    if (t === 'dump' || ((t === 'camp' || t === 'mh') && YES.has((g || {}).sanitary_dump_station))) dumps.push({t, lon, lat, n: n || '', fee: (g || {}).fee});
  }
}
const grid = new Map(), cell = (lat, lon) => Math.floor(lat * 4) + ':' + Math.floor(lon * 2);
for (const s of spots) {
  s.cc = countryAt(s.lat, s.lon) || 'Europe'; s.st = status(s);
  s.file = slug(s.n) + '-' + Math.round(s.lat * 1e3) + '-' + Math.round(s.lon * 1e3) + '.html';
  const c = cell(s.lat, s.lon); grid.has(c) ? grid.get(c).push(s) : grid.set(c, [s]);
}
const near = s => { const out = []; const a = Math.floor(s.lat * 4), b = Math.floor(s.lon * 2); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of grid.get((a + i) + ':' + (b + j)) || []) if (o !== s) out.push([o, hav(s, o)]); return out.sort((x, y) => x[1] - y[1]).slice(0, 6); };

const page = (title, desc, canon, body, ld, lang = 'en', alts = null) => `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${canon}">${alts ? Object.entries(alts).map(([l, f]) => `<link rel="alternate" hreflang="${l}" href="${BASE}s/${f}">`).join('') + `<link rel="alternate" hreflang="x-default" href="${BASE}s/${alts.en}">` : ''}<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${canon}"><meta property="og:image" content="${BASE}icons/og.jpg"><meta name="twitter:card" content="summary_large_image"><link rel="stylesheet" href="s.css">${ld ? `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>` : ''}</head><body><header><a href="${BASE}" class="logo">Stillspot</a></header><main>${body}</main><footer>Place data © OpenStreetMap contributors (ODbL) via Overture Maps. ${{sv: 'Stillspot är gratis och säger alltid hur säker en plats är: verifierad, trolig eller okontrollerad.', de: 'Stillspot ist kostenlos und sagt bei jedem Platz, wie sicher wir sind: bestätigt, wahrscheinlich oder ungeprüft.', nl: 'Stillspot is gratis en zegt bij elke plek hoe zeker we zijn: geverifieerd, waarschijnlijk of niet gecontroleerd.', fr: 'Stillspot est gratuit et indique pour chaque lieu notre degré de certitude : vérifié, probable ou non vérifié.'}[lang] || 'Stillspot is free and says how sure we are about every spot: verified, likely or unchecked.'}</footer></body></html>`;

const altsOf = f => ({en: f, de: 'de-' + f, nl: 'nl-' + f, fr: 'fr-' + f});
const GUIDE = {en: 'overwintering-spain-portugal-motorhome.html', de: 'wohnmobil-ueberwintern-in-spanien.html', nl: 'overwinteren-met-de-camper-in-spanje.html', fr: 'hiverner-en-camping-car-en-espagne.html', sv: 'overvintra-med-husbil-i-spanien.html'};
const sunPages = [];
// German, Dutch or French page for a spot in Spain or Portugal, linked to the English one with hreflang.
function sunPage(s, lang, st, ld) {
  const L = SUNL[lang], g = s.g, label = L.type[s.t], ccn = CNAME[lang][s.cc] || s.cc, file = lang + '-' + s.file, canon = BASE + 's/' + file;
  const fac = FAC.filter(([k]) => YES.has(g[k]) || /^\d/.test(g[k] || '')).map(x => x[FI[lang]]), fee = g.fee === 'no' ? L.free : g.fee === 'yes' ? L.paid : '';
  const title = lang === 'fr' ? `${s.n} : ${label} ${inC(ccn)} | Stillspot` : `${s.n}: ${label} in ${ccn} | Stillspot`;
  const desc = lang === 'de' ? `${s.n} ist ein ${label} in ${ccn}.${fee ? ' ' + fee + '.' : ''}${fac.length ? ' ' + fac.join(', ') + '.' : ''} Ist Übernachten erlaubt? Aktuelle Prüfungen von Reisenden, Wetter und Plätze in der Nähe.`
    : lang === 'fr' ? `${s.n} : ${label.toLowerCase()} ${inC(ccn)}.${fee ? ' ' + fee + '.' : ''}${fac.length ? ' ' + fac.join(', ') + '.' : ''} La nuit est-elle autorisée ? Vérifications récentes de voyageurs, météo et lieux à proximité.`
    : `${s.n} is een ${label.toLowerCase()} in ${ccn}.${fee ? ' ' + fee + '.' : ''}${fac.length ? ' ' + fac.join(', ') + '.' : ''} Mag je hier overnachten? Recente controles door reizigers, het weer en plekken in de buurt.`;
  const fresh = st.last ? L.checked(ago(st.last, lang), st.n) : st.official ? L.official(ago(st.official, lang)) : st.survey ? L.surveyed(ago(st.survey, lang)) : st.ed ? L.edited(ago(st.ed, lang)) : L.unchecked;
  const nb = near(s);
  const body = `<p>${label} · ${esc(ccn)}${fee ? ' · ' + fee : ''}</p><h1>${esc(s.n)}</h1>
<p class="${st.ov === 'yes' ? 'ok' : ['day', 'tent', 'private'].includes(st.ov) ? 'bad' : ''}">${st.ov === 'likely' && REGW[g._reg?.s] ? L.reg(REGW[g._reg.s]) : L[st.ov === 'yes' ? 'ok' : st.ov]}${g.maxstay && g.maxstay !== '0' ? ` (${L.maxstay} ${esc(g.maxstay)})` : ''}</p><p>${tierLine(st, lang)}${fresh}</p>${viewLine(g, lang)}${noiseLine(g, lang)}
${st.dog ? `<p class="${st.dog[0] === 'no' ? 'bad' : 'ok'}">${L.dogs[st.dog[0]]}${st.dog[1] ? ` (${L.site}: "${esc(st.dog[1])}")` : ''}</p>` : ''}${st.tw ? `<p><b>${esc(st.tw[0])}:</b> ${esc(st.tw[5])} <a href="${esc(st.tw[6])}" rel="nofollow noopener">${L.src}</a></p>` : ''}${fac.length ? `<p><b>${L.fac}:</b> ${esc(fac.join(', '))}</p>` : ''}${g.opening_hours ? `<p><b>${L.open}:</b> ${esc(g.opening_hours)}</p>` : ''}${siteOf(g) ? `<p><a href="${esc(siteOf(g))}" rel="nofollow noopener">${L.web}</a></p>` : ''}
${st.top ? `<p>${L.top(st.top)}</p>` : ''}
${st.notes.length ? `<h2>${L.notes}</h2><ul>${st.notes.map(r => `<li>${r.stars ? r.stars + ' ★ ' : ''}${esc(r.note)} <small>(${ago(Date.parse(r.created_at), lang)})</small></li>`).join('')}</ul>` : ''}
<p><a class="btn" href="${BASE}?s=${s.t},${s.lat},${s.lon}">${L.openApp}</a><a class="btn alt" href="https://www.google.com/maps/dir/?api=1&amp;destination=${s.lat},${s.lon}">${L.dir}</a></p>
<p>${L.pitch}</p>
${nb.length ? `<h2>${L.near}</h2><ul>${nb.map(([o, d]) => `<li><a href="${SUN.has(o.cc) ? lang + '-' : ''}${o.file}">${esc(o.n)}</a> · ${d.toFixed(1).replace('.', ',')} km${chip(o, lang)}</li>`).join('')}</ul>` : ''}
<p><a href="${GUIDE[lang]}">${L.rules(esc(ccn))}</a></p>`;
  fs.writeFileSync(path.join(dir, file), page(title, desc, canon, body, ld, lang, altsOf(s.file))); sunPages.push(file);
}
// Wake-up view (tools/views.py) on spots with a great one: sea at sunset (bearings 240-300°), at sunrise, or the kind of view.
const VW = {en: ['Wake-up view', 'sunsets over the sea', 'sunrises over the sea', 'sea view', 'view from up high', 'mountain view', 'wide open view', 'worked out from the terrain'],
  sv: ['Utsikt när du vaknar', 'solnedgångar över havet', 'soluppgångar över havet', 'havsutsikt', 'utsikt från höjden', 'bergsutsikt', 'vid, öppen utsikt', 'beräknat från terrängen'],
  de: ['Blick beim Aufwachen', 'Sonnenuntergänge überm Meer', 'Sonnenaufgänge überm Meer', 'Meerblick', 'Blick von oben', 'Bergblick', 'weiter, offener Blick', 'aus dem Gelände berechnet'],
  fr: ['Vue au réveil', 'couchers de soleil sur la mer', 'levers de soleil sur la mer', 'vue sur la mer', 'vue en hauteur', 'vue sur la montagne', 'vue large et dégagée', 'calculé à partir du relief'],
  nl: ['Uitzicht bij het wakker worden', 'zonsondergangen boven zee', 'zonsopkomsten boven zee', 'zeezicht', 'uitzicht van hoog', 'bergzicht', 'weids, open uitzicht', 'berekend uit het terrein']};
const VB = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
function viewLine(g, lang) {
  const v = g._view; if (!v || v.s < 50) return '';
  const bits = [...v.w].reduce((a, c, i) => a + VB.indexOf(c) * 2 ** (6 * i), 0), sea = i => Math.floor(bits / 2 ** i) % 2 === 1, open = (a, b) => { for (let i = a; i <= b; i++) if (sea(i) && VB.indexOf(v.h[i]) < 12) return true; return false; };
  const hills = [...v.h].filter(c => VB.indexOf(c) >= 14).length, n = [...Array(36).keys()].filter(sea).length, L = VW[lang] || VW.en;
  const k = open(24, 30) ? 1 : open(6, 12) ? 2 : n >= 4 ? 3 : v.p >= 60 && v.o >= 60 ? 4 : hills >= 8 ? 5 : 6;
  return `<p class="ok">${L[0]}: ${L[k]} <small>(${L[7]})</small></p>`;
}
// Trains and motorways that can spoil a night, or none about (tools/noise.py, tag _n; same limits as NOISE in js/spot.js).
const NW = {en: ['Likely quiet at night: no railway or motorway within 1 km', 'Railway about # m away, trains may pass at night', 'Motorway about # m away', 'worked out from the map'],
  sv: ['Troligen lugnt på natten: ingen järnväg eller motorväg inom 1 km', 'Järnväg cirka # m bort, tåg kan passera på natten', 'Motorväg cirka # m bort', 'beräknat från kartan'],
  de: ['Nachts wahrscheinlich ruhig: keine Bahnlinie oder Autobahn im Umkreis von 1 km', 'Bahnlinie etwa # m entfernt, nachts können Züge fahren', 'Autobahn etwa # m entfernt', 'aus der Karte berechnet'],
  fr: ['Nuit probablement calme : ni voie ferrée ni autoroute à moins de 1 km', 'Voie ferrée à environ # m, des trains peuvent passer la nuit', 'Autoroute à environ # m', 'calculé à partir de la carte'],
  nl: ['Waarschijnlijk rustig: geen spoorlijn of snelweg binnen 1 km', "Spoorlijn op ongeveer # m, er kunnen 's nachts treinen rijden", 'Snelweg op ongeveer # m', 'berekend uit de kaart']};
function noiseLine(g, lang) {
  if (!g._n) return ''; const [rail, mw, road] = g._n, L = NW[lang] || NW.en, loud = [rail && rail <= 200 && L[1].replace('#', rail), mw && mw <= 250 && L[2].replace('#', mw)].filter(Boolean);
  return loud.length ? `<p>${loud.join('. ')} <small>(${L[3]})</small></p>` : rail || mw || road && road <= 300 ? '' : `<p class="ok">${L[0]} <small>(${L[3]})</small></p>`;
}
const dir = path.join(OUT, 's'); fs.mkdirSync(dir, {recursive: true});
fs.writeFileSync(path.join(dir, 's.css'), '.bad{color:#ff8a7a;font-weight:600}.t-verified{color:#7fd17a}.t-likely{color:#ffb020}.t-unchecked{color:#9bb}body{margin:0;font:17px/1.55 system-ui,sans-serif;background:#0f2a30;color:#f3efe6}header,main,footer{max-width:760px;margin:0 auto;padding:14px 18px}.logo{font-weight:700;color:#ffb020;text-decoration:none;font-size:20px}h1{font-size:28px;line-height:1.2;margin:8px 0}a{color:#7fd1e0}.ok{color:#7fd17a;font-weight:600}.btn{display:inline-block;background:#ff5d3a;color:#fff;padding:12px 18px;border-radius:12px;text-decoration:none;font-weight:600;margin:6px 8px 6px 0}.alt{background:#1f4a52}ul{padding-left:20px}footer{color:#9bb;font-size:13px}');
// Free, paid, or what its own website asks a night (tag _web.pr, tools/onsite.py).
const feeOf = (g, L, from) => { const [lo, hi] = g._web?.pr || []; return lo ? `${L.paid}: ${hi === 0 ? from + ' ' + lo : lo === hi ? lo : lo + '–' + hi} ${g._web.cu || 'SEK'}` : g.fee === 'no' ? L.free : g.fee === 'yes' ? L.paid : ''; };
const byCountry = new Map();
for (const s of spots) {
  const g = s.g, sv = s.cc === 'Sweden', L = sv ? LSV : LEN, label = L.type[s.t], fac = FAC.filter(([k]) => YES.has(g[k]) || /^\d/.test(g[k] || '')).map(x => sv ? x[2] : x[1]);
  const fee = feeOf(g, L, sv ? 'från' : 'from'), st = s.st, cc = sv ? 'Sverige' : s.cc;
  const app = `${BASE}?s=${s.t},${s.lat},${s.lon}`, canon = BASE + 's/' + s.file;
  const title = sv ? `${s.n}: ${s.t === 'mh' ? 'ställplats för husbil' : 'camping'} i Sverige | Stillspot` : `${s.n}: ${s.t === 'mh' ? 'motorhome overnight parking' : 'campsite'} in ${s.cc} | Stillspot`;
  const desc = sv ? `${s.n} är en ${label.toLowerCase()} i Sverige.${fee ? ' ' + fee + '.' : ''}${fac.length ? ' ' + fac.join(', ') + '.' : ''} Se om övernattning är tillåten, färska kontroller från resenärer, väder och platser i närheten.`
    : `${s.n} is a ${label.toLowerCase()} in ${s.cc}.${fee ? ' ' + fee + '.' : ''}${fac.length ? ' ' + fac.join(', ') + '.' : ''} See if overnight stays are allowed, recent traveller checks, weather and nearby spots.`;
  const fresh = st.last ? L.checked(ago(st.last, sv), st.n) : st.official ? L.official(ago(st.official, sv)) : st.survey ? L.surveyed(ago(st.survey, sv)) : st.ed ? L.edited(ago(st.ed, sv)) : L.unchecked;
  const body = `<p>${label} · ${esc(cc)}${fee ? ' · ' + fee : ''}</p><h1>${esc(s.n)}</h1>
<p class="${st.ov === 'yes' ? 'ok' : ['day', 'tent', 'private'].includes(st.ov) ? 'bad' : ''}">${st.ov === 'likely' && REGW[g._reg?.s] ? L.reg(REGW[g._reg.s]) : L[st.ov === 'yes' ? 'ok' : st.ov]}${g.maxstay && g.maxstay !== '0' ? ` (${L.maxstay} ${esc(g.maxstay)})` : ''}</p><p>${tierLine(st, sv ? 'sv' : 'en')}${fresh}</p>${viewLine(g, sv ? 'sv' : 'en')}${noiseLine(g, sv ? 'sv' : 'en')}
${st.dog ? `<p class="${st.dog[0] === 'no' ? 'bad' : 'ok'}">${L.dogs[st.dog[0]]}${st.dog[1] ? ` (${L.site}: "${esc(st.dog[1])}")` : ''}</p>` : ''}${st.tw ? `<p><b>${esc(st.tw[0])}:</b> ${esc(st.tw[5])} <a href="${esc(st.tw[6])}" rel="nofollow noopener">${L.src}</a></p>` : ''}${fac.length ? `<p><b>${L.fac}:</b> ${esc(fac.join(', '))}</p>` : ''}${g.opening_hours ? `<p><b>${L.open}:</b> ${esc(g.opening_hours)}</p>` : ''}${siteOf(g) ? `<p><a href="${esc(siteOf(g))}" rel="nofollow noopener">${L.web}</a></p>` : ''}
${st.top ? `<p>${L.top(st.top)}</p>` : ''}
${st.notes.length ? `<h2>${sv ? 'Anteckningar från resenärer' : 'Traveller notes'}</h2><ul>${st.notes.map(r => `<li>${r.stars ? r.stars + ' ★ ' : ''}${esc(r.note)} <small>(${ago(Date.parse(r.created_at), sv)})</small></li>`).join('')}</ul>` : ''}
<p><a class="btn" href="${app}">${L.openApp}</a><a class="btn alt" href="https://www.google.com/maps/dir/?api=1&amp;destination=${s.lat},${s.lon}">${L.dir}</a></p>
<p>${L.pitch}</p>
${near(s).length ? `<h2>${L.near}</h2><ul>${near(s).map(([o, d]) => `<li><a href="${o.file}">${esc(o.n)}</a> · ${d.toFixed(1)} km${chip(o, sv ? 'sv' : 'en')}</li>`).join('')}</ul>` : ''}
<details><summary>${sv ? 'Äger du platsen? Lägg till en Stillspot-skylt på din webbplats' : 'Own this place? Add a Stillspot badge to your website'}</summary><p>${sv ? 'Klistra in koden på din webbplats. Gäster ser när resenärer senast kontrollerade platsen.' : 'Paste this code on your website so guests can see when travellers last checked the place.'}</p><textarea readonly rows="3" style="width:100%">&lt;a href="${canon}"&gt;&lt;img src="${BASE}icons/badge.svg" width="200" height="56" alt="${esc(s.n)} on Stillspot"&gt;&lt;/a&gt;</textarea></details>
<p><a href="${slug(s.cc)}.html">${L.all(esc(cc))}</a>${sv ? ` · <a href="var-far-man-sova-med-husbil-i-sverige.html">Var får man sova med husbil i Sverige?</a>` : RULES[s.cc] ? ` · <a href="overnight-rules-${slug(s.cc)}.html">Overnight rules in ${esc(s.cc)}</a>` : ''}</p>`;
  const ld = {'@context': 'https://schema.org', '@type': s.t === 'camp' ? 'Campground' : 'ParkingFacility', name: s.n, url: canon, geo: {'@type': 'GeoCoordinates', latitude: s.lat, longitude: s.lon}, address: {'@type': 'PostalAddress', addressCountry: s.cc}};
  if (siteOf(g)) ld.sameAs = siteOf(g);
  fs.writeFileSync(path.join(dir, s.file), page(title, desc, canon, body, ld, sv ? 'sv' : 'en', SUN.has(s.cc) ? altsOf(s.file) : null));
  if (SUN.has(s.cc)) for (const l of ['de', 'nl', 'fr']) sunPage(s, l, st, ld);
  (byCountry.get(s.cc) || byCountry.set(s.cc, []).get(s.cc)).push(s);
}
const countries = [...byCountry.keys()].sort();
for (const cc of countries) {
  const list = byCountry.get(cc).sort((a, b) => b.q - a.q), file = slug(cc) + '.html';
  fs.writeFileSync(path.join(dir, file), page(`Overnight spots and campsites in ${cc} | Stillspot`, `${list.length} campsites and motorhome parkings in ${cc}, with facilities, overnight rules and recent traveller checks.`, BASE + 's/' + file,
    `<h1>Overnight spots in ${esc(cc)}</h1><p>${list.length} campsites and motorhome parkings, best first. <a class="btn" href="${BASE}">Open the map</a></p><ul>${list.map(s => `<li><a href="${s.file}">${esc(s.n)}</a> · ${LABEL[s.t]}${chip(s, 'en')}</li>`).join('')}</ul>`));
}
// Guides: the questions people actually type into Google.
const guides = [];
const guide = (file, lang, title, desc, h1, body, alts = null) => { fs.writeFileSync(path.join(dir, file), page(title, desc, BASE + 's/' + file, `<h1>${esc(h1)}</h1>${body}`, null, lang, alts)); guides.push([file, h1]); };
const li = list => `<ul>${list.map(s => `<li><a href="${s.file}">${esc(s.n)}</a> · ${s.t === 'mh' ? (s.cc === 'Sweden' ? 'Ställplats' : 'Motorhome parking') : (s.cc === 'Sweden' ? 'Camping' : 'Campsite')}${s.g.fee === 'no' ? (s.cc === 'Sweden' ? ' · gratis' : ' · free') : ''}${chip(s, s.cc === 'Sweden' ? 'sv' : 'en')}</li>`).join('')}</ul>`;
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
<ul>${list.slice(0, 60).map(([o, d]) => `<li><a href="${o.file}">${esc(o.n)}</a> · ${d.toFixed(0)} km${o.g.fee === 'no' ? (sv ? ' · gratis' : ' · free') : ''}${o.st.top ? ' · ★' : ''}${chip(o, sv ? 'sv' : 'en')}</li>`).join('')}</ul>
<p>${sv ? '<a href="var-far-man-sova-med-husbil-i-sverige.html">Var får man sova med husbil i Sverige?</a>' : RULES[cc] ? `<a href="overnight-rules-${slug(cc)}.html">Overnight rules in ${esc(cc)}</a>` : ''}</p>`;
  fs.writeFileSync(path.join(dir, f), page(title, desc, BASE + 's/' + f, body, null, sv ? 'sv' : 'en'));
  townPages.push([f, name, cc, lat, lon]);
}

// Iberian winter sun coast (Algarve to Valencia): hub town pages in English, German and Dutch, and overwintering guides.
const HUBS = [['Albufeira', 'Portugal', 37.088, -8.25], ['Lagos', 'Portugal', 37.102, -8.673], ['Tavira', 'Portugal', 37.127, -7.649], ['Ayamonte', 'Spain', 37.213, -7.407], ['Almería', 'Spain', 36.834, -2.464],
  ['Mazarrón', 'Spain', 37.599, -1.314], ['Cartagena', 'Spain', 37.606, -0.986], ['Torrevieja', 'Spain', 37.978, -0.683], ['Benidorm', 'Spain', 38.541, -0.123], ['Dénia', 'Spain', 38.84, 0.106], ['Valencia', 'Spain', 39.47, -0.376]];
const IB_RULES = {
  Spain: {
    de: ['Ein Wohnmobil darf wie jedes Auto parken, auch über Nacht, wo Parken erlaubt ist und kein Schild es verbietet.', 'Campen (Markise, Stühle, Keile, Grauwasser ablassen) ist außerhalb von Campingplätzen verboten und wird vor allem an der Küste mit Bußgeld belegt.', 'Die Regeln unterscheiden sich je nach Region und Gemeinde; viele Küstenorte verbieten Wohnmobile auf Parkplätzen am Meer. Áreas de autocaravanas sind weit verbreitet.'],
    nl: ['Een camper mag parkeren zoals elke auto, ook \'s nachts, waar parkeren is toegestaan en geen bord het verbiedt.', 'Kamperen (luifel uit, stoelen, oprijblokken, grijs water lozen) is buiten campings verboden en wordt beboet, vooral aan de kust.', 'Regels verschillen per regio en gemeente; veel kustplaatsen weren campers van parkeerplaatsen aan zee. Áreas de autocaravanas zijn er volop.'],
    fr: ["Un camping-car peut stationner comme n'importe quelle voiture, y compris la nuit, là où le stationnement est autorisé et qu'aucun panneau ne l'interdit.", 'Camper (store déroulé, chaises, cales, vidange des eaux grises) est interdit hors des campings et sanctionné par des amendes, surtout sur la côte.', 'Les règles varient selon la région et la commune ; de nombreuses villes côtières interdisent les camping-cars sur les parkings en bord de mer. Les áreas de autocaravanas sont nombreuses.'],
    sv: ['En husbil får parkera som vilken bil som helst, även över natten, där parkering är tillåten och ingen skylt förbjuder det.', 'Att campa (markis, stolar, kilar, tömma gråvatten) är förbjudet utanför campingar och ger böter, särskilt vid kusten.', 'Reglerna skiljer sig mellan regioner och kommuner; många kustorter förbjuder husbilar på parkeringar vid havet. Áreas de autocaravanas finns överallt.']},
  Portugal: {
    de: ['Seit 2021 ist Übernachten im Wohnmobil in Schutzgebieten, Natura-2000-Gebieten und Küstenzonen nur auf ausgewiesenen Plätzen erlaubt.', 'Anderswo darf man bis zu 48 Stunden in derselben Gemeinde über Nacht parken, sofern kein Schild es verbietet.', 'Nutze Áreas de serviço para autocaravanas und Campingplätze; Bußgelder für Wildcampen an der Küste sind hoch.'],
    nl: ['Sinds 2021 mag je in beschermde gebieden, Natura 2000-gebieden en kustzones alleen op aangewezen plekken in de camper overnachten.', 'Elders mag je tot 48 uur in dezelfde gemeente \'s nachts parkeren, tenzij borden iets anders zeggen.', 'Gebruik áreas de serviço para autocaravanas en campings; boetes voor wildkamperen aan de kust zijn hoog.'],
    fr: ["Depuis 2021, la nuit en camping-car dans les zones protégées, les sites Natura 2000 et les zones côtières n'est autorisée que sur les emplacements prévus.", 'Ailleurs, le stationnement de nuit est permis jusqu\'à 48 heures dans la même commune, sauf panneau contraire.', 'Utilisez les áreas de serviço para autocaravanas et les campings ; les amendes pour le camping sauvage sur la côte sont élevées.'],
    sv: ['Sedan 2021 får man bara övernatta i husbil på anvisade platser i skyddade områden, Natura 2000-områden och kustzoner.', 'På andra ställen får man parkera över natten i upp till 48 timmar i samma kommun, om inte skyltar säger annat.', 'Använd áreas de serviço para autocaravanas och campingar; böterna för fricamping vid kusten är höga.']}};
const HT = {
  en: {f: n => `near-${slug(n)}.html`, title: (n, c, k) => `Motorhome parking and campsites near ${n}, ${c} (${k}) | Stillspot`, desc: (k, n, free) => `${k} campsites and motorhome parkings within 25 km of ${n}${free ? `, ${free} of them free` : ''}. Overnight rules, facilities and recent traveller checks.`, h1: n => `Places to sleep near ${n}`, free: 'free', map: 'Open the map', dumps: k => `${k} dump stations within 25 km.`, guide: 'Overwintering in Spain and Portugal by motorhome: where it\'s legal'},
  de: {f: n => `stellplaetze-${slug(n)}.html`, title: (n, c, k) => `Wohnmobilstellplätze und Campingplätze bei ${n}, ${c} (${k}) | Stillspot`, desc: (k, n, free) => `${k} Campingplätze und Wohnmobilstellplätze im Umkreis von 25 km um ${n}${free ? `, davon ${free} kostenlos` : ''}. Übernachtungsregeln, Ausstattung und aktuelle Prüfungen von Reisenden.`, h1: n => `Schlafplätze bei ${n}`, free: 'kostenlos', map: 'Karte öffnen', dumps: k => `${k} Entsorgungsstationen im Umkreis von 25 km.`, guide: 'Wohnmobil überwintern in Spanien und Portugal: wo es erlaubt ist'},
  nl: {f: n => `camperplaatsen-${slug(n)}.html`, title: (n, c, k) => `Camperplaatsen en campings bij ${n}, ${c} (${k}) | Stillspot`, desc: (k, n, free) => `${k} campings en camperplaatsen binnen 25 km van ${n}${free ? `, waarvan ${free} gratis` : ''}. Overnachtingsregels, voorzieningen en recente controles door reizigers.`, h1: n => `Slaapplekken bij ${n}`, free: 'gratis', map: 'Kaart openen', dumps: k => `${k} lozingspunten binnen 25 km.`, guide: 'Overwinteren met de camper in Spanje en Portugal: waar het mag'},
  fr: {f: n => `aires-camping-car-${slug(n)}.html`, title: (n, c, k) => `Aires de camping-car et campings près de ${n}, ${c} (${k}) | Stillspot`, desc: (k, n, free) => `${k} campings et aires de camping-car à moins de 25 km de ${n}${free ? `, dont ${free} gratuits` : ''}. Règles pour la nuit, équipements et vérifications récentes de voyageurs.`, h1: n => `Où dormir près de ${n}`, free: 'gratuit', map: 'Ouvrir la carte', dumps: k => `${k} aires de vidange à moins de 25 km.`, guide: "Hiverner en camping-car en Espagne et au Portugal : où c'est autorisé"}};
const hubLists = [];
for (const [name, cc, lat, lon] of HUBS) {
  const me = {lat, lon}, list = spots.filter(o => Math.abs(o.lat - lat) < .3 && Math.abs(o.lon - lon) < .4).map(o => [o, hav(me, o)]).filter(x => x[1] <= 25).sort((x, y) => (y[0].q - y[1] * 2) - (x[0].q - x[1] * 2));
  const nd = dumps.filter(d => hav(me, d) <= 25).length, free = list.filter(([o]) => o.g.fee === 'no').length, alts = {en: HT.en.f(name), de: HT.de.f(name), nl: HT.nl.f(name), fr: HT.fr.f(name)};
  hubLists.push([name, cc, list, alts]);
  for (const lang of ['en', 'de', 'nl', 'fr']) {
    const T = HT[lang], ccn = (CNAME[lang] || {})[cc] || cc, pre = SUN.has(cc) && lang !== 'en' ? lang + '-' : '';
    const desc = T.desc(list.length, name, free);
    const body = `<h1>${esc(T.h1(name))}</h1><p>${esc(desc)} ${T.dumps(nd)}</p><p><a class="btn" href="${BASE}?at=${lat},${lon}">${T.map}</a></p>
<ul>${list.slice(0, 60).map(([o, d]) => `<li><a href="${pre}${o.file}">${esc(o.n)}</a> · ${d.toFixed(0)} km${o.g.fee === 'no' ? ' · ' + T.free : ''}${o.st.top ? ' · ★' : ''}${chip(o, lang)}</li>`).join('')}</ul><p><a href="${GUIDE[lang]}">${esc(T.guide)}</a></p>`;
    fs.writeFileSync(path.join(dir, alts[lang]), page(T.title(name, ccn, list.length), desc, BASE + 's/' + alts[lang], body, null, lang, alts));
    townPages.push([alts[lang], name + (lang === 'en' ? '' : ` (${lang.toUpperCase()})`), cc, lat, lon]);
  }
}
const GT = {
  en: {title: 'Overwintering in Spain and Portugal by motorhome: where it\'s legal | Stillspot', desc: 'Where you may sleep in a motorhome in Spain and Portugal in winter: the rules in plain words, the overwintering hubs from the Algarve to Valencia, and free spots, each marked verified, likely or unchecked.',
    h1: 'Overwintering in Spain and Portugal by motorhome: where it\'s legal', intro: 'From the Algarve to Valencia, the sun coast is Europe\'s favourite winter home for motorhomes. Here is where sleeping in your van is allowed, and where it gets you fined.', spain: 'Spain', portugal: 'Portugal', hubs: 'Overwintering hubs', freeH: 'Free spots on the sun coast', note: 'A plain summary, not legal advice. Local signs always win.', map: 'Open the map', rules: c => RULES[c].body},
  de: {title: 'Wohnmobil überwintern in Spanien und Portugal: wo Übernachten erlaubt ist | Stillspot', desc: 'Wo darf man im Winter mit dem Wohnmobil in Spanien und Portugal übernachten? Die Regeln verständlich erklärt, die Überwinterungsorte von der Algarve bis Valencia und kostenlose Plätze, jeweils als bestätigt, wahrscheinlich oder ungeprüft gekennzeichnet.',
    h1: 'Wohnmobil überwintern in Spanien', intro: 'Von der Algarve bis Valencia ist die Sonnenküste Europas beliebtestes Winterquartier für Wohnmobile. Hier steht, wo du im Wohnmobil schlafen darfst und wo es teuer wird.', spain: 'Spanien', portugal: 'Portugal', hubs: 'Beliebte Überwinterungsorte', freeH: 'Kostenlose Plätze an der Sonnenküste', note: 'Eine einfache Zusammenfassung, keine Rechtsberatung. Vor Ort gelten immer die Schilder.', map: 'Karte öffnen', rules: c => IB_RULES[c].de},
  nl: {title: 'Overwinteren met de camper in Spanje en Portugal: waar het mag | Stillspot', desc: 'Waar mag je in de winter met de camper overnachten in Spanje en Portugal? De regels in gewone taal, de overwinterplaatsen van de Algarve tot Valencia en gratis plekken, elk gemarkeerd als geverifieerd, waarschijnlijk of niet gecontroleerd.',
    h1: 'Overwinteren met de camper in Spanje', intro: 'Van de Algarve tot Valencia is de zonkust de populairste winterplek van Europa voor campers. Hier lees je waar je in je camper mag slapen en waar je een boete riskeert.', spain: 'Spanje', portugal: 'Portugal', hubs: 'Populaire overwinterplaatsen', freeH: 'Gratis plekken aan de zonkust', note: 'Een eenvoudige samenvatting, geen juridisch advies. Borden ter plaatse gaan altijd voor.', map: 'Kaart openen', rules: c => IB_RULES[c].nl},
  fr: {title: 'Hiverner en camping-car en Espagne et au Portugal : où dormir légalement | Stillspot', desc: "Où peut-on dormir en camping-car en Espagne et au Portugal en hiver ? Les règles en mots simples, les lieux d'hivernage de l'Algarve à Valence et des lieux gratuits, chacun marqué vérifié, probable ou non vérifié.",
    h1: 'Hiverner en camping-car en Espagne et au Portugal', intro: "De l'Algarve à Valence, la côte ensoleillée est le refuge d'hiver préféré des camping-cars en Europe. Voici où vous pouvez dormir dans votre véhicule, et où vous risquez une amende.", spain: 'Espagne', portugal: 'Portugal', hubs: "Lieux d'hivernage prisés", freeH: 'Lieux gratuits sur la côte ensoleillée', note: 'Un résumé simple, pas un conseil juridique. Les panneaux sur place priment toujours.', map: 'Ouvrir la carte', rules: c => IB_RULES[c].fr},
  sv: {title: 'Övervintra med husbil i Spanien och Portugal: var det är tillåtet | Stillspot', desc: 'Var får man sova i husbil i Spanien och Portugal på vintern? Reglerna i klartext, övervintringsorterna från Algarve till Valencia och gratis platser, var och en märkt verifierad, trolig eller okontrollerad.',
    h1: 'Övervintra med husbil i Spanien', intro: 'Från Algarve till Valencia är solkusten Europas populäraste vinterhem för husbilar. Här står var du får sova i husbilen och var det blir böter.', spain: 'Spanien', portugal: 'Portugal', hubs: 'Populära övervintringsorter', freeH: 'Gratis platser på solkusten', note: 'En enkel sammanfattning, inte juridisk rådgivning. Lokala skyltar gäller alltid.', map: 'Öppna kartan', rules: c => IB_RULES[c].sv}};
const zone = spots.filter(s => SUN.has(s.cc) && s.lat >= 36 && s.lat <= 39.8 && s.lon >= -9.1 && s.lon <= 0.6), zoneFree = zone.filter(s => s.g.fee === 'no').sort((a, b) => b.q - a.q).slice(0, 60);
for (const lang of ['en', 'de', 'nl', 'fr', 'sv']) {
  const T = GT[lang], hl = lang === 'sv' ? 'en' : lang, pre = o => SUNL[lang] ? lang + '-' : '';
  const body = `<p>${esc(T.intro)}</p><h2>${T.spain}</h2><ul>${T.rules('Spain').map(b => `<li>${esc(b)}</li>`).join('')}</ul><h2>${T.portugal}</h2><ul>${T.rules('Portugal').map(b => `<li>${esc(b)}</li>`).join('')}</ul><p>${T.note}</p>${cta(lang === 'en' ? 0 : 1).replace(lang === 'en' ? 'Open the map' : 'Öppna kartan', T.map)}
<h2>${T.hubs}</h2><ul>${hubLists.map(([n, , list, alts]) => `<li><a href="${alts[hl]}">${esc(n)}</a> · ${list.length}</li>`).join('')}</ul>
<h2>${T.freeH} (${zoneFree.length})</h2><ul>${zoneFree.map(o => `<li><a href="${pre(o)}${o.file}">${esc(o.n)}</a> · ${esc((CNAME[lang] || {})[o.cc] || o.cc)}${chip(o, lang)}</li>`).join('')}</ul>`;
  guide(GUIDE[lang], lang, T.title, T.desc, T.h1, body, GUIDE);
}

fs.writeFileSync(path.join(dir, 'index.html'), page('Campsites and overnight parking across Europe | Stillspot', 'Find a place to sleep tonight: campsites and motorhome parkings across Europe, each marked verified, likely or unchecked.', BASE + 's/',
  `<h1>Overnight spots by country</h1><h2>Towns</h2><p>${townPages.map(([f, n]) => `<a href="${f}">${esc(n)}</a>`).join(' · ')}</p><h2>Guides</h2><ul>${guides.map(([f, h]) => `<li><a href="${f}">${esc(h)}</a></li>`).join('')}</ul><h2>Countries</h2><ul>${countries.map(cc => `<li><a href="${slug(cc)}.html">${esc(cc)}</a> · ${byCountry.get(cc).length}</li>`).join('')}</ul>`));

const urls = [BASE, BASE + 's/', ...townPages.map(([f]) => BASE + 's/' + f), ...guides.map(([f]) => BASE + 's/' + f), ...countries.map(cc => BASE + 's/' + slug(cc) + '.html'), ...spots.map(s => BASE + 's/' + s.file), ...sunPages.map(f => BASE + 's/' + f)];
const maps = [];
for (let i = 0; i < urls.length; i += 45000) { const f = `sitemap-${maps.length + 1}.xml`; maps.push(f); fs.writeFileSync(path.join(OUT, f), `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.slice(i, i + 45000).map(u => `<url><loc>${esc(u)}</loc></url>`).join('')}</urlset>`); }
fs.writeFileSync(path.join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${maps.map(f => `<sitemap><loc>${BASE}${f}</loc></sitemap>`).join('')}</sitemapindex>`);
fs.writeFileSync(path.join(OUT, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${BASE}sitemap.xml\n`);
console.log(`${spots.length} spot pages, ${sunPages.length} German, Dutch and French pages, ${countries.length} countries`);
