// Tell Bing, DuckDuckGo, Yandex, Seznam and Ecosia about every page via IndexNow (no account needed).
// Usage: node tools/indexnow.js _site https://host/path/   (the key file <key>.txt sits next to index.html)
const fs = require('fs'), path = require('path');
const [site, base] = [process.argv[2] || '_site', (process.argv[3] || 'https://josefhughes.github.io/Campervan/').replace(/\/?$/, '/')];
const keyFile = fs.readdirSync(site).find(f => /^[0-9a-f]{32}\.txt$/.test(f)); if (!keyFile) throw new Error('no IndexNow key file');
const key = keyFile.slice(0, 32), host = new URL(base).host;
const urls = fs.readdirSync(site).filter(f => /^sitemap-\d+\.xml$/.test(f)).flatMap(f => [...fs.readFileSync(path.join(site, f), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1].replace(/&amp;/g, '&')));
(async () => {
  for (let i = 0; i < urls.length; i += 10000) {
    // 403 right after a deploy means the key file isn't served yet: wait and retry.
    for (let a = 0; a < 4; a++) {
      const r = await fetch('https://api.indexnow.org/indexnow', {method: 'POST', headers: {'Content-Type': 'application/json; charset=utf-8'}, body: JSON.stringify({host, key, keyLocation: base + keyFile, urlList: urls.slice(i, i + 10000)})});
      console.log(`urls ${i}-${Math.min(i + 10000, urls.length)}: HTTP ${r.status}`);
      if (r.status !== 403) break; await new Promise(res => setTimeout(res, 60e3));
    }
  }
})();
