package com.christmasquiz.tv;

import android.app.Application;
import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;

import com.christmasquiz.tv.core.Env;
import com.christmasquiz.tv.core.QuizServer;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;

/** Starts the quiz server once per app process; the TV screen and the phones all talk to it. */
public final class QuizApp extends Application {
    static final String TAG = "ChristmasQuiz";

    private static QuizApp instance;
    private static volatile QuizServer server;
    private static volatile String startError;
    private static final List<Runnable> waiting = new ArrayList<>();
    private Updater updater;

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
        updater = new Updater(this);
        final Env env = new AndroidEnv(this);
        new Thread(() -> {
            try {
                QuizServer s = new QuizServer(env, updater);
                s.startServer();
                server = s;
            } catch (Throwable t) {
                startError = t.getMessage() == null ? t.toString() : t.getMessage();
                Log.e(TAG, "Couldn't start the quiz server", t);
            }
            List<Runnable> run;
            synchronized (waiting) { run = new ArrayList<>(waiting); waiting.clear(); }
            Handler main = new Handler(Looper.getMainLooper());
            for (Runnable r : run) main.post(r);
        }, "quiz-start").start();
    }

    static QuizApp get() { return instance; }
    static String startError() { return startError; }
    Updater updater() { return updater; }

    /** Runs r on the main thread once the server has started (or failed to). */
    static void whenReady(Runnable r) {
        synchronized (waiting) {
            if (server == null && startError == null) { waiting.add(r); return; }
        }
        new Handler(Looper.getMainLooper()).post(r);
    }

    static void stopServer() {
        QuizServer s = server;
        if (s != null) s.stop();
    }

    /** Device folders and bundled files for the quiz. */
    static final class AndroidEnv implements Env {
        private final Context ctx;
        AndroidEnv(Context ctx) { this.ctx = ctx.getApplicationContext(); }

        @Override public InputStream openAsset(String path) throws IOException { return ctx.getAssets().open(path); }
        @Override public String[] listAssets(String dir) {
            try { String[] l = ctx.getAssets().list(dir); return l == null ? new String[0] : l; } catch (IOException e) { return new String[0]; }
        }
        @Override public File dataDir() { File f = new File(ctx.getFilesDir(), "quiz"); f.mkdirs(); return f; }
        @Override public File cacheDir() { return ctx.getCacheDir(); }
        @Override public File musicDir() {
            File ext = ctx.getExternalFilesDir("music");
            File f = ext != null ? ext : new File(ctx.getFilesDir(), "music");
            f.mkdirs();
            return f;
        }
        @Override public void log(String msg) { Log.i(TAG, msg); }
        // Android only shares the Wi-Fi name once the app has location permission (asked for once on the TV screen).
        @Override public String wifiName() {
            try {
                android.net.wifi.WifiManager wm = (android.net.wifi.WifiManager) ctx.getSystemService(Context.WIFI_SERVICE);
                android.net.wifi.WifiInfo info = wm == null ? null : wm.getConnectionInfo();
                String s = info == null ? null : info.getSSID();
                if (s == null) return "";
                if (s.length() > 1 && s.startsWith("\"") && s.endsWith("\"")) s = s.substring(1, s.length() - 1);
                return s.contains("unknown ssid") || s.equals("0x") ? "" : s;
            } catch (Throwable t) { return ""; }
        }
    }
}
