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

  console.log(failed ? `${failed} failed` : 'all passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
