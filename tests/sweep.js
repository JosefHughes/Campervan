// Every screen, on 5 screen sizes, in every app language, at normal and 200% text (standards 2 and 6 of the 10x bar).
// Each screen must have: zero script errors, no sideways scrolling, no English left (outside English), no text cut off
// or squeezed out of its box, every control named for screen readers, buttons at least 44 px, and zero WCAG 2.2 AA
// violations from axe-core. Run: python3 tests/serve.py & node tests/sweep.js
// ONLY is a pattern on "size language text" (ONLY=pt, ONLY='320px en 200%') to narrow a run while fixing; SHOTS=dir saves a screenshot of every failing screen.
const { chromium, devices } = require('playwright');
const fs = require('fs');
const { phone, englishIn, BASE } = require('./phone');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

const P5 = devices['Pixel 5'];
const SIZES = { '320px': { ...P5, viewport: { width: 320, height: 568 } }, 'iPhone SE': devices['iPhone SE'], 'Pixel 5': P5,
  'big phone': { ...P5, viewport: { width: 430, height: 932 } }, tablet: { ...P5, viewport: { width: 768, height: 1024 } } };
const LANGS = Object.fromEntries(['en', ...fs.readdirSync('js/lang').map(f => f.replace('.js', ''))].map(l => [l, { en: 'en-GB', sv: 'sv-SE', pt: 'pt-PT' }[l] || `${l}-${l.toUpperCase()}`]));
const TEXT = { '100%': 0, '200%': 1 };
// Known problems, by kind, from the first sweep on 18 Dec 2026, each with a GitHub issue labelled 10x. Cut these, never raise them.
const BUDGET = {};
const FARO = [37.09, -8.25], ONLY = process.env.ONLY || '';
// Full matrix on Pixel 5; the other sizes run English plus one other language each, so the sweep stays inside CI time.
const want = (size, l, text) => (!ONLY || new RegExp(ONLY).test(`${size} ${l} ${text}`)) && (size === 'Pixel 5' || l === 'en' || l === Object.keys(LANGS)[1 + Object.keys(SIZES).indexOf(size) % (Object.keys(LANGS).length - 1)]);

// Screens a traveller can reach, each opened from the map. Every nav tab and every More menu item is found from the page itself.
async function screens(page) {
  const levelling = async () => { await page.evaluate(async () => { window.lean ||= setInterval(() => dispatchEvent(new DeviceOrientationEvent('deviceorientation', { beta: 3, gamma: 4.5, alpha: 0 })), 50); await openLevel({ k: 'camp:-8.2500:37.0900', lat: 37.09, lon: -8.25 }); me = { lat: 37.09, lon: -8.25, t: Date.now() }; }); await page.locator('#lvGo').click({ timeout: 15000 }); await page.locator('#lvShare button').waitFor({ timeout: 15000 }); await page.waitForTimeout(300); };
  const halfwayTo = async () => { await page.evaluate(async () => { await need('meet'); mt = { a: { lat: 59.33, lon: 18.06, name: 'Stockholm' }, b: { lat: 57.71, lon: 11.97, name: 'Göteborg' } }; paintMeet(); }); await page.locator('#mtPick').waitFor({ timeout: 15000 }); await page.waitForTimeout(600); };
  const more = async () => { if (!await page.locator('#dial.open').count()) await page.locator('#moreBtn').click(); await page.waitForTimeout(400); };
  // A trip planned by an earlier screen opens as it was, so these start a new one.
  const planner = async () => { await page.locator('#routeBtn').click(); await page.locator('#rnew:visible, .way:visible').first().waitFor(); if (await page.locator('#rnew').count()) await page.locator('#rnew').click(); await page.locator('[data-place=from]').click(); await page.locator('[data-how=me]').click(); await page.waitForFunction(() => route?.from); };
  const goTo = async q => { await page.locator('[data-place=to]').click(); await page.fill('#rq', q); await page.locator('#rres button').first().click({ timeout: 15000 }); await page.locator('#rkind').waitFor(); };
  const tripDays = async () => {
    await planner();
    await page.locator('#rgo').click(); await page.locator('#rout h3').first().waitFor({ timeout: 15000 });
  };
  const setOff = async () => { await tripDays(); await page.locator('#rwhen button').click({ timeout: 15000 }); await page.locator('#gwAt').waitFor({ timeout: 15000 }); };
  const tooLowTrip = async () => {
    await tripDays(); await page.locator('#rlow button').waitFor({ timeout: 15000 });
    await page.evaluate(async () => { const c = route.drive.coords, i = Math.floor(c.length * .1), [a, o] = c[i], [a2, o2] = c[i + 1], lat = (o + o2) / 2, lon = (a + a2) / 2, cell = await limCell(`${Math.floor(lat / 10) * 10}_${Math.floor(lon / 10) * 10}`), at = { lat, lon, b: (Math.atan2((a2 - a) * Math.cos(o * rad), o2 - o) / rad + 360) % 180 }; cell.set(limSq(lat, lon), [{ ...at, kind: 'high', max: 2.6 }, { ...at, kind: 'wide', max: 2 }]); route.low = null; await paintLow(route); });
  };
  // Tonight's best bet with a limit too low for the van on the road there.
  const lowThere = async () => { await page.locator('#tonightBtn').click(); await page.locator('#pick .pk').click({ timeout: 10000 }); await page.locator('#pVerify').waitFor(); await page.evaluate(async () => { await need('under'); const p = getPoi(selKey); if (hav(me, p) < 5) me = { ...me, lat: me.lat + .2 }; const c = (await fetchRoute(me, p)).coords, i = c.length >> 1, [a, o] = c[i], [a2, o2] = c[i + 1], lat = (o + o2) / 2, lon = (a + a2) / 2; (await limCell(`${Math.floor(lat / 10) * 10}_${Math.floor(lon / 10) * 10}`)).set(limSq(lat, lon), [{ lat, lon, kind: 'high', max: 2.6, b: (Math.atan2((a2 - a) * Math.cos(o * rad), o2 - o) / rad + 360) % 180 }]); navs.clear(); await checkNav(p); }); await page.locator('.keep.nav').first().waitFor({ timeout: 15000 }); await page.waitForFunction(() => navs.size, null, { timeout: 15000 }); };
  const nearSiljan = () => page.evaluate(async () => { await need('trip'); S.checkins.push({ id: 'sw', t: 1, key: null, lat: C.LM.siljan.lat + .08, lon: C.LM.siljan.lon, name: 'Rättvik', cc: 'Sweden', date: today(), nights: 1, km: '', spend: '', stay: 'wild' }); refresh(); });
  // Checked in h hours ago at the best place of tonight's list; its key.
  const slept = async h => { await page.locator('#tonightBtn').click(); await page.locator('#pick .pk').waitFor({ timeout: 10000 }); return page.evaluate(h => { const k = document.querySelector('#pick .pk').dataset.k, p = getPoi(k); S.checkins.push({ id: 'sm', key: k, lat: p.lat, lon: p.lon, name: p.n || 'Faro', t: Date.now() - h * 36e5, date: today(), nights: 1, km: '', spend: '', stay: 'aire' }); refresh(); closeSheet(); return k; }, h); };
  const list = [
    ['tonight list', () => page.locator('#tonightBtn').click().then(() => page.locator('#sheet [data-k]').first().waitFor({ timeout: 10000 }))],
    ['spot page', async () => { await page.locator('#tonightBtn').click(); await page.locator('#sheet [data-k]').first().click(); await page.locator('#pVerify').waitFor({ timeout: 10000 }); }],
    ['check a spot', async () => { await page.locator('#tonightBtn').click(); await page.locator('#sheet [data-k]').first().click(); await page.locator('#pVerify').click(); await page.locator('#vSave').waitFor(); }],
    ['check in', () => more().then(() => page.locator('#checkBtn').click()).then(() => page.locator('#fsave').waitFor({ timeout: 15000 }))],
    ['search', async () => { await page.fill('#q', 'Montpellier'); await page.locator('#qres button').first().waitFor({ timeout: 15000 }); }],
    ['More menu', more],
    // Second-level screens and the parts of long screens below the fold: the checks only look at what is on screen.
    ['spot page, folds open', async () => { await page.locator('#tonightBtn').click(); await page.locator('#sheet [data-k]').first().click(); await page.locator('#pVerify').waitFor({ timeout: 10000 }); await page.waitForTimeout(500); await page.evaluate(() => { document.querySelectorAll('.folds details, .stay details').forEach(d => { d.open = true; }); document.querySelector('.folds').scrollIntoView(); }); await page.waitForTimeout(300); }],
    ['spot page, lower part', async () => { await page.locator('#tonightBtn').click(); await page.locator('#sheet [data-k]').first().click(); await page.locator('#pVerify').waitFor({ timeout: 10000 }); await page.locator('#sheet').evaluate(s => s.scrollTo(0, s.scrollHeight)); await page.waitForTimeout(300); }],
    ['Show an officer', async () => { await page.locator('#tonightBtn').click(); await page.locator('#sheet [data-k]').first().click(); await page.locator('#pCop').click({ timeout: 10000 }); await page.waitForTimeout(500); }],
    ['choose a place', async () => { await page.locator('#routeBtn').click(); await page.locator('[data-place=to]').click(); await page.locator('#rquick').waitFor(); }],
    ['trip form, more choices', async () => { await planner(); await page.locator('#rmore summary').click(); await page.locator('#rmore').evaluate(e => e.scrollIntoView()); await page.waitForTimeout(300); }],
    ['trip plan', async () => {
      await planner(); await goTo('Montpellier');
      await page.locator('#rgo').click(); await page.locator('#rout [data-k]').first().waitFor({ timeout: 15000 });
    }],
    ['trip of days', tripDays],
    // The flight over the trip, held still: a place in its photo, the night, and its last picture.
    ['trip as a video', async () => { await tripDays(); await page.locator('#rfilm').click(); await page.waitForFunction(() => $('rmake') && !$('rmake').disabled, null, { timeout: 60000 }); }],
    ...[['flying over a trip', x => x.kind === 'see'], ['flying over a trip, a night', x => x.kind === 'night'], ['flying over a trip, the end', x => x.kind === 'end']].map(([name, is]) => [name, async () => { await tripDays(); await page.locator('#rfly').click(); await page.waitForFunction(() => typeof fly !== 'undefined' && fly?.last, null, { timeout: 15000 }); await page.evaluate(is => { flyPlay(false); flyTurn(fly.shots.findIndex(eval(is))); }, String(is)); await page.waitForTimeout(800); }]),
    // The guide for the road: a day's list, then with a sight being said on its card, and its lower part.
    ['road guide', async () => { await tripDays(); await page.locator('#rride').click(); await page.locator('#rdGo').waitFor({ timeout: 15000 }); await page.waitForTimeout(600); }],
    ['road guide, speaking', async () => { await tripDays(); await page.locator('#rride').click(); await page.locator('#rdGo').waitFor({ timeout: 15000 }); await page.evaluate(() => { window.speak = () => new Promise(() => {}); ride.on = 'go'; rideBtns(); const c = ride.cues.find(c => c.L) || ride.cues[0]; tell(cueText(c, 'In 8 km'), c); }); await page.waitForTimeout(600); }],
    ['road guide, lower part', async () => { await tripDays(); await page.locator('#rride').click(); await page.locator('#rdGo').waitFor({ timeout: 15000 }); await page.locator('#ride').evaluate(e => e.lastElementChild.scrollIntoView({ block: 'end' })); await page.waitForTimeout(600); }],
    // Water and toilet on a trip: the stops with the van's fold, and a tank that runs out with no place in time.
    ['water and toilet on the trip', async () => { await tripDays(); await page.locator('#rfill button').click({ timeout: 15000 }); await page.locator('#fl-water summary').click(); await page.waitForTimeout(500); }],
    ['water and toilet, lower part', async () => { await tripDays(); await page.locator('#rfill button').click({ timeout: 15000 }); await page.locator('#stKit summary').click(); await page.locator('#flList').evaluate(e => e.scrollIntoView()); await page.waitForTimeout(500); }],
    ['water runs out on the trip', async () => { await tripDays(); await page.locator('#rfill button').waitFor({ timeout: 15000 }); await page.evaluate(() => { route.fill.out = { water: 2, wc: 3 }; openFill(route); }); await page.waitForTimeout(500); }],
    // When to set off: on the trip, its own screen, and an hour with trouble on the road.
    ['when to set off, on the trip', async () => { await tripDays(); await page.locator('#rwhen button').waitFor({ timeout: 15000 }); await page.locator('#rwhen').evaluate(e => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(300); }],
    ['when to set off', async () => { await setOff(); await page.waitForTimeout(500); }],
    ['when to set off, windy', async () => { await setOff(); await page.evaluate(() => { const P = { i: 0, date: today(), known: true, miss: ['ice'], meet: ['gale'], gale: true }, p = { lat: 59, lon: 17, km: 40 }, day = { segs: [{ a: 8, b: 12 }] }; P.opts = [{ t: 8, c: 12, day, met: [{ kind: 'gale', a: 8, b: 9, x: 27, from: 1, p }, { kind: 'snow', a: 9, b: 10, x: .6, p }, { kind: 'ice', a: 10, b: 11, x: -2, p }] }, { t: 8.5, c: 14, day, met: [] }]; P.best = P.opts[0]; const d = leaveDays(route)[0]; P.i = d.i; for (const k in d.leave) d.leave[k] = P; closeSheet(); return openLeave(route, d.i); }); await page.locator('#gwOut').evaluate(e => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(500); }],
    // A road too low for the van: on the trip, its own screen before and after a way around was looked for.
    ['too low on the trip', async () => { await tooLowTrip(); await page.locator('#rlow').evaluate(e => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(300); }],
    ['too low on the way to a place', async () => { await lowThere(); await page.waitForTimeout(300); }],
    ['too low on the way, its screen', async () => { await lowThere(); await page.locator('.keep.nav').first().click(); await page.locator('#lwVan').waitFor(); await page.waitForTimeout(300); }],
    ['too low, its screen', async () => { await tooLowTrip(); await page.locator('#rlow button').click(); await page.locator('[data-find]').first().click(); await page.locator('[data-take]').waitFor({ timeout: 15000 }); await page.waitForTimeout(500); }],
    ['too low, a way around taken', async () => { await tooLowTrip(); await page.locator('#rlow button').click(); await page.locator('[data-find]').first().click(); await page.locator('[data-take]').click({ timeout: 15000 }); await page.waitForFunction(() => route.on?.length && document.querySelector('#rlow button') && !document.querySelector('.busy'), null, { timeout: 15000 }); await page.locator('#rlow button').click(); await page.locator('#lwOn').evaluate(e => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(500); }],
    // The same trip with its map on the phone, then that trip in Me, Offline.
    ['trip kept offline', async () => { await tripDays(); await page.evaluate(async () => { await (await caches.open(KEPT + route.id)).put(META, new Response(JSON.stringify({ id: route.id, from: 'Rättvik', to: '', n: 7, bytes: 23e6, ok: true, full: true }))); await paintKeep(route); $('rkeep').scrollIntoView({ block: 'center' }); }); await page.locator('#rkeep .keep').waitFor(); }],
    ['trips on this phone', async () => { await page.locator('nav button[data-v=me]').click(); await page.locator('#meOff summary').click(); await page.locator('#kept .keep').first().waitFor(); await page.locator('#kept').evaluate(e => e.scrollIntoView({ block: 'center' })); }],
    // The area around you: the offer in the sleep list, then the area in Me, Offline.
    ['area to keep', async () => { await page.locator('#tonightBtn').click(); await page.locator('#akeep .keep').waitFor({ timeout: 10000 }); await page.locator('#akeep').evaluate(e => e.scrollIntoView({ block: 'center' })); }],
    ['area on this phone', async () => { await page.evaluate(async () => { await (await caches.open(KEPT + 'near-1')).put(META, new Response(JSON.stringify({ id: 'near-1', c: { lat: 61, lon: 14.5 }, near: 'Mora', bytes: 31e6, ok: true, full: false }))); }); await page.locator('nav button[data-v=me]').click(); await page.locator('#meOff summary').click(); await page.locator('#kept .keep', { hasText: 'Mora' }).waitFor(); await page.locator('#kept').evaluate(e => e.scrollIntoView({ block: 'center' })); }],
    // The same trip, a place of it opened and swapped: the choices, then the bar with Undo.
    ['a place of the trip', async () => { await tripDays(); await page.locator('[data-stop]').first().click(); await page.locator('#sSwap').waitFor(); }],
    ['swap a place', async () => { await tripDays(); await page.locator('[data-stop]').first().click(); await page.locator('#sSwap').click(); await page.locator('[data-opt]').first().waitFor({ timeout: 15000 }); }],
    ['trip changed', async () => { await tripDays(); await page.locator('[data-stop]').first().click(); await page.locator('#sOut').click(); await page.waitForFunction(() => document.querySelector('#tUndo') && !document.querySelector('.busy'), null, { timeout: 15000 }); }],
    ['other nights', async () => { await tripDays(); await page.locator('[data-night]').first().click(); await page.locator('[data-take]').first().waitFor(); }],
    // Places you have been to: the collection, a place with its question after a night close by, a planned trip with a place seen since, home again.
    ['my places', async () => { await me(); await page.locator('#meOut [data-places]').click(); await page.locator('.tick').first().waitFor(); await page.waitForTimeout(500); }],
    ['a place seen', async () => { await nearSiljan(); await page.evaluate(() => openLandmark('siljan')); await page.locator('[data-ask]').waitFor(); await page.waitForTimeout(500); }],
    ['a place seen, rated', async () => { await nearSiljan(); await page.evaluate(() => { setBeen('siljan'); openLandmark('siljan'); }); await page.locator('#lmStars').waitFor(); await page.locator('#lmStars').evaluate(e => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(500); }],
    ['trip with a place seen', async () => { await tripDays(); await page.evaluate(() => { setBeen(route.pick[0]); route.start = addDays(today(), 3); openRoute(); }); await page.locator('#tNew').waitFor(); await page.waitForTimeout(300); }],
    ['home from a trip', async () => { await tripDays(); await page.evaluate(() => { route.done = 0; route.gone = route.len; openRoute(); }); await page.locator('#oSave').waitFor(); await page.waitForTimeout(300); }],
    ['plan the rest', async () => { await tripDays(); await page.locator('#tRest').click(); await page.locator('#eGo').waitFor(); }],
    ['trip one way', async () => {
      await planner();
      await goTo('Lofoten'); await page.locator('#rkind [data-v=days]').click();
      await page.locator('#rgo').click(); await page.locator('#rout h3').first().waitFor({ timeout: 15000 });
    }],
    // Forms that only open after a second step: a spot placed on the map, the pin form low on Help, the morning-after ask.
    // The add-spot tap lands on open map, clear of the bars that grow at 200% text.
    ['add a spot form', async () => { await more(); await page.locator('#addBtn').click(); await page.locator('#pickHint').waitFor(); await page.locator('.maplibregl-canvas').waitFor(); await page.mouse.click(...await page.evaluate(() => { for (let y = innerHeight / 2; y > 0; y -= 20) if (document.elementFromPoint(innerWidth / 3, y)?.matches('.maplibregl-canvas')) return [innerWidth / 3, y]; })); await page.locator('#aN').waitFor({ timeout: 15000 }); }],
    ['help pin form', async () => { await more(); await page.locator('#helpBtn').click(); await page.locator('#pk').waitFor({ timeout: 15000 }); await page.locator('#sheet').evaluate(s => s.scrollTo(0, s.scrollHeight)); await page.waitForTimeout(300); }],
    ['morning after', async () => {
      await page.locator('#tonightBtn').click(); const k = await page.locator('#sheet [data-k]').first().getAttribute('data-k', { timeout: 10000 });
      await page.goBack(); await page.evaluate(k => morningAsk(k), k); await page.locator('[data-night]').first().waitFor({ timeout: 15000 }); await page.waitForTimeout(600); // let the sheet finish sliding up over the map buttons
    }],
    // Reviews of a night: the form, and what a page with reviews and notes shows.
    ['write a review', async () => { const k = await slept(30); await page.evaluate(k => openPoi(k), k); await page.locator('.fresh [data-note]').click({ timeout: 15000 }); await page.locator('#nStars [data-n="4"]').click(); await page.waitForTimeout(600); }],
    ['a photo with a review', async () => { const k = await slept(30); await page.evaluate(k => openPoi(k), k); await page.locator('.fresh [data-note]').click({ timeout: 15000 }); await page.locator('#nPic').setInputFiles('icons/og.jpg'); await page.locator('#nShot img').waitFor(); await page.locator('#nShot button').evaluate(e => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(600); }],
    ['your photo waits', async () => { const k = await slept(30); await page.evaluate(async k => { await idb.put('pic_q', await (await fetch('icons/og.jpg')).blob().then(b => new Promise(ok => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(b); }))); COMM.reports.set(k, [{ id: 'z', rid: 'z', pic: 0, spot_key: k, overnight: 'unsure', created_at: new Date().toISOString() }]); S.tips = [{ id: 'q', rid: 'q', k, t: Date.now(), note: '', stars: 4, slept: today(), pic: 2 }, { id: 'z', rid: 'z', k, t: Date.now(), note: '12 345', pic: 2 }]; await idb.put('pic_z', await idb.get('pic_q')); return openPoi(k); }, k); await page.locator('#notesBox .pic').first().waitFor(); await page.locator('#notesBox').evaluate(e => e.scrollIntoView()); await page.waitForTimeout(600); }],
    ['reviews of a place', async () => { const k = await slept(30); await page.evaluate(k => { const at = new Date().toISOString(); COMM.reports.set(k, [5, 3, 4, 0].map((n, i) => ({ id: 'rv' + i, device: 'd' + i, author: 'Kim', overnight: 'unsure', created_at: at, note: i ? '12 345' : '', ...(n && { stars: n, slept: addDays(today(), -i) }) }))); S.tips = [{ id: 'q', rid: 'q', k, t: Date.now(), note: '', stars: 4, slept: today() }]; return openPoi(k); }, k); await page.locator('#notesBox summary').click({ timeout: 15000 }); await page.locator('#notesBox').evaluate(e => e.scrollIntoView()); await page.waitForTimeout(600); }],
    // Asked to move at night: the nearest places to go to, the morning's question, and what the next van sees on the spot.
    ['asked to move', async () => { await slept(3); await page.locator('#tonightBtn').click(); await page.locator('#tMove').click(); await page.locator('#mPick').waitFor({ timeout: 15000 }); await page.waitForTimeout(600); }],
    ['asked to move, lower part', async () => { await slept(3); await page.evaluate(() => openMove()); await page.locator('#mPick').waitFor({ timeout: 15000 }); await page.locator('#mWarn').evaluate(e => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(600); }],
    ['who asked you to move', async () => { const k = await slept(10); await page.evaluate(k => morningAsk(k), k); await page.locator('[data-night=moved]').click(); await page.locator('#kWhen').waitFor({ timeout: 15000 }); await page.waitForTimeout(600); }],
    ['a spot a van was moved on from', async () => { const k = await slept(3); await page.evaluate(async k => { await need('move'); knock(getPoi(k), 'police', 'night'); await openPoi(k); }, k); await page.locator('#pKnock').evaluate(e => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(600); }],
    // Parts that only show once something arrives or is unfolded: sky tonight on a spot, the check-in extras.
    ['sky tonight', async () => { await page.locator('#tonightBtn').click(); await page.locator('#sheet [data-k]').first().click(); await page.locator('#pTools > summary').click(); await page.locator('#sky[style*=block]').waitFor({ timeout: 10000 }); await page.locator('#sky summary').click(); await page.locator('#sky').evaluate(e => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(300); }],
    // Meet another van: before the other van is known, a friend's link before the location is, the places halfway and the list under them.
    ['meet another van', async () => { await more(); await page.locator('#meetBtn').click(); await page.locator('#mtAsk').waitFor({ timeout: 15000 }); await page.waitForTimeout(600); }],
    ['a link to meet', async () => { await page.evaluate(() => { me = null; return openMeet({ lat: 57.71, lon: 11.97 }); }); await page.locator('#mtMe').waitFor({ timeout: 15000 }); await page.waitForTimeout(600); }],
    ['where is the other van', async () => { await page.evaluate(() => { me = null; return openMeet({ lat: 57.71, lon: 11.97 }); }); await page.locator('[data-van=b]').click(); await page.locator('#rq').waitFor({ timeout: 15000 }); await page.waitForTimeout(600); }],
    ['places halfway', async () => { await halfwayTo(); }],
    ['places halfway, lower part', async () => { await halfwayTo(); await page.locator('#sheet').evaluate(s => s.scrollTo(0, s.scrollHeight)); await page.waitForTimeout(300); }],
    // Chase the lights: stars near Faro from a spot's sky, the northern lights near Abisko from the map.
    ['clear sky near a spot', async () => { await page.locator('#tonightBtn').click(); await page.locator('#sheet [data-k]').first().click(); await page.locator('#pTools > summary').click(); await page.locator('#sky[style*=block]').waitFor({ timeout: 10000 }); if (!await page.locator('#pChase').count()) return; await page.locator('#sky summary').click(); await page.locator('#pChase').click(); await page.locator('#cNight').waitFor({ timeout: 15000 }); await page.waitForTimeout(600); }],
    ['northern lights', async () => { await page.evaluate(() => openLights({ lat: 68.35, lon: 18.83 })); await page.locator('#cNight').waitFor({ timeout: 15000 }); await page.waitForTimeout(600); }],
    ['northern lights, lower part', async () => { await page.evaluate(() => openLights({ lat: 68.35, lon: 18.83 })); await page.locator('#cNight').waitFor({ timeout: 15000 }); await page.locator('#sheet .list, #cNight').last().evaluate(e => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(600); }],
    // How long can we stay: the first question, the answer, and the van's tanks and power lower down.
    ['how long can we stay, first time', async () => { await page.evaluate(() => { delete S.settings.kit; return openStay({ lat: 37.09, lon: -8.25 }); }); await page.locator('#stVan').waitFor(); await page.waitForTimeout(600); }],
    ['how long can we stay', async () => { await page.evaluate(() => openStay({ t: 'camp', lat: 37.09, lon: -8.25 })); if (await page.locator('#stVan').count()) await page.locator('#stVan [data-v=camper]').click(); await page.locator('#st-power summary').click({ timeout: 15000 }); await page.waitForTimeout(600); }],
    ['how long can we stay, your van', async () => { await page.evaluate(() => openStay({ lat: 37.09, lon: -8.25 })); if (await page.locator('#stVan').count()) await page.locator('#stVan [data-v=camper]').click(); await page.locator('#stKit summary').click({ timeout: 15000 }); await page.locator('#stLi').evaluate(e => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(600); }],
    // Which way to park, from a spot and lower down with its choices, and the compass talking.
    ['which way to park', async () => { await page.locator('#tonightBtn').click(); await page.locator('#sheet [data-k]').first().click(); await page.locator('#pTools > summary').click(); await page.locator('#pPark').click(); await page.locator('#pkWay').waitFor({ timeout: 15000 }); await page.waitForTimeout(600); }],
    ['which way to park, lower part', async () => { await page.evaluate(() => openPark({ lat: 68.35, lon: 18.83 })); await page.locator('#pkWay').waitFor({ timeout: 15000 }); await page.locator('#pkLive').click(); await page.locator('#pkDoor').evaluate(e => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(600); }],
    // Level the van: before, on a slope that needs both pairs and a turn, and lower down.
    ['level the van, before', async () => { await page.evaluate(() => openLevel({ lat: 37.09, lon: -8.25 })); await page.locator('#lvGo').waitFor({ timeout: 15000 }); await page.waitForTimeout(600); }],
    ['level the van', async () => { await levelling(); }],
    ['level the van, lower part', async () => { await levelling(); await page.locator('#lvMore summary').click(); await page.locator('#sheet').evaluate(s => s.scrollTo(0, s.scrollHeight)); await page.waitForTimeout(300); }],
    ['check in, more details', async () => { await more(); await page.locator('#checkBtn').click(); await page.locator('#fsave').waitFor({ timeout: 15000 }); await page.locator('#fmore').evaluate(d => { d.open = true; d.scrollIntoView(); }); await page.waitForTimeout(300); }],
  ];
  const me = async () => { await page.locator('#nav [data-v=me]').click(); await page.locator('#meMenu').waitFor(); };
  for (const v of ['quests', 'garage']) list.push([`Me: ${v}`, async () => { await me(); await page.locator(`#meOut [data-view=${v}]`).click(); await page.waitForTimeout(800); }]);
  await me();
  // Every fold on Me (badges, overnight rules, backup...), opened and scrolled into view one at a time.
  for (let i = 0, n = await page.locator('#meOut details').count(); i < n; i++)
    list.push([`Me: fold ${i + 1}`, async () => { await me(); await page.locator('#meOut details').nth(i).evaluate(d => { for (let e = d; e; e = e.parentElement.closest('details')) e.open = true; d.scrollIntoView(); }); await page.waitForTimeout(300); }]);
  for (const sel of await page.$$eval('#nav button', bs => bs.map((b, i) => `#nav button:nth-child(${i + 1})`)).then(a => a.slice(1)))
    list.push([`tab ${await page.locator(sel).innerText()}`, () => page.locator(sel).click().then(() => page.waitForTimeout(800))]);
  for (const id of await page.$$eval('.tools button[id]', bs => bs.map(b => b.id)))
    list.push([`More: ${id}`, async () => { await more(); await page.locator('#' + id).click(); await page.waitForTimeout(800); }]);
  return list;
}

// Problems a sighted or screen-reader traveller would meet on what is on screen now.
const looks = page => page.evaluate(() => {
  const out = [], seen = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && s.visibility !== 'hidden' && !el.closest('[aria-hidden=true],.maplibregl-map canvas') && !(el.closest('details:not([open])') && !el.closest('summary')); };
  const name = el => (el.getAttribute('aria-label') || el.getAttribute('title') || el.innerText || el.value || el.getAttribute('placeholder') || (el.labels && [...el.labels].map(l => l.textContent).join('')) || el.querySelector('img[alt]')?.alt || '').trim();
  for (const el of document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [role=button]')) {
    if (!seen(el) || el.closest('.maplibregl-ctrl-attrib')) continue;
    const r = el.getBoundingClientRect(), what = (el.id ? '#' + el.id : el.tagName.toLowerCase()) + ` "${name(el).slice(0, 30)}"`;
    if (!name(el)) out.push(`unnamed control ${what}`);
    const inline = el.tagName === 'A' && getComputedStyle(el).display === 'inline', box = el.type === 'checkbox' || el.type === 'radio';
    if (!inline && !box && (r.width < 43.5 || r.height < 43.5)) out.push(`small target ${what} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  for (const el of document.querySelectorAll('body *:not(.maplibregl-map *)')) {
    if (!seen(el) || !el.childNodes.length || ![...el.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim())) continue;
    const s = getComputedStyle(el);
    if (s.textOverflow === 'ellipsis' || s.overflow === 'visible' && s.overflowX === 'visible') continue;
    if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 2 && s.overflowY === 'hidden') out.push(`text cut off "${el.innerText.trim().slice(0, 40)}"`);
  }
  return [...new Set(out)];
});
const axe = async page => {
  await page.evaluate(AXE);
  const r = await page.evaluate(() => axe.run({ exclude: [['.maplibregl-canvas'], ['[data-behind]'], ['.maplibregl-ctrl-attrib']] }, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'], resultTypes: ['violations'] }));
  return r.violations.map(v => `axe ${v.id} (${v.nodes.length}): ${v.nodes[0].target.join(' ')}`);
};

// Nothing in Playwright ends an evaluate() that never returns. Says what a frozen page is doing: the functions it is stuck in, or
// that it only waits for something that never comes, with the requests still open. Set up while the page still answers.
const watch = async page => {
  const c = await page.context().newCDPSession(page); await c.send('Debugger.enable');
  const open = new Set(); page.on('request', r => open.add(r)); for (const e of ['requestfinished', 'requestfailed']) page.on(e, r => open.delete(r));
  return () => new Promise(ok => {
    c.on('Debugger.paused', e => ok('in ' + e.callFrames.slice(0, 5).map(f => `${f.functionName || '?'} ${f.url.split('/').pop()}:${f.location.lineNumber + 1}`).join(' < ')));
    c.send('Debugger.pause').catch(() => {}); setTimeout(() => ok('waiting, no script running, open requests: ' + ([...open].slice(-5).map(r => r.url().split('/').slice(-2).join('/')).join(' ') || 'none')), 5000);
  });
};

// Ends any step that hangs, since neither evaluate() nor closing a phone ever gives up.
const within = (work, ms = 90000) => { let clock; return Promise.race([work, new Promise((_, no) => { clock = setTimeout(() => no(new Error('frozen')), ms); })]).finally(() => clearTimeout(clock)); };

(async () => {
  const browser = await chromium.launch(), found = new Map();
  let screensRun = 0;
  const passes = Object.keys(SIZES).flatMap(size => Object.keys(LANGS).flatMap(l => Object.keys(TEXT).map(text => [size, l, text]))).filter(p => want(...p));
  const sweep = async ([size, l, text]) => {
    const device = { ...SIZES[size], reducedMotion: 'reduce' }, locale = LANGS[l], big = TEXT[text];
    // Printed at once as well as counted at the end, so a job that is stopped still says what went wrong.
    const failed = (what, why) => { console.log(`  ${size} ${l} ${text}: ${what}: ${why}`); found.set(`${what}: ${why}`, [`${size} ${l} ${text}`]); };
    let at = 'opening the app', ctx, page, busyWith = async () => 'before the page answered';
    const start = async () => {
      ({ ctx, page } = await phone(browser, device, { at: FARO, locale }));
      if (big) await ctx.addInitScript(() => addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = 'html{-webkit-text-size-adjust:200%;text-size-adjust:200%}'; document.head.append(s); }));
      if (big) { await page.reload(); await page.waitForSelector('#modal.on', { timeout: 10000 }); }
      busyWith = await watch(page);
    };
    const english = l === 'en' ? async () => [] : englishIn(l);
    const check = async what => {
      // A control half under the sheet's fixed top bar is mid-scroll, not small: scroll on until none is cut by the bar's edge.
      await page.evaluate(() => { const s = document.querySelector('#sheet.on'), bar = s?.querySelector('.top'); for (let i = 0; bar && i < 6; i++) { const y = bar.getBoundingClientRect().bottom, cut = [...s.querySelectorAll('button, a[href], input, select, textarea, summary')].filter(e => !bar.contains(e) && e.offsetParent).map(e => e.getBoundingClientRect()).filter(r => r.height && r.top < y - 1 && r.bottom > y + 1); if (!cut.length || !s.scrollTop) break; s.scrollBy({ top: Math.min(...cut.map(r => r.top)) - y - 2, behavior: 'instant' }); }
        // What lies wholly behind the bar is out of sight, like anything scrolled away: axe would still measure it against Close.
        if (bar) for (const e of s.querySelectorAll('button, a[href], input, select, textarea, summary')) if (!bar.contains(e) && e.getBoundingClientRect().bottom <= bar.getBoundingClientRect().bottom + 1) e.dataset.behind = 1;
        // The same goes for what is scrolled under the trip's Undo bar at the bottom.
        const note = s?.querySelector('.tnote'), y = note?.getBoundingClientRect().top; if (note) for (const e of s.querySelectorAll('button, a[href], input, select, textarea, summary')) if (!note.contains(e) && e.offsetParent && e.getBoundingClientRect().bottom > y) e.dataset.behind = 1; });
      const bad = [...await looks(page), ...await axe(page), ...(await english(page)).map(t => `English left "${t}"`)];
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (wide > 0) bad.push(`scrolls sideways by ${wide} px`);
      for (const b of bad) { const k = `${what}: ${b}`; if (!found.has(k)) found.set(k, []); found.get(k).push(`${size} ${l} ${text}`); }
      if (bad.length && process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${what}-${size}-${l}-${text}.png`.replace(/[: ]+/g, '_') });
      screensRun++;
    };
    let list = [];
    try {
      await within(start());
      at = 'welcome'; await within(check(at));
      await page.locator('#modal #oGo').click(); // the welcome screen does not come back after this
      at = 'finding every screen'; list = await within(screens(page));
    } catch (e) { failed(at, `did not open (${e.message === 'frozen' ? `frozen, ${await busyWith()}` : e.message.split('\n')[0]})`); }
    for (const [what, open] of list) {
      const before = page.errors.length;
      const run = async () => {
        await page.goto(BASE); await page.locator('#tonightBtn').waitFor();
        // A returning traveller opens onto tonight's list (js/tonight.js tonightOnOpen); X closes it for good, even while places
        // still load, then each screen opens from the map.
        await page.waitForFunction(() => LAZY.tonight, null, { timeout: 15000 }).catch(() => {});
        // It opened before any tap, so it has no Back entry yet (an entry pushed then makes browsers skip the app on Back): close it with X.
        if (await page.waitForFunction(() => document.querySelector('#sheet.on'), null, { timeout: 10000 }).then(() => true, () => false)) await page.locator('#sheet.on .x').click();
        await page.waitForFunction(() => !document.querySelector('#sheet.on'), null, { timeout: 15000 }).catch(() => {}); await page.waitForTimeout(300);
        if (process.env.LIST) console.log(`  ${size} ${l} ${text}: ${what}`);
        await open(); await check(what);
      };
      try { await within(run()); } catch (e) {
        if (e.message === 'frozen') { failed(what, `did not open (frozen, ${await busyWith()})`); break; }
        failed(what, `did not open (${e.message.split('\n')[0]})`); }
      if (page.errors.length > before) failed(what, `script error ${page.errors.slice(before).join(' | ').slice(0, 120)}`);
    }
    if (ctx) await within(ctx.close(), 15000).catch(() => console.log(`  ${size} ${l} ${text}: the browser did not close this phone`));
  };
  // Several phones at once (AT_ONCE): one phone leaves most of a machine idle. Checks are made on still screens, so motion is off.
  await Promise.all(Array.from({ length: +process.env.AT_ONCE || 4 }, async () => { while (passes.length) await sweep(passes.shift()); }));
  await within(browser.close(), 15000).catch(() => {}); // process.exit below ends it either way
  // Problems are counted by kind; a kind may not grow past its budget, and every budget only ever goes down to 0.
  const kinds = {};
  for (const [k, where] of found) { const kind = (k.match(/axe [\w-]+|script error|did not open|scrolls sideways|English left|unnamed control|small target|text cut off/) || [k])[0]; (kinds[kind] = kinds[kind] || []).push(`${k}  [${where.length}x, e.g. ${where[0]}]`); }
  let over = 0;
  for (const [kind, list] of Object.entries(kinds)) {
    const max = BUDGET[kind] || 0, bad = list.length > max; over += bad;
    console.log(`${bad ? 'FAIL' : 'known'} ${kind}: ${list.length} (budget ${max})`); if (bad || process.env.ALL) list.forEach(x => console.log('    ' + x));
  }
  for (const [kind, max] of Object.entries(BUDGET)) if ((kinds[kind] || []).length < max) console.log(`  lower the budget: ${kind} is now ${(kinds[kind] || []).length}, budget ${max}`);
  console.log(over ? `${over} kind(s) of problem over budget on ${screensRun} screens` : `${screensRun} screens checked, nothing new`);
  process.exit(over || !screensRun ? 1 : 0); // a pattern that matches nothing must not pass
})();
