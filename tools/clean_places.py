"""Keep only real places to stay in the sleep layer. Drops:
- Overture 'campground'/'rv_park' entries that are dealers, rental firms, workshops or offices ('Hayes Caravan Sales');
- Overture entries that are something else: villages, picnic areas, fishing lakes, scout and school camps, cabins,
  shops, town halls ('Aktepe Köyü', 'Baraj Piknik Alanı', 'Commune de Goumois'), or have no name, website or word saying
  camping at all (hand check 2026-12-18: 1 in 58 of those was a campsite);
- anything named as closed, on any source ('Lothe Camping - Closed');
- group-only camps on any source (scouts, guides, German youth tent sites), unless mapped as open to vans;
- sleep spots listed twice: Overture repeats ('Camping La Garrofa' at 1 and 4 km), OpenStreetMap twins (a campsite
  mapped as an area and as a point inside it), Overture copies at a wrong address, however far away, and one campsite
  under two names or as campsite and motorhome place at once, a few hundred metres apart (onesite()).
Takes back the "own website" check where the page read is not the place's own (a chain's or an association's front page).
Overture entries with a website but nothing that says camping are kept and tagged _dir (half were campsites): the app says
"only in a business directory" instead of "overnight likely" (_dir 1), and so does a listing whose website is dead (_gone) with no other source. A campsite on the map with no name, or one that says
nothing, and no other sign that it takes vans gets _dir 2, also unknown. A place on a road that is shut for the winter gets _cut
(tools/winter.json). build_data.py and merge_osm.py use the same rules; run
this file to clean data/ in place without a rebuild. It also rewrites sleep.json and index.json from the tiles."""
import json, re, os, glob, math
BIZ = re.compile(r"vermietung|verleih|rental|\bsales\b|dealer|händler|\bhandel|vertrieb|zubehör|tillbehör|accessor|autohaus|werkstatt|verkstad|reparat|ausbau|leasing|\bhire\b|uthyrning|utleie|udlejning|vuokra|flytt|stadsbud|kontor|trading|shopping|melamine|\bbygg\b|immobil|(reisemobile|wohnmobile|caravans|campers|motorhomes|husbilar|bobiler)\s*(gmbh|ltd|e\.?k\.?|ab|as)?\.?$", re.I)
STAY = re.compile(r"camping|campsite|camp site|stellpl|ställplats|platz|parkering|holiday park|caravan park|touring|certifi?cated? location|\bCL\b|farm|resort|entsorg|leisure park|lodge|glamping|aire|area sosta|área|für wohnmobile|för husbilar|for motorhomes", re.I)
def junk(name): return bool(name) and bool(BIZ.search(name)) and not STAY.search(name)

# Words that say a place is somewhere a van or tent can stay (any language we cover).
CAMPW = re.compile(r"camp|kamp|kemp|c[aàá]mping|zelt|tält|telt(?!e)|leir|caravan|karavan|wohnmobil|reisemobil|womo|stellpl|ställpl|husbil|bobil|matkailuauto|matkailuvaunu|leirintä|motorhome|camper|\baires?\b|aire d|sosta|autocarav|glamping|touring|naturis|fkk|bivouac|biwak|bivac|namiot|кемп|кэмп|къмпинг|палат|κάμπινγκ|κατασκ|táborhely|tabara|stovyklav|kempings|telkimis|lejrplads|teltplads|shelter|\bcl\b|\bc\.l\.|\bcs\b|certificated|pitches|tent|vanlife|\brv\b|minicamp|huttopia|siblu|orbitur|recreatiepark|glamp|glemp|ferme|farm|hoeve|boerderij|holiday park|caravan park|vakantiepark|parkering|rastplats|área de|area de", re.I)
# Words that say it is something else: a village, picnic area, fishing lake, shop, firm, cabin or room let, scout or school camp.
OTHER = re.compile(r"yayla|\btábor\b|colonie|groepsaccommodatie|gîte|köyü|\bköy\b|mahalle|piknik|picnic|\borman\w*\b|mesire|dinlenme|tesis|şelale|kulesi|alabalık|horgász|fishing|angel(see|teich)|pond\b|horgásztó|\bcommune de|\bstadt |\bgemeinde\b|ayuntamiento|comune di|kommune\b|municipality|scout|pfadfind|spejder|skaut|harcer|gilwell|jugendherberge|youth hostel|schullandheim|leirskole|kulcsosház|apartma|apartman|apartment|pokoje|\bvilla\b|cottage|bungalow\b|chalet|\bhotel\b(?!.*camp)|hostel|b&b|bed and breakfast|guest ?house|pension\b|sauna|pirts|ravintola|restaurant|pizzer|gmbh(?!.*camp)|\bsrl\b|\bltd\b(?!.*camp)|accessoir|zubehör|textile|technik|shop\b|myshopify|olx\.|airbnb|booking\.com|hot ?tub|retreat\b|academy|akademi|академ|activity cent|quads|paintball|golf|stadion|садов|dacha|дача|castle|fort\b|museum|church|kirche|cemetery|watchtower|gözetleme", re.I)
# A listing that says it is closed (on the map or in a business directory). 'ex-Name' only means it was renamed.
CLOSED = re.compile(r"\b(geschlossen|closed|fermée?|cerrado|chiuso|stängd|nedlagd?|lukket|suljettu)\b|\bex[ -](campeggio|camping|base)\b", re.I)
# Camps for groups that book the whole site, by name, operator or website: scouts, guides, youth groups, Norwegian and Finnish church, school and course camps (leirikeskus).
GROUPS = re.compile(r"scout(?!scroft)|скаут|girl ?guid|\bguid(e|ing) (camp|cent)|pfadfind|\bpfadi|spejder|speider|skaut|harcer|\bzhp\b|gilwell|escutis|escoteir|escotis|izvi[đd]a[čc]|cserk[eé]sz|\bpartio|[ée]claireu|προσκοπ|jugendzelt|kinderzelt|jungschar|leirst[ae]d\b|leirskole|leirikesk|leirimaja|kurssikesk|seurakun", re.I)
# Shelters, cabins and toilets on paths that the map calls a rest area; Glaskogen's are numbered lean-tos in a nature reserve.
# Also petrol stations and their cafés (Huili is Neste's), a car wash, and a rest area that "has ceased".
HUT = re.compile(r'^(huili|abc|ykköspesä|petrol ofisi|tamoil|opet|agip|distributore ip)\b|lopettanut|^(toalett|toilet|raststuga|gapahuk)\b|(rast|vind)skydd|raststuga\b|hyddan\b|laavu\b|\|.*glaskogen', re.I)
# A company's or association's office, not one of its sites ('Haulfryn Group', 'SCR Svensk Camping'), or a yearly event's camp.
# EcoAdventure guides from Säfsen; its listing sat at the Fulufjället entrance, where staying the night is forbidden.
OFFICE = re.compile(r"\bleisure group$|^\w+ leisure parks$|^(haven|parkdean|park|morris|harrison|gillespie) leisure$|^(haulfryn|haven) .*(group|parks)$|\bpark homes$|svensk camping$|^(huttopia europe|first camp sverige|orbitur|berkeley parks|forest holidays|the national trust)$|fjällräven classic|^ecoadventure\.se$", re.I)
# Listings looked up by hand and found wrong, by name and latitude: a copy of Näsets Camping (Idre) by Furudal and of Kronocamping
# (Lidköping) in Göteborg, two that are no campsite, Brålanda, whose own website says it has closed,
# Storsjöstrand's twin, a glamping place and one that only lets pitches by the year.
WRONG = {('Ställplatser Storsjö Strand', 63.2), ('Näsets Camping Idre', 61.2), ('Kronocamping', 57.6), ('QVC Recommend', 56.7), ('Dalabadets Tennisbanor', 55.4), ('Hikers nests', 59.0), ('Brålandabadet', 58.6), ('Farmor Emmas', 56.5), ('Trillevallens Husvagnscamping', 63.3),
    ('Nordex Energy Sverige Ab Maevaara Wind Farm', 66.9), ('Hyr Taktält I Varberg', 57.1), ('Taktältarna', 57.7),   # a wind farm and two firms that let roof tents
    ('Ywca-ymca Camp Sparreviken', 58.2), ('Ingemans camping (only during SRF)', 56.1), ('Glenns Camping SRF', 56.1), ('Abandoned Campsite', 63.3),   # for groups, open during one festival, abandoned
    ('Naven Ställplats', 58.7),   # closed for good in 2026: the owner's site now only lets a cottage
    ('Ställplats Sågen', 57.8),   # Västervik: closed for a boat firm's building (vt.se, March 2024), not among the municipality's motorhome places in 2026
    ('Ställplats Södra Allén', 58.5),   # "Ställplatsen är permanent stängd" (sodraallen.se)
    ('Langefonn Caravanpark', 59.9),   # by Gaustatoppen: pitches by the half year only, none for a night (visitrjukan.com)
    ('Øvre Kongleplassen', 63.4), ('Tømmerholtdammen', 63.4), ('Estenstaddammen', 63.4),   # for tents, in the forest of Estenstadmarka above Trondheim
    ('Ålesund bobilparkering', 62.5),   # the parking company's office; its two motorhome car parks, Hjelsetgården and Skjerva, are on the map
    ('Heddøla Rv-park', 59.6),   # only in a business directory; the tourist board names Notodden's two van places and this is neither
    ('Saltstraumen Bru', 67.2),   # a bridge
    ('Rømø Familie Camping water point', 55.2),   # the campsite's own tap; its motorhome pitches are the place next to it
    ('Topcamp', 59.9), ('Andalnes, Norway', 62.6), ('Stellplatz Mit Feuerstelle Und Seezugang', 59.6),   # a chain's office in Oslo, a town, and a traveller's own pin at Notodden with no site, phone or name
    ('Rydsnäs Camping', 57.8),   # the map says it seems to have closed down; the harbour's pitches 370 m away are open
    # Pinned on an Alpine pass or up its road, but elsewhere (the campsite itself is on the map): in Auer, above Arêches, in Antholz and La Martinière; the refuge is a hut by a lake no road reaches.
    ('Camping Markushof', 46.8), ('Camping les Amis', 45.7), ('Camping Antholz - YES, WE CAMP', 46.9), ('Camping Sites & Landscapes Martinière', 45.3), ('Camping Sites et Paysages de Martinière', 45.3), ("Refuge du lac d'Allos", 44.3),
    # In a business directory only; read by hand on 25 December 2026: its own page has no night for a van, or is gone and the name says something else.
    ('Northern Light Hut - Paradise Lapland', 67.8), ('Celox Logistik & Transport', 57.7), ('OxyG', 57.3), ('Jetfloat Sverige', 59.5), ('New Wave Profile', 58.5), ('Fritidscenter Trollhättan', 58.3), ('Gästhamnar i Vänern', 58.9), ('Ragnars sida', 56.7),   # firms and guides: snowmobile tours, haulage, drain cleaning, floating docks, clothes, a dealer, Vänern's harbours, a web page
    ('Klövsjö fjällfoten', 62.5), ('Emmaboda Bad och Träningscenter', 56.6), ('Ekornavallen', 58.3), ('Tredenborg & Tredenborgsudden', 56.0), ('Galvens Bygdegård', 61.5), ('Grankärrs Gränsryttare', 58.0), ('Ranchens ridläger', 57.6), ('Broaslätts gård', 57.6), ('Kafé Kongelf', 57.9),   # a blog, a swimming hall, an ancient site, a bathing beach, a village hall, two riding schools, two cafés
    ('KFUM Norrbyskär', 63.6), ('Kopparbo', 60.0), ('Östgötagården Rimforsa', 58.1), ('Metsakodu', 58.0), ('Sjöröd', 55.6), ('Sagostunderna Höllviken', 55.4), ('Hampeveckan', 59.1), ('Stocken - Västkustens Pärla!', 58.2), ('Gillhovs Kursgard', 62.7),   # for groups: youth, church and scout camps, one yearly church week, a village association
    ('Arelax Lapland', 67.5), ('Go Ragunda Holiday and Business Stays', 63.1), ('Jennys Stugor', 62.5), ('Byxelkroks Gästhem', 57.3), ('Havsängen', 57.3), ('Stiftelsen Kyrkkläppen', 65.8),   # cabins, homes and glamping tents only
    ('Lyths På Nordkoster Ab', 58.9), ('Stugbyn Bysjön', 63.0), ('Överlöpe Husvagnstomter', 59.8), ('Lantliv Hjulsjö', 59.8),   # tents and cabins on two islands without cars, plots by the year, closed since 2026
    ('Naturbyn', 59.3), ('Parboäng Naturturism', 56.3), ('Grankullavik Fritidsby Öland', 57.3), ('Strandbacka', 57.5), ('Klarälvsbyn', 60.7), ('Mogrensvik  cabins in Sweden  Ferienhäuser im Schweden', 59.1), ('Vantalängan', 55.7),   # cabins only; two lean-tos on a walking trail
    ('Tyllsnäs Udde AB', 60.5), ('Solviken', 57.8), ('Arnemarksgården', 65.5), ('Lottagården, Revinge', 55.7),   # pitches for whole groups only, two church camps, a volunteer corps' own house
    ('Klacken Kopparberg AB', 59.9), ('Fenix Park', 56.0), ('Vivinova', 57.7), ('Smedsjön', 59.7), ('Natur Center', 59.8), ('Bredsandsterassen', 59.6),   # bankrupt since 2022, a riding centre, three whose address is dead and nobody lists, the terrace at Bredsand Camping
    ('KustCamp Ekön', 58.2), ('Pajala Camping', 67.2), ('Malexander Camping', 58.3),   # closed down, not opening this season, and the campsite in Malexander shown 30 km away in Mjölby
    # Norway, read by hand on 26 December 2026: a hotel of glass cabins since the campsite's own address leads there, a caravan dealer pinned twice, pitches by the
    # year with a waiting list (none for a night), and Tuddal Camping pinned a second time up the mountain.
    ('Æra', 69.8), ('Kongsberg Caravan', 59.6), ('Kongsberg Caravan', 59.7), ('Kvernavollen Camping - Kvamskogen', 60.4), ('Tuddal', 59.8),
    ('CPH Autocamp', 55.6), ('GlampCamp.dk', 55.7),   # Denmark, 27 December 2026: Copenhagen's says "LUKKET" on its own page; the other lets only its own tents and lean-tos
    # Finland, 27 December 2026: pitches by the year only ("vuokraa vaunupaikkoja vuodeksi kerrallaan"), a yard where a caravan club stores caravans, tents hung in trees, a tent in a garden, a firm that lets tents, a campfire place
    ('Sondby Caravan', 60.3), ('SF-C Espoo matkailuajoneuvojen säilytysalue', 60.2), ('Tentsile Experience - Eco Camping', 60.3), ('Ihana Teltta Mökin Pihalla ⛺️😌', 60.4), ('Dwt-teltat', 60.3), ('Pappilanniemi Campfire Site', 61.1),
    # Closed: "Leirintäpalvelut suljettu toistaiseksi" (saarituvat.fi), no campsite since 2019 (caravan-lehti.fi; espoo.fi calls it the former one in 2026), the buildings out of use
    # since 2021 (itavayla.fi); and one whose shortest stay is a week (tvarminne-caravan.fi).
    ('Napapiirin Saarituvat', 66.5), ('Espoo Camping Oittaa', 60.2), ('Porvoo Camping Kokonniemi', 60.4), ('Tvärminne-Caravan', 59.8),
    ('BestPark Kontiomäki', 64.3),   # the chain went bankrupt in June 2026 (akaanseutu.fi) and nobody is known to have taken this park over
    ('First Camp Löttorp - Öland', 57.2),   # "driver vi inte längre", says First Camp (December 2026), and nobody else is known to
    # Sweden, read on 28 December 2026 because their own website is dead: pulled down (nt.se, December 2025), emptied by 30 November 2026 for rebuilding, bankrupt in June
    # 2026 and shut to passing guests, in liquidation since August 2026, ended by the municipality ("Campa inte på badplatsen"), cabins on Airbnb now, a lodge with rooms
    # now, a naturist island that takes no vans, glamping tents, a swimming camp, and a sports ground whose pitches are Ställplats Bergviksparken, 400 m away.
    ('Himmelstalunds Camping', 58.6), ('Björnö Camping', 59.6), ('Eriksöre Camping', 56.6), ('Tängerdalens Camping & Café', 60.9), ('Eklundnäs Camping', 59.2), ('Humletorp Stugby & Camping', 59.7),
    ('Krokströmmens Vildmarks Camp', 62.0), ('Stora Ekenäset Västergötalands Naturistförening', 57.7), ('Vadstena Glamping', 58.5), ('Spillan Swim Camp', 59.8), ('Idrottsplatsen i Bergvik', 61.3),
    ('Målsånna Gård', 57.8), ('Malsanna Turism', 57.8), ('Björkhaga By', 57.4)}   # twins of the campsite next door
# Swedish campsites on the map whose name does not say camping, looked up by hand on 25 December 2026: no page says a van may stay.
UNSURE = {('Raggarkullen', 56.3), ('Oshult', 56.7), ('Norje Havskrog - stugor', 56.1), ('Börjessongården stugby', 56.2), ('Snärjeskogen', 56.2), ('Ant City', 57.0),
    ('Bankeryd', 57.9), ('Norstugan', 59.7), ('Outpost North', 59.1), ('Mangwoodin', 59.7), ('Mogrevsände', 60.0), ('Avlägget', 59.8), ('Suttarboda', 59.3), ('Pliggebo', 59.4),
    ('Tjärudden', 60.1), ('Gåvunda / Siknäs', 60.8), ('Kärringsfors', 60.5), ('Rucksack Stugor', 61.9), ('Hedarfjorden S', 61.8), ('Lägerplats M', 61.3),
    ('Hälsingland (hermosas playas y bosques)', 61.7), ('Omneberget', 63.0), ('Karitjärn', 65.0), ('Trollforsen södra', 66.0), ('Sörbyns Turism', 66.1), ('Tolpinranta', 66.6)}
# Websites that are not one place's own: associations, guides, booking and social sites.
GUIDES = re.compile(r"(^|\.)(camping\.se|husvagnochcamping\.se|husbil\.se|campingfrance\.com|coolcamping\.(com|co\.uk)|ukparks\.com|camping\.info|camping-ireland\.ie|bienvenue-a-la-ferme\.com|nationaltrust\.org\.uk|pitchup\.com|campercontact\.com|campcation\.com|campio\.no|park4night\.com|nomady\.camp|booking\.com|airbnb\.\w+|facebook\.com|instagram\.com|google\.com|bit\.ly)$")
YES = {'yes', 'designated', 'customers', 'public'}
def quality(n, g):
    """Same signals as build_data.score minus scenery, scaled to its percentile range (p50 about 50)."""
    s = 8 * bool(n) + 6 * bool(g.get('website')) + 3 * bool(g.get('phone')) + 3 * bool(g.get('opening_hours')) + 4 * bool(g.get('fee') or g.get('charge')) + 4
    for k, w in (('toilets', 7), ('shower', 7), ('drinking_water', 7), ('water_point', 7), ('power_supply', 5), ('sanitary_dump_station', 7), ('internet_access', 3)):
        v = g.get(k, '')
        if v in YES or v[:1].isdigit(): s += w
    if (g.get('check_date') or g.get('survey:date') or '')[:4] >= '2024': s += 5
    return max(1, min(90, round(s * 1.4)))
def grouponly(r, g):
    open_ = g.get('_reg') or g.get('motorhome') in YES or g.get('caravans') in YES or g.get('sanitary_dump_station') in YES or r[0] == 'mh' and _src(r) != 'ov'
    return not open_ and bool(GROUPS.search(' '.join((r[3] or '', g.get('operator') or '', host(g.get('website')).split('/')[0]))))
def host(web): return (web or '').lower().split('//')[-1].removeprefix('www.')
def verdict(r):
    """'closed', 'other' (not a place to stay), 'unconfirmed' (directory listing with nothing that says camping) or ''."""
    n, g = r[3] or '', r[4] if len(r) > 4 and isinstance(r[4], dict) else {}
    if CLOSED.search(n) or (n, round(r[2], 1)) in WRONG: return 'closed'
    if grouponly(r, g): return 'other'
    if (r[5] if len(r) > 5 else 'osm') != 'ov' or g.get('_reg') or g.get('_list') or (g.get('_web') or {}).get('pr'): return ''   # mapped by a person, on an official register or a tourist board's list, or its own website has a price for a van
    w = host(g.get('website')); camp = bool(CAMPW.search(n) or CAMPW.search(w.split('/')[0]))
    if OFFICE.search(n.strip()) or re.search(r"picnic|piknik", n + ' ' + w, re.I): return 'other'
    if not camp and (OTHER.search(n) or OTHER.search(w.split('/')[0])): return 'other'
    if camp and not (g.get('_gone') and not g.get('_ed')): return ''   # its website is dead and nobody has touched it on the map: nothing says it is still there
    return 'unconfirmed' if w else 'other'

def _n(s): return re.sub(r'\W', '', (s or '').lower())
def twins(rows):
    """Indexes of sleep records that are the same mapped place twice: OpenStreetMap often has a campsite as an area and as a
    point inside it. Same type, and within 25 m with a matching or missing name, or within 100 m with the same name."""
    cell = {}
    for i, r in enumerate(rows):
        if r[0] in ('camp', 'mh'): cell.setdefault((int(r[1] // .005), int(r[2] // .005)), []).append(i)
    drop = set()
    for i, r in enumerate(rows):
        if r[0] not in ('camp', 'mh') or i in drop: continue
        cx, cy = int(r[1] // .005), int(r[2] // .005)
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for j in cell.get((cx + dx, cy + dy), ()):
                    if j <= i or j in drop: continue
                    o = rows[j]
                    if o[0] != r[0]: continue
                    d = math.hypot((r[1] - o[1]) * 111e3 * math.cos(math.radians(r[2])), (r[2] - o[2]) * 111e3)
                    a, b = _n(r[3]), _n(o[3])
                    if d < 25 and (not a or not b or a in b or b in a) or d < 100 and a and a == b:
                        w = lambda x: (len(x[4]) if len(x) > 4 and isinstance(x[4], dict) else 0, bool(x[3]))
                        k, x = (i, j) if w(r) >= w(o) else (j, i)
                        drop.add(x); K, X = rows[k], rows[x]
                        if len(X) > 4 and isinstance(X[4], dict) and len(K) > 4 and isinstance(K[4], dict):
                            for t, v in X[4].items(): K[4].setdefault(t, v)
                        if not K[3] and X[3]: K[3] = X[3]
                        if x == i: break
                if i in drop: break
            if i in drop: break
    return drop

# Words that say what a place is, not which one it is: 'Camping Municipal' 2 km from another is another place.
GENERIC = set('camping campsite camp site sites aire aires area areas de del la le les el los das der di du des the and och og i '
              'parking parkplatz parkering camper campers autocaravanas autocaravana camping-car campingcar campingplatz campeggio '
              'area sosta stellplatz wohnmobilstellplatz wohnmobil municipal ställplats husbil bobil caravan park parque campismo '
              'motorhome motorhomes car stop service aree für for plaza places place'.split())
def _web(r):
    w = (r[4].get('website') or '') if len(r) > 4 and isinstance(r[4], dict) else ''
    return w.lower().split('//')[-1].removeprefix('www.').rstrip('/')   # path kept: a club's sites share one host
def _src(r): return r[5] if len(r) > 5 else 'osm'
def repeats(rows):
    """Indexes of sleep spots that repeat another one: the same distinctive name and the same website within 10 km, or the
    same distinctive name within 3 km when one of the two is an Overture listing. The kept record is the OSM one, else the
    higher score, and it takes over tags it lacks (an official register match, a dog rule) except terrain-derived ones."""
    groups = {}
    for i, r in enumerate(rows):
        if r[0] in ('camp', 'mh') and r[3]: groups.setdefault(r[3].strip().lower(), []).append(i)
    drop = set()
    for name, ix in groups.items():
        if len(ix) < 2: continue   # a chain ('Camping-Car Park', 'Camping Municipal') is many places, so the name must be distinctive
        distinct = any(len(w) > 2 and w not in GENERIC for w in re.split(r"[\s\-'’,.()/]+", name))
        ix.sort(key=lambda i: (_src(rows[i]) == 'ov', -(rows[i][6] if len(rows[i]) > 6 else 0), -len(rows[i][4] if len(rows[i]) > 4 and isinstance(rows[i][4], dict) else ())))
        kept = []
        for i in ix:
            r = rows[i]
            for k in kept:
                o = rows[k]; km = math.hypot((r[1] - o[1]) * 111 * math.cos(math.radians(r[2])), (r[2] - o[2]) * 111)
                if distinct and (_web(r) and _web(r) == _web(o) and km < 10 or 'ov' in (_src(r), _src(o)) and km < 3):
                    drop.add(i)
                    if len(r) > 4 and isinstance(r[4], dict) and r[4]:
                        while len(o) < 5: o.append({} if len(o) == 4 else '')
                        if isinstance(o[4], dict):
                            for t, v in r[4].items():
                                if t not in o[4] and t not in ('_view', '_scenic', '_kid', '_n'): o[4][t] = v
                    break
            else: kept.append(i)
    # An Overture copy at the wrong address: same website host as another listing whose name holds all its distinctive
    # words ('Sandnesodden Camping' 35 km from the mapped one, 'Gekås Camping' by 'Gekås Ullared Stugby & Camping', or
    # 'The Caravan Club' by a club site). Only when the other one's position can be trusted: mapped by a person, on an
    # official register, or under 3 km away. Two Overture listings far apart stay until something says which one is real
    # (the longer name was right for Caballo De Mar and wrong for Tiliguerta). A numbered name ('Floreal 2', 'Paisaxe 2')
    # can be a chain's sister site, and a namesake that isn't a campsite ('Restaurant Le Damier', 'Domaine du Bocq') is no proof.
    hosts = {}
    for i, r in enumerate(rows):
        h = _web(r).split('/')[0]
        if r[0] in ('camp', 'mh') and h and i not in drop: hosts.setdefault(h, []).append(i)
    for h, ix in hosts.items():
        for i in ix:
            r = rows[i]; a = _words(r[3])
            if _src(r) != 'ov' or r[4].get('_reg') or not a or re.search(r'\d', r[3]): continue
            for j in ix:
                o = rows[j]; b = _words(o[3]); sure = _src(o) != 'ov' or o[4].get('_reg')
                km = math.hypot((r[1] - o[1]) * 111 * math.cos(math.radians(r[2])), (r[2] - o[2]) * 111)
                if j != i and (_web(r) == _web(o) or not GUIDES.search(h)) and j not in drop and a <= b and (a < b or sure) and (sure or km < 3) and not re.search(r'\d', o[3]) \
                        and verdict(o) in ('', 'unconfirmed') and not OTHER.search(o[3]) and (CAMPW.search(o[3]) or not CAMPW.search(r[3])):
                    drop.add(i); break
    # A directory listing whose own page only one other place gives, a mapped one of the same type under 5 km away: the same campsite
    # at a rough address ('Vita Sandars Camping' and 'Mellerud SweCamp Vita Sandar'). The mapped one takes over what it lacked.
    page = {}
    for i, r in enumerate(rows):
        if r[0] in ('camp', 'mh') and i not in drop and _web(r) and not GUIDES.search(_web(r).split('/')[0]): page.setdefault(_web(r), []).append(i)
    for ix in page.values():
        if len(ix) != 2: continue
        i, j = sorted(ix, key=lambda i: _src(rows[i]) != 'ov'); r, o = rows[i], rows[j]
        if _src(r) == 'ov' and _src(o) == 'osm' and r[0] == o[0] and '_reg' not in r[4] and math.hypot((r[1] - o[1]) * 111 * math.cos(math.radians(r[2])), (r[2] - o[2]) * 111) < 5:
            drop.add(i); take(o, r)
    # An Overture listing without a website, named by a long word that only one other place has ('Bergeforsparken Stugby och
    # Camping,' in Göteborg, 600 km from Bergeforsparkens Camping): the other one, mapped or with a website, is the real one.
    # Short or well-used words prove nothing far away: there is more than one Westerhoeve.
    who = {}
    for i, r in enumerate(rows):
        if r[0] in ('camp', 'mh') and i not in drop:
            for w in {w.rstrip('s') for w in _words(r[3])}: who.setdefault(w, []).append(i)
    for w, ix in who.items():
        if len(w) < 11 or len(ix) != 2: continue
        for i, j in (ix, ix[::-1]):
            r, o = rows[i], rows[j]
            km = math.hypot((r[1] - o[1]) * 111 * math.cos(math.radians(r[2])), (r[2] - o[2]) * 111)
            if _src(r) == 'ov' and not _web(r) and not r[4].get('_reg') and (_src(o) != 'ov' or _web(o)) and _id(r[3]) == _id(o[3]) == {w} and (km < 60 or len(w) > 12):
                drop.add(i); break
    return drop
KIND = set('camping campingplatz stugby minicamping vildmarkscamp stellplatz wohnmobilstellplatz ställplats husbilsparkering limited gmbh und och'.split())
def _id(n): return {w.rstrip('s') for w in _words(n) - KIND}
def _words(n): return {w for w in re.split(r"[\s\-'’,.()/]+", (n or '').lower()) if len(w) > 2 and w not in GENERIC}

# One campsite the rule in onesite() can't see, read by hand on 25 December 2026: the place kept, then the other entry (latitude, longitude).
SAME = [(56.1822, 12.5582, 56.1746, 12.5605),   # Lerbergets Camping, and as the First Camp it no longer is
    (58.5656, 14.4928, 58.6356, 14.4865),   # Sörgården, 3 km north of Karlsborg by its own address, not 10
    (62.5268, 7.7076, 62.5182, 7.6912),   # Trollstigen Resort, at its address and in the forest above
    (65.0218, 20.1471, 65.0213, 20.1463),   # Österjörn
    (57.2384, 17.0694, 57.2369, 17.0574),   # Böda Hamns Camping
    (66.4831, 16.7789, 66.4848, 16.7643),   # Tjärnberg Stugby & Värdshus
    (61.1717, 15.1673, 61.1726, 15.1875),   # Furudals Fritidsby & Camping
    (59.9307, 12.6548, 59.9376, 12.6637),   # Treens Camping
    (64.7614, 20.9753, 64.7613, 20.9804),   # Vidden, a part of Skellefteå Camping
    (64.0019, 20.8960, 64.0024, 20.8922),   # Storsand, Ratan
    (62.9157, 15.1911, 62.9144, 15.1880),   # Mid Sweden 365
    (67.2946, 14.4073, 67.2930, 14.4010),   # Bodø's motorhome pitches, at Rønvik harbour's car park
    # Denmark, each also pinned 1 to 36 km off; the right point by the campsite's own address, the tourist board or the mappers
    (55.2075, 14.9770, 55.2637, 14.8117), (55.2555, 14.7623, 55.2644, 14.7718),   # Gudhjem and Lyngholt, Bornholm
    (54.8715, 10.0144, 54.8749, 9.4560), (55.3571, 9.6170, 55.2322, 9.7010), (56.4502, 9.9519, 56.4800, 10.0238),   # Skovmose, Anslet Strand, Randers City Camp
    (55.4720, 12.1952, 55.4703, 12.1965),   # Køge Marina's motorhome pitches
    (64.6333, 16.3791, 64.6240, 16.6619), (58.8961, 13.2330, 59.3313, 12.7694),   # Malgovik and Ekenäs, each also pinned in the wrong place
    (63.1632, 14.6446, 63.1743, 14.6306),   # Storsjöstrand, Östersund's one motorhome place since 2024; the other was a car park of 2014
    (56.1102, 13.9126, 56.1041, 13.9167),   # Vinslövs Camping and the café in town that checks its guests in
    (58.4014, 15.5860, 58.4014, 15.5850),   # Valla gård, Linköping, one motorhome place on two sides of the lane
    (62.3900, 21.2318, 62.3939, 21.2342),   # Mariestrand, Kaskinen
    (61.4723, 23.7345, 61.4720, 23.7388),   # Härmälä, Tampere
    (60.8961, 22.3459, 60.8958, 22.3535),   # Valasranta
    (60.7662, 15.4633, 60.7698, 15.4603),   # Bjursås, its upper field
    (59.3611, 12.2778, 59.3587, 12.2817),   # Sandaholm
    (59.5109, 12.3670, 59.5170, 12.3629),   # Lenungshammar, the one campsite in Glaskogen
    (59.2293, 17.8861, 59.2308, 17.8845),   # Flottsbro
    (58.7165, 13.8201, 58.7188, 13.8198),   # Yttre hamnen, Mariestad
    (58.0258, 14.4574, 58.0273, 14.4607),   # Gränna Camping
    (57.9977, 16.7061, 57.9999, 16.7122),   # Lilla Kalvö
    (57.9530, 19.2436, 57.9527, 19.2466),   # Sudersand's caravan field
    (57.4041, 18.1713, 57.4042, 18.1709),   # Björkhaga
    (57.2523, 16.4846, 57.2517, 16.4921),   # Gunnarsö
    (57.0858, 14.8109, 57.0898, 14.8156),   # Tolg
    (56.9949, 14.8211, 56.9944, 14.8182),   # Ekna
    (56.7935, 16.5660, 56.7915, 16.5663), (56.7935, 16.5660, 56.7916, 16.5609), (56.7935, 16.5660, 56.7902, 16.5604),   # Ekerum, its fields
    (56.6542, 9.9754, 56.6539, 9.9846),   # Mariager's harbour
    (56.2688, 16.3966, 56.2667, 16.3968),   # Grönhögen's harbour: Öland's tourist board lists one
    (58.4049, 13.5524, 58.4113, 13.5546),   # Skara Sommarland
    (57.2941, 13.8621, 57.3169, 13.8817),   # Ågård, Hillerstorp
    (56.6874, 16.4807, 56.7318, 16.5218),   # Krono Camping Saxnäs
    (56.0034, 13.8907, 56.0059, 13.8966),   # Naturglamping
    (56.0032, 14.7368, 56.0051, 14.7391),   # Nogersund's harbour
    (56.0032, 12.7298, 56.0003, 12.7349),   # Råå Vallar
    (55.8437, 9.4972, 55.8425, 9.5019),   # Blåbærgården
    (55.5937, 12.9320, 55.5960, 12.9327),   # Lagunen, Malmö
    (59.4381, 17.9918, 59.4366, 17.9717),   # Rösjöbaden, Sollentuna
    (61.2483, 17.1959, 61.2573, 17.1640),   # Stenö, Söderhamn
    (69.6483, 19.0165, 69.6479, 19.0107), (58.5317, 5.7729, 58.5301, 5.7752),   # Tromsø Lodge & Camping; Ogna Camping
    # A directory's copy 1 to 140 km from the campsite, which a mapper put in its place or whose own page names it (27 December 2026)
    (57.4862, 18.1317, 57.4966, 18.1494), (57.4862, 18.1317, 57.6185, 18.2706),   # Tofta, Gotland: Toftavägen 362, by the beach; one copy stood in Visby
    (58.9481, 16.0291, 58.9764, 16.2172),   # Beckershof, by the lake Tisnaren
    (57.7071, 12.4627, 57.6538, 12.4951), (59.1857, 15.8942, 59.1368, 15.8095), (57.3956, 15.1686, 57.4055, 15.1807),   # Hindås, Fiskeboda, Kettilsås
    (59.4946, 5.9002, 59.4967, 5.9872), (66.9869, 14.0426, 67.0349, 14.0272), (62.5333, 9.6265, 62.5922, 9.6849), (61.4921, 6.1219, 61.4293, 5.9457),   # Vikedal, Skaugvoll, Smegarden, Solrenning
    (54.3878, 10.4207, 54.3460, 10.4565), (57.5971, 21.9654, 56.9594, 24.0039),   # Stokendörp; Miķeļbāka, whose copy stood by Riga
    (59.6609, 15.1958, 59.5920, 15.2304), (59.0033, 15.1779, 59.0112, 15.1650), (58.9288, 14.3356, 58.8814, 14.4645), (60.2485, 12.8381, 60.2529, 12.8379), (56.2507, 13.3758, 56.2538, 13.3943),   # Gusselby, Tisarstrand, Skagern, Sörmark, Bälingebadet: the other pin gives a dead website or a street in town
    (65.4687, 29.5221, 65.4677, 29.5185), (65.5853, 28.9060, 65.5828, 28.9001), (66.2722, 29.3794, 66.3042, 29.2370)]   # Karhunkainalo, Kylmäluoma, Juuma
# And those tools/copies.py settles by the campsite drawn in OpenStreetMap or the postcode of its address, all over Europe.
SAME += [tuple(p[1:5]) for p in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'copies.json')))]
# Words for a motorhome place: one beside a campsite of the same name is often a cheaper place of its own ('Aire de camping-car de Bonneval').
PITCH = re.compile(r"st[äe]ll?pl|mobil|womo|husbil|motorhome(?! club)|camper|camping-?cars?\b|autocar|\baires?\b|[áa]rea|sosta|quick|park(ing|pl|ering|stop)|parcheggio|matkailua|service|stop\b|overnight", re.I)
CLUBS = {'and', 'club', 'holiday', 'holidays', 'leisure', 'static', 'touring', 'campground', 'camp', 'campeggio', 'kemping', 'kemp', 'the', 'ltd', 'swecamp'}
def telling(n): return {w.rstrip('s') for w in re.split(r"[\W_]+", re.sub(r"['’`´]", '', (n or '').lower())) if (len(w) > 2 or w.isdigit()) and not PITCH.search(w)} - GENERIC - KIND - CLUBS
def closed_to_vans(r):
    g = r[4]
    return g.get('tents') == 'only' or g.get('backcountry') == 'yes' or g.get('caravans') == 'no' or '_foot' in g or g.get('access') in ('private', 'no', 'members')
def metres(r, o): return math.hypot((r[1] - o[1]) * 111320 * math.cos(math.radians(r[2])), (r[2] - o[2]) * 111320)
def take(o, r):
    """The kept place o takes over what it lacked from r, but never a restriction or a "no" that may be about one part only."""
    g, x = o[4], r[4]
    if r[3] and not o[3]:
        o[3] = r[3]
        for t in ('_near', '_at', '_way'): g.pop(t, None)   # words that told unnamed places apart
    web = x.get('_web') or {}; adopt = web and '_web' not in g; has = web.get('has', {})
    if adopt: g['_web'] = {**web, **({'has': {t: q for t, q in has.items() if t not in g}} if has else {})}   # the map's own word stays
    for t, v in x.items():
        if t in g or t == 'website' and '_gone' in x or t in ('_gone', '_view', '_scenic', '_kid', '_n', '_wc', '_near', '_at', '_way', '_dir', '_list', '_ask', '_book', '_foot', '_cut', '_web', 'tents', 'backcountry', 'access', 'overnight', 'description', 'capacity') or v == 'no': continue
        if t in has and not adopt or t == 'charge' and g.get('fee') == 'no': continue
        g[t] = v
    if x.get('_ed', '') > g.get('_ed', ''): g['_ed'] = x['_ed']
def onesite(rows, drop):
    """Drops one campsite's second entry within 600 m: the same telling words in both names, or the same own page and a telling word
    in common. Two places drawn by mappers as the same type stay (wild clearings share names), and so do a motorhome place beside a
    campsite, numbered sisters, places with different websites, and a place for vans beside one that is not."""
    cell, pairs = {}, []; at = lambda x, y: (math.floor(x * 50), math.floor(y * 100))
    for i, r in enumerate(rows):
        if r[0] in ('camp', 'mh') and i not in drop and len(r) > 5 and isinstance(r[4], dict) and verdict(r) not in ('other', 'closed') and not (_src(r) == 'ov' and junk(r[3])): cell.setdefault(at(r[1], r[2]), []).append(i)
    near = lambda x, y: (j for a in (-1, 0, 1) for b in (-1, 0, 1) for j in cell.get((at(x, y)[0] + a, at(x, y)[1] + b), ()))
    for c, ix in cell.items():
        for i in ix:
            r = rows[i]; a = telling(r[3])
            if not a: continue
            for j in near(r[1], r[2]):
                o = rows[j]
                if j <= i or not (b := telling(o[3])) & a or metres(r, o) > 600: continue
                h, k = _web(r).split('/')[0], _web(o).split('/')[0]; page = _web(r) and _web(r) == _web(o) and not GUIDES.search(h)
                if not (page or a == b and not (h and k and h != k)) or r[0] == o[0] and 'ov' not in (_src(r), _src(o)): continue
                van = [bool(PITCH.search(x[3])) for x in (r, o)]; own = [bool(PITCH.search(x[3] + ' ' + _web(x))) for x in (r, o)]
                if van[0] != van[1] or not page and (van[0] or own[0] != own[1]): continue   # a town can have two motorhome places, both named after it
                if {w for w in a ^ b if re.fullmatch(r'\d+|i+|iv|vi*', w)} or closed_to_vans(r) != closed_to_vans(o): continue
                pairs.append((metres(r, o), i, j))
    order = lambda i: ('_list' not in rows[i][4], ('osm', 'reg', 'ov', 'list', 'osmx').index(_src(rows[i])), rows[i][0] != 'camp', -len(rows[i][4]), i)
    todo = [sorted(p[1:], key=order) for p in sorted(pairs)]
    for y, x, v, u in SAME:
        k, d = (min((j for j in near(b, a) if metres(rows[j], (0, b, a)) < 60), key=lambda j: metres(rows[j], (0, b, a)), default=None) for a, b in ((y, x), (v, u)))
        if k is not None and d is not None and k != d: todo.append([k, d])
    for i, j in todo:
        o, r = rows[i], rows[j]
        if i in drop or j in drop or '_list' in r[4]: continue
        drop.add(j); a, b = telling(o[3]), telling(r[3])
        o[0] = 'mh' if o[0] == r[0] == 'mh' or 'mh' in (o[0], r[0]) and PITCH.search(o[3]) and PITCH.search(r[3]) else 'camp'
        if len(o) > 6 and len(r) > 6: o[6] = max(o[6], r[6])
        if _src(o) == 'ov' and _src(r) in ('osm', 'osmx') and a and b and (a <= b or b <= a) and metres(o, r) <= 600 and [math.floor(v) for v in o[1:3]] == [math.floor(v) for v in r[1:3]]:
            o[1:3] = r[1:3]; o[5] = 'osm'   # a directory's address is rough: the mapped position, and what was worked out for it, count
            for t in ('_view', '_n', '_wc'):
                o[4].pop(t, None)
                if t in r[4]: o[4][t] = r[4][t]
        take(o, r)

TODAY = __import__('datetime').date.today().isoformat()
def iso(v):
    """A mapper's check date as YYYY-MM(-DD), or None when it can't be read for sure. Apps parse '28/12/2024' as nothing
    and '2025/12/18' or '23-10-06' as whatever they guess, so a wrong date could make a spot look verified."""
    v = v.strip(); m = re.fullmatch(r'(\d{4})(?:[-/.](\d\d?)(?:[-/.](\d\d?))?)?', v) or re.fullmatch(r'(\d{4})(\d\d)(\d\d)', v)
    if m: y, mo, d = m.group(1), m.group(2) or '01', m.group(3)
    else:
        m = re.fullmatch(r'(\d\d?)[./-](\d\d?)[./-](\d{4})', v)   # day first, as everywhere in Europe
        if not m: return None
        d, mo, y = m.groups()
    if not (1 <= int(mo) <= 12 and (d is None or 1 <= int(d) <= 31) and '1990' <= y): return None
    return f'{y}-{int(mo):02d}' + (f'-{int(d):02d}' if d else '')

# A name that says tents only, and hours that shut a car park at night: "06:00-22:00", not a reception's hours (those places have a name, a website, or a fee and no sign for motorhomes).
TENTS = re.compile(r'telt(plads|plass|lägret)|tältplats|teltta-?(ilu)?(alue|paikka)|zeltmöglichkeit', re.I)
# Lean-tos and the simple camps beside them. Denmark's planning guidance (VEJ 9426 of 2 July 2020) says who a primitive overnight site is for: those on foot,
# bicycle, horse or by boat, and no caravans; these websites book and list only such sites. Their own tag for vans or caravans wins (a harbour with both).
PRIMITIVE = re.compile(r'shelter|vindskydd|gapahuk|laavu\b|lejrplads|primitiv\w* (overnat|telt)|(trekking|biwak)(platz|camp)|bivakzone', re.I)
PRIMWEB = re.compile(r'udinaturen\.dk|pladsinaturen\.dk|bookenshelter\.dk|book\.naturstyrelsen\.dk|\.dk/.*shelter', re.I)
BOTH = re.compile(r'c[aá]mping|campsite|camper|ställpl|stellpl|leirintä|parkering', re.I)
def primitive(r):
    g = r[4]; n = r[3] or ''
    return r[2] > 50 and not BOTH.search(n) and 'yes' not in (g.get('motorhome'), g.get('caravans')) and bool(PRIMITIVE.search(n) or PRIMWEB.search(g.get('website', '')))
SHUT = re.compile(r'(?:Mo-Su )?(0[5-9]):\d\d-(1[6-9]|2[0-3]):\d\d')

# An unnamed campsite on the map is mostly a clearing by a trail or a lake. These words in its description say who it is for.
FORVAN = re.compile(r"(?<!de )\bcamph?ers?\b|campervan|motor ?home|caravan|wohnmobil|wohnwagen|stellplatz|husbil|husvagn|bobil|matkailuau|camping-?car|fourgon|\brv\b|\bvans?\b|кемпер|автодом|караван", re.I)
FORTENT = re.compile(r"\btents?\b|палат|намет|çadır|zelte?\b|namiot|\btält|\btelt|teltta|\btenda|\btienda|bivak|bivouac", re.I)
BYCAR = re.compile(r"\bcars?\b|\bauto|авто|машин|araba|vehicle|parking|voiture", re.I)
# Names that are no sign of a campsite: lean-tos and bivouacs, and names in Cyrillic or Arabic without a word for camping (river banks, holiday
# bases and, in Syria and Iraq, refugee camps). Elsewhere most names without that word are real campsites ('Château Le Verdoyer').
LEANTO = re.compile(r"shelter|bivou?ac|biwak|bivacc", re.I)
VANSITE = re.compile(r"c[aá]mping|campsite|ställpl|stellpl|leirintä", re.I)
FOREIGN = re.compile(r"[\u0400-\u04ff\u0600-\u06ff]")
def says(n, lat):
    """Whether a campsite's name is a sign that it is a campsite."""
    if (n, round(lat, 1)) in UNSURE or LEANTO.search(n) and not VANSITE.search(n): return False
    return bool(n) and not (FOREIGN.search(n) and not CAMPW.search(n))
def bare(r):
    """A campsite with nothing that says a van may stay, or that anybody runs it: 1 in 5 'campsites' (December 2026)."""
    g = r[4]; has = lambda *ks: any(g.get(k) not in (None, 'no', 'unknown') for k in ks)
    return r[0] == 'camp' and not says(r[3] or '', r[2]) and g.get('tents') != 'no' and g.get('camp_site') not in ('standard', 'serviced', 'deluxe') and not FORVAN.search(g.get('description', '')) \
        and not has('website', 'phone', '_reg', '_list', '_web', 'fee', 'charge', 'caravans', 'motorhome', 'capacity:caravans', 'power_supply', 'shower', 'sanitary_dump_station', 'internet_access')

CURS = {'€': 'EUR', 'euro': 'EUR', 'euros': 'EUR', '£': 'GBP', 'skr': 'SEK', 'isk': 'ISK', 'tl': 'TRY', 'zł': 'PLN', 'грн': 'UAH', 'грн.': 'UAH', 'руб': 'RUB', 'руб.': 'RUB', 'рублей': 'RUB'}
CUR = r'€|£|euros?|skr|isk|tl|zł|грн\.?|рублей|руб\.?|eur|gbp|sek|nok|dkk|chf|czk|pln|huf|ron|bgn|try|uah|byn|rub|gel|bam|rsd|mkd|all|mdl'
NUM = r'(\d+(?:[.,]\d{1,2})?)(?:\s*(?:-|–)\s*(\d+(?:[.,]\d{1,2})?))?'
PRICE = re.compile(rf'(?P<up>ab|from|fra|fr\.|starts from)?\s*(?:(?P<c1>{CUR})\s*)?{NUM}(?:,-)?(?P<plus>\+)?\s*(?P<c2>{CUR})?(?![a-zа-я])\s*(?P<rest>.*)', re.I)
NIGHT = re.compile(r'(?:/|per|pro|pr\.?)?\s*(?:(?:1|one)?\s*(?:day|days|night|nights|nacht|tag|d|vrk|calendar_day)|24\s*(?:h|hr|hours?|huors|std\.?)|(?:pitch|motorhome|camper|caravan|caravans|wohnmobil|xl|xxl)(?:\s*/\s*(?:day|night))?)?', re.I)
MORE = re.compile(r'\s*\+\s*(?:(?:\d+(?:[.,]\d+)?\s*(?:€|EUR|DKK|SEK|NOK|GBP|CHF)\s*/\s*(?:pax|person|adult|erwachsener))|(?:tourist[_ ])?tax|taxe|kurtaxe|kurabgabe)(?:\s*/\s*(?:day|night|24\s*hours?))?', re.I)
NOTE = re.compile(r'\s*(?:\(?\s*(?:incl\.?|including|inkl\.?)\s[^;]*|\(night parking\))', re.I)
def price(text):
    """A price written on the map in one of its hundred ways ("DKK 190", "15€/24h", "ab 12 EUR + Kurtaxe") as the app writes every
    price: "190 DKK", "15 EUR", "12+ EUR" for the least it costs, "200–230 DKK" for sizes of van. Left as it is when it may not be a
    van's night: an hour, 12 hours, a tent, a person, no currency, or words we do not know."""
    seen = []
    for part in re.split(r'\s*;\s*', text.strip()):
        m = PRICE.fullmatch(part); cu = m and (m['c1'] or m['c2'])
        if not cu or m['c1'] and m['c2']: return text
        rest = NOTE.sub('', m['rest']).strip(); more = MORE.search(rest); rest = MORE.sub('', rest).strip()
        if not NIGHT.fullmatch(rest): return text
        lo, hi = (float(x.replace(',', '.')) if x else None for x in m.groups()[2:4])
        seen.append((lo, hi or lo, CURS.get(cu.lower(), cu.upper()), bool(m['up'] or m['plus'] or more)))
    seen = [x for x in seen if x[2] == seen[0][2]]; lo, hi = min(x[0] for x in seen), max(x[1] for x in seen)
    if not lo: return text
    say = lambda x: f'{x:.0f}' if x == int(x) else f'{x:.2f}'
    return f"{say(lo)}{'+' if any(x[3] for x in seen) else f'–{say(hi)}' if hi > lo else ''} {seen[0][2]}"

def tidy(r):
    """Fix fields any record can carry: unreadable check dates go, a web address used as the name moves to website, and a
    tent pitch or a car park closed at night never looks like a night for a van."""
    g = r[4] if len(r) > 4 and isinstance(r[4], dict) else None
    if g is not None:
        for k in ('check_date', 'survey:date'):
            if k in g:
                v = iso(g[k])
                if v and v <= TODAY: g[k] = v
                else: del g[k]
        if g.get('charge') and 'charge' not in (g.get('_list') or {}).get('has', ()): g['charge'] = price(g['charge'])
        if r[0] == 'camp' and TENTS.search(r[3] or g.get('_at') or ''): g['tents'] = 'only'
        if r[0] in ('camp', 'mh') and primitive(r): r[0] = 'camp'; g['tents'] = 'only'
        if bare(r) and FORTENT.search(g.get('description', '')) and not BYCAR.search(g['description']): g['tents'] = 'only'
        if r[0] == 'mh' and not r[3] and not g.get('website') and (g.get('fee') != 'yes' or g.get('motorhome') == 'designated') and SHUT.fullmatch(g.get('opening_hours', '')): g['overnight'] = 'no'
    if re.match(r'https?://', r[3] or ''):
        if g is not None and not g.get('website'): g['website'] = r[3]
        r[3] = ''

# Mountain roads shut by a barrier all winter: [first day, last day] as month * 100 + day, the widest dates on the road authority's own page (for
# Lysevegen, Peer Gynt-vegen and most roads of the Alps the tourist board or operator; Grimsel and Oberalp the middle of the last ten years on
# alpen-paesse.ch; where the authority prints none, its usual dates as shown on erstengt.no or, in the Alps, the months in OpenStreetMap), and the
# road's line between the barriers (Overture Maps, ODbL), so a place in the valley below stays open.
WINTER = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'winter.json')))
def shutroad(x, y):
    """The closed road a place lies on, within 300 m of its line and not past a barrier: [first day, last day, source] or None."""
    k = math.cos(math.radians(y))
    for w in WINTER.values():
        if not (min(a for a, _ in w['line']) - .01 < x < max(a for a, _ in w['line']) + .01 and min(b for _, b in w['line']) - .003 < y < max(b for _, b in w['line']) + .003): continue
        line = [((a - x) * 111320 * k, (b - y) * 111320) for a, b in w['line']]; best = (1e9, 0, 0)
        for i, ((ax, ay), (bx, by)) in enumerate(zip(line, line[1:])):
            t = min(1, max(0, -(ax * (bx - ax) + ay * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)))
            best = min(best, (math.hypot(ax + t * (bx - ax), ay + t * (by - ay)), i + t))
        if best[0] <= 300 and 0 < best[1] < len(line) - 1: return [*w['shut'], w['src']]

def forget(g):
    """Take back what a place's own website said (_web), with the facilities only it told us about, and its number."""
    g.pop('_tel', None)
    for k in (g.pop('_web', None) or {}).get('has', {}): g.pop(k, None)

def byhand(g):
    """A place's own page read by hand (own: 1 in tools/listed.json) goes before the website reader's price and season where
    the two differ: the reader took a chain's price range, a fee before the extra per person, or the weeks with staff. So does a
    listed price for two adults (two: 1)."""
    l, w = g.get('_list') or {}, g.get('_web')
    if not w or not (l.get('own') or l.get('two')) or len(w) == 1: return
    m = 'charge' in l['has'] and 'pr' in w and re.match(r'(\d+)(?:–(\d+)|(\+))?', g['charge'])
    if m and w['pr'][:2] != [int(m[1]), 0 if m[3] else int(m[2] or m[1])]:
        for k in ('pr', 'pq', 'cu', 'two', 'full'): w.pop(k, None)
    if l.get('own') and any(k in l and l[k] != w.get(k) for k in ('all', 'open', 'shut')):
        for k in ('all', 'open', 'shut', 'oq'): w.pop(k, None)
    if len(w) == 1: del g['_web']   # nothing but its date left

def notown(rows):
    """Take back website checks (_web) read from a page that is not the place's own: an association's or guide's site, or one
    page that three or more differently named places more than 3 km apart give as theirs (a chain's front page)."""
    page = {}
    for r in rows:
        if r[0] in ('camp', 'mh') and _web(r): page.setdefault(_web(r), []).append(r)
    for w, rs in page.items():
        wide = max(x[2] for x in rs) - min(x[2] for x in rs) > .03 or max(x[1] for x in rs) - min(x[1] for x in rs) > .06
        if GUIDES.search(w.split('/')[0]) or wide and len({frozenset(_words(x[3])) for x in rs}) > 2:
            for r in rs: forget(r[4])

def clean(rows):
    """Clean rows in place, one tile or all of them (a copy can sit in another tile): returns (kept rows, number dropped)."""
    for r in rows: tidy(r)
    drop = repeats(rows) | twins(rows); onesite(rows, drop); keep = []
    for i, r in enumerate(rows):
        if r[0] == 'rest' and HUT.search(f"{r[3]}|{r[4].get('operator', '') if len(r) > 4 else ''}"): drop.add(i)
        if r[0] in ('camp', 'mh') and i not in drop:
            v = 'other' if _src(r) == 'ov' and junk(r[3]) else verdict(r)
            if v in ('other', 'closed'): drop.add(i)
            elif v == 'unconfirmed': r[4]['_dir'] = 1
            elif isinstance(r[4] if len(r) > 4 else None, dict):
                g = r[4]; g.pop('_dir', None)
                if bare(r) and not g.get('_foot') and g.get('tents') != 'only' and g.get('caravans') != 'no' and g.get('backcountry') != 'yes': g['_dir'] = 2   # those are for tents already
        if i not in drop:
            keep.append(r); cut = r[0] in ('camp', 'mh', 'rest') and shutroad(r[1], r[2])
            if len(r) > 4 and isinstance(r[4], dict): r[4].pop('_cut', None); byhand(r[4])
            if cut: r[4]['_cut'] = cut; r[4].get('_nvdb', {}).pop('all', None)   # cleared all winter, on a road that is not
    notown(keep)
    if drop: keep, n = clean(keep); return keep, n + len(drop)   # with one copy gone, another can turn out to be a copy too
    return keep, 0

if __name__ == '__main__':
    import sys
    D = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data')
    check = '--check' in sys.argv   # CI: fail if the data still holds anything clean() would change
    idx = json.load(open(D + '/index.json')); sleep = []; bad = []
    pack = lambda rows: json.dumps(rows, ensure_ascii=False, separators=(',', ':'))
    tiles = {f: json.load(open(f)) for f in sorted(glob.glob(D + '/t/*.json'))}; before = {f: pack(rows) for f, rows in tiles.items()}
    kept, n = clean([r for rows in tiles.values() for r in rows]); kept = {id(r) for r in kept}
    for f, rows in tiles.items():
        keep = [r for r in rows if id(r) in kept]; out = pack(keep)
        if out != before[f]:
            if check: bad.append(f'{os.path.basename(f)}: {len(rows) - len(keep)} to drop, or tags to change')
            else: open(f, 'w').write(out)
        c = {}
        for r in keep: c[r[0]] = c.get(r[0], 0) + 1
        idx['tiles'][os.path.basename(f)[:-5]] = c
        # [type, lon, lat, quality] + view score when 50 or more (as tools/views.py writes it, so a clean keeps great views zoomed out)
        vs = lambda r: (r[4].get('_view') or {}).get('s', 0) if len(r) > 4 and isinstance(r[4], dict) else 0
        sleep += [[r[0], round(r[1], 3), round(r[2], 3), r[6] if len(r) > 6 else 0] + ([vs(r)] if vs(r) >= 50 else []) for r in keep if r[0] in ('camp', 'mh', 'rest')]
    if check:
        if json.load(open(D + '/sleep.json')) != sleep: bad.append('sleep.json does not match the tiles')
        if json.load(open(D + '/index.json')) != idx: bad.append('index.json counts do not match the tiles')
        print('\n'.join(bad[:20]) or f'clean: {len(sleep)} sleep spots, nothing to drop'); sys.exit(1 if bad else 0)
    json.dump(sleep, open(D + '/sleep.json', 'w'), separators=(',', ':'))
    __import__('overview').write(D)
    json.dump(idx, open(D + '/index.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    print(n, 'removed,', len(sleep), 'sleep spots')
