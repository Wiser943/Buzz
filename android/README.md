# Buzzer Android app (Trusted Web Activity)

The app is a thin wrapper around your website. It opens with `/?source=twa`, which tells the site to **hide the Mod Apps section**
(menu items, home chips, search tab, `/apps` pages and the "new mods" alert). Keep it that way: Google Play rejects apps that
distribute or link to modded/cracked apps.

## Build it (on your computer, not on Render)
1. Install Node.js and Java 17, then: `npm i -g @bubblewrap/cli`
2. Edit `twa-manifest.json`: set `packageId` (for example `com.yourname.buzzer`) and make sure `host` is your live domain.
3. `bubblewrap init --manifest=./twa-manifest.json` then `bubblewrap build` (it creates a signing key; back up `android.keystore` and its password!).
4. Get the key fingerprint: `bubblewrap fingerprint` (or `keytool -list -v -keystore android.keystore`). Copy the **SHA-256** value.
5. In Render set `ANDROID_PACKAGE` (your packageId) and `ANDROID_SHA256` (the fingerprint, comma-separate several) and redeploy.
   Check that `https://YOUR-SITE/.well-known/assetlinks.json` shows your values. Without this the app shows a browser address bar.
6. In Google Play Console create the app and upload the `.aab` file.

## What Google Play will ask for
- Privacy policy URL: `https://YOUR-SITE/privacy`
- A way to delete an account and its data (Play requires this for apps with sign-up; link or in-app option).
- Data safety form (you collect email, username, content, usage data; ads by Google AdSense).
- Content rating questionnaire (user-generated content: report and block tools exist).
- Because the app loads your website, reviewers can open it: do not leave mod download links reachable inside the app.
  Hosting Mod Apps on a separate domain is the safest setup.

## Ads
AdSense is not allowed inside Trusted Web Activity apps on some accounts and Google may treat it differently from the website.
Check your AdSense program policies for apps before publishing; you may want ads off when `source=twa`.
