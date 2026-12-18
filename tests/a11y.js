// Usable by everyone: zero WCAG 2.2 AA violations (axe-core) on every screen a traveller reaches, in English, Portuguese
// and German, on a Pixel 5 and a 320 px phone. Checks contrast, screen-reader names, ARIA, targets, language, focus order.
// Run: npm i --no-save axe-core@4.14.1; python3 -m http.server 8765 & node tests/a11y.js   (ONLY=pt narrows a run)
const { chromium, devices } = require('playwright');
const { phone } = require('./phone');
const AXE = require('fs').readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const RUNS = [['Pixel 5', devices['Pixel 5'], 'en-GB'], ['Pixel 5', devices['Pixel 5'], 'pt-PT'], ['Pixel 5', devices['Pixel 5'], 'de-DE'], ['320px', { ...devices['Pixel 5'], viewport: { width: 320, height: 568 } }, 'en-GB']];
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'], ONLY = process.env.ONLY || '';
let failed = 0, screens = 0;

(async () => {
const browser = await chromium.launch();
for (const [name, device, locale] of RUNS) {
  if (ONLY && !name.includes(ONLY) && !locale.startsWith(ONLY)) continue;
  const { page } = await phone(browser, device, { at: [37.09, -8.25], locale });
  const scan = async what => {
    await page.waitForTimeout(500);
    await page.evaluate(() => Promise.all(document.getAnimations().map(a => a.finished.catch(() => {}))));
    if (!await page.evaluate(() => !!window.axe)) await page.evaluate(AXE);
    const { violations } = await page.evaluate(t => axe.run(document, { runOnly: { type: 'tag', values: t }, resultTypes: ['violations'] }), TAGS);
    screens++; if (process.env.V) console.log(`  scanned ${name} ${locale} ${what}`);
    for (const v of violations) for (const n of v.nodes.slice(0, 3)) { failed++; console.log(`  FAIL ${name} ${locale} ${what}: ${v.id} on ${n.target.join(' ')}: ${(n.failureSummary || '').split('\n')[1]?.trim()}`); }
  };
  const close = async () => { for (let i = 0; i < 4 && await page.locator('#sheet.on, #modal.on').count(); i++) await page.goBack().then(() => page.waitForTimeout(300)); };
  const more = async id => { if (!await page.locator('#' + id).isVisible()) await page.locator('#moreBtn').click(); await page.locator('#' + id).click(); };
  const step = async (what, fn) => { try { await fn(); await scan(what); } catch (e) { failed++; console.log(`  FAIL ${name} ${locale} ${what}: could not open (${e.message.split('\n')[0]})`); } await close(); };

  await scan('welcome');
  await page.locator('#oNear').click(); await page.locator('#sheet [data-k]').first().waitFor({ timeout: 10000 });
  await scan('tonight list');
  await page.locator('#sheet [data-k]').first().click(); await page.locator('#pVerify').waitFor();
  await scan('spot');
  await page.locator('#pVerify').click(); await scan('verify');
  await close();
  await scan('map');
  await step('check in', async () => { await page.locator('#checkBtn').click(); await page.locator('#fsave:enabled').waitFor({ timeout: 15000 }); });
  await page.locator('#moreBtn').click(); await scan('more menu'); await page.locator('#moreBtn').click();
  for (const id of ['sunBtn', 'helpBtn', 'addBtn']) await step(id, () => more(id));
  await step('filtered list', async () => { await page.locator('#tonightBtn').click(); await page.locator('#tfil button').nth(1).click(); });
  await step('search', async () => { await page.fill('#q', 'Montpellier'); await page.locator('#qres button').first().waitFor({ timeout: 5000 }); });
  await step('trip planner', () => page.locator('#routeBtn').click());
  await step('journal', () => page.locator('nav [data-v=journal]').click());
  await step('journal check in', async () => { await page.locator('nav [data-v=journal]').click(); await page.locator('#jNew').click(); await page.locator('#fsave').waitFor(); });
  await step('me, every section open', async () => { await page.locator('nav [data-v=me]').click(); await page.locator('#v-me details').evaluateAll(ds => ds.forEach(d => { d.open = true; })); });
  for (const id of ['editProf', 'fbOpen']) await step('me > ' + id, async () => { await page.locator('nav [data-v=me]').click(); await page.locator('#' + id).click(); await page.locator('#sheet.on, #modal.on').first().waitFor(); });
  if (page.errors.length) { failed++; console.log(`  FAIL ${name} ${locale}: script errors ${page.errors.join(' | ')}`); }
  await page.context().close();
}
await browser.close();
console.log(failed ? `${failed} accessibility problem(s) on ${screens} screens` : `Zero WCAG 2.2 AA violations on ${screens} screens`);
process.exit(failed ? 1 : 0);
})();
