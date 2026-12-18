"""Drop Overture 'campground'/'rv_park' entries that are really dealers, rental firms, workshops or offices
(e.g. 'Wohnmobilvermietung Nürnberg', 'Hayes Caravan Sales', 'Stadsbudskontoret'), and sleep spots listed twice
(Overture often repeats one campsite a few km off: 'Camping La Garrofa' at 1 and 4 km from the real gate).
build_data.py uses junk() and repeats(); run this file to clean data/ in place without a rebuild.
OSM records are never dropped as junk, and only as a repeat when another OSM record has the same name and website."""
import json, re, os, glob, math
BIZ = re.compile(r"vermietung|verleih|rental|\bsales\b|dealer|händler|\bhandel|vertrieb|zubehör|tillbehör|accessor|autohaus|werkstatt|verkstad|reparat|ausbau|leasing|\bhire\b|uthyrning|utleie|udlejning|vuokra|flytt|stadsbud|kontor|trading|shopping|melamine|\bbygg\b|immobil|(reisemobile|wohnmobile|caravans|campers|motorhomes|husbilar|bobiler)\s*(gmbh|ltd|e\.?k\.?|ab|as)?\.?$", re.I)
STAY = re.compile(r"camping|campsite|camp site|stellpl|ställplats|platz|parkering|holiday park|caravan park|touring|certifi?cated? location|\bCL\b|farm|resort|entsorg|leisure park|lodge|glamping|aire|area sosta|área|für wohnmobile|för husbilar|for motorhomes", re.I)
def junk(name): return bool(name) and bool(BIZ.search(name)) and not STAY.search(name)

# Words that say what a place is, not which one it is: 'Camping Municipal' 2 km from another is another place.
GENERIC = set('camping campsite camp site sites aire aires area areas de del la le les el los das der di du des the and och og i '
              'parking parkplatz parkering camper campers autocaravanas autocaravana camping-car campingcar campingplatz campeggio '
              'area sosta stellplatz wohnmobilstellplatz wohnmobil municipal ställplats husbil bobil caravan park parque campismo '
              'motorhome motorhomes car stop service aree für for plaza places place'.split())
def _web(r):
    w = (r[4].get('website') or '') if len(r) > 4 and isinstance(r[4], dict) else ''
    return w.lower().split('//')[-1].removeprefix('www.').rstrip('/')   # path kept: a club's sites share one host
def _src(r): return r[5] if len(r) > 5 else 'osm'
def repeats(rows):
    """Indexes of sleep spots that repeat another one: the same distinctive name and the same website within 10 km, or the
    same distinctive name within 3 km when one of the two is an Overture listing. The kept record is the OSM one, else the
    higher score, and it takes over tags it lacks (an official register match, a dog rule) except terrain-derived ones."""
    groups = {}
    for i, r in enumerate(rows):
        if r[0] in ('camp', 'mh') and r[3]: groups.setdefault(r[3].strip().lower(), []).append(i)
    drop = set()
    for name, ix in groups.items():
        if len(ix) < 2: continue   # a chain ('Camping-Car Park', 'Camping Municipal') is many places, so the name must be distinctive
        distinct = any(len(w) > 2 and w not in GENERIC for w in re.split(r"[\s\-'’,.()/]+", name))
        ix.sort(key=lambda i: (_src(rows[i]) == 'ov', -(rows[i][6] if len(rows[i]) > 6 else 0), -len(rows[i][4] if len(rows[i]) > 4 and isinstance(rows[i][4], dict) else ())))
        kept = []
        for i in ix:
            r = rows[i]
            for k in kept:
                o = rows[k]; km = math.hypot((r[1] - o[1]) * 111 * math.cos(math.radians(r[2])), (r[2] - o[2]) * 111)
                if distinct and (_web(r) and _web(r) == _web(o) and km < 10 or 'ov' in (_src(r), _src(o)) and km < 3):
                    drop.add(i)
                    if len(r) > 4 and isinstance(r[4], dict) and r[4]:
                        while len(o) < 5: o.append({} if len(o) == 4 else '')
                        if isinstance(o[4], dict):
                            for t, v in r[4].items():
                                if t not in o[4] and t not in ('_view', '_scenic', '_kid'): o[4][t] = v
                    break
            else: kept.append(i)
    return drop

if __name__ == '__main__':
    D = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data')
    idx = json.load(open(D + '/index.json')); gone = []; n = 0
    for f in glob.glob(D + '/t/*.json'):
        rows = json.load(open(f)); rep = repeats(rows); keep = []
        for i, r in enumerate(rows):
            if i in rep or r[0] in ('camp', 'mh') and _src(r) == 'ov' and junk(r[3]):
                gone.append(r[:3]); n += 1
                c = idx['tiles'][os.path.basename(f)[:-5]]; c[r[0]] -= 1
            else: keep.append(r)
        if rep or len(keep) != len(rows): json.dump(keep, open(f, 'w'), ensure_ascii=False, separators=(',', ':'))
    sleep = json.load(open(D + '/sleep.json'))
    drop = set()
    for t, lo, la in gone:  # sleep.json has 3 decimals and no names: take the closest same-type point
        near = [i for i, s in enumerate(sleep) if s[0] == t and abs(s[1] - lo) < .002 and abs(s[2] - la) < .002 and i not in drop]
        if near: drop.add(min(near, key=lambda i: abs(sleep[i][1] - lo) + abs(sleep[i][2] - la)))
    with open(D + '/sleep.json', 'w') as f: json.dump([s for i, s in enumerate(sleep) if i not in drop], f, separators=(',', ':'))
    __import__('overview').write(D)
    json.dump(idx, open(D + '/index.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    print(n, 'removed')
