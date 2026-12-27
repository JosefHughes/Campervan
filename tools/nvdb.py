"""What Norway's road authority says about its rest areas: is it closed for winter, and is there a toilet or water. From the
National Road Database (NVDB, Statens vegvesen, open licence NLOD), object types 39 rest area and 243 toilets.
--fetch reads the register into tools/nvdb.json. Without it, each mapped rest area within 60 m of a registered one gets
_nvdb: {t read, id, all: 1 when it is open or cleared all winter, cut: [first, last day closed, month * 100 + day, and 1 when the
register gives no dates: then the usual ones], wc: the same when only its toilets close, has: tags filled in below}.
- Toilets: yes when the register has one there and the map does not. No only when the register lists the area's tables or bins
  but no toilet, and the map knows of none either (hand count 26 Dec 2026: each source alone misses 2 to 6 in 100).
- Water and showers: the register's own yes, and its no for water, where the map says nothing.
The scenic routes' own pages (nasjonaleturistveger.no, tools/scenic.json, read by hand) go before the register and the map on
toilets: they print when a stop's toilets are open, which the register often leaves out. A rest area within 150 m of a stop gets
_tour: {t read, u page, q its words on toilets, wc: [first, last day closed], shut: month it reopens and oq: its words,
has: tags filled in}. A page that names no toilets means
there are none when the map knows of none either (27 Dec 2026: so at all 14 such stops the register or map answers). A campsite there
whose only toilet is the stop's gets its dates.
Run after tools/toilets.py and before tools/clean_places.py. Usage: python3 tools/nvdb.py [--fetch | --selftest].  Needs shapely."""
import collections, datetime, glob, json, math, os, re, sys, time, urllib.request
import shapely

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BOOK, STOPS, API = os.path.join(ROOT, 'tools/nvdb.json'), os.path.join(ROOT, 'tools/scenic.json'), 'https://nvdbapiles.atlas.vegvesen.no/vegobjekter/'
AREA, WC, STOP, USUAL = 60, 150, 150, [1015, 430, 1]   # USUAL: the middle of the 184 areas that do give dates
FOOT = re.compile(r'\bsykkel|syklende|vrimleplass|midlertidig stengt', re.I)   # not for vans, or shut for now
STAFF = re.compile(r'ikkje ope for publikum|på ferja', re.I)


def get(url):
    for i in range(6):
        try: return json.load(urllib.request.urlopen(urllib.request.Request(url, headers={'X-Client': 'rest-area-reader', 'Accept': 'application/json'}), timeout=60))
        except OSError as e: err = e; time.sleep(3 * i + 2)
    raise err


def objects(kind):
    url, seen = f'{API}{kind}?inkluder=egenskaper,geometri,relasjoner&srid=4326&antall=1000', []
    while (page := get(url))['objekter']: seen += page['objekter']; url = page['metadata']['neste']['href']
    return seen


def cut(says, a, b):
    """[first, last day closed] from the register's yes and its two 'MM-DD' dates."""
    day = lambda s: int(s[:2]) * 100 + int(s[3:5])
    return None if not says else [day(a), day(b)] if a and b else USUAL


def shape(wkt):
    """The register writes latitude first, with heights: longitude and latitude."""
    return shapely.transform(shapely.force_2d(shapely.from_wkt(wkt)), lambda c: c[:, ::-1])


def metres(g, lon, lat):
    """How far a shape lies from a place."""
    k = math.cos(math.radians(lat)) * 111320
    return shapely.transform(g, lambda c: (c - [lon, lat]) * [k, 111320]).distance(shapely.Point(0, 0))


def area(o, toilets):
    """One rest area as we keep it, or None when it is not for vans. toilets: every (id, shape, months closed or None, open to all)."""
    e = {x['navn']: x.get('verdi') for x in o['egenskaper']}; kids = {c['type']['id']: c.get('vegobjekter', []) for c in o.get('relasjoner', {}).get('barn', [])}
    winter, note = e.get('Vinterstengning'), f"{e.get('Navn')} {e.get('Tilleggsinformasjon')}"; dates = e.get('Helt vinterstengt, fra dato'), e.get('Helt vinterstengt, til dato')
    if FOOT.search(note): return None
    g = shape(o['geometri']['wkt']); at = g.centroid; wc = [t for t in toilets if t[0] in kids.get(243, []) or abs(t[1].y - at.y) < .01 and abs(t[1].x - at.x) < .03 and metres(t[1], at.x, at.y) < 1000 and metres(g, t[1].x, t[1].y) <= WC]
    says = {'n': e.get('Navn'), 'cut': cut(winter == 'Helt vinterstengt', *dates),
            'all': int(winter in ('Ikke vinterstengt', 'Vinterdrift av kjøreareal') and not any(dates) and not re.search('steng|delvis', note, re.I)),
            'wc': [t[2] or 0 for t in wc if t[3]], 'none': int(not wc and bool({27, 28} & set(kids)) and not {243, 110, -1} & set(kids)),   # 110 and -1: older or unnamed equipment
            'water': {'Ja': 'yes', 'Nei': 'no'}.get(e.get('Drikkevann')), 'shower': 'yes' if (e.get('Dusj') or '').startswith('Ja') else None}
    return {'id': o['id'], 'g': shapely.to_wkt(g.simplify(5e-5), rounding_precision=5), **{k: v for k, v in says.items() if v}}


def tell(g, a, read):
    """Write what a registered area says into a mapped rest area's tags."""
    for t in (g.pop('_nvdb', None) or {}).get('has', ()): g.pop(t, None)
    if not a: return
    wc = 'yes' if a.get('wc') else 'no' if a.get('none') and g.get('_wc') is None else None
    has = {k: v for k, v in (('toilets', wc if g.get('_wc') is None else None), ('drinking_water', a.get('water')), ('shower', a.get('shower'))) if v and k not in g}
    shut = a['wc'] if a.get('wc') and all(a['wc']) and not a.get('cut') else None   # one toilet that stays open is enough
    g.update(has); g['_nvdb'] = {'t': read, 'id': a['id'], **({'cut': a['cut']} if a.get('cut') else {'all': 1} if a.get('all') else {}), **({'wc': shut[0]} if shut else {}), **({'has': [*has]} if has else {})}


def tour(kind, g, s, read):
    """Write what a scenic route's page says about its stop (s, or None) into the tags of a place there."""
    if not s or kind != 'rest' and not (s.get('wc') and g.get('_wc') is not None and 'toilets' not in g): return
    has = {}
    if kind == 'rest':
        if s.get('q') and g.get('toilets') in (None, 'no'): has['toilets'] = 'yes'
        if not s.get('q') and g.get('_wc') is None and 'toilets' not in g: has['toilets'] = 'no'
        if s.get('dump') and 'sanitary_dump_station' not in g: has['sanitary_dump_station'] = s['dump']
    if has or s.get('q'): g.update(has); g['_tour'] = {'t': read, 'u': 'https://www.nasjonaleturistveger.no/en/routes/' + s['p'] + '/', **{k: s[k] for k in ('q', 'wc', 'shut', 'oq') if k in s}, **({'has': [*has]} if has else {})}


def fetch():
    toilets = []
    for o in objects(243):
        e = {x['navn']: x.get('verdi') for x in o['egenskaper']}
        toilets.append((o['id'], shape(o['geometri']['wkt']).centroid, cut(e.get('Vinterstengt') == 'Ja', e.get('Vinterstengt, fra dato'), e.get('Vinterstengt, til dato')), not STAFF.search(e.get('Tilleggsinformasjon') or '')))
    areas = [a for o in objects(39) if o.get('geometri') and (a := area(o, toilets))]
    if len(areas) < 800 or len(toilets) < 500: sys.exit(f'only {len(areas)} areas and {len(toilets)} toilets: register not read')
    with open(BOOK, 'w') as f: f.write(json.dumps({'t': datetime.date.today().isoformat()})[:-1] + ', "areas": [\n' + ',\n'.join(json.dumps(a, ensure_ascii=False) for a in areas) + '\n]}\n')
    print(len(areas), 'rest areas,', len(toilets), 'toilets')


def apply():
    book, trip = json.load(open(BOOK)), json.load(open(STOPS)); areas = [(a, shapely.from_wkt(a['g'])) for a in book['areas']]; tree, n = shapely.STRtree([g for _, g in areas]), collections.Counter()
    for f in glob.glob(os.path.join(ROOT, 'data/t/*.json')):
        old = open(f).read(); rows = json.loads(old)
        for r in rows:
            if r[0] not in ('rest', 'camp', 'mh') or len(r) < 5: continue
            for t in (r[4].pop('_tour', None) or {}).get('has', ()): r[4].pop(t, None)
            stop = min(((d, i) for i, s in enumerate(trip['stops']) if abs(s['at'][0] - r[2]) < .002 and (d := metres(shapely.Point(s['at'][::-1]), r[1], r[2])) <= STOP), default=None)
            if r[0] != 'rest': tour(r[0], r[4], stop and trip['stops'][stop[1]], trip['t']); n['tour'] += '_tour' in r[4]; continue
            near = [(d, areas[i][0]) for i in tree.query(shapely.Point(r[1], r[2]).buffer(.003)) if (d := metres(areas[i][1], r[1], r[2])) <= AREA]
            tell(r[4], min(near, key=lambda x: x[0], default=(0, None))[1], book['t'])
            tour('rest', r[4], stop and trip['stops'][stop[1]], trip['t']); n['tour'] += '_tour' in r[4]
            v = r[4].get('_nvdb')
            if v: n.update(['matched', *(k for k in ('all', 'cut', 'wc') if k in v), *(f'{k}={r[4][k]}' for k in v.get('has', ()))])
        new = json.dumps(rows, ensure_ascii=False, separators=(',', ':'))
        if new != json.dumps(json.loads(old), ensure_ascii=False, separators=(',', ':')): open(f, 'w').write(new)
    print(dict(n))


def selftest():
    prop = lambda **k: [{'navn': n.replace('_', ' '), 'verdi': v} for n, v in k.items()]
    obj = lambda kids, **k: {'id': 7, 'egenskaper': prop(**k), 'geometri': {'wkt': 'POLYGON ((60 10, 60 10.001, 60.0005 10.001, 60 10))'}, 'relasjoner': {'barn': [{'type': {'id': i}, 'vegobjekter': v} for i, v in kids.items()]}}
    wc = lambda c=None, ok=True, lat=60.0002: (5, shapely.Point(10.0005, lat), c, ok)
    shut = {'Vinterstengning': 'Helt vinterstengt', 'Helt_vinterstengt,_fra_dato': '10-15', 'Helt_vinterstengt,_til_dato': '05-01'}
    assert area(obj({28: [1]}, **shut), [])['cut'] == [1015, 501] and area(obj({}, Vinterstengning='Helt vinterstengt'), [])['cut'] == USUAL
    assert area(obj({}, Vinterstengning='Ikke vinterstengt'), [])['all'] and 'all' not in area(obj({}, Vinterstengning='Ikke vinterstengt', Tilleggsinformasjon='Stenges ved dårlig vær'), [])
    assert area(obj({}, Tilleggsinformasjon='Kun rasteplass for gående og syklende'), []) is None
    assert area(obj({28: [1]}), [])['none'] and 'none' not in area(obj({}), []) and 'none' not in area(obj({28: [1], 110: [2]}), [])
    assert area(obj({28: [1]}), [wc()])['wc'] == [0] and 'wc' not in area(obj({28: [1]}), [wc(lat=60.01)]) and area(obj({243: [5]}), [wc(lat=60.01)])['wc'] == [0]
    staff = area(obj({28: [1]}), [wc(ok=False)]); assert 'wc' not in staff and 'none' not in staff
    say = lambda g, a: (tell(g, {'id': 7, **a}, '2026-12-26'), g)[1]
    assert say({}, {'none': 1, 'water': 'no'})['_nvdb']['has'] == ['toilets', 'drinking_water'] and 'toilets' not in say({'_wc': 40}, {'none': 1}) and say({'toilets': 'yes'}, {'none': 1})['toilets'] == 'yes'
    assert say({}, {'wc': [[1015, 501]]})['_nvdb']['wc'] == [1015, 501] and 'wc' not in say({}, {'wc': [[1015, 501], 0]})['_nvdb']
    g = say({'fee': 'no'}, {'none': 1}); tell(g, None, ''); assert g == {'fee': 'no'}
    stop = lambda kind, g, **s: (tour(kind, g, {'p': 'a/b', **s}, '2026-12-27'), g)[1]
    g = stop('rest', {'toilets': 'no'}, q='Open.', wc=[1026, 504], dump='no'); assert g['toilets'] == 'yes' and g['_tour']['wc'] == [1026, 504] and g['sanitary_dump_station'] == 'no'
    assert stop('rest', {})['toilets'] == 'no' and stop('rest', {'_wc': 30}) == {'_wc': 30} and '_tour' not in stop('rest', {'toilets': 'yes'})
    assert stop('mh', {'_wc': 10}, q='Open.', wc=[1006, 504], dump='no')['_tour']['wc'] == [1006, 504] and stop('camp', {'toilets': 'yes', '_wc': 10}, q='Open.', wc=[1006, 504]) == {'toilets': 'yes', '_wc': 10}
    print('nvdb: self-test passes')


if __name__ == '__main__': selftest() if '--selftest' in sys.argv else fetch() if '--fetch' in sys.argv else apply()
