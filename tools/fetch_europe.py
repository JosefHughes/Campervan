"""Fetch camp-relevant places for Europe from the public Overture Maps release on S3.
Writes /tmp/ov/eu_infra.parquet and /tmp/ov/eu_places.parquet. Needs: pip install pyarrow"""
import pyarrow as pa, pyarrow.fs as pf, pyarrow.dataset as ds, pyarrow.compute as pc, pyarrow.parquet as pq, time, sys
REL = sys.argv[1] if len(sys.argv) > 1 else '2026-11-18.0'
fs = pf.S3FileSystem(anonymous=True, region='us-west-2')
BB = (-25, 34, 45, 72)
def bbox():
    return (pc.field('bbox','xmin') > BB[0]) & (pc.field('bbox','xmin') < BB[2]) & (pc.field('bbox','ymin') > BB[1]) & (pc.field('bbox','ymin') < BB[3])
t0 = time.time()
d = ds.dataset(f'overturemaps-us-west-2/release/{REL}/theme=base/type=infrastructure/', filesystem=fs, format='parquet')
CLS = ['camp_site','drinking_water','toilets','viewpoint','charging_station','parking']
cols = {'cls': pc.field('class'), 'name': pc.field('names','primary'), 'x': pc.field('bbox','xmin'), 'y': pc.field('bbox','ymin'), 'x2': pc.field('bbox','xmax'), 'y2': pc.field('bbox','ymax'), 'src': pc.field('source_tags')}
out = []
for b in d.to_batches(columns=cols, filter=bbox() & pc.field('class').isin(CLS), batch_size=200_000):
    t = pa.Table.from_batches([b])
    # keep parking only when tagged for motorhomes or as a caravan site / dump
    isp = pc.equal(t['cls'], 'parking')
    srcs = t['src'].to_pylist()
    keep = [ (not p) or any(k in ('motorhome','tourism','sanitary_dump_station') and v in ('yes','designated','caravan_site','camp_site') for k, v in (s or [])) for p, s in zip(isp.to_pylist(), srcs)]
    t = t.filter(pa.array(keep, type=pa.bool_()))
    if t.num_rows: out.append(t)
infra = pa.concat_tables(out); pq.write_table(infra, '/tmp/ov/eu_infra.parquet')
print('infra', infra.num_rows, round(time.time() - t0))
d = ds.dataset(f'overturemaps-us-west-2/release/{REL}/theme=places/type=place/', filesystem=fs, format='parquet')
CATS = ['campground','rv_park','beach','lake','nature_reserve','national_park','sauna','hot_springs','laundromat','rest_stop','waterfall','gas_station']
cols = {'name': pc.field('names','primary'), 'cat': pc.field('taxonomy','primary'), 'x': pc.field('bbox','xmin'), 'y': pc.field('bbox','ymin'), 'conf': pc.field('confidence'), 'status': pc.field('operating_status'), 'web': pc.field('websites')}
places = d.to_table(columns=cols, filter=bbox() & pc.field('taxonomy','primary').isin(CATS))
pq.write_table(places, '/tmp/ov/eu_places.parquet')
print('places', places.num_rows, round(time.time() - t0))
