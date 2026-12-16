// Stillspot content: place types, Nordic quests, badges, cosmetics, country rules.
window.StillContent = (() => {
  const TYPES = {
    camp:   {label:'Campsite', plural:'Campsites', color:'#ff5d3a', group:'sleep'},
    mh:     {label:'Motorhome parking', plural:'Motorhome parkings', color:'#ff9f1c', group:'sleep'},
    mine:   {label:'Your spot', plural:'Your spots', color:'#ff4fa3', group:'sleep'},
    dump:   {label:'Dump station', plural:'Dump stations', color:'#c77dff', group:'water'},
    water:  {label:'Drinking water', plural:'Water', color:'#3aa0ff', group:'water'},
    wc:     {label:'Toilet', plural:'Toilets', color:'#9b7bff', group:'wc'},
    fuel:   {label:'Fuel', plural:'Fuel', color:'#8d99ae', group:'fuel'},
    ev:     {label:'EV charging', plural:'EV charging', color:'#2ec4b6', group:'fuel'},
    lpg:    {label:'LPG refill', plural:'LPG refills', color:'#f4a261', group:'fuel'},
    view:   {label:'Viewpoint', plural:'Viewpoints', color:'#7fd17a', group:'view'},
    sauna:  {label:'Sauna', plural:'Saunas', color:'#e07a5f', group:'extra'},
    laundry:{label:'Laundry', plural:'Laundry', color:'#a3c4f3', group:'extra'},
    rest:   {label:'Rest stop', plural:'Rest stops', color:'#f2c14e', group:'sleep'},
  };
  const GROUPS = [
    ['sleep','Sleep','#ff5d3a'],['water','Water and dump','#3aa0ff'],['wc','Toilets','#9b7bff'],
    ['fuel','Fuel and EV','#8d99ae'],['view','Views','#7fd17a'],['extra','Sauna and laundry','#e07a5f'],
  ];
  // Landmarks used by quests: [id, name, lat, lon]
  const L = [
    ['varanger','Varanger tourist route (Vardø)',70.37,31.10],['havoysund','Havøysund tourist route',70.99,24.66],
    ['senja','Senja tourist route',69.45,17.30],['andoya','Andøya tourist route (Bleik)',69.27,15.96],
    ['lofoten','Lofoten tourist route (Reine)',67.93,13.09],['helgeland','Helgeland coast (Torghatten)',65.40,12.10],
    ['atlantic','Atlantic Ocean Road',63.02,7.35],['trollstigen','Trollstigen',62.45,7.67],
    ['strynefjell','Old Strynefjell road',61.94,7.38],['sognefjell','Sognefjellet',61.57,7.99],
    ['aurland','Aurlandsfjellet (Stegastein)',60.91,7.20],['gaular','Gaularfjellet',61.37,6.28],
    ['rondane','Rondane tourist route',61.65,10.10],['valdresflye','Valdresflye',61.37,8.81],
    ['vidda','Hardangervidda (Vøringsfossen)',60.43,7.25],['hardanger','Hardanger (Steinsdalsfossen)',60.37,6.11],
    ['ryfylke','Ryfylke tourist route (Sauda)',59.65,6.35],['jaeren','Jæren coast (Ogna)',58.55,5.80],
    ['kullaberg','Kullaberg',56.30,12.45],['ales','Ales stenar, Österlen',55.38,14.06],
    ['smogen','Smögen, Bohuslän',58.36,11.22],['sandhamn','Sandhamn, Stockholm archipelago',59.29,18.91],
    ['hogakusten','High Coast',62.80,17.94],['faro','Fårö, Gotland',57.92,19.13],
    ['fulufjallet','Fulufjället, Njupeskär',61.62,12.68],['siljan','Lake Siljan',60.88,14.80],
    ['tiveden','Tiveden',58.71,14.60],['vildmark','Wilderness Road (Stekenjokk)',65.08,14.43],
    ['ostersund','Inland Road, Östersund',63.18,14.64],['abisko','Abisko',68.35,18.83],
    ['jukkas','Jukkasjärvi',67.85,20.59],
    ['koli','Koli',63.10,29.80],['nuuksio','Nuuksio',60.31,24.50],['nagu','Archipelago Trail, Nagu',60.19,21.91],
    ['hossa','Hossa',65.47,29.56],['saariselka','Saariselkä',68.42,27.42],['kilpis','Kilpisjärvi',69.05,20.80],
    ['rovaniemi','Rovaniemi',66.50,25.73],
    ['grenen','Grenen, Skagen',57.74,10.64],['rabjerg','Råbjerg Mile',57.65,10.40],['thy','Thy National Park',56.95,8.40],
    ['mons','Møns Klint',54.96,12.55],
  ];
  const LM = Object.fromEntries(L.map(([id,name,lat,lon]) => [id,{id,name,lat,lon}]));
  const Q = (id,name,blurb,need,ids,color) => ({id,name,blurb,need,ids,color,xp:300+need*80,coins:120+need*30});
  const QUESTS = [
    Q('ntr-north','Tourist Routes: Arctic Norway','Drive Norway\'s official National Tourist Routes above the Arctic Circle and along the northern coast.',3,['varanger','havoysund','senja','andoya','lofoten','helgeland'],'#5aa9ff'),
    Q('ntr-fjord','Tourist Routes: Fjord Norway','Hairpins, glaciers and fjords on the most famous mountain roads.',3,['atlantic','trollstigen','strynefjell','sognefjell','aurland','gaular'],'#ff5d3a'),
    Q('ntr-south','Tourist Routes: Mountains and South','High plateaus, waterfalls and the long sandy coast of Jæren.',3,['rondane','valdresflye','vidda','hardanger','ryfylke','jaeren'],'#ffd166'),
    Q('se-coast','Swedish Coast to Coast','From the cliffs of Skåne to the High Coast and Gotland.',4,['kullaberg','ales','smogen','sandhamn','hogakusten','faro'],'#3fb6c9'),
    Q('se-wild','Into the Swedish Wild','Forests, fells and the Inland Road up to Lapland.',4,['fulufjallet','siljan','tiveden','vildmark','ostersund','abisko','jukkas'],'#7fd17a'),
    Q('fi','Finnish Lakes and Fells','A thousand lakes, an archipelago and the fells of Lapland.',4,['koli','nuuksio','nagu','hossa','saariselka','kilpis','rovaniemi'],'#b8c4ff'),
    Q('dk','Danish Edges','Where two seas meet, a moving dune and white chalk cliffs.',3,['grenen','rabjerg','thy','mons'],'#ff8fab'),
  ];
  const levels = [[1,'Parking Lot Dreamer'],[3,'Weekend Warrior'],[5,'Road Rookie'],[8,'Van Dweller'],[12,'Spot Scout'],[16,'Trusted Local'],[20,'Full-Time Nomad'],[25,'Trailblazer'],[30,'Road Legend'],[40,'Mythic Wanderer']];
  const C = (id,slot,name,price,lvl,extra={}) => ({id,slot,name,price,lvl,...extra});
  const COSMETICS = [
    C('p-sand','paint','Desert sand',0,1,{hex:'#e9d3a8'}),C('p-coral','paint','Coral',150,1,{hex:'#ff7b6b'}),
    C('p-sea','paint','Sea glass',150,2,{hex:'#7cc7c0'}),C('p-olive','paint','Olive',200,3,{hex:'#8c9a5b'}),
    C('p-sky','paint','Sky blue',250,4,{hex:'#8ec5ff'}),C('p-midnight','paint','Midnight',300,5,{hex:'#2b3150'}),
    C('p-sunset','paint','Sunset fade',500,8,{hex:'#ff8a5c',hex2:'#c0399b'}),C('p-gold','paint','Gold',2000,20,{hex:'#e8c060'}),
    C('p-frost','paint','Frostline (season)',0,1,{hex:'#dff4ff',hex2:'#8fb8ff',season:5}),
    C('r-none','roof','Nothing',0,1),C('r-box','roof','Roof box',200,2),C('r-solar','roof','Solar panels',350,4),
    C('r-poptop','roof','Pop-top',600,6),C('r-tent','roof','Roof tent',800,10),
    C('g-none','gear','Nothing',0,1),C('g-bikes','gear','Bikes',250,3),C('g-surf','gear','Surfboard',300,4),
    C('g-kayak','gear','Kayak',450,7),C('g-ladder','gear','Ladder and jerrycans',350,5),
    C('w-std','wheels','Standard',0,1),C('w-at','wheels','All-terrain',400,5),C('w-gold','wheels','Gold rims',1200,15),
    C('d-none','decal','Nothing',0,1),C('d-stripes','decal','Retro stripes',150,1),C('d-mtn','decal','Mountains',200,2),
    C('d-waves','decal','Waves',200,3),C('d-aurora','decal','Aurora (season)',0,1,{season:10}),
  ];
  // Overnight rules. Plain-language summaries; always defer to local signs.
  const RULES = {
    Sweden: {short:'Park overnight where signs allow. Allemansrätten covers tents, not vehicles.', body:[
      'The right of public access (allemansrätten) lets you walk and pitch a tent for a night or two, away from homes. It does not cover motor vehicles.',
      'You can usually sleep in a campervan on public parking areas and lay-bys (rastplatser) unless a sign forbids it. One night and moving on is the norm.',
      'Driving off-road on bare ground is banned, so stay on roads and proper parking surfaces.',
      'Many coastal towns ban overnight parking in summer. Look for "Förbud mot camping" or time limits on parking signs.']},
    Norway: {short:'Lay-bys and parkings are fine unless signed. Never drive off-road.', body:[
      'Outdoor recreation law (friluftsloven) lets you camp in a tent in the outfield for up to two nights, at least 150 m from houses and cabins.',
      'Campervans may park overnight on public parking and roadside lay-bys unless a sign says otherwise. Many popular spots now carry "Camping forbudt" or "No overnight parking".',
      'Motor traffic in the outfield is strictly banned, including tracks and meadows.',
      'Use dump stations for grey and black water. Emptying in nature or laybys is illegal and fined.']},
    Finland: {short:'Everyman\'s rights for tents; vehicles stay on roads and parkings.', body:[
      'Everyman\'s rights (jokamiehenoikeudet) allow temporary camping at a reasonable distance from homes, without the owner\'s permission.',
      'Vehicles must stay on roads and parking areas. Overnight stops in lay-bys and parkings are generally tolerated where no sign forbids them.',
      'Open fires need the landowner\'s permission and are banned under forest fire warnings.']},
    Denmark: {short:'Wild camping in a vehicle is not allowed. Use campsites and designated spots.', body:[
      'Overnight camping outside campsites and designated places is not allowed in Denmark, including in a campervan.',
      'Sleeping in a parked vehicle to rest is treated differently from camping, but chairs, awnings or levelling blocks count as camping and can be fined.',
      'Look for motorhome parkings (autocamperpladser) and farm stays, which are plentiful and cheap.']},
    Germany: {short:'One night to rest on public parking is usually tolerated. No camping behaviour.', body:[
      'Sleeping one night in a parked vehicle to restore your fitness to drive is generally tolerated on public parking unless a sign forbids it.',
      'Chairs, tables, awnings or levelling blocks turn parking into camping, which is not allowed outside campsites and Stellplätze.',
      'Nature reserves and national parks ban overnight parking. Look for Wohnmobilstellplätze, which are everywhere and often cheap.']},
    France: {short:'Parking overnight is allowed where parking is, unless a local ban says otherwise.', body:[
      'A motorhome may park overnight wherever normal parking is allowed, unless the town has a local ban (arrêté municipal), which is common on the coast.',
      'Camping behaviour (awning, chairs, levelling blocks) is not allowed outside campsites and aires.',
      'Aires de camping-car are found in most towns, many free or cheap, often with water and a dump station.',
      'Wild camping is banned on beaches, in protected natural areas and near historic monuments.']},
    Spain: {short:'Parking is allowed like any vehicle; camping (awning, chairs) is not.', body:[
      'Parking a motorhome is treated like parking a car: allowed where parking is allowed, including overnight, unless signed.',
      'Acampar (awning out, chairs, levelling blocks, grey water) is banned outside campsites and is fined, especially on the coast.',
      'Rules vary by region and town; many coastal towns ban motorhomes from seafront parking. Áreas de autocaravanas are common.']},
    Portugal: {short:'Overnight in a motorhome only in designated places in protected and coastal areas; elsewhere max 48 hours.', body:[
      'Since 2021 the Highway Code bans overnight stays in motorhomes outside designated places in protected areas, Natura 2000 sites and coastal zones.',
      'Elsewhere, parking overnight is allowed for up to 48 hours in the same municipality, unless signs say otherwise.',
      'Use áreas de serviço para autocaravanas and campsites; fines for wild camping on the coast are high.']},
    Italy: {short:'Park where cars may park, but do not camp outside campsites and aree di sosta.', body:[
      'The Highway Code lets motorhomes park wherever other vehicles may, as long as you are not camping: nothing outside the vehicle and no levelling blocks.',
      'Many towns and coastal areas have local bans on motorhome parking, so read the signs.',
      'Aree di sosta for camper vans are common and cheap, often with water and a dump station.']},
    Netherlands: {short:'Wild camping and sleeping on the public road are generally not allowed. Use campsites and camperplaatsen.', body:[
      'Most municipalities ban sleeping in a vehicle on public roads and parking areas, and wild camping is not allowed.',
      'Camperplaatsen (motorhome spots) and small farm campsites are the way to go, and are plentiful.']},
  };
  const SEASON_TIERS = [50,100,150,200,'p-frost',250,300,350,400,'d-aurora'];
  // Mountain roads that usually close for winter: [first closed month, last closed month] (1-12), plus the official road-status page.
  // Typical seasons only; dates move with snow every year.
  const WINTER = {
    trollstigen: [10, 5, 'https://www.vegvesen.no/trafikk/'], strynefjell: [10, 6, 'https://www.vegvesen.no/trafikk/'], sognefjell: [11, 5, 'https://www.vegvesen.no/trafikk/'],
    aurland: [11, 6, 'https://www.vegvesen.no/trafikk/'], valdresflye: [12, 4, 'https://www.vegvesen.no/trafikk/'], vildmark: [10, 6, 'https://www.trafikverket.se/trafikinformation/'],
  };
  // Road charges and low-emission zones per country, for the trip planner. Official sites only. Over 3.5 t, most vignettes become distance tolls.
  const ROAD = {
    Germany: ['Low-emission zones (Umweltzonen) in about 35 cities need the green Umweltplakette sticker, foreign vans too. Get it at a TÜV or DEKRA station before you go.', 'https://www.umweltbundesamt.de/en/topics/air/particulate-matter-pm10/low-emission-zones-in-germany'],
    France: ["Low-emission zones (ZFE) in Paris, Lyon, Grenoble, Strasbourg and other cities need a Crit'Air sticker. Order it only from the official site, it takes days to arrive. Many motorways are tolled, pay at the booth.", 'https://www.certificat-air.gouv.fr/en/'],
    Belgium: ['Brussels, Antwerp and Ghent have low-emission zones. Foreign vehicles must register for free before driving in.', 'https://lez.brussels/mytax/en'],
    Netherlands: ['Some cities ban older diesels from their centres (milieuzones). Check your van before driving into a city.', 'https://www.milieuzones.nl/english'],
    Denmark: ['Copenhagen, Aarhus, Odense and Aalborg have environmental zones for diesel vans and vehicles over 3.5 t. The Great Belt and Øresund bridges are tolled.', 'https://miljoezoner.dk/en/'],
    Sweden: ['Stockholm and Gothenburg charge a congestion tax by number plate camera; foreign vehicles get an invoice through Epass24. Motala and Sundsvall bridges are tolled the same way.', 'https://www.transportstyrelsen.se/en/road/road-tolls/'],
    Norway: ['Most roads, tunnels and many ferries have automatic AutoPASS tolls. Register your plate with Epass24 to get one bill instead of a fee per letter.', 'https://www.epass24.com'],
    Switzerland: ['Motorways need a vignette, bought online as an e-vignette for your plate. Over 3.5 t you pay the heavy vehicle charge instead.', 'https://via.admin.ch'],
    Austria: ['Motorways need a vignette, digital ones for your plate are sold online. Over 3.5 t you need a GO-Box for distance tolls.', 'https://shop.asfinag.at'],
    Slovenia: ['Motorways need an e-vignette for your plate. Over 3.5 t: DarsGo distance tolls.', 'https://evinjeta.dars.si'],
    Czechia: ['Motorways need an e-vignette for your plate.', 'https://edalnice.cz/en/'],
    Slovakia: ['Motorways need an e-vignette for your plate.', 'https://eznamka.sk/en'],
    Hungary: ['Motorways need an e-vignette (e-matrica) for your plate.', 'https://ematrica.nemzetiutdij.hu/en'],
    Romania: ['National roads outside towns need a rovinieta e-vignette.', 'https://www.erovinieta.ro'],
    Bulgaria: ['Main roads need an e-vignette for your plate.', 'https://web.bgtoll.bg'],
    Italy: ['Most historic centres are ZTL limited traffic zones with cameras and fines by post. Never pass a ZTL sign. Motorways are tolled, pay at the booth.', 'https://www.autostrade.it/en'],
    Spain: ['Madrid, Barcelona and over 50 cities have low-emission zones (ZBE) that use the DGT label. Some motorways are tolled.', 'https://www.dgt.es/en/'],
    Portugal: ['Some motorways only have electronic tolls with no booths. Register your card or buy a toll pass before you drive them.', 'https://www.portugaltolls.com'],
    Poland: ['Over 3.5 t you need e-TOLL for motorways and main roads. Warsaw and Kraków have clean transport zones.', 'https://etoll.gov.pl/en/'],
  };
  return {TYPES, GROUPS, LM, QUESTS, levels, COSMETICS, RULES, SEASON_TIERS, WINTER, ROAD};
})();
