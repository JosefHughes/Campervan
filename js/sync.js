// Roamquest community sync over Supabase's REST API (PostgREST). No SDK needed.
// If js/config.js has no URL or key, every call resolves to an empty result and the app runs offline.
window.RQSync = (() => {
  const cfg = window.RQ_CONFIG || {};
  const on = !!(cfg.supabaseUrl && cfg.supabaseAnonKey);
  const base = (cfg.supabaseUrl || '').replace(/\/$/, '') + '/rest/v1/';
  const H = {apikey: cfg.supabaseAnonKey, Authorization: 'Bearer ' + cfg.supabaseAnonKey, 'Content-Type': 'application/json'};
  let device = '';
  try { device = localStorage.getItem('roamquest.device') || ''; if (!device) { device = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); localStorage.setItem('roamquest.device', device); } } catch (e) { device = 'd' + Math.random().toString(36).slice(2, 12); }
  const queueKey = 'roamquest.outbox';
  const readQ = () => { try { return JSON.parse(localStorage.getItem(queueKey) || '[]'); } catch (e) { return []; } };
  const writeQ = q => { try { localStorage.setItem(queueKey, JSON.stringify(q.slice(-200))); } catch (e) {} };
  async function get(table, query) {
    if (!on) return [];
    try { const r = await fetch(base + table + '?' + query, {headers: H}); return r.ok ? await r.json() : []; } catch (e) { return []; }
  }
  async function post(table, row) {
    if (!on) return false;
    try { const r = await fetch(base + table, {method: 'POST', headers: {...H, Prefer: 'return=minimal'}, body: JSON.stringify(row)}); return r.ok || r.status === 409; } catch (e) { return false; }
  }
  // Writes go through an outbox so nothing is lost when offline (common in the mountains).
  async function send(table, row) {
    row = {...row, device};
    const q = readQ(); q.push({table, row}); writeQ(q); return flush();
  }
  let flushing = false;
  async function flush() {
    if (!on || flushing) return false; flushing = true;
    try { let q = readQ(); while (q.length) { const ok = await post(q[0].table, q[0].row); if (!ok) break; q.shift(); writeQ(q); } return !q.length; }
    finally { flushing = false; }
  }
  addEventListener('online', flush);
  const box = b => `lat=gte.${b.s.toFixed(3)}&lat=lte.${b.n.toFixed(3)}&lon=gte.${b.w.toFixed(3)}&lon=lte.${b.e.toFixed(3)}`;
  return {
    on, device, flush, pending: () => readQ().length,
    reportsIn: b => get('reports', box(b) + '&select=spot_key,overnight,price,amount,quiet,has,note,author,created_at&order=created_at.desc&limit=2000'),
    spotsIn: b => get('spots', box(b) + '&select=key,type,lat,lon,name,tags,author,created_at&limit=2000'),
    pinsIn: b => get('pins', box(b) + '&select=id,kind,title,body,lat,lon,author,created_at,expires_at&order=created_at.desc&limit=300'),
    addReport: r => send('reports', r), addSpot: s => send('spots', s), addPin: p => send('pins', p),
  };
})();
