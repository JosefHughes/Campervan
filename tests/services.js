// Our server's pass-through services and shared posts, against `wrangler dev` (see tests/account.js for how to start it).
// Outside services aren't reachable in tests, so this checks input checks, the failure path and the posts pipeline.
const BASE = (process.env.BASE || 'http://localhost:8787/').replace(/\/$/, '');
let failed = 0;
const check = (ok, what) => { console.log((ok ? '  ok   ' : '  FAIL ') + what); if (!ok) failed++; };
const post = (body, ip = '1.2.3.4') => fetch(BASE + '/api/post', {method: 'POST', headers: {origin: BASE, 'content-type': 'application/json', 'cf-connecting-ip': ip}, body: JSON.stringify(body)});
const report = dev => ({v: 1, k: 'r', d: {created_at: new Date().toISOString(), spot_key: 'camp:18.0600:59.3300', overnight: 'yes', lat: 59.33, lon: 18.06, device: dev, author: 'Test'}});

(async () => {
  console.log('Pass-through services');
  check((await fetch(BASE + '/api/route/18.06,59.33;foo')).status === 400, 'route refuses malformed points');
  check((await fetch(BASE + '/api/geo?q=a')).status === 400, 'search refuses one-letter text');
  check((await fetch(BASE + '/api/rev?lat=x&lon=1')).status === 400, 'town lookup refuses a malformed point');
  const r = await fetch(BASE + '/api/route/18.060,59.330;11.970,57.710');
  check([200, 502].includes(r.status), `route answers or reports the upstream as down (${r.status}), so the app draws a straight line`);

  console.log('Shared posts');
  check((await post({v: 1, k: 'z', d: {}})).status === 400, 'unknown kinds are refused');
  check((await fetch(BASE + '/api/post', {method: 'POST', headers: {origin: 'https://evil.example', 'content-type': 'application/json'}, body: JSON.stringify(report('hX'))})).status === 403, 'posts from other sites are refused');
  const dev = 'h' + Math.random().toString(16).slice(2, 14);
  const first = await post(report(dev));
  const {id} = await first.json();
  check(first.ok && /^w/.test(id), 'a check is accepted');
  const lines = (await (await fetch(BASE + '/api/posts?since=12h')).text()).split('\n').filter(Boolean).map(l => JSON.parse(l));
  const mine = lines.find(l => l.id === id);
  check(mine && mine.event === 'message' && JSON.parse(mine.message).d.device === dev, 'the community job reads it in ntfy format');
  let codes = []; for (let i = 0; i < 21; i++) codes.push((await post(report(dev), '5.6.7.' + (i % 3))).status);
  check(codes.includes(429), 'one pseudonym is slowed down after 20 posts an hour');
  codes = []; for (let i = 0; i < 61; i++) codes.push((await post(report('h' + i), '9.9.9.9')).status);
  check(codes.at(-1) === 429, 'one network is slowed down after 60 posts an hour');

  console.log("Photos of a place");
  const nodeCrypto = require('crypto'), rid = s => 'h' + nodeCrypto.createHash('sha256').update(s).digest('hex').slice(0, 16), jpg = require('fs').readFileSync(require('path').join(__dirname, '../icons/og.jpg')).toString('base64');
  const send = (body, ip = '2.2.2.2') => fetch(BASE + '/api/photo', {method: 'POST', headers: {origin: BASE, 'content-type': 'application/json', 'cf-connecting-ip': ip}, body: JSON.stringify(body)}), see = s => fetch(BASE + '/api/photo/' + rid(s)).then(r => r.status);
  const list = async () => (await fetch(BASE + '/api/photos')).json(), sql = q => require('child_process').execFileSync('npx', ['wrangler', 'd1', 'execute', 'stillspot', '--local', '--command', q], {stdio: 'ignore'});
  const s1 = nodeCrypto.randomUUID(), s2 = nodeCrypto.randomUUID(), s3 = nodeCrypto.randomUUID(), who = rid('phone'), waited = (await list()).wait;
  check((await send({id: s1, device: who, data: Buffer.from('<svg onload=alert(1)>').toString('base64')})).status === 400 && (await send({id: s1, device: who, data: jpg.slice(0, 40) + 'A'.repeat(4e5)})).status === 400 && (await send({id: rid(s1), device: who, data: jpg})).status === 400, 'only a small JPEG with the key of its own review is taken');
  for (const s of [s1, s2, s3]) check((await send({id: s, device: s === s3 ? who : rid('other'), data: jpg})).ok, 'a photo is taken');
  const l0 = await list(); check(l0.wait === waited + 3 && l0.since <= Date.now() && !l0.ok.includes(rid(s1)) && await see(s1) === 404, 'nobody sees it before it has been looked at');
  sql(`UPDATE photos SET ok = 1 WHERE rid IN ('${rid(s1)}', '${rid(s3)}'); UPDATE photos SET ok = -1, data = '' WHERE rid = '${rid(s2)}'`);
  const got = await fetch(BASE + '/api/photo/' + rid(s1)), l1 = await list();
  check(got.headers.get('content-type') === 'image/jpeg' && Buffer.from(await got.arrayBuffer()).toString('base64') === jpg && l1.ok.includes(rid(s1)) && l1.no.includes(rid(s2)) && await see(s2) === 404, 'after that it is shown whole, and a refused one never');
  await post({v: 1, k: 'x', d: {secret: s1}}, '3.3.3.3'); await post({v: 1, k: 'x', d: {secret: 'phone'}}, '3.3.3.3');
  const l2 = await list(); check(!l2.ok.includes(rid(s1)) && !l2.ok.includes(rid(s3)) && l2.no.includes(rid(s2)), 'deleting the review, or everything a phone shared, deletes the photo at once');

  console.log('Link previews');
  const fs = require('fs'), path = require('path'), dir = path.join(__dirname, '../data/t');
  let sp; for (const f of fs.readdirSync(dir)) { sp = JSON.parse(fs.readFileSync(path.join(dir, f))).find(p => p[0] === 'camp' && /^[\w ]{4,40}$/.test(p[3] || '')); if (sp) break; }
  const og = async q => { const h = await (await fetch(BASE + '/' + q)).text(); return {h, t: (h.match(/property="og:title" content="([^"]*)"/) || [])[1]}; };
  const plain = await og('');
  check(plain.t === 'Stillspot: sleep well, legally, tonight', 'the bare address keeps the app card');
  const sd = await og(`?s=camp,${sp[2]},${sp[1]}&l=de`);
  check(sd.t === `${sp[3]} · Campingplatz${sp[4]?.fee === 'no' ? ' · Kostenlos' : ''}` && /id="nav"/.test(sd.h), `a shared spot shows its name in the sharer's language (${sd.t})`);
  check((await og('?s=camp,10.1234,10.1234')).t === plain.t, 'an unknown spot falls back to the app card');
  check((await og('?ref=habc&l=fr')).t === 'Une invitation pour Stillspot', 'an invite link says so');
  const trip = Buffer.from(JSON.stringify({n: 'Anna', c: [[36.7, -4.4, '2026-12-01', 2, 'A'], [37.1, -3.6, '2026-12-03', 1, 'B']]})).toString('base64url');
  check((await og('?trip=' + trip)).t === 'Anna · 2 places, 3 nights on the road', 'a trip link counts places and nights');
  const plan = await og('?trip=' + Buffer.from(JSON.stringify({n: 'High Coast', d: 3, f: [59.3, 18.1], p: ['hogakusten', 'siljan']})).toString('base64url'));
  check(plan.t === 'High Coast · 2 places, 2 nights on the road' && /og:image" content="[^"]*data\/photos\/hogakusten\.webp"/.test(plan.h) && !/og:image:width/.test(plan.h), 'a planned trip shows its places, nights and a photo of the first place');
  check((await og('?s=camp,1,2"><script>')).t === plain.t, 'malformed links change nothing');

  console.log(failed ? `${failed} failed` : 'all passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
