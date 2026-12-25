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
onsite = {}
for us in hosts.values():
    for u in us: onsite[u] = next((c for t, c in W.LANDS.values() if U.urlsplit(u).netloc.endswith('.' + t)), 'SEK')
from datetime import date
def run(kv):
    try: r = W.check_host(kv[0], kv[1], where, date.today(), onsite)
    except Exception as e: print('host failed', kv[0], repr(e)[:100], flush=True); return
    pack(r)
with cf.ThreadPoolExecutor(40) as ex: list(ex.map(run, hosts.items()))
