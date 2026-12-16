// One-time move from the app's old name (roamquest) to stillspot: device storage keys and the photo database.
// Old copies stay as a fallback until CLEANUP, then are deleted. Remove this file (and its CI allowance) after that date.
// The CI name check allows the old name only in this file and tests/legacy.js.
window.StillLegacy = (() => {
  const OLD = 'roamquest', NEW = 'stillspot', CLEANUP = Date.parse('2027-06-30'), done = NEW + '.renamed', late = Date.now() > CLEANUP;
  const key = k => k.startsWith(OLD + '.') ? NEW + k.slice(OLD.length) : k; // maps a key from an old backup or carry-over
  const ls = window.localStorage;
  try {
    for (const k of Object.keys(ls)) if (k.startsWith(OLD + '.')) { if (ls.getItem(key(k)) === null) ls.setItem(key(k), ls.getItem(k)); if (late) ls.removeItem(k); }
  } catch (e) {}
  // Photos: copy the old IndexedDB store into the new one once; the app waits for this before opening its database.
  const photos = new Promise(res => {
    try {
      if (late) { indexedDB.deleteDatabase(OLD); return res(); }
      if (ls.getItem(done)) return res();
      const r = indexedDB.open(OLD);
      r.onupgradeneeded = () => r.transaction.abort(); // there was no old database: don't create one
      r.onerror = () => { try { ls.setItem(done, '1'); } catch (e) {} res(); };
      r.onsuccess = () => {
        const old = r.result;
        if (!old.objectStoreNames.contains('photos')) { old.close(); ls.setItem(done, '1'); return res(); }
        const t = old.transaction('photos').objectStore('photos'), ks = t.getAllKeys(), vs = t.getAll();
        vs.onsuccess = () => {
          old.close();
          const n = indexedDB.open(NEW, 1);
          n.onupgradeneeded = () => n.result.createObjectStore('photos');
          n.onsuccess = () => {
            const w = n.result.transaction('photos', 'readwrite'), s = w.objectStore('photos');
            ks.result.forEach((k, i) => s.put(vs.result[i], k));
            w.oncomplete = () => { n.result.close(); ls.setItem(done, '1'); res(); };
            w.onerror = w.onabort = () => { n.result.close(); res(); };
          };
          n.onerror = () => res();
        };
        vs.onerror = () => { old.close(); res(); };
      };
    } catch (e) { res(); }
  });
  return {key, photos};
})();
