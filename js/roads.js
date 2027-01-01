// How far it is by road, without signal: a straight line crosses fjords, a van does not. Which 500 m squares a road joins comes with the places
// (tools/roads.py, data/road/, about 2 KB a degree), so far for the Nordic countries and the roads around them. Shares the top-level names of js/app.js.
const ROADS = {s: 53, w: 3, n: 72, e: 35, up: 200, across: 100, reach: 110, upto: 300, unit: .05}; // reach: km around you that are read, upto: at most, for a list that looks further. unit: km
// Degrees with roads and no verified place: the E8 to Kilpisjärvi runs through one. tests/data.js says when one is missing.
const BARE = new Set('56_18 56_25 58_19 58_21 59_20 59_21 59_4 62_4 64_30 64_9 65_30 66_30 67_25 67_30 68_20 68_21 68_25 68_28 68_29 68_30 69_16 69_28 70_18 70_19 70_21 70_30 71_23 71_24 71_26 71_27'.split(' '));
const roadCells = new Map(); // 'la_lo' -> the load in flight, its bits once here
const hasRoads = (la, lo) => la >= ROADS.s && la < ROADS.n && lo >= ROADS.w && lo < ROADS.e;
// The degrees with places within km of c, nearest first. A degree of longitude is 40 km in Lofoten and 90 in Provence, so never a fixed number of them.
function areasIn(c, km) {
  const kx = 111.2 * Math.cos(c.lat * rad), off = (x, a) => Math.max(0, a - x, x - a - 1);
  return Object.keys(tileIndex).map(id => { const [a, o] = id.split('_').map(Number); return [id, Math.hypot(off(c.lat, a) * 111.2, off(c.lon, o) * kx)]; }).filter(x => x[1] <= km).sort((x, y) => x[1] - y[1]).map(x => x[0]);
}
// The degrees within km of c with a file of roads. null: some places lie outside the part of Europe we have (some: then only those inside).
function roadIds(c, km = ROADS.reach, some) {
  const d = km / 111.2, e = d / Math.cos(c.lat * rad), out = [];
  for (let a = Math.floor(c.lat - d); a <= c.lat + d; a++) for (let o = Math.floor(c.lon - e); o <= c.lon + e; o++) { const id = a + '_' + o; if (tileIndex[id] || BARE.has(id)) { if (hasRoads(a, o)) out.push(id); else if (!some) return null; } }
  return out;
}
const loadCell = id => roadCells.get(id) || roadCells.set(id, fetch(`data/road/${id}.json`).then(r => r.ok ? r.json() : Promise.reject()).then(t => { const b = Uint8Array.from(atob(t), c => c.charCodeAt(0)); roadCells.set(id, b); return b; }).catch(() => { roadCells.delete(id); })).get(id);
const loadRoads = (c, km) => Promise.all(roadIds(c, km, true).map(loadCell));
// Walks the roads from c. Answers for a place: about how many km by road, or Infinity when no road leads there, or only one more than twice as long as the line (reach km: 110, by 250 km of road). null when the roads here are not known.
// With line, the points of a road near c: how far a place lies off that road, driving, up to most km.
// Checked against the whole road network at 142 Nordic sights and 5,600 places: 19 in 20 are within a fifth of the real distance.
function roadsFrom(c, line, most = line ? 40 : 0, reach = ROADS.reach) {
  most ||= reach * 2.3; const ids = roadIds(c, reach); if (!ids?.length || !ids.every(id => roadCells.get(id)?.length)) return null;
  const {up, across, unit} = ROADS, at = ids.map(id => id.split('_').map(Number)), s = Math.min(...at.map(a => a[0])), w = Math.min(...at.map(a => a[1])), H = (Math.max(...at.map(a => a[0])) - s + 1) * up, W = (Math.max(...at.map(a => a[1])) - w + 1) * across;
  const east = new Uint8Array(H * W), north = new Uint8Array(H * W);
  at.forEach(([a, o], i) => { const b = roadCells.get(ids[i]), y0 = (a - s) * up, x0 = (o - w) * across; for (let y = 0, k = 0; y < up; y++) for (let x = 0; x < across; x++, k++) { const j = (y0 + y) * W + x0 + x, m = k + up * across; east[j] = b[k >> 3] >> 7 - (k & 7) & 1; north[j] = b[m >> 3] >> 7 - (m & 7) & 1; } });
  const kx = 111.2 * Math.cos(c.lat * rad) / across, dx = Math.round(kx / unit), dy = Math.round(111.2 / up / unit), on = k => east[k] || north[k] || k % W && east[k - 1] || k >= W && north[k - W];
  // The squares with a road nearest to a place, up to 3 km away.
  const near = (p, r1 = 6) => { const y = Math.floor((p.lat - s) * up), x = Math.floor((p.lon - w) * across); for (let r = 0; r <= r1; r++) { const out = []; for (let b = -r; b <= r; b++) for (const a of new Set([r - Math.abs(b), Math.abs(b) - r])) if (y + b >= 0 && y + b < H && x + a >= 0 && x + a < W && on((y + b) * W + x + a)) out.push((y + b) * W + x + a); if (out.length) return out; } return []; };
  const far = new Uint16Array(H * W).fill(65535), todo = [line ? [...new Set(line.flatMap(p => near(p, 1)))] : near(c)]; if (!todo[0].length) return null;
  todo[0].forEach(k => { far[k] = 0; });
  // Nearest first: todo[n] holds the squares n units away.
  for (let n = 0; n < Math.min(todo.length, most * 1.1 / unit); n++) for (const k of todo[n] || []) if (far[k] === n) {
    const go = (j, d) => { if (n + d < far[j]) { far[j] = n + d; (todo[n + d] ||= []).push(j); } };
    if (east[k] && (k + 1) % W) go(k + 1, dx); if (k % W && east[k - 1]) go(k - 1, dx); if (north[k] && k + W < H * W) go(k + W, dy); if (k >= W && north[k - W]) go(k - W, dy);
  }
  // Steps along the squares come out 8 percent longer than the road.
  const by = p => { const n = Math.min(...near(p).map(k => far[k])); return n < 65535 ? Math.max(line ? 0 : hav(c, p), n * unit / 1.08) : Infinity; };
  by.reach = reach; by.each = f => far.forEach((n, k) => { if (n < 65535) f(s + (Math.floor(k / W) + .5) / up, w + (k % W + .5) / across); }); // every square a road leads to
  return by;
}
// The same for a list of places up to km away: as far out as the roads are on this phone (loadRoads first), and .reach says how far that is.
function roadsTo(c, km) {
  for (const r of [Math.min(km, ROADS.upto), 200, ROADS.reach]) { const by = r <= Math.max(km, ROADS.reach) && roadsFrom(c, null, 0, Math.max(r, ROADS.reach)); if (by) return by; }
  return null;
}
// A long way round for how near it looks: across a fjord, a sound or a mountain.
const roundabout = (d, by) => by > 2 * d + 5;
const byRoad = (d, by) => by === 'water' ? 'across water: a bridge, a ferry or a long way round' : !roundabout(d, by) ? '' : by === Infinity ? 'only by ferry or a long way round' : `about ${Math.round(by / 5) * 5} km by road`;
