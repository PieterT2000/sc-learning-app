# Android app

A small app that opens the live site full screen in Chrome (a [Trusted Web Activity](https://developer.chrome.com/docs/android/trusted-web-activity)) and adds two home-screen widgets and a live icon, which a site installed from the browser can't have. It holds no copy of the site: every screen is the site's own, and a site deploy reaches it without a new APK. It uses Chrome's saved progress, so it shows the same progress as the site opened or installed from Chrome.

- **Jump in:** Home's Jump in button, with the next recommendation. A tap starts it.
- **Your window:** the learner's window, resizable from one cell to the whole screen. A tap opens the window's page.
- **Icon with your window:** an icon that opens the app and shows the learner's window. It is a shortcut, listed with the widgets, because Android doesn't let an app's own icon change to a new picture. The icon in the app list stays as it is.

## How the widgets are kept up to date

When the page loads, the app opens a message channel to it. The page (`lib/androidWidgets.ts`) sends a picture of the window and the recommendation, and sends them again after each answer. `WidgetData.java` saves them and redraws the widgets. The recommendation also changes with time, so the page sends the changes due over the next 45 days, and the widget checks them every 3 hours. Practice in Chrome outside this app reaches the widgets the next time this app is opened.

## Setting up signing (once)

Android only installs an update signed with the same key as the last version, so keep the key file and its password somewhere safe. If they are lost, everyone has to uninstall and reinstall.

1. Make the key, outside the repo: `keytool -genkeypair -v -keystore catechesis.keystore -alias catechesis -keyalg RSA -keysize 2048 -validity 10000`
2. In the GitHub repo's Actions secrets, add `ANDROID_KEYSTORE_PASSWORD` and `ANDROID_KEYSTORE_BASE64` (the key file in base64).
3. Print the key's SHA-256 fingerprint: `keytool -list -v -keystore catechesis.keystore -alias catechesis`
4. Put it in `public/.well-known/assetlinks.json` and deploy. Until the fingerprint there matches the key, the site shows with an address bar and the widgets don't fill in.

## Building

The Android workflow (`.github/workflows/android.yml`) builds the APK, and the `.aab` to upload to Google Play. The site it opens is `site` in `gradle.properties`; to try another one, run the workflow by hand and type its address. That site needs the `assetlinks.json` too. To build on your own machine, install Android Studio and open this folder.
