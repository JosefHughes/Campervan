// The one place put first tonight is one we have evidence for. Opens "Sleep spots near me" in 16 towns on the real data, offline,
// and fails when the pick lies across water or a border. The answers are checked on every place we know of (port 8766 of tests/serve.py), since a hidden one is
// published the day it is verified; the last part opens the published ones, as a traveller does. Run: python3 tests/serve.py & node tests/tonight.js
const { chromium, devices } = require('playwright'), { phone } = require('./phone');
const SHOWN = process.env.BASE || 'http://localhost:8765/', BASE = SHOWN.replace('8765', '8766');
const TOWNS = { Mora: [61.005, 14.54], Östersund: [63.18, 14.64], Jokkmokk: [66.61, 19.83], Kiruna: [67.86, 20.23], Sundsvall: [62.39, 17.31], Karlstad: [59.38, 13.5], Göteborg: [57.7, 11.97], Malmö: [55.6, 13], Visby: [57.63, 18.3], Vestby: [59.6, 10.75], Harderwijk: [52.34, 5.62], Mattsee: [47.97, 13.1], Vigevano: [45.32, 8.86], Tavira: [37.13, -7.65], Faro: [37.02, -7.93], Lagos: [37.1, -8.67] };
let failed = 0;
const check = (ok, what) => { console.log((ok ? '  ok   ' : '  FAIL ') + what); if (!ok) failed++; };

(async () => {
  const browser = await chromium.launch(), ctx = await browser.newContext({ ...devices['Pixel 5'], deviceScaleFactor: 1, locale: 'en-GB' });
  await ctx.route(u => !u.href.startsWith(BASE) || u.pathname.startsWith('/api/'), r => r.abort());
  const page = await ctx.newPage(); let shut = 0; page.on('pageerror', e => check(false, e.message));
  await page.goto(BASE); await page.waitForSelector('#modal.on'); await page.evaluate(() => need('tonight'));
  await page.evaluate(() => { window.realMonth = Date.prototype.getMonth; Date.prototype.getMonth = () => 0; }); // January, when a wrong answer is a closed gate
  for (const [town, [lat, lon]] of Object.entries(TOWNS)) {
    const r = await page.evaluate(async at => {
      const t0 = performance.now(); await openTonight(at); const ms = Math.round(performance.now() - t0);
      const p = getPoi(document.querySelector('#pick .pk').dataset.k), d = hav(at, p), home = countryAt(at.lat, at.lon);
      const over = overWater(at, 80), road = roadsFrom(at), wet = q => road ? roundabout(hav(at, q), road(q)) : over(q);
      return { ms, name: p.n || 'unnamed', t: p.t, km: Math.round(d), land: countryAt(p.lat, p.lon), home, wet: wet(p), second: (q => hav(at, q) > 15 && countryAt(q.lat, q.lon) !== home && over(q))(getPoi(document.querySelector('#sheet .list [data-k]').dataset.k)), open: openIn(p), may: mayStay(p), says: document.querySelector('#pkRaw')?.textContent || '', strip: [...document.querySelectorAll('.strip small')].map(e => / m /.test(e.textContent) ? 0 : parseInt(e.textContent)), far: /Worth a longer drive/.test(sheet.textContent) };
    }, { lat, lon });
    if (r.open === -1) shut++;
    check(r.land === r.home && !r.wet && !r.second && r.open !== 0 && (!r.may || r.open === -1) === !!r.says && (r.open === -1) === /closed for winter/.test(r.says), `${town}: ${r.name} (${r.t}), ${r.km} km` + (r.says ? ', and the card says: ' + r.says : ''));
    if (process.env.V) console.log(JSON.stringify(r));
    check(r.strip.every((k, i) => (r.far ? k <= 250 : k <= 100) && (!i || k >= r.strip[i - 1])), `${town}: beautiful places ${r.far ? 'worth a longer drive' : 'near here'}: ${r.strip.join(', ') || 'none'} km`);
  }
  // A car park shut from 22 to 6 (Mölle, by Kullaberg) and a pitch named for tents (Abisko, Stora Sjöfallet) are never a night for a van.
  const no = await page.evaluate(async () => { const o = []; for (const [lat, lon] of [[56.2947, 12.4834], [68.2979, 18.7518], [67.3861, 18.3979]]) { await loadAround(lat, lon, 1); const p = [...POI.values()].find(p => C.TYPES[p.t]?.group === 'sleep' && hav(p, { lat, lon }) < .05); o.push(p ? overnightOf(p) + mayStay(p) : 'gone'); } return o; });
  check(no.join() === 'dayfalse,tentfalse,tentfalse', 'closed at night or for tents only, so never offered: ' + no);
  // An unnamed campsite is no promise by itself (Råhultsgölen by Vaggeryd); one whose mapper wrote "Platz für ein Camper" is, and one for tents (Grundsjön by Sölvesborg) never.
  const wild = await page.evaluate(async () => { const o = []; for (const [lat, lon] of [[57.5449, 14.2379], [57.559, 14.2506], [56.1282, 14.5864]]) { await loadAround(lat, lon, 1); const p = [...POI.values()].find(p => p.t === 'camp' && hav(p, { lat, lon }) < .05); o.push(p ? overnightInfo(p).flat()[0] + ' ' + mayStay(p) : 'gone'); } return o; });
  check(wild.join() === 'unknown false,likely true,tent false', 'unnamed campsites answer only what the map says: ' + wild);
  // Abisko's own camp is for tents, and the hut camp at Abiskojaure has no road. In the Glaskogen
  // reserve only the campsite and its marked pitches take a van. Storforsen's campsite, drawn as an area on the map, is there.
  const at = await page.evaluate(async () => {
    const say = async (lat, lon) => { await loadAround(lat, lon, 1); const p = [...POI.values()].find(p => C.TYPES[p.t]?.group === 'sleep' && hav(p, { lat, lon }) < .05); return p ? overnightInfo(p).flat().slice(0, 2).join(': ') : 'gone'; };
    const first = async (lat, lon) => { await openTonight({ lat, lon }); return getPoi(document.querySelector('#pick .pk').dataset.k).n; };
    return [await say(68.3515, 18.8336), await say(68.2865, 18.5903), townAt({ lat: 59.49, lon: 12.41 })?.[0], await first(65.8567, 20.4239)];
  });
  check(at.join() === 'tent: Listed by,tent: No road on the map leads here,Glaskogen Nature Reserve,Storforsen camping', 'tents only at Abisko and Abiskojaure, a rule for Glaskogen, the campsite at Storforsen: ' + at.join(' | '));
  // Read by hand at the place's own page: FriluftsByn under Skuleberget takes vans and is offered there, summer and winter, and so is the open pitch next door. A haulage firm (Celox) is no campsite.
  const skule = await page.evaluate(async () => {
    const at = { lat: 63.0645, lon: 18.3375 }, o = [];
    for (const m of [6, 0]) { Date.prototype.getMonth = () => m; await openTonight(at); o.push(['FriluftsByn', 'Ställplats Gällstasjön'].map(n => [...document.querySelectorAll('#pick .pk, #sheet .list [data-k]')].map(b => getPoi(b.dataset.k)).some(p => p.n === n && mayStay(p)))); }
    Date.prototype.getMonth = () => 0; await loadAround(57.6758, 12.2473, 1); await loadAround(57.7191, 15.8347, 1); await loadAround(59.2609, 12.6109, 1); const P = [...POI.values()];
    return [...o.flat(), P.some(p => /Kröngården/.test(p.n) && closedNow(p) && overnightOf(p) === 'likely'), P.some(p => /Celox|Naturbyn/.test(p.n))];
  });
  check(skule.join() === 'true,true,true,true,true,false', 'Skuleberget offers FriluftsByn and Gällstasjön in July and January, Kröngården takes vans in summer, and a haulage firm and a cabin village are no campsite: ' + skule);
  // The free night with toilets at Naturum Tåkern, which the map lacked, comes first by the lake all year; Naven by Läckö closed for good.
  const lake = await page.evaluate(async () => {
    const o = []; for (const m of [6, 0]) { Date.prototype.getMonth = () => m; await openTonight({ lat: 58.3326, lon: 14.822 }); const p = getPoi(document.querySelector('#pick .pk').dataset.k); o.push(p.n, p.g.toilets, p.g.fee); }
    await loadAround(58.6961, 13.111, 1); return [...o, [...POI.values()].some(p => /^Naven/.test(p.n))];
  });
  check(lake.join() === 'Naturum Tåkern,yes,no,Naturum Tåkern,yes,no,false', 'Tåkern offers its free night with toilets first, summer and winter, and Naven is gone: ' + lake);
  // The motorhome place in Jørpeland, which the map lacked (issue #313), comes first by Preikestolen in winter; Bodø's stands at the harbour once, with its price.
  const nor = await page.evaluate(async () => {
    Date.prototype.getMonth = () => 0; await openTonight({ lat: 58.9865, lon: 6.19 }); const p = getPoi(document.querySelector('#pick .pk').dataset.k), at = { lat: 67.2946, lon: 14.4073 };
    await loadAround(at.lat, at.lon, 1); return [p.n, p.g.toilets, ...[...POI.values()].filter(q => (q.t === 'mh' || q.t === 'camp') && hav(q, at) < .5).map(q => q.n + ' ' + feeInfo(q)[2]?.[0])];
  });
  check(nor.join() === 'Jørpelandsvågen Bobilparkering,yes,Bodø Bobilparkering 220–290 NOK', 'a motorhome place with toilets first by Preikestolen in winter, and Bodø once, at its harbour: ' + nor);
  // Places can be compared (issue #314): every row says whether a van may stay in the words of the place's own page, or that it is shut (issue #321), and shows, in one order, all that the place's own page says is there, its price where the page has one,
  // no name is cut, and what could spoil the night is never left out for lack of room. The best bet says the signs in words.
  const rows = await page.evaluate(async () => {
    const o = { rows: 0, signs: 0, miss: [], none: [], may: [], cut: [], order: [], fee: [], quiet: [], road: [] }, ORDER = ['No toilets', 'Toilets closed for winter', 'Toilets', 'Power', 'Water', 'Showers', 'Dump'], box = document.createElement('div');
    for (const m of [0, 6]) for (const [lat, lon] of [[63.1482, 12.9643], [58.39, 13.85], [55.1454, 8.4936], [62.1, 7.2]]) {
      Date.prototype.getMonth = () => m; await openTonight({ lat, lon });
      for (const b of document.querySelectorAll('#pick .pk, #sheet .list .night')) {
        const p = getPoi(b.dataset.k), says = [...b.querySelectorAll('.kit > span')].map(x => x.textContent), name = b.querySelector('b'), who = p.n || p.k, [f, , a] = feeInfo(p); o.rows++; o.signs += says.length;
        box.innerHTML = basics(p); for (const x of box.querySelectorAll('.yes')) if (!says.includes(x.textContent.trim())) o.miss.push(who + ' ' + x.textContent);
        if (/^Toilets/.test(box.querySelector('.no')?.textContent.trim()) !== says.some(x => /^No toilets$|closed/.test(x))) o.none.push(who); // issue #420: no toilets is said, not left out
        const may = [...b.querySelectorAll('.may')].at(-1)?.textContent; if (closedNow(p) ? !/closed now/.test(may) : may !== nightSay(p)[0]) o.may.push(who);
        if (name.scrollWidth > name.clientWidth + 1 || name.scrollHeight > name.clientHeight + 3) o.cut.push(who);
        if (says.join() !== ORDER.filter(x => says.includes(x)).join()) o.order.push(who);
        if (!!f !== !!b.querySelector('.fee')?.textContent) o.fee.push(who + ' ' + f);
        if ((closedNow(p) || openIn(p) === -1) && !/closed/.test(b.textContent)) o.quiet.push(who);
        if (p.g?._n?.[2] && p.g._n[2] <= 50 && !/(main road|motorway|railway) \d+ m away/.test(b.textContent)) o.road.push(who); // issue #372
      }
    }
    // Trips and "Asked to move?" use the same row: a campsite nobody says is open in winter warns in the month you sleep there.
    o.winter = [0, 6].map(mon => /may be closed in winter/.test(nightItem({ k: 'x', t: 'camp', n: 'X', lat: 62, lon: 15, g: {} }, '', { mon }))).join();
    // A trip planned in January says what the toilets are in the month of the night.
    o.wc = [0, 6].map(mon => /closed for winter/.test(nightItem({ k: 'x', t: 'rest', n: 'X', lat: 62, lon: 15, g: { toilets: 'yes', _trv: { wc: [1001, 430] } } }, '', { mon }))).join();
    Date.prototype.getMonth = () => 0; await openTonight({ lat: 62.72, lon: 8.77 }); o.inner = hasWc(getPoi(document.querySelector('#pick .pk').dataset.k).g); const w = document.querySelector('#pick .kit span span'); o.words = !w || w.getBoundingClientRect().width > 10; return o;
  });
  check(rows.rows > 300 && rows.signs > 300 && rows.words && rows.winter === 'true,false' && rows.wc === 'true,false' && rows.inner && ['miss', 'none', 'may', 'cut', 'order', 'fee', 'quiet', 'road'].every(k => !rows[k].length), `${rows.rows} rows at four places, winter and summer, can be compared: ` + JSON.stringify(rows).slice(0, 400));
  // A photo of the place itself (tools/photos_pick.json) stands on the best bet instead of the sight's, and on its page; a place without one shows none.
  const pics = await page.evaluate(async () => {
    const shown = async sel => { const i = document.querySelector(sel); return i && await i.decode().then(() => i.naturalWidth > 0, () => false); };
    await openTonight({ lat: 58.3326, lon: 14.822 }); const card = await shown('#pick .own img'), sights = document.querySelectorAll('#pick .shot').length;
    openPoi('mh:14.6809:58.3820'); await loadAround(58.382, 14.6809, 1); openPoi('mh:14.6809:58.3820'); await new Promise(r => setTimeout(r, 300)); const own = await shown('#sheet .shot.own img');
    await loadAround(60.892, 15.1405, 1); openPoi('mh:15.1405:60.8920'); await new Promise(r => setTimeout(r, 300)); return [card, sights, own, document.querySelectorAll('#sheet .shot.own').length];
  });
  check(pics.join() === 'true,0,true,0', 'Tåkern and Borghamn show a photo of the place, a place without one shows none: ' + pics);
  // Golf clubs, each from its own page: Mariestad's price is the one without a round of golf, Öland's pitches are for its golfers only and never offered,
  // Båstad's club says it has none, and Östersund's old car park by the lake is gone.
  const golf = await page.evaluate(async () => {
    for (const at of [[58.7016, 13.7556], [57.14, 16.9652], [56.4299, 12.79], [63.1743, 14.6306]]) await loadAround(...at, 1); const P = [...POI.values()], of = n => P.find(p => p.n === n), ol = of('Ölands GK');
    return [feeInfo(of('Mariestads golfklubb'))[2][0], overnightOf(ol), mayStay(ol), P.some(p => p.n === 'Båstad Golfklubb'), P.filter(p => p.t === 'mh' && hav(p, { lat: 63.1743, lon: 14.6306 }) < .2).length];
  });
  check(golf.join() === '450 SEK,private,false,false,0', 'golf clubs answer from their own pages, and nobody is sent to pitches that are not there: ' + golf);
  const seasons = await page.evaluate(async () => {
    Date.prototype.getMonth = () => 0; for (const at of [[63.1721, 14.5403], [58.588, 11.2797], [57.2941, 13.8621], [60.4822, 18.0692], [55.6902, 13.0599], [59.4381, 17.9918], [64.9493, 21.2369], [58.1735, 16.8522]]) await loadAround(...at, 1); const P = [...POI.values()], row = n => openRow(P.find(p => p.n === n));
    return [row('Frösö Camping')[0], row('Fjällbacka Camping')[0], row('Fjällbacka Camping')[2].join(' '), row('Ängskärs HavsCamping')[0], row('Lomma Camping')[0], row('Byske Camping')[0], row('Byske Ställplats')[0], ...[/^Ågård.*Lantgårdscamping/i, /^Rösjöbaden/, /^KustCamp Ekön/].map(n => P.filter(p => n.test(p.n)).length)].join('; ');
  });
  check(/^Open all year; Likely closed in January. Usually open April to September; Listed by SCR Svensk Camping, December 2026; Open all year; Likely closed in January. Usually open April to September; Likely closed in January. Usually open May to September; Open all year; 1; 1; 0$/.test(seasons), 'a campsite says when it is open and who says so, and Ågård and Rösjöbaden are listed once, Byske\'s campsite closes but its motorhome pitches do not, and Ekön, closed down, is gone: ' + seasons);
  check(shut <= 1, `in January ${shut} of ${Object.keys(TOWNS).length} best bets are campsites that may be closed for winter`);
  // At every sight in Sweden, Norway, Denmark and Finland, in July, October and December: the best bet is open, on the same land and meant for a night,
  // or the card says nobody confirmed it. At the Swedish ones no campsite takes two of the first three places (two within 600 m with the same website).
  // One page per month, side by side.
  const months = await Promise.all([6, 9, 11].map(async m => { const pg = await ctx.newPage(); await pg.goto(BASE); await pg.waitForSelector('#modal.on'); const r = await pg.evaluate(async m => {
    await need('tonight'); await need('trip'); await countriesReady; Date.prototype.getMonth = () => m;
    const bad = [], trip = [], twice = [], round = [], passed = [], parts = [], long = [], host = p => (p.g?.website || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0], ls = Object.values(C.LM).map(L => [L, countryAt(L.lat, L.lon)]).filter(x => ['Sweden', 'Norway', 'Denmark', 'Finland'].includes(x[1]));
    for (const [L, land] of ls) {
      await openTonight({ lat: L.lat, lon: L.lon }); const f = [...new Set([...document.querySelectorAll('#pick .pk, #sheet .list [data-k]')].map(b => b.dataset.k))].slice(0, 3).map(getPoi), p = f[0];
      if (!p || closedNow(p) || !mayStay(p) && !document.querySelector('#pkRaw')) bad.push(`${L.name} in month ${m + 1}: ${p?.n || p?.k}`);
      // Both parts of a rest area are one row, ten places (twelve when there are no more) show before a tap, and only the photos stand between them.
      const li = [...document.querySelectorAll('#sheet .list>li')], all = li.filter(e => e.querySelector('.night')).map(e => getPoi(e.querySelector('.night').dataset.k)), open = li.filter(e => !e.hidden && e.querySelector('.night')).length + 1;
      all.forEach((a, i) => all.slice(0, i).forEach(b => { if (isTwin(a, b)) parts.push(`${L.name}: ${a.n}`); }));
      if (open !== (all.length + 1 > 12 ? 10 : all.length + 1) || !!$('tAll') !== all.length + 1 > 12 || document.querySelector('.list .keep,.list p')) long.push(`${L.name}: ${open} of ${all.length + 1}`);
      // By road: never a long way round to the first place, and a long way round among the next two says so.
      const road = roadsFrom(L), by = q => road(q), says = [...document.querySelectorAll('#pick .pk, #sheet .list [data-k]')];
      if (!road || roundabout(hav(L, p), by(p))) round.push(`${L.name} in month ${m + 1}: ${p.n || p.k}, ${road ? Math.round(by(p)) : '?'} km by road`);
      f.forEach(q => { if (road && roundabout(hav(L, q), by(q)) !== /km by road|only by ferry/.test(says.find(b => b.dataset.k === q.k).textContent)) round.push(`${L.name}: ${q.n || q.k} does not say how far it is by road`); });
      // A nearer place that says it takes vans (and what it costs, if the farther one does), quiet enough and open, is never passed over for one we only think likely (issue #344).
      for (const q of says.slice(0, 20).map(b => getPoi(b.dataset.k))) if (vanSaid(q) > vanSaid(p) && !(waits(q) && !waits(p)) && (priced(q) || !priced(p)) && mayStay(q) && noiseOf(q)?.lvl !== 2 && (openIn(q) === 1 || q.t === 'mh' && openIn(q) === null) && Math.max(hav(L, q), by(q) / 1.4) < Math.max(hav(L, p), by(p) / 1.4) && countryAt(q.lat, q.lon) === land && !roundabout(hav(L, q), by(q))) { passed.push(`${L.name} in month ${m + 1}: ${p.n} before ${q.n}`); break; }
      // The night a trip takes at the sight (car-free Sandhamn is never on one): there is one, a van may stay, and the road there is no long way round.
      await nightLoad(L); const t = nightsNear(L, m)[0]; if (!C.SEE[L.id]?.[2].includes('x') && !(C.WINTER[L.id] && closedIn(C.WINTER[L.id], m + 1)) && (!t || !mayStay(t) || roundabout(hav(L, t), by(t)))) trip.push(`${L.name} in month ${m + 1}: ${t ? `${t.n || t.k}, ${Math.round(by(t))} km by road` : 'none'}`);
      if (land === 'Sweden') f.forEach((p, i) => f.slice(0, i).forEach(q => { if (host(p) && host(p) === host(q) && hav(p, q) < .6) twice.push(`${L.name}: ${p.n} and ${q.n}`); }));
    }
    return { n: ls.length, bad, trip, twice, round, passed, parts, long };
  }, m); await pg.close(); return r; })), sights = { n: Math.min(...months.map(r => r.n)), bad: months.flatMap(r => r.bad), trip: months.flatMap(r => r.trip), twice: months.flatMap(r => r.twice), round: months.flatMap(r => r.round), passed: months.flatMap(r => r.passed), parts: months.flatMap(r => r.parts), long: months.flatMap(r => r.long) };
  // Only closed places left: the card says so.
  const shut12 = await page.evaluate(async () => {
    Date.prototype.getMonth = () => 11; await loadAround(58.8737, 11.1355, 1); const shut = [...POI.values()].find(p => p.n === 'Bofors Camping'), says = shut && pickCard(shut, 1);
    Date.prototype.getMonth = () => 0; return /id="pkRaw"[^>]*>Likely closed in December\. Usually open May to September</.test(says);
  });
  check(sights.n >= 142 && !sights.bad.length, `the best bet is open and on the same land at ${sights.n} Nordic sights, in July, October and December: ` + (sights.bad.join('; ') || 'yes'));
  check(!sights.passed.length, 'no nearer place that says it takes vans is passed over at a Nordic sight: ' + (sights.passed.join('; ') || 'yes'));
  // The same in two towns. Karlstad: its free pitches in July; in December the campsite 6 km out, which takes vans too (First Camp's pass page), is open all year and has showers, where nobody knows the winter of the pitches. In Sundsvall and Göteborg the towns' own pages speak of parking only, so nobody is told that a van can stay there.
  const town = await page.evaluate(async () => {
    const first = async at => { await openTonight(at); return getPoi(document.querySelector('#pick .pk').dataset.k).n; }; Date.prototype.getMonth = () => 6;
    const o = [await first({ lat: 59.38, lon: 13.5 })]; Date.prototype.getMonth = () => 11; o.push(await first({ lat: 59.38, lon: 13.5 }), await first({ lat: 60.39, lon: 5.32 })); await loadAround(62.39, 17.31, 1); await loadAround(57.7076, 11.947, 1); const P = [...POI.values()];
    o.push(P.filter(p => /Alliero|Norra Kajen/.test(p.n)).length, nightSay(P.find(p => p.n === 'Husbilsparkering Lindholmen'))[0]); Date.prototype.getMonth = () => 0; return o;
  });
  check(town.join() === 'Ställplats Mariebergsskogen,First Camp Karlstad,Bergen Camping Park,0,Overnight likely', 'Karlstad offers its free pitches in July and the open campsite in December, Bergen a campsite that says it takes vans and is open all year (the quieter of two), and parking is not called a night in Sundsvall and Göteborg: ' + town);
  check(!sights.round.length, 'at every Nordic sight a road leads to the best bet without a long way round, and other places say when it is one: ' + (sights.round.join('; ') || 'yes'));
  check(!sights.trip.length, 'a trip finds a night a van can drive to and stay at, near every Nordic sight: ' + (sights.trip.join('; ') || 'yes'));
  check(!sights.twice.length, 'one campsite shows once among the first three at every Swedish sight: ' + (sights.twice.join('; ') || 'yes'));
  check(!sights.parts.length && !sights.long.length, 'a rest area with two parts is one row, and the ten best show before the rest: ' + ([...sights.parts, ...sights.long].join('; ') || 'yes'));
  const two = await page.evaluate(async () => {
    await openTonight({ lat: 59.51, lon: 15.99 }); const ph = document.querySelector('.strip'), cut = ph.scrollHeight > ph.clientHeight, b = [...document.querySelectorAll('.night')].find(e => /Skoftesta/.test(e.textContent)), k = b.dataset.k; b.click(); await new Promise(r => setTimeout(r, 300)); const says = $('pTwin')?.closest('li').textContent; $('pTwin')?.click(); await new Promise(r => setTimeout(r, 300)); const other = getPoi(selKey);
    return [/two here/.test(b.textContent), /Two rest areas here.*side of the road/.test(says), other.k !== k && other.n === 'Rastplats Skoftesta' && !!$('pTwin'), cut].join();
  });
  check(two === 'true,true,true,false', 'a rest area with two parts says so, its page opens the other one, and the photos in the list are not cut off: ' + two);
  check(shut12, 'a closed campsite on the card says when it is open');
  // Mountain roads shut for the winter: at 21 of them in January the best bet lies on none of them, and what lies on them ranks below every open place
  // and says so with its source; in July the same places are offered. A traveller's check from autumn does not open the road.
  const SHUT = { Stekenjokk: [65.0905, 14.4587], Strynefjell: [61.9493, 7.3212], Sognefjellet: [61.5651, 7.9979], Valdresflye: [61.3897, 8.8116], Aurlandsfjellet: [61.0076, 7.3312], Kjerag: [59.0453, 6.6502], Trollstigen: [62.454, 7.6645],
    Suleskarvegen: [59.0384, 7.1411], Vestfjellvegen: [61.1599, 9.8405], Friisvegen: [61.6109, 10.3648], 'Grense Jakobselv': [69.7904, 30.794], Hellandsbygd: [59.7075, 6.5385], 'Matre to Bjordalen': [60.997, 5.7392],
    'Mont Cenis': [45.2189, 6.9569], Iseran: [45.4181, 7.0314], Roselend: [45.6928, 6.6683], 'Petit Saint-Bernard': [45.6773, 6.8821], Grimsel: [46.5616, 8.3349], Oberalp: [46.662, 8.6675], 'Malta Hochalmstraße': [47.0258, 13.4028], 'Tre Cime': [46.6129, 12.2927] };
  for (const [road, [lat, lon]] of Object.entries(SHUT)) {
    const r = await page.evaluate(async at => {
      const look = async m => { Date.prototype.getMonth = () => m; await openTonight(at); const ps = [...document.querySelectorAll('#pick .pk, #sheet .list [data-k]')].map(b => getPoi(b.dataset.k)), cut = ps.map(p => cutNow(p)); return { ps, cut }; };
      const jan = await look(0), q = [...POI.values()].filter(p => p.g?._cut).sort((a, b) => hav(at, a) - hav(at, b))[0];
      COMM.reports.set(q.k, [{ id: 'x', overnight: 'yes', created_at: new Date().toISOString() }]); const held = closedNow(q); COMM.reports.delete(q.k);
      openPoi(q.k); await new Promise(r => setTimeout(r, 50)); const says = document.querySelector('.stay').textContent, src = !!document.querySelector(`.stay a[href="${q.g._cut[2]}"]`), first = jan.cut.indexOf(true);
      const jul = await look(6); Date.prototype.getMonth = () => 0;
      return { pick: jan.ps[0].n, bad: jan.cut[0], mixed: first >= 0 && jan.ps.slice(first).some(p => !closedNow(p)), held, says: /Road usually closed for winter, until (March|April|May|June)/.test(says) && src, july: jul.ps.some(p => p.k === q.k) && !jul.cut.some(Boolean), q: q.n };
    }, { lat, lon });
    check(!r.bad && !r.mixed && r.held && r.says && r.july, `${road}: January sends the van to ${r.pick}, ${r.q} says the road is closed, July offers it: ${JSON.stringify(r)}`);
  }
  // Motorhome parking that its own page closes for the winter is no night in January, and is one in July.
  const winter = await page.evaluate(async () => {
    const o = []; for (const [lat, lon] of [[63.4382, 10.4195], [59.0538, 6.649]]) { await loadAround(lat, lon, 1); const p = [...POI.values()].find(p => p.g?._list && hav(p, { lat, lon }) < .05);
      for (const m of [0, 6]) { Date.prototype.getMonth = () => m; o.push(!!p && !closedNow(p) && mayStay(p)); } }
    Date.prototype.getMonth = () => 0; return o;
  });
  check(winter.join() === 'false,true,false,true', "Trondheim's Dora and Kjerag Lysebotn are closed in January and open in July: " + winter);
  // Finland (issue #301): a campsite the association's guide gives a base fee and a fee per person says what two adults pay, and one that shuts between its seasons is open in January, not in May.
  const finland = await page.evaluate(async () => {
    const o = []; await loadAround(59.8527, 22.9989, 1); await loadAround(67.607, 24.1452, 1); const [sand, ykkos] = ['Camping Silversand', 'Ylläksen Ykkös Caravan'].map(n => [...POI.values()].find(p => p.n === n));
    o.push(feeInfo(sand)[2].join(' ')); for (const m of [0, 4]) { Date.prototype.getMonth = () => m; o.push(openIn(ykkos)); }
    Date.prototype.getMonth = () => 0; await openTonight({ lat: 61.8, lon: 29.32 }); o.push([...document.querySelectorAll('#pick .pk, #sheet .list [data-k]')].some(b => getPoi(b.dataset.k).n === 'Punkaharju Resort Camping')); return o;
  });
  check(/two adults/.test(finland[0]) && finland[1] === 1 && finland[2] < 1 && finland[3], 'Hanko says what two adults pay, Ylläs is open in January and shut in May, Punkaharju offers its campsite: ' + finland.join(', '));
  // The sea test itself: a strait is across water, a road round a bay or along a coast is not.
  const sea = await page.evaluate(() => [[55.6, 13, 55.6, 12.65], [57.63, 18.3, 57.76, 16.64], [59.6, 10.75, 59.42, 10.48], [37.1, -8.67, 37.12, -8.53], [55.6, 13, 55.573, 12.908], [59.33, 18.06, 59.437, 17.972], [59.33, 18.06, 59.86, 17.64], [58.8737, 11.1355, 58.9134, 11.2036], [56.4689, 12.7075, 56.4236, 12.7225]].map(([a, b, c, d]) => overWater({ lat: a, lon: b }, 100)({ lat: c, lon: d })));
  check(sea.join() === 'true,true,true,false,false,false,false,false,false', 'Kastrup, Gotland and Horten lie across water; Portimão, Sibbarp, Rösjöbaden and Uppsala do not, nor do the campsites by Kosterhavet and Hovs Hallar, two sights on the shore: ' + sea);
  // Kjerag in December: Songesand lies 15 km away across the Lysefjord and 200 km by road. It is not the best bet, and its row says so. With no file of roads the list still answers.
  const fjord = await page.evaluate(async () => {
    Date.prototype.getMonth = () => 11; const at = { lat: 59.0453, lon: 6.6502 }; await openTonight(at); const best = getPoi(document.querySelector('#pick .pk').dataset.k), song = [...POI.values()].find(p => p.n === 'Songesand' && hav(at, p) < 20), by = roadsFrom(at)(song);
    const said = byRoad(hav(at, song), by), kept = new Map(roadCells), was = fetch; roadCells.clear(); window.fetch = u => /data\/road/.test(u) ? Promise.reject() : was(u); await openTonight(at); const bare = roadsFrom(at) === null && !!document.querySelector('#pick'); window.fetch = was; kept.forEach((v, k) => roadCells.set(k, v)); Date.prototype.getMonth = () => 0;
    return { best: best.n || best.k, notSong: best !== song, by: Math.round(by), said, bare };
  });
  check(fjord.notSong && fjord.by > 160 && fjord.by < 240 && /^about \d+ km by road$/.test(fjord.said) && fjord.bare, 'Kjerag does not send a van to Songesand across the Lysefjord: ' + JSON.stringify(fjord));
  // A trip from Göteborg to Grenen drives round the sea (issue #332): the straight line between them led to a campsite on the island of Anholt. Every night on the
  // way lies by the road, says how far off it, and stays the same when the trip is opened without signal.
  const way = await page.evaluate(async () => {
    await need('trip'); const kept = [fetchLegs, fetchRoute, ferriesOn], km = { grenen: 520 }, road = [[57.7, 11.97], [56.9, 12.55], [56.05, 12.75], [55.6, 13.05], [55.63, 12.55], [55.45, 11.8], [55.35, 11.1], [55.3, 10.8], [55.4, 10.35], [55.5, 9.75], [55.86, 9.8], [56.17, 10.1], [56.46, 10.03], [57.05, 9.95], [57.45, 10.5], [57.73, 10.6]];
    const line = road.slice(1).flatMap(([a, b], i) => Array.from({ length: 100 }, (_, k) => [road[i][1] + (b - road[i][1]) * k / 100, road[i][0] + (a - road[i][0]) * k / 100]));
    fetchLegs = async ps => { const t = f => ps.map(a => ps.map(b => (a.id === b.id ? 0 : f))); legs = { ids: new Map(ps.map((p, i) => [p, i])), km: t(km.grenen), h: t(7.5) }; }; ferriesOn = async () => [];
    fetchRoute = async () => ({ coords: [...line, ...[...line].reverse()], km: 1040, hours: 15, exact: true });
    const st = { ...newTrip(), n: 6, dh: 4, start: '2027-07-05', from: { name: 'Göteborg', lat: 57.7, lon: 11.97 }, pick: ['grenen'] }, off = p => Math.min(...line.map(([lon, lat]) => hav({ lat, lon }, p)));
    openRoute(); showTrip(st); await planDays(st, ''); const n = st.drive.nights, on = st.nightAt.map((p, i) => p.id ? -1 : i).filter(i => i >= 0), said = [...document.querySelectorAll('#rout .day .night .notes')].map(x => x.textContent);
    fetchRoute = async () => ({ coords: [[11.97, 57.7], [10.6, 57.73], [11.97, 57.7]], km: 170, hours: 3, exact: false }); const was = [...st.stops]; await planDays(st, '');
    const o = { ways: on.length, far: on.map(i => n[i] ? Math.round(off(n[i])) : 99), same: String(st.stops) === String(was), said: on.map(i => said[i]), names: on.map(i => n[i]?.n) }; [fetchLegs, fetchRoute, ferriesOn] = kept; legs = route = null; S.trips = []; save(); return o;
  });
  check(way.ways >= 2 && Math.max(...way.far) <= 12 && way.same && way.said.every(x => /\d k?m off the road$/.test(x)), 'nights on the way from Göteborg to Grenen lie by the road, not on Anholt, and hold without signal: ' + JSON.stringify(way));
  // A trip from A to B (issue #334) weighs its nights by road too. Six real roads (tests/ways.json, shortest ways over data/road): every best night in January and July
  // can be driven to without a long way round, takes a van and is open, and the way ends with a night. Amlesanden lies 9 km from the road across the Sognefjord and 84 km by road.
  const to = await page.evaluate(async ways => {
    const kept = [fetchRoute, ferriesOn, Date.prototype.getMonth], o = { nights: 0, bad: [] }; ferriesOn = async () => []; Date.prototype.getMonth = realMonth;
    for (const [name, { km, line }] of Object.entries(ways)) for (const start of ['2027-01-05', '2027-07-05']) {
      const coords = line.slice(1).flatMap(([a, b], i) => { const [c, d] = line[i], n = Math.ceil(hav({ lat: c, lon: d }, { lat: a, lon: b }) / .3); return Array.from({ length: n }, (_, k) => [d + (b - d) * k / n, c + (a - c) * k / n]); }), end = ([lat, lon], name) => ({ lat, lon, name });
      const road = coords.filter((_, i) => i % 5 === 0).map(([lon, lat]) => ({ lat, lon })), mon = new Date(start).getMonth(); fetchRoute = async () => ({ coords, km, hours: km / 65, exact: true });
      const st = { ...newTrip(), kind: 'to', dh: 4, start, from: end(line[0], 'A'), to: end(line.at(-1), 'B') }; route = st; openRoute(); await planRoute(st);
      for (const day of document.querySelectorAll('#rout .day')) {
        const p = getPoi(day.querySelector('.night')?.dataset.k); if (!p) { o.bad.push(`${name} ${start}: a day without a night`); continue; }
        await loadRoads(p); const by = roadsFrom(p), off = Math.min(...road.map(q => hav(q, p))), way = Math.min(...road.filter(q => hav(q, p) < 50).map(by)); o.nights++;
        if (roundabout(off, way) || !sureNight(p) || !canSleep(p, mon)) o.bad.push(`${name} ${start}: ${p.n || p.k}, ${Math.round(off)} km off, ${Math.round(way)} by road, ${overnightOf(p)}`);
      }
    }
    [fetchRoute, ferriesOn, Date.prototype.getMonth] = kept; route = null; S.trips = []; save(); return o;
  }, require('./ways.json'));
  check(to.nights >= 20 && !to.bad.length, `all ${to.nights} best nights on six ways from A to B can be driven to, are open and take a van: ` + (to.bad.join('; ') || 'yes'));
  // Real road distances: Öland has a bridge, Lysebotn to Preikestolen goes round the fjord, and Visby has no road from the mainland.
  const ways = await page.evaluate(async () => { const o = []; for (const [a, b, c, d] of [[56.6634, 16.3568, 56.6789, 16.4757], [59.0553, 6.6469, 58.9913, 6.1363], [57.7605, 16.6383, 57.6348, 18.2948], [59.33, 18.06, 59.86, 17.64]]) { const at = { lat: a, lon: b }; await loadRoads(at); o.push(roadsFrom(at)({ lat: c, lon: d })); } return o.map(k => k === null ? 'unknown' : Math.round(k)); });
  check(ways[0] < 20 && ways[1] > 90 && ways[2] === Infinity && ways[3] > 62 && ways[3] < 90, 'by road: Kalmar to Färjestaden, Lysebotn to Preikestolen, Västervik to Visby, Stockholm to Uppsala: ' + ways);
  // The distance slider (Josef, 28 Dec 2026): 0 to 800 km. Nothing lies beyond the distance chosen, a longer one offers must-sees further off, spread over the map, and the choice stays for the next list.
  const far = await page.evaluate(async () => {
    const was = Date.prototype.getMonth, at = { lat: 59.33, lon: 18.06 }, o = {}; Date.prototype.getMonth = () => 6; await openTonight(at); o.first = $('tKm').getAttribute('aria-valuetext');
    for (const k of [5, 40, 200, 400, 800]) {
      const el = $('tKm'); el.value = KM_STOPS.indexOf(k); el.dispatchEvent(new Event('input')); const live = $('tCnt').textContent; el.dispatchEvent(new Event('change')); for (let i = 0; i < 200 && ($('tLoad') || $('tKm') === el); i++) await new Promise(r => setTimeout(r, 50));
      const ps = [...new Set([...document.querySelectorAll('#pick .pk, #sheet .list .night')].map(b => b.dataset.k))].map(getPoi), ds = ps.map(p => hav(at, p));
      o[k] = { live, set: $('tKm').getAttribute('aria-valuetext'), n: ps.length, in: ds.every(d => d <= k), sights: new Set(ps.slice(0, 10).map(p => sightNear(p)?.[0].id).filter(Boolean)).size, near: k > 80 && ps.some((p, i) => ps.slice(0, i).some(q => hav(p, q) < 20)), first: ps[0] && [countryAt(ps[0].lat, ps[0].lon), mayStay(ps[0]), overWater(at, k)(ps[0])].join(), sea: ps.some(p => /Fårö/.test(p.n) && !/across water|only by ferry/.test(document.querySelector(`.list [data-k="${p.k}"]`)?.textContent)), says: sheet.textContent.includes('No verified place this near') };
    }
    await openTonight({ lat: 57.7, lon: 11.97 }); o.kept = $('tKm').getAttribute('aria-valuetext'); await openTonight({ lat: 57.7, lon: 11.97, r: 30 }); o.asked = $('tCnt').textContent; tkm = null; Date.prototype.getMonth = was; return o;
  });
  check(far.first === '0–80 km' && [5, 40, 200, 400, 800].every(k => far[k].in && !far[k].near && !far[k].sea && far[k].live === `0–${k} km` && far[k].set === far[k].live && (far[k].n ? !far[k].first || k < 200 || far[k].first === 'Sweden,true,false' : far[k].says)) && far[200].n > 20 && far[800].sights >= 6 && far[800].sights > far[40].sights && far.kept === '0–800 km' && /within 30 km/.test(far.asked), 'the distance slider goes from 5 to 800 km and recommends within it: ' + JSON.stringify(far));
  // What a traveller sees today: only verified places, in the list, on the map, in "Asked to move?" and on a trip; where none is within 150 km the list says why.
  const open = await browser.newContext({ ...devices['Pixel 5'], deviceScaleFactor: 1, locale: 'en-GB' }); await open.route(u => !u.href.startsWith(SHOWN) || u.pathname.startsWith('/api/'), r => r.abort());
  const pg = await open.newPage(); pg.on('pageerror', e => check(false, e.message)); await pg.goto(SHOWN); await pg.waitForSelector('#modal.on');
  const seen = await pg.evaluate(async at => {
    await need('tonight'); await need('move'); const o = { empty: [], bad: [], moved: 0 }, sure = p => tierOf(p)[0] === 'verified' && p.g._ok;
    for (const [n, [lat, lon]] of at) {
      await openTonight({ lat, lon }); const ps = [...document.querySelectorAll('#pick .pk, #sheet .list [data-k]')].map(b => getPoi(b.dataset.k)); if (!ps.length) { o.empty.push(n); if (!/two sources agree on it, or someone was there/.test(sheet.textContent)) o.bad.push(n + ' does not say why it is empty'); }
      o.bad.push(...ps.filter(p => !sure(p)).map(p => p.k));
    }
    o.bad.push(...[...POI.values()].filter(p => !sure(p) && !p.g.at).map(p => p.k)); o.n = POI.size;
    await openTonight({ lat: 48, lon: -30 }); o.sea = /No verified place here yet/.test(sheet.textContent); openPoi([...POI.values()].find(p => p.t === 'camp').k); o.says = sheet.querySelector('h2 ~ p.small[style*=good]')?.textContent; return o;
  }, Object.entries(TOWNS));
  check(!seen.bad.length && seen.n > 1000 && seen.sea && /^Verified · .+/.test(seen.says), `only verified places are shown (${seen.n} loaded), a place says who verified it (${seen.says}), an empty list says why; none within 150 km of: ${seen.empty.join(', ') || 'no town'} ` + seen.bad.slice(0, 5));
  // Never sent to a closed gate (issue #380): at every Nordic sight and in five towns, in December and July, the first place is not known to close, or the card says it may be closed and offers to
  // ask it instead of the way there. That only where nothing open is less than 50 km further by land, and for a campsite known to be closed where nothing is open within 150 km.
  // In the cold months a paid motorhome place whose winter nobody has told us (issue #406) comes first only where none known to be open is at most 15 km further, and it says so on the card, in every row, on its page and in a trip; in July nothing is said.
  const gates = await Promise.all([11, 6].map(async m => { const q = await open.newPage(); await q.goto(SHOWN); await q.waitForSelector('#modal.on'); const r = await q.evaluate(async m => {
    await need('tonight'); await countriesReady; Date.prototype.getMonth = () => m; const o = { n: 0, ask: [], bad: [], unsaid: 0 }, five = { Vaasa: [63.1, 21.6], Gdansk: [54.35, 18.65], Riga: [56.95, 24.1], Inverness: [57.48, -4.22], Galway: [53.27, -9.05] };
    for (const [name, lat, lon] of [...Object.values(C.LM).filter(L => ['Sweden', 'Norway', 'Denmark', 'Finland'].includes(countryAt(L.lat, L.lon))).map(L => [L.name, L.lat, L.lon]), ...Object.entries(five).map(([n, x]) => [n, ...x])]) {
      await openTonight({ lat, lon }); o.n++; const at = { lat, lon }, p = getPoi(document.querySelector('#pick .pk').dataset.k), btn = document.querySelector('#pick .row a'), says = /May be closed tonight/.test(document.querySelector('#pick .bet').textContent), shut = closedNow(p) || openIn(p) === -1, road = roadsTo(at, 150), sea = overWater(at, 150), away = x => road ? roundabout(hav(at, x), road(x)) : sea(x);
      if (says) o.ask.push(name); const d = hav(at, p), open = [...POI.values()].find(x => C.TYPES[x.t]?.group === 'sleep' && openNight(x) && hav(at, x) < Math.min(150, d + 30) && !away(x) && (!road || road(x) / 1.4 < d + 30));
      if (shut !== says || says && /maps\/dir/.test(btn.href) !== !(telOf(p.g) || webOf(p.g)) || shut && open) o.bad.push(`${name} in month ${m + 1}: ${p.n}, ${shut ? 'shut' : 'open'}${open ? ', though ' + open.n + ' is open' : ''}`);
      const km = x => Math.max(hav(at, x), (road?.(x) ?? 0) / 1.4), land = countryAt(lat, lon), rows = [...document.querySelectorAll('#pick .pk, #sheet .list .night')], mute = rows.find(b => unsaid(getPoi(b.dataset.k)) !== /winter opening not known/.test(b.textContent));
      const sure = waits(p) && rows.map(b => getPoi(b.dataset.k)).find(x => openIn(x) === 1 && mayStay(x) && countryAt(x.lat, x.lon) === land && !away(x) && km(x) <= km(p) + 15);
      if (sure) o.bad.push(`${name} in month ${m + 1}: nobody knows the winter of ${p.n}, and ${sure.n} is open`); if (mute) o.bad.push(`${name} in month ${m + 1}: ${getPoi(mute.dataset.k).n} is silent or wrong about its winter`);
      if (unsaid(p) && !o.unsaid++) { openPoi(p.k); if (!/Winter opening: not known yet/.test(document.querySelector('.stay').textContent)) o.bad.push(p.n + ': its page does not say it'); if (!/winter opening not known/.test(nightItem(p, '', { mon: 0 })) || /winter opening/.test(nightItem(p, '', { mon: 6 }))) o.bad.push(p.n + ': a trip does not say it by month'); }
    }
    return o;
  }, m); await q.close(); return r; }));
  check(gates.every(r => r.n >= 147 && !r.bad.length) && gates[0].ask.length && !gates[1].ask.length && gates[0].unsaid > 0 && gates[0].unsaid <= 14 && !gates[1].unsaid, `the best bet is never a closed gate at ${gates[0].n} places; in December it says to ask first at: ${gates[0].ask.join(', ')}; at ${gates[0].unsaid} its winter opening is not known, which it says. ` + gates.flatMap(r => r.bad).join('; '));
  // A bridged island is no island (issue #386): from Svedjehamn by the Replot bridge the open campsite on the mainland comes first in winter, with its roads read as far as the list goes. With only the roads near by on the
  // phone, a bridge the outlines lack still leads on to the mainland, there and on Öland. Gotland, Bornholm and Åland have none, nor has Sweden from Svedjehamn (the roads once ran off the map's east edge and came in again from the west), and the rows say so at any distance.
  const bridge = await pg.evaluate(async () => {
    const was = Date.prototype.getMonth, o = { land: [], isle: [], said: [] }; Date.prototype.getMonth = () => 0; await openTonight({ lat: 63.345, lon: 21.13 });
    const p = getPoi(document.querySelector('#pick .pk').dataset.k); o.first = [openNight(p), !/closed tonight/.test($('pick').textContent), !/across water/.test(sheet.textContent)].join(); o.name = p.n;
    for (const [to, lat, lon, a, b] of [['land', 63.345, 21.13, 63.84, 23.12], ['land', 56.879, 16.656, 57.78, 14.16], ['isle', 57.63, 18.3, 57.7, 14.5], ['isle', 55.1, 14.9, 55.6, 12.9], ['isle', 60.1, 19.94, 61.5, 23.8], ['isle', 63.345, 21.13, 63.0584, 18.3361]]) {
      const at = { lat, lon }; await loadRoads(at, ROADS.upto); const near = roadsTo(at, 0), q = { lat: a, lon: b }, full = roadsTo(at, 300); o[to].push(near.reach, overWater(at, 300, near)(q), roundabout(hav(at, q), full(q)));
    }
    tkm = 300; await openTonight({ lat: 57.63, lon: 18.3 }); o.said = [...document.querySelectorAll('#pick .pk, #sheet .list .night')].filter(b => getPoi(b.dataset.k).lon < 17.5 && !/only by ferry|across water/.test(b.textContent)).map(b => getPoi(b.dataset.k).n);
    tkm = null; Date.prototype.getMonth = was; return o;
  });
  check(bridge.first === 'true,true,true' && bridge.land.join() === '110,false,false,110,false,false' && bridge.isle.join() === '110,true,true,110,true,true,110,true,true,110,true,true' && !bridge.said.length, 'a bridged island reaches the mainland, a ferry island does not: ' + JSON.stringify(bridge));
  // A trip never ends a day with nowhere to sleep (issue #357): verified places lie far apart, so a day may stop earlier or go up to 100 km off. Through Lapland and from Paris to Berlin, and at Pallas, 49 km from the nearest campsite open in winter.
  const trips = await pg.evaluate(async lapland => {
    await need('trip'); const o = { nights: 0, bad: [] }, kept = [fetchRoute, ferriesOn], paris = [[48.86, 2.35], [49.25, 4.03], [49.12, 6.18], [49.23, 7], [50.11, 8.68], [50.98, 11.03], [51.34, 12.37], [52.52, 13.4]]; ferriesOn = async () => [];
    for (const [name, km, line] of [['Lapland', lapland.km, lapland.line], ['Paris', 1080, paris]]) for (const start of ['2027-01-05', '2027-07-05']) {
      const coords = line.slice(1).flatMap(([a, b], i) => { const [c, d] = line[i], n = Math.ceil(hav({ lat: c, lon: d }, { lat: a, lon: b })); return Array.from({ length: n }, (_, k) => [d + (b - d) * k / n, c + (a - c) * k / n]); }), end = ([lat, lon]) => ({ lat, lon, name: 'A' });
      fetchRoute = async () => ({ coords, km, hours: km / 65, exact: true }); const st = { ...newTrip(), kind: 'to', dh: 4, start, from: end(line[0]), to: end(line.at(-1)) }; route = st; openRoute(); await planRoute(st);
      [...document.querySelectorAll('#rout .day')].slice(0, -1).forEach((day, i) => { day.querySelector('.night') ? o.nights++ : o.bad.push(`${name} ${start}, night ${i + 1}`); });
    }
    const pallas = C.LM.pallas; await nightLoad(pallas, 0); const p = nightsNear(pallas, 0)[0]; o.pallas = p ? Math.round(hav(pallas, p)) : 'none'; [fetchRoute, ferriesOn] = kept; route = null; S.trips = []; save(); return o;
  }, require('./ways.json')['Luleå-Tromsø']);
  check(trips.nights >= 12 && !trips.bad.length && trips.pallas <= 100, `every one of ${trips.nights} nights on trips through Lapland and from Paris to Berlin has a verified place, and Pallas has one at ${trips.pallas} km: ` + (trips.bad.join('; ') || 'yes'));
  // Nor does a trip send you to a closed gate (issue #385). From nine towns in January and over the end of October, when the campsites close on the way, and both ways along the
  // real roads of ways.json: no night is closed on its own date, and one that may be closed has nothing open within 30 km more and says so on the day's own line.
  const tour = await phone(browser, devices['Pixel 5'], { at: [59.33, 18.07], base: SHOWN }), nights = await tour.page.evaluate(async ways => {
    await need('trip'); await countriesReady; const o = { n: 0, ask: 0, bad: [], seen: 0, dark: [] }, end = ([lat, lon]) => ({ lat, lon, name: 'A' }), plan = async (x, f) => { const st = { ...newTrip(), dated: true, ...x }; route = st; openRoute(); await f(st); return st; };
    const look = (name, st, i, p) => { const date = addDays(st.start, i), m = new Date(date).getMonth(), ask = openIn(p, m) === -1, line = $('day' + i)?.closest('.day') || document.querySelector(`[data-day="${i}"]`), says = /may be closed in winter/.test(line.querySelector('summary').textContent), any = ask || [...line.querySelectorAll('.in')].some(x => { const q = st.drive.nights[+x.id.slice(3)]; return q && openIn(q, new Date(addDays(st.start, +x.id.slice(3))).getMonth()) === -1; }); o.n++; o.ask += ask; if (closedNow(p, m) || any !== says) o.bad.push(`${name} ${date}: ${p.n}${says ? ' says it may be closed' : ''}`); return ask && m; };
    for (const [name, at] of Object.entries({ Stockholm: [59.33, 18.07], Bergen: [60.39, 5.32], Oslo: [59.91, 10.75], Malmö: [55.6, 13], Copenhagen: [55.68, 12.57], Aarhus: [56.16, 10.2], Helsinki: [60.17, 24.94], Trondheim: [63.43, 10.39], Östersund: [63.18, 14.64] })) for (const [start, n] of [['2027-01-05', 7], ['2027-10-24', 14]]) {
      const st = await plan({ start, n, from: end(at) }, st => planDays(st, 'new'));
      // Nor to a walk in the dark (issue #389): a sight outdoors is reached by sunset, left by dusk (half an hour either way, the steps of the hour to leave).
      st.drive.lit.forEach((l, i) => dayByLight(...l)?.segs.forEach(x => { if (!x.L || inTown(x.L)) return; o.seen++; const s = sunDay(l[1], x.L, zoneOf(x.L)); if (x.a > (s.set ?? s.dusk ?? 99) || x.b > (s.dusk ?? 99) + .5) o.dark.push(`${name} ${l[1]}: ${x.L.id} ${clock(x.a)}-${clock(x.b)}, dusk ${clock(s.dusk)}`); }));
      st.nightAt.forEach((pt, i) => { const p = st.drive.nights[i]; if (!p) return o.bad.push(`${name} ${start}, night ${i + 1}: none`); const m = look(name, st, i, p); if (m === false) return;
        const open = nightsIn(pt, m, Math.min(AWAY, hav(pt, p) + 30)).find(x => x.ok && x.p.k !== st.nightOf[i].no); if (open) o.bad.push(`${name} ${start}, night ${i + 1}: ${p.n}, though ${open.p.n} is open`); });
    }
    const real = fetchRoute; for (const [name, w] of Object.entries(ways)) for (const line of [w.line, [...w.line].reverse()]) {
      fetchRoute = async () => ({ coords: line.map(([a, b]) => [b, a]), km: w.km, hours: w.km / 65, exact: true });
      const st = await plan({ kind: 'to', dh: 2, start: '2027-01-05', from: end(line[0]), to: end(line.at(-1)) }, planRoute); st.drive.nights.forEach((p, i) => p && look(name, st, i, p));
    }
    fetchRoute = real; return o;
  }, require('./ways.json')); await tour.ctx.close();
  check(nights.n > 180 && !nights.bad.length && nights.ask < nights.n / 15, `${nights.n} nights on winter trips are at open places; ${nights.ask} may be closed and say so, with nothing open near: ` + (nights.bad.join('; ') || 'yes'));
  // Nor longer at one place than it allows (issue #405): a rest area takes a van for one night, so the next one is somewhere else and the day says why, also for a night the traveller picked.
  const camper = await phone(browser, devices['Pixel 5'], { at: [63.18, 14.64], base: SHOWN }), stay = await camper.page.evaluate(async () => {
    await need('trip'); await need('edit'); await countriesReady; const o = { moved: 0, bad: [], limits: ['24 hours', '23 hours', '48 hours', '3 nights', '1 week', '', 'unlimited'].map((maxstay, i) => maxNights({ t: i === 5 ? 'rest' : 'mh', g: { maxstay } })).join() };
    const look = (name, st) => { let n = 0; st.nightOf.forEach(({ p, left }, i) => { const day = $('day' + i), say = /New place tonight: at most one night in a row at/.test(day?.textContent); if (!p) o.bad.push(`${name}, night ${i + 1}: none`);
      n = p && p.k === st.nightOf[i - 1]?.p?.k ? n + 1 : 1; if (p && n > maxNights(p)) o.bad.push(`${name}, night ${i + 1}: night ${n} at ${p.n}`); o.moved += !!left; if (!!left !== say || left && !day.querySelector('[data-go]')) o.bad.push(`${name}, night ${i + 1}: ${left ? 'moves without a word or a way there' : 'says it moves'}`); }); };
    for (const start of ['2027-01-03', '2027-07-03']) for (const [town, n, lat, lon] of [['Östersund', 12, 63.18, 14.64], ['Umeå', 7, 63.83, 20.26], ['Stockholm', 12, 59.33, 18.07]]) {
      const st = { ...newTrip(), dated: true, n, start, from: { name: town, lat, lon } }; route = st; openRoute(); await planDays(st, 'new'); look(`${town} ${start}`, st);
      const i = st.nightOf.findIndex(x => x.left); if (i < 0 || o.took) continue;
      // The traveller's own choice: another place for the second night holds and leaves the first alone; the full place is not offered, and asking for it anyway never gives it a second night.
      const { key, left } = st.nightOf[i], other = nightsNear(st.nightAt[i], monthOn(st, i), left.k)[1]; openNights(st, i); if (sheet.querySelector(`[data-take="${left.k}"]`)) o.bad.push(`${left.n} is offered again`);
      st.nights = { [key]: other.k }; openRoute(); await planDays(st, ''); o.took = st.nightOf[i].p.k === other.k && st.nightOf[i - 1].p.k === left.k; if (!o.took) o.bad.push('the picked night is not kept'); look('a picked night', st);
      st.nights = { [key]: left.k }; openRoute(); await planDays(st, ''); look('a full place picked', st);
    }
    return o;
  }); await camper.ctx.close();
  check(stay.limits === '1,1,2,3,7,1,Infinity' && stay.took && stay.moved >= 2 && !stay.bad.length, `no trip stays longer than a place allows; ${stay.moved} nights move on for it and say so: ` + (stay.bad.join('; ') || stay.limits));
  check(nights.seen > 100 && !nights.dark.length, `${nights.seen} visits outdoors on those trips are made by daylight: ` + (nights.dark.join('; ') || 'yes'));
  // Another traveller's spot waits for a second one; your own is there at once and says that only you see it.
  const added = await pg.evaluate(() => {
    const c = (k, by, lat) => COMM.spots.set(k, { k, t: 'camp', lat, lon: 18, n: k, g: {}, src: 'community', by, q: 0 }), has = k => userPois().some(p => p.k === k), o = [];
    c('one', 'a', 60); o.push(has('one')); c('again', 'a', 60.0005); o.push(has('one')); COMM.reports.set('one', [{ id: 'r', device: 'a', created_at: new Date().toISOString() }]); o.push(has('one')); c('two', 'b', 60.001); o.push(has('one'), has('two')); COMM.spots.clear(); COMM.reports.clear();
    c('one', 'a', 60); COMM.reports.set('one', [{ id: 'r', device: 'b', created_at: new Date().toISOString() }]); o.push(has('one')); COMM.spots.clear(); COMM.reports.clear();
    S.added.push({ k: 'x', t: 'camp', lat: 60, lon: 18, n: 'Mine', g: {} }); openPoi('x'); o.push(/Not verified yet: only you see it/.test(sheet.textContent)); S.added = []; return o.join();
  });
  check(added === 'false,false,false,true,true,true,true', 'a spot another traveller added shows once a second one agrees, your own at once: ' + added);
  await browser.close(); console.log(failed ? `${failed} failed` : 'All good'); process.exit(failed ? 1 : 0);
})();
