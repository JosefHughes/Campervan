"""Which places to sleep from another source than OpenStreetMap (a business directory, a register, a town's list) somebody has also drawn on
OpenStreetMap: a campsite or motorhome place there within 150 m, whose name or website agrees or that has no name. They get _osm, the date of its
last edit: one of the two sources tools/publish.py asks for. The map's first build took such places from the directory, because OpenStreetMap draws most
large campsites as areas and Overture Maps gives those in another table.
pip install pyarrow shapely, then: python3 tools/mapped.py   (2 minutes; safe to run again), then clean_places.py."""
import glob, json, math, os
import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as pf, shapely, shapely.ops
from camp_areas import same

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BOX, NEAR = (-25, 34, 45, 72), 150


def drawn():
    """(shape, name, website, date) of every campsite and motorhome place OpenStreetMap has in Europe."""
    fs, top, b = pf.S3FileSystem(anonymous=True, region='us-west-2'), 'overturemaps-us-west-2/release/', pc.field
    rel = max(f.base_name for f in fs.get_file_info(pf.FileSelector(top)))
    inside = b('class').isin(['camp_site', 'caravan_site']) & (b('bbox', 'xmin') > BOX[0]) & (b('bbox', 'xmax') < BOX[2]) & (b('bbox', 'ymin') > BOX[1]) & (b('bbox', 'ymax') < BOX[3])
    for kind in ('land_use', 'infrastructure'):
        for r in ds.dataset(f'{top}{rel}/theme=base/type={kind}/', filesystem=fs, format='parquet').to_table(columns=['names', 'geometry', 'source_tags', 'sources'], filter=inside).to_pylist():
            t, s = dict(r['source_tags'] or []), r['sources'][0]
            if s['dataset'] == 'OpenStreetMap' and t.get('access') not in ('private', 'no'):
                yield shapely.from_wkb(r['geometry']), (r['names'] or {}).get('primary') or '', t.get('website') or t.get('contact:website') or '', (s['update_time'] or '')[:10]


def main():
    known = list(drawn()); tree, n = shapely.STRtree([k[0] for k in known]), 0
    for f in glob.glob(os.path.join(ROOT, 'base/t/*.json')):
        before = open(f).read(); rows = json.loads(before)
        for r in rows:
            if r[0] not in ('camp', 'mh') or len(r) < 6 or r[5] in ('osm', 'osmx'): continue
            p, k, best = shapely.Point(r[1], r[2]), math.cos(math.radians(r[2])), ''
            for i in tree.query(p.buffer(NEAR / 111320 / k)):
                shape, name, web, day = known[i]; q = shapely.ops.nearest_points(shape, p)[0]
                if math.hypot((q.x - p.x) * k, q.y - p.y) * 111320 <= NEAR and (not name or not r[3] or same(name, web, r)): best = max(best, day)
            r[4].pop('_osm', None)
            if best: r[4]['_osm'] = best; n += 1
        new = json.dumps(rows, ensure_ascii=False, separators=(',', ':'))
        if new != before: open(f, 'w').write(new)
    print(n, 'places from other sources are on OpenStreetMap too, of', len(known), 'drawn there')


if __name__ == '__main__': main()
