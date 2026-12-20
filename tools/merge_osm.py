"""Merge OSM finds from tools/osm_scan.py into data/t tiles, data/index.json and data/sleep.json.
Adds dump stations, motorhome water points, LPG refills, and sleep spots Overture misses: caravan sites
(aires, ställplatser), car parks tagged for motorhomes or overnight stays, and road rest areas (type 'rest', often free
with toilets) inside the countries tools/reach.py has reached so far. Skips anything within 60 m
of an existing point of the same type (150 m for sleep spots, against campsites too). Safe to re-run:
earlier OSM-scan records (src 'osmx') are replaced. Every record keeps _ed (last OSM edit date); a caravan site
that duplicates a sleep spot with no date (mostly Overture places) lends it its OSM date, since it is the same place."""
import json, math, os, sys, glob
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from clean_places import junk, CLOSED
from reach import reached
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
found = json.load(open(sys.argv[1] if len(sys.argv) > 1 else '/tmp/osm_found.json'))
KEEP = {'fee', 'charge', 'opening_hours', 'access', 'operator', 'drinking_water', 'water_point', 'toilets:disposal', 'check_date', 'survey:date', 'power_supply', 'motorhome', '_ed'}
SKEEP = KEEP | {'sanitary_dump_station', 'toilets', 'shower', 'website', 'phone', 'dog', 'capacity', 'maxstay', 'maxlength', 'maxheight', 'wheelchair', 'seasonal', 'fee:conditional', 'description', 'internet_access', 'caravans', 'overnight'}
YES = {'yes', 'designated', 'customers', 'public'}
SLEEP = ('camp', 'mh', 'rest')
def quality(n, g):
    """Same signals as build_data.score minus scenery, scaled to its percentile range (p50 about 50)."""
    s = 8 * bool(n) + 6 * bool(g.get('website')) + 3 * bool(g.get('phone')) + 3 * bool(g.get('opening_hours')) + 4 * bool(g.get('fee') or g.get('charge')) + 4
    for k, w in (('toilets', 7), ('shower', 7), ('drinking_water', 7), ('water_point', 7), ('power_supply', 5), ('sanitary_dump_station', 7), ('internet_access', 3)):
        v = g.get(k, '')
        if v in YES or v[:1].isdigit(): s += w
    if (g.get('check_date') or g.get('survey:date') or '')[:4] >= '2024': s += 5
    return max(1, min(90, round(s * 1.4)))
add = {}
for lon, lat, g in found:
    a = g.get('amenity')
    if g.get('access') in ('private', 'no'): continue
    if g.get('tourism') == 'caravan_site' or (a == 'parking' and (g.get('motorhome') in ('yes', 'designated') or g.get('overnight') == 'yes')):
        if junk(g.get('name', '')) or CLOSED.search(g.get('name', '')) or g.get('overnight') == 'no' or g.get('access') == 'customers': continue
        t = 'mh'; tags = {k: v for k, v in g.items() if k in SKEEP and v}
        if a == 'parking': tags['amenity'] = 'parking'   # app shows overnight as unknown unless overnight=yes
    elif g.get('highway') == 'rest_area':
        if not reached(lon, lat) or junk(g.get('name', '')) or g.get('overnight') == 'no' or g.get('maxstay') == '0': continue
        t = 'rest'; tags = {k: v for k, v in g.items() if k in SKEEP and v}
    elif a == 'sanitary_dump_station': t = 'dump'
    elif a == 'water_point': t = 'water'; g = {**g, 'water_point': 'yes'}
    elif g.get('fuel:lpg') == 'yes' and a == 'fuel': t = 'lpg'
    else: continue
    if t not in SLEEP: tags = {k: v for k, v in g.items() if k in KEEP and v}
    name = g.get('name', '')[:80]
    rec = [t, round(lon, 4), round(lat, 4), name, tags, 'osmx'] + ([quality(name, tags)] if t in SLEEP else [])
    add.setdefault(f'{math.floor(lat)}_{math.floor(lon)}', []).append(rec)
idx = json.load(open(os.path.join(ROOT, 'data/index.json')))
def near(a, b, m): return abs(a[1] - b[1]) * math.cos(math.radians(a[2])) * 111e3 < m and abs(a[2] - b[2]) * 111e3 < m
def dup(r, pool):
    if r[0] not in SLEEP: return any(o[0] == r[0] and near(o, r, 60) for o in pool)
    hits = [o for o in pool if o[0] in SLEEP and near(o, r, 150)]
    ed = r[4].get('_ed') if r[4].get('amenity') != 'parking' and r[0] != 'rest' else None   # a car park or rest area next to a campsite is another place
    for o in hits:
        if ed and len(o) > 5 and isinstance(o[4], dict) and (not o[4].get('_ed') or o[5] == 'ov' and o[4]['_ed'] < ed): o[4]['_ed'] = ed; stamped.append(o)
    return bool(hits)
n, sleep, stamped, dated = {}, [], [], 0
for tid in set(add) | {os.path.basename(f)[:-5] for f in glob.glob(os.path.join(ROOT, 'data/t/*.json'))}:
    path = os.path.join(ROOT, 'data/t', tid + '.json')
    before = json.load(open(path)) if os.path.exists(path) else []
    recs = [r for r in before if not (len(r) > 5 and r[5] == 'osmx')]
    for r in add.get(tid, []):
        if not dup(r, recs): recs.append(r); n[r[0]] = n.get(r[0], 0) + 1
    sleep += [[r[0], round(r[1], 3), round(r[2], 3), r[6] if len(r) > 6 else 0] for r in recs if r[0] in SLEEP]
    if recs == before and not stamped: continue
    dated += len(stamped); stamped.clear()
    json.dump(recs, open(path, 'w'), separators=(',', ':'), ensure_ascii=False)
    c = {}
    for r in recs: c[r[0]] = c.get(r[0], 0) + 1
    idx['tiles'][tid] = c
json.dump(idx, open(os.path.join(ROOT, 'data/index.json'), 'w'), separators=(',', ':'))
with open(os.path.join(ROOT, 'data/sleep.json'), 'w') as f: json.dump(sleep, f, separators=(',', ':'))
__import__('overview').write(os.path.join(ROOT, 'data'))
tot = {}
for c in idx['tiles'].values():
    for k, v in c.items(): tot[k] = tot.get(k, 0) + v
print('added', n, 'dated', dated, 'totals', {k: tot.get(k) for k in ('dump', 'water', 'lpg', 'camp', 'mh', 'rest')})
