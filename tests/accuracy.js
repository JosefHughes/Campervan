// Accuracy gate for the two things travellers rely on most: spot data and quests. No browser; runs on the real data.
// Fails CI when a record sits outside its tile, a date is impossible, a town rule has no official source, a quest
// landmark has nowhere to sleep within check-in distance, or the data holds anything tools/clean_places.py would drop
// (closed places, non-camp directory listings, places listed twice). Prints the accuracy scorecard either way.
const fs = require('fs'), path = require('path'), {execFileSync} = require('child_process');
const ROOT = path.join(__dirname, '..'), D = path.join(ROOT, 'data');
global.window = {}; require(path.join(ROOT, 'js/content.js')); require(path.join(ROOT, 'js/quests.js')); require(path.join(ROOT, 'js/rules.js'));
const C = window.StillContent, errs = [], fail = (m) => errs.push(m);
const hav = (a, b) => { const R = 6371, r = Math.PI / 180, x = (b.lat - a.lat) * r, y = (b.lon - a.lon) * r; return 2 * R * Math.asin(Math.sqrt(Math.sin(x / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(y / 2) ** 2)); };
const inRing = (r, [x, y]) => r.reduce((c, [xi, yi], i) => { const [xj, yj] = r.at(i - 1); return (yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi ? !c : c; }, false);
const TODAY = new Date(Date.now() + 864e5).toISOString().slice(0, 10), DATE = /^\d{4}-\d\d(-\d\d)?/;
const YES = new Set(['yes', 'designated', 'customers', 'public']);

// ---- spot data ----
// Landmarks by the tiles around them, so the tile loop can find each one's nearest mapped traveller point.
const LMS = Object.values(C.LM), lmByTile = {}, lmGap = {};
for (const L of LMS) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) (lmByTile[`${Math.floor(L.lat) + a}_${Math.floor(L.lon) + b}`] ??= []).push(L);
// Shelters, cabins and a harbour toilet that were once offered as rest areas (issue #209).
const OFF_ROAD = [[67.0213, 17.077], [67.0053, 17.2369], [58.9702, 18.3248], [60.7687, 15.9244], [59.4808, 12.5344], [60.4962, 15.1644], [59.1633, 17.8808]];
// Norwegian rest areas neither the road authority's register nor anything drawn vouches for (tools/rest_areas.py): Olabakken on Sognefjellet, Rustand.
const BARE = [[61.5614, 7.9879], [60.1829, 9.0164]];
const keys = new Set(), sleep = [], n = {all: 0, sleep: 0, osm: 0, ov: 0, dir: 0, bare: 0, dated: 0, reg: 0, web: 0, survey: 0, at: 0, rest: 0, pub: 0, list: 0, gone: 0, nvdb: 0, tour: 0};
// base/t: every place we know of. data/t: the verified ones a traveller sees (tools/publish.py).
const B = path.join(ROOT, 'base/t');
for (const f of fs.readdirSync(B)) {
  const [la, lo] = f.slice(0, -5).split('_').map(Number), lms = lmByTile[f.slice(0, -5)] || [];
  for (const r of JSON.parse(fs.readFileSync(path.join(B, f)))) {
    const [t, lon, lat, name, g = {}, src = 'osm'] = r; n.all++; if (C.TYPES[t]?.group === 'sleep') keys.add([t, lon.toFixed(4), lat.toFixed(4)].join('_'));
    for (const L of lms) if (Math.abs(lat - L.lat) < .02) lmGap[L.id] = Math.min(lmGap[L.id] ?? 1e9, hav(L, {lat, lon}));
    if (!C.TYPES[t]) fail(`${f}: unknown type ${t}`);
    if (!(lat >= la - 1e-4 && lat < la + 1 + 1e-4 && lon >= lo - 1e-4 && lon < lo + 1 + 1e-4)) fail(`${f}: ${name || t} at ${lat},${lon} is outside its tile`);
    if (typeof name !== 'string' || /^https?:|^-?\d+\.\d+,\s*-?\d+\.\d+/.test(name)) fail(`${f}: bad name ${JSON.stringify(name)}`);
    for (const k of ['_ed', 'check_date', 'survey:date']) if (g[k] && (!DATE.test(g[k]) || g[k] > TODAY)) fail(`${f}: ${name} ${k}=${g[k]}`);
    if (g._gone && !(DATE.test(g._gone) && g._gone <= TODAY && g.website && !g._web)) fail(`${f}: ${name} has a website that is gone, yet answers from it`);
    if (g._web && !(DATE.test(g._web.t) && g._web.t <= TODAY)) fail(`${f}: ${name} website check date ${g._web.t}`);
    const [p1, p2, y] = g._web?.pr || [80, 80, 0]; const cu = g._web?.cu, top = cu === 'EUR' ? 90 : 900; if (![undefined, 'NOK', 'DKK', 'EUR'].includes(cu)) fail(`${f}: ${name} website price in ${cu}`);
    if (!(p1 >= (cu === 'EUR' ? 8 : 80) && p1 <= top && (p2 === 0 || p2 >= p1 && p2 <= top) && (y === 0 || y > 2024)) || !!g._web?.pr !== !!g._web?.pq) fail(`${f}: ${name} website price ${g._web.pr}`);
    for (const [k, q] of Object.entries(g._web?.has || {})) if (g[k] !== 'yes' || !q || q.length > 145) fail(`${f}: ${name} ${k} from its website has no tag or no sentence`);
    if (g._reg && !(DATE.test(g._reg.t) && g._reg.t <= TODAY && g._reg.w && g._reg.s)) fail(`${f}: ${name} register match incomplete`);
    if (g._foot && (t !== 'camp' || g._foot < 300 || g._list || g._reg || ['yes', 'designated'].includes(g.motorhome) || g.caravans === 'yes')) fail(`${f}: ${name} is said to have no road, yet takes vans`);
    if (g._ask && !(t === 'camp' && DATE.test(g._ask.t) && g._ask.t <= TODAY && (!g._ask.u || /^https:/.test(g._ask.u)))) fail(`${f}: ${name} has a wrong note that we looked for its season`);
    if (g._book && !(t === 'camp' && DATE.test(g._book.t) && g._book.t <= TODAY && /^https:/.test(g._book.u) && g.fee !== 'no')) fail(`${f}: ${name} has a wrong note that its price shows when you book`);
    // First Camp's pass (issue #300) is a member's price: it never stands as a place's own, and two of its campsites and those run by others do not take it.
    if (g._pass) { n.pass = (n.pass || 0) + 1; if (!/^(275 SEK|275 NOK|195 DKK)$/.test(g._pass) || /sommarland$|beitost|krono/i.test(name) && !/^Sunne /.test(name)) fail(`${f}: ${name} has a wrong pass price ${g._pass}`); }
    if (/(danmark|sverige|norge|denmark|sweden|norway):? *(\d|sek|dkk|nok)/i.test(g._web?.pq)) fail(`${f}: ${name} says a chain's price for a whole country is its own: ${g._web.pq}`);
    if (g._list) { n.list++; if (!(DATE.test(g._list.t) && g._list.t <= TODAY && g._list.w && /^https:/.test(g._list.u) && (t === 'mh' || t === 'camp') && g._list.has.every(k => g[k]) && (!g._list.wc || g._list.q && g.toilets === 'yes' && g._list.wc.every(d => d >= 101 && d <= 1231)))) fail(`${f}: ${name} listing incomplete`); }
    // Put right by hand in December 2026: it costs 150 SEK though the map said free, and "open all year" was said of another First Camp.
    if (g._tel) { n.tel = (n.tel || 0) + 1; if (!(/^\+[1-9]\d{1,2} \d{6,11}$/.test(g._tel[0]) && DATE.test(g._tel[1]) && g._tel[1] <= TODAY && g.website)) fail(`${f}: the number of ${name} from its own website is wrong: ${g._tel}`); } // tools/phones.py
    if (`${g.website} ${g._list?.u}`.includes('firstcamp') && g._list && !g.toilets && !g.shower && !/Gol|Bøsøre/.test(name)) fail(`${f}: ${name} has no answer on toilets; First Camp's page for it + /camping tells (those for Gol and Bøsøre do not)`);
    if (g._list && g.phone && g.phone[0] !== '+') fail(`${f}: the number of ${name}, ${g.phone}, can't be called from abroad`);
    if (name === 'Vistorps hamn' && !(g.fee === 'yes' && g.charge === '150 SEK') || name === 'First Camp Vadstena' && ((g._web || {}).all || (g._list || {}).all)) fail(`${f}: ${name} has its old wrong answer back`);
    // Marked for motorhomes on the map, but their own pages say no night: Drøbak's harbour, and Mysen, an ordinary car park since 2023.
    if (t === 'mh' && /^(Molo B|Mysen bobilparkering)$/.test(name) && g.overnight !== 'no') fail(`${f}: ${name} is offered for a night, though none is allowed there`);
    // Flåm's motorhome car park shuts at 22:00: signed for motorhomes and paid, but no place for a night.
    if (t === 'mh' && !name && !g.website && g.motorhome === 'designated' && /^(Mo-Su )?0[5-9]:\d\d-(1[6-9]|2[0-3]):\d\d$/.test(g.opening_hours) && g.overnight !== 'no') fail(`${f}: the motorhome car park at ${lat},${lon} is open ${g.opening_hours} only, yet does not say no night`);
    // The motorhome park chain BestPark went bankrupt in June 2026 (issue #301): its parks have a new keeper's page and name, or are gone.
    if ((t === 'mh' || t === 'camp') && /^bestpark|bestpark\.com/i.test(`${name} ${g.website}`)) fail(`${f}: ${name} sends a traveller to BestPark, which no longer exists`);
    // Norwegian and Danish for climbing holds the word latrine: nine campsites promised an emptying station for their climbing wall.
    if (/klatring/i.test(g._web?.has?.sanitary_dump_station)) fail(`${f}: ${name} says the toilet can be emptied there because of climbing: ${g._web.has.sanitary_dump_station}`);
    if (g._n && !(g._n.length === 3 && g._n.every(m => m === 0 || m >= 10 && m <= 1000))) fail(`${f}: ${name} noise distances ${g._n}`);
    if (g._at) n.at++;
    // A mountain in view (_view.m, tools/views.py) is land 300 m above you: none in Denmark, southern Sweden's lowland or the Netherlands, one at Trolltunga (issue #400).
    if (g._view?.m >= 40) { n.mtn = (n.mtn || 0) + 1; if (lat > 51.5 && lat < 57.9 && lon > 3.5 && lon < 16 && !(lat < 52.5 && lon > 7)) fail(`${f}: ${name} at ${lat},${lon} promises a mountain view where there are no mountains`); }
    else if (name === 'Trolltunga Camping') fail(`${f}: ${name} has lost its mountain view`);
    if ((g._at || g._way) && (name || !g._near || !g._at || g._at === g._near || (g._way && !(t === 'rest' && /^[nesw]$/.test(g._way) && /^E?\d+$/.test(g._at))))) fail(`${f}: ${t} at ${lat},${lon} is told apart by ${g._near}, ${g._at}, ${g._way}`);
    if (g._nvdb) { n.nvdb++; const v = g._nvdb, day = c => !c || c.slice(0, 2).every(d => d >= 101 && d <= 1231); if (!(t === 'rest' && DATE.test(v.t) && v.t <= TODAY && v.id > 0 && day(v.cut) && day(v.wc) && !(v.all && (v.cut || g._cut)) && (v.has || []).every(k => g[k]))) fail(`${f}: ${name} road authority's answer incomplete`); }
    if (g._trv) { n.trv = (n.trv || 0) + (t === 'rest'); const v = g._trv; if (!(['rest', 'wc', 'dump'].includes(t) && DATE.test(v.t) && v.t <= TODAY && (t !== 'rest' || g._pub === 'SE' && name && v.has.every(k => g[k])) && !v.wc === !v.q)) fail(`${f}: ${name || t} at ${lat},${lon}: Trafikverket's answer incomplete`); } // tools/trafikverket.py
    if (g._tour) { n.tour++; const v = g._tour, day = d => d >= 101 && d <= 1231; if (!(DATE.test(v.t) && v.t <= TODAY && /^https:\/\/www\.nasjonaleturistveger\.no\/en\/routes\/.+\/$/.test(v.u) && (v.q || g.toilets === 'no') && (!v.wc || v.q && v.wc.slice(0, 2).every(day)) && (!v.shut || v.oq) && (v.has || []).every(k => g[k]))) fail(`${f}: ${name} scenic route's answer incomplete`); }
    if (t === 'rest') { n.rest++; if (g._pub) { n.pub++; n[g._pub] = (n[g._pub] || 0) + 1; } if (g._pub && BARE.some(([y, x]) => hav({lat: y, lon: x}, {lat, lon}) < .1)) fail(`${f}: ${name} at ${lat},${lon} is only an old point on the map, no night is likely there: run python3 tools/rest_areas.py`); if (OFF_ROAD.some(([y, x]) => hav({lat: y, lon: x}, {lat, lon}) < .1)) fail(`${f}: ${name || t} at ${lat},${lon} is a shelter or toilet no van can use`); }
    if (t !== 'camp' && t !== 'mh') continue;
    n.sleep++; n[src === 'ov' ? 'ov' : 'osm']++; if (g._dir) n[g._dir > 1 ? 'bare' : 'dir']++; if (g._ed) n.dated++; if (g._reg) n.reg++; if (g._web) n.web++; if (g._gone) n.gone++; if (g.check_date || g['survey:date']) n.survey++;
    sleep.push({t, lon, lat, name, g});
  }
}
if (n.pass !== 64) fail(`${n.pass} campsites take First Camp's pass, not 64: run python3 tools/listed.py, then tools/clean_places.py`);
if (n.at < 700) fail(`only ${n.at} unnamed places say their road, lake or street (747 on 27 December 2026, fewer as places get their real names): run python3 tools/near_names.py after a job that rebuilds places`);
// One campsite at two points (issue #318): the same name and website over 600 m apart sends a van to the wrong place. None is left in the Nordic countries;
// elsewhere what remains are chains, namesakes and pairs no sign settles (tools/copies.py prints them).
const twice = {}, far = [];
for (const s of sleep) {
  const w = (s.g.website || '').toLowerCase().replace(/^https?:\/\/|^www\./g, '').replace(/^www\./, '').replace(/\/$/, ''), k = s.name.toLowerCase().replace(/camping|\bab\b|[^\p{L}\p{N}]/gu, '');
  if (!w || !k) continue;
  for (const o of twice[w + k] ??= []) if (hav(s, o) > .6) far.push([s, o]);
  twice[w + k].push(s);
}
for (const [s, o] of far) if (s.lat > 54.6 && s.lon > 4 && (s.lon < 20 || s.lat > 59.7)) fail(`${s.name} is on the map twice, at ${s.lat},${s.lon} and ${o.lat},${o.lon}: find the right one on its own page and add the pair to SAME in tools/clean_places.py`);
if (far.length > 175) fail(`${far.length} pairs of campsites share a name and a website over 600 m apart (158 on 27 December 2026, 319 before): run python3 tools/copies.py, then python3 tools/clean_places.py`);
// Finland (issue #301): a leirikeskus is a parish's or a club's house for groups, and a storage yard is no night, whatever the directory calls them.
for (const s of sleep) if (/leirikesk|leirimaja|kurssikesk|seurakun|säilytysalue/i.test(s.name) && s.lat > 59.7 && s.lon > 19 && !s.g._list && s.g.caravans !== 'yes' && s.g.motorhome !== 'yes') fail(`${s.name} at ${s.lat},${s.lon} is a group camp or a storage yard, not a campsite: run python3 tools/clean_places.py`);
const book = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/listed.json'))).places, listed = book.length;
// A Swedish "husbilsparkering" is often for parking and not for a night (Sundsvall says so). Only Herrljunga's page says a night is fine at its own.
for (const e of book) if (/^husbilsparkering/i.test(e.name) && !e.park && e.name !== 'Husbilsparkering Furulund') fail(`tools/listed.json: read whether ${e.name} takes vans for a night; if its page speaks only of parking, give it "park": 1`);
if (n.list !== listed) fail(`${n.list} of ${listed} places in tools/listed.json are in the data: run python3 tools/listed.py, then python3 tools/clean_places.py`);
if (n.pub < 4000 || ['SE', 'NO', 'DK', 'FI'].some((c, i) => !(n[c] > [240, 1300, 750, 800][i]))) fail(`only ${n.pub} of ${n.rest} rest areas are tied to a main public road (4,134 in December 2026: Sweden 280, Norway 1,468, Denmark 884, Finland 926): run python3 tools/rest_areas.py after a job that rebuilds places`);
if (!(n.tour > 40)) fail(`only ${n.tour} scenic route stops have their own page's answer (45 in December 2026): run python3 tools/nvdb.py`);
if (!(n.nvdb > 850)) fail(`only ${n.nvdb} Norwegian rest areas have the road authority's answer (936 in December 2026): run python3 tools/nvdb.py, then python3 tools/clean_places.py`);
if (!(n.trv > 310)) fail(`only ${n.trv} Swedish rest areas are on the road authority's list (316 in December 2026): run python3 tools/trafikverket.py, then python3 tools/clean_places.py`);
// ---- only verified places are published (Josef, 28 December 2026) ----
// data/ is what a traveller sees anywhere: each place carries the sources that agree on it, two or a visit, and nothing else is in there.
const shown = {}, KIND = new Set(['map', 'site', 'town', 'club', 'reg', 'road', 'person']);
for (const f of fs.readdirSync(path.join(D, 't'))) {
  const rows = JSON.parse(fs.readFileSync(path.join(D, 't', f))); shown.SE = (shown.SE || 0) + rows.filter(r => r[0] === 'rest' && r[4]._pub === 'SE').length; const at = new Set(rows.filter(r => r[4]?._ok).map(r => r[1] + '_' + r[2]));
  for (const [t, lon, lat, name, g = {}] of rows) {
    shown[t] = (shown[t] || 0) + 1; const by = g._ok?.by || []; const town = by.includes('town') || by.includes('club'); if (town) shown.vs = (shown.vs || 0) + 1; if (g._list?.also && by.includes('site') && town) shown.also = (shown.also || 0) + 1; if (g._list) shown.listed = (shown.listed || 0) + 1;
    if ((t === 'camp' || t === 'mh') && /^(yes|hot|warm)/.test(g.shower) && g.toilets == null && g._wc == null) { if (t === 'camp') fail(`data/t/${f}: ${name} at ${lat},${lon} has showers and says nothing of toilets: run python3 tools/publish.py`); shown.noWord = (shown.noWord || 0) + 1; }
    if (t === 'dump' && 'at' in g ? !at.has(lon + '_' + lat) : !(by.every(x => KIND.has(x)) && new Set(by).size === by.length && (by.length > 1 || by[0] === 'person'))) fail(`data/t/${f}: ${name || t} at ${lat},${lon} is published but not verified (${by}): run python3 tools/publish.py`);
    if (by.includes('town') && !g._list?.own && /\/\/(www\.)?(camping\.fi|karavaanarit\.fi|dk-camp\.dk|nhoreiseliv\.no)\//.test(g._list?.u)) fail(`data/t/${f}: ${name} is listed by a camping association, and the page would thank the town`);
    if (t === 'wc' && by.includes('reg')) shown.nature = (shown.nature || 0) + 1;
    if (g._scenic || g._kid || g._site || g._sq || g._osm || g._vs || g._nv) fail(`data/t/${f}: ${name || t} carries what only one source says`);
  }
}
try { console.log(execFileSync('python3', [path.join(ROOT, 'tools/publish.py'), '--check']).toString().trim()); } catch (e) { fail((e.stdout || e.message).toString().trim()); }
// A motorhome place with showers and no word on toilets: each needs its own page read (issue #375), for its showers may be those of a swimming pool.
if (shown.noWord > 70) fail(`${shown.noWord} motorhome places have showers and leave the toilets open (63 on 28 December 2026): read their own pages and note them in tools/listed.json`);
// The monthly OpenStreetMap merge must keep what was read about the places it brings back: on 2 January 2027 it dropped 1,600 websites' answers and 19,000 views (carry() in tools/merge_osm.py).
if (!(n.web >= 10500)) fail(`only ${n.web} places to sleep keep what their own website says (10,947 on 2 January 2027): did a merge drop _web?`);
if (!(shown.SE >= 290)) fail(`only ${shown.SE} Swedish rest areas are published (294 on 28 December 2026, 0 before Trafikverket's list): is tools/trafikverket.json over a year old? Read the list again, then python3 tools/trafikverket.py --drawn`);
// A second page read by hand (`also` in tools/listed.json: the town's for a place's own entry, the place's own for a town's) is what gets these places published.
for (const e of book) if (e.also && !(/^https:/.test(e.also[0]) && DATE.test(e.also[1]) && e.also[1] <= TODAY && e.also[0] !== e.page)) fail(`tools/listed.json: ${e.name} needs [another page, the date it was read] as "also"`);
// VisitDenmark says "Åbent hele året" of most places. Four of the eleven campsites whose own pages were read on 2 January 2027 shut for the winter (Gl. Ålbo, Hedelandets, Hygge Lake, Sønderballe).
for (const e of book) if (e.type === 'camp' && e.all && !e.also && e.page.includes('visitdenmark.')) fail(`tools/listed.json: ${e.name} is open all year only in VisitDenmark's word: read its own page for the season`);
const both = book.filter(e => e.also).length; if (shown.also !== both) fail(`${shown.also} of the ${both} places with a second page in tools/listed.json are published with both: is a page over a year old? Read it again, then python3 tools/listed.py and python3 tools/clean_places.py`);
// Pages read by hand (tools/listed.json) are the second source of these places, the club, the town or the tourist board: 95 Swedish places to sleep got theirs on 28 December 2026.
if (!(shown.listed >= 1240)) fail(`only ${shown.listed} published places have a page read by hand (1,268 on 2 January 2027): are the pages in tools/listed.json over a year old? Read them again, then python3 tools/listed.py and python3 tools/clean_places.py`);
// Sweden's own tourist boards vouch for its campsites and motorhome places (tools/visitsweden.py): without them 110 of these go into hiding.
if (!(shown.vs >= 700)) fail(`only ${shown.vs} published places have their town's or tourist board's word (730 on 28 December 2026, 371 before the national tourism database): is tools/visitsweden.json over a year old? Read the database again, then python3 tools/visitsweden.py and python3 tools/clean_places.py`);
// The register of what stands in Sweden's nature reserves (tools/nature.py): without it over 400 toilets and viewpoints go into hiding.
if (!(shown.nature >= 460 && shown.view >= 900)) fail(`only ${shown.nature} toilets have the nature register's word and only ${shown.view} viewpoints are published (488 and 977 on 28 December 2026): is tools/nature.json over two years old? Read the register again, then python3 tools/nature.py --copies, python3 tools/nature.py and python3 tools/clean_places.py`);
// A kind has its button on the map only when there is something to see: saunas and laundries wait for the first verified ones.
if (((shown.sauna || 0) + (shown.laundry || 0) > 20) !== C.GROUPS.some(g => g[0] === 'extra')) fail(`${shown.sauna || 0} saunas and ${shown.laundry || 0} laundries are published: their button (GROUPS in js/content.js) should ${C.GROUPS.some(g => g[0] === 'extra') ? 'go' : 'come back'}`);
// Closed, non-camp, twin and repeat listings, and sleep.json/index.json in step with the tiles.
try { console.log(execFileSync('python3', [path.join(ROOT, 'tools/clean_places.py'), '--check']).toString().trim()); }
catch (e) { fail('tools/clean_places.py --check: ' + (e.stdout || e.message).toString().trim() + '\n  Run python3 tools/clean_places.py and commit data/.'); }

// ---- local town rules: each needs an official source and a check date ----
const towns = JSON.parse(fs.readFileSync(path.join(D, 'towns.json')));
// A traveller reads the rule in their own language: every rule has a line in each data/towns.<lang>.json.
const LANGS = ['sv', 'de', 'fr', 'nl', 'es', 'pt', 'it'], TW_TR = Object.fromEntries(LANGS.map(l => [l, JSON.parse(fs.readFileSync(path.join(ROOT, 'data', `towns.${l}.json`), 'utf8'))]));
for (const t of towns) {
  const [name, lat, lon, r, kind, rule, src, checked, border] = t;
  if (t.length < 8 || t.length > 9 || !name || !rule) fail(`towns.json: ${name} is incomplete`);
  if (!['night', 'park', 'cap', 'short'].includes(kind)) fail(`towns.json: ${name} kind ${kind}`);
  if (!(r > 0 && (r <= 30 || border)) || !(lat > 34 && lat < 72 && lon > -25 && lon < 45)) fail(`towns.json: ${name} position or radius`);
  if (!/^https:\/\/[^/]+\.[a-z]{2,}\//.test(src || '')) fail(`towns.json: ${name} has no official https source`);
  if (border && (border.length < 4 || !inRing(border, [lon, lat]) || border.some(([x, y]) => hav({lat, lon}, {lat: y, lon: x}) > r))) fail(`towns.json: ${name} border does not hold its town or passes its radius (python3 tools/town_borders.py)`);
  if (rule.length > 400) fail(`towns.json: ${name} rule over 400 characters (too long to read on a phone)`);
  for (const l of LANGS) if (!TW_TR[l][rule]) fail(`towns.json: ${name} rule has no ${l} translation in data/towns.${l}.json`);
  if (!DATE.test(checked || '') || checked > TODAY || Date.now() - Date.parse(checked) > 548 * 864e5) fail(`towns.json: ${name} checked ${checked} (must be within 18 months)`);
}
// ---- country rules shown to an officer: an official source each ----
for (const [cc, o] of Object.entries(C.OFFICER || {})) if (!/^https:\/\//.test(o.src || '')) fail(`rules.js: officer card for ${cc} has no https source`);

// ---- quests: every landmark is a real stop a van can reach and sleep near ----
const tentOnly = g => (g.tents === 'only' || g.caravans === 'no' || g.backcountry === 'yes') && !YES.has(g.motorhome) && !YES.has(g.caravans);
const canSleep = s => !s.g._dir && !['private', 'no', 'members'].includes(s.g.access) && s.g.overnight !== 'no' && !(s.t === 'camp' && tentOnly(s.g)) && s.g.amenity !== 'parking';
// Every sight stands where a van arrives at the thing itself (issue #342: Den Gamle By was 1.7 km off, Santa's village 7 km, Fårö's sea stacks 9 km).
// tools/sights.json: [id, lat, lon, what stands there (Overture 2026-12-16, or the site named, a second source beside the pin itself), why the pin is further off]. A new sight needs its row.
const thing = new Map(JSON.parse(fs.readFileSync(path.join(__dirname, '../tools/sights.json'), 'utf8')).map(r => [r[0], r]));
for (const L of LMS) {
  const r = thing.get(L.id), d = r ? hav(L, {lat: r[1], lon: r[2]}) : 0;
  if (!r) fail(`quest landmark ${L.id} (${L.name}): no checked position in tools/sights.json`);
  else if (d > (r[4] ? 11 : .6)) fail(`quest landmark ${L.id} (${L.name}): ${d.toFixed(1)} km from ${r[3]}`);
}
const ok = sleep.filter(canSleep), lmRows = [];
for (const L of Object.values(C.LM)) {
  if (!(L.lat > 34 && L.lat < 72 && L.lon > -25 && L.lon < 45)) fail(`quest landmark ${L.id}: position ${L.lat},${L.lon}`);
  const near = ok.filter(s => Math.abs(s.lat - L.lat) < .2 && hav(L, s) <= 15).length;
  lmRows.push([L.id, near]);
  // An arrival point has something mapped at it (toilet, viewpoint, car park services, a pitch); a bare centroid in a
  // park, a bridge span or open fell does not. Thy, Valdresflye, Stekenjokk and the High Coast were 1.8-2.2 km off.
  if (!(lmGap[L.id] <= 1.5) && !thing.has(L.id)) fail(`quest landmark ${L.id} (${L.name}): nothing mapped within 1.5 km, so it is not a real arrival point`);
  // Norway, Sweden and Finland allow a night on lay-bys and public parking, so a check-in there needs no campsite nearby.
  if (!near && !(L.lat >= 58.5 && L.lon >= 4)) fail(`quest landmark ${L.id} (${L.name}): no campsite or motorhome area within the 15 km check-in distance`);
}
const ids = new Set(Object.keys(C.LM));
// Every stop says in one line why it is worth stopping, in every language; a stop nobody can give a reason for does not ship.
for (const l of ['en', ...LANGS]) {
  const why = JSON.parse(fs.readFileSync(path.join(D, `why.${l}.json`), 'utf8'));
  for (const L of LMS) if (!((why[L.id] || '').length >= 12 && why[L.id].length <= 90)) fail(`landmark ${L.id} (${L.name}): no reason to stop in data/why.${l}.json (12-90 characters)`);
  for (const id of Object.keys(why)) if (!ids.has(id)) fail(`data/why.${l}.json: unknown landmark ${id}`);
}
for (const q of C.QUESTS) {
  for (const id of q.ids) if (!ids.has(id)) fail(`quest ${q.id}: unknown landmark ${id}`);
  if (!(q.need >= 1 && q.need <= q.ids.length)) fail(`quest ${q.id}: needs ${q.need} of ${q.ids.length}`);
}
for (const [id, s] of Object.entries(C.SEE)) {
  if (!ids.has(id)) fail(`trip builder row for unknown landmark ${id}`);
  if (![1, 2].includes(s[0]) || !(s[1] > 0) || !/^[clmftaxy]+$/.test(s[2]) || (s[3] && !(s[3] >= 1 && s[3] <= 12 && s[4] >= 1 && s[4] <= 12))) fail(`trip builder row ${id}: tier, hours, kinds or months`);
}
// Photos (tools/photos_pick.json): every one has its file, its photographer and a free licence, and one of a place to sleep still finds its place.
for (const [id, [by, lic]] of Object.entries(JSON.parse(fs.readFileSync(path.join(D, 'photos.json')))))
  if (!fs.existsSync(path.join(D, `photos/${id}.webp`)) || !by || !/^(cc0|cc by|public domain|pd)/i.test(lic) || !C.LM[id] && !keys.has(id)) fail(`photo ${id}: no file, credit, free licence or place`);
for (const [id, w] of Object.entries(C.WINTER || {})) {
  if (!ids.has(id)) fail(`winter closure for unknown landmark ${id}`);
  if (!(w[0] >= 1 && w[0] <= 12 && w[1] >= 1 && w[1] <= 12) || !/^https:\/\//.test(w[2] || '')) fail(`winter closure ${id}: months or road-status link`);
}

// ---- scorecard ----
const pct = x => (100 * x / n.sleep).toFixed(1) + '%';
const card = [`Published, verified: ${Object.entries(shown).sort((a, b) => b[1] - a[1]).map(x => x.join(' ')).join(', ')}`, `Known, not shown until verified: sleep spots ${n.sleep} (OpenStreetMap ${n.osm}, business directory ${n.ov}, of which unconfirmed ${n.dir} = ${pct(n.dir)}); on the map with nothing that says vans can stay: ${n.bare}`,
  `Dated by OpenStreetMap edit: ${pct(n.dated)}; surveyed date: ${n.survey}; official register: ${n.reg}; listed by a municipality or tourist board: ${n.list}; own website read: ${n.web}, gone: ${n.gone}`,
  ...execFileSync('python3', ['tools/verify.py', '--count']).toString().trim().split('\n'),
  `Town rules with official source: ${towns.length}; quest landmarks: ${lmRows.length}, farthest from a mapped point: ${Object.entries(lmGap).sort((a, b) => b[1] - a[1])[0].map(x => x.toFixed ? x.toFixed(2) + ' km' : x).join(' ')}, fewest sleep spots within 15 km: ${lmRows.sort((a, b) => a[1] - b[1]).slice(0, 3).map(x => x.join(' ')).join(', ')}`];
card.push(`Places to sleep with a photo of the place itself, looked at by hand: ${Object.keys(JSON.parse(fs.readFileSync(path.join(D, 'photos.json')))).filter(id => keys.has(id)).length}`);
console.log(card.join('\n'));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, '### Accuracy\n' + card.map(l => '- ' + l).join('\n') + '\n');
// The country decides which overnight rules a place shows: every sight and every shown sleep place has one, and those the simple outlines get wrong (tools/borders.py) are right.
const {countryAt} = require('../tools/country.js');
for (const L of LMS) if (!countryAt(L.lat, L.lon)) fail(`sight ${L.id} has no country`);
for (const f of fs.readdirSync(path.join(D, 't'))) for (const [t, lon, lat, name] of JSON.parse(fs.readFileSync(path.join(D, 't', f)))) if (C.TYPES[t].group === 'sleep' && !countryAt(lat, lon)) fail(`${name || t} at ${lat},${lon} has no country: python3 tools/borders.py`);
for (const [id, cc] of Object.entries({sandhamn: 'Sweden', henningsvaer: 'Norway', nagu: 'Finland', grenen: 'Denmark', landsend: 'United Kingdom', slea: 'Ireland', hrensko: 'Czechia', vianden: 'Luxembourg', morskieoko: 'Poland', kastelholm: 'Åland'})) if (countryAt(C.LM[id].lat, C.LM[id].lon) !== cc) fail(`${id} is in ${cc}, not ${countryAt(C.LM[id].lat, C.LM[id].lon) || 'nowhere'}`);
if (errs.length) { console.error(`\n${errs.length} accuracy problems:\n` + errs.slice(0, 40).join('\n')); process.exit(1); }
console.log('accuracy: all checks pass');
