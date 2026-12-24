"""Merge community posts from our server (/api/posts, worker/index.js) and the public ntfy fallback topic into data/community.json.

Run by .github/workflows/community.yml every 30 minutes. Standard library only.
Both keep posts at least 12 hours, so any run inside that window catches everything.
Every post is validated and clamped; anything malformed is dropped.
An erasure post (k "x") carries a device's secret; every post under its pseudonym, sha256(secret)[:16], is removed.
A review carries the hash of its own random id (rid); an erasure post with that id removes just that review.
The erasure stays in ntfy for 12 hours, as long as the posts it covers, so every run in that window re-applies it.
"""
import hashlib, json, math, os, re, urllib.request
from urllib.parse import urlparse
from datetime import datetime, timezone, timedelta

NTFY = os.environ.get('NTFY', 'https://ntfy.sh')
TOPIC = os.environ.get('TOPIC', 'stillspot-eu-community-v1')
POSTS = os.environ.get('POSTS', 'https://stillspot.app/api/posts')
PHOTOS = os.environ.get('PHOTOS', 'https://stillspot.app/api/photos')
OUT = os.path.join(os.path.dirname(__file__), '..', 'data', 'community.json')
BLOCK = os.path.join(os.path.dirname(__file__), 'community_block.txt')  # one device id per line
PER_DEVICE = 40  # max accepted posts per device per run
TYPES = {'camp', 'mh', 'mine', 'dump', 'water', 'wc', 'fuel', 'ev', 'view', 'sauna', 'laundry', 'rest'}
HAS = {'Water', 'Toilets', 'Dump', 'Power', 'Showers', 'Bins', 'Wi-Fi', 'Step-free'}
# Sights travellers can rate (quest landmarks, js/quests.js): id -> (lat, lon). A rating counts only from within 15 km.
SIGHTS = {m[0]: (float(m[1]), float(m[2])) for m in re.findall(r"\['([a-z0-9]+)','(?:[^'\\]|\\.)*',(-?[\d.]+),(-?[\d.]+)\]", open(os.path.join(os.path.dirname(__file__), '..', 'js', 'quests.js'), encoding='utf-8').read())}


def km(a, b):
    x = math.radians(b[1] - a[1]) * math.cos(math.radians((a[0] + b[0]) / 2)); y = math.radians(b[0] - a[0])
    return 6371 * math.hypot(x, y)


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


def review(d):
    """A traveller's review of a night: 1-5 stars and the date slept, at most two years ago. Notes and reviews carry rid, so their writer can take them back."""
    out = {'rid': d['rid']} if re.fullmatch(r'h[0-9a-f]{16}', str(d.get('rid'))) else {}
    try:
        days = (datetime.now(timezone.utc).date() - datetime.strptime(d['slept'], '%Y-%m-%d').date()).days
    except Exception:
        return out
    return {**out, 'stars': d['stars'], 'slept': d['slept']} if type(d.get('stars')) is int and 1 <= d['stars'] <= 5 and -1 <= days <= 732 else out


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
                           'quiet': max(0, min(5, int(d.get('quiet') or 0))), 'has': [h for h in (d.get('has') or [])[:10] if h in HAS], 'note': s(d.get('note'), 500), **review(d),
                           **({'dog': d['dog']} if d.get('dog') in ('yes', 'leashed', 'no') else {}), **({'view': d['view']} if d.get('view') in ('wow', 'nice', 'none') else {}), **({'sig': int(d['sig'])} if str(d.get('sig')) in ('0', '1', '2') else {}), **({'op': s(d['op'], 20)} if d.get('op') else {}),
                           **({'ko': d['ko'], 'kt': d['kt'] if d.get('kt') in ('evening', 'night', 'morning') else ''} if ov == 'no' and d.get('ko') in ('police', 'owner', 'other', 'yes') else {}),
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
    if k == 'g':  # a traveller's 1-5 star rating of a sight they slept near (gold, silver and bronze medals in the app)
        sid, st = s(d.get('sight'), 20), d.get('stars')
        if sid not in SIGHTS or type(st) is not int or not 1 <= st <= 5 or km((base['lat'], base['lon']), SIGHTS[sid]) > 15:
            return None
        return 'grades', {**base, 'sight': sid, 'stars': st}
    if k == 'o':  # a campsite or parking owner's own details for their listing (free, never changes ranking)
        web = s(d.get('web'), 120)
        if not s(d.get('spot_key'), 40) or not re.match(r'^https?://[\w.-]+\.[a-z]{2,}(/|$)', web, re.I):
            return None
        return 'owners', {**base, 'spot_key': s(d['spot_key'], 40), 'name': s(d.get('name'), 60), 'note': s(d.get('note'), 300), 'price': s(d.get('price'), 30),
                          'season': s(d.get('season'), 40), 'web': web, 'phone': s(d.get('phone'), 24), 'late': d.get('late') is True, 'ok': False}
    return None


def one_knock(rs):
    """Moved on (ko), then told who and when within a day: the later report replaces the first, so one van counts once."""
    t = lambda r: datetime.fromisoformat(r['created_at'].replace('Z', '+00:00'))
    ks = [r for r in rs if r.get('ko')]
    return [r for r in rs if not r.get('ko') or not any(x['device'] == r['device'] and x['spot_key'] == r['spot_key'] and timedelta(0) < t(x) - t(r) < timedelta(days=1) for x in ks)]


def host(u):
    return re.sub(r'^www\.', '', urlparse(u).hostname or '').lower()


def osm_website(key):
    """The website OpenStreetMap lists for a spot, from its data tile."""
    try:
        t, lon, lat = key.split(':')[:3]
        tile = os.path.join(os.path.dirname(OUT), 't', f'{math.floor(float(lat))}_{math.floor(float(lon))}.json')
        for x in json.load(open(tile)):
            if x[0] == t and f'{x[1]:.4f}' == lon and f'{x[2]:.4f}' == lat:
                g = x[4] if len(x) > 4 else {}
                return g.get('website') or g.get('contact:website') or ''
    except Exception:
        pass
    return ''


def verify(o):
    """An owner is verified when their website links to this spot on Stillspot (the badge), and, if
    OpenStreetMap lists a website for the spot, it is that same site."""
    known = osm_website(o['spot_key'])
    if known and host(known) != host(o['web']):
        return False
    try:
        req = urllib.request.Request(o['web'], headers={'User-Agent': 'StillspotOwnerCheck/1.0 (+https://stillspot.app/partners.html)'})
        page = urllib.request.urlopen(req, timeout=15).read(1_000_000).decode('utf-8', 'replace').lower()
    except Exception:
        return False
    t, lon, lat = o['spot_key'].split(':')[:3]
    return 'josefhughes.github.io/campervan' in page and (f'{t},{float(lat)},{float(lon)}' in page or f'{t},{lat},{lon}' in page or '/campervan/s/' in page)


def main():
    try:
        db = json.load(open(OUT))
    except Exception:
        db = {}
    db = {k: db.get(k, []) for k in ('reports', 'spots', 'pins', 'flags', 'owners', 'grades')}
    blocked = set(open(BLOCK).read().split()) if os.path.exists(BLOCK) else set()
    seen = {x['id'] for k in db for x in db[k]}
    raw = ''
    for url in (f'{POSTS}?since=12h', f'{NTFY}/{TOPIC}/json?poll=1&since=12h'):  # our server first, ntfy is the fallback
        try:
            raw += urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'stillspot-community-job'}), timeout=60).read().decode() + '\n'
        except Exception as e:
            print('could not read', url, e)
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
    db['reports'] = [r for r in db['reports'] if r['created_at'] > cut and r.get('device') not in blocked and r.get('rid') not in blocked]
    db['reports'] = one_knock(db['reports'])
    db['spots'] = [x for x in db['spots'] if x.get('device') not in blocked]
    # One rating per sight and device (the latest), kept two years like reports.
    lastg = {}
    for x in db['grades']:
        if x.get('device') not in blocked and x['created_at'] > cut: lastg[(x['sight'], x.get('device'))] = x
    db['grades'] = list(lastg.values())
    # One listing per spot and device (the latest), verified against the owner's website once a week.
    last = {}
    for o in db['owners']:
        if o.get('device') not in blocked:
            last[(o['spot_key'], o['device'])] = o
    ago = lambda d: (datetime.now(timezone.utc) - timedelta(days=d)).strftime('%Y-%m-%dT%H:%M:%SZ')
    for o in last.values():  # waiting owners daily, verified ones weekly
        if o.get('checked', '') < ago(7 if o['ok'] else 1):
            o['ok'], o['checked'] = verify(o), now
    db['owners'] = list(last.values())
    # Posts reported by 3 or more different devices are removed for everyone.
    by = {}
    for f in db['flags']:
        by.setdefault(f['target'], set()).add(f['device'])
    gone = {t for t, devs in by.items() if len(devs) >= 3}
    for k in ('reports', 'spots', 'pins', 'owners', 'grades'):
        db[k] = [x for x in db[k] if x['id'] not in gone]
    db['flags'] = [f for f in db['flags'] if f['created_at'] > cut]
    for k in db:
        db[k].sort(key=lambda x: x['created_at'])
    # A review's photo is shown once it has been looked at (tools/photos.py): pic 1 shown, 0 refused, none while it waits.
    try:
        ph = json.loads(urllib.request.urlopen(urllib.request.Request(PHOTOS, headers={'User-Agent': 'stillspot-community-job'}), timeout=60).read())
        pic = {**dict.fromkeys(ph['no'], 0), **dict.fromkeys(ph['ok'], 1)}
        for r in db['reports']:
            r.pop('pic', None)
            if r.get('rid') in pic:
                r['pic'] = pic[r['rid']]
    except Exception as e:
        print('could not read', PHOTOS, e)
    # Open data: traveller checks as GeoJSON under ODbL, without device ids.
    feats = [{'type': 'Feature', 'geometry': {'type': 'Point', 'coordinates': [r['lon'], r['lat']]},
              'properties': {k: r[k] for k in ('spot_key', 'overnight', 'dog', 'view', 'price', 'quiet', 'has', 'note', 'stars', 'slept', 'sig', 'op', 'tilt', 'db', 'ko', 'kt', 'created_at') if k in r}} for r in db['reports']]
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
