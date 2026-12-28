"""Which number to call, from a place's own pages: phone(pages, code) -> '+46 25062310' or None. A number behind a "call" link counts most, then
one written after "Tel" or with its country code; the one the pages give most often wins, one of the country before a foreign one.
Overture Maps has numbers for 28,665 more places, but only 17 of 24 were the ones on the places' own pages (issue #328, 28 December 2026).
Used by tools/web_check.py. Usage: python3 tools/phones.py runs the self-test."""
import re, urllib.parse
from collections import Counter

LONG = {46: (7, 9), 47: (8, 8), 45: (8, 8), 358: (6, 10), 33: (9, 9), 31: (9, 9), 48: (9, 9), 370: (8, 8), 371: (8, 8), 372: (7, 8)}   # digits after the country code
ANY = re.compile(r'\+(?:3[0-469]|4[013-9]|90|35[0-9]|37[0-8]|38[0-79]|42[013])')   # Europe
DEAR = re.compile(r'\+(46(900|939|944|77)|49(900|180|137)|44(9|8[47])|31(900|909)|338|34(80|90[1-7])|39(89|199)|43(9|810|820)|41(90|84)|32(90|70)|4590|4782)')  # dearer than an ordinary call, or not to be had from abroad
NUM = r'\+?\(?\d[\d ()/.\u00a0\u2013-]{5,20}\d'
SAID = re.compile(rf'(?:\b(?:tel|tlf|tfn|telefon|telefoon|t[ée]l[ée]phone|telephone|phone|puh|puhelin|mobil|mobile|ring|ringa|ring oss|call|call us)\b[^\d+(\n]{{0,25}}({NUM})|(?<![\d+])((?:\+|00){NUM[3:]}))', re.I)

MADEUP = re.compile(r'12345678|(\d)\1{6}')   # left by whoever built the site

def number(s, code):
    """'0250-623 10' in Sweden (46) -> '+46 25062310'; None when it is no number one can call from abroad."""
    s = re.sub(r'(?<=\d)[\s)]*\(0\)', '', urllib.parse.unquote(s)); d = re.sub(r'\D', '', s)
    if s.strip().lstrip('(').startswith('+') or d.startswith('00'): d = d.removeprefix('00'); cc = ANY.match('+' + d); d = re.sub(rf'^(?!39)({cc[0][1:]})0', r'\1', d) if cc else d   # "+46 08" is +46 8
    elif code in (46, 358) and d.startswith('0'): d = f'{code}{d[1:]}'
    elif code in (45, 47) and len(d) == 8: d = f'{code}{d}'
    else: return None
    c = next((str(c) for c in LONG if d.startswith(str(c))), ''); low, high = LONG[int(c)] if c else (9, 13)
    if not low <= len(d) - len(c) <= high or not ANY.match('+' + d) or DEAR.match('+' + d) or MADEUP.search(d) or re.match(r'(\d\d)\1\d{9}', d): return None
    cc = ANY.match('+' + d)[0]; return f"{cc} {d[len(cc) - 1:]}"

def phone(pages, code=None):
    """pages: [(visible text, [link addresses])], the front page first."""
    said = Counter()
    for text, links in pages:
        tel = [n for h in links if (h or '').strip().lower().startswith('tel:') and (n := number(h.strip()[4:], code))]
        txt = [n for m in SAID.finditer(text) if not re.search(r'fax\W*$', text[max(0, m.start() - 8):m.start()], re.I) and (n := number(m[1] or m[2], code))]
        for n in dict.fromkeys(tel): said[n] += 3
        for n in dict.fromkeys(txt): said[n] += 1
    return max(said, key=lambda n: (bool(code) and n.startswith(f'+{code} '), said[n]), default=None)

if __name__ == '__main__':
    for s, c, want in [('0250-623 10', 46, '+46 25062310'), ('(+46) 072 247 05 81', 46, '+46 722470581'), ('0046 (0)708857490', 46, '+46 708857490'), ('+46(0)79-330 58 33', None, '+46 793305833'), ('21 44 56 37', 45, '+45 21445637'), ('623 67 228', 47, '+47 62367228'),
                       ('08-619410', 358, '+358 8619410'), ('+33%2002 98 50 01 76', None, '+33 298500176'), ('+33 2 98 50 01 76', None, '+33 298500176'), ('0900-123 45 67', 46, None), ('01434 220696', None, None), ('+4949462132450', None, None), ('+358 8 619 4111', 358, '+358 86194111'), ('2026-12-24', 45, '+45 20261224'), ('+370 687 74147', None, '+370 68774147'), ('12 34 56 78', 45, None), ('33 33 33 33', 47, None), ('+371 828117', None, None), ('+1 555 123 4567', 46, None)]:
        assert number(s, c) == want, (s, number(s, c), want)
    assert phone([('Fax: 08-12 34 56\nTel. 0250-623 10', [])], 46) == '+46 25062310' and phone([('Org.nr 556677-8899, bankgiro 5050-1055, 10-22 juni 2026', [])], 46) is None
    assert phone([('Ring oss 0346 – 438 89', ['tel:0346-43889', '/om']), ('Restaurang tel 0346-11 11 11', [])], 46) == '+46 34643889'
    assert phone([('Tyskland +49 4621 32450, +49 4621 32450', []), ('Tlf. 62 36 72 28', [])], 47) == '+47 62367228' and phone([('', ['mailto:a@b.se'])], 46) is None
    print('phones: ok')
