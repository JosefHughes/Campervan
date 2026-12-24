import sys, re, json, glob, os, time, urllib.parse, concurrent.futures as cf
from collections import defaultdict
sys.path.insert(0, 'tools')
import web_check as w
KEY = re.compile(r'\d\s*(?:kr\b|nok\b|dkk\b|,-|:-|€|eur)|(?:kr|nok|dkk|€)\.?\s*\d|toalet|toilet|\bwc\b|dusj|brus|\bbad\b|shower|vann|vand|water|strøm|\bel\b|sähkö|electric|power|tømm|tømn|dump|empty|septik|kemi|tyhj|sanit|servicebyg|suihku|vesi|huolto|pris|price|hinn|hinta|døgn|natt|\bnat\b|vrk|yö', re.I)
LAND = {c: w.outline(c) for c in ('Norway', 'Denmark', 'Finland')}; TLD = {'no': 'Norway', 'dk': 'Denmark', 'fi': 'Finland'}
where = defaultdict(set); land = {}
for f in glob.glob('data/t/*.json'):
    la, lo = map(int, os.path.basename(f)[:-5].split('_'))
    if la < 54 or not 4 <= lo < 32: continue
    for r in json.load(open(f)):
        if r[0] in ('camp', 'mh') and isinstance(r[4], dict) and r[4].get('website'):
            c = next((c for c in LAND if LAND[c](r[1], r[2])), None)
            x = r[4]['website'].split(';')[0].strip(); x = x if re.match(r'https?://', x) else 'https://' + x
            c = c or TLD.get(urllib.parse.urlsplit(x).netloc.rsplit('.', 1)[-1])
            if c: where[x].add(r[3]); land[x] = c
hosts = defaultdict(list)
for u in where:
    h = urllib.parse.urlsplit(u).netloc.lower()
    if h and not w.SKIP.search(h): hosts[h].append(u)
def one(h, us):
    out = []; rp = w.robots(h, urllib.parse.urlsplit(us[0]).scheme)
    for u in us:
        if not rp.can_fetch(w.UA, u): continue
        try: b, final = w.get(u); time.sleep(1)
        except Exception as e: out.append((u, 'ERR ' + type(e).__name__, [])); continue
        pg = w.Page(); pg.feed(b); ps = [(final, ''.join(pg.out))]
        for v in w.pages(pg.links, final)[:5] if len(us) <= 3 else ():
            if not rp.can_fetch(w.UA, v): continue
            try: b2, _ = w.get(v); p2 = w.Page(); p2.feed(b2); ps.append((v, ''.join(p2.out))); time.sleep(1)
            except Exception: pass
        seen = set(); ls = []
        for v, t in ps:
            L = [re.sub(r'[^\S\t]+', ' ', x).strip(' ') for x in t.split('\n')]; L = [x for x in L if x.strip()]
            keep = {j for i, x in enumerate(L) if KEY.search(x) for j in range(i - 3, i + 3)}; ls.append('@@ ' + v)
            for i, x in enumerate(L):
                if i in keep and (x not in seen or len(x) < 40): seen.add(x); ls.append(x[:400])
        out.append((u, 'ok', ls[:300]))
    return out
print('hosts', len(hosts), flush=True)
with cf.ThreadPoolExecutor(64) as ex:
    for f in cf.as_completed([ex.submit(one, h, us) for h, us in hosts.items()]):
        try:
            for u, st, ls in f.result(): print('SITE ' + json.dumps([land[u], u, sorted(map(str, where[u])), st, ls], ensure_ascii=False), flush=True)
        except Exception as e: print('host failed', e)
