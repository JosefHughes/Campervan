"""Mark campsites, motorhome parkings and rest areas that have a mapped toilet close by: tag _wc = metres (rounded to 10)
to the nearest one within 150 m, so "toilets" is known even when the place itself has no toilets tag. A toilet mapped as
private or for staff does not count. Safe to re-run; runs after every OSM merge (osm.yml).
Usage: python3 tools/toilets.py"""
import json, math, os, glob
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
R, SHUT = 150, {'private', 'no', 'employees', 'members', 'residents', 'permit', 'centralkey'}
def metres(a, b): return math.hypot((a[1] - b[1]) * math.cos(math.radians(a[2])) * 111.32e3, (a[2] - b[2]) * 111.32e3)
def cell(r, dx=0, dy=0): return math.floor(r[1] * 100) + dx, math.floor(r[2] * 100) + dy
def near_toilet(rows):
    """A function that gives a place's metres to the nearest of these toilets the public may use, rounded to 10, or None beyond R."""
    grid = {}
    for r in rows:
        if r[0] == 'wc' and (r[4] if len(r) > 4 else {}).get('access') not in SHUT: grid.setdefault(cell(r), []).append(r)
    def find(r):
        # a cell is 1.1 km high and, at 71 degrees north, 360 m wide: the cells around hold everything within 150 m
        d = min((m for a in (-1, 0, 1) for b in (-1, 0, 1) for w in grid.get(cell(r, a, b), ()) if (m := metres(r, w)) <= R), default=None)
        return None if d is None else int(round(d / 10) * 10)
    return find
def run():
    tiles = {path: json.load(open(path)) for path in glob.glob(os.path.join(ROOT, 'base/t/*.json'))}; find, marked = near_toilet(r for rows in tiles.values() for r in rows), 0
    for path, recs in tiles.items():
        changed = False
        for r in recs:
            if r[0] not in ('camp', 'mh', 'rest') or len(r) < 5 or not isinstance(r[4], dict): continue
            v = find(r)
            if r[4].get('_wc') != v:
                if v is None: r[4].pop('_wc', None)
                else: r[4]['_wc'] = v
                changed = True
            marked += v is not None
        if changed: json.dump(recs, open(path, 'w'), separators=(',', ':'), ensure_ascii=False)
    return marked
if __name__ == '__main__': print(run(), 'places to sleep with a toilet within', R, 'm')
