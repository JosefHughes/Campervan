"""Sun forecast for Europe, 15 days ahead, for trips that chase the sun (js/sun.js).

Source: ECMWF's 50-member ensemble (IFS open data, 0.25 degrees, 00 UTC run, CC BY 4.0, commercial use allowed), read from its
public mirror on Google Cloud. Each day and grid point gets four numbers from all members:
  sun   expected hours of sunshine
  odds  share of members in which the sun is out for at least half the time it is up
  rain  expected mm
  temp  temperature in the middle of the day
Sunshine is not in the open data. It comes from the day's solar radiation at the ground against what reaches the top of the
air there that day (the Angstrom formula with FAO's constants: share of possible sunshine = (ratio - 0.25) / 0.5).

Writes one JSON file: {run, days, lat, lon, step, ny, nx, sun, odds, rain, temp}, rows from the north, one string a day,
one character a point: chr(35 + n), n = sun in half hours, odds in twentieths, rain in half mm, (temp + 34) / 2.
A space is open sea. Usage: python3 tools/sun.py out.json [YYYYMMDD]   (pip install eccodes numpy)
"""
import datetime as dt, json, sys, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor

import eccodes as ec
import numpy as np

BASE = 'https://storage.googleapis.com/ecmwf-open-data'
N, S, W, E, STEP, DAYS = 71.5, 35.0, -11.0, 33.0, .25, 15
LAT, LON = np.arange(N, S - .01, -STEP), np.arange(W, E + .01, STEP)


def get(url, span=None):
    for k in range(6):
        try:
            req = urllib.request.Request(url, headers={'Range': f'bytes={span[0]}-{span[0] + span[1] - 1}'} if span else {})
            with urllib.request.urlopen(req, timeout=60) as r:
                body = r.read()
            if span and len(body) != span[1]:
                raise OSError('short answer')
            return body
        except urllib.error.HTTPError as e:
            if e.code == 404:
                raise
            time.sleep(2 ** k)
        except OSError:
            time.sleep(2 ** k)
    raise SystemExit(f'No answer from {url}')


def crop(body):
    """One global GRIB field, cut to Europe."""
    h = ec.codes_new_from_message(body)
    try:
        g = lambda k: ec.codes_get(h, k)
        ny, nx, lat0, lon0 = g('Nj'), g('Ni'), g('latitudeOfFirstGridPointInDegrees'), g('longitudeOfFirstGridPointInDegrees')
        assert (g('iDirectionIncrementInDegrees'), g('jDirectionIncrementInDegrees'), lat0) == (STEP, STEP, 90), 'the grid has changed'
        a = ec.codes_get_values(h).reshape(ny, nx)
    finally:
        ec.codes_release(h)
    return a[np.ix_(np.round((lat0 - LAT) / STEP).astype(int), np.round((LON - lon0) % 360 / STEP).astype(int) % nx)].astype('f4')


def fields(day, step, param, members=50):
    """A parameter at a step, one Europe field per member."""
    f = f'{BASE}/{day}/00z/ifs/0p25/enfo/{day}000000-{step}h-enfo-ef'
    rows = [json.loads(x) for x in get(f + '.index').splitlines()]
    rows = sorted((r for r in rows if r['param'] == param and r['type'] == 'pf'), key=lambda r: int(r['number']))[:members]
    assert len(rows) == members, f'{len(rows)} members of {param} at {step} h'
    with ThreadPoolExecutor(12) as ex:
        return np.stack(list(ex.map(lambda r: crop(get(f + '.grib2', (r['_offset'], r['_length']))), rows)))


def possible(date):
    """Per latitude: radiation at the top of the air (J/m2 a day) and hours from sunrise to sunset."""
    j, p = date.timetuple().tm_yday, np.radians(LAT)
    dr, d = 1 + .033 * np.cos(2 * np.pi * j / 365), .409 * np.sin(2 * np.pi * j / 365 - 1.39)
    w = np.arccos(np.clip(-np.tan(p) * np.tan(d), -1, 1))
    up = np.arccos(np.clip((np.sin(np.radians(-.833)) - np.sin(p) * np.sin(d)) / (np.cos(p) * np.cos(d)), -1, 1))
    return 1367 * 86400 / np.pi * dr * (w * np.sin(p) * np.sin(d) + np.cos(p) * np.cos(d) * np.sin(w)), 24 / np.pi * up


def sunshare(rad, date):
    """Share of the possible sunshine, 0 to 1, from the day's radiation. Where the sun hardly clears the horizon (under
    0.3 MJ/m2 a day at the top of the air) there is none to speak of."""
    top, _ = possible(date)
    return np.where(top[:, None] < 3e5, 0, np.clip((rad / np.maximum(top[:, None], 1) - .25) / .5, 0, 1))


def coded(a, land):
    return ''.join(np.where(land, np.char.mod('%c', 35 + np.clip(np.round(a), 0, 56).astype(int)), ' ').ravel())


def build(day):
    d0 = dt.datetime.strptime(day, '%Y%m%d').date()
    m = fields(day, 24, 'lsm', 1)[0] > .05
    land = m.copy()  # and one point out to sea, for islands and capes the grid is too coarse for
    for y in (-1, 0, 1):
        for x in (-1, 0, 1):
            land |= np.roll(m, (y, x), (0, 1))
    out = {'run': d0.isoformat(), 'days': DAYS, 'lat': N, 'lon': W, 'step': STEP, 'ny': len(LAT), 'nx': len(LON), 'sun': [], 'odds': [], 'rain': [], 'temp': []}
    rad0 = rain0 = 0
    for i in range(DAYS):
        date, h = d0 + dt.timedelta(i), 24 * (i + 1)
        rad, rain = fields(day, h, 'ssrd'), fields(day, h, 'tp')
        share = sunshare(rad - rad0, date)
        out['sun'].append(coded(share.mean(0) * possible(date)[1][:, None] * 2, land))
        out['odds'].append(coded((share >= .5).mean(0) * 20, land))
        out['rain'].append(coded((rain - rain0).mean(0) * 2000, land))
        out['temp'].append(coded((fields(day, h - 12, '2t', 10).mean(0) - 273.15 + 34) / 2, land))
        assert share.mean(0)[land].max() > .3, f'no sun anywhere in Europe on {date}: has the data changed?'
        rad0, rain0 = rad, rain
        print(date, flush=True)
    return out


if __name__ == '__main__':
    now = dt.datetime.now(dt.timezone.utc)
    days = sys.argv[2:] or [f'{now - dt.timedelta(k):%Y%m%d}' for k in (0, 1)]
    for day in days:
        try:  # the last step to arrive: with it the run is whole
            get(f'{BASE}/{day}/00z/ifs/0p25/enfo/{day}000000-{24 * DAYS}h-enfo-ef.index')
        except urllib.error.HTTPError:
            continue
        with open(sys.argv[1], 'w') as f:
            json.dump(build(day), f, separators=(',', ':'))
        break
    else:
        raise SystemExit('No whole run to read')
