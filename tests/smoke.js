// End-to-end checks on phone screens. Run: python3 tests/serve.py & node tests/smoke.js
// Outside hosts (map tiles, weather, ntfy) are blocked so the run is fast, repeatable and proves the app copes without them.
const { chromium, devices } = require('playwright');

let BASE = process.env.BASE || 'http://localhost:8765/'; // the phones below see the published places, the later parts every known one (tests/serve.py)
const PHONES = { 'Pixel 5': devices['Pixel 5'], 'iPhone SE': devices['iPhone SE'], 'Small Android 320px': { ...devices['Pixel 5'], viewport: { width: 320, height: 568 } } };
const SCRIPT_KB = 102; // lower this as app.js is split further (ROADMAP: under 100 KB)
const fs = require('fs');
const HOME = { latitude: 59.33, longitude: 18.06 };
let failed = 0;
const check = (ok, what) => { console.log((ok ? '  ok   ' : '  FAIL ') + what); if (!ok) failed++; };

async function open(browser, device, opts = {}) {
  const ctx = await browser.newContext({ ...device, deviceScaleFactor: 1, geolocation: HOME, permissions: ['geolocation'], ...opts });
  await ctx.route(u => !u.href.startsWith(BASE), r => r.abort());
  // The community archive, with one traveller check on the winter sun coast (for the shared mission counter).
  await ctx.route(/\/api\/community(\?|$)|community\.json/, r => r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ reports: [{ id: 'x1', spot_key: 'camp:-8.2500:37.0900', lat: 37.09, lon: -8.25, overnight: 'yes', created_at: new Date().toISOString(), device: 'hzz', author: 'T' }], spots: [], pins: [], flags: [] }) }));
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', e => page.errors.push(e.message));
  page.on('console', m => /Content Security Policy/.test(m.text()) && page.errors.push(m.text())); // every host the app reaches must be in index.html's CSP
  page.scripts = [];
  page.on('request', r => r.resourceType() === 'script' && page.scripts.push(r.url().slice(BASE.length).split('?')[0]));
  await page.goto(BASE);
  await page.waitForSelector('#modal.on', { timeout: 10000 });
  return { ctx, page };
}
// Resolves once the sheet has stopped sliding in: a position read before that is where it was passing, not where it is.
const settled = page => page.evaluate(() => Promise.all(document.getElementById('sheet').getAnimations().map(a => a.finished.catch(() => {}))));
const overflow = page => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
// visible controls smaller than 40 px are hard to hit for older hands and gloves
const smallTargets = page => page.evaluate(() => [...document.querySelectorAll('button,a,input,select,[role=button]')]
  .filter(e => e.offsetParent && getComputedStyle(e).visibility !== 'hidden' && !e.closest('.maplibregl-ctrl-attrib'))
  .map(e => { const r = e.getBoundingClientRect(); return { n: e.id || e.textContent.trim().slice(0, 24) || e.className, w: r.width, h: r.height }; })
  .filter(t => t.w && t.h && (t.w < 40 || t.h < 40)).map(t => `${t.n} ${Math.round(t.w)}x${Math.round(t.h)}`));

(async () => {
const browser = await chromium.launch();

for (const [name, device] of Object.entries(PHONES)) {
  console.log(name);
  const { ctx, page } = await open(browser, device);
  if (name === 'Pixel 5') { // the first screen must stay light on slow mobile networks; the map library loads async and is not counted,
    // nor are the quest landmarks (js/quests.js), fetched only once the map is up
    const own = page.scripts.filter(u => !u.includes('maplibre') && !u.includes('js/quests.js') && u !== 'js/map.js'), kb = Math.round(own.reduce((n, u) => n + fs.statSync(u).size, 0) / 1024);
    check(!own.some(u => /js\/(trip|play|act|tonight|link|spot|wx|rules)\.js|topojson/.test(u)) && kb <= SCRIPT_KB, `first screen loads ${kb} KB of script (budget ${SCRIPT_KB} KB), trip, tonight, game, account, link and spot screens and weather wait until opened, country outlines decode without a library`);
    // the map's 70 KB stylesheet is not in the page's head (it would hold back the welcome); it arrives with the map, before ours so our overrides win
    const css = await page.evaluate(() => [...document.querySelectorAll('link[rel=stylesheet]')].map(l => l.getAttribute('href')).join());
    check(!fs.readFileSync('index.html', 'utf8').includes('maplibre-gl.css') && css === 'vendor/maplibre-gl.css,css/app.css', `the map's stylesheet loads with the map, not before the welcome (stylesheets in order: ${css})`);
    // country outlines: Europe and its neighbours only (tools/countries.py); the sleep list waits for them on first open
    const cc = await page.waitForFunction(() => countryFeats.length && [countryAt(59.33, 18.06), countryAt(37.09, -8.25), countryAt(36.85, -2.3), countryAt(43.3, 5.4)].join(), null, { timeout: 10000 }).then(h => h.jsonValue()).catch(() => '');
    check(cc === 'Sweden,Portugal,Spain,France' && fs.statSync('data/countries.json').size < 250e3, `country outlines (${Math.round(fs.statSync('data/countries.json').size / 1024)} KB) name the country a spot is in: ${cc}`);
  }
  check(await page.evaluate(() => document.fonts.check('600 20px Fredoka') && document.fonts.check('16px Inter')), 'own fonts load without Google');
  check(await overflow(page) <= 0, 'no sideways scrolling on first screen');
  await page.locator('#oNear').click();
  await page.waitForSelector('#sheet.on', { timeout: 10000 });
  const rows = page.locator('#sheet [data-k]');
  await rows.first().waitFor({ timeout: 10000 });
  check(await rows.count() > 5, 'sleep spots near Stockholm are listed');
  await settled(page);
  // places come first: filters are one sideways row; the whole best-bet card, and on a Pixel 5 three places, show without scrolling
  const [seen, pickOn] = await page.evaluate(() => { const nav = document.querySelector('nav').getBoundingClientRect().top, pk = document.getElementById('pick'); return [new Set([...document.querySelectorAll('#sheet [data-k]')].filter(b => b.getBoundingClientRect().bottom <= nav).map(b => b.dataset.k)).size, !!pk && pk.getBoundingClientRect().bottom <= nav]; });
  const chipRows = await page.evaluate(() => new Set([...document.querySelectorAll('#tfil button')].map(b => Math.round(b.getBoundingClientRect().top))).size);
  check(pickOn && seen >= (device.viewport.height >= 800 ? 3 : 1) && chipRows === 1 && await overflow(page) <= 0, `sleep list shows the best bet and ${seen} places without scrolling, filters on ${chipRows} row`);
  check((await page.locator('#tfil button').allInnerTexts()).join() === 'Quiet,Free,Toilets,Power,More', 'four filters, the rest behind More');
  for (const f of ['free', 'power']) { await page.locator(`#tfil [data-f=${f}]`).click(); await page.waitForTimeout(200); check(await page.locator(`#tfil [data-f=${f}][aria-pressed=true]`).count() === 1 && !page.errors.length, `${f} filter works`); await page.locator(`#tfil [data-f=${f}]`).click(); await page.waitForTimeout(200); }
  // The rest is behind More, and answers to words in the search field; a filter that is on shows in the row, and leaves it when turned off.
  const ask = async f => { await page.evaluate(f => { tf.has(f) ? tf.delete(f) : tf.add(f); openTonight(here()); }, f); await page.waitForTimeout(400); };
  for (const f of ['acc', 'sig']) { await ask(f); check(await page.locator(`#tfil [data-f=${f}][aria-pressed=true]`).count() === 1 && !page.errors.length, `${f} filter works when asked for`); await page.locator(`#tfil [data-f=${f}]`).click(); await page.waitForTimeout(200); check(!await page.locator(`#tfil [data-f=${f}]`).count(), `${f} leaves the row again`); }
  await page.locator('#tfil [data-f=more]').click(); await page.waitForTimeout(200); check(await page.locator('#tfil button').count() > 10 && !await page.locator('#tfil [data-f=more]').count(), 'More shows every filter'); await page.evaluate(() => { tmore = false; openTonight(here()); }); await page.waitForTimeout(400);
  // Wake-up views (tools/views.py): the Great view filter keeps only spots whose view scores 50+, best view first.
  await ask('view');
  const vs = await page.evaluate(() => [...document.querySelectorAll('#sheet [data-k]')].map(b => viewS(getPoi(b.dataset.k))));
  // Flat Stockholm has none within 80 km, so the list says which filter to turn off instead.
  check(vs.every(v => v >= GEM) && !page.errors.length && (vs.length ? /hidden gem|view|sea|sunset|sunrise/.test(await page.locator('#sheet .list').innerText()) : await page.locator('#relax [data-f=view]').count() === 1), `Great view filter keeps only great views (${vs.length} here) or offers to turn it off`);
  await page.locator('#tfil [data-f=view]').click(); await page.waitForTimeout(300);
  // MET Norway forecasts arrive trimmed from our Worker (/api/wx); fake one so weather and sky render offline.
  await ctx.route(/\/api\/wx\?/, r => { const t0 = Math.floor(Date.now() / 36e5) * 36e5, o = { t0, t: [], T: [], c: [], w: [], g: [], p: [] }; for (let h = 0; h < 72; h++) { o.t.push(h); o.T.push(-2); o.c.push(30); o.w.push(5); o.g.push(9); o.p.push(0.2); } r.fulfill({ contentType: 'application/json', body: JSON.stringify(o) }); });
  await page.locator('#sheet .list [data-k]:not(:has(img))').first().click(); // one without its own photo
  await page.waitForTimeout(800);
  await settled(page);
  check(await page.locator('#sheet a', { hasText: 'Navigate' }).evaluate(a => a.getBoundingClientRect().bottom <= document.querySelector('nav').getBoundingClientRect().top), 'spot page shows Navigate without scrolling');
  check(await page.locator('#wx').isVisible() && /Tonight/.test(await page.locator('#wx').innerText()), 'MET Norway forecast shows on the spot page');
  // A view is promised where the terrain has one. A bank close by stands as high up as a mountain (3 degrees and more all round), so the land's height decides (m); with nothing to promise the page says nothing (#400).
  const views = await page.evaluate(() => [{s: 60, h: 'a'.repeat(36), m: 360}, {s: 20, h: 'a'.repeat(36)}, {s: 3, h: 'I'.repeat(36)}].map(v => viewBox({k: 'x', lat: 59, lon: 11, g: {_view: {w: 'AAAAAA', o: 0, p: 10, ...v}}})));
  check(/Mountain view.*<svg/s.test(views[0].replace(/\n/g, ' ')) && !views[1] && !views[2], 'a mountain view needs a mountain, and no view is no row: ' + views.map(v => v.length));
  // Sunset over the sea only where the water is open: with hills of 5° all round it is a sea view (a fjord such as Geiranger).
  const vw = await page.evaluate(() => ['I', 'S'].map(c => viewOf({lat: 59, lon: 11, g: {_view: {s: 60, h: c.repeat(36), w: '______', o: 360, p: 10}}}).head).join('|'));
  check(vw === 'Sunset over the sea|Sea view', 'no sunset over the sea is promised behind hills: ' + vw);
  check((await smallTargets(page)).length === 0, 'no tap targets under 40 px on spot page: ' + (await smallTargets(page)).join(', '));
  if (name === 'Pixel 5') {
    // Words without stars are a dated note: shared, but never counted as a review or a fresh check.
    const fresh0 = await page.locator('#sheet').innerText();
    check(/Write a review/.test(fresh0) && !/What travellers say/.test(fresh0), 'a place nobody has written about only offers to write a review');
    await page.locator('#pNote').click();
    await page.locator('#nOk').click(); check(await page.locator('#nTx').isVisible(), 'an empty review is not shared');
    await page.locator('#nTx').fill('Barrier closes at 22. Flat spots by the lake.');
    await page.locator('#nOk').click(); await page.waitForTimeout(500);
    const box = await page.locator('#notesBox').innerText(), st = await page.evaluate(() => [JSON.parse(localStorage.getItem('stillspot.v2')).tips, JSON.parse(localStorage.getItem('stillspot.outbox') || '[]')]);
    const sent = st[1].find(q => q.k === 'r' && q.d.note === 'Barrier closes at 22. Flat spots by the lake.');
    check(/What travellers say/.test(box) && !/★/.test(box) && /Flat spots by the lake/.test(box) && /today · You/.test(box) && st[0].length === 1 && sent?.d.overnight === 'unsure' && !sent.d.stars && !page.errors.length, 'a note shows dated on the spot and waits to be sent');
    check(!/Checked today/.test(await page.locator('#sheet').innerText()), 'a note on its own does not mark the spot as freshly checked');
  }
  for (const v of ['quests', 'journal', 'me', 'map']) {
    if (v === 'quests') { await page.locator('nav button[data-v=me]').click(); await page.locator(`#meOut [data-view=${v}]`).click(); } // quests and the van live under Me
    else await page.locator(`nav button[data-v=${v}]`).click();
    if (v !== 'map') await page.locator(`#${v}Out > *`).first().waitFor({ timeout: 5000 }).catch(() => {});
    if (v === 'quests') check(/1\/300/.test(await page.locator('#sunm').innerText().catch(() => '')), 'sun coast shared mission shows the live count');
    check(await page.locator(`#v-${v}.on`).count() === 1 && (v === 'map' || await page.locator(`#${v}Out > *`).count() > 0) && await overflow(page) <= 0, `${v} tab opens, shows its content and fits the screen`);
  }
  // The bottom bar says what the app is for: the map, a trip, your journal, you. The game waits one tap past Me, with its own way back.
  check((await page.locator('nav button').allInnerTexts()).map(t => t.trim()).join(',') === 'Map,Trip,Journal,Me', 'bottom bar is Map, Trip, Journal, Me');
  await page.locator('nav button[data-v=journal]').click(); await page.locator('#routeBtn').click(); await page.locator('#rgo').first().waitFor({ timeout: 5000 }).catch(() => {});
  check(await page.locator('#v-map.on').count() === 1 && await page.locator('#sheet.on .way').count() === 1, 'Trip in the bottom bar opens the trip planner over the map from another screen');
  // One tab is lit, the one on screen, also with a trip left open under another tab; Map then shows the map itself and Back works on.
  const lit = () => page.evaluate(() => Promise.all(document.getElementById('nav').getAnimations({ subtree: true }).map(a => a.finished.catch(() => {}))).then(() => { const gold = getComputedStyle(document.documentElement).getPropertyValue('--gold').trim(), t = document.createElement('i'); t.style.color = gold; document.body.append(t); const c = getComputedStyle(t).color; t.remove();
    return [...document.querySelectorAll('nav button')].filter(b => getComputedStyle(b).color === c || getComputedStyle(b.querySelector('svg')).backgroundColor !== 'rgba(0, 0, 0, 0)').map(b => b.innerText.trim()).join('+'); }));
  const tap = async sel => { await page.locator(`nav ${sel}`).click(); await page.waitForTimeout(400); return lit(); };
  const tabs = [await lit(), await tap('[data-v=journal]'), await tap('[data-v=me]'), await tap('[data-v=map]')], bare = await page.locator('#sheet.on').count() === 0;
  tabs.push(await tap('#routeBtn'), await tap('[data-v=map]'), await tap('#routeBtn'), await tap('[data-v=journal]')); await page.goBack(); await page.waitForTimeout(400); tabs.push(await lit());
  check(tabs.join() === 'Trip,Journal,Me,Map,Trip,Map,Trip,Journal,Trip' && bare, 'only the tab on screen is lit, and Map closes the trip: ' + tabs);
  // Josef's trip: 7 days from Stockholm, loving lakes. A round trip through must-sees, each day at most the chosen hours of driving.
  const seven = await page.evaluate(async () => { await need('trip'); const from = {lat: 59.33, lon: 18.06}, t = buildTour(from, 7, 4, ['l'], 7, null), ds = tripDays(from, t, 4);
    return {ids: t.map(x => x.L.id), n: ds.length, h: Math.max(...ds.map(d => d.dh)), far: Math.max(...t.map(x => hav(from, x.L)))}; });
  check(seven.n <= 7 && seven.ids.length >= 3 && seven.ids.includes('siljan') && seven.h <= 4.4 + 1e-6 && seven.far < 700, '7 days from Stockholm loving lakes visits Siljan and more, at most 4 h driving a day (+10% to finish a leg): ' + JSON.stringify(seven));
  // The planner opens on finished trips from where you are, not on a form; one tap gives the whole plan, and a friend's link opens the same one.
  const ready = await page.evaluate(async () => { ideas = null; route = {...newTrip(), start: '2027-07-01', from: {name: 'Stockholm', lat: 59.33, lon: 18.06}}; fetchLegs = async ps => { legs = {ids: new Map(ps.map((p, i) => [p, i])), km: ps.map(a => ps.map(b => hav(a, b) * 1.25)), h: ps.map(a => ps.map(b => hav(a, b) * 1.25 / 65))}; }; openRoute();
    const until = async f => { for (let i = 0; i < 100 && !f(); i++) await new Promise(r => setTimeout(r, 100)); }; await until(() => document.querySelector('[data-idea]'));
    const cards = document.querySelectorAll('[data-idea]').length, pick = ideas.list[1]?.ids; document.querySelector('[data-idea="1"]')?.click(); await until(() => document.querySelector('.plans, .day')); const waits = !!document.querySelector('.plans') && !$('rgo').offsetParent && /^\d+ days from Stockholm$/.test(document.querySelector('#sheet h2').innerText); await until(() => document.querySelector('.day'));
    const one = {days: document.querySelectorAll('.day').length, map: document.querySelector('.rmap')?.src.length, whole: !document.querySelector('.day[open]'), waits, shown: route.shown, plan: (document.querySelectorAll('.day').forEach(d => { d.open = true; }), $('sheet').innerText)}; let link; navigator.share = async o => { link = o.text; }; await sharePlan(route);
    route = null; openTrip(new URL(link.split('\n')[1]).searchParams.get('trip')); await until(() => document.querySelector('.day')); const two = route.shown, at = route.from; legs = null; route = null; S.trips = []; save(); openRoute(); return {cards, pick, ...one, two, at}; });
  check(ready.cards === 3 && ready.days >= 5 && ready.days <= 7 && ready.map > 2000 && String(ready.shown) === String(ready.pick), 'the trip planner opens on three finished trips, and a tap shows the same places day by day with a route map: ' + JSON.stringify([ready.cards, ready.days, ready.pick]));
  check(ready.waits && ready.whole, 'while a trip is worked out its shape stands alone, without the form, and it opens as one list of days, all folded: ' + [ready.waits, ready.whole]);
  check(String(ready.two) === String(ready.pick) && ready.at.lat === 59.3 && ready.at.lon === 18.1, 'a shared plan opens the same places for a friend, with the start rounded to about 10 km');
  // Each day by the light: real sun times by the place's own clock (almanac values, a few minutes either way), an early start in winter and nine o'clock in summer.
  const light = await page.evaluate(() => { const S = C.LM.stendorren, near = (a, b) => Math.abs(a - b) < .12, sun = (d, lat, lon, z) => sunDay(d, {lat, lon}, 'Europe/' + z), acts = [{h: 2}, {h: 5, L: S}, {h: 1}], day = (d, from) => dayByLight(acts, d, S, from), kir = [67.86, 20.23, 'Stockholm'];
    const w = sun('2026-12-22', 59.33, 18.07, 'Stockholm'), h = sun('2026-12-22', 60.17, 24.94, 'Helsinki'), js = sun('2027-06-21', 59.33, 18.07, 'Stockholm'), win = day('2026-12-22'), sum = day('2027-07-01'), box = document.createElement('div'); box.innerHTML = lightRow(win, 'x', () => 1);
    return {sun: near(w.set, 14.8) && near(w.dusk, 15.65) && near(h.set, 15.22) && near(js.set, 22.13), polar: sun('2026-12-22', ...kir).low, midnight: sun('2027-06-21', ...kir).set == null, win: win.segs[0].a, sum: sum.segs[0].a, dark: day('2026-12-22', 13).late.length, none: day('2026-12-22', 20), txt: box.innerText}; });
  check(light.sun && light.polar && light.midnight, 'sunset and dusk are right for Stockholm, Helsinki, polar night and midnight sun: ' + JSON.stringify(light));
  check(light.win >= 7 && light.win < 9 && light.sum === 9 && light.dark === 1 && light.none === null && /Leave.*Arrive.*sunset/s.test(light.txt), 'a winter day leaves early to see its place in daylight, a late start says little is left, and an evening start shows no plan it cannot keep');
  check(/Leave\s+0?\d+:\d\d/.test(ready.plan) && (ready.plan.match(/sunset/g) || []).length >= ready.days - 1, 'every day of a planned trip says when to leave and when the sun sets');
  // Make the trip yours (Josef: "if they've already been to a spot, or if you want to remove something, if it should be changed"): every change
  // keeps the rest, can be undone, and the trip is still there, changes and all, after the app is closed.
  const mine = await page.evaluate(async () => { const kept = fetchLegs; route = {...newTrip(), start: '2027-07-01', from: {name: 'Stockholm', lat: 59.33, lon: 18.06}}; openRoute(); $('rgo').click();
    const until = async f => { for (let i = 0; i < 150 && !f(); i++) await new Promise(r => setTimeout(r, 50)); return !!f(); }, idle = async () => { await new Promise(r => setTimeout(r, 20)); await until(() => document.querySelector('.day') && !document.querySelector('.busy')); return [...route.pick]; };
    const open = id => document.querySelector(`[data-stop="${id}"]`).click(), o = {}; o.plan = await idle(); const [a, b] = o.plan;
    open(a); $('sBeen').click(); o.been = await idle(); o.pool = tripPool(route.from, 7, 4, 7).some(L => L.id === a); $('tUndo').click(); o.undo = await idle(); o.again = tripPool(route.from, 7, 4, 7).some(L => L.id === a);
    open(b); $('sOut').click(); o.out = await idle(); open(a); $('sSwap').click(); await until(() => document.querySelector('[data-opt]')); document.querySelector('[data-opt]').click(); o.swap = await idle();
    for (const id of o.swap.slice(0, 2)) { open(id); document.querySelector('#sStay [data-v="24"]').click(); await idle(); } o.over = route.len > 7 && !!$('tFit'); if ($('tFit')) $('tFit').click(); o.fit = await idle(); o.days = route.len; o.stays = o.fit.some(id => o.swap.slice(0, 2).includes(id));
    fetchLegs = async () => { legs = null; }; legs = null; route = null; S.trips = JSON.parse(JSON.stringify(S.trips)); openRoute(); o.back = await idle(); fetchLegs = kept; route = null; S.trips = []; S.been = {}; save(); openRoute(); return o; });
  check(!mine.been.includes(mine.plan[0]) && !mine.pool && String(mine.undo) === String(mine.plan) && mine.again, '"I have been here" takes a place out of this trip and the next ones, and Undo brings it back: ' + JSON.stringify([mine.plan, mine.been]));
  check(!mine.out.includes(mine.plan[1]) && mine.swap.length === mine.out.length && !mine.swap.includes(mine.plan[0]) && String(mine.swap.slice(1)) === String(mine.out.slice(1)), 'removing or swapping a place leaves the rest of the trip as it was: ' + JSON.stringify([mine.out, mine.swap]));
  check(mine.over && mine.days <= 7 && mine.stays, 'staying longer than the days allow offers to fit them, and keeps the place the traveller chose: ' + JSON.stringify([mine.fit, mine.days]));
  check(String(mine.back) === String(mine.fit), 'a changed trip opens again as it was, with no road service: ' + JSON.stringify(mine.back));
  // On the road: day 3 opens on today, the rest is planned again from where the van is without what is seen, another night holds, and rain moves the order.
  const onRoad = await page.evaluate(async () => { const kept = fetchLegs; fetchLegs = async ps => { legs = {ids: new Map(ps.map((p, i) => [p, i])), km: ps.map(a => ps.map(b => hav(a, b) * 1.25)), h: ps.map(a => ps.map(b => hav(a, b) * 1.25 / 65))}; };
    const idle = async () => { await new Promise(r => setTimeout(r, 20)); for (let i = 0; i < 150 && (!document.querySelector('.day') || document.querySelector('.busy') || !route.plan); i++) await new Promise(r => setTimeout(r, 50)); }, o = {};
    route = {...newTrip(), n: 6, start: addDays(today(), -2), from: {name: 'Stockholm', lat: 59.33, lon: 18.06}, pick: ['stendorren', 'falugruva', 'siljan', 'tiveden']}; openRoute(); await idle();
    o.today = document.querySelector('#rout .day .dt').innerText; const b = document.querySelector('[data-night]'), i = +b.dataset.night; b.click(); const take = document.querySelector('[data-take]'); o.night = take?.dataset.take; take?.click(); await idle(); o.slept = route.nightOf[i].p?.k;
    $('tRest').click(); o.seen = [...document.querySelectorAll('#eSeen .on')].map(x => x.dataset.v); $('eGo').click(); await new Promise(r => setTimeout(r, 300)); await idle(); o.rest = [...route.pick]; o.days = route.len; o.n = route.n; o.home = route.to?.home && /Day 3/.test(document.querySelector('#rout .day .dt').innerText);
    const t = ['siljan', 'stendorren'].map(id => asStop(C.LM[id])), from = {lat: 59.33, lon: 18.06}, st = {from, dh: 4, dayOf: {}}; await fetchLegs([from, ...t.map(x => x.L)]); const ds = tripDays(from, t, 4); ds.forEach((d, j) => d.see.forEach(L => { st.dayOf[L.id] ??= j; }));
    const w = f => ({sunshine_duration: Array.from({length: 9}, (_, j) => f(j) ? 32400 : 0), precipitation_sum: Array.from({length: 9}, (_, j) => f(j) ? 0 : 9)}), rainFirst = st.dayOf.siljan + 1;
    o.sun = sunnier(st, t, ds, new Map([[t[0].L, w(j => j > rainFirst)], [t[1].L, w(j => j <= rainFirst)]]), 1, from)?.ids; o.dry = sunnier(st, t, ds, new Map(t.map(x => [x.L, w(() => true)])), 1, from);
    fetchLegs = kept; legs = null; route = null; S.trips = []; S.been = {}; save(); openRoute(); return o; });
  check(/Today/.test(onRoad.today) && /Day 3/.test(onRoad.today) && onRoad.night && onRoad.slept === onRoad.night, 'on day 3 the trip opens on today, and a night picked by the traveller holds: ' + JSON.stringify([onRoad.today, onRoad.night, onRoad.slept]));
  check(onRoad.seen.length > 0 && !onRoad.rest.some(id => onRoad.seen.includes(id)) && onRoad.days <= onRoad.n && onRoad.home, 'the rest is planned again from here: nothing seen twice, within the days left, home at the end: ' + JSON.stringify([onRoad.seen, onRoad.rest, onRoad.days, onRoad.n]));
  check(String(onRoad.sun) === 'stendorren,siljan' && onRoad.dry === null, 'rain at the first place offers the sunnier order, dry weather offers nothing: ' + JSON.stringify([onRoad.sun, onRoad.dry]));
  // Chase the sun (Josef: "the first day the sunny weather that day, the second day sunny weather for that day, etc."): a sunny patch that moves
  // is followed day by day, the days come out as planned, a day past the forecast says so, and a newer forecast is offered, not forced.
  const sunny = await page.evaluate(async () => { const kept = [fetchLegs, window.fetch, ferriesOn], o = {}, P = {lat: 72, lon: -11, step: .5, ny: 75, nx: 89}, S0 = {name: 'Stockholm', lat: 59.33, lon: 18.06};
    fetchLegs = async ps => { legs = {ids: new Map(ps.map((p, i) => [p, i])), km: ps.map(a => ps.map(b => hav(a, b) * 1.25)), h: ps.map(a => ps.map(b => hav(a, b) * 1.25 / 65))}; }; ferriesOn = async () => [];
    // The sun shines only within 130 km of one point, which moves from day to day: f gives the point of each day.
    const sky = f => { const all = (yes, no) => Array.from({length: 15}, (_, d) => { let s = ''; for (let y = 0; y < P.ny; y++) for (let x = 0; x < P.nx; x++) s += String.fromCharCode(35 + (hav({lat: P.lat - y * P.step, lon: P.lon + x * P.step}, f(d)) < 130 ? yes : no)); return s; }), body = JSON.stringify({run: today(), days: 15, ...P, sun: all(20, 0), odds: all(20, 0), rain: all(0, 10), temp: all(25, 25)});
      cast = null; window.fetch = (u, x) => /\/api\/sun$/.test(u) ? Promise.resolve(new Response(body)) : kept[1](u, x); };
    const till = async f => { await new Promise(r => setTimeout(r, 20)); for (let i = 0; i < 200 && !f(); i++) await new Promise(r => setTimeout(r, 50)); }, idle = () => till(() => document.querySelector('.day') && !document.querySelector('.busy') && route.plan), L = C.LM, way = [L.tiveden, L.tiveden, L.siljan, L.siljan, L.stendorren];
    closeSheet(); route = null; S.trips = []; sky(d => way[Math.min(d, 4)]); $('sunBtn').click(); await till(() => $('rgo')); o.form = route.sun; Object.assign(route, {n: 6, from: S0, start: today(), dated: true}); openRoute(); $('rgo').click(); await idle();
    o.len = route.len; o.at = route.at; o.sun = route.at.slice(0, 5).map((id, d) => cast.at(L[id] || S0, addDays(today(), d)).sun); o.drive = Math.max(...tripDays(S0, route.pick.map(id => asStop(L[id], route)), 4).map(d => d.dh)); o.strip = [...document.querySelectorAll('.day .dw b')].filter(b => /^\d+ h$/.test(b.textContent)).length; o.txt = $('rsum').innerText;
    const out = route.pick[0]; document.querySelector(`[data-stop="${out}"]`).click(); o.calm = !$('sStay') && !$('sUp') && !$('sDown'); $('sSwap').click(); await till(() => !route.pick.includes(out)); await idle(); o.swapped = !route.pick.includes(out) && route.len === 6; $('tUndo').click(); await till(() => route.pick.includes(out)); await idle(); o.back = route.pick.includes(out);
    route.cast = addDays(today(), -1); const was = String(route.pick); sky(d => d ? L.kullaberg : way[0]); await sunCast(); openRoute(); await till(() => $('tSun')); o.offer = !!$('tSun') && String(route.pick) === was; $('tSun')?.click(); await till(() => String(route.pick) !== was); await idle(); o.follow = String(route.pick) !== was && route.at[0];
    const late = async d => { route = {...newTrip(), sun: true, n: 4, start: addDays(today(), d), from: S0}; openRoute(); $('rgo').click(); };
    await late(13); await idle(); o.far = (sheet.textContent.match(/No forecast for this day yet/g) || []).length; await late(40); await till(() => /does not reach/.test($('rout').innerText)); o.never = !document.querySelector('.day') && /does not reach that far yet/.test($('rout').innerText);
    [fetchLegs, window.fetch, ferriesOn] = kept; cast = legs = route = null; S.trips = []; save(); openRoute(); return o; });
  check(sunny.form && sunny.len === 6 && sunny.sun.every(h => h === 10) && sunny.drive > .5 && sunny.drive <= 4.4 + 1e-6, 'chase the sun goes where it shines each day, within the hours of driving: ' + JSON.stringify(sunny));
  check(sunny.strip === 6 && /h of sun, \d+ h more than staying/.test(sunny.txt) && sunny.calm && sunny.swapped && sunny.back, 'a sun trip shows every day at a glance, and swapping a place finds the next sunny one: ' + sunny.txt);
  check(sunny.offer && sunny.follow === sunny.at[0], "a newer forecast is offered, followed on a tap, and today's place stays: " + JSON.stringify([sunny.offer, sunny.follow]));
  check(sunny.far === 2 && sunny.never, 'days past the forecast say so, and a trip wholly past it is not made up: ' + JSON.stringify([sunny.far, sunny.never]));
  // No drives across open sea (Josef: Stockholm to Poland or Finland needs a ferry), and never more than six hours at the wheel.
  const far = await page.evaluate(async () => { const from = {lat: 59.33, lon: 18.06}, pool = tripPool(from, 14, 6, 7), ps = [from, ...pool];
    // Road times as OSRM gave them on 2026-12-20: Nagu 1,855 km (round by Haparanda), Kraków 2,015 km; the rest 1.25 x the line at 80 km/h.
    const real = {nagu: [1855, 87923], krakow: [2015, 75887]}, road = (a, b) => real[b.id] && a === from ? real[b.id] : real[a.id] && b === from ? real[a.id] : [hav(a, b) * 1.25, hav(a, b) * 1.25 / 80 * 3600];
    legs = {ids: new Map(ps.map((p, i) => [p, i])), km: ps.map(a => ps.map(b => road(a, b)[0])), h: ps.map(a => ps.map(b => road(a, b)[1] / 3600 * VAN))};
    const t = buildTour(from, 14, 6, [], 7, null), ds = tripDays(from, t, 6); legs = null;
    return {pool: pool.length, must: pool.filter(L => sightTier(L) === 1).length, ids: t.map(x => x.L.id), h: Math.max(...ds.map(d => d.dh)), cc: [...new Set(t.map(x => countryAt(x.L.lat, x.L.lon)))]}; });
  check(far.h <= 6 + 1e-6 && !far.ids.includes('nagu') && !far.ids.includes('krakow'), '14 days from Stockholm use road times (Finland and Poland are a day or more round the sea, so not picked) and drive at most 6 h a day: ' + JSON.stringify(far));
  check(far.pool <= 49 && far.must >= 25, 'Gems close by never crowd the must-sees out of a long trip: ' + far.must + ' of ' + far.pool);
  // One way (Josef: "heading towards Denmark"): ends there, sights on the way, no day over the hours chosen.
  const oneway = await page.evaluate(async () => { const from = {lat: 59.33, lon: 18.06}, to = {lat: 55.68, lon: 12.57}, t = buildTour(from, 7, 4, [], 7, null, to), ds = tripDays(from, t, 4, to);
    return {ids: t.map(x => x.L.id), n: ds.length, h: Math.max(...ds.map(d => d.dh)), end: ds.at(-1).to === to || ds.at(-1).see.length === 0 && ds.at(-1).to === to}; });
  check(oneway.n <= 7 && oneway.ids.length >= 2 && oneway.h <= 4.4 + 1e-6 && oneway.end, '7 days from Stockholm one way to Copenhagen: sights on the way, at most 4 h a day, ends there: ' + JSON.stringify(oneway));
  // The game: the map lights up where you drove, and a choice says what it does for a quest line. Nothing is said when it adds nothing, or in simple mode.
  const game = await page.evaluate(async () => { const keep = S.checkins, o = {}; await C.photos; const at = (id, d) => ({id: 'g' + id, t: 1, key: null, lat: C.LM[id].lat, lon: C.LM[id].lon, name: 'N', cc: 'Sweden', date: addDays(today(), -d), nights: 1, km: '', spend: '', stay: 'wild'});
    const q = C.QUESTS.find(x => x.id === 'se-coast'), [a, b] = q.ids, box = document.createElement('div'); S.checkins = [at(a, 3)]; refresh(); o.one = ST.tiles.size;
    box.innerHTML = questLine([b], 'After a night here'); o.adds = box.innerText.includes(`2 of ${q.need}`) && box.querySelectorAll('.qbar i').length === 2; o.same = questLine([a], 'x') + questLine([undefined], 'x');
    S.checkins.push(at(b, 1)); refresh(); o.way = ST.tiles.size; setView('journal'); await countriesReady; await new Promise(r => setTimeout(r, 500)); o.seen = $('jMap').nextElementSibling.innerText;
    S.settings.easy = true; applyEasy(); o.easy = $('jMap').offsetParent === null; S.settings.easy = false; applyEasy(); S.checkins = keep; refresh(); setView('map'); return o; });
  check(game.one === 1 && game.way > 2 && /\d+%\s+Sweden/.test(game.seen) && game.adds && !game.same && game.easy, 'the explored map grows with the way driven, and a night says what it adds to a quest line: ' + JSON.stringify(game));
  // Been to a place (Josef: "If I have been to a place, what should happen?"): one answer on the map, in trips, quests, lists and your collection.
  const was = await page.evaluate(async () => { const kept = fetchLegs, keep = JSON.stringify([S.checkins, S.been, S.stood, S.trips, S.settings.again]), me0 = me, o = {}; me = null;
    fetchLegs = async ps => { legs = {ids: new Map(ps.map((p, i) => [p, i])), km: ps.map(a => ps.map(b => hav(a, b) * 1.25)), h: ps.map(a => ps.map(b => hav(a, b) * 1.25 / 65))}; };
    const idle = async () => { await new Promise(r => setTimeout(r, 20)); for (let i = 0; i < 150 && (!document.querySelector('.day') || document.querySelector('.busy') || !route.plan); i++) await new Promise(r => setTimeout(r, 50)); };
    const inPool = id => tripPool({lat: 59.33, lon: 18.06}, 7, 4, 7).some(L => L.id === id), night = (id, km) => S.checkins.push({id: 'n' + id, t: 1, key: null, lat: C.LM[id].lat + km / 111.2, lon: C.LM[id].lon, name: 'N', cc: 'Sweden', date: today(), nights: 1, km: '', spend: '', stay: 'wild'});
    S.been = {}; S.stood = {}; S.checkins = []; night('siljan', 1); night('falugruva', 9); refresh();
    o.near = [been('siljan'), inPool('siljan')]; o.far = [been('falugruva'), inPool('falugruva'), ST.lmSeen.has('falugruva')]; // 1 km away was a visit; 9 km away counts for the quest, but trips still offer it
    openLandmark('falugruva'); await new Promise(r => setTimeout(r, 100)); o.ask = !!sheet.querySelector('[data-ask]'); sheet.querySelector('[data-ask] [data-yes]').click(); o.yes = [been('falugruva'), inPool('falugruva'), !!$('lmStars')];
    $('lmBeen').click(); o.no = [been('falugruva'), S.been.falugruva]; closeSheet();
    me = {...C.LM.tiveden, t: Date.now()}; setBeen('tiveden'); await standBy('tiveden'); me = {lat: 40, lon: 0, t: Date.now()}; setBeen('kullaberg'); await standBy('kullaberg'); o.there = [ST.lmSeen.has('tiveden'), ST.lmSeen.has('kullaberg'), been('kullaberg')]; me = null;
    const go = async (start, b) => { S.checkins = []; S.been = b; S.stood = {}; refresh(); route = {...newTrip(), n: 6, start: addDays(today(), start), from: {name: 'Stockholm', lat: 59.33, lon: 18.06}, pick: ['stendorren', 'falugruva', 'siljan', 'tiveden']}; openRoute(); await idle(); };
    await go(5, {siljan: 1}); o.asks = !!$('tNew'); $('tKeep').click(); o.keeps = route.pick.includes('siljan') && !$('tNew'); route.must = []; openRoute(); $('tNew').click(); await idle(); o.fresh = !route.pick.includes('siljan') && route.pick.includes('stendorren');
    await go(-2, {}); document.querySelector('[data-stop=stendorren]').click(); $('sBeen').click(); await idle(); o.ticked = been('stendorren') && route.pick.length === 4 && !!document.querySelector('[data-stop=stendorren] .seen');
    await go(-30, {}); o.home = $('oSeen').children.length; $('oSeen').children[1].click(); $('oSave').click(); await idle(); o.saved = [beenIds().length, been('falugruva'), !!$('tOver')];
    openPlaces(); await new Promise(r => setTimeout(r, 400)); const n = +sheet.querySelector('[data-n]').textContent, b = sheet.querySelector('.tile:not(.on) .tick'), id = b.dataset.been; b.click(); o.tick = [+sheet.querySelector('[data-n]').textContent - n, been(id), b.getAttribute('aria-pressed')]; o.lost = Object.values(C.LM).filter(L => !landOf(L)).map(L => L.id);
    fetchLegs = kept; legs = null; route = null; [S.checkins, S.been, S.stood, S.trips, S.settings.again] = JSON.parse(keep).map(x => x ?? undefined); me = me0; save(); refresh(); refreshRoute(); closeSheet(); await new Promise(r => setTimeout(r, 300)); openRoute(); return o; });
  check(String(was.near) === 'true,false' && String(was.far) === 'false,true,true', 'a night beside a place means you have been; one 9 km away counts for the quest but trips still offer it: ' + JSON.stringify([was.near, was.far]));
  check(was.ask && String(was.yes) === 'true,false,true' && String(was.no) === 'false,0', 'the place asks "Did you see it?"; yes keeps it out of new trips and opens your stars, and it can be taken back: ' + JSON.stringify([was.yes, was.no]));
  check(String(was.there) === 'true,false,true', 'a tick on the spot counts for the quest line, a tick from home only for your places: ' + JSON.stringify(was.there));
  check(was.asks && was.keeps && was.fresh, 'a planned trip with a place seen since asks: keep it or find somewhere new: ' + JSON.stringify([was.asks, was.keeps, was.fresh]));
  check(was.ticked && was.home === 4 && String(was.saved) === '3,false,false', 'on the road a place is ticked off and stays in the trip; home again, one card saves what you saw: ' + JSON.stringify([was.ticked, was.home, was.saved]));
  check(String(was.tick) === '1,true,true', 'the collection ticks a place in one tap: ' + JSON.stringify(was.tick));
  check(!was.lost.length, 'every place, capes and islands too, is listed under its country: ' + was.lost);
  // Ferries (Josef: some crossings are short enough): Gotland's sights need a ferry of about 3 h, so they come only with long ferries on;
  // each crossing gets a note to book it, and a ferry lands on the day that drives that part of the leg.
  const boat = await page.evaluate(async () => { const from = {lat: 59.33, lon: 18.06}, ids = lf => tripPool(from, 7, 4, 7, from, lf).map(L => L.id);
    const t = [{L: C.LM.siljan, h: 4}], ds = tripDays(from, t, 4), day = ds.findIndex(d => (d.parts || []).some(([l, a, b]) => l === 1 && .5 >= a && .5 <= b));
    return {off: ids(false).includes('faro'), on: ids(true).includes('faro'), sandhamn: ids(true).includes('sandhamn'), long: ferryNote([0, 'Oskarshamn - Visby', 2.9, .5, 100]), short: ferryNote([0, 'Fårösund - Fårö', .15, .5, 10]), day, days: ds.length}; });
  check(!boat.off && boat.on && !boat.sandhamn && /Book ahead\./.test(boat.long) && /about 2\.9 h/.test(boat.long) && /turn up and go/.test(boat.short) && boat.day > 0, 'Fårö only with long ferries on, car-free Sandhamn never, every ferry has a booking note and sits on the day it is crossed: ' + JSON.stringify(boat));
  await page.goBack(); await page.waitForTimeout(400);
  await page.locator('nav button[data-v=me]').click(); await page.locator('#meOut [data-view=quests]').click(); await page.waitForTimeout(300);
  const meOn = await page.locator('nav button.on').innerText();
  await page.locator('#questsOut [data-me]').click(); await page.waitForTimeout(400);
  const backMe = await page.locator('#v-me.on').count() === 1;
  await page.locator('#meOut [data-view=quests]').click(); await page.waitForTimeout(300); await page.goBack(); await page.waitForTimeout(400);
  check(meOn.trim() === 'Me' && backMe && await page.locator('#v-me.on').count() === 1, 'Quests opens from Me, keeps Me lit, and Back (on screen or the phone) returns to Me');
  await page.locator('nav button[data-v=map]').click(); await page.waitForTimeout(400);
  check(await page.locator('#v-map.on').count() === 1 && /#map$|\/$/.test(page.url()), 'Map in the bottom bar returns to the map after going Me > Quests > Me');
  await page.locator('[data-close]').first().click().catch(() => {});
  await page.waitForTimeout(300);
  const covered = await page.evaluate(() => ['tonightBtn', 'gpsBtn', 'moreBtn'].filter(id => { const r = document.getElementById(id).getBoundingClientRect(); return !document.getElementById(id).contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }));
  check(covered.length === 0, 'main map buttons are not covered by anything ' + covered.join(', '));
  const ovn = await page.evaluate(() => [overnightOf({k: 'x1', t: 'mh', g: {amenity: 'parking', motorhome: 'yes'}}), overnightOf({k: 'x2', t: 'mh', g: {amenity: 'parking', overnight: 'yes'}}), overnightOf({k: 'x3', t: 'mh', g: {}}), overnightOf({k: 'x4', t: 'camp', g: {backcountry: 'yes'}})].join());
  check(ovn === 'unknown,yes,likely,tent', 'a car park open to motorhomes is not promised, map data alone is only likely: ' + ovn);
  // Open in December? Its own website first, then the map; a northern campsite that says nothing is asked about, never promised; of a northern motorhome place or free campsite the page says it is not known (issue #406).
  const open12 = await page.evaluate(() => { const real = Date.prototype.getMonth, web = x => ({ _web: { t: '2026-12-23', oq: 'q', ...x } }); Date.prototype.getMonth = () => 11;
    const cases = [['camp', 62, web({ all: 1 })], ['camp', 62, web({ open: [5, 9] })], ['camp', 62, { opening_hours: 'May-Sep', ...web({ all: 1 }) }], ['camp', 62, { phone: '+46 8 12 34' }], ['camp', 62, { fee: 'no' }], ['camp', 37, {}], ['mh', 62, {}], ['camp', 62, web({ shut: `${new Date().getFullYear() + 1}-04` })]];
    const out = cases.map(([t, lat, g], i) => { const p = { k: 'o' + i, t, lat, lon: 15, g }, r = openRow(p); return [openIn(p), r?.[0], r?.[2][0], r?.[4]?.includes('tel:+4681234')].join(); }); Date.prototype.getMonth = real; return out.join(' | '); });
  check(open12 === '1,Open all year,Its own website, checked, | 0,Likely closed in December. Usually open May to September,Its own website, checked,false | 1,Open all year,Its own website, checked, | -1,Winter opening: not known yet,Many campsites close for winter. Ask before you drive there.,true | ,Winter opening: not known yet,,false | ,,, | ,Winter opening: not known yet,,false | 0,Closed until April,Its own website, checked,false', 'December: open, closed or not known, with its source and the number to call: ' + open12);
  // Open in summer and again for the ski season: both count, and the page names the season it is in, or the next one.
  const twice = await page.evaluate(() => { const real = Date.prototype.getMonth, out = [6, 10, 0].map(m => { Date.prototype.getMonth = () => m; const p = { k: 'tw' + m, t: 'camp', lat: 46, lon: 11, g: { _web: { t: '2026-12-23', oq: 'q', open: [5, 9, 12, 3] } } }; return [openIn(p), openRow(p)[0]].join(); }); Date.prototype.getMonth = real; return out.join(' | '); });
  check(twice === '1,Open May to September | 0,Likely closed in November. Usually open December to March | 1,Open December to March', 'a campsite with a summer and a winter season: ' + twice);
  // A Norwegian rest area answers as its road authority does: closed for winter, or only its toilets, until the day it says; open again after it.
  const nvdb = await page.evaluate(() => { const real = Date.prototype.getMonth, at = (m, v, g = {}) => { Date.prototype.getMonth = () => m; const p = { k: 'nv' + m, t: 'rest', lat: 61, lon: 7, g: { _wc: 20, _pub: 'NO', ...g, _nvdb: { t: '2026-12-26', id: 7, ...v } } }, r = openRow(p), d = document.createElement('div'); d.innerHTML = basics(p);
      return [closedNow(p), r?.[0], r?.[2][0], /valgt:7:39/.test(r?.[4]), hasWc(p.g), d.querySelector('li.no')?.textContent, /Toilet 20 m/.test(facts(p.g, 1))].join(); };
    const out = [at(0, { cut: [1015, 501] }), at(6, { cut: [1015, 501] }), at(0, { cut: [1015, 430, 1] }), at(0, { all: 1, wc: [1015, 430, 1] }), at(6, { all: 1, wc: [1015, 430, 1] })]; Date.prototype.getMonth = real; return out.join(' | '); });
  check(nvdb === "true,Rest area closed for winter, until May,The road authority's register, checked,true,true,,true | false,,,false,true,,true | true,Rest area closed for winter,The road authority's register, checked,true,true,,true | false,Open all year,The road authority's register, checked,true,false,Toilets closed for winter,false | false,Open all year,The road authority's register, checked,true,true,,true", 'a rest area and its toilets in winter, as the road authority says: ' + nvdb);
  // A scenic route's stop says when its toilets are open, in its own page's words, before the register; a stop closed for works says only that.
  const tour = await page.evaluate(() => { const real = Date.prototype.getMonth, at = (m, v) => { Date.prototype.getMonth = () => m; const p = { k: 'to' + m, t: 'rest', lat: 61, lon: 7, g: { toilets: 'yes', _pub: 'NO', _nvdb: { t: '2026-12-26', id: 7, all: 1, wc: [1015, 430, 1] }, _tour: { t: '2026-12-27', u: 'https://example.org/', q: 'Open.', ...v } } }, r = wcRow(p);
      return [hasWc(p.g), r?.[0], r?.[2].join(' '), openRow(p)[0]].join(); };
    const out = [at(0, { wc: [1001, 504] }), at(6, { wc: [1001, 504] }), at(0, {}), at(0, { shut: '2099-06', oq: 'Closed.' }), ...[0, 6].map(m => { Date.prototype.getMonth = () => m; const p = { k: 'tl' + m, t: 'mh', lat: 59, lon: 11, g: { toilets: 'yes', _list: { t: '2026-12-27', w: 'x', u: 'https://x.org/', has: ['toilets'], all: 1, wc: [1016, 314], q: 'q' } } }, r = wcRow(p); return [hasWc(p.g), r[0], r[2].join(' ')].join(); })]; Date.prototype.getMonth = real; return out.join(' | '); });
  check(tour === "false,Toilets open May to September,Its own website, checked December 2026,Open all year | true,Toilets open May to September,Its own website, checked December 2026,Open all year | true,Toilets open all year,Its own website, checked December 2026,Open all year | true,,,Closed until June | false,Toilets open March to October,Listed by x, December 2026 | true,Toilets open March to October,Listed by x, December 2026", 'when the toilets of a scenic stop are open: ' + tour);
  // Four rest areas on Öland shut their toilets in winter, says Sweden's road authority.
  const trv = await page.evaluate(() => { const real = Date.prototype.getMonth, out = [0, 6].map(m => { Date.prototype.getMonth = () => m; const p = { k: 'tv' + m, t: 'rest', lat: 56, lon: 16, g: { toilets: 'yes', _pub: 'SE', _trv: { t: '2026-10-31', has: [], wc: [1101, 331], q: 'q' } } }, r = wcRow(p); return [hasWc(p.g), r[0], r[2].join(' '), /trafikverket/.test(r[4])].join(); }); Date.prototype.getMonth = real; return out.join(' | '); });
  check(trv === "false,Toilets open April to October,The road authority's register, checked October 2026,true | true,Toilets open April to October,The road authority's register, checked October 2026,true", 'when the toilets of a Swedish rest area are open: ' + trv);
  // A campsite whose dates we looked for and did not find says so, summer and winter; one nobody looked up stays quiet in July.
  const looked = await page.evaluate(() => { const real = Date.prototype.getMonth, at = (m, g, lat = 62) => { Date.prototype.getMonth = () => m; const r = openRow({ k: 'l' + m, t: 'camp', lat, lon: 15, g }); return r ? [r[0], r[2].join(' '), /example/.test(r[4])].join() : 'quiet'; };
    const ask = { _ask: { t: '2026-12-25', u: 'https://example.org/' } }, out = [at(6, ask), at(11, ask), at(6, { _web: { t: '2026-12-09', dog: 'yes', q: 'q' } }), at(6, {}), at(6, ask, 37), at(6, { ...ask, _list: { t: '2026-12-25', w: 'x', u: 'https://x.org/', has: [], all: 1 } })]; Date.prototype.getMonth = real; return out.join(' | '); });
  check(looked === 'Opening dates: not known yet,We looked and found no opening dates. December 2026,true | Winter opening: not known yet,Many campsites close for winter. Ask before you drive there. We looked and found no opening dates. December 2026,true | Opening dates: not known yet,We looked and found no opening dates. December 2026,false | quiet | quiet | Open all year,Listed by x, December 2026,false', 'looked for the opening dates and found none: the page says so, with the month: ' + looked);
  // A website that is gone is no longer offered anywhere on the spot page; the page says so instead.
  const gone = await page.evaluate(() => { const at = g => { const p = { k: 'gone1', t: 'camp', lat: 62, lon: 15, n: 'Gone camp', g }; POI.set('gone1', p); openPoi('gone1'); POI.delete('gone1');
      const s = document.getElementById('sheet'), out = [!!s.querySelector('a[href^="https://gone.example"]'), /no longer works.*Navigate/s.test(s.textContent), /tel|\+46 8/.test(s.textContent)].join(); closeSheet(); return out; };
    return at({ website: 'https://gone.example/', phone: '+46 8 1' }) + ' | ' + at({ website: 'https://gone.example/', phone: '+46 8 1', _gone: '2026-12-25' })
      + ' | ' + at({ website: 'https://old.example/', phone: '+46 8 1', _gone: '2026-12-25', _list: { t: '2026-12-24', w: 'x', u: 'https://gone.example/new', has: [], own: 1 } })
      + ' | ' + at({ website: 'https://gone.example/', _gone: '2026-12-25', _ok: { by: ['map', 'town'], t: '2026-12-28' } }); });
  check(gone === 'true,false,true | false,true,true | true,false,true | false,false,false', 'a dead website is not linked, and the page says so above Navigate, unless we read the place\'s new page or its tourist board still lists it: ' + gone);
  // A municipality's rule for its streets (issue #340) never stands under an answer it does not concern: where the place's own page or town takes vans, or the road authority's yes meets
  // a general camping ban, it waits in the fold "Overnight rules". It stands open where the map alone answers, by a rest area in a town that bans nights or names rest areas, and for one very spot.
  const told = await page.evaluate(() => { const l = { _list: { t: new Date().toISOString().slice(0, 10), w: 'x', u: 'https://x.se/', has: [] } }, at = (t, lat, lon, g) => { const p = { k: 'told', t, lat, lon, n: 'Told', g }; POI.set('told', p); openPoi('told'); POI.delete('told');
      const e = [...document.querySelectorAll('#sheet [data-tw]')], out = e.length !== 1 ? e.length + ' rules' : e[0].closest('.fold') ? 'fold' : 'open'; closeSheet(); return out; };
    return [at('mh', 58.98, 14.62, l), at('mh', 56.2, 12.558, l), at('rest', 58.98, 14.62, { _pub: 'SE' }), at('mh', 58.98, 14.62, {}), at('rest', 56.7215, 12.9049, { _pub: 'SE' }), at('rest', 57.5, 18.45, { _pub: 'SE' }), at('mh', 61.6632, 6.8215, l)].join(); });
  check(told === 'fold,fold,fold,open,open,open,open', 'a town\'s camping ban stands open only where it can change the answer: ' + told);
  // Ask before you drive (issue #326): one tap beside Navigate calls the place, or opens its website where no number is known. An unknown price opens to both.
  const askPlace = await page.evaluate(() => { const at = g => { POI.set('ask1', { k: 'ask1', t: 'camp', lat: 62, lon: 15, n: 'Ask camp', g }); openPoi('ask1'); POI.delete('ask1');
      const b = document.getElementById('pAsk'), n = document.querySelector('#sheet .go .wide'), side = b && b.getBoundingClientRect().top === n.getBoundingClientRect().top, price = [...document.querySelectorAll('#sheet .stay li')].find(l => /Price/.test(l.textContent)), fold = [...document.querySelectorAll('#sheet .fold')].at(-1);
      const out = [b?.textContent.trim(), b?.getAttribute('href'), side, price.querySelectorAll('a').length, fold.querySelectorAll('a[href^="tel:"]').length, /Mo-Fr|Open 08:00-22:00/.exec(fold.textContent)?.[0]].join(); closeSheet(); return out; };
    return [at({ phone: '+44 (0)1235 12;+44 7', website: 'ask.example' }), at({ website: 'ask.example', opening_hours: 'Mo-Su 08:00-22:00' }), at({ opening_hours: 'Mo-Fr 08:00-22:00' }), at({ phone: '+46 8 1', _tel: ['+46 25062310', '2026-12-28'], website: 'ask.example' })].join(' | '); });
  check(askPlace === 'Call,tel:+44123512,true,2,1, | Website,https://ask.example,true,1,0,Open 08:00-22:00 | ,,,0,0, | Call,tel:+4625062310,true,2,1,', 'a call or a website beside Navigate: ' + askPlace);
  // "May I stay?" says what the evidence is worth, and the line above it who said it and when; the two never disagree (issue #307).
  const night = await page.evaluate(() => { const t = new Date().toISOString().slice(0, 10), m = new Date().getMonth(), web = { t, pr: [250, 250, 0], pq: 'q' }, list = has => ({ t, w: 'x', u: 'https://x.org/', has, all: 1 }), shut = { ...web, open: [(m + 3) % 12 + 1, (m + 7) % 12 + 1], oq: 'q' };
    const at = (g, k = 'camp', src = 'osm') => { const d = document.createElement('div'); d.innerHTML = stayTop({ k: 'n1', t: k, lat: 40, lon: 15, g, src }); const li = d.querySelector('.stay li'); return `${d.querySelector('p').textContent.replace(/@|[A-Z][a-z]+ 20\d\d$/, 'now')} > ${li.querySelector('i').textContent}${li.querySelector('b').textContent}`; };
    const ok = (...by) => ({ _ok: { by, t } });
    return [at({ _web: web, ...ok('map', 'site') }), at({ _list: list([]), ...ok('map', 'town') }, 'mh'), at({ _list: list([]), ...ok('site', 'town') }), at({ _list: list(['charge']), charge: '200 SEK', ...ok('map', 'town') }), at({ check_date: t, ...ok('map', 'person') }), at({ _pub: 'NO', ...ok('map', 'road') }, 'rest'), at({}), at({ _web: shut, ...ok('map', 'site') }).split(' > ')[1].slice(0, 13)]; });
  check(night.join(' | ') === 'Verified · OpenStreetMap, its own website · now > Vans can stay the night | Verified · OpenStreetMap, the town or tourist board · now > Vans can stay the night | Verified · its own website, the town or tourist board · now > Overnight likely | Verified · OpenStreetMap, the town or tourist board · now > Vans can stay the night | Verified · OpenStreetMap, someone who was there · now > Overnight likely | Verified · OpenStreetMap, the road authority · now > A night is fine unless signed | Not verified yet: only you see it > Overnight likely | Likely closed', 'may I stay, and who says so: ' + night.join(' | '));
  // The map's own word for vans is a yes only at a verified place (issue #366): a motorhome place there, or a campsite tagged for motorhomes or caravans. Not where power is all it says, a directory's label, a "no", or a town that speaks of parking.
  const vans = await page.evaluate(() => { const t = new Date().toISOString().slice(0, 10), _ok = { by: ['map', 'site'], t }, say = (k, g, src = 'osm') => { const [a, , by] = nightSay({ k: 'n2', t: k, lat: 40, lon: 15, g, src }); return a + ' (' + by.join(' ') + ')'; };
    return [say('mh', { _ok }), say('camp', { _ok, caravans: 'yes' }), say('camp', { _ok, motorhome: 'designated', _reg: { w: 'x', t } }), say('mh', {}), say('camp', { _ok, power_supply: 'yes' }), say('mh', { _ok }, 'ov'), say('camp', { _ok, caravans: 'yes', motorhome: 'no' }), say('mh', { _ok, _list: { t, w: 'x', u: 'https://x.org/', has: [], park: 1 } }), say('camp', { _ok, _pass: '275 SEK' })].map(x => x.replace(/ \((?!Motorhome|OpenStreetMap).*/, '')).join(' | '); });
  check(vans === 'Vans can stay the night (Motorhome area on the map) | Vans can stay the night (OpenStreetMap) | Vans can stay the night (OpenStreetMap) | Overnight likely (Motorhome area on the map) | Overnight likely | Overnight likely (Motorhome area on the map) | Overnight likely | Overnight likely | Vans can stay the night', 'a verified place the map or its own website says takes vans says so, and names the map: ' + vans);
  // No chip shows a tag of the map as it stands (issue #304): it is said in plain words or left out.
  const chips = await page.evaluate(() => { const say = (g, stay) => { const d = document.createElement('div'); d.innerHTML = facts(g, stay); return [...d.children].map(x => x.textContent).join(); }, keys = ['internet_access', 'shower', 'toilets', 'drinking_water', 'power_supply', 'sanitary_dump_station', 'dog', 'motorhome', 'caravans', 'tents', 'fireplace', 'bin', 'wheelchair', 'camp_site', 'capacity', 'capacity:caravans', 'maxstay', 'seasonal', 'charge'], raw = Object.fromEntries(keys.map(k => [k, 'raw_tag']));
    return [say({ internet_access: 'wlan', shower: 'hot', drinking_water: 'boil', maxstay: '72h', capacity: '12' }, true), say({ internet_access: 'no', maxstay: 'no', at: 'mh', capacity: '0' }, true), ['1 week', '120 min', '1 night', '3 hours', 'unlimited'].map(maxStay).join('/'), say({ ...raw, _wc: null }, false), say(raw, true)].join(' | '); });
  check(chips === 'Showers,Wi-Fi,12 places,Max stay 72 hours,Boil the water first | Wi-Fi: no | 7 days/2 hours/1 night/3 hours/ | Seasonal | Seasonal', 'chips in plain words: ' + chips);
  // What a night costs, from its own website: the amount, its sentence, and the year when the list is an old one; a traveller's own answer wins.
  const cost = await page.evaluate(() => { const y = new Date().getFullYear(), w = (...pr) => ({ fee: 'yes', _web: { t: '2026-12-24', pr, pq: 'q' } });
    const say = g => { const p = { k: 'w1', t: 'camp', lat: 62, lon: 15, g }, d = document.createElement('div'); d.innerHTML = stayTop(p); return [...d.querySelectorAll('.stay b')].map(b => b.closest('li')).map(x => x.querySelector('b').textContent + (x.textContent.includes('"q"') ? ' "q"' : '')).find(x => /^(Paid|Voluntary)/.test(x)) + ' / ' + feeTag(p).replace(/<[^>]+>/g, ''); };
    const out = [say(w(250, 350, y)), say(w(300, 0, 0)), say(w(200, 200, y - 1)), say({ fee: 'yes' }), say({ _web: { t: '2026-12-24', pr: [240, 300, y], pq: 'q', cu: 'DKK', two: 1 } })]; out.push(say({ fee: 'yes', charge: '125–150 SEK', _list: { t: '2026-12-24', w: 'x.se', own: 1, has: ['charge'] } })); out.push(say({ fee: 'donation', charge: '100 SEK' })); S.reports.w1 = [{ t: Date.now(), date: '2026-12-24', price: 'paid', amount: '90 SEK' }]; out.push(say(w(250, 350, y))); delete S.reports.w1; return out.join(' | ').replace(y - 1, 'last year'); });
  check(cost === 'Paid: 250–350 SEK a night "q" / 250–350 SEK | Paid: from 300 SEK a night "q" / from 300 SEK | Paid: 200 SEK a night (last year) "q" / 200 SEK | Paid / Paid | Paid: 240–300 DKK a night for two adults "q" / 240–300 DKK | Paid: 125–150 SEK / 125–150 SEK | Voluntary fee 100 SEK / Voluntary fee | Paid: 90 SEK / Paid', 'what a night costs, from its own website: ' + cost);
  // A campsite whose own pages print no price says it shows when you book, with its words and the link; an amount or a free night anyone knows wins.
  const book = await page.evaluate(() => { const _book = { t: '2026-12-25', u: 'https://book.example/', q: 'q' };
    return [{ _book }, { fee: 'yes', _book }, { fee: 'no', _book }, { fee: 'yes', charge: '200 SEK', _book }, { _book, _web: { t: '2026-12-24', pr: [250, 250, 0], pq: 'q' } }].map(g => { const d = document.createElement('div'); d.innerHTML = stayTop({ k: 'b1', t: 'camp', lat: 62, lon: 15, g }); const l = [...d.querySelectorAll('.stay > li')].find(x => /^(Price|Paid|Free)/.test(x.querySelector('b')?.textContent)); return l.querySelector('b').textContent + (l.querySelector('a[href^="https://book.example"]') ? ' "q" +link' : ''); }).join(' | '); });
  check(book === 'Price: shown when you book "q" +link | Price: shown when you book "q" +link | Free | Paid: 200 SEK | Paid: 250 SEK a night', 'a price only the booking shows: ' + book);
  // First Camp's pass: a small line below the price, only on days it covers, and never the price itself (list, filter).
  const pass = await page.evaluate(() => { const D = Date, at = (t, g, f) => { window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(t + 'T12:00'); } static now() { return +new D(t + 'T12:00'); } }; try { return f({ k: 'p1', t: 'camp', lat: 58, lon: 14, g: { _pass: '275 SEK', _book: { t: '2026-12-25', u: 'https://book.example/' }, ...g } }); } finally { window.Date = D; } };
    const line = p => { const d = document.createElement('div'); d.innerHTML = stayTop(p); return d.querySelector('.stay b small')?.textContent || '-'; };
    return ['2026-12-31', '2027-01-01', '2027-03-28', '2027-06-25', '2027-07-04', '2027-07-05', '2027-08-15', '2027-08-16', '2028-01-01'].map(t => at(t, {}, line)).concat(at('2027-02-01', { _list: { t: '2026-12-27', w: 'x', has: [], open: [5, 9] } }, line), at('2027-02-01', {}, feeTag) || 'no tag', at('2027-02-01', {}, p => TFILTERS.find(x => x[0] === 'cheap')[2](p.g, p)) ? 'cheap' : 'not cheap').join(' | '); });
  const on = "275 SEK with First Camp's motorhome pass"; check(pass === ['-', on, '-', '-', on, '-', '-', on, '-', '-', 'no tag', 'not cheap'].join(' | '), "First Camp's pass price: " + pass);
  // "Max 30 €" keeps free nights and those a website, or a map entry under two years old, asks less for, in its own money; a price nobody knows is left out.
  const cheap = await page.evaluate(() => { const f = TFILTERS.find(x => x[0] === 'cheap')[2], w = (cu, lo) => ({ _web: { t: '2026-12-24', pr: [lo, lo, 0], pq: 'q', cu } }), l = charge => ({ fee: 'yes', charge, _list: { t: '2026-12-24', w: 'x', has: ['charge'] } }), m = (charge, days) => ({ fee: 'yes', charge, _ed: new Date(Date.now() - days * 864e5).toISOString().slice(0, 10) });
    return [{ fee: 'no' }, w(undefined, 250), w('NOK', 400), w('DKK', 200), w('DKK', 320), w('EUR', 25), w('EUR', 34), { fee: 'yes' }, l('250–460 SEK'), l('500 SEK'), l('200 SEK (2024)'), m('200 SEK', 300), m('27.50 EUR', 300), m('200 SEK', 900), m('20 SEK/person', 300)].map((g, i) => +!!f(g, { k: 'c9' + i, t: 'camp', lat: 62, lon: 15, g })).join(''); });
  check(cheap === '110101001001100', 'the price filter: ' + cheap);
  // Top spot = 3 independent sources agree, one a traveller who stayed; a recent "no" or quiet under 3 cancels it.
  const top = await page.evaluate(() => { const d = new Date().toISOString(), y = d.slice(0, 10), r = (dv, ov = 'yes', q = 0) => ({device: dv, overnight: ov, quiet: q, created_at: d});
    const cases = [['c1', {_reg: {t: y}, _web: {t: y}}, [r('a')]], ['c2', {_reg: {t: y}, _web: {t: y}}, []], ['c3', {}, [r('a'), r('b'), r('c')]], ['c4', {_reg: {t: y}}, [r('a'), r('b'), r('c', 'no')]], ['c5', {}, [r('a', 'yes', 2), r('b', 'yes', 2), r('c', 'yes', 2)]], ['c6', {}, [r('a'), r('a'), r('a')]]];
    const out = cases.map(([k, g, rs]) => { COMM.reports.set(k, rs); const v = isTop({k, t: 'camp', g}) ? 1 : 0; COMM.reports.delete(k); return v; }); return out.join(); });
  check(top === '1,0,1,0,0,0', `top spots need three agreeing sources incl. a traveller (got ${top})`);
  // Trust: a place is never scored "better than N% of spots"; the map's facts are labelled as map data.
  const honest = await page.evaluate(() => [scoreBox({k: 'x6', t: 'camp', q: 97, g: {toilets: 'yes', shower: 'yes', drinking_water: 'yes', website: 'x'}}), scoreBox({k: 'x7', t: 'camp', q: 90, g: {}})].join('|'));
  check(/^<p[^>]*><b>From the map:<\/b> <span>good facilities<\/span>, <span>website or phone listed<\/span><\/p>\|$/.test(honest) && !/better than|score/i.test(await page.locator('#sheet').innerText()), 'no spot is scored against others, map facts are labelled: ' + honest);
  if (name === 'Pixel 5') {
    await page.locator('#moreBtn').click(); check(await page.locator('#filters button').count() === await page.evaluate(() => C.GROUPS.length) && await page.locator('#dial > button, #dial .tools button').count() <= 4, 'the map menu: the kinds of place we have, three tools');
    await page.locator('#filters button').first().click(); await page.waitForTimeout(300); check(await page.locator('#moreBtn.on').count() === 1, 'a dot on the button says the map is filtered');
    // With Sleep off, every other kind of place shows from any distance; beside Sleep, turning one on says to zoom in.
    const was = await page.evaluate(() => { const c = map.getCenter(), z = map.getZoom(); map.jumpTo({center: [18.03, 59.32], zoom: 7.3}); return [c.lng, c.lat, z]; });
    const only = g => page.evaluate(g => { for (const b of document.querySelectorAll('#filters [aria-pressed=true]')) document.querySelector(`#filters [data-g=${b.dataset.g}]`).click(); document.querySelector(`#filters [data-g=${g}]`).click(); }, g);
    const bubbles = g => page.waitForFunction(g => map.queryRenderedFeatures({layers: ['clusters', 'ov-pts']}).some(f => f.properties.t === g), g === 'extra' ? 'sauna' : g, {timeout: 8000}).then(() => true, () => false), bare = [];
    for (const g of (await page.evaluate(() => C.GROUPS.map(x => x[0]))).slice(1)) { await only(g); await page.waitForFunction(g => FAR[g], g); if (!await bubbles(g)) bare.push(g); await page.evaluate(g => { const [lon, lat] = [...FAR[g]].sort((a, b) => b[2] - a[2])[0]; map.jumpTo({center: [lon, lat], zoom: 9.6}); }, g); if (!await bubbles(g)) bare.push(g + ' closer'); await page.evaluate(() => map.jumpTo({center: [18.03, 59.32], zoom: 7.3})); }
    check(!bare.length, 'every kind of place shows on the zoomed-out map: ' + (bare.join() || 'all of them'));
    await only('sleep'); await page.locator('#filters [data-g=wc]').click(); check(/Zoom in to see these/.test(await page.locator('#toasts').innerText()), 'a kind that needs a closer look says so'); await page.locator('#filters [data-g=wc]').click(); await page.locator('#filters [data-g=water]').click();
    await page.evaluate(([lon, lat, z]) => map.jumpTo({center: [lon, lat], zoom: z}), was); check(await page.locator('#moreBtn.on').count() === 0, 'back to the usual kinds, the dot is gone');
    const kinds = f => page.evaluate(f => { const o = loadStateFrom({filters: f}).filters; return Object.keys(o).filter(k => o[k]).join(); }, f);
    check(await kinds({sleep: false, water: false, extra: true}) === 'sleep,water' && await kinds({sleep: false, water: false, wc: true, extra: true}) === 'wc', 'a kind saved on that no longer has a button is switched off, and never leaves an empty map');
    await page.locator('#dialX').click(); await page.waitForTimeout(400);
    await page.locator('#moreBtn').click(); await page.locator('nav [data-v=journal]').click(); await page.waitForTimeout(500); check(await page.locator('#v-journal.on').count() === 1 && !await page.locator('#dial.open').count(), 'a tab tapped with the menu open opens at once'); await page.locator('nav [data-v=map]').click(); await page.waitForTimeout(400);
  }
  const reg = await page.evaluate(() => { const p = {k: 'x5', t: 'camp', g: {_reg: {t: new Date().toISOString().slice(0, 10), s: 'es-an', w: 'Junta de Andalucía', id: 'CMA/1', c: 'camp'}}}; return [overnightInfo(p)[0], overnightInfo(p)[1].join(' '), ].join('|'); });
  check(/^likely\|On the official register \(Junta de Andalucía\), \w+ \d{4}$/.test(reg), 'a campsite on an official register likely takes a van, with the register named: ' + reg);
  // A motorhome place on a municipality's or tourist board's own page: likely, also where the map only knows a car park, with the lister, price and season it gave.
  const list = await page.evaluate(() => { const p = {k: 'x8', t: 'mh', lat: 57, lon: 17, g: {amenity: 'parking', fee: 'yes', charge: '150 SEK', _list: {t: new Date().toISOString().slice(0, 10), w: 'Ölands Turistcenter', u: 'https://x.se/', has: ['fee', 'charge'], open: [4, 9]}}};
    return [overnightInfo(p)[0], overnightInfo(p)[1].join(' '), feeInfo(p)[1][0], feeInfo(p)[2][0], openIn(p, 0), openIn(p, 6)].join('|'); });
  check(/^likely\|Listed by Ölands Turistcenter, \w+ \d{4}\|Listed by\|150 SEK\|0\|1$/.test(list), 'a place a tourist board lists likely takes a van, with the list named, its price and its season: ' + list);
  // Will it be quiet: a railway or motorway close by is loud, a main road only may be, nothing about is likely quiet, unmeasured says
  // nothing; travellers who stayed know better than the map, and a loud place counts as further away.
  const loud = await page.evaluate(() => { const at = (n, q) => { const p = {k: 'n1', t: 'mh', lat: 59, lon: 18, g: n ? {_n: n} : {}}; if (q) COMM.reports.set('n1', [{device: 'a', id: 'a', overnight: 'yes', quiet: q, created_at: new Date().toISOString()}]);
    const v = [noiseOf(p)?.lvl ?? '-', nightK(p), noiseTag(p, 1), noiseRow(p)?.[0] || ''].join('/'); COMM.reports.delete('n1'); return v; };
    return [at([80, 0, 20]), at([0, 900, 20]), at([0, 0, 0]), at([0, 0, 400]), at(null), at([80, 0, 0], 5), at([0, 0, 0], 1)].join(' | '); });
  check(loud === '2/10/railway 80 m away/Railway about 80 m away | 1/3/main road 20 m away/Main road about 20 m away | 0/0/likely quiet/Likely quiet | 0/0/likely quiet/Likely quiet | -/0// | 0/0/quiet nights/Quiet nights | 2/10/noisy nights/Noisy nights', 'noise at night is told by distance, then by who stayed: ' + loud);
  // A place without a name says its road and side, or the lake it is at; a name of its own always wins.
  const named = await page.evaluate(() => [['', {_near: 'Uppsala', _at: '70', _way: 's'}], ['', {_near: 'Umeå', _at: 'E4'}], ['', {_near: 'Särna', _at: 'Drevsjön'}], ['', {}], ['Tönnebro', {_near: 'Gävle'}]]
    .map(([n, g]) => { const e = document.createElement('p'); e.innerHTML = nameHtml({t: 'rest', n, g}); return e.textContent; }).join(' | '));
  check(named === 'Rest stop near Uppsala · Road 70 southbound | Rest stop near Umeå · E4 | Rest stop near Särna · Drevsjön | Rest stop | Tönnebro', 'a place without a name says where it is: ' + named);
  // Free nights: a Swedish rastplats on a state road is likely OK by Trafikverket's 24 h rule and free; one on a path or a town street, and the same rest area in Spain stays unknown.
  const rest = await page.evaluate(() => { const se = {k: 'r1', t: 'rest', lat: 59.3, lon: 18.1, g: {_wc: 60, _pub: 'SE'}}, off = {k: 'r3', t: 'rest', lat: 59.3, lon: 18.1, g: {}}, es = {k: 'r2', t: 'rest', lat: 40.4, lon: -3.5, g: {_pub: 1}};
    return [overnightInfo(se)[0], overnightInfo(se)[1].join(' '), feeInfo(se)[0], overnightOf(off), feeInfo(off)[0] || '-', overnightOf(es)].join('|'); });
  check(rest === 'likely|Rest area rule: Trafikverket, up to 24 h unless signed; meant for short stops|free|unknown|-|unknown', 'a Swedish rest area on a state road is likely OK by the official rule and free, others stay unknown: ' + rest);
  // Denmark's own words: sleeping in a parked van is allowed; a posted stay of a few hours or minutes means no night anywhere.
  const dk = await page.evaluate(() => [{k: 'r4', t: 'rest', lat: 56.49, lon: 9.43, g: {_pub: 'DK'}}, {k: 'r5', t: 'rest', lat: 56.49, lon: 9.43, g: {_pub: 'DK', maxstay: '3 hours'}}, {k: 'r6', t: 'mh', lat: 59.3, lon: 18.1, g: {maxstay: '15 minutes'}}, {k: 'r7', t: 'mh', lat: 59.3, lon: 18.1, g: {maxstay: '24 hours'}}]
    .map(p => overnightInfo(p).flat().join(' ')).join(' | '));
  check(dk === 'likely Rest area rule: Plan- og Landdistriktsstyrelsen, sleeping in a parked van is allowed unless signed | day OpenStreetMap | day OpenStreetMap | likely Motorhome area on the map', 'a Danish main-road rest area is likely by the Danish rule, a stay of hours or minutes is day only: ' + dk);
  // Finland: the motoring club's words, by the country the data names: on the Finnish bank of the Tana the app's own outline says Norway.
  const fi = await page.evaluate(() => [{_pub: 'FI'}, {_pub: 'FI', maxstay: '2 hours'}, {}].map(g => { const p = {k: 'f', t: 'rest', lat: 69.5687, lon: 25.9261, g}; return [...overnightInfo(p).flat(), feeInfo(p)[0]].join(' '); }).join(' | '));
  check(fi === 'likely Rest area rule: Autoliitto, the Finnish motoring club: evening to morning is fine unless signed; meant for short stops free | day OpenStreetMap  | unknown Not known yet ', 'a Finnish main-road rest area is likely by the Finnish rule, unless its car park has a limit of hours: ' + fi);
  // Norway: half an hour at Stegastein is no night, and on Lofoten's E10, the Atlantic Road, by Kjerag and at five more car parks a night is never promised, nor in a car park the municipality closes at night; elsewhere it still is.
  const no = await page.evaluate(() => [[60.9082, 7.213], [67.9619, 13.1515], [68.3161, 14.716], [63.0184, 7.3647], [59.0498, 6.6565], [60.4253, 7.2338], [60.3702, 6.108], [62.2334, 9.5312], [62.9897, 7.8826], [61.5109, 6.1563], [60.3688, 7.5211], [68.2439, 14.6074], [68.1993, 13.5325], [71.1687, 25.7803], [58.4335, 8.826], [61.0436, 7.7959]].map(([lat, lon]) => { const p = {k: 'n' + lat, t: 'rest', lat, lon, g: {_pub: 'NO'}}; return [overnightOf(p), ruleFor(p)?.[0], feeInfo(p)[0]].join('/'); }).join(' | '));
  check(no === 'day/Stegastein/ | unknown/Moskenes/free | unknown/Austnesfjorden/free | unknown/Atlantic Ocean Road/free | unknown/Kjerag/free | unknown/Vøringsfossen/free | unknown/Steinsdalsfossen/free | unknown/Tverrfjellet, Hjerkinn/free | unknown/Skjevlingsneset/free | unknown/Svidalsneset/free | day/Tråastølen/ | day/Stranda under fjellet, Vågan/ | day/Hauklandstranda/ | day/Nordkapp/ | day/Hove, Tromøy/ | likely//free', 'Norwegian rest areas with a limit never promise a night: ' + no);
  // Swedish municipalities' and national parks' own rules: a night ban makes a car park day only, a ban on camping is told but never read as a
  // ban on sleeping, a park's ban also covers its motorhome bays, and no rule crosses its border (Haparanda's stops before Tornio in Finland, 1 km on) or shows on a campsite.
  const own = await page.evaluate(() => { const at = (t, lat, lon, amenity) => { const p = {k: 't' + lat, t, lat, lon, g: amenity ? {amenity} : {}}, [ov, by] = overnightInfo(p); return [ov, by.at(-1), ruleFor(p)?.[0] || '-'].join('/'); };
    return [at('mh', 58.7162, 14.5941), at('mh', 56.2, 12.558, 'parking'), at('mh', 62.93, 17.78, 'parking'), at('camp', 62.93, 17.78), at('mh', 57, 13.238, 'parking'), at('mh', 65.848, 24.15, 'parking'), at('mh', 36.8167, -2.1494)].join(' | '); });
  check(own === 'day/Tiveden National Park/Tiveden National Park | day/Höganäs/Höganäs | unknown/Kramfors/Kramfors | likely/Campsite on the map/- | day/Hylte/Hylte | unknown/Not known yet/- | likely/Motorhome area on the map/Cabo de Gata-Níjar Natural Park', 'local rules answer inside their own border only: ' + own);
  // The road authority's 24 h rule stands alone until a town bans nights in public places, roads included: then it is unknown and says why, with the town's rule open below (#401).
  // A town that names rest areas, or a park, closes them.
  const both = await page.evaluate(() => [[56.7215, 12.9049], [55.557, 14.35], [58.7162, 14.5941]].map(([lat, lon]) => { const p = {k: 'b' + lat, t: 'rest', lat, lon, g: {_pub: 'SE'}}; return [overnightOf(p), ruleFor(p)?.[0], nightSay(p)[0], ruleShut(p, ruleFor(p))].join('/'); }).join(' | '));
  check(both === 'unknown/Halmstad/The rules disagree on nights/false | day/Simrishamn/Day parking only/false | day/Tiveden National Park/Day parking only/false', 'a rest area on a state road promises no night where the town bans them: ' + both);
  // Denmark: Aarhus and Kalundborg make no exception for rest areas, Bornholm limits camping only, a rule for towns alone (Norddjurs) does not close a rest area
  // in the country, Møns Klint bans nights in its own car park (so the sight says it), and the harbour's motorhome place stays a place for the night.
  const da = await page.evaluate(() => { const at = (t, lat, lon, g) => { const p = {k: 'd' + lat, t, lat, lon, g}; return [overnightOf(p), townAt(p)?.[0]].join('/'); };
    return [at('rest', 56.1629, 10.2039, {_pub: 'DK'}), at('rest', 55.5606, 11.3135, {_pub: 'DK'}), at('rest', 55.1, 14.9, {_pub: 'DK'}), at('rest', 56.3886, 10.9038, {}), at('mh', 54.9642, 12.5522, {amenity: 'parking'}), at('mh', 55.18734, 14.7046, {_list: {w: 'x', t: '2026-12', has: []}})].join(' | '); });
  check(da === 'day/Aarhus | day/Kalundborg | likely/Bornholm | unknown/Norddjurs | day/Møns Klint | likely/Bornholm', 'Danish towns\' own rules answer as their words say: ' + da);
  // Medals only from travellers' ratings: five raters or more (one each, latest wins), gold 4.5+, silver 4+, bronze 3.5+.
  const medals = await page.evaluate(() => { const d = new Date().toISOString(), g = (sight, ...st) => st.map((stars, i) => ({id: sight + i, sight, stars, device: 'd' + i, created_at: d}));
    COMM.grades = [...g('siljan', 5, 5, 4, 5, 5), ...g('tiveden', 4, 4, 5, 4, 4), ...g('smogen', 5, 5, 5, 5), ...g('kullaberg', 3, 4, 3, 4, 4), {id: 'z', sight: 'smogen', stars: 1, device: 'd0', created_at: d}];
    const r = ['siljan', 'tiveden', 'smogen', 'kullaberg'].map(id => medalOf(id)?.name || '-').join(); COMM.grades = []; return r; });
  check(medals === 'Gold,Silver,-,Bronze', 'gold, silver and bronze come only from five or more travellers\' ratings: ' + medals);
  // Calm map: search, its one button, one main action and your location. Everything else is one tap away.
  const onMap = await page.evaluate(() => [...document.querySelectorAll('.app button, .app input')].filter(b => b.checkVisibility({visibilityProperty: true}) && !b.closest('nav, .maplibregl-map, #sheet')).map(b => b.id).sort().join());
  check(onMap === 'gpsBtn,moreBtn,q,tonightBtn', 'the map carries four controls, no more: ' + onMap);
  // The trip form stays where it is: choosing a place or an option never throws the traveller back to the top.
  await page.locator('#routeBtn').click(); await page.locator('#rmore summary').click();
  const jumps = [], at = () => page.locator('#sheet').evaluate(e => Math.round(e.scrollTop));
  await page.locator('#sheet').evaluate(e => e.scrollTo(0, 200)); const y0 = await at();
  for (const sel of ['#rday [data-v="6"]', '#rlike [data-v=l]', '#rlf [data-v="1"]', '#rday [data-v="4"]', '#rlike [data-v=l]', '#rlf [data-v="0"]']) { await page.locator(sel).evaluate(b => b.click()); if (await at() !== y0) jumps.push(sel); }
  check(y0 > 0 && !jumps.length && await page.locator('#rmore').evaluate(d => d.open), `the trip form keeps its place on every choice (at ${y0}) ` + jumps.join(', '));
  await page.locator('[data-place=to]').evaluate(b => b.click()); await page.waitForTimeout(200); await page.goBack(); await page.waitForTimeout(400);
  check(await page.locator('.way').count() === 1 && await at() === y0, 'back from choosing a place returns to the form where it was');
  await page.locator('#rmore summary').click(); await page.locator('#sheet .top .x').click(); await page.waitForTimeout(400);
  // phone feel: Android back closes the sheet, a swipe down closes it too
  await page.locator('#tonightBtn').click(); await page.waitForSelector('#sheet.on');
  await page.goBack(); await page.waitForTimeout(300);
  check(!(await page.locator('#sheet.on').count()) && page.url().startsWith(BASE), 'back button closes the sheet and stays in the app');
  await page.locator('#tonightBtn').click(); await page.waitForSelector('#sheet.on');
  await page.evaluate(() => { const el = document.getElementById('sheet'), r = el.getBoundingClientRect(), t = y => [new Touch({identifier: 1, target: el, clientX: r.x + 100, clientY: y})];
    el.dispatchEvent(new TouchEvent('touchstart', {touches: t(r.y + 20), bubbles: true})); el.dispatchEvent(new TouchEvent('touchmove', {touches: t(r.y + 220), bubbles: true})); el.dispatchEvent(new TouchEvent('touchend', {touches: [], bubbles: true})); });
  await page.waitForTimeout(300);
  check(!(await page.locator('#sheet.on').count()), 'swiping the sheet down closes it');
  const sent = page.waitForRequest(r => /metrics|\/api\/m$/.test(r.url()) && r.method() === 'POST', { timeout: 3000 }).catch(() => null);
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  const tally = JSON.parse((await sent)?.postData() || '{}');
  check(tally.k === 'u' && tally.n === 1 && tally.u === 'new' && tally.e?.oNear === 1 && !/device|lat|lon/.test(JSON.stringify(tally)), 'leaving the app sends one anonymous tally of taps, with no id or position');
  check(page.errors.length === 0, 'no script errors ' + page.errors.join(' | '));
  await ctx.close();
}

BASE = BASE.replace('8765', '8766');
console.log('Finding your way like a native app');
{
  const { ctx, page } = await open(browser, PHONES['Pixel 5']);
  await page.locator('#oNear').click();
  const rows = page.locator('#sheet [data-k]'); await rows.first().waitFor({ timeout: 10000 });
  await page.locator('#tfil [data-f=power]').click(); await page.waitForTimeout(300);
  const before = await page.locator('#sheet .list').innerText();
  await page.locator('#sheet [data-k]').first().click(); await page.waitForTimeout(600);
  check(await page.locator('#sheet [data-back]').count() === 1 && /Navigate/.test(await page.locator('#sheet').innerText()), 'a spot opened from the list has a Back button');
  await page.locator('#sheet [data-back]').click(); await page.waitForTimeout(400);
  check(await page.locator('#sheet .list').innerText() === before && await page.locator('#tfil [data-f=power][aria-pressed=true]').count() === 1, 'Back returns to the same list with its filters');
  await page.locator('#sheet [data-k]').first().click(); await page.waitForTimeout(600);
  await page.goBack(); await page.waitForTimeout(400);
  check(await page.locator('#sheet.on .list').count() === 1, "the phone's back button also returns from a spot to the list");
  await page.goBack(); await page.waitForTimeout(400);
  check(await page.locator('#sheet.on').count() === 0 && page.url().startsWith(BASE), 'the next back closes the list and stays in the app');
  await page.locator('nav button[data-v=journal]').click(); await page.waitForTimeout(300);
  await page.goBack(); await page.waitForTimeout(400);
  check(page.url().startsWith(BASE) && await page.locator('#v-map.on').count() === 1, "back from a tab returns to the map instead of closing the app");
  // Back closes whatever is on top and never leaves the app: the More menu, "tap the map to place it", search results,
  // and a form opened from a spot returns to that spot (after saving too, with no stale copy left beneath it).
  const inApp = () => page.url().startsWith(BASE) && page.evaluate(() => !!document.getElementById('map')).catch(() => false);
  await page.locator('#moreBtn').click(); await page.goBack(); await page.waitForTimeout(400);
  check(await inApp() && !(await page.locator('#dial.open').count()), 'back folds the More menu away and stays in the app');
  await page.locator('#moreBtn').click(); await page.locator('#addBtn').click(); await page.waitForTimeout(300); await page.goBack(); await page.waitForTimeout(400);
  check(await inApp() && await page.locator('#pickHint').isHidden(), 'back cancels "tap the map to place it" and stays in the app');
  // Every choice on the add-spot form is kept: Quiet and Flat used to be thrown away on save.
  await page.locator('#moreBtn').click(); await page.locator('#addBtn').click(); await page.waitForTimeout(300);
  await page.mouse.click(...await page.evaluate(() => [innerWidth / 2, innerHeight / 3])); await page.locator('#aN').fill('Smoke test lay-by');
  for (const v of ['Quiet', 'Flat']) await page.locator(`#aH [data-v=${v}]`).click();
  await page.locator('#aSave').click(); await page.waitForTimeout(600);
  check(await page.evaluate(() => { const g = S.added.at(-1)?.g || {}; return g.quiet === 'yes' && g.flat === 'yes'; }) && await page.locator('#sheet .facts .yes', { hasText: 'Flat' }).count() === 1, 'a new spot keeps Quiet and Flat and shows them');
  await page.evaluate(() => { S.added.pop(); save(); refresh(); closeSheet(); });
  await page.locator('#q').fill('Sto'); await page.waitForTimeout(300); await page.goBack(); await page.waitForTimeout(400);
  check(await inApp() && await page.locator('#qres').isHidden(), 'back closes search results and stays in the app');
  await page.locator('#q').fill(''); await page.locator('#tonightBtn').click(); await page.locator('#sheet .list [data-k]').first().click(); await page.waitForTimeout(600);
  const spotName = await page.locator('#sheet h2').innerText();
  await page.locator('#pVerify').click(); await page.waitForTimeout(500); await page.goBack(); await page.waitForTimeout(400);
  check(await page.locator('#sheet h2').innerText() === spotName && await page.locator('#pVerify').count() === 1, 'back from Verify returns to the spot it was opened from');
  await page.locator('#pVerify').click(); await page.waitForTimeout(500); await page.locator('#sheet [data-q=overnight] [data-v=yes]').click(); await page.locator('#vSave').click(); await page.waitForTimeout(600);
  await page.goBack(); await page.waitForTimeout(400);
  check(await page.locator('#sheet.on .list').count() === 1, 'after sending a verification, back returns to the list, not to the same spot again');
  await page.goBack(); await page.waitForTimeout(400);
  check(await inApp() && !(await page.locator('#sheet.on').count()), 'and the next back closes the list, still in the app');
  // Search any town: Photon through our server, faked here.
  await ctx.route(/\/api\/geo\?/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ features: [{ properties: { name: 'Guia', state: 'Faro', country: 'Portugal', type: 'city' }, geometry: { coordinates: [-8.30, 37.13] } }] }) }));
  await page.locator('#q').fill('Guia'); await page.locator('#qres button').first().waitFor({ timeout: 5000 });
  check(/Guia, Faro, Portugal/.test(await page.locator('#qres').innerText()), 'searching a town lists it');
  await page.locator('#qres button').first().click();
  await page.locator('#sheet .list [data-k]').first().waitFor({ timeout: 10000 });
  check(/Sleep spots near Guia/.test(await page.locator('#sheet h2').innerText()) && await page.locator('#qres').isHidden() && !page.errors.length, 'picking it lists sleep spots near that town ' + page.errors.join(' '));
  // Ask in plain words: filters, a radius and a town from one sentence; the town found by its name too.
  await page.goBack(); await page.waitForTimeout(400);
  await page.locator('#q').fill('free spot near Guia with water, dogs ok, 30 km'); await page.locator('#qres button:has-text("30 km")').first().waitFor({ timeout: 5000 });
  check(/Guia[\s\S]*Free · Dogs OK · Water · 30 km/.test(await page.locator('#qres').innerText()), 'a plain-words ask shows the town with the filters it understood');
  await page.locator('#qres button').first().click(); await page.locator('#sheet #tfil').waitFor({ timeout: 10000 }); await page.waitForTimeout(300);
  const on = await page.locator('#tfil button.on').allInnerTexts(), sub = await page.locator('#sheet p.small.muted').first().innerText();
  check(on.join() === 'Free,Water,Dogs OK' && /within 30 km/.test(sub) && /near Guia/.test(await page.locator('#sheet h2').innerText()), 'picking it opens that town with Free, Water and Dogs OK on, within 30 km ' + on + ' / ' + sub);
  await page.locator('#sheet [data-close]').first().click(); await page.locator('#q').fill('dogs, showers'); await page.locator('#qres button').first().waitFor({ timeout: 5000 });
  check(/Sleep spots near (you|here)/.test(await page.locator('#qres button').first().innerText()), 'an ask with no place answers around you at once, no network needed');
  await page.locator('#q').fill('lugar tranquilo cerca de Guia'); await page.locator('#qres button:has-text("Quiet")').first().waitFor({ timeout: 5000 }); await page.locator('#qres button').first().click(); await page.locator('#pick .pk').waitFor({ timeout: 10000 }); await page.waitForTimeout(300);
  check(await page.locator('#tfil button.on').innerText() === 'Quiet' && /likely quiet/.test(await page.locator('#pick .pk').innerText()) && await page.evaluate(() => [...document.querySelectorAll('#sheet .list [data-k], #pick .pk')].every(b => noiseOf(getPoi(b.dataset.k)).lvl === 0)), 'asking for a quiet place lists only places with no railway, motorway or main road near');
  await page.evaluate(() => { tf.clear(); closeSheet(); });
  // Rows never move under the finger: our own town shows first when the place lookup is slow, places only join below it.
  await ctx.route(/\/api\/geo\?/, async r => { await new Promise(s => setTimeout(s, 2200)); r.fulfill({ contentType: 'application/json', body: JSON.stringify({ features: [
    { properties: { name: 'Roquetas de Mar', state: 'Andalusia', country: 'Spain', type: 'town' }, geometry: { coordinates: [-2.614, 36.765] } },
    { properties: { name: 'Roquetes', state: 'Catalonia', country: 'Spain', type: 'town' }, geometry: { coordinates: [0.5, 40.82] } }] }) }); });
  await page.evaluate(() => { window.qlog = []; new MutationObserver(() => qlog.push([...document.querySelectorAll('#qres button')].map(b => b.innerText))).observe(document.getElementById('qres'), { childList: true }); });
  await page.locator('#q').fill('Roquet'); await page.waitForFunction(() => document.querySelectorAll('#qres button').length >= 2, null, { timeout: 8000 });
  const qlog = (await page.evaluate(() => qlog)).filter(l => l.length);
  check(qlog.length >= 2 && qlog.every((l, i) => !i || qlog[i - 1].every((x, j) => l[j] === x)) && qlog.at(-1).filter(x => /Roquetas de Mar/.test(x)).length === 1 && /Local rules/.test(qlog[0][0]),
    'a slow place lookup never moves a row already on screen, and a town is listed once ' + JSON.stringify(qlog));
  { // a town picked while the last list (or the map) is still loading: the newest ask answers, from all its places
    await page.locator('#q').fill(''); await ctx.route(/data\/t\/43_-2\.json/, async r => { await new Promise(s => setTimeout(s, 900)); r.continue(); });
    const [t, n, full] = await page.evaluate(async () => { closeSheet(); tf.clear(); tbest = false; loadTile(43, -2); openTonight({lat: 37.09, lon: -8.25, name: 'Albufeira'}); await openTonight({lat: 43.4, lon: -1.6, name: 'Biarritz'}); await new Promise(r => setTimeout(r, 300));
      const n = document.querySelectorAll('#sheet [data-k]').length, t = document.querySelector('#sheet h2').innerText; await openTonight({lat: 43.4, lon: -1.6, name: 'Biarritz'}); return [t, n, document.querySelectorAll('#sheet [data-k]').length]; });
    check(/near Biarritz/.test(t) && n === full && n > 5, `the newest town asked for answers, with every place, even while the last list and the map still load (${t}, ${n} of ${full} rows)`);
  }
  await page.locator('#q').fill(''); await ctx.close();
}

console.log('Simple mode and Swedish');
{
  const { ctx, page } = await open(browser, PHONES['Small Android 320px'], { locale: 'sv-SE' });
  check(await page.evaluate(() => document.documentElement.lang) === 'sv', 'Swedish phone gets the Swedish interface');
  const sight = await page.evaluate(async () => { await need('quests'); await need('spot'); await need('play'); for (let i = 0; i < 50 && !C.WHY.sagres; i++) await new Promise(r => setTimeout(r, 100)); openLandmark('sagres'); await new Promise(r => setTimeout(r, 100)); const t = sheet.innerText, why = sheet.querySelector('.why')?.innerText; closeSheet(); return {t, why}; });
  check(sight.why?.startsWith('Solnedgång') && !/\b(away|the|and|within|Part of)\b/i.test(sight.t), 'a sight says why it is worth stopping, with no English left over: ' + sight.t.replace(/\s+/g, ' '));
  const night = await page.evaluate(async () => { const o = []; for (const id of ['gausta', 'borgund']) { openLandmark(id); await new Promise(r => setTimeout(r, 100)); const r = sheet.querySelector('[data-tw]'); o.push(r ? r.textContent + ' ' + r.nextElementSibling.href : ''); } closeSheet(); return o; });
  check(/^På dagen får du parkera husbilen vid Stavsro, men inte över natten.* https:\/\/www\.visittelemark\.no\//.test(night[0]) && !night[1], 'a sight tells the local rule for the night and its source, in Swedish, and nothing where none is known: ' + night.join(' | '));
  await page.locator('#oGo').click(); await page.locator('nav button[data-v=me]').click(); await page.locator('#meSet summary').click(); await page.locator('#sEasy').check();
  await page.waitForTimeout(500);
  check(await page.evaluate(() => document.documentElement.classList.contains('easy')), 'simple mode turns on in Settings');
  for (const v of ['me', 'map']) { await page.locator(`nav button[data-v=${v}]`).click(); check(await overflow(page) <= 0, `big text fits at 320 px on ${v}`); }
  await page.locator('nav button[data-v=me]').click();
  check(await page.locator('#meOut .xpb').first().isHidden() && await page.locator('#meOut .game').evaluateAll(es => es.every(e => !e.offsetParent)), 'simple mode hides levels, badges, season, quests and the van on Me');
  await page.locator('nav button[data-v=map]').click();
  check(page.errors.length === 0, 'no script errors ' + page.errors.join(' | '));
  await ctx.close();
}

console.log('Home-screen shortcuts');
{
  const { ctx, page } = await open(browser, PHONES['Pixel 5']);
  await page.locator('#oGo').click();
  await page.goto(BASE + '?go=tonight');
  await page.waitForSelector('#sheet.on', { timeout: 10000 }).catch(() => {});
  check(await page.locator('#sheet.on').count() === 1 && !page.url().includes('go='), 'Sleep spots shortcut opens the nearby list');
  const k = await page.locator('#sheet [data-k]').first().getAttribute('data-k').catch(() => '');
  const link = k && await page.evaluate(k => spotLink(getPoi(k)), k);
  await page.goto(link || BASE + '?s=x');
  check(!!link && await page.waitForFunction(k => selKey === k, k, { timeout: 15000 }).then(() => true, () => false) && !page.url().includes('s='), 'a shared spot link opens that spot');
  await page.goto(BASE);
  await page.waitForTimeout(1500);
  check(!page.scripts.slice(page.scripts.lastIndexOf('js/app.js')).includes('js/link.js'), 'a plain visit does not fetch the link handler');
  const m = await (await page.request.get(BASE + 'manifest.webmanifest')).json();
  check(m.shortcuts?.length >= 2 && m.display === 'standalone', 'manifest has app shortcuts and standalone display');
  await ctx.close();
}

console.log('Me: impact first, every part one tap away');
{
  const { ctx, page } = await open(browser, PHONES['Pixel 5'], { geolocation: { latitude: 37.02, longitude: -7.93 } });
  await page.locator('#oNear').click(); await page.locator('#sheet [data-k]').first().waitFor({ timeout: 10000 });
  await page.locator('nav button[data-v=me]').click();
  await page.locator('#meCheck').waitFor({ timeout: 5000 });
  const vh = page.viewportSize().height, top = sel => page.locator(sel).evaluate(e => e.getBoundingClientRect().top);
  check(await top('#meCheck') < vh - 140 && await top('#meMenu') < vh - 140, 'a new traveller sees how their first check helps, and every part of Me, without scrolling');
  check(!(await page.locator('#meOut .stat').count()) && !(await page.locator('#meBadges').evaluate(e => e.open)), 'no wall of zero stats, badges fold away until opened');
  check(/Portugal/.test(await page.locator('#meOut .rules summary').first().textContent()), 'in the Algarve the Portuguese overnight rules come first');
  const folds = await page.locator('#meMenu > details[open]').count(); await page.locator('#meAcc summary').first().click();
  check(!folds && await page.locator('#bFile').isVisible(), 'Me opens as a short list, and Backup unfolds where it stands');
  await page.locator('#meCheck').click();
  await page.locator('#sheet .list [data-k]').first().waitFor({ timeout: 10000 }).catch(() => {});
  check(await page.locator('#v-map.on').count() === 1 && await page.locator('#sheet .list [data-k]').count() > 0 && !page.errors.length, 'Find a spot to check opens the sleep list on the map ' + page.errors.join(' | '));
  await ctx.close();
}

console.log('Google Play testers: once the test is open, anyone can send the tester page');
for (const [name, locale, android] of [['iPhone SE', 'en-GB', false], ['Small Android 320px', 'sv-SE', true]]) {
  const { ctx, page } = await open(browser, PHONES[name], { locale });
  await page.addInitScript(() => { navigator.share = d => { window.shared = d; return Promise.resolve(); }; });
  await page.reload(); await page.locator('#oGo').click();
  await page.locator('nav button[data-v=me]').click(); await page.locator('#inv').waitFor();
  check(await page.locator('#meTest').count() === 0, `${name}: nobody is invited while the test is not open`);
  await page.evaluate(() => { STILL_CONFIG.androidTestLive = true; renderMe(); }); await page.locator('#meTest summary').click();
  check(await page.locator('#atJoin').count() === (android ? 1 : 0), `${name}: Join the test group only on an Android phone`);
  await page.locator('#atShare').click(); await page.waitForFunction(() => window.shared, null, { timeout: 3000 }).catch(() => {});
  const d = await page.evaluate(() => window.shared);
  check(d?.url === 'https://stillspot.app/test.html' && (android ? /Hjälp Stillspot.*minst 12 personer/ : /Help Stillspot.*12 people/).test(d.text), `${name}: Send the tester page shares the page with a line in the traveller's language ` + JSON.stringify(d));
  check(!page.errors.length, 'no script errors ' + page.errors.join(' | '));
  await ctx.close();
}

console.log('Morning after');
{
  // The morning after a check-in at a known spot, one tap says how the night went and counts as a check of that spot.
  const { ctx, page } = await open(browser, PHONES['iPhone SE']);
  await page.locator('#oNear').click();
  await page.locator('#sheet [data-k]').first().waitFor({ timeout: 10000 });
  const k = await page.evaluate(() => { const k = document.querySelector('#sheet [data-k]').dataset.k, p = getPoi(k); S.checkins.push({ id: 'mx', key: k, lat: p.lat, lon: p.lon, name: p.n || 'Spot', t: Date.now() - 10 * 36e5, date: today() }); save(); return k; });
  await page.reload();
  const ask = page.locator('#sheet.on h2', { hasText: 'How was the night?' });
  check(await ask.waitFor({ timeout: 10000 }).then(() => true, () => false), 'the morning after a check-in the app asks how the night was');
  const well = page.locator('#sheet [data-night=well]');
  await settled(page);
  check(await well.evaluate(b => b.getBoundingClientRect().bottom <= document.querySelector('nav').getBoundingClientRect().top) && await overflow(page) <= 0, 'Slept well is on screen without scrolling');
  await well.click(); await page.waitForTimeout(800);
  const st = await page.evaluate(k => [S.reports[k]?.at(-1), JSON.parse(localStorage.getItem('stillspot.outbox') || '[]').find(q => q.k === 'r' && q.d.spot_key === k)], k);
  check(st[0]?.overnight === 'yes' && st[0].quiet === 5 && st[1]?.d.quiet === 5 && !page.errors.length, 'one tap saves the night as a check of that spot: ' + page.errors.join(' '));
  await page.reload(); await page.waitForTimeout(1500);
  check(!await ask.count(), 'the question is not asked twice');
  await ctx.close();
}

console.log('Asked to move at night');
{
  // Two in the morning, at the spot checked in to: three taps to the drive to a place where a night is allowed or likely, offline too.
  const { ctx, page } = await open(browser, PHONES['iPhone SE']);
  await page.locator('#oNear').click(); await page.locator('#sheet [data-k]').first().waitFor({ timeout: 10000 });
  await page.evaluate(() => need('move')); // as the service worker would have it, before the signal goes
  const k = await page.evaluate(() => { const k = document.querySelector('#pick .pk').dataset.k, p = getPoi(k); S.checkins.push({ id: 'kx', key: k, lat: p.lat, lon: p.lon, name: p.n || 'Spot', t: Date.now() - 3 * 36e5, date: today(), nights: 1, km: '', spend: '', stay: 'aire' }); save(); refresh(); closeSheet(); return k; });
  // A piece of the map that hangs: the places already here answer, and the list is made whole when the rest arrives.
  const stuck = await page.evaluate(() => { const at = bedNow(), id = [...tiles.keys()].find(t => t !== `${Math.floor(at.lat)}_${Math.floor(at.lon)}` && t.split('_').every((v, i) => Math.abs(v - Math.floor(i ? at.lon : at.lat)) <= 1)), get = window.fetch, free = new Promise(ok => { window.arrive = ok; }); tiles.delete(id); window.fetch = async (u, o) => { if (String(u).includes(`/t/${id}.json`)) await free; return get(u, o); }; openMove(); return id; });
  const shows = sel => page.locator(sel).waitFor({ timeout: 9000 }).then(() => true, () => false);
  check(stuck && await shows('#mPick'), 'asked to move: answers while a piece of the map hangs ' + stuck);
  await page.evaluate(() => { closeSheet(); openTonight(); });
  check(await shows('#tMove'), 'tonight: answers while a piece of the map hangs');
  await page.evaluate(() => { $('tfil').dataset.old = 1; window.arrive(); });
  check(await shows('#tfil:not([data-old])') && await page.evaluate(id => Array.isArray(tiles.get(id)), stuck), 'tonight: the list is made whole when the rest arrives');
  await page.evaluate(() => closeSheet());
  await ctx.setOffline(true);
  await page.locator('#tonightBtn').click(); await page.locator('#tMove').click(); await page.locator('#mPick').waitFor({ timeout: 10000 }); await settled(page);
  const r = await page.evaluate(k => { const ks = [...new Set([...document.querySelectorAll('#sheet [data-k]')].map(b => b.dataset.k))], ov = ks.map(x => overnightOf(getPoi(x))); return { n: ks.length, same: ks.includes(k), ov, low: $('mGo').getBoundingClientRect().bottom, nav: document.querySelector('nav').getBoundingClientRect().top }; }, k);
  check(r.n >= 2 && r.n <= 4 && !r.same && r.ov.every(o => o === 'yes' || o === 'likely') && r.low <= r.nav && await overflow(page) <= 0, 'asked to move: up to four other places where a night is allowed or likely, Navigate on screen, no signal needed ' + JSON.stringify(r));
  const late = await page.evaluate(() => { const at = getPoi(document.querySelector('#sheet [data-k]').dataset.k), real = Date.prototype.getHours, as = h => { Date.prototype.getHours = () => h; const l = waysOut(at); Date.prototype.getHours = real; return l; }; const camp = l => l.filter(x => x.p.t === 'camp'); return [camp(as(2)).every(x => x.late && x.extra >= 25), camp(as(14)).every(x => !x.late)]; });
  check(late.every(Boolean), 'at night a campsite whose reception may be shut waits behind open places ' + late);
  await page.locator('[data-who=police]').click(); await page.locator('#mWarn [role=status]').waitFor();
  const st = await page.evaluate(k => ({ r: S.reports[k].at(-1), told: S.checkins.at(-1).told, due: !!morningDue(), n: knocks(getPoi(k)).length, out: JSON.parse(localStorage.getItem('stillspot.outbox') || '[]').filter(q => q.k === 'r' && q.d.spot_key === k).map(q => [q.d.overnight, q.d.ko]) }), k);
  check(st.r.overnight === 'no' && st.r.ko === 'police' && st.told === 'moved' && !st.due && st.n === 1 && st.out.join() === 'no,police', 'the warning is saved and waits for signal, and the morning question is not asked ' + JSON.stringify(st));
  // Said again within the day: one van, not two. The spot and the lists show it; a check-in elsewhere the same night is one night, not two.
  const again = await page.evaluate(async k => { knock(getPoi(k), 'owner', 'night'); await openPoi(k); const p = getPoi(k); newDraft(); draft.loc = { lat: p.lat + .1, lon: p.lon, name: 'Next' }; const box = $('pKnock').innerText; submitCheckin(); return { n: knocks(p).length, reps: S.reports[k].length, box, facts: rowNotes(p, 1), nights: S.checkins.slice(-2).map(c => +c.nights) }; }, k);
  check(again.n === 1 && again.reps === 1 && /Moved on here today/.test(again.box) && /by the owner or a guard · at night/.test(again.box) && /moved on lately/.test(again.facts) && again.nights.join() === '0,1' && !page.errors.length, 'one van counts once, the next one sees it ' + JSON.stringify(again) + page.errors.join(' '));
  await ctx.close();
}

console.log('The northern lights, one line on a place\'s page');
{
  const { ctx, page } = await open(browser, PHONES['iPhone SE']);
  // North of the Arctic Circle the sun does not rise in midwinter and does not set at midsummer; a clear day is then no cloud, and a grey one no sun.
  const sun = await page.evaluate(async () => { await weather(59, 18); const D = StillWx.daily, one = async (day, lat, lon, cloud) => { const n = x => [x, x, x], [a, b] = StillWx.riseSet(day, lat, lon);
    StillWx.daily = async () => [{ time: n(day), sunrise: n(a), sunset: n(b), cloud: n(cloud), sunshine_duration: n(0), precipitation_sum: n(0), temperature_2m_min: n(1), temperature_2m_max: n(2), wind_speed_10m_max: n(1) }]; const w = await weather(lat, lon); return [/No sunrise[^<]*|Dark all day|The sun is up all night|Sun [^<]*/.exec(w)?.[0].replace(/\d\d:\d\d/g, '#'), /#a6bcbb/.test(w)].join(); };
    const out = [await one('2027-01-02', 68.4, 18.7, 5), await one('2027-01-02', 78.2, 15.6, 95), await one('2027-06-21', 68.41, 18.7, 95), await one('2027-01-02', 59.3, 18.1, 50)]; StillWx.daily = D; return out.join(' | '); });
  check(sun === 'No sunrise, light #–#,false | Dark all day,true | The sun is up all night,true | Sun #–#,true', 'the weather says it when the sun does not rise or set: ' + sun);
  // At dawn it speaks of the night to come, not of the hour of dark left before sunrise; clouds, a weak forecast or the south say nothing.
  const said = await page.evaluate(async () => { await need('tonight'); const h0 = Math.floor(Date.now() / 36e5) * 36e5, all = f => Array.from({ length: 30 }, (_, i) => f(i)), H = StillWx.hourly, E = StillWx.sunEl, out = []; StillWx.sunEl = t => t >= h0 + 36e5 && t < h0 + 36e6 ? 5 : -20;
    for (const [lat, kp, c] of [[68, 3, 10], [59.3, 5, 10], [59.3, 3, 10], [68, 3, 95], [37, 9, 10]]) { kpP = Promise.resolve(all(i => ({ t: h0 + (i - 2) * 108e5, kp }))); StillWx.hourly = async () => ({ time: all(i => new Date(h0 + i * 36e5).toISOString().slice(0, 13) + ':00'), cloud_cover: all(() => c)}); out.push((await sky(lat, 18)).replace(/<[^>]+>/g, '')); }
    StillWx.hourly = H; StillWx.sunEl = E; return out; });
  check(/^Aurora likely overhead/.test(said[0]) && /likely|possible/.test(said[1]) && said.slice(2).every(x => !x) && !page.errors.length, 'shown only when they may show under a clear sky ' + JSON.stringify(said) + page.errors.join(' '));
  await ctx.close();
}

// A review of a night: written with no signal, sent later, seen by the next traveller in the list and on the page, changed, deleted for everyone.
{
  console.log('Reviews');
  const wire = [], pics = new Map(), shown = {}, idOf = s => 'h' + require('crypto').createHash('sha256').update(s).digest('hex').slice(0, 16), at = { geolocation: { latitude: 37.09, longitude: -8.25 } };
  const join = async (dev = PHONES['iPhone SE']) => {
    const t = await open(browser, dev, at);
    await t.ctx.route(/\/api\/posts/, r => r.fulfill({ body: wire.map((b, i) => JSON.stringify({ id: 'w' + i, event: 'message', message: b })).join('\n') }));
    await t.ctx.route(/\/api\/post$/, r => { wire.push(r.request().postData()); return r.fulfill({ contentType: 'application/json', body: '{"id":"w"}' }); });
    await t.ctx.route(/\/api\/photo$/, r => { const b = r.request().postDataJSON(); pics.set(idOf(b.id), Buffer.from(b.data, 'base64')); return r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }); });
    await t.ctx.route(/\/api\/photo\//, r => { const jpg = pics.get(r.request().url().split('/').pop()); return jpg ? r.fulfill({ contentType: 'image/jpeg', body: jpg }) : r.fulfill({ status: 404, body: '' }); });
    // As the community job would: the review's own post, and whether its photo has been looked at.
    await t.ctx.route(/\/api\/community/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ reports: wire.map((b, i) => ({ id: 'w' + i, ...JSON.parse(b).d })).filter(d => d.rid in shown).map(d => ({ ...d, pic: shown[d.rid] })) }) }));
    await t.page.reload(); await t.page.waitForSelector('#modal.on');
    await t.page.locator('#oNear').click(); await t.page.locator('#pick .pk').waitFor({ timeout: 10000 });
    return t;
  };
  const page0 = async (page, k) => { await page.evaluate(k => openPoi(k), k); await page.locator('#pVerify').waitFor(); await page.waitForTimeout(500); return page.locator('#sheet').innerText(); };
  const a = await join(), k = await a.page.locator('#pick .pk').getAttribute('data-k');
  await a.page.evaluate(k => { const p = getPoi(k); S.checkins.push({ id: 'n1', key: k, lat: p.lat, lon: p.lon, name: 'X', t: Date.now() - 5 * 864e5, date: addDays(today(), -5), nights: 1, km: '', spend: '', stay: 'aire' }); refresh(); }, k);
  await page0(a.page, k); await a.ctx.setOffline(true); await a.page.evaluate(() => { window.fetch0 = fetch; window.fetch = () => Promise.reject(new Error('no signal')); });
  await a.page.locator('.fresh [data-note]').click(); await a.page.locator('#nStars [data-n="4"]').click();
  const day = await a.page.locator('#nDay').inputValue();
  await a.page.locator('#nPic').setInputFiles({ name: 'x.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not a picture') }); await a.page.waitForTimeout(300);
  check(!await a.page.locator('#nShot img').count(), 'a file that is no picture is refused');
  await a.page.locator('#nPic').setInputFiles('icons/og.jpg'); await a.page.locator('#nShot button').click(); check(!await a.page.locator('#nShot img').count(), 'a photo can be taken off again');
  await a.page.locator('#nPic').setInputFiles('icons/og.jpg'); await a.page.locator('#nShot img').waitFor();
  await a.page.locator('#nTx').fill('Quiet pitch, <b>cold</b> showers'); await a.page.locator('#nOk').click(); await a.page.waitForTimeout(500);
  const mine = await a.page.locator('#sheet').innerText();
  check(day === await a.page.evaluate(() => addDays(today(), -5)) && /4\.0 ★ \(1\)/.test(mine) && /4\.0 ★ · 1 review/.test(mine) && /<b>cold<\/b>/.test(mine) && /Change your review/.test(mine) && !/Checked today/.test(mine) && !wire.length, 'a review written with no signal shows at once, with the night you checked in, and is not a check of the place');
  const ownPic = page => page.locator('.said .pic').evaluate(i => i.decode().then(() => i.naturalWidth, () => 0));
  check(await ownPic(a.page) > 100 && /once we have looked at it/.test(mine) && !pics.size, 'its photo shows to the writer at once, and says others do not see it yet');
  await a.ctx.setOffline(false); await a.page.evaluate(() => { window.fetch = fetch0; dispatchEvent(new Event('online')); return StillSync.flush(); }); await a.page.waitForTimeout(800);
  const sent = wire.map(w => JSON.parse(w)).filter(w => w.k === 'r'), own = await a.page.evaluate(() => S.tips[0].id);
  check(sent.length === 1 && sent[0].d.stars === 4 && sent[0].d.slept === day && /^h[0-9a-f]{16}$/.test(sent[0].d.rid) && !wire.join().includes(own), 'it is sent when there is signal, without the key that deletes it');
  const jpg = pics.get(sent[0].d.rid); check(pics.size === 1 && jpg?.length > 2000 && !('pic' in sent[0].d) && await a.page.evaluate(() => S.tips[0].pic) === 2, 'the photo goes to our server only, once, and the public post says nothing of it');
  const b = await join(), row = await b.page.locator('#pick').innerText(), seen = await page0(b.page, k);
  check(/4\.0 ★ \(1\)/.test(row) && /Slept here/.test(seen) && /cold/.test(seen) && await b.page.locator('.said [data-flag]').count() === 1 && await b.page.locator('.said [data-note]').count() === 0, 'the next traveller sees the stars in the list and the review on the page, and can only report it');
  check(!await b.page.locator('.said img').count(), 'a photo nobody has looked at is not shown to others'); shown[sent[0].d.rid] = 1;
  const e = await join(); await page0(e.page, k); // late reports repaint the reviews, so ask for the photo afresh until it shows
  check(await e.page.waitForFunction(() => { const i = document.querySelector('.said .pic'); i?.scrollIntoView(); return i?.naturalWidth > 100; }, null, { timeout: 5000 }).then(() => true, () => false), 'after that the next traveller sees the photo with the review'); shown[sent[0].d.rid] = 0;
  const f = await join(PHONES['Small Android 320px']); await page0(f.page, k); check(!await f.page.locator('.said img').count() && /cold/.test(await f.page.locator('.said').innerText()), 'a refused photo is not shown, its review is');
  check(await b.page.evaluate(() => document.querySelector('#notesBox').compareDocumentPosition(document.querySelector('#commBox')) & 4) && await b.page.evaluate(() => document.querySelector('#sheet a.btn.wide').getBoundingClientRect().bottom <= document.querySelector('nav').getBoundingClientRect().top), 'reviews come first among what travellers say, and Navigate stays on the first screen');
  await b.page.locator('#pNote').click(); await b.page.locator('#nStars [data-n="1"]').click(); await b.page.locator('#nOk').click(); await b.page.waitForTimeout(500);
  check(/2\.5 ★ · 2 reviews/.test(await b.page.locator('#notesBox').innerText()), 'stars alone are a review too, and the average counts each traveller once');
  await b.page.locator('.said [data-flag]').click(); check(await b.page.locator('.said').count() === 1, 'a reported review disappears for the one who reported it');
  await a.page.locator('.said [data-note]').click(); await a.page.locator('#nStars [data-n="5"]').click(); await a.page.locator('#nOk').click(); await a.page.waitForTimeout(600);
  const c = await join(PHONES['Small Android 320px']), after = await page0(c.page, k), one = await c.page.evaluate(k => ratingOf(getPoi(k)).join(), k);
  check(pics.size === 2 && await a.page.evaluate(() => S.tips.length === 1 && idb.get('pic_' + S.tips[0].id).then(Boolean)), 'a changed review keeps its photo'); check(one === '3.0,2' && !/4\.0/.test(after), `a changed review replaces the old one for everyone (${one})`);
  await a.page.locator('.said [data-note]').click(); await a.page.locator('#nDel').click(); await a.page.waitForTimeout(600);
  const d = await join(), gone = await page0(d.page, k);
  check(!/What travellers say/.test(await a.page.locator('#sheet').innerText().then(t => t.replace(/1\.0 ★[^]*/, ''))) && !/cold/.test(gone) && /1\.0 ★ · 1 review/.test(gone), 'a deleted review is gone for its writer and for everyone, others stay');
  for (const t of [a, b, c, d, e, f]) { check(!t.page.errors.length && await overflow(t.page) <= 0, 'no script errors or sideways scrolling ' + t.page.errors.join(' | ')); await t.ctx.close(); }
}

console.log('Your three for tonight');
{
  // After 3 check-ins the sleep list learns the kind of night a traveller picks, and the first three say so.
  const { ctx, page } = await open(browser, PHONES['Pixel 5']);
  await page.evaluate(() => { Date.prototype.getMonth = () => 6; }); // in winter an open place goes before a campsite that may be shut
  await page.locator('#oNear').click();
  await page.locator('#pick').waitFor({ timeout: 10000 });
  check(/Best bet tonight/.test(await page.locator('#pick').innerText()) && !await page.locator('#sheet', { hasText: 'like your nights' }).count(), 'a new traveller gets the plain best bet, nothing claimed about their taste');
  await page.evaluate(() => { for (let i = 0; i < 3; i++) S.checkins.push({ id: 'cx' + i, key: null, lat: 37, lon: -8, name: 'Camp ' + i, t: Date.now() - (30 + i * 24) * 36e5, date: today(), nights: 1, km: '', spend: 25, stay: 'campsite' }); save(); openTonight(here()); });
  await page.locator('#pick', { hasText: 'Picked for you tonight' }).waitFor({ timeout: 10000 }).catch(() => {});
  const r = await page.evaluate(() => ({ head: document.getElementById('pick').innerText, t: getPoi(document.querySelector('#pick .pk').dataset.k).t, tags: [...document.querySelectorAll('#sheet span')].filter(s => s.textContent === 'like your nights').length }));
  check(/Picked for you tonight/.test(r.head) && /learned from your 3 check-ins/i.test(r.head) && r.t === 'camp' && r.tags >= 1 && r.tags <= 3 && !page.errors.length, 'a traveller who sleeps at campsites gets a campsite first, said why, at most three tagged: ' + JSON.stringify(r) + page.errors.join(' '));
  await ctx.close();
}

console.log('Offline');
{
  const { ctx, page } = await open(browser, PHONES['Pixel 5']);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.locator('#oNear').click(); // the welcome screen does not come back after this
  await page.locator('#sheet [data-k]').first().waitFor({ timeout: 10000 });
  const len0 = await page.evaluate(() => history.length);
  // Playwright's own evaluate() calls count as a user gesture in Chrome; only real taps may, as on a phone.
  await page.addInitScript(() => { let on = false; for (const t of ['pointerdown', 'keydown']) addEventListener(t, () => { on = true; }, true); Object.defineProperty(navigator, 'userActivation', { value: { get hasBeenActive() { return on; } } }); });
  await page.reload(); // now the worker controls the page and caches what it fetches
  // The answer, not an app: a returning traveller sees tonight's best place and Navigate without a single tap.
  check(await page.waitForFunction(() => document.querySelector('#pick a.btn')?.getBoundingClientRect().bottom <= innerHeight, null, { timeout: 10000 }).then(() => true, () => false), 'a returning traveller opens onto tonight\'s best place with Navigate on screen, zero taps'); // once the sheet has slid up
  // The region ahead works offline: planning a trip keeps every place area within 15 km of the road, and the road itself.
  await ctx.route(/\/api\/route\//, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ routes: [{ geometry: { type: 'LineString', coordinates: [[-7.93, 37.02], [-8.3, 37.08], [-8.67, 37.1]] }, distance: 75000, duration: 3600 }] }) }));
  const plan = async () => { await page.locator('#routeBtn').click(); await page.locator('#rgo').click(); return page.locator('#rout .day').first().waitFor({ timeout: 15000 }).then(() => page.locator('#rout').textContent(), () => ''); };
  // It opened before any tap: no Back entry until one (Chrome and Safari skip a page that pushes history untouched, so X or Back left the app).
  await page.evaluate(() => Promise.all(document.querySelector('#sheet').getAnimations().map(a => a.finished.catch(() => {})))); // a tap on a sheet still sliding up misses the X
  const pushed = await page.evaluate(n => history.length > n, len0);
  await page.locator('#sheet.on .x').click(); await page.waitForTimeout(600);
  check(!pushed && page.url().startsWith(BASE) && await page.locator('#sheet.on').count() === 0 && await page.evaluate(n => history.length === n, len0), 'X on the list that opens by itself closes it and stays in the app');
  await page.evaluate(() => { route = { id: 'ahead', from: { name: 'Faro', lat: 37.02, lon: -7.93 }, to: { name: 'Lagos', lat: 37.1, lon: -8.67 }, via: [], day: 150, start: today() }; });
  const online = await plan();
  check(/Road route by OSRM/.test(online) && await page.locator('#rkept').count() === 1 && await page.evaluate(() => Array.isArray(tiles.get('36_-8'))), 'planning a trip keeps the places within 15 km of the road, including the next area over, and says so');
  await ctx.unroute(/\/api\/route\//);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1000);
  await ctx.setOffline(true);
  await page.reload();
  await page.locator('#sheet [data-k]').first().waitFor({ timeout: 10000 }).catch(() => {});
  check(await page.locator('#sheet [data-k]').count() > 5, 'app opens offline straight onto nearby sleep spots');
  await page.locator('#sheet.on h2').first().click(); await page.waitForFunction(() => layers > 0, null, { timeout: 5000 }); // the first tap gives the list its Back entry, late when the map code is still starting
  await page.goBack(); await page.waitForTimeout(400);
  check(await page.locator('#sheet.on').count() === 0 && page.url().startsWith(BASE), 'Back closes the list and stays in the app ' + await page.evaluate(() => JSON.stringify([layers, skipPop, history.length, sheet.className, Math.round(performance.now())])));
  await page.locator('#tonightBtn').click({ timeout: 10000 });
  await page.locator('#sheet [data-k]').first().waitFor({ timeout: 10000 });
  await page.keyboard.press('Escape');
  await page.locator('#routeBtn').click();
  check(await page.locator('#sheet.on h2', { hasText: 'Plan a trip' }).waitFor({ timeout: 5000 }).then(() => true, () => false), 'route planner opens offline (its screen file is cached)');
  await page.locator('#rgo').click();
  check(await page.locator('#rkept').waitFor({ state: 'attached', timeout: 15000 }).then(() => true, () => false) && /Road route by OSRM/.test(await page.locator('#rout').textContent()) && /Night 1|Arrive/.test(await page.locator('#rout').innerText()), 'with no signal the saved trip replans along the same road, with its night picks');
  await page.keyboard.press('Escape');
  await page.locator('nav button[data-v=me]').click();
  check(await page.locator('#meOut > *').first().waitFor({ timeout: 5000 }).then(() => true, () => false), 'Me screen opens offline');
  await ctx.close();
}

console.log('Driven on without signal');
{
  // Opened in Faro with signal, then no signal: Seville lies 175 km on, Madrid 480 km.
  const { ctx, page } = await open(browser, PHONES['Pixel 5'], { geolocation: { latitude: 37.02, longitude: -7.93 } }), SEVILLA = { lat: 37.39, lon: -5.99 }, MADRID = { lat: 40.42, lon: -3.7 };
  const list = at => page.evaluate(async at => { await openTonight(at); return [+(sheet.querySelector('p.small span').textContent.match(/\d+/) || [0])[0], document.getElementById('tMiss')?.textContent || '', document.querySelector('#pick .pk')?.dataset.k || '']; }, at);
  await page.evaluate(() => navigator.serviceWorker.ready); await page.locator('#oNear').click(); await page.locator('#sheet .list [data-k]').first().waitFor({ timeout: 10000 });
  const saved = await page.evaluate(async () => { const box = await caches.open('still-tiles'), all = aheadUrls({ lat: 37.02, lon: -7.93 }); for (let i = 0; i < 60; i++) { if ((await Promise.all(all.map(u => box.match(u)))).every(Boolean)) return all.length; await new Promise(r => setTimeout(r, 500)); } return 0; });
  await ctx.setOffline(true); await page.reload(); await page.waitForFunction(() => Object.keys(tileIndex).length && overviewData.length && countryFeats.length); await page.evaluate(() => need('tonight'));
  const [n1, m1, k1] = await list(SEVILLA);
  const [n2, m2] = await list(MADRID), empty = await page.evaluate(() => document.querySelector('#sheet .list').textContent);
  check(n2 < 5 && /about \d+ more, the nearest \d+ km away/.test(m2) && !/Nothing matches|No place matches/.test(empty), `further on it says what is not on the phone: ${n2} places. ${m2}`);
  await ctx.setOffline(false);
  check(await page.waitForFunction(() => !document.getElementById('tMiss') && document.querySelectorAll('#sheet .list [data-k]').length > 5, null, { timeout: 10000 }).then(() => true, () => false), 'and it fills in by itself when the signal is back');
  const [n0, , k0] = await list(SEVILLA);
  check(saved && n0 > 20 && n1 === n0 && !m1 && k1 === k0, `a day's drive on, the list without signal was the one with signal: ${n1} of ${n0} places ${m1}`);
  await page.evaluate(() => closeSheet()); await ctx.setOffline(true); await page.fill('#q', 'Zzyzx');
  check(await page.locator('#qres', { hasText: 'Search needs a connection' }).waitFor({ timeout: 5000 }).then(() => true, () => false), 'the town search says it needs a connection instead of showing nothing');
  check(!page.errors.length, 'no script errors ' + page.errors); await ctx.close();
}

// A trip's map on the phone: one tap keeps it, then the van is out of signal and the map still draws the road and the night, street by street.
{ console.log('A trip without signal');
  const { ctx, page } = await open(browser, PHONES['Pixel 5']);
  let week = 'w1', left = Infinity; const asked = [], busy = { now: 0, most: 0 }; // one road across every tile, as a real vector tile
  const tile = Buffer.from([0x1a, 22, 0x0a, 1, 0x72, 0x12, 12, 0x18, 2, 0x22, 8, 9, 0, 0x80, 0x20, 10, 0x80, 0x40, 0, 0x28, 0x80, 0x20, 0x78, 2]);
  await ctx.route(/tiles\.openfreemap\.org/, async r => {
    const u = new URL(r.request().url()), send = (contentType, body) => r.fulfill({ contentType, headers: { 'access-control-allow-origin': '*' }, body });
    if (u.pathname === '/styles/liberty') return send('application/json', JSON.stringify({ version: 8, glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf', sources: { t: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } }, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#a9cfdc' } }, { id: 'r', type: 'line', source: 't', 'source-layer': 'r' }] }));
    if (u.pathname === '/planet') return send('application/json', JSON.stringify({ tilejson: '3.0.0', tiles: [`https://tiles.openfreemap.org/planet/${week}/{z}/{x}/{y}.pbf`], minzoom: 0, maxzoom: 14 }));
    if (!/^\/planet\//.test(u.pathname)) return send('application/x-protobuf', Buffer.alloc(0));
    if (left-- <= 0) return r.abort();
    asked.push(u.pathname); busy.most = Math.max(busy.most, ++busy.now); await new Promise(s => setTimeout(s, 2)); busy.now--; return send('application/x-protobuf', tile);
  });
  await ctx.route(/\/api\/route\//, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ routes: [{ geometry: { type: 'LineString', coordinates: [[-7.93, 37.02], [-8.3, 37.08], [-8.67, 37.1]] }, distance: 75000, duration: 3600 }] }) }));
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.locator('#modal #oGo').click(); await page.reload();
  await page.locator('#sheet.on .x').click({ timeout: 10000 }); await page.waitForFunction(() => typeof mapReady !== 'undefined' && mapReady, null, { timeout: 15000 });
  await page.evaluate(() => { route = { id: 'kept', from: { name: 'Faro', lat: 37.02, lon: -7.93 }, to: { name: 'Lagos', lat: 37.1, lon: -8.67 }, via: [], day: 150, start: today() }; });
  await page.locator('#routeBtn').click(); await page.locator('#rgo').click();
  const row = t => page.locator('#rkeep .keep', { hasText: t }).waitFor({ state: 'attached', timeout: 60000 }).then(() => true, () => false);
  check(await row('Take the map with you'), 'a planned trip offers its map in one line');
  // The signal goes halfway: what came stays, and the next tap goes on from there. The map's weekly version changes in between.
  await page.waitForTimeout(800); asked.length = busy.most = 0; left = 60;
  await page.locator('#rprep').evaluate(d => { d.open = true; }); await page.locator('#rkeep button').click();
  const half = await row('The map is not all here yet'), first = asked.length; left = Infinity; week = 'w2'; asked.length = 0;
  await page.locator('#rprep').evaluate(d => { d.open = true; }); await page.locator('#rkeep button').click();
  check(await row('Ready without signal') && half && first > 0 && asked.length > 20 && first + asked.length <= 3000, `the map is on the phone after one tap, and a lost signal only pauses it (${first} + ${asked.length} tiles)`);
  check(busy.most <= 4, `never more than 4 tiles at once, as the map's owners ask (${busy.most})`);
  await page.waitForTimeout(500); await ctx.setOffline(true); await page.reload();
  await page.locator('#sheet.on .x').click({ timeout: 10000 }); await page.waitForFunction(() => typeof mapReady !== 'undefined' && mapReady, null, { timeout: 15000 });
  const seen = async (lon, lat, zoom) => { await page.evaluate(c => map.jumpTo({ center: [c[0], c[1]], zoom: c[2] }), [lon, lat, zoom]); return page.waitForFunction(() => map.queryRenderedFeatures({ layers: ['r'] }).length > 0, null, { timeout: 8000 }).then(() => true, () => false); };
  check(await seen(-8.67, 37.1, 14.5) && await seen(-8.3, 37.08, 14.5), 'with no signal the map draws the town at the end street by street, and the road on the way from a wider tile');
  await page.locator('nav button[data-v=me]').click(); await page.locator('#meOff summary').click();
  check(/Faro.*Lagos/s.test(await page.locator('#kept').innerText()), 'Me, Offline lists the trip that is on the phone');
  await page.locator('#kept [data-drop]').click(); await page.waitForFunction(() => !document.querySelector('#kept').children.length);
  check(await page.evaluate(() => caches.has('still-map-kept')) === false && !page.errors.length, 'Remove takes its map off the phone ' + page.errors.join(' | '));
  // No trip needed: the sleep list keeps the area it is about. Then no signal: the same list, its places and the map 40 km away.
  await ctx.setOffline(false); await page.locator('nav button[data-v=map]').click(); asked.length = busy.most = 0;
  const near = () => page.evaluate(async () => { await openTonight({ lat: 37.02, lon: -7.93, name: 'Faro' }); return [...document.querySelectorAll('#sheet [data-k]')].map(b => b.dataset.k).join(); }), online = await near();
  const area = t => page.locator('#akeep .keep', { hasText: t }).waitFor({ timeout: 90000 }).then(() => true, () => false);
  check(await area('Keep this area on your phone'), 'the sleep list offers to keep its area');
  await page.locator('#akeep button').click();
  check(await area('Ready without signal') && asked.length > 100 && asked.length <= 3000 && busy.most <= 4, `the area around Faro is on the phone after one tap (${asked.length} tiles, ${busy.most} at once)`);
  await page.waitForTimeout(500); await ctx.setOffline(true); await page.reload();
  await page.locator('#sheet.on .x').click({ timeout: 10000 }); await page.waitForFunction(() => typeof mapReady !== 'undefined' && mapReady, null, { timeout: 15000 });
  const same = await near(); check(online && same === online, 'with no signal the list around Faro has the same places in the same order');
  check(await area('Ready without signal'), 'and says it is ready');
  check(await seen(-8.4, 37.1, 14) && await seen(-7.93, 37.02, 14) && asked.some(u => u.includes('/14/')), 'the map draws the streets there and the roads 40 km away');
  await page.evaluate(() => openTonight({ lat: 37.1, lon: -8.1 })); check(await area('Ready without signal'), 'a place well inside the area is not offered again');
  await page.locator('nav button[data-v=me]').click(); await page.locator('#meOff summary').click().catch(() => {}); await page.locator('#kept [data-drop]').waitFor({ timeout: 5000 });
  check(/Around\s+Faro/.test(await page.locator('#kept').innerText()), 'Me, Offline lists the area by name');
  await page.locator('#kept [data-drop]').click(); await page.waitForFunction(() => !document.querySelector('#kept').children.length);
  check(!await page.evaluate(async () => (await caches.keys()).some(k => k.startsWith('still-map-'))) && !page.errors.length, 'and Remove takes it off the phone ' + page.errors.join(' | '));
  // A phone with no room says so before anything is fetched; Me, Offline leads to the same line in the list.
  await ctx.setOffline(false); await page.locator('nav button[data-v=map]').click(); await page.evaluate(() => { me = { lat: 37.02, lon: -7.93, t: Date.now() }; }); await page.locator('nav button[data-v=me]').click();
  if (!await page.locator('#offNear').isVisible()) await page.locator('#meOff summary').click(); await page.locator('#offNear').click();
  await page.locator('#akeep button').waitFor(); await page.waitForTimeout(400); asked.length = 0;
  check(await page.locator('#akeep button').evaluate(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), 'the button in Me brings the offer into view');
  await page.evaluate(() => { navigator.storage.estimate = async () => ({ quota: 100e6, usage: 60e6 }); }); await page.locator('#akeep button').click();
  check(await page.getByText('Not enough room on this phone').waitFor({ timeout: 5000 }).then(() => true, () => false) && !asked.length, 'no room on the phone is said before anything is fetched');
  await ctx.close();
}

// The guide for the road: a day of a planned trip, driven with a phone whose voice is recorded, then the same with no signal.
{ console.log('A guide for the road');
  const { ctx, page } = await open(browser, PHONES['iPhone SE']), now = Date.parse('2027-07-01T08:00:00Z');
  await ctx.clock.setFixedTime(new Date(now));
  await ctx.addInitScript(() => { // two voices: the traveller's own and a Swedish one for the names
    window.said = []; const vs = [{ lang: 'en-GB', localService: true }, { lang: 'sv_SE', localService: true }];
    Object.defineProperty(window, 'speechSynthesis', { value: { getVoices: () => vs, cancel() {}, speak(u) { said.push([u.lang, u.text]); setTimeout(() => u.onend?.(), 20); } } });
    window.SpeechSynthesisUtterance = function (text) { this.text = text; Object.defineProperty(this, 'voice', { writable: true, value: null }); };
    navigator.wakeLock && (WakeLock.prototype.request = async () => ({ release: async () => { window.freed = true; } }));
  });
  // Stockholm to a night by Stendörren and back along the very same road: the guide must know which way it is driven.
  await ctx.route(/\/api\/route\//, r => { const ps = r.request().url().split('/').pop().split(';').map(x => x.split(',').map(Number)), c = []; ps.slice(1).forEach((b, i) => { for (let k = 0; k <= 600; k++) c.push([ps[i][0] + (b[0] - ps[i][0]) * k / 600, ps[i][1] + (b[1] - ps[i][1]) * k / 600]); }); r.fulfill({ contentType: 'application/json', body: JSON.stringify({ routes: [{ geometry: { type: 'LineString', coordinates: c }, distance: 180e3, duration: 9000 }] }) }); });
  await page.reload(); await page.locator('#modal #oGo').click();
  await page.evaluate(async () => { await need('trip'); fetchLegs = async ps => { legs = { ids: new Map(ps.map((p, i) => [p, i])), km: ps.map(a => ps.map(b => hav(a, b) * 1.25)), h: ps.map(a => ps.map(b => hav(a, b) * 1.25 / 65)) }; };
    route = { ...newTrip(), n: 3, start: '2027-07-01', from: { name: 'Stockholm', lat: 59.33, lon: 18.06 }, pick: ['stendorren'], hrs: { stendorren: 8 } }; openRoute(); });
  await page.locator('#rprep').evaluate(d => { d.open = true; }); await page.locator('#rride').click(); await page.locator('#rdGo').waitFor({ timeout: 15000 }); await settled(page);
  const day = await page.evaluate(() => ({ cues: ride.cues.map(c => [c.kind, +c.km.toFixed(1), c.side]), km: ride.km, list: $('rdList').innerText }));
  check(day.cues.some(c => c[0] === 'stop') && day.cues.at(-1)[0] === 'night' && day.cues.every((c, i) => !i || c[1] >= day.cues[i - 1][1]) && /Your stop/.test(day.list) && await overflow(page) <= 0, 'a day of the trip lists what the guide will say, in the order of the road: ' + JSON.stringify(day.cues));
  check(await page.locator('#rdTry').evaluate(b => b.getBoundingClientRect().bottom <= document.querySelector('nav').getBoundingClientRect().top), 'both buttons show without scrolling on a small phone');
  // Left and right, and the right pass of a road driven twice.
  const geo = await page.evaluate(() => { const r = [{ lat: 60, lon: 15, km: 0 }, { lat: 60, lon: 15.5, km: 28 }, { lat: 60, lon: 15.0001, km: 56 }], p = { lat: 59.98, lon: 15.2 }; return [onRoad(r, p).side, onRoad(r, p, 5, 50).side, Math.round(onRoad(r, p, 5, 50).km), Math.round(onRoad(r, p).off * 10) / 10, onRoad(r, { lat: 61, lon: 15 }, 2)]; });
  check(geo.join() === '1,-1,45,2.2,', 'south of the road is on the right driving east, on the left coming back ' + JSON.stringify(geo));
  // Without driving: the whole day read out, place names by the voice of their country.
  await page.locator('#rdTry').click(); await page.locator('#rdGo').waitFor({ timeout: 60000 }); const trial = await page.evaluate(() => said.splice(0));
  check(trial.some(x => x[0] === 'sv_SE' && /Stend/.test(x[1])) && trial.some(x => x[0] === 'en-GB' && /After \d+ km/.test(x[1]) && /Your stop/.test(trial.map(y => y[1]).join())), 'Hear it now reads the day at home, names in Swedish: ' + JSON.stringify(trial.slice(0, 4)));
  // Driven with no signal at all.
  await ctx.setOffline(true); await ctx.setGeolocation({ latitude: 59.6, longitude: 17 }); await page.locator('#rdGo').click();
  const lost = await page.locator('#rdNow', { hasText: 'Not on this day' }).waitFor({ timeout: 5000 }).then(() => true, () => false);
  const at = km => page.evaluate(km => { const i = ride.road.findIndex(p => p.km >= km), p = ride.road[i < 0 ? ride.road.length - 1 : i]; return { latitude: p.lat, longitude: p.lon }; }, km), drive = async km => { await ctx.setGeolocation(await at(km)); await page.waitForTimeout(1300); return page.evaluate(() => said.splice(0).map(x => x[1]).join(' ')); };
  const stop = day.cues.find(c => c[0] === 'stop')[1]; await drive(1); const quiet = await drive(stop - 25), soon = await drive(stop - 5), again = await drive(stop - 4), close = await drive(stop - .4);
  check(lost && !/Your stop/.test(quiet) && /In 5 km.*Your stop.*Stend/.test(soon) && !/Your stop/.test(again) && /Almost there.*Your stop.*Stend/.test(close), 'away from the road it waits; on it a stop is said once in time to turn off, and once when nearly there: ' + JSON.stringify([soon, close]));
  // The light before it goes, with a word on moose and deer in the Nordics; and a new country with its rule for the night.
  await ctx.clock.setFixedTime(new Date('2027-07-01T19:45:00Z')); const dusk = await drive(stop - 30);
  const border = await page.evaluate(() => { const pts = Array.from({ length: 101 }, (_, i) => ({ lat: 63.32, lon: 13 - i * .015, km: i * .75 })); return cueText(rideCues({ start: today() }, { pts, see: [], night: null }).find(c => c.kind === 'land'), '').slice(1).flat().join(' '); });
  check(/sun sets soon.*moose/.test(dusk) && /New country Norway Lay-bys/.test(border), 'it says when the light goes, and what a new country allows at night: ' + JSON.stringify([dusk, border]));
  const end = await drive(day.km); await page.locator('#rdGo').waitFor({ timeout: 10000 }).catch(() => {});
  check(/all for today/.test(end + await page.evaluate(() => said.map(x => x[1]).join(' '))) && await page.locator('#rdGo').isVisible() && await page.evaluate(() => ride.on === ''), 'the day ends with good night, and the guide switches itself off');
  await page.locator('#rdGo').click(); await page.locator('#rdStop').waitFor(); await page.locator('#sheet .x').click(); await page.waitForTimeout(1500);
  check(await page.evaluate(() => ride.on === '' && ride.lock == null) && !page.errors.length, 'closing the screen stops it ' + page.errors.join(' | '));
  await ctx.close();
}

// The flight over a planned trip: the plan's own days, places and hours, over hills when they answer and a flat map when not.
{ console.log('Fly over your trip');
  const { phone } = require('./phone.js'), { ctx, page } = await phone(browser, PHONES['iPhone SE'], { at: [62.47, 6.15] }), tiles = [], hav = (a, b) => Math.hypot((a[0] - b[0]) * 52, (a[1] - b[1]) * 111); let hills = true;
  // A 256 px tile of land 400 m high: terrarium colours.
  const zlib = require('zlib'), row = Buffer.concat([Buffer.from([0]), Buffer.concat(Array(256).fill(Buffer.from([129, 144, 0])))]), crc = b => { let c = -1; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xedb88320 : 0); } return ~c >>> 0; };
  const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), n = Buffer.alloc(4), e = Buffer.alloc(4); n.writeUInt32BE(d.length); e.writeUInt32BE(crc(b)); return Buffer.concat([n, b, e]); };
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', Buffer.from([0, 0, 1, 0, 0, 0, 1, 0, 8, 2, 0, 0, 0])), chunk('IDAT', zlib.deflateSync(Buffer.concat(Array(256).fill(row)))), chunk('IEND', Buffer.alloc(0))]);
  await ctx.route(/elevation-tiles/, r => { tiles.push(r.request().url()); return hills ? r.fulfill({ contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: png }) : r.abort(); });
  await page.locator('#modal #oGo').click();
  const plan = opts => page.evaluate(async opts => { closeSheet(); await need('trip'); route = { ...newTrip(), n: 4, start: '2027-06-20', from: { name: 'Ålesund', lat: 62.47, lon: 6.15 }, ...opts }; openRoute(); await (opts.to ? planRoute : planDays)(route, 'new'); }, opts || {});
  const up = async () => { await page.locator('#rfly').click(); await page.waitForFunction(() => typeof fly !== 'undefined' && fly?.last, null, { timeout: 20000 }); await settled(page); };
  await plan(); await up(); const card = page.locator('#fly .fcard'), says = async () => (await card.innerText()).replace(/\s+/g, ' '), next = () => page.locator('[data-fly=next]').click();
  const film = await page.evaluate(() => ({ on: fly.on, seen: fly.shots.filter(x => x.L).map(x => x.L.id), pick: route.pick, nights: fly.shots.filter(x => x.kind === 'night').map(x => x.p.k), stops: [...new Set(route.stops)], order: fly.shots.every((x, i, a) => !i || x.day >= a[i - 1].day && (x.kind !== 'go' || x.to > x.from)), secs: fly.shots.reduce((a, x) => a + x.s, 0), full: $('fly').getBoundingClientRect().height === innerHeight }));
  check(film.on && film.full && film.seen.join() === film.pick.join() && film.nights.join() === film.stops.join() && film.order && film.secs > 20 && film.secs < 120, `it plays by itself on the whole screen: every place and night of the plan, in order, in ${Math.round(film.secs)} s`);
  check(/4 days · \d+ places? · \d+ km/.test(await says()), 'it opens on the whole trip: ' + await says());
  await page.waitForFunction(() => fly.shots[fly.i].kind === 'go' && fly.cam, null, { timeout: 20000 }); const a = await page.evaluate(() => fly.map.getCenter().toArray()); await page.waitForFunction(() => fly.t > 3 || fly.shots[fly.i].kind !== 'go', null, { timeout: 40000 }); const b = await page.evaluate(() => fly.map.getCenter().toArray()); // by the film's own clock: a machine without a graphics card is slow
  check(hav(a, b) > .5 && tiles.length > 0 && tiles.every(u => +u.split('/').at(-3) <= 11), `it follows the road over the hills (${hav(a, b).toFixed(0)} km in three seconds of film, ${tiles.length} hill tiles)`);
  await page.locator('[data-fly=play]').click(); await page.waitForTimeout(300); const c = await page.evaluate(() => fly.t); await page.waitForTimeout(500); check(await page.evaluate(() => fly.t) === c && await page.locator('[data-fly=play]').getAttribute('aria-label') === 'Play', 'Pause holds it still');
  await next(); await page.waitForTimeout(400); const place = await says(), at = await page.locator('#fly .fclock').innerText(), L = await page.evaluate(() => { const x = fly.shots[fly.i]; return [hav({ lat: fly.map.getCenter().lat, lon: fly.map.getCenter().lng }, x.L), shortName(x.L), clock(Math.round(x.h[0] * 4) / 4)]; });
  check(L[0] < 1 && place.includes(L[1]) && at === L[2] && await card.locator('img').count() === 1, `the next stop is a place in its photo, at the hour the day has for it: ${place} ${at}`);
  await next(); check(/Tonight's place/.test(await says()), 'then the night: ' + await says()); await page.locator('[data-fly=back]').click(); check((await says()) === place, 'and one stop back');
  while (await page.evaluate(() => fly.shots[fly.i].kind !== 'end')) await next(); check(await page.locator('[data-fly=share]').isVisible() && await page.locator('[data-fly=play]').isHidden(), 'the end offers to share the trip or watch again');
  await page.goBack(); await page.waitForFunction(() => !fly); check(await page.locator('#rfly').isVisible() && await page.locator('nav').isVisible(), 'Back returns to the trip and lets the map go');
  // The same trip as a video: cut to two short scenes here, as a machine without a graphics card draws a picture or two a second.
  await ctx.route(/maps\.eox\.at/, r => r.abort()); await page.locator('#rfilm').click(); await page.waitForFunction(() => $('rmake') && !$('rmake').disabled, null, { timeout: 60000 });
  const cut = await page.evaluate(() => { const c = reel.map.getSource('trip').serialize().data.geometry.coordinates, home = { lat: route.drive.coords[0][1], lon: route.drive.coords[0][0] }, dot = reel.g.getImageData(RX + 15, RTOP - 25, 1, 1).data; return { title: $('rtitle').value, kinds: reel.shots.map(x => x.kind).join(), secs: reel.shots.reduce((a, x) => a + x.s, 0), far: Math.min(...[c[0], c.at(-1)].map(p => hav({ lon: p[0], lat: p[1] }, home))), mark: dot[0] > 200 && dot[2] < 110 }; });
  check(/^4 days on the road$/.test(cut.title) && /^open,road,(see,){1,6}sum,mark$/.test(cut.kinds) && cut.secs < 31 && cut.far >= 10 && cut.mark, 'the video: no night and no home in it, the Stillspot mark in its corner ' + JSON.stringify(cut));
  const wall = await page.evaluate(() => { const x = { ...reel.shots[2] }, real = reel.map.queryTerrainElevation; x.view = [0, TILT]; reel.map.queryTerrainElevation = ([lon, lat]) => lat < x.p.lat - .02 ? 2500 : 0; reelClear(x); delete reel.map.queryTerrainElevation; const p = Array.from({ length: 90 }, (_, i) => reelCam(x, i / 30).pitch); return { low: Math.round(p.at(-1)), jump: Math.max(...p.map((v, i) => i ? Math.abs(v - p[i - 1]) : 0)), back: reel.map.queryTerrainElevation === real }; });
  check(wall.low < 55 && wall.low >= 20 && wall.jump < 6 && wall.back, 'a mountain behind the camera: it looks more from above, without a jump ' + JSON.stringify(wall));
  await page.locator('#rtitle').fill('Fjords!'); await page.evaluate(() => { reel.shots = [reel.shots[1], reel.shots.at(-1)]; reel.shots.forEach(x => x.s = .3); }); await page.locator('#rmake').click(); await page.locator('#rsave').waitFor({ timeout: 90000 });
  const [got] = await Promise.all([page.waitForEvent('download'), page.locator('#rsave').click()]), mp4 = require('fs').readFileSync(await got.path()), v = await page.waitForFunction(() => { const v = document.querySelector('.reel video'); return v.readyState > 1 && [v.videoWidth, v.videoHeight, Math.round(v.duration * 30)].join(); }, null, { timeout: 20000 }).then(h => h.jsonValue());
  check(v === '1080,1920,18' && mp4.toString('latin1', 4, 8) === 'ftyp' && mp4.indexOf('moov') < mp4.indexOf('mdat') && got.suggestedFilename() === 'stillspot-trip.mp4', `it is a real video file, upright, that plays: ${v}, ${mp4.length >> 10} KB`);
  await page.goBack(); await page.waitForFunction(() => !reel); check(await page.locator('#rfilm').isVisible(), 'Back returns to the trip');
  // Winter: the same place in the dark at night. Then A to B, no hills and no signal, for someone who wants no motion.
  await plan({ start: '2027-12-20' }); await up(); const dark = await page.evaluate(() => { flyPlay(false); flyTurn(fly.shots.findIndex(x => x.kind === 'night')); const x = fly.shots[fly.i]; return sunUp(x, 0)[0]; }); await page.waitForTimeout(400);
  check(dark < -4 && +await page.locator('#fly .veil').evaluate(e => e.style.opacity) > .35, `a December night is dark (sun ${dark.toFixed(0)}°)`); await page.goBack(); await page.waitForFunction(() => !fly);
  hills = false; await page.emulateMedia({ reducedMotion: 'reduce' }); await plan({ kind: 'ab', to: { name: 'Bergen', lat: 60.39, lon: 5.32 }, oneway: true }); await ctx.setOffline(true); await up(); await page.waitForTimeout(700);
  const still = await page.evaluate(() => [fly.on, fly.i, !!fly.map.getTerrain()]); await next(); await page.waitForTimeout(400);
  check(!still[0] && still[1] === 0 && !still[2] && await page.evaluate(() => fly.shots[fly.i].kind !== 'go' && !fly.on) && await overflow(page) <= 0 && !page.errors.length, 'from A to B, offline and without motion it is a set of still pictures ' + page.errors.join(' | '));
  await ctx.close();
}

// Water and toilet on a planned trip: every stop comes before the tank is empty, lies by the road, and is counted for this van.
{ console.log('Fill up before you run out');
  const { phone } = require('./phone.js'), { ctx, page } = await phone(browser, PHONES['iPhone SE'], { at: [59.33, 18.06], base: BASE }); await page.locator('#modal #oGo').click();
  const plan = opts => page.evaluate(async opts => { closeSheet(); await need('trip'); route = { ...newTrip(), n: 10, start: '2027-06-10', dated: true, from: { name: 'Stockholm', lat: 59.33, lon: 18.06 }, ...opts }; openRoute(); await planDays(route, 'new'); await need('fill'); await paintFill(route); }, opts || {});
  // Replays the trip without the planner's own sums: use per day from the kit, back to full at every stop.
  const replay = () => page.evaluate(async () => { while (!route.fill) await new Promise(ok => setTimeout(ok, 50)); const F = route.fill, k = vanKit(), low = {}, days = rideDays(route);
    for (const [r, day, room] of [['water', k.n * WET[k.wet], k.water], ['wc', k.n * 3, k.wc]]) { let at = 0; low[r] = 1; for (const x of [...F.stops.filter(x => x[r]), { d: F.n - 1, u: .7 }]) { const pos = x.d + x.u; low[r] = Math.min(low[r], 1 - (pos - at) * day / room); at = pos; } }
    return { low, n: F.stops.length, out: F.out, off: Math.max(...F.stops.filter(x => !x.night).map(x => Math.min(...(days[x.d].km < 5 ? [days[x.d].night, days[x.d - 1]?.night].filter(Boolean) : days[x.d].pts).map(p => hav(p, x.p))))), keys: F.stops.filter(x => !x.night).map(x => x.p.k), days: F.stops.filter(x => !x.night).map(x => x.d) }; });
  await plan(); const two = await replay();
  check(two.n >= 3 && two.low.water > 0 && two.low.wc > 0 && two.off < 15 && !Object.keys(two.out).length, 'ten days for two: every stop comes before a tank runs out, close to the road ' + JSON.stringify([two.n, two.low, two.off]));
  check(/^Water and toilet: \d stops/.test(await page.locator('#rfill').textContent()) && await page.locator('[data-fill] [data-k]').count() === two.days.length, 'each stop stands on its own day of the trip: ' + await page.locator('#rfill').textContent());
  await page.locator('#rprep').evaluate(d => { d.open = true; }); await page.locator('#rfill button').click(); await settled(page); check(/stops are enough/.test(await page.locator('#flSay').innerText()) && await overflow(page) <= 0, 'one tap shows both tanks over the days');
  // Another place instead of one that does not suit, kept with the trip; then four on board.
  await page.locator('[data-no]').first().click(); await page.waitForFunction(k => route.fill.stops.every(x => x.p.k !== k), two.keys[0]);
  const kept = await page.evaluate(() => S.trips[0].nofill.length), swap = await replay(); check(kept === 1 && swap.low.water > 0 && swap.low.wc > 0, 'a stop can be swapped, and the trip still never runs out ' + JSON.stringify(swap.low));
  await page.locator('#stKit summary').click(); await page.locator('#stN [data-v="4"]').click(); await page.waitForFunction(n => route.fill.stops.length > n, swap.n); const four = await replay();
  check(four.n > swap.n && (four.low.water > 0 && four.low.wc > 0 || Object.keys(four.out).length > 0), 'four on board need more stops, and where none comes in time it says so ' + JSON.stringify([four.n, four.low, four.out]));
  await page.locator('#sheet .back:visible').first().click(); await page.locator('#rfill button').waitFor({ state: 'attached' }); await page.locator('#rprep').evaluate(d => { d.open = true; });  check(new RegExp(`${four.days.length} stops|may (run out|be full)`).test(await page.locator('#rfill').innerText()), 'back on the trip the stops are the new ones: ' + await page.locator('#rfill').innerText());
  // Told in the morning (whatever time this runs) that the tank is nearly empty: today's road gets a stop, or it is said that none is in time. The van and its people stay on the phone.
  await page.evaluate(() => { S.settings.kit = { ...vanKit(), n: 2 }; S.settings.level = { water: [.25, Date.parse(today() + 'T08:00')] }; }); await plan({ start: await page.evaluate(() => today()) }); const told = await page.evaluate(() => ({ first: route.fill.stops.find(x => x.water).d, said: route.fill.told, left: route.fill.lines.water[0][1] }));
  check(told.said && told.first === 0 && Math.abs(told.left - .25) < .02, 'told the water is at a quarter on the first day, the first stop comes that day ' + JSON.stringify(told));
  // A road with nothing on our map (the days are cut anew, so no area may load either): it says so, and never makes a place up.
  const bare = await page.evaluate(async () => { const all = [...POI], index = tileIndex; POI.clear(); tileIndex = {}; const F = await fillPlan({ ...route, drive: { ...route.drive, days: null, nights: route.drive.nights.map(() => null) } }, vanKit(), {}); all.forEach(([k, p]) => POI.set(k, p)); tileIndex = index; return [F.stops.length, F.out.water, F.out.wc]; });
  check(bare[0] === 0 && bare[1] >= 2 && bare[2] >= 2, 'with no place on the map it says which day a tank runs out ' + bare);
  // Mineral springs and private taps are no place to fill a tank; a hose, a fountain and a guests-only dump are told apart.
  const what = await page.evaluate(() => [{ t: 'water', n: 'Sauerbrunnen' }, { t: 'water', n: '', g: { access: 'private' } }, { t: 'water', n: '', g: { water_point: 'yes' } }, { t: 'water', n: '' }, { t: 'dump', n: '', g: { access: 'customers', water_point: 'yes' } }].map(p => { const s = serves(p); return [s.water, s.tap, s.wc, s.ask].map(x => +!!x).join(''); }).join());
  check(what === '0000,0000,1000,1100,1011' && !page.errors.length, 'what a place does for the tanks ' + what + ' ' + page.errors.join(' | '));
  await ctx.close();
}

// When to set off: the wind against the heading of the road, ice, snow, the dark and a low sun, each at the hour the van is there.
{ console.log('When to set off');
  const { phone } = require('./phone.js'), { ctx, page } = await phone(browser, PHONES['iPhone SE'], { at: [55.6, 13.0] }); await ctx.clock.setFixedTime(new Date('2027-03-10T17:20:00Z'));
  // Hours count from the afternoon before, in UTC; the trip leaves the next morning, when Swedish clocks are one hour ahead.
  const t0 = Date.parse('2027-03-10T17:00:00Z'), hour = i => (17 + i) % 24; let sky = {}, off = false;
  await ctx.route(/\/api\/wx\?/, r => { if (off) return r.abort(); const t = Array.from({ length: 62 }, (_, i) => i), of = (f, v) => t.map(i => f ? f(hour(i), i) : v); r.fulfill({ contentType: 'application/json', body: JSON.stringify({ t0, t, T: of(sky.T, 8), c: of(sky.c, 100), w: of(0, 3), g: of(sky.g, 5), d: of(sky.d, 270), p: of(sky.p, 0) }) }); });
  await page.reload(); await page.locator('#modal #oGo').click();
  // Straight north for about 300 km: a west wind comes from the left.
  await ctx.route(/\/api\/route\//, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ routes: [{ geometry: { coordinates: Array.from({ length: 271 }, (_, i) => [13.5, 56 + i / 100]) }, distance: 300000, duration: 9000 }] }) }));
  const ask = async (s = {}, van = 'camper') => { sky = s; return page.evaluate(async van => { closeSheet(); await need('trip'); S.settings.kit = { ...(await need('kit'), vanKit()), v: van }; route = { ...newTrip(), kind: 'ab', start: '2027-03-11', from: { name: 'A', lat: 56, lon: 13.5 }, to: { name: 'B', lat: 58.7, lon: 13.5 } }; openRoute(); await planRoute(route); document.querySelector('.day').open = true; await need('leave'); const day = leaveDays(route)[0]; if (!day) return null; const P = await leaveOf(route, day); return { best: P.best.t, meets: P.best.met.map(x => x.kind), miss: P.miss, gale: P.gale, known: P.known, nine: (P.opts.find(o => o.t === 9) || {}).met?.map(x => [x.kind, x.from, Math.round(x.x), Math.round(x.a * 2) / 2]), n: leaveDays(route).length }; }, van); };
  const calm = await ask(); check(calm.best === 9 && !calm.meets.length && !calm.miss.length && calm.known, 'a calm grey day: nine o\'clock, nothing to avoid ' + JSON.stringify(calm));
  // Gusts of 19 m/s from the west until noon UTC: leave after them; the same gusts straight ahead are no side wind.
  const g = h => h >= 5 && h < 12 ? 19 : 6, west = await ask({ g }), ahead = await ask({ g, d: () => 0 });
  check(west.best >= 12.5 && west.best <= 14 && west.miss[0] === 'side' && !west.meets.includes('side') && west.nine[0].slice(0, 3).join() === 'side,-1,19', 'strong side wind in the morning: leave after it, and it comes from the left ' + JSON.stringify(west));
  check(ahead.best === 9 && !ahead.nine.length, 'the same wind along the road is no side wind ' + JSON.stringify(ahead));
  const small = await ask({ g: () => 15 }, 'van'), big = await ask({ g: () => 15 }, 'home'); check(!small.meets.length && big.meets.includes('side'), 'gusts that push a motorhome leave a small van alone ' + [small.meets, big.meets]);
  // Rain that freezes on the road, dry cold, and snow.
  const ice = await ask({ T: h => h >= 6 && h < 11 ? -2 : 3, p: h => h >= 3 && h < 6 ? 1 : 0 }), cold = await ask({ T: () => -8 }), snow = await ask({ T: () => -3, p: h => h >= 6 && h < 11 ? 1 : 0 });
  check(ice.miss.includes('ice') && !ice.meets.includes('ice') && !cold.miss.includes('ice') && !cold.meets.length && snow.miss.includes('snow') && !snow.meets.includes('snow'), 'a wet road that freezes and snow are avoided, dry cold is not taken for ice ' + JSON.stringify([ice, cold.miss, snow]));
  // A low sun only counts ahead of you: north in the morning has it on the right.
  const glare = await page.evaluate(() => { const t = Date.parse('2027-03-11T06:30:00Z'), s = way => meets({ lat: 57, lon: 13.5, way, hs: null }, t, [16, 22]); return [90, 270, 0].map(w => !!s(w).glare).join() + ',' + !!meets({ lat: 57, lon: 13.5, way: 90, hs: [{ t, T: 5, c: 95, g: 2, d: 0, p: 0 }] }, t, [16, 22]).glare; });
  check(glare === 'true,false,false,false', 'a low sun counts when it is straight ahead and the sky is clear ' + glare);
  // On the trip and its own screen: the answer, the slider by keyboard, the place on the map; a storm says stay.
  await ask({ g }); const row = page.locator('[data-when] button'); await row.waitFor(); check(/Leave at 1[23]:\d0/.test(await row.innerText()) && /avoids: Strong side wind/.test(await row.innerText()) && /Leave\s+1[23]:\d0/.test(await page.locator('.day .light').first().innerText()), 'the trip says when to leave and what it avoids, and the day follows ' + await row.innerText());
  await row.click(); await page.locator('#gwAt').waitFor(); await settled(page); check(await overflow(page) <= 0 && /the best hour/.test(await page.locator('#gwOut').innerText()), 'its screen opens on the best hour and fits a small phone');
  await page.locator('#gwAt').focus(); for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowLeft'); const other = await page.locator('#gwOut').innerText(); check(/Strong side wind/.test(other) && /gusts 19 m\/s from the left/.test(other), 'another hour says what it meets, when and from which side: ' + other.replace(/\n+/g, ' | '));
  await page.locator('#sheet .back:visible').first().click(); check(await row.count() === 1, 'Back returns to the trip');
  const storm = await ask({ g: () => 28, d: () => 0 }); await row.waitFor(); check(/Too much wind/.test(await page.locator('.day summary').first().innerText()), 'a storm shows on the folded day'); await row.click(); await page.locator('#gwSay').waitFor(); check(storm.gale && /Too much wind at any hour/.test(await page.locator('#gwSay').innerText()) && await page.locator('#gwNext').count() === (storm.n > 1 ? 1 : 0), 'a storm all day: stay put, from any side');
  // No signal: the forecast last seen for this road is kept; without one the light still answers and says so. A trip further ahead stays quiet.
  off = true; const kept = await ask(); await page.evaluate(async () => { for (const k of await caches.keys()) { const c = await caches.open(k); for (const r of await c.keys()) if (r.url.includes('/api/wx')) await c.delete(r); } }); const none = await ask(); await row.waitFor(); check(kept.gale && none && !none.known && /no forecast now/.test(await row.innerText()), 'no signal: the forecast last seen answers, and with none it goes by the light and says so ' + JSON.stringify(none));
  check(await page.evaluate(() => { route.drive.lit.forEach(x => { x[1] = '2027-06-01'; }); return leaveDays(route).length; }) === 0 && !page.errors.length, 'a trip later on says nothing yet ' + page.errors.join(' | '));
  await ctx.close();
}

// Low bridges: a limit on the trip's own road is told from one beside it or on a road that crosses above, and the way around joins the trip.
{ console.log('Too low for the van');
  const { phone } = require('./phone.js'), { ctx, page } = await phone(browser, PHONES['iPhone SE'], { at: [59.33, 18.06] }); await page.locator('#modal #oGo').click();
  // Limits in the middle of a piece of the road: how far along the trip, how much, turned from the road, metres to its side, what kind.
  const put = list => page.evaluate(async list => { const c = route.drive.coords, cell = {};
    for (const [share, max, turn = 0, side = 0, kind = 'high'] of list) { const i = Math.floor(c.length * share), [a, o] = c[i], [a2, o2] = c[i + 1], k = Math.cos(o * rad), way = Math.atan2((a2 - a) * k, o2 - o), lat = (o + o2) / 2 - Math.sin(way) * side / 111200, lon = (a + a2) / 2 + Math.cos(way) * side / 111200 / k;
      const at = await limCell(`${Math.floor(lat / 10) * 10}_${Math.floor(lon / 10) * 10}`), sq = limSq(lat, lon); at.set(sq, [...at.get(sq) || [], { lat, lon, kind, max, b: (way / rad + turn + 360) % 180 }]); }
    route.low = null; await paintLow(route); return route.low.all.length; }, list);
  const trip = opts => page.evaluate(async opts => { closeSheet(); await need('trip'); route = { ...newTrip(), n: 4, start: '2027-06-10', from: { name: 'Stockholm', lat: 59.33, lon: 18.06 }, ...opts }; openRoute(); await (route.kind === 'days' ? planDays(route, 'new') : planRoute(route)); await need('low'); }, opts || {});
  const row = page.locator('#rlow button'), says = t => row.filter({ hasText: t }).waitFor({ state: 'attached', timeout: 15000 }).then(() => true, () => false);
  await trip(); await page.waitForFunction(() => route.low); check(await row.count() === 0, 'a trip with nothing too low says nothing');
  const n = await put([[.1, 2.7], [.12, 2.5, 90], [.14, 2.5, 0, 60], [.16, 3.4]]);
  check(n === 2 && await says('one place') && /Height limit 2.7 m, \d+ km into the day/.test(await page.locator('[data-low="0"]').textContent()), 'only the low limit on the road itself counts, not one on a road across it or beside it ' + n);
  await page.locator('#rprep').evaluate(d => { d.open = true; }); await page.locator('#rride').click(); await page.locator('#rdList button').first().waitFor({ timeout: 15000 }); check(/Height limit 2.7 m/.test(await page.locator('#rdList').innerText()), 'the guide for the road warns of it'); await page.locator('#sheet .back:visible').first().click();
  await row.click(); await settled(page); check(await overflow(page) <= 0, 'its screen fits a small phone');
  await page.fill('#lw-high', '2.2'); await page.locator('#lw-high').dispatchEvent('change'); const small = await page.locator('#lwSay').innerText(); await page.fill('#lw-high', '3.4'); await page.locator('#lw-high').dispatchEvent('change'); const tall = await page.locator('#lwSay').innerText(); await page.fill('#lw-high', '2.7'); await page.locator('#lw-high').dispatchEvent('change');
  check(/No limit in your way/.test(small) && /2 places/.test(tall) && /one place/.test(await page.locator('#lwSay').innerText()) && await page.evaluate(() => S.settings.vHt) === 2.7, 'counted for the height of this van, with 10 cm to spare: ' + [small, tall]);
  // Width, length and weight count too, each for its own size of van; 3.5 t is fine for a van of 3.5 t, and a heavier one reads the heavy limits as well.
  const size = async (id, v) => { await page.fill('#lw-' + id, v); await page.locator('#lw-' + id).dispatchEvent('change'); await page.waitForTimeout(150); return (await page.locator('#sheet .day h3').allInnerTexts()).join(); };
  await put([[.2, 2.2, 0, 0, 'wide'], [.22, 6.5, 0, 0, 'long'], [.24, 3.5, 0, 0, 'heavy']]); const wide = await size('wide', '225'), long = await size('long', '7.2'), light = await size('heavy', '3.5'), heavy = await size('heavy', '4250');
  check(wide === 'Height limit 2.7 m,Width limit 2.2 m' && long === wide + ',Length limit 6.5 m' && light === long && heavy === long + ',Weight limit 3.5 t' && await page.evaluate(() => S.settings.vWd === 2.25 && S.settings.vWt === 4.25 && Object.keys(limCells).some(k => k.endsWith('t'))), 'width, length and weight are checked, centimetres and kilograms understood: ' + heavy);
  await size('wide', ''); await size('long', ''); await size('heavy', ''); check(await page.locator('#sheet .day h3').count() === 1, 'with no size set, the usual size of a camper counts');
  await page.locator('[data-find]').click(); await page.locator('[data-take]').waitFor({ timeout: 15000 }); check(/way around is (just as short|\d+ k?m longer)/.test(await page.locator('[data-at="0"]').innerText()), 'one tap finds a way around: ' + (await page.locator('[data-at="0"]').innerText()).split('\n')[2]);
  await page.locator('[data-take]').click(); const gone = await says('goes around'), link = await page.evaluate(() => { const [r] = route.on, u = new URL(sheet.querySelector('[data-go="0"]').href); return { past: u.searchParams.get('waypoints').split('|').some(w => hav({ lat: +w.split(',')[0], lon: +w.split(',')[1] }, r.via) < .01), n: u.searchParams.get('waypoints').split('|').length, off: Math.min(...route.drive.coords.map(([lon, lat]) => hav({ lat, lon }, r))) }; });
  check(gone && link.past && link.n <= 3 && link.off > .1, 'the trip and the day\'s navigation go that way ' + JSON.stringify(link));
  // Kept with the trip, on this phone and after a reload of it; Undo brings the straight road back.
  await page.evaluate(async () => { const kept = JSON.parse(JSON.stringify(S.trips[0])); closeSheet(); route = null; S.trips = [kept]; openRoute(); }); check(await says('goes around'), 'opened again, the trip still goes around it');
  await page.locator('#rprep').evaluate(d => { d.open = true; }); await row.click(); await page.locator('[data-undo]').click(); check(await says('one place'), 'Undo takes the straight road again');
  // A limit known when the trip is planned is gone around before the trip is shown.
  const auto = await page.evaluate(async () => { delete route.okay; delete route.round; delete route.stuck; closeSheet(); openRoute(); await planDays(route, ''); return [(route.on || []).length, route.stuck.size]; }); check(auto[0] === 1 && await says('goes around'), 'planned again, the trip goes around the low bridge by itself ' + auto);
  // A trip from A to B does the same.
  await trip({ kind: 'ab', to: { name: 'Malmö', lat: 55.6, lon: 13.0 } }); await page.waitForFunction(() => route.low, null, { timeout: 15000 }); await put([[.5, 2.4]]); await row.click(); await page.locator('[data-find]').first().click(); await page.locator('[data-take]').first().click({ timeout: 15000 });
  check(await says('goes around') && await page.evaluate(() => [...sheet.querySelectorAll('[data-go]')].some(a => /waypoints/.test(a.href))) && !page.errors.length, 'a trip from A to B goes around it too ' + page.errors.join(' | '));
  await ctx.close();
}

// Navigate, from tonight's best bet and a spot's page: a limit too low on the road there is said below it, and the link to the map goes around.
{ console.log('Too low on the way to a place');
  const { phone } = require('./phone.js'), { ctx, page } = await phone(browser, PHONES['iPhone SE'], { at: [59.33, 18.06] });
  await page.locator('#modal #oNear').click(); await page.locator('#pick .pk').waitFor({ timeout: 15000 }); await page.waitForFunction(() => typeof checkNav === 'function' && me); await page.evaluate(() => { const f = fetchRoute; window.asked = []; window.fetchRoute = (...ps) => { asked.push(ps.at(-1).lat); return f(...ps); }; });
  // A place 20 to 60 km off, no limits but ours, on the road there: how far along, how much, metres to its side, what kind.
  const k = await page.evaluate(async () => { await loadAround(me.lat, me.lon, 1); const p = [...POI.values()].filter(p => C.TYPES[p.t]?.group === 'sleep' && p.n && hav(me, p) > 20 && hav(me, p) < 60).sort((a, b) => hav(me, a) - hav(me, b))[0]; return p.k; });
  const put = list => page.evaluate(async ([k, list]) => { closeSheet(); const p = getPoi(k), rt = await fetchRoute(me, p), c = rt.coords; navs.clear(); for (const id of ['50_10']) (await limCell(id)).clear();
    for (const [share, max, side = 0, kind = 'high'] of list) { const i = Math.floor((c.length - 2) * share), [a, o] = c[i], [a2, o2] = c[i + 1], cos = Math.cos(o * rad), way = Math.atan2((a2 - a) * cos, o2 - o), lat = (o + o2) / 2 - Math.sin(way) * side / 111200, lon = (a + a2) / 2 + Math.cos(way) * side / 111200 / cos, at = await limCell('50_10'), sq = limSq(lat, lon); at.set(sq, [...at.get(sq) || [], { lat, lon, kind, max, b: (way / rad + 360) % 180 }]); }
    openPoi(k); }, [k, list]);
  const nav = page.locator('#sheet a[href*="maps/dir"]').first(), line = page.locator('#sheet .keep.nav'), ways = async () => (new URL(await nav.getAttribute('href')).searchParams.get('waypoints') || '').split('|').filter(Boolean).length;
  await put([]); await nav.waitFor(); await page.waitForTimeout(800); check(await line.count() === 0 && await ways() === 0 && await page.evaluate(k => asked.filter(x => x === getPoi(k).lat).length, k) === 1, 'nothing too low near: no line, and the road service is not asked');
  await put([[.5, 2.5, 80]]); await nav.waitFor(); await page.waitForFunction(() => navs.size); check(await line.count() === 0, 'a low limit beside the road says nothing');
  await put([[.5, 2.7], [.7, 3.4]]); await line.filter({ hasText: 'Navigate goes around' }).waitFor({ timeout: 15000 });
  check(/Height limit 2.7 m on the road there\s+Navigate goes around, (just as short|\d+ k?m longer)/.test(await line.innerText()) && await ways() === 1, 'the line says how low, and the link goes around: ' + (await line.innerText()).replace(/\n/g, ' | '));
  const free = await page.evaluate(k => { const v = new URL(sheet.querySelector('a[href*="maps/dir"]').href).searchParams.get('waypoints').split(',').map(Number), p = getPoi(k); return roadTo(me, { lat: v[0], lon: v[1] }, () => {}).then(r => r.bad.length); }, k); check(free === 0, 'the road to that point has nothing too low');
  await line.click(); await settled(page); check(/2.7 m/.test(await page.locator('#sheet .day').innerText()) && /\d+ km before the place/.test(await page.locator('#sheet .day').innerText()) && await overflow(page) <= 0, 'its screen says where: ' + (await page.locator('#sheet .day').innerText()).split(/\n+/)[1]);
  const height = async h => { await page.fill('#lw-high', h); await page.locator('#lw-high').dispatchEvent('change'); }; await height('3.4'); await page.waitForFunction(() => sheet.querySelectorAll('.day').length === 2 && /goes around/.test($('lwSay').textContent), null, { timeout: 15000 });
  await height('2.2'); await page.waitForFunction(() => /No limit in your way/.test($('lwSay').textContent)); await page.locator('#sheet .back:visible').first().click(); await nav.waitFor(); check(await line.count() === 0 && await ways() === 0, 'a lower van needs no way around, and the place it came from knows it too');
  await page.evaluate(() => { S.settings.vHt = 0; }); await put([[.5, 2, 0, 'wide']]); await line.filter({ hasText: 'Navigate goes around' }).waitFor({ timeout: 15000 }); check(/Width limit 2 m on the road there/.test(await line.innerText()) && await ways() === 1, 'a street too narrow is gone around too');
  // Without signal nothing is claimed, and Navigate works as before.
  await page.evaluate(() => { S.settings.vHt = 0; window.fetchRoute = async () => ({ exact: false }); }); await put([]).catch(() => {}); await page.waitForTimeout(300); check(await line.count() === 0 && await ways() === 0 && !page.errors.length, 'no road known: Navigate stays as it was ' + page.errors.join(' | '));
  await ctx.close();
}

// Weak signal: the map's tiles never arrive. "Tap where the spot is" must still take the tap, at the place the map shows.
{ console.log('Map tiles that never arrive');
  const { ctx, page } = await open(browser, devices['Pixel 5']);
  await ctx.route(/tiles\.openfreemap\.org/, r => { if (r.request().url().endsWith('/liberty')) r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ version: 8, sources: { t: { type: 'vector', tiles: ['https://tiles.openfreemap.org/{z}/{x}/{y}.pbf'] } }, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#a9cfdc' } }, { id: 'r', type: 'line', source: 't', 'source-layer': 'r' }] }) }); });
  await page.locator('#modal #oGo').click(); await page.reload();
  await page.locator('#sheet.on .x').click({ timeout: 10000 }); await page.locator('.maplibregl-canvas').waitFor({ timeout: 10000 });
  await page.locator('#moreBtn').click(); await page.locator('#addBtn').click(); await page.locator('#pickHint').waitFor();
  await page.waitForFunction(() => document.elementFromPoint(130, 330)?.matches('.maplibregl-canvas')); // the More menu has faded away
  await page.mouse.click(130, 330);
  const form = await page.locator('#aN').waitFor({ timeout: 5000 }).then(() => true, () => false);
  const [ready, km] = await page.evaluate(() => { const c = map.getCenter(); return [mapReady, Math.round(hav({ lat: c.lat, lon: c.lng }, { lat: 59.33, lon: 18.06 }))]; });
  check(form && !ready && km < 20 && !page.errors.length, `a tap on a map still loading places the spot, near the traveller (${km} km) ` + page.errors.join(' | '));
  await ctx.close();
}

// A long trip with the traveller's own stop: Stockholm to Luxembourg by way of Berlin in 30 days, and other trips to choose from.
{ console.log('A long trip with a stop of your own');
  const { phone } = require('./phone.js'), { ctx, page } = await phone(browser, PHONES['iPhone SE'], { at: [59.33, 18.06] }); await page.locator('#modal #oGo').click();
  await page.evaluate(async () => { closeSheet(); await need('trip'); route = { ...newTrip(), start: '2027-06-01', dated: true, from: { name: 'Stockholm', lat: 59.33, lon: 18.06 }, to: { name: 'Luxembourg', lat: 49.61, lon: 6.13 }, oneway: true }; openRoute(); });
  await page.locator('[data-place=via]').click(); await page.fill('#rq', 'Berlin'); await page.locator('#rres button', { hasText: 'Berlin, Germany' }).click({ timeout: 15000 });
  await page.locator('[data-stay]').selectOption('24'); await page.fill('#rdays', '30'); await page.locator('#rdays').dispatchEvent('change');
  await page.locator('#rmore').evaluate(d => { d.open = true; }); await page.locator('#rvan').click(); await page.locator('#vnKind [data-v=van]').click(); await page.waitForFunction(() => $('lw-high')?.placeholder === '2'); await page.locator('#sheet .back:visible').first().click(); await page.locator('#rvan', { hasText: '6 m long, 2 m wide, 2 m high' }).waitFor({ timeout: 5000 });
  check(await page.locator('#rdays').inputValue() === '30' && await page.locator('[data-stay]').inputValue() === '24' && await overflow(page) <= 0, 'the form takes a stop with its days, 30 days typed in and the size of the van');
  await page.locator('#rgo').click(); await page.locator('#ralts').waitFor({ timeout: 45000 });
  const trip = () => page.evaluate(() => { const b = route.pick.findIndex(id => route.own?.[id]), km = id => hav(sightOf(route, id), route.from); return { berlin: b, days: route.drive.plan.filter(d => d.see.some(L => L.id === route.pick[b])).length, n: route.pick.length, len: route.len, south: route.pick.filter(id => sightOf(route, id).lat < 55).length, alt: route.alt, ids: route.pick.join(), lands: document.querySelectorAll('.chap').length }; });
  const top = await trip(); check(top.berlin > 0 && top.days >= 3 && top.n >= 12 && top.len <= 30 && top.south >= 4 && top.lands >= 2, 'the days run past Berlin, three days there, with places all the way ' + JSON.stringify(top));
  const alts = await page.evaluate(() => JSON.parse(route.alts).map(x => x.k).join()); check(alts === 'top,slow,other' && await overflow(page) <= 0, 'three trips to choose from ' + alts);
  // A month on the road opens as a handful of lines, and is not a month of driving: of the most a day may drive, trips use six tenths on average.
  const calm = await page.evaluate(() => ({ lines: [...document.querySelectorAll('#rout .days > .day')].length, days: route.len, h: route.drive.plan.reduce((a, d) => a + d.dh, 0) / route.len, most: route.dh, long: Math.max(...route.drive.plan.map(d => d.dh)) }));
  check(calm.days === 30 && calm.lines <= 10 && calm.h < calm.most * .66 && calm.long <= calm.most * 1.1 + .01, 'thirty days show as a few lines and leave time to stay ' + JSON.stringify(calm));
  const go = async k => { await page.locator(`[data-alt=${k}]`).click(); await page.waitForFunction(k => route.alt === k && route.plan && !document.querySelector('.busy') && document.querySelector('[data-alt=' + k + '].on'), k, { timeout: 30000 }); return trip(); };
  const slow = await go('slow'), other = await go('other'); check(slow.n < top.n && slow.berlin >= 0 && slow.len <= 30, 'taking it slow means fewer places ' + slow.n);
  check(other.berlin >= 0 && other.len <= 30 && other.ids.split(',').filter(id => top.ids.split(',').includes(id)).length === 1, 'other places share only the traveller\'s own stop ' + other.n);
  check((await go('top')).ids === top.ids && !await page.locator('.tnote').count(), 'and back to the first one as it was');
  await page.locator('#redit summary').first().click(); check(await page.locator('[data-stay]').inputValue() === '24', 'the stop is there to change');
  await page.locator('[data-unvia]').click(); await page.locator('#rgo').click(); await page.waitForFunction(() => route.plan && !Object.keys(route.own || {}).some(id => route.pick.includes(id)) && document.querySelector('.day'), null, { timeout: 45000 }); check(!page.errors.length, 'taken out, the trip is planned without it ' + page.errors.join(' | '));
  await ctx.close();
}

// Around a country (Josef, 1 January 2027: 30 days to Portugal "only sent me straight there"): its places come first, with a recommended number of days.
{ console.log('Travelling around a country');
  const { phone } = require('./phone.js'), { ctx, page } = await phone(browser, PHONES['iPhone SE'], { at: [59.33, 18.06] }); await page.locator('#modal #oGo').click();
  const form = opts => page.evaluate(async opts => { closeSheet(); await need('trip'); showTrip({ ...newTrip(), start: '2027-05-01', dated: true, from: { name: 'Stockholm', lat: 59.33, lon: 18.06 }, ...opts }); }, opts || {});
  const planned = async () => { await page.locator('#rgo').click(); await page.waitForFunction(() => route.plan && !document.querySelector('.busy') && document.querySelector('.day'), null, { timeout: 45000 }); return page.evaluate(() => { const at = route.pick.map(id => countryAt(sightOf(route, id).lat, sightOf(route, id).lon)); return { n: route.n, len: route.len, all: at.length, pt: at.filter(c => c === 'Portugal').length, known: areaSights({ cc: 'Portugal' }).length, title: sheet.querySelector('h2').innerText }; }); };
  const told = () => page.locator('#rtip', { hasText: 'We recommend' }).waitFor({ timeout: 20000 });
  await form(); await page.locator('[data-place=to]').click(); await page.locator('[data-land]').first().waitFor(); check(await page.locator('.pics [data-land]:visible').count() === 4 && await overflow(page) <= 0, 'four countries to travel around in sight, the others a tap away');
  await page.fill('#rq', 'portu'); await page.locator('#rres button', { hasText: 'Travel around' }).first().click(); await told();
  const n = +await page.locator('#rdays').inputValue(), tip = await page.locator('#rtip').innerText(), sum = tip.match(/\d+/g).map(Number); check(n > 30 && sum[0] === n && sum.slice(1).reduce((a, x) => a + x, 0) === n && await overflow(page) <= 0, 'the days follow what we recommend, and its parts add up: ' + tip);
  const a = await planned(); check(a.len <= n && a.len >= n - 3 && a.pt >= a.known - 2 && a.all > a.pt && a.title === `Portugal, ${n} days`, 'the trip goes all around Portugal, with places on the way ' + JSON.stringify(a));
  const same = await page.evaluate(async () => { let link; const was = route.pick.join(); Object.defineProperty(navigator, 'share', { value: async x => { link = x.text; }, configurable: true }); await sharePlan(route); await openTrip(new URL(link.split('\n')[1]).searchParams.get('trip')); return route.area?.cc === 'Portugal' && route.pick.join() === was; }); check(same, 'a shared link opens the same trip around Portugal');
  await form({ area: { name: 'Portugal', cc: 'Portugal' }, n: 15 }); await told(); check(/Too few: getting there and home takes \d+ days/.test(await page.locator('#rtip').innerText()), 'too few days are said before planning'); await page.locator('#rgo').click(); check(!await page.locator('.plans').count(), 'and not planned'); await page.locator('#radv').click(); check(+await page.locator('#rdays').inputValue() === n, 'one tap takes the days we recommend');
  // A point far away still has places on the way there.
  await form({ n: 30, via: [{ name: 'Point in Portugal', lat: 39.64, lon: -9.08, h: 8 }], to: { name: 'Cabo de São Vicente', lat: 37, lon: -9 }, oneway: true }); const far = await planned(); check(far.all > 10 && far.len > 25, 'thirty days to the far end of Europe are filled with places ' + JSON.stringify(far));
  await form(); await page.locator('[data-place=to]').click(); await page.locator('[data-how=pick]').click(); await page.evaluate(() => { const f = pickMode; pickMode = null; f(39.64, -9.08); }); check((await page.locator('#rask button').allInnerTexts()).length === 3, 'a tap on the map asks whether to go there or travel around');
  await page.locator('#rask button').last().click(); await page.locator('.way', { hasText: 'Point in Portugal' }).waitFor({ timeout: 5000 }); await told(); check(await page.evaluate(() => route.oneway && !route.area && route.auto) && !page.errors.length, 'the point itself is still a place to go ' + page.errors.join(' | '));
  await ctx.close();
}

await browser.close();
console.log(failed ? `${failed} check(s) failed` : 'All checks passed');
process.exit(failed ? 1 : 0);
})();
