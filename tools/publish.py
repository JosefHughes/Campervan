"""What travellers see: writes data/ from base/, and only places that are verified (Josef, 28 December 2026: "at least two sources that themselves
don't ask something like 'so you own this spot, verify it'. No other places should be visible or used by features such as planning routes until they
are verified"). base/t/ holds every place we know of, with all its tags; nothing in the app, on the public pages or in a trip reads it.

A place is verified when two of these sources agree that it is there and is what we say, or when a person has checked it on the spot:
  map     OpenStreetMap has it (the base map, or tools/mapped.py found it drawn there too). However many copies, one source.
  site    its own website, read in the last year, names it and, for a place to sleep, says that a traveller's own van may stay (_site, and the words in _sq, tools/web_check.py; or read by hand, _list.own).
  town    its municipality or tourist board lists it on its own page (_list, tools/listed.py; its `also` is the date the other of the two was read), or the tourist boards' national database has it (_vs, tools/visitsweden.py), read in the last year.
  reg     an official register has it: of campsites (_reg), or of what stands in Sweden's nature reserves (_nv, tools/nature.py), read in the last two years.
  road    the road authority's register (_nvdb, _trv) or the scenic routes' own page about the stop (_tour) has it.
  person  somebody stood there and noted the day on OpenStreetMap (check_date, survey:date), in the last two years. Enough by itself, except where one day's
          date sits on more than 20 places of a kind in one square of a degree: that is an import, not a visit.
A business directory (Overture's places: src 'ov') is no source at all: anybody can enter a place there, and it asks the owner to claim it.
Each published place carries _ok: {by: its sources, t: the newest date among them}.

What a published place says about others must be verified as well: the toilet nearby (_wc) is worked out again from published toilets, and "near a beach" and
playgrounds (_scenic, _kid), known from one source only, stay in base/.
A campsite with showers has toilets too, also where nobody wrote it down: of 1,191 published campsites where both are known, 1,190 have them, and so had
all 17 of the others whose own pages told (28 December 2026). It gets toilets=yes with _wcs: 1, and the app says why. A motorhome place does not: its showers may be a pool's.
Writes data/t, data/index.json, data/sleep.json, data/ov.json and data/ov/. tools/clean_places.py calls it last; --check fails when data/ is not what base/ gives.
Usage: python3 tools/publish.py [--check | --selftest]"""
import collections, datetime, glob, json, math, os, re, sys
from stays import tents
from toilets import near_toilet

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE, DATA = os.path.join(ROOT, 'base/t'), os.path.join(ROOT, 'data')
SLEEP, IMPORT, HIDE = ('camp', 'mh', 'rest'), 20, ('_scenic', '_kid', '_osm', '_site', '_sq', '_vs', '_nv', '_wc')
YEAR, KINDS = 365, ('map', 'site', 'town', 'club', 'reg', 'road', 'person')
pack = lambda x: json.dumps(x, ensure_ascii=False, separators=(',', ':'))
# Named for the huts, yurts or cottages it lets, and nothing on the map says a van or tent may stay: real, but not a night for a traveller. A town's list of places for vans settles it.
HUTS = re.compile(r"\b(yurts?|lodges?|glamping|pods|tree ?houses?|cabins?|bungalows?|chalets?|holiday homes?|cottages?|huts|shelter(?:s|plads)?|tipis?|gîtes?|cabanes?|hytter|stugby|ferienwohnung(en)?|ferienhaus|ferienhäuser|apartments?)\b", re.I)
VANS = re.compile(r"c[aà]mping|campsite|campground|caravan|touring|motorhome|kamp|kemp|\bcamp\b|\bcl\b|stellpl|ställpl|bobil|\baire|camper|zelt|husbil|(?<!home )park\b", re.I)
SHOWER = re.compile(r'(yes|y|hot|warm|customers?)\b|[\d.]+ ?(€|[A-Z]{3})')  # a building's shower, not one outdoors or cold
tags = lambda r: r[4] if len(r) > 4 and isinstance(r[4], dict) else {}
checked = lambda g: max(g.get('check_date') or '', g.get('survey:date') or '')


def sources(r, today, imported=()):
    """{source: date it was read, '' when it has none} of everything that vouches for a place."""
    g, src = tags(r), r[5] if len(r) > 5 else 'osm'; fresh = lambda d, days: bool(d) and (today - datetime.timedelta(days=days)).isoformat()[:len(d)] <= d
    out = {}
    if src in ('osm', 'osmx') or g.get('_osm'): out['map'] = g.get('_ed') or g.get('_osm') or ''
    if fresh(g.get('_site'), YEAR) and not g.get('_gone') and (r[0] not in SLEEP or g.get('_sq') and vans(g)): out['site'] = g['_site']
    l = g.get('_list') or {}
    for d, own in (l.get('t'), l.get('own')), (l.get('also'), not l.get('own')):
        if fresh(d, YEAR): out['site' if own else 'town'] = d
    if fresh(g.get('_vs'), YEAR): out['town'] = max(out.get('town', ''), g['_vs'])
    if fresh((g.get('_reg') or {}).get('t'), 2 * YEAR): out['reg'] = g['_reg']['t']
    if fresh(g.get('_nv'), 2 * YEAR): out['reg'] = max(out.get('reg', ''), g['_nv'])
    for t in ('_nvdb', '_tour', '_trv'):
        if fresh((g.get(t) or {}).get('t'), YEAR): out['road'] = max(out.get('road', ''), g[t]['t'])
    if fresh(checked(g), 2 * YEAR) and (r[0], checked(g), math.floor(r[2]), math.floor(r[1])) not in imported: out['person'] = checked(g)
    return out


def vans(g): return not tents(g['_sq']) or not re.search('shelter', g['_sq'], re.I) and g.get('caravans') == 'no' or any(g.get(k) in ('yes', 'designated') for k in ('caravans', 'motorhome'))   # a website that speaks of tents only says nothing about a van; where the map says "tents only" too, that is what travellers read


def shut(r): return tags(r).get('access') in ('private', 'no', 'members') or tags(r).get('tents') == tags(r).get('caravans') == 'no' and tags(r).get('motorhome') not in ('yes', 'designated')   # the map says nobody may stay, or only in its huts


def huts(r): return bool(HUTS.search(r[3] or '')) and not VANS.search(r[3]) and not any(tags(r).get(k) in ('yes', 'designated') for k in ('caravans', 'motorhome', 'tents'))


def named(r, by): return {'club' if k == 'town' and tags(r).get('_list', {}).get('club') and '_vs' not in tags(r) else k for k in by}   # who the page thanks for it: an association's list counts like a town's, and is called what it is


def verified(by): return len(by) >= 2 or 'person' in by


def by_showers(r): return r[0] == 'camp' and 'toilets' not in r[4] and '_wc' not in r[4] and bool(SHOWER.match(r[4].get('shower') or ''))


def publish(tiles, today):
    """{tile: its verified rows, as travellers get them} from {tile: every row}."""
    same_day = collections.Counter((r[0], checked(tags(r)), math.floor(r[2]), math.floor(r[1])) for rows in tiles.values() for r in rows if checked(tags(r)))
    imported, out = {k for k, n in same_day.items() if n > IMPORT}, {}
    for tile, rows in tiles.items():
        keep, at = [], set()
        for r in rows:
            by = sources(r, today, imported)
            if r[0] == 'dump' and 'at' in tags(r): continue   # a campsite's own emptying point stands or falls with the campsite
            if not verified(by): continue
            if r[0] in ('camp', 'mh') and 'town' not in by and (huts(r) or shut(r)): continue
            if r[0] == 'view' and re.search(r'\b20\d\d\b', r[3] or ''): continue   # an event's or award's page, not a viewpoint's
            at.add((r[1], r[2])); g = {k: v for k, v in tags(r).items() if k not in HIDE}
            g['_ok'] = {'by': [k for k in KINDS if k in named(r, by)], 't': max(by.values())}
            keep.append([*r[:4], g, *(r[5:] or ['osm'])])
        keep += [r for r in rows if r[0] == 'dump' and 'at' in tags(r) and (r[1], r[2]) in at]
        if keep: out[tile] = keep
    toilet = near_toilet(r for rows in out.values() for r in rows)
    for rows in out.values():
        for r in rows:
            if r[0] in SLEEP and (m := toilet(r)) is not None: r[4]['_wc'] = m
            if by_showers(r): r[4].update(toilets='yes', _wcs=1)
    return out


def files(shown, idx):
    """{path under data/: content} of everything made from the published rows."""
    view = lambda r: (r[4].get('_view') or {}).get('s', 0)
    sleep = [[r[0], round(r[1], 3), round(r[2], 3), r[6] if len(r) > 6 else 0] + ([view(r)] if view(r) >= 50 else []) for rows in shown.values() for r in rows if r[0] in SLEEP]
    return {**{f't/{tile}.json': pack(rows) for tile, rows in shown.items()}, 'sleep.json': pack(sleep),
            'index.json': pack({**idx, 'tiles': {tile: dict(collections.Counter(r[0] for r in rows)) for tile, rows in shown.items()}})}


def main(check=False, day=None):
    old = json.load(open(DATA + '/index.json')); day = day or (old.get('published') if check else None) or datetime.date.today().isoformat()
    tiles = {os.path.basename(f)[:-5]: json.load(open(f)) for f in sorted(glob.glob(BASE + '/*.json'))}
    shown = publish(tiles, datetime.date.fromisoformat(day)); new = files(shown, {**old, 'published': day}); had = {'t/' + os.path.basename(f) for f in glob.glob(DATA + '/t/*.json')}
    if check:
        read = lambda f: open(os.path.join(DATA, f)).read() if os.path.exists(os.path.join(DATA, f)) else ''
        bad = [f for f, x in new.items() if read(f) != x] + sorted(had - set(new))
        print('\n'.join(['data/ is not what base/ gives, run python3 tools/publish.py:', *bad[:20]]) if bad else f'published: {sum(map(len, shown.values()))} verified places of {sum(map(len, tiles.values()))} known'); return not bad
    os.makedirs(DATA + '/t', exist_ok=True)
    for f in had - set(new): os.remove(os.path.join(DATA, f))
    for f, x in new.items():
        with open(os.path.join(DATA, f), 'w') as o: o.write(x)
    __import__('overview').write(DATA); count(tiles, shown); return True


def count(tiles, shown):
    n = lambda t, rows: collections.Counter(r[0] for rs in rows.values() for r in rs)[t]
    for t in sorted({r[0] for rs in tiles.values() for r in rs}): print(f'{t}: {n(t, shown)} of {n(t, tiles)}')
    print(collections.Counter('+'.join(r[4]['_ok']['by']) for rs in shown.values() for r in rs if '_ok' in tags(r)).most_common())


def selftest():
    assert huts(['camp', 0, 0, 'Dartmoor Yurt Holidays', {}]) and huts(['mh', 0, 0, 'Flamborough Holiday Homes', {}]) and huts(['camp', 0, 0, 'Handbjerg Marina Shelters', {}]) and not huts(['camp', 0, 0, 'Camping & Bungalows Alpha', {}]) and not huts(['camp', 0, 0, 'Hill Lodge', {'tents': 'yes'}]) and not huts(['camp', 0, 0, 'Kemp pod Císařem', {}])
    SITE = {'_site': '2026-12-24', '_sq': 'Tents and caravans welcome'}; today = datetime.date(2026, 12, 28); by = lambda g, src='osm', t='camp': sources([t, 18, 60, 'X', g, src], today); ok = lambda *a: verified(by(*a))
    assert not ok({}) and not ok({}, 'ov') and not ok({**SITE}, 'ov') and not ok({'website': 'https://x.se'})
    assert ok({**SITE}) and ok({**SITE, '_osm': '2024-01-01'}, 'ov') and not ok({**SITE, '_site': '2025-11-24'}) and not ok({**SITE, '_gone': '2026-12-25'})
    assert not ok({'_site': '2026-12-24'}) and ok({'_site': '2026-12-24'}, 'osm', 'view') and shut(['camp', 0, 0, 'X', {'access': 'private'}]) and shut(['camp', 0, 0, 'X', {'tents': 'no', 'caravans': 'no'}]) and not shut(['mh', 0, 0, 'X', {'tents': 'no', 'caravans': 'no', 'motorhome': 'yes'}]) and not shut(['camp', 0, 0, 'X', {}])
    who = lambda **g: named([0, 0, 0, '', g], {'map': 1, 'town': 1}); assert who(_list={'club': 1}) == {'map', 'club'} and who(_list={}) == {'map', 'town'} == who(_list={'club': 1}, _vs='2026-12-28')
    only = {**SITE, '_sq': 'Six tent pitches'}; assert not ok(only) and ok({**only, 'caravans': 'yes'}) and ok({**only, 'caravans': 'no'}) and not ok({'_site': '2026-12-24', '_sq': 'Plads til to telte ved de 2 sheltere', 'caravans': 'no'})
    town = {'_list': {'t': '2026-12-24'}}; assert ok(town) and not ok(town, 'list') and ok({**town, **SITE}, 'list') and not ok({'_list': {'t': '2026-12-24', 'own': 1}, **SITE}, 'ov')
    also = lambda **l: ok({'_list': {'t': '2026-12-24', **l}}, 'list'); assert also(also='2026-12-28') and also(also='2026-12-28', own=1) and not also(also='2025-12-01') and not also(own=1)
    assert ok({'_vs': '2026-12-28'}) and not ok({'_vs': '2025-12-01'}) and not ok({**town, '_vs': '2026-12-28'}, 'list') and ok({'_vs': '2026-12-28', **SITE}, 'ov')
    assert ok({'_reg': {'t': '2025-12-24'}}) and not ok({'_reg': {'t': '2025-12-24'}}, 'reg') and ok({'_nvdb': {'t': '2026-12-24'}}, 'osmx', 'rest')
    assert ok({'_nv': '2026-12-28'}, 'osm', 'wc') and not ok({'_nv': '2024-12-01'}, 'osm', 'wc')
    assert ok({'_trv': {'t': '2026-10-31'}, '_osm': '2020-01-01'}, 'trv', 'rest') and not ok({'_trv': {'t': '2026-10-31'}}, 'trv', 'rest')
    assert ok({'check_date': '2025-06-01'}) and ok({'survey:date': '2025-01'}, 'osm', 'wc') and not ok({'check_date': '2024-06-01'}) and ok({'check_date': '2024-12-28'})
    camp = lambda t='camp', **g: by_showers([t, 18, 60, 'X', g]); assert camp(shower='yes') and camp(shower='0.50 EUR') and not any((camp(), camp(shower='no'), camp(shower='outdoor'), camp(shower='yes', toilets='no'), camp(shower='yes', _wc=40), camp('mh', shower='yes')))
    rows = [['camp', 18.1, 60.1, 'A', {**SITE, '_wc': 40, '_scenic': 'near a beach'}, 'osm', 50], ['dump', 18.1, 60.1, 'A', {'at': 'A'}], ['camp', 18.2, 60.2, 'B', {}, 'osm', 50], ['dump', 18.2, 60.2, 'B', {'at': 'B'}],
            ['wc', 18.1, 60.1004, ''], ['wc', 18.1, 60.1009, '', {'check_date': '2026-05-01'}]] + [['water', 18.3, 60.3 + i / 1e4, '', {'check_date': '2026-01'}] for i in range(IMPORT + 1)]
    out = publish({'60_18': rows, '61_18': [['view', 18, 61, 'V']]}, today); assert list(out) == ['60_18'] and [r[0] for r in out['60_18']] == ['camp', 'wc', 'dump'], out
    a = out['60_18'][0]; assert a[4]['_ok'] == {'by': ['map', 'site'], 't': '2026-12-24'} and a[4]['_wc'] == 100 and '_scenic' not in a[4] and '_scenic' in rows[0][4]
    print('publish: self-test passes')


if __name__ == '__main__': selftest() if '--selftest' in sys.argv else sys.exit(not main('--check' in sys.argv))
