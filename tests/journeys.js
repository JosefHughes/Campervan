// The 8 core traveller journeys, on 3 phone sizes, in every app language, near Faro on the winter sun coast:
// find tonight, open a spot, navigate, verify, check in, plan a trip, search a town, offline; and the best bet card near a sight.
// Each journey must finish with zero script errors, no sideways scrolling, its main button on screen (not under the tab bar)
// and, outside English, no English left on screen. Run: python3 tests/serve.py & node tests/journeys.js
// ONLY=pt or ONLY=iPhone narrows a run while fixing.
const { chromium, devices } = require('playwright');
const { phone, englishIn, sameAsEnglish } = require('./phone');

const PHONES = { 'Pixel 5': devices['Pixel 5'], 'iPhone SE': devices['iPhone SE'], '320px Android': { ...devices['Pixel 5'], viewport: { width: 320, height: 568 } } };
const LANGS = { en: 'en-GB', sv: 'sv-SE', de: 'de-DE', fr: 'fr-FR', nl: 'nl-NL', es: 'es-ES', pt: 'pt-PT', it: 'it-IT' };
const FARO = [37.09, -8.25], ONLY = process.env.ONLY || '';
let failed = 0, passed = 0;
const shown = {}; // what each journey shows in English on each phone: the same words in another language are English left over, even when no phrase table knows them
const fail = what => { console.log('  FAIL ' + what); failed++; };

// on screen, above the tab bar (or in it), and the topmost thing at its centre (nothing covers it)
const reachable = (page, sel) => page.locator(sel).first().evaluate(async e => {
  await Promise.all(document.getAnimations().map(a => a.finished.catch(() => {}))); // sheets slide in
  const r = e.getBoundingClientRect(), nav = document.querySelector('nav').getBoundingClientRect().top, x = r.left + r.width / 2, y = r.top + r.height / 2;
  return r.width > 0 && r.top >= 0 && (r.bottom <= nav || !!e.closest('nav')) && r.left >= 0 && r.right <= innerWidth && (e === document.elementFromPoint(x, y) || e.contains(document.elementFromPoint(x, y)));
}).catch(() => false);

// Words squeezed on top of each other: a button, link or label narrower than its text ("Navega4.2 km"). The app sets
// min-width:0 on everything, so a nowrap label shrinks under its text instead of growing; ellipsis and scrolling rows are fine.
const clipped = page => page.evaluate(() => {
  const nav = document.querySelector('nav').getBoundingClientRect().top, out = [];
  for (const e of document.querySelectorAll('button, a, button *, a *, label, .chip, .tier')) {
    const cs = getComputedStyle(e), r = e.getBoundingClientRect();
    if (!e.checkVisibility() || cs.display === 'inline' || e instanceof SVGElement || !r.width || r.bottom < 0 || r.top > nav || cs.overflowX !== 'visible' || cs.textOverflow === 'ellipsis' || e.closest('[translate=no] svg')) continue;
    if (e.scrollWidth > e.clientWidth + 1 && e.textContent.trim()) out.push(e.textContent.trim().replace(/\s+/g, ' ').slice(0, 30));
  }
  return [...new Set(out)];
});

(async () => {
const browser = await chromium.launch();
// The three phones run at once; on each, English comes first because the other languages are compared with it.
await Promise.all(Object.entries(PHONES).map(async ([name, device]) => { for (const [l, locale] of Object.entries(LANGS)) {
  if (ONLY && !name.includes(ONLY) && l !== ONLY && !(l === 'en' && LANGS[ONLY])) continue; // English always runs: other languages are compared with it
  const { ctx, page } = await phone(browser, device, { at: FARO, locale });
  const english = l === 'en' ? async () => [] : englishIn(l), same = sameAsEnglish(l), bad = [];
  const journey = async (what, fn) => {
    const before = page.errors.length;
    try { await fn(); } catch (e) { bad.push(`${what}: ${e.message.split('\n')[0]}`); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-${l}-${what}.png` }); }
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth).catch(() => 0);
    if (wide > 0) bad.push(`${what}: scrolls sideways by ${wide} px`);
    const squeezed = await clipped(page).catch(() => []); if (squeezed.length) bad.push(`${what}: text squeezed in ${squeezed.slice(0, 4).join(' | ')}`);
    if (page.errors.length > before) bad.push(`${what}: script error ${page.errors.slice(before).join(' | ')}`);
    const key = name + '|' + what, seen = l === 'en' || shown[key] ? await same(page, shown[key]).catch(() => []) : [];
    if (l === 'en') shown[key] = seen;
    const left = [...new Set([...await english(page).catch(() => []), ...(l === 'en' ? [] : seen)])]; if (left.length) bad.push(`${what}: English left ${left.slice(0, 4).join(' | ')}`);
  };
  const must = async (ok, why) => { if (!await ok) throw new Error(why); };
  const close = async () => { for (let i = 0; i < 3 && await page.locator('#sheet.on, #modal.on').count(); i++) await page.goBack().then(() => page.waitForTimeout(300)); };
  await page.evaluate(() => navigator.serviceWorker.ready);

  await journey('find tonight', async () => {
    await page.locator('#oNear').click();
    await page.locator('#sheet [data-k]').first().waitFor({ timeout: 10000 });
    await must(reachable(page, '#sheet [data-k]'), 'first sleep spot is not on screen');
  });
  await journey('open a spot', async () => {
    await page.locator('#sheet .list [data-k], #sheet [data-k]').first().click(); await page.waitForTimeout(700);
    await must(page.locator('#pVerify').count().then(n => n === 1), 'spot page did not open');
  });
  await journey('navigate', async () => {
    await must(reachable(page, '#sheet a[href*="maps/dir"]'), 'Navigate is not on screen without scrolling');
    await must(page.locator('#sheet a[href*="maps/dir"]').first().getAttribute('href').then(h => /destination=-?\d+\.\d+,-?\d+\.\d+/.test(h)), 'Navigate has no destination');
  });
  // Issue #197: may I stay, is it open, what does it cost, what is there and Navigate, all on screen before any scrolling, even for the longest answers.
  await journey('the basics at a glance', async () => {
    const seen = () => page.evaluate(() => { const nav = document.querySelector('nav').getBoundingClientRect().top, top = document.querySelector('#sheet .top').getBoundingClientRect().bottom, card = document.querySelector('#sheet .stay'), r = card.getBoundingClientRect();
      return { rows: card.children.length, cells: card.querySelectorAll('.basics li').length, ok: sheet.scrollTop === 0 && r.top >= top - 52 && [...document.querySelectorAll('#sheet .go a')].every(a => a.getBoundingClientRect().bottom <= nav) && r.bottom <= nav }; });
    const real = await seen(); await must(real.ok && real.rows >= 3 && real.cells === 4, 'the first spot hides an answer: ' + JSON.stringify(real));
    const back = await page.evaluate(() => { const k = selKey, q = getPoi(k), n = new Date().getMonth(), t = new Date().toISOString().slice(0, 10);
      POI.set('basics', { ...q, k: 'basics', t: 'camp', n: 'Siljansbadets Camping', _sea: undefined, g: { phone: '+46 248 562 57', _ed: new Date(Date.now() - 800 * 864e5).toISOString().slice(0, 10), _web: { t, pr: [250, 350], two: 1, open: [(n + 3) % 12 + 1, (n + 7) % 12 + 1], oq: 'q', pq: 'q' } } }); openPoi('basics'); return k; });
    const long = await seen(); await page.evaluate(k => { POI.delete('basics'); openPoi(k); }, back);
    await must(long.ok && long.rows === 4 && long.cells === 4, 'the longest answers push something off screen: ' + JSON.stringify(long));
  });
  await journey('verify', async () => {
    await page.locator('#pVerify').click(); await page.waitForTimeout(500);
    await page.locator('#sheet [data-q=overnight] [data-v=yes]').click();
    await page.locator('#vSave').scrollIntoViewIfNeeded(); await must(reachable(page, '#vSave'), 'Send is covered');
    await page.locator('#vSave').click();
    // Sent from the outbox in the background: a busy machine takes longer than any fixed pause.
    const sent = () => page.posts.some(p => p.k === 'r' && p.d?.overnight === 'yes'); for (let i = 0; i < 100 && !sent(); i++) await page.waitForTimeout(100);
    await must(sent(), 'the check was not shared'); await page.waitForTimeout(600);
  });
  await close();
  await journey('check in', async () => {
    await page.locator('nav [data-v=journal]').click(); await page.waitForTimeout(400); await must(reachable(page, '#jNew'), 'Check in button is not on screen');
    await page.locator('#jNew').click();
    await page.locator('#fsave:enabled').waitFor({ timeout: 15000 });
    await must(reachable(page, '#fsave'), 'Check in (second tap) is not on screen without scrolling');
    await page.locator('#fsave').click(); await page.waitForTimeout(600);
    await must(page.evaluate(() => JSON.parse(localStorage.getItem('stillspot.v2')).checkins.length === 1), 'the night was not saved');
  });
  await close();
  await journey('open the trip planner', async () => {
    await must(reachable(page, '#routeBtn'), 'Plan a trip button is not on screen');
    await page.locator('#routeBtn').click(); await page.locator('#rgo').waitFor();
  });
  await journey('plan a trip', async () => {
    await page.locator('[data-place=from]').click(); await page.locator('[data-how=me]').click(); await page.locator('[data-place=to]').click();
    await page.fill('#rq', 'Montpellier'); await page.locator('#rres button').first().click({ timeout: 15000 }); await page.locator('#rkind').waitFor();
    await page.locator('#rgo').scrollIntoViewIfNeeded(); await must(reachable(page, '#rgo'), 'Plan button is covered');
    await page.locator('#rgo').click();
    await page.locator('.day summary').first().click({ timeout: 15000 }); await page.locator('#rout [data-k]').first().waitFor({ timeout: 15000 });
    await must(page.locator('#rout [data-k]').count().then(n => n >= 3), 'the trip has no sleep spot for each night');
  });
  await close();
  await journey('search a town', async () => {
    await page.fill('#q', 'Montpellier'); const town = page.locator('#qres button', { hasText: 'Occitania' }).first(); await town.waitFor({ timeout: 15000 });
    await must(reachable(page, '#qres button:has-text("Occitania")'), 'the town is not on screen');
    await town.click();
    await page.locator('#sheet .list [data-k]').first().waitFor({ timeout: 10000 });
    await must(page.locator('#sheet h2').innerText().then(t => /Montpellier/.test(t)), 'the list is not about the town');
  });
  await close();
  // Issue #210: a best bet near a sight keeps its name, facts and Navigate on the first screen, also when it was learned from your nights, and the photo's distance is from the place.
  await journey('best bet near a sight', async () => {
    let stay = ''; // the nights to learn from are of the best bet's own kind, whichever place new data puts first
    for (const nights of [0, 3]) {
      const r = await page.evaluate(async ([n, stay]) => { const was = S.checkins; S.checkins = [...was, ...Array.from({ length: n }, (_, i) => ({ id: 'n' + i, t: Date.now() - (i + 2) * 864e5, stay }))]; await openTonight({ lat: 63.18, lon: 14.64 }); S.checkins = was;
        const p = getPoi(document.querySelector('#pick .pk').dataset.k); return { stay: p.t === 'camp' ? 'campsite' : 'aire', km: kmTxt(hav(p, sightNear(p)[0])), said: document.querySelector('#pick .cap small:last-child').textContent, learned: !!document.querySelector('#pick p.muted'), top: sheet.scrollTop }; }, [nights, stay]); stay = r.stay;
      await must(r.said.includes(r.km) && (l !== 'en' || r.said === r.km + ' from this place') && r.learned === !!nights && !r.top, 'the photo does not say how far the sight is from the place: ' + JSON.stringify(r));
      await must(reachable(page, '#pick .pk'), 'the best bet is not on the first screen'); await must(reachable(page, '#pick a'), 'Navigate on the best bet is not on the first screen');
    }
    // Håverud has the tallest card of the 142 Nordic sights: two lines of name, a long answer, a price and every sign.
    await page.evaluate(() => openTonight(Object.values(C.LM).find(L => /^Håverud/.test(L.name)))); await must(reachable(page, '#pick a'), 'Navigate is not on the first screen at Håverud');
  });
  await close();
  await journey('offline', async () => {
    await ctx.setOffline(true); await page.reload();
    await page.locator('#tonightBtn').click({ timeout: 10000 });
    await page.locator('#sheet [data-k]').first().waitFor({ timeout: 10000 });
    await must(page.locator('#sheet [data-k]').count().then(n => n > 3), 'no sleep spots offline');
    await ctx.setOffline(false);
  });
  if (bad.length) bad.forEach(b => fail(`${name} ${l}: ${b}`)); else { passed++; console.log(`  ok   ${name} ${l}: all 8 journeys`); }
  await ctx.close();
} }));
await browser.close();
console.log(failed ? `${failed} journey(s) failed, ${passed} phone and language pairs passed` : `All 8 journeys pass on ${passed} phone and language pairs`);
process.exit(failed ? 1 : 0);
})();
