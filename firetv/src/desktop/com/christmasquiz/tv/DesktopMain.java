package com.christmasquiz.tv;

import com.christmasquiz.tv.core.AppHooks;
import com.christmasquiz.tv.core.Env;
import com.christmasquiz.tv.core.Js;
import com.christmasquiz.tv.core.QuizServer;

import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;

/** Runs the Fire TV quiz server on a normal computer, for testing without a Fire Stick. */
public final class DesktopMain {
    public static void main(String[] args) throws Exception {
        final File assets = new File(args.length > 0 ? args[0] : "build/assets");
        final File data = new File(args.length > 1 ? args[1] : "build/desktop-data");
        data.mkdirs();
        Env env = new Env() {
            @Override public InputStream openAsset(String path) throws IOException { return new FileInputStream(new File(assets, path)); }
            @Override public String[] listAssets(String dir) { String[] l = new File(assets, dir).list(); return l == null ? new String[0] : l; }
            @Override public File dataDir() { return data; }
            @Override public File cacheDir() { return new File(data, "cache"); }
            @Override public File musicDir() { File m = new File(data, "music"); m.mkdirs(); return m; }
            @Override public void log(String msg) { System.out.println("[quiz] " + msg); }
            @Override public String wifiName() { return System.getProperty("quiz.wifi", ""); }
        };
        AppHooks hooks = new AppHooks() {
            @Override public JSONObject appStatus() { return Js.o("version", "desktop-test", "repo", "", "available", false, "message", "Updates only work in the Fire TV app."); }
            @Override public void checkForUpdate() {}
            @Override public void installUpdate() {}
        };
        new QuizServer(env, hooks).startServer();
        Thread.currentThread().join();
    }
}
