import sys, json, glob, socket, time, zlib, base64, re, urllib.parse, urllib.request, urllib.error, concurrent.futures as cf
from collections import defaultdict
sys.path.insert(0, 'tools')
from web_check import get, Page, pages, robots, outline, UA, SKIP, PAUSE
from season import names_it
def err(e):
    if isinstance(e, urllib.error.HTTPError): return str(e.code)
    r = getattr(e, 'reason', e)
    if isinstance(r, socket.gaierror): return f'dns{r.errno}'
    return f'{type(r).__name__}: {r}'[:120]
def doh(h):
    try:
        out = []
        for t in ('A', 'AAAA'):
            d = json.load(urllib.request.urlopen(f'https://dns.google/resolve?name={h.encode("idna").decode()}&type={t}', timeout=10)); out.append((d['Status'], [a['data'] for a in d.get('Answer', [])][:3]))
        return out
    except Exception as e: return str(e)[:80]
def one(host, us, names):
    res = []
    for u in us[:60]:
        s = urllib.parse.urlsplit(u); r = {'u': u, 'n': sorted(names[u])}; res.append(r)
        if not robots(s.netloc, s.scheme).can_fetch(UA, u): r['e'] = 'robots'; continue
        alt = s.netloc[4:] if s.netloc.startswith('www.') else 'www.' + s.netloc
        tries = [u, u.replace('http://', 'https://', 1), f'{s.scheme}://{alt}{s.path}' + ('?' + s.query if s.query else ''), f'{s.scheme}://{s.netloc}/', f'https://{alt}/']
        r['try'] = {}
        for v in dict.fromkeys(tries):
            try: body, final = get(v)
            except Exception as e: r['try'][v] = err(e); time.sleep(.5); continue
            pg = Page(); pg.feed(body); texts = [''.join(pg.out)]; r['ok'] = v; r['final'] = final
            m = re.search(r'<title[^>]*>(.*?)</title>', body, re.S | re.I); r['title'] = m and re.sub(r'\s+', ' ', m[1])[:150]
            r['len'] = len(texts[0]); r['raw'] = len(body); r['names0'] = [names_it(texts[0] + ' ' + (r['title'] or ''), n) for n in r['n']]
            if len(us) <= 3 and not all(r['names0']):
                for w in pages(pg.links, final)[:5]:
                    try: b2, _ = get(w); p2 = Page(); p2.feed(b2); texts.append(''.join(p2.out)); time.sleep(PAUSE)
                    except Exception: pass
            r['names'] = [names_it('\n'.join(texts) + ' ' + (r['title'] or ''), n) for n in r['n']]
            r['text'] = re.sub(r'\s+', ' ', texts[0])[:1200] if not all(r['names']) or v != u else ''
            break
        if not r.get('ok') or r['try']: r['doh'] = doh(s.netloc)
        time.sleep(PAUSE)
    return res
where = defaultdict(set); inside = outline('Sweden')
for f in glob.glob('data/t/*.json'):
    for r in json.load(open(f)):
        if r[0] in ('camp', 'mh') and isinstance(r[4], dict) and r[4].get('website') and inside(r[1], r[2]):
            w = r[4]['website'].split(';')[0].strip(); where[w if re.match(r'https?://', w) else 'https://' + w].add(r[3])
hosts = defaultdict(list)
for u in where:
    h = urllib.parse.urlsplit(u).netloc.lower()
    if h and not SKIP.search(h): hosts[h].append(u)
out = []
with cf.ThreadPoolExecutor(48) as ex:
    for x in cf.as_completed([ex.submit(one, h, us, where) for h, us in hosts.items()]):
        try: out += x.result()
        except Exception as e: print('host failed', repr(e))
b = base64.b64encode(zlib.compress(json.dumps(out).encode(), 9)).decode()
for i in range(0, len(b), 4000): print('@@' + b[i:i + 4000])
