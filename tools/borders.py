"""Places whose country the app's simple outlines get wrong, checked against the exact borders of Overture Maps.
The outlines (Natural Earth 50m, tools/countries.py) are up to 2 km off at a border and leave out small islands, and the
country decides which overnight rules, currency and sights a traveller is shown. This writes the exceptions into
data/countries.json as fix: [country, lat, lon]; countryAt() in js/app.js reads them first. Run it after new places near a
border are added (about 1 minute, needs the network): pip install shapely pyarrow && python3 tools/borders.py [--check]"""
import json, os, subprocess, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = os.path.join(ROOT, 'data/countries.json')
RELEASE = '2026-12-16.0'
# Overture's country codes by the names the app uses. Codes not listed are skipped: no place of ours is there.
CODES = dict(SE='Sweden', NO='Norway', SJ='Norway', DK='Denmark', FI='Finland', AX='Åland', DE='Germany', NL='Netherlands', BE='Belgium', LU='Luxembourg',
             FR='France', ES='Spain', PT='Portugal', IT='Italy', CH='Switzerland', AT='Austria', LI='Liechtenstein', CZ='Czechia', PL='Poland', SK='Slovakia',
             HU='Hungary', SI='Slovenia', HR='Croatia', BA='Bosnia and Herz.', RS='Serbia', ME='Montenegro', XK='Kosovo', AL='Albania', MK='Macedonia', GR='Greece',
             BG='Bulgaria', RO='Romania', MD='Moldova', UA='Ukraine', BY='Belarus', LT='Lithuania', LV='Latvia', EE='Estonia', RU='Russia', TR='Turkey',
             GB='United Kingdom', IM='Isle of Man', JE='Jersey', GG='Guernsey', IE='Ireland', IS='Iceland', FO='Faeroe Is.', AD='Andorra', MC='Monaco',
             SM='San Marino', VA='Vatican', MT='Malta')
FAR = ('Russia', 'Ukraine')  # outside where our travellers go: left as the outlines have it, unless they name another country
NEAR = .05  # degrees: a place further than this from any land of these countries is left to the outlines


def borders():
    """Every piece of land of the countries above, as (name, shape)."""
    import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs, shapely
    s3 = fs.S3FileSystem(anonymous=True, region='us-west-2')
    d = ds.dataset(f'overturemaps-us-west-2/release/{RELEASE}/theme=divisions/type=division_area/', filesystem=s3)
    t = d.to_table(columns=['country', 'geometry'], filter=pc.field('subtype').isin(['country', 'dependency']) & (pc.field('class') == 'land') & pc.field('country').isin(list(CODES)))
    return [(CODES[c], p) for c, g in zip(t['country'].to_pylist(), t['geometry'].to_pylist()) for p in shapely.get_parts(shapely.from_wkb(g))]


def exact(rows, land):
    """The country each [_, lat, lon, _] stands in by the exact borders, '' where no land of ours is near."""
    import shapely
    pts = shapely.points([r[2] for r in rows], [r[1] for r in rows]); out = [''] * len(rows)
    for k, i in zip(*shapely.STRtree(pts).query([s for _, s in land], predicate='contains')): out[i] = land[k][0]
    rest = [i for i, c in enumerate(out) if not c]  # a pier, a lake, an islet
    bits = [(c, shapely.linestrings(xy[i:i + 65])) for c, s in land for xy in [shapely.get_coordinates(s.exterior)] for i in range(0, len(xy) - 1, 64)]  # short pieces of shore: a whole country is slow to measure to
    for i, k in zip(*shapely.STRtree([b for _, b in bits]).query_nearest(pts[rest], max_distance=NEAR, all_matches=False)): out[rest[i]] = bits[k][0]
    return out


def app(*args):
    return json.loads(subprocess.run(['node', os.path.join(ROOT, 'tools/country.js'), *args], check=True, capture_output=True, text=True).stdout)


def save(fix):
    t = json.load(open(OUT)); t.pop('fix', None)
    json.dump({**t, 'fix': fix}, open(OUT, 'w'), separators=(',', ':'), ensure_ascii=False)


def main():
    rows = app('--bare'); true = exact(rows, borders())
    true = ['' if c in FAR and r[3] in ('', *FAR) else c for r, c in zip(rows, true)]; check = '--check' in sys.argv
    if not check: save([])
    fix = set()
    for _ in range(9):  # an exception reaches 500 m, so it can take along a place just across the border: that one is then listed too
        wrong = [(r, c) for r, c in zip(app(), true) if c and r[3] != c]
        if check or not wrong: break
        fix |= {(c, round(r[1], 3), round(r[2], 3)) for r, c in wrong}; save(sorted(fix))
    if '-v' in sys.argv:
        import collections
        for k, n in collections.Counter((r[3], c) for r, c in zip(rows, true) if c and r[3] != c).most_common(): print(n, *k, sep='\t')
    print(len(rows), 'places and sights,', len(fix), 'exceptions written,', len(wrong), 'still wrong', wrong[:9])
    sys.exit(bool(wrong))


if __name__ == '__main__':
    main()
