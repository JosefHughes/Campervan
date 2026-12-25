// Forecasts for the app in one place. On stillspot.app they come from MET Norway (CC BY 4.0, commercial use allowed)
// through our Worker (/api/wx, cached); sunrise, sunset and sunshine hours are worked out on the phone from the sun's
// position and the cloud forecast. Without the Worker (the old github.io copy) it falls back to Open-Meteo.
// daily(points, days) gives, per point, {time, temperature_2m_min, temperature_2m_max, precipitation_sum,
// wind_speed_10m_max, wind_gusts_10m_max, sunshine_duration (s), sunrise, sunset} with local 'YYYY-MM-DDTHH:MM' times.
// hourly(lat, lon) gives {time (UTC), cloud_cover, is_day} for the next two days. wind(lat, lon) gives the hours as {t, T: °C, c: cloud %,
// g: gust m/s, d: degrees the wind comes from, p: rain or snow in mm, long: more than an hour to the next}, or null. sunAt gives the sun's height and its bearing from north, in degrees.
window.StillWx = (() => {
  const cfg = window.STILL_CONFIG || {}, rad = Math.PI / 180;
  // Sun elevation and bearing in degrees (low-precision solar position, good to a few minutes).
  const sunAt = (t, lat, lon) => {
    const d = t / 864e5 - 10957.5, g = (357.529 + .98560028 * d) * rad, q = 280.459 + .98564736 * d;
    const L = (q + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * rad, e = (23.439 - 3.6e-7 * d) * rad;
    const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L));
    const H = ((18.697374558 + 24.06570982441908 * d) * 15 + lon) * rad - ra;
    return [Math.asin(Math.sin(lat * rad) * Math.sin(dec) + Math.cos(lat * rad) * Math.cos(dec) * Math.cos(H)) / rad, (Math.atan2(-Math.cos(dec) * Math.sin(H), Math.sin(dec) * Math.cos(lat * rad) - Math.cos(dec) * Math.sin(lat * rad) * Math.cos(H)) / rad + 360) % 360];
  }, sunEl = (...a) => sunAt(...a)[0];
  const pad = n => String(n).padStart(2, '0');
  const local = t => { const x = new Date(t); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}T${pad(x.getHours())}:${pad(x.getMinutes())}`; };
  const dayStart = key => new Date(key + 'T00:00').getTime();
  // First rise and last set of a local day, scanning in 5-minute steps; null in polar day or night.
  function riseSet(key, lat, lon) {
    let rise = null, set = null, prev = sunEl(dayStart(key), lat, lon) > -.833;
    for (let m = 5; m <= 1440; m += 5) { const t = dayStart(key) + m * 6e4, up = sunEl(t, lat, lon) > -.833; if (up && !prev && !rise) rise = local(t); if (!up && prev) set = local(t); prev = up; }
    return [rise, set];
  }
  // One MET point (trimmed by the Worker) to daily values.
  function toDaily(o, lat, lon, days) {
    if (!o) return null;
    const D = new Map();
    o.t.forEach((h, i) => {
      const t = o.t0 + h * 36e5, step = i + 1 < o.t.length ? o.t[i + 1] - h : 1;
      for (let k = 0; k < step; k++) {
        const tt = t + k * 36e5, key = local(tt).slice(0, 10);
        if (!D.has(key)) D.set(key, {tmin: 99, tmax: -99, rain: 0, wind: 0, gust: 0, sun: 0});
        const x = D.get(key);
        if (o.T[i] != null) { x.tmin = Math.min(x.tmin, o.T[i]); x.tmax = Math.max(x.tmax, o.T[i]); }
        x.wind = Math.max(x.wind, o.w[i] || 0); x.gust = Math.max(x.gust, o.g[i] || 0);
        if (k === 0) x.rain += o.p[i] || 0;
        if (sunEl(tt + 18e5, lat, lon) > 0) x.sun += 3600 * (1 - (o.c[i] ?? 100) / 100);
      }
    });
    const keys = [...D.keys()].filter(k => D.get(k).tmax > -99).slice(0, days), rs = keys.map(k => riseSet(k, lat, lon)), col = f => keys.map(k => f(D.get(k)));
    return {time: keys, temperature_2m_min: col(x => x.tmin), temperature_2m_max: col(x => x.tmax), precipitation_sum: col(x => Math.round(x.rain * 10) / 10),
      wind_speed_10m_max: col(x => x.wind), wind_gusts_10m_max: col(x => x.gust), sunshine_duration: col(x => x.sun), sunrise: rs.map(r => r[0]), sunset: rs.map(r => r[1])};
  }
  // One request per point: the Worker and the browser cache each for 30 minutes.
  const met = pts => Promise.all(pts.map(p => fetch(`${cfg.api}/wx?lat=${(+p.lat).toFixed(2)}&lon=${(+p.lon).toFixed(2)}`, {signal: AbortSignal.timeout(8000)}).then(r => r.ok ? r.json() : null).catch(() => null)));
  async function daily(pts, days = 7) {
    if (cfg.api) return (await met(pts)).map((o, i) => toDaily(o, pts[i].lat, pts[i].lon, days));
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${pts.map(p => (+p.lat).toFixed(2)).join(',')}&longitude=${pts.map(p => (+p.lon).toFixed(2)).join(',')}&daily=temperature_2m_min,temperature_2m_max,precipitation_sum,wind_speed_10m_max,wind_gusts_10m_max,sunshine_duration,sunrise,sunset&wind_speed_unit=ms&timezone=auto&forecast_days=${Math.min(16, days)}`;
    try { const r = await fetch(u); if (!r.ok) return pts.map(() => null); let j = await r.json(); if (!Array.isArray(j)) j = [j]; return pts.map((_, i) => j[i]?.daily || null); } catch (e) { return pts.map(() => null); }
  }
  async function hourly(lat, lon) {
    if (cfg.api) {
      const [o] = await met([{lat, lon}]); if (!o) return null; const h = {time: [], cloud_cover: [], is_day: []};
      o.t.forEach((x, i) => { if (i + 1 < o.t.length && o.t[i + 1] - x > 1) return; const t = o.t0 + x * 36e5; h.time.push(new Date(t).toISOString().slice(0, 16)); h.cloud_cover.push(o.c[i]); h.is_day.push(sunEl(t, lat, lon) > -.833 ? 1 : 0); });
      return h;
    }
    try { const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}&hourly=cloud_cover,is_day&forecast_days=2&timezone=GMT`); return r.ok ? (await r.json()).hourly : null; } catch (e) { return null; }
  }
  async function wind(lat, lon) {
    const o = cfg.api && (await met([{lat, lon}]))[0]; // the fallback has no use for it: only the old address runs without our Worker
    return o ? o.t.map((h, i) => ({t: o.t0 + h * 36e5, T: o.T[i], c: o.c[i], g: o.g[i], d: o.d?.[i], p: o.p[i], long: !(o.t[i + 1] - h <= 1)})) : null;
  }
  return {daily, hourly, wind, sunEl, sunAt};
})();

const hour24 = t => { const d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
// The three-night forecast box on a spot sheet. Replaces the stub in app.js, which loads this file on first use.
const wxCache = new Map();
async function weather(lat, lon) {
  const key = lat.toFixed(2) + ',' + lon.toFixed(2);
  if (!wxCache.has(key)) wxCache.set(key, StillWx.daily([{lat, lon}], 3).then(a => a[0] && {daily: a[0]}));
  const w = await wxCache.get(key); if (!w?.daily) return '';
  const d = w.daily, t = s => (s || '').slice(11, 16);
  const days = [0, 1, 2].map(i => { const rain = d.precipitation_sum[i], hi = Math.round(d.temperature_2m_max[i]), lo = Math.round(d.temperature_2m_min[i]), up = (Date.parse(d.sunset[i]) - Date.parse(d.sunrise[i])) / 1000 || 1, sun = d.sunshine_duration[i] / up;
    return `<div><b>${i ? new Date(d.time[i] + 'T12:00').toLocaleDateString(document.documentElement.lang, {weekday: 'short'}) : 'Tonight'}</b>${wxIcon(rain >= 1 ? hi <= 1 ? 'snow' : 'rain' : sun > .6 ? 'sun' : sun > .25 ? 'part' : 'cloud')}<strong>${i ? `${hi}°<small> ${lo}°</small>` : lo + '°'}</strong><span>${rain ? rain.toFixed(1) + ' mm' : 'dry'}</span><span>wind ${Math.round(d.wind_speed_10m_max[i])} m/s</span></div>`; });
  const gust = Math.round(Math.max(...(d.wind_gusts_10m_max || [0]).slice(0, 2))), windy = d.wind_speed_10m_max[0] >= 14 || gust >= 17, cold = d.temperature_2m_min[0] <= -15;
  const storm = gust >= 20 ? `<p style="margin:0 0 6px;color:var(--bad);font-weight:600">Storm warning: gusts up to ${gust} m/s in the next two days. Pick a sheltered spot, park nose into the wind, and keep the awning and roof closed.</p>` : '';
  return `${storm}<div class="wx3">${days.join('')}</div><p class="small muted" style="margin:8px 0 0"><span>Sun ${t(d.sunrise[0])}–${t(d.sunset[0])}</span>${windy ? ' · <b style="color:var(--bad)">strong wind, park sheltered</b>' : ''}${cold ? ' · <b style="color:var(--bad)">very cold night</b>' : ''}</p>`;
}
// Weather as a picture: sun, sun and cloud, cloud, rain or snow.
function wxIcon(k) {
  const sun = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#ffd166"/>`, cloud = '<path d="M9 26a6 6 0 0 1 .6-12A8 8 0 0 1 25 15.5a5.3 5.3 0 0 1-.6 10.5z" fill="#a6bcbb"/>', drops = [11, 17, 23];
  return `<svg viewBox="0 0 34 34" aria-hidden="true">${{sun: sun(17, 17, 8) + [0, 45, 90, 135, 180, 225, 270, 315].map(a => `<path d="M17 3.5v3" stroke="#ffd166" stroke-width="2.2" stroke-linecap="round" transform="rotate(${a} 17 17)"/>`).join(''), part: sun(23, 11, 6) + cloud, cloud, rain: cloud + drops.map(x => `<path d="M${x} 28l-1.5 4" stroke="#6db7ff" stroke-width="2.2" stroke-linecap="round"/>`).join(''), snow: cloud + drops.map(x => `<circle cx="${x}" cy="30.5" r="1.6" fill="#fff"/>`).join('')}[k]}</svg>`;
}
