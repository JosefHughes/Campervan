"""What a night costs for a van and what is there, read from the visible text of a campsite's own website: Swedish,
Norwegian, Danish and Finnish ones, and the English and German ones beside them. price(pages, today, currency) gives {"pr": [lowest, highest, year], "pq": quote} a
night, highest 0 when the page says "from" and year 0 when it names none, with "cu": currency when it is not SEK and "two": 1 when the site asks a fee for each adult and
one for the pitch, and the price is those for two adults; facilities(pages, currency) gives {"has": {tag: quote}} with the tags of OpenStreetMap. Only plain words about a van's own
pitch count: cabins, tents, season tenants, day visitors, extra guests, quick stops and old years answer nothing, and a tap or toilet somewhere else is
not one here. A table row is one line with tabs between its cells (web_check.Page). Used by web_check.py.
Usage: python3 tools/onsite.py  (self-test)"""
import re
from season import cut

I = re.I
VAN = re.compile(r'husbil|husvagn|\bhusv|ställ-?\s?plats|campingplats(?!en)|campingtomt|\btomt(?:er|en)?\b|elplats|el-plats|motorhome|motor ?home|campervan|camper ?van|\bcamper\b|caravan|\brv\b|mobile home pitch|\bpitch|wohnmobil|wohnwagen|stellpl|bobil|bubil|campingvogn|autocamper|oppstillingsplas|campingpla[sd]s(?!en)|matkailuau|matkailuvau|matkailuajon|asuntovau|asuntoau|(?:vaunu|auto|karavaani)paik', I)
RIG = re.compile(r'husbil|husvagn|\bhusv|motor ?home|camper|caravan|\brv\b|wohn|\bbil\b|bobil|bubil|campingvogn|matkailu(?:au|vau|ajon)|asunto(?:au|vau)|vaunu', I)
# What else a campsite sells, and what is not one night for one van. A line about it is no answer, and it ends the van's part of a price list.
CABIN = re.compile(r'stug|cabin|cottage|hytt|hütte|ferienh|ferienw|\brum\b|\brums|\broom|bedroom|sovrum|zimmer|vandrarhem|hostel|hotel|lägenhet|apartment|villa|glamping|badrum|bathroom|egen dusch|relaxavd|sovutrym|toilet use|bungalow|lodge|\bbädd|\bbett|\bbeds?\b|mobilheim|uthyrningsv|hyrhusv|hyrvagn|husvagnsuthyrning|koja|\btipi|barack|chalet|våning|boende i|logi(?:plats\w*)?\b|logement|sängplats|b&b|frukost|breakfast', I)
TENT = re.compile(r'\btält|\btent|\bzelt|cykl|bicycl|cyclist|\bbike|\bmc\b|motorcy|vandrare|hikers?\b|hammock|hängmat|vindskydd', I)
OTHER = re.compile(r'säsongs?-?\s?(?:plats|gäst|camp|hyr|avgift|kort|tomt)|helsäsong|halvsäsong|(?:hel|höst|vår|vinter|sommar|års?)-?(?:säsong(?!en)|plats|camping|uppställ|förvaring|parkering|abonn)|säsongsuppst|(?:för|per|hela|/) ?säsong|/ ?säs|per season|season pitch|seasonal|saisonpl|dauer|långtid|long.?term|'
                   r'månad|\bmån\b|/mån|month|monat|vecka|veckor|\bv\.|weeks?\b|weekly|woche|\bår\b|året(?! runt)|/år|årsavg|medlem|member|mitglied|kwh|/ ?h\b|timm|\btim\b|hour|stunde|minut|\bmin\b|'
                   r'uppställ|förvaring|storage|avställ|extra|ytterligare|additional|tillägg|surcharge|zusätz|per person|/person|/pers|per pers|p\.p|vuxen|vuxna:|\badults?:|\bbarn\b|child|ungdom|kinder|erwachs|besök|visitor|dagsgäst|dagcamp|day visit|dagpark|\bhund(?!dusch)|\bdogs?\b|\bhaustier|'
                   r'dusch|shower|tvätt|laundry|wasch|tork|bastu|sauna|förtält|awning|vorzelt|\bbåt|\bboat|boot|kanot|canoe|kajak|kayak|gästhamn|gästbrygg|harbou?r|bryggpl|personbil|släp|trailer|fiske|fishing|golf|pool|\bbad\b|inträde|entrance fee|biljett|ticket|ved\b|ved(?:säck|korg)|firewood|lakan|sängkl|ändring|dubbel|double|linen|handduk|towel|städ|cleaning|'
                   r'quick ?stop|snabbstopp|kvick|deposition|deposit|kaution|avbok|cancel|storn|bokningsavg|e-post|tillval|optional|kampanj|förbok|visning|säljes|till salu|for sale|booking fee|expeditionsavg|\bavgift tas|faktur|straff|kontroll|böter|rabatt|discount|erbjud|paket|package|weekend|\bpass(?:et)?\b|husbilspass|endast bokning|minst \d|helg|midsommar|midsummer|valborg|påsk|kristi|festival|marknad|event|presentkort|voucher|'
                   r'laddning|ladda|charging|elbil|gasol|wifi|wi-fi|nyckel|\bkey|camping ?key|tömning|latrin|\bdump|toalett|toilet|(?<!vid )vatten\b|(?<!by the )water\b|konferens|lokal|hyra|\brent|grupp|group|dygnskort|fika|brunch|buff|konsert|kaffe|meny|lunch|pizza|öl\b|vin\b', I)


def more(r, words):
    return re.compile(r.pattern + '|' + words, I)


# The same on Norwegian, Danish and Finnish pages, kept apart because some of these words mean something else in Swedish.
FAR_CABIN = more(CABIN, r'værelse|\brom\b|leilighet|lejlighed|\bseng|mobile ?home(?! pitch)|rorbu|frokost|morgenmad|motell|feriebolig|feriehus|sommerhus|utleie|udlej|\ble[ij]e a[vf]|mökk|\baitta|\baitat|huone|\w+seng\b|'
                        r'parabol|sovesofa|på stua|\btupa|majoitus|vuode|aami?ai|aamupala|vuokra|liinava|kesäasun')
FAR_TENT = more(TENT, r'\btelt|\bsykl|\bsykkel|cykel|hengekøy|hængekøj|shelter|lavvo|gapahuk|pyöräil|\bmp\b')
FAR_OTHER = more(OTHER, r'sesong|sæson|fastligg|kausi|kesä(?:paik|kuuk)|talvi(?:paik|säil)|vuosi|vuode[nks]|kuukau|/ ?kk\b|viikko|viikon|\bvko\b|\buker?\b|\buger?\b|/ ?(?:uke|uge)\b|måned|\bmdr?\b|opplag|opbevar|säilyt|ekstra|'
                        r'lisä(?:henk|maks|vuode)|tillegg|tillæg|voks[en][en]|\bbørn|aikui|\blap(?:si|set)|henkilö|\bhlö|perso[na]|\bpers\b|besøg|gjest|gæst|vieras|päiväkäv|koira|lemmik|dusj|\bbruse|suihku|vask|pesu|kuivaus|'
                        r'tørke|tørre|badstu|\bbåd|\bjolle|\bvene|laituri|havne?plads|havnepenge|fisk[ek]|kalast|adgangskort|entré|pääsyma|pääsylip|lippu|\bved\b|brensel|brænde|polttopuu|lakana|pyyhe|sengetøy|sengelin|siivo|'
                        r'rengøring|rengjøring|varausmaksu|booking(?:avgift|gebyr)|gebyr for|depositum|pantti|avbestil|afbestil|peruutus|alennus|\brabat|tilbud|pakke|paketti|tarjous|weekend|helg|pinse|påske|juhannus|jul\b|'
                        r'camper ?clean|linja-auto|\bsalg|selges|sælges|myydään|skipass|heiskort|liftkort|\d\d? ?(?:nights|nætter|netter|dage|dager|days|yötä)\b|ef?tter \d+|\blade|opplading|opladning|lataus|\bgas|kaasu|nøgle|'
                        r'nøkkel|avain|tømm|tømn|tyhjen|\bvand\b|\bvann\b|\bleie\b|\ble?je\b|gruppe|ryhmä|\btimer?\b|/ ?time|tunti|tunnin|\bh\b|kaffe|kahvi|middag|aftensmad|\bmat\b|ruoka|lounas|olut|øl\b|konsert|jäsen|\bbøde|'
                        r'\bbot\b|parkeringsgeb')
MONEY = re.compile(r'(?<![\d.,:/])(?<!\d )(?:(\d{2,3}) ?[-–] ?)?(\d{1,2}[ .]\d{3}|\d{2,5})(?:[,.]00)?\s*(?:kr\b|kronor|sek\b|:-|;-|,-)|\b(?:sek|kr)\.?\s?(\d{2,5})(?![\d-])', I)
# In the currency of the country: a page that also names a price in another one means the same night.
COIN = {'SEK': MONEY, **{c: re.compile(MONEY.pattern.replace('sek', c.lower()).replace(',-)', r',-|\.-|kroner)').replace(r'(\d{2,5})(?![\d-])', r'(\d{2,5})(?: ?[-–] ?(\d{3}))?(?![\d-]|\.\d)'), I) for c in ('NOK', 'DKK')},
        'EUR': re.compile(r'(?<![\d.,:/])(?:(\d{1,3}(?:[.,]\d\d?)?) ?[-–] ?)?(\d{1,3}(?:[.,]\d\d?)?)\s*(?:€|eur\b|euro[a]?\b|e(?=\s?/| |$))|(?:€|\beur)\s?(\d{1,3}(?:[.,]\d\d?)?)(?![\d-])', I)}
NIGHT = re.compile(r'døgn|\bnat\b|\bnætter|overnat|vrk|vuorokau|\byö|\bdag\b|päivä|natt|nätter|dygn|\bnights?\b|/ ?day\b|per day|24 ?h|nacht|\btag\b|overnight', I)
PRICES = re.compile(r'\bpris|\bprice|\bpreis|avgift|\btaxa|\bfees?\b|\brates\b|tariff|kostar|\bkostnad|hinta|hinna|maksu|takst|koster|gebyr|\bsats', I)
ABROAD = re.compile(r'\b(?:danmark|sverige|norge|denmark|sweden|norway)\W{1,3}(?:\d|(?:dkk|sek|nok|kr)\b)', I)
YEAR = re.compile(r'(?<!\d)20[12]\d(?!\d)')
FROM = re.compile(r'(?:från|frånpris:?|fra|frå|alkaen|alk\.?|fr\.|\bfrom|\bab|starting at)\s*(?:sek|kr|nok|dkk|€)?\.?\s*\d', I)


# What comes with the price, or on top of it, is not what the price is for: "inkl. el och dusch", "El tillkommer med 50 kr", "+ el 50 kr".
WITH = re.compile(r"(?:\S+ )?(?:member|medlem)\w*:? ?(?:sek|kr)? ?\d+ ?(?:kr|sek|:-)?|\(?\b(?:inkl\w*|ink|incl\w*|sis\w*)\b\.?:?(?:(?!\S+ (?:member|medlem))[^\d\t]|\d+ ?(?:pers|hlö|henk|vux|voks|aikui|adult|people|barn|børn|laps|child|guest|gäst))*|\b(?:el|ström|strøm|straum|sähkö|electricity)\w* (?:kommer i tillegg|tillkommer|kostar|extra)[^.;]*|(?:\+|plus|tillägg|exkl\w*\.?) ?(?:för )?(?:el|ström|electricity)\w*\W{0,3}\d+ ?(?:kr|sek|:-)?|\+ ?\d+ ?(?:kr|sek|:-)? ?/ ?pers\w*|\(?(?:ei|no) (?:lisä|additional |extra |erillisiä )?(?:henkilö|person )\w*\)?", I)

# The same on Swedish pages, in words seen there: "Medlem 400:-", a week's price beside the night's, "10 kWh ingår", "utan förtält", the golfers' price, a season given in week numbers.
WITH_SE = re.compile(r"\b\d+ ?kwh[^.;\d]*ingår[^.;\d]*|(?:utan|exkl\w*\.?|without) (?:förtält|awning)|[,/]?\s*(?:eller |or )?(?:per vecka:? ?\d[\d ]*(?:kr|sek|:-)?|\d[\d ]*(?:kr|sek|:-) ?(?:/ ?vecka|per vecka|för 7 nätter))|"
                     r"^vi erbjuder [^\d]* för (?=\d)|\b\d+ ?kr\S* (?:per natt |per dygn )?(?:för|om) [^.&;\d]*(?:greenfee[- ]?(?:avgift)?|spelar golf[^.&;\d)]*)|\bför icke[- ]golfa.*$|(?:\bvecka |\bv\.? ?)\d{1,2}\b(?! \d{3} ?(?:kr|sek|:-))(?: ?[-–,&] ?\d{1,2}\b(?! ?(?:kr|sek|:-)))*", I)
TENT_SE = re.compile(TENT.pattern + r'|manstält|\bcykel', I)
RIG_SE = re.compile(RIG.pattern.replace(r'|\bbil\b', ''), I)  # "Tält med bil" is a tent
NOT_MEMBER = re.compile(r'\b(?:ej|icke|inte|non|not)[- ]?(?:medlem\w*|members?)', I)
# "Med el 250 kr/dygn": only a pitch is sold with or without power, unless the part of the page is about tents or cabins.
PLUG = re.compile(r'\b(?:med|utan|inkl\w*\.?|exkl\w*\.?|with|without|incl\w*\.?|excl\w*\.?|mit|ohne) (?:el\b|ström\b|electricity|strom\b)', I)
CAMP = re.compile(r'\bcamping (?:med|utan|inkl\w*|exkl\w*) el\b|^\W*(?:priser?\W+)?camping(?:priser)?\W*(?:20\d\d|per natt|per dygn|pris)|^\W*(?:priser? camping|campingpriser)\W*(?:20\d\d)?\W*$|^\W*camping\W+\d{3}\b|\bkort(?:ti)?ds?plats|electricity for vehicle', I)
THERE = re.compile(r'\bfinns\b|\bingår\b|tillgång|available|included', I)


def lines(text):
    return [x for x in (re.sub(r'[^\S\t]+', ' ', x).strip(' ') for x in text.replace('\r', '\n').replace('\xad', '').split('\n')) if x.strip()]


def amounts(s, cur='SEK'):
    got = [x for m in COIN[cur].finditer(s) for x in m.groups() if x]
    return [int(float(x.replace(',', '.')) + .5) for x in got] if cur == 'EUR' else [int(re.sub(r'\D', '', x)) for x in got]


# "Voksen 95 kr" and "Pladsgebyr 50 kr": what a night costs is both, and most travel two together.
ADULT = re.compile(r'\W*(?:(?:pris(?:er)?|pr\.?|per|kr\.?|à) )*(?:voksen|voksne|adults?|aikui(?:nen|set)|erwachsene?r?)\b', I)
PITCH = re.compile(r'\W*(?:pladsgebyr|pladsleje|pladsafgift|pladspris|plassavgift|plassleie|plassgebyr|enhe[dt]spris|perusmaksu|paikkamaksu|pitch fee|site fee|stellplatzgebühr|platzgebühr)', I)
MORE = re.compile(r'ekstra|extra|additional|tillegg|tillæg|lisä|weit|zusätz|medlem|member|jäsen|besøg|besök|visit|gæster|svøm|pool|entré|uden bil|uden overnat|sesong|sæsonp|måned|\buge\b|/ ?uge|\buke\b|viikko|kuukau', I)
HEAD = re.compile(r'\W*(?:(?:pr\.?|per) pers(?:on)?\b|henkilömaksu|(?=.*(?:døgn|nat|vrk|night|yö))(?:kr\.? ?)?\d[\d.,-]* ?(?:kr|nok|dkk|€)?\S* ?(?:(?:pr\.?|per|/) ?(?:døgn|natt?|vrk|night|yö) ?)?(?:pr\.?|per|for|/) ?(?:pers|voks|adult|hlö|henk))', I)
BASE = re.compile(r'perusmaksu|basic fee|base fee|aluemaksu|pla[ds]s?(?:gebyr|avgift|leie|leje)|grundgebühr|henkilömaksut? (?:lisäksi|erikseen)', I)
INCL = re.compile(r'\b(?:inkl|incl|sis)\w*\.?:? [^\d]{0,25}\d ?(?:-|–|til|to|\+)? ?\d? ?(?:pers|voks|adult|people|hlö|henk|aikui)|(?:for|for inntil|inntil|op til|up to|max\.?) \d (?:pers|voks|adult)|ei henkilömaksu|no (?:additional |extra )?person|sisältää henkilö|sis\w*\.? henkilö', I)


NONM = re.compile(r'\b(?:non|ei|not|ikke)[ -]?(?:sfc?[ -]?)?(?:-?caravan[ -]?)?(?:medlem\w*|members?|jäsen\w*)', I)


def adults(pages, today, cur):
    """[(price for two adults and a pitch, year, quote)], and whether a night is asked for by the head at all"""
    out, head, top = [], False, (30, 100) if cur == 'EUR' else (300, 1000)
    for text in pages:
        year, seen, ls = 0, {ADULT: [], PITCH: []}, [re.sub(r'\s*\t[\s\t]*', ' · ', x).strip(' ·-–•✔✓') for x in lines(text)]
        ls = [re.sub(r'(\d[,:;])$', r'\1-', re.sub(r'[.…]{3,}', '…', x)) for x in ls]
        for i, s in enumerate(ls):
            ys = [int(y) for y in YEAR.findall(s) if int(y) <= today.year + 1]
            if ys and not amounts(s, cur) and len(s) < 80: year = max(ys)
            for r in (ADULT, PITCH):
                if not r.match(s) or MORE.search(s) or len(s) > 160 or r is PITCH and FAR_TENT.search(s) and not RIG.search(s): continue
                am, said = amounts(s, cur), s
                for j in range(i + 1, min(i + 5, len(ls))) if not am and not re.search(r'\b0(?:[.,]00)? ?(?:kr|dkk|nok|€)', s, I) else ():  # the amounts stand on the line, or just below
                    if (ADULT.match(ls[j]) or PITCH.match(ls[j]) or FAR_TENT.search(ls[j]) or MORE.search(ls[j]) or re.search(r'børn|barn|child|laps|strøm|\bel\b|sähkö|electric|hund|\bdog', ls[j], I)): break
                    below = amounts(ls[j], cur)
                    if am and not below: break
                    if below and not am: said = s.rstrip(' :') + ': ' + ls[j]
                    am = am + below
                if am: seen[r].append((i, am, max(ys or [year]), said))
        for i, am, y, q in seen[PITCH]:
            near = [a for a in seen[ADULT] if abs(a[0] - i) < 12 and (a[2] == y or not a[2] or not y)]
            if not near or y and y < today.year - (today.month < 5): continue
            _, aa, y2, aq = min(near, key=lambda a: abs(a[0] - i))
            if max(aa) > top[0] or max(am) > top[0] or len(aa) != len(am) and min(len(aa), len(am)) > 1: continue
            for a, b in zip(aa, am) if len(aa) == len(am) else ((min(aa), min(am)), (max(aa), max(am))): out.append((2 * a + b, max(y, y2), cut(aq[:68] + ' + ' + q[:68])))
        head = head or bool(seen[ADULT]) or any(HEAD.match(x) and amounts(x + ' ' + n, cur) and len(x) < 70 and not MORE.search(x) and not re.search(r'golf|dus[jc]|bad|linned|sengel|mad\b|mat\b|menu|utover', x, I) for x, n in zip(ls, ls[1:] + ['']))
    return out, head


def price(pages, today, cur='SEK'):
    got = direct(pages, today, cur)
    if cur == 'SEK': return got
    two, head = adults(pages, today, cur)
    if got and INCL.search(got.pop('full')): return got
    if not two and got and (BASE.search(got['pq']) or got['pr'][0] == got['pr'][1] and re.search('vinter|winter|talvi', got['pq'], I)): return None  # a fee with more on top, or the winter's only
    if got and got['pr'][0] * (10 if cur == 'EUR' else 1) > 750: return None  # an event, not a pitch
    if two:
        y = max(t[1] for t in two); two = sorted(t for t in two if t[1] == y); lo, hi = two[0][0], two[-1][0]
        return {'pr': [lo, hi, y], 'pq': two[0][2], 'cu': cur, 'two': 1} if hi <= lo * 2.2 and lo >= (12 if cur == 'EUR' else 100) else None
    return None if head else got  # a van's price beside one for each adult is only part of it


def direct(pages, today, cur):
    cabin, tent, other, rig = (CABIN, TENT_SE, OTHER, RIG_SE) if cur == 'SEK' else (FAR_CABIN, FAR_TENT, FAR_OTHER, RIG)
    per = 10 if cur == 'EUR' else 1  # a krona is about a tenth of a euro
    found, se = {}, cur == 'SEK'  # year: [(amount, "from", quote)]
    for text in pages:
        about, night, priced, year, left = '', False, False, 0, 0  # what the lines below a heading are about, and how long that lasts
        ls = lines(text); title = ls[0].strip() if se and ls and re.search('ställplats', ls[0], I) and not cabin.search(ls[0]) else ''  # a page about nothing but the motorhome place
        shut, near, bar = False, 0, 0  # in the part about tents or cabins; lines left near a sentence about the van's place, and below a heading about something else
        for s in ls:
            row = NONM.sub(' ', re.sub(r'\s*\t[\s\t]*', ' · ', s).strip(' ·-–•✔✓')); row = re.sub(r'(\d[,:;])$', r'\1-', re.sub(r'[.…]{3,}', '…', row)); say, row = row, WITH.sub(' ', WITH_SE.sub(' ', NOT_MEMBER.sub(' ', re.sub(r'24 ?(?:tim\w*|h)\b', 'dygn', row, flags=I))) if se else row); ys = [int(y) for y in YEAR.findall(row) if int(y) <= today.year + 1]; am = [a for a in amounts(row, cur) if 60 <= a * per <= 900]
            parts = re.split(r'[,;] ', row); camp = [tent.search(x) and not rig.search(x) and bool(amounts(x, cur)) for x in parts]
            if cur != 'SEK' and any(camp) and not all(camp): row = ', '.join(x for x, t in zip(parts, camp) if not t); am = [a for a in amounts(row, cur) if 60 <= a * per <= 900]  # "van 390 kr, tent 350 kr"
            if se and len(am) > 2 and am[1] == 2 * am[0]: am = am[:1]  # one night, two nights, three
            van, off = VAN.search(row) or se and CAMP.search(row), cabin.search(row) or other.search(row) or re.search('julbord', say, I) or re.search('golf', row if se else say, I) or tent.search(row) and not rig.search(row)
            priced = priced or bool(PRICES.search(row)); near -= 1; bar -= 1
            if van and shut and not rig.search(row) and van[0].lower() == 'elplats': van = None  # "Tält: 300 kr, ej elplatser"
            if se and len(row) < 90 and (van or cabin.search(row) or tent.search(row) or re.search(r'(?:vinter|säsongs)plats', row, I)): shut = not van or bool(re.search(r'vårvinter|säsongsplats', row, I))
            if not am:
                if amounts(row, cur): continue  # a month, a season or a small extra
                if se and len(row) <= 300: near = 4 if van and not cabin.search(row) and (not off or THERE.search(row) and not re.search('husbilspass', row, I)) else 0 if off and not THERE.search(row) else near
                if se and len(row) < 90 and re.search(r'^\W*(?:fisk|båt|kanot|kajak|cykel|bastu|badtunna|elbil|tvätt|entré|förråd)', row, I): bar = 2
                if len(row) > 160: about = '' if off else about; continue
                if ys and (PRICES.search(row) or len(row) < 40): year = max(ys); night = False
                if NIGHT.search(row): night = True
                if PRICES.search(row) and other.search(row): about = ''
                if van and not off and len(row) < 90: about, left = row, 8
                elif off and len(row) < 90 and not (se and THERE.search(row) and not cabin.search(row)): about = ''
                continue
            left -= 1
            if ABROAD.search(row): continue  # "Danmark: 195 DKK/nat": what a chain's pass costs in each country, not this place
            if max(amounts(row, cur)) * per > 1500: continue  # a season, with what that comes to a night
            if cur != 'SEK' and re.search(r'medlem|member|jäsen', row, I): continue
            if se and re.search('medlem|member', row, I) and not cabin.search(row): continue  # the members' price, beside everyone's
            if off or len(row) > 260: about = '' if off and not van else about; continue
            alone = not van and (not about or left < 0)
            if alone:
                if shut or not se: continue
                if not (PLUG.search(say) and (priced or NIGHT.search(row)) or NIGHT.search(row) and (title or near > 0) and bar < 1): continue
            # A price list seldom says "a night" on every line, but what it asks for a month or a season says so.
            if not (priced or NIGHT.search(row) or night or NIGHT.search(about)): continue
            y = max(ys) if ys else year
            if y and y < today.year - (today.month < 5): continue  # last year's list stands until the new season's is up
            if re.match(r'\W*(?:el|elavgift|elplats|elanslutning|ström|electricity|strom|strøm\w*|straum\w*|valosähkö|sähkö\w*)\b', row, I) and max(am) * per < 120: continue
            q = cut(say if van or alone else about.rstrip(' :') + ': ' + say)
            for a in am: found.setdefault(y, []).append((a, bool(FROM.search(row)), q, about + ' ' + say))
    if not found: return None
    got = found[max(found)]; ps = [g[0] for g in got]; lo, hi = min(ps), max(ps)
    if lo * per < 80 or hi > lo * (3.5 if cur == 'SEK' else 1.8): return None  # something else is in the list: no telling what
    first = next(g for g in got if g[0] == lo)
    return {'pr': [lo, 0 if any(g[1] for g in got) else hi, max(found)], 'pq': first[2], **({'cu': cur, 'full': first[3]} if cur != 'SEK' else {})}


# ---------- what is there ----------
HAS = {
    'toilets': r'(?<!tömma )(?<!töm )(?<!tömning av )(?<!tömmning av )(?<!bärbar )(?<!offentliga )(?<!public )(?<!kem)(?<!kemisk )(?<!kemiska )(?<!tømming av )(?<!tømme )(?<!kjemisk )(?<!kjemiske )(?<!bærbart )\btoalett(?! tøm|-?(?:töm|tøm|kass|vatten|t?ank|papp|avfall|väsk|spad))\w*|\bwc\b(?!-? ?(?:kass|tøm|tyhj))|\btoa\b(?!-?(?:töm|kass|vagn))|\brest ?rooms?\b|\bwc-?s\b|(?<!chemical )(?<!empty )(?<!kemisk )(?<!kemiske )(?<!tømme )(?<!tømning af )(?<!tømning at )\btoilets?\b(?!-?/? ?tøm| reinig| (?:empt|cass|wast|dump|disp))|sanitärgebäude|sanitäranlagen|\btoiletten|(?<!kemisk )(?<!kemiske )\btoilet(?:ter|terne|tet|bygning\w*|rum)\b|\bwc-(?:tila|rakenn)\w*|\bvessa\w*|\bkuivakäymälä\w*',
    'shower': r'\bdusch(?!kabin i|draperi)\w*|\bshowers?\b|\bduschen\b|\bdusj\w*|\bbruse(?:bad|re|rum|kabin)\w*|\bbad og toilet|\btoilet(?:ter)? og bad\b|\bsuihku\w*',
    'drinking_water': r'färskvatten|dricksvatten|vattenpåfyllning|påfyllning av (?:färsk|dricks)?vatten|\bfyll(?:a|er|ning)? (?:på )?(?:färsk|dricks)?vatten\b|vattenpost|vattenkran|vattentapp|fresh ?water|drinking water|water (?:refill|tap|filling)|(?:refill|fill up)\w* (?:with |of )?(?:fresh )?water|frischwasser|trinkwasser|drikkevann|drikkevand|(?:fersk|frisk)van[nd]|van[nd]påf?yl|påfyl\w+ a[vf] (?:rent |fersk|frisk)?van[nd]|(?:fylle?|påfylde?) (?:på )?(?:rent |fersk|frisk|drikke)?van[nd]\b|vannpost|vannkran|vandhane|vandpost|juomave\w*|vesipiste\w*|vesihana|(?:puhta|raikka)an veden|veden ?(?:täyt|otto)|vedentäyttö\w*',
    'power_supply': r'\bel-?plats|\belstolp|\bel-?uttag|\bel-?anslut|(?:med|inkl\w*\.?|tillgång till|och|eller|med (?:och|eller|/) ?utan) (?:el|ström)\b(?!-?(?:bil|cyk|spark|motor|stäng|värm))|\bel ingår|electric(?:al|ity)? (?:hook|socket|outlet|connection|point|pitch)|(?:with|incl\w*\.?|including|access to) electric|electricity (?:is )?(?:incl|avail)|stromanschl|(?:mit|inkl\w*\.?) strom|\b(?:strøm|straum)-?(?:tilk|tilsl|uttak|stik|stand|stolp|støp|søyle|plas|plads)\w*|\bel-?(?:tilsl|stik|stand|tilk|stolpe)\w*|\b(?:med(?= )|m/|m\.|inkl\w*\.?|tilgang til|adgang til|inclusive|og|eller) ?(?:el|strøm|straum)\b(?! ?-?inst)|\b(?:strøm|straum) (?:er )?(?:ink|(?:på|ved|til) \w+ pla)|sähkö(?:tolp|paik|pist|liit)\w*|(?:sis|sisält\w*)\.? (?:valo)?sähkö\w*|\bsähköllä|\bvalosähkö|\bsähköistet\w* \w*paik',
    'sanitary_dump_station': r'(?<!k)latrin(?!er\b)|(?:töm(?!än|ä\b|i[äiks]|yy)\w*)[^.]{0,40}(?:latrin|toalett|toakass|kassett|svart|kem|septi)|(?:toalett|kassett|toa)\w*-?tömning|svartvatten|tömningsst|tömningspl|kem-?toa|kemtoalett|chemical (?:toilet )?(?:waste|disp)|(?:empty|dispos|dump)\w*[^.]{0,30}(?:toilet|cassette|black|latrine|septic)|(?:toilet|latrine|black ?water|cassette)\w*[^.]{0,20}(?:empty|dispos|dump)|dump(?:ing)? (?:station|point)|black ?water|chemietoil|entsorgungsst|motorhome service point|husbilstömning|tømme(?:stasjon|station|plass|plads|sted|punkt|anlegg|mulig)\w*|\btøm\w*[^.]{0,40}(?:toalett|toilet|kassett|septik|kjemi|kemi|sort|svart)|(?:toalett|toilet|kassett|septik|bobil)\w*[- ]?tøm\w*|kjemisk toalett|kjemitoalett|kjemikalietoalett|kemisk toilet|kemitoilet|sortvand|(?:kemial|kem\.?|wc|käymälä|septi)\w*[- :]*(?:\w+ ){0,3}tyhjenn\w*|tyhjenny\w*[^.]{0,30}(?:wc|kemial|käymälä|septi)|kem-?wc|kemssa|tyhjennyspiste\w*',
}
HAS = {k: re.compile(v, I) for k, v in HAS.items()}
HAVE = re.compile(r'servicehus|servicebyg|service ?house|service building|sanitets?(?:hus|byg|anl)|\bvi har\b|\bfinns\b|tillgång|tillgänglig|\bingår\b|erbjud|inkl|innehåll|utrusta|välutr|\bfräsch|nyrenov|\bfri(?:a|tt)?\b|we have|there (?:is|are)|access|availab|includ|offer|equipped|we provide|free\b|modern|\bfacilit|bekväm|wir haben|vorhanden|verfüg|inklusive|gemensam|shared|kostar|\d ?(?:st\b|kr\b|:-|sek)|possib|möjlig|\bkan\b|\bcan\b|vi tilby|\bdet er\b|\bder er\b|\ber der\b|tilgang|adgang|tilgjengelig|tilgængelig|inklud|gratis|mulig|utstyrt|udstyret|felles|fælles|löyty|käytössä|käytettäv|sisält|\bsis\.|mahdolli|tarjo|kuuluu|kuuluvat|varustet|ilmai|meillä on|alueella on|paikalla on|\bon (?:myös|suihku|wc|sähkö|vessa|käymälä|juoma)|\bfin(?:nes|des|ns|n)\b|koster', I)
# A sentence that says no, is about somewhere or someone else, or lays down a rule.
NO = re.compile(r'\b(?:inga?|ingen|ingenting|kommer vi|kan vara|kan ha|may (?:be|have)|volontär|inget|ej|inte|icke|saknas?|saknar|utan|no|not|without|none|kein\w*|nicht|ohne|förbj\w*|forbidden|prohibited|stängd\w*|closed|avstäng\w*|trasig\w*|tyvärr|unfortunately|planer\w*|kommer att|will be)\b', I)
AWAY = re.compile(r'\bkm\b|\d ?m(?:eter|etres?)?\b (?:från|bort|away|from)|promenad|avstånd|\bwalk|torrdass|närmaste|nearest|nearby|i närheten|i samhället|\bi byn|in town|centrum|badplats|\bstranden\b|\bbeach|restaurang|restaurant|\bcaf|kiosk|\bpub\b|butik|\bshop|museum|bensin|\brastplats|simhall|varuhus|landbadet|\bpool|gästhamn|\bbåt|\bboat|\bhamnen|festival|idrott|sporthall|omklädning|konferens|personal|\bstaff|\bhund(?!dusch)|\bdogs?\b|säsongs|season|leirsted|medlem|member|elbil|electric car|laddbox|laddstation|\bladd', I)
PLACE = re.compile(r'servicehus|servicebyg|service ?house|service building|sanit|facilit|bekväml|\bservice\b|på campingen|på området|campingen (?:har|erbjuder)|at the camp|vi erbjuder|we offer|\bingår|includes|included|ausstattung|husbil|ställplats|motorhome|campingplats|camping pitch|fasilitet|bekvem|på plassen|på pladsen|vi tilby|inkludert|inkluderet|huoltorak|saniteet|palvelut|varustelu|bobil|autocamper|matkailuau|campingplass|campingplads|caravan-?(?:alue|paik)', I)
HOUSE = re.compile(CABIN.pattern.replace('|boende i', ''), I)
FAR_NO = re.compile(NO.pattern + r'|\b(?:ikke|intet|uden|uten|mangler|stengt|lukket|dessverre|desværre|ei|eivät|eikä|ilman|puuttu\w*|kielletty|valitettavasti|suljettu|tulossa|ikkje|manglar|forbud\w*|finn din|ofte|kommer til å)\b', I)
FAR_AWAY = more(AWAY, r'\d ?m(?:eter)? (?:fra|unna|væk|päässä)|metrin päässä|gå-?afstand|gåavstand|nærmeste|i nærhe[td]en|i byen|sentrum|svømmehal|gjestehavn|gæstehavn|\bbåd|sejler|marina\b|kävely|\blähi(?:n|mm|mpä)|'
                      r'keskusta|uimaran|ravintola|kahvila|\bkauppa|huoltoasema|kylpylä|koira|jäsen|kausi|sesong|sæson|sähköauto|lataus|\bvene|laituri|shelter|\bbutikk|offentlig|kommunal|over gat[ea]|over vejen|vinterlag|'
                      r'museo|henkilökun|personale|ansatte')
FAR_HOUSE = re.compile(FAR_CABIN.pattern.replace('|boende i', ''), I)


def facilities(pages, cur='SEK'):
    house, no, away = (HOUSE, NO, AWAY) if cur == 'SEK' else (FAR_HOUSE, FAR_NO, FAR_AWAY)
    got = {}
    for text in pages:
        head, left = '', 0
        for s in lines(text):
            row = re.sub(r'\s*\t[\s\t]*', ' · ', s).strip(' ·-–•✔✓'); short = len(row) < 60; left -= 1
            if short and (house.search(row) or re.search(r'varuhus', row, I)): head = ''
            elif short and PLACE.search(row): head, left = row, 12
            for x in re.split(r'(?<=[a-zåäöæø)]{2}[.!])\s+', row):
                if len(x) > 400 or '?' in x or house.search(x) or away.search(x) or re.search(r'töm|tøm|empt', x, I) and re.search(r'\b(?:måste|skall?|must|får|må|skal)\b', x, I) and no.search(x): continue
                for k, r in HAS.items():
                    if k in got: continue
                    m = r.search(x)
                    if not m: continue
                    if re.search(r'må ikke|må kun|forbud', x, I): continue
                    if k == 'drinking_water' and re.search(r'fisk[ei]|laks|ørre[td]|coliform|foruren|vattendunk', x, I) or k == 'sanitary_dump_station' and re.search(r'gråva|spillva|spildeva|harmaa|grey ?water', x, I) and not re.search(r'toal|toil|septi|kem|kjem|chem|kasset|cassette|svart|sort|black|latr|\bwc', x, I): continue
                    if no.search(x) and not (k == 'power_supply' and re.search(r'\bmed (?:och|eller|og|/) ?(?:utan|uten|uden)|utan (?:och|eller) med|\b(?:med(?= )|m/|inkl\w*\.?|with|including) ?(?:el|strøm|straum|electric\w*)\b', x, I)): continue
                    if HAVE.search(x) or k == 'power_supply' and VAN.search(x) or k in ('sanitary_dump_station', 'drinking_water') and VAN.search(x): got[k] = cut(x, m.start())
                    elif short and left > 0 and head: got[k] = cut(head.rstrip(' :') + ': ' + x) if head != row else cut(x)
    return {'has': got} if got else None


def selftest():
    from datetime import date
    d = date(2026, 12, 24); pr = lambda t, day=d: (lambda r: r and r['pr'])(price([t], day))
    cases = [('Priser 2027\nHusvagn/Husbil:\n-310 SEK/natt (utan el)\n-375 SEK/natt (med el)\nTält: 210 SEK/natt\nStuga: 790 SEK/natt', [310, 375, 2027]),
             ('Pris per dygn\nHusvagn / Husbil\t290kr\n2 bädds stuga\t350kr\nHusvagn / Husbil\t390kr', [290, 390, 0]), ('Husbilsplats 1-16 (med el)\nfrån 295kr natten', [295, 0, 0]),
             ('Ställplats 200:-/dygn, utan el.', [200, 200, 0]), ('Priser 2025\nHusvagn/husbil 250 kr/dygn', None), ('Säsongsplats husvagn 9500 kr', None), ('Husvagn vinterförvaring 300 kr/månad', None),
             ('Husbilspasset 2027 | Campa för 275 kr/natt på nära 70 campingar', None), ('Campingplats\nExtra person 50 kr/natt\nHund 100 kr/natt', None), ('Quick stop husbil 150 kr/natt', None),
             ('Campingtomt inkl el och dusch 370kr/dygn', [370, 370, 0]), ('Husbil/Husvagn 260 SEK/dygn + 20 sek/person', [260, 260, 0]), ('Husvagnsplats 250-300 kr/natt', [250, 300, 0]), ('Pitch with electricity\nSEK 420 per night', [420, 420, 0]),
             ('Husbil 445 kr/dygn exkl. el. El tillkommer med 50 kr/dygn', [445, 445, 0]), ('Priser 2027\nHusvagn/husbil, per dygn, el ingår\t270:-', [270, 270, 2027]), ('7 meters tomt: 8.200 kr - 141 kr per natt', None), ('Caravan / motorhome 430 SEK per night incl. electricity INF/SNF member: 387 SEK', [430, 430, 0]), ('Husvagn & husbilfrån 290 kr/natt', [290, 0, 0]), ('Ställplats 99:- inkl. el för våra julbordsgäster', None), ('Pitch with electricity\nCamping pitch for cyclist with small tent 120 SEK\nCaravan 340 SEK/night', [340, 340, 0]), ('Husbilar till salu: 956 500 kr', None), ('Priser\nStuga för 4\n450 kr', None),
             # as Swedish sites write it: a pitch told by its power, a members' price, a week's price beside the night's, a page about the motorhome place alone
             ('Priser\n200 kr utan el\n240 kr med el', [200, 240, 0]), ('Priser\nTältplats\nExkl el: 275 kr/dygn\nInkl el: 325 kr/dygn', None), ('Prislista\nStuga\nMed el 350 kr/dygn', None), ('Husvagn / Husbil - pris per dygn\nMedlem 300 kr\nIcke medlem 350 kr\nTält\n300 kr, ej elplatser', [350, 350, 0]),
             ('Husbilsplats med el: per dygn 300 kr, per vecka 1 800 kr', [300, 300, 0]), ('Ställplats Viken\nÖppet mars till oktober\nAvgift 220 kr/dygn\nEl +30 kr/dygn', [220, 220, 0]), ('Vi har ställplatser vid dammen.\nToalett och dusch finns.\n170 SEK/dygn.', [170, 170, 0]),
             ('Med Husbilspasset kan du resa ut med din husbil på vägarna igen.\nSverige: 275 SEK/natt', None), ('Pris/natt\nHusbil utan el\n440 kr\nTält med bil\n400 kr\nTält utan bil\n250 kr', [440, 440, 0]), ('Ställplats 1-3\n300 kr per natt för golfande gäster som erlägger Greenfee avgift.\n400 kr per natt för icke golfare.', [400, 400, 0]),
             ('Prislista\nCampingplatser\nSOMMAR: 320 kr utan ström och 370 kr med ström\nVINTER: 450kr/ natt ink el/ dusch', [320, 450, 0]), ('Ställplatser vid dammen\n275 kr/dygn\nFiskekort/ dag och person\n250 kr/dygn', [275, 275, 0]), ('Camping med el\nHögsäsong 2027: 445 kr per natt. 10 kWh/natt ingår i priset.', [445, 445, 2027]), ('Ställplats Hamnen\nBåtplats 150 kr/dygn\nPris: 120 kr per dag för fiskekort', None), ('Priser\nVårvinterplats 9900 kr\nVecka 8-11 525 kr/dygn exkl el', None)]
    far = [('NOK', 'Priser 2027\nBobil m/strøm: 400 kr pr. døgn\nTelt: 200 kr\nHytte: 900 kr', [400, 400, 2027], 0), ('NOK', 'Campingplass med strøm kr. 310 - 340,- pr. natt', [310, 340, 0], 0), ('NOK', 'Priser\ncampingvogn/ bobil kr. 390,- pr. døgn, telt kr. 350,- pr. døgn.', [390, 390, 0], 0),
           ('NOK', 'Bobil 300 kr per døgn\nVoksen 40 kr', None, 0), ('NOK', 'Bobil inkl. 2 personer 300 kr per døgn\nVoksen 40 kr', [300, 300, 0], 0), ('NOK', 'Nye bobiler, pris fra kr. 700.000,-', None, 0),
           ('DKK', 'Priser 2027\nPris pr. nat · Lavsæson · Højsæson\nVoksen\t95,00 kr.\t110,00 kr.\nBarn\t50 kr.\nPladsgebyr\t50,00 kr.\t80,00 kr.', [240, 300, 2027], 1), ('DKK', 'Autocamper 150 kr. pr. døgn', [150, 150, 0], 0), ('DKK', 'Pladsgebyr autocamper 80 kr. pr. nat', None, 0), ('DKK', 'Autocamper: 2 nætter 399 kr.', None, 0), ('DKK', 'Camperpasset 2027\nAutocamper, campingvogn, tagtelt & telt\nDanmark: 195 DKK/nat\nSverige: 275 SEK/nat', None, 0),
           ('EUR', 'Asuntoauto / vaunu paikka: 20,00 € /vrk (ei henkilömaksuja)', [20, 20, 0], 0), ('EUR', 'Caravan-paikka (perusmaksu) 20 € / vrk', None, 0), ('EUR', 'Matkailuauto 25,50 €/yö\nMökki 60 €/yö', [26, 26, 0], 0), ('EUR', 'Matkailuauto 25 €/vrk\nHenkilömaksu 5 €', None, 0)]
    got = lambda c, t: (lambda r: (r and r['pr'], r and r.get('two', 0) or 0, r and r['cu']))(price([t], d, c))
    has = lambda t, cur='SEK': sorted((facilities([t], cur) or {'has': {}})['has'])
    fac = [('Servicehus med dusch och toalett.', ['shower', 'toilets']), ('Dusch och toa i servicehus.', ['shower', 'toilets']), ('Fellessanitæranlegg med gratis dusj og toa\xadletter.', ['shower', 'toilets']), ('Vi har tyvärr inga toaletter.', []), ('Stuga med wc och dusch finns.', []), ('Campingplats med el 300 kr', ['power_supply']),
           ('Tömning av latrin finns vid servicehuset.', ['sanitary_dump_station']), ('Möjlighet att tömma toalettkassett och fylla på färskvatten.', ['drinking_water', 'sanitary_dump_station']),
           ('Vi har idag ingen toalett eller dusch att erbjuda.', []), ('Tömmning av bärbar toalett kostar 20 kr', ['sanitary_dump_station']), ('Närmaste toalett finns 500 m från platsen.', []), ('Tyvärr kan vi inte erbjuda tömning av toalettank.', []), ('Faciliteter\nToaletter\nDuschar', ['shower', 'toilets']), ('Stugor\nDusch\nToalett', []), ('Servicehus 1: WC, RWC, dusch, kök, latrintömning lös tank, hunddusch.', ['sanitary_dump_station', 'shower', 'toilets']), ('Hunddusch finns på campingen. Hundar får vara i servicehusets dusch.', []),
           ('Alla platser med och utan el för husbil', ['power_supply']), ('Laddning av elbil finns med el från oss', []), ('Får man duscha? Finns toalett?', []), ('Drivmedel finns, och livsmedel i butiken.', []),
           ('We have showers, toilets and a dump station.', ['sanitary_dump_station', 'shower', 'toilets'])]
    fas = [('NOK', 'Servicebygg med dusj og toalett. Tømmestasjon for bobil.', ['sanitary_dump_station', 'shower', 'toilets']), ('NOK', 'Det er ikkje toalett her.', []), ('NOK', 'Vi tilbyr klatring og breklatring.', []), ('EUR', 'Maisema mahdollistaa tähtitaivaan esteettömän kokemisen.', []), ('NOK', 'Tømmestasjon for gråvann til bobil', []), ('NOK', 'Bad og toilet i servicebygningen, strøm på alle pladser til autocamper', ['power_supply', 'shower', 'toilets']),
           ('NOK', 'Alueella on suihkut, wc ja juomavesi sekä kemiallisen wc:n tyhjennys.', ['drinking_water', 'sanitary_dump_station', 'shower', 'toilets'])]
    bad = [(t, w, pr(t)) for t, w in cases if pr(t) != w] + [(t, w, has(t)) for t, w in fac if has(t) != w] + [(t, w, has(t, c)) for c, t, w in fas if has(t, c) != w] + [(t, w, got(c, t)) for c, t, w, two in far if got(c, t) != (w, two, w and c)]
    for b in bad: print('FAIL', b)
    assert not bad and pr('Priser 2026\nHusbil 250 kr/dygn', date(2027, 1, 9)) == [250, 250, 2026] and pr('Priser 2026\nHusbil 250 kr/dygn', date(2027, 6, 9)) is None
    print('onsite selftest ok', len(cases) + len(far) + len(fac) + len(fas))


if __name__ == '__main__': selftest()
