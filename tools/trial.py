import sys, json, glob, re, zlib, base64, urllib.parse, concurrent.futures as cf
from collections import defaultdict
from datetime import date
sys.path.insert(0, 'tools')
import web_check as W
from season import names_it, fold
where = defaultdict(set); inside = W.outline('Sweden'); no = defaultdict(set)
for f in glob.glob('data/t/*.json'):
    for r in json.load(open(f)):
        if r[0] in ('camp', 'mh') and inside(r[1], r[2]):
            g = r[4] if isinstance(r[4], dict) else {}
            if not g.get('website'): continue
            w = g['website'].split(';')[0].strip(); where[w if re.match(r'https?://', w) else 'https://' + w].add(r[3])
hosts = defaultdict(list)
for u in where:
    h = urllib.parse.urlsplit(u).netloc.lower()
    if h and not W.SKIP.search(h): hosts[h].append(u)
res = {}; on = {u: 'SEK' for u in where}; why = {}
real = W.get
def get(u, tries=2):
    try: return real(u, tries)
    except Exception as e: why[u] = f'{type(e).__name__}: {e}'[:100]; raise
W.get = get
with cf.ThreadPoolExecutor(48) as ex:
    for x in cf.as_completed([ex.submit(W.check_host, h, us, where, date.today(), on) for h, us in hosts.items()]):
        try: res.update(x.result())
        except Exception as e: print('host failed', repr(e))
look = {}; g = {u: why.get(u, 'not tried') for u, v in res.items() if v is None}
for u in ('https://ystadcamping.se/', 'https://www.ystadcamping.se/', 'https://www.sodertalje.se/kultur-och-fritid/natur-och-friluftsliv/farstanas-camping/', 'https://www.sodertalje.se/kultur-och-fritid/natur-och-friluftsliv/farstanas-camping/priser-och-oppettider', 'https://firstcamp.se/', 'https://firstcamp.se/destinationer', 'https://www.krokomsvikenscamping.com/', 'https://krokomvikenscamping.se/', 'https://www.norrkoping.se/', 'https://sandnasetcamping.eu/', 'https://broaslattsgard.se/', 'https://skabram.se/', 'https://www.bodastation.se/'):
    try: b, fin = real(u); pg = W.Page(); pg.feed(b); look[u] = [fin, re.sub(r'\s+', ' ', ''.join(pg.out))[:900], [h for h, _ in pg.links if h and 'destination' in h] if 'firstcamp' in u else []]
    except Exception as e: look[u] = repr(e)
b = base64.b64encode(zlib.compress(json.dumps([{u: v for u, v in res.items()}, g, look]).encode(), 9)).decode()
for i in range(0, len(b), 4000): print('@@' + b[i:i + 4000])
