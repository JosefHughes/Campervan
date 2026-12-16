"""Stamp each OpenStreetMap-derived spot with the date it was last edited in OSM (tag "_ed", YYYY-MM-DD),
so the app can say honestly how old the map data is before any traveller has checked it.
Reads the same Overture release that built the tiles (sources[0].update_time) and matches on the rounded
midpoint, at the 4 decimals the tiles keep. Usage: python3 tools/osm_dates.py [release]. Needs pyarrow."""
import pyarrow as pa, pyarrow.fs as pf, pyarrow.dataset as ds, pyarrow.compute as pc, json, glob, os, sys, time
REL = sys.argv[1] if len(sys.argv) > 1 else '2026-11-18.0'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BB = (-25, 34, 45, 72)
CLS = ['camp_site', 'drinking_water', 'toilets', 'viewpoint', 'charging_station', 'parking']
fs = pf.S3FileSystem(anonymous=True, region='us-west-2')
d = ds.dataset(f'overturemaps-us-west-2/release/{REL}/theme=base/type=infrastructure/', filesystem=fs, format='parquet')
flt = (pc.field('bbox', 'xmin') > BB[0]) & (pc.field('bbox', 'xmin') < BB[2]) & (pc.field('bbox', 'ymin') > BB[1]) & (pc.field('bbox', 'ymin') < BB[3]) & pc.field('class').isin(CLS)
cols = {'x': pc.field('bbox', 'xmin'), 'y': pc.field('bbox', 'ymin'), 'x2': pc.field('bbox', 'xmax'), 'y2': pc.field('bbox', 'ymax'), 'src': pc.field('sources')}
dates, t0 = {}, time.time()
for b in d.to_batches(columns=cols, filter=flt, batch_size=200_000):
    for x, y, x2, y2, src in zip(*[b.column(c).to_pylist() for c in ('x', 'y', 'x2', 'y2', 'src')]):
        ut = next((s.get('update_time') for s in (src or []) if s.get('dataset') == 'OpenStreetMap' and s.get('update_time')), None)
        if ut:
            dates[(round((x + x2) / 2, 4), round((y + y2) / 2, 4))] = str(ut)[:10]
print('dates', len(dates), round(time.time() - t0), 's')
n = 0
for f in glob.glob(os.path.join(ROOT, 'data', 't', '*.json')):
    recs, hit = json.load(open(f)), 0
    for r in recs:
        if len(r) > 5 and r[5] == 'osm' and isinstance(r[4], dict):
            ed = dates.get((round(r[1], 4), round(r[2], 4)))
            if ed and r[4].get('_ed') != ed:
                r[4]['_ed'] = ed; hit += 1
    if hit:
        json.dump(recs, open(f, 'w'), separators=(',', ':'), ensure_ascii=False); n += hit
print('stamped', n)
