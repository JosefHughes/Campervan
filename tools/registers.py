"""Match the official tourism registers of Andalucía (OpenRTA), the Comunitat Valenciana (campings list), seven more Spanish regions (SOURCES) and
Portugal (RNT, empreendimentos turísticos) to our campsites and motorhome areas, and store
{"t": date, "s": source, "w": who keeps the register, "id": register number, "c": category} as tag "_reg" on each matched spot in data/t.
The app then shows the spot as "Likely" with "Official register (<who>), checked <month>".
A registered campsite is licensed and open to visitors; it is not a promise of a pitch tonight, so never "Verified".
Readers are tolerant of field names (the portals rename columns now and then); the match is one register entry to
at most one spot: same website, or close by with a similar name, or (no coordinates) a very similar name in the region.
Usage: python3 tools/registers.py --fetch <dir>   (download the registers; a source that fails is skipped)
       python3 tools/registers.py <dir>           (match and write data/t)   |   python3 tools/registers.py --selftest
Files in <dir>: es-an*.json|csv (OpenRTA), es-vc*.csv (Valencia campings), pt*.json|csv (RNT). Standard library only."""
import csv, glob, io, json, math, os, re, sys, unicodedata
from datetime import date
from difflib import SequenceMatcher

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from verify import in_iberia  # noqa: E402  (Spain and Portugal, not France)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# lat/lon boxes: a register entry only matches spots inside its own region
REGION = {'es-an': (35.9, 38.8, -7.6, -1.6), 'es-vc': (37.8, 40.8, -1.6, 0.6), 'pt': (36.9, 42.2, -9.6, -6.1),
          'es-ct': (40.5, 42.9, 0.15, 3.35), 'es-na': (41.9, 43.35, -2.5, -0.7), 'es-pv': (42.4, 43.5, -3.5, -1.7), 'es-cl': (40.0, 43.3, -7.1, -1.7),
          'es-ex': (37.9, 40.5, -7.6, -4.6), 'es-md': (39.85, 41.2, -4.6, -3.0), 'es-mu': (37.35, 38.8, -2.4, -0.6)}
WHO = {'es-an': 'Junta de Andalucía', 'es-vc': 'Generalitat Valenciana', 'pt': 'Turismo de Portugal', 'es-ct': 'Generalitat de Catalunya',
       'es-na': 'Gobierno de Navarra', 'es-pv': 'Gobierno Vasco', 'es-cl': 'Junta de Castilla y León', 'es-ex': 'Junta de Extremadura', 'es-md': 'Comunidad de Madrid', 'es-mu': 'Región de Murcia'}  # shown in the app
# Files that list only campsites (and motorhome areas) need no type column; the rest are filtered by KIND.
READ = set()  # the sources read this run
ONLY_CAMP = {'es-na', 'es-pv', 'es-cl', 'es-ex', 'es-mu'}
# Open data downloads of each regional tourism register (found through datos.gob.es)
SOURCES = {'es-ct': 'https://analisi.transparenciacatalunya.cat/resource/t2h3-cgys.json?$limit=200000',
           'es-na': 'https://datosabiertos.navarra.es/datastore/dump/a002e254-9d53-41f1-be6d-5d884cf64443?format=csv',
           'es-pv': 'https://opendata.euskadi.eus/contenidos/ds_recursos_turisticos/campings_de_euskadi/opendata/alojamientos.json',
           'es-cl': 'https://datosabiertos.jcyl.es/web/jcyl/risp/es/turismo/campings/1284211835498.csv',
           'es-ex': 'https://www.juntaex.es/documents/77055/5801338/Campamentos.csv',
           'es-md': 'https://datos.comunidad.madrid/dataset/ef437c50-5b26-4843-92c3-d8eef5507fac/resource/260e80ac-2062-41f6-9f96-4902675b1078/download/alojamientos_turisticos.csv',
           'es-mu': 'https://nexo.carm.es/nexo/archivos/recursos/opendata/json/Campings.json'}
KIND = re.compile(r'camp|caravan|autocaravan|pernocta|acampada', re.I)
GONE = re.compile(r'\b(baja|cancelad|extingu|caducad|revogad|cancelado|encerrad|inactiv|suspens)', re.I)
STOP = set('camping campings campamento campamentos turismo parque parc parques campismo caravanismo area areas autocaravanas autocaravana caravanas '
           'pernocta servicio servicios municipal de del la las el los l d do da dos das e y i en camper motorhome park resort village '
           'pernoctacion acogida transito camperpark complejo club bungalows bungalow and the sl s a sa slu lda unipessoal'.split())
SHARED = re.compile(r'(^|\.)(facebook|instagram|google|booking|wixsite|blogspot|wordpress|sites\.google|jimdo|linktr)\.')
MAIL = re.compile(r'^(gmail|googlemail|hotmail|outlook|live|msn|yahoo|ymail|icloud|me|aol|gmx|web|t-online|orange|wanadoo|free|telefonica|movistar|terra|ono|sapo|netcabo|clix|iol|mail|protonmail|zoho)\.')


def fold(s):
    return unicodedata.normalize('NFKD', str(s or '')).encode('ascii', 'ignore').decode().lower()


def words(s, drop=()):
    return [w for w in re.findall(r'[a-z0-9]+', fold(s)) if w not in STOP and w not in drop and len(w) > 1]


def name_sim(a, b, town=''):
    """0..1. Words of the town are left out, so 'Area Almuñécar' and 'Camping Tropical Almuñécar' don't match."""
    t = set(words(town)); wa, wb = words(a, t), words(b, t)
    if not wa or not wb: return 0.0
    sa, sb = set(wa), set(wb)
    return max(len(sa & sb) / min(len(sa), len(sb)) * (0.85 if sa != sb else 1),
               SequenceMatcher(None, ' '.join(wa), ' '.join(wb)).ratio())


def domain(u):
    h = re.sub(r'^(https?://)?(www\.)?', '', fold(u).strip()).split('/')[0].split(':')[0]
    return '' if not h or '.' not in h or SHARED.search('.' + h) else h


def mail_domain(m):
    """A business email's domain is usually its website's: info@campinglacolina.com."""
    h = fold(m).strip().rsplit('@', 1)[-1] if '@' in str(m or '') else ''
    return '' if not h or MAIL.search(h) else domain(h)


def hav(a, b, c, d):
    p = math.pi / 180
    x = math.sin((c - a) * p / 2) ** 2 + math.cos(a * p) * math.cos(c * p) * math.sin((d - b) * p / 2) ** 2
    return 12742000 * math.asin(math.sqrt(x))


def utm(x, y, zone=30):
    """ETRS89/WGS84 UTM (northern hemisphere) to (lat, lon)."""
    a, f, k0 = 6378137.0, 1 / 298.257223563, 0.9996
    e2 = f * (2 - f); ep2 = e2 / (1 - e2); x -= 500000; m = y / k0
    mu = m / (a * (1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256)); e1 = (1 - math.sqrt(1 - e2)) / (1 + math.sqrt(1 - e2))
    p = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * math.sin(2 * mu) + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * math.sin(4 * mu) + 151 * e1 ** 3 / 96 * math.sin(6 * mu)
    n = a / math.sqrt(1 - e2 * math.sin(p) ** 2); t = math.tan(p) ** 2; c = ep2 * math.cos(p) ** 2
    r = a * (1 - e2) / (1 - e2 * math.sin(p) ** 2) ** 1.5; d = x / (n * k0)
    lat = p - n * math.tan(p) / r * (d ** 2 / 2 - (5 + 3 * t + 10 * c - 4 * c ** 2 - 9 * ep2) * d ** 4 / 24 + (61 + 90 * t + 298 * c + 45 * t ** 2 - 252 * ep2 - 3 * c ** 2) * d ** 6 / 720)
    lon = (d - (1 + 2 * t + c) * d ** 3 / 6 + (5 - 2 * c + 28 * t - 3 * c ** 2 + 8 * ep2 + 24 * t ** 2) * d ** 5 / 120) / math.cos(p)
    return math.degrees(lat), zone * 6 - 183 + math.degrees(lon)


def num(v):
    try: return float(str(v).replace(',', '.'))
    except (TypeError, ValueError): return None


def pos(x, y):
    """Coordinates in any of the forms the portals use: lon/lat, lat/lon, or UTM zone 30 metres."""
    x, y = num(x), num(y)
    if x is None or y is None or (x == 0 and y == 0): return None
    if -11 < x < 5 and 34 < y < 44: return y, x
    if -11 < y < 5 and 34 < x < 44: return x, y
    if 100000 < x < 900000 and 3900000 < y < 4800000: return utm(x, y)
    return None


# ---------- reading the register files ----------
def rows(path):
    raw = open(path, 'rb').read()
    try: txt = raw.decode('utf-8-sig')
    except UnicodeDecodeError: txt = raw.decode('latin-1')
    if txt.lstrip()[:1] in '[{':
        return [r for r in rows_of(txt) if isinstance(r, dict)]
    dl = max(';,\t|', key=txt.split('\n', 1)[0].count)
    rd = csv.reader(io.StringIO(txt), delimiter=dl); head = next(rd, []); out = []
    for v in rd:
        # Andalucía writes some coordinates with an unquoted decimal comma ("575328,78"), which splits them in two: join them back
        for i in [i for i, h in enumerate(head) if re.search(r"coord|^lat|^lon|utm", h, re.I)] if dl == ',' and len(v) > len(head) else []:
            if len(v) > len(head) and re.fullmatch(r'-?\d+', v[i]) and re.fullmatch(r'\d+', v[i + 1]): v[i:i + 2] = [v[i] + '.' + v[i + 1]]
        if any(x.strip() for x in v): out.append(dict(zip(head, v + [''] * (len(head) - len(v)))))  # short rows padded, extra fields dropped
    return out


def pick(r, *pats):
    """Value of the first field whose (folded) name matches one of the patterns, in pattern order."""
    keys = sorted(((fold(k), k) for k in r), key=lambda x: x[0].startswith('cod'))  # 'Modalidad' before 'Cod. Modalidad'
    for p in pats:
        for fk, k in keys:
            if re.search(p, fk) and str(r[k]).strip() not in ('None', '', '-'):
                v = r[k]
                return ' '.join(map(str, v)) if isinstance(v, list) else v.get('name', '') if isinstance(v, dict) else v
    return ''


def pitches(r):
    """Pitches for tents, caravans and vans the register counts, or None when it doesn't say."""
    v = num(pick(r, r'num_camping_plots|total_camp_sites|^parcelas|plazas.?acampada'))
    return None if v is None else int(v)


def entries(path, src):
    out, why = [], {'kind': 0, 'gone': 0, 'noname': 0}
    for r in rows(path):
        kind = ' '.join(str(pick(r, p)) for p in (r'objects?.?type$', r'tipolog|^tipo|tipus|_tipo$', r'modalid|modality', r'group|grupo', r'categor'))
        if not KIND.search(fold(kind)) and not (src in ONLY_CAMP and not re.search(r'hotel|hostal|apartament|rural|albergue', fold(kind))): why['kind'] += 1; continue
        if not why.get('seen'):  # the first campsite row of each file, whole, for tuning the readers
            why['seen'] = 1; print('first campsite row of', os.path.basename(path), json.dumps(r, ensure_ascii=False)[:3000])
        if GONE.search(fold(pick(r, r'estado|estat$|state_present|situa|status'))) or pick(r, r'fecha.?baja|data.?(fim|cancel)'): why['gone'] += 1; continue
        town = str(pick(r, r'^municipi|^concelho|^localidad|^poblaci|^localitat|^municipality|^locality'))
        lat = pick(r, r'^lat|latitud', r'coord.?y', r'^y$', r'utm.?y'); lon = pick(r, r'^lon|^lng|longitud', r'coord.?x', r'^x$', r'utm.?x')
        p = pos(lon, lat)
        if not str(pick(r, r'^name$|^nombre|denomina|^nome$|^nom$|^r_?e?tol$|documentname|^nombre.establecimiento|^titulo')).strip(): why['noname'] += 1; continue
        out.append({'s': src, 'id': str(pick(r, r'registration_code|signatura|n.?registo|numero.?registo|registo|registro|inscripci|^rnt|^id$|codigo')).strip(),
                    'n': str(pick(r, r'^name$|^nombre|denomina|^nome$|^nom$|^r_?e?tol$|documentname|^nombre.establecimiento|^titulo')).strip(), 'town': town,
                    'web': domain(pick(r, r'^url|^web|sitio|site|pagina')) or mail_domain(pick(r, r'e.?mail|correo')), 'site': domain(pick(r, r'^url|^web|sitio|site|pagina')),
                    'c': 'mh' if re.search(r'autocaravan|pernocta', fold(kind)) else 'camp',
                    'p': p, 'pitches': pitches(r)})
    print(os.path.basename(path), 'left out:', {k: v for k, v in why.items() if k != 'seen'})
    return out


# ---------- downloading ----------
UA = 'StillspotBot/1.0 (+https://stillspot.app/legal.html#bot)'
VC_PKG = 'https://dadesobertes.gva.es/api/3/action/package_show?id=2d606447-e418-49fd-94bd-aa87ffe849a0'
PT = 'https://webservices.turismodeportugal.pt/RNT_External/rest/RNT/list_RNET'


def get(u, t=300, ok=None, wait=60):
    """Bytes of u. A cut download (shorter than its Content-Length, or failing ok(bytes), e.g. half a JSON file) is tried again like a timeout."""
    import http.client, time, urllib.request
    for k in range(3):  # portals time out or cut big files now and then: two more tries, a minute apart
        try:
            with urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': UA}), timeout=t) as r:
                b, n = r.read(), r.headers.get('Content-Length')
            if n and n.isdigit() and len(b) < int(n): raise http.client.IncompleteRead(b, int(n) - len(b))
            if ok: ok(b)
            return b
        except (OSError, http.client.HTTPException, ValueError):
            if k == 2: raise
            time.sleep(wait)


def closed(b):
    """Cheap check that a JSON download wasn't cut (parsing 330 MB just to check would cost gigabytes of memory)."""
    if b.rstrip()[-1:] not in (b']', b'}'): raise ValueError(f'cut at {len(b)} bytes')


def fetch(d):
    import urllib.parse
    os.makedirs(d, exist_ok=True)
    def save(name, fn):
        try:
            b = fn(); assert len(b) > 200, 'empty'; open(os.path.join(d, name), 'wb').write(b); print(name, len(b), 'bytes')
        except Exception as e: print(name, 'skipped:', e); open(os.path.join(d, 'fetch.log'), 'a').write(f'{name}: {e!r}\n')
    def an():  # JSON keeps each value under its field name; the CSV shifts the campsite rows' columns
        try: return get('https://datos.juntadeandalucia.es/api/v0/openrta/all?format=json', 600, closed)
        except Exception as e: open(os.path.join(d, 'fetch.log'), 'a').write(f'es-an json: {e!r}\n'); return get('https://datos.juntadeandalucia.es/api/v0/openrta/all?format=csv', 600)
    save('es-an.json', an)
    def vc():  # newest CSV of the campings dataset (the file name carries its date)
        rs = [r for r in json.loads(get(VC_PKG))['result']['resources'] if fold(r.get('format')) == 'csv' and 'histor' not in fold(r.get('name'))]
        return get(max(rs, key=lambda r: r.get('last_modified') or r.get('created') or '')['url'])
    save('es-vc.csv', vc)
    for k, u in SOURCES.items(): save(k + ('.csv' if '.csv' in u.split('?')[0] else '.json'), lambda u=u: get(u))
    def pt():  # the whole register at once, else the coastal municipalities one by one
        try: return get(PT, 900)
        except Exception as e:
            open(os.path.join(d, 'fetch.log'), 'a').write(f'pt whole register: {e!r}\n')
            recs = []
            for dt in ['Aveiro', 'Beja', 'Braga', 'Bragança', 'Castelo Branco', 'Coimbra', 'Évora', 'Faro', 'Guarda', 'Leiria', 'Lisboa', 'Portalegre', 'Porto',
                       'Santarém', 'Setúbal', 'Viana do Castelo', 'Vila Real', 'Viseu']:  # by district, if the service allows it
                try: recs += rows_of(get(PT + '?Distrito=' + urllib.parse.quote(dt)))
                except Exception as e: print('pt district', dt, e)
            if recs: return json.dumps(recs).encode()
            for c in ['Albufeira', 'Alcoutim', 'Aljezur', 'Castro Marim', 'Faro', 'Lagoa', 'Lagos', 'Loulé', 'Monchique', 'Olhão', 'Portimão', 'São Brás de Alportel', 'Silves', 'Tavira',
                      'Vila do Bispo', 'Vila Real de Santo António', 'Odemira', 'Sines', 'Grândola', 'Santiago do Cacém']:
                try: recs += rows_of(get(PT + '?Concelho=' + urllib.parse.quote(c)))
                except Exception as e: print('pt', c, e)
            return json.dumps(recs).encode()
    save('pt.json', pt)


def rows_of(b):
    """The first list of records inside a JSON answer, however deep the portal wraps it."""
    d = json.loads(b)
    while isinstance(d, dict): d = next((v for v in d.values() if isinstance(v, (list, dict)) and v), [])
    # {"RNET_Registo": {...}}: one record wrapped in a one-key object
    return [next(iter(r.values())) if isinstance(r, dict) and len(r) == 1 and isinstance(next(iter(r.values())), dict) else r for r in d]


# ---------- matching ----------
def match(regs, spots):
    """[(register entry, spot index)], each spot and each entry used at most once, best score first."""
    by_web, cand, webs = {}, [], {}
    for e in regs: webs[e['web']] = webs.get(e['web'], 0) + 1
    for i, s in enumerate(spots):
        if s['web']: by_web.setdefault(s['web'], []).append(i)
    for j, e in enumerate(regs):
        box = REGION[e['s']]
        # Without coordinates the name is all we have: a spot whose website another spot also uses may be an office or a
        # second, misplaced copy of the place (Overture), so it can't be told apart and is left out.
        inbox = [i for i, s in enumerate(spots) if box[0] <= s['lat'] <= box[1] and box[2] <= s['lon'] <= box[3] and len(by_web.get(s['web'], [i])) == 1] if not e['p'] else None
        # A website shared by several places is a chain, a federation or a town hall: it proves nothing.
        for i in by_web.get(e['web'], []) if len(by_web.get(e['web'], [])) == 1 and webs[e['web']] == 1 else []:
            s = spots[i]; d = hav(*e['p'], s['lat'], s['lon']) if e['p'] else 0
            tw = set(words(e['town'])); named = name_sim(e['n'], s['n'], e['town']) >= 0.34 or not (words(e['n'], tw) and words(s['n'], tw))
            if d < 3000 and (e['p'] or named) and box[0] <= s['lat'] <= box[1] and box[2] <= s['lon'] <= box[3]: cand.append((3 - d / 3000, j, i))
        if e['p']:
            near = [(hav(*e['p'], s['lat'], s['lon']), i) for i, s in enumerate(spots) if abs(s['lat'] - e['p'][0]) < 0.02 and abs(s['lon'] - e['p'][1]) < 0.025]
            for d, i in near:
                ns = name_sim(e['n'], spots[i]['n'], e['town'])
                tw = set(words(e['town']))
                if d <= 300 and not (words(e['n'], tw) and words(spots[i]['n'], tw)): ns = name_sim(e['n'], spots[i]['n'])  # a name that is only the town
                if d <= 1500 and ns >= 0.6: cand.append((1 + ns - d / 3000, j, i))
                elif d <= 60 and sum(x <= 150 for x, _ in near) == 1: cand.append((0.5 - d / 1000, j, i))
        else:  # no coordinates: only a clear name match inside the region
            sc = sorted(((name_sim(e['n'], spots[i]['n'], e['town']), i) for i in inbox), reverse=True)
            if sc and sc[0][0] >= 0.8 and (len(sc) == 1 or sc[1][0] <= sc[0][0] - 0.1): cand.append((sc[0][0], j, sc[0][1]))
    used_e, used_s, out = set(), set(), []
    for _, j, i in sorted(cand, reverse=True):
        if j in used_e or i in used_s: continue
        used_e.add(j); used_s.add(i); out.append((regs[j], i))
    return out


def missing(regs, m, spots):
    """Registered places with their own coordinates and no campsite or motorhome area within 500 m on our map: new spots."""
    hit = {id(e) for e, _ in m}
    cand = [e for e in regs if id(e) not in hit and e['p'] and in_iberia(*e['p']) and REGION[e['s']][0] <= e['p'][0] <= REGION[e['s']][1] and REGION[e['s']][2] <= e['p'][1] <= REGION[e['s']][3]]
    out = []
    for e in cand:
        la, lo = e['p']
        if re.search(r'cierre|cerrad|tancat|encerrad|closed', fold(e['n'])): continue  # "(Cierre temporal)"
        # glamping, tents for hire or cabins only: nothing for a van; and a name with nothing of its own ("Campamento de turismo") can't be found again
        if re.search(r'glamping|teepee|tipi|kampaoh|caban|bungalow|experience|ecobus|lodge|domo|burbuja|bubble|tiny|safari', fold(e['n'])) or not words(e['n']): continue
        if e.get('pitches') == 0: continue
        near = [(hav(la, lo, s['lat'], s['lon']), s) for s in spots if abs(s['lat'] - la) < 0.1 and abs(s['lon'] - lo) < 0.12]
        # a campsite within 1.5 km, or one with the same name within 10 km, is most likely this place mapped a little off: never a second copy
        if any(d < 1500 or d < 10000 and name_sim(e['n'], s['n'], e['town']) >= 0.6 for d, s in near): continue
        if sum(abs(x['p'][0] - la) < 0.002 and hav(la, lo, *x['p']) < 100 for x in cand) > 1: continue  # several entries on one point: a town centre or an office
        out.append(e)
    return out


def tidy(n, c='camp'):
    n = re.sub(r'\s+', ' ', n).strip(' .,;'); n = n.title() if n.isupper() or n.istitle() else n
    if not re.search(r'camp|caravan|parque|parc\b|área|area|naturis', fold(n)): n = ('Camping ' if c == 'camp' else 'Área de autocaravanas ') + n  # "Castillejo" -> "Camping Castillejo"
    return n


def main(d):
    regs = []
    for src in REGION:
        for f in sorted(glob.glob(os.path.join(d, src + '*'))):
            if os.environ.get('REG_REPORT'):  # a peek at each file's shape, for tuning the readers
                try:
                    from collections import Counter
                    rs = rows(f); kinds = Counter(' / '.join(str(pick(r, p)) for p in (r'objects?.?type$', r'tipolog|^tipo', r'modalid|modality', r'group|grupo')) for r in rs)
                    open(os.environ['REG_REPORT'] + '.sample', 'a').write(f'== {f} {len(rs)} rows\n' + '\n'.join(json.dumps(r, ensure_ascii=False)[:1500] for r in rs[:2]) + '\n' + repr(kinds.most_common(80)) + '\n')
                except Exception as e: open(os.environ['REG_REPORT'] + '.sample', 'a').write(f'== {f} unreadable: {e}\n')
            got = entries(f, src); regs += got; print(f, len(got), 'campsites/motorhome areas', sum(bool(e['p']) for e in got), 'with coordinates')
    if os.environ.get('REG_REPORT') and os.path.exists(os.path.join(d, 'fetch.log')): open(os.environ['REG_REPORT'] + '.sample', 'a').write(open(os.path.join(d, 'fetch.log')).read())
    if not regs: sys.exit('no register entries read: nothing changed')
    global READ; READ = {e['s'] for e in regs}
    files, spots = {}, []
    for f in sorted(glob.glob(os.path.join(ROOT, 'data', 't', '*.json'))):
        la, lo = map(int, os.path.basename(f)[:-5].split('_'))
        if not (35 <= la <= 43 and -10 <= lo <= 4): continue
        # places this script added from a register (source 'reg') are rebuilt from the register itself each run
        files[f] = [r for r in json.load(open(f)) if not (len(r) > 5 and r[5] == 'reg' and isinstance(r[4], dict) and r[4].get('_reg', {}).get('s') in READ)]
        for k, r in enumerate(files[f]):
            if r[0] in ('camp', 'mh'):
                g = r[4] if len(r) > 4 and isinstance(r[4], dict) else {}
                spots.append({'f': f, 'k': k, 'lat': r[2], 'lon': r[1], 'n': r[3], 'web': domain(g.get('website', '').split(';')[0])})
    today, srcs = date.today().isoformat(), {e['s'] for e in regs}
    for s in spots:  # a source we read again this run is the truth: clear its old matches first
        r = files[s['f']][s['k']]
        if len(r) > 4 and isinstance(r[4], dict) and r[4].get('_reg', {}).get('s') in srcs: r[4].pop('_reg')
    m = match(regs, spots)
    for e, i in m:
        s = spots[i]; r = files[s['f']][s['k']]
        while len(r) < 5: r.append('')
        if not isinstance(r[4], dict): r[4] = {}
        r[4]['_reg'] = {'t': today, 's': e['s'], 'w': WHO[e['s']], 'id': e['id'][:24], 'c': e['c']}
    new = missing(regs, m, spots)
    for e in new:  # a licensed place the map doesn't have yet: add it, with the register as its only source
        la, lo = e['p']; f = os.path.join(ROOT, 'data', 't', f'{math.floor(la)}_{math.floor(lo)}.json')
        g = {'_reg': {'t': today, 's': e['s'], 'w': WHO[e['s']], 'id': e['id'][:24], 'c': e['c']}}
        if e.get('site'): g['website'] = 'https://' + e['site']
        files.setdefault(f, json.load(open(f)) if os.path.exists(f) else []).append([e['c'], round(lo, 5), round(la, 5), tidy(e['n'], e['c']), g, 'reg', 35])
        print('added from the register:', e['s'], e['id'], tidy(e['n'], e['c']), la, lo, e.get('site', ''))
    for f, recs in files.items():
        json.dump(recs, open(f, 'w'), separators=(',', ':'), ensure_ascii=False)
    for src in sorted(srcs):
        n = sum(e['s'] == src for e in regs); k = sum(e['s'] == src for e, _ in m)
        print(f'{src}: {k} of {n} register entries matched to a spot')
    if os.environ.get('REG_REPORT'):  # for checking matches by hand: one line per match, then the unmatched entries
        with open(os.environ['REG_REPORT'], 'w') as f:
            for e, i in m:
                sp = spots[i]; d = round(hav(*e['p'], sp['lat'], sp['lon'])) if e['p'] else ''
                f.write('\t'.join(map(str, ['match', e['s'], e['id'], e['n'], sp['n'], d, e['web'] == sp['web'] and e['web'] or '', sp['lat'], sp['lon']])) + '\n')
            hit = {id(e) for e, _ in m}
            for e in regs:
                if id(e) not in hit: f.write('\t'.join(map(str, ['miss', e['s'], e['id'], e['n'], '', '', e['web'], *(e['p'] or ('', ''))])) + '\n')
    print('spots now on an official register:', len(m), 'of', len(spots), 'campsites/motorhome areas in Iberia;', len(new), 'registered places added to the map')


def selftest():
    import tempfile
    assert name_sim('Camping La Bella Vista', 'Bella Vista') >= 0.8 and name_sim('Camping El Pino', 'Camping Los Olivos') < 0.6
    la, lo = utm(500000, 4000000); assert abs(la - 36.14) < 0.01 and abs(lo + 3) < 1e-6, (la, lo)
    assert pos(-4.5, 36.7) == (36.7, -4.5) and pos(36.7, -4.5) == (36.7, -4.5) and domain('https://www.camp.es/x') == 'camp.es' and not domain('facebook.com/x')
    with tempfile.TemporaryDirectory() as d:
        json.dump({'data': [{'name': 'Camping Marbella Playa', 'objects_type': 'Campamentos de Turismo', 'coord_x': '-4.7891', 'coord_y': '36.4952', 'registration_code': 'CMA/001', 'url': 'www.campingmarbella.com'},
                            {'name': 'Hotel Sol', 'objects_type': 'Hoteles', 'coord_x': '-4.79', 'coord_y': '36.49'},
                            {'name': 'Área de autocaravanas Níjar', 'objects_type': 'Campamentos de turismo', 'group': 'Área de pernocta de autocaravanas', 'coord_x': '581000', 'coord_y': '4090000', 'registration_code': 'CAL/9'}]},
                  open(os.path.join(d, 'es-an.json'), 'w'))
        open(os.path.join(d, 'es-vc.csv'), 'w', encoding='latin-1').write('Signatura;Estado;Categoria;Nombre;Municipio;Web;Cod. Modalidad;Modalidad;Fecha Baja\nCV-C1;Alta;1ª;CAMPING LA MANGUITA;Altea;;C;CAMPING; \nCV-C2;Baja;2ª;Camping Viejo;Denia;;C;CAMPING;2019-01-01\nCV-C3;Alta;1ª;Orbitur Altea;Altea;orbitur.pt;C;CAMPING;\n')
        json.dump([{'NumeroRegisto': '123', 'Denominacao': 'Parque de Campismo de Sagres', 'TipologiaET': 'Parque de campismo e de caravanismo', 'Latitude': '37.0255', 'Longitude': '-8.9466', 'Estado': 'Em funcionamento'}],
                  open(os.path.join(d, 'pt.json'), 'w'))
        regs = [e for s in REGION for f in glob.glob(os.path.join(d, s + '*')) for e in entries(f, s)]
    assert len(regs) == 5 and {e['id'] for e in regs} == {'CMA/001', 'CAL/9', 'CV-C1', 'CV-C3', '123'}, regs
    assert next(e for e in regs if e['id'] == 'CAL/9')['c'] == 'mh' and next(e for e in regs if e['id'] == '123')['c'] == 'camp'
    spots = [{'lat': 36.4951, 'lon': -4.7893, 'n': 'Camping Marbella', 'web': ''}, {'lat': 36.5, 'lon': -4.77, 'n': 'Other', 'web': 'campingmarbella.com'},
             {'lat': 38.58, 'lon': -0.05, 'n': 'Camping La Manguita', 'web': ''}, {'lat': 37.0257, 'lon': -8.9468, 'n': '', 'web': ''},
             {'lat': 37.3, 'lon': -2.1, 'n': 'Camping Níjar', 'web': ''}, {'lat': 39.0, 'lon': -0.2, 'n': 'Camping Manguita Beach', 'web': ''},
             {'lat': 39.1, 'lon': -0.3, 'n': 'Orbitur Valencia', 'web': 'orbitur.pt'}, {'lat': 39.2, 'lon': -0.3, 'n': 'Orbitur Norte', 'web': 'orbitur.pt'}]
    got = {e['id']: i for e, i in match(regs, spots)}
    two = [{'lat': 41.386, 'lon': 2.197, 'n': 'Camping Caballo De Mar', 'web': 'caballodemar.com'}, {'lat': 41.618, 'lon': 2.677, 'n': 'Camping Sènia Caballo De Mar', 'web': 'caballodemar.com'}]
    assert not match([{'s': 'es-vc', 'id': 'X', 'n': 'Caballo de Mar', 'town': '', 'web': '', 'c': 'camp', 'p': None}], [{**x, 'lat': x['lat'] - 2.5, 'lon': x['lon'] - 2.5} for x in two])  # one website, two places: no name-only match
    assert got == {'CMA/001': 1, 'CV-C1': 2, '123': 3}, got  # same website wins over a near name; unnamed lone spot 20 m away; Níjar 40 km off: no; a chain's website: no
    far = [{'s': 'es-an', 'id': 'N1', 'n': 'CAMPING NUEVO', 'town': '', 'web': '', 'c': 'camp', 'p': (36.60, -4.60)},
           {'s': 'es-an', 'id': 'N2', 'n': 'Camping Cerca', 'town': '', 'web': '', 'c': 'camp', 'p': (36.4955, -4.7895)},
           {'s': 'es-an', 'id': 'N3', 'n': 'A', 'town': '', 'web': '', 'c': 'camp', 'p': (37.0, -3.0)}, {'s': 'es-an', 'id': 'N4', 'n': 'B', 'town': '', 'web': '', 'c': 'camp', 'p': (37.0001, -3.0)},
           {'s': 'es-an', 'id': 'N6', 'n': 'Hermosillo (Cierre temporal)', 'town': '', 'web': '', 'c': 'camp', 'p': (36.7, -4.2)}, {'s': 'es-an', 'id': 'N7', 'n': 'Camping Marbella', 'town': '', 'web': '', 'c': 'camp', 'p': (36.55, -4.75)},
           {'s': 'es-an', 'id': 'N5', 'n': 'Out', 'town': '', 'web': '', 'c': 'camp', 'p': (40.0, -4.0)}]
    far += [{**far[0], 'id': 'N8', 'n': 'Camping Casa Bella Teepees', 'p': (36.9, -4.4)}, {**far[0], 'id': 'N9', 'n': 'Campamento de Turismo', 'p': (36.9, -4.0)},
            {**far[0], 'id': 'N10', 'n': 'Camping Sin Parcelas', 'p': (36.8, -4.0), 'pitches': 0}]
    assert pitches({'num_camping_plots': '0'}) == 0 and pitches({'num_camping_plots': ''}) is None and pitches({'name': 'x'}) is None
    assert [e['id'] for e in missing(far, [], spots)] == ['N1'] and tidy('CAMPING NUEVO ') == 'Camping Nuevo' and tidy('La Paz') == 'Camping La Paz'  # near a spot, two on one point, outside its region: no
    with tempfile.TemporaryDirectory() as d:  # a decimal comma in an unquoted CSV coordinate
        open(os.path.join(d, 'x.csv'), 'w').write('name,coord_x,coord_y,group\nCamping A,575328,78,4111043,16,Camping\nCamping B,575000.5,4111000.1,Camping\nCamping C,1,2\n')
        assert [(r['name'], r['coord_x'], r['coord_y']) for r in rows(os.path.join(d, 'x.csv'))] == [('Camping A', '575328.78', '4111043.16'), ('Camping B', '575000.5', '4111000.1'), ('Camping C', '1', '2')]
    import urllib.request
    real, sent = urllib.request.urlopen, iter([(b'{"data": [', '9999'), (b'{"data": [1', None), (b'{"data": [1]}', None)])
    class R(io.BytesIO):
        def __init__(s, b, n): super().__init__(b); s.headers = {'Content-Length': n} if n else {}
    urllib.request.urlopen = lambda *a, **k: R(*next(sent))
    try: assert get('https://x', ok=closed, wait=0) == b'{"data": [1]}'  # cut short of its length, then half a JSON file: both fetched again
    finally: urllib.request.urlopen = real
    print('registers selftest ok')


if __name__ == '__main__':
    a = sys.argv[1:]
    selftest() if a == ['--selftest'] else fetch(a[1]) if a[0] == '--fetch' else main(a[0])
