"""Read each campsite's and motorhome area's own website and note whether it says dogs are welcome, welcome
on a lead, or not allowed, when it is open (tools/season.py) and, in the countries of LANDS, what a night costs and what is there
(tools/onsite.py: "pr", "pq", "cu", "two", "has"). Stores {"t": date, "dog": "yes"|"leashed"|"no",
"q": the sentence it says it in, "all": 1 or "open": [first month, last month], "oq": the sentence} as tag "_web"
on the spot in data/t, and what is there as the map's own tags where the map does not say, so the app can show "Its own website, checked <month>" with the quote.
Polite: obeys robots.txt, one request at a time per site with a pause, at most CAP pages per site per run,
skips booking platforms and other spot apps (their listings are not ours to read). Standard library only.
Usage: python3 tools/web_check.py [max_urls] [--box=lat1,lat2,lon1,lon2]   |   python3 tools/web_check.py --selftest"""
import json, glob, gzip, io, os, re, sys, time, html, urllib.request, urllib.parse, urllib.robotparser, concurrent.futures as cf
from html.parser import HTMLParser
from collections import Counter, defaultdict
from datetime import date
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from season import season, names_it
from onsite import price, facilities
from clean_places import forget

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UA = 'StillspotBot/1.0 (+https://stillspot.app/legal.html#bot)'
CAP, PAUSE, WORKERS, TIMEOUT, MAXB = 250, 1.0, 48, 12, 1_500_000
SKIP = re.compile(r'(^|\.)(facebook|instagram|booking|airbnb|tripadvisor|park4night|campercontact|pitchup|acsi|eurocampings|hipcamp|campspace|nomady|google|goo\.gl|youtube|wikipedia|wikidata|linktr|tiktok|x|twitter|husbil)\.')

# ---------- reading what a page says about dogs ----------
DOGW = r"(dogs?|pets?|hund(?:ar|e|en|er|ene)?|husdjur|husdyr|haustiere?|chiens?|animaux|hond(?:en)?|huisdier(?:en)?|perros?|mascotas?|cani|cane|animali|koira(?:t)?|lemmik(?:it|ki)|cães|cão|animais)"
NO = [r"\bno (dogs|pets)\b", r"\b(dogs|pets) (are )?(not|never) (allowed|permitted|accepted|welcome)", r"\b(dogs|pets) (are )?(strictly )?(prohibited|forbidden|banned)",
      r"\bwe (do not|don't|cannot) (allow|accept) (dogs|pets)", r"\b(dog|pet)[- ]free (site|campsite|park|zone)",
      r"\b(inga|ej|inte) (hundar|husdjur)", r"\b(hundar|husdjur) (är )?(ej|inte) (tillåtna|välkomna)", r"hundförbud", r"\b(hundar|husdjur) (är )?förbjudna",
      r"\b(ingen|ikke) (hunder|hunde|husdyr)\b", r"\b(hunder|hunde|husdyr) (er )?(ikke|ej) (tillatt|tilladt|tilladte|tillatte|velkomne|velkommen)", r"hundeforbud", r"\b(hunder|hunde) (er )?forbudt",
      r"\bkeine (hunde|haustiere)", r"\b(hunde|haustiere) (sind )?(bei uns )?nicht (erlaubt|gestattet|zugelassen|willkommen)", r"hundeverbot", r"\b(hunde|haustiere) (sind )?verboten",
      r"\b(chiens|animaux)( de compagnie)? (ne sont pas|non) (admis|acceptés|autorisés)", r"\b(chiens|animaux)( de compagnie)? (sont )?interdits", r"\bpas d'animaux", r"\bpas de chiens", r"\binterdits? aux (chiens|animaux)",
      r"\bgeen (honden|huisdieren)", r"\b(honden|huisdieren) (zijn )?niet (toegestaan|welkom)", r"\b(honden|huisdieren) (zijn )?verboden",
      r"\bno se (admiten|permiten|aceptan) (perros|mascotas|animales)", r"\b(perros|mascotas|animales) no (admitidos|permitidos)", r"\bprohibid[oa]s? (los )?(perros|mascotas)",
      r"\b(cani|animali)( domestici)? non (sono )?(ammessi|accettati|consentiti)", r"\bvietat[oi] (l'ingresso )?(ai )?(cani|animali)",
      r"\bkoirat kielletty", r"\bei (koiria|lemmikkejä)", r"\blemmikit kielletty", r"\b(cães|animais) não (são )?(permitidos|aceites|admitidos)", r"\bproibid[oa]s? (cães|animais)"]
YES = [r"\b(dogs|pets) (are |is )?(very |most |always |also )?(welcome|allowed|permitted|accepted)", r"\b(dog|pet)[- ]friendly", r"\bwe (welcome|allow|accept) (your )?(well[- ]behaved )?(dogs|pets)",
       r"\b(dog|pet)s? (€|£|\$)\s?\d", r"\b(dog|pet)s? (sek|nok|dkk|kr|eur)\.? ?\d", r"\bper (dog|pet)\b",
       r"\b(hundar|husdjur) (är )?(varmt )?(välkomna|tillåtna)", r"\bhundvänlig", r"\bhund(ar)?:? \d+ ?(kr|sek)",
       r"\b(hunder|hunde|husdyr) (er )?(hjertelig |meget |også )?(velkomne|velkommen|tillatt|tilladt|tilladte|tillatte)", r"\bhundevennlig", r"\bhundevenlig",
       r"\b(hunde|haustiere) (sind )?(bei uns )?(herzlich |gern |gerne |jederzeit |auch )?(willkommen|erlaubt|gestattet)", r"\bhundefreundlich", r"\bhund:? (pro nacht|€ ?\d|\d+[,.]?\d* ?€)",
       r"\b(chiens|animaux)( de compagnie)? (sont )?(les )?(bienvenus|acceptés|admis|autorisés)", r"\b(chien|animal):? \d+[,.]?\d* ?€",
       r"\b(honden|huisdieren) (zijn )?(van harte |ook )?(welkom|toegestaan)", r"\bhondvriendelijk", r"\bhond:? € ?\d",
       r"\b(se )?(admiten|aceptan|permiten) (perros|mascotas|animales)", r"\b(perros|mascotas) (son )?(bienvenid[oa]s|admitid[oa]s|permitid[oa]s)",
       r"\b(cani|animali)( domestici)? (sono )?(ammessi|benvenuti|accettati)", r"\b(koirat|lemmikit) (ovat )?(tervetulleita|sallittu)", r"\b(cães|animais) (são )?(bem-vindos|permitidos|aceites)"]
LEASH = r"(\blead\b|leash|leine|anzuleinen|angeleint|en laisse|kopplad|koppel|\bbånd|\bsnor\b|aangelijnd|guinzaglio|correa|kytke)"
# A "no dogs" about one part of a site (cabins, beach, pool) is not a no for the pitches.
PART = r"(cabin|holiday ?home|house|ferienh[aä]us|ferienunterk|unterkünft|kleinzelt|holiday caravan|static caravan|glamping|patio|decking|pub\b|inn\b|caf[eé]\b|bar\b|vakantie|mökki|chalet|lodge|mobile ?home|bungalow|room|apartment|stug|hytt|hütte|ferienwohnung|mietunterk|appartement|gîte|locatif|hébergement|huisje|accommodat|beach|strand|plage|playa|spiaggia|pool|piscin|zwembad|sanit|restaurant|shop|butik|playground|lekplats|spielplatz|aire de jeux|bad\b|badplats|swim)"
# Sentences about assistance dogs say nothing about pets.
ASSIST = r"(assistance dog|guide dog|service (dog|animal)|blindenhund|assistenzhund|chiens? guides?|chiens? d'assistance|hulphond|geleidehond|perros? gu[ií]a|perros? de asistencia|ledarhund|servicehund)"
BREED = r"(breed|raza|rasse|race|ras\b|rassen|peligros|dangerous|listenhund|kampfhund|catégorie|categorie)"
NO_RE, YES_RE = [re.compile(x) for x in NO], [re.compile(x) for x in YES]


def sentences(text):
    for s in re.split(r'(?<=[.!?])\s+|[\n\t]|•|\|', text):
        s = s.strip()
        if 8 <= len(s) and re.search(DOGW, s, re.I):
            yield s[:400]


def verdict(text):
    """(answer or None, quote) from a page's visible text."""
    yes, no = [], []
    for s in sentences(text):
        lo = re.sub(r'\s+', ' ', s.lower().replace('’', "'")).strip()
        # A question (an FAQ heading) or a sentence about one part of the site (cabins, beach) answers nothing.
        if lo.endswith('?') or lo.startswith('¿') or re.search(PART, lo) or re.search(ASSIST, lo): continue
        if any(r.search(lo) for r in NO_RE):
            if not re.search(BREED, lo): no.append(s)  # "no dangerous breeds" is not "no dogs"
        elif any(r.search(lo) for r in YES_RE):
            yes.append((s, bool(re.search(LEASH, lo))))
    if no and not yes:
        return 'no', no[0]
    if yes and not no:
        s, lead = next((y for y in yes if y[1]), yes[0])
        return ('leashed' if lead else 'yes'), s
    return None, ''


def quote(s):
    s = re.sub(r'\s+', ' ', s).strip()
    if len(s) <= 140: return s
    m = re.search(DOGW, s, re.I); a = max(0, min(m.start() - 50, len(s) - 140)) if m else 0
    return ('…' if a else '') + s[a:a + 138].strip() + '…'


# ---------- fetching ----------
class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True); self.out, self.links, self.hide, self.href, self.atext = [], [], 0, None, []
    def handle_starttag(self, tag, a):
        if tag in ('script', 'style', 'noscript', 'template', 'svg'): self.hide += 1
        if tag == 'a': self.href = dict(a).get('href'); self.atext = []
        if tag in ('p', 'div', 'li', 'br', 'tr', 'h1', 'h2', 'h3', 'h4', 'section'): self.out.append('\n')
        if tag in ('td', 'th'): self.out.append('\t')  # cells of one row stay on one line: tools/stay.py reads price tables
    def handle_endtag(self, tag):
        if tag in ('script', 'style', 'noscript', 'template', 'svg') and self.hide: self.hide -= 1
        if tag == 'a' and self.href: self.links.append((self.href, ' '.join(self.atext))); self.href = None
    def handle_data(self, d):
        if self.hide: return
        self.out.append(d)
        if self.href: self.atext.append(d)


WALL = re.compile(r'<title>\s*(?:One moment, please|Just a moment|Attention Required|Access denied)', re.I)


def get(url, tries=2):
    u = urllib.parse.urlsplit(url.strip())
    url = urllib.parse.urlunsplit(u._replace(netloc=u.netloc.encode('idna').decode(), path=urllib.parse.quote(u.path, safe="%/:=&~+!$,;'@()*"), query=urllib.parse.quote(u.query, safe="%/:=&?~+!$,;'@()*[]"), fragment=''))  # "härnas.se/om oss"
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': 'text/html', 'Accept-Language': 'en,sv,de,fr,nl,da,no,fi'})
    try: r = urllib.request.urlopen(req, timeout=TIMEOUT)
    except urllib.error.HTTPError: raise
    except OSError:  # a slow or broken connection gets one more go
        if tries < 2: raise
        time.sleep(5); return get(url, 1)
    with r:
        if 'html' not in (r.headers.get('Content-Type') or ''): return '', url
        b = r.read(MAXB)
        if b[:2] == b'\x1f\x8b': b = gzip.GzipFile(fileobj=io.BytesIO(b)).read(MAXB * 4) if len(b) < MAXB else b''  # packed, though we did not ask for it
        cs = r.headers.get_content_charset() or (re.search(rb'charset=["\']?([\w-]+)', b[:3000]) or [None, b'utf-8'])[1].decode()
        try: t = b.decode(cs, 'replace')
        except LookupError: t = b.decode('utf-8', 'replace')
        if WALL.search(t[:3000]): raise OSError('asks for a person')  # not the site's own words: unread, so what we knew stays
        return t, r.geturl()


def robots(host, scheme):
    rp = urllib.robotparser.RobotFileParser()
    try:
        req = urllib.request.Request(f'{scheme}://{host}/robots.txt', headers={'User-Agent': UA})
        with urllib.request.urlopen(req, timeout=TIMEOUT) as r: rp.parse(r.read(300_000).decode('utf-8', 'replace').splitlines())
    except urllib.error.HTTPError as e:
        rp.parse([] if e.code >= 404 or e.code < 400 else ['User-agent: *', 'Disallow: /'])
    except Exception:
        rp.parse([])
    return rp


# Which of a site's own pages to read, one of each kind first: prices, what is there, when it is open, rules and dogs.
KINDS = [re.compile(x, re.I) for x in (
    r'(pris|price|preis|tarif|tariff|prijz|hinta|hinnat|avgift|rates)',
    r'(facilit|servic|bekväml|ställpl|stallpl|husbil|bobil|autocamper|motorhome|wohnmobil|stellpl|campingtomt|camping-?plats|pitch|om-oss|om oss|about|om-camping|om camping|utrust|ausstattung)',
    r'(öppet|öppettid|oppettid|åpning|åbning|öffnung|opening|säsong|sesong|sæson|season|saison|aukiolo|openings|ouvert)',
    r'(dog|pet|hund|chien|animaux|hond|huisdier|perro|mascota|cani|koira|lemmik|haustier|rules|regler|regeln|règlement|reglement|faq|vanliga|praktisk|practical|info)')]
MOST = 6  # pages of one site that is about one place


def pages(links, final):
    """The addresses to read next on the same site, best first."""
    host, by, seen = urllib.parse.urlsplit(final).netloc, [[] for _ in KINDS], {final.rstrip('/')}
    for href, txt in links:
        try: v = urllib.parse.urljoin(final, html.unescape(href or '').strip()).split('#')[0]; u = urllib.parse.urlsplit(v)
        except ValueError: continue
        if u.netloc != host or v.rstrip('/') in seen or re.search(r'\.(pdf|jpe?g|png|webp|gif|zip|docx?|xlsx?)$', u.path, re.I): continue
        k = next((i for i, r in enumerate(KINDS) if r.search(urllib.parse.unquote(u.path) + ' ' + txt)), None)
        if k is not None: seen.add(v.rstrip('/')); by[k].append(v)
    return [v for n in range(MOST) for vs in by for v in vs[n:n + 1]]


def outline(country):
    """Is a point in this country? From the app's own map outlines (data/countries.json)."""
    t = json.load(open(os.path.join(ROOT, 'data', 'countries.json'))); (kx, ky), (tx, ty) = t['transform']['scale'], t['transform']['translate']; rings = []
    g = next(g for g in t['objects']['countries']['geometries'] if g['properties']['name'] == country)
    for poly in [g['arcs']] if g['type'] == 'Polygon' else g['arcs']:
        ring = []
        for i in poly[0]:
            x = y = 0; pts = []
            for dx, dy in t['arcs'][i if i >= 0 else ~i]: x += dx; y += dy; pts.append((x * kx + tx, y * ky + ty))
            ring += pts if i >= 0 else pts[::-1]
        rings.append(ring)
    return lambda lon, lat: any(sum((a[1] > lat) != (b[1] > lat) and lon < (b[0] - a[0]) * (lat - a[1]) / (b[1] - a[1]) + a[0] for a, b in zip(r, r[1:] + r[:1])) % 2 for r in rings)


# Where a night's price and what is there are read, by the language and the money tools/onsite.py knows.
LANDS = {'Sweden': ('se', 'SEK'), 'Norway': ('no', 'NOK'), 'Denmark': ('dk', 'DKK'), 'Finland': ('fi', 'EUR')}


def check_host(host, urls, names, today, onsite={}):
    """{url: what it says, {} when nothing, or None when the site could not be read}"""
    out, scheme = {}, urllib.parse.urlsplit(urls[0]).scheme
    rp = robots(host, scheme)
    if not rp.can_fetch(UA, urls[0]) and not rp.can_fetch(UA, f'{scheme}://{host}/'): return {u: None for u in urls}
    deep = len(urls) <= 3  # a site with many spots is a directory: read only each spot's own page
    down = 0  # addresses in a row that did not answer: after three the whole site is taken to be down
    for u in urls[:CAP]:
        if down == 3: out[u] = None; continue
        if not rp.can_fetch(UA, u): out[u] = None; continue
        try:
            try: body, final = get(u)
            except urllib.error.HTTPError as e:  # the page is gone: the site's front page may still tell
                if e.code not in (404, 410) or not deep or urllib.parse.urlsplit(u).path.strip('/') == '' or not rp.can_fetch(UA, f'{scheme}://{host}/'): raise
                time.sleep(PAUSE); body, final = get(f'{scheme}://{host}/')
            time.sleep(PAUSE); down = 0
        except urllib.error.HTTPError: out[u] = None; down = 0; continue
        except Exception: out[u] = None; down += 1; continue
        pg = Page(); pg.feed(body); texts = [''.join(pg.out)]
        for v in pages(pg.links, final)[:MOST - 1] if deep else ():
            if not rp.can_fetch(UA, v): continue
            try:
                b2, _ = get(v); p2 = Page(); p2.feed(b2); texts.append(''.join(p2.out)); time.sleep(PAUSE)
            except Exception: pass
        txt = '\n'.join(texts); a, q = verdict(txt); out[u] = {'dog': a, 'q': quote(q)} if a else {}
        # A season only from a page about this one place that names it.
        if len(names[u]) == 1 and names_it(txt, *names[u]):
            out[u].update(season(txt, today) or {})
            # A town's or a chain's site has pages about much else: there only those that name the place count.
            own = texts if urllib.parse.urlsplit(u).path.strip('/') == '' else [x for x in texts if names_it(x, *names[u])]
            if u in onsite: out[u].update({**(price(own, today, onsite[u]) or {}), **(facilities(own, onsite[u]) or {})})
    if len(urls) > 1:  # a chain's or a town's site: a sentence that stands on several of its pages, or on the only page read, is about no one place
        n = Counter(q for v in out.values() if v for q in (v.get('oq'), v.get('pq'))); lone = sum(v is not None for v in out.values()) < 2
        for v in out.values():
            if v and v.get('oq') and (lone or n[v['oq']] > 1): [v.pop(k, None) for k in ('open', 'all', 'oq')]
            if v and v.get('pq') and n[v['pq']] > 1: [v.pop(k, None) for k in ('pr', 'pq', 'cu', 'two')]
    return out


OUT = os.environ.get('WEB_OUT', '/tmp/web_answers.json')


def main(limit, box):
    files = sorted(glob.glob(os.path.join(ROOT, 'data', 't', '*.json'))); where = defaultdict(set); inside, onsite = {c: outline(c) for c in LANDS}, {}
    for f in files:
        la, lo = map(int, os.path.basename(f)[:-5].split('_'))
        if not (box[0] <= la < box[1] and box[2] <= lo < box[3]): continue
        for r in json.load(open(f)):
            if r[0] in ('camp', 'mh') and isinstance(r[4], dict) and r[4].get('website'):
                w = r[4]['website'].split(';')[0].strip(); w = w if re.match(r'https?://', w) else 'https://' + w
                where[w].add(r[3])
                c = next((c for c in LANDS if urllib.parse.urlsplit(w).netloc.endswith('.' + LANDS[c][0])), None) or next((c for c in LANDS if inside[c](r[1], r[2])), None)
                if c: onsite[w] = LANDS[c][1]
    hosts = defaultdict(list)
    for u in list(where)[:limit]:
        h = urllib.parse.urlsplit(u).netloc.lower()
        if h and not SKIP.search(h): hosts[h].append(u)
    print('urls', sum(map(len, hosts.values())), 'hosts', len(hosts), flush=True)
    res, t0, today = {}, time.time(), date.today()
    with cf.ThreadPoolExecutor(WORKERS) as ex:
        for n, r in enumerate(cf.as_completed([ex.submit(check_host, h, us, where, today, onsite) for h, us in hosts.items()])):
            try: res.update(r.result())
            except Exception as e: print('host failed', e)
            if n % 500 == 0: print(n, 'hosts', round(time.time() - t0), 's', flush=True)
    got = Counter(k for v in res.values() for k in ([v.get('dog') and 'dogs ' + v['dog'], v.get('all') and 'open all year', v.get('open') and 'open for a season', v.get('pr') and 'price', *v.get('has', ())] if v else ['nothing' if v is not None else 'not read']) if k)
    print('done', dict(got), round(time.time() - t0), 's')
    # Kept apart from the tiles, so a push that clashes with other data changes can re-apply them to fresh tiles.
    json.dump({'t': today.isoformat(), 'res': res}, open(OUT, 'w'))
    apply(OUT)


def apply(path):
    """Write saved website answers into the map tiles, matching spots by their website address."""
    saved = json.load(open(path)); today, res, n = saved['t'], saved['res'], 0
    for f in sorted(glob.glob(os.path.join(ROOT, 'data', 't', '*.json'))):
        recs, hit = json.load(open(f)), False
        for r in recs:
            if r[0] not in ('camp', 'mh') or not isinstance(r[4], dict) or not r[4].get('website'): continue
            w = r[4]['website'].split(';')[0].strip(); v = res.get(w if re.match(r'https?://', w) else 'https://' + w)
            if v is None: continue  # not checked, or unreadable now: keep what we knew
            forget(r[4])  # what the site no longer says goes
            if v:
                new = {k: q for k, q in v.get('has', {}).items() if k not in r[4]}  # the map's own answer stays
                r[4].update(dict.fromkeys(new, 'yes')); r[4]['_web'] = {'t': today, **{k: x for k, x in v.items() if k != 'has'}, **({'has': new} if new else {})}; n += 1
            hit = True
        if hit: json.dump(recs, open(f, 'w'), separators=(',', ':'), ensure_ascii=False)
    print('applied', n, 'answers')


def selftest():
    cases = [('Dogs are welcome on a lead. Showers included.', 'leashed'), ('Hundar är välkomna!', 'yes'), ('Inga hundar tillåtna på campingen.', 'no'),
             ('Keine Hunde erlaubt.', 'no'), ('Hunde sind herzlich willkommen', 'yes'), ('Les chiens sont acceptés tenus en laisse.', 'leashed'),
             ('Honden zijn welkom', 'yes'), ('Pets are welcome. No dogs in the cabins.', 'yes'), ('No dogs allowed in our holiday homes.', None),
             ('Dogs welcome. No dogs allowed.', None), ('Hund 30 kr/natt', 'yes'), ('Animaux interdits sur le camping', 'no'), ('Opening hours 8-20', None),
             ('Hunde er velkomne, men skal holdes i snor.', 'leashed'), ('We do not accept pets.', 'no'), ('Koirat tervetulleita', 'yes'),
             ('Are pets allowed?', None), ('¿Se admiten mascotas?', None), ('Dog-Friendly Beaches', None), ('Los bungalow son muy bonitos y aceptan perros!!!!', None),
             ('No se admiten perros de razas consideradas potencialmente peligrosas.', None), ('No se admiten mascotas.', 'no'), ('Se admiten mascotas en parcelas', 'yes'),
             ('Assistance dogs are welcome', None), ('In unseren Ferienhäusern sind Haustiere nicht gestattet.', None), ('The nearest dog friendly pub is The White Heart Inn.', None),
             ('Als Badegäste und Camper auf dem Kleinzeltplatz dürfen Sie keine Hunde mitbringen.', None), ('In den Ferienunterkünften sind bis zu 2 Hunde gestattet.', None)]
    bad = [(t, want, verdict(t)[0]) for t, want in cases if verdict(t)[0] != want]
    for b in bad: print('FAIL', b)
    assert not bad
    assert len(quote('x' * 300 + ' dogs are welcome ' + 'y' * 300)) <= 142
    print('web_check selftest ok', len(cases))


if __name__ == '__main__':
    a = [x for x in sys.argv[1:] if not x.startswith('--box=')]; box = next(([float(v) for v in x[6:].split(',')] for x in sys.argv if x.startswith('--box=')), [-90, 90, -180, 180])
    selftest() if a == ['--selftest'] else apply(OUT) if a == ['--apply'] else main(int(a[0]) if a else 10 ** 9, box)
