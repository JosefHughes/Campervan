// WCAG 2.2 AA on every main screen (axe-core): onboarding, map, sleep list, spot, verify, check-in, trip, journal, Me,
// quests, van, sun, help pins, add a spot, search, show an officer, in English and Spanish, on a Pixel 5 near Faro, with text at 200%.
// Fails on any violation. Run: python3 -m http.server 8765 & node tests/a11y.js (needs: npm i --no-save axe-core@4)
const { chromium, devices } = require('playwright');
const { phone } = require('./phone');
const AXE = require('fs').readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const FARO = [37.09, -8.25];
let failed = 0;

async function audit(page, where) {
  await page.waitForTimeout(400);
  await page.evaluate(() => Promise.all(document.getAnimations().map(a => a.finished.catch(() => {}))));
  if (!await page.evaluate(() => !!window.axe)) await page.evaluate(AXE);
  const v = await page.evaluate(() => axe.run(document, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    exclude: [['.maplibregl-canvas'], ['.maplibregl-ctrl-attrib']]
  }).then(r => r.violations.map(v => ({ id: v.id, help: v.help, nodes: v.nodes.slice(0, 4).map(n => n.target.join(' ') + (n.any[0]?.message ? ' :: ' + n.any[0].message : '')) }))));
  // Standard 2 asks more than WCAG's 24 px: every tap target 44 px tall and wide (inline links inside a sentence excepted).
  const small = await page.evaluate(() => [...document.querySelectorAll('button, a[href], input:not([type=hidden]), select, [role=button], summary')].filter(e => {
    const r = (e.matches('[type=checkbox], [type=radio]') && e.closest('label') || e).getBoundingClientRect(), st = getComputedStyle(e);
    if (!r.width || !e.offsetParent || st.visibility === 'hidden' || r.bottom < 0 || r.top > innerHeight * 3) return false;
    if (e.closest('.maplibregl-ctrl-attrib, .maplibregl-marker')) return false;
    if ((e.matches('a, .link') && st.display === 'inline')) return false;
    return r.height < 43.5 || r.width < 43.5;
  }).map(e => `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}${e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).join('.') : ''} "${(e.getAttribute('aria-label') || e.textContent).trim().slice(0, 24)}" ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`));
  if (small.length) v.push({ id: 'target-44', help: 'tap targets under 44 px', nodes: small });
  for (const x of v) { failed++; console.log(`  FAIL ${where}: ${x.id} (${x.help})`); x.nodes.slice(0, 40).forEach(n => console.log('       ' + n)); }
  if (!v.length) console.log(`  ok ${where}`);
}

(async () => {
  const browser = await chromium.launch();
  for (const [l, locale] of [['en', 'en-GB'], ['es', 'es-ES']]) {
    const { ctx, page } = await phone(browser, devices['Pixel 5'], { at: FARO, locale });
    const back = async () => { for (let i = 0; i < 4 && await page.locator('#sheet.on, #modal.on').count(); i++) await page.goBack().then(() => page.waitForTimeout(300)); };
    const at = w => `${l} ${w}`;
    await page.evaluate(() => navigator.serviceWorker.ready);
    await audit(page, at('welcome'));
    await page.locator('#oNear').click(); await page.locator('#sheet [data-k]').first().waitFor({ timeout: 10000 });
    await audit(page, at('sleep list'));
    await page.locator('#sheet [data-k]').first().click(); await page.locator('#pVerify').waitFor();
    await audit(page, at('spot'));
    if (await page.locator('#pCop').count()) { await page.locator('#pCop').click(); await audit(page, at('show an officer')); await page.goBack(); await page.waitForTimeout(300); }
    await page.locator('#pVerify').click(); await page.waitForTimeout(500);
    await audit(page, at('verify'));
    await back(); await audit(page, at('map'));
    await page.locator('#checkBtn').click(); await page.locator('#fsave:enabled').waitFor({ timeout: 15000 });
    await audit(page, at('check in'));
    await back(); await page.locator('#routeBtn').click(); await page.waitForTimeout(500);
    await audit(page, at('trip'));
    await back(); await page.locator('nav [data-v=journal]').click(); await audit(page, at('journal'));
    await page.locator('nav [data-v=me]').click(); await audit(page, at('me'));
    for (const v of ['quests', 'garage']) { await page.locator(`[data-view=${v}]`).click(); await audit(page, at(v)); await page.goBack(); await page.waitForTimeout(300); }
    await page.locator('nav [data-v=map]').click();
    for (const b of ['sunBtn', 'helpBtn', 'addBtn']) { await page.locator('#moreBtn').click(); await page.locator('#' + b).click(); await audit(page, at(b.replace('Btn', ''))); await back(); }
    await page.fill('#q', 'Faro'); await page.waitForTimeout(1200); await audit(page, at('search')); await page.fill('#q', ''); await back();
    await page.locator('nav [data-v=me]').click();
    await page.evaluate(() => document.documentElement.style.setProperty('font-size', '200%', 'important'));
    await audit(page, at('me at 200% text'));
    await page.locator('nav [data-v=map]').click(); await audit(page, at('map at 200% text'));
    if (page.errors.length) { failed++; console.log(`  FAIL ${l}: script errors ${page.errors.join(' | ')}`); }
    await ctx.close();
  }
  await browser.close();
  console.log(failed ? `${failed} accessibility failures` : 'Every screen passes WCAG 2.2 AA');
  process.exit(failed ? 1 : 0);
})();
