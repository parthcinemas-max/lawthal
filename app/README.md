# Lawthal for Android

A native Android app (Kotlin, Jetpack Compose), package `com.lawthal.app`. It is not a website in a wrapper:
every screen is drawn natively from Lawthal's published data feed.

## What it does

| Tab | |
|---|---|
| **Today** | The newest analyses as full-screen cards, one per swipe (swipe up for the next, down for the previous). Each card shows its single topic, section, date and reading time, with Save and "Read the analysis". After five cards, a briefing card for following sections. Small hints ("↑ Previous", "Tap to read", "↓ Next") appear after 5 seconds until the reader has swiped a few times. |
| **Sections** | Each section with its beat and count; follow or unfollow; the policy pages. |
| **Saved** | Pieces saved with the ribbon, readable offline. |
| **Search** | Searches headline, summary, court, bench, citation, statutes and tags, with section filters. |
| **Settings** | Theme (phone/light/dark), text size, listening speed, alerts and followed sections, offline library, "Erase my data on this phone", and the policies. |

The reader shows the image with its Adobe Stock credit, the byline ("Lawthal Analysis Desk", "Published by …"), the facts table, three modes (Full analysis, 60-second brief, Exam view), Listen, key points, notes for corporates and for students, provisions, the quiz, sources and the not-legal-advice and AI notices. Every sentence keeps its numbered evidence: tapping a number or a source chip opens a bottom sheet with the clipping (the source's short quotation, drawn in our own type), what it supports, and "Open the source".

Also: a home-screen widget (today's three newest pieces), Listen (on-device text-to-speech with speed control and paragraph skip), dark mode, text size, and alerts for followed sections. Alerts are generated on the phone, with no Firebase, push service or device token.

## Data

* The app ships with a snapshot of the site's published feed (`assets/feed.json`, from `dist/api/feed.json`) and phone-sized images, so it works offline from first launch.
* When `lawthal.feedUrl` is set at build time, it fetches newer pieces from the site every few hours, plus on launch, and keeps them with their images on the phone.
* Nothing about the reader leaves the phone. There are no accounts, analytics, ads or third-party SDKs that collect data, and backups are disabled.

## Build

Needs JDK 17+ and the Android SDK (platform 36, build-tools 36).

```bash
cd bench-and-bourse
node scripts/build.mjs && node scripts/app-assets.mjs     # refresh the bundled snapshot
cd app
./gradlew assembleDebug                                   # app/build/outputs/apk/debug/app-debug.apk
./gradlew testDebugUnitTest                               # renders the screens to app/screens/*.png
./gradlew bundleRelease -Plawthal.feedUrl=https://YOUR-DOMAIN/api/feed.json   # the .aab for Play
```

See PLAY-RELEASE.md for signing and the Play Console steps.
