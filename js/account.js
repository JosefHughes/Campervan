// Optional Stillspot account, so a lost or new phone gets the journey back. No email or password:
// sign in with a passkey (fingerprint, face or screen lock, synced by Google or Apple) or a recovery code.
// Offline first: the journey lives on the phone and syncs to /api/state (worker/index.js) when there is signal.
// If two phones changed it offline, both copies are merged: nothing is dropped.
// It also carries local data over once from the old josefhughes.github.io address to stillspot.app.
window.StillAccount = (() => {
  const cfg = window.STILL_CONFIG || {}, API = cfg.api || '', TOK = 'stillspot.session', SYNC = 'stillspot.sync';
  const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} };
  const b64 = buf => { let s = ''; for (const b of new Uint8Array(buf)) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

  // Three-way merge of this phone's copy (a) and the account's (b) against the last copy both had (base).
  // What one side changed wins; additions on both sides are kept; deletions carry over unless the other side edited the item.
  // List items match by id (or key, or time). With no base (first sign-in, the move) it is a plain union and `a` wins ties.
  const idOf = x => JSON.stringify(x && typeof x === 'object' ? x.id ?? x.k ?? x.t ?? x : x);
  const eq = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  const isObj = x => x && typeof x === 'object' && !Array.isArray(x);
  function merge(base, a, b) {
    if (a === undefined || eq(a, b) || eq(b, base)) return a;
    if (b === undefined || eq(a, base)) return b;
    if (Array.isArray(a) && Array.isArray(b)) {
      const old = new Map((Array.isArray(base) ? base : []).map(x => [idOf(x), x])), inA = new Map(a.map(x => [idOf(x), x])), inB = new Map(b.map(x => [idOf(x), x]));
      const keep = (x, id, other) => !old.has(id) || !eq(old.get(id), x) || other.has(id); // new, edited, or still on the other side
      return [...a.filter(x => keep(x, idOf(x), inB)).map(x => inB.has(idOf(x)) ? merge(old.get(idOf(x)), x, inB.get(idOf(x))) : x),
        ...b.filter(x => !inA.has(idOf(x)) && keep(x, idOf(x), inA))];
    }
    if (isObj(a) && isObj(b)) { const o = {}; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const v = merge(isObj(base) ? base[k] : undefined, a[k], b[k]); if (v !== undefined) o[k] = v; } return o; }
    return a; // both changed the same value: this phone wins
  }

  // ---------- one-time move from github.io to stillspot.app ----------
  const IDB = fn => (window.StillLegacy?.photos || Promise.resolve()).then(() => new Promise(res => { try { const r = indexedDB.open('stillspot', 1); r.onupgradeneeded = () => r.result.createObjectStore('photos'); r.onsuccess = () => fn(r.result, res); r.onerror = () => res(null); } catch (e) { res(null); } }));
  const pipe = async (txt, stream) => new Response(new Blob([txt]).stream().pipeThrough(stream)).arrayBuffer();
  async function carryOut() {
    if (!cfg.home || !/\.github\.io$/.test(location.hostname)) return;
    try { if (!(await fetch(cfg.home + 'api/health', {cache: 'no-store'})).ok) return; } catch (e) { return; } // only once the new address is live
    let tail = '';
    if (!ls('stillspot.moved')) {
      const keep = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^stillspot\./.test(k)) keep[k] = localStorage.getItem(k); }
      const photos = await IDB((db, res) => { const t = db.transaction('photos').objectStore('photos'), ks = t.getAllKeys(), vs = t.getAll(); vs.onsuccess = () => { let room = 1.5e6; res(Object.fromEntries(ks.result.map((k, i) => [k, vs.result[i]]).filter(([, v]) => typeof v === 'string' && (room -= v.length) > 0))); }; vs.onerror = () => res({}); }) || {};
      if (Object.keys(keep).length) try { tail = '#carry=' + b64(await pipe(JSON.stringify({ls: keep, photos}), new CompressionStream('gzip'))); } catch (e) {}
      ls('stillspot.moved', '1');
    }
    location.replace(cfg.home + location.search + tail);
    await new Promise(() => {}); // keep the old app from starting while the browser leaves
  }
  let carried = false;
  async function carryIn() {
    const m = location.hash.match(/^#carry=([\w-]+)/); if (!m) return;
    try {
      const {ls: keep, photos} = JSON.parse(new TextDecoder().decode(await pipe(unb64(m[1]), new DecompressionStream('gzip'))));
      for (const [k0, v] of Object.entries(keep)) {
        const k = window.StillLegacy ? StillLegacy.key(k0) : k0; // a carry from an app still on the old name
        const mine = ls(k);
        if (k === 'stillspot.v2' && mine) ls(k, JSON.stringify(merge(undefined, JSON.parse(mine), JSON.parse(v))));
        else if (mine == null) ls(k, v);
      }
      await IDB((db, res) => { const t = db.transaction('photos', 'readwrite'), s = t.objectStore('photos'); for (const [k, v] of Object.entries(photos || {})) s.add(v, k); t.oncomplete = t.onerror = t.onabort = () => res(); });
      carried = true;
    } catch (e) {}
    history.replaceState(null, '', location.pathname + location.search + '#map'); // last, so an app closed half-way finds the parcel again
  }
  const ready = carryOut().then(carryIn).catch(() => {});

  // ---------- server calls ----------
  // st: the account revision this phone has, and `base`, the copy both last agreed on (for merging)
  let token = ls(TOK) || '', st = (() => { try { return JSON.parse(ls(SYNC)) || {rev: 0}; } catch (e) { return {rev: 0}; } })();
  const keepSync = () => ls(SYNC, JSON.stringify(st));
  const agreed = (rev, base) => { st = {rev, base: JSON.parse(JSON.stringify(base)), at: Date.now()}; keepSync(); }; // a copy: the app edits its state in place
  async function call(method, path, body) {
    const r = await fetch(API + path, {method, headers: {'content-type': 'application/json', ...(token ? {authorization: 'Bearer ' + token} : {})}, body: body && JSON.stringify(body)});
    const out = await r.json().catch(() => ({}));
    if (r.status === 401 && token) signedOut();
    return {status: r.status, ok: r.ok, ...out};
  }
  let app = {get: () => ({}), set: () => {}, changed: () => {}};
  const signedIn = (t, fresh) => { token = t; ls(TOK, t); st = {rev: 0, first: !fresh}; keepSync(); app.changed(); return sync(); };
  const signedOut = () => { token = ''; ls(TOK, null); ls(SYNC, null); st = {rev: 0}; app.changed(); };

  // ---------- passkeys ----------
  const canPasskey = () => !!(window.PublicKeyCredential && window.AuthenticatorAttestationResponse?.prototype.getPublicKey && isSecureContext);
  async function makePasskey(name) {
    const {challenge} = await call('POST', '/challenge'); if (!challenge) throw new Error('offline');
    const c = await navigator.credentials.create({publicKey: {challenge: unb64(challenge), rp: {name: 'Stillspot'},
      user: {id: crypto.getRandomValues(new Uint8Array(16)), name: name || 'Stillspot traveller', displayName: name || 'Stillspot traveller'},
      pubKeyCredParams: [{type: 'public-key', alg: -7}, {type: 'public-key', alg: -257}],
      authenticatorSelection: {residentKey: 'required', userVerification: 'preferred'}, timeout: 120e3}});
    return {id: c.id, clientData: b64(c.response.clientDataJSON), publicKey: b64(c.response.getPublicKey()), alg: c.response.getPublicKeyAlgorithm()};
  }

  // ---------- sync ----------
  let busy = null, timer = 0;
  async function sync() {
    if (!token || !API) return false;
    if (busy) return busy;
    busy = (async () => {
      for (let tries = 0; tries < 3; tries++) {
        const r = await call('GET', '/state?have=' + st.rev); if (!r.ok) return false;
        const mine = app.get(), theirs = 'data' in r ? r.data : st.base; // no data: the account still has what we agreed on
        let next = mine;
        if (theirs && !eq(theirs, st.base)) { next = st.first ? merge(undefined, theirs, mine) : merge(st.base, mine, theirs); if (!eq(next, mine)) { app.set(next); next = app.get(); } }
        if (theirs && eq(next, theirs)) { agreed(r.rev, theirs); return true; }
        const w = await call('PUT', '/state', {base: r.rev, data: next});
        if (w.ok) { agreed(w.rev, next); return true; }
        if (w.status !== 409) return false;
      }
      return false;
    })().catch(() => false).finally(() => { busy = null; app.changed(); });
    return busy;
  }
  const soon = () => { if (!token) return; clearTimeout(timer); timer = setTimeout(sync, 3000); };
  addEventListener('online', soon);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') soon(); });

  return {
    ready, merge, sync,
    get carried() { return carried; },
    get on() { return !!API; },
    get signedIn() { return !!token; },
    get lastSync() { return st.at || 0; },
    get pending() { return !!token && !eq(app.get(), st.base); },
    canPasskey,
    // the app hands over how to read and replace its state, and what to do when the account changes
    bind(o) { app = {...app, ...o}; if (token) sync(); },
    saved() { if (token && !eq(app.get(), st.base)) soon(); },
    async create(name) {
      let credential = null;
      if (canPasskey()) credential = await makePasskey(name); // a cancelled prompt throws, and nothing is created
      const r = await call('POST', '/register', {credential}); if (!r.ok) throw new Error(r.error || 'offline');
      await signedIn(r.token, true); return r.recovery;
    },
    async signIn() {
      const {challenge} = await call('POST', '/challenge'); if (!challenge) throw new Error('offline');
      const c = await navigator.credentials.get({publicKey: {challenge: unb64(challenge), userVerification: 'preferred', timeout: 120e3}});
      const r = await call('POST', '/login', {id: c.id, clientData: b64(c.response.clientDataJSON), authData: b64(c.response.authenticatorData), signature: b64(c.response.signature)});
      if (!r.ok) throw new Error(r.error || 'offline'); await signedIn(r.token);
    },
    async recover(code) { const r = await call('POST', '/recover', {code}); if (!r.ok) throw new Error(r.error || 'offline'); await signedIn(r.token); },
    async addPasskey() { const r = await call('POST', '/passkey', {credential: await makePasskey(app.get().profile?.name)}); if (!r.ok) throw new Error(r.error); },
    async newCode() { const r = await call('POST', '/recovery'); if (!r.ok) throw new Error(r.error || 'offline'); return r.recovery; },
    async exportAll() { const r = await call('GET', '/export'); if (!r.ok) throw new Error(r.error || 'offline'); const {ok, status, ...data} = r; return data; },
    async signOut() { await call('POST', '/logout').catch(() => {}); signedOut(); },
    async remove() { const r = await call('DELETE', '/account'); if (!r.ok) throw new Error(r.error || 'offline'); signedOut(); },
  };
})();
