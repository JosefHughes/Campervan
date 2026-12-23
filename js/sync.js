// Community sync with no accounts and no server of our own.
// Writes: POST to a public ntfy topic (free, CORS-enabled), through an offline outbox.
// Reads: the merged archive (community.json on the "community" branch, rebuilt by .github/workflows/community.yml)
// plus anything posted in the last 12 hours straight from ntfy, so new reports show up at once.
// Privacy: posts carry a pseudonym (hash of a random secret kept on this device), created only on the first post
// or invite. Sending the secret back ("forget") erases every post with that pseudonym, then a new one is made.
window.StillSync = (() => {
  const cfg = window.STILL_CONFIG || {};
  const on = !!(cfg.ntfy && cfg.topic);
  const topicUrl = (cfg.ntfy || '').replace(/\/$/, '') + '/' + cfg.topic;
  const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} };
  const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  const pidOf = async sec => 'h' + hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sec))).slice(0, 16);
  let device = ls('stillspot.pid') || '';
  async function me() {
    if (device) return device;
    let sec = ls('stillspot.device');
    if (!sec) { sec = hex(crypto.getRandomValues(new Uint8Array(16))); ls('stillspot.device', sec); }
    device = await pidOf(sec); ls('stillspot.pid', device); return device;
  }
  const queueKey = 'stillspot.outbox';
  const readQ = () => { try { return JSON.parse(ls(queueKey) || '[]'); } catch (e) { return []; } };
  const writeQ = q => ls(queueKey, JSON.stringify(q.slice(-200)));
  const KIND = {r: 'reports', s: 'spots', p: 'pins', g: 'grades'};
  // Live posts skip the server-side checks in tools/community.py, so apply the basics here.
  const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
  const valid = (k, d) => d && isFinite(d.lat) && isFinite(d.lon) && typeof d.created_at === 'string' && (
    k === 'r' ? ['yes', 'no', 'day', 'unsure'].includes(d.overnight) && str(d.spot_key, 40) :
    k === 's' ? str(d.key, 40) && str(d.type, 20) && (!d.tags || typeof d.tags === 'object') :
    k === 'g' ? str(d.sight, 20) && Number.isInteger(d.stars) && d.stars >= 1 && d.stars <= 5 :
    ['help', 'offer', 'warning', 'meetup'].includes(d.kind) && str(d.title, 80) && typeof d.expires_at === 'string');
  const tidy = d => ({...d, lat: +d.lat, lon: +d.lon, author: str(d.author, 30), note: str(d.note, 300), title: str(d.title, 80), body: str(d.body, 300), name: str(d.name, 60), has: Array.isArray(d.has) ? d.has.filter(h => typeof h === 'string') : []});
  let cache = null, cacheAt = 0;
  async function all() {
    if (!on) return {reports: [], spots: [], pins: [], grades: []};
    if (cache && Date.now() - cacheAt < 5 * 60e3) return cache;
    const out = {reports: [], spots: [], pins: [], grades: []};
    const [arch, live] = await Promise.all([
      cfg.feed ? fetch(cfg.feed, {cache: 'no-cache'}).then(r => r.ok ? r.json() : {}).catch(() => ({})) : {},
      Promise.all([cfg.api && fetch(cfg.api + '/posts?since=12h').then(r => r.ok ? r.text() : '').catch(() => ''), fetch(topicUrl + '/json?poll=1&since=12h').then(r => r.ok ? r.text() : '').catch(() => '')]).then(t => t.filter(Boolean).join('\n')),
    ]);
    out.ok = Array.isArray(arch.reports); out.owners = (arch.owners || []).filter(o => o.ok); // only owners verified by their website
    for (const k of ['reports', 'spots', 'pins', 'grades']) out[k].push(...(arch[k] || []));
    const seen = new Set([...out.reports, ...out.spots, ...out.pins, ...out.grades].map(x => x.id)), gone = [];
    for (const line of live.split('\n')) {
      try {
        const m = JSON.parse(line); if (m.event !== 'message' || seen.has(m.id)) continue;
        const b = JSON.parse(m.message), k = KIND[b.k];
        if (b.k === 'x' && typeof b.d?.secret === 'string') gone.push(pidOf(b.d.secret));
        else if (k && valid(b.k, b.d)) { out[k].push({...tidy(b.d), id: str(b.d.id, 30) || m.id}); seen.add(m.id); }
      } catch (e) {}
    }
    const erased = new Set(await Promise.all(gone).catch(() => []));
    if (erased.size) for (const k of ['reports', 'spots', 'pins', 'grades']) out[k] = out[k].filter(x => !erased.has(x.device));
    // Moved on, then told who and when: the later report of that night replaces the first.
    const kos = out.reports.filter(r => r.ko), t = r => Date.parse(r.created_at);
    if (kos.length) out.reports = out.reports.filter(r => !r.ko || !kos.some(x => x !== r && x.device === r.device && x.spot_key === r.spot_key && t(x) > t(r) && t(x) - t(r) < 864e5));
    cache = out; cacheAt = Date.now(); return out;
  }
  // Posts go to our server (rate-limited, worker/index.js); the public ntfy topic is only the fallback when it can't be reached.
  // A refused post (bad shape) is dropped; "slow down" keeps it in the outbox for later.
  async function post(item) {
    if (cfg.api) try { const r = await fetch(cfg.api + '/post', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(item)}); if (r.ok || r.status === 400) return true; if (r.status === 429) return false; } catch (e) {}
    try { const r = await fetch(topicUrl, {method: 'POST', body: JSON.stringify(item)}); return r.ok; } catch (e) { return false; }
  }
  // Writes go through an outbox so nothing is lost when offline (common in the mountains).
  async function send(k, row) {
    const id = await me();
    // Launch channel (?src=) and inviter (?ref=) ride along once, on the device's first post.
    let src = '', ref = ''; if (!ls('stillspot.srcSent')) { src = ls('stillspot.src') || ''; try { ref = JSON.parse(ls('stillspot.v2') || '{}').ref || ''; } catch (e) {} ls('stillspot.srcSent', '1'); }
    const q = readQ(); q.push({v: 1, k, d: {created_at: new Date().toISOString(), ...row, device: id, ...(src && {src}), ...(ref && {ref})}}); writeQ(q); cacheAt = 0; return flush();
  }
  let flushing = false;
  async function flush() {
    if (!on || flushing) return false; flushing = true;
    try { let q = readQ(); while (q.length) { if (!await post(q[0])) break; q.shift(); writeQ(q); } return !q.length; }
    finally { flushing = false; }
  }
  // Right to erasure: remove everything this device shared, then start a fresh pseudonym.
  async function forget() {
    const sec = ls('stillspot.device');
    if (sec && !await post({v: 1, k: 'x', d: {secret: sec, created_at: new Date().toISOString()}})) return false;
    for (const k of ['stillspot.device', 'stillspot.pid', queueKey]) ls(k, null);
    device = ''; cacheAt = 0; return true;
  }
  addEventListener('online', flush);
  const inBox = b => x => x.lat >= b.s && x.lat <= b.n && x.lon >= b.w && x.lon <= b.e;
  return {
    on, get device() { return device; }, me, flush, forget, pending: () => readQ().length,
    reportsIn: async b => (await all()).reports.filter(inBox(b)),
    spotsIn: async b => (await all()).spots.filter(inBox(b)),
    pinsIn: async b => (await all()).pins.filter(inBox(b)),
    grades: async () => (await all()).grades,
    stats: async mine => {
      const a = await all(), rows = [...a.reports, ...a.spots, ...a.pins];
      // Travellers who checked a spot after you did: the "you helped" count.
      const after = new Set(a.reports.filter(r => device && r.device !== device && mine?.[r.spot_key] && Date.parse(r.created_at) > mine[r.spot_key]).map(r => r.device));
      // Shared launch mission: distinct spots checked on the Iberian winter sun coast (Algarve to Valencia) in the last year.
      const sun = new Set(a.reports.filter(r => r.lat >= 36 && r.lat <= 39.8 && r.lon >= -9.1 && r.lon <= .6 && r.overnight !== 'unsure' && Date.now() - Date.parse(r.created_at) < 365 * 864e5).map(r => r.spot_key)).size;
      return {sun: a.ok ? sun : null, devices: a.ok ? new Set(rows.map(x => x.device)).size : Infinity, convoy: device ? new Set(rows.filter(x => x.ref === device).map(x => x.device)).size : 0, helped: after.size};
    },
    owner: async k => (await all()).owners?.find(o => o.spot_key === k),
    addOwner: o => send('o', o),
    addReport: r => send('r', r), addSpot: s => send('s', s), addPin: p => send('p', p), addFlag: f => send('f', f), addGrade: g => send('g', g),
  };
})();
