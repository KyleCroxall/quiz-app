package com.christmasquiz.tv;

import android.content.ActivityNotFoundException;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.util.Log;

import com.christmasquiz.tv.core.AppHooks;
import com.christmasquiz.tv.core.Js;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Self-update from GitHub releases: looks for the newest release tagged "vX.Y.Z" with an .apk attached
 * (the same version numbers as the laptop quiz; releases without an .apk are skipped),
 * downloads it and hands it to Android's installer, which asks for one confirmation on screen.
 */
final class Updater implements AppHooks {
    private static final String TAG_PREFIX = "v";
    private static final String ACTION_STATUS = "com.christmasquiz.tv.INSTALL_STATUS";

    private final Context ctx;
    private volatile boolean checking, downloading, installing;
    private volatile double progress;
    private volatile String latest, notes, apkUrl, error, message;
    private volatile boolean available;

    Updater(Context ctx) {
        this.ctx = ctx.getApplicationContext();
        this.ctx.registerReceiver(new BroadcastReceiver() {
            @Override public void onReceive(Context c, Intent intent) { onInstallStatus(intent); }
        }, new IntentFilter(ACTION_STATUS));
    }

    @Override
    public JSONObject appStatus() {
        return Js.o("version", BuildInfo.VERSION_NAME, "repo", BuildInfo.UPDATE_REPO, "checking", checking, "available", available,
                "latest", latest, "notes", notes, "downloading", downloading, "progress", progress, "installing", installing,
                "error", error, "message", message);
    }

    // ---------------------------------------------------------------- checking
    static int[] parseVersion(String v) {
        String[] p = v.replaceAll("[^0-9.]", "").split("\\.");
        int[] out = new int[3];
        for (int i = 0; i < 3 && i < p.length; i++) {
            try { out[i] = Integer.parseInt(p[i]); } catch (NumberFormatException ignored) {}
        }
        return out;
    }

    static int compare(String a, String b) {
        int[] x = parseVersion(a), y = parseVersion(b);
        for (int i = 0; i < 3; i++) if (x[i] != y[i]) return x[i] < y[i] ? -1 : 1;
        return 0;
    }

    private static HttpURLConnection open(String url) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        c.setRequestProperty("User-Agent", "ChristmasQuiz-FireTV/" + BuildInfo.VERSION_NAME);
        c.setRequestProperty("Accept", "application/vnd.github+json");
        c.setInstanceFollowRedirects(true);
        return c;
    }

    @Override
    public synchronized void checkForUpdate() {
        if (checking || downloading || installing) return;
        checking = true;
        error = null;
        message = null;
        new Thread(() -> {
            try {
                HttpURLConnection c = open("https://api.github.com/repos/" + BuildInfo.UPDATE_REPO + "/releases?per_page=30");
                int code = c.getResponseCode();
                if (code == 404) throw new Exception("Couldn’t see the releases at github.com/" + BuildInfo.UPDATE_REPO + ". The repository needs to be public for the TV to download updates.");
                if (code == 403) throw new Exception("GitHub is busy right now (rate limit). Try again in an hour.");
                if (code != 200) throw new Exception("GitHub answered with error " + code + ".");
                JSONArray releases = new JSONArray(Js.readText(c.getInputStream()));
                String bestVersion = null, bestUrl = null, bestNotes = null;
                for (int i = 0; i < releases.length(); i++) {
                    JSONObject r = releases.getJSONObject(i);
                    String tag = r.optString("tag_name");
                    if (r.optBoolean("draft") || r.optBoolean("prerelease") || !tag.startsWith(TAG_PREFIX)) continue;
                    String version = tag.substring(TAG_PREFIX.length());
                    String url = null;
                    JSONArray assets = r.optJSONArray("assets");
                    for (int k = 0; assets != null && k < assets.length(); k++) {
                        JSONObject a = assets.getJSONObject(k);
                        if (a.optString("name").toLowerCase().endsWith(".apk")) { url = a.optString("browser_download_url"); break; }
                    }
                    if (url == null) continue;
                    if (bestVersion == null || compare(version, bestVersion) > 0) { bestVersion = version; bestUrl = url; bestNotes = r.optString("body"); }
                }
                latest = bestVersion != null ? bestVersion : BuildInfo.VERSION_NAME;
                available = bestVersion != null && compare(bestVersion, BuildInfo.VERSION_NAME) > 0;
                apkUrl = available ? bestUrl : null;
                notes = available && bestNotes != null ? trim(bestNotes, 600) : null;
                if (!available) message = "✅ You’re up to date (version " + BuildInfo.VERSION_NAME + ").";
            } catch (Exception e) {
                Log.w(QuizApp.TAG, "Update check failed", e);
                error = e instanceof java.net.UnknownHostException ? "No internet connection." : e.getMessage();
            } finally {
                checking = false;
            }
        }, "update-check").start();
    }

    private static String trim(String s, int n) {
        s = s.trim();
        return s.length() > n ? s.substring(0, n) + "…" : s;
    }

    // ---------------------------------------------------------------- installing
    @Override
    public synchronized void installUpdate() {
        if (!available || apkUrl == null || downloading || installing) return;
        if (Build.VERSION.SDK_INT >= 26 && !ctx.getPackageManager().canRequestPackageInstalls()) {
            error = "First allow the quiz to install updates: Settings → My Fire TV → Developer options → Install unknown apps → The Great Christmas Quiz → On. Then press Install again.";
            try {
                Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + ctx.getPackageName()));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(i);
            } catch (ActivityNotFoundException ignored) {}
            return;
        }
        downloading = true;
        progress = 0;
        error = null;
        message = null;
        final String url = apkUrl;
        new Thread(() -> {
            File apk = new File(ctx.getCacheDir(), "update.apk");
            try {
                HttpURLConnection c = open(url);
                c.setRequestProperty("Accept", "application/octet-stream");
                if (c.getResponseCode() != 200) throw new Exception("Download failed (error " + c.getResponseCode() + ").");
                long total = c.getContentLength();
                InputStream in = c.getInputStream();
                OutputStream out = new FileOutputStream(apk);
                try {
                    byte[] buf = new byte[65536];
                    long done = 0;
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        out.write(buf, 0, n);
                        done += n;
                        if (total > 0) progress = (double) done / total;
                    }
                } finally {
                    out.close();
                    in.close();
                }
                downloading = false;
                installing = true;
                install(apk);
            } catch (Exception e) {
                Log.w(QuizApp.TAG, "Update failed", e);
                error = e instanceof java.net.UnknownHostException ? "No internet connection." : "Update failed: " + e.getMessage();
                installing = false;
            } finally {
                downloading = false;
            }
        }, "update-download").start();
    }

    private void install(File apk) throws Exception {
        PackageInstaller pi = ctx.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        params.setAppPackageName(ctx.getPackageName());
        int id = pi.createSession(params);
        PackageInstaller.Session session = pi.openSession(id);
        try {
            OutputStream out = session.openWrite("base.apk", 0, apk.length());
            InputStream in = new FileInputStream(apk);
            try {
                byte[] buf = new byte[65536];
                int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                session.fsync(out);
            } finally {
                in.close();
                out.close();
            }
            Intent intent = new Intent(ACTION_STATUS).setPackage(ctx.getPackageName());
            int flags = android.app.PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? 0x02000000 /* FLAG_MUTABLE */ : 0);
            android.app.PendingIntent pending = android.app.PendingIntent.getBroadcast(ctx, id, intent, flags);
            session.commit(pending.getIntentSender());
        } finally {
            session.close();
        }
    }

    private void onInstallStatus(Intent intent) {
        int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent confirm = intent.getParcelableExtra(Intent.EXTRA_INTENT);
            if (confirm != null) {
                confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                try { ctx.startActivity(confirm); } catch (Exception e) { error = "Couldn’t show the install screen: " + e.getMessage(); installing = false; }
            }
        } else if (status == PackageInstaller.STATUS_SUCCESS) {
            message = "Updated! Reopen the quiz if it doesn’t restart by itself.";
            installing = false;
        } else {
            String msg = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
            error = status == PackageInstaller.STATUS_FAILURE_ABORTED ? "Update cancelled." : "Update didn’t install" + (msg != null ? ": " + msg : ".");
            installing = false;
        }
    }
}
