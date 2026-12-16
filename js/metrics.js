// Anonymous usage counts: no cookies, no identifier, no position. Each visit sends one small summary (which buttons were used, how
// often, for how long) when the page is hidden: to /api/m on stillspot.app (worker/metrics.js), else to a public
// ntfy topic that .github/workflows/metrics.yml adds up. The public dashboard is metrics.html. Do Not Track, Global Privacy Control or
// Me > Privacy turn it off. Feedback from Me > Feedback goes the same way, without counts.
window.StillMetrics = (() => {
  // On stillspot.app tallies go to our own Worker (worker/metrics.js, D1); the old github.io copy falls back to ntfy.
  const cfg = window.STILL_CONFIG || {}, url = cfg.api ? cfg.api + '/m' : cfg.metrics && (cfg.ntfy || '').replace(/\/$/, '') + '/' + cfg.metrics;
  const optedOut = () => { try { return !!localStorage.getItem('stillspot.nostats'); } catch (e) { return false; } };
  const off = () => !url || navigator.doNotTrack === '1' || navigator.globalPrivacyControl === true || optedOut();
  const q = new URLSearchParams(location.search);
  const src = (q.get('src') || (q.get('partner') ? 'p-' + q.get('partner') : '')).slice(0, 30);
  let ref = ''; try { ref = document.referrer && new URL(document.referrer).hostname.replace(/^www\./, ''); if (ref === location.hostname) ref = ''; } catch (e) {}
  let ev = {}, cc = '', ccSent = false, first = true, since = Date.now(), active = 0;
  const hit = (name, n = 1) => { name = String(name).slice(0, 24); if (Object.keys(ev).length < 60 || ev[name]) ev[name] = (ev[name] || 0) + n; };
  // Every tap on a button or link with an id is counted by that id, so features need no tracking code of their own.
  const name = b => b.id || (b.closest('#nav') && 'v-' + b.dataset.v) || (b.dataset.quick && 'q-' + b.dataset.quick) || (b.dataset.f && 'filter-' + b.dataset.f) ||
    (b.dataset.g && 'layer-' + b.dataset.g) || (/maps\/dir/.test(b.href || '') && 'navigate') || (b.dataset.k && b.closest('.list') && 'list-spot') || '';
  addEventListener('click', e => { const b = e.target.closest?.('button,a'); const id = b && name(b); if (id) hit(id); }, true);
  addEventListener('error', () => hit('js-error'));
  addEventListener('unhandledrejection', () => hit('js-error'));
  // Once a day per phone the tally also says "active today" and how long since the phone's last active day
  // (new, 1, 7, 30 or more days), so active phones and weekly return can be counted. Only that date is kept.
  const gap = () => {
    try {
      const d = new Date().toISOString().slice(0, 10), last = localStorage.getItem('stillspot.lastday'); if (last === d) return '';
      localStorage.setItem('stillspot.lastday', d); const g = last ? Math.round((Date.parse(d) - Date.parse(last)) / 864e5) : -1;
      return g < 0 ? 'new' : g <= 1 ? '1' : g <= 7 ? '7' : g <= 30 ? '30' : '99';
    } catch (e) { return ''; }
  };
  const post = body => { try { return fetch(url, {method: 'POST', body: JSON.stringify(body), keepalive: true}).then(r => r.ok).catch(() => false); } catch (e) { return Promise.resolve(false); } };
  function send() {
    active += Date.now() - since; since = Date.now();
    if (off() || (!first && !Object.keys(ev).length)) return;
    const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    const u = gap();
    post({v: 1, k: 'u', d: new Date().toISOString().slice(0, 10), n: first ? 1 : 0, ...(u && {u}), s: Math.min(3600, Math.round(active / 1000)), e: ev,
      l: window.StillLang?.lang || 'en', a: standalone ? 1 : 0, ...(first && src && {r: src}), ...(first && ref && {h: ref.slice(0, 40)}), ...(cc && !ccSent && {c: cc}),
      ...(document.documentElement.classList.contains('easy') && {m: 'simple'})});
    first = false; ev = {}; active = 0; ccSent = !!cc;
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') since = Date.now(); else send(); });
  addEventListener('pagehide', send);
  // Free text only ever leaves with an explicit Send; e-mail addresses and phone numbers are cut out first.
  const scrub = t => String(t || '').replace(/\S+@\S+\.\S+/g, '[email]').replace(/\+?\d[\d\s().-]{6,}\d/g, '[number]').slice(0, 600);
  return {
    hit, get off() { return off(); }, get optedOut() { return optedOut(); },
    country: c => { if (!cc && c) cc = String(c).slice(0, 30); },
    optOut: v => { try { if (v) { localStorage.setItem('stillspot.nostats', '1'); localStorage.removeItem('stillspot.lastday'); } else localStorage.removeItem('stillspot.nostats'); } catch (e) {} },
    feedback: (rate, text, where) => url ? post({v: 1, k: 'f', d: new Date().toISOString().slice(0, 10), r: rate, t: scrub(text), w: String(where || '').slice(0, 20), l: window.StillLang?.lang || 'en'}) : Promise.resolve(false),
  };
})();
