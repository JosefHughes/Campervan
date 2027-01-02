// Stillspot spot sheet: everything shown when a place is opened (Can I stay here?, facts, score, traveller checks
// and notes, photos). Loaded on first use, like js/act.js: a plain script sharing app.js's top-level names; its
// openPoi replaces the stub in app.js. communityBox/notesBox are only called while a spot sheet is open.
// Overnight answers and family notes shown on a spot.
const OVN = {yes: ['Overnight allowed', 'var(--good)'], day: ['Day parking only', 'var(--bad)'], tent: ['Tents only, no vans', 'var(--bad)'], private: ['Private, not open to the public', 'var(--bad)'], some: ['Overnight likely', 'var(--ink)'], rule: ['A night is fine unless signed', 'var(--ink)'], split: ['The rules disagree on nights', 'var(--mute)'], van: ['Vans can stay the night', 'var(--good)'], unknown: ['Overnight unknown', 'var(--mute)']};
// Who verified a place, and the dog and price answers: used by the spot sheet, the sleep list (js/tonight.js) and verify (js/act.js), which load this file first.
// Every place on the map was verified before it was published (tag _ok, tools/publish.py: two sources that agree, or someone who was there), or a traveller
// checked it within the year. Only a place you added yourself is not, and only you see it: [verified or mine, when, sources].
function tierOf(p) {
  const d = Math.max(0, ...(S.reports[p.k] || []).filter(r => !isTip(r)).map(r => r.t), ...(COMM.reports.get(p.k) || []).filter(r => !isTip(r) && !flagged(r.id)).map(r => Date.parse(r.created_at)));
  return d > Date.now() - 365 * 864e5 ? ['verified', d] : p.g?._ok ? ['verified', Date.parse(p.g._ok.t) || 0, p.g._ok.by] : ['mine', 0];
}
// The first line of a place: verified, by whom and when.
function tierLine(p) {
  const [tr, , by] = tierOf(p), t = p.g?._ok?.t;
  return `<p class="small" style="margin:2px 0 0;font-weight:600;color:var(--${tr === 'mine' ? 'mute' : 'good'})">${tr === 'mine' ? '<span>Not verified yet: only you see it</span>' : `<span>Verified</span> <span class="muted" style="font-weight:400">· ${by ? by.map(x => `<span>${XSRC[x]}</span>`).join(', ') + (t ? ` · <span>${monTxt(t)}</span>` : '') : `<span>${freshOf(p)[0]}</span>`}</span>`}</p>`;
}
// Who says a van can sleep here. van: the place's own website (a night's price for a van, its season read with its pitches for vans in Iberia, or First Camp's page on its motorhome pass, _pass), or a
// motorhome place's town or tourist board, unless its page speaks only of parking (_list.park), or the map for a verified place: a motorhome place there (not one only a business directory
// calls so), or a campsite tagged for motorhomes or caravans (28 Dec 2026: right at all 15 whose own page could be read, while power at a campsite was right at 3 of 5, so that is no yes);
// rule: the country's rule for rest areas; some: a verified place to sleep, though no source speaks of vans.
const vanTag = g => ['motorhome', 'caravans'].find(k => YES.has(g[k]));
// How well a yes for vans stands: 2 the place, its town or a traveller says so, 1 the map does, 0 nobody.
function vanSaid(p) {
  const [ov] = overnightInfo(p), g = p.g || {}, l = g._list; if (ov !== 'likely') return ov === 'yes' ? 2 : 0;
  if (g._web?.pr || g._pass || g._live && !g._live.gone || l && !l.park && (p.t === 'mh' || ['charge', 'motorhome', 'caravans'].some(k => l.has.includes(k)))) return 2;
  return +!!(g._ok && !l?.park && p.t !== 'rest' && g.motorhome !== 'no' && (vanTag(g) || p.t === 'mh' && p.src !== 'ov'));
}
function nightSay(p) {
  const [ov, src] = overnightInfo(p), g = p.g || {}; if (ov !== 'likely') return [...OVN[src[0] === 'Two rules:' ? 'split' : ov], src];
  const van = vanSaid(p), [a, col] = OVN[van ? 'van' : src[0] === 'Rest area rule:' ? 'rule' : 'some'];
  return [a, van && closedNow(p) ? 'var(--ink)' : col, ...g._web?.pr ? [webTxt(g._web), g._web.pq] : [g._pass ? webTxt(PASS) : van === 1 ? vanTag(g) ? tagTxt(g, vanTag(g)) : ['Motorhome area on the map'] : src]];
}
// A source's pieces; names of towns, boards and registers are left as they are.
const pieces = src => src.map((x, i) => `<span${/^\(.+\),?$/.test(x) || src[i - 1] === 'Listed by' ? ' translate="no"' : ''}>${esc(x)}</span>`).join(' ');
const DOG = {yes: ['Dogs allowed', 'var(--good)'], leashed: ['Dogs allowed on a lead', 'var(--good)'], no: ['No dogs', 'var(--bad)']};
const dogNorm = v => ({yes: 'yes', permissive: 'yes', unleashed: 'yes', designated: 'yes', leashed: 'leashed', no: 'no'})[v];
const webTxt = w => ['Its own website, checked', monTxt(w.t)], monTxt = d => MON[+d.slice(5, 7) - 1] + ' ' + d.slice(0, 4);
// [answer or '', source, quote from the website]
function dogInfo(p) {
  const mine = (S.reports[p.k] || []).filter(r => r.dog).at(-1); if (mine) return [mine.dog, youOn(mine)];
  const rs = recentRs(p, 730).filter(r => dogNorm(r.dog)); if (rs.length) { const r = newest(rs); return [dogNorm(r.dog), byWho([r])]; }
  const g = p.g || {}, wb = g._web;
  if (wb?.dog) return [wb.dog, webTxt(wb), wb.q];
  if (dogNorm(g.dog)) return [dogNorm(g.dog), edTxt(g)];
  return ['', ['Not known yet']];
}
const cost = g => /[1-9]/.test(g.charge) ? g.charge : ''; // "yes", "free" and "0" are no amount
// Older reports stored a bare number in the phone's own currency.
const amountTxt = a => !a ? '' : /^[\d.,]+$/.test(a) ? a + ' ' + S.settings.cur : a;
// What a van pays a night, as its own website says (tools/onsite.py): "250–350 SEK", or "from" and "250 SEK".
const webFee = ({pr: [lo, hi], cu = 'SEK'}) => !hi ? ['from', `${lo} ${cu}`] : [`${lo === hi ? lo : `${lo}–${hi}`} ${cu}`];
// The lowest price a night a place is known to ask, and its currency: from its website, a page read by hand (tools/listed.py), or the map while its entry is
// under two years old. Beside the places' own websites (27 Dec 2026) 21 of 25 such map prices were right or within a tenth, of the older ones 10 of 15.
const askFee = g => { if (g._web?.pr) return [g._web.pr[0], g._web.cu || 'SEK']; const m = (g._list?.has.includes('charge') || Date.now() - Date.parse(g._ed) < 731 * 864e5) && /^(\d+(?:\.\d\d)?)(?:–[\d.]+|\+)? ([A-Z]{3})$/.exec(g.charge); return m ? [+m[1], m[2]] : null; };
// [free, paid or '', source, [amount], quote, 1 when paying is up to you]
function feeInfo(p) {
  const mine = (S.reports[p.k] || []).filter(r => r.price).at(-1); if (mine) return [mine.price, youOn(mine), [amountTxt(mine.amount)]];
  const rs = recentRs(p).filter(r => r.price === 'free' || r.price === 'paid'); if (rs.length) { const r = newest(rs); return [r.price, byWho([r]), [r.amount]]; }
  const g = p.g || {}, wb = g._web; if (wb?.pr) return ['paid', webTxt(wb), [...webFee(wb), wb.two ? 'a night for two adults' : 'a night', wb.pr[2] && wb.pr[2] < new Date().getFullYear() ? `(${wb.pr[2]})` : ''], wb.pq];
  const by = g._list?.has.some(k => k === 'fee' || k === 'charge') ? listTxt(g._list) : edTxt(g); if (g.fee === 'no') return ['free', by]; if (g.fee && !/^(unknown|n[oi]\b.*)$/.test(g.fee) || cost(g)) return ['paid', by, g._list?.two && g._list.has.includes('charge') ? [cost(g), 'a night for two adults'] : [cost(g)], '', +(g.fee === 'donation')];
  if (p.t === 'rest' && g._pub && !g.fee && overnightOf(p) !== 'day') return ['free', ['Rest areas on public roads are free']];
  return ['', ['Not known yet']];
}
// Toilets on site, or a mapped toilet within 150 m (tag _wc, tools/toilets.py): what makes a free car park a good night. Not while they are shut for winter,
// as the scenic route's page about the stop says (_tour, tools/nvdb.py), else the road authority's register (_nvdb, _trv), or the town's own page (_list).
const wcCut = g => (g._tour || g._nvdb || g._trv || g._list)?.wc;
const hasWc = (g, m) => (YES.has(g.toilets) || g._wc != null) && !inCut(wcCut(g), m);
// Medals for sights (Josef 2026-12-20), only from travellers' own 1-5 star ratings given when they slept within 15 km:
// latest per traveller in two years, five raters or more. Gold 4.5+, silver 4+, bronze 3.5+. Never seeded or guessed.
const MEDALS = [[4.5, 'Gold', '#e8c060'], [4, 'Silver', '#c9d1d9'], [3.5, 'Bronze', '#d08a52']];
window.StillSync?.grades?.().then(g => { COMM.grades = g; }).catch(() => {});
function medalOf(id) {
  const last = new Map(); for (const x of COMM.grades || []) if (x.sight === id && Date.now() - Date.parse(x.created_at) < 730 * 864e5 && !flagged(x.id)) last.set(x.device || x.id, x);
  const v = [...last.values()]; if (v.length < 5) return null; const avg = v.reduce((a, x) => a + x.stars, 0) / v.length, m = MEDALS.find(m => avg >= m[0]);
  return m && {name: m[1], c: m[2], avg, n: v.length};
}
const medalChip = id => { const m = medalOf(id); return m ? ` <span class="small" style="white-space:nowrap"><span style="color:${m.c}" aria-hidden="true">●</span> <span>${m.name}</span> <span>${m.avg.toFixed(1)} ★ · ${m.n} ratings</span></span>` : ''; };
// A sight as a photo with its name on it (inner: more lines under the name); the drawn landscape shows until the photo is in, or
// where there is none yet. The photographers are named in legal.html#photos.
const shortName = L => L.name.replace(/(,| \().*/, '');
const whyOf = (id, tag = 'small') => C.WHY[id] ? `<${tag} class="why" translate="no">${esc(C.WHY[id])}</${tag}>` : ''; // why stop here
const worthOf = id => { const h = (C.SEE[id] || [2, 8])[1]; return h < 8 ? `Worth ${h} h` : h < 16 ? 'Worth a day' : `Worth ${h / 8} days`; };
const shot = (L, inner = '', cls = '') => `<figure class="shot ${cls}">${C.PH[L.id] ? `<img src="data/photos/${L.id}.webp" alt="" decoding="async">` : ''}<figcaption class="cap">${inner.replace('{name}', `<b translate="no">${esc(shortName(L))}</b>`)}</figcaption></figure>`;
// A photo that is not on the phone, without signal, leaves the drawn landscape instead of a broken picture.
addEventListener('error', e => e.target.matches?.('img[src^="data/photos/"]') && e.target.remove(), true);
// A free photo that shows the place itself, each one looked at by hand (tools/photos_pick.json, id = the place's key), or ''.
const picId = p => { const id = p.k.replace(/:/g, '_'); return C.PH?.[id] ? id : ''; };
const placeShot = id => `<figure class="shot own"><img src="data/photos/${id}.webp" alt="Photo of this place" decoding="async"></figure>`;
// The sight (quest landmark, js/quests.js) within 15 km of a place: [landmark, tier 1 must-see / 2 gem], nearest first, or null.
function sightNear(p) {
  if (p._sn !== undefined && C.SEE) return p._sn; let best = null, bd = 15;
  for (const L of Object.values(C.LM || {})) { if (Math.abs(L.lat - p.lat) > .14) continue; const d = hav(L, p); if (d <= bd) { bd = d; best = [L, (C.SEE?.[L.id] || [1])[0]]; } }
  return C.SEE ? (p._sn = best) : best;
}
// Toilets, water, power and emptying: what is there first, then what is not, then what nobody has said yet.
const BASICS = [['Toilets', 'toilets'], ['Water', 'drinking_water'], ['Power', 'power_supply'], ['Dump', 'sanitary_dump_station']];
const SHOWER = ['Showers', 'shower'], KITI = {toilets: 'wc', power_supply: 'ev', drinking_water: 'water', sanitary_dump_station: 'dump'}; // the map pins' own glyphs
// What is known of each at a place (in month m, 0-11, today's without one): [label, 0 there is / 1 there is none / 2 nobody has said, true while its toilets are shut for winter].
function kitOf(p, kit = BASICS, m) {
  const g = p.g || {}, seen = new Set([...S.reports[p.k] || [], ...recentRs(p).filter(r => !flagged(r.id))].flatMap(r => r.has || []));
  return kit.map(([l, k]) => { const off = k === 'toilets' && inCut(wcCut(g), m), v = off || g[k]; return [l, seen.has(l) || tagSays(v) || k === 'toilets' && hasWc(g, m) ? 0 : tagSays(v) === 0 || off ? 1 : 2, off, k]; });
}
const basics = p => `<ul class="basics">${kitOf(p).sort((a, b) => a[1] - b[1]).map(([l, s, off]) => `<li class="${['yes', 'no', ''][s]}">${mark(['var(--good)', 'var(--bad)', ''][s], ['Yes', 'No', 'Not known yet'][s])}<span>${off && s ? 'Toilets closed for winter' : l}</span></li>`).join('')}</ul>`;
// The same as signs, always in this order, for comparing places: with words on the best bet, which so explains the signs in the rows below it.
// Toilets known to be missing or shut are said in words every time, so a row without the sign means nobody has told us.
const kitSigns = (p, m) => { const kit = kitOf(p, [BASICS[0], BASICS[2], BASICS[1], SHOWER, BASICS[3]], m), [, wc, off] = kit[0], on = kit.filter(x => !x[1]); return !on.length && wc !== 1 ? '' : `<span class="kit">${wc === 1 ? `<span>${off ? 'Toilets closed for winter' : 'No toilets'}</span>` : ''}${on.map(([l, , , k]) => `<span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${C.TYPES[KITI[k]]?.icon || 'M4 21V7.5a4 4 0 0 1 8 0V9M7 13a5 4 0 0 1 10 0zM8 17l-.7 3M12 17v3M16 17l.7 3'}"/></svg><span>${l}</span></span>`).join('')}</span>`; };
// What a night costs, in one or two words, or '' where nobody has said.
const feeTag = p => { const [f, s, a, q, vol] = feeInfo(p); return vol ? '<span>Voluntary fee</span>' : q ? webFee(p.g._web).map(x => `<span>${x}</span>`).join(' ') : f === 'paid' && SITE.has(s[0]) && askFee(p.g) ? `<span>${esc(a[0])}</span>` : f && `<span${f === 'free' ? ' class="free"' : ''}>${f === 'free' ? 'Free' : 'Paid'}</span>`; };
const SITE = new Set(['Its own website, checked', 'Listed by', 'OpenStreetMap, edited']); // sources whose price is an amount we can compare; a traveller's own answer goes before them
// A motorhome place, or a free campsite, whose winter nobody has told us (November to March, north of the Alps). Most are open then, so unlike openIn -1 it is no warning, but it is said. waits(): a place known to be open goes before
// it, unless it is free: of the free ones we know the winter of, 87% stay open, of the paid ones in the Nordics 63% (January 2027).
const cold = (m = new Date().getMonth()) => m >= 10 || m <= 2, waits = (p, m) => unsaid(p, m) && feeInfo(p)[0] !== 'free';
const unsaid = (p, m) => cold(m) && (p.t === 'mh' || p.t === 'camp') && p.lat > 45 && !p.mine && openIn(p, m) === null && !communityOk(p.k) && !cutNow(p, m);
// Its type first, whether it may be shut (in month m, 0-11, today's without one), then what else there is to say. A place with no name of its own is titled by its type, so that is not said again.
const noteLine = (p, notes, m, bare) => { const all = [p.n && !bare && `<span>${esc(C.TYPES[p.t].label)}</span>`, !closedNow(p, m) && openIn(p, m) === -1 && '<span class="heed">may be closed in winter</span>', unsaid(p, m) && '<span>winter opening not known</span>', notes].filter(Boolean).join(' · '); return all && `<small class="notes">${all}</small>`; };
// All of it on a card, below its name. On a small phone the type gives way to the notes, so that Navigate stays on the first screen.
const ansLine = (p, notes) => { const fee = feeTag(p); return `<span class="ans">${fee && `<span class="fee">${fee}</span>`}${kitSigns(p)}${noteLine(p, notes, undefined, notes && innerHeight < 700)}</span>`; };
// A place in any list of nights, each answer always at the same spot: its name and how far, may I stay and what it costs, what is there, then notes.
const nightItem = (p, far, {attr = 'data-k', lead = '', notes = '', shut = '', mon} = {}) => `<li><button class="night" ${attr}="${esc(p.k)}">${picId(p) ? `<i class="ti"><img src="data/photos/${picId(p)}.webp" alt="" loading="lazy" decoding="async"></i>` : typeIcon(p.t)}<b>${isTop(p) ? '<span style="color:var(--gold)">★</span> ' : ''}${nameHtml(p)}</b><span class="km">${far}</span><small>${lead && `<span>${lead}</span> · `}${stayLine(p, shut)}</small><span class="fee">${feeTag(p)}</span><span class="has">${kitSigns(p, mon)}${noteLine(p, notes, mon)}</span></button></li>`;
// May I stay the night, in the words and colour of the place's own page (nightSay), or shut: what closes it now. Never only how sure we are: "Unchecked" was
// said both of rest areas where a night is fine and of car parks nobody knows.
const stayLine = (p, shut) => { const [a, col] = nightSay(p); return shut ? `<span class="may heed">${shut}</span>` : `<span class="may" style="color:${col}">${a}</span>`; };
// What a tag of the map says in plain words: 1 there is, 0 there is none, else nobody can tell and the page says nothing (never the tag's own value).
const SAYS = /^(y|yes\b.*|0?\.?[1-9].*|cee.*|hot|warm|cold|indoor|outdoor|wlan|wired|terminal|customers?|designated|public|permissive|allowed|only|leashed|unleashed|unisex|flush|pitlatrine|outhouse|treated|mineral|fountain|water_tap|refill|pump|campfire|firepit)$/;
const tagSays = v => SAYS.test(v || '') ? 1 : /^(no|none|unsafe|legal:no)$/.test(v || '') ? 0 : null;
// "48 hours", "72h", "1 week": how long a van may stay, or '' for no limit and for what is not a plain length of time.
function maxStay(v) {
  const [, n, u] = /^(\d+) *(min|h|d|n|w)[a-z]*$/.exec(v || '') || [], m = n * {min: 1, h: 60}[u];
  return !u ? '' : u === 'w' ? n * 7 + ' days' : u === 'n' ? `${n} night${n > 1 ? 's' : ''}` : u === 'd' ? `${n} day${n > 1 ? 's' : ''}` : m > 60 && m % 60 === 0 ? m / 60 + ' hours' : m + ' min';
}
function facts(g, stay) {
  const out = [], yn = (k, label) => { const y = tagSays(g[k]); if (y != null) out.push(`<span class="${y ? 'yes' : 'no'}">${label}${y ? '' : '<span>: no</span>'}</span>`); };
  if (stay) {} else if (g.fee === 'no') out.push('<span class="yes">Free</span>'); else if (g.fee === 'yes' || cost(g)) out.push(`<span>Paid${cost(g) ? ': ' + esc(cost(g)) : ''}</span>`);
  if (!stay) for (const [l, k] of BASICS) yn(k, l === 'Dump' ? 'Dump station' : l); // a place to sleep answers these at the top (basics)
  if (/^(boil|untreated)$/.test(g.drinking_water)) out.push('<span class="no">Boil the water first</span>');
  if (g._wc != null && !YES.has(g.toilets) && hasWc(g)) out.push(`<span class="yes">Toilet ${g._wc} m away</span>`); yn('shower', 'Showers'); if (g._wcs) out.push('<span>Toilets: campsites with showers have them</span>'); yn('internet_access', 'Wi-Fi'); if (!stay) yn('dog', 'Dogs');
  yn('motorhome', 'Motorhomes'); yn('caravans', 'Caravans'); yn('tents', 'Tents'); yn('fireplace', 'Fire pit'); yn('bin', 'Bins'); yn('quiet', 'Quiet'); yn('flat', 'Flat');
  if (g.wheelchair) out.push({yes: '<span class="yes">Wheelchair accessible</span>', designated: '<span class="yes">Wheelchair accessible</span>', limited: '<span>Partly wheelchair accessible</span>', no: '<span class="no">Not wheelchair accessible</span>'}[g.wheelchair] || '');
  if (/^(basic|standard|serviced|deluxe)$/.test(g.camp_site)) out.push(`<span>${esc({basic: 'Basic site', standard: 'Standard site', serviced: 'Serviced site', deluxe: 'Deluxe site'}[g.camp_site])}</span>`);
  const room = [g['capacity:caravans'], g.capacity].find(v => /^[1-9]\d*( ?[-–] ?\d+)?$/.test(v)); if (room) out.push(`<span>${room} places</span>`);
  if (maxStay(g.maxstay)) out.push(`<span><span>Max stay</span> <span>${maxStay(g.maxstay)}</span></span>`);
  if (g.seasonal && !/^(no|all)$/.test(g.seasonal)) out.push('<span>Seasonal</span>');
  if (g.at && !C.TYPES[g.at]) out.push(`<span>At ${esc(g.at)}</span>`);
  return out.sort((a, b) => a.includes('class="no"') - b.includes('class="no"')).join('');
}
// Double XP where the map is thin: fewer than 3 traveller checks within 25 km in the last 90 days.
function sparseAt(p) {
  let n = 0; for (const rs of COMM.reports.values()) for (const r of rs) if (Date.now() - Date.parse(r.created_at) < 90 * 864e5 && hav(p, r) < 25 && ++n >= 3) return false;
  return true;
}
const allYear = p => !!openMonths(p)?.every(Boolean);
// Is it open now? [answer, colour, source, quote, links] from its own website or the map; a campsite that says nothing gets a plain
// "not known" with the way to ask: always in winter, in summer only once we have looked for the dates. A road closed for winter goes
// before all of it. Nothing to say: null.
const byMonth = c => MON[(c[1] / 100 | 0) - (c[1] % 100 < 30)];
const cutTxt = ({g}) => inCut(g._cut) ? `Road usually closed for winter, until ${byMonth(g._cut)}` : g._nvdb.cut[2] ? 'Rest area closed for winter' : `Rest area closed for winter, until ${byMonth(g._nvdb.cut)}`;
// When the stop's toilets are open, in the words of its own page: [answer, colour, source, quote, link], or null; nothing while the whole stop is closed.
function wcRow(p) {
  const v = p.g?._tour || p.g?._trv || p.g?._list, c = v?.wc; if (!v?.q || closedNow(p)) return null;
  return [c ? c[2] ? 'Toilets closed for winter' : `Toilets open ${byMonth([0, c[1]])} to ${MON[(c[0] / 100 | 0) - (c[0] % 100 < 3 ? 2 : 1)]}` : 'Toilets open all year', inCut(c) ? 'var(--bad)' : 'var(--good)', ...v === p.g._trv ? [["The road authority's register, checked", monTxt(v.t)], v.q, srcLink('https://www.trafikverket.se/resa-och-trafik/vag/rastplatser/')] : [v.w ? listTxt(v) : webTxt(v), v.q, srcLink(v.u)]];
}
const srcLink = u => `<a class="tap" href="${esc(u)}" target="_blank" rel="noopener">Source</a>`;
const roadReg = v => [["The road authority's register, checked", monTxt(v.t)], '', srcLink(`https://vegkart.atlas.vegvesen.no/#valgt:${v.id}:39`)];
function openRow(p) {
  if (cutNow(p)) return [cutTxt(p), 'var(--bad)', ...inCut(p.g._cut) ? [['Usual dates. They move with the snow.'], '', srcLink(p.g._cut[2])] : roadReg(p.g._nvdb)];
  const g = p.g || {}, m = new Date().getMonth(), o = openMonths(p), s = openIn(p, m), w = saysOpen(g), src = w === g._list ? listTxt(w) : w.t ? webTxt(w) : edTxt(g);
  const quiet = unsaid(p, m), saw = !o && (quiet || p.t === 'camp' && p.lat > 45 && g.fee !== 'no' && !communityOk(p.k)) && (g._ask || g._web); // looked for the dates and found none
  if (s === null && !saw && !quiet || o && !o.some(Boolean)) return null;
  const ask = s === 1 ? '' : askLinks(g);
  if (!o) return [s || quiet ? 'Winter opening: not known yet' : 'Opening dates: not known yet', s ? 'var(--gold)' : 'var(--mute)', [...s ? ['Many campsites close for winter. Ask before you drive there.'] : [], ...saw ? ['We looked and found no opening dates.', monTxt(saw.t)] : []], '', ask];
  if (o.every(Boolean)) return ['Open all year', 'var(--good)', ...w === g._nvdb ? roadReg(w) : [src, w.oq || w.q]];
  if (!s && w.shut > new Date().toISOString().slice(0, 7)) return [`Closed until ${MON[w.shut.slice(5) - 1]}`, 'var(--bad)', src, w.oq || w.q, ask]; // when it closes again, nobody says
  let a = m; while (!o[a]) a = (a + 1) % 12; let b = a; while (o[(a + 11) % 12]) a = (a + 11) % 12; while (o[(b + 1) % 12]) b = (b + 1) % 12; // the season it is in, else the next one
  return s ? [`Open ${MON[a]} to ${MON[b]}`, 'var(--good)', src, w.oq || w.q] : [`Likely closed in ${MON[m]}. Usually open ${MON[a]} to ${MON[b]}`, 'var(--bad)', src, w.oq || w.q, ask];
}
// The sentences its website says it in, for the facilities only the website told us about.
const saidBox = w => w?.has ? `<details class="small muted said"><summary><span>What its own website says</span> · <span>${monTxt(w.t)}</span></summary>${[...new Set(Object.values(w.has))].map(q => `<p translate="no">"${esc(q)}"</p>`).join('')}</details>` : '';
// Its website. Where the map's no longer works (_gone) the page that lists the place stands in, and where the map has none its own page we read (_list).
const siteOf = g => g.website && !g._gone ? (/^https?:\/\//.test(g.website) ? g.website : 'https://' + g.website) : (g._gone || g._list?.own) && g._list?.u || '';
// How to ask the place itself: the number on its own website (tools/phones.py), else the map's first, "+44 (0)1235" dialled without the 0, and its own website or the page it takes bookings on. As links
// in the answers nobody knows and in the last fold; as one button beside Navigate, a call before a website.
const telOf = g => (g._tel?.[0] || g.phone || '').split(/[;,/]/)[0].trim(), telTo = t => 'tel:' + esc(t.replace(/\(0\)|[^+\d]/g, '')), webOf = g => siteOf(g) || g._ask?.u || g._book?.u || '';
const askLinks = g => [telOf(g) && `<a class="tap" href="${telTo(telOf(g))}" translate="no">${esc(telOf(g))}</a>`, webOf(g) && `<a class="tap" href="${esc(webOf(g))}" target="_blank" rel="noopener">Website</a>`].filter(Boolean).join(' · ');
const askBtn = (g, cls = 'btn alt') => telOf(g) ? `<a class="${cls}" id="pAsk" href="${telTo(telOf(g))}">${ICO.tel} <span>Call</span></a>` : webOf(g) ? `<a class="${cls}" id="pAsk" href="${esc(webOf(g))}" target="_blank" rel="noopener">${ICO.web} <span>Website</span></a>` : '';
// An answer's sign: a tick, a cross, a dash or a warning in its colour, else a question mark.
const MARK = {'var(--good)': 'M5 13l4.5 4.5L19 8', 'var(--bad)': 'M7 7l10 10M17 7L7 17', 'var(--ink)': 'M6 12h12', 'var(--gold)': 'M12 5v9M12 18.5v.01'};
const mark = (col, say) => `<i ${say ? `role="img" aria-label="${say}"` : 'aria-hidden="true"'}>${MARK[col] ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="${MARK[col]}"/></svg>` : '?'}</i>`;
// One answer: [answer, colour, source, quote, links]. The answer is always on screen; a tap opens where it comes from.
function answer(a, col, src, q, more, sub) {
  const why = `${src[0] === 'Not known yet' ? '' : `<span class="muted">${pieces(src)}</span>`}${q ? `<span translate="no">"${esc(q)}"</span>` : ''}${[more].flat().map(x => x ? `<span>${x}</span>` : '').join('')}`;
  const top = `${mark(col)}<b>${[a].flat().map(x => `<span>${esc(x)}</span>`).join(' ')}${sub ? `<small>${sub}</small>` : ''}</b>`;
  return `<li style="--c:${col}">${why ? `<details><summary>${top}</summary><div class="small">${why}</div></details>` : `<div>${top}</div>`}</li>`;
}
// First Camp's motorhome pass (read twice on its page, December 2026): one price a night (tag _pass, tools/listed.json) all year but on these days. A member's
// price, so it stands below the ordinary one and never counts in the list, the price filter or the ranking. Next year's terms are not known: it then disappears.
const PASS = {y: 2027, t: '2026-12-27', off: [[326, 329], [506, 507], [515, 517], [625, 626], [705, 815]], u: 'https://en.firstcamp.se/motorhome-pitches/camper-card'};
function passOf(p) {
  const d = new Date(), day = (d.getMonth() + 1) * 100 + d.getDate(), v = p.g?._pass; if (!v || d.getFullYear() !== PASS.y || PASS.off.some(c => closedIn(c, day)) || closedNow(p)) return [[], ''];
  return [[`<span>The pass costs 299 SEK a year, for members. Joining is free. Book in First Camp's app.</span> <span>Not valid at Easter, Ascension, Pentecost or Swedish Midsummer, nor from 5 July to 15 August.</span>`, srcLink(PASS.u)], `<span>${esc(v)}</span> <span>with First Camp's motorhome pass</span>`];
}
// The first screen of a place to sleep: how sure we are, may I stay, is it open, what does it cost, what is there.
function stayTop(p) {
  const stay = answer(...nightSay(p)), [fe, fs, fa, fq, vol] = feeInfo(p), op = openRow(p) ? answer(...openRow(p)) : '', [more, sub] = passOf(p), bk = fe !== 'free' && !fa?.[0] && p.g?._book; // no price on its own pages, only in its booking
  return `${tierLine(p)}
    <ul class="stay">${closedNow(p) ? op + stay : stay + op}${bk ? answer('Price: shown when you book', 'var(--ink)', webTxt(bk), bk.q, [`<a class="tap" href="${esc(bk.u)}" target="_blank" rel="noopener">Website</a>`, ...more], sub) : answer(fe === 'free' ? 'Free' : vol ? ['Voluntary fee', ...fa.filter(Boolean)] : fe === 'paid' ? (fa?.[0] ? ['Paid:', ...fa.filter(Boolean)] : 'Paid') : 'Price: not known yet', fe === 'free' ? 'var(--good)' : fe ? 'var(--ink)' : 'var(--mute)', fs, fq, fe ? more : [askLinks(p.g || {}), ...more], sub)}<li>${basics(p)}</li></ul>`;
}
// A town's rule is about its streets and car parks, so a campsite only shows one that covers a whole park.
const ruleFor = p => { const tw = townAt(p); return p.t === 'camp' && tw?.[4] !== 'park' ? null : tw; };
// A municipality's rule for its streets stands open only where it can change the answer above it. Where the place's own page, its town or a register already takes vans, or
// a general camping ban meets the road authority's yes, it waits in the fold "Overnight rules". A rule for that very spot (no border) or one that names rest areas stays open.
const ruleShut = (p, tw) => { if (!tw?.[8]) return false; const a = nightSay(p)[0]; return a === OVN.van[0] || tw[4] === 'cap' && (a === OVN.yes[0] || a === OVN.rule[0]) && !/rest areas/i.test(tw[5]); };
// The rule in words with its source, here and on a sight's page (js/play.js).
const ruleLine = tw => tw ? `<p class="small" style="margin:10px 0 0"><b>Local rule, <span translate="no">${esc(tw[0])}</span>:</b> <span data-tw${TWTR[tw[5]] ? '' : ' lang="en"'}>${esc(TWTR[tw[5]] || tw[5])}</span> <a class="tap" href="${esc(tw[6])}" target="_blank" rel="noopener">Source</a> <span class="muted">· ${monTxt(tw[7])}</span></p>` : '';
// A rest area in two parts, most often one on each side of the road: the same name but for its side or number, at most 1.2 km apart.
const SIDES = /^(rastplats|rasteplass|norra|södra|östra|västra|norr|söder|öst|väst|nord|syd|sør|øst|vest|[nsöv]|[12]|ii?)$/, bare = p => (p.n || '').toLowerCase().split(/[\s,]+/).filter(w => !SIDES.test(w)).join(' ');
const isTwin = (p, q) => p !== q && p.t === 'rest' && q.t === 'rest' && hav(p, q) < 1.2 && !!bare(p) && bare(p) === bare(q);
const twinOf = p => p.t === 'rest' ? [...POI.values()].find(q => isTwin(p, q)) : undefined;
// Below Navigate: who agrees, the local rule (tw), dogs and noise.
function stayMore(p, tw) {
  const [dg, ds, dq] = dogInfo(p), nz = noiseRow(p), wc = wcRow(p), lv = p.g?._live;
  const tn = twinOf(p);
  return `${lv?.q && !lv.gone && !openRow(p) ? `<p class="small" style="margin:10px 0 0" translate="no">"${esc(lv.q)}"</p>` : ''}${crossLine(p)}${ruleLine(tw)}
    <ul class="stay">${tn ? answer('Two rest areas here', 'var(--ink)', ['Beside a motorway you usually reach only the one on your side of the road.'], '', `<span>${kmTxt(hav(p, tn))} away</span> · <button class="link" id="pTwin">Open the other one</button>`) : ''}${wc ? answer(...wc) : ''}${nz ? answer(...nz) : ''}${answer(dg ? DOG[dg][0] : 'Dogs: not known yet', dg ? DOG[dg][1] : 'var(--mute)', ds, dq)}</ul>`;
}
// Town rules in the traveller's language come with this screen (data/towns.<lang>.json), not with the first one.
let TWTR = {}; if (window.StillLang?.lang !== 'en') fetch(`data/towns.${StillLang.lang}.json`).then(r => r.json()).then(o => { TWTR = o; for (const e of document.querySelectorAll('[data-tw]')) if (o[e.textContent]) { e.textContent = o[e.textContent]; e.removeAttribute('lang'); } }).catch(() => {});
// Which independent sources agree a van can sleep here; three, one of them a traveller who stayed, make a top spot.
const XSRC = {map: 'OpenStreetMap', site: 'its own website', town: 'the town or tourist board', club: 'a camping association', reg: 'the official register', road: 'the road authority', person: 'someone who was there', traveller: 'a traveller who stayed', you: 'you', register: 'the official register', website: 'its own website', osm: 'an OpenStreetMap survey'};
function crossLine(p) {
  const s = crossOf(p); if (s.length < 2 || !s.some(x => x === 'traveller' || x === 'you')) return ''; // without a traveller the first line already names them
  const n = s.filter(x => x === 'traveller').length, list = [...new Set(s)].map(x => x === 'traveller' && n > 1 ? n + ' travellers who stayed' : XSRC[x]);
  return `<p class="small" style="margin:4px 0 0">${isTop(p) ? '<b style="color:var(--gold)">★ <span>Top spot</span></b> · ' : ''}<span>${s.length} sources agree:</span> ${list.map(x => `<span>${esc(x)}</span>`).join(', ')}${isTop(p) ? '' : ' <span class="muted">· <span>A top spot needs 3, one of them a traveller who stayed.</span></span>'}</p>`;
}
// Your own nights at a spot. One you slept well at comes 5 km closer in every list, a noisy one 15 km further away.
const ratedByMe = p => (S.tips || []).some(x => x.k === p.k && x.stars);
const sleptAt = k => S.checkins.filter(c => c.key === k);
// Vans moved on from here in the last 60 days, newest first, one per traveller: [{t, ko: who, kt: part of the day}].
const KBY = {police: 'by the police or a ranger', owner: 'by the owner or a guard'}, KAT = {evening: 'in the evening', night: 'at night', morning: 'in the morning'};
function knocks(p) {
  const by = new Map(), add = (r, t, d) => { if (r.ko && Date.now() - t < 60 * 864e5 && !(by.get(d)?.t > t)) by.set(d, {t, ko: r.ko, kt: r.kt}); }, me0 = window.StillSync?.device || 'me';
  for (const r of COMM.reports.get(p.k) || []) if (!flagged(r.id)) add(r, Date.parse(r.created_at), r.device || r.id);
  for (const r of S.reports[p.k] || []) add(r, r.t, me0);
  return [...by.values()].sort((a, b) => b.t - a.t);
}
function knockBox(p) {
  const ks = knocks(p), k = ks[0]; if (!k) return '';
  const more = [KBY[k.ko], KAT[k.kt], ks.length > 1 && ks.length + ' vans in 60 days'].filter(Boolean);
  return `<div class="fresh" id="pKnock"><i style="background:var(--bad)"></i><div><b><span>Moved on here</span> <span>${agoD((Date.now() - k.t) / 864e5)}</span></b>${more.length ? '<br>' + more.map(x => `<span>${x}</span>`).join(' · ') : ''}</div></div>`;
}
// Where you checked in to sleep in the last 14 hours, unless you were moved on from there.
const bedNow = () => S.checkins.filter(c => Date.now() - c.t < 14 * 36e5 && c.told !== 'moved').at(-1);
// A place that can take you tonight: not banned, private, closed, too small, moved on lately or only in a directory.
// How many km further an open place may lie before it beats asking at a campsite that may be closed for winter, tonight and on a trip.
const ASK_KM = 50;
const mayStay = p => !p.g?._dir && ['yes', 'likely'].includes(overnightOf(p)) && !noFit(p) && !closedNow(p) && !knocks(p).length;
const ownK = p => { if (knocks(p).length) return 20; const q = (S.reports[p.k] || []).filter(r => r.quiet).at(-1)?.quiet; return !q ? 0 : q < 3 ? 15 : q > 3 && sleptAt(p.k).length ? -5 : 0; };
// Without a night of your own, a place that is likely loud counts 10 km further away, one that may be 3 km.
const nightK = p => ownK(p) || [0, 3, 10][noiseOf(p)?.lvl] || 0;
// Will it be quiet? lvl 0 likely quiet, 1 some noise, 2 likely loud: what stayers said first (you, then others), else how far the
// nearest railway, motorway and main road are (tag _n, tools/noise.py). Null when nobody knows. near: what can be heard, loudest first.
// Each kind: [name, loud within m, may be heard within m, what to expect]. How busy a main road is, the map does not know: never "loud".
const NOISE = [['Railway', 200, 1000, 'Trains may pass at night.'], ['Motorway', 250, 1000, 'You will probably hear it all night.'], ['Main road', 0, 300, 'How loud depends on its traffic.']];
function noiseOf(p) {
  const mine = (S.reports[p.k] || []).filter(r => r.quiet).at(-1), rs = mine ? [mine] : recentRs(p, 1095).filter(r => r.quiet && !flagged(r.id)), n = p.g?._n;
  if (!rs.length && !n) return null;
  const near = NOISE.map((k, i) => ({k, m: n?.[i] || 0})).filter(x => x.m && x.m <= x.k[2]).sort((a, b) => (b.m <= b.k[1]) - (a.m <= a.k[1]) || a.m / a.k[2] - b.m / b.k[2]);
  if (!rs.length) return {lvl: !near.length ? 0 : near[0].m <= near[0].k[1] ? 2 : 1, near};
  const q = rs.reduce((a, r) => a + r.quiet, 0) / rs.length;
  return {lvl: q < 3 ? 2 : q < 4 ? 1 : 0, near, said: mine ? youOn(mine) : [`Rated by ${rs.length} traveller${rs.length > 1 ? 's' : ''}`]};
}
const noiseAt = x => `${x.k[0]} about ${x.m} m away`, also = near => near.flatMap((x, i) => i ? ['·', noiseAt(x)] : [noiseAt(x)]);
// The answer in a spot's list: [answer, colour, source or what to expect].
function noiseRow(p) {
  const v = noiseOf(p); if (!v) return null; const {lvl, near, said} = v, col = ['var(--good)', 'var(--ink)', 'var(--bad)'][lvl];
  if (said) return [['Quiet nights', 'Some noise at night', 'Noisy nights'][lvl], col, [...said, ...(near.length ? ['·', ...also(near)] : [])]];
  if (!lvl) return ['Likely quiet', col, ['No railway or motorway within 1 km and no main road close by, says the map.']];
  return [noiseAt(near[0]), lvl === 2 ? 'var(--gold)' : col, [lvl === 2 || near[0].m < 100 ? near[0].k[3] : 'You may hear it on a still night.', ...also(near.slice(1))]];
}
// For a list row: what could spoil the night, a main road right beside it (within 50 m) too, and "likely quiet" where a place is being recommended.
const noiseTag = (p, best) => { const v = noiseOf(p); return !v ? '' : v.lvl === 2 || !v.said && v.near[0]?.m <= 50 ? (v.said ? 'noisy nights' : noiseAt(v.near[0]).replace('about ', '').toLowerCase()) : !v.lvl && best ? (v.said ? 'quiet nights' : 'likely quiet') : ''; };
function sleptBox(p) {
  const cs = sleptAt(p.k), c = cs.at(-1), k = knocks(p).length ? 0 : ownK(p); if (!c) return '';
  return `<div class="fresh"><i style="background:var(--gold)"></i><div><b><span>You slept here</span> <span>${fmtDate(c.date)}</span></b>${cs.length > 1 || k ? '<br>' : ''}${[cs.length > 1 ? cs.length + ' stays' : '', k > 0 ? 'Noisy night' : k ? 'Slept well' : ''].filter(Boolean).map(x => `<span>${x}</span>`).join(' · ')}${c.note ? `<br><span class="muted" translate="no">"${esc(c.note.slice(0, 160))}"</span>` : ''}${ratedByMe(p) ? '' : '<p style="margin:0"><button class="link" style="padding-left:0" data-note>Write a review</button></p>'}</div></div>`;
}
function reportSummary(k) {
  const rs = S.reports[k]; if (!rs?.length) return '';
  const r = rs.at(-1), ok = {yes: 'Overnight OK', no: 'No overnight', unsure: 'Overnight unclear'}[r.overnight] || '';
  return `<div class="fresh"><i style="background:${r.overnight === 'no' ? 'var(--bad)' : 'var(--good)'}"></i><div><b><span>You checked this</span> <span>${fmtDate(r.date)}</span></b><br>${[ok, r.price === 'free' ? 'free' : r.price === 'paid' ? 'paid' + (r.amount ? ' ' + esc(amountTxt(r.amount)) : '') : '', r.quiet ? 'quiet ' + r.quiet + '/5' : '', ...(r.has || []).map(esc)].filter(Boolean).map(x => `<span>${x}</span>`).join(' · ')}${r.note ? `<br><span class="muted">"${esc(r.note)}"</span>` : ''}</div></div>`;
}
const ico = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const ICO = {tel: ico('M6.5 3.5h3l1.5 4-2 1.5a12 12 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2.2 2A17 17 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2z'), web: ico('M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c5 5.5 5 12.5 0 18M12 3c-5 5.5-5 12.5 0 18'), moon: ico('M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z'), road: ico('M6 20.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM18 8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM8.5 18c6 0 1-11 7-12'), down: ico('M12 4v11M7.5 11l4.5 4.5L16.5 11M5 20h14'), share: ico('M12 15V4M8 7.5L12 3.5l4 4M5 12v7h14v-7'), pic: ico('M4 5h16v14H4zM4 16l5-5 4 4 2.5-2.5L20 17M15.5 9.5h.01')};
// A trip to this place, from wherever the traveller is: the planner opens with To filled in, and Back returns here.
const tripTo = (name, {lat, lon}, k) => need('trip').then(ok => { if (ok) { drill(k); showTrip({...newTrip(), kind: 'ab', oneway: true, to: {name, lat, lon}}); } });
// Google Maps knows no van's size: the road there is checked in the background, and the link goes around limits the van is over (js/under.js).
const navSafe = p => need('under').then(ok => ok && checkNav(p));
function openPoi(k) {
  window.StillMetrics?.hit('spot-open');
  const p = getPoi(k); if (!p) return;
  if (sheetStack.at(-1)?.k === k) { sheetStack.pop(); syncLayers(); } // back on the spot a form was opened from (after saving): no second copy beneath it
  draft = null; selKey = k; setSel(p.lon, p.lat);
  const T = C.TYPES[p.t] || {label: p.t, color: '#888'}, g = p.g || {}, from = here(), d = hav(from, p), cc = countryAt(p.lat, p.lon);
  const isSleep = T.group === 'sleep', fav = S.favs.includes(k);
  const hours = /^(?:Mo-Su )?(\d\d:\d\d-\d\d:\d\d)$/.exec(g.opening_hours)?.[1] || ''; // the map's other ways of writing hours are no words for a traveller; seasons are answered above
  // The spots of the list this one was opened from: step to the next without going back and scrolling to where you were.
  const row = [...new Set((sheetStack.at(-1)?.nodes || []).flatMap(n => [...n.querySelectorAll?.('[data-k]') || []].map(b => b.dataset.k)))].filter(getPoi), at = row.indexOf(k), sn = isSleep && sightNear(p)?.[0];
  const fit = noFit(p) ? `<p style="margin:10px 0 0;font-weight:600;color:var(--bad)">${esc(noFit(p))}</p>` : '', bed = bedNow()?.key === k;
  const tw = isSleep && ruleFor(p), shut = C.RULES[cc] && ruleShut(p, tw);
  openSheet(`<h2 style="margin:0 0 2px">${nameHtml(p)}</h2>
    <p class="muted small" style="margin:0"><span>${esc(T.label)}</span> · <span>${kmTxt(d)} ${me && from === me ? 'from you' : 'from map centre'}</span>${p.mine ? ' · <span>Added by you</span>' : ''}<span id="pRated">${ratedLine(p)}</span></p>
    ${isSleep ? stayTop(p) + knockBox(p) : ''}${fit}${g._gone && !g._list && !g._ok?.by.includes('town') ? '<p class="small" style="margin:10px 0 0">Its website no longer works. Check that the place is still open before you drive there.</p>' : ''}
    <div class="row go"><a class="btn wide" href="https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}" target="_blank" rel="noopener">${ICON.nav} <span>Navigate</span></a>${askBtn(g)}</div>
    <div class="acts4">${isSleep ? `<button id="pCheck">${ICO.moon}<span>Sleep here</span></button>` : ''}<button id="pTrip">${ICO.road}<span>Trip here</span></button><button id="pFav" aria-pressed="${fav}">${fav ? ICON.star : ICON.star.replace('fill="currentColor"', 'fill="none" stroke="currentColor" stroke-width="2"')}<span>${fav ? 'Saved' : 'Save'}</span></button><button id="pShare">${ICO.share}<span>Share</span></button></div>
    <div id="pPic"></div>${bed ? '<button class="btn alt wide" id="pMove">Asked to move?</button>' : ''}${sleptBox(p)}${isSleep ? stayMore(p, !shut && tw) : tierLine(p)}
    <div class="facts">${facts(g, isSleep)}</div>${saidBox(g._web)}
    ${sn && C.PH[sn.id] ? `<button class="shot near" id="pSight">${shot(sn, `<small>Near here</small>{name}<small>${kmTxt(hav(p, sn))} from this place</small>`)}</button>` : ''}
    <div id="wx"></div><p class="small" id="sky"></p><div id="notesBox">${notesBox(p)}</div><div id="commBox">${communityBox(k)}</div>${reportSummary(k)}<div id="ownBox"></div>
    <div class="folds">${isSleep ? viewBox(p) : ''}${isSleep ? ruleBox(cc, C.OFFICER?.[cc] ? '<button class="btn small alt" id="pCop">Show an officer</button>' : '', shut ? ruleLine(tw) : '') : ''}
    <details class="fold"><summary>Contact, owner and source</summary>${askLinks(g) || hours ? `<p class="small">${[askLinks(g), g._tel && webTxt({ t: g._tel[1] }).map(x => `<span>${x}</span>`).join(' '), hours && `<span>Open</span> ${hours}`].filter(Boolean).join(' · ')}</p>` : ''}${scoreBox(p)}${g._list ? `<p class="small"><span>Listed by</span> <a class="tap" href="${esc(g._list.u)}" target="_blank" rel="noopener" translate="no">${esc(g._list.w)}</a></p>` : ''}
    ${isSleep && !p.mine ? '<p class="small muted" style="margin:10px 0 0">Do you run this place? <button class="link" id="pOwn">Add your details for free</button></p>' : ''}
    <p class="small muted" style="margin:14px 0 0">${p.mine ? 'Stored on this device.' : p.src === 'list' ? 'Is something wrong? Verify it.' : `Source: OpenStreetMap contributors via Overture Maps${g.check_date || g['survey:date'] ? `, last surveyed ${esc(g.check_date || g['survey:date'])}` : ', November 2026'}. Is something wrong? Verify it.`}</p></details></div>
    <div class="card been"><b>Been here today?</b><span class="xpb" style="color:var(--gold)"> +${sparseAt(p) ? 120 : 60} XP</span><div class="row" style="margin-top:10px"><button class="btn small alt" data-quick="yes">${ICON.check} Still good</button><button class="btn small alt" id="pVerify">Something changed</button><button class="btn small ghost" id="pNote" data-note>${!isSleep ? 'Write a note' : ratedByMe(p) ? 'Change your review' : 'Write a review'}</button></div></div>
    <p class="small muted" style="margin:16px 0 0"><span>Emergency:</span> <b>112</b> <span>anywhere in Europe.</span></p>`);
  navSafe(p); fillPics();
  if (row.length > 1 && at >= 0) {
    const step = (d, label, svg) => { const b = document.createElement('button'); b.className = 'step1'; b.innerHTML = svg; b.setAttribute('aria-label', label); b.disabled = !row[at + d]; b.onclick = () => { const q = getPoi(row[at + d]); sentTo([q.k]); flyTo(q.lon, q.lat, 13); openPoi(q.k); }; sheet.querySelector('.top .x').before(b); };
    step(-1, 'Previous spot', ICON.back); step(1, 'Next spot', ICON.back);
  }
  if ($('pSight')) $('pSight').onclick = () => { flyTo(sn.lon, sn.lat, 9); drill(k); openLandmark(sn.id); };
  $('pTrip').onclick = () => tripTo(sheet.querySelector('h2').textContent, p, k);
  $('pShare').onclick = async () => { const ov = overnightOf(p), txt = `${p.n || T.label}${ov === 'yes' ? ': overnight OK' : ov === 'day' ? ': day parking only' : ''} (${tierOf(p)[0] === 'verified' ? 'verified ' : ''}on Stillspot)\n${spotLink(p)}\nGoogle Maps: https://www.google.com/maps?q=${p.lat},${p.lon}`; try { if (navigator.share) await navigator.share({text: txt}); else { await navigator.clipboard.writeText(txt); toast('Location copied'); } } catch (e) { toast(esc(txt)); } };
  if ($('pTwin')) $('pTwin').onclick = () => { const q = twinOf(p); drill(k); flyTo(q.lon, q.lat, 13); openPoi(q.k); };
  if ($('pCop')) $('pCop').onclick = () => { drill(k); officerSheet(cc, p); };
  if ($('pMove')) $('pMove').onclick = () => { drill(k); openMove(k); };
  if ($('pOwn')) $('pOwn').onclick = () => { drill(k); ownerForm(p); };
  window.StillSync?.owner(k).then(o => { if (o && selKey === k && $('ownBox')) $('ownBox').innerHTML = ownerBox(o); });
  if ($('pCheck')) $('pCheck').onclick = () => { newDraft(); draft.loc = {key: k, lat: p.lat, lon: p.lon, name: p.n || T.label, cc}; drill(k); openCheckin(); };
  $('pVerify').onclick = () => { drill(k); openVerify(k); };
  if ($('pRate')) $('pRate').onclick = () => { drill(k); openVerify(k, 'view'); };
  need('quests').then(() => C.photos).then(() => {
    const id = picId(p), el = $('pPic'); if (id && el && selKey === k) el.outerHTML = placeShot(id);
  });
  sheet.querySelectorAll('[data-quick]').forEach(b => b.onclick = () => quickReport(p, b.dataset.quick));
  weather(p.lat, p.lon).then(w => { const el = $('wx'); if (!w || !el || selKey !== k) return; el.innerHTML = w; });
  if (isSleep) sky(p.lat, p.lon).then(w => { const el = $('sky'); if (!w || !el || selKey !== k) return; el.innerHTML = w; });
  $('pFav').onclick = () => { S.favs = fav ? S.favs.filter(x => x !== k) : [...S.favs, k]; save(); openPoi(k); };
}
// ----- wake-up view: the skyline around a sleep spot, from terrain (tools/views.py, tag _view), then travellers' ratings -----
const VB64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', VIEWTXT = {wow: 'Amazing view', nice: 'Nice view', none: 'Nothing special'};
function viewOf(p) {
  const v = p.g?._view; if (!v?.h) return null;
  const h = [...v.h].map(c => (VB64.indexOf(c) - 8) / 2), bits = [...v.w].reduce((a, c, i) => a + VB64.indexOf(c) * 2 ** (6 * i), 0), sea = h.map((_, i) => Math.floor(bits / 2 ** i) % 2 === 1);
  // today's sunrise and sunset bearings from north (none in midnight sun or polar night)
  const now = new Date(), doy = (now - Date.UTC(now.getUTCFullYear(), 0, 0)) / 864e5, dec = -23.44 * Math.cos(2 * Math.PI * (doy + 10) / 365) * rad, c = Math.sin(dec) / Math.cos(p.lat * rad);
  const rise = Math.abs(c) < 1 ? Math.acos(c) * 180 / Math.PI : null, set = rise == null ? null : 360 - rise;
  const at = a => h[Math.round(a / 10) % 36], seaAt = a => a != null && at(a) < 2 && [-10, 0, 10].some(d => sea[Math.round((a + d + 360) / 10) % 36]);
  // minutes the hills take off the sun there: near the horizon it climbs about 15°/h × cos(latitude) × |sin(bearing)|
  const hide = a => a == null || at(a) < .5 ? 0 : Math.round(at(a) / (15 * Math.cos(p.lat * rad) * Math.abs(Math.sin(a * rad))) * 60);
  const seaDeg = sea.filter(Boolean).length * 10; // v.m: degrees where land 300 m or more above you can be seen; a skyline that only stands high may be the bank beside the car park
  const head = seaAt(set) ? 'Sunset over the sea' : seaAt(rise) ? 'Sunrise over the sea' : seaDeg >= 40 ? 'Sea view' : v.p >= 60 && v.o >= 60 ? 'View from up high' : v.m >= 40 ? 'Mountain view' : v.o >= 120 ? 'Wide open view' : v.s >= GEM ? 'Great view' : '';
  return {...v, h, sea, rise, set, head, at, hideRise: hide(rise), hideSet: hide(set), dark: rise != null && hide(rise) + hide(set) >= 1440 / Math.PI * Math.acos(-Math.tan(p.lat * rad) * Math.tan(dec))}; // dark: the hills hide the sun for longer than it is up
}
// Free spots and small parkings with a great view: the places people keep to themselves.
const isGem = p => viewS(p) >= GEM && (feeInfo(p)[0] === 'free' || p.t === 'mh' && !p.g?.website || p.mine);
// Short words for a list row: 'hidden gem' or the kind of view, only for great views.
const viewTag = p => viewS(p) < GEM ? '' : isGem(p) ? 'hidden gem' : (viewOf(p)?.head || 'Great view').toLowerCase();
// The skyline, centred on the best way to look: land in green, sea in blue, today's sun where it rises and sets.
function skyline(v) {
  const w = v.h.map((a, i) => v.sea[i] ? 3 : Math.max(0, 2 - a)), cx = Math.atan2(w.reduce((a, x, i) => a + x * Math.sin(i * 10 * rad), 0), w.reduce((a, x, i) => a + x * Math.cos(i * 10 * rad), 0)) * 180 / Math.PI;
  const X = b => (b - cx + 540) % 360, ang = b => { const f = ((b % 360) + 360) % 360 / 10, i = Math.floor(f) % 36; return v.h[i] + (v.h[(i + 1) % 36] - v.h[i]) * (f - Math.floor(f)); };
  const F = 24 / Math.max(7, ...v.h), Y = a => (44 - Math.max(-4, a) * F).toFixed(1), pts = [], near = v.rise != null && Math.abs(X(v.rise) - X(v.set)) < 50; // high mountains fit under the sky; a short day's two names stand apart
  for (let k = 0; k <= 72; k++) { const b = cx - 180 + k * 5; pts.push(`${k * 5},${Y(ang(b))}`); }
  const seas = v.h.map((a, i) => v.sea[i] ? `<rect x="${(X(i * 10) - 5.4).toFixed(1)}" y="${Y(a)}" width="10.8" height="${(64 - Y(a)).toFixed(1)}" fill="url(#vsea)"/>` : '').join('');
  const sun = (b, col, l) => b == null ? '' : `<circle cx="${X(b).toFixed(1)}" cy="${(Y(Math.max(0, ang(b))) - 5).toFixed(1)}" r="5" fill="${col}"/><text x="${Math.min(330, Math.max(30, X(b))).toFixed(1)}" y="${(Y(Math.max(0, ang(b))) - 14).toFixed(1)}" text-anchor="${near ? (X(b) < X(v.rise) + X(v.set) - X(b) ? 'end' : 'start') : 'middle'}" font-size="10" fill="#fff">${l}</text>`;
  return `<svg viewBox="0 0 360 64" preserveAspectRatio="none" role="img" aria-label="Skyline around this spot" style="display:block;width:100%;height:76px;border-radius:10px;margin-top:8px"><defs><linearGradient id="vsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#26466b"/><stop offset=".75" stop-color="#e9a36b"/></linearGradient><linearGradient id="vsea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8cc4e8"/><stop offset=".5" stop-color="#2f6f9f"/></linearGradient></defs><rect width="360" height="64" fill="url(#vsky)"/><polygon points="0,64 ${pts.join(' ')} 360,64" fill="#2e4b37"/>${seas}${sun(v.rise, '#ffe08a', 'Sunrise')}${sun(v.set, '#ff9a5a', 'Sunset')}</svg>`;
}
function viewBox(p) {
  const v = viewOf(p), votes = viewVotes(p); if (!v?.head && !votes.length) return ''; // no view to speak of: nothing to read
  const n = k => votes.filter(x => x === k).length, said = ['wow', 'nice', 'none'].sort((a, b) => n(b) - n(a))[0];
  const lines = [v && v.o ? `<span>Clear view across ${v.o}°</span>` : '', v?.dark ? '<span>The hills hide the sun all day now</span>' : '', !v?.dark && v?.hideSet >= 10 ? `<span>The sun drops behind the hills ${v.hideSet} min before sunset</span>` : '', !v?.dark && v?.hideRise >= 10 ? `<span>First sun ${v.hideRise} min after sunrise</span>` : ''].filter(Boolean);
  return `<details class="fold" id="viewBox"><summary><span><span>Wake-up view:</span> <span style="color:${viewS(p) >= GEM ? 'var(--gold)' : 'inherit'}">${votes.length ? VIEWTXT[said] : v.head}</span>${isGem(p) ? ' · <span style="color:var(--gold)">Hidden gem</span>' : ''}</span></summary>
    ${votes.length ? `<p class="small" style="margin:4px 0 0"><span>Rated by ${votes.length} traveller${votes.length > 1 ? 's' : ''}</span>${v?.head ? ` · <span>Terrain:</span> <span>${v.head.toLowerCase()}</span>` : ''}</p>` : ''}
    ${v ? skyline(v) : ''}${lines.length ? `<p class="small" style="margin:6px 0 0">${lines.join(' · ')}</p>` : ''}
    ${v ? `<p class="small muted" style="margin:4px 0 0">${votes.length ? '' : '<span>Worked out from the terrain: trees and buildings are not in it.</span> '}<button class="link" id="pRate">Rate the view</button></p>` : ''}</details>`;
}
// ----- what the map data says in a spot's favour (no score) -----
function scoreBox(p) {
  if (C.TYPES[p.t]?.group !== 'sleep' || p.mine) return '';
  const why = [], g = p.g || {};
  if (['toilets', 'shower', 'drinking_water', 'power_supply', 'sanitary_dump_station'].filter(k => YES.has(g[k]) || /^\d/.test(g[k] || '')).length >= 3) why.push('good facilities');
  if (siteOf(g) || g.phone) why.push('website or phone listed');
  return why.length ? `<p class="small" style="margin:8px 0 0"><b>From the map:</b> ${why.map(w => `<span>${esc(w)}</span>`).join(', ')}</p>` : '';
}
function communityBox(k) {
  const rs = (COMM.reports.get(k) || []).filter(r => !flagged(r.id) && !isTip(r)).sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)); if (!rs.length) return '';
  const days = Math.max(0, Math.round((Date.now() - Date.parse(rs[0].created_at)) / 864e5)), ok = rs.filter(r => r.overnight === 'yes').length, no = rs.filter(r => r.overnight === 'no').length;
  const sigs = rs.filter(r => r.sig != null).slice(0, 5), SIG = ['no signal', 'weak signal', 'good signal'];
  const sig = sigs.length ? `<br>${[...new Map(sigs.map(r => [r.op || '', r])).values()].map(r => (r.op ? esc(r.op) + ': ' : '') + SIG[r.sig]).join(', ')}` : '';
  return `<div class="fresh"><i style="background:${no > ok ? 'var(--bad)' : 'var(--good)'}"></i><div><b>Checked by ${rs.length} traveller${rs.length > 1 ? 's' : ''}, last ${days ? days + ' day' + (days > 1 ? 's' : '') + ' ago' : 'today'}</b><br>${ok} said overnight OK${no ? `, ${no} said no` : ''}${sig}</div></div>`;
}
// What travellers wrote about a place: reviews of a night (one per traveller, the latest night first), then notes, newest first.
function saidOf(p) {
  const own = (S.tips || []).filter(x => x.k === p.k), rs = COMM.reports.get(p.k) || []; if (!own.length && !rs.length) return own;
  const dev = window.StillSync?.device || 'me', seen = new Set();
  return [...own.map(x => ({...x, by: 'You', dev, own: x.id, has: x.pic, pic: rs.find(r => x.rid && r.rid === x.rid)?.pic})), ...rs.filter(r => (r.note || r.stars) && !flagged(r.id) && !own.some(x => x.rid ? x.rid === r.rid : r.device === dev && x.note === r.note)).map(r => ({...r, by: r.author || 'Traveller', t: Date.parse(r.created_at) || 0, dev: r.device || r.id}))]
    .sort((a, b) => !!b.stars - !!a.stars || (b.slept || '').localeCompare(a.slept || '') || b.t - a.t).filter(x => !x.stars || !seen.has(x.dev) && seen.add(x.dev));
}
// The average of the reviews and how many there are: "4.5 ★ (3)"; nothing where nobody has written one.
const ratingOf = p => { const v = saidOf(p).filter(x => x.stars); return v.length ? [(v.reduce((a, x) => a + x.stars, 0) / v.length).toFixed(1), v.length] : null; };
const rateTag = p => { const r = ratingOf(p); return r ? `<span role="img" aria-label="Reviews: ${r[0]} of 5 (${r[1]})" class="rated">${r[0]} ★ (${r[1]})</span>` : ''; };
// A photo of the place itself: others see it once somebody has looked at it (pic 1); its writer sees it at once, and why others don't (pic 0).
const picUrl = rid => `${STILL_CONFIG.api || STILL_CONFIG.home + 'api'}/photo/${rid}`;
const picOf = n => !(n.own ? n.has : n.pic === 1) ? '' : `<img class="pic" ${n.own ? `data-pic="${esc(n.own)}" data-rid="${esc(n.rid)}"` : `src="${esc(picUrl(n.rid))}" loading="lazy"`} alt="Photo of the place">${!n.own || n.pic === 1 ? '' : `<p class="small muted">${n.pic === 0 ? 'Not shown to others: a photo must show the place, without people or number plates.' : 'Others see your photo once we have looked at it.'}</p>`}`;
// Your own photos come from the phone, or from our server on another phone of yours; one that can't be had leaves no broken frame.
const fillPics = () => $('notesBox').querySelectorAll('.pic').forEach(async im => { im.onerror = () => im.remove(); if (im.dataset.pic) im.src = await idb.get('pic_' + im.dataset.pic) || picUrl(im.dataset.rid); });
function notesBox(p) {
  const ns = saidOf(p), r = ratingOf(p);
  const li = n => `<div class="said">${n.stars ? `<p><span class="rated" role="img" aria-label="${n.stars} of 5">${'★'.repeat(n.stars) + '☆'.repeat(5 - n.stars)}</span> <small class="muted"><span>Slept here</span> <span>${fmtDate(n.slept)}</span></small></p>` : ''}${n.note ? `<p style="white-space:pre-wrap">${esc(n.note)}</p>` : ''}${picOf(n)}
    <p class="muted"><span>${agoD((Date.now() - n.t) / 864e5)}</span> · <span>${esc(n.by)}</span>${n.own ? ` · <button class="linkbtn" data-note="${esc(n.own)}">Change or delete</button>` : n.id ? ` · <button class="linkbtn" data-flag="${esc(n.id)}">Report</button>` : ''}</p></div>`;
  return ns.length ? `<h3 style="margin:22px 0 0">What travellers say</h3>${r ? `<p style="margin:4px 0 0"><b class="rated">${r[0]} ★</b> · <span>${r[1]} review${r[1] > 1 ? 's' : ''}</span></p>` : ''}${ns.slice(0, 3).map(li).join('')}${ns.length > 3 ? `<details class="fold"><summary>Show all</summary>${ns.slice(3, 50).map(li).join('')}</details>` : ''}` : '';
}
// Other travellers' posts can arrive after the page is open.
function paintSaid(k) { const p = getPoi(k); if (!p) return; $('commBox').innerHTML = communityBox(k); $('notesBox').innerHTML = notesBox(p); fillPics(); $('pRated').innerHTML = ratedLine(p); }
const ratedLine = p => { const t = rateTag(p); return t && ' · ' + t; };

// Owners add their own details for free. They show only after the owner's website links to the spot
// (checked weekly by tools/community.py), and never change the ranking.
const ownerBox = o => `<div class="card" style="margin-top:14px;padding:12px"><b>${ICON.check} From the owner</b>${o.note ? `<p style="margin:6px 0">${esc(o.note)}</p>` : ''}
  <p class="small muted" style="margin:0">${[o.price && `<span>Price</span>: ${esc(o.price)}`, o.season && `<span>Open</span>: ${esc(o.season)}`, o.late && '<span>Late arrivals welcome</span>'].filter(Boolean).join(' · ')}</p>
  <p class="small" style="margin:6px 0 0"><a class="tap" href="${esc(o.web)}" target="_blank" rel="noopener">Owner's website</a>${o.phone ? ` · <a class="tap" href="${telTo(o.phone)}">${esc(o.phone)}</a>` : ''}</p>
  <p class="small muted" style="margin:6px 0 0">Verified: the owner's website links to this page. Owners can't buy a better place in the list.</p></div>`;
// "Show an officer": the law in the officer's language, big and calm; the traveller's own language says what it promises.
function officerSheet(cc, p) {
  const o = C.OFFICER[cc], ov = p && overnightOf(p), stop = ov === 'no' || ov === 'day';
  window.StillMetrics?.hit('officer');
  openSheet(`<h2 style="margin:0 0 6px">Show this to an officer</h2>
    ${stop ? '<p style="font-weight:600;color:var(--bad)">This place is marked day only or no overnight. Please find another spot instead.</p>' : ''}
    <p class="small muted" style="margin:0 0 10px">If someone knocks at night, show this screen. It says politely, in the local language, that you are parked, not camping, quotes the law and promises to leave if a local rule forbids it here.</p>
    <div class="cop" lang="${o.lang}" translate="no">${o.lines.map((l, i) => `<p${i === 2 ? ' class="law"' : ''}>${esc(l)}</p>`).join('')}<p class="small"><a class="tap" href="${esc(o.src)}" target="_blank" rel="noopener">${esc(new URL(o.src).hostname)}</a></p></div>
    <p class="small" style="margin:12px 0 4px"><b>Make it true first:</b></p>
    <ul class="small" style="margin:0;padding-left:18px"><li>Nothing outside the van: no awning, chairs, table or levelling legs.</li><li>No water, waste or noise outside.</li><li>${esc(o.note)}</li></ul>
    <p class="small muted" style="margin-top:10px">Signs and local rules win. If one bans overnight here, drive on. Not legal advice; law checked December 2026.</p>`);
}
