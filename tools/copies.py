"""One campsite on the map at two points: the same name and the same website, more than 300 m apart, so one of them sends a van to the
wrong place. Finds which one is real and writes the pairs to tools/copies.json, which clean_places.py uses like its hand list SAME.
A point is the real one when only it
- lies on a campsite drawn in OpenStreetMap with that name or website, or was mapped there by a person itself ('drawn'), or
- lies in the area of the postcode in the campsite's own address: the third nearest of all places there with that postcode is under 3 km
  away, and over 10 km for the other ('postcode').
Entries with a page each on one site, or whose addresses are different places, are a chain's sites or namesakes and stay. So do pairs neither
sign settles: both kinds are printed, to be read by hand.

pip install pyarrow shapely, then: python3 tools/copies.py   (Overture Maps, about 4 minutes), then clean_places.py."""
import glob, json, math, os, re, unicodedata
from collections import defaultdict
from itertools import combinations
from clean_places import GUIDES, _src, _web, closed_to_vans, metres, telling

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'tools/copies.json')
fold = lambda s: ''.join(c for c in unicodedata.normalize('NFKD', s) if not unicodedata.combining(c))
words = lambda n: {fold(w) for w in telling(n)} - {'campsite', 'campingpark', 'resort'}
host = lambda w: (w or '').lower().split('//')[-1].removeprefix('www.').split('/')[0]
page = lambda r: re.sub(r'(^|/)(index\.\w+|home(\.\w+)?|\w\w)$', '', re.split(r'[?#]', _web(r).partition('/')[2])[0].rstrip('/'))   # the front page in any language is ''


def pairs(rows):
    """Entries of one name and one website over 300 m apart. A site that is not one place's own (GUIDES) proves nothing."""
    by = defaultdict(list)
    for r in rows:
        h = _web(r).split('/')[0]
        if r[0] in ('camp', 'mh') and h and r[3] and not GUIDES.search(h) and (n := words(r[3])): by[h, frozenset(n)].append(r)
    return [(a, b) for rs in by.values() if len(rs) < 5 for a, b in combinations(rs, 2) if metres(a, b) > 300 and (page(a) == page(b) or not page(a) or not page(b))]


def code(d):
    """A place's country and postcode, the part of it many places share."""
    p, cc = re.sub(r'\s', '', (d.get('postcode') or '').upper()), d.get('country')
    p = re.sub(r'^[A-Z]{1,2}-?(?=\d+$)', '', p) if cc != 'GB' else p[:-3]
    return cc and len(p) > 1 and (cc, p[:{'IE': 3, 'NL': 4, 'PT': 4}.get(cc, 9)])


def fetch(ps):
    """The address of each entry, the campsites drawn in OpenStreetMap, and where the other places with those postcodes are."""
    import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as pf, shapely
    fs, top, F = pf.S3FileSystem(anonymous=True, region='us-west-2'), 'overturemaps-us-west-2/release/', pc.field
    rel = max(f.base_name for f in fs.get_file_info(pf.FileSelector(top)))
    get = lambda path: ds.dataset(f'{top}{rel}/{path}/', filesystem=fs, format='parquet')
    box = (F('bbox', 'xmin') > -25) & (F('bbox', 'xmin') < 45) & (F('bbox', 'ymin') > 34) & (F('bbox', 'ymin') < 72)
    at = {(round(r[1], 3), round(r[2], 3)): r for p in ps for r in p}; adr = defaultdict(list)
    for o in get('theme=places/type=place').to_table(columns=['names', 'addresses', 'bbox'], filter=box & F('basic_category').isin(['campground', 'rv_park'])).to_pylist():
        x, y = o['bbox']['xmin'], o['bbox']['ymin']; n = (o['names'] or {}).get('primary') or ''
        for k in {(round(x + a, 3), round(y + b, 3)) for a in (-.0004, 0, .0004) for b in (-.0004, 0, .0004)}:
            if k in at and metres(at[k], (0, x, y)) < 40 and words(n) == words(at[k][3]): adr[id(at[k])] += [d for d in o['addresses'] or [] if d not in adr[id(at[k])]]
    drawn = [(shapely.from_wkb(o['geometry']), words((o['names'] or {}).get('primary') or ''), host(dict(o['source_tags'] or []).get('website') or dict(o['source_tags'] or []).get('contact:website')))
             for o in get('theme=base/type=land_use').to_table(columns=['names', 'geometry', 'source_tags'], filter=box & F('class').isin(['camp_site', 'caravan_site'])).to_pylist()]
    want = {c for ds_ in adr.values() for d in ds_ if (c := code(d))}; post = defaultdict(list)
    for t in get('theme=places/type=place').scanner(columns={'a': F('addresses'), 'x': F('bbox', 'xmin'), 'y': F('bbox', 'ymin')}, filter=box).to_batches():
        t = t.filter(pc.greater(pc.fill_null(pc.list_value_length(t['a']), 0), 0))
        if not t.num_rows: continue
        a = pc.list_element(t['a'], 0)
        for cc, p, x, y in zip(*(v.to_pylist() for v in (pc.struct_field(a, 'country'), pc.struct_field(a, 'postcode'), t['x'], t['y']))):
            if p and (c := code({'country': cc, 'postcode': p})) in want: post[c].append((x, y))
    return adr, drawn, post


def settle(ps, adr, drawn, post):
    """(kept, dropped, why) for each pair a sign settles, and the rest."""
    import shapely
    tree = shapely.STRtree([g for g, _, _ in drawn]); done, left = [], []
    def on(r):
        if _src(r) in ('osm', 'osmx'): return True
        p = shapely.Point(r[1], r[2]); n = words(r[3])
        for i in tree.query(p.buffer(.006)):
            g, m, h = drawn[i]
            if g.distance(p) * 111320 < 300 and (h and h == _web(r).split('/')[0] or m and (m <= n or n <= m)): return True
    def far(r, codes):
        d = [sorted(metres(r, (0, *p)) for p in post[c])[2:3] for c in codes]
        return min((v[0] for v in d if v), default=None)
    street = lambda ds_: {w for d in ds_ for w in re.findall(r'\w{3,}|\d+', fold(f"{d.get('freeform') or ''}".lower()))} - {'camping', 'campsite', 'road', 'route', 'rue', 'via', 'chemin', 'chem', 'ctra', 'carretera', 'calle', 'farm', 'lane', 'the', 'des', 'les', 'del', 'strasse', 'str', 'avenue'}
    def two(a, b):
        """Whether their addresses are different places: no postcode and no word of the street in common."""
        A, B = adr[id(a)], adr[id(b)]; ca, cb = ({c for d in v if (c := code(d))} for v in (A, B)); sa, sb = street(A), street(B)
        return bool((ca or sa) and (cb or sb) and not ca & cb and not sa & sb)
    chain = {id(r) for p in ps if two(*p) for r in p}
    for a, b in ps:
        c = {c for r in (a, b) for d in adr[id(r)] if (c := code(d))}; apart = two(a, b) or id(a) in chain or id(b) in chain
        x, y = on(a), on(b); why = None
        if closed_to_vans(a) != closed_to_vans(b): pass
        elif bool(x) != bool(y): why = 'drawn'
        elif not x and c and (da := far(a, c)) is not None:
            db = far(b, c); x, y = da < 3000 and db > 10000, db < 3000 and da > 10000
            if x or y: why = 'postcode'
        if why and not apart: done.append((a, b, why) if x else (b, a, why))
        else: left.append((a, b, 'two addresses' if apart else 'drawn at both' if x and y else 'no sign'))
    return done, left


if __name__ == '__main__':
    rows = [r for f in sorted(glob.glob(os.path.join(ROOT, 'data/t/*.json'))) for r in json.load(open(f)) if r[0] in ('camp', 'mh')]
    ps = pairs(rows); done, left = settle(ps, *fetch(ps))
    old = json.load(open(OUT)) if os.path.exists(OUT) else []
    new = old + [[a[3], a[2], a[1], b[2], b[1], why] for a, b, why in done]
    open(OUT, 'w').write('[\n' + ',\n'.join(json.dumps(p, ensure_ascii=False) for p in new) + '\n]\n')
    for a, b, why in left: print(f'{why}: {round(metres(a, b))} m  {a[3]} {a[2]},{a[1]} | {b[3]} {b[2]},{b[1]}  {_web(a)}')
    print(len(ps), 'pairs,', len(done), 'settled,', len(left), 'left')
