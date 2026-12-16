// Store listings and images for Google Play and the App Store, all made from one source:
// texts from store/listing/<lang>.json, icons from store/icon.svg, screenshots from the running app.
// Writes fastlane's layout to store/out/ (android/ for supply, ios/ for deliver).
// Run: python3 -m http.server 8765 & node store/assets.js [--shots]
// Screenshots need the real map tiles and weather, so CI makes them; locally they show the offline map.
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://localhost:8765/';
const OUT = path.join(__dirname, 'out');
const LANGS = { en: ['en-US', 'en-US'], sv: ['sv-SE', 'sv'], de: ['de-DE', 'de-DE'], fr: ['fr-FR', 'fr-FR'], nl: ['nl-NL', 'nl-NL'] }; // [Play, Apple]
const SITE = 'https://stillspot.app/';
const HOME = { latitude: 59.33, longitude: 18.06 };
const SIZES = { android: [1080, 1920], ios: [1290, 2796] }; // Play phone 9:16; App Store 6.9" display
const ICON = fs.readFileSync(path.join(__dirname, 'icon.svg'), 'utf8');
const FONT = fs.readFileSync(path.join(__dirname, '../vendor/fonts/fredoka-latin.woff2')).toString('base64');
const shots = process.argv.includes('--shots');

const write = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text.trim() + '\n'); };
const esc = s => s.replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c]);

async function render(browser, html, [w, h], file) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.setContent(`<!DOCTYPE html><html><head><style>
    @font-face{font-family:Fredoka;src:url(data:font/woff2;base64,${FONT})}
    body{margin:0;width:${w}px;height:${h}px;overflow:hidden;font-family:Fredoka,sans-serif;background:#0a2126;color:#fff}
    svg{display:block}</style></head><body>${html}</body></html>`, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await page.screenshot({ path: file });
  await page.close();
}

const feature = tag => `<div style="display:flex;align-items:center;gap:56px;height:100%;padding:0 72px;box-sizing:border-box;background:linear-gradient(120deg,#0a2126 40%,#5b2d5e 100%)">
  <div style="width:300px;height:300px;border-radius:64px;overflow:hidden;flex:none">${ICON.replace('<svg', '<svg width="300" height="300"')}</div>
  <div><div style="font-size:104px;font-weight:600;line-height:1">Stillspot</div><div style="font-size:46px;color:#ffd166;margin-top:18px;line-height:1.15">${esc(tag)}</div></div></div>`;

// A captioned frame around one app screen, the same layout for both stores.
const frame = (caption, png, [w, h]) => { const pw = Math.round(w * .78), top = Math.round(h * .2);
  return `<div style="height:100%;background:linear-gradient(180deg,#ff8c5a 0%,#d4508f 45%,#0a2126 100%);text-align:center">
  <div style="height:${top}px;display:flex;align-items:center;justify-content:center;padding:0 ${Math.round(w * .08)}px;font-size:${Math.round(w * .068)}px;font-weight:600;line-height:1.15">${esc(caption)}</div>
  <img src="data:image/png;base64,${png.toString('base64')}" style="width:${pw}px;border-radius:${Math.round(w * .05)}px;border:${Math.round(w * .012)}px solid #0e2a30;box-shadow:0 20px 60px #0008"></div>`; };

// The five app screens the captions describe, in one language.
async function appScreens(browser, lang) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: LANGS[lang][1], geolocation: HOME, permissions: ['geolocation'] });
  const page = await ctx.newPage(), out = [];
  const tidy = () => page.evaluate(() => { // Store builds are named Stillspot; the web rename lands with the domain.
    document.querySelector('.maplibregl-compact-show')?.classList.remove('maplibregl-compact-show');
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); while (w.nextNode()) w.currentNode.nodeValue = w.currentNode.nodeValue.replace(/Roamquest/g, 'Stillspot'); });
  const snap = async () => { await page.waitForTimeout(2500); await tidy(); out.push(await page.screenshot()); };
  const tap = sel => page.locator(sel).first().click({ timeout: 8000 }).then(() => page.waitForTimeout(600)).catch(() => {});
  await page.goto(BASE + '?src=store');
  await page.waitForSelector('#modal.on', { timeout: 15000 });
  await tap('#oNear');
  await page.locator('#sheet [data-k]').first().waitFor({ timeout: 15000 });
  await tap('[data-close]'); await snap(); // 1 map with fresh spots around you
  await tap('#tonightBtn'); await snap(); // 2 sleep spots near here
  await tap('#sheet [data-k]'); await page.locator('#sheet details.rules summary').click().catch(() => {}); await snap(); // 3 spot page with the country's rules
  await tap('[data-close]'); await tap('#routeBtn'); await tap('[data-set="from"][data-how="me"]');
  await page.fill('#rq', 'Åre').catch(() => {}); await page.locator('#rres button').first().waitFor({ timeout: 8000 }).catch(() => {});
  await tap('#rres button'); await tap('#rgo'); await page.locator('#rout [data-k]').first().waitFor({ timeout: 20000 }).then(() => page.locator('#rout').scrollIntoViewIfNeeded()).catch(() => {}); await snap(); // 4 trip plan
  await tap('[data-close]'); await tap('nav button[data-v=quests]'); await snap(); // 5 quests
  await ctx.close();
  return out;
}

(async () => {
  fs.rmSync(OUT, { recursive: true, force: true });
  const browser = await chromium.launch();
  for (const [lang, [play, apple]] of Object.entries(LANGS)) {
    const L = require(`./listing/${lang}.json`), A = `${OUT}/android/${play}`, I = `${OUT}/ios/${apple}`;
    write(`${A}/title.txt`, L.title); write(`${A}/short_description.txt`, L.short); write(`${A}/full_description.txt`, L.full);
    write(`${A}/changelogs/default.txt`, L.whatsnew); write(`${A}/video.txt`, '');
    write(`${I}/name.txt`, L.title); write(`${I}/subtitle.txt`, L.subtitle); write(`${I}/description.txt`, L.full);
    write(`${I}/keywords.txt`, L.keywords); write(`${I}/promotional_text.txt`, L.promo); write(`${I}/release_notes.txt`, L.whatsnew);
    write(`${I}/privacy_url.txt`, SITE + 'legal.html'); write(`${I}/support_url.txt`, SITE + 'legal.html'); write(`${I}/marketing_url.txt`, SITE);
    await render(browser, feature(L.feature), [1024, 500], `${A}/images/featureGraphic.png`);
    if (!shots) continue;
    const screens = await appScreens(browser, lang);
    for (const [i, png] of screens.entries()) {
      await render(browser, frame(L.captions[i], png, SIZES.android), SIZES.android, `${A}/images/phoneScreenshots/${i + 1}.png`);
      await render(browser, frame(L.captions[i], png, SIZES.ios), SIZES.ios, `${OUT}/ios/screenshots/${apple}/${i + 1}.png`);
    }
    console.log(lang, screens.length, 'screens');
  }
  // Icons: Play listing 512, App Store 1024 (no transparency), adaptive/maskable for Android and the web app.
  const icon = n => `<div style="width:${n}px;height:${n}px">${ICON.replace('<svg', `<svg width="${n}" height="${n}"`)}</div>`;
  for (const play of Object.values(LANGS).map(l => l[0])) await render(browser, icon(512), [512, 512], `${OUT}/android/${play}/images/icon.png`);
  await render(browser, icon(1024), [1024, 1024], `${OUT}/ios/AppIcon-1024.png`);
  await render(browser, icon(512), [512, 512], `${OUT}/icon-maskable-512.png`);
  await render(browser, `<div style="display:grid;place-items:center;height:100%"><div style="border-radius:22%;overflow:hidden">${icon(600)}</div></div>`, [2732, 2732], `${OUT}/ios/Splash-2732.png`);
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
