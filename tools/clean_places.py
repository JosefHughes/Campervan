"""Drop Overture 'campground'/'rv_park' entries that are really dealers, rental firms, workshops or offices
(e.g. 'Wohnmobilvermietung Nürnberg', 'Hayes Caravan Sales', 'Stadsbudskontoret'). build_data.py uses junk();
run this file to clean data/ in place without a rebuild. OSM records are never touched."""
import json, re, os, glob
BIZ = re.compile(r"vermietung|verleih|rental|\bsales\b|dealer|händler|\bhandel|vertrieb|zubehör|tillbehör|accessor|autohaus|werkstatt|verkstad|reparat|ausbau|leasing|\bhire\b|uthyrning|utleie|udlejning|vuokra|flytt|stadsbud|kontor|trading|shopping|melamine|\bbygg\b|immobil|(reisemobile|wohnmobile|caravans|campers|motorhomes|husbilar|bobiler)\s*(gmbh|ltd|e\.?k\.?|ab|as)?\.?$", re.I)
STAY = re.compile(r"camping|campsite|camp site|stellpl|ställplats|platz|parkering|holiday park|caravan park|touring|certifi?cated? location|\bCL\b|farm|resort|entsorg|leisure park|lodge|glamping|aire|area sosta|área|für wohnmobile|för husbilar|for motorhomes", re.I)
def junk(name): return bool(name) and bool(BIZ.search(name)) and not STAY.search(name)

if __name__ == '__main__':
    D = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data')
    idx = json.load(open(D + '/index.json')); gone = []; n = 0
    for f in glob.glob(D + '/t/*.json'):
        rows = json.load(open(f)); keep = []
        for r in rows:
            if r[0] in ('camp', 'mh') and r[5] == 'ov' and junk(r[3]):
                gone.append(r[:3]); n += 1
                c = idx['tiles'][os.path.basename(f)[:-5]]; c[r[0]] -= 1
            else: keep.append(r)
        if len(keep) != len(rows): json.dump(keep, open(f, 'w'), ensure_ascii=False, separators=(',', ':'))
    sleep = json.load(open(D + '/sleep.json'))
    drop = set()
    for t, lo, la in gone:  # sleep.json has 3 decimals and no names: take the closest same-type point
        near = [i for i, s in enumerate(sleep) if s[0] == t and abs(s[1] - lo) < .002 and abs(s[2] - la) < .002 and i not in drop]
        if near: drop.add(min(near, key=lambda i: abs(sleep[i][1] - lo) + abs(sleep[i][2] - la)))
    json.dump([s for i, s in enumerate(sleep) if i not in drop], open(D + '/sleep.json', 'w'), separators=(',', ':'))
    json.dump(idx, open(D + '/index.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    print(n, 'removed')
