"""Does a place's own website say that a traveller may stay the night there in their own van, caravan or tent? The words that say so are kept with
the place in base/ (tag _sq), so anybody can check later what its publication rests on (tools/publish.py). A site that is all mobile homes, chalets
or cottages to let, that has closed or is sold, or takes only people who stay the whole season, gives nothing.
Used by tools/web_check.py. Usage: python3 tools/stays.py --selftest"""
import functools, re

# The traveller's own: a tent, a caravan, a motorhome.
VEH = (r"(?:tents?|touring|tourers?|(?:touring )?caravans?|motor ?-?homes?|camper ?-?vans?|campers?|rvs?|tentes?|caravanes?|camping[- ]?cars?|autocaravanes?|vans?|fourgons?(?: aménagés?)?|zelte?n?|wohnwagen|wohnmobile?n?|reisemobile?n?|"
       r"caravan|tenda|tende|autocaravan\w*|tiendas?|caravanas?|tendas?|rulot\w*|tält|husvagn\w*|husbil\w*|telte?t?|telter|campingvogn\w*|b[ou]bil\w*|autocamper\w*|teltta\w*|telta\w*|asuntoauto\w*|asuntovaunu\w*|matkailuauto\w*|matkailuvaunu\w*|"
       r"namiot\w*|kamper(?:y|a|em|ów|ze|om|ami)?|przyczep\w*|stan(?:y|ů|u|e|ech)?|karavan\w*|obytn\w+|šotor\w*|šator\w*|avtodom\w*|prikolic\w*|kamp ?(?:kućic|prikolic)\w*|sátor\w*|sátr\w*|lakóautó\w*|lakókocsi\w*|cort(?:ul|uri|urile|urilor)?|telt(?!ház)\w*|matkaauto\w*|haagissuvila\w*|teltis|teltīm|telts|treiler\w*|kemper\w*|palapin\w*|karavān\w*|σκην\w+|τροχόσπιτ\w*|αυτοκινούμεν\w*)")
# A place to put it, a night, a price, a welcome.
SPOT = (r"(?:pitch(?:es)?|emplacements?|parcelles?|stell?plätze?n?|standplätze?n?|plätze|platz|parcelas?|parcel\w*|piazzol\w*|staanplaats\w*|plaats(?:en)?|plekken|tomt\w*|plats(?:er)?|plads(?:er)?|enhed\w*|plass(?:[ea]r)?|paik\w+|miejsc\w*|stání|míst\w*|mest\w*|mjest\w*|"
        r"parcele|hely\w*|locuri|koht\w*|viet\w*|viet[aos]s?|θέσ\w+|nuit(?:ée)?s?|nights?|nacht|nächte|übernacht\w*|notte|notti|noches?|noite|natt|netter|dygn|døgn|nat|nætter|yö\w*|vrk|vuorokau\w*|doba|dobę|noc|noči|"
        r"€|eur|£|\$|kr|sek|nok|dkk|pln|zł|kč|ft|chf|lei|welcome|bienven\w+|accueil\w*|willkommen|welkom|välkom\w+|velkom\w+|benvenut\w+|tervetul\w+|vítán\w*|accepted|allowed|bring|votre|vos|eigene[mnrs]?|eigen|egen|egna|egne|propri[ao])")
# Words that say it all by themselves.
PLAIN = re.compile(r"\b(touring (?:pitch|park|site|field)\w*|(?:camping|grass|hard ?-?standing|electric(?:al)?|tent|motorhome|caravan) pitch\w*|wohnmobil-?(?:stell)?(?:platz|plätze\w*|park|hafen)|reisemobil-?(?:stell)?(?:platz|plätze\w*|park|hafen)|"
                   r"caravan-?stellpl[aä]tze?|zelt(?:platz|plätze\w*|wiese)|touristik?(?:stell)?plätze|kurzzeitplätze|durchgangsplätze|camperplaats\w*|kampeerplaats\w*|kampeerplek\w*|toerplaats\w*|toeristische plaats\w*|piazzol[ae]|area (?:di )?sosta(?: camper)?|"
                   r"emplacements? (?:de |pour (?:le )?)?camping|emplacements? (?:nus?|libres?)|campingtomt\w*|husvagnsplats\w*|husbilsplats\w*|tältplats\w*|ställplats\w*|teltplass\w*|b[ou]bil(?:plass|parkering|oppstilling)\w*|oppstillingsplass\w*|campingenhed\w*|teltplads\w*|autocamperplads\w*|"
                   r"(?:telttu?|teltta|vaunu|matkailu(?:auto|vaunu)|asuntoauto|asuntovaunu|karavaan(?:i|ari)|caravan)-?paik\w*|parcelas? (?:de |para )?(?:camping|acampada|tienda|caravana|autocaravana)\w*|área (?:de |para )?autocaravanas|"
                   r"(?:aires?(?! (?:de |d')?(?:services?|vidange))|halte|étape|stationnement|accueil)[^.!?\n]{0,40}(?:camping[- ]cars?|campingcars?))\b", re.I)
# What is let, sold or stands there for good is nobody's own: these words go before the text is read.
LET = re.compile(rf"\bles vans\b|(?<!touring )\bcaravan(?:ning)? (?:(?:and|&) (?:camping|motorhome) )?(?:park|site|club|service)s?\b|\b(?:extra|additional|all|our|every|each|bigger) tents?\b(?! pitch)|\b(?:dogs?|cars?|pets?)(?: \w+)? per tent|\byour tent (?:comes|has|is|will be|includes)\b|"
                 # A dealer's site speaks of all the same vehicles; a season is no night.
                 r"[^.!?\n]*\b(?:acquisition|d'occasion|usat[ei]|gebrauchte?[nrs]?|neufs?|neufahrzeug\w*|tweedehands|begagnad\w*|brugte?|(?:used|second[- ]hand) (?:caravan|motorhome|campervan)s?|new (?:caravan|motorhome)s for sale)\b[^.!?\n]*|\b(?:caravane|camping-car|emplacement)s?(?: \w+){0,2} à l'année|\b(?:campingvogn|husvagn|bobil)\w* (?:sesong|säsong|sæson|helår)\w*|"
                 rf"\bemplacements?[^.!?\n]{{0,40}}? mobil[- ]?homes?|[^.!?\n]{{0,60}}\b(?:garage mort|hivernage|winterlager|einstellpl\w+|unterstellpl\w+|caravanstalling|winterstalling|vinterförvaring|vinteropbevaring|vinterlagring|rimessaggio|storage)\b[^.!?\n]*|\b(?:static|holiday|luxury|residential|seasonal|gypsy) (?:touring )?(?:caravans?|pitch\w*|homes?|tents?)|\b(?:caravans?|lodges?|homes?|tents?) (?:for|to|on) (?:sale|hire|rent|buy)|\b(?:caravan|motorhome|campervan|tent|camper)s? (?:sales|hire|rental|storage|holidays?)|"
                 rf"\b(?:bell|safari|glamping|lodge|bubble|dome|luxury|furnished|yurt|roof) ?-?tents?|\b(?:tentes?|tiendas?|tend[ae]s?|tenten)[- ](?:lodges?|safari|meublées?|équipées?|aménagées?|prêt\w*|enti[èe]rement|tout\w*|glamping|nature|bois|toilées?|bungalows?|attrezzat\w+|arredat\w+|equipad\w+)|\b(?:safari|lodge|glamping|huur|miet|schlaf|bell)-?(?:tent\w*|zelte?n?|telt\w*|tält\w*)|"
                 rf"\bmobil[- ]?homes?|\bmobile homes?|\b(?:miet|stand|dauer)-?(?:wohnwagen|caravans?|wohnmobile?|camper\w*|(?:stell)?pl[aä]tze?n?)|\bsta-?caravans?|\bstacaravans?|\bjahres(?:stell)?plätze|\bsaison(?:stell)?plätze|\b(?:jaar|seizoens?|vaste) ?(?:stand|staan)?plaats\w*|\b(?:roulottes?|caravanes?|vans?|camping-cars?|tentes?) (?:à louer|en location|bohèmes?|gitanes?)|"
                 rf"\b(?:location|louer|louez|rent|hire|huren?|huur|verhuur|vermietung|mieten|noleggi\w+|affitt\w+|alquiler\w*|uthyr\w*|hyra|udlejning|utleie|leje|lei[ae]?|prodej|wynajem|pronájem)(?: \w+){{0,3}} {VEH}|\b(?:hinterste|bungalow|chalet)s? ?tent\w*|\bshower tents?|\bevent tents?|\bparty ?(?:tent|zelt|tält|telt)\w*|\bfest(?:zelt|tält|telt)\w*", re.I)
# Closed, sold, or nothing for a night. A date in the same sentence makes it this winter's break.
OVER = re.compile(r"(?:a été|est|sera|vient d'être) vendue?\b(?! par)|définitivement fermé|fermeture définitive|fermé définitivement|cess(?:e|é|ation) (?:son |l'|d')activité|\b(?:est|sera|sont) en pause\b|(?:exclusivement|uniquement|seulement) (?:de |à |en )?(?:la )?location|(?:pas|plus|aucun|sans) d?['’ ]?emplacements? (?:nus?|pour|de camping|libres? pour)|"
                  r"permanently closed|closed permanently|closed for good|has now closed|(?:campsite|site|park|we) (?:is|are|has|have) (?:now )?(?:closed down|no longer (?:open|trading|accepting|taking|operating))|has been sold|under new use|owners[- ]only|no (?:touring|tourers|tents or caravans)\b|(?:not|don't|cannot) (?:accept|take|have|cater for|offer)(?: \w+){0,3} (?:tourers|touring|motorhomes)|"
                  r"(?:dauerhaft|endgültig|für immer) geschlossen|für (?:touristik|touristen|durchreise\w*|tagesgäste|kurzcamper)\b[^.!?\n]{0,30}geschlossen|(?:nur|ausschließlich|reiner?) (?:noch )?(?:für |an )?(?:dauercamp|dauerplätze|jahrescamp)\w*|keine? (?:touristik?|tages|kurz(?:zeit)?|durchreise|urlaubs)-?(?:camper|camping|plätze|gäste|stellplätze)\w*|betrieb (?:wurde )?eingestellt|"
                  r"(?:definitief|permanent|voorgoed) gesloten|(?:uitsluitend|alleen|enkel) (?:nog )?(?:huuracc\w*|verhuur|vaste (?:staan)?plaatsen|jaarplaatsen|seizoen(?:s?plaats|s?gast)\w*)|g[eé][eé]n (?:losse |toeristische )?(?:toeristische |kampeer|toer|losse |passanten)-?(?:plaats|plek)\w*|"
                  r"chius[oa] definitivamente|definitivamente chius[oa]|solo (?:bungalow|case mobili|stagionali)|cerrad[oa] (?:definitiva|permanente)mente|cierre definitivo|encerrad[oa] (?:definitiva|permanente)mente|"
                  r"stäng[td] för gott|permanent stängd?|har (?:lagts|lagt) ned|(?:endast|enbart|bara) (?:för )?säsongs(?:gäster|platser|campare)|inga (?:tillfälliga|korttids)\w*|permanent (?:lukket|stengt)|lukket permanent|(?:er|ble|blev) nedlagt|(?:kun|bare) (?:for )?(?:fastligg|fastcamp|sesongcamp|faste)\w*|"
                  r"lopettanut toimintansa|toiminta on (?:päättynyt|lopetettu)|suljettu pysyvästi|trwale zamknięt\w*|trvale (?:uzavřen|zavřen)\w*|kemp je zrušen", re.I)
# The pool, the shop or this weekend is not the campsite.
PART = re.compile(r"zwembad|piscin\w*|pool\b|schwimmbad|freibad|hallenbad|sauna|restaurant\w*|ristorante|café|bistro|\bbar\b|kiosk|shop\b|laden|winkel|boutique|épicerie|butik|bassäng|svømme\w*|minigolf|spielplatz|vacature|\bvrij\b|mobil-?home|\blait\b|installations?|activités|case mobili|dusk|darkness|fishing|subletting|touring f|this caravan|\bkr\b|\bfrei\b|available|disponible|beschikbaar|liber[oi]|ledig[at]?\b|fully booked|voucher|\b(?:road|bridge|route|brücke|weg)\b", re.I)
DATED = re.compile(r"\d{1,2}\. ?\d|\b\d{1,2}[./]\d|20[23]\d|\bbis\b|until|jusqu|\bfrom\b|\btill?\b|tot en met|fino al|hasta")
NOT = re.compile(rf"[^.!?\n]*\b(?:jugend-?gruppen|groups only|nur (?:für )?gruppen|ausschließlich (?:für )?gruppen|scouts? (?:groups?|only))\b[^.!?\n]*|\bg[eé][eé]n (?:\w+ )?(?:kampeer|camper|toer)plaats\w*[^.!?\n]*|\bn(?:e |')\w+ (?:pas|plus)\b[^.!?\n]{{0,60}}{VEH}[^.!?\n]*|\b(?:no|not|don't|cannot|can't|sorry|without|neither|pas de|pas d'|keine?n?|geen|inga|ingen|ikke|non|nessun\w*|sin|ei|nie|sem)\b[^.!?\n]{{0,25}}(?<![\w-]){VEH}(?![\w-])[^.!?\n]*|\b(?:ohne|zonder|sans|utan|uden|uten|senza) (?:eigene?[nrs]?|eigen|votre|egen|eget|propri[ao]) {VEH}[^.!?\n]*|(?<![\w-]){VEH}(?: \w+){{0,5}} (?:ikke|inte|ikkje) plass?\b[^.!?\n]*|(?<![\w-]){VEH}(?: \w+){{0,3}} (?:interdit\w*|verboten|nicht (?:erlaubt|gestattet|möglich)|not (?:allowed|permitted|accepted)|niet toegestaan|non ammess\w+|no (?:admitid|permitid)\w+)[^.!?\n]*", re.I)


# "van" is a small word in Dutch: a vehicle only after such a word as English, French, Spanish or Italian put before one, in a sentence that has no Dutch in it.
DUTCH = re.compile(r"\b(?:het|een|zijn|voor|onze?|uw|wij|jullie|naar|bij|door|deze|dat|niet|ook|uit|aan|wordt|kunt|geen|ruime|welkom|harte|met|eigen|gasten|plaats\w*)\b|\bvan (?:de|den|der|\d+)\b", re.I)
AVAN = re.compile(r"(?:^|[,/&+(]|\b(?:an?|your|own|the|per|and|or|one|each|votre|un|en|ou|et|le|mon|son|tu|su|una|il|dem|im|eigenen|with|camper|motor|for|pour|tente|caravane|car|fourgon)) ?$", re.I)
TENT = re.compile(r"(?:tents?|tentes?|zelte?n?|tend[ae]s?|tiendas?|tält|telte?t?|telter|telt(?!ház)\w*|telta\w*|teltt\w*|namiot\w*|stan(?:y|ů|u|e|ech)?|šotor\w*|šator\w*|sát\w*|cort(?:ul|uri|urile|urilor)?|σκην\w+)", re.I)
WORD = re.compile(r"[^\W\d_][\w'-]*|[€£$]|\w+")
own, spot = (functools.lru_cache(None)(lambda w, r=re.compile(x, re.I): bool(r.fullmatch(w))) for x in (VEH, SPOT))


def near(x):
    """The kinds of tent and vehicle a sentence names within eight words of a pitch, a night, a price or a welcome."""
    nl = DUTCH.search(x); x = re.sub(r"\bvan\b", lambda m: " " if nl or not AVAN.search(x[max(0, m.start() - 12):m.start()]) else m[0], x, flags=re.I)
    ws = WORD.findall(re.sub(r"\b(camping|camper|motor|touring|kamp) (car|van|home|caravan|kućic|prikolic)", r"\1-\2", x, flags=re.I)); at = [i for i, w in enumerate(ws) if spot(w)]
    return {w[:5].lower() for i, w in enumerate(ws) if own(w) and any(abs(i - j) <= 8 and i != j for j in at)}


def tents(quote):
    """Do these words speak of nothing but tents?"""
    kinds = near(quote); return all(map(TENT.match, [w for w in WORD.findall(quote) if own(w)] or ['-'])) and not re.search(r"wohnmobil|reisemobil|husvagn|husbil|ställpl|bobil|campingvogn|autocamper|camper|caravan|vaunu|matkailuauto|autocaravan|camping[- ]?car|motorhome|emplacements? (?:nus?|libres?|camping)|piazzol|parcel|hard ?-?standing|electric|egen vogn", quote, re.I) and bool(kinds or re.search(r"\b(?:zelt|tält|telt|tent pitch)", quote, re.I))


def over(text):
    """The words that say it has closed, is sold, or takes nobody for a night with their own van or tent, or ''."""
    text = text.replace('’', "'")[:600_000]
    for m in OVER.finditer(text):
        a = max(text.rfind(c, 0, m.start()) for c in '.!?\n') + 1; x = text[a:m.end() + 60].split('\n')[0]
        if not DATED.search(x) and not PART.search(x): return re.sub(r'\s+', ' ', x).strip()[:160]
    return ''


def stays(text):
    """The words that say a traveller's own van, caravan or tent may stay here: of all sentences that do, the one that names most of them. '' when none does, or when it is over()."""
    text = text.replace('’', "'")[:600_000]; best = (0, '')
    if over(text): return ''
    for x in dict.fromkeys(re.split(r'\n|(?<=[.!?])(?<!ca\.)(?<!max\.)(?<!pers\.)(?<!inkl\.)(?<!incl\.) ', text)):
        if len(x) > 1500 or not any(map(own, WORD.findall(x))) and not PLAIN.search(x): continue
        x = NOT.sub(' ', LET.sub(' — ', re.sub(r'\s+', ' ', x).strip())); found = PLAIN.search(x); kinds = near(x); n = len(kinds) + 1.5 * bool(found) - 0.5 * tents(x)
        if n > best[0]:
            i = found.start() if found else next(m.start() for m in WORD.finditer(x) if own(m[0]) or own(m[0] + '-car'))
            best = n, x[max(0, i - 70):i + 90].strip()
    return best[1]


def selftest():
    yes = ["Avec votre tente, caravane, camping-car ou van.", "En tente, en caravane, en camping-car, en chalet, ou encore en mobil-home : accueil toute l'année", "47 emplacements avec électricité pour tentes, caravanes et campings-cars.", "Aire de stationnement pour camping-cars",
           "Übernachten könnt ihr im eigenen Wohnwagen, Wohnmobil, Zelt oder in einem unserer Tipis.", "Wohnmobile / Wohnwagen: Stellplätze. Dauerstellplätze auf Anfrage", "Der Campingplatz ist bis zum 21.03.2027 für touristische Übernachtungen geschlossen. Zeltplätze am Wald.", "Vom Ein-Mann-Zelt bis zum Wohnwagen, jeder ist willkommen",
           "Touring pitches from £25. Static caravans for sale.", "Motorhomes and campervans welcome", "Une nuit en van", "Pladsen har plads til ca. 20 autocampere.", "Pitches for your van", "Tents £12 per night", "Kampeerplaatsen met stroom. Ook stacaravans te huur.", "Piazzole ombreggiate", "Parcelas para tiendas y caravanas", "Campingtomter med el", "Husbil 250 kr", "Bobiler er velkommen", "Me tilbyr hytter, leilegheiter og 140 plassar for bubilar, campingvogner og telt.", "Teltpladser ved stranden",
           "Telttapaikat rannalla", "Pole namiotowe, kamper 40 zł", "Karavan 200 Kč za noc", "Šator, kamp prikolica: cijena po noć 5 €", "Tentes, caravanes : nos emplacements. Locations de mobil-homes."]
    no = ["Le camping propose des locations de mobil-homes. Nombre d'emplacements : 406", "Domaine Larlapean : exclusivement la location de chalets, accueil des camping-cars impossible", "Le Bois du Barde a été vendu. Emplacements pour tentes.", "Cette saison, Cablanc sera en pause. Tentes et caravanes bienvenues.",
          "Tente Lodge 4 personnes, 80 € par nuit", "Der Platz hat für Touristik geschlossen. Zeltplätze.", "Nur Dauercamper. Wohnwagen Stellplatz.", "Dauerstellplätze frei", "Aire de services pour camping-cars. Borne gratuite : vidange, eau, électricité.", "Static caravans for sale and hire, 11 months a year", "Sorry, we do not take touring caravans, motorhomes or tents.", "Holiday homes for sale. No touring.",
          "Safari tents from £90 per night", "Bell tents and pods, £80 per night", "Uitsluitend verhuur van chalets", "Stacaravans te koop", "This campsite is permanently closed. Pitches for tents.", "Vermietung von Wohnwagen", "Location de caravanes", "Bienvenue dans notre camping 4 étoiles à Les Vans", "Nous n'avons pas sur le camping d'emplacement camping-car, caravane ou tente.", "Garage mort pour caravane 25 € par mois", "Acheter un emplacement de camping pour mobil-home", "Nuit roulotte, jusqu'à 5 personnes", "Les tentes sont interdites sur les emplacements",
          "Alle kamers zijn voorzien van eigen sanitair.", "U bent van harte welkom op onze camping", "Bezoek zwembad door gasten van huurder: € 4,00", "welkom@kamperenopdeheuvelrug.nl", "Vanaf januari 2027 verhuren wij géén losse kampeerplaatsen meer", "Così teltház esetén helyek", "Welcome to Manor Caravan Park", "Option to pitch extra tents", "Belegt werden kann der Zeltplatz von Kinder- und Jugendgruppen", "Special prices: seasonal touring pitches", "Guide dogs are welcome in all tents", "10 camper usati con 5.000 € di sconto", "Vogner og bobiler har vi dessverre ikke plass til på gjesteparkeringen", "Erleben Sie auch ohne eigenen Wohnwagen Camping auf unserem Platz"]
    for s in yes: assert stays(s), s
    assert over('Le Bois du Barde a été vendu.') and not over('Geschlossen für Touristen bis 21.03.2027') and not over('Tentes et caravanes')
    assert tents(stays('Six pitches for tents only')) and tents('Teltpladser ved stranden') and not tents(stays('Tent £9 per night\nCaravan £15 per night')) and not tents('Piazzole ombreggiate') and not tents('Kampeerplaatsen met stroom')
    assert not over('Helaas is ons zwembad voorgoed gesloten') and not over('Er is geen kampeerplaats meer vrij') and over('Wij hebben geen toeristische plaatsen')
    for s in no: assert not stays(s), (s, stays(s))
    print('stays: self-test passes', len(yes) + len(no))


if __name__ == '__main__': selftest()
