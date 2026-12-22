#!/usr/bin/env python3
"""A real photo of each sight, from Wikimedia Commons, stored with the app (data/photos/<id>.webp, credits in data/photos.json).

Usage: photos.py [id ...]   (runs in .github/workflows/photos.yml)
Only CC0, public domain, CC BY and CC BY-SA pictures. Every photo is looked at by hand before it ships: a wrong one goes in
tools/photos_pick.json as {"id": {"skip": [titles], "q": "better search words", "file": "File:exact title.jpg"}} and the job
runs again. A sight whose pick has "none": true keeps the drawn scene. Sights that already have a photo are left alone
unless their pick changed. Covers the countries in RING, which grows with tools/reach.py.
"""
import io, json, re, subprocess, sys, time, urllib.parse, urllib.request
from pathlib import Path
from PIL import Image, ImageOps, ImageStat

ROOT = Path(__file__).resolve().parent.parent
OUT, META, PICK = ROOT / 'data/photos', ROOT / 'data/photos.json', ROOT / 'tools/photos_pick.json'
API = 'https://commons.wikimedia.org/w/api.php?'
UA = {'User-Agent': 'sight-photos/1.0 (monthly batch job)'}
RING = lambda lat, lon: lat > 54.5 and 4 < lon < 32  # Sweden, Norway, Denmark, Finland
FREE = re.compile(r'^(cc0|public domain|pd\b|cc by(-sa)? \d)', re.I)
BAD = re.compile(r'\b(map|karta|kart|kort|kartta|logo|plan|sign|skylt|skilt|coat of arms|diagram|train|tåg|locomotive|bus|interior|portrait|stamp|18\d\d|19[0-6]\d|panorama 360|herbarium|specimen|insect|moth|beetle)\b', re.I)


def get(url, raw=False):
    for i in range(5):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                b = r.read()
                return b if raw else json.loads(b)
        except Exception as e:
            err = e; print('  retry', i, getattr(e, 'code', ''), e, (e.read()[:300] if hasattr(e, 'read') else ''), flush=True); wait = getattr(e, 'headers', None) and e.headers.get('retry-after') or ''
            time.sleep(min(60, int(wait)) if wait.isdigit() else 3 * 2 ** i)
    raise err


def search(q, n=20):
    p = dict(action='query', format='json', generator='search', gsrnamespace=6, gsrsearch='filetype:bitmap ' + q, gsrlimit=n,
             prop='imageinfo', iiprop='url|size|mime|extmetadata', iiurlwidth=1280)
    time.sleep(.4)
    return list(get(API + urllib.parse.urlencode(p)).get('query', {}).get('pages', {}).values())


def titled(t):
    p = dict(action='query', format='json', titles=t, prop='imageinfo', iiprop='url|size|mime|extmetadata', iiurlwidth=1280)
    return list(get(API + urllib.parse.urlencode(p))['query']['pages'].values())


def meta(im, k):
    return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', str(im['extmetadata'].get(k, {}).get('value', '')))).strip()


def words(name):
    return [w for w in re.findall(r'\w{4,}', name.lower()) if w not in ('tourist', 'route', 'national', 'park', 'coast', 'road', 'lake', 'viewpoint')]


def score(pg, name):
    im = (pg.get('imageinfo') or [{}])[0]
    if im.get('mime') not in ('image/jpeg', 'image/png') or not im.get('thumburl') or BAD.search(pg['title']): return None
    if not FREE.match(meta(im, 'LicenseShortName')): return None
    w, h = im['width'], im['height']
    if w < 1600 or not 1.15 < w / h < 2.3: return None
    a = meta(im, 'Assessments'); t = pg['title'].lower()
    return ('featured' in a) * 30 + ('quality' in a) * 15 + ('valued' in a) * 8 + 14 * any(x in t for x in words(name)) - pg.get('index', 0) * .8


def best(id, name, lat, lon, pick):
    if pick.get('file'): return titled(pick['file'])[0]
    q = pick.get('q') or re.sub(r'\(.*?\)', '', name).split(',')[0].strip()
    good, near = 'haswbstatement:P6731', lambda km: f'nearcoord:{km}km,{lat},{lon}'
    seen = {}
    for bonus, s in ((10, f'{q} {near(20)} {good}'), (6, f'{near(6)} {good}'), (6, f'{q} {near(15)}'), (0, q)):
        for pg in search(s):
            v = score(pg, q)
            if v is not None and pg['title'] not in pick.get('skip', []): seen.setdefault(pg['title'], (v + bonus, pg))
        if len(seen) >= 8: break
    for _, pg in sorted(seen.values(), key=lambda x: -x[0])[:6]:
        pg['_img'] = load(pg)
        if ImageStat.Stat(pg['_img'].convert('HSV')).mean[1] > 28: return pg  # not black and white
    return None


def load(pg):
    return ImageOps.exif_transpose(Image.open(io.BytesIO(get(pg['imageinfo'][0]['thumburl'], True)))).convert('RGB')


def main():
    js = "global.window={StillContent:{LM:{}}};require(process.argv[1]);const C=window.StillContent;console.log(JSON.stringify(Object.values(C.LM).map(l=>[l.id,l.name,l.lat,l.lon])))"
    sights = json.loads(subprocess.check_output(['node', '-e', js, str(ROOT / 'js/quests.js')]))
    picks = json.loads(PICK.read_text()) if PICK.exists() else {}
    done = json.loads(META.read_text()) if META.exists() else {}
    OUT.mkdir(exist_ok=True); fails = 0
    for id, name, lat, lon in sights:
        pick = picks.get(id, {})
        if sys.argv[1:] and id not in sys.argv[1:] or not RING(lat, lon): continue
        old = done.get(id)
        stale = old and (old[3] in pick.get('skip', []) or pick.get('file', old[3]) != old[3])
        if pick.get('none'): done.pop(id, None); (OUT / f'{id}.webp').unlink(missing_ok=True); continue
        if old and not stale: continue
        try: pg = best(id, name, lat, lon, pick)
        except Exception as e: print(id, 'failed:', e, flush=True); fails += 1
        else: fails = 0
        if fails > 2: sys.exit('Commons keeps refusing; stopping')
        if fails: continue
        if not pg or not pg.get('imageinfo'): print(id, 'nothing found'); done.pop(id, None); (OUT / f'{id}.webp').unlink(missing_ok=True); continue
        im = pg['imageinfo'][0]; img = pg.get('_img') or load(pg)
        img.thumbnail((1000, 1000)); img.save(OUT / f'{id}.webp', quality=74, method=6)
        done[id] = [meta(im, 'Artist')[:60] or 'Unknown', meta(im, 'LicenseShortName'), meta(im, 'LicenseUrl'), pg['title']]
        print(id, '|', name, '|', pg['title'], '|', done[id][1], flush=True); write(done)
    write(done)


def write(done):
    META.write_text(json.dumps(done, ensure_ascii=False, separators=(',', ':'), sort_keys=True).replace('],"', '],\n"') + '\n')


if __name__ == '__main__': main()
