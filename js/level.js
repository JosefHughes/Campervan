// Level the van: the phone on the floor says which wheels go up on the ramps and how high for this van, live while you drive up,
// with beeps like a parking sensor. Turning the phone half round once takes out what its camera bump adds.
// Works without signal; readings stay on the phone unless you tell others how level the place is.
// Shares the top-level names of js/app.js (classic scripts, one global scope).
const LVL0 = 'stillspot.level', RAMP = 12; // this phone's own tilt (never synced: another phone has another); cm most ramps lift
const slopeDeg = (x, y) => Math.atan(Math.hypot(x, y)) / rad;
const phoneOwn = () => { try { return JSON.parse(localStorage.getItem(LVL0)) || null; } catch (e) { return null; } };
// Readings as the ground's rise per metre to the right and to the front, the phone's top towards the nose: fn(x, y, compass turn),
// or fn(null) when the phone does not lie flat. Returns what stops it. iPhones ask first, so call it from a tap.
async function phoneTilt(fn) {
  const DOE = window.DeviceOrientationEvent; if (DOE?.requestPermission) await DOE.requestPermission().catch(() => {});
  const on = e => { if (e.beta == null || e.gamma == null) return; const b = e.beta * rad, g = e.gamma * rad, up = Math.cos(b) * Math.cos(g); up < .9 ? fn(null) : fn(-Math.cos(b) * Math.sin(g) / up, Math.sin(b) / up, e.alpha); };
  addEventListener('deviceorientation', on); return () => removeEventListener('deviceorientation', on);
}
// The slope here in degrees, from 2.5 seconds of readings (Verify, js/act.js).
async function measureLevel() {
  const xs = [], stop = await phoneTilt((x, y) => x != null && xs.push([x, y])); await new Promise(r => setTimeout(r, 2500)); stop();
  if (xs.length < 3) throw new Error('No tilt readings. Allow motion access, or try on a phone');
  const own = phoneOwn() || [0, 0], [x, y] = [0, 1].map(i => xs.reduce((s, r) => s + r[i], 0) / xs.length - own[i]); return +slopeDeg(x, y).toFixed(1);
}
// What to raise: the pair of wheels that takes out most of the slope, then the other pair. hold: the pair the van is driving up on.
function levelPlan(x, y, hold) {
  const track = vanIs('wide') * 85, base = vanIs('long') * 60, pair = (s, m, hi, lo) => ({k: s > 0 ? hi : lo, deg: slopeDeg(s, 0), cm: Math.round(Math.abs(s) * m)});
  const side = pair(x, track, 'left', 'right'), end = pair(y, base, 'rear', 'front'), isSide = hold ? /left|right/.test(hold) : side.deg >= end.deg;
  const [first, then] = isSide ? [side, end] : [end, side], deg = slopeDeg(x, y), ok = hold ? first.deg < .4 && then.deg < 1 : deg < 1;
  // Across the slope only the short way, wheel to wheel, is left to lift: the turn (right is positive) that gets there, when it saves a lot.
  const a = Math.atan2(x, y) / rad, turn = [a - 90, a + 90].map(t => ((t + 540) % 360) - 180).sort((p, q) => Math.abs(p) - Math.abs(q))[0], cm = Math.round(Math.hypot(x, y) * track);
  const saves = !hold && !ok && Math.abs(turn) >= 15 && (first.cm - cm >= 4 || then.deg >= 1);
  return {deg, ok, first, then, over: !!hold && first.k !== hold && first.deg >= .4, turn: saves && {to: turn > 0 ? 'right' : 'left', by: Math.round(Math.abs(turn) / 10) * 10, k: Math.abs(((a - turn + 540) % 360) - 180 - 90) < 1 ? 'left' : 'right', cm}, steep: cm > RAMP};
}
const WHEELS = {left: [0, 2], right: [1, 3], front: [0, 1], rear: [2, 3]};
const levelArt = `<svg id="lvArt" viewBox="-150 -112 300 224" aria-hidden="true">${[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) => `<g class="whl"><rect x="${x * 50 - 8}" y="${y * 58 - 19}" width="16" height="38" rx="6"/><text x="${x * 68}" y="${y * 58 + 7}" text-anchor="${x < 0 ? 'end' : 'start'}"></text></g>`).join('')}
  <rect x="-45" y="-106" width="90" height="212" rx="20" fill="#e8f1ef"/><path d="M-34 -78Q0 -94 34 -78L29 -54H-29z" fill="#2c4a55"/><g id="lvPh"><rect x="-17" y="-14" width="34" height="64" rx="7" fill="#0a171b"/><path d="M0 32V4M-8 12L0 4L8 12" fill="none" stroke="#ffd166" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></g><g id="lvVial"><circle cy="18" r="36" fill="#0a171b"/><g id="lvBub" transform="translate(0 18)"><circle r="11"/></g><circle cy="18" r="14" fill="none" stroke="#ffffff80" stroke-width="2"/></g></svg>`;
let lvStop = () => {};
// at: a spot or a check-in, or nothing.
function openLevel(at) {
  const p = at?.key && getPoi(at.key) || at; window.StillMetrics?.hit('level');
  lvStop(); openSheet(`<h2>Level the van</h2><p class="pkway" id="lvSay">Lay the phone on the floor</p><p id="lvSub" class="muted" style="margin:4px 0 0">Screen up, its top towards the front of the van.</p><p class="vh" role="status" id="lvTell"></p>${levelArt}
    <button class="btn wide" id="lvGo">Start measuring</button><p id="lvThen" class="pkl" hidden></p><p id="lvTurn" class="pkl" hidden></p>
    <div id="lvMore" hidden><p class="small muted" id="lvHow" style="margin:10px 0 0">Like a parking sensor: faster the closer you are, one long tone when it is time to stop.</p><div id="lvShare"></div>
    <div class="folds"><details class="fold"><summary>Make it exact for this phone</summary><p class="small" id="lvCal" role="status">A camera bump or a case tips the phone a little. Measure, turn the phone half round on the same spot, and measure again.</p><button class="btn small alt" id="lvCalGo" style="margin-top:10px">First measurement</button></details></div>
    <p class="small muted" style="margin:16px 0 0"><span>Worked out for a van ${vanIs('long')} m long and ${vanIs('wide')} m wide, as in Settings.</span> <span>Pull the handbrake, and chock the wheels before anyone goes under the van.</span></p></div>`);
  $('lvGo').onclick = () => levelLive(p);
}
async function levelLive(p) {
  lvStop(); const el = $('lvSay'), go = $('lvGo'), wheels = [...$('lvArt').querySelectorAll('.whl')], set = (id, t) => { const n = $(id); n.hidden = !t; if (n.dataset.t !== t) { n.dataset.t = t; n.innerHTML = t; } };
  let own = phoneOwn() || [0, 0], s = null, last = 0, calm = [0, 0, 0], base = null, hold = null, ac = null, lock = null, over = false, timers = [], raw = [], stop = () => {};
  const end = lvStop = () => { over = true; stop(); timers.forEach(clearInterval); ac?.close(); lock?.release?.(); lvStop = () => {}; };
  const awake = () => !over && !document.hidden && navigator.wakeLock?.request('screen').then(l => { over ? l.release() : lock = l; }, () => {});
  go.hidden = true; el.textContent = 'Hold still…'; set('lvSub', ''); awake();
  stop = await phoneTilt((x, y, turn) => {
    const now = performance.now(); if (x == null) { s = null; last = now; return; }
    raw.push([x, y, turn, now]); while (raw[0][3] < now - 1500) raw.shift();
    // Smoothed over half a second: an engine and people moving shake the floor.
    const k = s ? 1 - Math.exp(-(now - last) / 500) : 1; s ||= [x, y]; s = [s[0] + (x - s[0]) * k, s[1] + (y - s[1]) * k]; last = now;
  }); if (over) return stop();
  const tone = (hz, sec) => { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; o.frequency.value = hz; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.3, t + .01); g.gain.setValueAtTime(.3, t + sec - .02); g.gain.exponentialRampToValueAtTime(.0001, t + sec); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + sec); };
  let plan = null, next = 0, done = false, t0 = performance.now(), quiet = '';
  const paint = () => {
    if (!el.isConnected || !sheet.classList.contains('on')) return end();
    const now = performance.now(), say = t => { if (el.dataset.say !== t) el.textContent = el.dataset.say = t; };
    if (!s) { plan = null;
      if (last) return say('Lay the phone flat on the floor');
      if (now - t0 > 4000) { end(); say('No tilt readings'); set('lvSub', 'Allow motion access, or try on a phone.'); go.hidden = false; go.textContent = 'Try again'; go.onclick = () => levelLive(p); }
      return; }
    const x = s[0] - own[0], y = s[1] - own[1]; plan = levelPlan(x, y, hold); const {deg, ok, first, then, turn, steep} = plan;
    if (hold && first.deg < .4 && then.deg >= 1) { tone(880, .9); next = now + 1500; hold = then.k; return; } // this pair is done, on to the other
    say(ok ? 'The van is level' : plan.over ? `Too high: come down ${first.cm} cm` : `Raise the ${first.k} wheels ${first.cm} cm`); el.classList.toggle('lvok', ok);
    set('lvSub', `${deg.toFixed(1)}° slope`);
    set('lvThen', !ok && !plan.over && then.deg >= 1 ? `<span>Then the ${then.k} wheels, ${then.cm} cm.</span>` : '');
    set('lvTurn', ok || hold ? '' : (turn ? `<span>Or turn the van ${turn.by}° to the ${turn.to}: then ${turn.cm} cm under the ${turn.k} wheels is enough, if the ground slopes the same.</span>` : '') + (steep ? ` <b style="color:var(--gold)">Too steep for most ramps, which lift about ${RAMP} cm. Look for a flatter spot.</b>` : ''));
    wheels.forEach((w, i) => { const up = !ok && !plan.over && WHEELS[first.k].includes(i); w.classList.toggle('up', up); w.lastElementChild.textContent = up ? first.cm + ' cm' : ''; });
    const r = Math.min(24, deg * 6), d = Math.hypot(x, y) || 1; $('lvBub').setAttribute('transform', `translate(${(x / d * r).toFixed(1)} ${(18 - y / d * r).toFixed(1)})`); $('lvArt').setAttribute('class', ok ? 'on ok' : 'on');
    if (Math.hypot(x - calm[0], y - calm[1]) > .005) calm = [x, y, now]; // still for a second: read out, and the ground as it was before any ramp
    else if (now - calm[2] > 1000) { if (quiet !== el.dataset.say) $('lvTell').textContent = quiet = el.dataset.say; if (base == null && !hold) { base = +deg.toFixed(1); share(); } }
    if ($('lvMore').hidden) { $('lvMore').hidden = false; go.onclick = beeps; }
    $('lvHow').hidden = go.hidden = ok && !hold; if (!hold) go.textContent = 'Beep while I drive up';
  };
  const sound = () => { if (!hold || !plan) return; const now = performance.now(); if (plan.ok) { if (!done) tone(880, 1.2); done = true; return; } done = false; if (now >= next) { tone(plan.over ? 330 : 660, .07); next = now + Math.min(1000, 120 + plan.first.cm * 70); } };
  const beeps = () => {
    if (hold) { hold = null; paint(); return; }
    if (!plan) return; ac ||= new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); hold = plan.first.k; done = false; next = 0; go.textContent = 'Stop beeping'; paint();
  };
  // Only someone who is there can tell others about the ground.
  const share = () => {
    if (!p?.k || !(bedNow()?.key === p.k || me && Date.now() - me.t < 30 * 6e4 && hav(me, p) < .3)) return;
    $('lvShare').innerHTML = `<button class="btn alt wide" style="margin-top:14px">${base < 1 ? 'Tell others: level ground here' : `Tell others: ${base}° slope here`}</button>`;
    $('lvShare').firstChild.onclick = () => {
      window.StillSync?.addReport({spot_key: p.k, lat: p.lat, lon: p.lon, overnight: 'unsure', price: '', amount: '', quiet: 0, has: [], note: '', tilt: base, author: S.profile?.name || 'Traveller', lvl: ST.level});
      $('lvShare').innerHTML = '<p class="small" role="status" style="margin:14px 0 0">Thank you. The next traveller sees it on this place.</p>';
    };
  };
  // Two readings half a turn apart: the ground's slope turns with the phone and cancels out, the phone's own tilt stays.
  let one = null; const cal = $('lvCalGo'), note = $('lvCal');
  cal.onclick = async () => {
    cal.disabled = true; note.textContent = 'Hold still…'; await new Promise(r => setTimeout(r, 2000)); if (over) return; cal.disabled = false;
    if (raw.length < 3 || !s) { note.textContent = 'Lay the phone flat on the floor'; return; }
    const [x, y] = [0, 1].map(i => raw.reduce((t, r) => t + r[i], 0) / raw.length), at = raw.at(-1)[2];
    if (!one) { one = {x, y, at}; note.textContent = 'Now turn the phone half round on the same spot, and measure again.'; cal.textContent = 'Second measurement'; return; }
    const off = [(x + one.x) / 2, (y + one.y) / 2], half = at == null || one.at == null || Math.abs(Math.abs(((at - one.at + 540) % 360) - 180) - 180) < 35; one = null; cal.textContent = 'First measurement';
    if (!half || slopeDeg(...off) > 5) { note.textContent = 'That did not match. Turn the phone exactly half round, on the same spot, and start again.'; return; }
    own = off; base = null; calm = [9, 9, 0]; try { localStorage.setItem(LVL0, JSON.stringify(own.map(v => +v.toFixed(5)))); } catch (e) {}
    note.textContent = 'Exact now. Turn the phone back, its top towards the front.';
  };
  timers = [setInterval(paint, 150), setInterval(sound, 40)];
}
