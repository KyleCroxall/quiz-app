package com.christmasquiz.tv.core;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;

/** What the quiz needs from the device it runs on (the Fire TV app, or a desktop JVM for testing). */
public interface Env {
    /** Opens a bundled file, e.g. "web/host.html" or "packs/pub-quiz-classics.json". Throws if missing. */
    InputStream openAsset(String path) throws IOException;

    /** File names inside a bundled folder (not recursive). */
    String[] listAssets(String dir);

    /** Folder for settings, question history and imported packs. Survives app updates. */
    File dataDir();

    /** Folder for cached speech. */
    File cacheDir();

    /** Folder for the user's own music files. */
    File musicDir();

    void log(String msg);

    /** The name of the Wi-Fi network the device is on, or "" if it can't tell (shown on the join screen). */
    String wifiName();
}
