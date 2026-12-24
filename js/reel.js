// Your trip as a video for Instagram and friends: 1080 x 1920, made on the phone, picture by picture, so it is smooth on any phone.
// An opening with your own words, the road drawing itself, one shot per place over the real hills, and the Stillspot mark in a corner.
// It never shows where you sleep, nor the 10 km of road nearest your start. Opened from a planned trip and the end of the flight (js/fly.js),
// whose hills, camera and light it borrows. Shares the top-level names of js/app.js (classic scripts, one global scope).
const RW = 1080, RH = 1920, RFPS = 30, RX = 72, RTOP = 280, RLOW = 1290; // text and mark stay inside what Instagram, TikTok and Shorts leave free
// The ground as it looks from space: the 2016 mosaic of Sentinel-2, the one year that is free for any use (CC BY 4.0).
const EARTH = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg';
let reel = null; // the video being made: {st, el, map, g, shots, places, n, stop}
const reelCan = async () => !!(await window.VideoEncoder?.isConfigSupported(REELCFG).catch(() => 0))?.supported;
const REELCFG = {codec: 'avc1.640028', width: RW, height: RH, bitrate: 9e6, framerate: RFPS, avc: {format: 'avc'}};
const word = s => window.StillTr ? StillTr(s) : s, out4 = u => 1 - (1 - u) ** 4;

// ----- the cut -----
// At most six places, the ones worth most time, in the order of the trip.
function reelShots(st) {
  const see = flyShots(st).filter(x => x.kind === 'see'), worth = x => (C.PH[x.L.id] ? 100 : 0) + (C.SEE[x.L.id] || [1, 8])[1];
  const best = [...see].sort((a, b) => worth(b) - worth(a)).slice(0, 6), places = see.filter(x => best.includes(x));
  return [{kind: 'open', s: 2.4, p: (best.find(x => x !== places[0]) || best[0]).L, h: null}, {kind: 'road', s: 4}, ...places.map(x => ({...x, s: 3})), {kind: 'sum', s: 3}, {kind: 'mark', s: 2}];
}
// The road without its first and last 10 km: the film is public, a home is not.
function reelRoad(coords) {
  const far = c => [coords[0], coords.at(-1)].every(e => hav({lon: c[0], lat: c[1]}, {lon: e[0], lat: e[1]}) > 10), i = coords.findIndex(far), j = coords.findLastIndex(far);
  return j - i < 2 ? null : coords.slice(i, j + 1);
}

// ----- the picture -----
const reelFont = (px, w = 700, f = 'Fredoka') => `${w} ${px}px ${f}, system-ui, sans-serif`;
// Words in at most two lines, as big as they fit, from the bottom line up. Returns the top.
function reelText(g, txt, y, px, u = 1) {
  const W = RW - RX - 150; let lines;
  for (;; px -= 4) { g.font = reelFont(px); lines = ['']; for (const w of txt.split(' ')) { const l = lines.at(-1) ? lines.at(-1) + ' ' + w : w; lines.at(-1) && g.measureText(l).width > W ? lines.push(w) : lines[lines.length - 1] = l; } if (px <= 48 || lines.length < 3 && lines.every(l => g.measureText(l).width <= W)) break; }
  lines.forEach((l, i) => { const v = out4(part(u, i * .12, .6 + i * .12)), at = y - (lines.length - 1 - i) * px * 1.04; g.save(); g.globalAlpha = v; g.fillText(l, RX, at + (1 - v) * 60); g.restore(); });
  return y - lines.length * px * 1.04;
}
function reelMark(g, x, y, k, words = true) { // the pin of the app's icon and its name
  g.save(); g.translate(x, y); g.scale(k, k); g.shadowColor = '#0006'; g.shadowBlur = 14; g.fillStyle = '#ff5d3a'; g.beginPath(); g.arc(14, 14, 14, 0, 7); g.fill(); g.shadowBlur = 0;
  g.translate(-14, -14); g.fillStyle = '#fff'; g.fill(new Path2D('M28 19c-4 0-7 3-7 7 0 5 7 11 7 11s7-6 7-11c0-4-3-7-7-7z')); g.fillStyle = '#ff5d3a'; g.beginPath(); g.arc(28, 26, 2.6, 0, 7); g.fill(); g.translate(14, 14);
  if (words) { g.shadowColor = '#0009'; g.shadowBlur = 10; g.fillStyle = '#fff'; g.font = reelFont(19); g.textBaseline = 'middle'; g.fillText('Stillspot', 35, 15); } g.restore();
}
function reelPaint(x, t) {
  const {g, map, st} = reel, u = t / x.s, [veil, deep, rim] = reel.veil;
  g.globalAlpha = 1; g.fillStyle = rim; g.fillRect(0, 0, RW, RH); g.drawImage(map.getCanvas(), 0, 0, RW, RH);
  if (reel.earth) { g.globalCompositeOperation = 'color-dodge'; g.fillStyle = '#4c4c4c'; g.fillRect(0, 0, RW, RH); g.globalCompositeOperation = 'source-over'; } // a satellite picture is dark: 1.4 times the light
  if (deep) { g.globalCompositeOperation = 'multiply'; g.globalAlpha = deep; g.fillStyle = veil; g.fillRect(0, 0, RW, RH); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
  g.fillStyle = reel.shade; g.fillRect(0, 0, RW, RH); g.fillStyle = reel.edge; g.fillRect(0, 0, RW, RH);
  if (x.kind === 'road') {
    const met = []; for (const p of reel.stops) { const v = part(reel.drawn - p.at, 0, .06); if (v <= 0) continue; const q = map.project([p.L.lon, p.L.lat]), k = RW / 360, X = q.x * k, Y = q.y * k - 96, pic = reel.pics[p.L.id]; if (!pic || met.some(m => Math.hypot(m[0] - X, m[1] - Y) < 150)) continue; met.push([X, Y]);
      const r = 74 * (v < 1 ? out4(v) * (1 + .25 * Math.sin(v * Math.PI)) : 1), s = Math.max(2 * r / pic.width, 2 * r / pic.height);
      g.save(); g.shadowColor = '#0008'; g.shadowBlur = 24; g.fillStyle = '#fff'; g.beginPath(); g.arc(X, Y, r + 7, 0, 7); g.fill(); g.shadowBlur = 0; g.beginPath(); g.arc(X, Y, r, 0, 7); g.clip(); g.drawImage(pic, X - pic.width * s / 2, Y - pic.height * s / 2, pic.width * s, pic.height * s); g.restore(); }
  }
  if (x.L && reel.pics[x.L.id]) { // the photo lands on the view, clear of a name of two lines, with the photographer's own on its edge
    const pic = reel.pics[x.L.id], v = part(t, .95, 1.5), [by, lic] = C.PH[x.L.id];
    if (v > 0) { const w = 860, h = Math.min(560, reelText(g, shortName(x.L), RLOW, 124, 0) - 536, w * pic.height / pic.width), s = Math.max(w / pic.width, h / pic.height) * (1 + .03 * t), back = 1 + 2.2 * (v - 1) ** 3 + 1.2 * (v - 1) ** 2;
      g.save(); g.globalAlpha = Math.min(1, v * 3); g.translate(RX - 14 + w / 2, 400 + h / 2 + (1 - v) ** 2 * 90); g.rotate(-.028 * back); g.scale(back, back); g.shadowColor = '#0009'; g.shadowBlur = 50; g.shadowOffsetY = 18; g.fillStyle = '#fff'; g.beginPath(); g.roundRect(-w / 2 - 16, -h / 2 - 16, w + 32, h + 74, 22); g.fill(); g.shadowColor = 'transparent';
      g.fillStyle = '#51605f'; g.font = reelFont(23, 500, 'Inter'); g.textAlign = 'center'; g.fillText(`${by.slice(0, 40)}, ${lic}, Wikimedia Commons`, 0, h / 2 + 38, w - 20);
      g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, 10); g.clip(); g.drawImage(pic, -pic.width * s / 2, -pic.height * s / 2, pic.width * s, pic.height * s); g.restore(); }
  }
  g.fillStyle = '#fff'; g.textBaseline = 'alphabetic'; g.shadowColor = '#000a'; g.shadowBlur = 26;
  const small = (txt, y, v = 1) => { g.save(); g.globalAlpha = v; g.fillStyle = '#ffd166'; g.font = reelFont(46, 600); g.fillText(txt, RX, y); g.restore(); };
  if (x.kind === 'open') { small(reel.sums[1], reelText(g, reel.title, RLOW, 150) - 6); } // whole from the first picture: it is the cover
  if (x.kind === 'road') { reelText(g, `${fmt(Math.round(fly.km * reel.drawn))} km`, RLOW, 170); }
  if (x.L && x.kind === 'see') { const top = reelText(g, shortName(x.L), RLOW, 124, t - .1); small(word(`Day ${x.day + 1 + (st.past || 0)}`), top - 6, part(t, .1, .4)); }
  if (x.kind === 'sum') reel.sums.forEach((l, i) => reelText(g, l, RLOW - (reel.sums.length - 1 - i) * 128, 112, t - i * .28));
  g.shadowBlur = 0;
  if (x.kind === 'mark') { const v = out4(part(t, 0, .6)); g.fillStyle = `rgba(10,23,27,${.82 * v})`; g.fillRect(0, 0, RW, RH); g.save(); g.globalAlpha = v; g.translate(RW / 2, 0); g.textAlign = 'center'; reelMark(g, -98, 640 + 40 * (1 - v), 7, false); g.fillStyle = '#fff'; g.font = reelFont(150); g.fillText('Stillspot', 0, 1010); g.font = reelFont(50, 500); g.fillStyle = '#e4efee'; g.fillText(word('Plan your own trip, free'), 0, 1096, 900); g.fillStyle = '#ffd166'; g.font = reelFont(54, 600); g.fillText('stillspot.app', 0, 1190); g.restore(); }
  else reelMark(g, RX, RTOP - 60, 2.5);
  g.save(); g.globalAlpha = .8; g.fillStyle = '#fff'; g.shadowColor = '#000c'; g.shadowBlur = 8; g.font = reelFont(21, 500, 'Inter'); g.fillText(reel.earth ? '© OpenStreetMap · OpenMapTiles · Terrain Tiles · EOxCloudless by EOX (modified Copernicus Sentinel data 2016 & 2017)' : '© OpenStreetMap contributors · OpenMapTiles · Terrain Tiles', RX, RLOW + 52, RW - RX - 100); g.restore();
}

// ----- the camera -----
function reelCam(x, t) {
  const u = t / x.s, {map} = reel;
  if (!x.p) { const c = reel.whole, v = ease(Math.min(1, u)), last = x.kind !== 'road'; return {lon: c.center.lng, lat: c.center.lat, zoom: c.zoom + (last ? .12 : .16 * v), pitch: 38, turn: (last ? 10 : -8) + 14 * (last ? .4 * u : v), flat: true}; }
  // Down to the place from the road that leads there, fast at first and then gliding round it.
  const v = x.kind === 'open' ? 1 : out4(part(t, 0, 1.7)), [turn, pitch] = x.view, a = x.way || x.p;
  return {lon: mix(a.lon, x.p.lon, v), lat: mix(a.lat, x.p.lat, v), zoom: mix(10.4, NEAR + .5, v) + .07 * t, pitch: mix(48, pitch, v) - (x.dip ? mix(x.dip[Math.floor(t * 10)], x.dip[Math.floor(t * 10) + 1], t * 10 % 1) : 0), turn: turn - 60 * (1 - v) + (x.kind === 'open' ? 11 : 7) * t};
}
// No hill between the camera and the place, nor the camera inside one: the whole way is walked before it is filmed, and where the
// ground rises into the view the camera looks more from above, easing into it half a second before.
function reelClear(x) {
  x.dip = null; const need = [], up = (lon, lat) => reel.map.queryTerrainElevation([lon, lat]) || 0;
  for (let i = 0; i <= x.s * 10 + 2; i++) {
    const c = reelCam(x, i / 10), away = 78271.5 * Math.cos(c.lat * rad) / 2 ** c.zoom * 960, z = up(c.lon, c.lat); let p = c.pitch; // 960: how far a camera stands from a map 640 high, in its pixels
    const hidden = () => { for (let f = .1; f <= 1.05; f += .1) { const d = f * away * Math.sin(p * rad) / 111200, a = (c.turn + 180) * rad; if (up(c.lon + Math.sin(a) * d / Math.cos(c.lat * rad), c.lat + Math.cos(a) * d) + 60 + 200 * f > z + f * away * Math.cos(p * rad)) return true; } };
    while (p > 20 && hidden()) p -= 2; need.push(c.pitch - p);
  }
  const near = (list, i, fn) => fn(list.slice(Math.max(0, i - 5), i + 6)), most = need.map((_, i) => near(need, i, l => Math.max(...l))); x.dip = most.map((_, i) => near(most, i, l => l.reduce((a, v) => a + v, 0) / l.length));
}
function reelAim(c, dt) {
  const {map} = reel, land = map.queryTerrainElevation([c.lon, c.lat]) || 0; reel.land = dt ? mix(reel.land, land, 1 - Math.exp(-dt * 5)) : land;
  map.jumpTo({center: [c.lon, c.lat], elevation: c.flat ? 0 : reel.land, zoom: c.zoom, pitch: c.pitch, bearing: c.turn, padding: {top: c.flat ? 0 : 40, bottom: 0, left: 0, right: 0}}); map.redraw();
}
const nap = ms => new Promise(ok => setTimeout(ok, ms));
// Waits for the ground. Each picture is read back before the next is asked for: a slow graphics chip would else queue them up and freeze the phone.
async function reelTiles(ms) { const end = performance.now() + ms, {map} = reel, gl = map.painter.context.gl, dot = new Uint8Array(4); while (!reel?.stop && !map.areTilesLoaded() && performance.now() < end) { await nap(40); if (!reel || reel.stop) return; map.redraw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot); } }
const reelLight = (x, t) => { const own = x.h ? [].concat(sunUp(x, t))[0] : 30; flyLight(x.kind === 'open' ? 7 : x.kind === 'road' ? 24 : x.p ? Math.max(5, own) : 5, x.p ? 290 : 315); reel.veil = fly.veil; if (reel.earth) reel.veil = [reel.veil[0], reel.veil[1] * .6, reel.veil[2]]; };

// Everything the film needs: the map at full size, the light, the photos and the way to look at each place.
async function reelSet(st, title, box) {
  await Promise.all([C.photos, C.why, document.fonts.load(reelFont(40)), document.fonts.load(reelFont(40, 500, 'Inter'))]);
  const cv = document.createElement('canvas'), g = Object.assign(cv, {width: RW, height: RH}).getContext('2d', {alpha: false}), shots = reelShots(st), see = shots.filter(x => x.L).map(x => [x.L.lon, x.L.lat]), coords = reelRoad(st.drive.coords) || [see[0], ...see, see.at(-1).map(v => v + .02)], days = rideDays(st);
  const shade = g.createLinearGradient(0, 0, 0, RH); [[0, '#08141870'], [.18, '#08141800'], [.42, '#08141800'], [.66, '#08141890'], [1, '#081418a8']].forEach(s => shade.addColorStop(...s));
  const edge = g.createRadialGradient(RW / 2, RH / 2, RH * .3, RW / 2, RH / 2, RH * .62); edge.addColorStop(0, '#0000'); edge.addColorStop(1, '#0004');
  const all = flyShots(st), places = all.filter(x => x.L).length, km = days.reduce((a, d) => a + d.km, 0);
  const earth = navigator.onLine && await fetch(EARTH.replace('{z}/{y}/{x}', '5/8/16'), {signal: AbortSignal.timeout(6000)}).then(r => r.ok, () => false);
  const map = new maplibregl.Map({container: box, style: reelStyle(await pickStyle(), coords, shots, earth), interactive: false, attributionControl: false, maxPitch: 80, fadeDuration: 0, pixelRatio: RW / 360, maxCanvasSize: [RW, RH], centerClampedToGround: false, center: coords[0], zoom: 8});
  const mine = {st, title, earth, cv, g, map, shots, shade, edge, pics: {}, veil: ['#fff', 0, '#fff']}; reel = mine; fly = {st, map, shots, el: box, i: 0, days: st.drive.see.length, km};
  map.on('error', () => {}); await Promise.race([map.once('style.load'), nap(15000)]);
  await Promise.all(shots.filter(x => x.L && C.PH[x.L.id]).map(async x => { const im = new Image(); im.src = `data/photos/${x.L.id}.webp`; await im.decode().then(() => mine.pics[x.L.id] = im, () => {}); }));
  let sum = 0; const along = coords.map((c, i) => sum += i ? hav({lon: c[0], lat: c[1]}, {lon: coords[i - 1][0], lat: coords[i - 1][1]}) : 0);
  mine.stops = shots.filter(x => x.L).map(x => { let b = 0, bd = 1e9; coords.forEach((c, i) => { const d = hav({lon: c[0], lat: c[1]}, x.L); if (d < bd) { bd = d; b = i; } }); let a = b; while (a > 0 && along[b] - along[a] < 14) a--; x.way = {lon: coords[a][0], lat: coords[a][1]}; return {L: x.L, at: along[b] / sum}; });
  mine.whole = map.cameraForBounds(coords.reduce((bb, c) => bb.extend(c), new maplibregl.LngLatBounds()), {padding: {top: 150, bottom: 250, left: 46, right: 56}, bearing: 0, maxZoom: 11});
  mine.sums = [word(`${fly.days} ${fly.days === 1 ? 'day' : 'days'}`), word(`${places} ${places === 1 ? 'place' : 'places'}`), `${fmt(Math.round(km))} km`];
  return mine;
}
function reelStyle(s, coords, shots, earth) {
  s = flyStyle(s);
  if (earth && s.terrain) { // from space there is only the ground, the hills' shadows on it and the names
    s.sources.earth = {type: 'raster', tiles: [EARTH], tileSize: 256, maxzoom: 14}; const hills = s.layers.find(l => l.id === 'hills'); Object.assign(hills.paint, {'hillshade-exaggeration': .35, 'hillshade-highlight-color': '#fff8e640'});
    s.layers = [{id: 'earth', type: 'raster', source: 'earth', paint: {'raster-saturation': .3, 'raster-contrast': .05, 'raster-brightness-min': .05, 'raster-fade-duration': 0}}, hills, ...s.layers.filter(l => /label_(city|town|village)|peak/.test(l.id))];
  }
  s.sources.trip = {type: 'geojson', lineMetrics: true, data: {type: 'Feature', properties: {}, geometry: {type: 'LineString', coordinates: coords}}};
  s.sources.stops = {type: 'geojson', data: {type: 'FeatureCollection', features: shots.filter(x => x.L).map(x => ({type: 'Feature', properties: {}, geometry: {type: 'Point', coordinates: [x.L.lon, x.L.lat]}}))}};
  const line = {'line-cap': 'round', 'line-join': 'round'}, wide = (a, b) => ['interpolate', ['linear'], ['zoom'], 6, a, 12, b];
  s.layers.push({id: 'trip-edge', type: 'line', source: 'trip', layout: line, paint: {'line-width': wide(6, 12), 'line-gradient': reelLine('#0a171b', 1)}}, {id: 'trip', type: 'line', source: 'trip', layout: line, paint: {'line-width': wide(3.2, 7), 'line-gradient': reelLine('#ffd166', 1)}},
    {id: 'stops', type: 'circle', source: 'stops', paint: {'circle-color': '#ff5d3a', 'circle-radius': wide(4, 9), 'circle-stroke-color': '#fff', 'circle-stroke-width': 2.5}});
  return s;
}
const reelLine = (c, to) => ['step', ['line-progress'], c, Math.min(.9999, Math.max(.0001, to)), to >= 1 ? c : 'rgba(0,0,0,0)'];
// One picture of the film, exactly as it will be in the video.
async function reelFrame(x, t, first) {
  const {map} = reel; reelLight(x, t);
  // Seen from straight above first, so the hills on every side are known when the view is chosen.
  if (first) { map.setLayoutProperty('stops', 'visibility', x.kind === 'road' ? 'none' : 'visible'); if (x.p) { reelAim({...x.p, zoom: 9.6, pitch: 0, turn: 0}); await reelTiles(30000); x.view = openTo(x.p, 20); reelClear(x); if (x.kind !== 'open') reelAim(reelCam(x, 0)); } }
  const d = x.kind === 'road' ? ease(part(t, .2, 3.4)) : 1; if (d !== reel.drawn) { reel.drawn = d; map.setPaintProperty('trip-edge', 'line-gradient', reelLine('#0a171b', d)); map.setPaintProperty('trip', 'line-gradient', reelLine('#ffd166', d)); }
  reelAim(reelCam(x, t), first ? 0 : 1 / RFPS); await reelTiles(first ? 9000 : 1500); if (reel) { map.redraw(); reelPaint(x, t); }
}
// The whole film into a file. onStep gets 0 to 1.
async function reelMake(onStep) {
  const mine = reel, chunks = []; let avcC, bad = null, n = 0; const total = Math.round(mine.shots.reduce((a, x) => a + x.s, 0) * RFPS);
  const enc = new VideoEncoder({error: e => { bad = e; }, output: (c, m) => { const data = new Uint8Array(c.byteLength); c.copyTo(data); chunks.push({data, pts: Math.round(c.timestamp * RFPS / 1e6), key: c.type === 'key'}); if (m?.decoderConfig?.description) avcC = new Uint8Array(m.decoderConfig.description.slice ? m.decoderConfig.description.slice(0) : m.decoderConfig.description); }});
  enc.configure(REELCFG);
  for (const x of mine.shots) for (let k = 0, all = Math.round(x.s * RFPS); k < all; k++, n++) {
    await reelFrame(x, k / RFPS, !k); if (bad || mine.stop || reel !== mine) { enc.close(); if (bad) throw bad; return null; }
    const f = new VideoFrame(mine.cv, {timestamp: Math.round(n * 1e6 / RFPS), duration: Math.round(1e6 / RFPS)}); enc.encode(f, {keyFrame: n % (2 * RFPS) === 0}); f.close();
    while (enc.encodeQueueSize > 3) await nap(4); if (n % 5 === 0) { onStep(n / total); await nap(0); }
  }
  await enc.flush(); enc.close(); onStep(1); return mp4(chunks, avcC, RW, RH, RFPS);
}

// ----- the file -----
// The smallest MP4 that Instagram and every phone take: one H.264 picture track, its index first.
// chunks: [{data, pts: frame number, key}] in the order the encoder gave them; avcC: the encoder's own description.
function mp4(chunks, avcC, w, h, fps) {
  const u32 = (...a) => a.flatMap(n => [n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255]), u16 = (...a) => a.flatMap(n => [n >> 8 & 255, n & 255]), str = s => [...s].map(c => c.charCodeAt(0)), zero = n => Array(n).fill(0);
  const box = (type, ...parts) => { const body = parts.flat(); return [...u32(body.length + 8), ...str(type), ...body]; }, full = (type, flags, ...parts) => box(type, u32(flags), ...parts);
  const n = chunks.length, unit = [...u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000)], late = Math.max(0, ...chunks.map((c, i) => i - c.pts)); // frames may come out of order: shown `late` frames after they are read
  const table = at => box('stbl',
    full('stsd', 0, u32(1), box('avc1', zero(6), u16(1), zero(16), u16(w, h), u32(0x480000, 0x480000, 0), u16(1), zero(32), u16(24, 0xffff), box('avcC', [...avcC]))),
    full('stts', 0, u32(1, n, 1)), late ? full('ctts', 0, u32(n, ...chunks.flatMap((c, i) => [1, c.pts - i + late]))) : [],
    full('stss', 0, u32(chunks.filter(c => c.key).length, ...chunks.flatMap((c, i) => c.key ? [i + 1] : []))),
    full('stsc', 0, u32(1, 1, n, 1)), full('stsz', 0, u32(0, n, ...chunks.map(c => c.data.length))), full('stco', 0, u32(1, at)));
  const head = at => [...box('ftyp', str('isom'), u32(512), str('isomiso2avc1mp41')), ...box('moov',
    full('mvhd', 0, u32(0, 0, fps, n, 0x10000), u16(0x100, 0), zero(8), unit, zero(24), u32(2)),
    box('trak', full('tkhd', 3, u32(0, 0, 1, 0, n), zero(16), unit, u32(w * 65536, h * 65536)), box('edts', full('elst', 0, u32(1, n, late, 0x10000))),
      box('mdia', full('mdhd', 0, u32(0, 0, fps, n), u16(0x55c4, 0)), full('hdlr', 0, u32(0), str('vide'), zero(12), str('Stillspot'), [0]),
        box('minf', full('vmhd', 1, zero(8)), box('dinf', full('dref', 0, u32(1), full('url ', 1))), table(at)))))];
  const size = chunks.reduce((a, c) => a + c.data.length, 0), at = head(0).length + 8;
  return new Blob([new Uint8Array([...head(at), ...u32(size + 8), ...str('mdat')]), ...chunks.map(c => c.data)], {type: 'video/mp4'});
}

// ----- the screen -----
async function openReel(st) {
  if (!window.maplibregl) return toast('The map is not here yet<small>Try again in a moment.</small>');
  if (!await reelCan()) return toast('This phone cannot make videos<small>A newer browser can.</small>');
  drill(); openSheet(`<h2>Your trip as a video</h2><p class="muted">Ready for Instagram, TikTok or the family. It never shows where you sleep, or where you live.</p>
    <div class="reel"><div class="rbox" aria-hidden="true"></div><div class="rfilm"><p class="muted">Getting the mountains ready…</p></div></div>
    <div id="rdo"><label for="rtitle">Your title</label><input id="rtitle" maxlength="40" autocomplete="off"><button class="btn wide" id="rmake" disabled>Make the video</button></div>`);
  const el = sheet.querySelector('.reel'), film = el.querySelector('.rfilm'), name = $('rtitle'), n = st.drive.see.length; name.value = word(`${n} ${n === 1 ? 'day' : 'days'} on the road`);
  const mine = await reelSet(st, name.value, el.querySelector('.rbox')), here = () => reel === mine && el.isConnected;
  // Leaving the screen lets the map go, also half-way.
  const gone = setInterval(() => { if (here() && sheet.classList.contains('on')) return; clearInterval(gone); mine.stop = true; mine.map.remove(); if (reel === mine) reel = fly = null; URL.revokeObjectURL(mine.url); }, 400);
  const open = mine.shots[0]; await reelFrame(open, 1.4, true); if (!here()) return;
  mine.cv.setAttribute('role', 'img'); mine.cv.setAttribute('aria-label', 'The first picture of your video'); film.replaceChildren(mine.cv); $('rmake').disabled = false;
  name.oninput = () => { mine.title = name.value.trim(); reelPaint(open, 1.4); };
  $('rmake').onclick = async () => {
    const lock = await navigator.wakeLock?.request('screen').catch(() => {});
    $('rdo').innerHTML = '<progress max="100" value="0" aria-label="Making your video"></progress><p class="muted"><span>Making your video. Keep the app open.</span> <span id="rpct">0%</span></p>';
    let file = null; try { const blob = await reelMake(u => { const v = Math.round(u * 100); if ($('rpct')) { $('rpct').textContent = v + '%'; $('rdo').querySelector('progress').value = v; } }); file = blob && new File([blob], 'stillspot-trip.mp4', {type: 'video/mp4'}); } catch (e) { console.warn(e); }
    lock?.release(); if (!here()) return; if (!file) { $('rdo').innerHTML = '<p>The video could not be made on this phone.</p>'; return; }
    const v = Object.assign(document.createElement('video'), {src: mine.url = URL.createObjectURL(file), muted: true, loop: true, autoplay: !reduced(), playsInline: true, controls: true}); v.setAttribute('aria-label', 'Your video'); film.replaceChildren(v);
    const can = navigator.canShare?.({files: [file]});
    $('rdo').innerHTML = `<p><b>Your video is ready.</b> <span>Add your own music when you post it.</span></p><div class="row">${can ? '<button class="btn" id="rsend">Share the video</button>' : ''}<a class="btn ${can ? 'alt' : ''}" id="rsave" download="${file.name}" href="${mine.url}">Save the video</a></div>`;
    if (can) $('rsend').onclick = () => navigator.share({files: [file]}).catch(() => {});
    window.StillMetrics?.hit('reel');
  };
}
