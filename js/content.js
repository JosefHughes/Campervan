// Stillspot content: place types, quests, badges, cosmetics. Country overnight rules live in js/rules.js (loaded with the screens that show them).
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
  // Quest landmarks and quest lines live in js/quests.js, fetched after the first screen (LM and QUESTS stay empty until then).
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
  return {TYPES, GROUPS, LM: {}, QUESTS: [], levels, COSMETICS, SEASON_TIERS};
})();
