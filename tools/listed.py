"""Motorhome places that municipalities and tourist boards list on their own pages, and answers from a place's own page that
tools/web_check.py could not read (own: 1). All in tools/listed.json, read by hand; each
position checked against the roads, harbours and car parks in Overture Maps. An entry is matched to the nearest place to
sleep within `within` metres (150 unless it says otherwise), which gets the name, facilities and price it lacked (rename: 1
also replaces a name that is not the local one; wrong: tags of the map this source shows to be wrong, dropped first); a place the map does not have is added (source 'list', a motorhome place unless its type is 'camp'). Both carry _list:
{t date read (an entry's own t, else checked), w who lists it, u its page, has: the tags that came from it, all: 1, open: [first, last month] or shut: the month it reopens,
own: 1, park: 1 when the page speaks of parking for motorhomes and not of a night, two: 1 when the price is for two adults, wc: [first, last day the toilets are closed for winter] and q: the page's words on it, also: the date a second page
bore it out (also: [page, date]; the town's or tourist board's where the entry is from the place itself, the place's own where it is from the town), club: 1 when the one who lists it is a camping association}. Campsites under `silent` ([lat, lon, page or '']) were looked up by hand and nothing says when they are open: tag
_ask: {t date, u page}, until a season turns up. Those under `booking` ([lat, lon, page, its own words if it has them]) print no price for a pitch on
their own pages and show it in their online booking: tag _book {t, u, q}, until a price turns up. Those under `pass` ([lat, lon, a night's price with it]) take
First Camp's motorhome pass: tag _pass, the price; its terms are in js/spot.js. Safe to run again: it first takes back what it gave.
Run after merge_osm.py and before near_names.py and clean_places.py."""
import json, math, os, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# An association's list, not a town's or tourist board's: the page then says "a camping association" (_list.club, tools/publish.py)
CLUB = re.compile(r'//(www\.)?(camping\.fi|karavaanarit\.fi|caravanclub\.se|camping\.se|dk-camp\.dk|nhoreiseliv\.no)/')


def main():
    book = json.load(open(os.path.join(ROOT, 'tools/listed.json'))); tiles, before, had, added, named = {}, {}, {}, 0, 0
    path = lambda la, lo: os.path.join(ROOT, 'base/t', f'{math.floor(la)}_{math.floor(lo)}.json')
    for la, lo in [(e['lat'], e['lon']) for e in book['places']] + [x[:2] for x in book['silent']['at'] + book['booking']['at'] + book['pass']['at']]:
        f = path(la, lo)
        if f not in tiles: before[f] = open(f).read(); tiles[f] = json.loads(before[f])
    for f, rows in tiles.items():
        for r in rows:
            g = r[4] if len(r) > 4 and isinstance(r[4], dict) else {}; old = g.pop('_list', None); g.pop('_ask', None); g.pop('_book', None); g.pop('_pass', None)
            if not old: continue
            for k in old['has']: g.pop(k, None)
            if r[5] == 'list': had[old['u'], r[3]] = r   # keeps its view, noise and other worked out tags
        tiles[f] = [r for r in rows if not (len(r) > 5 and r[5] == 'list')]
    taken, seen = set(), set()
    for e in book['places']:
        assert (one := (e['name'], round(e['lat'], 3), round(e['lon'], 3))) not in seen, f"{one} is listed twice, which adds a twin: give the first entry `also` instead"
        seen.add(one)
        rows = tiles[path(e['lat'], e['lon'])]; k = math.cos(math.radians(e['lat']))
        far = lambda r: math.hypot((r[1] - e['lon']) * k, r[2] - e['lat']) * 111320
        r = min((r for r in rows if r[0] in ('camp', 'mh') and id(r) not in taken), key=far, default=None)
        if not r or far(r) > e.get('within', 150):
            r = had.get((e['page'], e['name'])) or [e.get('type', 'mh'), 0, 0, '', {}, 'list', 35]; r[1:4] = e['lon'], e['lat'], e['name']; rows.append(r); added += 1
        taken.add(id(r))
        while len(r) < 5: r.append({})
        g = r[4]
        if r[3] != e['name'] and (not r[3] or e.get('rename')):
            r[3] = e['name']; named += 1
            for t in ('_near', '_at', '_way'): g.pop(t, None)
        for t in e.get('wrong', ()): g.pop(t, None)
        has = [t for t in e['tags'] if t not in g and not (t == 'charge' and g.get('fee') == 'no')]
        g.update({t: e['tags'][t] for t in has})
        g['_list'] = {'t': e.get('t', book['checked']), 'w': e['by'], 'u': e['page'], 'has': has, **{t: e[t] for t in ('all', 'open', 'shut', 'own', 'park', 'two', 'wc', 'q') if t in e}, **({'also': e['also'][1]} if 'also' in e else {}), **({'club': 1} if CLUB.search((e.get('also') or [''])[0] if e.get('own') else e['page']) else {})}
    for tag, part in (('_ask', 'silent'), ('_book', 'booking')):
        for la, lo, page, *words in book[part]['at']:
            r = next((r for r in tiles[path(la, lo)] if r[0] == 'camp' and abs(r[2] - la) < 1e-3 and abs(r[1] - lo) < 1e-3), None)
            if r is None: print('no campsite at', la, lo); continue
            r[4][tag] = {'t': book[part]['t'], **({'u': page} if page else {}), **({'q': words[0]} if words else {})}
    for la, lo, price in book['pass']['at']:
        r = next((r for r in tiles[path(la, lo)] if r[0] in ('camp', 'mh') and abs(r[2] - la) < 1e-3 and abs(r[1] - lo) < 1e-3), None)
        if r is None: print('no campsite at', la, lo); continue
        r[4]['_pass'] = price
    for f, rows in tiles.items():
        new = json.dumps(rows, ensure_ascii=False, separators=(',', ':'))
        if new != before[f]: open(f, 'w').write(new)
    print(len(book['places']), 'listed places:', added, 'the map did not have,', len(taken) - added, 'matched,', named, 'given a name')


if __name__ == '__main__': main()
