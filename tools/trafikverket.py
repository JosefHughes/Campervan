"""Sweden's rest areas as the road authority lists them: the second source that gets them, their toilets and their emptying points published.
tools/trafikverket.json is Trafikverket's open data (object type Parking, CC0) as fetched on its date t, read on vagsakerhet.com/rastplatser, which
prints it with every position: 318 rest areas, each [name, municipality, latitude, longitude, codes, drawn]. All have toilets and tables. Codes:
D a cassette can be emptied (Trafikverket: "bara avsedda för lösa latriner"), x its toilets can't be counted on (shut until further notice, a café's or a petrol
station's), S they are open 1 April to 31 October only, shut: closed. drawn: the last edit of a car park within 60 m or a public toilet within 150 m on
OpenStreetMap, '' for none, written by --drawn.
Each takes the nearest mapped rest area within 150 m, which gets _trv {t, has: the tags that came from it, wc: [first, last day the toilets are closed], q: the
words on it} and, unless its name holds the authority's, that one. One the map does not have is added (source 'trv', with _osm when drawn). Toilets and emptying points within 100 m of one
that has them get _trv too, but no toilet that shuts for winter: a toilet's own page has no line for that. Closed ones vouch for nothing. Safe to run again: it first takes back what it gave.
Run after tools/rest_areas.py and before near_names.py and clean_places.py; views.py and noise.py for new ones.
Usage: python3 tools/trafikverket.py [--drawn | --selftest]   (--drawn needs pyarrow and shapely, 10 seconds)"""
import glob, json, math, os, sys
from toilets import SHUT, metres

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BOOK, NEAR, THING = os.path.join(ROOT, 'tools/trafikverket.json'), 150, 100
SEASON = {'wc': [1101, 331], 'q': 'Toalettbyggnaden är öppen mellan 1 april till 31 oktober.'}
at = lambda e: (None, e[3], e[2])


def back(rows):
    """The rows without anything a run before gave them, and {(longitude, latitude, name): a row it added} to keep their view and noise."""
    keep, had = [], {}
    for r in rows:
        g = r[4] if len(r) > 4 and isinstance(r[4], dict) else {}; old = g.pop('_trv', None)
        for k in (old or {}).get('has', ()): g.pop(k, None)
        if len(r) > 5 and r[5] == 'trv': had[tuple(r[1:4])] = r
        else: keep.append(r)
    return keep, had


def apply(rows, areas, day, had={}):
    """Write what the authority says into every known place (rows); returns the rest areas to add."""
    rest = [r for r in rows if r[0] == 'rest']; here = {}; taken = set(); new = []
    pairs = sorted((metres(at(e), r), i, j) for i, e in enumerate(areas) for j, r in enumerate(rest) if abs(r[2] - e[2]) < .002 and abs(r[1] - e[3]) < .004)
    for d, i, j in pairs:
        if d <= NEAR and i not in here and j not in taken: here[i] = rest[j]; taken.add(j)
    for i, (name, _, lat, lon, codes, drawn) in enumerate(areas):
        if 'shut' in codes: continue
        r = here.get(i)
        if not r:
            spot = round(lon, 4), round(lat, 4), f'Rastplats {name}'; r = had.get(spot) or ['rest', *spot, {}, 'trv', 27]; r[4].pop('_osm', None); new.append(r)
            if drawn: r[4]['_osm'] = drawn
        g = r[4]
        if name.lower()[:5] not in r[3].lower():   # the name on the authority's own sign
            r[3] = f'Rastplats {name}'
            for t in ('_near', '_at', '_way'): g.pop(t, None)
        has = [t for t, yes in (('toilets', 'x' not in codes), ('sanitary_dump_station', 'D' in codes)) if yes and g.get(t) in (None, 'no')]
        g.update(dict.fromkeys(has, 'yes')); g['_pub'] = 'SE'; g['_trv'] = {'t': day, 'has': has, **(SEASON if 'S' in codes else {})}
    box = {}
    for e in areas: box.setdefault((math.floor(e[2] * 100), math.floor(e[3] * 100)), []).append(e)
    for r in rows:
        if r[0] not in ('wc', 'dump'): continue
        y, x = math.floor(r[2] * 100), math.floor(r[1] * 100)
        e = min((e for a in (-1, 0, 1) for b in (-1, 0, 1) for e in box.get((y + a, x + b), ())), key=lambda e: metres(at(e), r), default=None)
        if not e or metres(at(e), r) > THING or 'shut' in e[4] or ({'x', 'S'} & set(e[4]) if r[0] == 'wc' else 'D' not in e[4]): continue
        while len(r) < 5: r.append({})
        if r[4].get('access') not in SHUT | {'customers'} and 'at' not in r[4]: r[4]['_trv'] = {'t': day}
    return new


def drawn():
    """Look every rest area up on OpenStreetMap (Overture Maps) and note when the car park or toilet there was last edited."""
    import pyarrow.fs as pf, near_names as N, rest_areas as R
    N.REL = max(f.base_name for f in N.FS.get_file_info(pf.FileSelector(N.TOP))); book = json.load(open(BOOK))
    found = R.nearest([['rest', e[3], e[2]] for e in book['areas']], 'theme=base/type=infrastructure', ['class', 'source_tags', 'sources'], N.b('class').isin(['parking', 'toilets']))
    for e, near in zip(book['areas'], found):
        e[5] = max(((x['sources'][0]['update_time'] or '')[:10] for d, x in near if d <= (60 if x['class'] == 'parking' else NEAR) and x['sources'][0]['dataset'] == 'OpenStreetMap'
                    and dict(x['source_tags'] or []).get('access') not in SHUT | {'customers'}), default='')
    with open(BOOK, 'w') as f: f.write(json.dumps({'t': book['t']})[:-1] + ', "areas": [\n' + ',\n'.join(json.dumps(e, ensure_ascii=False) for e in book['areas']) + '\n]}\n')
    print(sum(bool(e[5]) for e in book['areas']), 'of', len(book['areas']), 'are drawn on the map')


def main():
    book = json.load(open(BOOK)); files, before, had = {}, {}, {}
    for f in glob.glob(os.path.join(ROOT, 'base/t/*.json')):
        before[f] = open(f).read(); files[f], old = back(json.loads(before[f])); had.update(old)
    new = apply([r for rows in files.values() for r in rows], book['areas'], book['t'], had)
    for r in new: files[os.path.join(ROOT, 'base/t', f'{math.floor(r[2])}_{math.floor(r[1])}.json')].append(r)
    for f, rows in files.items():
        out = json.dumps(rows, ensure_ascii=False, separators=(',', ':'))
        if out != before[f]: open(f, 'w').write(out)
    n = lambda t: sum(r[0] == t and '_trv' in (r[4] if len(r) > 4 else {}) for rows in files.values() for r in rows)
    print(n('rest'), 'rest areas on the road authority\'s list,', len(new), 'of them new;', n('wc'), 'toilets,', n('dump'), 'emptying points')


def selftest():
    rows = [['rest', 18, 60, '', {'toilets': 'no', '_at': 'E4'}, 'osmx', 6], ['rest', 18, 60.001, 'Berget', {'toilets': 'yes'}, 'osmx', 27], ['wc', 18, 60.0002, ''], ['wc', 18, 60.0003, '', {'access': 'customers'}],
            ['dump', 18, 60.0002, '', {}, 'osmx'], ['wc', 18.5, 60, ''], ['rest', 18.5, 60, '', {}, 'osmx', 6]]
    areas = [['Dalen S', 'A', 60.0001, 18, 'D', ''], ['Berget', 'A', 60.0011, 18, 'S', ''], ['Ny', 'B', 61, 18, 'x', '2026-05-01'], ['Stängd', 'B', 60, 18.5, 'Dshut', '2026-05-01'], ['Odrawn', 'C', 62, 18, '', '']]
    for _ in 1, 2:
        rows, had = back(rows); new = apply(rows, areas, '2026-10-31', had); a, b = rows[:2]
        assert a[3:5] == ['Rastplats Dalen S', {'toilets': 'yes', 'sanitary_dump_station': 'yes', '_pub': 'SE', '_trv': {'t': '2026-10-31', 'has': ['toilets', 'sanitary_dump_station']}}] or _ == 2, a
        assert b[3] == 'Berget' and b[4]['_trv']['wc'] == [1101, 331] and b[4]['_trv']['has'] == [] and [len(r) > 4 and '_trv' in r[4] for r in rows[2:]] == [True, False, True, False, False]
        assert [(r[3], r[4].get('_osm'), r[4].get('toilets'), r[5]) for r in new] == [('Rastplats Ny', '2026-05-01', None, 'trv'), ('Rastplats Odrawn', None, 'yes', 'trv')], new
        new[0][4]['_view'] = {'s': 3}; rows += new
    assert back(rows)[1][18, 61, 'Rastplats Ny'][4]['_view'] == {'s': 3}
    print('trafikverket: self-test passes')


if __name__ == '__main__': selftest() if '--selftest' in sys.argv else drawn() if '--drawn' in sys.argv else main()
