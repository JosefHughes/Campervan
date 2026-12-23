// Opening links, fetched only when the address carries a query (see openLink in js/app.js).
// Shares the top-level names of js/app.js (classic scripts, one global scope); its function replaces the stub there.
async function openLink() {
  const q = new URLSearchParams(location.search);
  try { const src = (q.get('src') || (q.get('partner') ? 'p-' + q.get('partner') : '')).slice(0, 30); if (src && !localStorage.getItem('stillspot.src')) localStorage.setItem('stillspot.src', src); } catch (e) {}
  const partner = (q.get('partner') || '').trim().slice(0, 40); if (partner) toast(`Welcome, ${esc(partner)} guest<small>Sleep well, legally, tonight: tap "Sleep spots near here". Free, no sign-up.</small>`);
  const ref = (q.get('ref') || '').slice(0, 24); if (ref && !S.ref && ref !== window.StillSync?.device && !ST.verifies) { S.ref = ref; save(); toast('Welcome to the convoy<small>Check your first spot and you and your friend both get 100 coins.</small>'); }
  if (q.has('ref') || q.has('src') || q.has('partner')) history.replaceState(null, '', location.pathname + location.hash);
  // home-screen shortcuts (long-press the app icon): ?go=tonight | checkin | trip
  const go = q.get('go'); if (go) { history.replaceState(null, '', location.pathname + '#map'); setView('map'); if (!S.profile) return true; closeModal(); ({tonight: () => $('tonightBtn').click(), checkin: () => $('checkBtn').click(), trip: () => $('routeBtn').click()})[go]?.(); return true; }
  if (q.get('trip')) { const raw = q.get('trip'); history.replaceState(null, '', location.pathname); if (!mapReady) await new Promise(r => map.once('load', r)); openTrip(raw); return true; }
  // Another van asks to meet: the places halfway wait for a tap on "Use my location".
  const van = (q.get('meet') || 'x').split(',').map(Number); if (van.length === 2 && van.every(isFinite) && Math.abs(van[0]) <= 90 && Math.abs(van[1]) <= 180) { history.replaceState(null, '', location.pathname); setView('map'); closeModal(); openMeet({lat: van[0], lon: van[1]}); return true; }
  const at = (q.get('at') || '').split(',').map(Number); if (at.length === 2 && at.every(isFinite)) { history.replaceState(null, '', location.pathname); closeModal(); flyTo(at[1], at[0], 10); openTonight({lat: at[0], lon: at[1]}); return true; }
  const [t, lat, lon] = (q.get('s') || '').split(','); if (!C.TYPES[t] || !isFinite(+lat) || !isFinite(+lon)) return;
  history.replaceState(null, '', location.pathname + location.hash);
  const waitMap = () => new Promise(r => mapReady ? r() : map.once('load', r));
  await Promise.all([loadAround(+lat, +lon, 0), waitMap()]); const k = keyOf(t, +lon, +lat);
  if (!getPoi(k)) { flyTo(+lon, +lat, 13); return true; }
  setView('map'); closeModal(); map.once('moveend', () => openPoi(k)); flyTo(+lon, +lat, 13); return true;
}
