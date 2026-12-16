"""Merge OSM nodes from tools/osm_scan.py into data/t tiles and data/index.json.
Adds dump stations, motorhome water points and LPG refills, skipping any within 60 m of an existing
point of the same type. Safe to re-run: earlier OSM-scan records (src 'osmx') are replaced."""
import json, math, os, sys, glob
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
found = json.load(open(sys.argv[1] if len(sys.argv) > 1 else '/tmp/osm_found.json'))
KEEP = {'fee', 'charge', 'opening_hours', 'access', 'operator', 'drinking_water', 'water_point', 'toilets:disposal', 'check_date', 'survey:date', 'power_supply', 'motorhome'}
add = {}
for lon, lat, g in found:
    a = g.get('amenity')
    if a == 'sanitary_dump_station': t = 'dump'
    elif a == 'water_point': t = 'water'; g = {**g, 'water_point': 'yes'}
    elif g.get('fuel:lpg') == 'yes' and a == 'fuel': t = 'lpg'
    else: continue
    if g.get('access') in ('private', 'no'): continue
    tags = {k: v for k, v in g.items() if k in KEEP and v}
    rec = [t, round(lon, 4), round(lat, 4), g.get('name', '')[:80]] + ([tags, 'osmx'] if tags else [{}, 'osmx'])
    add.setdefault(f'{math.floor(lat)}_{math.floor(lon)}', []).append(rec)
idx = json.load(open(os.path.join(ROOT, 'data/index.json')))
near = lambda a, b: abs(a[1] - b[1]) * math.cos(math.radians(a[2])) * 111e3 < 60 and abs(a[2] - b[2]) * 111e3 < 60
n = 0
for tid in set(add) | {os.path.basename(f)[:-5] for f in glob.glob(os.path.join(ROOT, 'data/t/*.json'))}:
    path = os.path.join(ROOT, 'data/t', tid + '.json')
    old = json.load(open(path)) if os.path.exists(path) else []
    old = [r for r in old if not (len(r) > 5 and r[5] == 'osmx')]
    new = [r for r in add.get(tid, []) if not any(o[0] == r[0] and near(o, r) for o in old)]
    if not new and len(old) == len(json.load(open(path)) if os.path.exists(path) else []): continue
    recs = old + new; n += len(new)
    json.dump(recs, open(path, 'w'), separators=(',', ':'), ensure_ascii=False)
    c = {}
    for r in recs: c[r[0]] = c.get(r[0], 0) + 1
    idx['tiles'][tid] = c
json.dump(idx, open(os.path.join(ROOT, 'data/index.json'), 'w'), separators=(',', ':'))
tot = {}
for c in idx['tiles'].values():
    for k, v in c.items(): tot[k] = tot.get(k, 0) + v
print('added', n, 'totals', {k: tot.get(k) for k in ('dump', 'water', 'lpg')})
