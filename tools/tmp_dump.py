import sys, re, json, glob, os, time, urllib.parse, concurrent.futures as cf
from collections import defaultdict
sys.path.insert(0, 'tools')
import web_check as w
KEY = re.compile(r'\d\s*(?:kr\b|sek\b|:-|€|eur)|(?:kr|sek|€)\.?\s*\d|toalett|toilet|\bwc\b|dusch|shower|vatten|water|\bel\b|elstolp|eluttag|elanslut|elplats|\bström|electric|power|strom|latrin|gråvatten|tömning|dump|empty|servicehus|sanit|pris|price|dygn|natt', re.I)
where = defaultdict(set)
for f in glob.glob('data/t/*.json'):
    for r in json.load(open(f)):
        if r[0] in ('camp', 'mh') and isinstance(r[4], dict) and r[4].get('website'):
            x = r[4]['website'].split(';')[0].strip(); x = x if re.match(r'https?://', x) else 'https://' + x
            if x.split('//')[-1].split('/')[0].endswith('.se') or (r[4].get('phone') or '').startswith('+46'): where[x].add(r[3])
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
            L = [re.sub(r'[^\S\t]+', ' ', x).strip() for x in t.split('\n')]; L = [x for x in L if x]
            keep = {j for i, x in enumerate(L) if KEY.search(x) for j in range(i - 3, i + 3)}; ls.append('@@ ' + v)
            for i, x in enumerate(L):
                if i in keep and (x not in seen or len(x) < 40): seen.add(x); ls.append(x[:500])
        out.append((u, 'ok', ls[:260]))
    return out
print('hosts', len(hosts), flush=True)
with cf.ThreadPoolExecutor(48) as ex:
    for f in cf.as_completed([ex.submit(one, h, us) for h, us in hosts.items()]):
        try:
            for u, st, ls in f.result(): print('SITE ' + json.dumps([u, sorted(map(str, where[u])), st, ls], ensure_ascii=False), flush=True)
        except Exception as e: print('host failed', e)
