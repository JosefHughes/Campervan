// Map search, fetched the first time the search field gets focus: any town, region or address (Photon, a free OpenStreetMap
// geocoder, through our server) plus towns with local overnight rules and our own sleep spots, which also work offline.
// Shares the top-level names of js/app.js (classic scripts, one global scope).
(() => {
  const q = $('q'), box = $('qres'), KIND = {city: 'Town', town: 'Town', village: 'Village', hamlet: 'Village', locality: 'Place', district: 'Area', county: 'Region', state: 'Region', country: 'Country'};
  let hits = [], n = 0, t;
  const show = (r, empty) => {
    hits = r; box.hidden = !r.length && !empty;
    box.innerHTML = r.length ? r.map((x, i) => `<button data-i="${i}" role="option"><span>${esc(x.name)}</span><span class="small muted">${esc(x.kind)}</span></button>`).join('') : empty ? `<p class="small muted">${empty}</p>` : '';
  };
  const mine = s => {
    const ql = s.toLowerCase(), out = TOWNS.filter(x => x[0].toLowerCase().includes(ql)).map(x => ({name: x[0], lat: x[1], lon: x[2], kind: 'Local rules'}));
    for (const p of POI.values()) { if (out.length >= 8) break; if (p.n && C.TYPES[p.t]?.group === 'sleep' && p.n.toLowerCase().includes(ql)) out.push({name: p.n, lat: p.lat, lon: p.lon, kind: C.TYPES[p.t].label, k: p.k}); }
    return out;
  };
  const run = () => {
    const s = q.value.trim(), id = ++n; clearTimeout(t);
    if (s.length < 2) return show([]);
    const own = mine(s); show(own);
    if (s.length < 3) return;
    t = setTimeout(() => fetch(API ? `${API}/geo?q=${encodeURIComponent(s)}` : `https://photon.komoot.io/api/?q=${encodeURIComponent(s)}&limit=6`).then(r => r.json()).then(j => {
      if (id !== n) return;
      const far = j.features.map(f => { const o = f.properties; return {name: [o.name, o.state, o.country].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join(', '), lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], kind: KIND[o.type] || 'Place', type: o.type}; });
      show([...far, ...own].slice(0, 10), 'No place found. Try a town name.');
    }).catch(() => { if (id === n && !own.length) show([], 'Search needs a connection. Your own spots still show offline.'); }), 300);
  };
  const go = x => {
    show([]); q.blur(); q.value = x.name.split(',')[0]; setView('map'); window.StillMetrics?.hit('search');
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
