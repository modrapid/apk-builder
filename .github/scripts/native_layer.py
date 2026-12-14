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
link = os.environ.get("SOURCE_TYPE") in ("url", "both")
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


# ------------------------------------------------------------------ link / link + code mode
ui = cfg.get("ui") or {}
both = os.environ.get("SOURCE_TYPE") == "both"

APP_ID_RE = re.compile(r"^ca-app-pub-\d{16}~\d{10}$")
UNIT_RE = re.compile(r"^ca-app-pub-\d{16}/\d{10}$")
URL_RE = re.compile(r"^https?://[A-Za-z0-9\-._~:/?#@!&*+,;=%()]+$")
COLOR_RE = re.compile(r"^#[0-9a-fA-F]{6}$")


def clamp(v, lo, hi, default):
    try:
        return max(lo, min(hi, int(v)))
    except (TypeError, ValueError):
        return default


ads = []
for r in (ui.get("ads") or [])[:50]:
    if not isinstance(r, dict) or r.get("enabled") is False:
        continue
    t = r.get("type")
    if t not in ("admob_banner", "admob_interstitial", "html", "image"):
        continue
    ad = {
        "id": re.sub(r"[^A-Za-z0-9_-]", "", str(r.get("id", "")))[:20] or "ad%d" % len(ads),
        "type": t,
        "enabled": True,
        "placement": r.get("placement") if r.get("placement") in ("top", "bottom", "popup", "inpage") else "bottom",
        "heightDp": clamp(r.get("heightDp"), 30, 500, 60),
        "closable": bool(r.get("closable")),
        "trigger": "open" if r.get("trigger") == "open" else "pages",
        "every": clamp(r.get("every"), 2, 50, 5),
        "delaySec": clamp(r.get("delaySec"), 0, 120, 3),
        "maxPerSession": clamp(r.get("maxPerSession"), 0, 50, 3),
        "closeDelaySec": clamp(r.get("closeDelaySec"), 0, 15, 3),
        "selector": str(r.get("selector") or "body")[:200],
        "position": r.get("position") if r.get("position") in ("before", "after", "start", "end") else "end",
        "urlContains": str(r.get("urlContains") or "")[:200],
    }
    if t.startswith("admob"):
        unit = str(r.get("unitId", ""))
        if not UNIT_RE.match(unit):
            fail("Invalid AdMob ad unit ID in config.json")
        ad["unitId"] = unit
        ad["placement"] = "popup" if t == "admob_interstitial" else ("top" if ad["placement"] == "top" else "bottom")
    elif t == "html":
        ad["html"] = str(r.get("html", ""))[:10000]
        if not ad["html"].strip():
            continue
    else:
        img, click = str(r.get("imageUrl", "")), str(r.get("clickUrl", ""))
        if not (URL_RE.match(img) and URL_RE.match(click)):
            fail("Invalid image-ad link in config.json")
        ad["imageUrl"], ad["clickUrl"] = img, click
    ads.append(ad)

uses_admob = any(a["type"].startswith("admob") for a in ads)
ads_app = str(ui.get("adsAppId", ""))
if uses_admob and not APP_ID_RE.match(ads_app):
    fail("Invalid AdMob App ID in config.json")

app_ui = {
    "pullToRefresh": bool(ui.get("pullToRefresh")),
    "loadingBar": ui.get("loadingBar") is not False,
    "ads": ads,
    "bridge": True,
    "link": bool(link),
    "updateUrl": str(ui.get("updateUrl") or ""),
    "appHost": str(ui.get("appHost") or "localhost")[:253],
    "protectText": ui.get("protectText") is not False,
    "offlinePage": "android" if ui.get("offlinePage") == "android" else "app",
    "uiAccent": ui.get("uiAccent") if COLOR_RE.match(str(ui.get("uiAccent", ""))) else "#10b981",
}

assets = "android/app/src/main/assets"
os.makedirs(assets, exist_ok=True)
with open(os.path.join(assets, "app_ui.json"), "w", encoding="utf-8") as f:
    json.dump(app_ui, f, ensure_ascii=False)

# link + code: every .css / .js file of the project is injected into the website (in file-name order)
css_parts, js_parts = [], []
if both:
    for path in sorted(glob.glob("../workspace/www/**/*", recursive=True)):
        if not os.path.isfile(path):
            continue
        low = path.lower()
        if low.endswith(".css"):
            css_parts.append(open(path, encoding="utf-8", errors="replace").read())
        elif low.endswith(".js"):
            js_parts.append(open(path, encoding="utf-8", errors="replace").read())
offline_src = "../workspace/www/offline.html"
if both and os.path.isfile(offline_src):
    with open(offline_src, encoding="utf-8", errors="replace") as f_in, open(os.path.join(assets, "offline.html"), "w", encoding="utf-8") as f_out:
        f_out.write(f_in.read()[:200000])
with open(os.path.join(assets, "app_custom.css"), "w", encoding="utf-8") as f:
    f.write("\n".join(css_parts)[:400000])
with open(os.path.join(assets, "app_custom.js"), "w", encoding="utf-8") as f:
    f.write("\n;\n".join(js_parts)[:400000])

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

write_java(found[0], fill(tpl("MainActivity.java"), **{"__OFFLINE_HTML__": json.dumps(page)}))
write_java(os.path.join(java_dir, "AdManager.java"), fill(tpl("AdManager.java")))
write_java(os.path.join(java_dir, "AdsHelper.java"), fill(tpl("AdsHelper.real.java" if uses_admob else "AdsHelper.stub.java")))

# ---- self update (only when an update link is set)
for name in ("Updater.java", "UpdateReceiver.java"):
    write_java(os.path.join(java_dir, name), fill(tpl(name)))
if app_ui["updateUrl"]:
    mp = "android/app/src/main/AndroidManifest.xml"
    m = open(mp, encoding="utf-8").read()
    perms = "".join('    <uses-permission android:name="android.permission.%s" />\n' % p
                    for p in ("REQUEST_INSTALL_PACKAGES", "UPDATE_PACKAGES_WITHOUT_USER_ACTION"))
    m = m.replace("</application>", '    <receiver android:name=".UpdateReceiver" android:exported="false" />\n    </application>', 1)
    m = m.replace("</manifest>", perms + "</manifest>", 1)
    open(mp, "w", encoding="utf-8").write(m)

# ---- gradle dependency (AdMob only when an AdMob ad is configured)
if uses_admob:
    gradle_path = "android/app/build.gradle"
    gradle = open(gradle_path, encoding="utf-8").read()
    new_gradle, n = re.subn(
        r"^dependencies \{\s*$",
        'dependencies {\n    implementation "com.google.android.gms:play-services-ads:23.3.0"',
        gradle, count=1, flags=re.M,
    )
    if n != 1:
        fail("Could not find the dependencies block in android/app/build.gradle")
    open(gradle_path, "w", encoding="utf-8").write(new_gradle)

    # AdMob application id (the SDK crashes without it)
    manifest_path = "android/app/src/main/AndroidManifest.xml"
    manifest = open(manifest_path, encoding="utf-8").read()
    meta = '    <meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" android:value="%s"/>\n' % ads_app
    if "com.google.android.gms.ads.APPLICATION_ID" not in manifest:
        if "</application>" not in manifest:
            fail("</application> not found in AndroidManifest.xml")
        manifest = manifest.replace("</application>", meta + "</application>", 1)
        open(manifest_path, "w", encoding="utf-8").write(manifest)

print(
    "Native layer:", {"url": "link only", "both": "link + code"}.get(os.environ.get("SOURCE_TYPE"), "code"), "| ads:", len(ads), "(admob: %s)" % uses_admob,
    "| css/js files:", len(css_parts), "/", len(js_parts), "| pull-to-refresh:", app_ui["pullToRefresh"],
    "| runtime permissions:", [r["p"] for r in runtime],
)
