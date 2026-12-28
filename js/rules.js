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

// "Show an officer": what a traveller can show if someone knocks at night, in the officer's language, quoting the law.
// Calm and cooperative: it always promises to leave if a local rule or sign forbids parking there. Checked 2026-12-17.
// note: what the traveller must know in their own language (translated through js/lang).
window.StillContent.OFFICER = {
  Spain: {lang: 'es', src: 'https://www.dgt.es/export/sites/web-DGT/.galleries/downloads/muevete-con-seguridad/normas-de-trafico/NOR-normativa-general/report_Instruccion-PROT-2026_04-Autocaravanas.pdf', lines: [
    'Buenas noches, agente.',
    'Estamos estacionados, no acampados: descansamos antes de seguir conduciendo.',
    'Según la Instrucción PROT 2026/04 de la DGT (11 de marzo de 2026), es estacionamiento si el vehículo, con el motor parado, solo toca el suelo con las ruedas, no ocupa más superficie que cerrado y no emite fluidos ni ruidos al exterior. Así estamos.',
    'Si una ordenanza municipal o una señal lo prohíbe aquí, díganoslo y nos vamos ahora mismo. Gracias.'],
    note: 'Towns may still limit parking time or ban camping by local order, and beaches and natural parks have their own bans.'},
  Portugal: {lang: 'pt', src: 'https://diariodarepublica.pt/dr/detalhe/lei/66-2021-170083315', lines: [
    'Boa noite, senhor agente.',
    'Estamos estacionados com a autocaravana, sem toldo, cadeiras ou mesa no exterior.',
    'O artigo 50.º-A do Código da Estrada (Lei n.º 66/2021) permite a pernoita de autocaravanas até 48 horas no mesmo município, fora da Rede Natura 2000, das áreas protegidas e das zonas da orla costeira, quando não existe regulamento municipal.',
    'Se aqui não for permitido, diga-nos e saímos já. Obrigado.'],
    note: 'Only for vehicles registered as motorhomes. In protected areas, Natura 2000 sites and coastal zones you may sleep only in designated places.'},
  France: {lang: 'fr', src: 'https://www.senat.fr/questions/base/2025/qSEQ250504932.html', lines: [
    'Bonsoir.',
    'Notre camping-car est stationné comme tout véhicule : rien n’est installé à l’extérieur.',
    'Un camping-car ne peut être privé du droit de stationner sur le domaine public si son stationnement n’est ni dangereux, ni gênant, ni abusif (code de la route, art. R. 417-9 à R. 417-13 ; réponse du ministère, JO Sénat du 17 juillet 2025).',
    'S’il existe un arrêté municipal qui l’interdit ici, dites-le-nous et nous partons tout de suite. Merci.'],
    note: 'Towns may ban motorhome parking by a reasoned local order, common on the coast. Look for signs.'},
  Italy: {lang: 'it', src: 'https://aci.gov.it/codice-della-strada/art-185/', lines: [
    'Buonasera.',
    'Il nostro autocaravan è in sosta, non in campeggio.',
    'Secondo l’art. 185, comma 2, del Codice della Strada, la sosta non costituisce campeggio se il veicolo poggia sul suolo solo con le ruote, non emette deflussi propri, salvo quelli del propulsore, e non occupa la sede stradale oltre il proprio ingombro. Così siamo.',
    'Se un’ordinanza comunale lo vieta qui, ce lo dica e ce ne andiamo subito. Grazie.'],
    note: 'Towns may ban motorhome parking by local order, common on the coast. Look for signs.'},
};

// Also loaded with the trip planner (DEPS in app.js).
// Mountain roads that usually close for winter: [first closed month, last closed month] (1-12), plus the official road-status page.
// Typical seasons only; dates move with snow every year.
window.StillContent.WINTER = {
  trollstigen: [10, 5, 'https://www.vegvesen.no/trafikk/'], strynefjell: [10, 6, 'https://www.vegvesen.no/trafikk/'], sognefjell: [11, 5, 'https://www.vegvesen.no/trafikk/'],
  kjerag: [11, 5, 'https://www.vegvesen.no/trafikk/'],
  aurland: [11, 6, 'https://www.vegvesen.no/trafikk/'], valdresflye: [12, 4, 'https://www.vegvesen.no/trafikk/'], vildmark: [10, 6, 'https://www.trafikverket.se/trafikinformation/'],
};
// The shared sun-coast mission card, shown in the sleep list and on the game screen (both load this file).
const sunMission = () => COMM.sun == null ? '' : `<div class="card" id="sunm" style="border-color:var(--gold)"><div class="qhead"><b>Shared mission: help reach ${SUNGOAL} checked spots on the sun coast</b><span class="tag">${Math.min(COMM.sun, SUNGOAL)}/${SUNGOAL}</span></div>
  <p class="small muted" style="margin:6px 0 0">Every traveller's check between the Algarve and Valencia counts. Wintering there? Tap Still good or Something changed on the spots you pass.</p><div class="qbar"><i style="width:${Math.min(100, COMM.sun / SUNGOAL * 100)}%;background:var(--gold)"></i></div>
  <button class="btn small alt" data-suncoast>Show the sun coast</button></div>`;
if (typeof document !== 'undefined') document.addEventListener('click', e => { if (!e.target.closest('[data-suncoast]')) return; setView('map'); flyTo(-1.2, 37.6, 7); openTonight({lat: 37.6, lon: -1.0}); });
// One country's rules as a folding card (spot sheet, Me).
// more: what else belongs with a country's rules on the screen that shows them.
function ruleBox(cc, more = '', first = '') { const r = C.RULES[cc]; return r ? `<details class="fold rules"><summary><span><span>Overnight rules in ${esc(cc)}</span><small>${esc(r.short)}</small></span></summary>${first}${r.body.map(p => `<p class="small">${esc(p)}</p>`).join('')}<p class="small muted">A plain summary, not legal advice. Local signs always win.</p>${more}</details>` : ''; }
