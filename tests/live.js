// The real site, as a traveller on a phone meets it: run by .github/workflows/health.yml after every deploy and every few hours.
// Nothing is mocked except that this run never sends metrics or posts, so it does not count as a user or add data.
// Run: node tests/live.js   (BASE=https://stillspot.app/ by default; WANT_V=still-vNN also checks the deployed version)
const { chromium, devices } = require('playwright');

const BASE = process.env.BASE || 'https://stillspot.app/';
const STOCKHOLM = { latitude: 59.33, longitude: 18.06 }; // where the most places are verified first
const problems = [];
const check = (ok, what) => { console.log((ok ? '  ok   ' : '  FAIL ') + what); if (!ok) problems.push(what); };
const get = async (path, type) => { try { const r = await fetch(new URL(path, BASE), { headers: { 'user-agent': 'stillspot-health' } }); const ok = r.ok && (!type || (r.headers.get('content-type') || '').includes(type)); return { ok, status: r.status, text: ok ? await r.text() : '' }; } catch (e) { return { ok: false, status: e.message, text: '' }; } };

(async () => {
  // 1. The pieces the app and search engines need answer.
  const health = await get('api/health');
  check(health.ok, `/api/health answers (${health.status})`);
  const idx = await get('data/index.json', 'json');
  check(idx.ok && idx.text.length > 1000, `spot index loads (${idx.status}, ${Math.round(idx.text.length / 1024)} KB)`);
  const sw = await get('sw.js');
  const v = (sw.text.match(/const V = '([^']+)'/) || [])[1];
  check(sw.ok && v && (!process.env.WANT_V || v === process.env.WANT_V), `deployed app version ${v}${process.env.WANT_V ? ` matches main (${process.env.WANT_V})` : ''}`);
  const maps = await get('sitemap.xml');
  const sub = (maps.text.match(/<loc>([^<]+)<\/loc>/) || [])[1];
  const firstSpot = sub ? ((await get(sub)).text.match(/<loc>([^<]+\/s\/[^<]+)<\/loc>/) || [])[1] : null;
  const spotPage = firstSpot ? await get(firstSpot, 'html') : { ok: false, status: 'no spot URL in sitemap' };
  check(spotPage.ok && /Stillspot/.test(spotPage.text), `a spot page from the sitemap opens (${spotPage.status})`);
  const wx = await get(`api/wx?lat=${STOCKHOLM.latitude}&lon=${STOCKHOLM.longitude}`, 'json');
  check(wx.ok && /"T":\[/.test(wx.text), `weather forecast answers (${wx.status})`);

  // Photos wait for somebody to look at them (tools/look.py): two days is too long for the traveller who sent one.
  const pics = await get('api/photos', 'json'), ph = pics.ok ? JSON.parse(pics.text) : {};
  check(pics.ok && !(ph.since && ph.since < Date.now() - 2 * 864e5), `travellers' photos are looked at within two days (${pics.ok ? `${ph.wait} waiting: python3 tools/look.py look` : pics.status})`);

  // 2. A traveller in Stockholm finds somewhere to sleep tonight.
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 5'], geolocation: STOCKHOLM, permissions: ['geolocation'], locale: 'en-GB' });
  await ctx.route(/\/api\/(m|post)(\?|$)|ntfy\.sh/, r => r.request().method() === 'GET' ? r.continue() : r.fulfill({ status: 204 }));
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => /Content Security Policy/.test(m.text()) && errors.push(m.text())); // includes Cloudflare's analytics beacon: _headers (no-transform) must keep it out of our pages
  page.on('response', r => r.url().startsWith(BASE) && r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
  const t0 = Date.now();
  try {
    await page.goto(BASE);
    await page.waitForSelector('#modal.on', { timeout: 20000 });
    check(true, `first screen shows in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    await page.locator('#oNear').click();
    const rows = page.locator('#sheet [data-k]');
    await rows.first().waitFor({ timeout: 20000 });
    check(await rows.count() > 5, `sleep spots near the traveller are listed (${await rows.count()})`);
    await rows.first().click();
    await page.locator('#sheet').getByText('Navigate').first().waitFor({ timeout: 10000 });
    check(true, 'a spot opens with a Navigate button');
    await page.waitForFunction(() => /Tonight/.test(document.querySelector('#wx')?.innerText || ''), null, { timeout: 15000 }).then(() => check(true, 'the spot shows tonight\'s weather'), () => check(false, 'the spot shows tonight\'s weather'));
    await page.goBack(); await page.waitForTimeout(500);
    check(page.url().startsWith(BASE), 'Back stays in the app');
    check(await page.evaluate(() => navigator.serviceWorker.getRegistration().then(r => !!r)), 'offline support (service worker) is installed');
    // Take the map with you (js/keep.js) reads the tile server's own style and index: a handful of its real files, never a whole trip.
    const kept = await page.evaluate(async () => {
      await need('trip'); const file = async u => { const r = await fetch(u); return r.ok ? (await r.blob()).size : 0; }, style = await (await fetch(STYLE)).json(), out = {};
      for (const [id, x] of Object.entries(style.sources)) { const t = x.url ? await (await fetch(x.url)).json() : x; if (x.type === 'vector') { out.url = t.tiles[0]; out.short = plainUrl(t.tiles[0].replace('{z}/{x}/{y}', '12/1954/1590')); for (const [n, p] of [['town', '14/7816/6361'], ['road', '12/1954/1590'], ['wide', '10/488/397']]) out[n] = await file(t.tiles[0].replace('{z}/{x}/{y}', p)); } else out[id] = t.tiles?.[0]; }
      out.sprite = await file((Array.isArray(style.sprite) ? style.sprite[0].url : style.sprite) + '.json'); out.glyphs = await file(style.glyphs.replace('{fontstack}', encodeURIComponent('Noto Sans Bold')).replace('{range}', '0-255')); return out; });
    check(kept.town && kept.road && kept.wide && kept.sprite && kept.glyphs && /\/planet\/12\/1954\/1590\.pbf$/.test(kept.short), 'a trip\'s map can be taken along: ' + JSON.stringify(kept));
    // Fly over a trip (js/fly.js): the hills come from Amazon's open data, over the real map.
    const flight = await page.evaluate(async () => {
      route = { ...newTrip(), n: 4, start: today(), from: { name: 'Faro', lat: 37.02, lon: -7.93 } }; openRoute(); await planDays(route, 'new'); if (!route.drive) return { road: false }; await need('fly'); await openFly(route);
      const until = async (ready, s) => { for (const end = Date.now() + s * 1000; !ready() && Date.now() < end;) await new Promise(ok => setTimeout(ok, 250)); };
      // Held still at the first place: a machine without a graphics card is slow, and a slow phone's flight lets go of the hills.
      await until(() => fly.last, 20); flyPlay(false); flyStep(1); await until(() => fly.shots[fly.i].seen > 15, 40); return { shots: fly.shots.length, settled: fly.shots[fly.i].seen > 15, hills: !!fly.map.getTerrain(), up: Math.round(Math.max(...fly.shots.filter(x => x.p).map(x => fly.map.queryTerrainElevation([x.p.lon, x.p.lat]) || 0))) }; });
    check(flight.road === false || flight.shots > 3 && flight.up > 5, 'a trip can be flown over, with hills: ' + JSON.stringify(flight));
  } catch (e) { check(false, 'traveller journey: ' + e.message.split('\n')[0]); }
  check(!errors.length, 'no errors on the page' + (errors.length ? ': ' + [...new Set(errors)].slice(0, 5).join(' | ') : ''));
  await browser.close();

  if (problems.length) require('fs').writeFileSync(process.env.PROBLEMS || 'live-problems.txt', problems.map(p => '- ' + p).join('\n') + '\n');
  console.log(problems.length ? `${problems.length} problem(s)` : 'all good');
  process.exit(problems.length ? 1 : 0);
})();
