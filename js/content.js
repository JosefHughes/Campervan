// Stillspot content: place types, quests, badges, cosmetics. Country overnight rules live in js/rules.js (loaded with the screens that show them).
window.StillContent = (() => {
  // icon: a 24 px line glyph, drawn on map pins (js/map.js) and in lists (typeIcon in app.js)
  const TYPES = {
    camp:   {label:'Campsite', plural:'Campsites', color:'#ff5d3a', group:'sleep', icon:'M2.5 20h19M12 4 3.5 20M12 4l8.5 16M12 12.5 9 20m3-7.5 3 7.5'},
    mh:     {label:'Motorhome parking', plural:'Motorhome parkings', color:'#ff9f1c', group:'sleep', icon:'M3 16.5V8a2 2 0 0 1 2-2h10.5l5 5.5v5h-2M3 16.5h3m5 0h4M3 11h17.5M8.5 6v5M7 16.5a2 2 0 1 0 4 0 2 2 0 1 0-4 0m8 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0'},
    mine:   {label:'Your spot', plural:'Your spots', color:'#ff4fa3', group:'sleep', icon:'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z'},
    dump:   {label:'Dump station', plural:'Dump stations', color:'#c77dff', group:'water', icon:'M12 3v8m-3.5-3.5L12 11l3.5-3.5M4 14h16l-1.5 6.5h-13z'},
    water:  {label:'Drinking water', plural:'Water', color:'#3aa0ff', group:'water', icon:'M12 3.2s6 6.8 6 11a6 6 0 0 1-12 0c0-4.2 6-11 6-11z'},
    wc:     {label:'Toilet', plural:'Toilets', color:'#9b7bff', group:'wc', icon:'M7 5.5a1.5 1.5 0 1 0 0 .01M17 5.5a1.5 1.5 0 1 0 0 .01M5 9h4l.5 6H8.5v5h-3v-5H4.5zM15 9h4l2 7h-2.5v4h-3v-4H13z'},
    fuel:   {label:'Fuel', plural:'Fuel', color:'#8d99ae', group:'fuel', icon:'M5 20V5.5A1.5 1.5 0 0 1 6.5 4h6A1.5 1.5 0 0 1 14 5.5V20M3.5 20h12M14 10h2a1.5 1.5 0 0 1 1.5 1.5V16a1.5 1.5 0 0 0 3 0V8.5L18 6M7.5 8h4'},
    ev:     {label:'EV charging', plural:'EV charging', color:'#2ec4b6', group:'fuel', icon:'M13 2.5 5 13.5h6l-1 8 8-11h-6z'},
    lpg:    {label:'LPG refill', plural:'LPG refills', color:'#f4a261', group:'fuel', icon:'M8 9a4 4 0 0 1 8 0v10a1.5 1.5 0 0 1-1.5 1.5h-5A1.5 1.5 0 0 1 8 19zM10 3.5h4M12 3.5V5M8 12h8'},
    view:   {label:'Viewpoint', plural:'Viewpoints', color:'#7fd17a', group:'view', icon:'M2.5 19.5l6.5-10 4 6 2.5-3.5 6 7.5zM16.5 5.5a1.5 1.5 0 1 0 0 .01'},
    sauna:  {label:'Sauna', plural:'Saunas', color:'#e07a5f', group:'extra', icon:'M8 3c-1.5 2 1.5 3.5 0 6M12 3c-1.5 2 1.5 3.5 0 6M16 3c-1.5 2 1.5 3.5 0 6M3.5 13h17M3.5 17h17M5 13v8m14-8v8'},
    laundry:{label:'Laundry', plural:'Laundry', color:'#a3c4f3', group:'extra', icon:'M4 3.5h16v17H4zM4 8h16M7 5.8h.01M10 5.8h.01M12 11a4 4 0 1 0 0 8 4 4 0 1 0 0-8'},
    rest:   {label:'Rest stop', plural:'Rest stops', color:'#f2c14e', group:'sleep', icon:'M19.5 14.5A8 8 0 1 1 9.5 4.5a6.5 6.5 0 0 0 10 10z'},
  };
  const GROUPS = [
    ['sleep','Sleep','#ff5d3a'],['water','Water and dump','#3aa0ff'],['wc','Toilets','#9b7bff'],
    ['fuel','Fuel and EV','#8d99ae'],['view','Views','#7fd17a'],['extra','Sauna and laundry','#e07a5f'],
  ];
  // Landmarks used by quests: [id, name, lat, lon]. The point is where a driver arrives (car park, visitor centre,
  // viewpoint), checked 2026-12-18 against OpenStreetMap-based Overture places; tests/accuracy.py keeps them reachable.
  const L = [
    ['varanger','Varanger tourist route (Vardø)',70.3707,31.104],['havoysund','Havøysund tourist route',70.9951,24.662],
    ['senja','Senja tourist route (Tungeneset)',69.488,17.3324],['andoya','Andøya tourist route (Bleik)',69.2717,15.9585],
    ['lofoten','Lofoten tourist route (Reine)',67.932,13.089],['helgeland','Helgeland coast (Torghatten)',65.3933,12.0994],
    ['atlantic','Atlantic Ocean Road',63.0169,7.3551],['trollstigen','Trollstigen',62.454,7.6645],
    ['strynefjell','Old Strynefjell road',61.9493,7.3212],['sognefjell','Sognefjellet',61.5651,7.9979],
    ['aurland','Aurlandsfjellet (Stegastein)',60.9086,7.2121],['gaular','Gaularfjellet (Likholefossen)',61.3272,6.2733],
    ['rondane','Rondane tourist route',61.6484,10.0938],['valdresflye','Valdresflye',61.37,8.81],
    ['vidda','Hardangervidda (Vøringsfossen)',60.4276,7.2544],['hardanger','Hardanger (Steinsdalsfossen)',60.3705,6.1054],
    ['ryfylke','Ryfylke tourist route (Sauda)',59.6503,6.3495],['jaeren','Jæren coast (Ogna)',58.5318,5.7728],
    ['kullaberg','Kullaberg',56.3013,12.4522],['ales','Ales stenar, Österlen',55.3833,14.0625],
    ['smogen','Smögen, Bohuslän',58.3588,11.2219],['sandhamn','Sandhamn, Stockholm archipelago',59.2891,18.9062],
    ['hogakusten','High Coast',62.7939,17.9316],['faro','Fårö, Gotland',57.9158,19.1333],
    ['fulufjallet','Fulufjället, Njupeskär',61.6363,12.7156],['siljan','Lake Siljan, Rättvik',60.8851,15.1171],
    ['tiveden','Tiveden',58.7167,14.6],['vildmark','Wilderness Road (Stekenjokk)',65.08,14.43],
    ['ostersund','Inland Road, Östersund',63.18,14.64],['abisko','Abisko',68.3504,18.8316],
    ['jukkas','Jukkasjärvi',67.8509,20.5953],
    ['koli','Koli',63.0964,29.8049],['nuuksio','Nuuksio',60.3098,24.5062],['nagu','Archipelago Trail, Nagu',60.1918,21.9106],
    ['hossa','Hossa',65.4423,29.5563],['saariselka','Saariselkä',68.4202,27.4188],['kilpis','Kilpisjärvi',69.0468,20.794],
    ['rovaniemi','Rovaniemi',66.4996,25.7304],
    ['grenen','Grenen, Skagen',57.739,10.6341],['rabjerg','Råbjerg Mile',57.6486,10.4067],['thy','Thy National Park',56.9469,8.4219],
    ['mons','Møns Klint',54.9642,12.5522],
    ['sagres','Cabo de São Vicente',37.023,-8.9965],['piedade','Ponta da Piedade, Lagos',37.0813,-8.6694],['benagil','Benagil',37.0873,-8.4267],
    ['riaformosa','Ria Formosa, Olhão',37.0237,-7.841],['tavira','Tavira',37.1233,-7.644],['odeceixe','Odeceixe',37.441,-8.7977],
    ['ronda','Ronda',36.7406,-5.1659],['grazalema','Grazalema',36.7582,-5.3644],['caminito','Caminito del Rey (north entrance)',36.9317,-4.8019],
    ['tarifa','Tarifa',36.0112,-5.6019],['rocio','Doñana, El Rocío',37.1305,-6.4804],['alhambra','Alhambra, Granada',37.1722,-3.5817],
    ['albufera','L\'Albufera, El Palmar',39.31,-0.3183],['ifach','Penyal d\'Ifac, Calp',38.6333,0.0758],['guadalest','Guadalest',38.6762,-0.1966],
    ['xabia','Cap de la Nau, Xàbia',38.7346,0.2286],['elx','Palmeral, Elx',38.2614,-0.6889],['calblanque','Calblanque (Las Cobaticas)',37.6084,-0.7576],
  ];
  const LM = Object.fromEntries(L.map(([id,name,lat,lon]) => [id,{id,name,lat,lon}]));
  const Q = (id,name,need,ids,color) => ({id,name,need,ids,color,xp:300+need*80,coins:120+need*30});
  const QUESTS = [
    Q('ntr-north','Tourist Routes: Arctic Norway',3,['varanger','havoysund','senja','andoya','lofoten','helgeland'],'#5aa9ff'),
    Q('ntr-fjord','Tourist Routes: Fjord Norway',3,['atlantic','trollstigen','strynefjell','sognefjell','aurland','gaular'],'#ff5d3a'),
    Q('ntr-south','Tourist Routes: Mountains and South',3,['rondane','valdresflye','vidda','hardanger','ryfylke','jaeren'],'#ffd166'),
    Q('se-coast','Swedish Coast to Coast',4,['kullaberg','ales','smogen','sandhamn','hogakusten','faro'],'#3fb6c9'),
    Q('se-wild','Into the Swedish Wild',4,['fulufjallet','siljan','tiveden','vildmark','ostersund','abisko','jukkas'],'#7fd17a'),
    Q('fi','Finnish Lakes and Fells',4,['koli','nuuksio','nagu','hossa','saariselka','kilpis','rovaniemi'],'#b8c4ff'),
    Q('pt-algarve','Algarve Cliffs and Coves',3,['sagres','piedade','benagil','riaformosa','tavira','odeceixe'],'#ffb347'),
    Q('es-andalucia','Andalusia: White Villages and Wild Coast',3,['ronda','grazalema','caminito','tarifa','rocio','alhambra'],'#ff7b6b'),
    Q('es-levante','Valencia and the Costa Blanca',3,['albufera','ifach','guadalest','xabia','elx','calblanque'],'#4fd1c5'),
    Q('dk','Danish Edges',3,['grenen','rabjerg','thy','mons'],'#ff8fab'),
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
  const SEASON_TIERS = [50,100,150,200,'p-frost',250,300,350,400,'d-aurora'];
  return {TYPES, GROUPS, LM, QUESTS, levels, COSMETICS, SEASON_TIERS};
})();
