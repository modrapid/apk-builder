# Mobile-First Personal Android APK Builder (Zero-PC Edition)

This system allows you to write HTML, CSS, and JavaScript, manage assets, preview your app, and compile genuine, signed Android APKs entirely from your Android smartphone using **GitHub** (for cloud compilation) and **Vercel** (for hosting your private mobile IDE).

## Step 1: Generate an Android Signing Keystore (Using GitHub Actions)
1. Create a **Private** repository on GitHub (e.g., `my-apk-builder`) using your phone's browser.
2. Upload all files from this ZIP into your repository.
3. Go to the **Actions** tab in your GitHub repository -> Select **Generate Android Keystore** -> Tap **Run workflow**.
4. Once finished (~30 seconds), download the `android-keystore-secrets` artifact, extract it on your phone, and open `secrets.txt`.

## Step 2: Configure GitHub Secrets & Tokens
In your private GitHub repository, go to **Settings** -> **Secrets and variables** -> **Actions** -> **New repository secret**, and add:
* `ANDROID_KEYSTORE_BASE64`
* `ANDROID_KEYSTORE_PASSWORD`
* `ANDROID_KEY_ALIAS` (`my-release-key`)
* `ANDROID_KEY_PASSWORD`

Then create a Fine-Grained Personal Access Token (PAT) with **Read and write** permissions for **Actions** and **Contents**.

## Step 3: Deploy to Vercel
Import your private GitHub repository into Vercel and add these Environment Variables:
* `APP_ACCESS_PASSWORD`
* `GITHUB_TOKEN`
* `GITHUB_OWNER`
* `GITHUB_REPO`

## Link Mode (build an APK from a website link only)
No code needed: open the **Link** tab, paste your website URL (e.g. `https://example.com`), set name / icon / splash / permissions in **Config**, then tap **Build**. The APK opens your link inside a native Android WebView.
* Switch between **Website link** and **Code** any time from **Config → App source**.
* `http://` links work too (cleartext is enabled automatically for them).
* Links inside your own domain stay in the app; other domains open in the browser.

## Notes
* **Back button:** inside the app it goes back in the page history; on the first screen it asks to press back twice to exit.
* **Permissions:** pick them in Config (main ones shown, the rest under "See all"). Runtime permissions (camera, microphone, location, notifications, files, contacts, ...) are requested when the app is opened for the first time.
* **Version:** pressing Build without changing the version auto-bumps it (1.0.5 -> 1.0.6, version code +1). If you already changed it yourself, it is used as typed.
* **Icon:** your image is used as-is. An opaque square PNG gets a blurred copy of itself as background (no foreign colour); a transparent PNG is used as a plain icon. Icon size 66% matches normal launcher apps.

## Link mode extras (Config tab, link projects only)
* **Bottom menu:** 2-5 native items (icon, name, link; `/about` = page on your own site).
* **Loading bar**, **pull to refresh** (off by default), **open other websites in browser**.
* **Ads (AdMob):** banner above the menu + full-screen ad every N pages (never closer than 60 s). Empty IDs = Google test ads. AdSense is not allowed inside apps.
* **Custom CSS / JS:** injected after every page load.
* **Offline screen:** the app shows its own "No internet connection" page instead of the browser error.
New files used by the build: `.github/scripts/native_layer.py` and `.github/templates/*.java`.
