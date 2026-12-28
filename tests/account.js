// Accounts end to end against the real Worker and a local D1: passkeys (Chrome's virtual authenticator), recovery codes,
// two phones editing offline and merging, export, delete, and the one-time move from the old github.io address.
// Run: npx wrangler d1 execute stillspot --local --file worker/schema.sql && npx wrangler dev --port 8787 & node tests/account.js
const { chromium, devices } = require('playwright');
const zlib = require('zlib');

const BASE = process.env.BASE || 'http://localhost:8787/';
let failed = 0;
const check = (ok, what) => { console.log((ok ? '  ok   ' : '  FAIL ') + what); if (!ok) failed++; };
const ck = (id, name, date) => ({id, t: Date.parse(date), key: null, lat: 59.33, lon: 18.06, name, cc: 'Sweden', date, nights: 1, km: '', spend: '', stay: 'free'});
const seed = (name, checkins, extra = {}) => ({v: 2, profile: {name, van: 'Van', created: '2026-12-01'}, checkins, ...extra});

async function phone(browser, state, path = '') {
  const ctx = await browser.newContext({ ...devices['Pixel 5'] });
  await ctx.route(u => !u.href.startsWith(BASE), r => r.abort());
  if (state) await ctx.addInitScript(s => { if (!localStorage.getItem('stillspot.v2')) localStorage.setItem('stillspot.v2', s); }, JSON.stringify(state));
  const page = await ctx.newPage();
  page.errors = []; page.on('pageerror', e => page.errors.push(e.message));
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  await page.goto(BASE + path);
  await page.waitForFunction(() => window.StillAccount && document.querySelector('#nav'));
  return { ctx, page };
}
const me = async page => { await page.locator('#nav [data-v=me]').click(); await page.waitForSelector('#meOut #meSet'); await page.evaluate(() => document.querySelectorAll('#meMenu > details').forEach(d => { d.open = true; })); };
const local = page => page.evaluate(() => JSON.parse(localStorage.getItem('stillspot.v2')));
const names = s => (s.checkins || []).map(c => c.name).sort().join(',');
const synced = page => page.waitForFunction(() => window.StillAccount.signedIn && !window.StillAccount.pending && window.StillAccount.lastSync, null, { timeout: 15000 });

(async () => {
  const browser = await chromium.launch();

  console.log('Phone A creates an account with a passkey');
  const A = await phone(browser, seed('Ana', [ck('a1', 'Lake A', '2026-12-01'), ck('a2', 'Forest A', '2026-12-02')]));
  await me(A.page);
  await A.page.locator('#acNew').click();
  await A.page.waitForSelector('#acShow');
  const code = await A.page.locator('#acShow').textContent();
  check(/^[A-Z2-9]{5}(-[A-Z2-9]{5}){3}$/.test(code), 'recovery code shown: ' + code);
  await A.page.locator('#acDone').click();
  await synced(A.page);
  check(await A.page.locator('#acState').count() === 1, 'Me shows the account as saved');

  console.log('Phone B signs in with the recovery code and keeps its own night');
  const B = await phone(browser, seed('Traveller', [ck('b1', 'Coast B', '2026-12-03')]));
  await me(B.page);
  await B.page.locator('#acIn').click();
  await B.page.locator('#acIn2').fill(code.toLowerCase().replace(/-/g, ' '));
  await B.page.locator('#acGo').click();
  await synced(B.page);
  let b = await local(B.page);
  check(names(b) === 'Coast B,Forest A,Lake A', 'B has both phones\' nights: ' + names(b));
  check(b.profile.name === 'Ana', 'B takes the account\'s profile on first sign-in');

  console.log('Both phones change things offline, then merge');
  await A.page.evaluate(() => window.StillAccount.sync()); // A picks up B's night
  check(names(await local(A.page)) === 'Coast B,Forest A,Lake A', 'A gets B\'s night');
  // A turns simple mode on, B changes the fuel price, both offline, through the app's own settings form.
  await A.ctx.setOffline(true); await B.ctx.setOffline(true);
  await me(A.page); await A.page.locator('#sEasy').check();
  await me(B.page); await B.page.locator('#sF').fill('5.55'); await B.page.locator('#sF').dispatchEvent('change');
  await A.ctx.setOffline(false); await B.ctx.setOffline(false);
  await B.page.evaluate(() => window.StillAccount.sync());
  await A.page.evaluate(() => window.StillAccount.sync());
  await B.page.evaluate(() => window.StillAccount.sync());
  const a = await local(A.page); b = await local(B.page);
  check(a.settings.easy === true && a.settings.fuel === 5.55, 'A keeps its own change and gets B\'s');
  check(b.settings.easy === true && b.settings.fuel === 5.55, 'B ends with the same journey');

  console.log('Passkey sign-in, export and delete');
  await A.page.evaluate(() => window.StillAccount.signOut());
  await me(A.page);
  await A.page.locator('#acIn').click();
  await A.page.locator('#acPk').click();
  await synced(A.page);
  check(true, 'A signs back in with its passkey (signature checked by the Worker)');
  const ex = await A.page.evaluate(() => window.StillAccount.exportAll());
  check(ex.account.passkeys.length === 1 && names(ex.journey) === 'Coast B,Forest A,Lake A', 'export has the account and the whole journey');
  await A.page.evaluate(() => window.StillAccount.remove());
  check(!(await A.page.evaluate(() => window.StillAccount.signedIn)) && names(await local(A.page)).includes('Lake A'), 'delete signs out and keeps the phone\'s journey');
  const gone = await B.page.evaluate(c => window.StillAccount.recover(c).then(() => 'in', e => e.message), code);
  check(gone === 'unknown code', 'the deleted account is gone for every phone');

  console.log('Moving from the old github.io address');
  const parcel = { ls: { 'stillspot.v2': JSON.stringify(seed('Old', [ck('o1', 'Old spot', '2026-11-01')])), 'stillspot.device': 'abc123' }, photos: { ph_1: 'data:image/jpeg;base64,AAAA' } };
  const packed = zlib.gzipSync(JSON.stringify(parcel)).toString('base64url');
  const C = await phone(browser, null, '#carry=' + packed);
  await C.page.waitForFunction(() => document.querySelector('#toasts')?.textContent.includes('moved here'), null, { timeout: 10000 });
  const c = await local(C.page);
  check(names(c) === 'Old spot' && c.profile.name === 'Old', 'old journey arrives');
  check(await C.page.evaluate(() => localStorage.getItem('stillspot.device')) === 'abc123', 'device secret arrives, so shared posts can still be deleted');
  check(!(await C.page.evaluate(() => location.hash)).includes('carry'), 'the address bar is cleaned');

  console.log('The old github.io app hands its data over by itself once stillspot.app answers');
  const D = await browser.newContext({ ...devices['Pixel 5'], serviceWorkers: 'block' });
  await D.route(u => true, async r => { // both addresses are served from the local Worker
    const u = new URL(r.request().url()), gh = u.hostname === 'josefhughes.github.io' && u.pathname.startsWith('/Campervan/');
    if (!gh && u.hostname !== 'stillspot.app') return r.abort();
    try { await r.fulfill({ response: await r.fetch({ url: BASE + u.pathname.slice(gh ? 11 : 1) + u.search }) }); } catch (e) {} // pages left mid-load
  });
  await D.addInitScript(s => { if (location.hostname.endsWith('github.io') && !localStorage.getItem('stillspot.v2')) localStorage.setItem('stillspot.v2', s); }, JSON.stringify(seed('Gio', [ck('g1', 'Pages spot', '2026-10-01')])));
  // A slow phone: the address may lose the journey only once it is stored.
  await D.addInitScript(() => { const read = Response.prototype.arrayBuffer; Response.prototype.arrayBuffer = async function () { await new Promise(r => setTimeout(r, 500)); return read.call(this); }; });
  const d = await D.newPage();
  await d.goto('https://josefhughes.github.io/Campervan/?s=camp,59.3,18.1');
  await d.waitForURL(u => u.hostname === 'stillspot.app' && !u.hash.includes('carry'), { timeout: 15000 });
  check(names(await local(d)) === 'Pages spot', 'journey from github.io is on stillspot.app');
  check(new URL(d.url()).search === '?s=camp,59.3,18.1', 'shared spot links keep working after the move');
  await d.goto('https://josefhughes.github.io/Campervan/');
  await d.waitForURL(u => u.hostname === 'stillspot.app', { timeout: 15000 });
  check(!d.url().includes('carry'), 'later visits to the old address just redirect');

  for (const p of [A, B, C]) check(!p.page.errors.length, 'no script errors ' + p.page.errors.join('; '));
  await browser.close();
  console.log(failed ? `${failed} failed` : 'all passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
