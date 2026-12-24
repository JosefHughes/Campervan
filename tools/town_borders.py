# Gives a municipality's or national park's own rule in data/towns.json its real border, so it never spills over to a neighbour.
# Add the rule with radius 0 and the position of the main town (or the park's entrance), then run: python3 tools/town_borders.py
# (needs pyarrow and shapely). The border comes from Overture Maps: the municipality with its sea, simplified to 500 m, or for
# kind "park" and a name ending in "Nature Reserve" the park or reserve, simplified to 100 m, as [lon, lat] corners.
import json, math, pathlib
import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as pf
import shapely
from shapely import affinity

F = pathlib.Path(__file__).parent.parent / 'data/towns.json'
towns = json.loads(F.read_text())
fs, top = pf.S3FileSystem(anonymous=True, region='us-west-2'), 'overturemaps-us-west-2/release/'
rel = max(f.base_name for f in fs.get_file_info(pf.FileSelector(top)))
load = lambda kind: ds.dataset(f'{top}{rel}/{kind}/', filesystem=fs, format='parquet')
areas, parks, b = load('theme=divisions/type=division_area'), load('theme=base/type=land_use'), pc.field
for t in towns:
    if t[3]: continue
    name, lat, lon, _, kind = t[:5]
    here = shapely.Point(lon, lat)
    src, own, fine = (parks, b('class').isin(['national_park', 'nature_reserve']), .0009) if kind == 'park' or name.endswith('Nature Reserve') else (areas, b('subtype') == 'county', .0045)
    near = src.to_table(columns=['names', 'geometry'], filter=own & (b('bbox', 'xmin') < lon + .5) & (b('bbox', 'xmax') > lon - .5)
        & (b('bbox', 'ymin') < lat + .5) & (b('bbox', 'ymax') > lat - .5)).to_pylist()
    for x in near: x['geometry'] = shapely.from_wkb(x['geometry'])
    who = next(x['names']['primary'] for x in near if x['geometry'].contains(here))
    whole = shapely.union_all([x['geometry'] for x in near if x['names']['primary'] == who])
    k = math.cos(math.radians(lat)) # so 500 m is 500 m east and north alike
    flat = shapely.simplify(affinity.scale(whole, k, 1, origin=(0, 0)), fine)
    big = max(shapely.get_parts(flat), key=lambda g: g.area)
    ring = [[round(x / k, 3), round(y, 3)] for x, y in big.exterior.coords[:-1]]
    far = lambda p: 6371 * 2 * math.asin(math.sqrt(math.sin(math.radians(p[1] - lat) / 2) ** 2 + k * math.cos(math.radians(p[1])) * math.sin(math.radians(p[0] - lon) / 2) ** 2))
    t[3] = math.ceil(max(map(far, ring))); t[8:] = [ring]
    print(f'{name}: {who}, {len(ring)} corners, up to {t[3]} km from town, {big.area / flat.area:.1%} of its area in one piece')
F.write_text('[\n' + ',\n'.join(json.dumps(t, ensure_ascii=False, separators=(',', ':')) for t in towns) + '\n]\n')
