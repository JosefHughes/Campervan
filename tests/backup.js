// A lost database: an account made on the real Worker is copied, restored into an empty database, and its owner signs in there.
// Run after `wrangler dev` has started on port 8787 (see tests/account.js).
const {execFileSync, spawn} = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const A = (process.env.BASE || 'http://localhost:8787/').replace(/\/$/, ''), B = 'http://localhost:8790', root = path.join(__dirname, '..');
let failed = 0;
const check = (ok, what) => { console.log((ok ? '  ok   ' : '  FAIL ') + what); if (!ok) failed++; };
const call = async (base, method, p, body, token) => {
  const r = await fetch(base + '/api' + p, {method, headers: {origin: base, 'content-type': 'application/json', ...(token && {authorization: 'Bearer ' + token})}, body: body && JSON.stringify(body)});
  return {status: r.status, ...await r.json()};
};
const file = dir => { const d = path.join(dir, 'v3/d1/miniflare-D1DatabaseObject'); return path.join(d, fs.readdirSync(d).find(f => /^[0-9a-f]{64}\.sqlite$/.test(f))); };

(async () => {
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'restored-')), opt = {cwd: root, stdio: 'ignore'};
  console.log('A restored account');
  const journey = {v: 2, profile: {name: 'Åsa "🚐"'}, checkins: [{id: 'n1', name: 'Höga Kusten', date: '2026-12-24'}]};
  const {token, recovery} = await call(A, 'POST', '/register', {});
  const put = await call(A, 'PUT', '/state', {base: 0, data: journey}, token);
  execFileSync('npx', ['wrangler', 'd1', 'execute', 'stillspot', '--local', '--persist-to', empty, '--file', 'worker/schema.sql'], opt);
  execFileSync('python3', ['tools/backup.py', 'drill', file(path.join(root, '.wrangler/state')), file(empty)], {cwd: root, stdio: 'inherit'});
  const dev = spawn('npx', ['wrangler', 'dev', '--port', '8790', '--ip', '127.0.0.1', '--persist-to', empty], {...opt, detached: true});
  try {
    let up; for (let i = 0; i < 60 && !up; i++) { await new Promise(r => setTimeout(r, 1000)); up = await fetch(B + '/api/health').then(r => r.ok, () => false); }
    check(up, 'the app runs on the restored database');
    const kept = await call(B, 'GET', '/state', null, token);
    check(kept.status === 200 && kept.rev === put.rev && JSON.stringify(kept.data) === JSON.stringify(journey), 'a signed-in phone stays signed in, with the whole journey');
    const back = await call(B, 'POST', '/recover', {code: recovery});
    check(back.token && JSON.stringify((await call(B, 'GET', '/state', null, back.token)).data) === JSON.stringify(journey), 'the recovery code opens the journey on a new phone');
    check((await call(B, 'PUT', '/state', {base: kept.rev, data: journey}, token)).rev === put.rev + 1, 'and it goes on saving');
  } finally { process.kill(-dev.pid); }
  console.log(failed ? `${failed} failed` : 'all passed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
