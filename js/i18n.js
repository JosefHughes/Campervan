// Swedish interface without touching the app code: rendered text and a few attributes are swapped
// through a phrase table. Numbers are matched as "#" and put back in order. Missing phrases stay English.
// Language: Settings > Language, else the phone's language.
(() => {
  let pick = 'auto';
  try { pick = JSON.parse(localStorage.getItem('roamquest.v2') || '{}').settings?.lang || 'auto'; } catch (e) {}
  const lang = pick === 'auto' ? (/^sv/i.test(navigator.language || '') ? 'sv' : 'en') : pick;
  window.RQLang = {lang, pick};
  if (lang !== 'sv') return;
  document.documentElement.lang = 'sv';
  const SV = {
    // navigation and header
    'Map': 'Karta', 'Quests': 'Uppdrag', 'Journal': 'Dagbok', 'Van': 'Bilen', 'Me': 'Jag', 'Roamquest': 'Roamquest',
    'Level #': 'Nivå #', 'Coins': 'Mynt', '# coins': '# mynt', 'Your level and XP': 'Din nivå och XP',
    'Sleep spots near here': 'Sovplatser i närheten', 'Check in': 'Checka in', 'Show my location': 'Visa min position',
    'Chase the sun': 'Jaga solen', 'Plan a route': 'Planera rutt', 'Help on the road': 'Hjälp på vägen', 'Add a spot that is missing from the map': 'Lägg till en plats som saknas på kartan',
    'Explorer view: fog of war': 'Upptäckarläge: krigsdimma', 'Top spots only': 'Bara toppställen', 'Sleep': 'Sova', 'Water and dump': 'Vatten och tömning',
    'Toilets': 'Toaletter', 'Fuel and EV': 'Bränsle och laddning', 'Views': 'Utsikter', 'Sauna and laundry': 'Bastu och tvätt', 'What to show': 'Vad som visas',
    'Map of places to sleep, water, toilets and more': 'Karta med sovplatser, vatten, toaletter med mera', 'Toggle attribution': 'Visa källor',
    // onboarding
    'Find a good place to sleep tonight, and turn every road into a level.': 'Hitta en bra plats att sova på i kväll, och gör varje väg till en ny nivå.',
    'Your traveller name': 'Ditt resenärsnamn', 'Traveller': 'Resenär', 'Start exploring': 'Börja utforska', 'See a sample trip': 'Visa en exempelresa',
    'The sample adds a three-week trip from the Swedish west coast to Lapland so you can see the game side. You can clear it any time.': 'Exemplet lägger till en treveckorsresa från västkusten till Lappland så att du ser spelets sida. Du kan rensa den när som helst.',
    'Sample trip loaded': 'Exempelresa inläst', 'Fog of war is on. Clear it any time in Me > Reset, or open the Journal.': 'Krigsdimman är på. Rensa den under Jag > Återställ, eller öppna dagboken.',
    'Check in each night. Your journal, map and XP build themselves.': 'Checka in varje kväll. Dagbok, karta och XP bygger sig själva.',
    'Check in where you sleep tonight. Roamquest turns it into a journal, a travel map and XP.': 'Checka in där du sover i kväll. Roamquest gör det till en dagbok, en reskarta och XP.',
    'Find sleep spots near me': 'Hitta sovplatser nära mig', 'Large text, no game': 'Stor text, inget spel', 'Just browse the map': 'Titta på kartan', 
    'Free, no sign-up. Your name, van and trips stay on this phone until you share a check.': 'Gratis, utan konto. Ditt namn, din bil och dina resor stannar i telefonen tills du delar en kontroll.',
    'Invite a friend': 'Bjud in en vän', 'Share invite link': 'Dela inbjudningslänk', 'Invite link copied': 'Inbjudningslänk kopierad', 'Welcome to the convoy': 'Välkommen till konvojen',
    'Check your first spot and you and your friend both get # coins.': 'Kontrollera din första plats så får du och din vän # mynt var.',
    'When a friend joins through your link and checks their first spot, you both get # coins and the Convoy badge.': 'När en vän går med via din länk och kontrollerar sin första plats får ni båda # mynt och märket Konvoj.',
    'Founding Roamer': 'Grundare', 'You are one of the first # travellers keeping this map honest.': 'Du är en av de första # resenärerna som håller kartan ärlig.',
    'One of the first # travellers to check a spot': 'En av de första # resenärerna som kontrollerade en plats', 'Convoy': 'Konvoj', 'Bring a friend who checks a spot, or join through a friend': 'Ta med en vän som kontrollerar en plats, eller gå med via en vän',
    'Few fresh checks around here, so this one earns double: +# XP.': 'Få färska kontroller här omkring, så den här ger dubbelt: +# XP.', 'Earns +# XP.': 'Ger +# XP.',
    'You verified it recently, so this one earns +# XP.': 'Du kontrollerade den nyligen, så den här ger +# XP.', 'Two taps below help the next van.': 'Två tryck här nedanför hjälper nästa husbil.',
    'Tap "Sleep spots near here" to find tonight\'s spot. Free, no sign-up.': 'Tryck på "Sovplatser i närheten" för att hitta kvällens plats. Gratis, utan konto.',
    'Storm warning: gusts up to # m/s in the next two days. Pick a sheltered spot, park nose into the wind, and keep the awning and roof closed.': 'Stormvarning: byar upp till # m/s de närmaste två dygnen. Välj en skyddad plats, parkera med fronten mot vinden och håll markis och tak stängda.',
    'LPG refill': 'Gasol (LPG)', 'Dump station': 'Tömningsstation', 'Drinking water': 'Dricksvatten', 'Toilet': 'Toalett', 'Fuel': 'Bränsle', 'EV charging': 'Elbilsladdning', 'Viewpoint': 'Utsiktsplats', 'Rest stop': 'Rastplats', 'Laundry': 'Tvätt',
    'Share with family': 'Dela med familjen', 'Anyone with the link sees your nights on a map. It updates when you share a new link.': 'Alla med länken ser dina nätter på en karta. Den uppdateras när du delar en ny länk.',
    'Trip link copied': 'Reselänk kopierad', 'This trip link is broken': 'Reselänken fungerar inte', 'Latest stop first.': 'Senaste stoppet först.', 'Start your own trip': 'Starta din egen resa',
    'Shared from Roamquest, the free campervan app.': 'Delad från Roamquest, den gratis husbilsappen.',
    'Mobile signal here?': 'Mobiltäckning här?', 'None': 'Ingen', 'Weak': 'Svag', 'Good, can stream': 'Bra, går att streama', 'Network, e.g. Telia, Telenor, Elisa (optional)': 'Operatör, t.ex. Telia, Tele2, Telenor (valfritt)',
    'Report': 'Anmäl', 'Report this pin': 'Anmäl nålen', 'Reported': 'Anmäld', 'Hidden for you. Posts reported by several travellers are removed for everyone.': 'Dold för dig. Inlägg som anmäls av flera resenärer tas bort för alla.',
    '# travellers followed your checks': '# resenärer följde dina kontroller', '# traveller followed your checks': '# resenär följde dina kontroller', 'They used and checked spots after you did.': 'De använde och kontrollerade platser efter dig.',
    'They checked spots after you did. That is how the map stays honest.': 'De kontrollerade platser efter dig. Så håller vi kartan ärlig.',
    'Trip card': 'Resekort', 'Trip card saved': 'Resekort sparat',
    'Check road status': 'Kolla vägläget', 'Usually closed for winter right now': 'Brukar vara vinterstängd just nu', 'Usually closes for winter next month': 'Brukar vinterstänga nästa månad', 'Closes for winter': 'Vinterstängd',
    // game words
    'Parking Lot Dreamer': 'Parkeringsdrömmare', 'Weekend Warrior': 'Helgkrigare', 'Road Rookie': 'Vägnybörjare', 'Van Dweller': 'Vanlever', 'Spot Scout': 'Platsspanare', 'Trusted Local': 'Pålitlig lokalkännare',
    'Full-Time Nomad': 'Heltidsnomad', 'Trailblazer': 'Stigfinnare', 'Road Legend': 'Väglegend', 'Mythic Wanderer': 'Mytisk vandrare',
    'First Night Out': 'Första natten', 'First Report': 'Första rapporten', 'Pathfinder': 'Vägvisare', 'Mapmaker': 'Kartmakare', 'Three Kingdoms': 'Tre kungariken', 'Thousand Km Club': 'Tusenkilometersklubben',
    'Long Hauler': 'Långfärdare', 'Month on Wheels': 'En månad på hjul', 'Full-Timer': 'Heltidare', 'Wild Sleeper': 'Fri sovare', 'Cartographer': 'Kartograf', 'Fog Slayer': 'Dimdräpare', 'Week on the Road': 'En vecka på vägen',
    'Arctic Circle': 'Polcirkeln', 'Top of Europe': 'Europas topp', 'Tourist Route Rider': 'Turistvägsåkare', 'Quest Starter': 'Uppdragsstartare', 'Questmaster': 'Uppdragsmästare', 'Storyteller': 'Berättare', 'Shutterbug': 'Fotograf',
    'Thrifty Nomad': 'Sparsam nomad', 'Mission Runner': 'Uppdragslöpare', 'Verify # spots': 'Kontrollera # platser', 'Add a missing spot': 'Lägg till en plats som saknas', 'Add # missing spots': 'Lägg till # saknade platser',
    'Drive # km': 'Kör # km', 'Spend # nights on the road': 'Tillbringa # nätter på vägen', 'Complete a quest': 'Klara ett uppdrag', 'Complete # quests': 'Klara # uppdrag', 'Finish # weekly missions': 'Klara # veckouppdrag',
    'Sleep in Sweden, Norway and Finland': 'Sov i Sverige, Norge och Finland', 'Reach # Norwegian tourist routes': 'Nå # norska turistvägar', 'Average under budget over #+ days': 'Under budget i snitt över #+ dagar',
    'Level # · Van Dweller · # XP to level #': 'Nivå # · Vanlever · # XP till nivå #',
    'Install Roamquest': 'Installera Roamquest', 'Install app': 'Installera appen',
    'Add it to your home screen for full-screen use and offline maps of places you have browsed.': 'Lägg den på hemskärmen för helskärm och offlinekarta över platser du har tittat på.',
    '# sleep spots': '# sovplatser', ', # water points and # toilets across Europe.': ', # vattenposter och # toaletter i hela Europa.', 'Verify spots': 'Kontrollera platser',
    'you visit to keep the map fresh and earn XP.': 'du besöker för att hålla kartan färsk och tjäna XP.', 'Check in each night': 'Checka in varje kväll',
    'to build your journal, clear the fog and finish quests.': 'för att bygga din dagbok, skingra dimman och klara uppdrag.', "Your van's name": 'Bilens namn',
    'Sweden · # km from map centre': 'Sverige · # km från kartans mitt', 'Norway · # km from map centre': 'Norge · # km från kartans mitt', 'Finland · # km from map centre': 'Finland · # km från kartans mitt',
    'Denmark · # km from map centre': 'Danmark · # km från kartans mitt', 'Sweden · # m from map centre': 'Sverige · # m från kartans mitt', 'Norway · # m from map centre': 'Norge · # m från kartans mitt',
    // place types and facts
    'Campsite': 'Camping', 'Motorhome parking': 'Ställplats', 'Campsite · free': 'Camping · gratis', 'Campsite · paid': 'Camping · betald', 'Motorhome parking · free': 'Ställplats · gratis',
    'Unnamed motorhome parking': 'Namnlös ställplats', 'Free or wild spot': 'Gratis eller fri plats', 'Water': 'Vatten', 'Dump': 'Tömning', 'Showers': 'Duschar', 'Power': 'El',
    'Bins': 'Sopkärl', 'Wi-Fi': 'Wi-Fi', 'Dogs OK': 'Hundar OK', 'Motorhomes OK': 'Husbilar OK', 'Free': 'Gratis', 'Paid': 'Betald', 'Top spots': 'Toppställen', 'Website': 'Webbplats',
    'Overnight allowed': 'Övernattning tillåten', 'Day parking only': 'Bara dagparkering', 'Overnight unknown': 'Övernattning okänd', 'Not checked yet': 'Inte kontrollerad än',
    'Checked today': 'Kontrollerad i dag', 'Checked yesterday': 'Kontrollerad i går', 'Checked # days ago': 'Kontrollerad för # dagar sedan', 'Checked # months ago': 'Kontrollerad för # månader sedan',
    'Last checked # months ago': 'Senast kontrollerad för # månader sedan', 'Last checked # years ago': 'Senast kontrollerad för # år sedan',
    'No details yet. Be the first to verify it.': 'Inga detaljer än. Bli först att kontrollera den.', 'Roamquest score: better than #% of spots': 'Roamquest-betyg: bättre än #% av platserna',
    'Navigate': 'Navigera', 'Sleep here': 'Sov här', 'Verify': 'Kontrollera', 'Save': 'Spara', 'Saved': 'Sparad', 'Been here today?': 'Varit här i dag?', 'Still good': 'Fortfarande bra',
    'Something changed': 'Något har ändrats', 'No overnight or closed': 'Ingen övernattning eller stängt', 'Emergency:': 'Nödläge:', 'Share this spot': 'Dela platsen',
    'Source: OpenStreetMap contributors via Overture Maps, November #. Is something wrong? Verify it.': 'Källa: OpenStreetMap-bidragsgivare via Overture Maps, november #. Stämmer något inte? Kontrollera det.',
    'Added by you': 'Tillagd av dig', 'Part of': 'Del av', 'Quest landmark': 'Uppdragsmål', 'Too low for your van (max # m)': 'Ditt fordon är för högt (max # m)',
    'Too long for your van (max # m)': 'Ditt fordon är för långt (max # m)', 'No motorhomes allowed': 'Husbilar inte tillåtna',
    '# within # km in Sweden and around. Tap the location button to search around you.': '# inom # km i Sverige med omnejd. Tryck på positionsknappen för att söka runt dig.',
    'Loading places…': 'Laddar platser…', 'Sleep spots': 'Sovplatser', 'Sleep spots nearby': 'Sovplatser i närheten', 'Sleep spots near you': 'Sovplatser nära dig', 'Sleep spots near there': 'Sovplatser där',
    'Nothing matches. Remove a filter, or add a spot you know.': 'Inget matchar. Ta bort ett filter, eller lägg till en plats du känner till.',
    'No known spot within # km. Look for a lay-by where signs allow, and add it for +# XP.': 'Ingen känd plats inom # km. Leta efter en rastplats där skyltarna tillåter, och lägg till den för +# XP.',
    'Campsites and parkings scoring #+ (the best #%) or with several recent traveller OKs.': 'Campingar och parkeringar med betyg #+ (de bästa #%) eller flera färska OK från resenärer.',
    // verify and add
    'Verify this campsite': 'Kontrollera campingen', 'Verify this motorhome parking': 'Kontrollera ställplatsen', 'Can you stay overnight here?': 'Kan man övernatta här?', 'Is it working and open?': 'Fungerar det och är det öppet?',
    'Yes': 'Ja', 'No': 'Nej', 'Not sure': 'Vet inte', 'Price per night': 'Pris per natt', 'Amount in kr (optional)': 'Belopp i kr (valfritt)', 'How quiet was it?': 'Hur lugnt var det?',
    'What is here?': 'Vad finns här?', 'Anything others should know?': 'Något andra bör veta?', 'Send verification': 'Skicka kontroll', 'Answer the first question, even with "Not sure"': 'Svara på första frågan, även med "Vet inte"',
    'Shared with every traveller under your name, and kept on this device.': 'Delas med alla resenärer under ditt namn, och sparas på den här enheten.',
'Add a missing spot': 'Lägg till en plats som saknas', 'Add spot': 'Lägg till plats',
    'Tap the map to place it': 'Tryck på kartan för att placera den', 'Cancel': 'Avbryt', 'What is it?': 'Vad är det?', 'Name this place': 'Namnge platsen', 'Name': 'Namn',
    'Confirmed for other travellers': 'Bekräftat för andra resenärer', 'Warning saved for other travellers': 'Varning sparad för andra resenärer', 'New spot on the map': 'Ny plats på kartan',
    // check-in
    'Where did you sleep?': 'Var sov du?', 'Where are you sleeping tonight?': 'Var sover du i natt?', 'Use my location': 'Använd min position', 'Pick on the map': 'Välj på kartan', 'Pick on map': 'Välj på kartan',
    'Date': 'Datum', 'Nights here': 'Nätter här', 'Km driven to get here': 'Km körda hit', 'Spent today (kr)': 'Spenderat i dag (kr)', 'Journal note': 'Dagboksanteckning', 'Photo': 'Foto',
    'What happened today?': 'Vad hände i dag?', 'Photo ready': 'Fotot är klart', 'Photo attached': 'Foto bifogat', 'Check-in updated': 'Incheckning uppdaterad', 'Change': 'Ändra', 'Details': 'Detaljer',
    'My location': 'Min position', 'Notes': 'Anteckningar', 'Done': 'Klar', 'Close': 'Stäng', 'Edit': 'Redigera', 'Delete': 'Ta bort', 'Other': 'Annat', 'Friend or host': 'Vän eller värd',
    'Could not get your location': 'Kunde inte hämta din position', 'Location is not available in this browser': 'Position är inte tillgänglig i den här webbläsaren',
    'Allow location for this site, or open Roamquest from its own web address. You can still pick a spot on the map.': 'Tillåt position för sidan, eller öppna Roamquest från sin egen adress. Du kan fortfarande välja en plats på kartan.',
    // route and sun
    'From': 'Från', 'Driving per day': 'Körning per dag', 'Find sleep spots on the way': 'Hitta sovplatser längs vägen', 'Get a place to sleep at the end of every driving day.': 'Få en sovplats i slutet av varje kördag.',
    'Open all year': 'Öppet året runt', 'Seasonal: may be closed in winter': 'Säsongsöppet: kan vara stängt på vintern', 'Open @ to @': 'Öppet @ till @', 'Likely closed in @. Usually open @ to @': 'Troligen stängt i @. Brukar ha öppet @ till @',
    'Usually closed for winter right now: typically @ to @.': 'Brukar vara vinterstängt nu: oftast @ till @.', 'Usually closes for winter next month: typically @ to @.': 'Brukar vinterstänga nästa månad: oftast @ till @.', 'Closes for winter: typically @ to @.': 'Vinterstängt: oftast @ till @.', 'Check road status': 'Kolla väglaget', 'before you drive.': 'innan du kör.',
    'Stickers, vignettes and tolls': 'Miljömärken, vinjetter och vägavgifter', 'Official site': 'Officiell webbplats',
    'Low-emission zones (Umweltzonen) in about 35 cities need the green Umweltplakette sticker, foreign vans too. Get it at a TÜV or DEKRA station before you go.': 'Miljözoner (Umweltzonen) i ett 35-tal städer kräver det gröna Umweltplakette-märket, även för utländska husbilar. Köp det hos TÜV eller DEKRA innan du åker.',
    'Copenhagen, Aarhus, Odense and Aalborg have environmental zones for diesel vans and vehicles over 3.5 t. The Great Belt and Øresund bridges are tolled.': 'Köpenhamn, Aarhus, Odense och Aalborg har miljözoner för dieselskåpbilar och fordon över 3,5 t. Stora Bält- och Öresundsbron kostar.',
    'Most roads, tunnels and many ferries have automatic AutoPASS tolls. Register your plate with Epass24 to get one bill instead of a fee per letter.': 'Många vägar, tunnlar och färjor har automatiska AutoPASS-avgifter. Registrera ditt regnummer hos Epass24 så får du en samlad faktura.',
    'Stockholm and Gothenburg charge a congestion tax by number plate camera; foreign vehicles get an invoice through Epass24. Motala and Sundsvall bridges are tolled the same way.': 'Stockholm och Göteborg tar ut trängselskatt via kameror. Motala- och Sundsvallsbron har infrastrukturavgift på samma sätt.',
    'Save backup file': 'Spara säkerhetskopia', 'Restore from file': 'Återställ från fil', 'Copy and paste instead': 'Kopiera och klistra in i stället', 'No backup yet': 'Ingen säkerhetskopia än', 'Last backup today': 'Senaste säkerhetskopia i dag', 'Last backup # days ago': 'Senaste säkerhetskopia för # dagar sedan', 'Backup saved': 'Säkerhetskopia sparad',
    'Your journey and saved trips live on this device. Save a backup file now and then (to Drive, email or your files), and open it to restore on a new phone. Photos stay on this device.': 'Din resa och dina sparade resor finns på den här enheten. Spara en säkerhetskopia då och då (i Drive, mejl eller dina filer) och öppna den för att återställa på en ny telefon. Foton stannar på enheten.',
    'Next water, dump, LPG and fuel ahead': 'Nästa vatten, tömning, gasol och bränsle framåt', 'Ahead on your route': 'Framåt på din rutt', 'From where you are now, # km to go. Distances are along the road.': 'Från där du är nu, # km kvar. Avstånden gäller längs vägen.', 'From the start of the trip, # km to go. Distances are along the road.': 'Från resans start, # km kvar. Avstånden gäller längs vägen.', 'None found near the route.': 'Inget hittat nära rutten.', 'Back to the trip': 'Tillbaka till resan', '# km ahead': '# km framåt', '# m ahead': '# m framåt', '# km off the road': '# km från vägen', '# m off the road': '# m från vägen', 'Drinking water': 'Dricksvatten', 'LPG': 'Gasol',
    'Clear route': 'Rensa rutt', 'New trip': 'Ny resa', 'Saved trips': 'Sparade resor', 'Stops on the way': 'Stopp på vägen', 'Search sets destination': 'Sökning väljer mål', 'Add a stop on the way': 'Lägg till stopp på vägen', 'Start date': 'Startdatum', 'Remove': 'Ta bort', 'Not set': 'Inte valt', 'Here to #': 'Här till #', 'Plan a trip': 'Planera en resa', 'Plan my trip': 'Planera min resa', 'Where to? e.g. Provence, Lofoten, Montpellier': 'Vart? t.ex. Provence, Lofoten, Montpellier',
    'The best place to sleep each night, sights and water stops on the way, and the weather for every night.': 'Bästa sovplatsen varje natt, sevärdheter och vattenstopp på vägen, och vädret för varje natt.',
    'Replan from where I am now': 'Planera om härifrån', 'Best pick': 'Bästa valet', 'Alternative': 'Alternativ', 'On the way:': 'På vägen:', 'Water and dump:': 'Vatten och tömning:',
    'Plans use spot scores, traveller checks, your van size and the forecast. Replan each morning: it adapts to weather and new checks.': 'Planen bygger på platsbetyg, resenärers kontroller, din bils mått och prognosen. Planera om varje morgon så anpassas den efter väder och nya kontroller.',
    'Measure it with your phone': 'Mät med mobilen', 'Phone flat, top to the front: level': 'Mobilen plant, toppen framåt: lutning', 'Listen 4 s: noise': 'Lyssna 4 s: ljud',
    'Aurora chance tonight': 'Chans till norrsken i natt', 'Clear night for stars': 'Klar natt för stjärnor', 'Cloudy night': 'Molnig natt', 'Light night': 'Ljus natt', 'Routing and searching for spots…': 'Beräknar rutt och söker platser…', 'Search a place, e.g. Lofoten or Abisko': 'Sök en plats, t.ex. Lofoten eller Abisko', 'Drive # km': 'Kör # km',
    'Hours of sunshine forecast around the map centre. Yellow is sunny, grey is cloudy.': 'Prognos för soltimmar runt kartans mitt. Gult är soligt, grått är mulet.', 'Fetching the forecast…': 'Hämtar prognosen…',
    'Plan a #-day sun trail': 'Planera en solrutt på # dagar', 'Your sun trail': 'Din solrutt', 'Search within': 'Sök inom', 'Today': 'I dag', 'Tomorrow': 'I morgon',
    'Forecasts beyond three days change often. Check again each morning.': 'Prognoser längre än tre dagar ändras ofta. Kolla igen varje morgon.',
    'The forecast could not be loaded right now. Check your connection and try again.': 'Prognosen kunde inte laddas just nu. Kontrollera anslutningen och försök igen.',
    '# Mon': '# mån', '# Tue': '# tis', '# Wed': '# ons', '# Thu': '# tor', '# Fri': '# fre', '# Sat': '# lör', '# Sun': '# sön',
    // help pins
    'Ask for a hand, offer one, or warn others. Pins disappear after a day.': 'Be om hjälp, erbjud hjälp eller varna andra. Nålar försvinner efter ett dygn.',
    'I need help': 'Jag behöver hjälp', 'I can help or share': 'Jag kan hjälpa eller dela', 'Warning for others': 'Varning till andra', 'Meet up': 'Träffas', "What's up?": 'Vad gäller det?',
    'How long should it show?': 'Hur länge ska den synas?', 'Drop a pin': 'Sätt ut en nål', 'Pin at my location': 'Nål på min position', 'No pins within # km right now.': 'Inga nålar inom # km just nu.',
    'Write a short title first': 'Skriv en kort rubrik först', 'Thanks for looking out for others.': 'Tack för att du ser efter andra.', 'Show on map': 'Visa på kartan',
    'Travellers nearby can see it. Stay safe, and call # in an emergency.': 'Resenärer i närheten ser den. Var rädd om dig, och ring # i nödläge.',
    'Meet in public places and trust your instincts. Emergencies: call #.': 'Träffas på allmänna platser och lita på magkänslan. Nödläge: ring #.', '# hours': '# timmar', '# day': '# dygn', '# days': '# dagar',
    // quests, journal, van, me
    "This week's missions": 'Veckans uppdrag', 'Weekly missions keep the map fresh. Quest lines take you to the best roads in the north.': 'Veckouppdrag håller kartan färsk. Uppdragslinjer tar dig till nordens bästa vägar.',
    'Quest lines · # of # complete': 'Uppdragslinjer · # av # klara', 'Complete': 'Klar', 'Reached': 'Nådd', 'Verify # spots': 'Kontrollera # platser', 'Add # missing spots': 'Lägg till # saknade platser',
    'Spend # nights on the road': 'Tillbringa # nätter på vägen', 'Discover # map tiles': 'Upptäck # kartrutor', 'Write # journal notes': 'Skriv # dagboksanteckningar', 'Add # photos': 'Lägg till # foton',
    'Sleep at free or wild spots # nights': 'Sov gratis eller fritt # nätter', 'Travel # days in a row': 'Res # dagar i rad', 'Make your first check-in': 'Gör din första incheckning',
    'No nights logged yet': 'Inga nätter loggade än', 'Saved places': 'Sparade platser', '# places to sleep': '# sovplatser', 'Days on the road in a row': 'Dagar i rad på vägen',
    'The Van': 'Bilen', 'Paint': 'Lack', 'Roof': 'Tak', 'Gear': 'Utrustning', 'Wheels': 'Hjul', 'Decals': 'Dekaler', 'Equipped': 'Vald', 'Tap to equip': 'Tryck för att välja',
    'Coins come from nights on the road, verifying spots and quests.': 'Mynt får du för nätter på vägen, kontrollerade platser och uppdrag.',
    'Edit profile': 'Redigera profil', 'Settings': 'Inställningar', 'Currency': 'Valuta', 'Daily budget': 'Dagsbudget', 'Fuel use (L/# km)': 'Förbrukning (l/# km)', 'Fuel price per litre': 'Bränslepris per liter',
    'Vehicle length (m)': 'Fordonets längd (m)', 'Vehicle height (m)': 'Fordonets höjd (m)', 'Not set': 'Ej angivet', 'Language': 'Språk', 'Phone language': 'Telefonens språk',
    'Places with a lower height or length limit are left out of your sleep list.': 'Platser med lägre höjd- eller längdgräns visas inte i din sovlista.',
    'Simple mode: bigger text, no game elements': 'Enkelt läge: större text, inget spel', 'Sound effects': 'Ljudeffekter', 'Offline': 'Offline',
    'Save every place in a country to this device, so the list and spot pages work without signal. Map backgrounds are saved as you browse them.': 'Spara alla platser i ett land på enheten, så fungerar listan och platssidorna utan täckning. Kartbakgrunder sparas när du tittar på dem.',
    // privacy
    "Shared publicly with your traveller name, under an open licence. Don't include personal details.": 'Delas offentligt med ditt resenärsnamn, under en öppen licens. Skriv inga personuppgifter.',
    'How sharing works': 'Så fungerar delning', 'Privacy and terms': 'Integritet och villkor', 'Privacy': 'Integritet', 'Privacy, terms and credits': 'Integritet, villkor och källor',
    'Shown next to what you share. A nickname is best.': 'Visas bredvid det du delar. Ett smeknamn är bäst.',
    'No account, no ads, no tracking. Your journey stays on this phone. Checks, spots and pins you share are public under a nickname you choose.': 'Inget konto, inga annonser, ingen spårning. Din resa stannar i telefonen. Kontroller, platser och nålar du delar är offentliga under ett smeknamn du väljer.',
    'Delete what I shared': 'Ta bort det jag delat', 'Delete what you shared?': 'Ta bort det du delat?', 'Delete': 'Ta bort', 'Deleted': 'Borttaget',
    "Your checks, added spots and help pins leave the shared map, usually within an hour, and your invite link stops working. Your journal on this phone stays. Open-data copies others already downloaded carry no name but can't be recalled.": 'Dina kontroller, tillagda platser och hjälpnålar försvinner från den delade kartan, oftast inom en timme, och din inbjudningslänk slutar fungera. Din dagbok i telefonen finns kvar. Öppna datakopior som andra redan laddat ner saknar namn men kan inte återkallas.',
    'Your shared posts leave the map, usually within an hour.': 'Dina delade inlägg försvinner från kartan, oftast inom en timme.', 'You are offline': 'Du är offline', 'Try again when you have signal.': 'Försök igen när du har täckning.',
    'Backup': 'Säkerhetskopia', 'Copy backup': 'Kopiera säkerhetskopia', 'Reset everything': 'Återställ allt', 'Restore from a backup': 'Återställ från säkerhetskopia', 'Restore': 'Återställ', 'Paste a backup here': 'Klistra in en säkerhetskopia här',
    'Your journey lives on this device. Copy a backup now and then, and paste it here to restore on another device. Photos stay on this device.': 'Din resa sparas på den här enheten. Kopiera en säkerhetskopia ibland och klistra in den här för att återställa på en annan enhet. Foton stannar på enheten.',
    'Backup copied': 'Säkerhetskopia kopierad', 'Backup restored': 'Säkerhetskopia återställd', 'That does not look like a Roamquest backup': 'Det ser inte ut som en säkerhetskopia från Roamquest',
    'Place data © OpenStreetMap contributors (ODbL) via Overture Maps. Map tiles by OpenFreeMap. Roamquest is in early access.': 'Platsdata © OpenStreetMap-bidragsgivare (ODbL) via Overture Maps. Kartor från OpenFreeMap. Roamquest är i tidig version.',
    'Badges · # of #': 'Märken · # av #', 'Overnight rules': 'Regler för övernattning', 'Overnight rules in Sweden': 'Regler för övernattning i Sverige', 'Overnight rules in Norway': 'Regler för övernattning i Norge',
    'Overnight rules in Finland': 'Regler för övernattning i Finland', 'Overnight rules in Denmark': 'Regler för övernattning i Danmark', 'Sweden:': 'Sverige:', 'Norway:': 'Norge:', 'Finland:': 'Finland:', 'Denmark:': 'Danmark:',
    'Sweden': 'Sverige', 'Norway': 'Norge', 'Denmark': 'Danmark', 'Germany': 'Tyskland', 'France': 'Frankrike', 'Spain': 'Spanien', 'Italy': 'Italien', 'Croatia': 'Kroatien',
    'A plain summary, not legal advice. Local signs always win.': 'En enkel sammanfattning, inte juridisk rådgivning. Lokala skyltar gäller alltid.',
    'Could not load place data': 'Kunde inte ladda platsdata', 'Location copied': 'Position kopierad', 'Copy is blocked here. The backup is in the box below.': 'Kopiering är blockerad här. Säkerhetskopian finns i rutan nedan.',
    'Explorer view': 'Upptäckarläge', 'Fog clears where you check in. Your first night lifts the first patch.': 'Dimman lättar där du checkar in. Din första natt lyfter den första fläcken.',
    'Weekly mission complete': 'Veckouppdrag klart', 'Verify a spot for other travellers': 'Kontrollera en plats åt andra resenärer', 'nights on the road': 'nätter på vägen',
    'Level # · Van Dweller · # XP to level #': 'Nivå # · Vanlever · # XP till nivå #', 'Sleep north of #°': 'Sov norr om #°',
    // rules (Sweden in full, short lines for the neighbours)
    'Park overnight where signs allow. Allemansrätten covers tents, not vehicles.': 'Övernatta där skyltarna tillåter. Allemansrätten gäller tält, inte fordon.',
    'You can usually sleep in a campervan on public parking areas and lay-bys (rastplatser) unless a sign forbids it. One night and moving on is the norm.': 'Du kan oftast sova i husbilen på allmänna parkeringar och rastplatser om ingen skylt förbjuder det. En natt och sedan vidare är normen.',
    'The right of public access (allemansrätten) lets you walk and pitch a tent for a night or two, away from homes. It does not cover motor vehicles.': 'Allemansrätten låter dig vandra och tälta en natt eller två på avstånd från bostäder. Den gäller inte motorfordon.',
    'Many coastal towns ban overnight parking in summer. Look for "Förbud mot camping" or time limits on parking signs.': 'Många kustorter förbjuder övernattning på sommaren. Håll utkik efter "Förbud mot camping" eller tidsgränser på parkeringsskyltar.',
    'Use dump stations for grey and black water. Emptying in nature or laybys is illegal and fined.': 'Töm grå- och svartvatten vid tömningsstationer. Att tömma i naturen eller på rastplatser är olagligt och ger böter.',
    'Open fires need the landowner\'s permission and are banned under forest fire warnings.': 'Öppen eld kräver markägarens tillstånd och är förbjuden vid brandrisk.',
    'Driving off-road on bare ground is banned, so stay on roads and proper parking surfaces.': 'Terrängkörning på barmark är förbjuden, så håll dig på vägar och riktiga parkeringsytor.',
    'Lay-bys and parkings are fine unless signed. Never drive off-road.': 'Rastplatser och parkeringar går bra om inte skyltat. Kör aldrig i terrängen.',
    "Everyman's rights for tents; vehicles stay on roads and parkings.": 'Allemansrätt för tält; fordon stannar på vägar och parkeringar.',
    'Wild camping in a vehicle is not allowed. Use campsites and designated spots.': 'Fri camping med fordon är inte tillåten. Använd campingar och anvisade platser.',
  };
  for (const k of ['Parking Lot Dreamer', 'Weekend Warrior', 'Road Rookie', 'Van Dweller', 'Spot Scout', 'Trusted Local', 'Full-Time Nomad', 'Trailblazer', 'Road Legend', 'Mythic Wanderer']) {
    SV[k + ' · # / # XP'] = SV[k] + ' · # / # XP'; SV['Level # · ' + k + ' · # XP to level #'] = 'Nivå # · ' + SV[k] + ' · # XP till nivå #';
  }
  const NUM = /\d+(?:[.,]\d+)?/g, EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], MRE = new RegExp(`\\b(${EN.join('|')})\\b`, 'g');
  const SVM = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'];
  const tr = s => {
    const t = s.trim(); if (!t || t.length > 400) return s;
    let v = SV[t];
    if (v == null) { const n = t.match(NUM) || [], m = t.match(MRE) || []; if (n.length || m.length) { const w = SV[t.replace(NUM, '#').replace(MRE, '@')]; if (w != null) { let i = 0, j = 0; v = w.replace(/#/g, () => n[i++] ?? '#').replace(/@/g, () => SVM[EN.indexOf(m[j++])] ?? '@'); } } }
    return v == null ? s : s.replace(t, v);
  };
  const ATTR = ['placeholder', 'title', 'aria-label'];
  const fix = n => {
    if (n.nodeType === 3) { const v = tr(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; return; }
    if (n.nodeType !== 1 || n.closest?.('.maplibregl-canvas-container')) return;
    for (const a of ATTR) { const o = n.getAttribute(a); if (o) { const v = tr(o); if (v !== o) n.setAttribute(a, v); } }
    const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT); let x;
    while ((x = w.nextNode())) { if (x.nodeType === 3) { const v = tr(x.nodeValue); if (v !== x.nodeValue) x.nodeValue = v; } else for (const a of ATTR) { const o = x.getAttribute(a); if (o) { const v = tr(o); if (v !== o) x.setAttribute(a, v); } } }
  };
  const start = () => {
    fix(document.body);
    new MutationObserver(ms => { for (const m of ms) { if (m.type === 'characterData') fix(m.target); else m.addedNodes.forEach(fix); } }).observe(document.body, {childList: true, subtree: true, characterData: true});
  };
  document.body ? start() : addEventListener('DOMContentLoaded', start);
})();
