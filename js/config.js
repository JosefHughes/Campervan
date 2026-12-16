// Community backend, zero cost:
// the app publishes reports to a public ntfy topic, a GitHub Action merges them every 30 minutes
// into community.json on the community branch, and the app reads that file plus the last 12 hours live from ntfy.
window.RQ_CONFIG = {
  // Optional accounts and sync are served by worker/index.js on stillspot.app (and locally in tests).
  // The old github.io copy has none: once home answers, it hands its local data over and redirects (js/account.js).
  api: /(^|\.)stillspot\.app$|\.workers\.dev$|^localhost$/.test(location.hostname) ? '/api' : '',
  home: 'https://stillspot.app/',
  ntfy: 'https://ntfy.sh',
  topic: 'roamquest-eu-community-v1',
  metrics: 'roamquest-eu-metrics-v1', // anonymous usage counts and feedback, see js/metrics.js
  feed: 'https://raw.githubusercontent.com/JosefHughes/campervan/community/data/community.json',
};
