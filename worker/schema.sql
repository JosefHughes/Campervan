-- Stillspot accounts (Cloudflare D1). Safe to run on every deploy.
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, recovery TEXT NOT NULL UNIQUE, created INTEGER NOT NULL, updated INTEGER, rev INTEGER NOT NULL DEFAULT 0, data TEXT);
CREATE TABLE IF NOT EXISTS creds (id TEXT PRIMARY KEY, user TEXT NOT NULL, pk TEXT NOT NULL, alg INTEGER NOT NULL, created INTEGER NOT NULL, used INTEGER);
CREATE INDEX IF NOT EXISTS creds_user ON creds (user);
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user TEXT NOT NULL, seen INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user);
CREATE TABLE IF NOT EXISTS challenges (c TEXT PRIMARY KEY, exp INTEGER NOT NULL);
-- Anonymous usage (worker/metrics.js): raw tallies for today, daily totals after the nightly roll-up, feedback, sampled request counts.
CREATE TABLE IF NOT EXISTS tallies (id INTEGER PRIMARY KEY, day TEXT NOT NULL, body TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS tallies_day ON tallies (day);
CREATE TABLE IF NOT EXISTS usage (day TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS feedback (id INTEGER PRIMARY KEY, day TEXT NOT NULL, r INTEGER NOT NULL, t TEXT NOT NULL, w TEXT, l TEXT);
CREATE TABLE IF NOT EXISTS requests (day TEXT PRIMARY KEY, n INTEGER NOT NULL);
