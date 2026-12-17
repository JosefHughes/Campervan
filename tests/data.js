// Data pipeline check (no browser): the OSM merge keeps edit dates (_ed) and lends a caravan site's date to the
// undated sleep spot it duplicates, but not a car park's; spot pages then say when the map details were last edited.
// Runs the real tools on a one-tile copy in a temp folder. Usage: node tests/data.js
const fs = require('fs'), path = require('path'), os = require('os'), {execFileSync} = require('child_process');
const ROOT = path.join(__dirname, '..'), T = fs.mkdtempSync(path.join(os.tmpdir(), 'stillspot-data-'));
const cp = f => { fs.mkdirSync(path.dirname(path.join(T, f)), {recursive: true}); fs.copyFileSync(path.join(ROOT, f), path.join(T, f)); };
['tools/merge_osm.py', 'tools/clean_places.py', 'tools/spot_pages.js', 'tools/towns.json', 'vendor/topojson-client.min.js', 'js/content.js', 'js/rules.js', 'data/countries.json'].forEach(cp);
const tile = [
  ['camp', 18.1, 59.3, 'Overture camp', {}, 'ov', 50],          // gets the caravan site's date
  ['mh', 18.2, 59.3, 'Quiet aire', {}, 'ov', 40],               // only a car park nearby: stays undated
  ['camp', 18.3, 59.3, 'Mapped camp', {_ed: '2025-06-01'}, 'osm', 60],
];
fs.mkdirSync(path.join(T, 'data/t'), {recursive: true});
fs.writeFileSync(path.join(T, 'data/t/59_18.json'), JSON.stringify(tile));
fs.writeFileSync(path.join(T, 'data/index.json'), JSON.stringify({tiles: {'59_18': {camp: 2, mh: 1}}}));
fs.writeFileSync(path.join(T, 'found.json'), JSON.stringify([
  [18.1003, 59.3002, {tourism: 'caravan_site', name: 'Same camp', _ed: '2026-08-14'}],
  [18.2003, 59.3002, {amenity: 'parking', motorhome: 'yes', _ed: '2026-09-01'}],
  [18.5, 59.35, {amenity: 'sanitary_dump_station', _ed: '2024-03-02'}],
]));
execFileSync('python3', [path.join(T, 'tools/merge_osm.py'), path.join(T, 'found.json')], {stdio: 'inherit'});
const out = JSON.parse(fs.readFileSync(path.join(T, 'data/t/59_18.json')));
const fails = [], ok = (c, m) => c || fails.push(m);
ok(out[0][4]._ed === '2026-08-14', 'duplicate caravan site dates the Overture camp');
ok(!out[1][4]._ed, 'a car park does not date the aire next to it');
ok(out[2][4]._ed === '2025-06-01', 'an OSM spot keeps its own date');
ok(out.some(r => r[0] === 'dump' && r[5] === 'osmx' && r[4]._ed === '2024-03-02'), 'new dump station keeps its edit date');
ok(out.filter(r => r[0] === 'camp' || r[0] === 'mh').length === 3, 'duplicates are not added twice');
execFileSync('node', [path.join(T, 'tools/spot_pages.js'), path.join(T, '_site'), 'https://stillspot.app/'], {stdio: 'ignore'});
const pages = fs.readdirSync(path.join(T, '_site/s'), {recursive: true}).filter(f => /\.html$/.test(f)).map(f => fs.readFileSync(path.join(T, '_site/s', f), 'utf8'));
const page = n => pages.find(p => p.includes(`<h1>${n}`)) || '';
ok(/Kartuppgifterna ändrades senast i OpenStreetMap|Map details last edited in OpenStreetMap/.test(page('Overture camp')), 'spot page shows the OSM edit date');
ok(/Inte kontrollerad av en resenär än|Not checked by a traveller yet/.test(page('Quiet aire')) && !/OpenStreetMap (\d|för|[a-z]+ ago)/.test(page('Quiet aire').replace(/Place data ©[^<]*/, '')), 'undated spot page says not checked');
// Every app language carries every phrase, with the same # @ % {t} placeholders, so no stray English slips in.
// Every country too: a name left out (even one spelled the same, like Portugal) stops "% and around" sentences from translating.
const langs = {}, lands = {};
for (const f of fs.readdirSync(path.join(ROOT, 'js/lang'))) { global.StillI18n = o => { langs[f] = o.dict; lands[f] = Object.keys(o.countries); }; require(path.join(ROOT, 'js/lang', f)); }
const allLands = new Set(Object.values(lands).flat());
for (const [f, c] of Object.entries(lands)) ok(c.length === allLands.size, `${f} lacks countries ${[...allLands].filter(k => !c.includes(k))}`);
const allKeys = new Set(Object.values(langs).flatMap(Object.keys)), marks = s => ['#', '@', '%', '{t}'].map(c => s.split(c).length - 1).join();
for (const [f, d] of Object.entries(langs)) {
  const miss = [...allKeys].filter(k => !(k in d));
  ok(!miss.length, `${f} lacks ${miss.length} phrases, e.g. ${JSON.stringify(miss.slice(0, 3))}`);
  const bad = Object.keys(d).filter(k => marks(k) !== marks(d[k]));
  ok(!bad.length, `${f} placeholders differ in ${JSON.stringify(bad.slice(0, 3))}`);
}
fs.rmSync(T, {recursive: true, force: true});
if (fails.length) { console.error('FAIL\n' + fails.join('\n')); process.exit(1); }
console.log('data: ok');
