"""Read each campsite's and motorhome area's own website and note whether it says dogs are welcome, welcome
on a lead, or not allowed, when it is open (tools/season.py) and, in the countries of LANDS, what a night costs and what is there
(tools/onsite.py: "pr", "pq", "cu", "two", "has"). The number to call (tools/phones.py) becomes the tag "_tel": [number, date]. Stores {"t": date, "dog": "yes"|"leashed"|"no",
"q": the sentence it says it in, "all": 1 or "open": [first month, last month], "oq": the sentence} as tag "_web"
on the spot in base/t, and what is there as the map's own tags where the map does not say, so the app can show "Its own website, checked <month>" with the quote.
Where the pages name the place and speak as a campsite does (proves()), the spot gets "_site": the date, and "_sq": the words that say a traveller's own van or tent may stay (tools/stays.py). That is one of the two sources
tools/publish.py asks for before anybody sees a place; an answer about dogs alone proves nothing. Viewpoints with a website are read for this only.
A website that is gone (no such name, no such page, a parked or resold domain) gets the tag "_gone": the date. The app then leaves the link out and
says so. When only the page is gone and the site's front page names the place, "website" becomes the front page.
Polite: obeys robots.txt, one request at a time per site with a pause, at most CAP pages per site per run,
skips booking platforms and other spot apps (their listings are not ours to read). Standard library only.
Usage: python3 tools/web_check.py [max_urls] [--box=lat1,lat2,lon1,lon2]   |   python3 tools/web_check.py --selftest"""
import json, glob, gzip, io, os, re, socket, sys, time, html, urllib.request, urllib.parse, urllib.robotparser, concurrent.futures as cf
from html.parser import HTMLParser
from collections import Counter, defaultdict
from datetime import date
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from season import season, names_it, fold, GENERIC
from onsite import price, facilities
from phones import phone
from stays import stays, over, own, tents, WORD
from clean_places import CAMPW, forget

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UA = 'StillspotBot/1.0 (+https://stillspot.app/legal.html#bot)'
CAP, PAUSE, CREWS, WORKERS, TIMEOUT, MAXB = 250, 1.0, 4, 40, 12, 1_500_000
SKIP = re.compile(r'(^|\.)(facebook|instagram|booking|airbnb|tripadvisor|park4night|campercontact|pitchup|acsi|eurocampings|hipcamp|1nitetent|campspace|nomady|google|goo\.gl|youtube|wikipedia|wikidata|linktr|tiktok|x|twitter|husbil|promobil|alpacacamping|hinterland|avtokampi|roadsurfer|goedkamp|campingfrance|farmcamps|camping\.info|bobilplassen|campingferie|le-camping)\.')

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


# What a campsite's own site talks about: pitches, money, how to reach it, booking or season, what is there. A directory that asks "is this your business?" is nobody's word.
SIGNS = [re.compile(x, re.I) for x in (
    r'stellpl|ställpl|standpl|pitch|emplacement|tomt|parcela|piazzol|staanplaats|kampeerplaats|autocamper|b[ou]bil|husbil|wohnmobil|motorhome|camper|caravan|campingvogn|standplass|teltpla|plassar for|campeggio|matkailuauto|husvagn|touring|vaunupaik|telttapaik|enhet|stæplads|pladser|miejsc|stání|parcel|alvéol',
    r'(€|£|\bEUR\b|\bSEK\b|\bNOK\b|\bDKK\b|\bCHF\b|\bPLN\b|\bzł\b|\bKč\b|\bkr\b|\bkn\b|\bHUF\b|\bFt\b|:-)',
    r'(\+\d{2}|\b0\d)[\d /().-]{6,}|[\w.-]+@[\w-]+\.\w',
    r'\bbook|boka\b|bokning|buch(en|ung)|reserv|réserv|prenot|varaus|bestill|rezerv|säsong|saison|season|sæson|sesong|stagione|temporada|seizoen|kausi|öppet|öffnungs|ouvert|geöffnet|geopend|abierto|aperto|åpent|åbent|avoinna',
    r'dusch|dusj|shower|douche|ducha|docce|suihku|brusebad|toilet|toalett|sanit|servizi igienici|\baseos?\b|\bwc\b|electri|électri|\bstrøm|\bel\b|strom\b|stroom|sähkö|elettric')]
CLAIM = re.compile(r"(own|manage|claim) (this|your) (business|listing|place|campsite|property|page|spot)|is this your (business|campsite|listing)|(är|är detta) din (verksamhet|camping)\?|eigentümer dieses (platzes|eintrags)|êtes-vous (le )?propriétaire|¿es (este )?tu negocio|sei il proprietario", re.I)


def proves(text, name, kind='camp', menu=()):
    """The words that show that the place is there and is what we say, or '': the pages name it and, for a place to sleep, speak of camping, of three more things only a campsite's
    own site does (two when it names several kinds of guests), and say that a traveller's own van, caravan or tent may stay (tools/stays.py). menu: lines of the site's front page, which on a chain's or town's site speak of its other places."""
    if not name or CLAIM.search(text) or not names_it(text, name): return ''
    if kind == 'view': return name
    if not CAMPW.search(text): return ''
    q = stays('\n'.join(x for x in text.split('\n') if x.strip() not in menu))
    kinds = {w[:5].lower() for w in WORD.findall(q) if own(w)}
    return q if sum(bool(r.search(text)) for r in SIGNS) >= (2 if len(kinds) > 1 and not tents(q) else 3) else ''   # a small campsite's one page: "plass for telt, bobil og campingvogn" and how to call


def unproven(text, name):
    """Why proves() found nothing, in a word, and up to three lines that name a vehicle: what the log shows, so that the next gap in stays.py's words can be found by reading it."""
    if len(text.split()) < 40: return 'empty page', []
    if CLAIM.search(text): return 'directory', []
    if not names_it(text, name): return 'other name', []
    if over(text): return 'closed or not for travellers', [over(text)]
    said = [re.sub(r'\s+', ' ', x).strip()[:160] for x in dict.fromkeys(text.split('\n')) if any(map(own, WORD.findall(x)))]
    signs = [i for i, r in enumerate(SIGNS) if not r.search(text)]
    return ('no camp word' if not CAMPW.search(text) else f'signs missing {signs}' if len(signs) > 2 else 'no words for a van'), said[:3]


def quote(s):
    s = re.sub(r'\s+', ' ', s).strip()
    if len(s) <= 140: return s
    m = re.search(DOGW, s, re.I); a = max(0, min(m.start() - 50, len(s) - 140)) if m else 0
    return ('…' if a else '') + s[a:a + 138].strip() + '…'


# ---------- fetching ----------
ON = '/camping '   # read first, as a page called Camping is
class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True); self.out, self.links, self.hide, self.href, self.atext = [], [], 0, None, []
    def handle_starttag(self, tag, a):
        if tag in ('script', 'style', 'noscript', 'template', 'svg'): self.hide += 1
        # What a page made by script, in frames or that only sends you on does say: its description, and where it goes.
        if tag == 'meta' and (dict(a).get('name') or '').lower() == 'description': self.out.append('\n' + (dict(a).get('content') or '') + '\n')
        if tag == 'meta' and (dict(a).get('http-equiv') or '').lower() == 'refresh' and (m := re.search(r"url\s*=\s*['\"]?([^'\"]+)", dict(a).get('content') or '', re.I)): self.links.append((m[1], ON))
        if tag == 'frame': self.links.append((dict(a).get('src'), ON))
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
        if '\ufffd' in t and not re.search('[\x80-\ufffc]', t): t = b.decode('cp1252', 'replace')   # an old page that says it is UTF-8
        if WALL.search(t[:3000]): raise OSError('asks for a person')  # not the site's own words: unread, so what we knew stays
        return t, r.geturl()


# A domain nobody uses, as its seller or web hotel says it, and names once a campsite's that now carry somebody else's
# articles about camping, casinos or house prices (read by hand, 2026-12-25).
PARKED = re.compile(r"hosted by one\.com|parked at loopia|this domain is for sale|the website is currently not available|hemsidan ej tillgänglig|det finns inget på den här domänen|homepage is not published|namebright - coming soon|^\s*no domain\s*$", re.I)
WHY = Counter()  # why sites were not read, for the log
RESOLD = {'byecamping.se', 'blattnickselecamping.se', 'citycamphalmstad.se', 'dalabadetscamping.se', 'duseudde.se', 'eklundsnas.se', 'eknanaturcamping.com', 'farstanashf.se', 'fnj.se', 'fosselv-camping.no', 'fredrikstadmotel.no', 'klacken.com', 'moosecamp.se', 'sandskogenscamping.se'}


def nameless(host):
    """True when the name server says there is no such name, with or without www; a server that does not answer says nothing."""
    def no(h):
        try: socket.getaddrinfo(h.encode('idna').decode(), 443); return False
        except socket.gaierror as e: return e.errno in (socket.EAI_NONAME, getattr(socket, 'EAI_NODATA', -5))
    h = host.split(':')[0]; return no(h) and no(h[4:] if h.startswith('www.') else 'www.' + h)


def its_site(text, name, host):
    """Is this front page the place's own, or one that names it? More forgiving than names_it: "Håveruds Camping" is Håverud Camping, and e4anscamping.com is E4ans Camping's."""
    ws = [w for w in re.findall(r'[a-z0-9]+', fold(name)) if len(w) >= 5 and w not in GENERIC]
    return names_it(text, name) or len(fold(name)) > 6 and re.sub(r'\W', '', fold(name)) in re.sub(r'\W', '', host) or any(re.search(rf'\b{w}s?\b', fold(text)) for w in ws)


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
    r'((?:^|/)(?:\w\w/)?camping(?:en|pladsen|plassen)?/? |emplacement|parcel|piazzol|kampeer|kampeerplaats|camperplaats|toerplaats|stellpl|standpl|zeltpl|wohnmobil|ställpl|stallpl|husbil|b[ou]bil|autocamper|motorhome|pitch|touring|tents?\b|teltpl|tältpl|campingtomt|campingplads|campingenhed|leirint|vaunupaik|autocaravan|area-sosta)',
    r'(pris|price|preis|tarif|tariff|prijz|hinta|hinnat|avgift|rates)',
    r'(facilit|servic|bekväml|ställpl|stallpl|husbil|bobil|autocamper|motorhome|wohnmobil|stellpl|campingtomt|camping-?plats|pitch|om-oss|om oss|about|om-camping|om camping|utrust|ausstattung)',
    r'(öppet|öppettid|oppettid|åpning|åbning|öffnung|opening|säsong|sesong|sæson|season|saison|aukiolo|openings|ouvert)',
    r'(dog|pet|hund|chien|animaux|hond|huisdier|perro|mascota|cani|koira|lemmik|haustier|rules|regler|regeln|règlement|reglement|faq|vanliga|praktisk|practical|info)')]
MOST = 7  # pages of one site that is about one place
CONTACT = re.compile(r'kontakt|contact|contatt|yhteys|ota yhteyttä|hitta oss|find us', re.I)  # read as well when the others give no number


def pages(links, final, kinds=KINDS):
    """The addresses to read next on the same site, best first."""
    bare = lambda h: h.lower().removeprefix('www.'); host, by, seen = bare(urllib.parse.urlsplit(final).netloc), [[] for _ in kinds], {final.rstrip('/')}
    for href, txt in links:
        try: v = urllib.parse.urljoin(final, html.unescape(href or '').strip()).split('#')[0]; u = urllib.parse.urlsplit(v)
        except ValueError: continue
        if bare(u.netloc) != host or v.rstrip('/') in seen or re.search(r'\.(pdf|jpe?g|png|webp|gif|zip|docx?|xlsx?)$', u.path, re.I): continue
        k = next((i for i, r in enumerate(kinds) if r.search(urllib.parse.unquote(u.path) + ' ' + txt)), None)
        if k is not None: seen.add(v.rstrip('/')); by[k].append(v)
    return [v for n in range(MOST) for vs in by for v in vs[n:n + 1]]


def onward(page, text, final):
    """Where a front page with hardly a word on it sends its visitors on the same site ("Videresender til norsk versjon..."), or ''."""
    same = lambda v: urllib.parse.urlsplit(v).netloc.lower().removeprefix('www.') == urllib.parse.urlsplit(final).netloc.lower().removeprefix('www.') and v.split('#')[0].rstrip('/') != final.rstrip('/')
    if len(text.split()) >= 40: return ''
    try: ls = [(urllib.parse.urljoin(final, h.strip()), t) for h, t in page.links if h and not re.match(r'\s*(mailto|tel|javascript):', h, re.I)]
    except ValueError: return ''
    ls = [(v, t) for v, t in ls if same(v)]; return next((v for v, t in ls if t == ON), ls[0][0] if 0 < len(ls) <= 3 else '').split('#')[0]


def below(urls, final):
    """Of a chain's or a town's site only the pages under the place's own: firstcamp.se/destinationer/orsa-dalarna/camping tells what is there, its front page does not."""
    own = urllib.parse.urlsplit(final).path.strip('/') and final.split('?')[0].rstrip('/') + '/'
    return [v for v in urls if own and v.startswith(own)]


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


# "First Camp Glyttinge – Linköping är öppen året om" on the page of Vadstena: a chain's page that talks of a sister site.
SISTER = re.compile(r'[^.!?\n\t]*\bFirst Camp ([A-ZÅÄÖÆØ][^.!?,\n\t]*)[^.!?\n\t]*[.!?]?')


def own_words(text, about):
    """The text without sentences that name a First Camp other than this one (about: its name and its address)."""
    ours = fold(about)
    return SISTER.sub(lambda m: m[0] if any(w in ours for w in re.findall(r'[a-z]{4,}', fold(m[1])[:40]) if w not in GENERIC) else '', text)


# Where a night's price and what is there are read, by the language and the money tools/onsite.py knows.
LANDS = {'Sweden': ('se', 'SEK', 46), 'Norway': ('no', 'NOK', 47), 'Denmark': ('dk', 'DKK', 45), 'Finland': ('fi', 'EUR', 358)}


# Clubs and chains that take caravans and motorhomes on every pitch site they have, and lists that say it of each place (read by hand, 2026-12-28).
EVERY = {'caravanclub.co.uk', 'campingandcaravanningclub.co.uk', 'knauscamp.de', 'firstcamp.se', 's-kaupat.fi'}


def check_host(host, urls, names, today, onsite={}, codes={}, kinds={}):
    """{url: what it says, {} when nothing, {'gone': 1} when there is no such site or page, or None when it could not be read}"""
    out, scheme = {}, urllib.parse.urlsplit(urls[0]).scheme; front = f'{scheme}://{host}/'; home = None
    if host.removeprefix('www.') in RESOLD or nameless(host): return {u: {'gone': 1} for u in urls}
    rp = robots(host, scheme)
    if not rp.can_fetch(UA, urls[0]) and not rp.can_fetch(UA, front): WHY['robots.txt'] += len(urls); return {u: None for u in urls}
    deep = len(urls) <= 3  # a site with many spots is a directory: read only each spot's own page
    menu = None
    down = 0  # addresses in a row that did not answer: after three the whole site is taken to be down
    for u in urls[:CAP]:
        if down == 3: out[u] = None; continue
        if not rp.can_fetch(UA, u): out[u] = None; continue
        moved = False
        try:
            try: body, final = get(u)
            except urllib.error.HTTPError as e:  # the page is gone: the site's front page may still tell
                if e.code not in (404, 410) or not rp.can_fetch(UA, front): raise
                time.sleep(PAUSE); moved = True
                if urllib.parse.urlsplit(u).path.strip('/') == '' and not home: front = f'https://{host.removeprefix("www.") if host.startswith("www.") else "www." + host}/'
                try: home = home or get(front)
                except OSError: raise e
                body, final = home
            time.sleep(PAUSE); down = 0
        except urllib.error.HTTPError as e: out[u] = {'gone': 1} if moved and e.code in (404, 410) else None; down = 0; WHY[e.code] += not out[u]; continue
        except Exception as e: out[u] = None; down += 1; WHY[f'{type(e).__name__} {e}'[:70]] += 1; continue
        pg = Page(); pg.feed(body); texts = [''.join(pg.out)]
        if (v := onward(pg, texts[0], final)) and rp.can_fetch(UA, v):
            try: p2 = Page(); b2, v = get(v); p2.feed(b2); time.sleep(PAUSE); pg, final, texts = p2, v, [texts[0] + '\n' + ''.join(p2.out)]
            except Exception: pass
        links = [[h for h, _ in pg.links]]
        if PARKED.search(body[:3000]) or PARKED.search(texts[0][:3000]) or moved and not all(its_site(texts[0], n, urllib.parse.urlsplit(final).netloc) for n in names[u]): out[u] = {'gone': 1}; continue
        for v in pages(pg.links, final)[:MOST - 1] + pages(pg.links, final, [CONTACT])[:1] if deep else below(pages(pg.links, final), final)[:3]:
            if not rp.can_fetch(UA, v) or CONTACT.search(v) and phone([*zip(texts, links)], codes.get(u)): continue
            try:
                b2, _ = get(v); p2 = Page(); p2.feed(b2); texts.append(''.join(p2.out)); links.append([h for h, _ in p2.links]); time.sleep(PAUSE)
            except Exception: pass
        texts = [own_words(x, ' '.join([*names[u], u, final])) for x in texts]
        txt = '\n'.join(texts); a, q = verdict(txt) if deep or not moved else (None, ''); out[u] = {**({'dog': a, 'q': quote(q)} if a else {}), **({'site': final} if moved else {})}
        # A town's or a chain's site has pages about much else: there only those that name the place count.
        if deep or not moved:
            if menu is None and (not deep or urllib.parse.urlsplit(u).path.strip('/')):  # what the front page says of all its places proves nothing about one, unless the site is this one's
                try: pm = Page(); pm.feed((home or rp.can_fetch(UA, front) and get(front))[0]); t = ''.join(pm.out); menu = set() if deep and its_site(' '.join(t.split())[:300], next(iter(names[u])), host) else {x.strip() for x in t.split('\n')}; time.sleep(PAUSE)
                except Exception: menu = set()
            whole = deep and len(urls) == 1 and urllib.parse.urlsplit(u).path.strip('/') == ''
            # An address that now leads to another site is the place's own only if that one carries its name.
            ours = lambda n, h=urllib.parse.urlsplit(final).netloc.removeprefix('www.'): h == urllib.parse.urlsplit(u).netloc.lower().removeprefix('www.') or its_site(' '.join(texts[0].split())[:300], n, h)
            if is_ := {n: q for n in names[u] if ours(n) and (q := proves(txt if whole else '\n'.join(x for x in texts if names_it(x, n)), n, kinds.get(u, 'camp'), menu or ()))}: out[u]['is'] = is_
            elif u in onsite:
                for n in names[u]: print('unproven', n, u, len(texts), *unproven(txt, n) if ours(n) else ('leads to ' + final,), sep='\t')
        # A season only from a page about this one place that names it.
        if (deep or not moved) and len(names[u]) == 1 and names_it(txt, *names[u]):
            out[u].update(season(txt if deep else texts[0], today) or {})  # a chain's pages below are about seasonal pitches, service houses and cabins too
            # A town's or a chain's site has pages about much else: there only those that name the place count.
            own = texts if urllib.parse.urlsplit(u).path.strip('/') == '' else [x for x in texts if names_it(x, *names[u])]
            if n := phone([(x, l) for x, l in zip(texts, links) if x in own], codes.get(u)): out[u]['tel'] = n
            if u in onsite: out[u].update({**(price(own, today, onsite[u]) or {}), **(facilities(own, onsite[u]) or {})})
    if len(urls) > 1 and host.removeprefix('www.') not in EVERY and not (deep and len({' '.join(fold(n).split()[:2]) for u in urls for n in names[u]}) == 1):  # ("Bork Havn" and "Bork Havn Camping" are one site's own) what stands on the pages of two places is a heading or an advertisement, and says nothing about either
        on = defaultdict(set)
        for u, v in out.items():
            for n, q in (v or {}).get('is', {}).items(): on[q].add((urllib.parse.urlsplit(u).path.rstrip('/'), n))
        for v in out.values():
            if v and v.get('is') and not (is_ := {n: q for n, q in v['is'].items() if min(len({p for p, _ in on[q]}), len({n for _, n in on[q]})) < 2 or q == n}): del v['is']
            elif v and v.get('is'): v['is'] = is_
    if len(urls) > 1:  # a chain's or a town's site: a sentence that stands on several of its pages, or on the only page read, is about no one place
        n = Counter(q for v in out.values() if v for q in (v.get('oq'), v.get('pq'))); lone = sum(v is not None for v in out.values()) < 2; t = Counter(v.get('tel') for v in out.values() if v)
        for v in out.values():
            if v and v.get('oq') and (lone or n[v['oq']] > 1): [v.pop(k, None) for k in ('open', 'all', 'oq')]
            if v and v.get('tel') and not deep and t[v['tel']] > 1: del v['tel']  # the switchboard of a town or a chain
            if v and v.get('pq') and n[v['pq']] > 1: [v.pop(k, None) for k in ('pr', 'pq', 'cu', 'two')]
    return out


OUT = os.environ.get('WEB_OUT', '/tmp/web_answers.json')


def crew(job):
    """Read one share of the sites, WORKERS at a time."""
    hosts, *rest = job; res, t0 = {}, time.time()
    with cf.ThreadPoolExecutor(WORKERS) as ex:
        for n, r in enumerate(cf.as_completed([ex.submit(check_host, urllib.parse.urlsplit(us[0]).netloc.lower(), us, *rest) for _, us in hosts])):
            try: res.update(r.result())
            except Exception as e: print('host failed', e)
            if n % 500 == 0: print(n, 'hosts', round(time.time() - t0), 's', flush=True)
    return res, WHY


def main(limit, box):
    files = sorted(glob.glob(os.path.join(ROOT, 'base', 't', '*.json'))); where = defaultdict(set); inside, onsite, codes = {c: outline(c) for c in LANDS}, {}, {}; kinds = {}
    for f in files:
        la, lo = map(int, os.path.basename(f)[:-5].split('_'))
        if not (box[0] <= la < box[1] and box[2] <= lo < box[3]): continue
        for r in json.load(open(f)):
            if r[0] in ('camp', 'mh', 'view') and len(r) > 4 and isinstance(r[4], dict) and r[4].get('website') and (r[3] or r[0] != 'view'):
                w = r[4]['website'].split(';')[0].strip(); w = w if re.match(r'https?://', w) else 'https://' + w
                where[w].add(r[3])
                if r[0] == 'view': kinds.setdefault(w, 'view'); continue
                kinds[w] = r[0]
                c = next((c for c in LANDS if urllib.parse.urlsplit(w).netloc.endswith('.' + LANDS[c][0])), None) or next((c for c in LANDS if inside[c](r[1], r[2])), None)
                if c: onsite[w], codes[w] = LANDS[c][1:]
    hosts = defaultdict(list)
    for u in list(where)[:limit]:
        h = urllib.parse.urlsplit(u).netloc.lower()
        if h and not SKIP.search(h): hosts[h.removeprefix('www.')].append(u)   # one site, however its pages are written
    print('urls', sum(map(len, hosts.values())), 'hosts', len(hosts), flush=True)
    res, t0, today = {}, time.time(), date.today(); hosts = list(hosts.items())
    with cf.ProcessPoolExecutor(CREWS) as crews:  # one process reads pages on one core only
        for r, why in crews.map(crew, [(hosts[i::CREWS], dict(where), today, onsite, codes, kinds) for i in range(CREWS)]): res.update(r); WHY.update(why)
    got = Counter(k for v in res.values() for k in ([v.get('dog') and 'dogs ' + v['dog'], v.get('all') and 'open all year', v.get('open') and 'open for a season', v.get('pr') and 'price', v.get('tel') and 'number to call', v.get('gone') and 'gone', v.get('site') and 'page moved', *v.get('has', ()), v.get('is') and 'proves the place'] if v else ['nothing' if v is not None else 'not read']) if k)
    print('not read:', WHY.most_common(12)); print('done', dict(got), round(time.time() - t0), 's')
    # Kept apart from the tiles, so a push that clashes with other data changes can re-apply them to fresh tiles.
    json.dump({'t': today.isoformat(), 'res': res}, open(OUT, 'w'))
    apply(OUT)


def apply(path):
    """Write saved website answers into the map tiles, matching spots by their website address."""
    saved = json.load(open(path)); today, res, n = saved['t'], saved['res'], 0
    for f in sorted(glob.glob(os.path.join(ROOT, 'base', 't', '*.json'))):
        recs, hit = json.load(open(f)), False
        for r in recs:
            if r[0] not in ('camp', 'mh', 'view') or len(r) < 5 or not isinstance(r[4], dict) or not r[4].get('website'): continue
            w = r[4]['website'].split(';')[0].strip(); v = res.get(w if re.match(r'https?://', w) else 'https://' + w)
            if v is None: continue  # not checked, or unreadable now: keep what we knew
            q = v.get('is', {}).get(r[3]); r[4].pop('_site', None); r[4].pop('_sq', None);
            if q: r[4]['_site'] = today
            if q and r[0] != 'view': r[4]['_sq'] = q
            if r[0] == 'view': hit = True; continue
            forget(r[4]); r[4].pop('_gone', None)  # what the site no longer says goes
            v = dict(v); v.pop('is', None); site = v.pop('site', None)
            if site: r[4]['website'] = site
            if v.pop('gone', None): r[4]['_gone'] = today
            if (tel := v.pop('tel', None)) and not (r[4].get('_list') and r[4].get('phone')): r[4]['_tel'] = [tel, today]  # a number read by hand stays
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
    own = 'Rörbäcks Camping. Husbil och tält 250 SEK per dygn. Boka på 0250-62310. Dusch och toalett.'
    assert proves(own, 'Rörbäcks Camping') and not proves(own, 'Solviks Camping') and not proves(own, '') and not proves(own + ' Own this place? Claim this listing.', 'Rörbäcks Camping')
    assert not proves('Rörbäcks Camping. Best casino sites and house prices of the year.', 'Rörbäcks Camping') and proves('Utsikt från Käringberget', 'Käringberget', 'view')
    # A page that is gone: the front page when it names the place, else no website at all
    global get, nameless, robots, PAUSE
    real, PAUSE = (get, nameless, robots, PAUSE), 0
    web = {'https://a.se/': '<p>Välkommen till Rörbäcks Camping vid sjön', 'https://b.se/': '<title>Hosted by one.com</title>', 'https://d.se/': '<p>Kommunens startsida'}
    def get(u):
        if u in web: return web[u], u
        raise urllib.error.HTTPError(u, 500 if 'e.se' in u else 404, '', {}, None)
    nameless, robots = lambda h: h == 'c.se', lambda h, s: type('R', (), {'can_fetch': lambda *a: True})()
    ask = lambda u: check_host(u.split('/')[2], [u], {u: {'Rörbäcks Camping'}}, date(2026, 12, 25))[u]
    assert its_site('Meny Håveruds Camping', 'Håverud Camping', 'hif.se') and its_site('Hem', 'E4ans Camping', 'e4anscamping.com') and not its_site('Kommunens camping', 'Boda Camping', 'emmaboda.se')
    hear = lambda t, about: own_words(t, about).strip()
    assert below(['https://a.se/d/orsa/camping', 'https://a.se/d/mora/camping', 'https://a.se/camping'], 'https://a.se/d/orsa/') == ['https://a.se/d/orsa/camping'] and not below(['https://a.se/camping'], 'https://a.se/')
    assert hear('First Camp Glyttinge – Linköping är öppen året om.', 'Vätterviksbadet firstcamp.se/vadstena-vattern') == '' and hear('First Camp Åhus – Kristianstad har öppet året om.', 'First Camp Ahus') and hear('Hos First Camp är hundar välkomna.', 'Sunne')
    got = [ask(u) for u in ('https://a.se/', 'https://a.se/old', 'https://b.se/', 'https://c.se/', 'https://d.se/old', 'https://f.se/', 'https://e.se/')]
    web |= {'https://g.se/': '<p>Rörbäcks Camping<a href="/kontakt">Kontakt</a>', 'https://g.se/kontakt': '<p>Växel <a href="tel:0250-62310">Ring</a>'}
    call = check_host('g.se', ['https://g.se/'], {'https://g.se/': {'Rörbäcks Camping'}}, date(2026, 12, 25), {}, {'https://g.se/': 46})['https://g.se/']
    web |= {'https://h.no/': '<title>Rørvik Camping</title><meta http-equiv="refresh" content="0; url=/no/index.html"><p>Videresender til norsk versjon', 'https://h.no/no/index.html': '<p>Plass for telt, bobil og campingvogn. Ring +47 75 12 34 56',
            'https://i.no/': '<title>Bø Camping</title><meta name="description" content="Bø Camping: hytter og plass for telt, bobil og campingvogn, post@i.no"><script>x</script>'}
    sent = check_host('h.no', ['https://h.no/'], {'https://h.no/': {'Rorvik Camping'}}, date(2026, 12, 25))['https://h.no/']
    told = check_host('i.no', ['https://i.no/'], {'https://i.no/': {'Bø Camping'}}, date(2026, 12, 25))['https://i.no/']
    get, nameless, robots, PAUSE = real
    assert sent.get('is') and told.get('is'), (sent, told)
    assert call == {'tel': '+46 25062310'}, call
    assert got == [{}, {'site': 'https://a.se/'}, {'gone': 1}, {'gone': 1}, {'gone': 1}, {'gone': 1}, None], got
    print('web_check selftest ok', len(cases))


if __name__ == '__main__':
    a = [x for x in sys.argv[1:] if not x.startswith('--box=')]; box = next(([float(v) for v in x[6:].split(',')] for x in sys.argv if x.startswith('--box=')), [-90, 90, -180, 180])
    selftest() if a == ['--selftest'] else apply(OUT) if a == ['--apply'] else main(int(a[0]) if a else 10 ** 9, box)
