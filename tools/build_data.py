"""Build app data tiles for Europe with a quality score per sleep spot.
Inputs: /tmp/ov/eu_infra.parquet and /tmp/ov/eu_places.parquet from tools/fetch_europe.py.
Output: data/index.json, data/sleep.json, data/t/{lat}_{lon}.json, data/countries.json"""
import pyarrow.parquet as pq, json, math, os, collections, shutil, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from clean_places import junk, clean
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'data')
COUNTRIES = sys.argv[1] if len(sys.argv) > 1 else '/tmp/dl/package/countries-50m.json'
KEEP = {'fee','charge','sanitary_dump_station','toilets','shower','power_supply','drinking_water','tents','caravans','motorhome','website','phone','dog','internet_access','opening_hours','backcountry','camp_site','capacity','capacity:caravans','maxstay','access','operator','description','fireplace','check_date','survey:date','seasonal','wheelchair','bin','maxlength','maxheight','overnight','fee:conditional'}
NORDIC = (4, 54.5, 32, 71.5)
in_nordic = lambda lon, lat: NORDIC[0] < lon < NORDIC[2] and NORDIC[1] < lat < NORDIC[3]
recs = []
infra = pq.read_table('/tmp/ov/eu_infra.parquet')
for cls, name, x, y, x2, y2, src in zip(*[infra[c].to_pylist() for c in ['cls','name','x','y','x2','y2','src']]):
    d = dict(src or []); lon = (x + x2) / 2; lat = (y + y2) / 2; t = None
    if cls == 'camp_site' or d.get('tourism') == 'camp_site': t = 'camp'
    elif d.get('tourism') == 'caravan_site' or d.get('motorhome') in ('yes','designated'): t = 'mh'
    elif d.get('amenity') == 'sanitary_dump_station': t = 'dump'
    elif cls == 'drinking_water': t = 'water'
    elif cls == 'toilets': t = 'wc'
    elif cls == 'viewpoint': t = 'view'
    elif cls == 'charging_station': t = 'ev'
    if not t: continue
    if t == 'wc' and d.get('access') in ('private','customers','no'): continue
    if t == 'ev' and not in_nordic(lon, lat): continue          # EV only where we have depth; keeps tiles small
    if t == 'view' and not name and not in_nordic(lon, lat): continue
    if t == 'camp' and d.get('backcountry') == 'yes' and not name: pass
    recs.append([t, round(lon, 5), round(lat, 5), name or '', {k: v for k, v in d.items() if k in KEEP and v}, 'osm'])
places = pq.read_table('/tmp/ov/eu_places.parquet')
PMAP = {'campground':'camp','rv_park':'mh','gas_station':'fuel','laundromat':'laundry','sauna':'sauna','hot_springs':'sauna','rest_stop':'rest'}
SCENIC = {'beach':'beach','lake':'lake','waterfall':'waterfall','nature_reserve':'nature','national_park':'nature'}
grid = collections.defaultdict(list)
G = 0.02
gk = (lambda lo, la: (int(math.floor(lo / G)), int(math.floor(la / G))))
for r in recs:
    if r[0] in ('camp','mh'): grid[('s',) + gk(r[1], r[2])].append(r)
    if r[0] == 'view': grid[('v',) + gk(r[1], r[2])].append(r)
def near(kind, lo, la, km):
    rng = int(math.ceil(km / 111 / G)) + 1; cx, cy = gk(lo, la); out = []
    for i in range(cx - rng * 2, cx + rng * 2 + 1):
        for j in range(cy - rng, cy + rng + 1):
            for r in grid.get((kind, i, j), ()):
                dx = (r[1] - lo) * 111 * math.cos(math.radians(la)); dy = (r[2] - la) * 111
                if dx * dx + dy * dy <= km * km: out.append(r)
    return out
nplace = collections.Counter()
for cat, name, x, y, conf, status, web in zip(*[places[c].to_pylist() for c in ['cat','name','x','y','conf','status','web']]):
    if status and status != 'open': continue
    if cat in SCENIC:
        if conf is None or conf >= .4: grid[('n', SCENIC[cat]) + gk(x, y)].append([SCENIC[cat], x, y, name])
        continue
    t = PMAP.get(cat)
    if not t or (conf is not None and conf < 0.5): continue
    if t in ('fuel', 'laundry') and not in_nordic(x, y): continue
    if t in ('camp','mh') and (junk(name) or near('s', x, y, 0.4)): continue
    tags = {'website': web[0]} if web else {}
    r = [t, round(x, 5), round(y, 5), name or '', tags, 'ov']; recs.append(r); nplace[t] += 1
    if t in ('camp','mh'): grid[('s',) + gk(x, y)].append(r)
def scenic(lo, la):
    found = []
    for kind, km, label in (('beach', 1.0, 'beach'), ('lake', 1.5, 'lake'), ('waterfall', 3, 'waterfall'), ('nature', 3, 'nature reserve')):
        rng = int(math.ceil(km / 111 / G)) + 1; cx, cy = gk(lo, la); hit = False
        for i in range(cx - rng * 2, cx + rng * 2 + 1):
            for j in range(cy - rng, cy + rng + 1):
                for r in grid.get(('n', kind, i, j), ()):
                    dx = (r[1] - lo) * 111 * math.cos(math.radians(la)); dy = (r[2] - la) * 111
                    if dx * dx + dy * dy <= km * km: hit = True; break
                if hit: break
            if hit: break
        if hit: found.append(label)
    if near('v', lo, la, 1.5): found.append('viewpoint')
    return found
YES = {'yes','designated','customers','public'}
def score(r):
    t, lo, la, n, g, src = r[:6]; s = 0
    if n: s += 8
    if g.get('website'): s += 6
    if g.get('phone'): s += 3
    if g.get('opening_hours'): s += 3
    if g.get('fee') or g.get('charge'): s += 4
    for k, w in (('toilets', 7), ('shower', 7), ('drinking_water', 7), ('power_supply', 5), ('sanitary_dump_station', 7), ('internet_access', 3)):
        v = g.get(k, '')
        if v in YES or v[:1].isdigit(): s += w
    if g.get('camp_site') in ('serviced', 'deluxe'): s += 5
    if (g.get('check_date') or g.get('survey:date') or '')[:4] >= '2024': s += 5
    sc = scenic(lo, la); bonus = {'beach': 12, 'lake': 10, 'waterfall': 6, 'nature reserve': 8, 'viewpoint': 8}
    s += min(26, sum(bonus[x] for x in sc))
    if sc: g['_scenic'] = 'near a ' + ' and '.join(sc[:2]) if len(sc) <= 2 else 'near a ' + ', '.join(sc[:3])
    if t == 'mh': s += 4
    return min(100, s)
raw = [score(r) if r[0] in ('camp','mh') else None for r in recs]
srt = sorted(x for x in raw if x is not None); import bisect
for r, x in zip(recs, raw):
    r.append(0 if x is None else max(1, round(100 * bisect.bisect_left(srt, x) / len(srt))))
extra = []
for r in recs:
    if r[4].get('sanitary_dump_station') in ('yes','customers','public') and r[0] in ('camp','mh','wc','water'):
        extra.append(['dump', r[1], r[2], (r[3] + ' dump station').strip() if r[3] else 'Dump station', {'at': r[3] or r[0], **({'fee': r[4]['fee']} if 'fee' in r[4] else {})}, 'osm', 0])
recs += extra
recs, nd = clean(recs); print('repeats, twins, closed and non-camp listings dropped', nd)
cnt = collections.Counter(r[0] for r in recs); print(cnt, nplace)
qs = sorted(r[6] for r in recs if r[0] in ('camp','mh')); print('score p50', qs[len(qs)//2], 'p85', qs[int(len(qs)*.85)], 'p95', qs[int(len(qs)*.95)], '>=60', sum(q >= 60 for q in qs), 'of', len(qs))
shutil.rmtree(OUT, ignore_errors=True); os.makedirs(OUT + '/t', exist_ok=True)
tiles = collections.defaultdict(list)
def lean(r):
    t, lo, la, n, g, src, q = r
    out = [t, round(lo, 4), round(la, 4), n]
    if g or src != 'osm' or q: out.append(g)
    if src != 'osm' or q: out.append(src)
    if q: out.append(q)
    return out
for r in recs: tiles[(math.floor(r[2]), math.floor(r[1]))].append(lean(r))
idx = {}
for (la, lo), rs in tiles.items():
    with open(f'{OUT}/t/{la}_{lo}.json', 'w') as f: json.dump(rs, f, ensure_ascii=False, separators=(',', ':'))
    idx[f'{la}_{lo}'] = collections.Counter(r[0] for r in rs)
json.dump({'tiles': idx, 'source': 'Overture Maps 2026-11-18 (OpenStreetMap contributors, ODbL; Overture places CDLA-Permissive-2.0)', 'bbox': [-25, 34, 45, 72]}, open(OUT + '/index.json', 'w'), separators=(',', ':'))
json.dump([[r[0], round(r[1], 3), round(r[2], 3), r[6]] for r in recs if r[0] in ('camp','mh','rest')], open(OUT + '/sleep.json', 'w'), separators=(',', ':'))
subprocess.run([sys.executable, os.path.join(os.path.dirname(__file__), 'countries.py'), COUNTRIES, OUT + '/countries.json'], check=True)  # Europe and neighbours only
__import__('overview').write(OUT)
print(len(tiles), 'tiles')
