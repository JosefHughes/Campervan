"""data/ov.json: the zoomed-out map's sleep spots from data/sleep.json in a form half the size, so spots show sooner on slow mobile networks.
Rows in thousandths of a degree, sorted west to east within bands of a quarter degree of latitude (the order that packs smallest),
each stored as the step from the row before:
{"t": one letter per row (c campsite, m motorhome parking, r rest area), "a": latitude steps, "o": longitude steps, "g": rows with a great view (50+)}.
data/ov/<group>.json: the same for the map's other kinds of place, counted per cell of a tenth of a degree (0.2 east to west), as there are
far more of them: {"a": latitude steps, "o": longitude steps, "n": how many}. The app fetches one only when that kind is what the map shows.
Every tool that writes data/sleep.json calls write() after the tiles; run on its own to rebuild."""
import glob, json, os

GROUPS = {'water': 'water', 'dump': 'water', 'wc': 'wc', 'fuel': 'fuel', 'ev': 'fuel', 'lpg': 'fuel', 'view': 'view', 'sauna': 'extra', 'laundry': 'extra'}  # as js/content.js

def far(data_dir):
    cells = {g: {} for g in GROUPS.values()}
    for f in glob.glob(os.path.join(data_dir, 't', '*.json')):
        for t, lon, lat, *_ in json.load(open(f)):
            if t in GROUPS: cells[GROUPS[t]].setdefault((lat * 10 // 1, lon * 5 // 1), []).append((lat, lon))
    os.makedirs(os.path.join(data_dir, 'ov'), exist_ok=True)
    for g, cs in cells.items():
        out, la0, lo0 = {'a': [], 'o': [], 'n': []}, 0, 0
        for _, ps in sorted(cs.items()):
            la, lo = (round(sum(p[i] for p in ps) / len(ps) * 1000) for i in (0, 1))
            out['a'].append(la - la0); out['o'].append(lo - lo0); out['n'].append(len(ps)); la0, lo0 = la, lo
        with open(os.path.join(data_dir, 'ov', g + '.json'), 'w') as f: json.dump(out, f, separators=(',', ':'))

def write(data_dir=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')):
    rows = sorted(json.load(open(os.path.join(data_dir, 'sleep.json'))), key=lambda r: (round(r[2] * 1000) // 250, round(r[1] * 1000), round(r[2] * 1000)))
    a, o, la0, lo0 = [], [], 0, 0
    for r in rows:
        la, lo = round(r[2] * 1000), round(r[1] * 1000)
        a.append(la - la0); o.append(lo - lo0); la0, lo0 = la, lo
    ov = {'t': ''.join({'mh': 'm', 'rest': 'r'}.get(r[0], 'c') for r in rows), 'a': a, 'o': o, 'g': [i for i, r in enumerate(rows) if len(r) > 4 and r[4] >= 50]}
    with open(os.path.join(data_dir, 'ov.json'), 'w') as f: json.dump(ov, f, separators=(',', ':'))
    far(data_dir)
    return len(rows)

if __name__ == '__main__': print(write(), 'sleep spots in data/ov.json, the other kinds in data/ov/')
