"""Sweden's campsites and motorhome places in the national tourism database: the second source that gets about a hundred of them published.
tools/visitsweden.json holds what Visit Sweden's open API (data.visitsweden.com, where the regions' and towns' tourist boards keep their places; open data
without licence restrictions, corporate.visitsweden.com/nationellt-api) gave on its date t for schema.org/Campground, plus its other places named ställplats:
[entry, name, latitude, longitude, our name for it when the two differ ('' = ours has none, null = looked up, not the same place), 1 when ours should take
this name]. Left out: entries without a position, canoeists' camps (Lägerplats), glamping, and motorhome parking that doesn't speak of a night. Read again within a year:
https://data.visitsweden.com/store/search?type=solr&query=public:true+AND+metadata.object.uri:http%5C%3A%2F%2Fschema.org%2FCampground&limit=16&offset=0&sort=created+asc&rdfFormat=application/ld%2Bjson
Each vouches for the nearest campsite or motorhome place within 500 m under the same name (an unnamed one within 200 m, which gets the name): tag _vs, the
date read. A place we don't have is not added. Safe to run again. Run after tools/listed.py and before near_names.py and clean_places.py.
Usage: python3 tools/visitsweden.py [--selftest]"""
import glob, json, math, os, sys
from camp_areas import same
from toilets import metres

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NEAR, BARE = 500, 200


def apply(rows, places, day):
    """Tag the places the database vouches for; returns how many."""
    n, box = 0, {}
    for r in rows:
        if r[0] in ('camp', 'mh'):
            r[4].pop('_vs', None); box.setdefault((math.floor(r[2] * 50), math.floor(r[1] * 50)), []).append(r)
    for _, name, lat, lon, *ours in places:
        if ours and ours[0] is None: continue
        agrees = lambda r: r[3] in (ours[0], name) if ours else same(name, '', r)
        y, x = math.floor(lat * 50), math.floor(lon * 50)
        near = [(metres((None, lon, lat), r), r) for a in (-1, 0, 1) for b in (-1, 0, 1) for r in box.get((y + a, x + b), ())]
        d, r = min(((d, r) for d, r in near if d <= (NEAR if r[3] else BARE) and agrees(r)), key=lambda m: m[0], default=(0, None))
        if not r: continue
        if r[3] != name and (not r[3] or ours[1:]):
            r[3] = name
            for t in ('_near', '_at', '_way'): r[4].pop(t, None)
        n += '_vs' not in r[4]; r[4]['_vs'] = day
    return n


def main():
    book = json.load(open(os.path.join(ROOT, 'tools/visitsweden.json'))); files, before = {}, {}
    for f in glob.glob(os.path.join(ROOT, 'base/t/*.json')):
        before[f] = open(f).read(); files[f] = json.loads(before[f])
    n = apply([r for rows in files.values() for r in rows], book['places'], book['t'])
    for f, rows in files.items():
        out = json.dumps(rows, ensure_ascii=False, separators=(',', ':'))
        if out != before[f]: open(f, 'w').write(out)
    print(n, 'of our places are in the national tourism database, which has', len(book['places']))


def selftest():
    rows = [['camp', 18, 60, 'Bergets Camping & Stugor', {}], ['camp', 18, 60.001, 'Bergets Camping', {}], ['mh', 18, 61, '', {'_at': 'E4'}], ['mh', 18, 62, 'Södra strand', {}], ['camp', 18, 63, 'Abbas', {}], ['camp', 18, 64, 'Dalens camping', {'_vs': '2025-01-01'}], ['wc', 18, 60, '']]
    places = [['1', 'Bergets camping', 60.0009, 18], ['2', 'Hamnens ställplats', 61.001, 18, ''], ['3', 'Södra Allén', 62, 18, None], ['4', 'Nya Campingen', 63.001, 18, 'Abbas', 1], ['5', 'Dalens camping', 64.006, 18]]
    for _ in 1, 2:
        assert apply(rows, places, '2026-12-28') == 3, rows
        assert [r[3] for r in rows if len(r) > 4 and '_vs' in r[4]] == ['Bergets Camping', 'Hamnens ställplats', 'Nya Campingen'] and rows[2][4] == {'_vs': '2026-12-28'}, rows
    print('visitsweden: self-test passes')


if __name__ == '__main__': selftest() if '--selftest' in sys.argv else main()
