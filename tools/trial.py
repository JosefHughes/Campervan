"""Temporary: reads Swedish campsites' own websites and prints their text, packed, to the job's log, to study the price reader."""
import sys, os, json, glob, zlib, base64, threading, time, urllib.parse as U, urllib.error, concurrent.futures as cf, subprocess, tempfile
sys.path.insert(0, 'tools')
import web_check as W
from collections import defaultdict
shard, of = int(sys.argv[1]), int(sys.argv[2]); ins = W.outline('Sweden'); where = defaultdict(set)
for f in glob.glob('data/t/*.json'):
    for r in json.load(open(f)):
        if r[0] in ('camp', 'mh') and isinstance(r[4], dict) and r[4].get('website') and ins(r[1], r[2]):
            w = r[4]['website'].split(';')[0].strip(); where[w if w.startswith('http') else 'https://' + w].add(r[3])
hosts = defaultdict(list)
for u in where:
    h = U.urlsplit(u).netloc.lower()
    if h and not W.SKIP.search(h): hosts[h].append(u)
hosts = dict(sorted(hosts.items())[shard::of]); lock = threading.Lock()
def pack(o):
    s = base64.b64encode(zlib.compress(json.dumps(o, ensure_ascii=False).encode(), 9)).decode()
    with lock:
        i = os.urandom(4).hex(); n = range(0, len(s), 30000)
        for k in n: print('@@', i, k // 30000, len(n), s[k:k + 30000], flush=True)
def run(h, us):
    rp = W.robots(h, U.urlsplit(us[0]).scheme); deep = len(us) <= 3; down = 0
    for u in us[:30]:
        o = {'u': u, 'names': sorted(where[u]), 'n': len(us), 'pages': []}
        if down == 3 or not rp.can_fetch(W.UA, u): o['err'] = 'down' if down == 3 else 'robots'; pack(o); continue
        try: body, final = W.get(u); time.sleep(1); down = 0
        except Exception as e: o['err'] = repr(e)[:200]; down += not isinstance(e, urllib.error.HTTPError); pack(o); continue
        pg = W.Page(); pg.feed(body); o['final'] = final; o['size'] = len(body); o['pages'].append([final, ''.join(pg.out)]); o['links'] = [(a, t.strip()[:80]) for a, t in pg.links if a][:150]
        todo = W.pages(pg.links, final)[:W.MOST - 1] if deep else []
        for v in todo:
            if not rp.can_fetch(W.UA, v): continue
            try:
                b2, f2 = W.get(v); p2 = W.Page(); p2.feed(b2); o['pages'].append([v, ''.join(p2.out)]); o['links'] += [(a, t.strip()[:80]) for a, t in p2.links if a and W.KINDS[0].search(a + ' ' + t)][:25]; time.sleep(1)
            except Exception as e: o['pages'].append([v, '', repr(e)[:100]])
        for p in o['pages']: p[1] = '\n'.join(x for x in (y.strip(' \r') for y in p[1].split('\n')) if x.strip())[:60000]
        pack(o)
with cf.ThreadPoolExecutor(40) as ex: list(ex.map(lambda kv: run(*kv), hosts.items()))
