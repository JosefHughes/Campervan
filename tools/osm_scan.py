# Scan the weekly OpenStreetMap planet (AWS open data, s3://osm-pds, ORC) for what Overture lacks:
# dump stations, motorhome water points, LPG, and sleep spots: caravan sites (aires, ställplatser) and
# car parks tagged for motorhomes or overnight stays, and road rest areas (rastplatser, often with toilets and free),
# mapped as points or as areas (ways).
# Runs in .github/workflows/osm.yml; writes a JSON list of [lon, lat, tags] for Europe.
# Each find carries _ed, the date its OSM entry was last edited, so the app can say how old the map info is.
# Pass 1 reads tags of every node and way stripe; pass 2 looks up two corner nodes per matching way.
# Usage: python3 tools/osm_scan.py [workers] [out.json] [max_stripes_for_testing]
import pyarrow.fs as pf, pyarrow.orc as orc, pyarrow as pa, pyarrow.compute as pc, numpy as np, json, sys, time, bisect
from multiprocessing import Pool
PATH = 'osm-pds/planet/planet-latest.orc'
OUT = sys.argv[2] if len(sys.argv) > 2 else '/tmp/osm_found.json'
BB = (-25, 34, 45, 72)
SLEEP = {('tourism', 'caravan_site'), ('motorhome', 'yes'), ('motorhome', 'designated'), ('overnight', 'yes'), ('highway', 'rest_area')}
WANT = {('amenity', 'sanitary_dump_station'), ('amenity', 'water_point'), ('fuel:lpg', 'yes'), ('sanitary_dump_station', 'yes')} | SLEEP
KEEP = {'amenity','tourism','highway','name','fee','charge','opening_hours','access','fuel:lpg','sanitary_dump_station','drinking_water','water_point','toilets:disposal','operator','motorhome','caravans','overnight','maxstay','check_date','survey:date','power_supply','fuel:cng','toilets','shower','website','phone','dog','capacity','maxlength','maxheight','wheelchair','seasonal','fee:conditional','description','internet_access'}
def sleepy(t): return t.get('tourism') == 'caravan_site' or t.get('highway') == 'rest_area' or (t.get('amenity') == 'parking' and (t.get('motorhome') in ('yes', 'designated') or t.get('overnight') == 'yes'))
def wanted(t): return sleepy(t) or any(t.get(k) == v for k, v in WANT - SLEEP)
inbb = lambda lon, lat: BB[0] < lon < BB[2] and BB[1] < lat < BB[3]
_f = None
def stripe(i, cols):
    global _f
    for attempt in range(4):
        try:
            if _f is None: _f = orc.ORCFile(pf.S3FileSystem(anonymous=True, region='us-east-1').open_input_file(PATH))
            return _f.read_stripe(i, columns=cols)
        except Exception:
            _f = None; time.sleep(5)
    return None
def work(i):
    """-> (i, id range of a node stripe or None, matching nodes [lon, lat, tags], matching ways [refs, tags])"""
    s = stripe(i, ['type', 'id', 'tags'])
    if s is None: return i, None, None, None
    typ = s.column('type')
    first, last = typ[0].as_py(), typ[-1].as_py()
    if first == 'relation': return i, None, [], []
    ids = s.column('id')
    rng = (ids[0].as_py(), ids[-1].as_py()) if first == 'node' and last == 'node' else None
    tags = s.column('tags')
    tags = tags.combine_chunks() if hasattr(tags, 'combine_chunks') else tags
    keys, items, off = tags.keys, tags.items, np.asarray(tags.offsets)
    m = None
    for k, v in WANT:
        x = pc.and_(pc.equal(keys, k), pc.equal(items, v))
        m = x if m is None else pc.or_(m, x)
    idx = np.nonzero(np.asarray(m.fill_null(False)))[0]
    if not len(idx): return i, rng, [], []
    rows = np.unique(np.searchsorted(off, idx, side='right') - 1)
    s2 = stripe(i, ['type', 'tags', 'lat', 'lon', 'nds', 'timestamp'])
    if s2 is None: return i, None, None, None
    nodes, ways = [], []
    for r in s2.take(pa.array(rows)).to_pylist():
        t = dict(r['tags'])
        if not wanted(t): continue
        t = {k: v for k, v in t.items() if k in KEEP and v}
        if r['timestamp'] is not None: t['_ed'] = str(r['timestamp'])[:10]
        if r['type'] == 'node' and r['lat'] is not None:
            lat, lon = float(r['lat']), float(r['lon'])
            if inbb(lon, lat): nodes.append([round(lon, 5), round(lat, 5), t])
        elif r['type'] == 'way' and r['nds'] and sleepy(t):
            nd = [x['ref'] for x in r['nds']]
            ways.append([sorted({nd[0], nd[len(nd) // 2]}), t])   # first and opposite node: midpoint sits inside the area
    return i, rng, nodes, ways
def coords(job):
    i, refs = job
    s = stripe(i, ['id', 'lat', 'lon'])
    if s is None: return {}
    ids = np.asarray(s.column('id')); pos = np.searchsorted(ids, refs); out = {}
    for ref, p in zip(refs, pos):
        if p < len(ids) and ids[p] == ref: out[ref] = (float(s.column('lat')[p].as_py()), float(s.column('lon')[p].as_py()))
    return out
if __name__ == '__main__':
    n = orc.ORCFile(pf.S3FileSystem(anonymous=True, region='us-east-1').open_input_file(PATH)).nstripes
    todo = range(n) if len(sys.argv) < 4 else [*range(0, n, n // int(sys.argv[3]))]
    res, ways, ranges, done, t0 = [], [], [], 0, time.time()
    with Pool(int(sys.argv[1]) if len(sys.argv) > 1 else 16) as p:
        for i, rng, nodes, w in p.imap_unordered(work, todo, chunksize=8):
            done += 1
            if rng: ranges.append((*rng, i))
            if nodes: res += nodes
            if w: ways += w
            if done % 100 == 0:
                print(done, len(todo), len(res), len(ways), round(time.time() - t0), flush=True)
                json.dump(res, open(OUT, 'w'))
        ranges.sort(); starts = [r[0] for r in ranges]; jobs = {}
        for refs, _ in ways:
            for ref in refs:
                k = bisect.bisect_right(starts, ref) - 1
                if k >= 0 and ref <= ranges[k][1]: jobs.setdefault(ranges[k][2], []).append(ref)
        pts = {}
        for d in p.imap_unordered(coords, [(i, sorted(set(r))) for i, r in jobs.items()], chunksize=4): pts.update(d)
    nw = 0
    for refs, t in ways:
        c = [pts[r] for r in refs if r in pts]
        if not c: continue
        lat, lon = sum(x[0] for x in c) / len(c), sum(x[1] for x in c) / len(c)
        if inbb(lon, lat): res.append([round(lon, 5), round(lat, 5), t]); nw += 1
    json.dump(res, open(OUT, 'w')); print('done', len(res), 'from ways', nw, 'of', len(ways), round(time.time() - t0))
