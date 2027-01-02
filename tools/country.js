// The app's own countryAt(lat, lon) outside the browser: the lines of js/app.js themselves, so a page, a test and the phone never differ.
// As a command it prints [type or sight, lat, lon, country] for every known sleep place, every shown place and every sight (tools/borders.py reads it).
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8'), from = app.indexOf('// ----- which country'), to = app.indexOf('// ================= game rules');
const {countryAt, setCountries} = new Function(app.slice(from, to) + ';return {countryAt, setCountries}')();
const load = (fix = true) => { const t = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/countries.json'))); if (!fix) delete t.fix; setCountries(t); };
load(); module.exports = {countryAt};
if (require.main === module) {
  load(!process.argv.includes('--bare'));
  global.window = {}; global.fetch = () => Promise.reject(); require('../js/content.js'); require('../js/quests.js'); const C = window.StillContent, seen = new Map();
  for (const L of Object.values(C.LM)) seen.set(L.id, [L.id, L.lat, L.lon]);
  for (const d of ['data/t', 'base/t']) for (const f of fs.readdirSync(path.join(ROOT, d))) for (const [t, lon, lat] of JSON.parse(fs.readFileSync(path.join(ROOT, d, f)))) if (d === 'data/t' || C.TYPES[t].group === 'sleep') seen.set([t, lat, lon].join(), [t, lat, lon]);
  process.stdout.write(JSON.stringify([...seen.values()].map(x => [...x, countryAt(x[1], x[2])])));
}
