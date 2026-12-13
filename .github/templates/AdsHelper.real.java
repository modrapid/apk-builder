package __PKG__;

import android.app.Activity;
import android.util.DisplayMetrics;
import android.view.View;
import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.AdSize;
import com.google.android.gms.ads.AdView;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.interstitial.InterstitialAd;
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

/** AdMob banner + interstitial. Every call is wrapped so an ad problem can never crash the app. */
public class AdsHelper {
    private static final Map<String, InterstitialAd> READY = new HashMap<>();
    private static final Set<String> LOADING = new HashSet<>();

    public static void init(Activity activity) {
        try {
            MobileAds.initialize(activity, status -> { });
        } catch (Throwable ignored) {
        }
    }

    public static View createBanner(Activity activity, String unitId) {
        try {
            AdView adView = new AdView(activity);
            adView.setAdUnitId(unitId);
            DisplayMetrics dm = activity.getResources().getDisplayMetrics();
            int widthDp = (int) (dm.widthPixels / dm.density);
            adView.setAdSize(AdSize.getCurrentOrientationAnchoredAdaptiveBannerAdSize(activity, widthDp));
            adView.loadAd(new AdRequest.Builder().build());
            return adView;
        } catch (Throwable t) {
            return null;
        }
    }

    public static void prepareInterstitial(final Activity activity, final String unitId) {
        try {
            if (unitId == null || unitId.isEmpty() || READY.containsKey(unitId) || LOADING.contains(unitId)) return;
            LOADING.add(unitId);
            InterstitialAd.load(activity, unitId, new AdRequest.Builder().build(), new InterstitialAdLoadCallback() {
                @Override
                public void onAdLoaded(InterstitialAd ad) {
                    READY.put(unitId, ad);
                    LOADING.remove(unitId);
                }

                @Override
                public void onAdFailedToLoad(LoadAdError error) {
                    LOADING.remove(unitId);
                }
            });
        } catch (Throwable t) {
            LOADING.remove(unitId);
        }
    }

    /** @return true when a full-screen ad was shown */
    public static boolean showInterstitial(final Activity activity, final String unitId) {
        try {
            InterstitialAd ad = READY.remove(unitId);
            if (ad == null) {
                prepareInterstitial(activity, unitId);
                return false;
            }
            ad.setFullScreenContentCallback(new FullScreenContentCallback() {
                @Override
                public void onAdDismissedFullScreenContent() {
                    prepareInterstitial(activity, unitId);
                }

                @Override
                public void onAdFailedToShowFullScreenContent(AdError error) {
                    prepareInterstitial(activity, unitId);
                }
            });
            ad.show(activity);
            return true;
        } catch (Throwable t) {
            return false;
        }
    }
}
