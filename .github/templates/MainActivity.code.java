package __PKG__;

import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.activity.OnBackPressedCallback;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends BridgeActivity {
    // {permission, ask from SDK, ask up to SDK}
    private static final String[][] RUNTIME_PERMISSIONS = new String[][] { __ROWS__ };
    private long lastBackPress = 0;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        askPermissionsOnFirstLaunch();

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
}
