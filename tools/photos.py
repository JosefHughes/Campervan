#!/usr/bin/env python3
"""A real photo of each sight, from Wikimedia Commons, stored with the app (data/photos/<id>.webp, credits in data/photos.json).

Usage: photos.py   (runs in .github/workflows/photos.yml)
tools/photos_pick.json names the Wikipedia articles about each sight ("w": ["sv:Siljan", ...]); the article's own lead photo is
usually the best one. Only CC0, public domain, CC BY and CC BY-SA pictures. Every photo is looked at by hand before it ships: a
wrong one goes in "skip": [Commons titles], a known better one in "file": "File:exact title.jpg", and the job runs again.
A place to sleep has its own photo under its key ("mh_12.9663_63.1489": type, longitude, latitude), always a "file" picked by eye:
the pitch, the car park, its building or the harbour it lies in, never a church or a museum next door.
Fewer good photos beat many: a dull, dark, filtered, blurry or odd one goes, even when nothing takes its place.
"none": true keeps the drawn scene. Sights whose photo still fits their pick are left alone.
Articles and files are asked for 50 at a time, because Commons allows only about ten requests a minute.
"""
import io, json, re, time, urllib.error, urllib.parse, urllib.request
from collections import defaultdict
from pathlib import Path
from PIL import Image, ImageOps, ImageStat

ROOT = Path(__file__).resolve().parent.parent
OUT, META, PICK = ROOT / 'data/photos', ROOT / 'data/photos.json', ROOT / 'tools/photos_pick.json'
UA = {'User-Agent': 'sight-photos/1.0 (batch job)'}
FREE = re.compile(r'^(cc0|public domain|pd\b|cc by(-sa)? \d)', re.I)
BAD = re.compile(r'\b(map|karta|kart|kort|kartta|locator|location|logo|flag|vlag|vaakuna|vapen|kommune|coat of arms|plan|diagram|portrait|stamp|1[5-8]\d\d|19[0-7]\d)\b|panorama 360|national museum', re.I)


def get(url):
    for i in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r: return r.read()
        except urllib.error.HTTPError as e:
            if e.code != 429 or i == 3: raise
            wait = e.headers.get('retry-after') or ''; time.sleep(min(int(wait), 120) + 1 if wait.isdigit() else 30)


def ask(site, titles, **p):
    """pages by title for up to 50 titles a request, following redirects and continuations"""
    out, alias = defaultdict(dict), {}
    for i in range(0, len(titles), 50):
        more = {}
        while True:
            j = json.loads(get(f'https://{site}/w/api.php?' + urllib.parse.urlencode({'action': 'query', 'format': 'json', 'formatversion': 2, 'redirects': 1, 'titles': '|'.join(titles[i:i + 50]), **p, **more})))
            q = j.get('query', {})
            for r in q.get('normalized', []) + q.get('redirects', []): alias[r['from']] = r['to']
            for pg in q.get('pages', []):
                for k, v in pg.items(): out[pg['title']][k] = out[pg['title']].get(k, []) + v if isinstance(v, list) else v
            time.sleep(6); more = j.get('continue')
            if not more: break
    def page(t):
        for _ in range(3): t = alias.get(t, t)
        return out.get(t, {})
    return page


def meta(im, k):
    return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', str(im['extmetadata'].get(k, {}).get('value', '')))).strip()


def fits(title, im):
    return im and im.get('mime') == 'image/jpeg' and im.get('thumburl') and im['width'] >= 1400 and 1.15 < im['width'] / im['height'] < 2.4 \
        and FREE.match(meta(im, 'LicenseShortName')) and not BAD.search(title)


def write(done):
    META.write_text(json.dumps(done, ensure_ascii=False, separators=(',', ':'), sort_keys=True).replace('],"', '],\n"') + '\n')


def main():
    picks, done = json.loads(PICK.read_text()), json.loads(META.read_text()) if META.exists() else {}
    OUT.mkdir(exist_ok=True)
    keep = lambda id, p: id in done and not p.get('none') and done[id][3] not in p.get('skip', []) and p.get('file', done[id][3]) == done[id][3]
    todo = {id: p for id, p in picks.items() if not keep(id, p)}
    for id in set(done) - (set(picks) - set(todo)): done.pop(id); (OUT / f'{id}.webp').unlink(missing_ok=True)
    todo = {id: p for id, p in todo.items() if not p.get('none')}
    arts = defaultdict(list)
    for p in todo.values():
        for a in [] if p.get('file') else p['w']: arts[a[:2]].append(a[3:])
    pages = {l: ask(f'{l}.wikipedia.org', sorted(set(ts)), prop='pageimages|images', piprop='name', pilimit=50, imlimit=500) for l, ts in arts.items()}
    cands = {}
    for id, p in todo.items():
        # lead photos of the articles first, then the other pictures in them, in order
        lead, rest = [], []
        for a in [] if p.get('file') else p['w']:
            pg = pages[a[:2]](a[3:])
            if pg.get('pageimage'): lead.append('File:' + pg['pageimage'].replace('_', ' '))
            rest += ['File:' + x['title'].split(':', 1)[1] for x in pg.get('images', []) if re.search(r'\.jpe?g$', x['title'], re.I)]
        cands[id] = [p['file']] if p.get('file') else [t for t in dict.fromkeys(lead + rest) if t not in p.get('skip', []) and not BAD.search(t)][:14]
    files = ask('commons.wikimedia.org', sorted({t for ts in cands.values() for t in ts}), prop='imageinfo', iiprop='url|size|mime|extmetadata', iiurlwidth=1280)
    for id, ts in cands.items():
        n = len(ts); info = {t: (files(t).get('imageinfo') or [None])[0] for t in ts}
        order = ts if todo[id].get('file') else sorted((t for t in ts if fits(t, info[t])), key=lambda t: ts.index(t) - 4 * bool(re.search('featured|quality', meta(info[t], 'Assessments'))))
        for t in order[:4]:
            try: img = ImageOps.exif_transpose(Image.open(io.BytesIO(get(info[t]['thumburl'])))).convert('RGB')
            except Exception as e: print(id, t, 'failed:', e, flush=True); continue
            time.sleep(1)
            if not todo[id].get('file') and ImageStat.Stat(img.convert('HSV')).mean[1] < 25: continue  # black and white
            img.thumbnail((1000, 1000)); img.save(OUT / f'{id}.webp', quality=74, method=6)
            done[id] = [re.sub(r'^The original uploader was (.+?) at .*', r'\1', re.split(r' [\[(](?:user|mail)', meta(info[t], 'Artist'))[0])[:60] or 'Unknown', meta(info[t], 'LicenseShortName'), meta(info[t], 'LicenseUrl'), t]; write(done)
            print(id, '|', t, '|', done[id][1], '| others:', [x for x in order if x != t][:6], flush=True); break
        else: print(id, 'nothing found of', n, flush=True)
    write(done)


if __name__ == '__main__': main()
