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
    ['fuel','Fuel and EV','#8d99ae'],['view','Views','#7fd17a'],
  // Saunas and laundries (group 'extra') get their button back when the first of them are verified (tools/publish.py): none is yet.
  ];
  // Quest landmarks and quest lines live in js/quests.js, fetched after the first screen (LM and QUESTS stay empty until then).
  const levels = [[1,'Parking Lot Dreamer'],[3,'Weekend Warrior'],[5,'Road Rookie'],[8,'Van Dweller'],[12,'Spot Scout'],[16,'Trusted Local'],[20,'Full-Time Nomad'],[25,'Trailblazer'],[30,'Road Legend'],[40,'Mythic Wanderer']];
  return {TYPES, GROUPS, LM: {}, QUESTS: [], levels};
})();
