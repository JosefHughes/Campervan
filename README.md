# Stillspot

**Find a fresh place to sleep tonight.** Stillspot is a campervan and van-life companion for the Nordics, with a game layer that rewards travellers for keeping spots up to date.

Live app: https://stillspot.app/ (installable on Android and iPhone from the browser menu)

Domain: `stillspot.app` is served by the Cloudflare Worker; canonical URLs and sitemaps use it (`SITE` in `.github/workflows/pages.yml`). GitHub Pages stays on `josefhughes.github.io/Campervan/` with no custom domain, as the bridge that carries old on-device data over.

## Why it exists

The leading spot apps have millions of users and huge databases, but their most common complaint is stale information: places marked as overnight spots that turn out to be "day parking only", closed, or changed. Stillspot's bet is that a good game loop (XP, weekly missions, quests, a map that lights up) can make checking and updating spots something people want to do, the way Waze made traffic reports fun.

## What it does today

- **Map of real places** across Europe: about 72,000 campsites and motorhome parkings, 250,000 drinking-water points, 175,000 public toilets and 50,000 viewpoints, plus fuel, EV charging, saunas and laundries in the Nordics.
- **Sleep spots near here**: nearest places to sleep, each with its answer to "may I stay the night?", with filters for free, dump station, showers, power, dogs and motorhomes. The ten best show, the rest wait for a tap, and a rest area with a part on each side of the road is one row (`isTwin()` in js/spot.js). Toilets known to be missing or shut for winter are said in words (`kitSigns()`), and among rest areas one with toilets is the best bet before one without.
- **Spot pages** with facilities, website, navigation, and plain-language overnight parking rules for each country.
- **Only verified places**: `base/t` holds every place we know of, `data/` what travellers see. `tools/publish.py` publishes a place, of any kind, when two independent sources agree on it (OpenStreetMap, its own website, its town or tourist board, for Sweden the national tourism database `tools/visitsweden.py`, an official register, the road authority, for Sweden's rest areas `tools/trafikverket.py`, for toilets and viewpoints in its nature reserves `tools/nature.py`) or somebody was there and noted the day. The website of a campsite or motorhome place counts only when it says in words that your own van may stay (`tools/stays.py`; the words are kept in `base/` as `_sq`). A business directory is no source. Never edit `data/t` by hand: change `base/t` and run the tool.
- **Can I stay here?** on every sleep spot: overnight for a van (tent-only, hike-in and private sites are marked and left out of van lists), dogs, and price, each with where the answer came from: you, travellers, the place's own website (read monthly by `tools/web_check.py`, `.github/workflows/web.yml`), or OpenStreetMap.
- **Ask the place itself**: one tap beside Navigate calls it, or opens its website where no number is known (`askBtn()` in js/spot.js).
- **Open now or not**: each campsite's own website is read twice a month for its season (`tools/season.py`), shown with the sentence and the date. From November to March a campsite north of the Alps that nobody says is open ranks behind places that are; its page says so and gives the number to call. The best bet is never a closed gate: an open place further on goes first, and where there is none the card says it may be closed and calls the place instead of sending you there (`bestBet()` in js/tonight.js). A motorhome place whose winter nobody has told us is no warning, since most are open, but it says so, and a paid one gives way to one known to be open at most 15 km further (`unsaid()` and `waits()` in js/spot.js). Where we looked for the dates and found none, the page says that too, in every season.
- **Roads closed for winter**: places on 31 mountain roads in the Nordics, the Alps and the Pyrenees between their barriers (Stekenjokk, Sognefjellet, Mont Cenis, Grimsel and others, `tools/winter.json`, with the usual dates and their source) are never the best bet while the road is shut, rank last and say until when.
- **Campsites drawn as areas** on OpenStreetMap, which the point data misses (`tools/camp_areas.py`), and tent spots no road reaches, never offered for a van (`tools/roadless.py`).
- **One campsite at one point**: where a business directory pins the same campsite twice, the campsite drawn on OpenStreetMap or the postcode of its address says which point is real (`tools/copies.py`, `tools/copies.json`).
- **Places the map lacks**: Swedish motorhome places from municipalities' and tourist boards' own pages, each linked to the page and dated (`tools/listed.json`, `tools/listed.py`). The same list holds prices and facilities read by hand from a place's own page when the website reader could not. A car park whose hours shut it at night, and a pitch whose name says tents, are never offered to a van (`tools/clean_places.py`).
- **What a night costs and what is there**: the same visits read the price for a van, toilets, showers, drinking water, power and emptying (`tools/onsite.py`, sites in Sweden, Norway, Denmark and Finland so far), each with its sentence and the month it was read. Where a site charges for each adult and for the pitch, as most Danish ones do, the price is for two adults. Cabins, tents, season tenants and old price lists answer nothing. A campsite that shows its price only in its online booking says so, with the link; at First Camp's own campsites the price with its motorhome pass stands below it on the days the pass is valid (`PASS` in js/spot.js). A price on the map is written one way (`price()` in `tools/clean_places.py`) and shows in the list while its entry is under two years old. The list has a filter for places that cost at most 300 kr or 30 €.
- **Showers mean toilets, at a campsite**: 1,190 of the 1,191 campsites where both are known have both, so a campsite with showers and no word on toilets is said to have them, and its page says why (`by_showers()` in `tools/publish.py`). Not at motorhome places, whose showers may be a swimming pool's: there each place's own page is read.
- **What it looks like**: a free photo of the place itself on its page, on the best bet and in the list, each one looked at by hand (`tools/photos_pick.json`, `tools/photos.py`) and credited in `legal.html`. Where there is no good one, there is none.
- **Verify** a spot (overnight OK? dogs? price? quiet? facilities?) for +60 XP, or **add** a missing spot for +120 XP. Answering something nobody knows yet earns +30 XP more.
- **Wake-up views**: every sleep spot's skyline is worked out from terrain (`tools/views.py`, 72 sight lines out to 16 km over Terrarium elevation tiles on AWS, with the earth's curve): sea, sunset or sunrise over the water, long views, mountains, and how many minutes the hills take off the sun. Mountains are promised only where land 300 m or more above you is in sight. The spot page draws the view with today's sunrise and sunset, and says nothing where there is none to speak of; "Great view" filters the sleep list and the map, free or small spots with great views are tagged hidden gems, and travellers' own wake-up-view ratings (asked when they verify) win over terrain. `.github/workflows/views.yml` works out new spots after each OSM merge.
- **Nightly check-ins** build a travel journal, with distance and spending.
- **Fill up before you run out**: a planned trip counts your van's water and toilet down over its days and places the stops on your road, before a tank is empty or the cassette is full (`js/fill.js`).
- **Chase the sun**: a trip whose every day goes to the sunniest place within that day's drive, on ECMWF's ensemble of 50 forecasts for the next 15 days (`tools/sun.py` each morning, `js/sun.js`). Every way through the days is weighed at once, near days count more than far ones (measured against weather stations), days past the forecast say so, and when a newer forecast finds more sun the trip offers the new way.
- **Your own stops, and a choice of trips**: a trip takes the places you want to see and the days you want there, fills the rest of the way (`alongWay()` in js/trip.js) and offers two others beside it: slower, and other places (`otherTrips()` in js/edit.js).
- **Does your van fit**: every limit on a planned trip's road (low bridges, narrow streets, weak bridges, tight bends) is checked against the height, width, length and weight of your van, and the trip goes around the ones it is over before you see it (`fitRoad()`), with its guide and the day's navigation (`js/low.js`, limits from OpenStreetMap by `tools/limits.py`). Navigate to any place checks the road there first and goes around what your van is over (js/under.js).
- **When to set off**: every hour to leave on a trip's next days is tried against the hourly forecast along the road: gusts across your heading, a wet road that freezes, snow, heavy rain, the dark and a low sun in your eyes. The best hour goes on the day (`js/leave.js`).
- **Fly over your trip**: one tap on a planned trip's map and it plays as a film: the camera follows the road over the real hills, each place opens in its photo at the hour and in the light the day will have, and every night is shown (`js/fly.js`).
- **Your trip as a video**: one tap makes an upright film for Instagram, TikTok or the family, on the phone itself: your own title, the road drawing itself, one shot per place over the real hills seen from space, and the Stillspot mark in a corner. It never shows a night's place or the road nearest your start (`js/reel.js`).
- **A guide for the road**: on a planned trip the phone says out loud what is coming up, in time to turn off: stops and why, sights you pass, a new country's night rule, the last drinking water, dusk and tonight's place. No signal needed (`js/ride.js`).
- **Your explored map**: the Journal shows a dark map that lights up along your nights and the way between them, with the share of each country explored (`drawSeen()` in js/play.js).
- **Quests where you choose**: tonight's best place and a planned trip say how far they bring a quest line (`questLine()` in js/quests.js).
- **Quests** along Norway's National Tourist Routes, Swedish wild roads, Finnish fells and Danish coasts, plus **weekly missions** and badges.
- Works offline for every place within 300 km of where you last looked for a night (`saveAhead()` in `js/tonight.js`), and one tap keeps the map, places and nights within 60 km, or along a whole trip, on the phone (`js/keep.js`). Installs as an app (PWA).

- **Community map**: verifications, added spots and help pins are shared with every traveller, with no sign-up.

## Tech

Static site, no build step: vanilla JS, [MapLibre GL](https://maplibre.org/) with [OpenFreeMap](https://openfreemap.org/) tiles, and a service worker. Deployed by GitHub Actions to GitHub Pages on every push to `main`.

stillspot.app is one Cloudflare Worker on the free plan (`worker/index.js`, `wrangler.toml`, deployed by `.github/workflows/cloudflare.yml` once the `CLOUDFLARE_API_TOKEN` secret exists). It serves the app files, the optional accounts API under `/api` (D1 database in the EU, `worker/schema.sql`), and proxies the spot pages and sitemaps that the GitHub Pages build makes (56k files, over the free asset limit). Accounts have no email or password: a passkey or a recovery code. `js/account.js` keeps the journey offline-first and syncs it as one JSON document with a revision number, merging three ways when two phones changed it offline. The github.io copy has no accounts; once stillspot.app answers it hands its local data over once (in the URL fragment, never sent to a server) and redirects. Tests: `tests/account.js` against `wrangler dev` with a virtual passkey.

Community sharing costs nothing and needs no accounts: the app posts each report to a public [ntfy](https://ntfy.sh) topic (through an offline outbox), `.github/workflows/community.yml` merges and validates posts every 30 minutes into `data/community.json` on the `community` branch (one commit, replaced each run, so erased posts leave no history), and the app reads that file plus the last 12 hours live from ntfy. Posts carry a pseudonym, the hash of a random secret that stays on the device; "Delete what I shared" in the app sends that secret back and every post under the pseudonym is removed. To block a spammer, add their pseudonym to `tools/community_block.txt`. ntfy is open source, so the topic can move to a self-hosted server later by changing `js/config.js`.

A review can carry one photo of the place. It goes to the Worker only (`POST /api/photo`, D1), and is shown to others (`GET /api/photo/<review id>`) after somebody has looked at it with `python3 tools/look.py look` and `say`; that file has the rules. The community job then marks the review as having a photo. Deleting the review deletes the photo.

Every night `.github/workflows/backup.yml` copies the accounts, usage totals, feedback and the community file to a second private D1 database in the EU, then restores that copy into an empty database and compares it (`tools/backup.py`; bringing data back is `python3 tools/backup.py restore`). Health starts a skipped night and opens an issue after 48 hours without a good copy. `tests/backup.js` signs in with a recovery code on a restored database.

Usage is measured without cookies or identifiers: `js/metrics.js` counts taps on buttons by id and sends one anonymous tally per visit. On stillspot.app it goes to the Worker (`POST /api/m`, `worker/metrics.js`), stored in D1 and rolled into daily totals each night (`GET /api/metrics`); on github.io it falls back to the ntfy topic `stillspot-eu-metrics-v1`, which `.github/workflows/metrics.yml` adds up hourly on the `metrics` branch. Both are merged and shown with shared-check numbers and in-app feedback on the public dashboard [metrics.html](https://josefhughes.github.io/Campervan/metrics.html). `.github/workflows/health.yml` walks the live site on a phone after every deploy and every 3 hours (`tests/live.js`), checks the Worker's free 100,000/day cap, and opens an issue for any of that or for any workflow failing on main (closed again automatically once it passes). Give new buttons an `id` and they are counted; add a friendly name in `LABEL` in metrics.html.

```
index.html, css/, js/app.js (map, spots, check-ins), js/content.js (place types, levels)
js/trip.js, js/sun.js, js/play.js, js/act.js, js/tonight.js, js/link.js, js/spot.js  route planner, sun, trip card, road charges /
                       quests, journal, Me, account card / verify, notes, add spot, check-in, help pins,
                       owner form, feedback / tonight list, sky / opening ?s= ?at= ?trip= ?go= links / spot sheet:
                       fetched on first use; plain scripts sharing app.js's top-level names,
                       their functions replace the stubs in app.js (no build step)
data/index.json        tile index and counts
data/sleep.json        all sleep spots, for the zoomed-out clusters
data/ov/{group}.json   water, toilets, fuel, views and extras counted per small cell, for the zoomed-out map with Sleep off
data/t/{lat}_{lon}.json  1x1 degree tiles with every place type
data/road/{lat}_{lon}.json  which 500 m squares a road joins, Nordic countries (tools/roads.py, js/roads.js)
tools/                 scripts that rebuild data/ from Overture Maps
```

Run locally: `python3 -m http.server` in this folder, then open http://localhost:8000.

Tests: with the server on port 8765, `node tests/smoke.js` drives the app on three phone sizes (welcome, nearby spots, spot page, every tab, Swedish, simple mode, offline). CI runs it, `journeys.js`, `personas.js` and `sweep.js` (every screen, size, language and text size) on every pull request, in under 10 minutes. `node tests/live.js` runs the same traveller journey against the real stillspot.app. `node tests/speed.js` (own HTTP/2 server) holds native speed on a slow phone on slow 4G: welcome in 2 s, map for a returning traveller in 3 s, core taps handled in 100 ms.

Rebuild the data: `pip install pyarrow`, run `tools/fetch_places.py` and `tools/fetch_infra.py` (they read the public Overture Maps release on S3), then `tools/build_data.py`.

## Data and licences

Place data © OpenStreetMap contributors, available under the [Open Database Licence](https://opendatacommons.org/licenses/odbl/), delivered through [Overture Maps](https://overturemaps.org/) (places theme under CDLA-Permissive-2.0). Country outlines from Natural Earth via world-atlas. Wake-up views use Terrarium terrain tiles (AWS Open Data); Europe terrain data produced using Copernicus data and information funded by the European Union, EU-DEM layers; Norway © Kartverket; full list in legal.html. Map tiles © OpenFreeMap, OpenMapTiles, OpenStreetMap contributors.

## Roadmap

See [ROADMAP.md](ROADMAP.md).
