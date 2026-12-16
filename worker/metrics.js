// Anonymous usage tallies and feedback (js/metrics.js), kept in D1 instead of a public ntfy topic.
// A tally has no identifier: which buttons were used, minutes, language, how it was opened, and once a day
// the days since the phone's previous visit. Raw tallies are added up into daily totals every night and deleted.
// Also counts Worker requests (1 in 100 sampled, so it costs about 1% of a write per request) for the free-plan cap.
const KEY = /^[A-Za-z][A-Za-z0-9:_-]{0,23}$/, BACK = new Set(['new', '1', '7', '30', '99']);
const txt = (v, n) => String(v ?? '').replace(/[\x00-\x1f<>]/g, '').slice(0, n).trim();
const scrub = t => t.replace(/\S+@\S+\.\S+/g, '[email]').replace(/\+?\d[\d\s().-]{6,}\d/g, '[number]');
const today = () => new Date().toISOString().slice(0, 10);
const json = (body, status = 200, cache = 'no-store') => new Response(JSON.stringify(body), {status, headers: {'content-type': 'application/json', 'cache-control': cache}});
const dayOk = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && Math.abs(Date.parse(d) - Date.now()) < 2 * 864e5;

// Adds one tally into a day's totals (same rules as tools/metrics.py, which handles the old ntfy route).
export function add(day, b) {
  const bump = (o, k, n = 1) => { if (k) o[k] = (o[k] || 0) + n; };
  const sub = k => (day[k] ||= {});
  if (b.n === 1) {
    bump(day, 'visits'); if (b.a === 1) bump(day, 'app'); if (b.m === 'simple') bump(day, 'simple');
    bump(sub('lang'), txt(b.l, 5) || 'en'); bump(sub('src'), txt(b.r, 30)); bump(sub('ref'), txt(b.h, 40));
  }
  if (BACK.has(b.u)) { bump(day, 'active'); bump(sub('back'), b.u); }
  if (Number.isInteger(b.s) && b.s >= 0 && b.s <= 3600) bump(day, 'secs', b.s);
  bump(sub('country'), txt(b.c, 30));
  for (const [k, n] of Object.entries(b.e && typeof b.e === 'object' ? b.e : {}).slice(0, 60))
    if (KEY.test(k) && Number.isInteger(n) && n > 0 && n <= 500) { bump(sub('ev'), k, n); bump(sub('evv'), k); }
  return day;
}

// POST /api/m: one tally (k "u") or one feedback message (k "f").
// Spam brake at no cost: each Worker instance lets one address post at most 20 times a minute (a real visit posts once).
const recent = new Map();
function flood(req) {
  const ip = req.headers.get('cf-connecting-ip') || '', now = Date.now(), t = (recent.get(ip) || []).filter(x => now - x < 6e4);
  if (recent.size > 5000) recent.clear();
  t.push(now); recent.set(ip, t); return t.length > 20;
}

export async function post(req, env) {
  if (flood(req)) return json({error: 'slow down'}, 429);
  const raw = await req.text(); if (raw.length > 4096) return json({error: 'too large'}, 413);
  let b; try { b = JSON.parse(raw); } catch (e) { return json({error: 'bad json'}, 400); }
  if (!b || b.v !== 1 || !dayOk(b.d)) return json({error: 'bad tally'}, 400);
  if (b.k === 'f') {
    const r = [1, 2, 3, 4].includes(b.r) ? b.r : 0, t = scrub(txt(b.t, 600));
    if (!r && t.length < 3) return json({error: 'empty'}, 400);
    await env.DB.prepare('INSERT INTO feedback (day, r, t, w, l) VALUES (?, ?, ?, ?, ?)').bind(b.d, r, t, txt(b.w, 20), txt(b.l, 5)).run();
  } else if (b.k === 'u') {
    await env.DB.prepare('INSERT INTO tallies (day, body) VALUES (?, ?)').bind(b.d, raw).run();
  } else return json({error: 'bad kind'}, 400);
  return json({ok: true});
}

// GET /api/metrics: daily totals (today added up live), recent feedback and sampled Worker requests, cached 5 minutes.
export async function report(req, env, ctx) {
  const cache = caches.default, hit = await cache.match(req); if (hit) return hit;
  const db = env.DB, [days, live, fb, reqs] = await db.batch([
    db.prepare('SELECT day, data FROM usage WHERE day >= ? ORDER BY day').bind(new Date(Date.now() - 400 * 864e5).toISOString().slice(0, 10)),
    db.prepare('SELECT day, body FROM tallies'),
    db.prepare('SELECT day AS d, r, t, w, l FROM feedback ORDER BY id DESC LIMIT 300'),
    db.prepare('SELECT day, n FROM requests ORDER BY day DESC LIMIT 60')]);
  const out = {};
  for (const r of days.results) out[r.day] = JSON.parse(r.data);
  for (const r of live.results) { try { add(out[r.day] ||= {}, JSON.parse(r.body)); } catch (e) {} }
  const res = json({updated: new Date().toISOString(), days: out, feedback: fb.results.reverse(), requests: Object.fromEntries(reqs.results.map(r => [r.day, r.n]))}, 200, 'public, max-age=300');
  res.headers.set('access-control-allow-origin', '*'); // the dashboard may also be opened from the old github.io address
  ctx.waitUntil(cache.put(req, res.clone()));
  return res;
}

// Nightly: add finished days' tallies into usage, drop them, and drop feedback after 2 years.
export async function rollup(env) {
  const db = env.DB, t = today(), rows = (await db.prepare('SELECT day, body FROM tallies WHERE day < ?').bind(t).all()).results;
  const by = {};
  for (const r of rows) { try { add(by[r.day] ||= {}, JSON.parse(r.body)); } catch (e) {} }
  const old = await Promise.all(Object.keys(by).map(d => db.prepare('SELECT data FROM usage WHERE day = ?').bind(d).first()));
  // late tallies for a day already rolled up are added on top
  const merged = Object.entries(by).map(([d, v], i) => { const o = old[i] ? JSON.parse(old[i].data) : null; return [d, o ? addDays(o, v) : v]; });
  await db.batch([
    ...merged.map(([d, v]) => db.prepare('INSERT OR REPLACE INTO usage (day, data) VALUES (?, ?)').bind(d, JSON.stringify(v))),
    db.prepare('DELETE FROM tallies WHERE day < ?').bind(t),
    db.prepare('DELETE FROM feedback WHERE day < ?').bind(new Date(Date.now() - 730 * 864e5).toISOString().slice(0, 10)),
    db.prepare('DELETE FROM requests WHERE day < ?').bind(new Date(Date.now() - 400 * 864e5).toISOString().slice(0, 10))]);
}
function addDays(a, b) {
  for (const [k, v] of Object.entries(b)) a[k] = typeof v === 'number' ? (a[k] || 0) + v : addDays(a[k] || {}, v);
  return a;
}

// Every Worker request, sampled 1 in 100: the free plan stops at 100,000 a day, .github/workflows/health.yml watches it.
export function countRequest(env, ctx) {
  if (env.DB && Math.random() < 0.01) ctx.waitUntil(env.DB.prepare('INSERT INTO requests (day, n) VALUES (?, 100) ON CONFLICT(day) DO UPDATE SET n = n + 100').bind(today()).run().catch(() => {}));
}
