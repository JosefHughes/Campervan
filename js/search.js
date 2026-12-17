// Map search, fetched the first time the search field gets focus: any town, region or address (Photon, a free OpenStreetMap
// geocoder, through our server) plus towns with local overnight rules and our own sleep spots, which also work offline.
// Shares the top-level names of js/app.js (classic scripts, one global scope).
(() => {
  const q = $('q'), box = $('qres'), KIND = {city: 'Town', town: 'Town', village: 'Village', hamlet: 'Village', locality: 'Place', district: 'Area', county: 'Region', state: 'Region', country: 'Country'};
  let hits = [], n = 0, t;
  // Ask in plain words, in any app language: "free spot near Tavira with water, dogs ok, 30 km" becomes filters, a radius and a place.
  // Words we cannot honestly filter on yet (quiet, by the sea) are dropped rather than guessed.
  const ASK = [['free', 'Free', 'free|gratis|gratuit[oae]?s?|kostenlos|umsonst|gratuitement|grátis'], ['dog', 'Dogs OK', 'dogs?|hund(e|ar)?|chiens?|hond(en)?|perros?|c[aã](o|es)'],
    ['dump', 'Dump', 'dump|tömning|entsorgung|vidange|lozen|vaciado|despejo'], ['shower', 'Showers', 'showers?|dusch(e|ar)?|douches?|duchas?|duches?'],
    ['power', 'Power', 'power|electricity|strom|[ée]lectricit[ée]|stroom|electricidad|luz|ele(c)?tricidade'], ['water', 'Water', 'water|vatten|wasser|eau|[aá]gua'],
    ['acc', 'Step-free', 'wheelchair|step-free|rullstol|rollstuhl|fauteuil|rolstoel'], ['sig', 'Good signal', 'signal|täckning|netz|r[ée]seau|bereik|cobertura|[45]g|internet|wifi|wi-fi'],
    ['kids', 'Families', 'famil(y|ies|j|ie|le|ia|ias|ília|ílias)|kids|children|barn|kinder|enfants|gezin|kinderen|niños|crianças'], ['best', 'Top spots', 'best|top|bästa|beste|meilleurs?|mejor(es)?|melhor(es)?']]
    .map(([f, l, w]) => [f, l, new RegExp(`(^|[\\s,.;])(${w})(?=$|[\\s,.;!?])`, 'giu')]);
  const FILL = /(^|[\s,.;])(sleep|spots?|places?|parking|camp(ing|er|ervan|ing-car)?|van|motorhome|husbil|ställplats|wohnmobil|stellplatz|aire|autocaravana|furgo(neta)?|carrinha|sítio|plek(ken)?|near|nearby|around|close|by|to|with|and|ok|allowed|a|an|the|in|at|of|for|within|quiet|sea|beach|tonight|me|sov(plats|platser)?|nära|med|och|vid|tyst|hav|i|ikväll|schlaf(platz|plätze)?|bei|in der nähe|von|mit|und|erlaubt|im|am|ruhig|meer|heute|nacht|dormir|près|pres|de|du|des|avec|et|à|au|le|la|les|calme|mer|plage|ce|soir|slaap(plek|plekken)?|bij|buurt|met|en|het|een|rustig|zee|strand|vannacht|sitio|sitios|cerca|con|y|el|los|las|tranquilo|mar|playa|esta|noche|lugar(es)?|perto|com|e|o|os|as|em|no|na|sossegado|praia|hoje|local|locais|ja|sí|si|sim|ok)(?=$|[\s,.;!?])/giu;
  const ask = s => {
    let r = ' ' + s.toLowerCase() + ' ', km = 0; const f = [];
    r = r.replace(/(\d{1,3})\s*km/g, (m, d) => { km = Math.min(150, Math.max(5, +d)); return ' '; });
    for (const [id, , re] of ASK) r = r.replace(re, m => { if (!f.includes(id)) f.push(id); return ' '; });
    for (let i = 0; i < 3; i++) r = r.replace(FILL, ' ');
    return f.length || km ? {f, km, rest: r.replace(/[\s,.;!?]+/g, ' ').trim()} : null;
  };
  const askKind = a => [...a.f.map(id => ASK.find(x => x[0] === id)[1]), ...(a.km ? [a.km + ' km'] : [])];
  const show = (r, empty) => {
    hits = r; box.hidden = !r.length && !empty;
    box.innerHTML = r.length ? r.map((x, i) => `<button data-i="${i}" role="option"><span>${esc(x.name)}</span><span class="small muted">${[x.kind].flat().map(k => `<span>${esc(k)}</span>`).join(' · ')}</span></button>`).join('') : empty ? `<p class="small muted">${empty}</p>` : '';
  };
  const mine = s => {
    const ql = s.toLowerCase(), out = TOWNS.filter(x => x[0].toLowerCase().includes(ql)).map(x => ({name: x[0], lat: x[1], lon: x[2], kind: 'Local rules'}));
    for (const p of POI.values()) { if (out.length >= 8) break; if (p.n && C.TYPES[p.t]?.group === 'sleep' && p.n.toLowerCase().includes(ql)) out.push({name: p.n, lat: p.lat, lon: p.lon, kind: C.TYPES[p.t].label, k: p.k}); }
    return out;
  };
  const run = () => {
    const raw = q.value.trim(), id = ++n; clearTimeout(t);
    if (raw.length < 2) return show([]);
    const a = ask(raw), s = a ? a.rest : raw, c = here();
    // A plain-words ask with no place in it answers around you at once, offline too.
    const own = a && s.length < 2 ? [{name: me && c === me ? 'Sleep spots near you' : 'Sleep spots near here', lat: c.lat, lon: c.lon, kind: askKind(a), ask: a}] : mine(s); show(own);
    if (s.length < 3) return;
    // An ask also looks up the words as typed, so a town like Agua Amarga is still found by its name.
    const geo = (w, a2) => fetch(API ? `${API}/geo?q=${encodeURIComponent(w)}` : `https://photon.komoot.io/api/?q=${encodeURIComponent(w)}&limit=6`).then(r => r.json()).then(j => j.features.map(f => { const o = f.properties; return {name: [o.name, o.state, o.country].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join(', '), lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], kind: a2 ? askKind(a2) : KIND[o.type] || 'Place', type: o.type, ask: a2}; }));
    t = setTimeout(() => Promise.all([geo(s, a), a ? geo(raw).catch(() => []) : []]).then(([far, plain]) => {
      if (id !== n) return;
      show([...far.slice(0, a ? 4 : 10), ...plain.slice(0, 3), ...(a ? mine(raw) : own)].slice(0, 10), 'No place found. Try a town name.');
    }).catch(() => { if (id === n && !own.length) show([], 'Search needs a connection. Your own spots still show offline.'); }), 300);
  };
  const go = x => {
    show([]); q.blur(); q.value = x.ask ? '' : x.name.split(',')[0]; setView('map'); window.StillMetrics?.hit(x.ask ? 'ask' : 'search');
    if (x.ask) { flyTo(x.lon, x.lat, 11); return openTonight({lat: x.lat, lon: x.lon, name: x.ask.rest.length < 2 ? '' : x.name.split(',')[0], self: x.ask.rest.length < 2, f: x.ask.f, r: x.ask.km}); }
    if (x.k) { flyTo(x.lon, x.lat, 13); return openPoi(x.k); }
    if (x.type === 'country') return flyTo(x.lon, x.lat, 5);
    flyTo(x.lon, x.lat, x.type === 'state' || x.type === 'county' ? 8 : 11); openTonight({lat: x.lat, lon: x.lon, name: x.name.split(',')[0]});
  };
  q.addEventListener('input', run);
  q.addEventListener('focus', run);
  q.addEventListener('keydown', e => { if (e.key === 'Enter' && hits[0]) { e.preventDefault(); go(hits[0]); } else if (e.key === 'Escape') { q.value = ''; show([]); q.blur(); } });
  box.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) go(hits[+b.dataset.i]); });
  document.addEventListener('pointerdown', e => { if (!e.target.closest('#qres, .search')) show([]); });
  run();
})();
