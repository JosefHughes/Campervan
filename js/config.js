// Community backend, zero cost:
// the app publishes reports to a public ntfy topic, a GitHub Action merges them every 30 minutes
// into community.json on the community branch, and the app reads that file plus the last 12 hours live from ntfy.
// Our own server (worker/index.js) runs on stillspot.app (and locally in tests): accounts, and routing, place search and the
// shared feed passed through it. The old github.io copy has none, so it calls the services directly until it hands over (js/account.js).
const RQ_API = /(^|\.)stillspot\.app$|\.workers\.dev$|^localhost$/.test(location.hostname) ? '/api' : '';
window.RQ_CONFIG = {
  api: RQ_API,
  home: 'https://stillspot.app/',
  ntfy: 'https://ntfy.sh',
  topic: 'roamquest-eu-community-v1',
  metrics: 'roamquest-eu-metrics-v1', // anonymous usage counts and feedback, see js/metrics.js
  feed: RQ_API ? RQ_API + '/community' : 'https://raw.githubusercontent.com/JosefHughes/campervan/community/data/community.json',
};
