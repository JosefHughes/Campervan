"""How far each place to sleep is from what keeps people awake: the nearest railway in use, motorway and main road (trunk or
primary), from OpenStreetMap through Overture Maps. Writes tag "_n" = [railway, motorway, main road] in metres, rounded to 10,
0 = none within 1 km, on every camp, mh and rest record in data/t; js/spot.js turns it into words. A record without _n is unknown.
Lines in a tunnel, trams, metros and closed railways don't count. Walls, hills, traffic and timetables are not in the data.

pip install pyarrow shapely, then: python3 tools/noise.py    reads the newest Overture release (about 6 minutes)
                                   python3 tools/noise.py --selftest
"""
import glob, json, math, os, sys
import numpy as np, shapely
from shapely.ops import substring
from heights import ROOT, segments

NEAR = 1000
SLEEP = ('camp', 'mh', 'rest')
KIND = {'standard_gauge': 0, 'broad_gauge': 0, 'narrow_gauge': 0, 'light_rail': 0, 'motorway': 1, 'trunk': 2, 'primary': 2}
CLOSED, HIDDEN = {'is_abandoned', 'is_disused', 'is_under_construction'}, {'is_tunnel', 'is_covered'}


def mercator(xy):
    """Metres that keep shapes: a length times cos(latitude) is the length on the ground."""
    la = np.radians(xy[:, 1])
    return np.column_stack([np.radians(xy[:, 0]) * 6371008.8, np.log(np.tan(np.pi / 4 + la / 2)) * 6371008.8])


def heard(row, line):
    """The parts of a line that can be heard: not those in a tunnel or closed."""
    cuts = [tuple(f['between'] or (0, 1)) for f in (row['rail_flags'] or []) + (row['road_flags'] or []) if (CLOSED | HIDDEN) & set(f['values'] or [])]
    at, out = 0, []
    for a, b in sorted(cuts) + [(1, 1)]:
        if a > at:
            out.append(substring(line, at, a, normalized=True) if (at, a) != (0, 1) else line)
        at = max(at, b)
    return out


def measure(spots, rows, batch=200000):
    """[railway, motorway, main road] in metres (inf = none within NEAR) for each (lon, lat)."""
    pts = np.array(spots, float)
    tree, ground = shapely.STRtree(shapely.points(mercator(pts))), np.cos(np.radians(pts[:, 1]))
    best, reach = np.full((len(pts), 3), np.inf), NEAR / ground.min()

    def take(part):
        lines, kinds = [], []
        for (row, wkb), line in zip(part, shapely.from_wkb([w for _, w in part])):
            for piece in heard(row, line):
                lines.append(piece); kinds.append(KIND[row['class']])
        if not lines:
            return
        lines, kinds = shapely.transform(np.array(lines, object), mercator), np.array(kinds)
        i, j = tree.query(lines, predicate='dwithin', distance=reach)
        d = shapely.distance(lines[i], tree.geometries[j]) * ground[j]
        ok = d <= NEAR
        np.minimum.at(best, (j[ok], kinds[i][ok]), d[ok])
    part = []
    for r in rows:
        part.append(r)
        if len(part) == batch:
            take(part); part = []
    take(part)
    return best


def main():
    import pyarrow as pa, pyarrow.compute as pc
    kinds = pa.array(list(KIND))
    rows = segments(['class', 'rail_flags', 'road_flags'], lambda t: pc.indices_nonzero(pc.is_in(t['class'], kinds)))
    tiles = {f: json.load(open(f)) for f in sorted(glob.glob(os.path.join(ROOT, 'data/t/*.json')))}
    beds = [r for recs in tiles.values() for r in recs if r[0] in SLEEP and len(r) > 4 and isinstance(r[4], dict)]
    for r, near in zip(beds, measure([r[1:3] for r in beds], rows)):
        r[4]['_n'] = [0 if math.isinf(m) else max(10, round(m / 10) * 10) for m in near]
    for f, recs in tiles.items():
        with open(f, 'w') as o:
            json.dump(recs, o, ensure_ascii=False, separators=(',', ':'))
    has = [sum(r[4]['_n'][i] > 0 for r in beds) for i in range(3)]
    print(len(beds), 'places to sleep; within 1 km of a railway, motorway, main road:', *has)


def selftest():
    row = lambda cls, *flags: {'class': cls, 'rail_flags': [{'values': [v], 'between': b} for v, b in flags], 'road_flags': None}
    line = lambda *xy: shapely.to_wkb(shapely.LineString(xy))
    bed, north = (15, 60), lambda m: 60 + m / 111195
    track = line((14.9, north(300)), (15.1, north(300)))
    got = lambda *rows: [None if math.isinf(x) else round(x) for x in measure([bed], rows)[0]]
    assert got((row('standard_gauge'), track), (row('motorway'), line((14.9, north(900)), (15.1, north(900)))), (row('primary'), line((14.9, north(1200)), (15.1, north(1200))))) == [300, 900, None]
    assert got((row('standard_gauge', ('is_tunnel', None)), track), (row('standard_gauge', ('is_disused', None)), track)) == [None] * 3
    assert got((row('standard_gauge', ('is_tunnel', None), ('is_covered', [0, .5])), track))[0] is None
    side = got((row('standard_gauge', ('is_tunnel', [.4, .6]), ('is_disused', [.4, .5])), line((14.95, north(300)), (15.05, north(300)))))[0]
    assert 620 < side < 640, 'a tunnel past the bed: heard from its mouth, 557 m along and 300 m off'
    print('ok')


if __name__ == '__main__':
    selftest() if '--selftest' in sys.argv else main()
