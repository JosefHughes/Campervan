"""Trim the world country outlines (Natural Earth 50m TopoJSON) to Europe and its neighbours.
The app only needs them to name the country a spot is in and to draw the offline map, so the rest of the
world is dead weight on a slow phone connection (756 kB to 218 kB, 236 kB to 69 kB gzipped).
Run: python3 tools/countries.py countries-50m.json data/countries.json (build_data.py calls it)."""
import json, sys

BOX = (-32, 27, 62, 82)  # lon/lat: Iceland and the Canaries to the Urals, North Africa to Svalbard


def trim(src, dst):
    t = json.load(open(src))
    (kx, ky), (tx, ty) = t['transform']['scale'], t['transform']['translate']
    absx = []
    for a in t['arcs']:
        x = y = 0; pts = []
        for dx, dy in a: x += dx; y += dy; pts.append((x * kx + tx, y * ky + ty))
        absx.append(pts)
    def hits(poly):
        pts = [q for r in poly for i in r for q in absx[i if i >= 0 else ~i]]
        xs, ys = [q[0] for q in pts], [q[1] for q in pts]
        return min(xs) <= BOX[2] and max(xs) >= BOX[0] and min(ys) <= BOX[3] and max(ys) >= BOX[1]
    geoms = []
    for g in t['objects']['countries']['geometries']:
        polys = [g['arcs']] if g['type'] == 'Polygon' else g['arcs'] if g['type'] == 'MultiPolygon' else []
        polys = [p for p in polys if hits(p)]  # far-off islands and overseas parts go too
        if polys: geoms.append({'type': 'Polygon' if len(polys) == 1 else 'MultiPolygon', 'arcs': polys[0] if len(polys) == 1 else polys, 'properties': g['properties']})
    each = lambda g: [g['arcs']] if g['type'] == 'Polygon' else g['arcs']
    used = sorted({i if i >= 0 else ~i for g in geoms for p in each(g) for r in p for i in r})
    new = {o: n for n, o in enumerate(used)}
    re = lambda i: new[i] if i >= 0 else ~new[~i]
    for g in geoms:
        polys = [[[re(i) for i in r] for r in p] for p in each(g)]
        g['arcs'] = polys[0] if g['type'] == 'Polygon' else polys
    json.dump({'type': 'Topology', 'transform': t['transform'], 'arcs': [t['arcs'][o] for o in used],
               'objects': {'countries': {'type': 'GeometryCollection', 'geometries': geoms}}},
              open(dst, 'w'), separators=(',', ':'), ensure_ascii=False)
    print(len(geoms), 'countries kept')


if __name__ == '__main__':
    trim(sys.argv[1], sys.argv[2])
