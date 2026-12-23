// Interface translations without touching the app code: rendered text and a few attributes are swapped
// through a phrase table: js/welcome/<code>.js holds what a first visit shows, js/lang/<code>.js everything else. A new visitor gets
// the small one first and the rest once the welcome is up (boot() asks for it, StillLang.rest); from then on both load together. Numbers are matched as "#", month names as "@", country names as "%", and put back in order.
// Missing phrases stay English. Language: Settings > Language, else the phone's language.
(() => {
  const LANGS = ['sv', 'de', 'fr', 'nl', 'es', 'pt', 'it'];
  let pick = 'auto', back = false;
  try { const d = JSON.parse(localStorage.getItem('stillspot.v2') || '{}'); pick = d.settings?.lang || 'auto'; back = !!d.profile; } catch (e) {}
  const phone = (navigator.language || '').slice(0, 2).toLowerCase();
  const lang = pick === 'auto' ? (LANGS.includes(phone) ? phone : 'en') : pick;
  window.StillLang = {lang, pick};
  if (!LANGS.includes(lang)) return;
  document.documentElement.lang = lang;
  const D = {'%': '%', '%:': '%:', '% ·': '% ·'}, CN = {}, NUM = /(?<!\w)-?\d+(?:[\u00a0\u202f]\d{3})*(?:[.,]\d+)?|\d+(?:[.,]\d+)?/g, EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], MRE = new RegExp(`\\b(${EN.join('|')})\\b`, 'g');
  let CRE = /$^/g, months = [], root;
  const tr = s => {
    const t = s.trim(); if (!t || t.length > 400) return s;
    let v = D[t];
    if (v == null) { const n = t.match(NUM) || [], m = t.match(MRE) || [], c = t.match(CRE) || []; if (n.length || m.length || c.length) { const w = D[t.replace(NUM, '#').replace(MRE, '@').replace(CRE, '%')]; if (w != null) { let i = 0, j = 0, k = 0; v = w.replace(/#/g, () => n[i++] ?? '#').replace(/@/g, () => months[EN.indexOf(m[j++])] ?? '@').replace(/%/g, () => CN[c[k++]] ?? '%'); } } }
    return v == null ? s : s.replace(t, v);
  };
  window.StillTr = tr; // for text that is spoken, not shown (js/ride.js)
  const ATTR = ['placeholder', 'title', 'aria-label'];
  const fix = n => {
    if (n.nodeType === 3) { const v = tr(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; return; }
    if (n.nodeType !== 1 || n.closest?.('.maplibregl-canvas-container')) return;
    for (const a of ATTR) { const o = n.getAttribute(a); if (o) { const v = tr(o); if (v !== o) n.setAttribute(a, v); } }
    const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT); let x;
    while ((x = w.nextNode())) { if (x.nodeType === 3) { const v = tr(x.nodeValue); if (v !== x.nodeValue) x.nodeValue = v; } else for (const a of ATTR) { const o = x.getAttribute(a); if (o) { const v = tr(o); if (v !== o) x.setAttribute(a, v); } } }
  };
  // runs in <head> so the phrase table loads with the first requests: watch the page as it is parsed
  const start = () => {
    root = document.body || document.documentElement;
    fix(root);
    new MutationObserver(ms => { for (const m of ms) { if (m.type === 'attributes') { const o = m.target.getAttribute(m.attributeName), v = o && tr(o); if (v !== o) m.target.setAttribute(m.attributeName, v); } else if (m.type === 'characterData') fix(m.target); else m.addedNodes.forEach(fix); } }).observe(root, {childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTR});
  };
  // Each phrase table adds its words. The first starts the translating, a later one (or a screen's own, data/<screen>.<lang>.json) goes over what is already shown.
  window.StillI18n = t => {
    Object.assign(D, t.dict); months = t.months || months;
    if (t.countries) { Object.assign(CN, t.countries); CRE = new RegExp(`(?<![\\w-])(${Object.keys(CN).map(c => c.replace(/[.]/g, '\\.')).join('|')})(?![\\w-])`, 'g'); }
    for (const k of ['Parking Lot Dreamer', 'Weekend Warrior', 'Road Rookie', 'Van Dweller', 'Spot Scout', 'Trusted Local', 'Full-Time Nomad', 'Trailblazer', 'Road Legend', 'Mythic Wanderer']) {
      if (!D[k]) continue; D[k + ' · # / # XP'] = D[k] + ' · # / # XP'; const L = D['Level # · {t} · # XP to level #']; if (L) D['Level # · ' + k + ' · # XP to level #'] = L.replace('{t}', D[k]);
    }
    root ? fix(root) : start();
  };
  window.StillMore = dict => StillI18n({dict});
  const rest = `js/lang/${lang}.js`;
  document.write(`<script src="js/welcome/${lang}.js"><\/script>` + (back ? `<script src="${rest}"><\/script>` : ''));
  if (!back) StillLang.rest = () => new Promise(ok => { const s = document.createElement('script'); s.src = rest; s.onload = s.onerror = ok; document.head.append(s); });
})();
