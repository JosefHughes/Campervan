"""Which places a road joins, for js/roads.js: a straight line crosses fjords, a van does not. From OpenStreetMap through Overture Maps.

Writes data/road/{lat}_{lon}.json for every degree in BOX with roads or places. The degree is cut into 200 x 100 cells (about 500 x 500 m), row by row from
the south-west corner, two bits a cell: 20,000 bits for "a road goes on into the cell to the east", then 20,000 for "to the north", as base64
in a JSON string (text, so that the server sends it packed, about 2 KB).
Ferries, paths, forest tracks and roads closed to everyone are left out; bridges and tunnels are roads.

pip install pyarrow numpy shapely, then: python3 tools/roads.py    reads the newest Overture release (about 5 minutes)
                                         python3 tools/roads.py --selftest
"""
import base64, glob, json, os, sys
from itertools import batched
import numpy as np
from limits import ROOT, SKIP, segments

BOX = (3, 53, 35, 72)     # the Nordic countries and the roads around them
UP, ACROSS = 200, 100      # cells in a degree of latitude and of longitude


def shut(rules):
    """Closed to everyone, along the whole road, always."""
    return any(r['access_type'] == 'denied' and not r['between'] and not any((r['when'] or {}).values()) for r in rules or [])


def pick(t):
    b = lambda k: t['bbox'].combine_chunks().field(k).to_numpy(zero_copy_only=False)
    here = np.flatnonzero((b('xmin') < BOX[2]) & (b('xmax') > BOX[0]) & (b('ymin') < BOX[3]) & (b('ymax') > BOX[1]))
    if not len(here): return here
    kind, cls, rules = (t[k].take(here).to_pylist() for k in ('subtype', 'class', 'access_restrictions'))
    return here[[k == 'road' and c not in SKIP and not shut(r) for k, c, r in zip(kind, cls, rules)]]


def mark(east, north, a, b):
    """Every cell border the straight pieces a -> b cross."""
    corner, scale = np.array(BOX[:2]), np.array([ACROSS, UP])
    a, b = (a - corner) * scale, (b - corner) * scale
    steps = np.maximum(1, np.ceil(np.abs(a - b).max(1) * 5)).astype(int)
    size = np.array(east.shape)[::-1]
    for n in np.unique(steps):
        p, d = a[steps == n], (b - a)[steps == n] / n
        was = np.floor(p).astype(int)
        for i in range(1, n + 1):
            now = np.floor(p + d * i).astype(int)
            ok = ((was >= 0) & (now >= 0) & (was < size) & (now < size)).all(1)
            x, y = ok & (was[:, 0] != now[:, 0]), ok & (was[:, 1] != now[:, 1])
            east[was[x, 1], np.minimum(was, now)[x, 0]] = True
            north[np.minimum(was, now)[y, 1], now[y, 0]] = True
            was = now


def grid():
    return np.zeros(((BOX[3] - BOX[1]) * UP, (BOX[2] - BOX[0]) * ACROSS), bool)


def main():
    import shapely
    east, north, n = grid(), grid(), 0
    for some in batched(segments(['subtype', 'class', 'bbox', 'access_restrictions'], pick, BOX, ['class']), 200000):
        xy, road = shapely.get_coordinates(shapely.from_wkb([w for _, w in some]), return_index=True)
        on = road[1:] == road[:-1]
        mark(east, north, xy[:-1][on], xy[1:][on]); n += len(some)
    out = os.path.join(ROOT, 'data/road')
    os.makedirs(out, exist_ok=True)
    for f in glob.glob(out + '/*.json'): os.remove(f)
    ids = {tuple(map(int, os.path.basename(f)[:-5].split('_'))) for f in glob.glob(os.path.join(ROOT, 'base/t/*.json'))}
    wrote = 0
    for la in range(BOX[1], BOX[3]):
        for lo in range(BOX[0], BOX[2]):
            y, x = (la - BOX[1]) * UP, (lo - BOX[0]) * ACROSS
            bits = np.packbits([g[y:y + UP, x:x + ACROSS] for g in (east, north)])
            if bits.any() or (la, lo) in ids:   # a tile of places added later finds its roads here
                wrote += 1
                with open(f'{out}/{la}_{lo}.json', 'w') as f: json.dump(base64.b64encode(bits.tobytes()).decode(), f)
    print(n, 'roads,', int(east.sum() + north.sum()), 'joined cells in', wrote, 'tiles')


def selftest():
    e, n = grid(), grid()
    mark(e, n, np.array([[15.001, 60.001]]), np.array([[15.024, 60.001]]))    # east along two borders
    mark(e, n, np.array([[15.001, 60.011]]), np.array([[15.001, 60.001]]))    # south across two
    y, x = (60 - BOX[1]) * UP, (15 - BOX[0]) * ACROSS
    assert e.sum() == 2 and e[y, x:x + 2].all() and n.sum() == 2 and n[y:y + 2, x].all()
    rule = lambda **k: [{'access_type': 'denied', 'between': None, 'when': None, **k}]
    assert shut(rule()) and not shut(rule(when={'mode': ['hgv']})) and not shut(rule(between=[0, .5])) and not shut(rule(access_type='allowed')) and not shut(None)
    print('ok')


if __name__ == '__main__':
    selftest() if '--selftest' in sys.argv else main()
