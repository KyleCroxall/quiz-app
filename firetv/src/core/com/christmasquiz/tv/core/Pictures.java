package com.christmasquiz.tv.core;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Finds a free photo for a picture-quiz item (a famous person, a character…) from its Wikipedia page.
 * Only freely licensed images are used (Creative Commons or public domain), with the photographer's credit.
 * If a page has no free photo the item is skipped. Results are remembered in picture-cache.json and
 * re-checked every week, so if a photo is taken off a page, that item drops out of the quiz.
 * Wikipedia answers up to 50 pages per request, so look-ups are batched. Mirrors lib/pictures.js.
 */
public final class Pictures {
    private static final String API = "https://en.wikipedia.org/w/api.php";
    private static final int BATCH = 50;
    private static final long GAP_MS = 1500;
    private static final long MAX_AGE = 7L * 86400000L;
    private static final int WIDTH = 800;

    private final Env env;
    private final File cacheFile;
    private JSONObject cache = new JSONObject();
    private final LinkedHashMap<String, Packs.Item> queue = new LinkedHashMap<>(); // key -> item, urgent ones first
    private Runnable onFound = () -> {};
    private Thread worker;

    public Pictures(Env env) {
        this.env = env;
        cacheFile = new File(env.dataDir(), "picture-cache.json");
        try { cache = Js.parseObject(Js.readText(cacheFile)); } catch (Exception ignored) {}
    }

    /** Called (on the look-up thread) whenever a batch of look-ups finishes. */
    public void onFound(Runnable r) { onFound = r; }

    static String keyOf(Packs.Item it) { return it.title().trim().toLowerCase(Locale.ROOT); }
    private static String strip(String h) { return h == null ? "" : h.replaceAll("<[^>]*>", "").replaceAll("\\s+", " ").trim(); }

    private static final class SlowDown extends Exception {}

    private static JSONObject get(Map<String, String> params) throws Exception {
        StringBuilder q = new StringBuilder(API + "?format=json&formatversion=2");
        for (Map.Entry<String, String> e : params.entrySet()) q.append('&').append(e.getKey()).append('=').append(URLEncoder.encode(e.getValue(), "UTF-8"));
        HttpURLConnection c = (HttpURLConnection) new URL(q.toString()).openConnection();
        c.setConnectTimeout(10000);
        c.setReadTimeout(20000);
        c.setRequestProperty("User-Agent", "ChristmasQuiz/1.0 (family quiz app)");
        int code = c.getResponseCode();
        if (code == 429) throw new SlowDown();
        if (code != 200) throw new Exception("Wikipedia answered with error " + code);
        String text = Js.readText(c.getInputStream());
        if (!text.trim().startsWith("{")) { if (text.matches("(?is).*(too many|slow down).*")) throw new SlowDown(); throw new Exception("Wikipedia sent something odd"); }
        return Js.parseObject(text);
    }

    private static Map<String, String> params(Object... kv) {
        Map<String, String> m = new LinkedHashMap<>();
        for (int i = 0; i < kv.length; i += 2) m.put(String.valueOf(kv[i]), String.valueOf(kv[i + 1]));
        return m;
    }

    /** Looks up to 50 items in two requests: their pages' free main image, then each image's credit and licence. */
    private Map<String, JSONObject> lookupBatch(List<Packs.Item> items) throws Exception {
        StringBuilder titles = new StringBuilder();
        for (Packs.Item it : items) { if (titles.length() > 0) titles.append('|'); titles.append(it.title()); }
        JSONObject a = get(params("action", "query", "redirects", "1", "prop", "pageimages|description", "piprop", "name", "pilicense", "free", "titles", titles));
        JSONObject q = a.optJSONObject("query");
        if (q == null) q = new JSONObject();
        Map<String, String> follow = new HashMap<>();
        for (String k : new String[]{"normalized", "redirects"}) {
            JSONArray arr = q.optJSONArray(k);
            if (arr != null) for (int i = 0; i < arr.length(); i++) { JSONObject n = arr.optJSONObject(i); if (n != null) follow.put(n.optString("from"), n.optString("to")); }
        }
        Map<String, JSONObject> pages = new HashMap<>();
        JSONArray pa = q.optJSONArray("pages");
        if (pa != null) for (int i = 0; i < pa.length(); i++) { JSONObject p = pa.optJSONObject(i); if (p != null) pages.put(p.optString("title"), p); }

        Map<Packs.Item, JSONObject> pageOf = new HashMap<>();
        List<String> files = new ArrayList<>();
        for (Packs.Item it : items) {
            String t = it.title().trim();
            for (int i = 0; i < 3 && follow.containsKey(t); i++) t = follow.get(t);
            JSONObject p = pages.get(t);
            if (p == null) continue;
            pageOf.put(it, p);
            String f = p.optString("pageimage");
            if (!f.isEmpty() && !files.contains(f)) files.add(f);
        }
        Map<String, JSONObject> info = new HashMap<>();
        if (!files.isEmpty()) {
            StringBuilder ft = new StringBuilder();
            for (String f : files) { if (ft.length() > 0) ft.append('|'); ft.append("File:").append(f); }
            JSONObject b = get(params("action", "query", "prop", "imageinfo", "iiprop", "url|extmetadata", "iiurlwidth", WIDTH, "titles", ft));
            JSONObject bq = b.optJSONObject("query");
            Map<String, String> back = new HashMap<>();
            JSONArray bn = bq == null ? null : bq.optJSONArray("normalized");
            if (bn != null) for (int i = 0; i < bn.length(); i++) { JSONObject n = bn.optJSONObject(i); if (n != null) back.put(n.optString("to"), n.optString("from")); }
            JSONArray bp = bq == null ? null : bq.optJSONArray("pages");
            if (bp != null) for (int i = 0; i < bp.length(); i++) {
                JSONObject p = bp.optJSONObject(i);
                JSONArray ii = p == null ? null : p.optJSONArray("imageinfo");
                if (ii == null || ii.length() == 0) continue;
                String t = p.optString("title");
                String name = (back.containsKey(t) ? back.get(t) : t).replaceFirst("^File:", "").replace(' ', '_');
                info.put(name, ii.optJSONObject(0));
            }
        }
        long now = System.currentTimeMillis();
        Map<String, JSONObject> out = new HashMap<>();
        for (Packs.Item it : items) {
            JSONObject page = pageOf.get(it);
            JSONObject ii = page == null ? null : info.get(page.optString("pageimage").replace(' ', '_'));
            JSONObject m = ii == null ? null : ii.optJSONObject("extmetadata");
            if (m == null) m = new JSONObject();
            String licence = strip(m.optJSONObject("LicenseShortName") == null ? "" : m.optJSONObject("LicenseShortName").optString("value"));
            if (page == null || page.optBoolean("missing") || ii == null || licence.matches("(?i).*(fair use|non-free).*")) { out.put(keyOf(it), Js.o("none", true, "at", now)); continue; }
            String artist = strip(m.optJSONObject("Artist") == null ? "" : m.optJSONObject("Artist").optString("value"));
            if (artist.length() > 60) artist = artist.substring(0, 60);
            String credit = artist.isEmpty() ? licence : licence.isEmpty() ? artist : artist + " · " + licence;
            String url = ii.optString("thumburl", "");
            if (url.isEmpty()) url = ii.optString("url");
            out.put(keyOf(it), Js.o("url", url, "page", page.optString("title"), "desc", page.optString("description", ""), "credit", credit, "at", now));
        }
        return out;
    }

    private void work() {
        long lastAt = 0;
        while (true) {
            List<Packs.Item> batch = new ArrayList<>();
            synchronized (this) {
                while (queue.isEmpty()) { try { wait(); } catch (InterruptedException e) { return; } }
            }
            long wait = lastAt + GAP_MS - System.currentTimeMillis();
            if (wait > 0) { try { Thread.sleep(wait); } catch (InterruptedException e) { return; } }
            synchronized (this) { for (Packs.Item it : queue.values()) { if (batch.size() == BATCH) break; batch.add(it); } }
            if (batch.isEmpty()) continue;
            lastAt = System.currentTimeMillis();
            try {
                Map<String, JSONObject> r = lookupBatch(batch);
                synchronized (this) { for (Packs.Item it : batch) { String k = keyOf(it); if (r.containsKey(k)) Js.put(cache, k, r.get(k)); queue.remove(k); } }
                save();
            } catch (SlowDown e) {
                lastAt = System.currentTimeMillis() + 20000; // back off, then try again
                continue;
            } catch (Exception e) {
                env.log("Couldn't look up pictures: " + e.getMessage());
                synchronized (this) { for (Packs.Item it : batch) queue.remove(keyOf(it)); }
            }
            try { onFound.run(); } catch (Throwable ignored) {}
        }
    }

    private void save() {
        String text;
        synchronized (this) { text = cache.toString(); }
        try { Js.writeText(cacheFile, text); } catch (Exception ignored) {}
    }

    private synchronized JSONObject cached(Packs.Item it) {
        JSONObject h = cache.optJSONObject(keyOf(it));
        if (h == null || System.currentTimeMillis() - h.optLong("at") > MAX_AGE) return null;
        return h;
    }
    // A stale photo is still used while it's being re-checked, so a game never waits for that.
    private synchronized JSONObject usable(Packs.Item it) {
        JSONObject h = cache.optJSONObject(keyOf(it));
        return h != null && h.has("url") ? h : null;
    }

    /** Queues a look-up (urgent ones jump the queue). Does nothing if the item was checked recently. */
    public synchronized void resolve(Packs.Item it, boolean urgent) {
        if (cached(it) != null) return;
        String key = keyOf(it);
        if (urgent) {
            LinkedHashMap<String, Packs.Item> next = new LinkedHashMap<>();
            next.put(key, it);
            for (Map.Entry<String, Packs.Item> e : queue.entrySet()) if (!e.getKey().equals(key)) next.put(e.getKey(), e.getValue());
            queue.clear();
            queue.putAll(next);
        } else if (!queue.containsKey(key)) queue.put(key, it);
        if (worker == null) { worker = new Thread(this::work, "picture-lookup"); worker.setDaemon(true); worker.start(); }
        notifyAll();
    }

    /** The photo (url, credit, desc, page) if one is known, otherwise null. */
    public JSONObject known(Packs.Item it) { return usable(it); }
    /** True when Wikipedia has been asked recently and the page has no free photo. */
    public boolean missing(Packs.Item it) { JSONObject h = cached(it); return h != null && !h.has("url"); }

    public synchronized JSONObject progress(List<Packs.Item> items) {
        int checked = 0, ready = 0;
        for (Packs.Item it : items) { JSONObject h = cached(it); if (h != null) { checked++; if (h.has("url")) ready++; } }
        return Js.o("checked", checked, "ready", ready, "total", items.size(), "busy", queue.size());
    }

    /** Looks up every item in the background. */
    public void prepare(List<Packs.Item> items) { for (Packs.Item it : items) resolve(it, false); }
}
