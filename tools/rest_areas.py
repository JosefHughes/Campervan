"""Which mapped rest areas are a road's own. OpenStreetMap's highway=rest_area also holds shelters on hiking and cycling
paths, and the road authority's 24 hour rule only covers rest areas and signed parking along its roads.
- One no van can drive to is taken out: no road within 50 m, no main road within 100 m (150 m with a track to it), no
  car park within 60 m, and nothing on the map about vans or an authority.
- One on a main public road gets _pub, the code of the country whose rule holds there (LANDS, by the real border: the
  app's own outlines are kilometres off along the rivers Tana and Muonio), else 1; only those may say "Overnight likely"
  with that country's rule (REST in js/app.js) and "free". In Sweden that is an E road, national road or numbered county road (Trafikverket runs those),
  within 150 m, or 300 m when it is called rastplats, or Trafikverket as operator. A bare pocket at the edge of the
  road (no name, no facility, 15 m or less from its middle) does not count: Trafikverket means those for a short stop, and
  its 24 hours cover rest areas and signed parking. Elsewhere a trunk, primary or
  secondary road within 150 m. All others say "Not known yet".
- In Norway one the road authority's register (tools/nvdb.json) does not have within 60 m, with no facility known, no car park,
  table or toilet drawn within 60 m and no way in within 25 m gets no _pub: nothing but an old point says one can stop there.
  27 Dec 2026: most came with one import in June 2018, and 5 of 6 rest areas with a facility are in the register, in every county.
- The car park it lies in (within 20 m) has the last word: one for customers only or closed to the public takes _pub away, and
  its posted longest stay becomes the rest area's.
Roads and car parks from Overture Maps (OSM-derived, ODbL). Run after tools/merge_osm.py and before tools/clean_places.py.
Usage: python3 tools/rest_areas.py [release] | --selftest. Needs pyarrow and shapely, about five minutes."""
import collections, glob, json, math, os, re, sys
import numpy as np, pyarrow as pa, shapely
import near_names as N
from near_names import b, ds, pf

MAIN = {'motorway', 'trunk', 'primary', 'secondary'}
ROADS = MAIN | {'tertiary', 'unclassified', 'residential', 'living_street', 'service'}
KM = .3
THINGS = ['parking', 'toilets', 'picnic_table', 'bench', 'information', 'waste_basket']
FACTS = ('toilets', 'drinking_water', 'picnic_table', 'shower', 'fee', 'capacity', 'maxstay', 'bench', 'website', 'description', 'opening_hours')
LANDS = ['SE', 'NO', 'DK', 'FI']


def judge(g, name, swedish, road, main, state, park, track=999):
    """(can a van get there, is it a main public road's own) from the metres to the nearest road of any kind, main road,
    numbered Swedish state road, car park and track."""
    named, run = re.search(r'rastplats', name or '', re.I), re.search(r'trafikverket|statens vegvesen', g.get('operator') or '', re.I)
    reach = road <= 50 or main <= (150 if track <= 30 else 100) or park <= 60 or bool(run) or 'yes' in (g.get('motorhome'), g.get('caravans'))
    pocket = state <= 15 and not name and not any(g.get(k) not in (None, 'no') for k in ('toilets', 'drinking_water', 'capacity', 'maxstay', 'website', '_wc', '_list'))
    return reach, reach and (bool(run) or road <= 50 and (state <= (300 if named else 150) and not pocket if swedish else main <= 150))


def vouched(g, listed, way, thing):
    """Does anything but its own point show a Norwegian rest area is there: the register, a facility, a way in, a thing drawn (metres)."""
    return listed <= 60 or way <= 25 or thing <= 60 or any(k in g for k in ('_wc', '_list', '_tour', *FACTS))


def carpark(near):
    """(open to all, posted longest stay or None) of the car park a rest area lies in, from its (metres, tags)."""
    d, tags = min(near, key=lambda x: x[0], default=(999, {}))
    if d > 20: return True, None
    stay = tags.get('maxstay') or ''
    return tags.get('access') not in ('customers', 'private', 'no'), stay if re.match(r'\d', stay) else None


def nearest(spots, theme, cols, flt):
    """For each spot the (metres, record) of everything in a set within KM, streamed so a whole region fits in memory."""
    dy = KM / 111; size = [(r[1], r[2], dy / math.cos(math.radians(r[2]))) for r in spots]
    boxes = [shapely.box(x - dx, y - dy, x + dx, y + dy) for x, y, dx in size]; tree, out = shapely.STRtree(boxes), [[] for _ in spots]
    x0, y0, x1, y1 = shapely.total_bounds(boxes)
    flt = flt & (b('bbox', 'xmin') < x1) & (b('bbox', 'xmax') > x0) & (b('bbox', 'ymin') < y1) & (b('bbox', 'ymax') > y0)
    for batch in ds.dataset(f'{N.TOP}{N.REL}/{theme}/', filesystem=N.FS, format='parquet').to_batches(columns=[*cols, 'bbox', 'geometry'], filter=flt):
        bb = batch.column('bbox')
        rows, hits = tree.query(shapely.box(*[np.asarray(bb.field(k)) for k in ('xmin', 'ymin', 'xmax', 'ymax')]))
        if not len(rows): continue
        rows, back = np.unique(rows, return_inverse=True); recs = batch.take(pa.array(rows)).to_pylist()
        for a, i in zip(back, hits): out[i].append((shapely.distance(N.metres(shapely.from_wkb(recs[a]['geometry']), *spots[i][1:3]), shapely.Point(0, 0)), recs[a]))
    return out


def selftest():
    far = 999
    assert judge({}, 'Kurajaure rastskydd', True, far, far, far, far) == (False, False)
    assert judge({}, '', True, 8, 40, 40, far) == (True, True)                          # a lay-by on the E45
    assert judge({'toilets': 'no'}, '', True, 8, 8, 8, far) == (True, False)            # a pocket at the edge of the E4
    assert judge({'_wc': 20}, '', True, 8, 8, 8, far) == judge({}, 'Byske', True, 8, 8, 8, far) == (True, True)
    assert judge({}, '', True, 8, 40, far, 20) == (True, False)                         # a town's own street
    assert judge({}, 'Rastplats Ödeshög', True, 3, 171, 274, 70) == (True, True)
    assert judge({}, '', False, 5, 30, far, far) == (True, True) and judge({}, '', False, 5, far, far, far) == (True, False)
    assert judge({'operator': 'Trafikverket'}, '', True, 8, 200, far, far) == (True, True)
    assert judge({}, '', True, 90, 140, 140, far) == (False, False)                     # a hiking shelter near a road
    assert judge({}, '', True, 74, far, far, 108, 100) == (False, False)                # a shelter on a trail, its car park further off
    assert judge({}, 'Ryssäjoki', True, 146, 146, 146, 113, 5) == (True, False)         # set back from the E45 along a track
    assert not vouched({}, far, far, far) and vouched({}, 40, far, far) and vouched({}, far, 20, far) and vouched({}, far, far, 50) and vouched({'toilets': 'no'}, far, far, far)
    assert carpark([]) == carpark([(30, {'access': 'customers'})]) == carpark([(0, {'maxstay': 'unlimited'})]) == (True, None)
    assert carpark([(40, {}), (9, {'access': 'customers'})]) == (False, None) and carpark([(2, {'access': 'yes', 'maxstay': '30 minutes'})]) == (True, '30 minutes')
    print('rest_areas: self-test passes')


if __name__ == '__main__':
    if '--selftest' in sys.argv: selftest(); sys.exit()
    N.REL = sys.argv[1] if len(sys.argv) > 1 else max(f.base_name for f in N.FS.get_file_info(pf.FileSelector(N.TOP)))
    files = {f: json.load(open(f)) for f in glob.glob(os.path.join(N.ROOT, 'data/t/*.json'))}
    spots = [r for rows in files.values() for r in rows if r[0] == 'rest']
    t = N.table('theme=divisions/type=division_area', ['country', 'geometry'], (b('subtype') == 'country') & b('country').isin(LANDS), (3, 53, 33, 72)).to_pylist()
    land = {c: shapely.union_all([shapely.from_wkb(r['geometry']) for r in t if r['country'] == c]) for c in LANDS}
    for g in land.values(): shapely.prepare(g)
    roads = nearest(spots, 'theme=transportation/type=segment', ['class', 'routes'], b('class').isin([*ROADS, 'track']))
    parks = nearest(spots, 'theme=base/type=infrastructure', ['class', 'source_tags'], b('class').isin(THINGS))
    book = [shapely.from_wkt(a['g']) for a in json.load(open(os.path.join(N.ROOT, 'tools/nvdb.json')))['areas']]; tree = shapely.STRtree(book)
    listed = lambda r: min((shapely.distance(N.metres(book[i], *r[1:3]), shapely.Point(0, 0)) for i in tree.query(shapely.Point(r[1], r[2]).buffer(.003))), default=999)
    state = lambda r: any((a['network'] or '').startswith(('e-road', 'SE:')) for a in r['routes'] or [])
    least = lambda found, ok=lambda r: True: min((d for d, r in found if ok(r)), default=999)
    gone, n = set(), collections.Counter()
    for r, near, things in zip(spots, roads, parks):
        park = [x for x in things if x[1]['class'] == 'parking']
        cc = next((c for c in LANDS if land[c].contains(shapely.Point(r[1], r[2]))), None); se = cc == 'SE'; r[4].pop('_pub', None)
        reach, public = judge(r[4], r[3], se, least(near, lambda x: x['class'] != 'track'), least(near, lambda x: x['class'] in MAIN), least(near, state), least(park), least(near, lambda x: x['class'] == 'track'))
        all_in, stay = carpark([(d, dict(x['source_tags'] or [])) for d, x in park]); public = public and all_in
        if cc == 'NO' and not vouched(r[4], listed(r), least(near, lambda x: x['class'] not in (*MAIN, 'track')), least(things)): public = False
        if public: r[4]['_pub'] = cc or 1
        if stay and not r[4].get('maxstay'): r[4]['maxstay'] = stay
        if not reach: gone.add(id(r))
        n[cc or 'elsewhere', 'on a main public road' if public else 'unknown' if reach else 'no van gets there'] += 1
    for f, rows in files.items():
        if any(r[0] == 'rest' for r in rows): json.dump([r for r in rows if id(r) not in gone], open(f, 'w'), separators=(',', ':'), ensure_ascii=False)
    print(*(f'{a}, {k}: {c}' for (a, k), c in sorted(n.items())), sep='\n')
