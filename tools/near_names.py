"""Give every unnamed campsite and motorhome parking a place to be named after: the nearest city, town or village
within 10 km (bigger places win at a distance), stored as tag "_near" so the app can say "Motorhome parking near
Albufeira" instead of "Unnamed motorhome parking". Localities from the Overture divisions theme (OSM-derived, ODbL).
Usage: python3 tools/near_names.py [release]. Needs pyarrow."""
import pyarrow.fs as pf, pyarrow.dataset as ds, pyarrow.compute as pc, json, glob, math, os, sys
from collections import defaultdict
REL = sys.argv[1] if len(sys.argv) > 1 else '2026-11-18.0'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BB, W = (-25, 34, 45, 72), {'city': 4, 'town': 2.5, 'village': 1}
d = ds.dataset(f'overturemaps-us-west-2/release/{REL}/theme=divisions/type=division/', filesystem=pf.S3FileSystem(anonymous=True, region='us-west-2'), format='parquet')
flt = (pc.field('subtype') == 'locality') & pc.field('class').isin(list(W)) & (pc.field('bbox', 'xmin') > BB[0]) & (pc.field('bbox', 'xmin') < BB[2]) & (pc.field('bbox', 'ymin') > BB[1]) & (pc.field('bbox', 'ymin') < BB[3])
grid = defaultdict(list)
for b in d.to_batches(columns={'n': pc.field('names', 'primary'), 'c': pc.field('class'), 'x': pc.field('bbox', 'xmin'), 'y': pc.field('bbox', 'ymin')}, filter=flt):
    for n, c, x, y in zip(*[b.column(k).to_pylist() for k in 'ncxy']):
        if n: grid[(int(y * 10), int(x * 10))].append((n, c, x, y))


def near(lon, lat):
    best, bs = None, 1e9
    for i in range(-1, 2):
        for j in range(-2, 3):
            for n, c, x, y in grid.get((int(lat * 10) + i, int(lon * 10) + j), []):
                dist = math.hypot((y - lat) * 111, (x - lon) * 111 * math.cos(math.radians(lat)))
                if dist <= 10 and dist / W[c] < bs: best, bs = n, dist / W[c]
    return best


hit = 0
for f in glob.glob(os.path.join(ROOT, 'data', 't', '*.json')):
    recs, ch = json.load(open(f)), 0
    for r in recs:
        if r[0] in ('camp', 'mh', 'rest') and not r[3] and isinstance(r[4], dict):
            n = near(r[1], r[2])
            if n and r[4].get('_near') != n: r[4]['_near'] = n; ch += 1
    if ch: json.dump(recs, open(f, 'w'), separators=(',', ':'), ensure_ascii=False); hit += ch
print('named', hit)
