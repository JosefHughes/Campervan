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
res = {}; on = {u: 'SEK' for u in where}
with cf.ThreadPoolExecutor(48) as ex:
    for x in cf.as_completed([ex.submit(W.check_host, h, us, where, date.today(), on) for h, us in hosts.items()]):
        try: res.update(x.result())
        except Exception as e: print('host failed', repr(e))
def guess(u):
    h = urllib.parse.urlsplit(u).netloc.lower().removeprefix('www.'); stems = {h.rsplit('.', 1)[0]}; out = []
    for n in where[u]:
        ws = [w for w in re.findall('[a-z0-9]+', fold(n)) if w not in ('och', 'and', 'ab', 'hb')]
        if ws: stems |= {''.join(ws), '-'.join(ws), ''.join(ws[:2]), ws[0] + 'camping', ws[0].rstrip('s') + 'camping', ws[0] + 'scamping'}
    for st in stems:
        for tld in ('se', 'com', 'nu', 'eu', 'net'):
            c = f'{st}.{tld}'
            if '.' in st or c == h or len(st) < 6 or W.nameless(c): continue
            for sch in ('https', 'http'):
                try: b, fin = W.get(f'{sch}://{c}/', 1)
                except Exception as e: continue
                pg = W.Page(); pg.feed(b); t = re.sub(r'\s+', ' ', ''.join(pg.out)); out.append([c, fin, any(names_it(t, n) for n in where[u]), t[:500]]); break
    return u, out
dead = [u for u, v in res.items() if v and v.get('gone')]
with cf.ThreadPoolExecutor(48) as ex: g = dict(ex.map(guess, dead))
look = {}
for u in ('http://www.dalabadetscamping.se/', 'http://www.yttermalungscamping.se/', 'http://www.vnf-camping.se/', 'https://www.angstacamping.se/', 'http://www.jetfloat.nu/'):
    try: b, fin = W.get(u); pg = W.Page(); pg.feed(b); look[u] = [fin, re.sub(r'\s+', ' ', ''.join(pg.out))[:900]]
    except Exception as e: look[u] = repr(e)
b = base64.b64encode(zlib.compress(json.dumps([{u: v for u, v in res.items()}, g, look]).encode(), 9)).decode()
for i in range(0, len(b), 4000): print('@@' + b[i:i + 4000])
