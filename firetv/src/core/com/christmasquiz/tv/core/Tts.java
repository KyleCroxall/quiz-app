package com.christmasquiz.tv.core;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

/**
 * Neural text-to-speech using Microsoft Edge's online "read aloud" voices (free, very natural).
 * Audio is cached on the device so each line is only ever generated once.
 */
public final class Tts {
    private static final String TOKEN = "6A5AA1D4EAFF4E9FB37E23D68491D6F4";
    private static final String WSS_URL = "wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1";
    private static final String VOICES_URL = "https://speech.platform.bing.com/consumer/speech/synthesize/readaloud/voices/list?trustedclienttoken=" + TOKEN;
    private static final String GEC_VERSION = "2-143.0.3650.96";
    private static final String UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0";
    private static final String ORIGIN = "chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold";
    private static final String STAND_IN = "en-GB-OliverNeural";
    private static final long MAX_CACHE_BYTES = 150L * 1024 * 1024;

    // Hand-picked voices that sound the most natural for a quiz host.
    static final String[][] FEATURED = {
        {"en-GB-RyanNeural", "Ryan – British male (warm, quiz-host)"},
        {"en-GB-SoniaNeural", "Sonia – British female (clear, friendly)"},
        {"en-GB-ThomasNeural", "Thomas – British male (calm)"},
        {"en-GB-LibbyNeural", "Libby – British female (bright)"},
        {"en-GB-MaisieNeural", "Maisie – British girl"},
        {"en-GB-OliverNeural", "Oliver – British male"},
        {"en-GB-HollieNeural", "Hollie – British female"},
        {"en-IE-ConnorNeural", "Connor – Irish male"},
        {"en-IE-EmilyNeural", "Emily – Irish female"},
        {"en-US-AndrewMultilingualNeural", "Andrew – American male (very natural)"},
        {"en-US-AvaMultilingualNeural", "Ava – American female (very natural)"},
        {"en-US-EmmaMultilingualNeural", "Emma – American female (cheerful)"},
        {"en-US-BrianMultilingualNeural", "Brian – American male (relaxed)"},
        {"en-AU-WilliamNeural", "William – Australian male"},
        {"en-AU-NatashaNeural", "Natasha – Australian female"},
    };

    private static volatile long clockOffsetMs = 0;
    private static final SecureRandom RNG = new SecureRandom();

    private final Env env;
    private final File dir;
    private final ExecutorService pool = Executors.newFixedThreadPool(4);
    private final ExecutorService waiters = Executors.newCachedThreadPool(); // prefetches wait here, so they can never fill the pool that does the work
    private final Map<String, Future<File>> inflight = new ConcurrentHashMap<>();
    private final Map<String, File> standIns = new ConcurrentHashMap<>(); // lines the stand-in had to read, until the next restart (never saved as the chosen voice's)
    private volatile JSONObject voiceCache;

    public Tts(Env env) {
        this.env = env;
        this.dir = new File(env.cacheDir(), "tts");
        dir.mkdirs();
    }

    static String escapeXml(String s) {
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;");
    }

    // "[pause]" in text becomes a natural pause (the free endpoint rejects SSML <break>).
    static String toSsmlBody(String text) {
        return escapeXml(text.replaceAll("\\s*\\[pause\\]\\s*", " ... "));
    }

    private static String sha1(String s) {
        try {
            return Js.hex(MessageDigest.getInstance("SHA-1").digest(s.getBytes(Js.UTF8))).substring(0, 32);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    /** Returns a cached mp3 for this text, generating it if needed (blocks up to ~45s). */
    public File getSpeechFile(String text, String voice, String rate) throws Exception {
        final String t = trimTo(text == null ? "" : text.trim(), 2000);
        if (t.isEmpty()) throw new IllegalArgumentException("No text");
        final String v = voice == null || voice.isEmpty() ? "en-GB-RyanNeural" : voice;
        final String r = rate == null || rate.isEmpty() ? "+0%" : rate;
        final String key = sha1("trimmed|" + v + "|" + r + "|" + t);
        final File file = new File(dir, key + ".mp3");
        if (file.exists()) { file.setLastModified(System.currentTimeMillis()); return file; }
        final File other = standIns.get(key);
        if (other != null && other.exists()) return other;
        Future<File> f;
        synchronized (inflight) {
            f = inflight.get(key);
            if (f == null) {
                f = pool.submit(() -> {
                    try {
                        Exception last = null;
                        for (int attempt = 0; attempt < 3; attempt++) {
                            try {
                                byte[] mp3 = trimEnd(synthOnce(t, attempt < 2 ? v : STAND_IN, r)); // last try: a stand-in voice, in case the chosen one has been withdrawn
                                if (mp3.length < 400) throw new IOException("Empty audio");
                                File to = attempt < 2 ? file : new File(dir, sha1("trimmed|" + STAND_IN + "|" + r + "|" + t) + ".mp3");
                                Js.writeBytes(to, mp3);
                                if (to != file) standIns.put(key, to);
                                pruneCache();
                                return to;
                            } catch (Exception e) {
                                last = e;
                                if (attempt < 2) Thread.sleep(400L * (attempt + 1));
                            }
                        }
                        throw last;
                    } finally {
                        inflight.remove(key);
                    }
                });
                inflight.put(key, f);
            }
        }
        try {
            return f.get(45, TimeUnit.SECONDS);
        } catch (java.util.concurrent.ExecutionException e) {
            Throwable c = e.getCause();
            throw c instanceof Exception ? (Exception) c : new Exception(c);
        }
    }

    /** Warm the cache in the background (errors ignored). */
    public void prefetch(final String text, final String voice, final String rate) {
        waiters.execute(() -> {
            try { getSpeechFile(text, voice, rate); } catch (Exception ignored) {}
        });
    }

    private static String trimTo(String s, int n) {
        return s.length() > n ? s.substring(0, n) : s;
    }

    private void pruneCache() {
        File[] files = dir.listFiles();
        if (files == null) return;
        long total = 0;
        for (File f : files) total += f.length();
        if (total <= MAX_CACHE_BYTES) return;
        Arrays.sort(files, new Comparator<File>() {
            @Override public int compare(File a, File b) { return Long.compare(a.lastModified(), b.lastModified()); }
        });
        for (File f : files) {
            if (total <= MAX_CACHE_BYTES * 3 / 4) break;
            total -= f.length();
            f.delete();
        }
    }

    // ---------------------------------------------------------------- the voice service
    private static String uuidHex() {
        byte[] b = new byte[16];
        RNG.nextBytes(b);
        return Js.hex(b);
    }

    static String secMsGec(long nowMs) {
        long ticks = Math.floorDiv(nowMs, 1000L) + 11644473600L;
        long rounded = ticks - (ticks % 300);
        long windowsTicks = rounded * 10000000L;
        return SecMsGec.hashV2(windowsTicks + TOKEN);
    }

    private static String voiceLocale(String voice) {
        String[] p = voice.split("-");
        return p.length >= 2 ? p[0] + "-" + p[1] : "en-US";
    }

    // Recordings end with 0.3 to 1.3 seconds of silence, depending on the voice and the length. This leaves about 0.1, so the pieces of a
    // speech follow on evenly. Every frame of the mp3 is 288 bytes (24 ms), with how loud it is in its header, so there's no need to decode it.
    // The end of the last word is the last place with three frames in a row above a whisper. (lib/tts.js does exactly the same.)
    private static final int FRAME = 288, WHISPER = 130, KEEP = 4;
    static byte[] trimEnd(byte[] b) {
        if (b.length % FRAME != 0) return b;
        int n = b.length / FRAME, run = 0;
        for (int i = n - 1; i >= 0; i--) {
            int o = i * FRAME;
            if ((b[o] & 255) != 0xff || (b[o + 1] & 255) != 0xf3) return b; // not the format we asked for: leave it alone
            boolean empty = (b[o + 5] & 0x7f) == 0 && (b[o + 6] & 255) >> 3 == 0;
            int gain = (b[o + 7] & 3) << 6 | (b[o + 8] & 255) >> 2;
            run = !empty && gain >= WHISPER ? run + 1 : 0;
            if (run == 3) return Arrays.copyOf(b, Math.min(n, i + 3 + KEEP) * FRAME);
        }
        return b;
    }

    byte[] synthOnce(String text, String voice, String rate) throws Exception {
        try {
            return synthConnect(text, voice, rate);
        } catch (WsClient.HandshakeException e) {
            // A wrong device clock breaks the request signature; correct it from the server's clock and retry once.
            if (e.status == 403 && e.serverDate != null) {
                try {
                    SimpleDateFormat f = new SimpleDateFormat("EEE, dd MMM yyyy HH:mm:ss zzz", Locale.US);
                    clockOffsetMs = f.parse(e.serverDate).getTime() - System.currentTimeMillis();
                } catch (Exception ignored) {
                    throw e;
                }
                return synthConnect(text, voice, rate);
            }
            throw e;
        }
    }

    private byte[] synthConnect(String text, String voice, String rate) throws Exception {
        String url = WSS_URL + "?TrustedClientToken=" + TOKEN + "&Sec-MS-GEC=" + secMsGec(System.currentTimeMillis() + clockOffsetMs)
                + "&Sec-MS-GEC-Version=" + GEC_VERSION + "&ConnectionId=" + uuidHex();
        Map<String, String> h = new LinkedHashMap<>();
        h.put("User-Agent", UA);
        h.put("Origin", ORIGIN);
        h.put("Pragma", "no-cache");
        h.put("Cache-Control", "no-cache");
        WsClient ws = WsClient.connect(url, h, 6000);
        try {
            ws.sendText("Content-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n"
                    + "{\"context\":{\"synthesis\":{\"audio\":{\"metadataoptions\":{\"sentenceBoundaryEnabled\":\"false\",\"wordBoundaryEnabled\":\"false\"},"
                    + "\"outputFormat\":\"audio-24khz-96kbitrate-mono-mp3\"}}}}");
            String requestId = uuidHex();
            String ssml = "<speak version=\"1.0\" xmlns=\"http://www.w3.org/2001/10/synthesis\" xmlns:mstts=\"https://www.w3.org/2001/mstts\" xml:lang=\""
                    + voiceLocale(voice) + "\"><voice name=\"" + escapeXml(voice) + "\"><prosody pitch=\"+0Hz\" rate=\"" + escapeXml(rate)
                    + "\" volume=\"100.0\">" + toSsmlBody(text) + "</prosody></voice></speak>";
            ws.sendText("X-RequestId:" + requestId + "\r\nContent-Type:application/ssml+xml\r\nPath:ssml\r\n\r\n" + ssml);
            ByteArrayOutputStream audio = new ByteArrayOutputStream();
            while (true) {
                WsClient.Frame f = ws.read();
                if (f.opcode == WsClient.CLOSE) throw new IOException("Voice service closed the connection early");
                if (f.opcode == WsClient.TEXT) {
                    if (f.text().contains("Path:turn.end")) break;
                } else if (f.opcode == WsClient.BINARY && f.data.length >= 2) {
                    int headerLen = ((f.data[0] & 255) << 8) | (f.data[1] & 255);
                    if (2 + headerLen > f.data.length) continue;
                    String headers = new String(f.data, 2, headerLen, Js.UTF8);
                    if (headers.contains("Path:audio")) audio.write(f.data, 2 + headerLen, f.data.length - 2 - headerLen);
                }
            }
            return audio.toByteArray();
        } finally {
            ws.close();
        }
    }

    // ---------------------------------------------------------------- voice list
    public JSONObject listVoices() {
        JSONObject cached = voiceCache;
        if (cached != null) return cached;
        JSONArray all = new JSONArray();
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(VOICES_URL).openConnection();
            c.setConnectTimeout(8000);
            c.setReadTimeout(8000);
            c.setRequestProperty("User-Agent", UA);
            all = new JSONArray(Js.readText(c.getInputStream()));
        } catch (Exception e) {
            env.log("Voice list unavailable: " + e.getMessage());
        }
        Set<String> available = new HashSet<>();
        for (int i = 0; i < all.length(); i++) available.add(all.optJSONObject(i).optString("ShortName"));
        List<JSONObject> featured = new ArrayList<>();
        Set<String> featuredIds = new HashSet<>();
        for (String[] v : FEATURED) {
            featuredIds.add(v[0]);
            if (all.length() == 0 || available.contains(v[0]) || v[0].startsWith("en-GB")) // the British ones still work, though Microsoft no longer lists them
                 featured.add(Js.o("id", v[0], "label", v[1]));
        }
        List<JSONObject> others = new ArrayList<>();
        for (int i = 0; i < all.length(); i++) {
            JSONObject v = all.optJSONObject(i);
            String id = v.optString("ShortName"), loc = v.optString("Locale");
            if (!loc.startsWith("en-") || featuredIds.contains(id)) continue;
            String[] parts = id.replaceAll("Neural$", "").split("-");
            others.add(Js.o("id", id, "label", parts[parts.length - 1] + " – " + loc + " " + v.optString("Gender").toLowerCase(Locale.ROOT)));
        }
        JSONObject out = Js.o("featured", Js.arr(featured), "others", Js.arr(others));
        if (all.length() > 0) voiceCache = out;
        return out;
    }

    /** Sec-MS-GEC v2: "&lt;CS64 checksum&gt;-&lt;SHA-256&gt;" of Edge's copyright line followed by the v1 input. */
    static final class SecMsGec {
        private static final String EDGE_COPYRIGHT = "Copyright (C) Microsoft Corporation. All rights reserved.";
        private static final int[] SWAP_FIRST = {0xEF0569FB, 0x76F50F34, 0xC3EFEA97};
        private static final int[] SWAP_SECOND = {0xC31713DB, 0x1881CE3C, 0x35BD1EC9};
        private static final int[] MIX_FIRST = {0xCF98B111, 0x87085B9F, 0x12CEB96D, 0x257E1D83};
        private static final int[] MIX_SECOND = {0xA27416F5, 0xD38396FF, 0x7C932B89, 0xBFA49F69};

        static String hashV2(String ticksAndToken) {
            try {
                byte[] message = (EDGE_COPYRIGHT + ticksAndToken).getBytes(Js.UTF8);
                byte[] digest = MessageDigest.getInstance("SHA-256").digest(message);
                return Js.hex(cs64(message, digest)).toUpperCase(Locale.ROOT) + "-" + Js.hex(digest).toUpperCase(Locale.ROOT);
            } catch (Exception e) {
                throw new IllegalStateException(e);
            }
        }

        private static int le32(byte[] b, int off) {
            return (b[off] & 255) | ((b[off + 1] & 255) << 8) | ((b[off + 2] & 255) << 16) | ((b[off + 3] & 255) << 24);
        }

        private static void putLe32(byte[] b, int off, int v) {
            b[off] = (byte) v; b[off + 1] = (byte) (v >>> 8); b[off + 2] = (byte) (v >>> 16); b[off + 3] = (byte) (v >>> 24);
        }

        static byte[] cs64(byte[] message, byte[] digest) {
            int firstKey = le32(digest, 0) | 1;
            int secondKey = le32(digest, 4) | 1;
            byte[] padded = Arrays.copyOf(message, (message.length + 7) / 8 * 8);
            int swapSum = 0, lastSwap = 0, mix = 0, mixSum = 0;
            for (int off = 0; off < padded.length; off += 8) {
                int firstWord = le32(padded, off);
                int secondWord = le32(padded, off + 4);
                int firstSwap = swapTerm(firstWord, firstKey, SWAP_FIRST);
                lastSwap = swapTerm(secondWord, secondKey, SWAP_SECOND);
                swapSum = swapSum + firstSwap + lastSwap;
                mix = swapAndMultiply((mix + firstWord) * firstKey, MIX_FIRST);
                mixSum += mix;
                mix = swapAndMultiply((mix + secondWord) * secondKey, MIX_SECOND);
                mixSum += mix;
            }
            byte[] out = new byte[8];
            putLe32(out, 0, lastSwap ^ mix);
            putLe32(out, 4, swapSum ^ mixSum);
            return out;
        }

        private static int swapHalves(int v) {
            return (v << 16) | (v >>> 16);
        }

        private static int swapTerm(int word, int key, int[] m) {
            int sum = word * key + swapHalves(word) * m[0];
            int product = swapHalves(sum) * m[1];
            return swapHalves(product) * m[2] + product;
        }

        private static int swapAndMultiply(int value, int[] ms) {
            for (int m : ms) value = swapHalves(value) * m;
            return value;
        }
    }
}
