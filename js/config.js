// Community backend, zero cost:
// the app publishes reports to a public ntfy topic, a GitHub Action merges them every 30 minutes
// into community.json on the community branch, and the app reads that file plus the last 12 hours live from ntfy.
// Our own server (worker/index.js) runs on stillspot.app (and locally in tests): accounts, and routing, place search and the
// shared feed passed through it. The old github.io copy has none, so it calls the services directly until it hands over (js/account.js).
const STILL_API = /(^|\.)stillspot\.app$|\.workers\.dev$|^localhost$/.test(location.hostname) ? '/api' : '';
window.STILL_CONFIG = {
  api: STILL_API,
  home: 'https://stillspot.app/',
  ntfy: 'https://ntfy.sh',
  topic: 'stillspot-eu-community-v1',
  metrics: 'stillspot-eu-metrics-v1', // anonymous usage counts and feedback, see js/metrics.js
  androidTest: 'https://groups.google.com/g/stillspot-testers', // Play closed-test group: Android web users see a "Test the Android app" card in Me
  androidTestLive: false, // true once the closed test is in Play: adds the "Install from Google Play" step
  feed: STILL_API ? STILL_API + '/community' : 'https://raw.githubusercontent.com/JosefHughes/campervan/community/data/community.json',
};
