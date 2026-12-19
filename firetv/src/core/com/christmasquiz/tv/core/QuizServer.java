package com.christmasquiz.tv.core;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URLDecoder;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.LinkedBlockingQueue;

import fi.iki.elonen.NanoHTTPD;
import fi.iki.elonen.NanoWSD;

/**
 * Serves the TV page, the phone page and the quiz API, and carries the live game messages over WebSockets.
 * Browsers load /socket.io/socket.io.js, which here is a tiny stand-in with the same API as Socket.IO.
 */
public final class QuizServer extends NanoWSD {
    public static final int PORT = 3000;

    private final Env env;
    private final Packs packs;
    private final Tts tts;
    private final Game game;
    private final AppHooks hooks;

    private static final Map<String, String> MIME = new HashMap<>();
    static {
        String[][] m = {
            {"html", "text/html; charset=utf-8"}, {"js", "application/javascript; charset=utf-8"}, {"css", "text/css; charset=utf-8"},
            {"json", "application/json; charset=utf-8"}, {"csv", "text/csv; charset=utf-8"}, {"svg", "image/svg+xml"},
            {"png", "image/png"}, {"jpg", "image/jpeg"}, {"jpeg", "image/jpeg"}, {"gif", "image/gif"}, {"ico", "image/x-icon"},
            {"webp", "image/webp"}, {"mp3", "audio/mpeg"}, {"ogg", "audio/ogg"}, {"m4a", "audio/mp4"}, {"wav", "audio/wav"},
            {"aac", "audio/aac"}, {"flac", "audio/flac"}, {"woff2", "font/woff2"}, {"txt", "text/plain; charset=utf-8"},
        };
        for (String[] e : m) MIME.put(e[0], e[1]);
    }

    public QuizServer(Env env, AppHooks hooks) {
        super(PORT);
        this.env = env;
        this.hooks = hooks;
        this.packs = new Packs(env);
        packs.reload();
        this.tts = new Tts(env);
        this.game = new Game(env, packs, tts, PORT);
        game.post(game::prepareSelectedSongs);
        game.post(game::prepareSelectedPictures);
        game.post(game::prefetchIntros);
        game.post(game::startWeather);
    }

    public Game game() { return game; }

    public String joinUrl() {
        try { return game.call(game::joinUrl); } catch (Exception e) { return ""; }
    }

    /** Starts listening. Sockets idle for 35s are dropped (browsers ping every 10s). */
    public void startServer() throws IOException {
        start(35000, true);
        env.log("Quiz running. Phones join at " + joinUrl() + " · packs: " + packs.count());
    }

    // ---------------------------------------------------------------- HTTP
    private static String mimeFor(String path) {
        int dot = path.lastIndexOf('.');
        String m = dot >= 0 ? MIME.get(path.substring(dot + 1).toLowerCase(Locale.ROOT)) : null;
        return m != null ? m : "application/octet-stream";
    }

    private static Response json(Response.IStatus status, Object body) {
        Response r = newFixedLengthResponse(status, "application/json; charset=utf-8", body.toString());
        r.addHeader("Cache-Control", "no-store");
        return r;
    }

    private static Response json(Object body) {
        return json(Response.Status.OK, body);
    }

    private static boolean isLocal(IHTTPSession s) {
        String ip = s.getRemoteIpAddress();
        return ip != null && (ip.startsWith("127.") || ip.equals("::1") || ip.equals("0:0:0:0:0:0:0:1") || ip.startsWith("::ffff:127."));
    }

    private static String param(IHTTPSession s, String name) {
        List<String> v = s.getParameters().get(name);
        return v == null || v.isEmpty() ? null : v.get(0);
    }

    private static String body(IHTTPSession s) throws IOException {
        String len = s.getHeaders().get("content-length");
        int n = 0;
        try { n = Integer.parseInt(len == null ? "0" : len.trim()); } catch (NumberFormatException ignored) {}
        if (n <= 0) return "";
        if (n > 12 * 1024 * 1024) throw new IOException("Too large");
        byte[] buf = new byte[n];
        InputStream in = s.getInputStream();
        int off = 0;
        while (off < n) {
            int r = in.read(buf, off, n - off);
            if (r < 0) break;
            off += r;
        }
        return new String(buf, 0, off, Js.UTF8);
    }

    @Override
    protected Response serveHttp(IHTTPSession s) {
        try {
            return route(s);
        } catch (Exception e) {
            env.log("HTTP error " + s.getUri() + ": " + e);
            return json(Response.Status.INTERNAL_ERROR, Js.o("ok", false, "error", String.valueOf(e.getMessage())));
        }
    }

    private Response route(final IHTTPSession s) throws Exception {
        String uri = s.getUri();
        Method m = s.getMethod();

        if (uri.equals("/")) {
            Response r = newFixedLengthResponse(Response.Status.REDIRECT_SEE_OTHER, "text/plain", "");
            r.addHeader("Location", isLocal(s) ? "/host" : "/play");
            return r;
        }
        if (uri.equals("/host")) return hostPage(s);
        if (uri.equals("/play")) return asset(s, "web/play.html");
        if (uri.equals("/admin")) return adminPage();
        if (uri.equals("/import")) return asset(s, "web/firetv/import.html");

        if (uri.startsWith("/api/")) {
            switch (uri) {
                case "/api/tts": {
                    try {
                        String voice = param(s, "voice"), rate = param(s, "rate");
                        File f = tts.getSpeechFile(param(s, "text"), voice == null || voice.isEmpty() ? game.call(game::voice) : voice,
                                rate == null || rate.isEmpty() ? game.call(game::voiceRate) : rate);
                        Response r = newFixedLengthResponse(Response.Status.OK, "audio/mpeg", new FileInputStream(f), f.length());
                        r.addHeader("Cache-Control", "public, max-age=86400");
                        return r;
                    } catch (Exception e) {
                        return json(Response.Status.SERVICE_UNAVAILABLE, Js.o("error", String.valueOf(e.getMessage())));
                    }
                }
                case "/api/voices": return json(tts.listVoices());
                case "/api/music": return json(Js.arr(musicFiles()));
                case "/api/packs": return json(packs.summaries());
                case "/api/packs/import": {
                    JSONObject b = Js.parseObject(body(s));
                    try {
                        JSONObject r = packs.importText(Js.str(b.opt("filename")), Js.str(b.opt("content")));
                        game.broadcast();
                        Js.put(r, "ok", true);
                        return json(r);
                    } catch (IllegalArgumentException e) {
                        return json(Response.Status.BAD_REQUEST, Js.o("ok", false, "error", e.getMessage()));
                    }
                }
                case "/api/packs/reload": packs.reload(); game.broadcast(); return json(Js.o("ok", true));
                case "/api/songs/prepare": game.post(() -> { game.prepareAllSongs(); game.broadcast(); }); return json(Js.o("ok", true));
                case "/api/pictures/prepare": game.post(() -> { game.prepareAllPictures(); game.broadcast(); }); return json(Js.o("ok", true));
                case "/api/fame/reset": game.post(game::resetFame); return json(Js.o("ok", true));
                case "/api/used/reset": game.post(game::resetUsed); return json(Js.o("ok", true));
                case "/api/network": return json(game.call(game::network));
                case "/api/app": return json(hooks.appStatus());
                case "/api/app/check":
                    if (!isLocal(s)) return json(Response.Status.FORBIDDEN, Js.o("ok", false, "error", "Only the TV can do this"));
                    hooks.checkForUpdate();
                    return json(Js.o("ok", true));
                case "/api/app/update":
                    if (!isLocal(s)) return json(Response.Status.FORBIDDEN, Js.o("ok", false, "error", "Only the TV can do this"));
                    hooks.installUpdate();
                    return json(Js.o("ok", true));
            }
            if (uri.startsWith("/api/packs/") && m == Method.DELETE) {
                final String id = URLDecoder.decode(uri.substring("/api/packs/".length()), "UTF-8");
                try {
                    packs.remove(id);
                    game.post(() -> game.packDeleted(id));
                    return json(Js.o("ok", true));
                } catch (IllegalArgumentException e) {
                    return json(Response.Status.BAD_REQUEST, Js.o("ok", false, "error", e.getMessage()));
                }
            }
            return json(Response.Status.NOT_FOUND, Js.o("error", "Not found"));
        }

        if (uri.startsWith("/music/")) {
            String name = URLDecoder.decode(uri.substring(7), "UTF-8");
            File f = new File(env.musicDir(), name);
            if (name.contains("/") || name.contains("\\") || !f.isFile()) return notFound();
            return newFixedLengthResponse(Response.Status.OK, mimeFor(name), new FileInputStream(f), f.length());
        }

        if (uri.contains("..")) return notFound();
        return asset(s, "web" + uri);
    }

    private List<String> musicFiles() {
        List<String> out = new ArrayList<>();
        String[] names = env.musicDir().list();
        if (names == null) return out;
        Arrays.sort(names);
        for (String n : names) if (n.matches("(?i).*\\.(mp3|ogg|m4a|wav|aac|flac)$")) out.add(n);
        return out;
    }

    private static Response notFound() {
        return newFixedLengthResponse(Response.Status.NOT_FOUND, "text/plain", "Not found");
    }

    // The bundled page files only change when the app is updated (which restarts it), so browsers may keep them:
    // they check back each time ("no-cache") and get a quick "not changed" while this run of the app lasts.
    private final String assetTag = "\"" + Long.toString(System.currentTimeMillis(), 36) + "\"";

    private Response asset(IHTTPSession s, String path) {
        if (assetTag.equals(s.getHeaders().get("if-none-match"))) {
            Response r = newFixedLengthResponse(Response.Status.NOT_MODIFIED, mimeFor(path), "");
            r.addHeader("ETag", assetTag);
            r.addHeader("Cache-Control", "no-cache");
            return r;
        }
        try {
            InputStream in = env.openAsset(path);
            Response r = newChunkedResponse(Response.Status.OK, mimeFor(path), in);
            r.addHeader("ETag", assetTag);
            r.addHeader("Cache-Control", "no-cache");
            return r;
        } catch (IOException e) {
            return notFound();
        }
    }

    /** The phone admin page, with the Fire TV's wording for the settings. */
    private Response adminPage() throws IOException {
        String html = Js.readText(env.openAsset("web/admin.html"));
        html = html.replace("<script src=\"/js/look.js\"></script>", "<script src=\"/firetv/env.js\"></script>\n  <script src=\"/js/look.js\"></script>");
        Response r = newFixedLengthResponse(Response.Status.OK, "text/html; charset=utf-8", html);
        r.addHeader("Cache-Control", "no-cache");
        return r;
    }

    /** The TV page, plus the Fire TV extras: remote-control navigation and the App & updates tab. */
    private Response hostPage(IHTTPSession s) throws IOException {
        String html = Js.readText(env.openAsset("web/host.html"));
        html = html.replace("<script src=\"/js/look.js\"></script>", "<script src=\"/firetv/env.js\"></script>\n  <script src=\"/js/look.js\"></script>");
        html = html.replace("</head>", "  <link rel=\"stylesheet\" href=\"/firetv/tv.css\">\n</head>");
        html = html.replace("</body>", "  <script src=\"/firetv/remote.js\"></script>\n</body>");
        if ("1".equals(param(s, "tv"))) {
            // Lay the page out at 1920x1080 whatever the TV's pixel density.
            html = html.replace("content=\"width=device-width, initial-scale=1\"", "content=\"width=1920\"");
        }
        Response r = newFixedLengthResponse(Response.Status.OK, "text/html; charset=utf-8", html);
        r.addHeader("Cache-Control", "no-cache");
        return r;
    }

    // ---------------------------------------------------------------- WebSockets
    @Override
    protected WebSocket openWebSocket(IHTTPSession handshake) {
        return new Socket(handshake);
    }

    private static final String POISON = "\u0000close";

    private final class Socket extends WebSocket {
        private final LinkedBlockingQueue<String> outbox = new LinkedBlockingQueue<>();
        private final Conn conn = new Conn() {
            @Override public void sendRaw(String json) { if (open) outbox.offer(json); }
            @Override public void close() { try { Socket.this.close(WebSocketFrame.CloseCode.NormalClosure, "bye", false); } catch (Exception ignored) {} }
        };
        private volatile boolean open = true;

        Socket(IHTTPSession handshake) {
            super(handshake);
        }

        @Override
        protected void onOpen() {
            Thread writer = new Thread(() -> {
                try {
                    while (true) {
                        String msg = outbox.take();
                        if (msg == POISON) break;
                        try { send(msg); } catch (IOException e) { break; }
                    }
                } catch (InterruptedException ignored) {}
            }, "ws-writer");
            writer.setDaemon(true);
            writer.start();
        }

        @Override
        protected void onClose(WebSocketFrame.CloseCode code, String reason, boolean initiatedByRemote) {
            if (!open) return;
            open = false;
            outbox.offer(POISON);
            game.post(() -> game.disconnected(conn));
        }

        @Override
        protected void onMessage(WebSocketFrame frame) {
            final JSONObject m;
            try {
                m = Js.parseObject(frame.getTextPayload());
            } catch (Exception e) {
                return;
            }
            String t = m.optString("t");
            if (t.equals("ping")) { conn.sendRaw("{\"t\":\"pong\"}"); return; }
            if (!t.equals("ev")) return;
            final String event = m.optString("e");
            final Object data = m.opt("d");
            final Object id = m.opt("id");
            final Conn.Ack ack = Js.isNull(id) ? null : new Conn.Ack() {
                @Override public void reply(Object payload) { conn.sendRaw(Js.o("t", "ack", "id", id, "d", payload).toString()); }
            };
            game.post(() -> game.handle(conn, event, data, ack));
        }

        @Override
        protected void onPong(WebSocketFrame pong) {}

        @Override
        protected void onException(IOException exception) {
            onClose(WebSocketFrame.CloseCode.AbnormalClosure, "error", true);
        }
    }

}
