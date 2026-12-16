# Scan the weekly OpenStreetMap planet (AWS open data, s3://osm-pds, ORC) for nodes Overture lacks:
# dump stations, motorhome water points and LPG. Runs in .github/workflows/osm.yml; writes a JSON list
# of [lon, lat, tags] for Europe. Usage: python3 tools/osm_scan.py [workers] [out.json]
import pyarrow.fs as pf, pyarrow.orc as orc, pyarrow as pa, pyarrow.compute as pc, numpy as np, json, sys, os, time
from multiprocessing import Pool
PATH = 'osm-pds/planet/planet-latest.orc'
OUT = sys.argv[2] if len(sys.argv) > 2 else '/tmp/osm_found.json'
BB = (-25, 34, 45, 72)
WANT = {('amenity', 'sanitary_dump_station'), ('amenity', 'water_point'), ('fuel:lpg', 'yes'), ('sanitary_dump_station', 'yes')}
KEEP = {'amenity','name','fee','charge','opening_hours','access','fuel:lpg','sanitary_dump_station','drinking_water','water_point','toilets:disposal','operator','motorhome','check_date','survey:date','power_supply','fuel:cng'}
_f = None
def work(i):
    global _f
    for attempt in range(4):
        try:
            if _f is None: _f = orc.ORCFile(pf.S3FileSystem(anonymous=True, region='us-east-1').open_input_file(PATH))
            f = _f
            if f.read_stripe(i, columns=['type']).column('type')[0].as_py() != 'node': return i, 'nonode'  # ways and relations come after all nodes
            s = f.read_stripe(i, columns=['type', 'tags'])
            break
        except Exception as e:
            _f = None; time.sleep(5)
    else:
        return i, None
    typ = s.column('type')
    if pc.all(pc.not_equal(typ, 'node')).as_py():
        return i, 'nonode'
    tags = s.column('tags')
    tags = tags.combine_chunks() if hasattr(tags, 'combine_chunks') else tags
    keys, items, off = tags.keys, tags.items, np.asarray(tags.offsets)
    m = None
    for k, v in WANT:
        x = pc.and_(pc.equal(keys, k), pc.equal(items, v))
        m = x if m is None else pc.or_(m, x)
    idx = np.nonzero(np.asarray(m.fill_null(False)))[0]
    if not len(idx):
        return i, []
    rows = np.unique(np.searchsorted(off, idx, side='right') - 1)
    s2 = f.read_stripe(i, columns=['type', 'tags', 'lat', 'lon']).take(pa.array(rows))
    out = []
    for r in s2.to_pylist():
        if r['type'] != 'node' or r['lat'] is None: continue
        lat, lon = float(r['lat']), float(r['lon'])
        if not (BB[0] < lon < BB[2] and BB[1] < lat < BB[3]): continue
        out.append([round(lon, 5), round(lat, 5), {k: v for k, v in r['tags'] if k in KEEP and v}])
    return i, out
if __name__ == '__main__':
    fs = pf.S3FileSystem(anonymous=True, region='us-east-1')
    n = orc.ORCFile(fs.open_input_file(PATH)).nstripes
    res, done, t0 = [], 0, time.time()
    with Pool(int(sys.argv[1]) if len(sys.argv) > 1 else 16) as p:
        for i, r in p.imap_unordered(work, range(n), chunksize=8):
            done += 1
            if isinstance(r, list): res += r
            if done % 100 == 0:
                print(done, n, len(res), round(time.time() - t0), flush=True)
                json.dump(res, open(OUT, 'w'))
    json.dump(res, open(OUT, 'w')); print('done', len(res), round(time.time() - t0))
