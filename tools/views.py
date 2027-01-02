"""Wake-up views: what a traveller sees from each sleep spot, worked out from terrain.
For every campsite and motorhome spot in base/t, cast 72 sight lines (every 5 degrees) out to 16 km over a 1-arc-second-ish
elevation model (Terrarium tiles, zoom 11, ~55 m; public on AWS, free), from eye height in a van (3 m), with the
earth's curve and normal refraction. Stores tag "_view" = {"s": score 0-100, "h": horizon, "w": sea, "e": metres,
"d": median km you can see, "o": degrees of clear view (8 km or more, over sea, down or up at hills),
"p": metres the land in view drops below you, "m": degrees where a mountain stands in view: land 300 m or more above
you, 3 degrees up or more; left out when none} on the spot; the app draws the skyline and puts today's
sunrise and sunset on it ("Sunset over the sea"). Terrain only: trees, buildings and walls are not in it, so the app
says so and travellers' own "wake-up view" ratings come first.
  h: 36 characters, one per 10 degrees from north, the horizon's angle above level: (char index - 8) / 2 degrees
  w: 36 bits as 6 characters (same alphabet), bit set = sea or fjord visible that way
Sea: Terrarium has 0 exactly over open sea and fjords, and depth below -20 m; land below sea level (Dutch polders)
is noisy and above -7 m, so it never counts.
Only spots without "_view" are worked out (terrain doesn't change), so re-runs after an OSM merge are cheap.
Then tools/clean_places.py writes the score as a 5th value in data/sleep.json for spots scoring 50+ ("Great view" in the app), so the map can show views zoomed out.
Usage: python3 tools/views.py [--all] [--box S,W,N,E] [--cache DIR] [--limit N]   |   python3 tools/views.py --selftest
Needs numpy and pillow."""
import glob, io, json, math, os, sys, time, urllib.request
from collections import OrderedDict
from concurrent.futures import ThreadPoolExecutor
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
Z, R, EYE, MAXD = 11, 6371000.0, 3.0, 16000.0
URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
AZ = np.radians(np.arange(0, 360, 5.0))
# sight-line distances: every 30 m out to 1 km, then 3% further each step to 16 km
D = np.concatenate([np.arange(45, 1000, 30.0), 1000 * 1.03 ** np.arange(0, 94)])
D = D[D <= MAXD]
DROP = D ** 2 / (2 * R) * (1 - 0.13)   # earth curve minus refraction
SLEEP = ('camp', 'mh', 'rest')


def mpx(lon, lat):
    n = 2 ** Z * 256
    la = np.radians(lat)
    return (np.asarray(lon) + 180) / 360 * n, (1 - np.log(np.tan(la) + 1 / np.cos(la)) / np.pi) / 2 * n


class Dem:
    def __init__(self, cache=None, keep=600):
        self.cache, self.keep, self.mem, self.got = cache, keep, OrderedDict(), 0

    def _fetch(self, xy):
        x, y = xy
        f = self.cache and os.path.join(self.cache, f'{x}_{y}.png')
        if f and os.path.exists(f): return xy, open(f, 'rb').read()
        for i in range(5):
            try:
                b = urllib.request.urlopen(URL.format(z=Z, x=x, y=y), timeout=30).read()
                if f: open(f, 'wb').write(b)
                return xy, b
            except Exception as e:
                if getattr(e, 'code', 0) == 404: return xy, None
                time.sleep(2 * i + 1)
        return xy, None

    def _decode(self, b):
        from PIL import Image
        if b is None: return None
        a = np.asarray(Image.open(io.BytesIO(b)).convert('RGB')).astype(np.float32)
        return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768

    def need(self, tiles):
        """Fetch the tiles that aren't in memory yet, many at once."""
        todo = [t for t in dict.fromkeys(tiles) if t not in self.mem]
        for t in tiles:
            if t in self.mem: self.mem.move_to_end(t)  # in use now, so not among the oldest thrown out below
        if not todo: return
        with ThreadPoolExecutor(24) as ex:
            for xy, b in ex.map(self._fetch, todo):
                self.mem[xy] = self._decode(b); self.got += 1
        while len(self.mem) > self.keep: self.mem.popitem(last=False)

    def mosaic(self, x0, y0, x1, y1):
        tiles = [(x, y) for y in range(y0, y1 + 1) for x in range(x0, x1 + 1)]
        self.need(tiles)
        m = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256), np.float32)
        for x, y in tiles:
            self.mem.move_to_end((x, y))
            t = self.mem[(x, y)]
            if t is not None: m[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = t
        return m


def look(dem, lon, lat):
    """Sight lines from one spot: horizon angle and farthest visible distance per 5 degrees, and where sea shows."""
    cy = math.cos(math.radians(lat))
    dlat = np.outer(np.cos(AZ), D) / 111320.0
    dlon = np.outer(np.sin(AZ), D) / (111320.0 * cy)
    X, Y = mpx(lon + dlon, lat + dlat)
    ox, oy = mpx(lon, lat)
    x0, y0, x1, y1 = int(X.min() // 256), int(Y.min() // 256), int(X.max() // 256), int(Y.max() // 256)
    m = dem.mosaic(x0, y0, x1, y1)
    gx, gy = X - x0 * 256 - .5, Y - y0 * 256 - .5

    def bil(px, py):
        i, j = np.clip(np.floor(px).astype(int), 0, m.shape[1] - 2), np.clip(np.floor(py).astype(int), 0, m.shape[0] - 2)
        fx, fy = np.clip(px - i, 0, 1), np.clip(py - j, 0, 1)
        return (m[j, i] * (1 - fx) * (1 - fy) + m[j, i + 1] * fx * (1 - fy) + m[j + 1, i] * (1 - fx) * fy + m[j + 1, i + 1] * fx * fy)
    z = bil(gx, gy)
    raw = m[np.clip(np.round(gy).astype(int), 0, m.shape[0] - 1), np.clip(np.round(gx).astype(int), 0, m.shape[1] - 1)]
    ground = float(bil(np.array([ox - x0 * 256 - .5]), np.array([oy - y0 * 256 - .5]))[0])
    sea_at = (raw == 0) | (raw < -20)
    if ground < 0 and ground > -20 and not (raw[:, :3] == 0).any(): ground = max(ground, 0)
    eye = max(ground, 0) + EYE
    ang = np.degrees(np.arctan2(np.where(sea_at, 0, z) - DROP - eye, D))
    hor = np.maximum.accumulate(ang, axis=1)
    seen = np.ones_like(ang, bool); seen[:, 1:] = ang[:, 1:] >= hor[:, :-1]
    far = np.where(seen, D, 0).max(axis=1)
    sea = (seen & sea_at).any(axis=1)
    return ground, hor[:, -1], far, sea, np.where(seen & sea_at, D, np.inf).min(axis=1), z, seen


def peaks(ground, z, seen):
    """Degrees of the round where a mountain can be seen. Height counts, not only the angle: a 15 m bank 300 m away stands 3 degrees up too."""
    return 5 * int((seen & (z - ground >= 300) & (z - DROP - ground - EYE >= D * math.tan(math.radians(3)))).any(axis=1).sum())


def view(dem, lon, lat):
    ground, h, far, sea, sea_d, z, seen = look(dem, lon, lat)
    # per direction: how far below you the lowest land or sea you can see lies (a perch over a valley or the sea)
    low = np.where(seen, np.maximum(z, 0), np.inf).min(axis=1)
    dz = ground + EYE - np.minimum(low, ground + EYE)
    drop = float(np.clip(np.percentile(dz, 75), 0, 400))
    mtn = (h >= 2) & (far >= 3000)          # hills or mountains rising across open ground
    # A clear view: 8 km or more (past the 6.6 km horizon of flat ground) over sea, or looking down 25 m or more,
    # or up at hills. Flat land at your own level scores nothing: terrain can't see the hedges, trees and houses
    # that block most flat views.
    clear = (far >= 8000) & (sea | (dz >= 25) | mtn)
    sea_deg = 5 * int(sea.sum())
    # Low down and the sea a walk away: dunes, pines and houses probably hide it, so it counts half.
    near_sea = float(sea_d.min()) <= 250 or drop >= 20
    depth = float(np.median(far)) / 1000
    s = (30 * clear.mean() + 25 * min(1, sea_deg / 90) * (1 if near_sea else .5) + 20 * min(1, drop / 100) + 15 * min(1, mtn.sum() / 24) + 10 * min(1, math.log1p(depth) / math.log1p(16)))
    h10 = np.maximum(h[0::2], h[1::2])
    hc = ''.join(B64[int(np.clip(round(a * 2) + 8, 0, 63))] for a in h10)
    s10 = sea[0::2] | sea[1::2]
    bits = sum(1 << i for i, v in enumerate(s10) if v)
    wc = ''.join(B64[(bits >> (6 * i)) & 63] for i in range(6))
    return {'s': int(round(s)), 'h': hc, 'w': wc, 'e': int(round(max(ground, 0))), 'd': round(depth, 1), 'o': 5 * int(clear.sum()), 'p': int(round(drop)),
            **({'m': m} if (m := peaks(ground, z, seen)) else {})}


def selftest():
    """A flat world: open all round, no sea, no drop, horizon at the eye-height dip."""
    class Flat(Dem):
        def need(self, tiles):
            for t in tiles: self.mem[t] = np.full((256, 256), 100, np.float32)
    v = view(Flat(), 10.0, 60.0)
    assert v['w'] == 'AAAAAA' and v['e'] == 100, v
    assert set(v['h']) == {B64[8]} and v['s'] <= 10 and v['o'] == 0, v

    class Cliff(Dem):   # sea west of a north-south coast, land at 80 m to the east
        def need(self, tiles):
            for x, y in tiles: self.mem[(x, y)] = np.where(x * 256 + np.arange(256)[None, :].repeat(256, 0) < self.edge, 0, 80).astype(np.float32)
    c = Cliff(); x, y = mpx(-9.0, 37.0); c.edge = int(x)
    v = view(c, -9.0 + 3 / (2 ** Z * 256) * 360, 37.0)   # 3 pixels inland
    w = sum(B64.index(ch) << (6 * i) for i, ch in enumerate(v['w']))
    west = [(w >> i) & 1 for i in range(36)]
    assert west[27] and not west[9], v   # sea seen to the west (270), not the east (90)
    assert v['s'] >= 55 and v['p'] > 70, v
    assert 'm' not in v, v

    class Wall(Dem):    # land that rises to the east, to `top` metres above you
        def need(self, tiles):
            for x, y in tiles: self.mem[(x, y)] = np.where(x * 256 + np.arange(256)[None, :].repeat(256, 0) < self.edge, 50, 50 + self.top).astype(np.float32)
    for top, far, m in ((40, 10, 0), (600, 60, 1)):   # a bank close by is no mountain though it stands higher up than 3 degrees, 600 m some 2.6 km away is
        c = Wall(); c.edge, c.top = int(x) + far, top; v = view(c, -9.0, 37.0)
        assert ('m' in v) == bool(m) and max(B64.index(ch) for ch in v['h']) >= 14, (top, v)
    print('views selftest ok', v)


def main(a):
    if '--selftest' in a: return selftest()
    box = None
    if '--box' in a: box = [float(x) for x in a[a.index('--box') + 1].split(',')]
    limit = int(a[a.index('--limit') + 1]) if '--limit' in a else 0
    cache = a[a.index('--cache') + 1] if '--cache' in a else None
    if cache: os.makedirs(cache, exist_ok=True)
    redo = '--all' in a
    files = sorted(glob.glob(os.path.join(ROOT, 'base/t/*.json')), key=lambda f: tuple(int(v) for v in os.path.basename(f)[:-5].split('_')))
    dem, done, t0, scores = Dem(cache), 0, time.time(), {}
    for f in files:
        la, lo = (int(v) for v in os.path.basename(f)[:-5].split('_'))
        if box and (la + 1 < box[0] or la > box[2] or lo + 1 < box[1] or lo > box[3]): continue
        recs = json.load(open(f)); changed = False
        todo = [r for r in recs if r[0] in SLEEP and len(r) > 4 and isinstance(r[4], dict) and (redo or '_view' not in r[4])]
        if box: todo = [r for r in todo if box[0] <= r[2] <= box[2] and box[1] <= r[1] <= box[3]]
        todo.sort(key=lambda r: (round(r[2], 1), r[1]))
        for r in todo:
            if limit and done >= limit: break
            try: r[4]['_view'] = view(dem, r[1], r[2]); changed = True; done += 1
            except Exception as e: print('skip', r[3], r[1], r[2], e, file=sys.stderr)
        for r in recs:
            if r[0] in SLEEP and len(r) > 4 and isinstance(r[4], dict) and '_view' in r[4]: scores[(r[0], round(r[1], 3), round(r[2], 3))] = r[4]['_view']['s']
        if changed:
            with open(f, 'w') as o: json.dump(recs, o, ensure_ascii=False, separators=(',', ':'))
            print(f'{os.path.basename(f)}: {len(todo)} spots, total {done}, {dem.got} tiles, {time.time() - t0:.0f} s', flush=True)
        if limit and done >= limit: break
    # sleep.json (+ view score when 50 or more), index.json and ov.json come from the tiles in one place, so CI's --check agrees
    __import__('subprocess').run([sys.executable, os.path.join(ROOT, 'tools/clean_places.py')], check=True)
    vals = sorted(scores.values())
    if vals: print(f'{done} new, {len(vals)} spots with a view score; median {vals[len(vals) // 2]}, 60+: {sum(v >= 60 for v in vals)}, 75+: {sum(v >= 75 for v in vals)}')


if __name__ == '__main__':
    main(sys.argv[1:])
