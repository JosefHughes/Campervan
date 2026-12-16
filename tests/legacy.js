// Checks the one-time move from the app's old name (roamquest) to stillspot: nobody loses their journey,
// device secret or photos. Run: python3 -m http.server 8765 & node tests/legacy.js
const { chromium, devices } = require('playwright');
const zlib = require('zlib');

const BASE = process.env.BASE || 'http://localhost:8765/';
let failed = 0;
const check = (ok, what) => { console.log((ok ? '  ok   ' : '  FAIL ') + what); if (!ok) failed++; };
const state = name => JSON.stringify({v: 2, profile: {name, van: 'Van', created: '2026-12-01'}, checkins: [{id: 'o1', t: 1, key: null, lat: 59.33, lon: 18.06, name: 'Old spot', cc: 'Sweden', date: '2026-11-01', nights: 1, km: '', spend: '', stay: 'free'}]});

async function phone(browser) {
  const ctx = await browser.newContext({ ...devices['Pixel 5'], serviceWorkers: 'block' });
  await ctx.route(u => !u.href.startsWith(BASE), r => r.abort());
  const page = await ctx.newPage(); page.errors = []; page.on('pageerror', e => page.errors.push(e.message));
  return { ctx, page };
}
const photo = (page, db) => page.evaluate(db => new Promise(res => { const r = indexedDB.open(db, 1); r.onupgradeneeded = () => r.result.createObjectStore('photos'); r.onsuccess = () => { const q = r.result.transaction('photos').objectStore('photos').get('ph_1'); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }; r.onerror = () => res(null); }), db);

(async () => {
  const browser = await chromium.launch();

  console.log('A phone that used the app under its old name');
  const A = await phone(browser);
  await A.page.goto(BASE + 'legal.html'); // same site, no app scripts: set up the old storage first
  await A.page.evaluate(s => new Promise(res => {
    localStorage.setItem('roamquest.v2', s); localStorage.setItem('roamquest.device', 'abc123');
    const r = indexedDB.open('roamquest', 1); r.onupgradeneeded = () => r.result.createObjectStore('photos');
    r.onsuccess = () => { const t = r.result.transaction('photos', 'readwrite'); t.objectStore('photos').put('data:image/jpeg;base64,AAAA', 'ph_1'); t.oncomplete = () => { r.result.close(); res(); }; };
  }), state('Ada'));
  await A.page.goto(BASE);
  await A.page.waitForFunction(() => localStorage.getItem('stillspot.renamed'), null, { timeout: 10000 });
  const s = await A.page.evaluate(() => JSON.parse(localStorage.getItem('stillspot.v2')));
  check(s?.profile?.name === 'Ada' && s.checkins?.[0]?.name === 'Old spot', 'journey moves to the new name');
  check(await A.page.evaluate(() => localStorage.getItem('stillspot.device')) === 'abc123', 'device secret moves, so shared posts can still be deleted');
  check(await photo(A.page, 'stillspot') === 'data:image/jpeg;base64,AAAA', 'photos move to the new database');
  check(await A.page.evaluate(() => localStorage.getItem('roamquest.v2')) !== null, 'old copy stays as a fallback until the cleanup date');
  await A.page.reload(); await A.page.waitForTimeout(500);
  check(JSON.parse(await A.page.evaluate(() => localStorage.getItem('stillspot.v2'))).checkins.length === 1, 'a second start does not copy again');
  check(!A.page.errors.length, 'no script errors ' + A.page.errors.join(' | '));
  await A.ctx.close();

  console.log('A brand new phone');
  const B = await phone(browser);
  await B.page.goto(BASE); await B.page.waitForTimeout(800);
  check(!(await B.page.evaluate(() => indexedDB.databases().then(d => d.map(x => x.name)))).includes('roamquest'), 'no old database is created');
  check(!B.page.errors.length, 'no script errors');
  await B.ctx.close();

  console.log('A carry-over sent by an old github.io app that still uses the old name');
  const C = await phone(browser);
  const packed = zlib.gzipSync(JSON.stringify({ ls: { 'roamquest.v2': state('Cy'), 'roamquest.device': 'xyz789' }, photos: {} })).toString('base64url');
  await C.page.goto(BASE + '#carry=' + packed);
  await C.page.waitForFunction(() => localStorage.getItem('stillspot.device'), null, { timeout: 10000 });
  check(await C.page.evaluate(() => JSON.parse(localStorage.getItem('stillspot.v2') || '{}').profile?.name) === 'Cy', 'old-name journey lands under the new name');
  check(await C.page.evaluate(() => localStorage.getItem('stillspot.device')) === 'xyz789', 'old-name device secret lands under the new name');
  await C.ctx.close();

  await browser.close();
  console.log(failed ? `\n${failed} check(s) failed` : '\nThe rename keeps everyone\'s data');
  process.exit(failed ? 1 : 0);
})();
