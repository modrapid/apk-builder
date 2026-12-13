package __PKG__;

import android.app.Activity;
import android.view.View;

/** AdMob is not used by this app: nothing to do (and no ads library is bundled). */
public class AdsHelper {
    public static void init(Activity activity) {
    }

    public static View createBanner(Activity activity, String unitId) {
        return null;
    }

    public static void prepareInterstitial(Activity activity, String unitId) {
    }

    public static boolean showInterstitial(Activity activity, String unitId) {
        return false;
    }
}
