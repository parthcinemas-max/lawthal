# Publishing Lawthal on Google Play

Status: the app builds and its screens render (see `screens/`). Before it can go to Play, four things are needed from the publisher. Nothing below has been submitted.

## 1. What the publisher must provide (blocking)

1. **Domain and live site.** Set `siteUrl` in `site.config.json`, deploy `dist/`, and build with `-Plawthal.feedUrl=https://YOUR-DOMAIN/api/feed.json`. The Privacy page at `https://YOUR-DOMAIN/#privacy` is the app's privacy policy URL, which Play requires.
2. **Publisher details** in `site.config.json` → `publisher`: legal name, address, Grievance Officer name, email and phone, and a contact email. The Grievance page in the site and app still shows placeholders, and Play's News policy and the IT Rules, 2021 both need real contact details.
3. **Logo.** Pick the final mark (the scales on a globe, or the anchor). The launcher icon (`res/drawable/ic_launcher_*.xml`) is a placeholder "L" seal until then. Play also needs a 512×512 PNG icon and a 1024×500 feature graphic.
4. **A Google Play developer account** (one-time US$25; identity verification for an individual, or a D-U-N-S number for an organisation).

## 2. Signing

Play App Signing holds the app's signing key. You keep only an **upload key**. Create it on your own computer, never in a shared or cloud folder, and back it up. If it is lost, an upload-key reset through Play support is needed.

```bash
keytool -genkeypair -v -keystore lawthal-upload.jks -alias lawthal -keyalg RSA -keysize 4096 -validity 10000
```

Then put these in `~/.gradle/gradle.properties` (not in the project):

```
lawthal.keystore=/full/path/to/lawthal-upload.jks
lawthal.storePassword=…
lawthal.keyAlias=lawthal
lawthal.keyPassword=…
```

Build `./gradlew bundleRelease -Plawthal.feedUrl=…` → `app/build/outputs/bundle/release/app-release.aab`.

## 3. Play Console: App content answers

| Form | Answer |
|---|---|
| **Privacy policy** | `https://YOUR-DOMAIN/#privacy` (includes the app section). |
| **Ads** | No ads. |
| **App access** | All functionality available without login. |
| **Content rating** (IARC questionnaire) | Category: Reference, News, or Educational. No violence, sexuality, language, controlled substances, gambling or user interaction. Expected: Everyone / PEGI 3 / IARC 3+. |
| **Target audience** | 18 and over (professionals, corporates, law students). Not designed for children. |
| **News apps** | Declare **Yes** (it publishes analysis of current judgments and regulations). Requirements: publisher name and contact details in the app and listing (Settings › About › Grievance redressal and the listing's contact email), clear ownership ("Published by …"), and no misleading content. Needs item 1.2 above. |
| **Data safety** | **No data collected. No data shared.** Data is processed only on the device: saved pieces, followed sections and settings stay on the phone, and backups are excluded. Network requests fetch public content without identifiers. Encryption in transit: yes (HTTPS). Users can delete data: yes (Settings › Your data, or uninstall). |
| **Government apps** | No. Lawthal is independent and not affiliated with any court, government or regulator. This is stated in the listing and the app. |
| **Financial features** | None. |
| **Health** | None. |
| **Permissions** | INTERNET (to fetch pieces); POST_NOTIFICATIONS (asked only when the reader turns alerts on). No location, contacts, camera, storage or account permissions. |
| **Target API** | 36 (Android 16), as required for new apps since 31 Aug 2026. minSdk 26 (Android 8.0). |

## 4. Store listing draft

**App name:** Lawthal: Indian law for trade

**Short description (80):** Evidence-backed analysis of Indian judgments, GIFT City and SEZ law.

**Full description:**

> Lawthal explains decided judgments, enacted laws and issued regulations that matter to trade with and in India: the Supreme Court, the Gujarat High Court and other High Courts, GIFT City and the IFSC, and Special Economic Zones.
>
> Every statement carries its evidence. Tap a number to see the source, its byline and its own words, and open the official text.
>
> • Today: the newest analyses, one full-screen card per swipe
> • Three ways to read: full analysis, a 60-second brief, or an exam view with a quiz
> • Notes for corporates and for law students in every piece
> • Listen: pieces read aloud on your phone, at your speed
> • Read offline: pieces and their evidence are kept on your phone
> • Follow sections and get alerts for new pieces in them
> • Home-screen widget with today's three newest pieces
> • Dark mode and adjustable text size
> • No account, no ads, no tracking: your choices stay on your phone
>
> Lawthal is an independent publication, not affiliated with any court, government or regulator. Pieces are produced and checked by AI systems under our editorial policy. They are analysis for information and education, not legal advice. Always rely on the official text.
>
> Published by Parth Joshi.

**Category:** News & Magazines (or Education). **Contact email:** the publisher contact email (required). **Website:** the domain.

**Graphics:** 512×512 icon; 1024×500 feature graphic; at least 2 phone screenshots (the renders in `screens/` are a starting point; take final ones on a phone once the logo is in). Do not use images of identifiable people or currency notes, in line with the site.

## 5. Release steps

1. Create the app in Play Console (default language English (India); app, free).
2. Complete the App content forms (table above) and the store listing.
3. Upload the `.aab` to **Internal testing** first and install it on a few phones.
4. New personal developer accounts must run a **closed test with at least 12 testers for 14 days** before applying for production access.
5. Then promote to Production.

## Updating

The app reads new pieces from the site by itself, so publishing a piece on the site needs no app update. Rebuild the app (bump `versionCode`) only for app changes, or to refresh the bundled offline snapshot.
