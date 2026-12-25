import sys, json, re, time, urllib.parse as P, concurrent.futures as cf
from datetime import date
sys.path.insert(0, 'tools')
import web_check as W
from season import season, NAME, ALL, OPEN, D, CAMP, names_it
HIT = re.compile(r'stäng|säsong|öppet|öppettid|öppen|öppna|året (?:runt|om)|vinter|open|closed|season|winter|all year', re.I)
TIME = re.compile(rf'\b(?:{NAME})\b|{D}|året|\byear\b|vinter|winter|säsongen är|stängt för', re.I)
MORE = re.compile(r'öppet|öppettid|oppettid|opening|säsong|sasong|season|kontakt|contact|hitta|vinter|winter|välkommen|start|camping', re.I)
def one(s):
    name, la, lo, w, st, _ = s; u = w.split(';')[0].strip(); u = u if re.match('https?://', u) else 'https://' + u
    o = {'n': name, 'la': la, 'lo': lo, 'u': u, 'st': st}
    h = P.urlsplit(u)
    if W.SKIP.search(h.netloc): return {**o, 'e': 'skip'}
    try:
        rp = W.robots(h.netloc, h.scheme)
        if not rp.can_fetch(W.UA, u): return {**o, 'e': 'robots'}
        try: b, fin = W.get(u)
        except W.urllib.error.HTTPError as e:
            if e.code not in (404, 410): raise
            b, fin = W.get(f'{h.scheme}://{h.netloc}/'); o['front'] = 1
        pg = W.Page(); pg.feed(b); T = [(fin, ''.join(pg.out))]
        more = W.pages(pg.links, fin)
        for href, t in pg.links:
            v = P.urljoin(fin, href or '').split('#')[0]
            if P.urlsplit(v).netloc == P.urlsplit(fin).netloc and v not in more and v.rstrip('/') != fin.rstrip('/') and MORE.search(v + ' ' + t) and not re.search(r'\.(pdf|jpe?g|png)$', v, re.I): more.append(v)
        for v in more[:10]:
            if not rp.can_fetch(W.UA, v): continue
            time.sleep(1)
            try: b2, f2 = W.get(v); p2 = W.Page(); p2.feed(b2); T.append((f2, ''.join(p2.out)))
            except Exception: pass
        o['names'] = names_it('\n'.join(t for _, t in T), name) if name else None
        o['title'] = (re.search(r'<title[^>]*>([^<]*)', b, re.I) or [0, ''])[1].strip()[:80]
        o['len'] = sum(len(t) for _, t in T); o['pages'] = len(T)
        o['season'] = season('\n'.join(t for _, t in T), date.today())
        seen, L = set(), []
        for f, t in T:
            ls = [re.sub(r'\s+', ' ', x).strip() for x in re.split(r'\n', t)]; ls = [x for x in ls if x]
            for i, x in enumerate(ls):
                if not HIT.search(x): continue
                x = x if TIME.search(x) else ' / '.join(ls[i:i + 3])
                if not TIME.search(x): continue
                m = HIT.search(x); x = x[max(0, m.start() - 110):m.end() + 160]
                if x in seen: continue
                seen.add(x); L.append([f, x])
        L.sort(key=lambda y: 0 if ALL.search(y[1]) or CAMP.search(y[1]) and re.search(NAME, y[1], re.I) else 1)
        o['L'] = L[:16]
    except Exception as e: o['e'] = repr(e)[:120]
    return o
S = json.load(open('tmp_sites.json'))
with cf.ThreadPoolExecutor(32) as ex:
    for r in ex.map(one, S): print('@@' + json.dumps(r, ensure_ascii=False), flush=True)
