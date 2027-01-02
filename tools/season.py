"""When a campsite says it is open: read from the visible text of its own website, in the languages of Europe.
season(text, today) gives {"all": 1, "oq": quote}, {"open": [first month, last month], "oq": quote} or None; a second
season in winter follows as two more months. It answers
only when the page is plain about the campsite itself: two answers that disagree, a season of the pool, the shop or the
cabins, high and low season prices and old years all count as no answer. Used by web_check.py.
Usage: python3 tools/season.py  (self-test)"""
import re, unicodedata
from datetime import date

MONTHS = [r'jan(?:uary|uari|uar|ner)?|enero|janeiro|gennaio|janvier|tammikuu\w*', r'feb(?:ruary|ruari|ruar)?|febrero|fevereiro|febbraio|février|helmikuu\w*',
          r'mar(?:ch|ts?|s|zo|ço)?|märz|maart|maaliskuu\w*', r'apr(?:il|ile)?|abril|avril|huhtikuu\w*', r'may|maj|mai|mei|mayo|maio|maggio|toukokuu\w*',
          r'jun[ie]?|junio|junho|giugno|juin|kesäkuu\w*', r'jul[iy]?|julio|julho|luglio|juillet|heinäkuu\w*', r'aug(?:ust|usti|ustus)?|agosto|août|elokuu\w*',
          r'sept?(?:ember|embre|tember)?|septiembre|setembro|settembre|septembre|syyskuu\w*', r'o[ck]t(?:ober|obre)?|octubre|outubro|ottobre|octobre|lokakuu\w*',
          r'nov(?:ember|embre)?|noviembre|novembro|marraskuu\w*', r'de[csz](?:ember|embre)?|diciembre|dezembro|dicembre|décembre|joulukuu\w*']
NAME = '|'.join(MONTHS)
# A day or a month: "1 maj", "May 1st", "slutet av april", "1/5", "1.5.2027"
M = r'(?:\d{1,2}(?:st|nd|rd|th|er|º)?\.?\s*(?:de |d\')?)?\b(?:%s)\b\.?(?:\s+\d{1,2}(?:st|nd|rd|th)?\b)?(?:,?\s*(?:de )?20\d\d)?' % NAME
D = r'\b(?:[12]?\d|3[01])(?:/|\.)\s?(?:1[0-2]|0?[1-9])\b\.?(?:[/.]?\s?(?:20)?\d\d\b)?'
TO = r'\s*(?:[-–—]|till och med|t\.?o\.?m\.?|till|til og med|til|to|until|through|bis(?: zum| einschließlich)?|jusqu\'(?:au|à|en)|tot(?: en met)?|t/m|hasta(?: el)?|até(?: a)?|fino al?|au|à|al|a)\s*(?:the |den |zum |el |le |il )?(?:(?:end|beginning|middle|early|mid|late|slutet|början|mitten|slutten|begynnelsen|midten|slutningen|ende|anfang|mitte|fin|début|eind|begin|half|finales|mediados|principios|fine|metà|inizio)[ -](?:of |av |på |af |de |di |dell[ao]? ?)?)?'
RANGE = re.compile(f'({M}){TO}({M})|({D}){TO}({D})', re.I)
MRE = [re.compile(rf'\b(?:{m})\b', re.I) for m in MONTHS]
# "Campsite", and only then a season: a hotel, a museum or a ferry on the same page has its own.
CAMP = re.compile(r'camping|campsite|camp ?site|caravan|husbil|bobil|autocamper|motorhome|wohnmobil|stellpl|ställplats|leirint|karavaan|matkailuauto|campeggio|campismo|autocaravan|kampeer|camper', re.I)
OPEN = re.compile(r'\b(öppe[tn]|öppnar|öppettid\w*|åpe[nt]+|åpner|åpningstid\w*|åbe[nt]+|åbner|åbningstid\w*|åbningsperiode|open|opens|opening|geöffnet|öffnungszeit\w*|offen|ouvert\w*|ouverture|geopend|openingstijd\w*|abiert[oa]|apertura|abert[oa]|abertura|apert[oa]|avoinna|auki|aukiolo\w*|'
                  r'säsong\w*|sesong\w*|sæson\w*|season|saison|seizoen|temporada|stagione|kausi|period)\b', re.I)
ALL = re.compile(r'(öppe[tn]\w* (?:(?:hela )?året (?:runt|om)|hela året|året)|(?:året (?:runt|om)|hela året) öppe[tn]|\båret[- ]runt[- ]?öppe[tn]|helårsöppe[tn]|'
                 r'åpe[nt]+ (?:hele året|året rundt)|helårsåpe[nt]+|åbe[nt]+ (?:hele året|året rundt)|helårsåbe[nt]+|(?:hele året|året rundt) (?:åpe|åbe)[nt]+|(?:avoinna|auki|avoin) (?:läpi vuoden|ympäri ?vuoden|ympärivuotisesti|koko vuoden)|ympäri ?vuoden (?:avoinna|auki|avoin)|'
                 r'open (?:all|the whole|throughout the|the entire) year|open all[- ]year[- ]round|open year[- ]round|year[- ]round (?:open|campsite|camping)|open 365 days|open 12 months|'
                 r'ganzjährig (?:geöffnet|offen)|ganzjahrescamping|das ganze jahr (?:über )?(?:geöffnet|offen)|ouvert(?:e|s)? (?:toute l\'année|à l\'année|12 mois)|(?:hele|gehele) jaar (?:door )?(?:geopend|open)|(?:geopend|open) het hele jaar|jaarrond (?:geopend|open)|'
                 r'aperto tutto l\'anno|abiert[oa] todo el año|abert[oa] todo o ano)', re.I)
NOT = re.compile(r'\bwish\b|\b(ej|inte|icke|ikke|not|nicht|pas|niet|non|no|não|ei)\s+(?:\w+\s+)?(?:öppe|åpe|åbe|open|geöff|ouv|geop|aper|abier|aber|avoin)|förutom|except|utom |bortsett|undtagen|außer|sauf|'
                 r'\b(många|några|flera|vissa|en del|mange|nogle|noen|flere|some|many|most|several|einige|viele|manche|plusieurs|certains|sommige|veel) (av |af |of |av de |der |de )?(vår|vor|våre|our|unser|nos|onze|pladser|plasser|platser|pitches|plätze)|\b(endast|bara|kun|only|nur|uniquement|alleen) (för|for|für|pour|voor)\b|\b(les|des) campings\b', re.I)
# "All year, but for a short winter break" is no promise in December
SHUT = re.compile(r'vinterl[uå][kc]?[kn]|vinterstäng|vinterstengt|winterpause|winterschlie|winter (?:closure|break)', re.I)
# Parts of a site, or things near it, with a season of their own
PART = re.compile(r'(\bfires?\b|för läger|\bdagligen\b|\beld|\bbirds?\b|fågel|pool|bad\b|bade|simhall|swim|schwimm|piscin|zwembad|uima|sauna|bastu|badstu|restaurang|restaurant|ristorante|ravintola|caf[eé]|kafé|kahvila|kiosk|kiosq|bistro|\bbar\b|pub\b|butik|lanthandel|naturbad|\bteos\b|sæsonlej|\blej[ea]\b|fastlæg|shop|kauppa|laden|winkel|tienda|loja|negozio|museum|golf|padel|tennis|lekplats|spielplatz|'
                  r'recep|resep|rezeption|ricezione|vastaanotto|vandrarhem|vandrahem|vandrerhjem|gästhus|motel|hostel|hotel|hotell|färja|färge|færge|ferry|\broads?\b|centre|senter|center|sommerhus|sommarhus|vandland|leirsted|latrin|tømning|tömning|legeplads|lekeplass|mølle|sjömack|havnekontor|harbour office|brasserie|fähre|bokning|booking|buchung|spela |spille |spielen|sanitär|sanitet|föreningar|konferens|reserv|varaus|erbjud|angebot|tilbud|offer|korttids|helsäsong|säsongs[- ]?(?:plats|gäst|camp|pris|avgift|kort|besökare)|sesong[- ]?(?:plass|gjest|camp|pris|kort)|sæson[- ]?(?:plads|gæst|camp|pris|kort)|saison-?(?:platz|stellplatz|camper|gäste|preis)|seasonal|available|ledig|in (?:the )?winter|om vinteren|im winter|på vintern|leie av|leje af|uthyrning av|fastligger|dauer|kausipaik|uthyr|verleih|rental|kanot|kajak|kayak|båt|boat|cykel|bike|'
                  r'fisk|fish|angel|fångst|jakt|skid|ski\b|vattnet|water|vesi|dusch|shower|servicehus|servicebyg|sommarstug|sonntag|söndag|søndag|sunday|måndag|mandag|montag|monday|lördag|lørdag|saturday|samstag|fredag|friday|freitag|toalett|toilet|café|vecka|week|woche|telefon|phone|chatt|kundtj|'
                  # the pool, the shop, the desk and the rentals in French, Spanish, Italian, Dutch and German, and the homes of those who live there
                  r'aquatique|pataugeoire|bassins?\b|chauffée|récep|secrétariat|bureau|\boffices?\b|kantoor|capitainerie|(?<!aire d\')(?<!parking d\')\baccueil\b|[ée]picerie|supérette|boulangerie|viennois|magasin|\bsnack|guinguette|supermar|minimarket|boutique|bakery|bäckerei|bakkerij|panader|gaststätte|biergarten|imbiss|'
                  r'locatifs?\b|\blocations\b|\b(?:la|en|de|les) location\b|résident|residential|sanita|\bspas?\b|bien-être|wellness|pêche\b|\bzoo\b|musée|cimetière|petit train|animations|entertainment|activities|activités|mini-?club|yachthafen|offroad|quadbahn|ballenbak|tourist(?:ique| office|en-?info)|tourismus\b|caveau|(?:lundi|samedi)(?! \d)|\bkirche\b|interdit|nombre ?:|'
                  r'auberge|buvette|\btickets?\b|food ?truck|atelier|patrimoine|\bplages\b|\bplayas\b|\bbaño|\brues\b|hot tub|arcade|playground|clubhouse|infirmary|warden|\bowners\b|residents|storage|legoland|vulcania|kinderland|landhaus|unsere pension|mitarbeiter|rabatt|manege|paviljoen|horeca|slagboom|vergader|visakte|ligplaats|recreatiehaven|jaarplaats|vaste (?:stand)?plaats|seizoen ?plaats|selvbetj)', re.I)
CLOCK = re.compile(r'\b(?!24)\d{1,2} ?(?:h(?:\d\d)?\b|uhr|uur|[ap]m\b)|\b\d{1,2}(?::\d\d|\.\d\d ?(?:uhr|uur|[ap]m))', re.I)  # the hours of a desk, unless the line names the campsite
# "Ouverte" agrees with a pool, a shop or a desk: a camping is "ouvert", only a motorhome area (aire) is not
HERS = re.compile(r'\bouvertes?\b', re.I)
HIS = re.compile(r'\baire\b|camping-car|réserv|résas|\bferme\b', re.I)
CABIN = re.compile(r'(boende|accommodation|unterkünft|stug|hytte|\bhytt|cabin|cottage|chalet|mobil ?-?ho|hütte|bungalow|glamping|lodge|rum\b|rooms?\b|zimmer|apartment|lägenhet|leilighet|mökki|mökit|ferienhaus|ferienwohnung|gîte|hébergement|chambres|roulotte|cabanon|cabane|\byurts?\b|holiday homes?|gites?\b|b&b|bunkhouse|\bhut\b|vintage trailer|vakantiehuis|trekkershut|blokhut|groepsaccommodatie|weilandkamer|villaggio turistico)', re.I)
VAN = re.compile(r'(campingen|campingplats|campingplass|campingplads|campsite|husbil|bobil|autocamper|motorhome|wohnmobil|husvagn|campingvogn|caravan|tält|telt|tent|ställplats|stellpl|leirintä|karavaan|pitch|camperplaats|touring)', re.I)
BAND = re.compile(r'(temporada|stagione|saison) (alta|baja|media|bassa|haute|basse)|(hög|låg|mellan|høy|høj|lav|mellom|mellem|high|low|mid|peak|shoulder|off|haupt|neben|vor|nach|zwischen|haute|basse|moyenne|hoog|laag|voor|na|hors|alta|baja|baixa|media|média|bassa|for|efter|etter|sommer |sommar |efteråret |foråret )[- ]?(säsong|sesong|sæson|season|saison|seizoen|temporada|stagione)|\b(kr|sek|nok|dkk|eur|pris|priser|price|fees?|prices|preise?|tarif\w*|hinnat?|prix|prijs|prijzen|precio|preço)\b|€|\d+:-', re.I)

GENERIC = set('camping campings camp campsite parque de do da dos das del la las el los le les l d e y i and the of area areas autocaravanas autocaravana caravanas caravaning '
              'camper campers park parking motorhome motorhomes stop resort village club municipal parc playa praia beach mar sol natura naturista '
              'bungalows eco internacional international park4night aire service servicio servicios '
              'campingplats campingplass campingplads campingplatz stallplats husbil bobil stugby stugor hytter havsbad bad leirinta leirintaalue matkailualue caravan fritid turist turistanlegg och och'.split())


# Words a name can start with that stand on any page
PLAIN = {'stranden', 'havsbadet', 'gasthamnen', 'smabatshamnen', 'fritidsbyn', 'folkparken', 'badplatsen', 'stugbyn', 'centralen', 'kyrkbyn', 'hembygdsgarden', 'hembygdsgard', 'sjostrand', 'stationen', 'golfklubben', 'skogsgarden'}


def fold(x):
    x = x.translate({0xf8: 'o', 0xd8: 'O', 0xe6: 'ae', 0xc6: 'Ae'})   # "Rørvik" is Rorvik on the map; without this ø and æ vanish, and "Bø" and "Læsø" with them
    return unicodedata.normalize('NFKD', x).encode('ascii', 'ignore').decode().lower()


def names_it(text, name):
    """True when the site text has a distinctive word of the spot's name (4+ letters, not 'camping', 'playa'...)."""
    all_ws = [w for w in re.findall(r'[a-z0-9]+', fold(name)) if w not in ('camping', 'campings', 'de', 'la', 'el', 'l', 'd')]
    ws = [w for w in all_ws if len(w) >= 4 and w not in GENERIC]
    t = fold(text)
    # "Vig Camping", "Møn Camping": a name this short counts only together with the word camping
    if not ws and re.search(r'camping', fold(name)) and len(n := fold(name).split('camping')[0].strip()) >= 2 and len(name.split('amping')[0].strip()) > 3 and re.search(r'\b' + r'[ -]?'.join(re.findall(r'[a-z0-9]+', n)) + r'[ -]?camping', t): return True
    if not ws:  # a name of short or common words ("Rio-Mar", "Sol y Mar") must appear whole, spaced or joined
        return len(all_ws) >= 2 and len(''.join(all_ws)) >= 5 and bool(re.search(r'\b' + r'[ -]?'.join(all_ws) + r'\b', t))
    if any(re.search(r'\b' + w + r'\b', t) for w in ws): return True
    # "Moraparkens Camping" is Moraparken, Ringsjöstrandscamping is Ringsjöstrands: but a web address in the text is no name, since a lapsed one is bought by anybody
    t = re.sub(r'\S+\.(?:se|com|nu|net|org|eu|no|dk|fi|info)\b', ' ', t)
    return any(re.search(r'\b' + w[:-1] + r's?(?:camping|bad(?:et)?|havsbad|strand)?\b', t) for w in ws if w[-1] == 's' and len(w) > 7 and w[:-1] not in PLAIN)


def month(s):
    d = re.match(r'\s*(\d{1,2})\s?[/.]\s?(\d{1,2})', s)
    if d: return int(d[2])
    return next((i + 1 for i, r in enumerate(MRE) if r.search(s)), 0)


CLOSED = re.compile(r'stäng|closed|geschlossen|ferm[ée]|chius|cerrad|encerrad|lukket|stengt|gesloten|suljettu', re.I)


def trim(r):
    """The months a range of dates really covers: one that starts on the 25th or later, or ends by the 9th, leaves that month out."""
    a, b = (r[1], r[2]) if r[1] else (r[3], r[4]); d = [int(m[0]) if (m := re.search(r'(?<!\d)\d{1,2}(?!\d)', x)) else 0 for x in (a, b)]
    return [month(a) % 12 + 1 if d[0] >= 25 else month(a), (month(b) - 2) % 12 + 1 if 0 < d[1] < 10 else month(b)]


def winter(s, other=lambda r: False):
    """The winter season a line gives beside its summer one, trimmed; [] when there is none, None when no telling whose it is."""
    rs = [] if CLOSED.search(s) else [r for r in RANGE.finditer(s) if month(r[1] or r[3]) >= 10 and 1 <= month(r[2] or r[4]) <= 5]
    if any(other(r) for r in rs): return None
    return next((t for t in map(trim, rs) if (t[1] - t[0]) % 12 < 8), [])


def cut(s, at=0):
    a = max(0, min(at - 40, len(s) - 140)) if len(s) > 140 else 0
    return s if len(s) <= 140 else ('…' if a else '') + s[a:a + 136].strip() + '…'


def season(text, today):
    if not CAMP.search(text): return None
    ls = [re.sub(r'\s+', ' ', x.replace('’', "'")).strip() for x in re.split(r'(?<=[a-zåäöæøéß)]{2}[.!?])\s+|(?<=20\d\d[.!?])\s+(?=[A-ZÅÄÖÆØ])|[\n\t]|•|\|', text)]
    ls, al, spans, cold = [x for x in ls if x], None, {}, {}
    for i, s in enumerate(ls):
        if len(s) > 500 or '?' in s or re.match(r'q ?:', s, re.I) or SHUT.search(s): continue
        # What an answer is about stands before it, or right after it: "open all year, the reception from May" is about the campsite.
        def other(r):
            e = re.search(r'[,;(]| [-–—·] ', s[r.end():]); w = s[max(0, r.start() - 160):r.end() + e.start() if e else len(s)]
            return NOT.search(w) or PART.search(w) or BAND.search(w) or CABIN.search(w) and not VAN.search(w) or HERS.search(w) and not HIS.search(s)
                # "Öppettider" on one line and the dates on the next: the heading speaks for them
        head = ls[i - 1] if i and len(ls[i - 1]) < 60 else ''
        ys = re.findall(r'\b20\d\d\b', s) or re.findall(r'\b20\d\d\b', head)
        if ys and not {str(today.year), str(today.year + 1)} & set(ys): continue  # an old season
        if PART.search(head) or BAND.search(head) or CABIN.search(head): continue
        a = ALL.search(s)
        if a and not other(a): al = al or cut(s, a.start()); continue
        if not OPEN.search(s) and not OPEN.search(head): continue
        for r in RANGE.finditer(s):
            if other(r) or CLOCK.search(s) and not CAMP.search(s) or re.search(rf'(?:{NAME})\s*[-–,]\s*$', s[:r.start()], re.I): continue  # "April - May - June - September" is a list
            m1, m2 = (month(r[1]), month(r[2])) if r[1] else (month(r[3]), month(r[4]))
            # a season for campers takes in the summer: anything else on the line is a price band, an event or a week. June to August
            # only counts when it is said of the campsite.
            if 1 <= m1 <= 6 and 8 <= m2 <= 12 and (m2 - m1 >= 3 or VAN.search(s) and OPEN.search(s)): 
                w = winter(s, other)
                if w is None: continue
                spans.setdefault((m1, m2), cut(s, r.start()) if OPEN.search(s) else cut(head + ' ' + s))
                if w: cold[m1, m2] = trim(r) + w
    if al and spans: return None  # all year and a season: two parts of the site, and no telling which is the van's
    if al: return {'all': 1, 'oq': al}
    if not spans: return None
    a, b = min(x[0] for x in spans), max(x[1] for x in spans)
    if (a, b) not in spans: return None  # seasons that only partly overlap
    return {'all': 1, 'oq': spans[a, b]} if (a, b) == (1, 12) else {'open': cold.get((a, b)) or [a, b], 'oq': spans[a, b]}


def selftest():
    d = date(2026, 12, 23)
    cases = [('Vi har öppet året runt för husbil och husvagn.', 'all'), ('Öppet 1 maj – 30 september', [5, 9]), ('Öppettider\n24 april - 4 oktober 2027', [4, 10]),
             ('Campingen är öppen från 1/5 till 30/9.', [5, 9]), ('Säsongen 2027: 23/4 - 26/9', [4, 9]), ('Säsong 2024: 1 maj - 30 september', None), ('Högsäsong 15 maj - 20 augusti', None),
             ('Öppet året runt.\nCampingen öppen 1 maj - 1 oktober', None), ('Restaurangen är öppen 1 maj - 30 september', None), ('Receptionen är öppen året runt', None),
             ('Våra stugor är öppna året runt, öppet hela året', None), ('Campingen är inte öppen året runt', None), ('Åpent hele året', 'all'), ('Sesongåpent fra 15. mai til 15. september', [5, 9]),
             ('Campingplassen er åpen 1. mai – 30. september.', [5, 9]), ('Vi har åbent hele året', 'all'), ('Åbent fra 27. marts til 18. oktober 2026', [3, 10]), ('Avoinna ympäri vuoden', 'all'),
             ('Leirintäalue on avoinna 1.5.–30.9.', [5, 9]), ('Avoinna 1.5.2027 - 15.9.2027', [5, 9]), ('Ganzjährig geöffnet', 'all'), ('Geöffnet vom 1. April bis 31. Oktober', [4, 10]), ('Geöffnet: 15.04. - 15.10.', [4, 10]),
             ('Open from mid April to the end of October', [4, 10]), ('We are open all year round', 'all'), ('Are you open all year?', None), ('Ouvert du 1er avril au 15 octobre', [4, 10]), ('Ouvert toute l\'année', 'all'),
             ('Geopend van 1 april tot en met 31 oktober', [4, 10]), ('Aperto tutto l\'anno', 'all'), ('Priser 2027 1 maj - 30 september 350 kr', None), ('Open 8.00 - 22.00', None), ('Öppet 1 juni - 31 augusti', None),
             ('Campingen är öppen 1/6 – 31/8 2027', [6, 8]), ('Öppet hela året, receptionen öppen från maj t.o.m. september', 'all'), ('Vår restaurang, som har öppet året runt', None),
             ('Året runt öppen restaurang', None), ('Öppet 2023\n30 april - 19 september', None), ('Plass til helårscamping', None), ('Säsongspriser 2026 1/4 – 6/9', None), ('Många av våra campingar har öppet året runt', None),
             ('Nogle pladser har åbent hele året', None), ('Vi har åpent fra 1. mai til 30. september, og tilbyr overnatting i hytter', [5, 9]), ('Von Juni bis Mitte September am Sonntag geöffnet', None), ('Unser Campingplatz ist vom 15. März bis 31. Oktober geöffnet.', [3, 10]),
             ('Campingplassen er åpen hele året for leie av hytte', None), ('Our camping is open 23 April-6 September 2026. We have seasonal pitches', [4, 9]), ('Open in winter from November until April, and in summer from June to October', None), ('Camping: geöffnet vom 18.12. – 29.03.2027 sowie vom 15.05. – 17.10.2027', [5, 10, 12, 3]),
             ('Öppet sommar maj–september, vinter december–mars med längdskidor', None), ('Der Campingplatz ist von April bis Oktober geöffnet, ab Oktober bis Ende März geschlossen.', [4, 10]), ('Camping ouvert du 1er avril au 1 novembre 2026 et du 27 novembre 2026 au 02 janvier 2027', [4, 10, 12, 12]),
             ('Nur für Dauercamper ganzjährig geöffnet', None), ('Vi holder åbent året rundt, dog med en kort vinterlukning i januar.', None), ('Lanthandel öppen 24/5-25/8', None), ('Poolen\nÖppet 1 maj - 30 september', None), ('Season: May - September', [5, 9]),
             ('Notre épicerie est ouverte d\'avril à septembre.', None), ('Locations ouvertes de mai à fin septembre', None), ('Pour nos résidents, le camping est ouvert du 1er mars au 31 octobre.', None), ('Elle est ouverte de mai à septembre.', None),
             ('Aire ouverte toute l\'année', 'all'), ('Les réservations sont ouvertes ! Le camping vous accueille du 5 mai au 19 septembre 2027.', [5, 9]), ('Ouvert du 2 avril au 16 octobre 2027 - Réception ouverte le matin', [4, 10]),
             ('Ouvert d\'avril à septembre de 9h à 12h', None), ('Ouvert : Avril - Mai - Juin - Septembre', None), ('(nombre : 1 - dates d\'ouverture : 16/04/2027 - 20/09/2027)', None), ('Apertura 2027: 23.04 - 27.09', [4, 9]),
             ('Our bakery is open from early May to mid-September.', None), ('Temporada Alta: 15 Junio - 15 Septiembre', None), ('Our hot tub is open all year round', None), ('Bijzonder: de trekkershutten zijn het hele jaar geopend', None), ('Poolen\n1 maj - 30 september', None), ('Öppet 1 april - 31 oktober\nÖppet 1 maj - 30 september', [4, 10]), ('Öppet 1 april - 31 augusti\nÖppet 1 maj - 30 september', None)]
    got = lambda t: (lambda r: r and ('all' if r.get('all') else r['open']))(season('Sjö Camping\n' + t, d))
    bad = [(t, want, got(t)) for t, want in cases if got(t) != want]
    for b in bad: print('FAIL', b)
    assert not bad and season('Museum. Öppet året runt', d) is None
    assert names_it('Velkommen til Vig Camping', 'Vig Camping') and not names_it('Vig by har en camping', 'Vig Camping') and names_it('Välkommen till Rörbäcks Camping', 'Rörbäcks camping') and not names_it('First Camp', 'Nora Camping') and names_it('Moraparken i Mora', 'Moraparkens Camping') and not names_it('sandskogenscamping.se: allt om camping', 'Sandskogens Camping')
    print('season selftest ok', len(cases))


if __name__ == '__main__': selftest()
