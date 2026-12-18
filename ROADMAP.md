# Roadmap

Stillspot is built in small, shippable steps. Each step should make the app more useful to a real traveller first, and more fun second.

## Now: early access (Nordics)
- [x] Real places for Sweden, Norway, Finland and Denmark from open data
- [x] Sleep spots near me, filters, spot pages, overnight rules per country
- [x] Verify and add spots for XP, nightly check-ins, journal, fog of war
- [x] Quests on real scenic routes, weekly missions, seasons, badges, van garage
- [x] Installable, offline for browsed areas

## Shipped since
- [x] Europe-wide data with a quality score and Top spots filter
- [x] Chase the sun: sunshine forecast grid and a 5-day sun trail
- [x] Overnight allowed / Day only / Unknown on every sleep spot
- [x] Two-tap Still good / Something changed / Closed checks
- [x] Simple mode for older travellers, offline country download, share location and 112
- [x] Help pins between travellers (live once the community database is on)
- [x] Saved trips: several trips, stops on the way, a start date that drives the weather, kept after reload
- [x] Seasonal campsites: likely closed this month is flagged, faded on the map and ranked last; open all year ranks first in winter
- [x] Trip planner lists stickers, vignettes, tolls and low-emission zones (Crit'Air, Umweltplakette, CH/AT vignettes) for every country on the route
- [x] Backup to a file (share sheet on phones, download on computers) and restore from file
- [x] Along-route finder: next water, dump, LPG, fuel and toilet ahead, by distance along the road
- [x] German, French and Dutch interface (phone language or Settings), phrase tables in js/lang/
- [x] Honest freshness: spots never checked show when OSM last edited them (tools/osm_dates.py via dates.yml)
- [x] More spots with an honest date: the monthly OSM scan stamps every dump station, water point, LPG refill and new sleep spot with its last OSM edit; a campsite mapped in OSM lends its date to the same place from Overture; spot pages say "Map details last edited in OpenStreetMap ..." when no traveller has checked yet

- [x] Families filter (playground or swimming nearby, tools/family.py) and Good signal filter; trip nights show mobile signal from traveller checks
- [x] Lighter first screen: trip planner, sun, trip card and the quests, journal, garage and Me screens load on first use (js/trip.js, js/play.js); first screen 232 to 172 KB of script, a phone test holds the budget
- [x] Contributing screens load on first use too (js/act.js: verify, quick checks, notes, add a spot, check-in, help pins, owner details, feedback, sample trip); first screen 172 to 149 KB of script, budget lowered to 150 KB
- [x] Tonight screens load on first use (js/tonight.js: sleep spots near you with filters, sky tonight); rewards toasts and confetti moved to js/act.js, quest landmark sheet to js/play.js; first screen 149 to 139 KB of script, budget 140 KB
- [x] Content Security Policy on the app: scripts only from Stillspot itself, network only to the services it really uses; the phone tests fail if the app reaches anything not on the list
- [x] Spot photos show again: Wikimedia now serves thumbnails from thumb.wikimedia.org, allowed in the CSP and covered by the phone tests; the live check ignores the Cloudflare analytics beacon our CSP blocks on purpose
## Next
- [x] Account card and sign-in screens load with Me (js/play.js), road charges with the trip planner (js/trip.js), the link handler (js/link.js) only when the address carries ?s=, ?at=, ?trip=, ?go=, ?ref= or ?partner=, and the country outline library no longer blocks the first paint; first screen 139 to 128 KB of script, budget 130 KB; a phone test opens a shared spot link
- [x] Forecasts (js/wx.js) and the spot weather box load with the first spot sheet, trip planner or sky tonight; explorer view (fog of war) moves to js/play.js; with the spot sheet in js/spot.js the first screen is 115 KB of script, budget 116 KB
- [x] Owner details load with the spot sheet, confirm boxes and winter road notes with the game screens; first screen 115 to 113 KB of script, budget 114 KB; "Top spot" on the spot score is translated
- [x] Spanish interface (js/lang/es.js, 820 phrases incl. every country's overnight rules), picked from a Spanish phone or Settings; a Spanish traveller on the Almería coast fails the phone tests if any English is left in her sleep list or spot page
- [x] Portuguese interface (js/lang/pt.js, all 829 phrases incl. every country's overnight rules), picked from a Portuguese phone or Settings; a Portuguese traveller in the Algarve fails the phone tests if any English is left in his sleep list or spot page
- [x] Country overnight rules load with the spot sheet, sleep list and Me (js/rules.js); with the spot sheet tiers move (PR #42) the first screen is 108 KB of script, budget 108 KB
- [x] Every language complete: the 109 phrases German, French and Dutch lacked (account and passkey screens, journey stats, sun grid, credits, overnight rules for Spain, Portugal, France, Italy, Germany, Denmark, Norway, Finland and the Netherlands) and the 73 Swedish lacked; tests/data.js fails if any language misses a phrase or a placeholder
- [x] No English left on any screen in any language: a phone test walks every screen (sleep list, spot, verify, sun, help, add spot, trip, tonight, check-in, quests, journal, van, Me) in all six languages near Faro and fails on any leftover English; fixed quests, van garage, season names, journal stats, the verify sheet, "near Portugal" lines (every language now lists every country), minus temperatures and live button labels
- [x] Back never leaves the app: the More menu, "tap the map to place it" and search results close with Back; Verify, notes, check-in and owner details opened from a spot return to that spot (also after saving); the location, route and More buttons carry visible labels in every language; the French and Spanish check-in button fits on 320 px phones. Phone tests press Back on each
- [x] Nightly check-in in two taps: Check in finds where you are by itself (a recent fix at once, the phone's GPS otherwise, never a prompt when location is blocked), nights, km, spend, note and photo fold away, a campsite or motorhome parking sets the kind of night, and the place name shows in the traveller's language; a phone test checks in with exactly two taps and the button on screen
- [x] Places first: the sleep filters keep their place when tapped and fade at the edge; the best-bet card keeps Navigate and Details on one line, with the country rule below it; the sun coast mission sits after the first three places; Navigate, Sleep here, Verify and Save sit right under a spot's name. Phone tests: best bet (and three places on a Pixel 5) and a spot's Navigate on screen without scrolling on every phone
- [x] Me answers "what did my checks do" first: the thank-you line (or, for a new traveller, how a first check helps, with a button to find one), a row that reaches Settings, Offline, Backup, Overnight rules and Feedback in one tap, no wall of zero stats, badges and season folded away until opened (hidden in simple mode, which promised no game), and the overnight rules of the country you are in come first
- [x] Truth tiers on every public page: each of the 56,000 spot pages (English, Swedish, German, Dutch) says Verified, Likely or Unchecked next to its freshness line, every list row (nearby, country, town, sun-coast hub, guides) carries the tier, and no page claims spots are "checked by travellers" any more; tests/data.js builds pages for all three tiers
- [x] Top spots on public pages follow the app's cross-check rule (3+ agreeing sources, one a traveller who stayed); the old "better than 85% of spots" line and its stars on about 10,000 never-checked pages are gone
- [x] Show an officer: on any sleep spot in Spain, Portugal, France or Italy, one tap shows a calm card in the officer's language that quotes the law (DGT PROT 2026/04, Código da Estrada art. 50.º-A, code de la route R. 417-9 to 13, Codice della Strada art. 185) with its official source, and promises to leave if a local rule forbids it; the traveller's own language says what must be true first (nothing outside, no fluids) and the country's limits (Portugal: coast and protected areas only in designated places). No van app has this
- [x] Ask in plain words: type "free spot near Tavira with water, dogs ok, 30 km" (or the same in Swedish, German, French, Dutch, Spanish or Portuguese) in the top bar and the sleep list opens near that town with Free, Water and Dogs OK on and a 30 km radius; with no town it answers around you at once, offline too; the words as typed are still looked up, so towns like Agua Amarga keep working; a Water filter joins the sleep filters
- [x] No score claims in the app either: spot sheets no longer rate a never-checked place "better than 84% of spots" (the map's facts now say "From the map: good facilities, near a beach, website or phone listed"), trip picks drop their score number, and the Top spots chip explains the cross-check rule and says plainly when no place in view has it yet; a Top spots filter left on from the old 85+ rule, which would now empty the map, is turned off once
- [x] The 8 core journeys (find tonight, open a spot, navigate, verify, check in, plan a trip, search a town, offline) pass on 3 phone sizes in all 7 languages, in their own CI job (tests/journeys.js): each fails on a script error, sideways scrolling, a main button off screen or covered, or English left. Fixed what it found: a destination typed while My location was still being found was wiped; Check in fell below the fold on small phones in German, French and Dutch (form actions now stay in thumb reach); 41 English phrases in thank-you toasts, your own check summary and trip plans (night headings, fuel, weather, road charges for 14 countries) now speak every language
- [x] Search results never jump under your finger: while places are looked up the list shows one quiet "Looking up places…" line, then towns, places and spots appear together; on a slow or missing connection our own towns and spots show first and places only join below them; a town is listed once; Enter while waiting picks the top answer; Back closes a pending search for good
- [x] Native speed on a slow phone: the app's own scripts now download side by side instead of one after another, so on slow 4G with a 4x slower phone CPU the welcome shows in 1.3 s instead of 2.4 s (Portuguese 1.7 s instead of 2.85 s). New test tests/speed.js (HTTP/2 + brotli like Cloudflare) holds it on every push: welcome within 2 s, map for a returning traveller within 3 s, and Tonight, opening a spot, closing it, the Me and Map tabs and Check in each handled within 100 ms
- [x] The bottom bar says what Stillspot is for: Map, Trip, Journal, Me. Trip opens the planner over the map from any screen (the map's Route button is gone); Quests and the van sit one tap past Me with their own Back, hidden in simple mode; Map always returns to the map; the Journal no longer opens on a row of zeros
- [x] Country outlines decode with 8 lines of our own code instead of the 7 KB topojson library (byte-for-byte the same shapes); first screen 110 to 104 KB of script, budget 105
- [x] One place, one listing: 1,888 campsites Overture listed twice a few km apart (Camping La Garrofa near Almería showed at 2.4 and 5.2 km) now show once, at the better-placed record, which keeps the other's register match; chains (Camping-Car Park), generic names and a club's sites on one host stay separate; build_data.py applies the same rule, tests/data.js checks it
- [x] Verified filter: one chip in the sleep list keeps only places a traveller or survey checked in the last 12 months; the list header says how many nearby are verified; with none here it says so plainly and offers every place in one tap; "verified" (or verifierade, verifiziert, vérifiés, geverifieerd, verificados) in the search bar turns it on
- [x] The morning after a check-in, one tap says how the night went: a calm "How was the night?" sheet with Slept well, Noisy night and Moved on or not allowed; the tap counts as a check of that spot (quiet 5 or 2, or a no-overnight warning) and thanks the traveller; More details opens the full check. A phone test taps it on an iPhone SE
- [x] The answer, not an app: a returning traveller opens Stillspot straight onto tonight's best places near them (best bet, its tier, why, and Navigate on screen) with zero taps, offline too; never a location prompt (a fresh fix only when location is already allowed, else this phone's last fix from the past 3 hours, kept on the phone); not after a check-in in the last 14 hours, not over a shared link or the morning-after question, and never once the traveller has moved the map; Back closes it. Was one tap on Tonight every open
- [ ] First screen under 100 KB of script: next move country overnight rules (6 KB in content.js), onboarding edit and badges out of the first screen, load account.js only when signed in or opening Me, and trim the welcome screen; lower SCRIPT_KB in tests/smoke.js each step
- [ ] Community: per-tile community files once data/community.json passes ~2 MB; moderation queue for reported posts
- [x] Freshness badge on every spot ("Checked 3 days ago"), fresh spots rank higher
- [x] Vehicle length and height in settings; spots with lower limits or no motorhomes are left out (weight next)
- [x] Spot links (?s=type,lat,lon) open the app on that spot; Share sends the link with overnight status
- [x] Link previews (Open Graph image and tags) for Facebook groups and forums
- [x] Launch channel tracking: ?src= is stored and sent once with the device's first community post
- [x] Swedish interface (auto from phone language, switch in Me > Settings)
- [x] First run straight to value: one tap finds sleep spots near you; simple mode offered on the first screen
- [x] Invite link with Convoy badge and 100 coins each; Founding Roamer badge for the first 1,000 devices
- [x] Morning-after nudge after a check-in; double XP in areas with few fresh checks
- [x] Thank-you loop: "N travellers followed your checks" in Me, with a toast when it grows
- [x] Trip card: a 1080x1350 image of the route and stats for Instagram and family chats
- [x] Accessibility: WCAG 2 AA clean (axe) on onboarding, map, spot and Me screens; stronger button contrast for older eyes
- [x] Open data: data/open/community.geojson (ODbL), rebuilt every 30 minutes
- [x] Owner badge snippet on every spot page (backlinks from campsite websites)
- [x] Partner page (partners.html): campsites and rental firms get their own link, a welcome for their guests and a printable A5 QR card
- [x] Storm warning on spot pages when gusts reach 20 m/s
- [x] Mobile signal per operator in spot checks, shown on the spot for everyone
- [x] Family follow-along: "Share with family" puts the whole trip in a link (no server); opens read-only on the map
- [x] Public web page per spot (56,000 pages, country indexes, sitemaps), built at deploy time
- [x] Town pages: 3,600 "Ställplatser och camping nära X" / "near X" pages for Nordic towns; ?at=lat,lon opens sleep spots there
- [x] Honest overnight status and traveller freshness on spot pages; Swedish pages for Swedish spots; rule guides (EN for SE/NO/FI/DK, SV: var får man sova, gratis ställplatser, tömningsstationer); IndexNow submission
- [x] LPG refill points
- [x] Wheelchair access: shown on every spot and toilet, Step-free filter for sleep spots, step-free toilets flagged on the route, travellers can tick Step-free in a check
- [ ] Accounts (email magic link), public traveller profiles, friends and leaderboards per region
- [x] Trust: reports from higher-level travellers weigh more; Report button on notes and pins; 3 reports from different devices remove a post
- [x] Traveller notes on every spot: dated, newest first, "Write a note" in two taps (+10 XP once a month per spot); a note alone never counts as a fresh check; up to 5 notes on each public spot page
- [ ] Photos on spots
- [ ] Vehicle weight limits (maxweight) in the data rebuild, filtered like length and height
- [ ] Accessible toilets as their own map filter and an "Accessible toilet ahead" row on the route
- [x] Monthly OpenStreetMap planet scan (AWS open data) adds every dump station, motorhome water point and LPG refill in Europe
- [x] The monthly scan also adds caravan sites (aires, ställplatser) and car parks tagged for motorhomes, mapped as points or areas, that Overture misses; car parks show "Overnight unknown" until a traveller or a tag confirms it
- [x] Three-day weather on every spot
- [x] Persona trip tests in CI (70s Swedish couple, digital nomad, German family, first-time renter); fixes: 112 in Help, empty-list rescue, GPS for the first sleep search, country names translated in any sentence
- [x] Owners add their note, price, season, website and phone free; shown once their website links to the spot (checked daily); never affects ranking
- [x] Plus demand test in Me (business-plan prices, nothing sold), shown on metrics.html
- [x] Anonymous usage counts (no cookies, no ID), in-app feedback and a public numbers page (metrics.html)
- [x] Metrics on our own Worker + D1, daily health check with an alert near the 100k requests/day cap
- [x] Live health: real-site phone journey after every deploy and every 3 h, issue for any workflow failing on main
- [x] Route planner with a sleep spot for each driving day
- [x] Winter closures for mountain passes (typical months, link to official road status) on landmarks and in the route planner
- [ ] Live road status feed for passes (needs a free open source; vegvesen DATEX needs an account)

## Later
- [x] Overnight rules for Germany, France, Spain, Portugal, Italy and the Netherlands (app + guide pages)
- [ ] Expand to the rest of Europe, country by country (Swedish-level depth: translations, quests)
- [ ] Stillspot+ subscription: offline country packs, advanced filters, trip planner, exclusive van cosmetics
- [ ] Partner listings for campsites and farm stays, sponsored quests with tourist boards
- [ ] Native app store releases (wrap the PWA)
