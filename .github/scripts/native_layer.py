"""Native app layer for the generated Android project (run from build-env/).

* both modes : back button handling, first-launch runtime permission prompts
* link mode  : app-styled offline page, optional bottom menu, loading bar, pull-to-refresh,
               AdMob ads, custom CSS/JS  (all driven by workspace/config.json -> "ui")
"""
import glob
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
TPL = os.path.join(HERE, "..", "templates")


def fail(msg):
    print("::error::" + msg)
    sys.exit(1)


def tpl(name):
    with open(os.path.join(TPL, name), encoding="utf-8") as f:
        return f.read()


pkg = os.environ["APP_ID"]
link = os.environ.get("SOURCE_TYPE") == "url"
cfg = json.load(open("../workspace/config.json", encoding="utf-8"))
runtime = json.load(open("runtime-permissions.json"))
rows = ", ".join('{"%s", "%d", "%d"}' % (r["p"], r["min"], r["max"]) for r in runtime)

# exit hint: Bengali pages only
toast_bn = "বের হতে আবার ব্যাক চাপুন"

found = glob.glob("android/app/src/main/java/**/MainActivity.java", recursive=True)
if not found:
    fail("MainActivity.java not found")
java_dir = os.path.dirname(found[0])


def write_java(path, text):
    # keep generated Java pure ASCII (non-ASCII -> \uXXXX escapes)
    text = text.encode("ascii", "backslashreplace").decode("ascii")
    with open(path, "w", encoding="ascii") as f:
        f.write(text)


def fill(text, **extra):
    text = text.replace("__PKG__", pkg).replace("__ROWS__", rows).replace("__TOAST_BN__", toast_bn)
    for k, v in extra.items():
        text = text.replace(k, v)
    return text


if not link:
    write_java(found[0], fill(tpl("MainActivity.code.java")))
    print("Code mode: MainActivity written | runtime permissions:", [r["p"] for r in runtime])
    sys.exit(0)

# ------------------------------------------------------------------ link mode
ui = cfg.get("ui") or {}

APP_ID_RE = re.compile(r"^ca-app-pub-\d{16}~\d{10}$")
UNIT_RE = re.compile(r"^ca-app-pub-\d{16}/\d{10}$")
URL_RE = re.compile(r"^https?://[A-Za-z0-9\-._~:/?#@!&*+,;=%()]+$")
COLOR_RE = re.compile(r"^#[0-9a-fA-F]{6}$")

menu = []
if ui.get("menuEnabled"):
    for it in (ui.get("menuItems") or [])[:5]:
        url = str(it.get("url", ""))
        label = str(it.get("label", ""))[:12]
        if label and URL_RE.match(url) and len(url) <= 2000:
            menu.append({"label": label, "icon": str(it.get("icon", ""))[:8], "url": url})
    if len(menu) < 2:
        menu = []

ads_on = bool(ui.get("adsEnabled"))
ads_app = str(ui.get("adsAppId", ""))
ads_banner = str(ui.get("adsBannerId", ""))
ads_inter = str(ui.get("adsInterstitialId", ""))
if ads_on:
    if not APP_ID_RE.match(ads_app):
        fail("Invalid AdMob App ID in config.json")
    if ads_banner and not UNIT_RE.match(ads_banner):
        fail("Invalid AdMob banner ID in config.json")
    if ads_inter and not UNIT_RE.match(ads_inter):
        fail("Invalid AdMob interstitial ID in config.json")
    if not ads_banner and not ads_inter:
        ads_on = False

try:
    every = max(2, min(50, int(ui.get("adsInterstitialEvery", 5))))
except (TypeError, ValueError):
    every = 5

app_ui = {
    "menuEnabled": bool(menu),
    "menuItems": menu,
    "pullToRefresh": bool(ui.get("pullToRefresh")),
    "loadingBar": ui.get("loadingBar") is not False,
    "adsEnabled": ads_on,
    "adsBannerId": ads_banner if ads_on else "",
    "adsInterstitialId": ads_inter if ads_on else "",
    "adsInterstitialEvery": every,
    "uiAccent": ui.get("uiAccent") if COLOR_RE.match(str(ui.get("uiAccent", ""))) else "#2563eb",
}

assets = "android/app/src/main/assets"
os.makedirs(assets, exist_ok=True)
with open(os.path.join(assets, "app_ui.json"), "w", encoding="utf-8") as f:
    json.dump(app_ui, f, ensure_ascii=False)
for name, key in (("app_custom.css", "customCss"), ("app_custom.js", "customJs")):
    with open(os.path.join(assets, name), "w", encoding="utf-8") as f:
        f.write(str(ui.get(key, ""))[:20000])

# ---- offline page (shown instead of the browser error page)
strings = {
    "en": ["No internet connection", "Check your connection and try again.", "Try again"],
    "bn": ["ইন্টারনেট সংযোগ নেই", "আপনার সংযোগ চেক করে আবার চেষ্টা করুন।", "আবার চেষ্টা করুন"],
}
page = (
    '<!DOCTYPE html><html data-offline="1"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    "<style>:root{color-scheme:light dark;--bg:#fff;--fg:#111;--mut:#666;--acc:#2563eb}"
    "@media(prefers-color-scheme:dark){:root{--bg:#0b0b0f;--fg:#f4f4f5;--mut:#a1a1aa}}"
    "html,body{height:100%;margin:0}body{background:var(--bg);color:var(--fg);font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;text-align:center;padding:24px;box-sizing:border-box}"
    ".w{max-width:320px}svg{width:72px;height:72px;stroke:var(--mut);fill:none;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}"
    "h1{font-size:20px;margin:18px 0 8px}p{font-size:14px;line-height:1.5;color:var(--mut);margin:0 0 22px}"
    "button{background:var(--acc);color:#fff;border:0;border-radius:999px;padding:12px 28px;font-size:15px;font-weight:600}button:active{opacity:.8}</style></head>"
    '<body><div class="w"><svg viewBox="0 0 24 24"><path d="M2 8.8a15 15 0 0 1 4.2-2.6M22 8.8a15 15 0 0 0-9.7-3.7M5 12.9a10 10 0 0 1 3.7-2.2M19 12.9a10 10 0 0 0-3.2-2M8.5 16.4a5 5 0 0 1 7 0M12 20h.01M2 2l20 20"/></svg>'
    '<h1 id="t"></h1><p id="d"></p><button id="b"></button></div>'
    '<script>var U=__URL__,L="__LANG__",S=' + json.dumps(strings) + ",s=S[L]||S.en;"
    'document.getElementById("t").textContent=s[0];document.getElementById("d").textContent=s[1];document.getElementById("b").textContent=s[2];'
    'function go(){location.replace(U)}document.getElementById("b").onclick=go;addEventListener("online",go);</script></body></html>'
)

write_java(found[0], fill(tpl("MainActivity.link.java"), **{"__OFFLINE_HTML__": json.dumps(page)}))
ads_tpl = "AdsHelper.real.java" if ads_on else "AdsHelper.stub.java"
write_java(os.path.join(java_dir, "AdsHelper.java"), fill(tpl(ads_tpl)))

# ---- gradle dependencies
gradle_path = "android/app/build.gradle"
gradle = open(gradle_path, encoding="utf-8").read()
deps = ['    implementation "androidx.swiperefreshlayout:swiperefreshlayout:1.1.0"']
if ads_on:
    deps.append('    implementation "com.google.android.gms:play-services-ads:23.3.0"')
new_gradle, n = re.subn(r"^dependencies \{\s*$", "dependencies {\n" + "\n".join(deps), gradle, count=1, flags=re.M)
if n != 1:
    fail("Could not find the dependencies block in android/app/build.gradle")
open(gradle_path, "w", encoding="utf-8").write(new_gradle)

# ---- AdMob application id (the SDK crashes without it, so only added when ads are on)
if ads_on:
    manifest_path = "android/app/src/main/AndroidManifest.xml"
    manifest = open(manifest_path, encoding="utf-8").read()
    meta = '    <meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" android:value="%s"/>\n' % ads_app
    if "com.google.android.gms.ads.APPLICATION_ID" not in manifest:
        if "</application>" not in manifest:
            fail("</application> not found in AndroidManifest.xml")
        manifest = manifest.replace("</application>", meta + "</application>", 1)
        open(manifest_path, "w", encoding="utf-8").write(manifest)

print(
    "Link mode: MainActivity written | menu items:", len(menu), "| ads:", ads_on,
    "| pull-to-refresh:", app_ui["pullToRefresh"], "| runtime permissions:", [r["p"] for r in runtime],
)
