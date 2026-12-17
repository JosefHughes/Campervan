// Overnight rules per country. Plain-language summaries; always defer to local signs.
// Loaded with the spot sheet, the sleep list and Me (DEPS in app.js), and by tools/spot_pages.js.
window.StillContent.RULES = {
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
    'The traffic authority (DGT instruction PROT 2026/04, March 2026) confirms it: sleeping inside a correctly parked vehicle is parking, not camping.',
    'Towns may cap how long you park and ban camping (Supreme Court, 2018), and many coastal towns do. Natural parks and beaches have their own bans. Áreas de autocaravanas are common.']},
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

// Also loaded with the trip planner (DEPS in app.js).
// Mountain roads that usually close for winter: [first closed month, last closed month] (1-12), plus the official road-status page.
// Typical seasons only; dates move with snow every year.
window.StillContent.WINTER = {
  trollstigen: [10, 5, 'https://www.vegvesen.no/trafikk/'], strynefjell: [10, 6, 'https://www.vegvesen.no/trafikk/'], sognefjell: [11, 5, 'https://www.vegvesen.no/trafikk/'],
  aurland: [11, 6, 'https://www.vegvesen.no/trafikk/'], valdresflye: [12, 4, 'https://www.vegvesen.no/trafikk/'], vildmark: [10, 6, 'https://www.trafikverket.se/trafikinformation/'],
};
// The shared sun-coast mission card, shown in the sleep list and on the game screen (both load this file).
const sunMission = () => COMM.sun == null ? '' : `<div class="card" id="sunm" style="border-color:var(--gold)"><div class="qhead"><b>Shared mission: help reach ${SUNGOAL} checked spots on the sun coast</b><span class="tag">${Math.min(COMM.sun, SUNGOAL)}/${SUNGOAL}</span></div>
  <p class="small muted" style="margin:6px 0 0">Every traveller's check between the Algarve and Valencia counts. Wintering there? Tap Still good or Something changed on the spots you pass.</p><div class="qbar"><i style="width:${Math.min(100, COMM.sun / SUNGOAL * 100)}%;background:var(--gold)"></i></div>
  <button class="btn small alt" data-suncoast>Show the sun coast</button></div>`;
if (typeof document !== 'undefined') document.addEventListener('click', e => { if (!e.target.closest('[data-suncoast]')) return; setView('map'); flyTo(-1.2, 37.6, 7); openTonight({lat: 37.6, lon: -1.0}); });
