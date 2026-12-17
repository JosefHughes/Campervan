// Stillspot content: place types, quest lines (Nordic and Iberian), badges, cosmetics. Country overnight rules live in js/rules.js (loaded with the screens that show them).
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
    ['sagres','Cabo de São Vicente, Sagres',37.023,-8.997],['piedade','Ponta da Piedade, Lagos',37.080,-8.669],['benagil','Benagil',37.087,-8.426],
    ['riaformosa','Ria Formosa, Olhão',37.025,-7.840],['tavira','Tavira',37.127,-7.649],['odeceixe','Odeceixe',37.441,-8.797],
    ['ronda','Ronda',36.742,-5.167],['grazalema','Grazalema',36.759,-5.367],['caminito','Caminito del Rey',36.919,-4.779],
    ['tarifa','Tarifa',36.014,-5.604],['rocio','Doñana, El Rocío',37.132,-6.486],['alhambra','Alhambra, Granada',37.176,-3.588],
    ['albufera','L\'Albufera, El Palmar',39.317,-0.320],['ifach','Penyal d\'Ifac, Calp',38.634,0.073],['guadalest','Guadalest',38.677,-0.199],
    ['xabia','Cap de la Nau, Xàbia',38.733,0.233],['elx','Palmeral, Elx',38.267,-0.693],['calblanque','Calblanque, Cartagena',37.605,-0.755],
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
    Q('pt-algarve','Algarve Cliffs and Coves','Golden cliffs, sea caves and the Ria Formosa lagoon, from Europe\'s south-west corner to Spain.',3,['sagres','piedade','benagil','riaformosa','tavira','odeceixe'],'#ffb347'),
    Q('es-andalucia','Andalusia: White Villages and Wild Coast','Mountain towns, the Alhambra, the El Chorro gorge walk and the windy beaches of Tarifa.',3,['ronda','grazalema','caminito','tarifa','rocio','alhambra'],'#ff7b6b'),
    Q('es-levante','Valencia and the Costa Blanca','Rice fields by a lagoon, a rock rising from the sea, a castle village and Europe\'s largest palm grove.',3,['albufera','ifach','guadalest','xabia','elx','calblanque'],'#4fd1c5'),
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
  const SEASON_TIERS = [50,100,150,200,'p-frost',250,300,350,400,'d-aurora'];
  // Mountain roads that usually close for winter: [first closed month, last closed month] (1-12), plus the official road-status page.
  // Typical seasons only; dates move with snow every year.
  const WINTER = {
    trollstigen: [10, 5, 'https://www.vegvesen.no/trafikk/'], strynefjell: [10, 6, 'https://www.vegvesen.no/trafikk/'], sognefjell: [11, 5, 'https://www.vegvesen.no/trafikk/'],
    aurland: [11, 6, 'https://www.vegvesen.no/trafikk/'], valdresflye: [12, 4, 'https://www.vegvesen.no/trafikk/'], vildmark: [10, 6, 'https://www.trafikverket.se/trafikinformation/'],
  };
  return {TYPES, GROUPS, LM, QUESTS, levels, COSMETICS, SEASON_TIERS, WINTER};
})();
