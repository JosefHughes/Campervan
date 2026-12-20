"""Mark motorhome parkings and rest areas that have a mapped public toilet close by: tag _wc = metres (rounded to 10)
to the nearest one within 150 m, so "parking with toilets" can be found even when the parking itself has no toilets tag.
Campsites are skipped (they have their own). Safe to re-run; runs after every OSM merge (osm.yml).
Usage: python3 tools/toilets.py"""
import json, math, os, glob
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
R = 150
def metres(a, b): return math.hypot((a[1] - b[1]) * math.cos(math.radians(a[2])) * 111.32e3, (a[2] - b[2]) * 111.32e3)
def run():
    paths = {os.path.basename(f)[:-5]: f for f in glob.glob(os.path.join(ROOT, 'data/t/*.json'))}
    cache, marked = {}, 0
    def wcs(tid):
        if tid not in cache: cache[tid] = [r for r in json.load(open(paths[tid]))if r[0] == 'wc'] if tid in paths else []
        return cache[tid]
    for tid, path in paths.items():
        recs = json.load(open(path)); la, lo = map(int, tid.split('_')); changed = False
        for r in recs:
            if r[0] not in ('mh', 'rest') or len(r) < 5 or not isinstance(r[4], dict): continue
            near = [metres(r, w) for a in (-1, 0, 1) for b in (-1, 0, 1) for w in wcs(f'{la + a}_{lo + b}')]
            d = min([m for m in near if m <= R], default=None)
            v = None if d is None else int(round(d / 10) * 10)
            if r[4].get('_wc') != v:
                if v is None: r[4].pop('_wc', None)
                else: r[4]['_wc'] = v
                changed = True
            marked += v is not None
        if changed: json.dump(recs, open(path, 'w'), separators=(',', ':'), ensure_ascii=False)
    return marked
if __name__ == '__main__': print(run(), 'motorhome parkings and rest areas with a public toilet within', R, 'm')
