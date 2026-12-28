// Native speed on a slow phone: a Pixel 5 with a 4x slower CPU on slow 4G (150 ms, 1.6 Mbit/s), the app served
// over HTTP/2 with brotli like Cloudflare serves stillspot.app. Fails if a first visit takes over 1.5 s to show the welcome
// in any language (median of 3 fresh visits, so one slow moment on a shared CI runner can't turn main red; it took 2.4
// and 2.85 s while the app's scripts loaded one after another, 1.8 s in Portuguese while its phrase table was only asked
// for once the page had been read to the end, 1.65 s in every language but English while it brought all the app's phrases), if the map takes
// over 3 s for a returning traveller, if tonight's answer (best place, tier, Navigate) takes over 1 s on a repeat open with no
// signal (median of 3), or if a core tap takes
// over 100 ms to be handled: input delay plus our own work, from Event Timing (as in Interaction to Next Paint). The paint
// itself is left out: headless Chromium draws the WebGL map on the CPU, which says nothing about a phone's GPU.
// Run: node tests/speed.js (starts its own server; needs openssl)
const { chromium, devices } = require('playwright');
const http2 = require('http2'), fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib'), { execFileSync } = require('child_process');
const WELCOME_MS = 1500, REST_MS = 1000, FIRST_MS = 3000, TONIGHT_MS = 1000, TAP_MS = 100, PORT = 8768, BASE = `https://localhost:${PORT}/`, ROOT = path.resolve(__dirname, '..');
let failed = 0;
const check = (ok, what) => { console.log((ok ? '  ok   ' : '  FAIL ') + what); if (!ok) failed++; };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'speed-'));
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', dir + '/k.pem', '-out', dir + '/c.pem', '-days', '1', '-subj', '/CN=localhost'], { stdio: 'ignore' });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2' }, packed = {};
const server = http2.createSecureServer({ key: fs.readFileSync(dir + '/k.pem'), cert: fs.readFileSync(dir + '/c.pem') }, (q, s) => {
  let p = decodeURIComponent(new URL(q.url, BASE).pathname); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); }
  const type = TYPES[path.extname(f)] || 'application/octet-stream', h = { 'content-type': type, 'cache-control': 'no-cache' };
  let body = fs.readFileSync(f);
  if (/text|json|javascript/.test(type)) { body = packed[f] ||= zlib.brotliCompressSync(body, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }); h['content-encoding'] = 'br'; }
  s.writeHead(200, h); s.end(body);
}).listen(PORT);

async function slowPhone(browser, locale) {
  const ctx = await browser.newContext({ ...devices['Pixel 5'], locale, ignoreHTTPSErrors: true, geolocation: { latitude: 37.09, longitude: -8.25 }, permissions: ['geolocation'] });
  await ctx.route(u => !u.href.startsWith(BASE), r => r.abort());
  await ctx.route(/\/api\//, r => r.fulfill({ status: 503, body: '' }));
  const page = await ctx.newPage(); page.errors = [];
  page.on('pageerror', e => page.errors.push(e.message));
  // when the welcome card or the sleep spot layer first shows, in page time
  await page.addInitScript(() => {
    window.__seen = {}; window.__taps = [];
    new MutationObserver(() => { if (!__seen.welcome && document.querySelector('#modal.on')) { __seen.welcome = performance.now(); requestAnimationFrame(() => { __seen.text = [...document.querySelectorAll('.app *,#modalCard *')].flatMap(e => [...[...e.childNodes].filter(n => n.nodeType === 3).map(n => n.nodeValue), e.placeholder, e.ariaLabel]).filter(Boolean); }); } }).observe(document, { subtree: true, attributes: true, attributeFilter: ['class'] });
    // tonight's answer counts once Navigate is drawn fully on screen, after the sheet has slid up
    const up = () => document.querySelector('#pick a.btn')?.getBoundingClientRect().bottom <= innerHeight ? setTimeout(() => { __seen.pick = performance.now(); }) : requestAnimationFrame(up);
    new MutationObserver((_, o) => { if (document.querySelector('#pick a.btn')) { o.disconnect(); requestAnimationFrame(up); } }).observe(document, { subtree: true, childList: true });
    new PerformanceObserver(l => l.getEntries().forEach(e => e.interactionId && __taps.push(e.processingEnd - e.startTime))).observe({ type: 'event', durationThreshold: 16, buffered: true });
  });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8 * .9, uploadThroughput: 750e3 / 8 * .9 });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  return { ctx, page };
}
// the slowest input event of the tap, from the finger to the end of our handlers, ms
async function tap(page, sel, then) {
  await page.waitForTimeout(400); await page.evaluate(() => { __taps = []; });
  await page.locator(sel).first().click(); if (then) await page.locator(then).first().waitFor({ timeout: 10000 });
  await page.waitForTimeout(600);
  return page.evaluate(() => Math.max(0, ...__taps));
}

// three fresh first visits; the median must show the welcome within budget. The last visit stays open when kept.
async function welcome(browser, lang, keep) {
  const runs = [], rest = [], mid = a => [...a].sort((x, y) => x - y)[1]; let open;
  for (let i = 0; i < 3; i++) {
    const { ctx, page } = await slowPhone(browser, lang);
    await page.goto(BASE); await page.waitForSelector('#modal.on', { timeout: 20000 });
    runs.push(Math.round(await page.evaluate(() => __seen.welcome)));
    if (!lang.startsWith('en')) { // js/welcome must hold every phrase on this screen: the rest of the phrases (js/lang) come after it and may change nothing
      await page.waitForFunction(() => StillTr('Slept well') !== 'Slept well', null, { timeout: 20000 });
      const [late, gap] = await page.evaluate(() => [__seen.text.filter(t => StillTr(t) !== t), Math.round(performance.getEntriesByType('resource').find(r => /js\/lang/.test(r.name)).responseEnd - __seen.welcome)]);
      rest.push(gap); if (!i || late.length) check(!late.length, `${lang}: the first frame is all in its language, menus and labels too` + (late.length ? ': add to js/welcome ' + JSON.stringify(late) : ''));
    }
    check(!page.errors.length, `${lang}: no script errors on a first visit` + (page.errors.length ? ': ' + page.errors.join(' | ') : ''));
    if (keep && i === 2) open = { ctx, page }; else await ctx.close();
  }
  if (rest.length) check(mid(rest) <= REST_MS, `${lang}: every other phrase is on the phone ${mid(rest)} ms after the welcome, before a first tap (median of ${rest.join(', ')}; budget ${REST_MS} ms)`);
  const ms = mid(runs);
  check(ms <= WELCOME_MS, `${lang}: first visit shows the welcome in ${ms} ms on slow 4G (median of ${runs.join(', ')}; budget ${WELCOME_MS} ms)`);
  return open;
}

(async () => {
const browser = await chromium.launch({ args: ['--ignore-certificate-errors'] }); // a service worker needs a trusted address
// one visit that is not measured: the first in a cold browser took up to 250 ms longer, whatever the language
{ const { ctx, page } = await slowPhone(browser, 'de'); await page.goto(BASE); await page.waitForSelector('#modal.on', { timeout: 20000 }); await ctx.close(); }
for (const f of fs.readdirSync(path.join(ROOT, 'js/lang')).sort()) await welcome(browser, f.replace('.js', ''));
{
  const { ctx, page } = await welcome(browser, 'en-GB', true);
  // a traveller who already uses the app: taps that must answer within one frame or two
  await page.locator('#oNear').click(); await page.locator('#sheet [data-k]').first().waitFor({ timeout: 20000 });
  await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForTimeout(1500); // the app is on the phone now
  await page.goBack(); await page.waitForFunction(() => !document.querySelector('#sheet.on'), null, { timeout: 10000 }); // Back closes the list
  const taps = {
    'Tonight opens the sleep list': () => tap(page, '#tonightBtn', '#sheet [data-k]'),
    'a sleep spot opens its page': () => tap(page, '#sheet [data-k]', '#pVerify'),
    'X closes the spot page': () => tap(page, '#sheet [data-close]'),
    'Me tab': () => tap(page, 'nav [data-v=me]'),
    'Map tab': () => tap(page, 'nav [data-v=map]'),
    'the map menu opens': () => tap(page, '#moreBtn', '#addBtn'),
    'Journal tab': () => tap(page, 'nav [data-v=journal]', '#jNew'),
    'Check in opens': () => tap(page, '#jNew', '#fsave'),
  };
  for (const [what, fn] of Object.entries(taps)) { const d = Math.round(await fn()); check(d <= TAP_MS, `tap handled in ${d} ms: ${what} (budget ${TAP_MS} ms)`); }

  // the same traveller coming back with no signal at all (places from the first visit must be on the phone): tonight's best place, its tier and Navigate are on screen within 1 s of opening the app
  await ctx.setOffline(true); const ton = [];
  for (let i = 0; i < 3; i++) { await page.reload(); await page.waitForFunction(() => __seen.pick, null, { timeout: 20000 }); ton.push(Math.round(await page.evaluate(() => __seen.pick))); }
  const tonMs = [...ton].sort((x, y) => x - y)[1];
  check(tonMs <= TONIGHT_MS, `returning traveller with no signal sees tonight's best place and Navigate ${tonMs} ms after opening the app (median of ${ton.join(', ')}; budget ${TONIGHT_MS} ms)`);
  await ctx.setOffline(false);
  // and with signal: app, data and map code come from the phone, so the map is up within 3 s
  const t0 = Date.now(); await page.reload();
  await page.waitForFunction(() => window.maplibregl && document.querySelector('#map canvas'), null, { timeout: 20000 });
  const mapMs = Date.now() - t0;
  check(mapMs <= FIRST_MS, `returning traveller sees the map in ${mapMs} ms on slow 4G (budget ${FIRST_MS} ms)`);
  check(!page.errors.length, 'no script errors on a slow phone' + (page.errors.length ? ': ' + page.errors.join(' | ') : ''));
  await ctx.close();
}
await browser.close(); server.close(); fs.rmSync(dir, { recursive: true, force: true });
console.log(failed ? `${failed} speed check(s) failed` : 'All speed checks pass');
process.exit(failed ? 1 : 0);
})();
