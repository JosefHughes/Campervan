"""Nightly copy of accounts and shared reports, opened again and checked every time, and the way back.

  python3 tools/backup.py restore               put back what is missing, from the newest copy
  python3 tools/backup.py restore 2026-12-24    the same, from the last copy made on or before that day
Both start .github/workflows/backup.yml, which has the database key and runs the copy every night.

The repository is public, so copies never touch it: they go to a second private database in the EU, stillspot-backup, which the
app itself can't reach. Nothing here may print a row or a count of accounts. A copy holds the accounts (journeys, passkeys, sign-ins),
usage totals, feedback and data/community.json. Not photos: deleting one must delete it, and its writer's phone keeps it.

A copy counts only once it has been read back, restored into an empty database and found equal. Copies are kept 14 days, or 30 when
accounts or reports halve, so good copies outlive a mistake; the privacy page promises 30 at most. Health raises an issue after
48 hours without a good copy. If the whole database is gone, first run "Deploy stillspot.app", which makes an empty one, then restore.
Restoring never overwrites. To undo a bad change to rows that still exist, use D1 Time Travel (7 days): wrangler d1 time-travel.
"""
import base64, contextlib, gzip, io, json, os, re, sqlite3, sys
from datetime import datetime, timedelta, timezone

from look import database, dispatch

HERE = os.path.dirname(os.path.abspath(__file__))
SCHEMA, COMMUNITY = os.path.join(HERE, '..', 'worker', 'schema.sql'), os.path.join(HERE, '..', 'data', 'community.json')
TABLES = ('creds', 'sessions', 'users', 'usage', 'feedback')  # users after what points at them: an account made meanwhile is never half copied
PAGE, PIECE = 50, 500_000  # rows per question; characters per stored row (D1 takes 2 MB)
KEEP, KEEP_ALARM = 14, 30  # days


def read(sql):
    out = {}
    for t in TABLES:
        rows, last = [], 0
        while page := sql(f'SELECT rowid AS _r, * FROM {t} WHERE rowid > ? ORDER BY rowid LIMIT {PAGE}', last):
            last = page[-1]['_r']
            rows += [{k: v for k, v in r.items() if k != '_r'} for r in page]
        out[t] = rows
    return out


def write(sql, tables):
    """Add the rows that aren't there; the rest stay as they are."""
    for t in TABLES:
        rows, batch, size = tables[t], [], 0
        for i, r in enumerate(rows):
            batch.append(r); size += len(json.dumps(r, ensure_ascii=False))
            if i + 1 == len(rows) or size + len(json.dumps(rows[i + 1], ensure_ascii=False)) > PIECE:
                sql(f"INSERT OR IGNORE INTO {t} ({', '.join(r)}) SELECT {', '.join(f'''json_extract(value, '$.{c}')''' for c in r)} FROM json_each(?)", json.dumps(batch, ensure_ascii=False))
                batch, size = [], 0


def copies(store):
    """The complete copies, oldest first."""
    store('CREATE TABLE IF NOT EXISTS copies (at TEXT NOT NULL, part INTEGER NOT NULL, parts INTEGER NOT NULL, accounts INTEGER NOT NULL, posts INTEGER NOT NULL, body TEXT NOT NULL, PRIMARY KEY (at, part))')
    return store('SELECT at, parts, accounts, posts FROM copies GROUP BY at HAVING count(*) = parts ORDER BY at')


def fetch(store, copy):
    body = ''.join(store('SELECT body FROM copies WHERE at = ? AND part = ?', copy['at'], i)[0]['body'] for i in range(copy['parts']))
    return json.loads(gzip.decompress(base64.b64decode(body)))


def empty_database():
    db = sqlite3.connect(':memory:')
    db.executescript(open(SCHEMA, encoding='utf-8').read())
    return over(db)


def over(db):
    """A SQLite connection that answers like D1."""
    db.row_factory = sqlite3.Row
    def sql(q, *params):
        rows = [dict(r) for r in db.execute(q, params)]
        db.commit()
        return rows
    return sql


def back_up(sql, store, community, now=None):
    now = now or datetime.now(timezone.utc)
    data = {'tables': read(sql), 'community': community}
    size = {'accounts': len(data['tables']['users']), 'posts': len(community['reports']) + len(community['spots'])}
    body = base64.b64encode(gzip.compress(json.dumps(data, ensure_ascii=False).encode())).decode()
    before, pieces = copies(store), [body[i:i + PIECE] for i in range(0, len(body), PIECE)]
    at = now.strftime('%Y-%m-%dT%H:%M:%S')
    for i, p in enumerate(pieces):
        store('INSERT INTO copies (at, part, parts, accounts, posts, body) VALUES (?, ?, ?, ?, ?, ?)', at, i, len(pieces), *size.values(), p)
    try:
        saved, fresh = fetch(store, {'at': at, 'parts': len(pieces)}), empty_database()
        write(fresh, saved['tables'])
        same = saved == data and read(fresh) == data['tables']
    except Exception:
        same = False
    if not same:
        store('DELETE FROM copies WHERE at = ?', at)
        sys.exit('The copy did not open again as it was, so it was thrown away. Older copies are untouched.')
    halved = [k for k, n in size.items() if (most := max((c[k] for c in before), default=0)) >= 4 and n * 2 < most]
    store('DELETE FROM copies WHERE at < ?', (now - timedelta(days=KEEP_ALARM if halved else KEEP)).strftime('%Y-%m-%dT%H:%M:%S'))
    if halved:
        sys.exit(f"Copied, but {' and '.join(halved)} more than halved since an earlier copy. If that is a mistake, restore (see tools/backup.py); earlier copies are kept {KEEP_ALARM} days.")
    print('Copied, restored into an empty database and compared: all the same')


def restore(sql, store, community, day=None):
    """Returns the community data with what was missing; the caller saves it."""
    found = [c for c in copies(store) if not day or c['at'][:10] <= day]
    if not found:
        sys.exit('No copy from that day or before')
    data = fetch(store, found[-1])
    write(sql, data['tables'])
    there = read(sql)
    for t, rows in data['tables'].items():
        if rows and not {next(iter(r.values())) for r in rows} <= {next(iter(r.values())) for r in there[t]}:
            sys.exit(f'{t} is not back in full')
    print('Restored from the copy of', found[-1]['at'], 'UTC')
    return {k: community.get(k, []) + [x for x in rows if x['id'] not in {y['id'] for y in community.get(k, [])}] for k, rows in data['community'].items()}


def workflow():
    sql, store, day = database(), database('stillspot-backup', create=True), os.environ.get('RESTORE')
    if day:
        now = json.load(open(COMMUNITY, encoding='utf-8')) if os.path.exists(COMMUNITY) else {}
        back = restore(sql, store, now, None if day == 'newest' else day)
        json.dump(back, open(COMMUNITY, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
    back_up(sql, store, json.load(open(COMMUNITY, encoding='utf-8')))


def selftest():
    def stops(f, *a):
        try: f(*a)
        except SystemExit as e: return str(e)
    live, store = empty_database(), over(sqlite3.connect(':memory:'))
    for i in range(PAGE + 5):  # more than one page, one large journey, quotes and letters of every kind, empty fields
        live('INSERT INTO users (id, recovery, created, updated, rev, data) VALUES (?, ?, ?, ?, ?, ?)', f'u{i}', f'r{i}', i, i or None, i, json.dumps({'n': 'Åsa "\\\n🚐', 'x': os.urandom(400_000 if i == 1 else 9).hex()}, ensure_ascii=False) if i else None)
    live("INSERT INTO sessions VALUES ('t1', 'u1', 5)"); live("INSERT INTO creds VALUES ('c1', 'u1', 'pk', -7, 5, NULL)")
    live("INSERT INTO usage VALUES ('2026-12-24', '{}')"); live("INSERT INTO feedback VALUES (7, '2026-12-24', 5, 'Fin', NULL, 'sv')"); live("INSERT INTO posts VALUES ('p', 1, 'a secret')")
    posts = lambda *ids: {'reports': [{'id': i} for i in ids], 'spots': []}
    day = lambda n: datetime(2026, 12, 1, 2, 0, tzinfo=timezone.utc) + timedelta(days=n)
    back_up(live, store, posts('a', 'b'), day(0))
    assert copies(store)[0]['parts'] > 1 and 'a secret' not in json.dumps(fetch(store, copies(store)[0])), 'large copies in pieces, erasure secrets left out'
    lost = empty_database()
    assert restore(lost, store, {}) == posts('a', 'b') and read(lost) == read(live), 'everything is back in an empty database'
    live("UPDATE users SET rev = 99 WHERE id = 'u2'"); live("DELETE FROM users WHERE id = 'u3'")
    assert restore(live, store, posts('b', 'c')) == posts('b', 'c', 'a'), 'missing reports are added'
    assert live("SELECT rev FROM users WHERE id = 'u2'")[0]['rev'] == 99 and live("SELECT rev FROM users WHERE id = 'u3'"), 'missing rows come back, newer ones stay'
    for n in range(1, 16): back_up(live, store, posts('a', 'b'), day(n))
    assert [c['at'][:10] for c in copies(store)][0] == '2026-12-02' and len(copies(store)) == 15, 'copies go after 14 days'
    store("INSERT INTO copies VALUES ('2026-12-17T02:00:00', 0, 2, 1, 1, 'half')")
    assert copies(store)[-1]['at'][:10] == '2026-12-16', 'a copy cut short never counts'
    live("DELETE FROM users WHERE id != 'u1'")
    assert 'accounts more than halved' in stops(back_up, live, store, posts('a', 'b'), day(17)) and len(copies(store)) == 16, 'a sudden loss is told and drops no good copy'
    assert not stops(restore, live, store, {}, '2026-12-16') and len(read(live)['users']) == PAGE + 5, 'an earlier day brings it back'
    assert stops(restore, live, store, {}, '2026-11-30'), 'no copy that old'
    broken = lambda q, *p: [{'body': base64.b64encode(gzip.compress(b'{"tables": {"creds": [], "sessions": [], "users": [], "usage": [], "feedback": []}}')).decode()}] if q.startswith('SELECT body') else store(q, *p)
    assert 'thrown away' in stops(back_up, live, broken, posts('a', 'b'), day(18)) and copies(store)[-1]['at'][:10] == '2026-12-18', 'a copy that does not open is not kept'


if __name__ == '__main__':
    cmd, *rest = sys.argv[1:] or ['']
    if cmd == 'restore' and len(rest) < 2 and all(re.fullmatch(r'\d{4}-\d\d-\d\d', x) for x in rest): dispatch('backup.yml', restore=rest[0] if rest else 'newest')
    elif cmd == 'workflow': workflow()
    elif cmd == '--selftest':
        with contextlib.redirect_stdout(io.StringIO()): selftest()
        print('backup: ok')
    elif cmd == 'drill' and len(rest) == 2:  # tests/backup.js: from one local database, through a copy, into another
        store, community = over(sqlite3.connect(':memory:')), {'reports': [], 'spots': []}
        back_up(over(sqlite3.connect(rest[0])), store, community); restore(over(sqlite3.connect(rest[1])), store, community)
    else: sys.exit(__doc__)
