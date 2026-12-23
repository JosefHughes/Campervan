// Which way to park tonight: nose into a strong wind, the side door on the sheltered side and in the first sun over the hills
// (or in the shade), drawn from above with north up. "Point the way" turns the drawing with the phone's compass.
// Wind comes from js/wx.js; sun and hills are worked out on the phone, so without signal it still answers for the sun.
// Shares the top-level names of js/app.js (classic scripts, one global scope).
const WAY8 = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'], way8 = a => WAY8[Math.round(((a % 360) + 360) % 360 / 45) % 8];
const turnOf = (a, b) => ((a - b) % 360 + 540) % 360 - 180; // degrees from b to a, right is positive
// Tonight, from 20 (or now, when later) to 8 in the morning.
function parkNight(now = new Date()) {
  const end = new Date(now); end.setHours(8, 0, 0, 0); if (now.getHours() >= 6) end.setDate(end.getDate() + 1);
  return [Math.max(+now, end - 12 * 36e5), +end];
}
// The night's wind: where it comes from (strong hours count most), its strongest gust, and whether it turns on the way.
function parkWind(hs, [a, b]) {
  const xs = (hs || []).filter(x => x.t > a - 36e5 && x.t < b && x.g != null); if (!xs.length || xs.some(x => x.d == null)) return null;
  const sum = f => xs.reduce((s, x) => s + x.g * x.g * f(x.d * rad), 0), x = sum(Math.sin), y = sum(Math.cos), all = sum(() => 1);
  return {from: (Math.atan2(x, y) / rad + 360) % 360, gust: Math.max(...xs.map(x => x.g)), turns: all > 0 && Math.hypot(x, y) / all < .75};
}
// The first sun at the place after the night: when it clears the hills, where it stands an hour later, and how long the hills hid it.
function parkSun(p, end, hs) {
  const v = viewOf(p), s0 = new Date(end).setHours(4, 0, 0, 0); let rise = null, first = null;
  for (let t = s0; t < s0 + 16 * 36e5; t += 3e5) { const [el, az] = StillWx.sunAt(t, p.lat, p.lon); if (el <= -.833) continue; rise ??= t; if (!v || el >= v.at(az)) { first = t; break; } }
  if (first == null) return {none: rise == null ? 'The sun does not rise here tomorrow.' : 'The hills hide the sun all day tomorrow.'};
  const up = first === s0, at = up ? s0 + 3 * 36e5 : first, sky = (hs || []).filter(x => x.t > at - 36e5 && x.t < at + 3 * 36e5 && x.c != null);
  return {t: up ? null : first, az: StillWx.sunAt(at + 36e5, p.lat, p.lon)[1], late: Math.round((first - rise) / 6e4), cloud: sky.length ? sky.reduce((s, x) => s + x.c, 0) / sky.length : 0};
}
const blows = w => w?.gust >= 5; // m/s: less than that moves neither van nor door
// The heading that costs least. A gust pushes on the side with the square of its speed, so a strong one settles it alone;
// in a light wind the door does: out of the wind, and in the sun or the shade as you like it.
function parkWay(wind, sun, door, shade) {
  const cos = a => Math.cos(a * rad), g = blows(wind) ? wind.gust : 0, push = (g / 10) ** 2; let best = null;
  for (let h = 0; h < 360; h += 5) {
    const d = h + 90 * door, w = g ? push * (Math.abs(Math.sin((h - wind.from) * rad)) + .25 * Math.max(0, -cos(h - wind.from))) + Math.min(1, g / 8) * Math.max(0, cos(d - wind.from)) : 0;
    const c = w + (sun.none ? 0 : 1.2 * (1 - sun.cloud / 100) * (1 + cos(d - sun.az) * (shade ? 1 : -1)) / 2);
    if (!best || c < best.c - 1e-9) best = {c, h};
  }
  return best.h;
}
const parkDial = (h, wind, sun, door) => `<svg id="pkDial" viewBox="-120 -120 240 240" aria-hidden="true"><path id="pkTop" d="M-8 -119H8L0 -107z" fill="#fff" visibility="hidden"/><g id="pkTurn"><circle r="104" fill="#0a171b" stroke="#ffffff24"/>
  <path d="M0 -104v12M104 0h-10M0 104v-10M-104 0h10" stroke="#9fb8b8" stroke-width="2"/><text y="-74" text-anchor="middle" fill="#9fb8b8" font-size="16" font-weight="600" translate="no">${'N'}</text>
  ${blows(wind) ? `<g transform="rotate(${Math.round(wind.from)})" class="blow" stroke="#6db7ff" stroke-width="4" stroke-linecap="round" fill="none"><path d="M-22 -96v28M0 -100v36M22 -96v28"/><path d="M-7 -70L0 -62L7 -70"/></g>` : ''}
  ${sun.none ? '' : `<g transform="rotate(${Math.round(sun.az)})"><path d="M0 -86L-20 -40H20z" fill="#ffd1662e"/><circle cy="-88" r="11" fill="#ffd166"/></g>`}
  <g transform="rotate(${h})"><path d="M0 -58l-9 11h18z" fill="#ff7a50"/><rect x="-18" y="-42" width="36" height="84" rx="9" fill="#e8f1ef"/><path d="M-13 -30Q0 -37 13 -30L11 -19H-11z" fill="#2c4a55"/><rect x="-11" y="-6" width="22" height="34" rx="4" fill="#c4d3d1"/><rect x="${door > 0 ? 15 : -20}" y="-14" width="5" height="26" rx="2.5" fill="#d23f1b"/></g></g></svg>`;
let pkseq = 0, pkStop = () => {};
// at: a spot, or a check-in anywhere.
async function openPark(at) {
  const seq = ++pkseq, p = at.key && getPoi(at.key) || at; window.StillMetrics?.hit('park-way');
  openSheet('<h2>Which way to park tonight</h2><p class="muted" id="pkLoad">Looking at the wind, the hills and the sun…</p>');
  const hs = await StillWx.wind(p.lat, p.lon); if (seq !== pkseq || !$('pkLoad')) return; // closed, or asked again
  const night = parkNight(), wind = parkWind(hs, night), sun = parkSun(p, night[1], hs), hot = Math.max(-99, ...(hs || []).filter(x => x.t >= night[1] && x.t < night[1] + 6 * 36e5).map(x => x.T)) >= 25;
  const draw = () => {
    pkStop(); const door = S.settings.door === 'l' ? -1 : 1, shade = S.settings.wake ? S.settings.wake === 'shade' : hot, h = parkWay(wind, sun, door, shade);
    const rel = wind ? Math.abs(turnOf(h, wind.from)) : 0, lee = wind && Math.cos((h + 90 * door - wind.from) * rad) < 0, sd = sun.none ? 0 : turnOf(sun.az, h);
    const blow = !wind ? '<span>No wind forecast right now, so this is for the sun alone.</span>' : !blows(wind) ? '<span>Hardly any wind tonight.</span>' : `<b>Wind from the ${way8(wind.from)}</b>, <span>gusts up to ${Math.round(wind.gust)} m/s.</span> <span>${rel <= 40 ? 'It meets the nose, so the van rocks less.' : rel >= 140 ? 'It comes from behind, so the door stays out of it.' : lee ? 'The door is on the sheltered side.' : 'It blows on the door side.'}</span>${wind.turns ? ' <span>It turns during the night.</span>' : ''}`;
    const light = sun.none ? `<span>${sun.none}</span>` : `${sun.t ? `<b>${hour24(sun.t)}</b> · ` : ''}<b>${Math.abs(sd) < 45 ? 'First sun through the windscreen' : Math.abs(sd) > 135 ? 'First sun from behind' : sd * door > 0 ? 'First sun on the door side' : 'First sun on the side without the door'}</b>.${sun.late >= 10 ? ` <span>The hills hide it for ${sun.late} min.</span>` : ''}${sun.cloud > 75 ? ' <span>Cloudy in the morning, so the sun counts for little.</span>' : ''}`;
    const seg = (id, l, now, vs) => `<label id="${id}L">${l}</label><div class="seg" id="${id}" role="group" aria-labelledby="${id}L">${vs.map(([v, t]) => `<button data-v="${v}" class="${v === now ? 'on' : ''}" aria-pressed="${v === now}">${t}</button>`).join('')}</div>`;
    const top = sheet.scrollTop;
    openSheet(`<h2>Which way to park tonight</h2><p class="pkway" id="pkWay">Nose to the ${way8(h)}</p>${parkDial(h, wind, sun, door)}<p class="pkgo" id="pkGo" role="status"></p>
      <button class="btn wide" id="pkLive">Point the way with this phone</button>
      ${wind?.gust >= 20 ? '<p class="pkl" style="color:var(--bad);font-weight:600">Too much wind for any angle: a sheltered place is better tonight.</p>' : ''}<p class="pkl"><i style="background:#6db7ff"></i><span>${blow}</span></p><p class="pkl"><i style="background:#ffd166"></i><span>${light}</span></p>
      ${seg('pkSun', 'In the morning', shade ? 'shade' : 'sun', [['sun', 'Sun on the door'], ['shade', 'Door in the shade']])}${seg('pkDoor', 'Your side door, seen from the driver', door > 0 ? 'r' : 'l', [['l', 'Left side'], ['r', 'Right side']])}
      <p class="small muted" style="margin:16px 0 0">Stay inside the marked bay. If you can only pick nose in or nose out, take the one closer to this. Trees and buildings are not in it.</p>`);
    sheet.scrollTop = top;
    const pick = (id, key) => { $(id).onclick = e => { const v = e.target.closest('button')?.dataset.v; if (!v) return; S.settings[key] = v; save(); draw(); sheet.querySelector(`#${id} [data-v=${v}]`).focus({preventScroll: true}); }; };
    pick('pkSun', 'wake'); pick('pkDoor', 'door'); $('pkLive').onclick = () => parkLive(h);
  };
  draw();
}
// Turns the drawing so that up is where the phone points, and says how far to turn until it points where the nose should.
async function parkLive(h) {
  const DOE = window.DeviceOrientationEvent, el = $('pkGo'), ev = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation'; let seen = 0;
  el.textContent = 'Stand outside and hold the phone flat: the metal of the van confuses the compass.'; $('pkLive').hidden = true;
  if (DOE?.requestPermission) await DOE.requestPermission().catch(() => {}); // iPhone asks; elsewhere readings decide
  if (!el.isConnected) return;
  const on = e => {
    if (!el.isConnected || !sheet.classList.contains('on')) return pkStop();
    const a = e.webkitCompassHeading ?? (e.absolute && e.alpha != null ? 360 - e.alpha : null); if (a == null) return; seen++;
    const to = turnOf(h, a + (screen.orientation?.angle || 0)), n = Math.round(Math.abs(to) / 10) * 10, say = n < 10 ? 'This way: park with the nose here.' : to > 0 ? `Turn right ${n}°` : `Turn left ${n}°`;
    $('pkTurn').setAttribute('transform', `rotate(${(to - h).toFixed(1)})`); $('pkTop').setAttribute('visibility', 'visible');
    if (seen > 3 && el.dataset.say !== say) { el.dataset.say = say; el.textContent = say; el.classList.toggle('ok', n < 10); }
  };
  addEventListener(ev, on); const quiet = setTimeout(() => { if (!seen && el.isConnected) { el.textContent = 'This phone gives no compass. Use the drawing: north is up.'; pkStop(); } }, 4000);
  pkStop = () => { removeEventListener(ev, on); clearTimeout(quiet); pkStop = () => {}; };
}
