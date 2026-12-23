"""Height limits on Europe's roads: low bridges, tunnels and barriers, from OpenStreetMap through Overture Maps (js/low.js reads them).

Writes data/low/{lat}_{lon}.json, one file per 10 x 10 degrees, each limit as a point on its road:
{a: latitudes and o: longitudes in 0.00001 degrees, each as the step from the one before, h: metres x 100, b: the road's bearing / 3 (0-59)}.
A limit that holds for a longer stretch gets a point every 200 m of it. Roads a van can't be on and limits no van reaches are left out;
service roads (car parks, filling stations) count only within 600 m of a place to sleep.

pip install pyarrow, then: python3 tools/heights.py        reads the newest Overture release (about 5 minutes)
                           python3 tools/heights.py --selftest
"""
import glob, json, math, os, struct, sys
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
BOX = (-25, 34, 42, 72)
LOW, HIGH = 2.0, 3.8  # the routing service already keeps cars off anything under 2 m; the tallest motorhomes are about 3.5
SKIP = {None, 'footway', 'path', 'steps', 'cycleway', 'pedestrian', 'bridleway', 'track', 'unknown'}
METRE = {'m': 1, 'ft': .3048, 'in': .0254}


def dist(a, b):
    return math.hypot((a[0] - b[0]) * 111320 * math.cos(math.radians(a[1])), (a[1] - b[1]) * 110950)


def limits(cls, rules, line):
    """The points of a road's height limits: (lon, lat, height x 100, bearing / 3)."""
    if cls in SKIP:
        return []
    steps = [dist(a, b) for a, b in zip(line, line[1:])]
    total, out = sum(steps), []
    for r in rules or []:
        if r['access_type'] != 'denied':
            continue
        for v in (r['when'] or {}).get('vehicle') or []:
            h = v['value'] * METRE.get(v['unit'], 0) if v['dimension'] == 'height' else 0
            if not LOW - .001 <= h <= HIGH:
                continue
            a, b = r['between'] or (0, 1)
            n = max(1, math.ceil((b - a) * total / 200))
            for i in range(n):
                want = (a + (b - a) * (i + .5) / n) * total
                for (p, q), s in zip(zip(line, line[1:]), steps):
                    if want <= s or q is line[-1]:
                        f = min(1, want / s) if s else 0
                        way = math.degrees(math.atan2((q[0] - p[0]) * math.cos(math.radians(p[1])), q[1] - p[1])) % 180
                        out.append((p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, int(h * 100 + .01), round(way / 3) % 60))
                        break
                    want -= s
    return out


def segments(cols, pick, box=BOX):
    """Every road or railway in the box whose columns pass pick(table) -> row numbers, as (its columns, its geometry as WKB)."""
    import pyarrow as pa, pyarrow.fs as pf, pyarrow.parquet as pq
    pa.set_io_thread_count(64)
    fs, top = pf.S3FileSystem(anonymous=True, region='us-west-2'), 'overturemaps-us-west-2/release/'
    rel = sorted(f.path for f in fs.get_file_info(pf.FileSelector(top)))[-1]
    print(rel)
    files = [f.path for f in fs.get_file_info(pf.FileSelector(rel + '/theme=transportation/type=segment/')) if f.size]

    def one(path):
        f, out = pq.ParquetFile(fs.open_input_file(path), pre_buffer=True), []
        col = {f.metadata.schema.column(i).path: i for i in range(len(f.metadata.schema))}
        for g in range(f.metadata.num_row_groups):
            edge = lambda k: f.metadata.row_group(g).column(col['bbox.' + k]).statistics
            if edge('xmin').min > box[2] or edge('xmax').max < box[0] or edge('ymin').min > box[3] or edge('ymax').max < box[1]:
                continue
            rows = f.read_row_group(g, columns=cols)
            hit = pick(rows)
            if len(hit):
                out += zip(rows.take(hit).to_pylist(), f.read_row_group(g, columns=['geometry']).take(hit)['geometry'].to_pylist())
        return out
    with ThreadPoolExecutor(16) as pool:
        for part in pool.map(one, files):
            yield from part


def read():
    """Every road in the box with a limit for vehicles: (class, rules, line)."""
    pick = lambda t: [i for i, rules in enumerate(t['access_restrictions'].to_pylist()) if any((x['when'] or {}).get('vehicle') for x in rules or [])]
    for r, wkb in segments(['class', 'access_restrictions'], pick):
        n = struct.unpack_from('<I', wkb, 5)[0]
        xy = struct.unpack_from('<%dd' % (2 * n), wkb, 9)
        yield r['class'], r['access_restrictions'], list(zip(xy[::2], xy[1::2]))


def write(roads):
    beds = {}
    for r in json.load(open(os.path.join(ROOT, 'data/sleep.json'))):
        beds.setdefault((round(r[1] * 50), round(r[2] * 100)), []).append((r[1], r[2]))
    near = lambda p: any(dist(p, q) < 600 for i in (-1, 0, 1) for j in (-1, 0, 1) for q in beds.get((round(p[0] * 50) + i, round(p[1] * 100) + j), ()))
    cells = {(la, lo): set() for la in range(30, 80, 10) for lo in range(-30, 50, 10)}  # an empty file says so, also with no signal
    for cls, rules, line in roads:
        for x, y, h, b in limits(cls, rules, line):
            if BOX[0] <= x <= BOX[2] and BOX[1] <= y <= BOX[3] and (cls != 'service' or near((x, y))):
                cells[math.floor(y / 10) * 10, math.floor(x / 10) * 10].add((round(y * 1e5), round(x * 1e5), h, b))
    out = os.path.join(ROOT, 'data/low')
    os.makedirs(out, exist_ok=True)
    for f in glob.glob(out + '/*.json'):
        os.remove(f)
    for (la, lo), pts in sorted(cells.items()):
        pts = sorted(pts)
        step = lambda i: [p[i] - (pts[k - 1][i] if k else 0) for k, p in enumerate(pts)]
        json.dump({'a': step(0), 'o': step(1), 'h': [p[2] for p in pts], 'b': [p[3] for p in pts]}, open(f'{out}/{la}_{lo}.json', 'w'), separators=(',', ':'))
    print(sum(map(len, cells.values())), 'height limits in', len(cells), 'files')


def selftest():
    rule = lambda v, unit='m', between=None, kind='height': [{'access_type': 'denied', 'between': between, 'when': {'vehicle': [{'dimension': kind, 'value': v, 'unit': unit}]}}]
    east = [(15, 60), (15.01, 60)]  # 557 m
    assert [round(v, 6) for v in limits('primary', rule(2.9, between=[.4, .6]), east)[0]] == [15.005, 60, 290, 30]
    assert len(limits('primary', rule(3.5), east)) == 3, 'a long limit has a point every 200 m'
    assert limits('primary', rule(10, 'ft'), east)[0][2] == 304, 'feet are rounded down'
    assert not limits('cycleway', rule(2.5), east) and not limits('primary', rule(4.5), east) and not limits('primary', rule(3, kind='width'), east)
    print('ok')


if __name__ == '__main__':
    selftest() if '--selftest' in sys.argv else write(read())
