"""What a night costs for a van and what is there, read from the visible text of a campsite's own website: Swedish pages, and
the English and German ones beside them. price(pages, today) gives {"pr": [lowest, highest, year], "pq": quote} in kronor a night, highest 0 when
the page says "from" and year 0 when it names none; facilities(pages) gives {"has": {tag: quote}} with the tags of OpenStreetMap. Only plain words about a van's own
pitch count: cabins, tents, season tenants, day visitors, extra guests, quick stops and old years answer nothing, and a tap or toilet somewhere else is
not one here. A table row is one line with tabs between its cells (web_check.Page). Used by web_check.py.
Usage: python3 tools/onsite.py  (self-test)"""
import re
from season import cut

I = re.I
VAN = re.compile(r'husbil|husvagn|\bhusv|ställ-?\s?plats|campingplats(?!en)|campingtomt|\btomt(?:er|en)?\b|elplats|el-plats|motorhome|motor ?home|campervan|camper ?van|\bcamper\b|caravan|\brv\b|mobile home pitch|\bpitch|wohnmobil|wohnwagen|stellpl', I)
RIG = re.compile(r'husbil|husvagn|\bhusv|motor ?home|camper|caravan|\brv\b|wohn|\bbil\b', I)
# What else a campsite sells, and what is not one night for one van. A line about it is no answer, and it ends the van's part of a price list.
CABIN = re.compile(r'stug|cabin|cottage|hytt|hütte|ferienh|ferienw|\brum\b|\brums|\broom|bedroom|sovrum|zimmer|vandrarhem|hostel|hotel|lägenhet|apartment|villa|glamping|badrum|bathroom|egen dusch|relaxavd|sovutrym|toilet use|bungalow|lodge|\bbädd|\bbett|\bbeds?\b|mobilheim|uthyrningsv|hyrhusv|hyrvagn|husvagnsuthyrning|koja|\btipi|barack|chalet|våning|boende i|logi(?:plats\w*)?\b|logement|sängplats|b&b|frukost|breakfast', I)
TENT = re.compile(r'\btält|\btent|\bzelt|cykl|bicycl|cyclist|\bbike|\bmc\b|motorcy|vandrare|hikers?\b|hammock|hängmat|vindskydd', I)
OTHER = re.compile(r'säsongs?-?\s?(?:plats|gäst|camp|hyr|avgift|kort|tomt)|helsäsong|halvsäsong|(?:hel|höst|vår|vinter|sommar|års?)-?(?:säsong(?!en)|plats|camping|uppställ|förvaring|parkering|abonn)|säsongsuppst|(?:för|per|hela|/) ?säsong|/ ?säs|per season|season pitch|seasonal|saisonpl|dauer|långtid|long.?term|'
                   r'månad|\bmån\b|/mån|month|monat|vecka|veckor|\bv\.|weeks?\b|weekly|woche|\bår\b|året(?! runt)|/år|årsavg|medlem|member|mitglied|kwh|/ ?h\b|timm|\btim\b|hour|stunde|minut|\bmin\b|'
                   r'uppställ|förvaring|storage|avställ|extra|ytterligare|additional|tillägg|surcharge|zusätz|per person|/person|/pers|per pers|p\.p|vuxen|vuxna:|\badults?:|\bbarn\b|child|ungdom|kinder|erwachs|besök|visitor|dagsgäst|dagcamp|day visit|dagpark|\bhund|\bdogs?\b|\bhaustier|'
                   r'dusch|shower|tvätt|laundry|wasch|tork|bastu|sauna|förtält|awning|vorzelt|\bbåt|\bboat|boot|kanot|canoe|kajak|kayak|gästhamn|gästbrygg|harbou?r|bryggpl|personbil|släp|trailer|fiske|fishing|golf|pool|\bbad\b|inträde|entrance fee|biljett|ticket|ved\b|ved(?:säck|korg)|firewood|lakan|sängkl|ändring|dubbel|double|linen|handduk|towel|städ|cleaning|'
                   r'quick ?stop|snabbstopp|kvick|deposition|deposit|kaution|avbok|cancel|storn|bokningsavg|e-post|tillval|optional|kampanj|förbok|visning|säljes|till salu|for sale|booking fee|expeditionsavg|\bavgift tas|faktur|straff|kontroll|böter|rabatt|discount|erbjud|paket|package|weekend|\bpass(?:et)?\b|husbilspass|endast bokning|minst \d|helg|midsommar|midsummer|valborg|påsk|kristi|festival|marknad|event|presentkort|voucher|'
                   r'laddning|ladda|charging|elbil|gasol|wifi|wi-fi|nyckel|\bkey|camping ?key|tömning|latrin|\bdump|toalett|toilet|(?<!vid )vatten\b|(?<!by the )water\b|konferens|lokal|hyra|\brent|grupp|group|dygnskort|fika|brunch|buff|konsert|kaffe|meny|lunch|pizza|öl\b|vin\b', I)
MONEY = re.compile(r'(?<![\d.,:/])(?<!\d )(?:(\d{2,3}) ?[-–] ?)?(\d{1,2}[ .]\d{3}|\d{2,5})(?:[,.]00)?\s*(?:kr\b|kronor|sek\b|:-|;-|,-)|\b(?:sek|kr)\.?\s?(\d{2,5})(?![\d-])', I)
NIGHT = re.compile(r'natt|nätter|dygn|\bnights?\b|/ ?day\b|per day|24 ?h|nacht|\btag\b|overnight', I)
PRICES = re.compile(r'\bpris|\bprice|\bpreis|avgift|\btaxa|\bfees?\b|\brates\b|tariff|kostar|\bkostnad', I)
YEAR = re.compile(r'(?<!\d)20[12]\d(?!\d)')
FROM = re.compile(r'(?:från|frånpris:?|fr\.|\bfrom|\bab|starting at)\s*(?:sek|kr)?\s*\d', I)


# What comes with the price, or on top of it, is not what the price is for: "inkl. el och dusch", "El tillkommer med 50 kr", "+ el 50 kr".
WITH = re.compile(r"(?:\S+ )?(?:member|medlem)\w*:? ?(?:sek|kr)? ?\d+ ?(?:kr|sek|:-)?|\(?\b(?:inkl|incl)\w*\b\.?:?(?:(?!\S+ (?:member|medlem))[^\d\t]|\d+ ?(?:pers|vux|adult|people|barn|child|guest|gäst))*|\b(?:el|ström|electricity)\w* (?:tillkommer|kostar|extra)[^.;]*|(?:\+|plus|tillägg|exkl\w*\.?) ?(?:för )?(?:el|ström|electricity)\w*\W{0,3}\d+ ?(?:kr|sek|:-)?|\+ ?\d+ ?(?:kr|sek|:-)? ?/ ?pers\w*", I)


def lines(text):
    return [x for x in (re.sub(r'[^\S\t]+', ' ', x).strip(' ') for x in text.replace('\r', '\n').split('\n')) if x.strip()]


def amounts(s):
    return [int(re.sub(r'\D', '', x)) for m in MONEY.finditer(s) for x in m.groups() if x]


def price(pages, today):
    found = {}  # year: [(amount, "from", quote)]
    for text in pages:
        about, night, priced, year, left = '', False, False, 0, 0  # what the lines below a heading are about, and how long that lasts
        for s in lines(text):
            row = re.sub(r'\s*\t[\s\t]*', ' · ', s).strip(' ·-–•✔✓'); say, row = row, WITH.sub(' ', row); ys = [int(y) for y in YEAR.findall(row)]; am = [a for a in amounts(row) if 60 <= a <= 900]
            van, off = VAN.search(row), CABIN.search(row) or OTHER.search(row) or re.search(r'julbord|golf', say, I) or TENT.search(row) and not RIG.search(row)
            priced = priced or bool(PRICES.search(row))
            if not am:
                if amounts(row): continue  # a month, a season or a small extra
                if len(row) > 160: about = '' if off else about; continue
                if ys and (PRICES.search(row) or len(row) < 40): year = max(ys); night = False
                if NIGHT.search(row): night = True
                if PRICES.search(row) and OTHER.search(row): about = ''
                if van and not off and len(row) < 90: about, left = row, 8
                elif off and len(row) < 90: about = ''
                continue
            left -= 1
            if max(amounts(row)) > 1500: continue  # a season, with what that comes to a night
            if off or len(row) > 260: about = '' if off and not van else about; continue
            if not van and (not about or left < 0): continue
            # A price list seldom says "a night" on every line, but what it asks for a month or a season says so.
            if not (priced or NIGHT.search(row) or night or NIGHT.search(about)): continue
            y = max(ys) if ys else year
            if y and y < today.year - (today.month < 5): continue  # last year's list stands until the new season's is up
            if re.match(r'\W*(?:el|elavgift|elplats|elanslutning|ström|electricity|strom)\b', row, I) and max(am) < 120: continue
            q = cut(say if van else about.rstrip(' :') + ': ' + say)
            for a in am: found.setdefault(y, []).append((a, bool(FROM.search(row)), q))
    if not found: return None
    got = found[max(found)]; ps = [g[0] for g in got]; lo, hi = min(ps), max(ps)
    if lo < 80 or hi > lo * 3.5: return None  # something else is in the list: no telling what
    return {'pr': [lo, 0 if any(g[1] for g in got) else hi, max(found)], 'pq': next(g[2] for g in got if g[0] == lo)}


# ---------- what is there ----------
HAS = {
    'toilets': r'(?<!tömma )(?<!töm )(?<!tömning av )(?<!tömmning av )(?<!bärbar )(?<!offentliga )(?<!public )(?<!kem)(?<!kemisk )(?<!kemiska )\btoalett(?!-?(?:töm|kass|vatten|t?ank|papp|avfall|väsk|spad))\w*|\bwc\b|\bwc-?s\b|(?<!chemical )(?<!empty )\btoilets?\b(?! (?:empt|cass|wast|dump|disp))|sanitärgebäude|sanitäranlagen|\btoiletten',
    'shower': r'\bdusch(?!kabin i|draperi)\w*|\bshowers?\b|\bduschen\b',
    'drinking_water': r'färskvatten|dricksvatten|vattenpåfyllning|påfyllning av (?:färsk|dricks)?vatten|\bfyll(?:a|er|ning)? (?:på )?(?:färsk|dricks)?vatten\b|vattenpost|vattenkran|vattentapp|fresh ?water|drinking water|water (?:refill|tap|filling)|(?:refill|fill up)\w* (?:with |of )?(?:fresh )?water|frischwasser|trinkwasser',
    'power_supply': r'\bel-?plats|\belstolp|\bel-?uttag|\bel-?anslut|(?:med|inkl\w*\.?|tillgång till|och|eller|med (?:och|eller|/) ?utan) (?:el|ström)\b(?!-?(?:bil|cyk|spark|motor|stäng|värm))|\bel ingår|electric(?:al|ity)? (?:hook|socket|outlet|connection|point|pitch)|(?:with|incl\w*\.?|including|access to) electric|electricity (?:is )?(?:incl|avail)|stromanschl|(?:mit|inkl\w*\.?) strom',
    'sanitary_dump_station': r'latrin(?!er\b)|(?:töm\w*)[^.]{0,40}(?:latrin|toalett|toakass|kassett|svart|kem|septi)|(?:toalett|kassett|toa)\w*-?tömning|svartvatten|tömningsst|tömningspl|kem-?toa|kemtoalett|chemical (?:toilet )?(?:waste|disp)|(?:empty|dispos|dump)\w*[^.]{0,30}(?:toilet|cassette|black|latrine|septic)|(?:toilet|latrine|black ?water|cassette)\w*[^.]{0,20}(?:empty|dispos|dump)|dump(?:ing)? (?:station|point)|black ?water|chemietoil|entsorgungsst|motorhome service point|husbilstömning',
}
HAS = {k: re.compile(v, I) for k, v in HAS.items()}
HAVE = re.compile(r'servicehus|servicebyg|service ?house|service building|sanitets?(?:hus|byg|anl)|\bvi har\b|\bfinns\b|tillgång|tillgänglig|\bingår\b|erbjud|inkl|innehåll|utrusta|välutr|\bfräsch|nyrenov|\bfri(?:a|tt)?\b|we have|there (?:is|are)|access|availab|includ|offer|equipped|we provide|free\b|modern|\bfacilit|bekväm|wir haben|vorhanden|verfüg|inklusive|gemensam|shared|kostar|\d ?(?:st\b|kr\b|:-|sek)|possib|möjlig|\bkan\b|\bcan\b', I)
# A sentence that says no, is about somewhere or someone else, or lays down a rule.
NO = re.compile(r'\b(?:inga?|ingen|ingenting|kommer vi|kan vara|kan ha|may (?:be|have)|volontär|inget|ej|inte|icke|saknas?|saknar|utan|no|not|without|none|kein\w*|nicht|ohne|förbj\w*|forbidden|prohibited|stängd\w*|closed|avstäng\w*|trasig\w*|tyvärr|unfortunately|planer\w*|kommer att|will be)\b', I)
AWAY = re.compile(r'\bkm\b|\d ?m(?:eter|etres?)?\b (?:från|bort|away|from)|promenad|avstånd|\bwalk|torrdass|närmaste|nearest|nearby|i närheten|i samhället|\bi byn|in town|centrum|badplats|\bstranden\b|\bbeach|restaurang|restaurant|\bcaf|kiosk|\bpub\b|butik|\bshop|museum|bensin|\brastplats|simhall|varuhus|landbadet|\bpool|gästhamn|\bbåt|\bboat|\bhamnen|festival|idrott|sporthall|omklädning|konferens|personal|\bstaff|\bhund|\bdogs?\b|säsongs|season|leirsted|medlem|member|elbil|electric car|laddbox|laddstation|\bladd', I)
PLACE = re.compile(r'servicehus|servicebyg|service ?house|service building|sanit|facilit|bekväml|\bservice\b|på campingen|på området|campingen (?:har|erbjuder)|at the camp|vi erbjuder|we offer|\bingår|includes|included|ausstattung|husbil|ställplats|motorhome|campingplats|camping pitch', I)
HOUSE = re.compile(CABIN.pattern.replace('|boende i', ''), I)


def facilities(pages):
    got = {}
    for text in pages:
        head, left = '', 0
        for s in lines(text):
            row = re.sub(r'\s*\t[\s\t]*', ' · ', s).strip(' ·-–•✔✓'); short = len(row) < 60; left -= 1
            if short and (HOUSE.search(row) or re.search(r'varuhus', row, I)): head = ''
            elif short and PLACE.search(row): head, left = row, 12
            for x in re.split(r'(?<=[a-zåäö)]{2}[.!])\s+', row):
                if len(x) > 400 or '?' in x or HOUSE.search(x) or AWAY.search(x) or re.search(r'töm|empt', x, I) and re.search(r'\b(?:måste|skall?|must|får)\b', x, I) and NO.search(x): continue
                for k, r in HAS.items():
                    if k in got: continue
                    m = r.search(x)
                    if not m: continue
                    if NO.search(x) and not (k == 'power_supply' and re.search(r'\bmed (?:och|eller|/) ?utan|utan (?:och|eller) med|(?:med|inkl\w*\.?|with|including) (?:el|electric\w*)\b', x, I)): continue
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
             ('Husbil 445 kr/dygn exkl. el. El tillkommer med 50 kr/dygn', [445, 445, 0]), ('7 meters tomt: 8.200 kr - 141 kr per natt', None), ('Caravan / motorhome 430 SEK per night incl. electricity INF/SNF member: 387 SEK', [430, 430, 0]), ('Husvagn & husbilfrån 290 kr/natt', [290, 0, 0]), ('Ställplats 99:- inkl. el för våra julbordsgäster', None), ('Pitch with electricity\nCamping pitch for cyclist with small tent 120 SEK\nCaravan 340 SEK/night', [340, 340, 0]), ('Husbilar till salu: 956 500 kr', None), ('Priser\nStuga för 4\n450 kr', None)]
    has = lambda t: sorted((facilities([t]) or {'has': {}})['has'])
    fac = [('Servicehus med dusch och toalett.', ['shower', 'toilets']), ('Vi har tyvärr inga toaletter.', []), ('Stuga med wc och dusch finns.', []), ('Campingplats med el 300 kr', ['power_supply']),
           ('Tömning av latrin finns vid servicehuset.', ['sanitary_dump_station']), ('Möjlighet att tömma toalettkassett och fylla på färskvatten.', ['drinking_water', 'sanitary_dump_station']),
           ('Vi har idag ingen toalett eller dusch att erbjuda.', []), ('Tömmning av bärbar toalett kostar 20 kr', ['sanitary_dump_station']), ('Närmaste toalett finns 500 m från platsen.', []), ('Tyvärr kan vi inte erbjuda tömning av toalettank.', []), ('Faciliteter\nToaletter\nDuschar', ['shower', 'toilets']), ('Stugor\nDusch\nToalett', []),
           ('Alla platser med och utan el för husbil', ['power_supply']), ('Laddning av elbil finns med el från oss', []), ('Får man duscha? Finns toalett?', []), ('We have showers, toilets and a dump station.', ['sanitary_dump_station', 'shower', 'toilets'])]
    bad = [(t, w, pr(t)) for t, w in cases if pr(t) != w] + [(t, w, has(t)) for t, w in fac if has(t) != w]
    for b in bad: print('FAIL', b)
    assert not bad and pr('Priser 2026\nHusbil 250 kr/dygn', date(2027, 1, 9)) == [250, 250, 2026] and pr('Priser 2026\nHusbil 250 kr/dygn', date(2027, 6, 9)) is None
    print('onsite selftest ok', len(cases) + len(fac))


if __name__ == '__main__': selftest()
