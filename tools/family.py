"""Mark sleep spots that suit families: tag "_kid" on camp/mh records, a string of
  p = playground within 300 m (or playground=yes on the site), s = swimming within 1 km
  (swimming pool, water park, public bath or beach, or swimming_pool=yes on the site).
Reads the Overture release that built the tiles (land_use playgrounds, places, infrastructure source tags).
Usage: python3 tools/family.py [release]. Needs pyarrow."""
import pyarrow.fs as pf, pyarrow.dataset as ds, pyarrow.compute as pc, json, glob, math, os, sys, time, collections
REL = sys.argv[1] if len(sys.argv) > 1 else '2026-11-18.0'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BB = (-25, 34, 45, 72)
fs = pf.S3FileSystem(anonymous=True, region='us-west-2')
inbb = (pc.field('bbox', 'xmin') > BB[0]) & (pc.field('bbox', 'xmin') < BB[2]) & (pc.field('bbox', 'ymin') > BB[1]) & (pc.field('bbox', 'ymin') < BB[3])
mid = {'x': pc.field('bbox', 'xmin'), 'y': pc.field('bbox', 'ymin'), 'x2': pc.field('bbox', 'xmax'), 'y2': pc.field('bbox', 'ymax')}
G = 0.01
grid = collections.defaultdict(list)
def add(kind, x, y):
    grid[(kind, int(x // G), int(y // G))].append((x, y))
def near(kind, lo, la, km):
    r = int(math.ceil(km / 111 / G / max(.3, math.cos(math.radians(la))))) + 1; cx, cy = int(lo // G), int(la // G)
    for i in range(cx - r, cx + r + 1):
        for j in range(cy - r, cy + r + 1):
            for x, y in grid.get((kind, i, j), ()):
                if ((x - lo) * 111 * math.cos(math.radians(la))) ** 2 + ((y - la) * 111) ** 2 <= km * km:
                    return True
    return False
t0 = time.time()
d = ds.dataset(f'overturemaps-us-west-2/release/{REL}/theme=base/type=land_use/', filesystem=fs, format='parquet')
for b in d.to_batches(columns=mid, filter=inbb & (pc.field('class') == 'playground'), batch_size=200_000):
    for x, y, x2, y2 in zip(*[b.column(c).to_pylist() for c in ('x', 'y', 'x2', 'y2')]):
        add('p', (x + x2) / 2, (y + y2) / 2)
d = ds.dataset(f'overturemaps-us-west-2/release/{REL}/theme=places/type=place/', filesystem=fs, format='parquet')
SWIM = ['swimming_pool', 'water_park', 'public_bath', 'beach']
for b in d.to_batches(columns={'x': pc.field('bbox', 'xmin'), 'y': pc.field('bbox', 'ymin'), 'conf': pc.field('confidence')}, filter=inbb & pc.field('taxonomy', 'primary').isin(SWIM), batch_size=200_000):
    for x, y, c in zip(*[b.column(k).to_pylist() for k in ('x', 'y', 'conf')]):
        if c is None or c >= .5:
            add('s', x, y)
site = {}
d = ds.dataset(f'overturemaps-us-west-2/release/{REL}/theme=base/type=infrastructure/', filesystem=fs, format='parquet')
for b in d.to_batches(columns={**mid, 'src': pc.field('source_tags')}, filter=inbb & pc.field('class').isin(['camp_site', 'parking']), batch_size=200_000):
    for x, y, x2, y2, st in zip(*[b.column(c).to_pylist() for c in ('x', 'y', 'x2', 'y2', 'src')]):
        tg = dict(st or [])
        f = ('p' if tg.get('playground') == 'yes' else '') + ('s' if tg.get('swimming_pool') == 'yes' else '')
        if f:
            site[(round((x + x2) / 2, 4), round((y + y2) / 2, 4))] = f
print('playgrounds', sum(len(v) for k, v in grid.items() if k[0] == 'p'), 'swim', sum(len(v) for k, v in grid.items() if k[0] == 's'), 'sites', len(site), round(time.time() - t0), 's')
n = collections.Counter()
for f in glob.glob(os.path.join(ROOT, 'data', 't', '*.json')):
    recs, ch = json.load(open(f)), False
    for r in recs:
        if r[0] not in ('camp', 'mh') or not isinstance(r[4], dict):
            continue
        own = site.get((round(r[1], 4), round(r[2], 4)), '')
        k = ('p' if 'p' in own or near('p', r[1], r[2], .3) else '') + ('s' if 's' in own or near('s', r[1], r[2], 1) else '')
        if (r[4].get('_kid') or '') != k:
            if k: r[4]['_kid'] = k
            else: r[4].pop('_kid', None)
            ch = True
        n[k] += 1
    if ch:
        json.dump(recs, open(f, 'w'), separators=(',', ':'), ensure_ascii=False)
print('family', dict(n))
