"""Which campsites no road reaches: a tent spot by a hiking trail or on an islet, never a night for a van. For every camp in reach
(tools/reach.py) writes tag "_foot" = metres to the nearest road or track a vehicle can use, when that is over FAR; js/app.js then says
"Tents only, no vans". Forest tracks count as roads and paths don't. Roads from OpenStreetMap through Overture Maps.
A place that shows it takes vans (proven) is never marked: there it is more likely that the map lacks the road.

pip install pyarrow shapely, then: python3 tools/roadless.py    reads the newest Overture release (a few minutes)
"""
import glob, json, os
import numpy as np, shapely
from limits import ROOT, segments
from noise import mercator
from reach import RING, RINGS

FAR, LOOK = 300, 5000   # metres
PATHS = {'footway', 'path', 'steps', 'cycleway', 'bridleway', 'pedestrian'}
CELL = .05              # degrees


def proven(r):
    """Someone says vans or caravans stay here, or it has what only a serviced campsite has."""
    g, src = r[4], r[5] if len(r) > 5 else ''
    return src == 'list' or any(g.get(k) for k in ('_reg', '_list', '_web', 'website', 'phone', 'power_supply', 'sanitary_dump_station', 'capacity:caravans')) \
        or any(g.get(k) not in (None, 'no') for k in ('motorhome', 'caravans'))


def nearest(spots):
    """Metres from each (lon, lat) to the nearest road, LOOK when there is none that close."""
    pts = np.array(spots, float); x0, y0 = pts.min(0) - .2; x1, y1 = pts.max(0) + .2
    mask = np.zeros((int((y1 - y0) / CELL) + 2, int((x1 - x0) / CELL) + 2), int)
    for x, y in pts:
        i, j = int((y - y0) / CELL), int((x - x0) / CELL); mask[max(0, i - 1):i + 2, max(0, j - 3):j + 4] = 1
    total = np.pad(mask.cumsum(0).cumsum(1), ((1, 0), (1, 0)))   # how many cells of interest a road's box covers, in one step

    def pick(t):
        b = lambda k: t['bbox'].combine_chunks().field(k).to_numpy(zero_copy_only=False)
        i0, i1 = (np.clip((b(k) - y0) / CELL, 0, mask.shape[0] - 1).astype(int) for k in ('ymin', 'ymax'))
        j0, j1 = (np.clip((b(k) - x0) / CELL, 0, mask.shape[1] - 1).astype(int) for k in ('xmin', 'xmax'))
        hit = total[i1 + 1, j1 + 1] - total[i0, j1 + 1] - total[i1 + 1, j0] + total[i0, j0] > 0
        road = np.array([s == 'road' and c not in PATHS for s, c in zip(t['subtype'].to_pylist(), t['class'].to_pylist())], bool)
        return np.flatnonzero(hit & road)
    ground = np.cos(np.radians(pts[:, 1])); tree = shapely.STRtree(shapely.points(mercator(pts))); best = np.full(len(pts), float(LOOK))
    wkb = [w for _, w in segments(['subtype', 'class', 'bbox'], pick, (x0, y0, x1, y1))]
    for k in range(0, len(wkb), 100000):
        lines = shapely.transform(shapely.from_wkb(wkb[k:k + 100000]), mercator)
        i, j = tree.query(lines, predicate='dwithin', distance=LOOK / ground.min())
        np.minimum.at(best, j, shapely.distance(lines[i], tree.geometries[j]) * ground[j])
    return best


def main():
    boxes = [b[1:] for ring in RINGS[:RING] for b in ring]
    tiles = {f: json.load(open(f)) for f in sorted(glob.glob(os.path.join(ROOT, 'data/t/*.json')))}
    camps = [r for rows in tiles.values() for r in rows if r[0] == 'camp' and len(r) > 4 and any(a <= r[1] <= c and b <= r[2] <= d for a, b, c, d in boxes)]
    for r in camps: r[4].pop('_foot', None)
    unsure = [r for r in camps if not proven(r)]
    for r, m in zip(unsure, nearest([r[1:3] for r in unsure])):
        if m > FAR: r[4]['_foot'] = int(round(m / 100) * 100)
    for f, rows in tiles.items():
        with open(f, 'w') as o: json.dump(rows, o, ensure_ascii=False, separators=(',', ':'))
    print(len(camps), 'campsites,', len(unsure), 'with nothing that says vans,', sum('_foot' in r[4] for r in unsure), 'of them no road reaches')


if __name__ == '__main__': main()
