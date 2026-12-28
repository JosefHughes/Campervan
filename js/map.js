// Stillspot map: base style and our layers. Fetched with MapLibre once the first answer is on screen (app.js initMap), so the first screen stays light.
const ONLINE_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
async function pickStyle() {
  try { const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), 4000); const r = await fetch(ONLINE_STYLE, {signal: ac.signal}); clearTimeout(tm); if (r.ok) { const s = await r.json(); if (s && s.layers) return calm(s); } } catch (e) {}
  await countriesReady.catch(() => {}); // the offline map is drawn from the country outlines
  const span = r => { let a = 999, b = -999; for (const [x] of r) { a = Math.min(a, x); b = Math.max(b, x); } return b - a; };
  const clean = countryFeats.map(f => { const g = f.geometry; if (g.type !== 'MultiPolygon') return f; return {...f, geometry: {type: 'MultiPolygon', coordinates: g.coordinates.filter(p => span(p[0]) < 180 && !p[0].some(([x]) => x < -168 && f.properties.name === 'Russia'))}}; });
  return {version: 8, sources: {land: {type: 'geojson', data: {type: 'FeatureCollection', features: clean}}},
    layers: [{id: 'bg', type: 'background', paint: {'background-color': '#a9cfdc'}}, {id: 'land', type: 'fill', source: 'land', paint: {'fill-color': '#efe9dc'}}, {id: 'borders', type: 'line', source: 'land', paint: {'line-color': '#b9ab8f', 'line-width': .8}}]};
}
// The base map is the stage, our places are the show: shops and cafés go, colours turn soft and warm so every pin reads at a glance.
const CALM = {background: '#f3efe6', water: '#a9cfdc', waterway: '#94c2d4', park: '#dce8cf', landcover_wood: '#cfe0c0', landcover_grass: '#dfe9cc', landuse_residential: '#ebe5d8', building: '#e3ddd0', landcover_sand: '#f3e9cc', landcover_ice: '#f4f8f8'};
function calm(s) {
  s.layers = s.layers.filter(l => !/^poi_|one_way|building-3d/.test(l.id));
  for (const l of s.layers) {
    const p = l.paint || {}, c = Object.entries(CALM).find(([k]) => l.id === k || l.id.startsWith(k + '_') || l.id.startsWith(k));
    if (c && l.type === 'fill') { p['fill-color'] = c[1]; delete p['fill-outline-color']; }
    else if (c && l.type === 'background') p['background-color'] = c[1];
    else if (c && l.type === 'line') p['line-color'] = c[1];
    if (/^(road|bridge|tunnel)_.*(motorway|trunk|secondary|link).*casing/.test(l.id)) p['line-color'] = '#dcc9a6';
    else if (/^(road|bridge|tunnel)_(motorway|trunk_primary)$/.test(l.id) || /^road_motorway_link$/.test(l.id)) p['line-color'] = '#fbe2b6';
    else if (/^(road|bridge|tunnel)_(secondary_tertiary|link)$/.test(l.id)) p['line-color'] = '#fffaf0';
    if (l.type === 'symbol' && p['text-color']) { p['text-color'] = /water/.test(l.id) ? '#4b7d92' : /label_(city|town|country)/.test(l.id) ? '#22343a' : '#5d6b6e'; p['text-halo-color'] = '#f3efe6'; }
    l.paint = p;
  }
  return s;
}
const typeColor = ['match', ['get', 't'], ...Object.entries(C.TYPES).flatMap(([k, v]) => [k, v.color]), '#888'];
// Zoomed in, every place becomes a pin with its own glyph (C.TYPES icon): a drop for places to sleep, a disc for services.
// The ring says what travellers know: gold top spot, green checked, orange great view. Drawn here on demand, no sprite file.
const FADE = ['interpolate', ['linear'], ['zoom'], 10, ['case', ['get', 'off'], .35, 1], 10.6, 0], RING = {top: '#ffd166', ver: '#7fd17a', gem: '#ff8a5b'};
function pin(id) {
  const [, t, ring] = id.split('-'), T = C.TYPES[t]; if (!T || map.hasImage(id)) return;
  const k = 2, drop = T.group === 'sleep', w = drop ? 34 : 26, h = drop ? 42 : 26, r = w / 2 - 3, cx = w / 2, cy = r + 3;
  const cv = document.createElement('canvas'); cv.width = w * k; cv.height = h * k; const g = cv.getContext('2d'); g.scale(k, k);
  g.beginPath(); if (drop) { g.arc(cx, cy, r, Math.PI * .8, Math.PI * .2); g.lineTo(cx, h - 2); } else g.arc(cx, cy, r, 0, Math.PI * 2); g.closePath();
  g.shadowColor = '#0b1a1f66'; g.shadowBlur = 4; g.shadowOffsetY = 1.5; g.fillStyle = T.color; g.fill(); g.shadowColor = 'transparent';
  g.lineWidth = RING[ring] ? 3 : 2; g.strokeStyle = RING[ring] || '#fff'; g.stroke();
  const s = (drop ? 17 : 14) / 24; g.translate(cx - 12 * s, cy - 12 * s); g.scale(s, s);
  g.lineWidth = 2.4; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.stroke(new Path2D(T.icon));
  map.addImage(id, g.getImageData(0, 0, cv.width, cv.height), {pixelRatio: k});
}
// Water, toilets and fuel wait until the map is close enough to use them: zoomed out, the map is only places to sleep.
// Further out, bubbles count places to sleep or, with Sleep off, everything else that is on (data/ov/, tools/overview.py): never both, so the map stays calm.
const FAR = {}, OV = ['cluster-halo', 'clusters', 'cluster-count', 'ov-pts'], MANY = ['>', ['get', 'n'], 1];
const unpackFar = ({a, o, n}) => { let la = 0, lo = 0; return a.map((d, i) => [(lo += o[i]) / 1e3, (la += d) / 1e3, n[i]]); };
async function refreshOverview() {
  const sleep = S.filters.sleep, on = sleep ? [] : C.GROUPS.filter(([g]) => S.filters[g]);
  const pt = (t, lon, lat, n) => ({type: 'Feature', properties: {t, n}, geometry: {type: 'Point', coordinates: [lon, lat]}});
  map.getSource('overview').setData({type: 'FeatureCollection', features: sleep ? overviewData.map(([t, lon, lat]) => pt(t, lon, lat, 1)) : on.flatMap(([g]) => (FAR[g] || []).map(([lon, lat, n]) => pt(g === 'extra' ? 'sauna' : g, lon, lat, n)))});
  const col = sleep ? '#ff5d3a' : on.length === 1 ? on[0][2] : '#b9c9cd'; // one kind in its own colour, a mix in grey
  for (const l of OV) if (map.getLayer(l)) map.setLayerZoomRange(l, 0, sleep ? 8.5 : 10);
  for (const l of ['cluster-halo', 'clusters']) map.setPaintProperty(l, 'circle-color', col);
  if (map.getLayer('cluster-count')) map.setPaintProperty('cluster-count', 'text-color', sleep ? '#fff' : '#0b1a1f');
  const need = on.filter(([g]) => !FAR[g]); if (!need.length) return;
  try { await Promise.all(need.map(async ([g]) => { FAR[g] = unpackFar(await (await fetch(`data/ov/${g}.json`)).json()); })); refreshOverview(); }
  catch (e) { toast('Could not load place data'); }
}
const CLOSE = ['any', ['==', ['get', 'grp'], 'sleep'], ['>=', ['zoom'], 10]];
async function startMap() {
  const style = await pickStyle();
  hasGlyphs = !!style.glyphs;
  // Before we know where you are, open where van travellers are this season: the Iberian sun coast in winter, the Nordics in summer and always for a Nordic phone.
  const winterView = S.settings.cur !== 'kr' && [10, 11, 0, 1, 2].includes(new Date().getMonth());
  // The map opens where it will stay, and takes a tap for a place at once: on weak signal its tiles can take many seconds to load.
  const [zoom, ...center] = flyPend ? [flyPend[2] ?? 11, flyPend[0], flyPend[1]] : ST.last ? [8, ST.last.lon, ST.last.lat] : winterView ? [5, -3.5, 38.6] : [3.6, 15, 62.5];
  map = new maplibregl.Map({container: 'map', style, center, zoom, maxZoom: 18, attributionControl: false, dragRotate: false, pitchWithRotate: false});
  map.on('click', onMapClick); map.touchZoomRotate.disableRotation(); map.on('dragstart', () => { panned = true; });
  map.addControl(new maplibregl.AttributionControl({compact: true, customAttribution: '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a> · Overture Maps · Weather ' + (WX_CREDIT === 'MET Norway' ? '<a href="https://api.met.no/" target="_blank" rel="noopener">MET Norway</a>' : '<a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>') + ' · <a href="legal.html">Privacy, terms and credits</a>'}), 'bottom-left'); // the right edge holds the thumb buttons
  // MapLibre opens the credits box on first load; on a phone it hides the map, so start it folded.
  const foldCredits = () => document.querySelector('.maplibregl-compact-show')?.classList.remove('maplibregl-compact-show');
  foldCredits(); map.once('idle', foldCredits); map.once('error', foldCredits);
  map.on('styleimagemissing', e => pin(e.id));
  map.on('load', () => {
    mapReady = true;
    map.addSource('overview', {type: 'geojson', data: {type: 'FeatureCollection', features: []}, cluster: true, clusterRadius: 42, clusterMaxZoom: 9, clusterProperties: {n: ['+', ['get', 'n']]}});
    map.addSource('detail', {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
    map.addSource('route', {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
    map.addSource('lm', {type: 'geojson', data: lmGeo()});
    map.addSource('me', {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
    map.addSource('pins', {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
    map.addSource('plan', {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
    map.addSource('sel', {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
    map.addLayer({id: 'plan-line', type: 'line', source: 'plan', paint: {'line-color': '#3aa0ff', 'line-width': 5, 'line-opacity': .8}, layout: {'line-cap': 'round', 'line-join': 'round'}});
    map.addLayer({id: 'route-line', type: 'line', source: 'route', filter: ['==', ['geometry-type'], 'LineString'], paint: {'line-color': '#ff5d3a', 'line-width': 3, 'line-opacity': .85}, layout: {'line-cap': 'round', 'line-join': 'round'}});
    map.addLayer({id: 'cluster-halo', type: 'circle', source: 'overview', filter: MANY, paint: {'circle-color': '#ff5d3a', 'circle-opacity': .22, 'circle-radius': ['step', ['get', 'n'], 19, 20, 24, 100, 30, 500, 37]}});
    map.addLayer({id: 'clusters', type: 'circle', source: 'overview', filter: MANY, paint: {'circle-color': '#ff5d3a', 'circle-stroke-color': '#fff', 'circle-stroke-width': 2.5, 'circle-radius': ['step', ['get', 'n'], 13, 20, 17, 100, 22, 500, 28]}});
    if (hasGlyphs) map.addLayer({id: 'cluster-count', type: 'symbol', source: 'overview', filter: MANY, layout: {'text-field': ['case', ['<', ['get', 'n'], 1000], ['to-string', ['get', 'n']], ['concat', ['to-string', ['/', ['round', ['/', ['get', 'n'], 100]], 10]], 'k']], 'text-size': 13, 'text-font': ['Noto Sans Bold']}, paint: {'text-color': '#fff'}});
    map.addLayer({id: 'ov-pts', type: 'circle', source: 'overview', filter: ['!', MANY], paint: {'circle-color': typeColor, 'circle-radius': 5.5, 'circle-stroke-color': '#fff', 'circle-stroke-width': 2}});
    map.addLayer({id: 'poi-shadow', type: 'circle', source: 'detail', minzoom: 7, filter: CLOSE, paint: {'circle-color': '#0b1a1f', 'circle-opacity': ['interpolate', ['linear'], ['zoom'], 10, ['case', ['get', 'off'], .1, .28], 10.6, 0], 'circle-blur': .8, 'circle-translate': [0, 2], 'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, ['match', ['get', 'grp'], 'sleep', 8, 6], 13, ['match', ['get', 'grp'], 'sleep', 14, 11]]}});
    map.addLayer({id: 'pois', type: 'circle', source: 'detail', minzoom: 7, filter: CLOSE, paint: {'circle-color': typeColor, 'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, ['match', ['get', 'grp'], 'sleep', 5.5, 4], 13, ['match', ['get', 'grp'], 'sleep', 10, 7.5]], 'circle-stroke-color': ['case', ['get', 'top'], '#ffd166', ['get', 'ver'], '#7fd17a', ['get', 'gem'], '#ff8a5b', '#ffffff'], 'circle-stroke-width': ['case', ['get', 'top'], 3.5, ['get', 'ver'], 3.2, ['get', 'gem'], 3, 2.2], 'circle-opacity': FADE, 'circle-stroke-opacity': FADE}});
    map.addLayer({id: 'poi-icons', type: 'symbol', source: 'detail', minzoom: 10, layout: {'icon-image': ['concat', 'pin-', ['get', 't'], '-', ['case', ['get', 'top'], 'top', ['get', 'ver'], 'ver', ['get', 'gem'], 'gem', 'n']], 'icon-anchor': ['case', ['==', ['get', 'grp'], 'sleep'], 'bottom', 'center'], 'icon-size': ['interpolate', ['linear'], ['zoom'], 10, .7, 14, 1], 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'symbol-sort-key': ['case', ['get', 'top'], 2, ['==', ['get', 'grp'], 'sleep'], 1, 0]}, paint: {'icon-opacity': ['interpolate', ['linear'], ['zoom'], 10, 0, 10.6, ['case', ['get', 'off'], .4, 1]]}});
    map.addLayer({id: 'pins', type: 'circle', source: 'pins', paint: {'circle-color': ['match', ['get', 'kind'], 'help', '#ff4d4d', 'offer', '#7fd17a', 'warning', '#ffb020', '#3aa0ff'], 'circle-radius': 10, 'circle-stroke-color': '#fff', 'circle-stroke-width': 3}});
    if (hasGlyphs) map.addLayer({id: 'poi-labels', type: 'symbol', source: 'detail', minzoom: 11.5, filter: ['all', ['==', ['get', 'grp'], 'sleep'], ['!=', ['get', 'n'], '']], layout: {'text-field': ['get', 'n'], 'text-size': 12, 'text-offset': [0, 1.3], 'text-anchor': 'top', 'text-font': ['Noto Sans Bold'], 'text-optional': true, 'text-max-width': 9}, paint: {'text-color': '#1d2a2e', 'text-halo-color': '#fff', 'text-halo-width': 1.6}});
    map.addLayer({id: 'lm', type: 'circle', source: 'lm', paint: {'circle-color': ['case', ['in', ['get', 'id'], ['literal', []]], '#ffd166', '#0a2126'], 'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 5, 10, 9], 'circle-stroke-color': '#ffd166', 'circle-stroke-width': 2.5}});
    map.addLayer({id: 'checkins', type: 'circle', source: 'route', filter: ['==', ['geometry-type'], 'Point'], paint: {'circle-color': '#fff', 'circle-radius': 5, 'circle-stroke-color': '#ff5d3a', 'circle-stroke-width': 3}});
    map.addLayer({id: 'sel', type: 'circle', source: 'sel', paint: {'circle-color': '#ffd16633', 'circle-radius': 18, 'circle-stroke-color': '#ffd166', 'circle-stroke-width': 3.5}});
    map.addLayer({id: 'me-halo', type: 'circle', source: 'me', paint: {'circle-color': '#3aa0ff', 'circle-radius': 22, 'circle-opacity': .18, 'circle-stroke-color': '#3aa0ff', 'circle-stroke-width': 1, 'circle-stroke-opacity': .35}});
    map.addLayer({id: 'me', type: 'circle', source: 'me', paint: {'circle-color': '#1a8cff', 'circle-radius': 8, 'circle-stroke-color': '#fff', 'circle-stroke-width': 3}});
    for (const l of ['poi-icons', 'pois', 'ov-pts', 'clusters', 'lm', 'checkins', 'pins']) { map.on('mouseenter', l, () => map.getCanvas().style.cursor = 'pointer'); map.on('mouseleave', l, () => map.getCanvas().style.cursor = ''); }
    map.on('moveend', onMoveEnd);
    refreshOverview(); refreshDetail(); refreshRoute(); refreshPins();
    onMoveEnd();
  });
}
