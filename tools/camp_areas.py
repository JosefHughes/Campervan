"""Campsites OpenStreetMap draws as an area: most of the big ones, and none of them in the point data the map was first built from.
Adds the ones in reach (tools/reach.py) that have no place to sleep on them yet, through Overture Maps. A directory listing (src 'ov')
within 3 km that shares its website or the telling words of its name is the same campsite at a rough address: it moves here and keeps what it knew.
Leaves out what is not for a van (tents only, shelters, scouts, private, season guests only) and a name alone that doesn't say camping.

pip install pyarrow shapely, then: python3 tools/camp_areas.py   (seconds; safe to run again), then views.py, noise.py, toilets.py,
near_names.py, roadless.py and clean_places.py."""
import glob, json, math, os, re, unicodedata
import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as pf, shapely, shapely.ops
from clean_places import CAMPW, CLOSED, GROUPS, GUIDES, HUT, YES, _id, host, junk, quality
from reach import RING, RINGS

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KEEP = {'fee', 'charge', 'opening_hours', 'access', 'operator', 'drinking_water', 'check_date', 'survey:date', 'power_supply', 'motorhome', 'caravans', 'tents', 'sanitary_dump_station',
        'toilets', 'shower', 'website', 'phone', 'dog', 'capacity', 'capacity:caravans', 'maxstay', 'maxlength', 'maxheight', 'wheelchair', 'seasonal', 'description', 'internet_access', 'overnight'}
TENT = re.compile(r'shelter|lejr|leir|t[eä]lt|laavu|kota\b|lõkke|metsaonn|biva|kajak|kano|udinaturen|\bfdf\b', re.I)
NOT = re.compile(r'säsong|sesong|[а-я]', re.I)   # season guests' rows, and Russia, which no ring holds
PLAIN = set('strand beach park parken resort havn hamn marina caravan hotel hotell gård center familie family stugor hytter bad club friluft sommerland turist'.split())
PROOF = ('website', 'phone', 'power_supply', 'sanitary_dump_station', 'capacity:caravans')


def forvans(n, t):
    van = t.get('caravans') in YES or t.get('motorhome') in YES
    if t.get('access') in ('private', 'no', 'members', 'permit') or t.get('caravans') == 'no' and not van or t.get('tents') == 'only' or 'only' in (t.get('permanent_camping'), t.get('static_caravans')): return False
    if not van and (t.get('backcountry') == 'yes' or t.get('camp_site') == 'basic' or TENT.search(n + ' ' + t.get('website', ''))): return False
    if NOT.search(n) or junk(n) or CLOSED.search(n) or HUT.search(n + '|') or GROUPS.search(' '.join((n, t.get('operator', ''), t.get('website', '')))): return False
    return van or bool(n and (CAMPW.search(n) or any(t.get(k) not in (None, 'no') for k in PROOF)))


def same(n, web, r):
    """One campsite under two names: its own website, or every telling word of the shorter name is in the longer one."""
    a, b = host(web).split('/')[0], host(r[4].get('website')).split('/')[0]
    if a and a == b and not GUIDES.search(a): return True
    fold = lambda n: {''.join(c for c in unicodedata.normalize('NFKD', w) if not unicodedata.combining(c)) for w in _id(n) - PLAIN}
    x, y = fold(n), fold(r[3])
    return bool(x and y and (x <= y or y <= x))


def areas():
    fs, top, b = pf.S3FileSystem(anonymous=True, region='us-west-2'), 'overturemaps-us-west-2/release/', pc.field
    rel = max(f.base_name for f in fs.get_file_info(pf.FileSelector(top)))
    boxes = [x[1:] for ring in RINGS[:RING] for x in ring]; x0, y0, x1, y1 = (f(v) for f, v in zip((min, min, max, max), zip(*boxes)))
    rows = ds.dataset(f'{top}{rel}/theme=base/type=land_use/', filesystem=fs, format='parquet').to_table(columns=['names', 'geometry', 'source_tags', 'sources'],
        filter=b('class').isin(['camp_site', 'caravan_site']) & (b('bbox', 'xmin') > x0) & (b('bbox', 'xmax') < x1) & (b('bbox', 'ymin') > y0) & (b('bbox', 'ymax') < y1)).to_pylist()
    for r in rows:
        g, t = shapely.from_wkb(r['geometry']), {k.removeprefix('contact:'): v for k, v in r['source_tags'] or [] if v}
        p = g.representative_point()
        if not any(a < p.x < c and b < p.y < d for a, b, c, d in boxes): continue
        n = ((r['names'] or {}).get('primary') or '')[:80]
        if t.get('phone'): t['phone'] = t['phone'].split(';')[0]
        if GUIDES.search(host(t.get('website')).split('/')[0]): del t['website']
        if t.get('tourism') in ('camp_site', 'caravan_site') and forvans(n, t):
            yield g, p, n, 'mh' if t['tourism'] == 'caravan_site' else 'camp', {**{k: v for k, v in t.items() if k in KEEP}, '_ed': (r['sources'][0]['update_time'] or '')[:10]}


def main():
    tiles = {f: json.load(open(f)) for f in sorted(glob.glob(os.path.join(ROOT, 'data/t/*.json')))}
    cell = lambda x, y: (math.floor(x * 10), math.floor(y * 20)); beds, added, moved = {}, 0, 0
    for f, rows in tiles.items():
        for r in rows:
            if r[0] in ('camp', 'mh'): beds.setdefault(cell(r[1], r[2]), []).append((f, r))
    for g, p, n, t, tags in areas():
        i, j = cell(p.x, p.y); k = math.cos(math.radians(p.y)); m = lambda a, b: math.hypot((a.x - b.x) * k, a.y - b.y) * 111320
        near = [(f, r, shapely.Point(r[1], r[2])) for a in (-1, 0, 1) for b in (-1, 0, 1) for f, r in beds.get((i + a, j + b), ())]
        if any(m(shapely.ops.nearest_points(g, q)[0], q) < 150 for _, _, q in near): continue
        twin = sorted(((m(p, q), f, r) for f, r, q in near if (r[0] == t or r[5] == 'list') and m(p, q) < 3000 and same(n, tags.get('website'), r)), key=lambda x: x[0])
        if any(d < 1000 and r[5] != 'ov' for d, _, r in twin): continue   # drawn as several areas, or mapped a few hundred metres off
        spot = [round(p.x, 4), round(p.y, 4)]; old = next(((f, r) for _, f, r in twin if r[5] == 'ov' and '_reg' not in r[4]), None)
        if old:
            old_osm = set(tags); f, r = old; tiles[f] = [x for x in tiles[f] if x is not r]; beds[cell(r[1], r[2])].remove((f, r)); moved += 1
            tags = {**{a: b for a, b in r[4].items() if a not in ('_view', '_n', '_wc', '_near', '_at', '_way', '_dir', '_scenic', '_kid')}, **tags}
            for a in set((tags.get('_web') or {}).get('has', ())) & old_osm: del tags['_web']['has'][a]   # the map says it itself
        added += not old
        r = [t, *spot, n, {a: b for a, b in tags.items() if b}, 'osm', quality(n, tags)]
        f = os.path.join(ROOT, 'data/t', f'{math.floor(spot[1])}_{math.floor(spot[0])}.json'); tiles.setdefault(f, []).append(r); beds.setdefault(cell(*spot), []).append((f, r))
    for f, rows in tiles.items():
        with open(f, 'w') as o: json.dump(rows, o, ensure_ascii=False, separators=(',', ':'))
    print(added, 'campsites added,', moved, 'moved to where they really are')


if __name__ == '__main__': main()
