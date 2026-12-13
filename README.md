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

## Three ways to build an app
* **Website link** - paste a link, get an app.
* **Code** - your own HTML / CSS / JS project.
* **Link + Code** - your website plus your own `.css` / `.js` files, injected into every page. Your JS can use `window.ZappegApp` (toast, share, openExternal, copy, vibrate, reload, exit, version).

No project is created automatically: press **+** and choose how you want to build.

## Link / Link + Code settings (Config tab)
* **Config** has sub-tabs (App, Look, Access, Ads, More); every section is collapsed until you open it.
* **App behaviour:** loading bar, pull to refresh (only from the top-right corner, so the website's own gestures are never blocked), open other websites in the browser.
* **Ad manager:** unlimited ads. Types: AdMob banner, AdMob full-screen, custom HTML / script ad (any network), image ad. Places: top, bottom, pop-up, inside the page (CSS selector). Timing: on app open or every N pages, max per session, close delay, page filter. Empty AdMob IDs = Google test ads.
* **Offline screen:** the app shows its own "No internet connection" page instead of the browser error.
* **Menu:** theme (light / dark / auto), privacy policy, terms, about. Edit the texts in `src/lib/legal.ts`.

Build helpers: `.github/scripts/native_layer.py` and `.github/templates/*.java`.

## Notes
* **Back button:** goes back in the page history; on the first screen it asks to press back twice to exit.
* **Permissions:** main ones shown, the rest under "See all". Runtime permissions are requested on first launch.
* **Version:** pressing Build without changing the version auto-bumps it (1.0.5 -> 1.0.6, code +1). If you changed it yourself, it is used as typed.
* **Icon:** your image is used as-is. Opaque square PNG gets a blurred copy of itself as background; transparent PNG is used as a plain icon. 66% matches normal launcher apps.

## Your code is in control (no hidden limits)
Zappeg only packages your app; it does not decide what your code may do.
* **Fullscreen API** (`element.requestFullscreen()`), vibration (`navigator.vibrate`), camera / microphone / location prompts, file pickers, downloads, audio, WebGL, localStorage / IndexedDB, clipboard (https context) all work like in the browser.
* **Permissions:** the ones your code uses (camera, microphone, location, notifications) are detected automatically and asked when the code needs them. Vibration, network state and keep-awake are always on. Anything else: Config > Access > "Other Android permissions".
* **Back button:** `document.addEventListener('zappegback', e => { ...; e.preventDefault(); })` takes it over. Otherwise it goes back in history, and on the first screen asks to press twice to exit.
* **Native helpers:** `window.ZappegApp` (toast, share, openExternal, copy, vibrate, setFullscreen, setOrientation, keepScreenOn, setStatusBarColor, hasPermission, requestPermission, reload, exit, version). Only pages of your own app / website can use it.
* **Text selection:** UI text is protected by default but inputs, paragraphs, code and `.selectable` stay copyable. The defaults live in a CSS layer, so any CSS you write wins (`user-select: text` on anything). Switch it off in Config > Access > App behaviour.
* **No connection:** your own error handling always runs first. Link apps show an app-style offline screen, Android's own page, or your own `offline.html` (link + code).
