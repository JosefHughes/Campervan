// Community sync with no accounts and no server of our own.
// Writes: POST to a public ntfy topic (free, CORS-enabled), through an offline outbox.
// Reads: the merged archive (data/community.json, rebuilt by .github/workflows/community.yml)
// plus anything posted in the last 12 hours straight from ntfy, so new reports show up at once.
window.RQSync = (() => {
  const cfg = window.RQ_CONFIG || {};
  const on = !!(cfg.ntfy && cfg.topic);
  const topicUrl = (cfg.ntfy || '').replace(/\/$/, '') + '/' + cfg.topic;
  let device = '';
  try { device = localStorage.getItem('roamquest.device') || ''; if (!device) { device = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); localStorage.setItem('roamquest.device', device); } } catch (e) { device = 'd' + Math.random().toString(36).slice(2, 12); }
  const queueKey = 'roamquest.outbox';
  const readQ = () => { try { return JSON.parse(localStorage.getItem(queueKey) || '[]'); } catch (e) { return []; } };
  const writeQ = q => { try { localStorage.setItem(queueKey, JSON.stringify(q.slice(-200))); } catch (e) {} };
  const KIND = {r: 'reports', s: 'spots', p: 'pins'};
  let cache = null, cacheAt = 0;
  async function all() {
    if (!on) return {reports: [], spots: [], pins: []};
    if (cache && Date.now() - cacheAt < 5 * 60e3) return cache;
    const out = {reports: [], spots: [], pins: []};
    const [arch, live] = await Promise.all([
      cfg.feed ? fetch(cfg.feed, {cache: 'no-cache'}).then(r => r.ok ? r.json() : {}).catch(() => ({})) : {},
      fetch(topicUrl + '/json?poll=1&since=12h').then(r => r.ok ? r.text() : '').catch(() => ''),
    ]);
    out.ok = Array.isArray(arch.reports);
    for (const k of ['reports', 'spots', 'pins']) out[k].push(...(arch[k] || []));
    const seen = new Set([...out.reports, ...out.spots, ...out.pins].map(x => x.id));
    for (const line of live.split('\n')) {
      try { const m = JSON.parse(line); if (m.event !== 'message' || seen.has(m.id)) continue; const b = JSON.parse(m.message); const k = KIND[b.k]; if (k && b.d) { out[k].push({...b.d, id: b.d.id || m.id}); seen.add(m.id); } } catch (e) {}
    }
    cache = out; cacheAt = Date.now(); return out;
  }
  async function post(item) {
    try { const r = await fetch(topicUrl, {method: 'POST', body: JSON.stringify(item)}); return r.ok; } catch (e) { return false; }
  }
  // Writes go through an outbox so nothing is lost when offline (common in the mountains).
  function send(k, row) {
    // Launch channel (?src=) and inviter (?ref=) ride along once, on the device's first post.
    let src = '', ref = ''; try { if (!localStorage.getItem('roamquest.srcSent')) { src = localStorage.getItem('roamquest.src') || ''; ref = JSON.parse(localStorage.getItem('roamquest.v2') || '{}').ref || ''; localStorage.setItem('roamquest.srcSent', '1'); } } catch (e) {}
    const q = readQ(); q.push({v: 1, k, d: {created_at: new Date().toISOString(), ...row, device, ...(src && {src}), ...(ref && {ref})}}); writeQ(q); cacheAt = 0; return flush();
  }
  let flushing = false;
  async function flush() {
    if (!on || flushing) return false; flushing = true;
    try { let q = readQ(); while (q.length) { if (!await post(q[0])) break; q.shift(); writeQ(q); } return !q.length; }
    finally { flushing = false; }
  }
  addEventListener('online', flush);
  const inBox = b => x => x.lat >= b.s && x.lat <= b.n && x.lon >= b.w && x.lon <= b.e;
  return {
    on, device, flush, pending: () => readQ().length,
    reportsIn: async b => (await all()).reports.filter(inBox(b)),
    spotsIn: async b => (await all()).spots.filter(inBox(b)),
    pinsIn: async b => (await all()).pins.filter(inBox(b)),
    stats: async mine => {
      const a = await all(), rows = [...a.reports, ...a.spots, ...a.pins];
      // Travellers who checked a spot after you did: the "you helped" count.
      const after = new Set(a.reports.filter(r => r.device !== device && mine?.[r.spot_key] && Date.parse(r.created_at) > mine[r.spot_key]).map(r => r.device));
      return {devices: a.ok ? new Set(rows.map(x => x.device)).size : Infinity, convoy: new Set(rows.filter(x => x.ref === device).map(x => x.device)).size, helped: after.size};
    },
    addReport: r => send('r', r), addSpot: s => send('s', s), addPin: p => send('p', p), addFlag: f => send('f', f),
  };
})();
