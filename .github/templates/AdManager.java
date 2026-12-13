package __PKG__;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.Dialog;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** Shows the ads configured in the builder: banners (top / bottom), pop-ups, full-screen ads and in-page ads. */
public class AdManager {
    private static final long MIN_FULLSCREEN_GAP_MS = 45_000L; // never two full-screen ads closer than this

    private final Activity act;
    private final LinearLayout topBox;
    private final LinearLayout bottomBox;
    private final WebView mainWeb;
    private final List<JSONObject> ads = new ArrayList<>();
    private final Map<String, Integer> shown = new HashMap<>();
    private final Handler handler = new Handler(Looper.getMainLooper());
    private int pageCount = 0;
    private long lastFullscreen = 0;
    private boolean popupOpen = false;

    public AdManager(Activity act, LinearLayout topBox, LinearLayout bottomBox, WebView mainWeb, JSONArray arr) {
        this.act = act;
        this.topBox = topBox;
        this.bottomBox = bottomBox;
        this.mainWeb = mainWeb;
        if (arr != null) {
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.optJSONObject(i);
                if (o != null && o.optBoolean("enabled", true)) ads.add(o);
            }
        }
    }

    public void start() {
        if (ads.isEmpty()) return;
        boolean admob = false;
        for (JSONObject ad : ads) {
            if (ad.optString("type").startsWith("admob")) admob = true;
        }
        if (admob) AdsHelper.init(act);
        for (final JSONObject ad : ads) {
            try {
                String type = ad.optString("type");
                String placement = ad.optString("placement");
                if ("admob_interstitial".equals(type)) {
                    AdsHelper.prepareInterstitial(act, ad.optString("unitId"));
                } else if ("top".equals(placement) || "bottom".equals(placement)) {
                    addBanner(ad);
                }
                if (isFullscreen(ad) && "open".equals(ad.optString("trigger"))) {
                    handler.postDelayed(() -> tryShowFullscreen(ad), Math.max(1, ad.optInt("delaySec", 3)) * 1000L);
                }
            } catch (Throwable ignored) {
            }
        }
    }

    /** Called after every successfully loaded page of the website. */
    public void onPageLoaded(String url) {
        pageCount++;
        for (JSONObject ad : ads) {
            try {
                if (!matchesUrl(ad, url)) continue;
                String type = ad.optString("type");
                if ("inpage".equals(ad.optString("placement")) && !type.startsWith("admob")) {
                    injectInPage(ad);
                } else if (isFullscreen(ad) && "pages".equals(ad.optString("trigger"))) {
                    int every = Math.max(2, ad.optInt("every", 5));
                    if (pageCount % every == 0) tryShowFullscreen(ad);
                }
            } catch (Throwable ignored) {
            }
        }
    }

    // ------------------------------------------------------------------ helpers

    private static boolean isFullscreen(JSONObject ad) {
        return "admob_interstitial".equals(ad.optString("type")) || "popup".equals(ad.optString("placement"));
    }

    private static boolean matchesUrl(JSONObject ad, String url) {
        String f = ad.optString("urlContains", "").trim();
        if (f.isEmpty()) return true;
        return url != null && url.toLowerCase(Locale.ROOT).contains(f.toLowerCase(Locale.ROOT));
    }

    private int dp(int v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, act.getResources().getDisplayMetrics());
    }

    private void openExternal(String url) {
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            act.startActivity(i);
        } catch (Throwable ignored) {
        }
    }

    private static String esc(String s) {
        return s.replace("&", "&amp;").replace("\"", "&quot;").replace("<", "&lt;").replace(">", "&gt;");
    }

    private static String imageMarkup(JSONObject ad) {
        return "<a href=\"" + esc(ad.optString("clickUrl")) + "\"><img src=\"" + esc(ad.optString("imageUrl"))
                + "\" style=\"width:100%;height:100%;object-fit:contain;display:block\"></a>";
    }

    private static String bodyOf(JSONObject ad) {
        return "image".equals(ad.optString("type")) ? imageMarkup(ad) : ad.optString("html");
    }

    @SuppressLint("SetJavaScriptEnabled")
    private WebView makeAdWebView(JSONObject ad) {
        WebView w = new WebView(act);
        WebSettings st = w.getSettings();
        st.setJavaScriptEnabled(true);
        st.setDomStorageEnabled(true);
        st.setAllowFileAccess(false);
        st.setSupportMultipleWindows(false);
        st.setJavaScriptCanOpenWindowsAutomatically(false);
        w.setBackgroundColor(Color.TRANSPARENT);
        w.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String u = request.getUrl().toString();
                if (request.isForMainFrame() && u.startsWith("http")) {
                    // a tap on the ad opens the browser; automatic redirects are blocked
                    if (android.os.Build.VERSION.SDK_INT < 24 || request.hasGesture()) openExternal(u);
                    return true;
                }
                return false;
            }
        });
        String html = "<!DOCTYPE html><html><head><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">"
                + "<style>html,body{margin:0;padding:0;height:100%;background:transparent}</style></head><body>"
                + bodyOf(ad) + "</body></html>";
        w.loadDataWithBaseURL("https://ads.local/", html, "text/html", "UTF-8", null);
        return w;
    }

    // ------------------------------------------------------------------ banners (top / bottom)

    private void addBanner(final JSONObject ad) {
        final LinearLayout box = "top".equals(ad.optString("placement")) ? topBox : bottomBox;
        View content;
        int height;
        if ("admob_banner".equals(ad.optString("type"))) {
            content = AdsHelper.createBanner(act, ad.optString("unitId"));
            height = ViewGroup.LayoutParams.WRAP_CONTENT;
        } else {
            content = makeAdWebView(ad);
            height = dp(Math.max(30, ad.optInt("heightDp", 60)));
        }
        if (content == null) return;
        final FrameLayout holder = new FrameLayout(act);
        holder.addView(content, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, height, Gravity.CENTER_HORIZONTAL));
        if (ad.optBoolean("closable", false)) {
            TextView x = new TextView(act);
            x.setText("\u2715");
            x.setTextColor(Color.WHITE);
            x.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
            x.setGravity(Gravity.CENTER);
            GradientDrawable bg = new GradientDrawable();
            bg.setShape(GradientDrawable.OVAL);
            bg.setColor(0xAA000000);
            x.setBackground(bg);
            FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(dp(22), dp(22), Gravity.TOP | Gravity.END);
            lp.setMargins(0, dp(2), dp(2), 0);
            x.setOnClickListener(v -> box.removeView(holder));
            holder.addView(x, lp);
        }
        box.addView(holder, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
    }

    // ------------------------------------------------------------------ pop-ups + full-screen ads

    private void tryShowFullscreen(JSONObject ad) {
        try {
            if (act.isFinishing() || popupOpen) return;
            String id = ad.optString("id");
            int max = ad.optInt("maxPerSession", 3);
            int count = shown.containsKey(id) ? shown.get(id) : 0;
            if (max > 0 && count >= max) return;
            long now = System.currentTimeMillis();
            if (lastFullscreen != 0 && now - lastFullscreen < MIN_FULLSCREEN_GAP_MS) return;
            boolean ok;
            if ("admob_interstitial".equals(ad.optString("type"))) {
                ok = AdsHelper.showInterstitial(act, ad.optString("unitId"));
            } else {
                showPopup(ad);
                ok = true;
            }
            if (ok) {
                shown.put(id, count + 1);
                lastFullscreen = System.currentTimeMillis();
            }
        } catch (Throwable ignored) {
        }
    }

    private void showPopup(final JSONObject ad) {
        final Dialog d = new Dialog(act, android.R.style.Theme_Translucent_NoTitleBar);
        FrameLayout root = new FrameLayout(act);
        root.setBackgroundColor(0xB3000000);

        int screenW = act.getResources().getDisplayMetrics().widthPixels;
        int w = Math.min(dp(340), screenW - dp(32));
        FrameLayout card = new FrameLayout(act);
        GradientDrawable cardBg = new GradientDrawable();
        cardBg.setColor(Color.WHITE);
        cardBg.setCornerRadius(dp(16));
        card.setBackground(cardBg);
        card.setClipToOutline(true);
        card.addView(makeAdWebView(ad), new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(Math.max(150, ad.optInt("heightDp", 250)))));

        final int delay = Math.max(0, ad.optInt("closeDelaySec", 3));
        final TextView close = new TextView(act);
        close.setText(delay > 0 ? String.valueOf(delay) : "\u2715");
        close.setTextColor(Color.WHITE);
        close.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        close.setGravity(Gravity.CENTER);
        GradientDrawable cb = new GradientDrawable();
        cb.setShape(GradientDrawable.OVAL);
        cb.setColor(0xCC000000);
        close.setBackground(cb);
        FrameLayout.LayoutParams clp = new FrameLayout.LayoutParams(dp(30), dp(30), Gravity.TOP | Gravity.END);
        clp.setMargins(0, dp(8), dp(8), 0);
        card.addView(close, clp);
        root.addView(card, new FrameLayout.LayoutParams(w, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER));

        final boolean[] ready = { delay == 0 };
        close.setOnClickListener(v -> {
            if (ready[0]) d.dismiss();
        });
        d.setCancelable(delay == 0);
        d.setContentView(root);
        d.setOnDismissListener(di -> {
            popupOpen = false;
            lastFullscreen = System.currentTimeMillis();
        });
        popupOpen = true;
        d.show();
        if (d.getWindow() != null) {
            d.getWindow().setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        }
        if (delay > 0) {
            final int[] left = { delay };
            handler.post(new Runnable() {
                @Override
                public void run() {
                    left[0]--;
                    if (left[0] <= 0) {
                        ready[0] = true;
                        close.setText("\u2715");
                        d.setCancelable(true);
                    } else {
                        close.setText(String.valueOf(left[0]));
                        handler.postDelayed(this, 1000);
                    }
                }
            });
        }
    }

    // ------------------------------------------------------------------ in-page ads

    private void injectInPage(JSONObject ad) {
        String marker = "data-zad-" + ad.optString("id");
        String js = "(function(){try{var el=document.querySelector(" + JSONObject.quote(ad.optString("selector", "body")) + ");"
                + "if(!el||el.getAttribute(" + JSONObject.quote(marker) + "))return;el.setAttribute(" + JSONObject.quote(marker) + ",'1');"
                + "var f=document.createRange().createContextualFragment(" + JSONObject.quote(bodyOf(ad)) + ");"
                + "var p=" + JSONObject.quote(ad.optString("position", "end")) + ";"
                + "if(p==='before')el.parentNode.insertBefore(f,el);else if(p==='after')el.parentNode.insertBefore(f,el.nextSibling);"
                + "else if(p==='start')el.insertBefore(f,el.firstChild);else el.appendChild(f);}catch(e){}})();";
        mainWeb.evaluateJavascript(js, null);
    }
}
