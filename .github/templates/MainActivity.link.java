package __PKG__;

import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.res.ColorStateList;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Build;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;
import androidx.activity.OnBackPressedCallback;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    // {permission, ask from SDK, ask up to SDK}
    private static final String[][] RUNTIME_PERMISSIONS = new String[][] { __ROWS__ };
    private static final String OFFLINE_HTML = __OFFLINE_HTML__;
    private static final String PROBE_JS = "(function(){return document.documentElement.hasAttribute('data-offline')?'__offline__':(document.documentElement.lang||'');})()";

    private JSONObject ui = new JSONObject();
    private String customCss = "";
    private String customJs = "";
    private long lastBackPress = 0;
    private int accent = Color.parseColor("#2563eb");
    private boolean dark = false;
    private ProgressBar loadingBar;
    private SwipeRefreshLayout swipe;
    private final List<String> menuUrls = new ArrayList<>();
    private final List<TextView> menuLabels = new ArrayList<>();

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
            accent = Color.parseColor(ui.optString("uiAccent", "#2563eb"));
        } catch (Throwable ignored) {
        }
        buildLayout();
        installWebViewClient();
        installBackHandler();
    }

    // ---------------------------------------------------------------- layout (loading bar, pull-to-refresh, ads, menu)

    private void buildLayout() {
        if (getBridge() == null) return;
        final WebView webView = getBridge().getWebView();
        final ViewGroup content = findViewById(android.R.id.content);
        if (webView == null || content == null || content.getChildCount() == 0) return;
        final View root = content.getChildAt(0);
        content.removeView(root);
        try {
            swipe = new SwipeRefreshLayout(this);
            swipe.setEnabled(ui.optBoolean("pullToRefresh", false));
            swipe.setColorSchemeColors(accent);
            swipe.setOnRefreshListener(() -> webView.reload());
            swipe.setOnChildScrollUpCallback((parent, child) -> webView.getScrollY() > 0);
            swipe.addView(root, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

            FrameLayout webFrame = new FrameLayout(this);
            webFrame.addView(swipe, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            if (ui.optBoolean("loadingBar", true)) {
                loadingBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
                loadingBar.setIndeterminate(true);
                loadingBar.setIndeterminateTintList(ColorStateList.valueOf(accent));
                loadingBar.setVisibility(View.GONE);
                webFrame.addView(loadingBar, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(3), Gravity.TOP));
            }

            LinearLayout column = new LinearLayout(this);
            column.setOrientation(LinearLayout.VERTICAL);
            column.addView(webFrame, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

            FrameLayout adBox = new FrameLayout(this);
            column.addView(adBox, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

            JSONArray items = ui.optJSONArray("menuItems");
            if (ui.optBoolean("menuEnabled", false) && items != null && items.length() >= 2) {
                column.addView(buildMenu(items, webView), new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
            }

            content.addView(column, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            AdsHelper.setup(this, adBox, ui);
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
            swipe = null;
        }
    }

    private View buildMenu(JSONArray items, final WebView webView) {
        LinearLayout wrapper = new LinearLayout(this);
        wrapper.setOrientation(LinearLayout.VERTICAL);
        View divider = new View(this);
        divider.setBackgroundColor(dark ? Color.parseColor("#26262b") : Color.parseColor("#e5e5ea"));
        wrapper.addView(divider, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(1)));

        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setBackgroundColor(dark ? Color.parseColor("#111114") : Color.WHITE);
        for (int i = 0; i < items.length(); i++) {
            JSONObject it = items.optJSONObject(i);
            if (it == null) continue;
            final String url = it.optString("url", "");
            LinearLayout cell = new LinearLayout(this);
            cell.setOrientation(LinearLayout.VERTICAL);
            cell.setGravity(Gravity.CENTER);
            cell.setPadding(dp(4), dp(8), dp(4), dp(8));
            TypedValue tv = new TypedValue();
            if (getTheme().resolveAttribute(android.R.attr.selectableItemBackground, tv, true)) {
                cell.setBackgroundResource(tv.resourceId);
            }

            TextView icon = new TextView(this);
            icon.setText(it.optString("icon", ""));
            icon.setTextSize(TypedValue.COMPLEX_UNIT_SP, 20);
            icon.setGravity(Gravity.CENTER);
            cell.addView(icon, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));

            TextView label = new TextView(this);
            label.setText(it.optString("label", ""));
            label.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
            label.setSingleLine(true);
            label.setEllipsize(android.text.TextUtils.TruncateAt.END);
            label.setGravity(Gravity.CENTER);
            label.setTextColor(mutedColor());
            cell.addView(label, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));

            cell.setOnClickListener(v -> webView.loadUrl(url));
            bar.addView(cell, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            menuUrls.add(url);
            menuLabels.add(label);
        }
        wrapper.addView(bar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        return wrapper;
    }

    private int mutedColor() {
        return dark ? Color.parseColor("#a1a1aa") : Color.parseColor("#6b7280");
    }

    private static String norm(String u) {
        if (u == null) return "";
        int h = u.indexOf('#');
        if (h >= 0) u = u.substring(0, h);
        while (u.endsWith("/")) u = u.substring(0, u.length() - 1);
        return u.toLowerCase(Locale.ROOT);
    }

    private void highlightMenu(String url) {
        String cur = norm(url);
        for (int i = 0; i < menuLabels.size(); i++) {
            boolean on = norm(menuUrls.get(i)).equals(cur);
            menuLabels.get(i).setTextColor(on ? accent : mutedColor());
            menuLabels.get(i).setTypeface(null, on ? Typeface.BOLD : Typeface.NORMAL);
        }
    }

    // ---------------------------------------------------------------- web view client (loading bar, offline page, custom code, ads)

    private void installWebViewClient() {
        if (getBridge() == null) return;
        getBridge().setWebViewClient(new BridgeWebViewClient(getBridge()) {
            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                super.onPageStarted(view, url, favicon);
                if (loadingBar != null) loadingBar.setVisibility(View.VISIBLE);
            }

            @Override
            public void onPageFinished(final WebView view, final String url) {
                super.onPageFinished(view, url);
                if (loadingBar != null) loadingBar.setVisibility(View.GONE);
                if (swipe != null) swipe.setRefreshing(false);
                if (url == null || !url.startsWith("http")) return;
                view.evaluateJavascript(PROBE_JS, value -> afterPageLoad(view, url, value));
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                super.onReceivedError(view, request, error);
                if (request != null && request.isForMainFrame()) {
                    if (loadingBar != null) loadingBar.setVisibility(View.GONE);
                    if (swipe != null) swipe.setRefreshing(false);
                    showOfflinePage(view, request.getUrl().toString());
                }
            }
        });
    }

    private void afterPageLoad(WebView view, String url, String value) {
        try {
            String v = value == null ? "" : value.replace("\"", "");
            if ("__offline__".equals(v)) return; // our own offline screen: nothing to inject, not a real page view
            getSharedPreferences("app_prefs", MODE_PRIVATE).edit().putString("page_lang", v).apply();
            highlightMenu(url);
            if (!customCss.isEmpty()) {
                view.evaluateJavascript("(function(){try{var s=document.createElement('style');s.setAttribute('data-app-custom','1');s.textContent=" + JSONObject.quote(customCss) + ";(document.head||document.documentElement).appendChild(s);}catch(e){}})();", null);
            }
            if (!customJs.isEmpty()) {
                view.evaluateJavascript("(function(){try{\n" + customJs + "\n}catch(e){console.error(e);}})();", null);
            }
            AdsHelper.onPageLoaded(this, ui);
        } catch (Throwable ignored) {
        }
    }

    private void showOfflinePage(WebView view, String failedUrl) {
        String saved = getSharedPreferences("app_prefs", MODE_PRIVATE).getString("page_lang", "");
        boolean bn = (saved != null && !saved.isEmpty())
                ? saved.toLowerCase().startsWith("bn")
                : "bn".equals(Locale.getDefault().getLanguage());
        String html = OFFLINE_HTML.replace("__LANG__", bn ? "bn" : "en").replace("__URL__", JSONObject.quote(failedUrl));
        view.loadDataWithBaseURL(failedUrl, html, "text/html", "UTF-8", failedUrl);
    }

    // ---------------------------------------------------------------- back button

    private void installBackHandler() {
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                if (webView == null) {
                    finish();
                    return;
                }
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
        });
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
