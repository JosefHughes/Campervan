# Store apps

Stillspot stays one web app. The store apps are thin shells that open https://stillspot.app, so every change to the site
reaches web, Android and iPhone at once, and a store update is only needed when the shell itself changes.

| | How | Built by |
|---|---|---|
| Android | Trusted Web Activity (Chrome runs the site full screen), made by Bubblewrap from `twa-manifest.json` | `.github/workflows/store.yml`, job `android` |
| iPhone | Capacitor shell (`ios/`) with stillspot.app as an app-bound domain, so the service worker and offline mode work | job `ios` on a Mac runner |
| Texts | `listing/<lang>.json` in EN, SV, DE, FR, NL, ES, PT (title, short and full description, keywords, captions) | `assets.js` writes fastlane's layout |
| Images | Icon from `icon.svg`; feature graphic; five captioned screenshots per language from the running app | job `assets`, artifact `store-assets` |

Store texts quote no place counts: only verified counts may ever be quoted publicly. They lead with sleeping well and legally tonight; the game is a second line.
The iPhone store waits for first revenue or 1,000 weekly users (iPhone users get Add to Home Screen until then), so its build runs only on manual runs.

Package and bundle id: `app.stillspot` (cannot change once published). Version code = the workflow's run number.

## Signing and secrets

- Android upload key: `upload.jks.enc` (AES-256, encrypted with the `STORE_KEY` secret). A copy and the key are in the
  project files (`store/`). Google re-signs with its own key (Play App Signing); a lost upload key can be reset by Play support.
- `.well-known/assetlinks.json` proves the app belongs to stillspot.app, so it opens without a browser bar and passkeys
  are shared. It lists the upload key now; **add Play's app-signing SHA-256** from Play Console > Test and release > App integrity.
- Secrets (Settings > Secrets and variables > Actions): `STORE_KEY` (signs Android), `PLAY_JSON` (Google Play service account,
  uploads app and listings), later `ASC_KEY`, `ASC_KEY_ID`, `ASC_ISSUER_ID`, `APPLE_TEAM_ID` (App Store Connect API key).
- Publish: Actions > Store apps > Run workflow > tick "publish". Android goes to closed testing (`alpha`) as a draft.

## Google Play: owner steps

1. Create a developer account at play.google.com/console (personal, $25 once, ID check takes a few days).
2. Create app: name Stillspot, default language English (United States), App, Free. Turn on Play App Signing (default).
3. Add the `STORE_KEY` secret from the project file `store/STORE_KEY.txt`.
4. Service account for uploads: Google Cloud console > IAM > Service accounts > create, then Keys > add JSON key.
   In Play Console > Users and permissions > invite its email with "Release" and "Store presence" rights. Paste the JSON as `PLAY_JSON`.
5. Closed testing > create a Google Group (e.g. stillspot-testers) as the tester list. New personal accounts need
   12 testers opted in for 14 days before production access. Share https://stillspot.app/test.html (7 languages, steps for testers). The group is https://groups.google.com/g/stillspot-testers (`androidTest` in `js/config.js`: Android web users see a "Test the Android app" card in Me; set `androidTestLive: true` once the closed test is in Play to add the install step):
   Android web users then see a "Test the Android app" card in Me (in all five languages).
6. Fill App content with the answers below, then run the workflow with "publish".

## Privacy answers

Privacy policy: https://stillspot.app/legal.html. No ads, no tracking, no account needed, no purchases.

**Google Play Data safety.** Collects data: yes. Encrypted in transit: yes. Users can ask for deletion: yes ("Delete what I shared" in the app, or the privacy contact).

| Data type | Collected | Shared | Optional | Purpose |
|---|---|---|---|---|
| Location: precise and approximate | Yes (position of a spot you check, add or pin) | Yes (spot position to weather and routing services) | Yes | App functionality |
| App activity: app interactions | Yes (anonymous tap counts, no id) | No | No | Analytics |
| App activity: other user-generated content | Yes (checks, notes, help pins, feedback) | No | Yes | App functionality |

**App Store privacy.** Tracking: no. Data not linked to you: Precise Location (App Functionality), Product Interaction
(Analytics), Other User Content (App Functionality).

**Content rating (IARC).** Reference and travel tool. No violence, sex, drugs, gambling or purchases. Users interact
and share content publicly: yes. Shares location: yes (spot checks). Expected: PEGI 3 / Everyone, "Users Interact".

**Target audience:** 18 and over. **Ads:** none. **App access:** everything works without sign-in.

## App Store: owner steps (at first revenue or 1,000 weekly users)

1. Apple Developer Program ($99 a year). 2. App Store Connect > New app, bundle id `app.stillspot`, name Stillspot.
3. Users and Access > Integrations > App Store Connect API > new key with "App Manager"; add the four `ASC_*`/`APPLE_TEAM_ID` secrets.
4. Add `/.well-known/apple-app-site-association` with `{"webcredentials":{"apps":["<TEAM_ID>.app.stillspot"]}}` so passkeys work in the app.
