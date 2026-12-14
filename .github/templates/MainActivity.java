package __PKG__;

import android.app.DownloadManager;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.content.res.ColorStateList;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.Vibrator;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.URLUtil;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.Toast;
import androidx.activity.OnBackPressedCallback;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;
import com.getcapacitor.BridgeWebViewClient;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    // {permission, ask from SDK, ask up to SDK}
    private static final String[][] RUNTIME_PERMISSIONS = new String[][] { __ROWS__ };
    private static final String OFFLINE_HTML = __OFFLINE_HTML__;
    private static final String PROBE_JS = "(function(){return document.documentElement.hasAttribute('data-offline')?'__offline__':(document.documentElement.lang||'');})()";

    // Default text protection (inside a CSS layer, so ANY css you write wins): UI text cannot be selected, content text / inputs / code can.
    private static final String PROTECT_CSS = "@layer zappeg{:where(html){-webkit-tap-highlight-color:transparent}"
            + ":where(body,body *){-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}"
            + ":where(input,textarea,[contenteditable],[contenteditable] *,pre,pre *,code,kbd,samp,blockquote,blockquote *,article,article *,p,p *,td,th,"
            + ".selectable,.selectable *,[data-selectable],[data-selectable] *,.copyable,.copyable *,[data-copy],[data-copy] *)"
            + "{-webkit-user-select:text;user-select:text}}";

    private JSONObject ui = new JSONObject();
    private boolean linkApp = false;
    private boolean protectText = true;
    private boolean offlineAndroid = false;
    private String appHost = "localhost";
    private String offlineUserHtml = "";
    private volatile String currentUrl = "";
    private View customView;
    private WebChromeClient.CustomViewCallback customCallback;
    private String customCss = "";
    private String customJs = "";
    private long lastBackPress = 0;
    private int accent = Color.parseColor("#10b981");
    private boolean dark = false;
    private ProgressBar loadingBar;
    private FrameLayout refreshView;
    private AdManager adManager;
    private Updater updater;
    private boolean onOfflinePage = false;
    private String offlineUrl = null;
    private final Handler handler = new Handler(Looper.getMainLooper());

    // pull-to-refresh (top-right corner only)
    private boolean pullEnabled = false;
    private boolean zoneActive = false;
    private boolean pullTriggered = false;
    private float downY = 0f;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        askPermissionsOnFirstLaunch();
        try {
            ui = new JSONObject(readAsset("app_ui.json"));
        } catch (Throwable t) {
            ui = new JSONObject();
        }
        customCss = readAsset("app_custom.css");
        customJs = readAsset("app_custom.js");
        dark = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        try {
            accent = Color.parseColor(ui.optString("uiAccent", "#10b981"));
        } catch (Throwable ignored) {
        }
        pullEnabled = ui.optBoolean("pullToRefresh", false);
        linkApp = ui.optBoolean("link", false);
        protectText = ui.optBoolean("protectText", true);
        offlineAndroid = "android".equals(ui.optString("offlinePage", "app"));
        appHost = ui.optString("appHost", "localhost");
        offlineUserHtml = readAsset("offline.html");
        updater = new Updater(this, ui.optString("updateUrl", ""));
        buildLayout();
        installWebViewClient();
        installChromeClient();
        installDownloads();
        installBackHandler();
        try {
            if (getBridge() != null && getBridge().getWebView() != null) {
                getBridge().getWebView().addJavascriptInterface(new ZappegBridge(), "ZappegApp");
            }
        } catch (Throwable ignored) {
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        if (updater != null) updater.onResume();
    }

    @Override
    public void onStop() {
        super.onStop();
        if (updater != null) updater.onStop();
    }

    // ---------------------------------------------------------------- layout (ads, loading bar, refresh indicator)

    private void buildLayout() {
        if (getBridge() == null) return;
        final WebView webView = getBridge().getWebView();
        final ViewGroup content = findViewById(android.R.id.content);
        if (webView == null || content == null || content.getChildCount() == 0) return;
        final View root = content.getChildAt(0);
        content.removeView(root);
        try {
            FrameLayout webFrame = new FrameLayout(this);
            webFrame.addView(root, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

            if (ui.optBoolean("loadingBar", true)) {
                loadingBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
                loadingBar.setIndeterminate(true);
                loadingBar.setIndeterminateTintList(ColorStateList.valueOf(accent));
                loadingBar.setVisibility(View.GONE);
                webFrame.addView(loadingBar, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(3), Gravity.TOP));
            }

            if (pullEnabled) {
                refreshView = buildRefreshIndicator();
                refreshView.setVisibility(View.GONE);
                FrameLayout.LayoutParams rlp = new FrameLayout.LayoutParams(dp(44), dp(44), Gravity.TOP | Gravity.END);
                rlp.setMargins(0, dp(14), dp(16), 0);
                webFrame.addView(refreshView, rlp);
                installPullListener(webView);
            }

            LinearLayout topBox = new LinearLayout(this);
            topBox.setOrientation(LinearLayout.VERTICAL);
            LinearLayout bottomBox = new LinearLayout(this);
            bottomBox.setOrientation(LinearLayout.VERTICAL);

            LinearLayout column = new LinearLayout(this);
            column.setOrientation(LinearLayout.VERTICAL);
            column.addView(topBox, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
            column.addView(webFrame, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
            column.addView(bottomBox, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
            content.addView(column, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

            adManager = new AdManager(this, topBox, bottomBox, webView, ui.optJSONArray("ads"));
            adManager.start();
        } catch (Throwable t) {
            // Anything went wrong: fall back to the plain full-screen web view so the app still opens
            try {
                ViewGroup p = (ViewGroup) root.getParent();
                if (p != null) p.removeView(root);
                content.removeAllViews();
                content.addView(root);
            } catch (Throwable ignored) {
            }
            loadingBar = null;
            refreshView = null;
            adManager = null;
        }
    }

    /** Round badge with a clearly visible spinner (dark badge in dark mode, white in light mode). */
    private FrameLayout buildRefreshIndicator() {
        FrameLayout badge = new FrameLayout(this);
        GradientDrawable bg = new GradientDrawable();
        bg.setShape(GradientDrawable.OVAL);
        bg.setColor(dark ? Color.parseColor("#27272a") : Color.WHITE);
        bg.setStroke(dp(1), dark ? Color.parseColor("#3f3f46") : Color.parseColor("#d4d4d8"));
        badge.setBackground(bg);
        badge.setElevation(dp(6));
        ProgressBar spinner = new ProgressBar(this);
        spinner.setIndeterminate(true);
        spinner.setIndeterminateTintList(ColorStateList.valueOf(accent));
        badge.addView(spinner, new FrameLayout.LayoutParams(dp(26), dp(26), Gravity.CENTER));
        return badge;
    }

    /** Refresh only when the drag starts in the top-right corner of the page and the page is scrolled to the top. */
    private void installPullListener(final WebView webView) {
        webView.setOnTouchListener((v, ev) -> {
            if (!pullEnabled) return false;
            switch (ev.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    zoneActive = ev.getX() >= v.getWidth() * 0.62f && ev.getY() <= dp(110) && v.getScrollY() == 0;
                    pullTriggered = false;
                    downY = ev.getY();
                    break;
                case MotionEvent.ACTION_MOVE:
                    if (zoneActive && !pullTriggered && refreshView != null) {
                        float p = (ev.getY() - downY) / dp(100);
                        if (p > 0.15f) {
                            refreshView.setVisibility(View.VISIBLE);
                            refreshView.setAlpha(Math.min(1f, p));
                            refreshView.setScaleX(0.6f + 0.4f * Math.min(1f, p));
                            refreshView.setScaleY(0.6f + 0.4f * Math.min(1f, p));
                        }
                        if (p >= 1f) {
                            pullTriggered = true;
                            startRefresh(webView);
                        }
                    }
                    break;
                case MotionEvent.ACTION_UP:
                case MotionEvent.ACTION_CANCEL:
                    if (zoneActive && !pullTriggered && refreshView != null) refreshView.setVisibility(View.GONE);
                    zoneActive = false;
                    break;
                default:
                    break;
            }
            return false; // the website still receives every touch
        });
    }

    private void startRefresh(WebView webView) {
        if (refreshView != null) {
            refreshView.setAlpha(1f);
            refreshView.setScaleX(1f);
            refreshView.setScaleY(1f);
            refreshView.setVisibility(View.VISIBLE);
            handler.postDelayed(this::hideRefresh, 15000); // safety net
        }
        if (onOfflinePage && offlineUrl != null) {
            webView.loadUrl(offlineUrl);
        } else {
            webView.reload();
        }
    }

    private void hideRefresh() {
        if (refreshView != null) refreshView.setVisibility(View.GONE);
    }

    // ---------------------------------------------------------------- web view client (loading bar, offline page, custom code, ads)

    private void installWebViewClient() {
        if (getBridge() == null) return;
        getBridge().setWebViewClient(new BridgeWebViewClient(getBridge()) {
            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                super.onPageStarted(view, url, favicon);
                currentUrl = url == null ? "" : url;
                if (loadingBar != null) loadingBar.setVisibility(View.VISIBLE);
            }

            @Override
            public void onPageCommitVisible(WebView view, String url) {
                super.onPageCommitVisible(view, url);
                injectProtection(view);
            }

            @Override
            public void onPageFinished(final WebView view, final String url) {
                super.onPageFinished(view, url);
                currentUrl = url == null ? "" : url;
                if (loadingBar != null) loadingBar.setVisibility(View.GONE);
                hideRefresh();
                if (url == null || !url.startsWith("http")) return;
                view.evaluateJavascript(PROBE_JS, value -> afterPageLoad(view, url, value));
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                super.onReceivedError(view, request, error);
                if (linkApp && !offlineAndroid && request != null && request.isForMainFrame()) {
                    if (loadingBar != null) loadingBar.setVisibility(View.GONE);
                    hideRefresh();
                    showOfflinePage(view, request.getUrl().toString());
                }
            }
        });
    }

    private void afterPageLoad(WebView view, String url, String value) {
        try {
            String v = value == null ? "" : value.replace("\"", "");
            if ("__offline__".equals(v)) return; // our own offline screen: nothing to inject, not a real page view
            onOfflinePage = false;
            injectProtection(view);
            getSharedPreferences("app_prefs", MODE_PRIVATE).edit().putString("page_lang", v).apply();
            if (!customCss.isEmpty()) {
                view.evaluateJavascript("(function(){try{var s=document.createElement('style');s.setAttribute('data-app-custom','1');s.textContent=" + JSONObject.quote(customCss) + ";(document.head||document.documentElement).appendChild(s);}catch(e){}})();", null);
            }
            if (!customJs.isEmpty()) {
                view.evaluateJavascript("(function(){try{\n" + customJs + "\n}catch(e){console.error(e);}})();", null);
            }
            if (adManager != null) adManager.onPageLoaded(url);
        } catch (Throwable ignored) {
        }
    }

    private void showOfflinePage(WebView view, String failedUrl) {
        onOfflinePage = true;
        offlineUrl = failedUrl;
        String saved = getSharedPreferences("app_prefs", MODE_PRIVATE).getString("page_lang", "");
        boolean bn = (saved != null && !saved.isEmpty())
                ? saved.toLowerCase().startsWith("bn")
                : "bn".equals(Locale.getDefault().getLanguage());
        String html;
        if (!offlineUserHtml.isEmpty()) {
            // your own offline.html: window.ZAPPEG_URL = the address that failed, window.ZAPPEG_LANG = "bn" | "en"
            html = "<script>document.documentElement.setAttribute('data-offline','1');window.ZAPPEG_URL=" + JSONObject.quote(failedUrl)
                    + ";window.ZAPPEG_LANG='" + (bn ? "bn" : "en") + "';</script>" + offlineUserHtml;
        } else {
            html = OFFLINE_HTML.replace("__LANG__", bn ? "bn" : "en").replace("__URL__", JSONObject.quote(failedUrl));
        }
        view.loadDataWithBaseURL(failedUrl, html, "text/html", "UTF-8", failedUrl);
    }

    // ---------------------------------------------------------------- back button

    private void installBackHandler() {
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (customView != null) { // page is in fullscreen (Fullscreen API): back leaves fullscreen
                    hideCustomView();
                    return;
                }
                final WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                if (webView == null) {
                    finish();
                    return;
                }
                // Your code can take over the back button:
                //   document.addEventListener('zappegback', e => { if (menuIsOpen) { closeMenu(); e.preventDefault(); } });
                // (or define window.onZappegBack = () => true when you handled it)
                String hook = "(function(){try{var e=new CustomEvent('zappegback',{cancelable:true});document.dispatchEvent(e);if(e.defaultPrevented)return true;if(typeof window.onZappegBack==='function'&&window.onZappegBack()===true)return true;}catch(x){}return false;})()";
                webView.evaluateJavascript(hook, handled -> {
                    if ("true".equals(handled)) return;
                    defaultBack(webView);
                });
            }
        });
    }

    private void defaultBack(WebView webView) {
        if (webView.canGoBack()) {
            webView.goBack();
            return;
        }
        // Single-page apps: let the page close its open panel/modal (Escape); exit only on a second quick back press
        String js = "(function(){try{var o={key:'Escape',code:'Escape',keyCode:27,which:27,bubbles:true,cancelable:true};document.dispatchEvent(new KeyboardEvent('keydown',o));document.dispatchEvent(new KeyboardEvent('keyup',o));}catch(e){}return document.documentElement.lang||'';})()";
        webView.evaluateJavascript(js, value -> {
            long now = System.currentTimeMillis();
            if (now - lastBackPress < 2000) {
                finish();
                return;
            }
            lastBackPress = now;
            boolean bn = value != null && value.toLowerCase().startsWith("\"bn");
            Toast.makeText(MainActivity.this, bn ? "__TOAST_BN__" : "Press back again to exit", Toast.LENGTH_SHORT).show();
        });
    }

    // ---------------------------------------------------------------- fullscreen (Fullscreen API), downloads, text protection

    private void installChromeClient() {
        try {
            if (getBridge() == null || getBridge().getWebView() == null) return;
            getBridge().getWebView().setWebChromeClient(new BridgeWebChromeClient(getBridge()) {
                @Override
                public void onShowCustomView(View view, WebChromeClient.CustomViewCallback callback) {
                    if (customView != null) {
                        callback.onCustomViewHidden();
                        return;
                    }
                    customView = view;
                    customCallback = callback;
                    ((FrameLayout) getWindow().getDecorView()).addView(view, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
                    applyImmersive(true);
                }

                @Override
                public boolean onShowFileChooser(WebView view, android.webkit.ValueCallback<Uri[]> cb, FileChooserParams params) {
                    if (updater != null) updater.busy = true;
                    return super.onShowFileChooser(view, cb, params);
                }

                @Override
                public void onHideCustomView() {
                    hideCustomView();
                }
            });
        } catch (Throwable ignored) {
        }
    }

    private void hideCustomView() {
        if (customView == null) return;
        try {
            ViewGroup parent = (ViewGroup) customView.getParent();
            if (parent != null) parent.removeView(customView);
        } catch (Throwable ignored) {
        }
        customView = null;
        try {
            if (customCallback != null) customCallback.onCustomViewHidden();
        } catch (Throwable ignored) {
        }
        customCallback = null;
        applyImmersive(false);
    }

    private void applyImmersive(boolean on) {
        View decor = getWindow().getDecorView();
        if (on) {
            decor.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        } else {
            decor.setSystemUiVisibility(View.SYSTEM_UI_FLAG_VISIBLE);
        }
    }

    private void installDownloads() {
        try {
            if (getBridge() == null || getBridge().getWebView() == null) return;
            getBridge().getWebView().setDownloadListener((url, userAgent, contentDisposition, mimeType, contentLength) -> {
                try {
                    if (url == null || !(url.startsWith("http://") || url.startsWith("https://"))) return;
                    DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url));
                    if (mimeType != null) req.setMimeType(mimeType);
                    String cookies = android.webkit.CookieManager.getInstance().getCookie(url);
                    if (cookies != null) req.addRequestHeader("Cookie", cookies);
                    if (userAgent != null) req.addRequestHeader("User-Agent", userAgent);
                    req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                    req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, URLUtil.guessFileName(url, contentDisposition, mimeType));
                    DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                    if (dm != null) dm.enqueue(req);
                } catch (Throwable ignored) {
                }
            });
        } catch (Throwable ignored) {
        }
    }

    private void injectProtection(WebView view) {
        if (!protectText) return;
        view.evaluateJavascript("(function(){try{if(document.getElementById('zp-defaults'))return;var s=document.createElement('style');s.id='zp-defaults';s.textContent="
                + JSONObject.quote(PROTECT_CSS) + ";(document.head||document.documentElement).appendChild(s);}catch(e){}})();", null);
    }

    // ---------------------------------------------------------------- JavaScript helpers for link + code apps (window.ZappegApp)

    /**
     * window.ZappegApp - native helpers for YOUR code (only available to pages of your own website / app):
     * toast, share, openExternal, copy, vibrate, reload, exit, version, setFullscreen, setOrientation,
     * keepScreenOn, setStatusBarColor, hasPermission, requestPermission, platform
     */
    private class ZappegBridge {
        private boolean trusted() {
            try {
                String host = Uri.parse(currentUrl).getHost();
                if (host == null) return false;
                host = host.toLowerCase(Locale.ROOT);
                String ah = appHost.toLowerCase(Locale.ROOT);
                return host.equals(ah) || host.endsWith("." + ah) || host.equals("localhost");
            } catch (Throwable t) {
                return false;
            }
        }

        @JavascriptInterface
        public void toast(final String msg) {
            if (msg == null || !trusted()) return;
            runOnUiThread(() -> Toast.makeText(MainActivity.this, msg.length() > 200 ? msg.substring(0, 200) : msg, Toast.LENGTH_SHORT).show());
        }

        @JavascriptInterface
        public void share(String text) {
            if (!trusted()) return;
            try {
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType("text/plain");
                i.putExtra(Intent.EXTRA_TEXT, text == null ? "" : text);
                Intent chooser = Intent.createChooser(i, null);
                chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(chooser);
            } catch (Throwable ignored) {
            }
        }

        @JavascriptInterface
        public void openExternal(String url) {
            if (!trusted()) return;
            try {
                if (url == null || !(url.startsWith("http://") || url.startsWith("https://"))) return;
                Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i);
            } catch (Throwable ignored) {
            }
        }

        @JavascriptInterface
        public void copy(final String text) {
            if (!trusted()) return;
            runOnUiThread(() -> {
                try {
                    ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                    if (cm != null) cm.setPrimaryClip(ClipData.newPlainText("text", text == null ? "" : text));
                } catch (Throwable ignored) {
                }
            });
        }

        @JavascriptInterface
        public void vibrate(int ms) {
            if (!trusted()) return;
            try {
                Vibrator vb = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
                if (vb != null) vb.vibrate(Math.max(1, Math.min(ms, 2000)));
            } catch (Throwable ignored) {
            }
        }

        @JavascriptInterface
        public void reload() {
            if (!trusted()) return;
            runOnUiThread(() -> {
                if (getBridge() == null || getBridge().getWebView() == null) return;
                if (onOfflinePage && offlineUrl != null) getBridge().getWebView().loadUrl(offlineUrl);
                else getBridge().getWebView().reload();
            });
        }

        @JavascriptInterface
        public void exit() {
            if (!trusted()) return;
            runOnUiThread(() -> finish());
        }

        @JavascriptInterface
        public String version() {
            try {
                return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            } catch (Throwable t) {
                return "";
            }
        }

        @JavascriptInterface
        public String platform() {
            return "android";
        }

        @JavascriptInterface
        public void setFullscreen(final boolean on) {
            if (!trusted()) return;
            runOnUiThread(() -> applyImmersive(on));
        }

        @JavascriptInterface
        public void setOrientation(final String mode) {
            if (!trusted()) return;
            runOnUiThread(() -> setRequestedOrientation("portrait".equals(mode) ? ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
                    : "landscape".equals(mode) ? ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE : ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED));
        }

        @JavascriptInterface
        public void keepScreenOn(final boolean on) {
            if (!trusted()) return;
            runOnUiThread(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }

        @JavascriptInterface
        public void setStatusBarColor(final String hex) {
            if (!trusted()) return;
            runOnUiThread(() -> {
                try {
                    getWindow().setStatusBarColor(Color.parseColor(hex));
                } catch (Throwable ignored) {
                }
            });
        }

        @JavascriptInterface
        public boolean hasPermission(String name) {
            try {
                return name != null && name.startsWith("android.permission.")
                        && ContextCompat.checkSelfPermission(MainActivity.this, name) == PackageManager.PERMISSION_GRANTED;
            } catch (Throwable t) {
                return false;
            }
        }

        @JavascriptInterface
        public void requestPermission(final String name) {
            if (!trusted() || name == null || !name.startsWith("android.permission.")) return;
            runOnUiThread(() -> ActivityCompat.requestPermissions(MainActivity.this, new String[] { name }, 7002));
        }
    }

    // ---------------------------------------------------------------- helpers

    private void askPermissionsOnFirstLaunch() {
        if (RUNTIME_PERMISSIONS.length == 0) return;
        SharedPreferences prefs = getSharedPreferences("app_runtime_perms", MODE_PRIVATE);
        if (prefs.getBoolean("asked", false)) return;
        prefs.edit().putBoolean("asked", true).apply();
        List<String> missing = new ArrayList<>();
        int sdk = Build.VERSION.SDK_INT;
        for (String[] row : RUNTIME_PERMISSIONS) {
            if (sdk < Integer.parseInt(row[1]) || sdk > Integer.parseInt(row[2])) continue;
            if (ContextCompat.checkSelfPermission(this, row[0]) != PackageManager.PERMISSION_GRANTED) missing.add(row[0]);
        }
        if (!missing.isEmpty()) {
            ActivityCompat.requestPermissions(this, missing.toArray(new String[0]), 7001);
        }
    }

    private String readAsset(String name) {
        try (InputStream in = getAssets().open(name)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return out.toString("UTF-8");
        } catch (Throwable t) {
            return "";
        }
    }

    private int dp(int v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics());
    }
}
