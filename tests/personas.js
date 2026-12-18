// Real travellers take Stillspot through a whole trip on their own phones.
// Run: python3 -m http.server 8765 & node tests/personas.js   (SHOTS=dir saves a screenshot per step)
// Outside services are answered with realistic fakes, so a run is repeatable and needs no network.
// A FAIL is a traveller who cannot finish their task; a NOTE is friction worth fixing.
const { chromium, devices } = require('playwright');
const fs = require('fs');

const BASE = process.env.BASE || 'http://localhost:8765/', SHOTS = process.env.SHOTS;
let failed = 0; const notes = [];
const check = (ok, what) => { console.log((ok ? '  ok   ' : '  FAIL ') + what); if (!ok) failed++; return ok; };
const note = (who, what) => { console.log('  NOTE ' + what); notes.push(`${who}: ${what}`); };

// ---- fakes for outside services ----
const days = n => Array.from({ length: n }, (_, i) => new Date(Date.now() + i * 864e5).toISOString().slice(0, 10));
function meteo(u) {
  const q = new URL(u).searchParams, lats = (q.get('latitude') || '0').split(','), n = +(q.get('forecast_days') || 3);
  const one = (lat, i) => q.get('hourly')
    ? { hourly: { time: Array.from({ length: 48 }, (_, h) => new Date(Date.now() + h * 36e5).toISOString().slice(0, 13) + ':00'), cloud_cover: Array(48).fill(20), is_day: Array.from({ length: 48 }, (_, h) => +(h % 24 > 7 && h % 24 < 16)) } }
    : { daily: { time: days(n), temperature_2m_min: Array(n).fill(-2), temperature_2m_max: Array(n).fill(6), precipitation_sum: Array(n).fill(0.4), wind_speed_10m_max: Array(n).fill(6), wind_gusts_10m_max: Array(n).fill(11), sunrise: days(n).map(d => d + 'T08:30'), sunset: days(n).map(d => d + 'T15:10'), sunshine_duration: Array.from({ length: n }, (_, d) => 3600 * ((i * 7 + d * 3) % 9)) } };
  return lats.length > 1 ? lats.map(one) : one(lats[0], 0);
}
// MET Norway as our Worker trims it (/api/wx): hourly for 60 h, then every 6 h to 9 days.
function met() {
  const t0 = Math.floor(Date.now() / 36e5) * 36e5, o = { t0, t: [], T: [], c: [], w: [], g: [], p: [] };
  for (let h = 0; h <= 216; h += h < 60 ? 1 : 6) { o.t.push(h); o.T.push(h % 24 < 12 ? -2 : 6); o.c.push(20); o.w.push(6); o.g.push(11); o.p.push(0.1); }
  return o;
}
function osrm(u) {
  const pts = new URL(u).pathname.split('/').pop().split(';').map(s => s.split(',').map(Number)), coords = [];
  for (let k = 1; k < pts.length; k++) for (let i = 0; i <= 60; i++) coords.push([pts[k - 1][0] + (pts[k][0] - pts[k - 1][0]) * i / 60, pts[k - 1][1] + (pts[k][1] - pts[k - 1][1]) * i / 60 + Math.sin(i / 9) * .05]);
  const km = coords.reduce((a, c, i) => i ? a + Math.hypot((c[0] - coords[i - 1][0]) * 55, (c[1] - coords[i - 1][1]) * 111) : 0, 0) * 1.15;
  return { routes: [{ geometry: { type: 'LineString', coordinates: coords }, distance: km * 1000, duration: km / 75 * 3600 }] };
}
const PLACES = { montpellier: [43.61, 3.88, 'Montpellier', 'Occitania', 'France'], lofoten: [68.2, 13.6, 'Lofoten', 'Nordland', 'Norway'], 'gotland': [57.5, 18.5, 'Gotland', 'Gotland', 'Sweden'] };
const photon = u => { const q = new URL(u).searchParams.get('q').toLowerCase(), hit = Object.entries(PLACES).filter(([k]) => k.startsWith(q.slice(0, 5))); return { features: hit.map(([, [lat, lon, name, state, country]]) => ({ geometry: { coordinates: [lon, lat] }, properties: { name, state, country, type: 'city' } })) }; };

async function phone(browser, device, { at, locale = 'en-GB', url = '' }) {
  const ctx = await browser.newContext({ ...device, locale, geolocation: { latitude: at[0], longitude: at[1] }, permissions: ['geolocation'] });
  const posts = [];
  await ctx.route(/\/api\/wx\?/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(met()) }));
  await ctx.route(u => !u.href.startsWith(BASE), r => {
    const u = r.request().url(), json = b => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(b) });
    if (u.includes('ntfy.sh')) { if (r.request().method() === 'POST') posts.push(JSON.parse(r.request().postData() || '{}')); return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: '' }); }
    if (u.includes('open-meteo')) return json(meteo(u));
    if (u.includes('project-osrm')) return json(osrm(u));
    if (u.includes('photon')) return json(photon(u));
    if (u.includes('swpc.noaa')) return json([{ time_tag: new Date().toISOString().slice(0, 16).replace('T', ' '), kp: 4 }]);
    return r.abort();
  });
  // Our own server (worker/index.js) passes routing and search through and takes shared posts.
  await ctx.route(BASE + 'api/**', r => {
    const u = r.request().url(), json = b => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
    if (/\/api\/(post|m)$/.test(u) && r.request().method() === 'POST') { posts.push(JSON.parse(r.request().postData() || '{}')); return json({ id: 'w' + posts.length }); }
    if (u.includes('/api/route/')) return json(osrm(u));
    if (u.includes('/api/geo')) return json(photon(u));
    if (u.includes('/api/rev')) return json({ features: [{ properties: { osm_key: 'place', name: 'Svolvær' } }] });
    if (u.includes('/api/posts')) return r.fulfill({ status: 200, body: '' });
    if (u.includes('/api/wx')) return r.fallback();
    return r.fulfill({ status: 404, body: '{}' });
  });
  const page = await ctx.newPage(); page.errors = []; page.posts = posts; page.taps = 0;
  page.on('pageerror', e => page.errors.push(e.message));
  page.on('console', m => /Content Security Policy/.test(m.text()) && page.errors.push(m.text()));
  await page.goto(BASE + url); await page.waitForSelector('#modal.on', { timeout: 10000 });
  return { ctx, page };
}
let shot = 0;
const snap = async (page, who, step) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: `${SHOTS}/${String(++shot).padStart(2, '0')}-${who}-${step}.png` }); } };
const tap = async (page, sel, opts) => { page.taps++; await page.locator(sel).first().click({ timeout: 8000, ...opts }); await page.waitForTimeout(350); };
const sheetText = page => page.locator('#sheet').innerText();
// text a reader actually has to read, smaller than px
const tinyText = (page, px) => page.evaluate(px => [...document.querySelectorAll('#sheet *, #modalCard *, nav *, .bottom *')].filter(e => e.offsetParent && [...e.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim().length > 2))
  .filter(e => parseFloat(getComputedStyle(e).fontSize) < px).map(e => `"${e.textContent.trim().slice(0, 30)}" ${getComputedStyle(e).fontSize}`).slice(0, 6), px);
// English left on screen for someone who chose another language
const english = page => page.evaluate(() => { const W = /\b(the|and|you|your|near|spots?|here|tonight|with|this|nothing|tap|check|share|free|wind|station|dry|to)\b/i, out = new Set();
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const t = n.nodeValue.trim(), el = n.parentElement; if (t.length > 3 && W.test(t) && el.offsetParent && !el.closest('.maplibregl-ctrl-attrib,[lang=en],.list b') && !/^[A-ZÅÄÖ][\wåäö' -]+$/.test(t) || (t.length > 25 && W.test(t) && el.offsetParent && !el.closest('.maplibregl-ctrl-attrib,.list b'))) out.add(t.slice(0, 50)); } return [...out].slice(0, 8); });
const done = async (who, page, ctx) => { check(page.errors.length === 0, 'no script errors ' + page.errors.join(' | ')); console.log(`  ${page.taps} taps in total`); await ctx.close(); };

(async () => {
const browser = await chromium.launch();

// 1. Birgitta (71) and Lars (74): Swedish, first motorhome summer, poor eyesight, near Jönköping. Want a safe, legal, free night by a lake.
{ const who = 'Birgitta and Lars, 70s, Swedish';
  console.log(who);
  const { ctx, page } = await phone(browser, devices['Galaxy S9+'], { at: [57.78, 14.16], locale: 'sv-SE' });
  check(await page.evaluate(() => document.documentElement.lang) === 'sv', 'interface is in Swedish');
  await page.locator('#oEasy').check(); page.taps++;
  await tap(page, '#oNear'); await page.locator('#sheet [data-k]').first().waitFor({ timeout: 10000 });
  await snap(page, 'birgitta', 'sleep-list');
  const small = await tinyText(page, 16); if (small.length) note(who, 'text under 16 px in simple mode: ' + small.join(', '));
  const en = await english(page); if (en.length) note(who, 'English left in the Swedish sleep list: ' + en.join(' | '));
  check(/Sverige|Sweden/.test(await sheetText(page)), 'Swedish overnight rule is shown above the list');
  await tap(page, '#tfil [data-f="free"]').catch(() => note(who, 'no one-tap Free filter in the sleep list'));
  // The only free place near Jönköping is a hike-in island tent pitch, so it must not be offered to a motorhome:
  // the empty list has to offer one tap back to every spot.
  const rows = page.locator('#sheet [data-k]');
  if (!(await rows.count())) { check(await page.locator('#relax button').count() > 0, 'no free van spot nearby: list offers to turn the filter off'); await tap(page, '#relax button'); await page.locator('#sheet [data-k]').first().waitFor({ timeout: 10000 }); }
  check(await rows.count() > 0, 'spots near Jönköping are listed');
  await rows.first().click(); page.taps++; await page.waitForTimeout(600);
  await snap(page, 'birgitta', 'spot');
  const spot = await sheetText(page);
  check(/112/.test(spot), 'emergency number 112 is on the spot page');
  check(await page.locator('#sheet a[href*="maps/dir"]').count() > 0, 'one tap hands the route to Google Maps');
  if (!/Övernattning|övernatt|Overnight/i.test(spot)) note(who, 'spot page does not say clearly whether sleeping here is allowed');
  const en2 = await english(page); if (en2.length) note(who, 'English left on the Swedish spot page: ' + en2.join(' | '));
  await tap(page, '[data-quick="yes"]');
  check(page.posts.some(p => p.k === 'r' && p.d?.overnight === 'yes'), 'their "still good" check is shared with other travellers');
  await tap(page, 'nav button[data-v="me"]'); await tap(page, '#fbOpen');
  await tap(page, '#fbR [data-v="3"]'); await page.fill('#fbT', 'Bra men större knappar tack'); await tap(page, '#fbSend');
  check(page.posts.some(p => p.k === 'f' && p.r === 3), 'feedback reaches the team');
  await done(who, page, ctx);
}

// 2. Maya (29): remote worker in a van at Lofoten in December, needs sun, signal and a long drive south to Montpellier.
{ const who = 'Maya, 29, digital nomad';
  console.log(who);
  const { ctx, page } = await phone(browser, devices['iPhone 13'], { at: [68.2, 13.6] });
  await tap(page, '#oGo');
  await page.evaluate(() => document.querySelector('.maplibregl-compact-show')?.classList.remove('maplibregl-compact-show'));
  await tap(page, '#moreBtn'); await tap(page, '#sunBtn'); await page.waitForTimeout(800);
  await snap(page, 'maya', 'sun');
  check(/sun|sol/i.test(await sheetText(page)), 'chase the sun shows sunny places');
  await tap(page, '[data-close]').catch(() => {});
  await tap(page, '#tonightBtn'); await page.locator('#tfil').waitFor({ timeout: 10000 });
  check(await page.locator('#tfil [data-f="sig"]').count() === 1, 'sleep list has a Good signal filter for remote work');
  await tap(page, '[data-close]');
  await tap(page, '#routeBtn');
  await tap(page, '[data-set="from"][data-how="me"]');
  page.taps++; await page.fill('#rq', 'Montpellier'); await page.locator('#rres button').first().waitFor({ timeout: 5000 });
  await tap(page, '#rres button');
  await tap(page, '#rday [data-v="400"]').catch(() => tap(page, '#rday button >> nth=-1'));
  await tap(page, '#rgo'); await page.locator('#rout [data-k]').first().waitFor({ timeout: 15000 }).catch(() => {});
  await snap(page, 'maya', 'trip');
  const plan = await page.locator('#rout').innerText();
  check(await page.locator('#rout [data-k]').count() >= 5, 'trip to Montpellier has a sleep spot for each night');
  check(/vignette|toll|Crit|LEZ|sticker/i.test(plan), 'trip lists road charges and low-emission zones on the way');
  if (await page.locator('#rahead').count()) { await tap(page, '#rahead'); check(/water|dump|LPG|Fuel/i.test(await sheetText(page)), 'along-route finder lists water, dump and fuel ahead'); await tap(page, '#aBack'); }
  await page.locator('#rout [data-k]').first().click(); page.taps++; await page.waitForTimeout(500);
  await tap(page, '#pVerify');
  for (const s of ['[data-q="overnight"] [data-v="yes"]', '[data-q="price"] [data-v="free"]', '[data-q="quiet"] [data-v="4"]', '[data-q="view"] [data-v="wow"]', '[data-q="sig"] [data-v="2"]']) await tap(page, s);
  page.taps++; await page.fill('#vOp', 'Telenor'); await tap(page, '#vSave');
  check(page.posts.some(p => p.k === 'r' && p.d?.sig === 2 && p.d?.op === 'Telenor' && p.d?.view === 'wow'), 'her signal report (Telenor, good) and her wake-up view rating are shared');
  // Nightly check-in in two taps: the sheet finds where she is by itself, the details stay folded away.
  await tap(page, '[data-close]'); const t0 = page.taps; await tap(page, '#checkBtn');
  await page.locator('#fsave:enabled').waitFor({ timeout: 15000 }).catch(() => {});
  check(await page.locator('#fsave').isVisible() && await page.locator('#fsave').evaluate(b => b.getBoundingClientRect().bottom <= innerHeight), 'Check in is on screen without scrolling');
  await tap(page, '#fsave');
  check(page.taps - t0 === 2 && await page.evaluate(() => JSON.parse(localStorage.getItem('stillspot.v2')).checkins.length) === 1, 'nightly check-in is saved to her journal in two taps');
  const night = await page.evaluate(() => JSON.parse(localStorage.getItem('stillspot.v2')).checkins[0]);
  check(night.key || night.name === 'Svolvær', `a night away from any spot is named after the town, not the country (${night.name})`);
  await done(who, page, ctx);
}

// 3. The Schmidt family: German, 7.4 m motorhome, two kids and a dog, near Gothenburg. Need showers, power, a big pitch.
{ const who = 'Schmidt family, German, 7.4 m motorhome';
  console.log(who);
  const { ctx, page } = await phone(browser, devices['Pixel 7'], { at: [57.7, 11.97], locale: 'de-DE' });
  await tap(page, '#oGo');
  await page.evaluate(() => document.querySelector('.maplibregl-compact-show')?.classList.remove('maplibregl-compact-show'));
  await tap(page, 'nav button[data-v="me"]');
  page.taps += 2; await page.fill('#sVL', '7.4'); await page.locator('#sVL').dispatchEvent('change'); await page.fill('#sVH', '3.1'); await page.locator('#sVH').dispatchEvent('change');
  await tap(page, 'nav button[data-v="map"]'); await tap(page, '#tonightBtn'); await page.locator('#sheet [data-k]').first().waitFor({ timeout: 10000 });
  const filters = await page.locator('#tfil button').allInnerTexts();
  for (const [want, re] of [['families', /famil/i], ['showers', /dusch|shower/i], ['power', /strom|power/i], ['dogs', /hund|dog/i]]) {
    const i = filters.findIndex(f => re.test(f)); if (i < 0) { note(who, `no ${want} filter in the sleep list`); continue; }
    await tap(page, `#tfil button >> nth=${i}`);
  }
  await snap(page, 'schmidt', 'filters');
  let n = await page.locator('#sheet [data-k]').count();
  check(n > 0 || /Nichts|Nothing|Kein Platz|No place/.test(await sheetText(page)), `sleep list answers with families, showers, power and dogs filters on (${n} places)`);
  if (n === 0) {
    check(await page.locator('#relax button').count() > 0, 'empty list offers which single filter to turn off');
    await tap(page, '#relax button'); n = await page.locator('#sheet [data-k]').count();
    check(n > 0, `one tap on that suggestion brings places back (${n})`);
  }
  const en = await english(page); if (en.length) note(who, 'English left in the German sleep list: ' + en.join(' | '));
  if (n) { await page.locator('#sheet [data-k]').first().click(); page.taps++; await page.waitForTimeout(800);
    check(/°/.test(await sheetText(page)), 'spot page shows the weather');
    await tap(page, '#pFav'); check(await page.evaluate(() => JSON.parse(localStorage.getItem('stillspot.v2')).favs.length) === 1, 'they can save the spot for later'); }
  await tap(page, 'nav button[data-v="me"]');
  const off = page.locator('[data-off="Sweden"]'); check(await off.count() === 1, 'they can save Sweden for offline use');
  await done(who, page, ctx);
}

// 4. Tom (34): British, first time in a rented camper, picked it up from a Småland rental firm that handed him a QR card.
{ const who = 'Tom, first-time renter';
  console.log(who);
  const { ctx, page } = await phone(browser, devices['Pixel 5'], { at: [56.88, 14.8], url: '?partner=Sm%C3%A5land%20Campers' });
  await page.waitForTimeout(600);
  check(/Småland Campers/.test(await page.locator('#toasts').innerText().catch(() => '')) || /Småland Campers/.test(await page.content()), 'he is welcomed as a guest of the rental firm');
  await snap(page, 'tom', 'welcome');
  await tap(page, '#oNear'); await page.locator('#sheet [data-k]').first().waitFor({ timeout: 10000 });
  const list = await sheetText(page);
  check(/Sweden/.test(list), 'he sees the Swedish overnight rule in plain English');
  if (!/allemansr|right of public access|wild/i.test(list)) note(who, 'nothing in the sleep list explains whether wild camping in a van is allowed in Sweden, the first question a renter has');
  await page.locator('#sheet [data-k]').first().click(); page.taps++; await page.waitForTimeout(600);
  const rules = page.locator('#sheet details.rules'); if (await rules.count()) { await rules.locator('summary').click(); page.taps++; check(/allemansr/i.test(await rules.innerText()), 'the rule box explains allemansrätten'); }
  await tap(page, '[data-close]').catch(() => {});
  await tap(page, '#moreBtn'); await tap(page, '#helpBtn');
  check(/112/.test(await sheetText(page)), 'help on the road shows 112');
  await tap(page, '#pk [data-v="help"]').catch(() => {});
  page.taps++; await page.fill('#pt', 'Leisure battery flat, need a jump');
  await tap(page, '#pGo'); await page.waitForTimeout(500);
  check(page.posts.some(p => p.k === 'p' && p.d?.kind === 'help'), 'his help pin reaches nearby travellers');
  if (!page.posts.some(p => p.k === 'u') ) { await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await page.waitForTimeout(300); }
  const tally = page.posts.find(p => p.k === 'u');
  check(tally?.r === 'p-Småland Campers' || /p-sm/i.test(tally?.r || ''), 'the visit is credited to the rental firm on the numbers page');
  await done(who, page, ctx);
}

// 5. Anna (52): runs a small lakeside campsite in Småland and wants her own note, price and phone on her listing.
{ const who = 'Anna, campsite owner';
  console.log(who);
  const { ctx, page } = await phone(browser, devices['Pixel 5'], { at: [57.5274, 14.2887] });
  await tap(page, '#oNear'); await page.locator('#sheet [data-k]').first().waitFor({ timeout: 10000 });
  await page.locator('#sheet [data-k]').first().click(); page.taps++; await page.waitForTimeout(500);
  if (!check(await page.locator('#pOwn').count() === 1, 'her spot page offers "add your details for free"')) { await done(who, page, ctx); }
  else {
    await tap(page, '#pOwn');
    page.taps += 3; await page.fill('#oN', 'Motorhomes welcome all year, pay at the honesty box.'); await page.fill('#oP', '250 kr'); await page.fill('#oW', 'https://osterskog.se/');
    check(/stillspot\.app\/\?s=(camp|mh),\d+\.\d{4},\d+\.\d{4}/.test(await page.inputValue('#oB')), 'she gets badge code that links to her spot');
    await tap(page, '#oSend');
    const o = page.posts.find(p => p.k === 'o');
    check(o?.d?.web === 'https://osterskog.se/' && o?.d?.price === '250 kr', 'her details are sent for verification');
    await tap(page, 'nav button[data-v="me"]'); await tap(page, '#plusY');
    check(/€12.99/.test(await page.locator('#meOut').innerText()), 'she can say what she would pay for Plus, and nothing is charged');
    await done(who, page, ctx);
  }
}

// 6. Lucía (38): Spanish, works from her van on the Almería coast in winter, phone in Spanish. Needs a legal night by the sea and to say thanks with one tap.
{ const who = 'Lucía, 38, Spanish';
  console.log(who);
  const { ctx, page } = await phone(browser, devices['Galaxy S9+'], { at: [36.84, -2.46], locale: 'es-ES' });
  check(await page.evaluate(() => document.documentElement.lang) === 'es', 'interface is in Spanish');
  const en0 = await english(page); if (en0.length) note(who, 'English left on the Spanish welcome: ' + en0.join(' | '));
  await tap(page, '#oNear'); await page.locator('#sheet [data-k]').first().waitFor({ timeout: 10000 });
  check(/Dónde dormir|Lugares para dormir/.test(await sheetText(page)), 'the sleep list speaks Spanish');
  check(!(await english(page)).length, 'no English left in the Spanish sleep list ' + (await english(page)).join(' | '));
  await page.locator('#sheet [data-k]').first().click(); page.taps++; await page.waitForTimeout(800);
  check(/112/.test(await sheetText(page)), 'emergency number 112 is on the spot page');
  check(!(await english(page)).length, 'no English left on the Spanish spot page, overnight rules included ' + (await english(page)).join(' | '));
  await tap(page, '#pCop'); check(/PROT 2026\/04/.test(await sheetText(page)) && /Enseña esto a la policía/.test(await sheetText(page)), 'one tap shows an officer the DGT parking rule in Spanish');
  await tap(page, '#sheet [data-back]');
  await tap(page, '[data-quick="yes"]');
  check(page.posts.some(p => p.k === 'r' && p.d?.overnight === 'yes'), 'her "sigue bien" check is shared with other travellers');
  await tap(page, 'nav button[data-v="me"]');
  check(await page.locator('#sLang option[value="es"]').count() === 1, 'Español can be picked in Settings');
  const en3 = await english(page); if (en3.length) note(who, 'English left on the Spanish Me screen: ' + en3.join(' | '));
  await done(who, page, ctx);
}

// 7. João (61): Portuguese, retired, tours the Algarve in his motorhome, phone in Portuguese. Needs to know where a night is legal under the 2021 rule.
{ const who = 'João, 61, Portuguese';
  console.log(who);
  const { ctx, page } = await phone(browser, devices['Pixel 5'], { at: [37.09, -8.25], locale: 'pt-PT' });
  check(await page.evaluate(() => document.documentElement.lang) === 'pt', 'interface is in Portuguese');
  const en0 = await english(page); if (en0.length) note(who, 'English left on the Portuguese welcome: ' + en0.join(' | '));
  await tap(page, '#oNear'); await page.locator('#sheet [data-k]').first().waitFor({ timeout: 10000 });
  check(/Locais para dormir|Onde dormir/.test(await sheetText(page)), 'the sleep list speaks Portuguese');
  check(!(await english(page)).length, 'no English left in the Portuguese sleep list ' + (await english(page)).join(' | '));
  // He wants to wake up to the sea: the Great view chip keeps spots whose terrain view scores 50+ and says what he will see.
  await tap(page, '#tfil [data-f="view"]'); await page.waitForTimeout(300);
  check(await page.locator('#sheet .list [data-k], #pick [data-k]').count() >= 3 && /pôr do sol sobre o mar|nascer do sol sobre o mar|vista de mar|pérola escondida/.test(await sheetText(page)), 'Great view lists Algarve spots with sea views, in Portuguese');
  check(!(await english(page)).length, 'no English left in the Great view list ' + (await english(page)).join(' | '));
  await page.locator('#sheet [data-k]').first().click(); page.taps++; await page.waitForTimeout(800);
  check(await page.locator('#viewBox svg').count() === 1 && /Vista ao acordar/.test(await sheetText(page)), 'the spot page draws the wake-up view skyline');
  check(/112/.test(await sheetText(page)), 'emergency number 112 is on the spot page');
  check(!(await english(page)).length, 'no English left on the Portuguese spot page, overnight rules included ' + (await english(page)).join(' | '));
  await tap(page, '#pCop'); await snap(page, 'joao', 'officer'); const cop = await sheetText(page);
  check(/50\.º-A/.test(cop) && /48 horas/.test(cop) && /Mostra isto à polícia/.test(cop), 'one tap shows an officer the 2021 rule in Portuguese, article and limits included');
  check(!(await english(page)).length, 'no English on the officer card ' + (await english(page)).join(' | '));
  await tap(page, '#sheet [data-back]'); check(/112/.test(await sheetText(page)), 'Back from the officer card returns to the spot');
  await tap(page, '[data-quick="yes"]');
  check(page.posts.some(p => p.k === 'r' && p.d?.overnight === 'yes'), 'his "continua bom" check is shared with other travellers');
  await tap(page, 'nav button[data-v="me"]');
  check(await page.locator('#sLang option[value="pt"]').count() === 1, 'Português can be picked in Settings');
  const en3 = await english(page); if (en3.length) note(who, 'English left on the Portuguese Me screen: ' + en3.join(' | '));
  await done(who, page, ctx);
}

// 8. Every screen, every language: a traveller who picked Swedish, German, French, Dutch, Spanish or Portuguese walks every screen near Faro.
// Fails on any phrase the language file translates but the screen still shows in English, and on English words the language never uses.
{ const vm = require('vm'), table = l => { let o; vm.runInNewContext(fs.readFileSync(`js/lang/${l}.js`, 'utf8'), { window: {}, StillI18n: x => { o = x; } }); return o; };
  const words = s => s.toLowerCase().match(/[a-z']{4,}/g) || [];
  for (const [l, locale] of [['sv', 'sv-SE'], ['de', 'de-DE'], ['fr', 'fr-FR'], ['nl', 'nl-NL'], ['es', 'es-ES'], ['pt', 'pt-PT']]) {
    const who = `Every screen in ${l}`; console.log(who);
    const { dict, countries } = table(l), en = new Set(), own = new Set();
    for (const [k, v] of Object.entries(dict)) { words(k).forEach(w => en.add(w)); words(String(v)).forEach(w => own.add(w)); }
    const arg = [[...en].filter(w => !own.has(w)), Object.keys(dict).filter(k => dict[k] !== k), Object.keys(countries), Object.keys(countries).filter(c => countries[c] !== c)];
    const { ctx, page } = await phone(browser, devices['Pixel 5'], { at: [37.09, -8.25], locale });
    const left = new Map(), scan = async where => (await page.evaluate(([EN, KEYS, CN, CX]) => {
      const S = new Set(EN), K = new Set(KEYS), out = [], bad = t => { const ws = t.toLowerCase().match(/[a-z']{4,}/g) || [], hit = ws.filter(w => S.has(w)).length;
        return K.has(t.replace(/(?<!\w)-?\d+(?:[.,]\d+)?|\d+(?:[.,]\d+)?/g, '#').replace(new RegExp(`\\b(${CN.join('|')})\\b`, 'g'), '%')) || hit >= 2 || (hit && ws.length === 1) || t === 'and' || CX.includes(t); };
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
      while ((n = w.nextNode())) { const t = n.nodeValue.trim(), el = n.parentElement; if (t && el.offsetParent && !el.closest('.maplibregl-ctrl-attrib,[lang=en],[translate=no],[data-k] b,#sheet h2,.stop') && bad(t)) out.push(t.slice(0, 70)); }
      for (const e of document.querySelectorAll('[placeholder],[aria-label]')) for (const a of ['placeholder', 'aria-label']) { const t = e.getAttribute(a); if (t && e.offsetParent && bad(t)) out.push(`${a}="${t.slice(0, 60)}"`); }
      return out; }, arg)).forEach(t => left.has(t) || left.set(t, where));
    const step = async (where, fn) => { try { await fn(); await page.waitForTimeout(600); await scan(where); } catch (e) { check(false, `${where} opens`); } };
    const close = async () => { for (let i = 0; i < 3; i++) await page.locator('[data-close]:visible').first().click({ timeout: 500 }).catch(() => {}); };
    await scan('welcome');
    await step('sleep list', async () => { await tap(page, '#oNear'); await page.locator('#sheet [data-k]').first().waitFor({ timeout: 10000 }); });
    await step('spot', async () => { await page.locator('#sheet [data-k]').first().click(); await page.waitForTimeout(800); });
    await step('verify', () => tap(page, '#pVerify')); await close();
    for (const b of ['sunBtn', 'helpBtn', 'addBtn', 'routeBtn', 'tonightBtn', 'checkBtn']) { await step(b, async () => { if (!await page.locator('#' + b).isVisible()) await tap(page, '#moreBtn'); await tap(page, '#' + b); }); await close(); }
    await page.locator('#pickCancel:visible').click({ timeout: 500 }).catch(() => {});
    for (const v of ['quests', 'journal', 'garage', 'me']) await step(v, () => tap(page, `nav button[data-v="${v}"]`));
    check(!left.size, `no English left on any screen ${[...left].map(([t, w]) => `[${w}] ${t}`).join(' | ')}`);
    await done(who, page, ctx);
  }
}

await browser.close();
console.log(`\n${notes.length} note(s) for the build list:\n` + notes.map(n => ' - ' + n).join('\n'));
console.log(failed ? `${failed} check(s) failed` : 'Every traveller finished their trip');
process.exit(failed ? 1 : 0);
})();
