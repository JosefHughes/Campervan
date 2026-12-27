// Stillspot on Cloudflare (free tier): one Worker serves the app files, the accounts API under /api,
// and the spot pages that the GitHub Pages build makes (/s/..., sitemaps, robots.txt), so all of it lives on stillspot.app.
// Accounts are optional and passwordless: a passkey (fingerprint, face or screen lock) or a recovery code.
// No email, name or password is stored. The journey is one JSON document per account with a revision number;
// the app merges when two phones changed it while offline (js/account.js).
import * as metrics from './metrics.js';
import {preview} from './preview.js';
const FEED = 'https://raw.githubusercontent.com/JosefHughes/campervan/community/data/community.json', SUN = 'https://raw.githubusercontent.com/JosefHughes/campervan/weather/sun.json';
const PAGES = 'https://josefhughes.github.io/Campervan';
const MAX_DATA = 1 << 20; // 1 MB of journey per account; photos stay on the phone
const SESSION_DAYS = 400, DAY = 864e5;
const enc = new TextEncoder();
const b64 = buf => { let s = ''; for (const b of new Uint8Array(buf)) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = s => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const rand = n => crypto.getRandomValues(new Uint8Array(n));
const sha = async data => new Uint8Array(await crypto.subtle.digest('SHA-256', typeof data === 'string' ? enc.encode(data) : data));
const hashId = async s => b64(await sha(s));
const json = (body, status = 200) => new Response(JSON.stringify(body), {status, headers: {'content-type': 'application/json', 'cache-control': 'no-store'}});
const fail = (status, error) => json({error}, status);

// Recovery codes: 20 letters and digits without look-alikes (100 bits), shown once, stored only as a hash.
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => [...rand(20)].map(b => ABC[b & 31]).join('').match(/.{5}/g).join('-');
const codeHash = c => hashId('code:' + String(c).toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/O/g, '0').replace(/I/g, '1'));

// ---------- WebAuthn (passkeys), verified with WebCrypto ----------
async function takeChallenge(db, c) {
  const r = await db.prepare('DELETE FROM challenges WHERE c = ? AND exp > ? RETURNING c').bind(c, Date.now()).first();
  return !!r;
}
async function checkClientData(db, url, clientData, type) {
  let cd; try { cd = JSON.parse(new TextDecoder().decode(unb64(clientData))); } catch (e) { return false; }
  return cd.type === type && cd.origin === url.origin && await takeChallenge(db, cd.challenge);
}
// ECDSA signatures arrive DER-encoded; WebCrypto wants r and s as two 32-byte numbers.
function derToRaw(der) {
  let i = 2; if (der[1] & 0x80) i += der[1] & 0x7f;
  const int = () => { const len = der[i + 1]; let v = der.slice(i + 2, i + 2 + len); i += 2 + len; while (v.length > 32 && v[0] === 0) v = v.slice(1); const o = new Uint8Array(32); o.set(v, 32 - v.length); return o; };
  const out = new Uint8Array(64); out.set(int()); out.set(int(), 32); return out;
}
async function verifyAssertion(cred, url, authData, clientData, signature) {
  const ad = unb64(authData), cdj = unb64(clientData), sig = unb64(signature);
  const rpHash = await sha(url.hostname);
  if (ad.length < 37 || rpHash.some((b, i) => ad[i] !== b) || !(ad[32] & 1)) return false; // right site, user present
  const signed = new Uint8Array(ad.length + 32); signed.set(ad); signed.set(await sha(cdj), ad.length);
  const ec = cred.alg === -7;
  const key = await crypto.subtle.importKey('spki', unb64(cred.pk), ec ? {name: 'ECDSA', namedCurve: 'P-256'} : {name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256'}, false, ['verify']);
  return crypto.subtle.verify(ec ? {name: 'ECDSA', hash: 'SHA-256'} : 'RSASSA-PKCS1-v1_5', key, ec ? derToRaw(sig) : sig, signed);
}
async function addPasskey(db, url, user, c) {
  if (!c || typeof c.id !== 'string' || typeof c.publicKey !== 'string' || ![-7, -257].includes(c.alg)) return 'bad passkey';
  if (!await checkClientData(db, url, c.clientData, 'webauthn.create')) return 'passkey check failed';
  try { await crypto.subtle.importKey('spki', unb64(c.publicKey), c.alg === -7 ? {name: 'ECDSA', namedCurve: 'P-256'} : {name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256'}, false, ['verify']); } catch (e) { return 'bad passkey'; }
  await db.prepare('INSERT OR REPLACE INTO creds (id, user, pk, alg, created) VALUES (?, ?, ?, ?, ?)').bind(c.id, user, c.publicKey, c.alg, Date.now()).run();
  return '';
}

// ---------- sessions ----------
async function newSession(db, user) {
  const token = b64(rand(32));
  await db.prepare('INSERT INTO sessions (token, user, seen) VALUES (?, ?, ?)').bind(await hashId(token), user, Date.now()).run();
  return token;
}
async function sessionUser(db, req) {
  const t = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
  if (!t) return null;
  const h = await hashId(t), s = await db.prepare('SELECT user, seen FROM sessions WHERE token = ?').bind(h).first();
  if (!s || Date.now() - s.seen > SESSION_DAYS * DAY) return null;
  if (Date.now() - s.seen > DAY) await db.prepare('UPDATE sessions SET seen = ? WHERE token = ?').bind(Date.now(), h).run(); // sliding expiry, one write a day
  return {id: s.user, token: h};
}

// ---------- outside services, through our server ----------
// The app asks us, not the free services directly: one polite client with a real User-Agent, answers cached at
// Cloudflare's edge (so a popular route or search costs them one request), and their servers never see travellers' IPs.
const UA = {'user-agent': 'Stillspot/1.0 (+https://stillspot.app; github.com/JosefHughes/Campervan)'};
async function relay(ctx, key, upstream, ttl) {
  const cache = caches.default, hit = await cache.match(key);
  if (hit) return hit;
  let up; try { up = await fetch(upstream, {headers: UA}); } catch (e) { return fail(502, 'upstream down'); }
  const r = new Response(up.body, {status: up.ok ? 200 : 502, headers: {'content-type': up.headers.get('content-type') || 'application/json', 'cache-control': up.ok ? `public, max-age=${ttl}` : 'no-store'}});
  if (up.ok) ctx.waitUntil(cache.put(key, r.clone()));
  return r;
}
const COORDS = /^-?\d{1,3}(\.\d{1,3})?,-?\d{1,2}(\.\d{1,3})?(;-?\d{1,3}(\.\d{1,3})?,-?\d{1,2}(\.\d{1,3})?){1,24}$/;
const TABLE = /^-?\d{1,3}(\.\d{1,3})?,-?\d{1,2}(\.\d{1,3})?(;-?\d{1,3}(\.\d{1,3})?,-?\d{1,2}(\.\d{1,3})?){1,50}$/;
function services(url, ctx) {
  const p = url.pathname;
  // Driving routes (OSRM). The app rounds points to about 100 m so trips share cache entries, and falls back to a straight line.
  if (p.startsWith('/api/route/')) {
    const c = decodeURIComponent(p.slice(11)); if (!COORDS.test(c)) return fail(400, 'bad points');
    return relay(ctx, url.origin + '/api/route/' + c, `https://router.project-osrm.org/route/v1/driving/${c}?overview=full&geometries=geojson`, 7 * 86400);
  }
  // Road times between a trip's start and up to 50 sights (OSRM table), kept 30 days: the trip builder's days use real roads, not lines over sea.
  if (p.startsWith('/api/table/')) {
    const c = decodeURIComponent(p.slice(11)); if (!TABLE.test(c)) return fail(400, 'bad points');
    return relay(ctx, url.origin + '/api/table/' + c, `https://router.project-osrm.org/table/v1/driving/${c}?annotations=duration,distance`, 30 * 86400);
  }
  // Ferries on a trip: the same route with its steps, so the app can name each crossing, its time and a booking note.
  if (p.startsWith('/api/ferry/')) {
    const c = decodeURIComponent(p.slice(11)); if (!COORDS.test(c)) return fail(400, 'bad points');
    return relay(ctx, url.origin + '/api/ferry/' + c, `https://router.project-osrm.org/route/v1/driving/${c}?overview=false&steps=true`, 7 * 86400);
  }
  // Place search (Photon by komoot), kept 30 days per search text.
  if (p === '/api/geo') {
    const q = (url.searchParams.get('q') || '').trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 100); if (q.length < 2) return fail(400, 'short');
    return relay(ctx, url.origin + '/api/geo?q=' + encodeURIComponent(q), `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=6`, 30 * 86400);
  }
  // Town name for a check-in (Photon reverse), rounded to about 1 km so the request says no more than the town.
  if (p === '/api/rev') {
    const la = +url.searchParams.get('lat'), lo = +url.searchParams.get('lon'); if (!url.searchParams.get('lat') || !url.searchParams.get('lon') || !(Math.abs(la) <= 90 && Math.abs(lo) <= 180)) return fail(400, 'bad point');
    const a = la.toFixed(2), o = lo.toFixed(2);
    return relay(ctx, `${url.origin}/api/rev?lat=${a}&lon=${o}`, `https://photon.komoot.io/reverse?lat=${a}&lon=${o}&limit=1`, 30 * 86400);
  }
  // Shared checks, spots and pins merged by the community job, refreshed every 5 minutes.
  // The sun forecast for Europe, 15 days (tools/sun.py on the weather branch), for trips that chase the sun.
  if (p === '/api/sun') return relay(ctx, url.origin + '/api/sun', SUN, 1800);
  if (p === '/api/community') return relay(ctx, url.origin + '/api/community', FEED, 300);
}

// ---------- shared posts (checks, spots, pins, flags, owner listings, erasures) ----------
// Posts land here first: shape and size checked, rate-limited per pseudonym and per network, kept 2 days.
// tools/community.py reads them with GET /api/posts (same lines as ntfy) and does the full validation and merge.
// The app falls back to the public ntfy topic only when this server can't be reached.
const KINDS = new Set(['r', 's', 'p', 'f', 'o', 'x', 'g']);
export async function limited(db, key, max, windowMs) {
  const now = Date.now(), r = await db.prepare('SELECT count(*) AS n FROM hits WHERE k = ? AND t > ?').bind(key, now - windowMs).first();
  if (r.n >= max) return true;
  await db.prepare('INSERT INTO hits (k, t) VALUES (?, ?)').bind(key, now).run();
  return false;
}
// The public name of a phone or of one review: the hash of its secret, as js/sync.js and tools/community.py make it.
const ridOf = async s => 'h' + [...(await sha(String(s).slice(0, 64))).slice(0, 8)].map(b => b.toString(16).padStart(2, '0')).join('');
const network = async req => 'n' + (await hashId(new Date().toISOString().slice(0, 10) + (req.headers.get('cf-connecting-ip') || ''))).slice(0, 16);
async function addPost(db, req, body) {
  const txt = JSON.stringify(body);
  if (body?.v !== 1 || !KINDS.has(body.k) || !body.d || typeof body.d !== 'object' || txt.length > 8000) return fail(400, 'bad post');
  // The network is only kept as a salted daily hash, for an hour, to slow down floods.
  if (await limited(db, await network(req), 60, 36e5) || (typeof body.d.device === 'string' && await limited(db, 'd' + body.d.device.slice(0, 24), 20, 36e5))) return fail(429, 'slow down');
  // An erasure takes the photos with it at once, shown or not.
  if (body.k === 'x') { const h = await ridOf(body.d.secret); await db.prepare('DELETE FROM photos WHERE rid = ?1 OR device = ?1').bind(h).run(); }
  const id = 'w' + b64(rand(9));
  await db.prepare('INSERT INTO posts (id, t, body) VALUES (?, ?, ?)').bind(id, Date.now(), txt).run();
  return json({id});
}
async function listPosts(db, url) {
  const m = (url.searchParams.get('since') || '12h').match(/^(\d+)h$/), since = Date.now() - Math.min(48, +(m?.[1] || 12)) * 36e5;
  const {results} = await db.prepare('SELECT id, t, body FROM posts WHERE t > ? ORDER BY t').bind(since).all();
  return new Response(results.map(r => JSON.stringify({id: r.id, time: Math.floor(r.t / 1000), event: 'message', message: r.body})).join('\n'), {headers: {'content-type': 'application/x-ndjson', 'cache-control': 'public, max-age=30', 'access-control-allow-origin': '*'}});
}

// ---------- photos of a place, one per review ----------
// Nobody sees a photo before it has been looked at (tools/look.py), and it never enters the public posts. The phone sends the
// review's own secret, so only its writer can add the photo; it can't be swapped afterwards. The free database holds 500 MB.
const MAX_PHOTO = 4e5, MAX_PHOTOS = 1000;
async function addPhoto(db, req, {id, device, data}) {
  if (typeof id !== 'string' || id.length < 32 || !/^h[0-9a-f]{16}$/.test(device) || typeof data !== 'string' || data.length > MAX_PHOTO || !/^\/9j\/4AAQ[\w+/]+=*$/.test(data)) return fail(400, 'bad photo');
  if (await limited(db, 'p' + await network(req), 12, 36e5) || (await db.prepare('SELECT count(*) AS n FROM photos').first()).n >= MAX_PHOTOS) return fail(429, 'slow down');
  await db.prepare('INSERT OR IGNORE INTO photos (rid, device, t, data) VALUES (?, ?, ?, ?)').bind(await ridOf(id), device, Date.now(), data).run();
  return json({ok: true});
}
async function getPhoto(db, url, ctx) {
  const key = url.origin + url.pathname, hit = await caches.default.match(key); if (hit) return hit;
  const r = await db.prepare('SELECT data FROM photos WHERE rid = ? AND ok = 1').bind(url.pathname.slice(11)).first(); if (!r) return fail(404, 'no photo');
  const s = atob(r.data), jpg = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) jpg[i] = s.charCodeAt(i);
  const res = new Response(jpg, {headers: {'content-type': 'image/jpeg', 'x-content-type-options': 'nosniff', 'cache-control': 'public, max-age=3600'}});
  ctx.waitUntil(caches.default.put(key, res.clone())); return res;
}
// Which photos are shown and refused, for tools/community.py; how many wait and since when, for the health check.
async function listPhotos(db) {
  const {results} = await db.prepare('SELECT rid, ok, t FROM photos').all(), of = ok => results.filter(r => r.ok === ok), wait = of(0);
  return json({ok: of(1).map(r => r.rid), no: of(-1).map(r => r.rid), wait: wait.length, since: wait.length ? Math.min(...wait.map(r => r.t)) : null});
}
// A photo goes when its review does, whichever way that went (reported, two years old, erased while our server was away).
async function dropPhotos(db) {
  const r = await fetch(FEED, {headers: UA}), rids = r.ok ? (await r.json()).reports?.map(x => x.rid).filter(Boolean) : null;
  if (rids?.length) await db.prepare('DELETE FROM photos WHERE t < ?1 AND rid NOT IN (SELECT value FROM json_each(?2))').bind(Date.now() - 2 * DAY, JSON.stringify(rids)).run();
}

// ---------- weather: MET Norway locationforecast (free, CC BY 4.0, commercial use allowed) ----------
// GET /api/wx?lat=..&lon=.. (one point per request: the free plan allows 10 ms of CPU, and parsing one MET answer
// takes about 1 ms). The trimmed answer is kept in the edge cache for 30 minutes, so travellers near the same place
// cost MET one request: {t0, t: hours since t0, T: °C, c: cloud %, w: wind m/s, g: gust m/s, d: degrees the wind comes from,
// p: rain mm until the next step}.
const MET_UA = 'Stillspot/1.0 https://stillspot.app (travel app for campervans)';
async function wx(url) {
  const lat = +url.searchParams.get('lat'), lon = +url.searchParams.get('lon');
  if (!(lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180)) return fail(400, 'bad point');
  const la = lat.toFixed(2), lo = lon.toFixed(2), key = new Request(`${url.origin}/api/wx?lat=${la}&lon=${lo}`), cache = caches.default;
  const hit = await cache.match(key); if (hit) return hit;
  const r = await fetch(`https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=${+la}&lon=${+lo}`, {headers: {'user-agent': MET_UA}});
  if (!r.ok) return fail(502, 'forecast unavailable');
  const ts = (await r.json()).properties?.timeseries || [], t0 = Date.parse(ts[0]?.time), o = {t0, t: [], T: [], c: [], w: [], g: [], d: [], p: []};
  ts.forEach((x, i) => {
    const d = x.data?.instant?.details || {}, step = i + 1 < ts.length ? (Date.parse(ts[i + 1].time) - Date.parse(x.time)) / 36e5 : 1;
    const rain = (step <= 1 ? x.data?.next_1_hours : step <= 6 ? x.data?.next_6_hours : x.data?.next_12_hours)?.details?.precipitation_amount;
    o.t.push(Math.round((Date.parse(x.time) - t0) / 36e5)); o.T.push(d.air_temperature ?? null); o.c.push(d.cloud_area_fraction ?? null);
    o.w.push(d.wind_speed ?? null); o.g.push(d.wind_speed_of_gust ?? d.wind_speed ?? null); o.d.push(d.wind_from_direction == null ? null : Math.round(d.wind_from_direction)); o.p.push(rain ?? 0);
  });
  const res = new Response(JSON.stringify(o), {headers: {'content-type': 'application/json', 'cache-control': 'public, max-age=1800'}});
  await cache.put(key, res.clone()); return res;
}

// ---------- API ----------
async function api(req, env, url, ctx) {
  const db = env.DB, path = url.pathname.slice(4), m = req.method;
  if (path === '/wx' && m === 'GET') return wx(url);
  if (path === '/health') return new Response('ok', {headers: {'access-control-allow-origin': '*', 'cache-control': 'no-store'}});
  if (m === 'GET') { const r = services(url, ctx); if (r) return r; }
  if (path === '/posts' && m === 'GET') return listPosts(db, url);
  if (path === '/photos' && m === 'GET') return listPhotos(db);
  if (path.startsWith('/photo/') && m === 'GET') return getPhoto(db, url, ctx);
  // Same-origin only: browsers send Origin on POST/PUT/DELETE, and nothing else may call in with a stolen token.
  if (m !== 'GET' && req.headers.get('origin') !== url.origin) return fail(403, 'wrong origin');
  if (path === '/m' && m === 'POST') return metrics.post(req, env);
  if (path === '/metrics' && m === 'GET') return metrics.report(req, env, ctx);
  const body = m === 'POST' || m === 'PUT' ? await req.json().catch(() => ({})) : {};

  if (path === '/post' && m === 'POST') return addPost(db, req, body);
  if (path === '/photo' && m === 'POST') return addPhoto(db, req, body);
  if (path === '/challenge' && m === 'POST') {
    const c = b64(rand(32)), now = Date.now();
    await db.batch([db.prepare('DELETE FROM challenges WHERE exp < ?').bind(now), db.prepare('INSERT INTO challenges (c, exp) VALUES (?, ?)').bind(c, now + 5 * 60e3)]);
    return json({challenge: c});
  }
  if (path === '/register' && m === 'POST') {
    const user = b64(rand(16)), code = newCode();
    await db.prepare('INSERT INTO users (id, recovery, created) VALUES (?, ?, ?)').bind(user, await codeHash(code), Date.now()).run();
    if (body.credential) { const e = await addPasskey(db, url, user, body.credential); if (e) { await db.prepare('DELETE FROM users WHERE id = ?').bind(user).run(); return fail(400, e); } }
    return json({token: await newSession(db, user), recovery: code, passkey: !!body.credential});
  }
  if (path === '/login' && m === 'POST') {
    const cred = typeof body.id === 'string' && await db.prepare('SELECT * FROM creds WHERE id = ?').bind(body.id).first();
    if (!cred) return fail(404, 'unknown passkey');
    if (!await checkClientData(db, url, body.clientData, 'webauthn.get')) return fail(400, 'passkey check failed');
    let ok = false; try { ok = await verifyAssertion(cred, url, body.authData, body.clientData, body.signature); } catch (e) {}
    if (!ok) return fail(401, 'passkey check failed');
    await db.prepare('UPDATE creds SET used = ? WHERE id = ?').bind(Date.now(), cred.id).run();
    return json({token: await newSession(db, cred.user)});
  }
  if (path === '/recover' && m === 'POST') {
    const u = await db.prepare('SELECT id FROM users WHERE recovery = ?').bind(await codeHash(body.code || '')).first();
    if (!u) return fail(404, 'unknown code');
    return json({token: await newSession(db, u.id)});
  }

  const me = await sessionUser(db, req);
  if (!me) return fail(401, 'signed out');
  if (path === '/state' && m === 'GET') {
    const u = await db.prepare('SELECT rev, updated, CASE WHEN rev = ? THEN NULL ELSE data END AS data FROM users WHERE id = ?').bind(+url.searchParams.get('have') || 0, me.id).first();
    if (!u) return fail(401, 'signed out');
    return json(u.data == null ? {rev: u.rev, updated: u.updated} : {rev: u.rev, updated: u.updated, data: JSON.parse(u.data)});
  }
  if (path === '/state' && m === 'PUT') {
    const data = JSON.stringify(body.data ?? null);
    if (!body.data || typeof body.data !== 'object' || data.length > MAX_DATA) return fail(413, 'too large');
    const now = Date.now(), r = await db.prepare('UPDATE users SET data = ?, rev = rev + 1, updated = ? WHERE id = ? AND rev = ? RETURNING rev').bind(data, now, me.id, +body.base || 0).first();
    if (r) return json({rev: r.rev, updated: now});
    const cur = await db.prepare('SELECT rev, data FROM users WHERE id = ?').bind(me.id).first(); // someone else saved first: send theirs to merge
    return json({rev: cur.rev, data: JSON.parse(cur.data)}, 409);
  }
  if (path === '/passkey' && m === 'POST') { const e = await addPasskey(db, url, me.id, body.credential); return e ? fail(400, e) : json({ok: true}); }
  if (path === '/recovery' && m === 'POST') { const code = newCode(); await db.prepare('UPDATE users SET recovery = ? WHERE id = ?').bind(await codeHash(code), me.id).run(); return json({recovery: code}); }
  if (path === '/export' && m === 'GET') {
    const [u, creds, sessions] = await Promise.all([
      db.prepare('SELECT created, updated, rev, data FROM users WHERE id = ?').bind(me.id).first(),
      db.prepare('SELECT created, used, alg FROM creds WHERE user = ?').bind(me.id).all(),
      db.prepare('SELECT seen FROM sessions WHERE user = ?').bind(me.id).all()]);
    const iso = t => t ? new Date(t).toISOString() : null;
    return json({account: {created: iso(u.created), updated: iso(u.updated), revision: u.rev, passkeys: creds.results.map(c => ({added: iso(c.created), lastUsed: iso(c.used)})), signedInDevices: sessions.results.map(s => ({lastSeen: iso(s.seen)}))}, journey: JSON.parse(u.data)});
  }
  if (path === '/logout' && m === 'POST') { await db.prepare('DELETE FROM sessions WHERE token = ?').bind(me.token).run(); return json({ok: true}); }
  if (path === '/account' && m === 'DELETE') {
    await db.batch(['sessions', 'creds'].map(t => db.prepare(`DELETE FROM ${t} WHERE user = ?`).bind(me.id)).concat(db.prepare('DELETE FROM users WHERE id = ?').bind(me.id)));
    return json({ok: true});
  }
  return fail(404, 'not found');
}

export default {
  // Daily: delete accounts nobody has used for 2 years (privacy policy), stale sign-ins and challenges, posts already merged, rate-limit counts.
  async scheduled(event, env) {
    await metrics.rollup(env);
    const db = env.DB, now = Date.now(), idle = 'SELECT id FROM users WHERE created < ?1 AND id NOT IN (SELECT user FROM sessions WHERE seen > ?1)';
    await db.batch([
      db.prepare(`DELETE FROM creds WHERE user IN (${idle})`).bind(now - 730 * DAY),
      db.prepare(`DELETE FROM users WHERE id IN (${idle})`).bind(now - 730 * DAY),
      db.prepare('DELETE FROM sessions WHERE seen < ?').bind(now - SESSION_DAYS * DAY),
      db.prepare('DELETE FROM challenges WHERE exp < ?').bind(now),
      db.prepare('DELETE FROM posts WHERE t < ?').bind(now - 2 * DAY),
      db.prepare('DELETE FROM hits WHERE t < ?').bind(now - DAY)]);
    await dropPhotos(db);
  },
  async fetch(req, env, ctx) {
    const url = new URL(req.url), p = url.pathname; metrics.countRequest(env, ctx);
    if (p.startsWith('/api/')) { try { return await api(req, env, url, ctx); } catch (e) { console.error(e); return fail(500, 'server error'); } }
    // Spot pages and sitemaps are built by the GitHub Pages job (56k files, over the free asset limit), so fetch them from there.
    if (p.startsWith('/s/') || /^\/(sitemap[\w-]*\.xml|robots\.txt)$/.test(p)) {
      const r = await fetch(PAGES + p + url.search, {cf: {cacheEverything: true, cacheTtl: 3600}});
      return new Response(r.body, {status: r.status, headers: {'content-type': r.headers.get('content-type') || 'text/html', 'cache-control': 'public, max-age=3600, no-transform'}});
    }
    // App links and passkey sharing for the store apps; Apple's file has no extension but must be JSON.
    if (p.startsWith('/.well-known/')) { const r = await env.ASSETS.fetch(req); return r.ok ? new Response(r.body, {headers: {'content-type': 'application/json', 'cache-control': 'public, max-age=3600'}}) : r; }
    // Shared spot, invite and trip links get their own preview card (worker/preview.js); the bare address is plain static.
    if (p === '/' && url.search.length > 1 && req.method === 'GET') { const r = await preview(req, env, url).catch(e => (console.error(e), null)); if (r) return r; }
    return env.ASSETS.fetch(req);
  },
};
