"""Add up anonymous usage summaries and feedback from the public ntfy metrics topic into data/metrics.json.

Run hourly by .github/workflows/metrics.yml. Standard library only. js/metrics.js sends one summary per visit
(no identifier); this keeps only daily totals, so nothing here can be tied to a person. ntfy keeps messages
for 12 hours, so message ids from the last 13 hours are remembered to count each one once.
"""
import json, os, re, sys, time, urllib.request
from datetime import datetime, timezone, timedelta

NTFY = os.environ.get('NTFY', 'https://ntfy.sh')
TOPIC = os.environ.get('METRICS_TOPIC', 'stillspot-eu-metrics-v1')
OUT = os.path.join(os.path.dirname(__file__), '..', 'data', 'metrics.json')
KEY = re.compile(r'^[A-Za-z][A-Za-z0-9:_-]{0,23}$')
KEEP_DAYS, KEEP_FEEDBACK = 400, 1000


def txt(v, n):
    return re.sub(r'[\x00-\x1f<>]', '', str(v or ''))[:n].strip()


def scrub(t):
    t = re.sub(r'\S+@\S+\.\S+', '[email]', t)
    return re.sub(r'\+?\d[\d\s().-]{6,}\d', '[number]', t)


def bump(d, k, n=1):
    if k:
        d[k] = d.get(k, 0) + n


def day_ok(d, now):
    try:
        t = datetime.strptime(d, '%Y-%m-%d').replace(tzinfo=timezone.utc)
        return now - timedelta(days=2) <= t <= now + timedelta(days=1)
    except Exception:
        return False


def add(db, b, now):
    """Apply one message. Returns False if it was malformed."""
    if not isinstance(b, dict) or b.get('v') != 1 or not day_ok(b.get('d'), now):
        return False
    if b.get('k') == 'f':
        rate = b.get('r') if b.get('r') in (1, 2, 3, 4) else 0
        t = scrub(txt(b.get('t'), 600))
        if not rate and len(t) < 3:
            return False
        db['feedback'].append({'d': b['d'], 'r': rate, 't': t, 'w': txt(b.get('w'), 20), 'l': txt(b.get('l'), 5)})
        if rate:
            bump(db['days'].setdefault(b['d'], {}).setdefault('rate', {}), str(rate))
        return True
    if b.get('k') != 'u' or not isinstance(b.get('e', {}), dict):
        return False
    day = db['days'].setdefault(b['d'], {})
    if b.get('n') == 1:
        bump(day, 'visits')
        if b.get('a') == 1:
            bump(day, 'app')  # opened from the home screen
        if b.get('m') == 'simple':
            bump(day, 'simple')
        bump(day.setdefault('lang', {}), txt(b.get('l'), 5) or 'en')
        bump(day.setdefault('src', {}), txt(b.get('r'), 30))
        bump(day.setdefault('ref', {}), txt(b.get('h'), 40))
    if b.get('u') in ('new', '1', '7', '30', '99'):
        bump(day, 'active')  # phones active this day
        bump(day.setdefault('back', {}), b['u'])  # days since that phone's previous active day
    if isinstance(b.get('s'), int) and 0 <= b['s'] <= 3600:
        bump(day, 'secs', b['s'])
    bump(day.setdefault('country', {}), txt(b.get('c'), 30))
    ev = [(k, n) for k, n in list(b.get('e', {}).items())[:60] if KEY.match(str(k)) and type(n) is int and 0 < n <= 500]
    for k, n in ev:
        bump(day.setdefault('ev', {}), k, n)
        bump(day.setdefault('evv', {}), k)  # summaries that used it at least once
    return True


def main():
    now = datetime.now(timezone.utc)
    try:
        db = json.load(open(OUT))
    except Exception:
        db = {}
    db = {'days': db.get('days', {}), 'feedback': db.get('feedback', []), 'seen': db.get('seen', {})}
    try:
        raw = urllib.request.urlopen(f'{NTFY}/{TOPIC}/json?poll=1&since=12h', timeout=60).read().decode()
    except Exception as e:
        print('ntfy unreachable:', e)
        return 0
    new = bad = 0
    for line in raw.splitlines():
        try:
            m = json.loads(line)
            if m.get('event') != 'message' or m['id'] in db['seen']:
                continue
            db['seen'][m['id']] = m.get('time', int(time.time()))
            if add(db, json.loads(m['message']), now):
                new += 1
            else:
                bad += 1
        except Exception:
            bad += 1
    cut = time.time() - 13 * 3600
    db['seen'] = {k: t for k, t in db['seen'].items() if t > cut}
    oldest = (now - timedelta(days=KEEP_DAYS)).strftime('%Y-%m-%d')
    db['days'] = {d: v for d, v in sorted(db['days'].items()) if d >= oldest}
    db['feedback'] = db['feedback'][-KEEP_FEEDBACK:]
    db['updated'] = now.strftime('%Y-%m-%dT%H:%M:%SZ')
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump(db, open(OUT, 'w'), separators=(',', ':'), sort_keys=True)
    print(f'{new} new, {bad} dropped, {len(db["days"])} days, {len(db["feedback"])} feedback')
    return 0


if __name__ == '__main__':
    sys.exit(main())
