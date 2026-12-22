// Usage tallies and feedback end to end against the real Worker and a local D1 (worker/metrics.js).
// Run after `wrangler dev --port 8787` (see .github/workflows/test.yml): node tests/metrics.js
const { chromium, devices } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8787/';
let failed = 0;
const check = (ok, what) => { console.log((ok ? '  ok   ' : '  FAIL ') + what); if (!ok) failed++; };
const stats = () => fetch(BASE + 'api/metrics?t=' + Date.now()).then(r => r.json());

(async () => {
  const browser = await chromium.launch(), day = new Date().toISOString().slice(0, 10);
  const before = (await stats()).days?.[day] || {};
  const ctx = await browser.newContext({ ...devices['Pixel 5'] });
  await ctx.route(u => !u.href.startsWith(BASE), r => r.abort());
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
  const posts = []; page.on('request', r => { if (r.method() === 'POST') posts.push(r.url()); });
  await page.goto(BASE); await page.waitForSelector('#modal.on');
  await page.locator('#oGo').click();
  await page.locator('#nav [data-v=me]').click(); await page.locator('#meFb summary').click(); await page.locator('#fbOpen').click();
  await page.locator('#fbR [data-v="4"]').click(); await page.fill('#fbT', 'Lovely, write to me at test@example.com'); await page.locator('#fbSend').click();
  await page.waitForTimeout(500);
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(800);
  check(posts.length >= 2 && posts.every(u => u.startsWith(BASE + 'api/m')), 'feedback and the visit tally go to our own /api/m, not ntfy');
  const after = await stats(), d = after.days?.[day] || {};
  check((d.visits || 0) === (before.visits || 0) + 1 && (d.evv?.fbOpen || 0) > (before.evv?.fbOpen || 0), 'the visit and its taps show up in /api/metrics');
  check(after.feedback.some(f => f.r === 4 && /\[email\]/.test(f.t) && !/example\.com/.test(f.t)), 'feedback is stored with the e-mail address removed');
  const bad = await page.evaluate(b => fetch('/api/m', { method: 'POST', body: JSON.stringify({ v: 1, k: 'u', d: '1999-01-01' }) }).then(r => r.status), BASE);
  check(bad === 400, 'a tally for a far-off day is refused');
  // A good night: pick from the sleep list, check in there, say "Slept well" the next morning. The clock is moved by ageing the check-in.
  await page.locator('#nav [data-v=map]').click();
  await page.evaluate(() => { flyTo(-7.93, 37.02, 11); return openTonight({ lat: 37.02, lon: -7.93 }); });
  await page.locator('#pick .btn.alt').click(); await page.locator('#pCheck').click(); await page.locator('#fsave:enabled').click(); await page.locator('#vSave').waitFor();
  const pick = await page.evaluate(() => { const c = S.checkins.at(-1); c.t -= 10 * 36e5; save(); morningAsk(c.key); return c.pick; });
  await page.locator('[data-night=well]').click(); await page.waitForTimeout(500);
  await page.evaluate(() => { countNight(S.checkins.at(-1).key, 'moved'); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(800);
  const nights = await stats(), ev = nights.days[day].ev || {}, was = before.ev || {};
  check(pick === 1 && ev['night-well-pick'] === (was['night-well-pick'] || 0) + 1 && !ev['night-moved-pick'], 'a pick, a check-in and Slept well count as one good night, once');
  const dash = await browser.newContext(); const board = await dash.newPage();
  await dash.route(u => !u.href.startsWith(BASE), r => r.request().url().startsWith('https://stillspot.app/api/metrics') ? r.fulfill({ json: nights, headers: { 'access-control-allow-origin': '*' } }) : r.abort());
  await board.goto(BASE + 'metrics.html'); const tiles = await board.locator('#tiles .tile').first().waitFor({ timeout: 10000 }).then(() => board.locator('#tiles .tile').allInnerTexts(), () => []);
  check(new RegExp(`^${ev['night-well-pick']}\\s+good nights`).test(tiles[0]) && /^100%\s+of nights at our picks went well \(\d+ answers/.test(tiles[1]), 'the public dashboard opens with good nights and their success rate: ' + tiles.slice(0, 2).join(' | '));
  const burst = await page.evaluate(() => Promise.all(Array.from({ length: 25 }, () => fetch('/api/m', { method: 'POST', body: '{}' }).then(r => r.status))));
  check(burst.includes(429), 'a flood of posts from one address is slowed down');
  check(errors.length === 0, 'no script errors ' + errors.join(' | '));
  await browser.close();
  console.log(failed ? `${failed} check(s) failed` : 'All checks passed');
  process.exit(failed ? 1 : 0);
})();
