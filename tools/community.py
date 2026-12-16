"""Merge community posts from the public ntfy topic into data/community.json.

Run by .github/workflows/community.yml every 30 minutes. Standard library only.
ntfy keeps messages for 12 hours, so any run inside that window catches everything.
Every post is validated and clamped; anything malformed is dropped.
An erasure post (k "x") carries a device's secret; every post under its pseudonym, sha256(secret)[:16], is removed.
The erasure stays in ntfy for 12 hours, as long as the posts it covers, so every run in that window re-applies it.
"""
import hashlib, json, os, re, urllib.request
from datetime import datetime, timezone, timedelta

NTFY = os.environ.get('NTFY', 'https://ntfy.sh')
TOPIC = os.environ.get('TOPIC', 'roamquest-eu-community-v1')
OUT = os.path.join(os.path.dirname(__file__), '..', 'data', 'community.json')
BLOCK = os.path.join(os.path.dirname(__file__), 'community_block.txt')  # one device id per line
PER_DEVICE = 40  # max accepted posts per device per run
TYPES = {'camp', 'mh', 'mine', 'dump', 'water', 'wc', 'fuel', 'ev', 'view', 'sauna', 'laundry', 'rest'}
HAS = {'Water', 'Toilets', 'Dump', 'Power', 'Showers', 'Bins', 'Wi-Fi', 'Step-free'}


def s(v, n):
    return re.sub(r'[\x00-\x1f<>]', '', str(v or ''))[:n].strip()


def when(v):
    try:
        t = datetime.fromisoformat(str(v).replace('Z', '+00:00'))
        now = datetime.now(timezone.utc)
        return min(t, now).astimezone(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ') if t > now - timedelta(days=2) else None
    except Exception:
        return None


def geo(d):
    lat, lon = float(d['lat']), float(d['lon'])
    if not (27 <= lat <= 82 and -32 <= lon <= 60):
        raise ValueError('outside Europe')
    return round(lat, 5), round(lon, 5)


def clean(k, d, mid):
    base = {'id': mid, 'author': s(d.get('author'), 30) or 'Traveller', 'device': s(d.get('device'), 24)}
    if k != 'f':
        base['lat'], base['lon'] = geo(d)
    if str(d.get('lvl', '')).isdigit():
        base['lvl'] = max(1, min(99, int(d['lvl'])))
    if d.get('src'):
        base['src'] = s(d['src'], 30)  # launch channel, sent once per device
    if d.get('ref'):
        base['ref'] = s(d['ref'], 24)  # device that invited this one
    created = when(d.get('created_at'))
    if not created:
        return None
    base['created_at'] = created
    if k == 'f':
        if not s(d.get('target'), 30):
            return None
        return 'flags', {'id': mid, 'target': s(d['target'], 30), 'device': base['device'], 'created_at': created}
    if k == 'r':
        ov = d.get('overnight')
        if ov not in ('yes', 'no', 'day', 'unsure') or not s(d.get('spot_key'), 40):
            return None
        return 'reports', {**base, 'spot_key': s(d['spot_key'], 40), 'overnight': ov, 'price': s(d.get('price'), 10), 'amount': s(d.get('amount'), 19),
                           'quiet': max(0, min(5, int(d.get('quiet') or 0))), 'has': [h for h in (d.get('has') or [])[:10] if h in HAS], 'note': s(d.get('note'), 280),
                           **({'sig': int(d['sig'])} if str(d.get('sig')) in ('0', '1', '2') else {}), **({'op': s(d['op'], 20)} if d.get('op') else {}),
                           **({'tilt': round(min(30.0, abs(float(d['tilt']))), 1)} if type(d.get('tilt')) in (int, float) and abs(d['tilt']) < 1e6 else {}),
                           **({'db': max(20, min(100, int(d['db'])))} if type(d.get('db')) in (int, float) and abs(d['db']) < 1e6 else {})}
    if k == 's':
        if d.get('type') not in TYPES or not s(d.get('key'), 40):
            return None
        tags = {s(a, 20): s(b, 40) for a, b in list((d.get('tags') or {}).items())[:12]} if isinstance(d.get('tags'), dict) else {}
        return 'spots', {**base, 'key': s(d['key'], 40), 'type': d['type'], 'name': s(d.get('name'), 60), 'tags': tags}
    if k == 'p':
        if d.get('kind') not in ('help', 'offer', 'warning', 'meetup') or len(s(d.get('title'), 80)) < 3:
            return None
        try:
            e = datetime.fromisoformat(str(d['expires_at']).replace('Z', '+00:00'))
            e = min(e, datetime.fromisoformat(created.replace('Z', '+00:00')) + timedelta(days=3))
        except Exception:
            return None
        return 'pins', {**base, 'id': s(d.get('id'), 30) or mid, 'kind': d['kind'], 'title': s(d['title'], 80), 'body': s(d.get('body'), 300),
                        'expires_at': e.strftime('%Y-%m-%dT%H:%M:%SZ')}
    return None


def main():
    try:
        db = json.load(open(OUT))
    except Exception:
        db = {}
    db = {k: db.get(k, []) for k in ('reports', 'spots', 'pins', 'flags')}
    blocked = set(open(BLOCK).read().split()) if os.path.exists(BLOCK) else set()
    seen = {x['id'] for k in db for x in db[k]}
    raw = urllib.request.urlopen(f'{NTFY}/{TOPIC}/json?poll=1&since=12h', timeout=60).read().decode()
    per, added, erased = {}, 0, set()
    for line in raw.splitlines():
        try:
            m = json.loads(line)
            if m.get('event') != 'message' or m['id'] in seen:
                continue
            b = json.loads(m['message'])
            d = b['d']
            if b.get('k') == 'x':
                erased.add('h' + hashlib.sha256(str(d['secret'])[:64].encode()).hexdigest()[:16])
                continue
            dev = s(d.get('device'), 24)
            if dev in blocked or per.get(dev, 0) >= PER_DEVICE:
                continue
            r = clean(b.get('k'), d, m['id'])
            if not r or r[1]['id'] in seen:
                continue
            db[r[0]].append(r[1]); seen.add(r[1]['id']); seen.add(m['id']); per[dev] = per.get(dev, 0) + 1; added += 1
        except Exception:
            continue
    blocked |= erased
    for k in ('reports', 'spots', 'pins'):
        for x in db[k]:
            if x.get('ref') in erased:
                del x['ref']
    db['flags'] = [f for f in db['flags'] if f.get('device') not in erased]
    now = datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    cut = (datetime.now(timezone.utc) - timedelta(days=730)).strftime('%Y-%m-%dT%H:%M:%SZ')
    db['pins'] = [p for p in db['pins'] if p['expires_at'] > now and p.get('device') not in blocked]
    db['reports'] = [r for r in db['reports'] if r['created_at'] > cut and r.get('device') not in blocked]
    db['spots'] = [x for x in db['spots'] if x.get('device') not in blocked]
    # Posts reported by 3 or more different devices are removed for everyone.
    by = {}
    for f in db['flags']:
        by.setdefault(f['target'], set()).add(f['device'])
    gone = {t for t, devs in by.items() if len(devs) >= 3}
    for k in ('reports', 'spots', 'pins'):
        db[k] = [x for x in db[k] if x['id'] not in gone]
    db['flags'] = [f for f in db['flags'] if f['created_at'] > cut]
    for k in db:
        db[k].sort(key=lambda x: x['created_at'])
    # Open data: traveller checks as GeoJSON under ODbL, without device ids.
    feats = [{'type': 'Feature', 'geometry': {'type': 'Point', 'coordinates': [r['lon'], r['lat']]},
              'properties': {k: r[k] for k in ('spot_key', 'overnight', 'price', 'quiet', 'has', 'note', 'sig', 'op', 'tilt', 'db', 'created_at') if k in r}} for r in db['reports']]
    feats += [{'type': 'Feature', 'geometry': {'type': 'Point', 'coordinates': [x['lon'], x['lat']]},
               'properties': {'added_spot': x['key'], 'type': x['type'], 'name': x.get('name', ''), 'created_at': x['created_at']}} for x in db['spots']]
    gj = json.dumps({'type': 'FeatureCollection', 'license': 'ODbL-1.0', 'attribution': 'Stillspot travellers, OpenStreetMap contributors', 'features': feats}, separators=(',', ':'), ensure_ascii=False)
    gp = os.path.join(os.path.dirname(OUT), 'open', 'community.geojson'); os.makedirs(os.path.dirname(gp), exist_ok=True)
    if not os.path.exists(gp) or open(gp).read() != gj:
        open(gp, 'w').write(gj)
    txt = json.dumps(db, separators=(',', ':'), ensure_ascii=False)
    old = open(OUT).read() if os.path.exists(OUT) else ''
    if txt != old:
        open(OUT, 'w').write(txt)
    print(f'added {added}; reports {len(db["reports"])}, spots {len(db["spots"])}, pins {len(db["pins"])}')


if __name__ == '__main__':
    main()
