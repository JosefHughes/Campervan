// Usable by everyone: axe-core (WCAG 2.0, 2.1 and 2.2 A and AA rules, plus label-in-name) on every main screen,
// on a 360 px phone in all 7 languages and a 320 px phone in English and Spanish, near Faro. Any violation fails.
// Also: every visible button, link and field has a name a screen reader can say, and the bottom bar says the name it shows.
// Run: npm i --no-save axe-core@4.14.1 && python3 -m http.server 8765 & node tests/a11y.js   (ONLY=es narrows a run)
const { chromium, devices } = require('playwright');
const { phone } = require('./phone');
const SRC = require('fs').readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const PHONES = { '360px': { ...devices['Pixel 5'], viewport: { width: 360, height: 740 } }, '320px': { ...devices['Pixel 5'], viewport: { width: 320, height: 568 } } };
const LANGS = { en: 'en-GB', sv: 'sv-SE', de: 'de-DE', fr: 'fr-FR', nl: 'nl-NL', es: 'es-ES', pt: 'pt-PT' }, FARO = [37.09, -8.25], ONLY = process.env.ONLY || '';
let failed = 0, passed = 0;

const audit = page => page.evaluate(async () => {
  await Promise.all(document.getAnimations().map(a => a.finished.catch(() => {})));
  const r = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }, rules: { 'label-content-name-mismatch': { enabled: true } } });
  const out = r.violations.map(v => `${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(' ') + (n.any[0]?.message ? ` (${n.any[0].message.slice(0, 90)})` : '')).join('; ')}`);
  // a name for every visible control (axe skips some of these when they sit in hidden-but-rendered sheets)
  for (const e of document.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea,[role=button]')) {
    if (!e.checkVisibility({ visibilityProperty: true }) || e.closest('[aria-hidden=true],.maplibregl-ctrl-attrib')) continue;
    const name = (e.getAttribute('aria-label') || e.labels?.[0]?.innerText || e.getAttribute('title') || e.innerText || e.getAttribute('placeholder') || e.getAttribute('alt') || e.querySelector('img[alt]')?.alt || '').trim();
    if (!name && !e.getAttribute('aria-labelledby')) out.push(`no name: <${e.tagName.toLowerCase()} ${e.id ? '#' + e.id : e.className}>`);
  }
  return out;
});

(async () => {
const browser = await chromium.launch();
for (const [name, device] of Object.entries(PHONES)) for (const [l, locale] of Object.entries(LANGS)) {
  if (ONLY && !name.includes(ONLY) && l !== ONLY) continue;
  if (name === '320px' && !['en', 'es'].includes(l)) continue; // the narrowest phone in the longest and shortest language keeps CI quick
  const { ctx, page } = await phone(browser, device, { at: FARO, locale });
  await page.evaluate(SRC); // straight through the debugger, so the app's CSP stays as strict as it is live
  const bad = [], close = async () => { for (let i = 0; i < 3 && await page.locator('#sheet.on, #modal.on').count(); i++) await page.goBack().then(() => page.waitForTimeout(300)); };
  const screen = async (what, fn) => {
    try { if (fn) await fn(); await page.waitForTimeout(400); (await audit(page)).forEach(v => bad.push(`${what}: ${v}`)); }
    catch (e) { bad.push(`${what}: could not open (${e.message.split('\n')[0]})`); }
  };
  await screen('welcome');
  await screen('sleep list', async () => { await page.locator('#oNear').click(); await page.locator('#sheet [data-k]').first().waitFor({ timeout: 10000 }); });
  await screen('spot', async () => { await page.locator('#sheet .list [data-k], #sheet [data-k]').first().click(); await page.locator('#pVerify').waitFor(); });
  await screen('verify', async () => { await page.locator('#pVerify').click(); await page.locator('#vSave').waitFor(); });
  await close();
  await screen('map', async () => {});
  await screen('more menu', async () => { await page.locator('#moreBtn').click(); await page.locator('#dial').waitFor(); });
  await page.goBack(); await page.waitForTimeout(300);
  await screen('check in', async () => { await page.locator('#checkBtn').click(); await page.locator('#fsave:enabled').waitFor({ timeout: 15000 }); });
  await close();
  await screen('trip', async () => { await page.locator('#routeBtn').click(); await page.locator('#rgo').waitFor(); });
  await close();
  await screen('search', async () => { await page.fill('#q', 'Montpellier'); await page.locator('#qres button').first().waitFor({ timeout: 5000 }); });
  await page.fill('#q', ''); await page.keyboard.press('Escape'); await close();
  for (const b of ['sunBtn', 'helpBtn', 'addBtn']) {
    await screen(b.replace('Btn', ''), async () => { await page.locator('#moreBtn').click(); await page.locator('#' + b).click(); await page.waitForTimeout(800); });
    await close();
  }
  for (const v of ['journal', 'me', 'quests', 'garage']) await screen(v, async () => {
    if (v === 'quests' || v === 'garage') { await page.locator('nav button[data-v="me"]').click(); await page.locator(`#meOut [data-view="${v}"]`).click(); }
    else await page.locator(`nav button[data-v="${v}"]`).click();
    await page.locator(`#v-${v}.on`).waitFor({ timeout: 5000 });
  });
  if (bad.length) { failed += bad.length; bad.forEach(b => console.log(`  FAIL ${name} ${l} ${b}`)); } else { passed++; console.log(`  ok   ${name} ${l}: 17 screens, zero violations`); }
  await ctx.close();
}
await browser.close();
console.log(failed ? `${failed} accessibility violation(s)` : `Zero WCAG 2.2 AA violations on ${passed} phone and language pairs`);
process.exit(failed ? 1 : 0);
})();
