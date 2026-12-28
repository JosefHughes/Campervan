"""Does a place's own website say that a traveller may stay the night there in their own van, caravan or tent? The words that say so are kept with
the place in base/ (tag _sq), so anybody can check later what its publication rests on (tools/publish.py). A site that is all mobile homes, chalets
or cottages to let, that has closed or is sold, or takes only people who stay the whole season, gives nothing.
Used by tools/web_check.py. Usage: python3 tools/stays.py --selftest"""
import re

# The traveller's own: a tent, a caravan, a motorhome.
VEH = (r"(?:tents?|touring|tourers?|(?:touring )?caravans?|motor ?-?homes?|camper ?-?vans?|campers?|rvs?|tentes?|caravanes?|camping[- ]?cars?|autocaravanes?|vans?|fourgons?(?: aménagés?)?|zelte?n?|wohnwagen|wohnmobile?n?|reisemobile?n?|"
       r"caravan|tenda|tende|roulottes?|autocaravan\w*|tiendas?|caravanas?|tendas?|rulot\w*|tält|husvagn\w*|husbil\w*|telte?t?|telter|campingvogn\w*|bobil\w*|autocamper\w*|teltta\w*|telta\w*|asuntoauto\w*|asuntovaunu\w*|matkailuauto\w*|matkailuvaunu\w*|"
       r"namiot\w*|kamper\w*|przyczep\w*|stan(?:y|ů|u|e|ech)?|karavan\w*|obytn\w+|šotor\w*|šator\w*|avtodom\w*|prikolic\w*|kamp ?(?:kućic|prikolic)\w*|sátor\w*|sátr\w*|lakóautó\w*|lakókocsi\w*|cort\w*|telt\w*|matkaauto\w*|haagissuvila\w*|teltis|teltīm|telts|treiler\w*|kemper\w*|palapin\w*|karavān\w*|σκην\w+|τροχόσπιτ\w*|αυτοκινούμεν\w*)")
# A place to put it, a night, a price, a welcome.
SPOT = (r"(?:pitch(?:es)?|emplacements?|parcelles?|stell?plätze?n?|standplätze?n?|plätze|platz|parcelas?|parcel\w*|piazzol\w*|staanplaats\w*|plaats(?:en)?|plekken|tomt\w*|plats(?:er)?|plads(?:er)?|enhed\w*|plass(?:er)?|paik\w+|miejsc\w*|stání|míst\w*|mest\w*|mjest\w*|"
        r"parcele|hely\w*|locuri|koht\w*|viet\w*|viet[aos]s?|θέσ\w+|nuit(?:ée)?s?|nights?|nacht|nächte|übernacht\w*|notte|notti|noches?|noite|natt|netter|dygn|døgn|nat|nætter|yö\w*|vrk|vuorokau\w*|doba|dobę|noc|noči|day|jour|tag|dag|giorno|día|per|pro|par|"
        r"€|eur|£|\$|kr|sek|nok|dkk|pln|zł|kč|ft|chf|lei|welcome|bienven\w+|accueil\w*|willkommen|welkom|välkom\w+|velkom\w+|benvenut\w+|tervetul\w+|vítán\w*|accepted|allowed|bring|own|votre|vos|eigene[mnrs]?|eigen|egen|egna|egne|propri[ao])")
# Words that say it all by themselves.
PLAIN = re.compile(r"\b(touring (?:pitch|park|site|field)\w*|(?:camping|grass|hard ?-?standing|electric(?:al)?|tent|motorhome|caravan) pitch\w*|wohnmobil-?(?:stell)?(?:platz|plätze\w*|park|hafen)|reisemobil-?(?:stell)?(?:platz|plätze\w*|park|hafen)|"
                   r"caravan-?stellpl[aä]tze?|zelt(?:platz|plätze\w*|wiese)|touristik?(?:stell)?plätze|kurzzeitplätze|durchgangsplätze|camperplaats\w*|kampeerplaats\w*|kampeerplek\w*|toerplaats\w*|toeristische plaats\w*|piazzol[ae]|area (?:di )?sosta(?: camper)?|"
                   r"campingtomt\w*|husvagnsplats\w*|husbilsplats\w*|tältplats\w*|ställplats\w*|teltplass\w*|bobil(?:plass|parkering|oppstilling)\w*|oppstillingsplass\w*|campingenhed\w*|teltplads\w*|autocamperplads\w*|"
                   r"(?:telttu?|teltta|vaunu|matkailu(?:auto|vaunu)|asuntoauto|asuntovaunu|karavaan(?:i|ari)|caravan)-?paik\w*|parcelas? (?:de |para )?(?:camping|acampada|tienda|caravana|autocaravana)\w*|área (?:de |para )?autocaravanas|"
                   r"(?:aires?(?! (?:de |d')?(?:services?|vidange))|halte|étape|stationnement|accueil)[^.!?\n]{0,40}(?:camping[- ]cars?|campingcars?))\b", re.I)
NEAR = re.compile(rf"(?<![\w-]){VEH}(?![\w-])(?:(?![.!?] )[^\n]){{0,70}}?(?<![\w-]){SPOT}(?!\w)|(?<!\w){SPOT}(?!\w)(?:(?![.!?] )[^\n]){{0,70}}?(?<![\w-]){VEH}(?![\w-])", re.I)
# What is let, sold or stands there for good is nobody's own: these words go before the text is read.
LET = re.compile(rf"\b(?:static|holiday|luxury|residential|seasonal|gypsy) (?:caravans?|pitch\w*|homes?|tents?)|\b(?:caravans?|lodges?|homes?|tents?) (?:for|to|on) (?:sale|hire|rent|buy)|\b(?:caravan|motorhome|campervan|tent|camper)s? (?:sales|hire|rental|storage|holidays?)|"
                 rf"\b(?:bell|safari|glamping|lodge|bubble|dome|luxury|furnished|yurt|roof) ?-?tents?|\b(?:tentes?|tiendas?|tend[ae]s?|tenten)[- ](?:lodges?|safari|meublées?|équipées?|aménagées?|prêt\w*|glamping|nature|bois|toilées?|bungalows?|attrezzat\w+|arredat\w+|equipad\w+)|\b(?:safari|lodge|glamping|huur|miet|schlaf|bell)-?(?:tent\w*|zelte?n?|telt\w*|tält\w*)|"
                 rf"\bmobil[- ]?homes?|\bmobile homes?|\b(?:miet|stand|dauer)-?(?:wohnwagen|caravans?|wohnmobile?|camper\w*|(?:stell)?pl[aä]tze?n?)|\bsta-?caravans?|\bstacaravans?|\bjahres(?:stell)?plätze|\bsaison(?:stell)?plätze|\b(?:jaar|seizoens?|vaste) ?(?:stand|staan)?plaats\w*|\b(?:roulottes?|caravanes?|vans?|camping-cars?|tentes?) (?:à louer|en location|bohèmes?|gitanes?)|"
                 rf"\b(?:location|louer|louez|rent|hire|huren?|huur|verhuur|vermietung|mieten|noleggi\w+|affitt\w+|alquiler\w*|uthyr\w*|hyra|udlejning|utleie|leje|lei[ae]?|prodej|wynajem|pronájem)(?: \w+){{0,3}} {VEH}|\b(?:hinterste|bungalow|chalet)s? ?tent\w*|\bshower tents?|\bevent tents?|\bparty ?(?:tent|zelt|tält|telt)\w*|\bfest(?:zelt|tält|telt)\w*", re.I)
# Closed, sold, or nothing for a night. A date in the same sentence makes it this winter's break.
OVER = re.compile(r"(?:a été|est|sera|vient d'être) vendue?\b(?! par)|définitivement fermé|fermeture définitive|fermé définitivement|cess(?:e|é|ation) (?:son |l'|d')activité|\b(?:est|sera|sont) en pause\b|(?:exclusivement|uniquement|seulement) (?:de |à |en )?(?:la )?location|(?:pas|plus|aucun|sans) d?['’ ]?emplacements? (?:nus?|pour|de camping|libres? pour)|"
                  r"permanently closed|closed permanently|closed for good|has now closed|(?:campsite|site|park|we) (?:is|are|has|have) (?:now )?(?:closed down|no longer (?:open|trading|accepting|taking|operating))|has been sold|under new use|owners[- ]only|no (?:touring|tourers|tents or caravans)\b|(?:not|don't|cannot) (?:accept|take|have|cater for|offer)(?: \w+){0,3} (?:tourers|touring|motorhomes)|"
                  r"(?:dauerhaft|endgültig|für immer) geschlossen|für (?:touristik|touristen|durchreise\w*|tagesgäste|kurzcamper)\b[^.!?\n]{0,30}geschlossen|(?:nur|ausschließlich|reiner?) (?:noch )?(?:für |an )?(?:dauercamp|dauerplätze|jahrescamp)\w*|keine? (?:touristik?|tages|kurz(?:zeit)?|durchreise|urlaubs)-?(?:camper|camping|plätze|gäste|stellplätze)\w*|betrieb (?:wurde )?eingestellt|"
                  r"(?:definitief|permanent|voorgoed) gesloten|(?:uitsluitend|alleen|enkel) (?:nog )?(?:huuracc\w*|verhuur|vaste (?:staan)?plaatsen|jaarplaatsen|seizoen\w*)|geen (?:toeristische|kampeer|toer|losse|passanten) ?-?(?:plaats|plek)\w*|"
                  r"chius[oa] definitivamente|definitivamente chius[oa]|solo (?:bungalow|case mobili|stagionali)|cerrad[oa] (?:definitiva|permanente)mente|cierre definitivo|encerrad[oa] (?:definitiva|permanente)mente|"
                  r"stäng[td] för gott|permanent stängd?|har (?:lagts|lagt) ned|(?:endast|enbart|bara) (?:för )?säsongs(?:gäster|platser|campare)|inga (?:tillfälliga|korttids)\w*|permanent (?:lukket|stengt)|lukket permanent|(?:er|ble|blev) nedlagt|(?:kun|bare) (?:for )?(?:fastligg|fastcamp|sesongcamp|faste)\w*|"
                  r"lopettanut toimintansa|toiminta on (?:päättynyt|lopetettu)|suljettu pysyvästi|trwale zamknięt\w*|trvale (?:uzavřen|zavřen)\w*|kemp je zrušen", re.I)
DATED = re.compile(r"\d{1,2}\. ?\d|\b\d{1,2}[./]\d|20[23]\d|\bbis\b|until|jusqu|\bfrom\b|\btill?\b|tot en met|fino al|hasta")
NOT = re.compile(rf"[^.!?\n]*\b(?:no|not|don't|cannot|can't|sorry|without|neither|pas de|pas d'|keine?n?|geen|inga|ingen|ikke|non|nessun\w*|sin|ei|nie|sem)\b[^.!?\n]{{0,25}}(?<![\w-]){VEH}(?![\w-])[^.!?\n]*", re.I)


def stays(text, kind='camp'):
    """The words that say a traveller's own van, caravan or tent may stay here, or ''. kind 'mh': a page about a place for motorhomes, named so."""
    t = re.sub(r'[ \t\r\xa0]+', ' ', text.replace('’', "'"))
    if any(not DATED.search(s) for m in OVER.finditer(t) for s in [t[max(t.rfind(c, 0, m.start()) for c in '.!?\n') + 1:m.end() + 60].split('\n')[0]]): return ''
    t = NOT.sub(' ', LET.sub(' — ', t)); found = PLAIN.search(t) or NEAR.search(t)
    if not found: return ''
    a, b = found.span(); a, b = max(t.rfind('\n', 0, a) + 1, a - 50), min((t.find('\n', b) + 1 or len(t) + 1) - 1, b + 50)
    return t[a:b].strip()[:160]


def selftest():
    yes = ["Avec votre tente, caravane, camping-car ou van.", "En tente, en caravane, en camping-car, en chalet, ou encore en mobil-home : accueil toute l'année", "47 emplacements avec électricité pour tentes, caravanes et campings-cars.", "Aire de stationnement pour camping-cars",
           "Übernachten könnt ihr im eigenen Wohnwagen, Wohnmobil, Zelt oder in einem unserer Tipis.", "Wohnmobile / Wohnwagen: Stellplätze. Dauerstellplätze auf Anfrage", "Der Campingplatz ist bis zum 21.03.2027 für touristische Übernachtungen geschlossen. Zeltplätze am Wald.", "Vom Ein-Mann-Zelt bis zum Wohnwagen, jeder ist willkommen",
           "Touring pitches from £25. Static caravans for sale.", "Motorhomes and campervans welcome", "Tents £12 per night", "Kampeerplaatsen met stroom. Ook stacaravans te huur.", "Piazzole ombreggiate", "Parcelas para tiendas y caravanas", "Campingtomter med el", "Husbil 250 kr", "Bobiler er velkommen", "Teltpladser ved stranden",
           "Telttapaikat rannalla", "Pole namiotowe, kamper 40 zł", "Karavan 200 Kč za noc", "Šator, kamp prikolica: cijena po noć 5 €", "Tentes, caravanes : nos emplacements. Locations de mobil-homes."]
    no = ["Le camping propose des locations de mobil-homes. Nombre d'emplacements : 406", "Domaine Larlapean : exclusivement la location de chalets, accueil des camping-cars impossible", "Le Bois du Barde a été vendu. Emplacements pour tentes.", "Cette saison, Cablanc sera en pause. Tentes et caravanes bienvenues.",
          "Tente Lodge 4 personnes, 80 € par nuit", "Der Platz hat für Touristik geschlossen. Zeltplätze.", "Nur Dauercamper. Wohnwagen Stellplatz.", "Dauerstellplätze frei", "Aire de services pour camping-cars. Borne gratuite : vidange, eau, électricité.", "Static caravans for sale and hire, 11 months a year", "Sorry, we do not take touring caravans, motorhomes or tents.", "Holiday homes for sale. No touring.",
          "Safari tents from £90 per night", "Bell tents and pods, £80 per night", "Uitsluitend verhuur van chalets", "Stacaravans te koop", "This campsite is permanently closed. Pitches for tents.", "Vermietung von Wohnwagen", "Location de caravanes"]
    for s in yes: assert stays(s), s
    for s in no: assert not stays(s), (s, stays(s))
    print('stays: self-test passes', len(yes) + len(no))


if __name__ == '__main__': selftest()
