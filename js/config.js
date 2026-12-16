// Community backend, zero cost and no accounts:
// the app publishes reports to a public ntfy topic, a GitHub Action merges them every 30 minutes
// into community.json on the community branch, and the app reads that file plus the last 12 hours live from ntfy.
window.RQ_CONFIG = {
  ntfy: 'https://ntfy.sh',
  topic: 'roamquest-eu-community-v1',
  metrics: 'roamquest-eu-metrics-v1', // anonymous usage counts and feedback, see js/metrics.js
  androidTest: '', // Google Group for the Play closed test; when set, Android web users see a "Test the Android app" card in Me
  feed: 'https://raw.githubusercontent.com/JosefHughes/campervan/community/data/community.json',
};
