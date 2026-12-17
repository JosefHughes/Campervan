// Generates the Android app, a Trusted Web Activity that opens stillspot.app full screen, with Bubblewrap.
// Run: node store/android.js <out dir> (icons are fetched from the local server, see twa-manifest.json).
// VERSION_CODE and VERSION_NAME override the version, so CI never needs a manual bump.
const { TwaManifest, TwaGenerator, ConsoleLog } = require('@bubblewrap/core');
const json = require('./twa-manifest.json');
if (process.env.VERSION_CODE) json.appVersionCode = +process.env.VERSION_CODE;
if (process.env.VERSION_NAME) json.appVersion = process.env.VERSION_NAME;
new TwaGenerator().createTwaProject(process.argv[2], new TwaManifest(json), new ConsoleLog('android'))
  .catch(e => { console.error(e); process.exit(1); });
