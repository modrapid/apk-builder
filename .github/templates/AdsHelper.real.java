package __PKG__;

import android.app.Activity;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.AdSize;
import com.google.android.gms.ads.AdView;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.interstitial.InterstitialAd;
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback;
import org.json.JSONObject;

/** AdMob banner + interstitial. Every call is wrapped so an ad problem can never crash the app. */
public class AdsHelper {
    private static InterstitialAd interstitial;
    private static boolean loading = false;
    private static int pages = 0;
    private static long lastShown = System.currentTimeMillis();
    private static final long MIN_GAP_MS = 60_000L; // never show full-screen ads closer together than this

    public static void setup(final Activity activity, FrameLayout bannerBox, JSONObject ui) {
        try {
            if (ui == null || !ui.optBoolean("adsEnabled", false)) return;
            MobileAds.initialize(activity, status -> { });

            String bannerId = ui.optString("adsBannerId", "");
            if (!bannerId.isEmpty()) {
                AdView adView = new AdView(activity);
                adView.setAdUnitId(bannerId);
                DisplayMetrics dm = activity.getResources().getDisplayMetrics();
                int widthDp = (int) (dm.widthPixels / dm.density);
                adView.setAdSize(AdSize.getCurrentOrientationAnchoredAdaptiveBannerAdSize(activity, widthDp));
                FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER_HORIZONTAL);
                bannerBox.addView(adView, lp);
                adView.loadAd(new AdRequest.Builder().build());
            }
            loadInterstitial(activity, ui);
        } catch (Throwable ignored) {
        }
    }

    private static void loadInterstitial(final Activity activity, final JSONObject ui) {
        try {
            final String id = ui.optString("adsInterstitialId", "");
            if (id.isEmpty() || loading || interstitial != null) return;
            loading = true;
            InterstitialAd.load(activity, id, new AdRequest.Builder().build(), new InterstitialAdLoadCallback() {
                @Override
                public void onAdLoaded(InterstitialAd ad) {
                    interstitial = ad;
                    loading = false;
                }

                @Override
                public void onAdFailedToLoad(LoadAdError error) {
                    interstitial = null;
                    loading = false;
                }
            });
        } catch (Throwable ignored) {
            loading = false;
        }
    }

    /** Called after every successfully loaded page. */
    public static void onPageLoaded(final Activity activity, final JSONObject ui) {
        try {
            if (ui == null || !ui.optBoolean("adsEnabled", false)) return;
            if (ui.optString("adsInterstitialId", "").isEmpty()) return;
            pages++;
            int every = Math.max(2, ui.optInt("adsInterstitialEvery", 5));
            long now = System.currentTimeMillis();
            if (pages % every != 0 || now - lastShown < MIN_GAP_MS) return;
            if (interstitial == null) {
                loadInterstitial(activity, ui);
                return;
            }
            final InterstitialAd ad = interstitial;
            interstitial = null;
            ad.setFullScreenContentCallback(new FullScreenContentCallback() {
                @Override
                public void onAdDismissedFullScreenContent() {
                    lastShown = System.currentTimeMillis();
                    loadInterstitial(activity, ui);
                }

                @Override
                public void onAdFailedToShowFullScreenContent(AdError error) {
                    loadInterstitial(activity, ui);
                }
            });
            ad.show(activity);
        } catch (Throwable ignored) {
        }
    }
}
