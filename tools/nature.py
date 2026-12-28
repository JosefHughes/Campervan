"""Toilets, viewpoints and drinking water in Sweden's national parks and nature reserves: the second source that gets hundreds of them published.
tools/nature.json is what the Environmental Protection Agency's register "Leder och friluftsanordningar" (CC0; the county boards enter what they have built)
gave on its date t, all 21,949 entries read, those of type Toalett, Dass, Utsikt, Utsiktstorn and Dricksvatten kept: [ours, longitude, latitude, a proper name
for one our map has no name for, 1 when OpenStreetMap's own point lies within 1.5 m of it]. The last is written by --copies: such a point was probably
taken from this very register, and one source told twice is still one source. Read again within two years, 430 at a time (startIndex 0, 430, ...):
https://geodata.naturvardsverket.se/anordningar_friluftsliv/wfs?service=WFS&request=GetFeature&typenames=ANORDNINGAR&count=430&startIndex=0&propertyName=Typ,Anordningsnamn,Shape&outputFormat=GEOJSON&srsName=EPSG:4326
Each vouches for the nearest place of its kind within 60 m that the public may use, one for one: tag _nv, the date read. A place we don't have is not added.
Safe to run again. Run after tools/trafikverket.py and before clean_places.py.
Usage: python3 tools/nature.py [--copies | --selftest]   (--copies needs pyarrow and shapely, 20 seconds)"""
import glob, json, math, os, sys
from toilets import SHUT, metres

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BOOK, NEAR, SAME = os.path.join(ROOT, 'tools/nature.json'), 60, 1.5
CLASS = {'wc': 'toilets', 'view': 'viewpoint', 'water': 'drinking_water'}   # what Overture Maps calls them
cell = lambda kind, lon, lat, dx=0, dy=0: (kind, math.floor(lat * 100) + dy, math.floor(lon * 100) + dx)


def pairs(book, places, near):
    """(metres, entry, place) for every entry and place ([kind, longitude, latitude, ...]) of one kind this close, nearest first."""
    box = {}
    for p in places: box.setdefault(cell(*p[:3]), []).append(p)
    return sorted(((d, e, p) for e in book for a in (-1, 0, 1) for b in (-1, 0, 1) for p in box.get(cell(*e[:3], a, b), ()) if (d := metres(e, p)) <= near), key=lambda m: m[0])


def apply(rows, book, day):
    """Tag the places the register vouches for; returns how many."""
    ours, used = [r for r in rows if r[0] in CLASS], set()
    for r in ours:
        if len(r) > 4: r[4].pop('_nv', None)
    for _, e, r in pairs([e for e in book if not e[4]], [r for r in ours if (r[4] if len(r) > 4 else {}).get('access') not in SHUT | {'customers'}], NEAR):
        if id(e) in used or id(r) in used: continue
        used |= {id(e), id(r)}
        while len(r) < 5: r.append({})
        r[4]['_nv'] = day; r[3] = r[3] or e[3]
    return len(used) // 2


def copies():
    """Note which entries OpenStreetMap has at the very same point."""
    import pyarrow.fs as pf, shapely, near_names as N
    N.REL = max(f.base_name for f in N.FS.get_file_info(pf.FileSelector(N.TOP))); book = json.load(open(BOOK)); kind = {c: k for k, c in CLASS.items()}
    drawn = N.table('theme=base/type=infrastructure', ['class', 'geometry'], N.b('class').isin([*kind]), (10.5, 55, 24.5, 69.5)).to_pylist()
    same = {id(e) for _, e, _ in pairs(book['places'], [[kind[r['class']], p.x, p.y] for r in drawn for p in [shapely.from_wkb(r['geometry']).centroid]], SAME)}
    for e in book['places']: e[4] = int(id(e) in same)
    with open(BOOK, 'w') as f: f.write(json.dumps({'t': book['t']})[:-1] + ', "places": [\n' + ',\n'.join(json.dumps(e, ensure_ascii=False) for e in book['places']) + '\n]}\n')
    print(len(same), 'of', len(book['places']), 'are on the map at the very same point')


def main():
    book = json.load(open(BOOK)); files, before = {}, {}
    for f in glob.glob(os.path.join(ROOT, 'base/t/*.json')):
        before[f] = open(f).read(); files[f] = json.loads(before[f])
    n = apply([r for rows in files.values() for r in rows], book['places'], book['t'])
    for f, rows in files.items():
        out = json.dumps(rows, ensure_ascii=False, separators=(',', ':'))
        if out != before[f]: open(f, 'w').write(out)
    print(n, 'of our toilets, viewpoints and water points are in the register, which has', len(book['places']))


def selftest():
    rows = [['wc', 18, 60, ''], ['wc', 18, 60.0003, '', {'fee': 'no'}], ['view', 18, 60, ''], ['wc', 18, 61, '', {'access': 'private'}], ['water', 18, 62, '', {'_nv': '2025-01-01'}], ['view', 18, 63, 'Our name', {}], ['wc', 18, 64, '']]
    book = [['wc', 18, 60.0001, '', 0], ['view', 18, 60.0004, 'Berget', 0], ['wc', 18, 61, '', 0], ['water', 18, 62.001, '', 0], ['view', 18, 63, 'Theirs', 0], ['wc', 18, 64, '', 1]]
    for _ in 1, 2:
        assert apply(rows, book, '2026-12-28') == 3, rows
        assert [i for i, r in enumerate(rows) if len(r) > 4 and '_nv' in r[4]] == [0, 2, 5] and rows[2][3] == 'Berget' and rows[5][3] == 'Our name', rows
    print('nature: self-test passes')


if __name__ == '__main__': selftest() if '--selftest' in sys.argv else copies() if '--copies' in sys.argv else main()
