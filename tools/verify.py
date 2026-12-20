"""Official cross-check for Spain and Portugal: read each campsite's and motorhome area's own website and note whether
it is live, says it is a campsite or motorhome area, shows this season (prices or dates for this year or next, or
"open all year") and does not say it has closed for good. Stored as tag "_live" {t, y: season year, all: 1 if open
all year, q: the sentence that shows the season} on the spot in data/t.
A spot is Verified (js/spot.js tierOf) when two independent sources agree within the year: the official tourism
register (_reg, tools/registers.py) and its own website showing this season. A website that says it closed for good
is stored as {t, gone: 1, q} and makes the spot Unchecked until someone looks.
Usage: python3 tools/verify.py [max_sites]     (reads websites, writes data/t; GitHub Actions only, see verify.yml)
       python3 tools/verify.py --apply        (re-apply saved answers to fresh tiles)
       python3 tools/verify.py --count        (Verified counts for Iberia and the sun coast, no network)
       python3 tools/verify.py --selftest"""
import json, glob, os, re, sys, time, html, urllib.parse, concurrent.futures as cf
from collections import defaultdict
from datetime import date, timedelta
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from web_check import Page, get, robots, SKIP, UA, PAUSE, WORKERS

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.environ.get('VERIFY_OUT', '/tmp/verify_answers.json')
READER = 6  # bump when the reading rules change: older answers are dropped unless read again
IBERIA = (35.9, 43.9, -9.6, 4.4)
# The winter launch zone, the sun coast from the Algarve to Valencia: coast boxes, about 25 km inland.
SUN = [(36.9, 37.45, -9.0, -7.35), (36.0, 37.35, -7.35, -6.0), (36.0, 36.95, -6.0, -2.0), (36.7, 37.6, -2.4, -1.5),
       (37.4, 38.0, -1.5, -0.6), (38.0, 39.6, -0.9, 0.25)]
in_box = lambda b, la, lo: b[0] <= la <= b[1] and b[2] <= lo <= b[3]
PYR = [(-1.8, 43.37), (-1.4, 43.27), (-0.7, 42.95), (0.0, 42.7), (0.7, 42.85), (1.4, 42.62), (2.0, 42.45), (2.6, 42.38), (3.3, 42.43)]  # the French border


def in_iberia(la, lo):
    if not in_box(IBERIA, la, lo): return False
    if lo < PYR[0][0]: return True
    for (x1, y1), (x2, y2) in zip(PYR, PYR[1:]):
        if x1 <= lo <= x2: return la < y1 + (y2 - y1) * (lo - x1) / (x2 - x1)
    return la < PYR[-1][1]
in_sun = lambda la, lo: any(in_box(b, la, lo) for b in SUN)

CAMP = re.compile(r'\b(camping|campings|campsite|camp ?site|caravan|autocaravan\w*|auto-caravan\w*|motorhome|camper ?(van|park|area)?|wohnmobil\w*|'
                  r'parque de campismo|campismo|parcelas?|pitch(es)?|stellpl[aä]tze?|emplacements?|kampeerplaats\w*|área de (servicio|pernocta)|'
                  r'area de autocaravanas|área de serviço|aire de camping)\b', re.I)
LODGE = re.compile(r'(bungalow|glamping|burbuja|bubble|mobil ?-?homes?|mobile ?-?homes?|caba[nñ]a|cabin|apartament|chalet|tipi|lodge|casas? rural|alojamiento|privad[ao]|private)', re.I)
VAN = re.compile(r'\b(autocaravan\w*|auto-caravan\w*|caravan(a|as|s|ing)?|motorhomes?|camper(van|vans)?|parcelas?|pitch(es)?|emplacements?|stellpl[aä]tze?|'
                 r'wohnmobil\w*|wohnwagen|furgonetas?|kampeerplaats\w*|camperplaats\w*|tenda|tiendas? de campaña)\b', re.I)
GONE = re.compile(r'(cerrad[oa] (definitivamente|permanentemente)|cierre definitivo|hemos cerrado|ya no est[aá] (operativ|abiert)|'
                  r'encerrad[oa] definitivamente|encerramento definitivo|permanently closed|closed (down )?(for good|permanently)|has (now )?closed|'
                  r'we have closed|endgültig geschlossen|dauerhaft geschlossen|définitivement fermé|fermé définitivement|definitief gesloten|'
                  r'tancat definitivament|this domain (is|may be) for sale|domain (is )?for sale|dominio (está )?en venta|se vende este dominio)', re.I)
ALLYEAR = re.compile(r'(abiert[oa]s? (todo el año|los 365 d[ií]as|durante todo el año|todo el a[nñ]o)|todo el año abierto|open (all|the whole) year|'
                     r'open all year round|open year[- ]round|all year round|aberto (durante )?todo o ano|aberto o ano (todo|inteiro)|(abiert|open|abert|abrimos)\w* (los |the |os )?365 (days|d[ií]as|dias)|'
                     r'ganzjährig geöffnet|ganzjährig|ouvert toute l.année|toute l.année|het hele jaar (open|geopend)|jaarrond|obert tot l.any|tot l.any obert)', re.I)
SEASON = re.compile(r'(tarifa|precio|price|prix|preis|prijs|preço|preçário|rate|temporada|season|saison|seizoen|época|apertura|abierto|open|'
                    r'ouvert|geöffnet|aberto|reserv|booking|buchen|réserv|boek|oferta|offer|winter|invierno|inverno|hiver)', re.I)
YEAR = re.compile(r'\b(20[2-3]\d)(?:\s*[/–-]\s*(?:20)?\d\d)?\b')  # a year, or a season like 2026/27
MORE = re.compile(r'(tarif|precio|price|prix|preis|prijs|preç|rates|temporada|season|saison|seizoen|apertura|opening|horario|horaire|öffnungs|'
                  r'info|reserv|booking|buchen|contact|contacto|winter|invierno|inverno)', re.I)


def season_year(today):
    """The oldest season year that still counts as this season: this year, and last year's until the end of March."""
    return (today - timedelta(days=90)).year


MONTHS = [r'jan\w*|ene\w*|gen\w*|janv\w*', r'feb\w*|fev\w*|fév\w*', r'mar(?:ch|zo|ço|s|zo|z|ç)\w*|märz|maart', r'apr\w*|abr\w*|avr\w*|easter|semana santa|páscoa|pascua|ostern|pâques|pasen',
          r'ma(?:y|yo|io|i|ig)\b', r'jun\w*|juin|juny', r'jul\w*|juil\w*', r'aug\w*|ago\w*|août|agost', r'sep\w*|set\w*', r'oct\w*|out\w*|okt\w*', r'nov\w*', r'dec\w*|dic\w*|dez\w*|déc\w*|des\w*']
MON_RE = [re.compile(r'\b(' + m + r')', re.I) for m in MONTHS]
REOPEN = re.compile(r'(apertura (el|a partir)|pr[oó]xima apertura|pr[oó]xima abertura|volvemos|reabrimos|abriremos|abrimos (el|en|a partir)|reabre|reapertura|reabertura|reabrimos|voltamos|next opening|we (will )?(re)?open|reopen|'
                    r'opening again|wieder (geöffnet|offen|für sie da)|öffnen wieder|réouverture|nous rouvrons|tornem|obrim (el|a partir)|heropen|'
                    r'cerrad[oa] hasta|closed until|encerrad[oa] até|fermé jusqu|geschlossen bis|tancat fins|gesloten tot)', re.I)
OPENW = re.compile(r'(abiert|open|obert|ouvert|aberto|geöffnet|apertura|abrimos)', re.I)
END = re.compile(r'(fin de (la )?temporada|end of (the )?season|fim da temporada|saisonende|fin de (la )?saison|einde van het seizoen|hemos cerrado la temporada|cerramos (la temporada|por vacaciones))', re.I)
PART = re.compile(r'(piscin|pool|restaurant|\bbar\b|cafeter|tienda|shop|supermerc|\bspa\b|gimnas|\bgym|24 ?h|atenci[oó]n|disposici[oó]n|recep|vuelo|flight|aeroclub|\bmen[uú]\b)', re.I)
FOOT = re.compile(r'(©|copyright|\(c\)|all rights|derechos|direitos|todos os|rechte|droits|rechten)', re.I)
DATE = re.compile(r'\b(\d{1,2}) ?[/.-] ?(\d{1,2}) ?[/.-] ?(20\d\d)\b')
# the date the place itself opens: "abierto del 26/2/2027", not "low season from opening to 2/7/2027"
OPENS = re.compile(r'(abiert[oa]s?|open(s|ed)?|obert[oa]?|ouvert|aberto|geöffnet|apertura|abrimos)\W+(el |del |desde (el )?|from |a partir del? |on |le |du |de |vom |ab |am )?(?P<d>\d{1,2}) ?[/.-] ?(?P<m>\d{1,2}) ?[/.-] ?(?P<y>20\d\d)\b', re.I)

# Season dates: "abierto del 27 de marzo al 1 de noviembre", "2027 Season: From March 19 to October 3", "del 14/05/2027 al 26/09/2027"
MFULL = ['january|enero|janeiro|gener|janvier|januar|januari', 'february|febrero|fevereiro|febrer|février|februar|februari', 'march|marzo|março|març|mars|märz|maart',
         'april|abril|avril', 'may|mayo|maio|maig|mai|mei', 'june|junio|junho|juny|juin|juni', 'july|julio|julho|juliol|juillet|juli', 'august|agosto|agost|août|augustus',
         'september|septiembre|setiembre|setembro|setembre|septembre', 'october|octubre|outubro|octobre|oktober', 'november|noviembre|novembro|novembre', 'december|diciembre|dezembro|desembre|décembre|dezember']
MNAME = '|'.join(MFULL)
MTOK = re.compile(r'\b(\d{1,2}) ?[/.-] ?(\d{1,2}) ?[/.-] ?20\d\d\b|\b\d{1,2}(?:st|nd|rd|th|er|º)?\s+(?:de\s+|d\')?(' + MNAME + r')\b|\b(' + MNAME + r')\s+\d{1,2}\b|\b(?:de|from|del|desde|du|vom|van|entre)\s+(' + MNAME + r')\b|\b(?:a|al|to|until|hasta|à|au|bis|tot|y|and|-|–)\s+(' + MNAME + r')\b', re.I)
SEASONW = re.compile(r'(abiert|open|obert|ouvert|aberto|geöffnet|temporada|season|saison|seizoen|época)', re.I)
BAND = re.compile(r'(baja|alta|media|low|high|mid|tarif|precio|price|prix|preis|oferta|offer|descuento|discount)', re.I)


def months_open(s):
    """[first month, last month] the site says it is open, 1-12, else None."""
    if not SEASONW.search(s) or BAND.search(s): return None
    ms = []
    for m in MTOK.finditer(s):
        if m[1]: k = int(m[2]) if 1 <= int(m[2]) <= 12 and 1 <= int(m[1]) <= 31 else 0
        else: w = (m[3] or m[4] or m[5] or m[6]).lower(); k = next(i + 1 for i, f in enumerate(MFULL) if w in f.split('|'))
        if k: ms.append(k)
    return [ms[0], ms[-1]] if len(ms) >= 2 and ms[0] != ms[-1] else None  # first to last: "April, May and June, then every day to 6 September"


def lines(t):
    for x in re.split(r'(?<=[.!])\s+|\n|•|\|', t):
        x = x.strip()
        if 6 <= len(x) <= 600: yield x


def read(text, today):
    """{y, all, shut, q} when the page shows a live campsite in season, {gone, q} when it says it closed for good, else None.
    y: newest season year it shows (prices, dates), all: says it is open all year, shut: 'YYYY-MM' it says it reopens."""
    t = re.sub(r'[ \t\r\f\v]+', ' ', html.unescape(text))
    if not CAMP.search(t): return None
    if not any(VAN.search(s) and not LODGE.search(s) for s in lines(t)): return None  # glamping, bungalows or bubble rooms ("private plot") only: nothing for a van
    g = GONE.search(t)
    if g: return {'gone': 1, 'q': snip(t, g.start())}
    y0, now, best, al, shut, ended, opens, span = season_year(today), today.strftime('%Y-%m'), None, None, None, None, None, None
    for s in lines(t):
        if '?' in s or s.startswith('¿'): continue  # an FAQ question says nothing
        if PART.search(s): continue  # about the pool, the bar, the phone line: not the pitches
        if LODGE.search(s) and not VAN.search(s): continue  # "our bungalows are open all year": not the pitches
        if not span: span = months_open(s)
        ds = [(int(c), int(b), int(a)) for a, b, c in DATE.findall(s) if 1 <= int(b) <= 12]
        if ds and max(ds) < (today.year, today.month, today.day): continue  # dates all in the past: last season
        o = OPENS.search(s)
        if o and (int(o['y']), int(o['m']), int(o['d'])) > (today.year, today.month, today.day) and 1 <= int(o['m']) <= 12:  # "open from 26/2/2027": closed until then
            u = '%s-%02d' % (o['y'], int(o['m']))
            if not opens or u < opens[0]: opens = (u, s)  # the first opening day of the year
            continue
        if ds and OPENW.search(s) and min(ds) > (today.year, today.month, today.day): continue  # dated season parts: not when it opens
        if REOPEN.search(s):
            ys = [int(y) for y in re.findall(r'\b(20[2-3]\d)\b', s) if today.year <= int(y) <= today.year + 1]
            ms = [i for i, m in enumerate(MON_RE) if m.search(s)]
            if ys and ms:
                u = f'{max(ys)}-{ms[0] + 1:02d}' if not ds else f'{max(ds)[0]}-{max(ds)[1]:02d}'
                if u > now and (not shut or u > shut[0]): shut = (u, s)
                continue
        if END.search(s): ended = s; continue  # "end of the 2026 season": closed now
        if not al and ALLYEAR.search(s): al = s
        if FOOT.search(s) or not SEASON.search(s): continue
        for m in YEAR.finditer(s):
            y = int(m.group(1))  # a season's first year: "2025/26" is last winter, "2026/27" this one
            if y0 <= y <= today.year + 1 and (not best or y > best[0]): best = (y, s)
    shut = opens or shut
    if shut:
        out = {'y': int(shut[0][:4]), 'shut': shut[0], 'q': cut(shut[1])}
        if span: out['open'] = span
        return out
    if ended and not al: return None  # season over, reopening date unknown: nothing to promise
    if not best and not al: return None
    out = {'y': best[0] if best else 0, 'q': cut(best[1] if best else al)}
    if al: out['all'] = 1
    elif span: out['open'] = span
    return out


def cut(s):
    return s if len(s) <= 140 else s[:138].rstrip() + '…'


GENERIC = set('camping campings camp campsite parque de do da dos das del la las el los le les l d e y i and the of area areas autocaravanas autocaravana caravanas caravaning '
              'camper campers park parking motorhome motorhomes stop resort village club municipal parc playa praia beach mar sol natura naturista '
              'bungalows eco internacional international park4night aire service servicio servicios'.split())


def fold(x):
    import unicodedata
    return unicodedata.normalize('NFKD', x).encode('ascii', 'ignore').decode().lower()


def names_it(text, name):
    """True when the site text has a distinctive word of the spot's name (4+ letters, not 'camping', 'playa'...)."""
    all_ws = [w for w in re.findall(r'[a-z0-9]+', fold(name)) if w not in ('camping', 'campings', 'de', 'la', 'el', 'l', 'd')]
    ws = [w for w in all_ws if len(w) >= 4 and w not in GENERIC]
    t = fold(text)
    if not ws:  # a name of short or common words ("Rio-Mar", "Sol y Mar") must appear whole, spaced or joined
        return len(all_ws) >= 2 and len(''.join(all_ws)) >= 5 and bool(re.search(r'\b' + r'[ -]?'.join(all_ws) + r'\b', t))
    return any(re.search(r'\b' + w + r'\b', t) for w in ws)


def snip(t, i):
    a = t.rfind('\n', 0, i) + 1; b = t.find('\n', i); s = t[a:b if b > 0 else len(t)].strip()
    if len(s) > 140: k = max(0, min(i - a - 50, len(s) - 140)); s = ('…' if k else '') + s[k:k + 138].strip() + '…'
    return s


def check_host(host, urls, today, names):
    out, scheme = {}, urllib.parse.urlsplit(urls[0]).scheme
    rp = robots(host, scheme)
    for u in urls:
        if not rp.can_fetch(UA, u): out[u] = None; continue
        for k in range(2):  # one retry: a slow site at a busy moment should not cost a place its check
            try: body, final = get(u); time.sleep(PAUSE); break
            except Exception: body = None; time.sleep(5)
        if body is None: out[u] = None; continue
        pg = Page(); pg.feed(body); texts, seen = [''.join(pg.out)], {final}
        if urllib.parse.urlsplit(final).netloc.lower().removeprefix('www.') != host.removeprefix('www.') and SKIP.search(urllib.parse.urlsplit(final).netloc):
            out[u] = None; continue  # moved to a booking site: says nothing about the place itself
        for href, txt in pg.links:
            v = urllib.parse.urljoin(final, html.unescape(href or '')).split('#')[0]
            if v in seen or urllib.parse.urlsplit(v).netloc != urllib.parse.urlsplit(final).netloc or not MORE.search(v + ' ' + txt) or not rp.can_fetch(UA, v): continue
            seen.add(v)
            try:
                b2, _ = get(v); p2 = Page(); p2.feed(b2); texts.append(''.join(p2.out)); time.sleep(PAUSE)
            except Exception: pass
            if len(seen) > 4: break
        txt = '\n'.join(texts); v = read(txt, today) or {}
        # The site must name the place: a wrong website on the map (another campsite's) proves nothing about this one.
        if v and not names_it(txt, names.get(u, '')): v = {}
        out[u] = v
    return out


def host_of(u):
    return urllib.parse.urlsplit(u).netloc.lower().removeprefix('www.')


def url_of(g):
    w = (g.get('website') or '').split(';')[0].strip()
    return '' if not w else w if re.match(r'https?://', w) else 'https://' + w


def tiles():
    for f in sorted(glob.glob(os.path.join(ROOT, 'data', 't', '*.json'))):
        la, lo = map(int, os.path.basename(f)[:-5].split('_'))
        if 35 <= la <= 43 and -10 <= lo <= 4: yield f


def main(limit):
    today, where, names = date.today(), defaultdict(int), {}
    for f in tiles():
        for r in json.load(open(f)):
            if r[0] in ('camp', 'mh') and len(r) > 4 and isinstance(r[4], dict) and in_iberia(r[2], r[1]) and url_of(r[4]):
                u = url_of(r[4]); where[host_of(u)] += 1; names[u] = r[3]
    hosts = defaultdict(list)
    # a website shared by several spots (any page of it) is a chain, a town hall, or a place listed twice: proves nothing about one
    for u in [u for u in names if where[host_of(u)] == 1][:limit]:
        h = urllib.parse.urlsplit(u).netloc.lower()
        if h and not SKIP.search(h): hosts[h].append(u)
    print('sites', sum(map(len, hosts.values())), 'hosts', len(hosts), flush=True)
    res, t0 = {}, time.time()
    with cf.ThreadPoolExecutor(WORKERS) as ex:
        for n, r in enumerate(cf.as_completed([ex.submit(check_host, h, us[:3], today, names) for h, us in hosts.items()])):
            try: res.update(r.result())
            except Exception as e: print('host failed', e)
            if n % 200 == 0: print(n, 'hosts', round(time.time() - t0), 's', flush=True)
    json.dump({'t': today.isoformat(), 'res': res}, open(OUT, 'w'), ensure_ascii=False)
    print('read', sum(v is not None for v in res.values()), 'of', len(res), '| in season', sum(bool(v and v.get('q') and not v.get('gone')) for v in res.values()),
          '| closed for good', sum(bool(v and v.get('gone')) for v in res.values()), round(time.time() - t0), 's')
    apply(OUT)


def apply(path):
    saved = json.load(open(path)); t, res = saved['t'], saved['res']
    for f in tiles():
        recs, hit = json.load(open(f)), False
        for r in recs:
            if r[0] not in ('camp', 'mh') or len(r) < 5 or not isinstance(r[4], dict): continue
            v = res.get(url_of(r[4]))
            if v is None:  # not read this time: keep what we knew, if read by today's rules
                if r[4].get('_live', {}).get('v') != READER and r[4].pop('_live', None): hit = True
                continue
            if v: r[4]['_live'] = {'t': t, 'v': READER, **v}
            else: r[4].pop('_live', None)  # live but no season shown, or no longer a campsite site
            hit = True
        if hit: json.dump(recs, open(f, 'w'), separators=(',', ':'), ensure_ascii=False)
    count()


def verified(g, now=None):
    """Same rule as js/spot.js tierOf: register within 2 years and its own website showing this season within 1 year."""
    now = now or date.today(); d = lambda s: (now - date.fromisoformat(s)).days if s else 10 ** 6
    lv, rg = g.get('_live') or {}, g.get('_reg') or {}
    return bool(rg and lv and not lv.get('gone') and d(rg.get('t')) < 730 and d(lv.get('t')) < 365 and (lv.get('all') or lv.get('y', 0) >= season_year(date.fromisoformat(lv['t']))))


def count():
    c = defaultdict(int)
    for f in tiles():
        for r in json.load(open(f)):
            if r[0] not in ('camp', 'mh') or not in_iberia(r[2], r[1]): continue
            g = r[4] if len(r) > 4 and isinstance(r[4], dict) else {}; z = 'sun' if in_sun(r[2], r[1]) else 'rest'
            c[z, 'all'] += 1; c[z, 'reg'] += bool(g.get('_reg')); c[z, 'live'] += bool(g.get('_live') and not g['_live'].get('gone'))
            c[z, 'gone'] += bool((g.get('_live') or {}).get('gone')); c[z, 'ver'] += verified(g); c[z, 'allyear'] += bool((g.get('_live') or {}).get('all'))
    for z, name in (('sun', 'Sun coast (Algarve to Valencia)'), ('rest', 'Rest of Spain and Portugal')):
        print(f"{name}: {c[z, 'ver']} officially verified of {c[z, 'all']} campsites/motorhome areas | on a register {c[z, 'reg']} | "
              f"website shows this season {c[z, 'live']} | open all year {c[z, 'allyear']} | website says closed {c[z, 'gone']}")
    return c


def selftest():
    d = date(2026, 12, 19)
    rd = lambda x, d: read(x + '\nFurgonetas.', d)  # every case is a site that takes vans
    assert rd('Camping El Pino. Tarifas 2026 por parcela.', d)['y'] == 2026
    assert rd('Camping Los Olivos. Precios temporada 2027/28', d)['y'] == 2027
    assert rd('Área de autocaravanas. Abierto todo el año.', d)['all'] == 1
    assert rd('Camping Sol. © 2026 Camping Sol. All rights reserved', d) is None
    assert rd('Camping Mar. Tarifas 2023', d) is None
    assert rd('Hotel Bella Vista. Prices 2026.', d) is None
    assert read('Glamping Zielo: bubble rooms and mobile homes. Camping experience. Abierto todo el año.', d) is None
    assert rd('Camping Playa: cerrado definitivamente desde 2025.', d)['gone'] == 1
    assert rd('Parque de campismo aberto todo o ano. Preçário 2026', d) == {'y': 2026, 'all': 1, 'q': 'Preçário 2026'}
    assert rd('Camping X. ¿El camping está abierto todo el año?', d) is None
    assert rd('Camping X. La piscina pequeña abierta todo el año.', d) is None
    assert rd('Camping X. OPEN FROM 10/09/2025 TO 31/05/2026', d) is None
    assert rd('Camping X. Temporada 2027: Abrimos el viernes 19 de Marzo hasta el 19 de Septiembre', d)['shut'] == '2027-03'
    assert rd('Camping Tau. The next opening is Easter 2027.', d)['shut'] == '2027-04'
    assert rd('Camping X. Abierto todo el año. ¡Volvemos el 5 de marzo de 2027!', d)['shut'] == '2027-03'
    assert names_it('Bienvenidos al Camping La Torrecilla, El Bosque', 'Camping La Torrecilla') and not names_it('Camping La Torrecilla, El Bosque', 'Camping Antilla')
    assert names_it('Bienvenidos a Camping Rio Mar', 'Camping Rio-Mar') and not names_it('Camping del Mar', 'Camping Rio-Mar')
    assert not names_it('Camping Playa', 'Camping Playa') and names_it('Área Málaga Beach', 'Area Malaga Beach')
    assert rd('Camping X. Periodo: 5 inviernos completos (2021/2022–2025/2026).', d) is None and rd('Camping X. Tarifas invierno 2026/2027', d)['y'] == 2026
    assert rd('Camping X. ¡Fin de la temporada 2026! Gracias.', d) is None
    assert rd('Camping X. Piscina infantil, apertura 18/06/2027', d) is None
    assert rd('Camping Seo. PRÓXIMA APERTURA A PARTIR DE MARZO 2027', d)['shut'] == '2027-03'
    assert rd('Camping Alfacs. Village abierto del 26/2/2027 al 27/9/2027', d)['shut'] == '2027-02'
    assert rd('Camping Iturbero. ¡Apertura el 01/03/2027!', d)['shut'] == '2027-03'
    assert rd('Camping Alfacs. Temporada baja: de la apertura al 2/7/2027 y del 28/8/2027 al cierre. Village abierto del 26/2/2027 al 27/9/2027', d)['shut'] == '2027-02'
    assert read('Camping Zielo. Burbuja con parcela privada de 240 m2. Mobil Home. Abierto todo el año.', d) is None
    assert rd('Camping Prado. Nuestros bungalows están abiertos durante todo el año.', d) is None
    assert rd('Camping Aero. TARIFA DE VUELO DE AEROCLUB 2026', d) is None
    assert rd('Camping Cavenes. Temporada 2026. Abierto durante los meses de abril, mayo y junio, y todos los días del 26 de junio al 6 de septiembre.', d)['open'] == [4, 9]
    assert rd('Camping Puebla. Restricciones al tráfico y estacionamiento en Navidad 2026', d) is None
    assert rd('Camping Moby. Abierto del 27 Marzo 2026 al 1 Noviembre 2026', d)['open'] == [3, 11]
    assert rd('Camping Calella. 2027 Season: From March 19 to October 3.', d)['open'] == [3, 10]
    assert rd('Camping Delfin. Abierto del 14 / 05 / 2027 al 26 / 09 / 2027', d) == {'y': 2027, 'shut': '2027-05', 'q': 'Abierto del 14 / 05 / 2027 al 26 / 09 / 2027', 'open': [5, 9]}
    assert rd('Camping Alfacs. Temporada baja: del 2 de julio al 28 de agosto. Tarifas 2027', d).get('open') is None
    assert read('Glamping. We are real passionate campers. Traditional camping. 2027 Calendar Now Open', d) is None
    assert season_year(date(2027, 2, 1)) == 2026 and season_year(date(2027, 5, 1)) == 2027
    g = {'_reg': {'t': '2026-12-17'}, '_live': {'t': '2026-12-19', 'y': 2026, 'q': ''}}
    assert verified(g, d) and not verified({**g, '_live': {'t': '2026-12-19', 'gone': 1}}, d) and not verified({'_live': g['_live']}, d)
    assert not verified({**g, '_live': {'t': '2026-12-19', 'y': 2025}}, d) and verified({**g, '_live': {'t': '2026-12-19', 'y': 0, 'all': 1}}, d)
    assert in_iberia(43.3, -2.0) and not in_iberia(43.4, -1.5) and not in_iberia(42.7, 2.9) and in_iberia(42.3, 3.1) and in_sun(37.1, -8.6) and in_sun(39.4, -0.35) and not in_sun(40.4, -3.7)
    print('verify selftest ok')


if __name__ == '__main__':
    a = sys.argv[1:]
    selftest() if a == ['--selftest'] else apply(OUT) if a == ['--apply'] else count() if a == ['--count'] else main(int(a[0]) if a else 10 ** 9)
