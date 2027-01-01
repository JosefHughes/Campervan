// Data pipeline check (no browser): the OSM merge keeps edit dates (_ed) and lends a caravan site's date to the
// undated sleep spot it duplicates, but not a car park's; spot pages then say when the map details were last edited.
// Runs the real tools on a one-tile copy in a temp folder. Usage: node tests/data.js
const fs = require('fs'), path = require('path'), os = require('os'), {execFileSync} = require('child_process');
const ROOT = path.join(__dirname, '..'), T = fs.mkdtempSync(path.join(os.tmpdir(), 'stillspot-data-'));
const cp = f => { fs.mkdirSync(path.dirname(path.join(T, f)), {recursive: true}); fs.copyFileSync(path.join(ROOT, f), path.join(T, f)); };
['tools/merge_osm.py', 'tools/reach.py', 'tools/toilets.py', 'tools/stays.py', 'tools/clean_places.py', 'tools/publish.py', 'tools/winter.json', 'tools/copies.json', 'tools/overview.py', 'tools/spot_pages.js', 'tools/towns.json', 'vendor/topojson-client.min.js', 'js/content.js', 'js/rules.js', 'data/countries.json'].forEach(cp);
const tile = [
  ['camp', 18.1, 59.3, 'Overture camp', {}, 'ov', 50],          // gets the caravan site's date
  ['mh', 18.2, 59.3, 'Quiet aire', {}, 'ov', 40],               // only a car park nearby: stays undated
  ['camp', 18.3, 59.3, 'Mapped camp', {_ed: '2025-06-01'}, 'osm', 60],
];
fs.mkdirSync(path.join(T, 'base/t'), {recursive: true});
fs.writeFileSync(path.join(T, 'base/t/59_18.json'), JSON.stringify(tile));
fs.writeFileSync(path.join(T, 'found.json'), JSON.stringify([
  [18.1003, 59.3002, {tourism: 'caravan_site', name: 'Same camp', _ed: '2026-08-14'}],
  [18.2003, 59.3002, {amenity: 'parking', motorhome: 'yes', _ed: '2026-09-01'}],
  [18.5, 59.35, {amenity: 'sanitary_dump_station', _ed: '2024-03-02'}],
  [18.7, 59.4, {highway: 'rest_area', toilets: 'yes', _ed: '2026-05-01'}],   // a rastplats: Sweden is in reach
  [18.9, 59.45, {highway: 'rest_area', _ed: '2026-05-01'}],                  // gets the public toilet next to it
  [-3.5, 40.4, {highway: 'rest_area', _ed: '2026-05-01'}],                   // Spain: not in reach yet
]));
fs.writeFileSync(path.join(T, 'base/t/59_18.json'), JSON.stringify([...tile, ['wc', 18.9008, 59.4503, ''], ['wc', 18.3008, 59.3003, ''], ['wc', 18.1008, 59.3003, '', {access: 'private'}]]));
execFileSync('python3', [path.join(T, 'tools/merge_osm.py'), path.join(T, 'found.json')], {stdio: 'inherit'});
const out = JSON.parse(fs.readFileSync(path.join(T, 'base/t/59_18.json')));
const fails = [], ok = (c, m) => c || fails.push(m);
ok(out[0][4]._ed === '2026-08-14', 'duplicate caravan site dates the Overture camp');
ok(!out[1][4]._ed, 'a car park does not date the aire next to it');
ok(out[2][4]._ed === '2025-06-01', 'an OSM spot keeps its own date');
ok(out.some(r => r[0] === 'dump' && r[5] === 'osmx' && r[4]._ed === '2024-03-02'), 'new dump station keeps its edit date');
ok(out.filter(r => r[0] === 'camp' || r[0] === 'mh').length === 3, 'duplicates are not added twice');
ok(out.filter(r => r[0] === 'rest').length === 2 && out.find(r => r[0] === 'rest').at(-1) > 0, 'rest areas in reach are added as sleep spots with a rank');
ok(!fs.existsSync(path.join(T, 'base/t/40_-4.json')), 'rest areas outside the reached countries wait');
execFileSync('python3', [path.join(T, 'tools/toilets.py')], {stdio: 'ignore'});
const wct = JSON.parse(fs.readFileSync(path.join(T, 'base/t/59_18.json'))), wcd = wct.filter(r => r[0] === 'rest').map(r => r[4]._wc), wcc = n => wct.find(r => r[3] === n)[4]._wc;
ok(wcd.includes(60) && wcd.includes(undefined), 'a rest area 60 m from a public toilet is marked, one without stays unmarked');
ok(wcc('Mapped camp') === 60 && wcc('Overture camp') === undefined, 'a campsite is marked too, but never for a private toilet');
// The pages show only what two sources or a visit vouch for, and say which (tools/publish.py).
const recent = new Date(Date.now() - 40 * 864e5).toISOString().slice(0, 10);
fs.writeFileSync(path.join(T, 'data/index.json'), '{}');
fs.writeFileSync(path.join(T, 'base/t/37_-9.json'), JSON.stringify([['camp', -8.67, 37.1, 'Surveyed camp', {check_date: recent, _n: [80, 0, 20]}, 'osm', 70],
  ['camp', -8.66, 37.1, 'Website camp', {_site: recent, _sq: 'Caravans welcome', _web: {t: recent}, _n: [0, 0, 400]}, 'osm', 60], ['camp', -8.64, 37.1, 'Cross camp', {check_date: recent, _reg: {t: recent}}, 'osm', 40], ['camp', -8.63, 37.1, 'Pretty camp', {_site: recent, _sq: 'Caravans welcome'}, 'osm', 95], ['mh', -8.65, 37.1, 'Old aire', {check_date: '2019-05-01'}, 'osm', 50],
  ['camp', -8.61, 37.1, 'Chalet camp', {_site: recent}, 'osm', 60], ['camp', -8.62, 37.1, 'Directory camp', {_site: recent, _sq: 'Caravans welcome', website: 'https://x.pt'}, 'ov', 90]]));
execFileSync('python3', [path.join(T, 'tools/publish.py')], {stdio: 'ignore'});
ok(!fs.existsSync(path.join(T, 'data/t/59_18.json')) && fs.readdirSync(path.join(T, 'data/t')).join() === '37_-9.json', 'only squares with a verified place are published');
// The map's zoomed-out spots (data/ov.json) say exactly what data/sleep.json says, in the fixture and in the real data.
const unpack = ({t, a, o, g}) => { let la = 0, lo = 0; const gs = new Set(g); return a.map((d, i) => [{m: 'mh', r: 'rest'}[t[i]] || 'camp', (lo += o[i]) / 1000, (la += d) / 1000, gs.has(i)]); };
const same = dir => { const rd = f => JSON.parse(fs.readFileSync(path.join(dir, 'data', f))), key = r => [r[0], Math.round(r[1] * 1000), Math.round(r[2] * 1000), !!r[3]].join();
  const a = rd('sleep.json').map(r => key([r[0], r[1], r[2], r[4] >= 50])).sort(), b = unpack(rd('ov.json')).map(key).sort(); return a.length > 0 && a.join('|') === b.join('|'); };
ok(same(T), 'publishing writes data/ov.json with the same spots as data/sleep.json');
ok(same(ROOT), 'data/ov.json matches data/sleep.json (run python3 tools/overview.py)');
// The other kinds of place (data/ov/<group>.json) count every place in the tiles, group by group as the map menu names them.
const farOk = dir => { const rd = f => JSON.parse(fs.readFileSync(path.join(dir, 'data', f))), tiles = Object.values(rd('index.json').tiles), sum = a => a.reduce((x, y) => x + (y || 0), 0);
  return Object.entries({water: ['water', 'dump'], wc: ['wc'], fuel: ['fuel', 'ev', 'lpg'], view: ['view'], extra: ['sauna', 'laundry']}).every(([g, ts]) => sum(rd(`ov/${g}.json`).n) === sum(tiles.flatMap(c => ts.map(t => c[t])))); };
ok(farOk(T) && farOk(ROOT), 'data/ov/ counts the same water, toilets, fuel, views and extras as the tiles (run python3 tools/overview.py)');
// A name is a sign of a campsite unless it is a lean-to, a river bank in Cyrillic, a refugee camp in Arabic or one nobody could confirm; with any other sign of vans the name does not matter.
const bare = JSON.parse(execFileSync('python3', ['-c', `import sys, json; sys.path.insert(0, ${JSON.stringify(path.join(ROOT, 'tools'))}); from clean_places import bare
print(json.dumps([bare(['camp', 18, la, n, g]) for n, la, g in [('Château Le Verdoyer', 45.5, {}), ('Кемпинг Лесной', 56, {}), ('Camping Le Bivouac', 45, {}), ('Лесная поляна', 56, {'phone': '1'}), ('Oshult', 60, {}),
  ('', 59, {}), ('Рыбацкая стоянка', 60, {}), ('مخيم العربية', 36, {}), ('Aire de bivouac', 43, {}), ('Oshult', 56.6522, {})]]))`]).toString());
ok(bare.join() === [...Array(5).fill(false), ...Array(5).fill(true)].join(), 'only a campsite with no sign of vans is unknown: ' + bare);
// Road limits (js/under.js): two files for every square of Europe, so an empty one is an answer too; none below what a car needs or above any van.
const lims = fs.readdirSync(path.join(ROOT, 'data/limit')).map(f => [f.endsWith('t.json'), JSON.parse(fs.readFileSync(path.join(ROOT, 'data/limit', f)))]), span = {high: [199, 380], wide: [189, 250], long: [479, 1000], heavy: [199, 749]}, count = k => lims.reduce((n, [, l]) => n + (l[k]?.m.length || 0), 0);
ok(lims.length === 80 && count('high') > 40000 && count('wide') > 20000 && count('long') > 10000 && count('heavy') > 80000 && lims.every(([over, l]) => Object.keys(l).join() === (over ? 'heavy' : 'high,wide,long,heavy') && Object.entries(l).every(([k, x]) => x.a.length === x.m.length && x.o.length === x.m.length && x.b.length === x.m.length && x.b.every(b => b >= 0 && b < 60)
  && x.m.every(m => m >= span[k][0] && m <= span[k][1] && (k !== 'heavy' || over === m >= 350)))), 'road limits are complete, in range, and weight from 3.5 t up is kept apart');
// Roads (js/roads.js): every tile of places in the Nordic box has its squares, 40,000 bits each, and most of them hold a road.
const roadBox = JSON.parse(fs.readFileSync(path.join(ROOT, 'js/roads.js'), 'utf8').match(/const ROADS = (\{[^}]*\})/)[1].replace(/(\w+):/g, '"$1":').replace(/: \./g, ': 0.')), north = fs.readdirSync(path.join(ROOT, 'base/t')).map(k => k.slice(0, -5).split('_').map(Number)).filter(([a, o]) => a >= roadBox.s && a < roadBox.n && o >= roadBox.w && o < roadBox.e);
const cells = north.map(([a, o]) => { try { return Buffer.from(JSON.parse(fs.readFileSync(path.join(ROOT, `data/road/${a}_${o}.json`))), 'base64'); } catch (e) { return Buffer.alloc(0); } });
ok(north.length > 400 && cells.every(b => b.length === roadBox.up * roadBox.across / 4) && cells.filter(b => b.some(Boolean)).length > north.length * .97, `every Nordic tile of places has its roads (python3 tools/roads.py): ${cells.filter(b => b.length).length} of ${north.length}`);
// A degree with roads and no verified place is read too, or the way through it is lost: the E8 to Kilpisjärvi (issue #386). Russia and Belarus aside.
const shownT = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/index.json'))).tiles, noPlace = new Set(fs.readFileSync(path.join(ROOT, 'js/roads.js'), 'utf8').match(/BARE = new Set\('([^']*)'/)[1].split(' ')), lost = fs.readdirSync(path.join(ROOT, 'data/road')).map(f => f.slice(0, -5)).filter(id => { const [a, o] = id.split('_').map(Number); return !shownT[id] && !noPlace.has(id) && (o < 28 || a >= 59 && o < 31); });
ok(!lost.length && [...noPlace].every(id => fs.existsSync(path.join(ROOT, `data/road/${id}.json`))), 'every degree with roads is read, also one without a verified place; add to BARE in js/roads.js: ' + (lost.join(' ') || 'none'));
fs.writeFileSync(path.join(T, 'data/community.json'), JSON.stringify({reports: [{spot_key: 'camp:-8.6400:37.1000', overnight: 'yes', quiet: 4, device: 'd1', created_at: new Date(Date.now() - 5 * 864e5).toISOString()}]}));
execFileSync('node', [path.join(T, 'tools/spot_pages.js'), path.join(T, '_site'), 'https://stillspot.app/'], {stdio: 'ignore'});
const pages = fs.readdirSync(path.join(T, '_site/s'), {recursive: true}).filter(f => /\.html$/.test(f)).map(f => fs.readFileSync(path.join(T, '_site/s', f), 'utf8'));
const page = n => pages.find(p => p.includes(`<h1>${n}`)) || '';
const sp = (n, pre = '') => pages.find(p => p.includes(`<h1>${n}`) && p.includes(`<html lang="${pre || 'en'}"`)) || '';
ok(!page('Old aire') && !page('Directory camp') && !page('Overture camp') && !pages.some(p => /Old aire|Directory camp|Chalet camp|Quiet aire/.test(p)), 'no page, and no row on one, for a place only the map or a directory knows');
ok(sp('Surveyed camp').includes('Verified</b>: OpenStreetMap, someone who was there (') && sp('Website camp').includes('Verified</b>: OpenStreetMap, its own website (') && /Not checked by a traveller yet/.test(sp('Website camp')), 'a page says who verified the place');
ok(/Railway about 80 m away, trains may pass/.test(sp('Surveyed camp')) && /Likely quiet at night/.test(sp('Website camp')) && !/quiet at night|Railway/.test(sp('Pretty camp')) && /Bahnlinie etwa 80 m/.test(sp('Surveyed camp', 'de')), 'a page says how near the railway is, or that it is likely quiet, and nothing when nobody measured');
ok(sp('Surveyed camp', 'de').includes('Bestätigt</b>: OpenStreetMap, jemand, der dort war') && sp('Website camp', 'nl').includes('Geverifieerd</b>: OpenStreetMap, de eigen website') && sp('Website camp', 'fr').includes('Vérifié</b>: OpenStreetMap, son propre site') && /hreflang="fr"/.test(sp('Surveyed camp')), 'German, Dutch and French pages say it in their own words');
ok(!pages.some(p => /spots checked by travellers|platser kontrollerade av resenärer|(Plätze|Übernachtungsplätze), von Reisenden geprüft|(plekken|overnachtingsplekken), gecontroleerd door reizigers|place is checked by travellers/.test(p)), 'no page claims every spot is checked by travellers');
// Top spot only when cross-checked (as in the app): never from the facilities score alone.
ok(sp('Cross camp').includes('Stillspot top spot: 3 independent sources agree'), 'cross-checked spot is a top spot');
ok(!sp('Pretty camp').includes('top spot') && !/Pretty camp<\/a>[^<]*★/.test(pages.join('')), 'a high score alone is no top spot');
// A sight rating counts only from within 15 km of the sight, with 1-5 whole stars.
const g = JSON.parse(execFileSync('python3', ['-c', `import sys, json; sys.path.insert(0, ${JSON.stringify(path.join(ROOT, 'tools'))}); from community import clean; from datetime import datetime, timezone
t = datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'); c = lambda **d: clean('g', {'created_at': t, 'device': 'h1', **d}, 'm')
print(json.dumps([bool(c(lat=58.75, lon=17.4, sight='stendorren', stars=5)), bool(c(lat=59.33, lon=18.06, sight='stendorren', stars=5)), bool(c(lat=58.75, lon=17.4, sight='stendorren', stars=6)), bool(c(lat=58.75, lon=17.4, sight='nowhere', stars=4))]))`]).toString());
ok(g.join() === 'true,false,false,false', 'a sight rating counts only near the sight, with 1-5 stars: ' + g);
// Moved on: only with "no overnight", only known answers; told more the same night replaces the first, another van counts too.
const kn = JSON.parse(execFileSync('python3', ['-c', `import sys, json; sys.path.insert(0, ${JSON.stringify(path.join(ROOT, 'tools'))}); from community import clean, one_knock; from datetime import datetime, timezone
t = datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'); c = lambda **d: clean('r', {'created_at': t, 'device': 'h1', 'lat': 37, 'lon': -8, 'spot_key': 'mh:1', **d}, 'm')[1]
r = lambda dev, at, ko='yes': {'device': dev, 'spot_key': 'mh:1', 'created_at': at, 'ko': ko}
print(json.dumps([[c(overnight='no', ko='police', kt='night').get('ko'), c(overnight='yes', ko='police').get('ko'), c(overnight='no', ko='<b>').get('ko')],
  [x['ko'] for x in one_knock([r('a', '2026-12-01T02:00:00Z'), r('a', '2026-12-01T09:00:00Z', 'police'), r('b', '2026-12-01T03:00:00Z', 'owner'), r('a', '2026-12-20T03:00:00Z', 'other')])]]))`]).toString());
ok(JSON.stringify(kn) === '[["police",null,null],["police","owner","other"]]', 'moved-on reports are checked and one van counts once: ' + JSON.stringify(kn));
// Every app language carries every phrase, with the same # @ % {t} placeholders, so no stray English slips in.
// Every country too: a name left out (even one spelled the same, like Portugal) stops "% and around" sentences from translating.
const langs = {}, lands = {};
for (const f of fs.readdirSync(path.join(ROOT, 'js/lang'))) { const t = require('./words.js')(f.replace('.js', '')); langs[f] = t.dict; lands[f] = Object.keys(t.countries); ok(!t.twice.length, `${f}: phrases in both js/welcome and js/lang: ${t.twice}`); }
// A screen's own phrases (data/trip.<lang>.json, loaded when the trip planner opens) count as that language's.
for (const f of Object.keys(langs)) Object.assign(langs[f], JSON.parse(fs.readFileSync(path.join(ROOT, 'data/trip.' + f.replace('.js', '.json')), 'utf8')));
const allLands = new Set(Object.values(lands).flat());
for (const [f, c] of Object.entries(lands)) ok(c.length === allLands.size, `${f} lacks countries ${[...allLands].filter(k => !c.includes(k))}`);
const allKeys = new Set(Object.values(langs).flatMap(Object.keys)), marks = s => ['#', '@', '%', '{t}'].map(c => s.split(c).length - 1).join();
for (const [f, d] of Object.entries(langs)) {
  const miss = [...allKeys].filter(k => !(k in d));
  ok(!miss.length, `${f} lacks ${miss.length} phrases, e.g. ${JSON.stringify(miss.slice(0, 3))}`);
  const bad = Object.keys(d).filter(k => marks(k) !== marks(d[k]));
  ok(!bad.length, `${f} placeholders differ in ${JSON.stringify(bad.slice(0, 3))}`);
}
// Every fixed UI text in the app code has a phrase: text between tags and placeholder/aria-label/title values that no table
// knows stay English on every screen (the trip planner's "To" did). Code in \${...} and brand or example names are skipped.
const KEEP = new Set(['km', 'db', 'MET Norway', 'Open-Meteo', 'Stillspot', 'Roaming Jo', 'Reine, Lofoten ©', 'Lukas Beck, CC BY 4.0', 'https://', 'XXXXX-XXXXX-XXXXX-XXXXX', 'Terrain Tiles']), keys = [...allKeys];
const known = t => KEEP.has(t) || allKeys.has(t) || allKeys.has(t.replace(/\d+(?:[.,]\d+)?/g, '#').replace(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\b/g, '@')) || (t.length > 12 && keys.some(k => k.includes(t)));
const raw = [];
for (const f of ['index.html', ...fs.readdirSync(path.join(ROOT, 'js')).filter(f => /\.js$/.test(f) && !/^(i18n|legacy|config|metrics)\.js$/.test(f)).map(f => 'js/' + f)]) {
  const s = fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\$\{[^{}]*\}/g, '#');
  for (const [, t] of s.matchAll(/>([^<>`'"\n]*[A-Za-z]{2}[^<>`'"\n]*)</g)) if (!/[=&|(){};#]|\b[a-z]\w*\.[a-z]/.test(t) && !known(t.trim())) raw.push(`${f}: ${t.trim()}`);
  for (const [, t] of s.matchAll(/(?:placeholder|aria-label|title)="([^"#]*[A-Za-z]{2}[^"#]*)"/g)) if (!known(t.trim())) raw.push(`${f}: ${t.trim()}`);
}
ok(!raw.length, `${raw.length} UI texts have no phrase in js/lang: ${JSON.stringify(raw)}`);
// Wrong places found on 23 December 2026 stay out: scouts' own camps, an association's office, an event's camp and a copy
// 600 km from the real campsite. A campsite that takes vans stays, whoever runs it, and an association's page or a chain's
// front page is not a place's own website.
const wrong = JSON.parse(execFileSync('python3', ['-c', `import sys, json; sys.path.insert(0, ${JSON.stringify(path.join(ROOT, 'tools'))}); from clean_places import clean
keep = clean(json.load(sys.stdin))[0]; print(json.dumps([[r[3] for r in keep], [r[3] for r in keep if '_web' in r[4] or 'toilets' in r[4]]]))`], {input: JSON.stringify([
  ['camp', -7.5981, 37.1809, 'Campo Escutista de Tavira - CET', {website: 'http://100.escutismo.pt/cet'}, 'ov'],
  ['camp', 11.9871, 57.698, 'SCR Svensk Camping', {website: 'http://www.camping.se'}, 'ov'],
  ['camp', 11.9651, 57.7093, 'Bergeforsparken Stugby och Camping,', {website: ''}, 'ov'],
  ['mh', 10.785, 59.6263, 'Speiderhytta Tveter', {website: 'http://www.vestbyspeiderne.no/'}, 'ov'],
  ['camp', 20.2372, 67.8602, 'Fjällräven Classic camp', {}, 'ov'],
  ['camp', 5.6146, 52.37, 'Scoutcentrum Harderhaven', {website: 'https://harderhaven.scouting.nl/'}, 'osm'],
  ['camp', 9.3111, 55.023, 'Stokhytten', {operator: 'KFUM-Spejderne'}, 'osm'],
  ['camp', 17.3846, 62.5173, 'Bergeforsparkens Camping', {website: 'http://bergeforsparken.se'}, 'ov'],
  ['mh', -2.1465, 55.8884, 'Scoutscroft Touring', {caravans: 'yes'}, 'osmx'],
  ['camp', 6.8, 50.1, 'Jugendzeltplatz Bettenfeld', {caravans: 'yes'}, 'osm'],
  ['camp', 14.0456, 57.1908, 'Värnamo Camping', {website: 'http://www.camping.se/f10', _web: {q: 'Hundvänlig semester'}}, 'ov'],
  ...['Oknö', 'Kungshamn', 'Nora'].map((n, i) => ['camp', 12 + i, 58, 'First Camp ' + n, {website: 'https://firstcamp.se/', toilets: 'yes', _web: {q: 'Hundvänliga campingar', has: {toilets: 'Servicehus'}}}, 'ov']),
  ['camp', 13, 59, 'Sjöbo Camping', {website: 'https://sjobocamping.se/', _web: {q: 'Hundar är välkomna'}}, 'ov']])}).toString());
ok(wrong[0].join() === 'Bergeforsparkens Camping,Scoutscroft Touring,Jugendzeltplatz Bettenfeld,Värnamo Camping,First Camp Oknö,First Camp Kungshamn,First Camp Nora,Sjöbo Camping', 'group camps, offices and wrong-address copies go, real campsites stay: ' + wrong[0].join());
ok(wrong[1].join() === 'Sjöbo Camping', 'only a place\'s own website counts as its website: ' + wrong[1].join());
// Hikers' shelters are for tents: by name or by the site that lists them, in Overture's motorhome places too. Not a campsite of that name, nor one mapped for vans.
const lean = JSON.parse(execFileSync('python3', ['-c', `import sys, json; sys.path.insert(0, ${JSON.stringify(path.join(ROOT, 'tools'))}); from clean_places import tidy
rows = json.load(sys.stdin); [tidy(r) for r in rows]; print(json.dumps([r[0] + ' ' + r[4].get('tents', '') for r in rows]))`], {input: JSON.stringify([
  ['camp', 9.97, 56.67, 'Stinesminde Havn Shelterplads', {toilets: 'yes'}, 'osm'], ['camp', 9.83, 56.82, 'Urskoven', {website: 'https://udinaturen.dk/shelter/1392'}, 'osm'], ['mh', 12.06, 55.09, 'Privat shelterplads ved Præstø', {}, 'ov'],
  ['camp', 4.77, 53.1, 'Texelcamping The Shelter', {}, 'ov'], ['camp', 8.92, 56.92, 'Ejerslev Havn Shelterplads', {caravans: 'yes'}, 'osm'], ['mh', 11.41, 54.63, 'Hyldtofte Østersøbad Autocamper', {website: 'https://bookenshelter.dk/naturlandet/shelter/x'}, 'osmx']])}).toString());
ok(lean.join() === 'camp only,camp only,camp only,camp ,camp ,mh ', "hikers' shelters are no night for a van, campsites and pitches stay: " + lean);
// A price reads the same however a mapper wrote it, and stays as written when it may not be a van's night.
const pay = {'DKK 190': '190 DKK', '15€/24h': '15 EUR', '260 NOK/24 hours': '260 NOK', '27,50 EUR': '27.50 EUR', 'ab 12 EUR + Kurtaxe': '12+ EUR', '200 DKK;210 DKK/xl; 230 DKK/xxl': '200–230 DKK', '160 DKK;25 EUR': '160 DKK', '349–445 SEK (2023)': 0, '30 DKK/person/day': 0, '1.5 EUR/hour': 0, '10 EUR/12 hours': 0, '14 EUR for a tent': 0, '28': 0};
const paid = JSON.parse(execFileSync('python3', ['-c', `import sys, json; sys.path.insert(0, ${JSON.stringify(path.join(ROOT, 'tools'))}); from clean_places import price
print(json.dumps([price(x) for x in json.load(sys.stdin)]))`], {input: JSON.stringify(Object.keys(pay))}).toString());
ok(Object.entries(pay).every(([x, y], i) => paid[i] === (y || x)), 'one way to write a price: ' + paid.join(' | '));
// A campsite listed twice by Overture a few km apart shows once (the better record, with the other's register match);
// chains and generic names ('Camping-Car Park', 'Camping Municipal') and a club's sites on one host stay separate places.
const rep = JSON.parse(execFileSync('python3', ['-c', `import sys, json; sys.path.insert(0, ${JSON.stringify(path.join(ROOT, 'tools'))}); from clean_places import repeats
rows = json.load(sys.stdin); d = repeats(rows); print(json.dumps([sorted(d), rows[0]]))`], {input: JSON.stringify([
  ['camp', -2.4863, 36.8343, 'Camping La Garrofa', {website: 'http://www.lagarrofa.com/'}, 'ov', 91],
  ['camp', -2.5164, 36.8262, 'Camping La Garrofa', {website: 'http://www.lagarrofa.com', _reg: {id: 'AL-1'}, _view: {s: 1}}, 'ov', 35],
  ['mh', 2.1, 45.1, 'Camping-Car Park', {website: 'https://campingcarpark.com/'}, 'ov', 50],
  ['mh', 2.15, 45.1, 'Camping-Car Park', {website: 'https://campingcarpark.com/'}, 'ov', 50],
  ['camp', 3.1, 46.1, 'Camping GCU', {website: 'http://gcu.asso.fr/'}, 'ov', 50],
  ['camp', 3.15, 46.1, 'Camping GCU', {website: 'http://gcu.asso.fr/terrains'}, 'ov', 50],
  ['camp', 9, 50, 'Place under tents', {}, 'osm'], ['camp', 9.01, 50, 'Place under tents', {}, 'osm'],
  // An Overture copy far from the mapped place with its website goes; a restaurant namesake or two far Overture copies prove nothing
  ['camp', 8.1, 59.1, 'Sandnesodden Camping', {website: 'https://sandnesodden.no'}, 'ov', 50],
  ['camp', 8.6, 59.2, 'Sandnesodden Camping', {website: 'https://sandnesodden.no/'}, 'osm'],
  ['camp', 9.1, 41.1, 'Camping le Damier', {website: 'https://ledamier.fr'}, 'ov', 50],
  ['camp', 9.11, 41.1, 'Restaurant Le Damier', {website: 'https://ledamier.fr'}, 'ov', 50],
  ['camp', 9.6, 39.29, 'Tiliguerta Camping Village', {website: 'http://www.tiliguerta.com'}, 'ov', 78],
  ['camp', 9.01, 39.28, 'Tiliguerta Glamping & Camping Village', {website: 'http://www.tiliguerta.com/'}, 'ov', 35],
])}));
ok(JSON.stringify(rep[0]) === '[1,8]', `only the repeated campsite and the far copy are dropped, got ${JSON.stringify(rep[0])}`);
ok(rep[1][4]._reg?.id === 'AL-1' && !rep[1][4]._view, 'the kept campsite takes the register match, not the terrain view');
// One campsite entered as campsite and motorhome place, or twice by a directory, shows once with the facts of both; a motorhome place beside
// a campsite, two of a town's motorhome places, numbered sisters, a namesake with its own website and a tents-only field stay.
const one = JSON.parse(execFileSync('python3', ['-c', `import sys, json; sys.path.insert(0, ${JSON.stringify(path.join(ROOT, 'tools'))}); from clean_places import clean
keep = clean(json.load(sys.stdin))[0]; print(json.dumps([keep, clean(json.loads(json.dumps(keep)))[1]]))`], {input: JSON.stringify([
  ['camp', 17.01, 58.72, 'Viks Bad & Camping', {website: 'https://vik.se/', toilets: 'yes'}, 'osm', 20],
  ['mh', 17.004, 58.7204, 'Viks Havsbad & Camping', {website: 'https://www.vik.se', power_supply: 'yes', shower: 'no', access: 'customers', _ed: '2024-04-01'}, 'osmx', 30],
  ['camp', 13.01, 57.01, 'Sjöbo Camping', {website: 'https://sjobo.se', _view: {s: 1}}, 'ov', 20], ['mh', 13.012, 57.012, 'Sjöbo', {charge: '200 SEK', _view: {s: 9}}, 'osmx', 30],
  ['camp', 14.01, 57.01, 'Bonneval Camping', {}, 'ov', 20], ['mh', 14.012, 57.012, 'Aire de camping-car de Bonneval', {}, 'osmx', 30],
  ['mh', 15.01, 57.01, 'Ställplats Vadstena', {}, 'ov', 20], ['mh', 15.012, 57.012, 'Vadstena ParkStop', {}, 'osmx', 30],
  ['camp', 16.01, 57.01, 'Floreal Camping 1', {}, 'ov', 20], ['mh', 16.012, 57.012, 'Floreal Camping 2', {}, 'osmx', 30],
  ['camp', 17.01, 57.01, 'Peel Camping', {website: 'https://peelfc.com'}, 'ov', 20], ['camp', 17.012, 57.012, 'Peel Campsite', {website: 'https://peelcampsite.com'}, 'ov', 30],
  ['camp', 18.01, 57.01, 'Ekö Camping', {tents: 'only'}, 'osm', 20], ['mh', 18.012, 57.012, 'Ekö', {}, 'osmx', 30]])}).toString());
ok(one[1] === 0 && one[0].map(r => r[3]).join() === 'Viks Bad & Camping,Sjöbo Camping,Bonneval Camping,Aire de camping-car de Bonneval,Ställplats Vadstena,Vadstena ParkStop,Floreal Camping 1,Floreal Camping 2,Peel Camping,Peel Campsite,Ekö Camping,Ekö', 'one campsite shows once, neighbours stay: ' + one[0].map(r => r[3]).join());
ok(JSON.stringify(one[0][0][4]) === JSON.stringify({website: 'https://vik.se/', toilets: 'yes', power_supply: 'yes', _ed: '2024-04-01'}), 'it has the facts of both, not a "no" about one part: ' + JSON.stringify(one[0][0]));
ok(one[0][1].slice(0, 3).join() === 'camp,13.012,57.012' && one[0][1][4].charge && one[0][1][4]._view.s === 9, 'at the mapped position, with the view from there: ' + JSON.stringify(one[0][1]));
// Shared posts (tools/community.py): a review keeps its stars and night, a made-up one loses them, and its own key takes back that one only.
const crypto = require('crypto'), hash = x => 'h' + crypto.createHash('sha256').update(x).digest('hex').slice(0, 16), ymd = d => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
const rev = (n, d) => ({id: 'p' + n, event: 'message', message: JSON.stringify({v: 1, k: d.secret ? 'x' : 'r', d: {spot_key: 'camp:-8.6400:37.1000', lat: 37.1, lon: -8.64, overnight: 'unsure', created_at: new Date().toISOString(), device: 'h' + n, ...d}})});
['tools/community.py', 'js/quests.js'].forEach(cp); fs.writeFileSync(path.join(T, 'data/community.json'), '{}');
let photos = {ok: [], no: []};
const merge = posts => { execFileSync('python3', [path.join(T, 'tools/community.py')], {stdio: 'ignore', env: {...process.env, NTFY: 'data:,', PHOTOS: 'data:,' + encodeURIComponent(JSON.stringify(photos)), POSTS: 'data:,' + encodeURIComponent(posts.map(p => JSON.stringify(p)).join('\n') + '\n')}}); return JSON.parse(fs.readFileSync(path.join(T, 'data/community.json'))).reports; };
const posts = [rev(1, {stars: 5, slept: ymd(-3), rid: hash('one'), note: 'Calm'}), rev(2, {stars: 2, slept: ymd(-9), rid: hash('two')}), rev(3, {stars: 9, slept: ymd(-9), note: 'Nine stars'}), rev(4, {stars: 4, slept: ymd(40), note: 'Next month'}), rev(5, {stars: 4, slept: '<b>', rid: '<b>', note: 'No date'})];
const got = merge(posts);
ok(got.length === 5 && got.map(r => r.stars || 0).join() === '5,2,0,0,0' && got[0].slept === ymd(-3) && !got[4].rid, 'reviews are merged, impossible stars and nights are not: ' + JSON.stringify(got.map(r => [r.stars, r.slept])));
ok(fs.readFileSync(path.join(T, 'data/open/community.geojson'), 'utf8').includes('"stars":5') && !fs.readFileSync(path.join(T, 'data/open/community.geojson'), 'utf8').includes(hash('one')), 'the open data has the stars, not who wrote them');
photos = {ok: [hash('one'), hash('gone')], no: [hash('two')]};
ok(got.every(r => !('pic' in r)) && merge(posts).map(r => r.pic).join() === '1,0,,,', 'a photo shows once looked at, a refused one says so, one that waits shows nothing');
photos = {ok: [], no: []}; ok(merge(posts).every(r => !('pic' in r)), 'a photo that is gone from the server leaves its review');
ok(merge([...posts, rev(6, {secret: 'one'})]).map(r => r.id).sort().join() === 'p2,p3,p4,p5', 'a deleted review leaves the shared file and stays away while its post is still in the queue');
fs.rmSync(T, {recursive: true, force: true});
if (fails.length) { console.error('FAIL\n' + fails.join('\n')); process.exit(1); }
console.log('data: ok');
