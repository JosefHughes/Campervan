"""Give every unnamed campsite, motorhome parking and rest area words a driver can find it by, stored as tags:
_near  the nearest city, town or village within 10 km (bigger places win at a distance): "Rest stop near Leksand".
In the countries of FINE, where the work goes deeper, also:
_near  falls back to a hamlet within 10 km, then to a named lake, river or mountain within 1.5 km
_at    what tells it from the next one: a rest area's signed road ("E45", "70") or a lake, street or hamlet at the place
_way   n, e, s or w: the direction of traffic that can reach a rest area on a divided road
All from Overture Maps (OSM-derived, ODbL). Usage: python3 tools/near_names.py [release]. Needs pyarrow and shapely."""
import collections, glob, json, math, os, re, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np, pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as pf, shapely

FINE = ['SE']
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FS, TOP, b = pf.S3FileSystem(anonymous=True, region='us-west-2'), 'overturemaps-us-west-2/release/', pc.field
WEIGHT = {'city': 4, 'town': 2.5, 'village': 1}
# What a sign or a map calls a road: E roads, national roads and county roads below 500. Higher county numbers are not signed.
SIGNED = {'e-road': r'E ?\d+$', 'SE:RV': r'\d+$', 'SE:LV': r'[1-4]\d\d$'}
NORTH = {'E4', 'E6', 'E45'}   # signed and spoken of as north or south, also where the road bends east
STREETS = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'pedestrian']
SETS = {   # name: (theme, wanted, search radius in km)
    'road': ('theme=transportation/type=segment', b('class').isin(STREETS), 5),
    'water': ('theme=base/type=water', b('names', 'primary').is_valid() & b('class').isin(['lake', 'reservoir', 'bay', 'strait', 'river']), 1.5),
    'land': ('theme=base/type=land', b('names', 'primary').is_valid() & b('class').isin(['peak', 'hill', 'ridge', 'valley', 'glacier']), 1.5),
    'use': ('theme=base/type=land_use', b('names', 'primary').is_valid() & b('class').isin(['marina', 'camp_site', 'nature_reserve', 'national_park', 'strict_nature_reserve']), .1),
    'infra': ('theme=base/type=infrastructure', b('names', 'primary').is_valid() & b('class').isin(['parking', 'camp_site']), .1),
}


def table(theme, cols, flt, box):
    d = ds.dataset(f'{TOP}{REL}/{theme}/', filesystem=FS, format='parquet')
    x0, y0, x1, y1 = box
    return d.to_table(columns=cols, filter=flt & (b('bbox', 'xmin') < x1) & (b('bbox', 'xmax') > x0) & (b('bbox', 'ymin') < y1) & (b('bbox', 'ymax') > y0))


def metres(geom, lon, lat):
    k = math.cos(math.radians(lat)) * 111320
    return shapely.transform(geom, lambda c: np.column_stack([(c[:, 0] - lon) * k, (c[:, 1] - lat) * 111320]))


def localities():
    grid = collections.defaultdict(list)
    t = table('theme=divisions/type=division', ['names', 'class', 'bbox'], (b('subtype') == 'locality') & b('class').isin([*WEIGHT, 'hamlet']), (-25, 34, 45, 72))
    for r in t.to_pylist():
        n, x, y = (r['names'] or {}).get('primary'), r['bbox']['xmin'], r['bbox']['ymin']
        if n: grid[int(y * 10), int(x * 10)].append((n, r['class'], x, y))
    return grid


def settlement(grid, lon, lat, classes, km=10):
    best, score = None, 1e9
    for i in (-1, 0, 1):
        for j in range(-3, 4):
            for n, c, x, y in grid.get((int(lat * 10) + i, int(lon * 10) + j), []):
                d = math.hypot((y - lat) * 111, (x - lon) * 111 * math.cos(math.radians(lat)))
                if c in classes and d <= km and d / classes[c] < score: best, score = n, d / classes[c]
    return best


def around(name, spots, box):
    """For each spot the named things of a set within its radius: (metres, name, class, road number, one way, shape), nearest first."""
    theme, flt, km = SETS[name]
    t = table(theme, ['names', 'class', 'bbox', 'geometry'] + (['routes', 'access_restrictions'] if name == 'road' else []), flt, box)
    bb = t['bbox'].combine_chunks()
    tree, out = shapely.STRtree(shapely.box(*[np.asarray(bb.field(k)) for k in ('xmin', 'ymin', 'xmax', 'ymax')])), []
    for kind, lon, lat, *_ in spots:
        dy = (km if name != 'road' or kind == 'rest' else .1) / 111; dx = dy / math.cos(math.radians(lat)); rows = []
        for r in t.take(tree.query(shapely.box(lon - dx, lat - dy, lon + dx, lat + dy))).to_pylist():
            no = sorted((list(SIGNED).index(a['network']), a['ref'].replace(' ', '')) for a in r.get('routes') or [] if a['network'] in SIGNED and re.match(SIGNED[a['network']], a['ref'] or ''))
            one = any(a['access_type'] == 'denied' and (a['when'] or {}).get('heading') == 'backward' and not a['when'].get('mode') and not a['when'].get('using') for a in r.get('access_restrictions') or [])
            g = metres(shapely.from_wkb(r['geometry']), lon, lat)
            rows.append((shapely.distance(g, shapely.Point(0, 0)), (r['names'] or {}).get('primary'), r['class'], no[0][1] if no else None, one, g))
        out.append(sorted(rows, key=lambda r: r[0]))
    return out


def way(roads, no):
    """The compass direction of the carriageway a rest area lies beside, only when that carriageway runs one way and the
    rest area is on its right hand. The direction is the road's over 5 km each way, not the bend at the rest area."""
    d, _, _, _, one, g = next(r for r in roads if r[3] == no)
    if not one: return None
    at = shapely.line_locate_point(g, shapely.Point(0, 0))
    p, q = (shapely.line_interpolate_point(g, max(0, min(g.length, at + s))) for s in (-15, 15))
    hx, hy = q.x - p.x, q.y - p.y
    if hx * -p.y - hy * -p.x >= 0: return None   # left of the road: reached from elsewhere
    sx = sy = 0
    for _, _, _, n, o, s in roads:
        if n != no or not o: continue
        a, z = s.coords[0], s.coords[-1]; x, y = z[0] - a[0], z[1] - a[1]
        if x * hx + y * hy > 0: sx += x; sy += y
    a = math.degrees(math.atan2(sx, sy)) % 360
    if no in NORTH: return ('n' if sy > 0 else 's') if abs(sy) > .3 * abs(sx) else None
    return 'nesw'[round(a / 90) % 4] if abs((a + 45) % 90 - 45) < 40 else None   # near a diagonal neither word is sure


def fine(spots, grid):
    lons, lats = [r[1] for r in spots], [r[2] for r in spots]
    box = min(lons) - .1, min(lats) - .1, max(lons) + .1, max(lats) + .1
    with ThreadPoolExecutor(5) as pool: found = dict(zip(SETS, pool.map(lambda n: around(n, spots, box), SETS)))
    for i, r in enumerate(spots):
        g = r[4]; near = {k: v[i] for k, v in found.items()}
        first = lambda k, m, ok=lambda x: True: next((x[1] for x in near[k] if x[0] <= m and x[1] and ok(x)), None)
        hamlet = lambda km: settlement(grid, r[1], r[2], {'hamlet': 1, 'village': 1}, km)
        no = next((x[3] for x in near['road'] if x[0] <= (250 if r[0] == 'rest' else 60) and x[3]), None)
        still = lambda x: x[2] != 'river'
        options = [no if r[0] == 'rest' else None,
            first('infra', 60, lambda x: re.search(r'[^\W\d]{4}', x[1]) and not re.match(r'park\w*$', x[1], re.I)),
            first('use', 0, lambda x: x[2] in ('marina', 'camp_site')),
            first('water', 200, still), first('road', 60) if r[0] != 'camp' else None, no, first('water', 100), hamlet(1.5),
            first('use', 0), first('land', 1000), first('water', 1500)]
        if not g.get('_near'): g['_near'] = settlement(grid, r[1], r[2], {'hamlet': 1}) or first('water', 1500, still) or first('water', 1500) or first('land', 1500) or first('use', 0)
        if not g['_near']: del g['_near']; continue
        at = next((o for o in options if o and o != g['_near']), None)
        if at: g['_at'] = at
        if at and at == no and r[0] == 'rest' and (w := way(near['road'], no)): g['_way'] = w
    # Rest areas in a row along one road: the nearest hamlet says which one it is.
    words = lambda r: (r[0], *(r[4].get(k) for k in ('_near', '_at', '_way')))
    said = collections.Counter(map(words, spots))
    for r in spots:
        n = r[0] == 'rest' and said[words(r)] > 1 and settlement(grid, r[1], r[2], {'hamlet': 1, 'village': 1}, 5)
        if n and n != r[4].get('_at'): r[4]['_near'] = n
    return sum(n - 1 for n in collections.Counter(map(words, spots)).values())


def selftest():
    road = lambda *pts, one=True, no='70': (shapely.distance(shapely.LineString(pts), shapely.Point(0, 0)), None, 'trunk', no, one, shapely.LineString(pts))
    ways = lambda *roads: way(sorted(roads, key=lambda r: r[0]), roads[0][3])
    up, down = road((-20, -900), (-20, 900)), road((-40, 900), (-40, -900))
    assert ways(up, down) == 'n' and ways(road((20, 900), (20, -900)), road((40, -900), (40, 900))) == 's'
    assert ways(road((-900, 20), (900, 20))) == 'e' and ways(road((900, -20), (-900, -20))) == 'w'
    assert ways(road((20, -900), (20, 900))) is None        # the rest area is on the left of the traffic
    assert ways(road((-20, -900), (-20, 900), one=False)) is None
    bend = (-930, -900), (870, 900)                         # north-east, the rest area to its right
    assert ways(road(*bend)) is None and ways(road(*bend, no='E4')) == 'n'
    print('near_names: self-test passes')


if __name__ == '__main__':
    if '--selftest' in sys.argv: selftest(); sys.exit()
    REL = sys.argv[1] if len(sys.argv) > 1 else max(f.base_name for f in FS.get_file_info(pf.FileSelector(TOP)))
    grid, tiles, spots = localities(), {}, []
    for f in glob.glob(os.path.join(ROOT, 'data', 't', '*.json')):
        old = open(f).read(); tiles[f] = old, json.loads(old)
        for r in tiles[f][1]:
            if r[0] not in ('camp', 'mh', 'rest') or r[3] or len(r) < 5 or not isinstance(r[4], dict): continue
            for k in ('_near', '_at', '_way'): r[4].pop(k, None)
            n = settlement(grid, r[1], r[2], WEIGHT)
            if n: r[4]['_near'] = n
            spots.append(r)
    for cc in FINE:
        t = table('theme=divisions/type=division_area', ['geometry'], (b('subtype') == 'country') & (b('country') == cc), (-25, 34, 45, 72))
        land = shapely.union_all(shapely.from_wkb(t['geometry'].to_pylist())); shapely.prepare(land)
        mine = [r for r in spots if land.contains(shapely.Point(r[1], r[2]))]
        twice = fine(mine, grid)
        print(cc, 'unnamed', len(mine), 'placed', sum('_near' in r[4] for r in mine), 'told apart', sum('_at' in r[4] for r in mine), 'with a side', sum('_way' in r[4] for r in mine),
            'same words twice', twice)
    for f, (old, recs) in tiles.items():
        if json.loads(old) != recs: json.dump(recs, open(f, 'w'), separators=(',', ':'), ensure_ascii=False)
