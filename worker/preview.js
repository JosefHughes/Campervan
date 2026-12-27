// Link previews for shared links: a spot (?s=), an invite (?ref=) or a trip (?trip=) shows its own title and text
// in WhatsApp, Facebook, Telegram and Messenger instead of the generic app card. Only the <head> tags change;
// the page itself is the same app. Language comes from &l= (added by the sharer's app), else the reader's browser.
const LANGS = ['en', 'sv', 'de', 'fr', 'nl', 'es', 'pt', 'it'];
const T = {
  en: {camp: 'Campsite', mh: 'Motorhome parking', free: 'Free', spot: 'See if you can sleep here tonight, when travellers last checked it, and water, toilets and weather nearby. Free, no sign-up.',
    inv: "You're invited to Stillspot", invD: 'Sleep well, legally, tonight: places to sleep in your van and the local overnight rules. Check your first spot and you and your friend both get the Convoy badge. Free, no sign-up.',
    trip: (n, p, k) => `${n} · ${p} ${p === 1 ? 'place' : 'places'}, ${k} ${k === 1 ? 'night' : 'nights'} on the road`, tripD: 'Follow the trip on a map, night by night, in Stillspot. Free, no sign-up.'},
  sv: {camp: 'Camping', mh: 'Ställplats', free: 'Gratis', spot: 'Se om du får sova här i natt, när resenärer senast kontrollerade platsen, och vatten, toaletter och väder i närheten. Gratis, utan konto.',
    inv: 'Du är inbjuden till Stillspot', invD: 'Sov gott, lagligt, i natt: platser att sova på med husbilen och de lokala reglerna för övernattning. Kontrollera din första plats så får du och din vän märket Konvoj. Gratis, utan konto.',
    trip: (n, p, k) => `${n} · ${p} ${p === 1 ? 'plats' : 'platser'}, ${k} ${k === 1 ? 'natt' : 'nätter'} på vägen`, tripD: 'Följ resan natt för natt på en karta i Stillspot. Gratis, utan konto.'},
  de: {camp: 'Campingplatz', mh: 'Wohnmobilstellplatz', free: 'Kostenlos', spot: 'Sieh nach, ob du hier heute Nacht schlafen darfst, wann Reisende den Platz zuletzt geprüft haben, dazu Wasser, Toiletten und Wetter in der Nähe. Kostenlos, ohne Anmeldung.',
    inv: 'Du bist zu Stillspot eingeladen', invD: 'Heute Nacht gut und legal schlafen: Schlafplätze für dein Wohnmobil und die Regeln vor Ort. Prüfe deinen ersten Platz und ihr beide bekommt das Abzeichen Konvoi. Kostenlos, ohne Anmeldung.',
    trip: (n, p, k) => `${n} · ${p} ${p === 1 ? 'Ort' : 'Orte'}, ${k} ${k === 1 ? 'Nacht' : 'Nächte'} unterwegs`, tripD: 'Verfolge die Reise Nacht für Nacht auf einer Karte in Stillspot. Kostenlos, ohne Anmeldung.'},
  fr: {camp: 'Camping', mh: 'Aire de camping-car', free: 'Gratuit', spot: "Voyez si vous pouvez dormir ici cette nuit, quand des voyageurs l'ont vérifié pour la dernière fois, et l'eau, les toilettes et la météo à proximité. Gratuit, sans inscription.",
    inv: 'Une invitation pour Stillspot', invD: 'Bien dormir, en toute légalité, ce soir : des endroits où dormir en van ou en camping-car et les règles locales. Vérifiez votre premier lieu et vous recevez tous les deux le badge Convoi. Gratuit, sans inscription.',
    trip: (n, p, k) => `${n} · ${p} ${p === 1 ? 'lieu' : 'lieux'}, ${k} ${k === 1 ? 'nuit' : 'nuits'} sur la route`, tripD: 'Suivez le voyage nuit après nuit sur une carte dans Stillspot. Gratuit, sans inscription.'},
  nl: {camp: 'Camping', mh: 'Camperplaats', free: 'Gratis', spot: 'Zie of je hier vannacht mag slapen, wanneer reizigers de plek het laatst controleerden, en water, toiletten en het weer in de buurt. Gratis, zonder account.',
    inv: 'Je bent uitgenodigd voor Stillspot', invD: 'Vannacht goed en legaal slapen: slaapplekken voor je camper en de lokale regels. Controleer je eerste plek en jullie krijgen allebei de badge Konvooi. Gratis, zonder account.',
    trip: (n, p, k) => `${n} · ${p} ${p === 1 ? 'plek' : 'plekken'}, ${k} ${k === 1 ? 'nacht' : 'nachten'} onderweg`, tripD: 'Volg de reis nacht na nacht op een kaart in Stillspot. Gratis, zonder account.'},
  es: {camp: 'Camping', mh: 'Área de autocaravanas', free: 'Gratis', spot: 'Mira si puedes dormir aquí esta noche, cuándo lo comprobaron viajeros por última vez, y agua, aseos y el tiempo cerca. Gratis, sin registro.',
    inv: 'Te han invitado a Stillspot', invD: 'Duerme bien y de forma legal esta noche: sitios para dormir en tu camper o autocaravana y las normas locales. Comprueba tu primer sitio y los dos conseguís la insignia Convoy. Gratis, sin registro.',
    trip: (n, p, k) => `${n} · ${p} ${p === 1 ? 'lugar' : 'lugares'}, ${k} ${k === 1 ? 'noche' : 'noches'} de viaje`, tripD: 'Sigue el viaje noche a noche en un mapa en Stillspot. Gratis, sin registro.'},
  pt: {camp: 'Parque de campismo', mh: 'Área de autocaravanas', free: 'Grátis', spot: 'Veja se pode dormir aqui esta noite, quando viajantes o verificaram pela última vez, e água, casas de banho e o tempo por perto. Grátis, sem registo.',
    inv: 'Um convite para o Stillspot', invD: 'Durma bem e dentro da lei esta noite: sítios para dormir na sua autocaravana e as regras locais. Verifique o seu primeiro local e ambos ganham o distintivo Caravana. Grátis, sem registo.',
    trip: (n, p, k) => `${n} · ${p} ${p === 1 ? 'local' : 'locais'}, ${k} ${k === 1 ? 'noite' : 'noites'} na estrada`, tripD: 'Siga a viagem noite a noite num mapa no Stillspot. Grátis, sem registo.'},
  it: {camp: 'Campeggio', mh: 'Area sosta camper', free: 'Gratis', spot: "Scopri se puoi dormire qui stanotte, quando i viaggiatori l'hanno controllato l'ultima volta, e acqua, bagni e meteo nei dintorni. Gratis, senza registrazione.",
    inv: 'Un invito a Stillspot', invD: 'Dormi bene e in regola stanotte: posti dove dormire in camper e le regole locali. Controlla il tuo primo posto e riceverete entrambi il badge Convoglio. Gratis, senza registrazione.',
    trip: (n, p, k) => `${n} · ${p} ${p === 1 ? 'luogo' : 'luoghi'}, ${k} ${k === 1 ? 'notte' : 'notti'} in viaggio`, tripD: 'Segui il viaggio notte dopo notte su una mappa in Stillspot. Gratis, senza registrazione.'},
};
const langOf = (q, req) => { const l = (q.get('l') || '').slice(0, 2); if (LANGS.includes(l)) return l; const a = (req.headers.get('accept-language') || '').slice(0, 2).toLowerCase(); return LANGS.includes(a) ? a : 'en'; };
const clean = s => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 80);

// The spot behind ?s=type,lat,lon, read from the same one-degree tile the app loads.
async function spot(env, url, raw) {
  const [t, lat, lon] = raw.split(','), la = +lat, lo = +lon;
  if (!['camp', 'mh'].includes(t) || !isFinite(la) || !isFinite(lo) || Math.abs(la) > 90 || Math.abs(lo) > 180) return null;
  const r = await env.ASSETS.fetch(new URL(`/data/t/${Math.floor(la)}_${Math.floor(lo)}.json`, url));
  if (!r.ok) return null;
  const hit = (await r.json()).find(p => p[0] === t && p[1].toFixed(4) === lo.toFixed(4) && p[2].toFixed(4) === la.toFixed(4));
  return hit && {t, n: clean(hit[3]), free: hit[4]?.fee === 'no'};
}
function trip(raw) {
  try {
    const tr = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(raw.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))));
    if (Array.isArray(tr.p) && tr.p.length) return {n: clean(tr.n) || 'Stillspot', p: tr.p.length, k: Math.max(1, Math.min(30, +tr.d || 1) - 1), img: /^[a-z]+$/.test(tr.p[0]) && tr.p[0]}; // a planned trip (js/trip.js sharePlan)
    const c = Array.isArray(tr.c) ? tr.c : []; if (!c.length) return null;
    return {n: clean(tr.n) || 'Stillspot', p: c.length, k: c.reduce((s, x) => s + (Math.max(1, Math.min(365, +x[3] || 1))), 0)};
  } catch (e) { return null; }
}

// Returns the app page with its preview tags rewritten, or null when the address isn't a shared link.
export async function preview(req, env, url) {
  const q = url.searchParams, L = T[langOf(q, req)];
  let title, desc, img;
  if (q.get('s')) { const s = await spot(env, url, q.get('s')).catch(() => null); if (!s) return null; title = (s.n || L[s.t]) + ' · ' + L[s.t] + (s.free ? ' · ' + L.free : ''); desc = L.spot; }
  else if (q.get('trip')) { const t = trip(q.get('trip')); if (!t) return null; title = L.trip(t.n, t.p, t.k); desc = L.tripD; img = t.img; }
  else if (q.has('ref')) { title = L.inv; desc = L.invD; }
  else return null;
  const page = await env.ASSETS.fetch(new Request(new URL('/', url), req));
  if (!page.ok) return page;
  const set = v => ({element: e => e.setAttribute('content', v)});
  // A planned trip previews with the photo of its first place, when there is one.
  const pic = img && await env.ASSETS.fetch(new URL(`/data/photos/${img}.webp`, url)).then(r => /image/.test(r.headers.get('content-type')) && r.ok, () => false) ? new URL(`/data/photos/${img}.webp`, url).href : '';
  return new HTMLRewriter()
    .on('title', {element: e => e.setInnerContent(title + ' | Stillspot')})
    .on('meta[property="og:title"]', set(title))
    .on('meta[property="og:description"]', set(desc))
    .on('meta[name="description"]', set(desc))
    .on('meta[property="og:image"]', {element: e => { if (pic) e.setAttribute('content', pic); }})
    .on('meta[property^="og:image:"]', {element: e => { if (pic) e.remove(); }})
    .on('meta[property="og:url"]', set(url.href))
    .transform(new Response(page.body, {headers: {'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache'}}));
}
