"""Merge OSM finds from tools/osm_scan.py into base/t tiles.
Adds dump stations, motorhome water points, LPG refills, and sleep spots Overture misses: caravan sites
(aires, ställplatser), car parks tagged for motorhomes or overnight stays, and road rest areas (type 'rest', often free
with toilets) inside the countries tools/reach.py has reached so far. Skips anything within 60 m
of an existing point of the same type (150 m for sleep spots, against campsites too). Safe to re-run:
earlier OSM-scan records (src 'osmx') are replaced, and keep what was worked out about them (carry()). Every record keeps _ed (last OSM edit date); a caravan site
that duplicates a sleep spot with no date (mostly Overture places) lends it its OSM date, since it is the same place."""
import json, math, os, sys, glob
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from clean_places import junk, quality, CLOSED
from reach import reached
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
found = json.load(open(sys.argv[1] if len(sys.argv) > 1 else '/tmp/osm_found.json'))
KEEP = {'fee', 'charge', 'opening_hours', 'access', 'operator', 'drinking_water', 'water_point', 'toilets:disposal', 'check_date', 'survey:date', 'power_supply', 'motorhome', '_ed'}
SKEEP = KEEP | {'sanitary_dump_station', 'toilets', 'shower', 'website', 'phone', 'dog', 'capacity', 'maxstay', 'maxlength', 'maxheight', 'wheelchair', 'seasonal', 'fee:conditional', 'description', 'internet_access', 'caravans', 'overnight'}
SLEEP = ('camp', 'mh', 'rest')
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
def near(a, b, m): return abs(a[1] - b[1]) * math.cos(math.radians(a[2])) * 111e3 < m and abs(a[2] - b[2]) * 111e3 < m
def dup(r, pool):
    if r[0] not in SLEEP: return any(o[0] == r[0] and near(o, r, 60) for o in pool)
    hits = [o for o in pool if o[0] in SLEEP and near(o, r, 150)]
    ed = r[4].get('_ed') if r[4].get('amenity') != 'parking' and r[0] != 'rest' else None   # a car park or rest area next to a campsite is another place
    for o in hits:
        if ed and len(o) > 5 and isinstance(o[4], dict) and (not o[4].get('_ed') or o[5] == 'ov' and o[4]['_ed'] < ed): o[4]['_ed'] = ed; stamped.append(o)
    return bool(hits)
LAND, SITE = ('_view', '_n'), ('_site', '_sq', '_gone', '_tel', '_web')
def carry(old, new):
    """What was worked out about the same point stays: its view and noise, and what its website says while the map gives the same website (issue #383: on 2 January 2027 1,600 places lost it)."""
    new.update({k: old[k] for k in LAND if k in old})
    if old.get('website') != new.get('website'): return
    new.update({k: old[k] for k in SITE if k in old})
    for k in old.get('_web', {}).get('has', ()): new.setdefault(k, 'yes')
n, stamped, dated = {}, [], 0
for tid in set(add) | {os.path.basename(f)[:-5] for f in glob.glob(os.path.join(ROOT, 'base/t/*.json'))}:
    path = os.path.join(ROOT, 'base/t', tid + '.json')
    before = json.load(open(path)) if os.path.exists(path) else []
    recs = [r for r in before if not (len(r) > 5 and r[5] == 'osmx')]
    read = {(r[1], r[2]): r for r in before if len(r) > 5 and r[5] == 'osmx' and r[0] in SLEEP}
    for r in add.get(tid, []):
        if r[0] in SLEEP and (was := read.get((r[1], r[2]))):
            carry(was[4], r[4])
            if was[0] == 'camp': r[0] = 'camp'   # merged with the campsite's other listing (tools/clean_places.py)
        if not dup(r, recs): recs.append(r); n[r[0]] = n.get(r[0], 0) + 1
    if recs == before and not stamped: continue
    dated += len(stamped); stamped.clear()
    json.dump(recs, open(path, 'w'), separators=(',', ':'), ensure_ascii=False)
print('added', n, 'dated', dated)
