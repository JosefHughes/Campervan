"""data/ov.json: the zoomed-out map's sleep spots from data/sleep.json in a form half the size, so spots show sooner on slow mobile networks.
Rows in thousandths of a degree, sorted west to east within bands of a quarter degree of latitude (the order that packs smallest),
each stored as the step from the row before:
{"t": one letter per row (c campsite, m motorhome parking, r rest area), "a": latitude steps, "o": longitude steps, "g": rows with a great view (50+)}.
Every tool that writes data/sleep.json calls write(); run on its own to rebuild."""
import json, os

def write(data_dir=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')):
    rows = sorted(json.load(open(os.path.join(data_dir, 'sleep.json'))), key=lambda r: (round(r[2] * 1000) // 250, round(r[1] * 1000), round(r[2] * 1000)))
    a, o, la0, lo0 = [], [], 0, 0
    for r in rows:
        la, lo = round(r[2] * 1000), round(r[1] * 1000)
        a.append(la - la0); o.append(lo - lo0); la0, lo0 = la, lo
    ov = {'t': ''.join({'mh': 'm', 'rest': 'r'}.get(r[0], 'c') for r in rows), 'a': a, 'o': o, 'g': [i for i, r in enumerate(rows) if len(r) > 4 and r[4] >= 50]}
    with open(os.path.join(data_dir, 'ov.json'), 'w') as f: json.dump(ov, f, separators=(',', ':'))
    return len(rows)

if __name__ == '__main__': print(write(), 'sleep spots in data/ov.json')
