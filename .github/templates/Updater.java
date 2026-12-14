package __PKG__;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.widget.Toast;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import org.json.JSONObject;

/** Self update: reads update.json, downloads the APK, asks the user, installs silently in background when Android allows. */
class Updater {
    static volatile boolean foreground = false;
    static volatile boolean installing = false;
    boolean busy = false; // a file picker is open: do not restart the app

    private final Activity activity;
    private final String url;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable background = this::installInBackground;
    private volatile File ready;
    private volatile boolean checking = false;
    private long lastCheck = 0;
    private String notes = "";
    private boolean force = false;
    private AlertDialog dialog;

    Updater(Activity activity, String url) {
        this.activity = activity;
        this.url = url == null ? "" : url;
    }

    void onResume() {
        foreground = true;
        busy = false;
        handler.removeCallbacks(background);
        if (url.isEmpty()) return;
        if (ready != null) prompt();
        if (!checking && System.currentTimeMillis() - lastCheck > 30 * 60 * 1000L) {
            checking = true;
            lastCheck = System.currentTimeMillis();
            new Thread(this::check).start();
        }
    }

    void onStop() {
        foreground = false;
        if (!busy && ready != null) handler.postDelayed(background, 5000);
    }

    private HttpURLConnection open(String address) throws Exception {
        if (!address.startsWith("https://")) throw new IllegalArgumentException("https only");
        HttpURLConnection c = (HttpURLConnection) new URL(address).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        c.setUseCaches(false);
        if (c.getResponseCode() != 200) throw new Exception("HTTP " + c.getResponseCode());
        return c;
    }

    private static void copy(InputStream in, OutputStream out) throws Exception {
        byte[] buf = new byte[65536];
        int n;
        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
    }

    @SuppressWarnings("deprecation")
    private void check() {
        try {
            ByteArrayOutputStream body = new ByteArrayOutputStream();
            try (InputStream in = open(url).getInputStream()) {
                copy(in, body);
            }
            JSONObject j = new JSONObject(body.toString("UTF-8"));
            int latest = j.getInt("versionCode");
            int current = activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0).versionCode;
            if (latest <= current) return;
            File apk = new File(activity.getCacheDir(), "update-" + latest + ".apk");
            if (!apk.exists()) {
                File part = new File(apk.getPath() + ".part");
                try (InputStream in = open(j.getString("apkUrl")).getInputStream(); OutputStream out = new FileOutputStream(part)) {
                    copy(in, out);
                }
                if (!part.renameTo(apk)) return;
            }
            PackageInfo info = activity.getPackageManager().getPackageArchiveInfo(apk.getPath(), 0);
            if (info == null || !activity.getPackageName().equals(info.packageName) || info.versionCode <= current) {
                apk.delete();
                return;
            }
            notes = j.optString("notes", "");
            force = j.optBoolean("force", false);
            ready = apk;
            handler.post(() -> {
                if (foreground) prompt();
            });
        } catch (Throwable t) {
            lastCheck = 0; // try again on the next resume
        } finally {
            checking = false;
        }
    }

    private boolean allowed() {
        return Build.VERSION.SDK_INT < 26 || activity.getPackageManager().canRequestPackageInstalls();
    }

    private void prompt() {
        if (activity.isFinishing() || installing || (dialog != null && dialog.isShowing())) return;
        AlertDialog.Builder b = new AlertDialog.Builder(activity)
                .setTitle("New update available")
                .setMessage(notes.isEmpty() ? "A newer version of this app is ready." : notes)
                .setCancelable(false)
                .setPositiveButton("Update now", (d, w) -> {
                    if (!allowed()) { // one-time Android permission; the popup returns on resume
                        Toast.makeText(activity, "Allow installing from this app, then come back", Toast.LENGTH_LONG).show();
                        busy = true;
                        activity.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                Uri.parse("package:" + activity.getPackageName())));
                    } else {
                        install(ready);
                    }
                });
        if (!force) b.setNegativeButton("Later", null);
        dialog = b.show();
    }

    private void installInBackground() {
        AudioManager audio = (AudioManager) activity.getSystemService(Context.AUDIO_SERVICE);
        if (foreground || Build.VERSION.SDK_INT < 31 || !allowed() || (audio != null && audio.isMusicActive())) return;
        install(ready);
    }

    private void install(final File apk) {
        if (apk == null || installing) return;
        installing = true;
        final Context app = activity.getApplicationContext();
        new Thread(() -> {
            try {
                PackageInstaller installer = app.getPackageManager().getPackageInstaller();
                PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                p.setAppPackageName(app.getPackageName());
                if (Build.VERSION.SDK_INT >= 31) p.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
                int id = installer.createSession(p);
                try (PackageInstaller.Session s = installer.openSession(id)) {
                    try (InputStream in = new FileInputStream(apk); OutputStream out = s.openWrite("app", 0, apk.length())) {
                        copy(in, out);
                        s.fsync(out);
                    }
                    int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
                    s.commit(PendingIntent.getBroadcast(app, id, new Intent(app, UpdateReceiver.class), flags).getIntentSender());
                }
            } catch (Throwable t) {
                installing = false;
            }
        }).start();
    }
}
