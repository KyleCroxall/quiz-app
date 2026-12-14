package com.christmasquiz.tv.core;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.text.Normalizer;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Finds a free 30-second preview clip for a song, using Apple's iTunes Search API (no account needed).
 * Results are remembered in song-cache.json, so each song is only looked up once. Apple allows roughly
 * 20 look-ups a minute, so look-ups queue up and go out one every few seconds on a background thread.
 * Mirrors lib/songs.js.
 */
public final class Songs {
    private static final long GAP_MS = 3200;
    private static final long RETRY_MISS_MS = 7L * 86400000L;
    private static final String COUNTRY = "GB";
    private static final Pattern BAD = Pattern.compile("\\b(live|karaoke|instrumental|cover|tribute|acoustic|re-?recorded|demo|made famous|in the style|lullaby|piano version|orchestral)\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern REMIX = Pattern.compile("remix|\\bmix\\b|club|extended|alt\\.|dub\\b|edit\\s*'?\\d\\d|'\\d\\d|video edit|revisited", Pattern.CASE_INSENSITIVE);

    private final Env env;
    private final File cacheFile;
    private JSONObject cache = new JSONObject();
    private final Deque<Packs.Song> queue = new ArrayDeque<>();
    private final Set<String> queued = new HashSet<>();
    private Runnable onFound = () -> {};
    private Thread worker;

    public Songs(Env env) {
        this.env = env;
        cacheFile = new File(env.dataDir(), "song-cache.json");
        try { cache = Js.parseObject(Js.readText(cacheFile)); } catch (Exception ignored) {}
    }

    /** Called (on the look-up thread) whenever a song's look-up finishes. */
    public void onFound(Runnable r) { onFound = r; }

    static String keyOf(Packs.Song s) { return (s.artist + "|" + s.title).toLowerCase(Locale.ROOT); }

    // Simplifies a title or name so "Smooth Criminal (2012 Remaster)" matches "Smooth Criminal".
    static String norm(String s) {
        if (s == null) return "";
        String r = Normalizer.normalize(s.toLowerCase(Locale.ROOT), Normalizer.Form.NFD).replaceAll("[\\u0300-\\u036f]", "");
        r = r.replaceAll("\\((?:feat|ft|with)[^)]*\\)|\\[[^\\]]*\\]", " ");
        r = r.replaceAll("\\s+-\\s+.*(remaster|version|mix|edit|mono|stereo).*$", " ");
        r = r.replaceAll("\\((?:[^)]*(remaster|version|mix|edit|mono|stereo|live|single)[^)]*)\\)", " ");
        r = r.replace("&", " and ").replaceAll("['’]", "").replaceAll("[^a-z0-9]+", " ").replaceAll("\\bthe\\b", " ").replaceAll("\\s+", " ").trim();
        return r;
    }

    static int score(JSONObject c, Packs.Song song) {
        String wantA = norm(song.artist), gotA = norm(c.optString("artistName"));
        String wantT = norm(song.title), gotT = norm(c.optString("trackName"));
        if (wantA.isEmpty() || wantT.isEmpty() || gotA.isEmpty() || gotT.isEmpty()) return -1;
        int s = 0;
        if (gotA.equals(wantA)) s += 6;
        else if (gotA.contains(wantA) || wantA.contains(gotA)) s += 4;
        else return -1;
        if (gotT.equals(wantT)) s += 6;
        else if (gotT.startsWith(wantT) || wantT.startsWith(gotT)) s += 3;
        else return -1;
        String track = c.optString("trackName"), album = c.optString("collectionName");
        if (BAD.matcher(track).find() && !BAD.matcher(song.title).find()) s -= 8;   // live, acoustic, karaoke… versions
        if (BAD.matcher(album).find() && !BAD.matcher(song.title).find()) s -= 3;
        if (REMIX.matcher(track).find() && !REMIX.matcher(song.title).find() && !song.title.toLowerCase(Locale.ROOT).matches(".*(mix|edit).*")) s -= 4; // remixes and odd edits
        if (album.toLowerCase(Locale.ROOT).contains("remix")) s -= 4;               // remix albums
        String rd = c.optString("releaseDate");
        if (song.year > 0 && rd.length() >= 4) {
            try { if (Math.abs(Integer.parseInt(rd.substring(0, 4)) - song.year) <= 1) s += 2; } catch (NumberFormatException ignored) {}
        }
        return s;
    }

    private JSONObject lookup(Packs.Song song) throws Exception {
        String term = (song.artist + " " + song.title).replaceAll("[()]", " ");
        URL url = new URL("https://itunes.apple.com/search?term=" + URLEncoder.encode(term, "UTF-8") + "&entity=song&limit=25&country=" + COUNTRY);
        HttpURLConnection c = (HttpURLConnection) url.openConnection();
        c.setConnectTimeout(10000);
        c.setReadTimeout(15000);
        c.setRequestProperty("User-Agent", "ChristmasQuiz/1.0");
        int code = c.getResponseCode();
        if (code == 403 || code == 429) throw new SlowDown();
        if (code != 200) throw new Exception("Apple answered with error " + code);
        JSONObject data = Js.parseObject(Js.readText(c.getInputStream()));
        JSONArray results = data.optJSONArray("results");
        JSONObject best = null;
        int bestScore = 4;
        if (results != null) for (int i = 0; i < results.length(); i++) {
            JSONObject r = results.optJSONObject(i);
            if (r == null || r.optString("previewUrl").isEmpty()) continue;
            int s = score(r, song);
            if (s > bestScore) { best = r; bestScore = s; }
        }
        long at = System.currentTimeMillis();
        if (best == null) return Js.o("none", true, "at", at);
        String art = best.optString("artworkUrl100");
        art = art.isEmpty() ? null : art.replaceAll("/\\d+x\\d+bb\\.", "/600x600bb.");
        return Js.o("url", best.optString("previewUrl"), "track", best.optString("trackName"), "artist", best.optString("artistName"),
                "album", best.optString("collectionName"), "art", art, "at", at);
    }

    private static final class SlowDown extends Exception {}

    private void work() {
        long lastAt = 0;
        while (true) {
            Packs.Song song;
            synchronized (this) {
                while (queue.isEmpty()) { try { wait(); } catch (InterruptedException e) { return; } }
                song = queue.peekFirst();
            }
            long wait = lastAt + GAP_MS - System.currentTimeMillis();
            if (wait > 0) { try { Thread.sleep(wait); } catch (InterruptedException e) { return; } }
            synchronized (this) { song = queue.pollFirst(); }
            if (song == null) continue;
            lastAt = System.currentTimeMillis();
            String key = keyOf(song);
            try {
                JSONObject r = lookup(song);
                synchronized (this) { Js.put(cache, key, r); queued.remove(key); }
                save();
            } catch (SlowDown e) {
                synchronized (this) { queue.addFirst(song); }
                lastAt = System.currentTimeMillis() + 30000; // back off, then try again
                continue;
            } catch (Exception e) {
                env.log("Couldn't look up " + song.title + ": " + e.getMessage());
                synchronized (this) { queued.remove(key); }
            }
            try { onFound.run(); } catch (Throwable ignored) {}
        }
    }

    private void save() {
        String text;
        synchronized (this) { text = cache.toString(); }
        try { Js.writeText(cacheFile, text); } catch (Exception ignored) {}
    }

    private synchronized JSONObject cached(Packs.Song s) {
        JSONObject h = cache.optJSONObject(keyOf(s));
        if (h == null) return null;
        if (h.optBoolean("none") && System.currentTimeMillis() - h.optLong("at") > RETRY_MISS_MS) return null;
        return h;
    }

    /** Queues a look-up (urgent ones jump the queue). Does nothing if the song is already known. */
    public synchronized void resolve(Packs.Song s, boolean urgent) {
        if (cached(s) != null) return;
        String key = keyOf(s);
        if (queued.contains(key)) {
            if (urgent) for (Iterator<Packs.Song> it = queue.iterator(); it.hasNext(); ) {
                Packs.Song q = it.next();
                if (keyOf(q).equals(key)) { it.remove(); queue.addFirst(q); break; }
            }
            return;
        }
        queued.add(key);
        if (urgent) queue.addFirst(s); else queue.addLast(s);
        if (worker == null) { worker = new Thread(this::work, "song-lookup"); worker.setDaemon(true); worker.start(); }
        notifyAll();
    }

    /** The clip URL if it's already known, otherwise null. */
    public String known(Packs.Song s) { JSONObject h = cached(s); return h != null && h.has("url") ? h.optString("url") : null; }
    /** Album art for a song with a clip, or null. */
    public String art(Packs.Song s) { JSONObject h = cached(s); String a = h == null ? "" : h.optString("art"); return a.isEmpty() || "null".equals(a) ? null : a; }
    /** True when Apple has been asked and has no clip for this song. */
    public boolean missing(Packs.Song s) { JSONObject h = cached(s); return h != null && !h.has("url"); }

    public synchronized JSONObject progress(List<Packs.Song> songs) {
        int checked = 0, ready = 0;
        for (Packs.Song s : songs) { JSONObject h = cached(s); if (h != null) { checked++; if (h.has("url")) ready++; } }
        return Js.o("checked", checked, "ready", ready, "total", songs.size(), "busy", queue.size());
    }

    /** Looks up every song in the background. */
    public void prepare(List<Packs.Song> songs) { for (Packs.Song s : songs) resolve(s, false); }
}
