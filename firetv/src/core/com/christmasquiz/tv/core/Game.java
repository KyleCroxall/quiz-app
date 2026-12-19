package com.christmasquiz.tv.core;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.Enumeration;
import java.util.HashSet;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Random;
import java.util.Set;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;

/**
 * The quiz game: a line-by-line port of the laptop version's server.js.
 * Everything runs on one thread (like Node), so no locking is needed inside.
 */
public final class Game {
    private static final String LETTERS = "ABCDEF";
    private static final Pattern OF_THE_ABOVE = Pattern.compile("of the above", Pattern.CASE_INSENSITIVE);

    final ScheduledExecutorService exec = Executors.newSingleThreadScheduledExecutor();
    private final Env env;
    private Weather weather;
    private Fame fame;
    private boolean fameDone;
    void resetFame() { fame.reset(); broadcast(); }
    public void startWeather() { weather.setPlace(str("weatherPlace")); }
    private final Packs packs;
    private final Tts tts;
    private final Songs songs;
    private final Pictures pictures;
    private final int port;
    private final File settingsFile, usedFile;
    private final Random rnd = new Random();
    private final SecureRandom secure = new SecureRandom();

    static JSONObject defaults() {
        return Js.o(
            "title", "The Great Christmas Quiz",
            "hallOfFame", true,     // show the podium of most wins this Christmas in the lobby
            "chat", true,           // phones can send messages and stickers to the TV between questions
            "weatherPlace", "Scunthorpe", // town for the weather in the lobby ("" = don't show it)
            "theme", "classic",
            "headingFont", "Mountains of Christmas",
            "bodyFont", "Nunito",
            "tvScale", 1,
            "phoneScale", 1,
            "menuScale", 1,
            "controlsScale", 1,
            "adminPassword", "santa",
            "snow", true,
            "lights", true,
            "music", "carols",
            "musicVolume", 0.35,
            "voiceEnabled", true,
            "voice", "en-GB-RyanNeural",
            "voiceRate", "-5%",
            "readOptions", true,
            "readFacts", true,
            "banter", true,
            "timeLimit", 20,
            "questionCount", 20,
            "scoreboardEvery", 5,
            "autoAdvance", true,
            "scoring", "speed", // "speed": 500–1000 by speed + streak bonus; "simple": 1 point per right answer
            "speedBonus", true,
            "musicPacks", Js.arr(java.util.Arrays.asList("80s-music", "90s-music")), // the music quiz (its own Start button)
            "musicQuestionCount", 15,
            "clipSeconds", 5,          // music quiz: how much of each song is played
            "musicShowArtist", false,  // music quiz: show the artist next to each song title
            "picturePacks", Js.arr(java.util.Arrays.asList("actors-actresses", "musicians-singers", "sportspeople", "tv-personalities-presenters")), // the picture quiz
            "pictureQuestionCount", 15,
            "logoPacks", new JSONArray(Arrays.asList("food-drink", "shops-supermarkets", "tv-film-entertainment", "tech-apps", "cars-travel", "fashion-sport", "money-phones-services", "famous-brands")), // the logo quiz
            "logoQuestionCount", 15,
            "answerDuringReading", false,
            "selectedPacks", Js.arr(java.util.Arrays.asList("pub-quiz-classics", "christmas-crackers")),
            "lanHost", "");
    }

    private final JSONObject defaults = defaults();
    private JSONObject settings;
    private Set<String> usedIds = new LinkedHashSet<>();

    // ---------------------------------------------------------------- players & connections
    // ---------------------------------------------------------------- lobby chat
    private static final java.util.List<String> CHAT_STICKERS = java.util.Arrays.asList("🎅", "🎄", "😂", "🔥", "👏", "❄️", "🎁", "🦌", "🥳", "😱", "❤️", "⛄");
    private static final java.util.List<String> CHAT_PHASES = java.util.Arrays.asList("lobby", "scores", "final");
    // A family quiz on the telly: the worst words become a little tree.
    private static final java.util.regex.Pattern RUDE = java.util.regex.Pattern.compile(
        "[a-z]*(fuck|shit|cunt|bitch|bastard|wank|twat|bollock|whore|slag|nigg|fag)[a-z]*|\\b(dick|prick|piss|pissed|arse|arsehole|cock|tits)\\b",
        java.util.regex.Pattern.CASE_INSENSITIVE);
    private static String cleanChat(String text) {
        String t = (text == null ? "" : text).replaceAll("[\\u0000-\\u001f]", "").replaceAll("\\s+", " ").trim();
        if (t.codePointCount(0, t.length()) > 80) t = t.substring(0, t.offsetByCodePoints(0, 80));
        java.util.regex.Matcher m = RUDE.matcher(t);
        StringBuffer out = new StringBuffer();
        while (m.find()) m.appendReplacement(out, m.group().toLowerCase(Locale.ROOT).contains("scunthorpe") ? java.util.regex.Matcher.quoteReplacement(m.group()) : "🎄"); // (not the town!)
        m.appendTail(out);
        return out.toString();
    }

    static final class Player {
        long lastChat;
        String token, id, name, avatar;
        int score, streak, correctCount, lastGain;
        Integer answer;
        long answeredAt, joinedAt;
        Boolean lastCorrect;
        boolean connected;
    }

    static final class GQ {
        String id, pack, category, question, fact;
        List<String> options;
        int answer;
        Packs.Song song;   // music quiz
        Packs.Item picture; // picture quiz
        long clipWaitUntil; // music quiz: give up waiting for the clip at this time
    }

    private final Map<String, Player> players = new LinkedHashMap<>();
    private final Map<String, Set<Conn>> socketsByToken = new LinkedHashMap<>();
    private final Set<Conn> hosts = new LinkedHashSet<>();
    private final Set<Conn> lobbyless = new LinkedHashSet<>();

    // ---------------------------------------------------------------- game state
    private String phase = "lobby"; // lobby | intro | reading | answering | reveal | scores | final
    private List<GQ> questions = new ArrayList<>();
    private int qIndex = -1;
    private long openAt, shownAt, deadline;
    private int timeLimit = 20;
    private boolean paused;
    private long pausedAt, pausedRemaining;
    private ScheduledFuture<?> timer;
    private Runnable timerFn;
    private long timerAt;
    private int timerGen;
    private JSONObject reveal;
    private JSONObject speech; // { key, text, voice }
    private Set<String> speechDone = new HashSet<>();
    private String qrUrl = "", qrData = "";
    private String mode = "quiz"; // quiz | music | pictures
    private List<GQ> spares = new ArrayList<>(); // music/picture quiz: stand-ins for songs or pictures that can't be found

    public Game(Env env, Packs packs, Tts tts, int port) {
        this.env = env;
        this.packs = packs;
        this.tts = tts;
        this.songs = new Songs(env);
        songs.onFound(() -> post(() -> { if ("reading".equals(phase) || "lobby".equals(phase)) broadcast(); }));
        this.weather = new Weather(() -> post(() -> { if ("lobby".equals(phase)) broadcast(); }));
        this.pictures = new Pictures(env);
        pictures.onFound(() -> post(() -> { if ("reading".equals(phase) || "lobby".equals(phase)) broadcast(); }));
        this.port = port;
        File data = env.dataDir();
        data.mkdirs();
        settingsFile = new File(data, "settings.json");
        usedFile = new File(data, "used-questions.json");
        fame = new Fame(data);
        settings = Js.copy(defaults);
        try {
            JSONObject saved = Js.parseObject(Js.readText(settingsFile));
            for (Iterator<String> it = saved.keys(); it.hasNext(); ) { String k = it.next(); Js.put(settings, k, saved.opt(k)); }
            // 1.6.0 saved an empty town before anyone chose one: use the starting town instead, until one is typed in Settings.
            if (!saved.optBoolean("weatherChosen") && str("weatherPlace").isEmpty()) Js.put(settings, "weatherPlace", defaults.opt("weatherPlace"));
        } catch (Exception ignored) {}
        try {
            usedIds = new LinkedHashSet<>(Js.strings(new JSONArray(Js.readText(usedFile))));
        } catch (Exception ignored) {}
    }

    // ---------------------------------------------------------------- threading
    /** Runs fn on the game thread and waits for its result. */
    public <T> T call(Callable<T> fn) throws Exception {
        try {
            return exec.submit(fn).get(20, TimeUnit.SECONDS);
        } catch (java.util.concurrent.ExecutionException e) {
            Throwable c = e.getCause();
            throw c instanceof Exception ? (Exception) c : new Exception(c);
        }
    }

    public void post(Runnable fn) {
        exec.execute(() -> {
            try { fn.run(); } catch (Throwable t) { env.log("Game error: " + t); t.printStackTrace(); }
        });
    }

    private static long now() {
        return System.currentTimeMillis();
    }

    // ---------------------------------------------------------------- settings helpers
    private Object s(String k) { return settings.opt(k); }
    private boolean on(String k) { return Js.truthy(s(k)); }
    private String str(String k) { return Js.str(s(k)); }
    private List<String> selectedPacks() { return Js.strings(settings.optJSONArray("selectedPacks")); }
    private List<String> musicPacks() { JSONArray a = settings.optJSONArray("musicPacks"); return a == null ? new ArrayList<String>() : Js.strings(a); }
    /** When music packs are ticked, start finding their clips in the background so they're ready by game time. */
    public void prepareSelectedSongs() { songs.prepare(packs.songsOf(musicPacks())); songs.prepare(packs.songsOf(packs.musicPackIds())); } // ticked decades first, then the rest
    /** "Get them all ready" in Settings → Music quiz: every music pack. */
    public void prepareAllSongs() { songs.prepare(packs.songsOf(packs.musicPackIds())); }
    private List<String> picturePacks() { JSONArray a = settings.optJSONArray("picturePacks"); return a == null ? new ArrayList<String>() : Js.strings(a); }
    /** Find every photo in the background so they're ready by game time (ticked categories first). */
    public void prepareSelectedPictures() { pictures.prepare(packs.itemsOf(picturePacks())); pictures.prepare(packs.itemsOf(packs.picturePackIds())); }
    /** "Check them all" in Settings → Picture quiz. */
    public void prepareAllPictures() { pictures.prepare(packs.itemsOf(packs.picturePackIds())); }

    private void saveSettings() {
        try { Js.writeText(settingsFile, Js.pretty(settings)); } catch (Exception e) { env.log("Couldn't save settings: " + e); }
    }

    private void saveUsed() {
        try { Js.writeText(usedFile, Js.arr(usedIds).toString()); } catch (Exception e) { env.log("Couldn't save history: " + e); }
    }

    // ---------------------------------------------------------------- network
    public static List<JSONObject> lanAddresses() {
        List<JSONObject> out = new ArrayList<>();
        try {
            Enumeration<NetworkInterface> ifs = NetworkInterface.getNetworkInterfaces();
            while (ifs != null && ifs.hasMoreElements()) {
                NetworkInterface ni = ifs.nextElement();
                try { if (!ni.isUp() || ni.isLoopback()) continue; } catch (Exception e) { continue; }
                String name = ni.getDisplayName() != null ? ni.getDisplayName() : ni.getName();
                for (Enumeration<InetAddress> as = ni.getInetAddresses(); as.hasMoreElements(); ) {
                    InetAddress a = as.nextElement();
                    if (!(a instanceof Inet4Address) || a.isLoopbackAddress()) continue;
                    String addr = a.getHostAddress();
                    boolean virtual = Pattern.compile("vEthernet|VirtualBox|VMware|WSL|Hyper-V|Loopback|Docker|vbox|Tailscale|ZeroTier|tun|p2p|rmnet", Pattern.CASE_INSENSITIVE).matcher(name).find();
                    boolean privateNet = addr.matches("^(192\\.168\\.|10\\.|172\\.(1[6-9]|2\\d|3[01])\\.).*");
                    boolean wifi = Pattern.compile("wi-?fi|wlan|wireless|eth", Pattern.CASE_INSENSITIVE).matcher(name).find();
                    out.add(Js.o("name", name, "address", addr, "score", (virtual ? 0 : 2) + (privateNet ? 1 : 0) + (wifi ? 1 : 0)));
                }
            }
        } catch (Exception ignored) {}
        Collections.sort(out, new Comparator<JSONObject>() {
            @Override public int compare(JSONObject a, JSONObject b) { return b.optInt("score") - a.optInt("score"); }
        });
        return out;
    }

    public String joinUrl() {
        String host = str("lanHost");
        if (host.isEmpty()) {
            List<JSONObject> a = lanAddresses();
            host = a.isEmpty() ? "localhost" : a.get(0).optString("address");
        }
        return "http://" + host + (port == 80 ? "" : ":" + port) + "/play";
    }

    private String qrFor(String url) {
        if (!url.equals(qrUrl)) { qrUrl = url; qrData = Qr.dataUrl(url); }
        return qrData;
    }

    // ---------------------------------------------------------------- timers
    private void clearTimer() {
        if (timer != null) timer.cancel(false);
        timer = null;
        timerFn = null;
        timerGen++;
    }

    private void schedule(final Runnable fn, long ms) {
        clearTimer();
        timerFn = fn;
        timerAt = now() + ms;
        if (paused) { pausedRemaining = ms; return; }
        final int gen = timerGen;
        timer = exec.schedule(() -> {
            if (gen != timerGen) return;
            timer = null;
            Runnable f = timerFn;
            timerFn = null;
            if (f != null) {
                try { f.run(); } catch (Throwable t) { env.log("Game error: " + t); t.printStackTrace(); }
            }
        }, Math.max(0, ms), TimeUnit.MILLISECONDS);
    }

    // ---------------------------------------------------------------- helpers
    private List<Player> sortedPlayers() {
        List<Player> list = new ArrayList<>(players.values());
        Collections.sort(list, new Comparator<Player>() {
            @Override public int compare(Player a, Player b) {
                if (a.score != b.score) return b.score - a.score;
                return Long.compare(a.joinedAt, b.joinedAt);
            }
        });
        return list;
    }

    private int rankOf(Player p, List<Player> sorted) {
        // Joint ranks for equal scores.
        for (int i = 0; i < sorted.size(); i++) if (sorted.get(i).score == p.score) return i + 1;
        return 0;
    }

    private List<Player> connectedPlayers() {
        List<Player> out = new ArrayList<>();
        for (Player p : players.values()) if (p.connected) out.add(p);
        return out;
    }

    private GQ currentQ() {
        return qIndex >= 0 && qIndex < questions.size() ? questions.get(qIndex) : null;
    }

    private static String nameList(List<String> names) {
        if (names.size() <= 1) return names.isEmpty() ? "" : names.get(0);
        return Js.join(names.subList(0, names.size() - 1), ", ") + " and " + names.get(names.size() - 1);
    }

    private static List<String> names(List<Player> ps) {
        List<String> out = new ArrayList<>();
        for (Player p : ps) out.add(p.name);
        return out;
    }

    private <T> void shuffle(List<T> a) {
        Collections.shuffle(a, rnd);
    }

    private String randomHex(int bytes) {
        byte[] b = new byte[bytes];
        secure.nextBytes(b);
        return Js.hex(b);
    }

    private void setSpeech(String key, String text) {
        speech = text != null ? Js.o("key", key, "text", text, "voice", on("voiceEnabled")) : null;
        if (text != null && on("voiceEnabled")) tts.prefetch(text, str("voice"), str("voiceRate"));
    }

    private String questionSpeech(GQ q, int i, int total) {
        if (q.song != null) return "Song " + (i + 1) + (i + 1 == total ? ", the final song" : "") + ". [pause] Name that tune!";
        if (q.picture != null) {
            String word = !q.picture.domain.isEmpty() ? "Logo" : !q.picture.file.isEmpty() ? "Flag" : "Picture";
            StringBuilder p = new StringBuilder(word + " " + (i + 1) + (i + 1 == total ? ", the final " + word.toLowerCase(Locale.ROOT) : "") + ". " + q.category + ". [pause] " + q.question);
            if (on("readOptions")) {
                List<String> opts = new ArrayList<>();
                for (int k = 0; k < q.options.size(); k++) opts.add((k == q.options.size() - 1 ? "or " : "") + q.options.get(k));
                p.append(" [pause] Is it ").append(Js.join(opts, ", ")).append("?");
            }
            return p.toString();
        }
        StringBuilder s = new StringBuilder("Question " + (i + 1) + (i + 1 == total ? ", the final question" : "") + ". " + q.category + ". [pause] " + q.question);
        if (on("readOptions")) {
            List<String> opts = new ArrayList<>();
            for (int k = 0; k < q.options.size(); k++) opts.add((k == q.options.size() - 1 ? "or " : "") + LETTERS.charAt(k) + ": " + q.options.get(k));
            s.append(" [pause] Is it ").append(Js.join(opts, ". ")).append("?");
        }
        return s.toString();
    }

    private void prefetchQuestion(int i) {
        if (i >= 0 && i < questions.size() && on("voiceEnabled")) tts.prefetch(questionSpeech(questions.get(i), i, questions.size()), str("voice"), str("voiceRate"));
    }

    // ---------------------------------------------------------------- transitions
    // Keep True/False order and "All/None of the above" last; otherwise shuffle options.
    private GQ toGQ(Packs.Ref r) {
        boolean keepOrder = r.q.options.size() == 2;
        for (String o : r.q.options) if (OF_THE_ABOVE.matcher(o).find()) keepOrder = true;
        List<Integer> order = new ArrayList<>();
        for (int i = 0; i < r.q.options.size(); i++) order.add(i);
        if (!keepOrder) shuffle(order);
        GQ g = new GQ();
        g.id = r.id; g.pack = r.pack; g.category = r.q.category; g.question = r.q.question; g.fact = r.q.fact; g.song = r.q.song; g.picture = r.q.picture;
        g.options = new ArrayList<>();
        for (int i : order) g.options.add(r.q.options.get(i));
        g.answer = order.indexOf(r.q.answer);
        return g;
    }

    // The welcome speech. Kept short (the TV counts down to the first question while it's spoken), and made
    // ahead of time in the lobby so it starts the moment Start is pressed.
    private String introText(String m, int n) {
        if ("music".equals(m)) return "Welcome to the music quiz! " + n + " songs. Good luck!";
        if ("pictures".equals(m)) return "Welcome to the picture quiz! " + n + " pictures. Good luck!";
        if ("logos".equals(m)) return "Welcome to the logo quiz! " + n + " logos. Good luck!";
        return "Welcome to " + str("title") + "! " + n + " questions. Good luck!";
    }
    // "Get ready": the TV counts down 7, 6, 5… and the first question comes at zero (or as soon as the welcome finishes, if it runs over).
    private static final long INTRO_MS = 7000;
    private boolean introWaiting;
    private void introOver() {
        if (!"intro".equals(phase)) return;
        if (speechDone.contains("intro")) { nextQuestion(); return; }
        introWaiting = true;
        schedule(this::nextQuestion, 1500); // never hold the count at 1 for long
    }
    private String typeFor(String m) { return "music".equals(m) || "pictures".equals(m) || "logos".equals(m) ? m : "questions"; }
    private List<String> logoPacks() { JSONArray a = settings.optJSONArray("logoPacks"); return a == null ? new ArrayList<String>() : Js.strings(a); }
    private List<String> packsFor(String m) { return "music".equals(m) ? musicPacks() : "pictures".equals(m) ? picturePacks() : "logos".equals(m) ? logoPacks() : selectedPacks(); }
    private String countKeyFor(String m) { return "music".equals(m) ? "musicQuestionCount" : "pictures".equals(m) ? "pictureQuestionCount" : "logos".equals(m) ? "logoQuestionCount" : "questionCount"; }
    // Logos come straight from Brandfetch's logo service by web address (no look-up needed). A client ID is public by design.
    private static final String BRANDFETCH_CLIENT_ID = "1bxaogb2767dhfna26kc6r13h33178_QCpO";
    // Flags: the Commons image straight from Wikimedia, scaled for the TV.
    private static String fileUrl(String file) {
        try { file = java.net.URLEncoder.encode(file, "UTF-8").replace("+", "%20"); } catch (Exception ignored) {}
        return "https://commons.wikimedia.org/wiki/Special:FilePath/" + file + "?width=960";
    }
    private static String logoUrl(String domain) {
        try { domain = java.net.URLEncoder.encode(domain, "UTF-8"); } catch (Exception ignored) {}
        return "https://cdn.brandfetch.io/domain/" + domain + "/w/400/h/400/icon/fallback/404?c=" + BRANDFETCH_CLIENT_ID;
    }
    private List<String> idsFor(String m) {
        List<String> ids = new ArrayList<>();
        for (String id : packsFor(m)) { String t = packs.typeOf(id); if (typeFor(m).equals(t == null ? "questions" : t)) ids.add(id); }
        return ids;
    }
    private final Set<String> introsMade = new HashSet<>();
    /** Makes the three possible welcome speeches in the background, so Start is instant. */
    public void prefetchIntros() {
        if (!on("voiceEnabled")) return;
        for (String m : new String[]{"quiz", "music", "pictures", "logos"}) {
            int pool = packs.getQuestions(idsFor(m)).size();
            if (pool == 0) continue;
            String text = introText(m, Math.max(1, Math.min(Js.intOr(s(countKeyFor(m)), 20), pool)));
            if (introsMade.add(text + "|" + str("voice") + "|" + str("voiceRate"))) tts.prefetch(text, str("voice"), str("voiceRate"));
        }
    }

    // mode: "quiz" (the question packs), "music" ("Name that tune" with the music packs) or "pictures" ("Who is this?").
    private JSONObject startGame(String wantMode) {
        if (!"music".equals(wantMode) && !"pictures".equals(wantMode) && !"logos".equals(wantMode)) wantMode = "quiz";
        boolean music = "music".equals(wantMode), pics = "pictures".equals(wantMode) || "logos".equals(wantMode);
        List<Packs.Ref> pool = packs.getQuestions(idsFor(wantMode), on("musicShowArtist"));
        if (pool.isEmpty()) return Js.o("error", music ? "Tick at least one music pack in Settings → Music quiz first." : pics ? ("logos".equals(wantMode) ? "Pick at least one logo category first." : "Pick at least one picture category first.") : "Pick at least one question pack first.");
        shuffle(pool);
        Set<String> seen = new HashSet<>();
        List<Packs.Ref> unique = new ArrayList<>();
        for (Packs.Ref r : pool) {
            String k = (r.q.song != null ? r.q.song.artist + "|" + r.q.song.title : r.q.picture != null ? "pic|" + r.q.picture.name : r.q.question).toLowerCase(Locale.ROOT);
            if (r.q.song != null && songs.missing(r.q.song)) continue; // skip songs we know have no clip
            if (r.q.picture != null && !r.q.picture.direct() && pictures.missing(r.q.picture)) continue; // and pictures whose page has no free photo (any more)
            if (seen.add(k)) unique.add(r);
        }
        if (unique.isEmpty()) return Js.o("error", pics ? "None of those has a photo. Check the internet connection." : "None of those songs has a clip. Check the internet connection.");
        List<Packs.Ref> ordered = new ArrayList<>();
        for (Packs.Ref r : unique) if (!usedIds.contains(r.id)) ordered.add(r);
        for (Packs.Ref r : unique) if (usedIds.contains(r.id)) ordered.add(r);
        int count = Math.max(1, Math.min(Js.intOr(s(countKeyFor(wantMode)), 20), unique.size()));
        questions = new ArrayList<>();
        for (Packs.Ref r : ordered.subList(0, count)) questions.add(toGQ(r));
        spares = new ArrayList<>();
        if (music || pics) for (Packs.Ref r : ordered.subList(count, ordered.size())) spares.add(toGQ(r));
        // Look this game's clips up first, in playing order (ahead of any background look-ups).
        for (int i = questions.size() - 1; i >= 0; i--) if (questions.get(i).song != null) songs.resolve(questions.get(i).song, true);
        for (GQ g : questions) if (g.picture != null && !g.picture.direct()) pictures.resolve(g.picture, true);
        mode = wantMode;
        for (Player p : players.values()) { p.score = 0; p.streak = 0; p.correctCount = 0; p.answer = null; p.lastGain = 0; p.lastCorrect = null; }
        qIndex = -1;
        paused = false;
        speechDone = new HashSet<>();
        phase = "intro";
        fameDone = false;
        setSpeech("intro", introText(mode, questions.size()));
        prefetchQuestion(0);
        introWaiting = false;
        deadline = now() + INTRO_MS; // the TV counts down to this
        schedule(this::introOver, INTRO_MS);
        broadcast();
        return Js.o("ok", true);
    }

    private void nextQuestion() {
        clearTimer();
        qIndex++;
        if (qIndex >= questions.size()) { finish(); return; }
        GQ q = currentQ();
        usedIds.add(q.id);
        saveUsed();
        for (Player p : players.values()) { p.answer = null; p.answeredAt = 0; p.lastGain = 0; p.lastCorrect = null; }
        reveal = null;
        phase = "reading";
        shownAt = now();
        openAt = 0;
        timeLimit = Js.intOr(s("timeLimit"), 20);
        setSpeech("q" + qIndex, questionSpeech(q, qIndex, questions.size()));
        prefetchQuestion(qIndex + 1);
        int words = (q.question + " " + Js.join(q.options, " ")).trim().split("\\s+").length;
        schedule(this::openAnswers, Math.min(60000, 8000 + words * 500)); // fallback
        broadcast();
    }

    private void openAnswers() {
        clearTimer();
        if (!"reading".equals(phase)) return;
        GQ q = currentQ();
        if (q.song != null && songs.known(q.song) == null) {
            if (q.clipWaitUntil == 0) { q.clipWaitUntil = now() + 15000; songs.resolve(q.song, true); }
            boolean failed = songs.missing(q.song) || now() > q.clipWaitUntil;
            if (!failed) { schedule(this::openAnswers, 400); return; } // still looking it up
            if (!spares.isEmpty()) {
                GQ spare = spares.remove(0);
                songs.resolve(spare.song, true);
                questions.set(qIndex, spare);
                qIndex--;
                nextQuestion();
                return;
            }
            // No stand-in left: play it without a clip rather than stall the game.
        }
        if (q.picture != null && !q.picture.direct() && pictures.known(q.picture) == null) {
            if (q.clipWaitUntil == 0) { q.clipWaitUntil = now() + 15000; pictures.resolve(q.picture, true); }
            boolean failed = pictures.missing(q.picture) || now() > q.clipWaitUntil;
            if (!failed) { schedule(this::openAnswers, 400); return; } // still looking it up
            // No photo after all: swap in another one and ask that instead (the question number stays the same).
            if (!spares.isEmpty()) {
                GQ spare = spares.remove(0);
                if (spare.picture != null) pictures.resolve(spare.picture, true);
                questions.set(qIndex, spare);
                qIndex--;
                nextQuestion();
                return;
            }
        }
        phase = "answering";
        openAt = now();
        deadline = openAt + timeLimit * 1000L;
        schedule(this::revealAnswer, timeLimit * 1000L + 300);
        broadcast();
    }

    private boolean acceptingAnswers() {
        return "answering".equals(phase) || ("reading".equals(phase) && on("answerDuringReading"));
    }

    private void revealAnswer() {
        clearTimer();
        if (!"answering".equals(phase) && !"reading".equals(phase)) return;
        GQ q = currentQ();
        // Speed is judged from when the question appeared. With early answers allowed the
        // window is the reading time plus the answer time; otherwise just the answer time.
        boolean early = on("answerDuringReading");
        long start = early ? shownAt : openAt;
        double windowMs = (openAt != 0 ? openAt : now()) - start + timeLimit * 1000.0;
        int[] counts = new int[q.options.size()];
        List<Player> right = new ArrayList<>(), wrong = new ArrayList<>();
        for (Player p : players.values()) {
            if (p.answer == null) { p.streak = 0; p.lastCorrect = null; p.lastGain = 0; continue; }
            counts[p.answer]++;
            boolean ok = p.answer == q.answer;
            p.lastCorrect = ok;
            if (ok) {
                p.streak++;
                p.correctCount++;
                double remaining = Math.min(1, Math.max(0, 1 - (p.answeredAt - start) / windowMs));
                int gain = on("speedBonus") ? 500 + (int) Math.round(500 * remaining) : 1000;
                if (p.streak >= 3) gain += Math.min(250, (p.streak - 2) * 50);
                if ("simple".equals(str("scoring"))) gain = 1;
                p.lastGain = gain;
                p.score += gain;
                right.add(p);
            } else {
                p.streak = 0;
                p.lastGain = 0;
                wrong.add(p);
            }
        }
        Collections.sort(right, new Comparator<Player>() {
            @Override public int compare(Player a, Player b) { return Long.compare(a.answeredAt, b.answeredAt); }
        });
        JSONArray c = new JSONArray();
        for (int n : counts) c.put(n);
        reveal = Js.o("counts", c, "fastest", right.isEmpty() ? null : right.get(0).id);
        phase = "reveal";

        // Music: name the song and artist, and keep it short so the song can be heard playing on.
        StringBuilder text = new StringBuilder(q.song != null ? "It's " + q.song.title + ", by " + q.song.artist + "!" : q.picture != null ? "It's " + q.picture.name + "!" : "The answer is " + LETTERS.charAt(q.answer) + ": " + q.options.get(q.answer) + ".");
        if (on("banter")) {
            int total = right.size() + wrong.size();
            if (total > 1 && right.size() == total) text.append(" Everyone got that one, well done!");
            else if (total > 0 && right.isEmpty()) text.append(" Nobody got that one!");
            else if (right.size() == 1 && total > 2) text.append(" Only ").append(right.get(0).name).append(" got that right!");
            else if (right.size() > 1) text.append(" Fastest finger was ").append(right.get(0).name).append(".");
            Player hot = null;
            for (Player p : right) if (p.streak >= 3 && (hot == null || p.streak > hot.streak)) hot = p;
            if (hot != null) text.append(" ").append(hot.name).append(" is on fire, with ").append(hot.streak).append(" in a row!");
        }
        if (on("readFacts") && q.fact != null && !q.fact.isEmpty() && q.song == null) text.append(" [pause] ").append(q.fact);
        setSpeech("r" + qIndex, text.toString());
        if (on("autoAdvance")) schedule(this::afterReveal, on("voiceEnabled") ? 40000 : 9000);
        broadcast();
    }

    private void afterReveal() {
        clearTimer();
        boolean last = qIndex >= questions.size() - 1;
        int every = Js.intOr(s("scoreboardEvery"), 0);
        if (last) { finish(); return; }
        if (every > 0 && (qIndex + 1) % every == 0) { showScores(); return; }
        nextQuestion();
    }

    private void showScores() {
        clearTimer();
        phase = "scores";
        List<Player> list = sortedPlayers();
        StringBuilder text = new StringBuilder("Let's take a look at the scores after " + (qIndex + 1) + ("music".equals(mode) ? " songs." : "pictures".equals(mode) ? " pictures." : "logos".equals(mode) ? " logos." : " questions."));
        if (!list.isEmpty() && list.get(0).score > 0) {
            List<Player> leaders = new ArrayList<>();
            for (Player p : list) if (p.score == list.get(0).score) leaders.add(p);
            if (leaders.size() > 1) text.append(" It's neck and neck at the top between ").append(nameList(names(leaders))).append("!");
            else text.append(" ").append(leaders.get(0).name).append(" is in the lead with ").append(pts(list.get(0).score)).append(".");
        }
        setSpeech("s" + qIndex, text.toString());
        if (on("autoAdvance")) schedule(this::nextQuestion, on("voiceEnabled") ? 30000 : 9000);
        broadcast();
    }

    private void finish() {
        clearTimer();
        phase = "final";
        List<Player> list = sortedPlayers();
        StringBuilder text = new StringBuilder("That's the end of the quiz!");
        if (list.size() >= 3) text.append(" In third place, with ").append(pts(list.get(2).score)).append(", ").append(list.get(2).name)
                .append(". [pause] In second place, with ").append(pts(list.get(1).score)).append(", ").append(list.get(1).name).append(".");
        else if (list.size() == 2) text.append(" In second place, with ").append(pts(list.get(1).score)).append(", ").append(list.get(1).name).append(".");
        if (!list.isEmpty()) {
            List<Player> winners = new ArrayList<>();
            for (Player p : list) if (p.score == list.get(0).score) winners.add(p);
            if (winners.size() > 1) text.append(" [pause] And it's a tie! Our joint champions are ").append(nameList(names(winners))).append("!");
            else text.append(" [pause] And the winner of ").append(str("title")).append(", with ").append(pts(list.get(0).score)).append(", is ... ").append(list.get(0).name).append("!");
            // Count the game for the hall of fame (once), and cheer a winner who's won before.
            int n = fameDone ? 0 : fame.record(list);
            fameDone = true;
            if (n > 1 && winners.size() == 1) text.append(" That's ").append(n == 2 ? "two wins" : n + " wins").append(" this Christmas!");
        }
        text.append(" Merry Christmas everyone!");
        setSpeech("final", text.toString());
        broadcast();
    }

    private void backToLobby() {
        clearTimer();
        phase = "lobby";
        qIndex = -1;
        questions = new ArrayList<>();
        paused = false;
        speech = null;
        for (Player p : players.values()) p.answer = null;
        broadcast();
    }

    private void hostNext() {
        if (paused) resume();
        switch (phase) {
            case "lobby": startGame("quiz"); break;
            case "intro": nextQuestion(); break;
            case "reading": openAnswers(); break;
            case "answering": revealAnswer(); break;
            case "reveal": afterReveal(); break;
            case "scores": nextQuestion(); break;
            case "final": backToLobby(); break;
        }
    }

    private void pause() {
        if (paused || "lobby".equals(phase) || "final".equals(phase)) return;
        paused = true;
        pausedAt = now();
        if (timer != null) {
            timer.cancel(false);
            timer = null;
            timerGen++;
            pausedRemaining = Math.max(0, timerAt - now());
        }
        broadcast();
    }

    private void resume() {
        if (!paused) return;
        long shift = now() - pausedAt;
        paused = false;
        if ("answering".equals(phase) || "intro".equals(phase)) { deadline += shift; openAt += shift; }
        if ("answering".equals(phase) || "reading".equals(phase)) shownAt += shift;
        if (timerFn != null) schedule(timerFn, pausedRemaining);
        broadcast();
    }

    // Called when the TV finishes reading out something.
    private void speechFinished(String key) {
        if (speech == null || key == null || !key.equals(speech.optString("key")) || speechDone.contains(key)) return;
        speechDone.add(key);
        if (key.equals("intro") && "intro".equals(phase)) { if (introWaiting) schedule(this::nextQuestion, 300); }
        else if (key.equals("q" + qIndex) && "reading".equals(phase)) schedule(this::openAnswers, 400);
        else if (key.equals("r" + qIndex) && "reveal".equals(phase) && on("autoAdvance")) schedule(this::afterReveal, currentQ() != null && currentQ().song != null ? 9000 : 3500); // let the song play on a while
        else if (key.equals("s" + qIndex) && "scores".equals(phase) && on("autoAdvance")) schedule(this::nextQuestion, 3500);
    }

    // ---------------------------------------------------------------- views
    private JSONObject publicPlayer(Player p, boolean includeAnswer, List<Player> sorted) {
        JSONObject j = Js.o("id", p.id, "name", p.name, "avatar", p.avatar, "score", p.score, "streak", p.streak, "connected", p.connected,
                "answered", p.answer != null, "rank", rankOf(p, sorted), "correctCount", p.correctCount);
        if (includeAnswer) { Js.put(j, "answer", p.answer); Js.put(j, "correct", p.lastCorrect); Js.put(j, "gain", p.lastGain); }
        return j;
    }

    private boolean showQuestion() {
        return "reading".equals(phase) || "answering".equals(phase) || "reveal".equals(phase);
    }

    private JSONObject lookSettings() {
        return Js.o("title", s("title"), "theme", s("theme"), "headingFont", s("headingFont"), "bodyFont", s("bodyFont"),
                "phoneScale", s("phoneScale"), "snow", s("snow"), "lights", s("lights"),
                // Quick game settings on the phone join screen (changeable only before a game starts).
                "quick", Js.o("scoring", s("scoring"), "questionCount", s("questionCount"), "timeLimit", s("timeLimit"), "open", "lobby".equals(phase)));
    }

    private JSONObject questionView() {
        GQ q = currentQ();
        if (q == null || !showQuestion()) return null;
        JSONObject v = Js.o("index", qIndex, "total", questions.size(), "category", q.category, "text", q.question, "options", Js.arr(q.options), "pack", q.pack);
        if (q.song != null) {
            String clip = songs.known(q.song);
            JSONObject m = Js.o("clip", clip, "seconds", Js.intOr(s("clipSeconds"), 5), "looking", clip == null && !songs.missing(q.song));
            if ("reveal".equals(phase)) { Js.put(m, "title", q.song.title); Js.put(m, "artist", q.song.artist); Js.put(m, "year", q.song.year > 0 ? (Object) q.song.year : null); Js.put(m, "art", songs.art(q.song)); }
            Js.put(v, "music", m);
        }
        if (q.picture != null && !q.picture.file.isEmpty()) {
            JSONObject fv = Js.o("url", fileUrl(q.picture.file), "flag", true);
            if ("reveal".equals(phase)) { Js.put(fv, "name", q.picture.name); Js.put(fv, "credit", "Flag via Wikimedia Commons"); }
            Js.put(v, "picture", fv);
        } else if (q.picture != null && !q.picture.domain.isEmpty()) {
            JSONObject lv = Js.o("url", logoUrl(q.picture.domain), "logo", true);
            if (q.picture.crop != null) Js.put(lv, "crop", q.picture.crop);
            if ("reveal".equals(phase)) { Js.put(lv, "name", q.picture.name); Js.put(lv, "credit", "Logo via Brandfetch"); }
            Js.put(v, "picture", lv);
        } else if (q.picture != null) {
            // The photo, and once the answer is shown: who it is, a line about them from Wikipedia, and the photo's credit.
            JSONObject hit = pictures.known(q.picture);
            JSONObject pv = Js.o("url", hit == null ? null : hit.optString("url"), "looking", hit == null && !pictures.missing(q.picture));
            if ("reveal".equals(phase)) {
                Js.put(pv, "name", q.picture.name);
                Js.put(pv, "desc", hit == null ? "" : hit.optString("desc"));
                Js.put(pv, "credit", hit == null ? "" : hit.optString("credit"));
                Js.put(pv, "page", hit == null ? "" : hit.optString("page"));
            }
            Js.put(v, "picture", pv);
        }
        return v;
    }

    private JSONArray upcomingPictures() {
        JSONArray out = new JSONArray();
        if (!"pictures".equals(mode) && !"logos".equals(mode)) return out;
        for (int i = qIndex + 1; i < Math.min(questions.size(), qIndex + 3); i++) {
            GQ g = questions.get(i);
            if (g.picture != null && !g.picture.domain.isEmpty()) { out.put(logoUrl(g.picture.domain)); continue; }
            if (g.picture != null && !g.picture.file.isEmpty()) { out.put(fileUrl(g.picture.file)); continue; }
            JSONObject h = g.picture == null ? null : pictures.known(g.picture);
            if (h != null) out.put(h.optString("url"));
        }
        return out;
    }

    private JSONArray upcomingClips() {
        JSONArray out = new JSONArray();
        if (!"music".equals(mode)) return out;
        for (int i = qIndex + 1; i < Math.min(questions.size(), qIndex + 3); i++) {
            GQ g = questions.get(i);
            String u = g.song == null ? null : songs.known(g.song);
            if (u != null) out.put(u);
        }
        return out;
    }

    // The Wi-Fi network's name, checked at most every 15 seconds.
    private String wifiCache = ""; private long wifiAt;
    private String wifiName() {
        if (now() - wifiAt > 15000) { wifiAt = now(); try { wifiCache = env.wifiName(); } catch (Throwable t) { wifiCache = ""; } }
        return wifiCache;
    }

    private JSONObject hostView() {
        String url = joinUrl();
        boolean rev = "reveal".equals(phase);
        GQ q = currentQ();
        List<Player> sorted = sortedPlayers();
        JSONArray ps = new JSONArray();
        for (Player p : sorted) ps.put(publicPlayer(p, rev, sorted));
        return Js.o(
            "phase", phase, "paused", paused, "serverNow", now(),
            "settings", settings, "joinUrl", url, "qr", "lobby".equals(phase) ? qrFor(url) : "", "wifi", wifiName(), "weather", weather.current(), "fame", on("hallOfFame") && "lobby".equals(phase) ? fame.view() : null, // the QR picture only shows in the lobby
            "players", ps,
            "question", questionView(),
            "correct", rev && q != null ? (Object) q.answer : null,
            "fact", rev && q != null ? q.fact : "",
            "reveal", rev ? reveal : null,
            "deadline", deadline, "timeLimit", timeLimit,
            "speech", speech,
            "total", questions.size(), "mode", mode,
            // The next two songs' clips, so the TV can download them ahead and play without a pause.
            "upcomingClips", upcomingClips(),
            "upcomingPictures", upcomingPictures(),
            "usedCount", usedIds.size(),
            "packs", packs.summaries(),
            "songClips", songs.progress(packs.songsOf(packs.musicPackIds())),
            "picturesReady", pictures.progress(packs.itemsOf(packs.picturePackIds())));
    }

    private JSONObject playerView(Player p, List<Player> sorted) {
        boolean rev = "reveal".equals(phase);
        GQ q = currentQ();
        JSONObject you = publicPlayer(p, true, sorted);
        Js.put(you, "answer", p.answer);
        JSONArray board = null;
        if ("scores".equals(phase) || "final".equals(phase)) {
            board = new JSONArray();
            for (int i = 0; i < Math.min(10, sorted.size()); i++) board.put(publicPlayer(sorted.get(i), false, sorted));
        }
        return Js.o(
            "phase", phase, "paused", paused, "serverNow", now(),
            "look", lookSettings(),
            "canAnswer", acceptingAnswers() && !paused,
            "you", you,
            "playerCount", sorted.size(),
            "chat", on("chat") && CHAT_PHASES.contains(phase),
            "question", questionView(),
            "correct", rev && q != null ? (Object) q.answer : null,
            "fact", rev && q != null ? q.fact : "",
            "deadline", deadline, "timeLimit", timeLimit,
            "leaderboard", board);
    }

    private boolean broadcastQueued;

    /** Sends fresh state to everyone, once per batch of changes. Safe to call from any thread. */
    public void broadcast() {
        post(() -> {
            if (broadcastQueued) return;
            broadcastQueued = true;
            post(this::doBroadcast);
        });
    }

    private void doBroadcast() {
        broadcastQueued = false;
        String hv = Js.o("t", "ev", "e", "state", "d", hostView()).toString();
        for (Conn c : hosts) c.sendRaw(hv);
        List<Player> sorted = sortedPlayers();
        for (Map.Entry<String, Set<Conn>> e : socketsByToken.entrySet()) {
            Player p = players.get(e.getKey());
            if (p == null) continue;
            String pv = Js.o("t", "ev", "e", "state", "d", playerView(p, sorted)).toString();
            for (Conn c : e.getValue()) c.sendRaw(pv);
        }
        JSONObject look = lookSettings();
        for (Conn c : lobbyless) c.emit("look", look);
    }

    private void toHosts(String event, Object data) {
        for (Conn c : hosts) c.emit(event, data);
    }

    // ---------------------------------------------------------------- connections
    private void attach(Conn conn, String token) {
        conn.token = token;
        Set<Conn> set = socketsByToken.get(token);
        if (set == null) socketsByToken.put(token, set = new LinkedHashSet<>());
        set.add(conn);
        lobbyless.remove(conn);
        conn.lobbyless = false;
        Player p = players.get(token);
        p.connected = true;
    }

    private void checkAllAnswered() {
        List<Player> live = connectedPlayers();
        if (live.isEmpty()) return;
        for (Player x : live) if (x.answer == null) return;
        schedule(this::revealAnswer, 900);
    }

    /** Handles a message from a browser. Runs on the game thread. */
    public void handle(Conn conn, String event, Object rawData, Conn.Ack ack) {
        JSONObject d = rawData instanceof JSONObject ? (JSONObject) rawData : new JSONObject();
        switch (event) {
            case "host:hello": conn.host = true; hosts.add(conn); broadcast(); return;
            case "admin:login": {
                // Admin page on a phone: a simple password, then the same settings as the TV.
                String want = Js.str(settings.opt("adminPassword")).trim().toLowerCase(java.util.Locale.ROOT);
                String got = Js.str(d.opt("password")).trim().toLowerCase(java.util.Locale.ROOT);
                if (!want.isEmpty() && !want.equals(got)) { reply(ack, Js.o("ok", false)); return; }
                conn.host = true; conn.admin = true; hosts.add(conn);
                reply(ack, Js.o("ok", true));
                broadcast();
                return;
            }
            case "player:hello": lobbyless.add(conn); conn.lobbyless = true; conn.emit("look", lookSettings()); return;

            case "player:resume": {
                String token = Js.str(d.opt("token"));
                if (!token.isEmpty() && players.containsKey(token)) { attach(conn, token); broadcast(); reply(ack, Js.o("ok", true)); }
                else reply(ack, Js.o("ok", false));
                return;
            }
            case "player:join": {
                String name = Js.str(d.opt("name")).replaceAll("\\s+", " ").trim();
                if (name.length() > 16) name = name.substring(0, 16);
                if (name.isEmpty()) { reply(ack, Js.o("ok", false, "error", "Please enter a name")); return; }
                Set<String> taken = new HashSet<>();
                for (Player p : players.values()) taken.add(p.name.toLowerCase(Locale.ROOT));
                String finalName = name;
                int n = 2;
                while (taken.contains(finalName.toLowerCase(Locale.ROOT))) finalName = name + " " + n++;
                String token = randomHex(16);
                Player p = new Player();
                p.token = token; p.id = randomHex(4); p.name = finalName;
                String av = Js.truthy(d.opt("avatar")) ? Js.str(d.opt("avatar")) : "🎅";
                p.avatar = av.length() > 8 ? av.substring(0, 8) : av;
                p.connected = true; p.joinedAt = now();
                players.put(token, p);
                attach(conn, token);
                toHosts("fx", Js.o("type", "join", "name", finalName, "avatar", d.opt("avatar")));
                broadcast();
                reply(ack, Js.o("ok", true, "token", token));
                return;
            }
            case "player:update": {
                Player p = conn.token == null ? null : players.get(conn.token);
                if (p == null) return;
                if (Js.truthy(d.opt("avatar"))) { String av = Js.str(d.opt("avatar")); p.avatar = av.length() > 8 ? av.substring(0, 8) : av; }
                if (Js.truthy(d.opt("name"))) {
                    String nm = Js.str(d.opt("name")).replaceAll("\\s+", " ").trim();
                    if (nm.length() > 16) nm = nm.substring(0, 16);
                    if (!nm.isEmpty()) p.name = nm;
                }
                broadcast();
                return;
            }
            case "player:answer": {
                Player p = conn.token == null ? null : players.get(conn.token);
                GQ q = currentQ();
                Integer qi = Js.wholeNumber(d.opt("qIndex"));
                if (p == null || q == null || !acceptingAnswers() || paused || qi == null || qi != qIndex) { reply(ack, Js.o("ok", false)); return; }
                if (p.answer != null) { reply(ack, Js.o("ok", false)); return; }
                Integer choice = Js.wholeNumber(d.opt("choice"));
                if (choice == null || choice < 0 || choice >= q.options.size()) { reply(ack, Js.o("ok", false)); return; }
                p.answer = choice;
                p.answeredAt = now();
                reply(ack, Js.o("ok", true));
                toHosts("fx", Js.o("type", "answered", "id", p.id));
                checkAllAnswered();
                broadcast();
                return;
            }
            case "player:chat": {
                // Lobby chat: a short message or a sticker from a phone, shown on the TV. Only between questions (no shouting answers).
                Player p = conn.token == null ? null : players.get(conn.token);
                if (p == null) { reply(ack, Js.o("ok", false)); return; }
                if (!on("chat")) { reply(ack, Js.o("ok", false, "error", "Messages to the TV are turned off.")); return; }
                if (!CHAT_PHASES.contains(phase)) { reply(ack, Js.o("ok", false, "error", "You can send messages between questions.")); return; }
                if (now() - p.lastChat < 2500) { reply(ack, Js.o("ok", false, "error", "Slow down a little! 🎅")); return; }
                String t = cleanChat(Js.str(d.opt("text")));
                String s = Js.str(d.opt("sticker"));
                if (!CHAT_STICKERS.contains(s)) s = "";
                if (t.isEmpty() && s.isEmpty()) { reply(ack, Js.o("ok", false)); return; }
                p.lastChat = now();
                toHosts("fx", Js.o("type", "chat", "name", p.name, "avatar", p.avatar, "text", t, "sticker", s));
                reply(ack, Js.o("ok", true));
                return;
            }
            case "player:leave": {
                String token = conn.token;
                if (token != null) { players.remove(token); socketsByToken.remove(token); broadcast(); }
                return;
            }
            case "player:quickSettings": {
                // Quick settings from the phone join screen: only these, only valid values, only before a game starts.
                if (!"lobby".equals(phase)) { reply(ack, Js.o("ok", false, "error", "A game is running – change these once it finishes.")); return; }
                for (Iterator<String> it = d.keys(); it.hasNext(); ) {
                    String k = it.next();
                    Object v = d.opt(k);
                    java.util.List<Object> allowed = QUICK_SETTINGS.get(k);
                    if (allowed == null) continue;
                    for (Object a : allowed) {
                        boolean same = (a instanceof String) ? a.equals(v) : (v instanceof Number && ((Number) v).doubleValue() == ((Number) a).doubleValue());
                        if (same) { Js.put(settings, k, a); break; }
                    }
                }
                saveSettings();
                broadcast();
                reply(ack, Js.o("ok", true));
                return;
            }
        }

        // --- host controls
        if (!conn.host) return;
        switch (event) {
            case "host:start": reply(ack, startGame(Js.str(d.opt("mode")))); break;
            case "host:next": hostNext(); break;
            case "host:pause": if (paused) resume(); else pause(); break;
            case "host:end": backToLobby(); break;
            case "host:speechDone": speechFinished(Js.str(d.opt("key"))); break;
            case "host:kick": {
                String id = Js.str(d.opt("id"));
                for (Iterator<Map.Entry<String, Player>> it = players.entrySet().iterator(); it.hasNext(); ) {
                    Map.Entry<String, Player> e = it.next();
                    if (!e.getValue().id.equals(id)) continue;
                    it.remove();
                    Set<Conn> set = socketsByToken.remove(e.getKey());
                    if (set != null) for (Conn c : set) c.emit("kicked", null);
                }
                broadcast();
                break;
            }
            case "host:resetScores":
                if (adminLocked(conn)) break;
                for (Player p : players.values()) { p.score = 0; p.streak = 0; p.correctCount = 0; }
                broadcast();
                break;
            case "host:settings":
                for (Iterator<String> it = d.keys(); it.hasNext(); ) {
                    String k = it.next();
                    if (!defaults.has(k) || (adminLocked(conn) && LOCKED_IN_GAME.contains(k))) continue;
                    Js.put(settings, k, d.opt(k));
                }
                if (d.has("musicPacks")) prepareSelectedSongs();
                if (d.has("picturePacks")) prepareSelectedPictures();
                if (d.has("weatherPlace")) { Js.put(settings, "weatherChosen", true); weather.setPlace(str("weatherPlace")); }
                prefetchIntros();
                saveSettings();
                broadcast();
                break;
        }
    }

    /** Settings anyone can change from the phone join screen, and the values allowed. */
    private static final java.util.Map<String, java.util.List<Object>> QUICK_SETTINGS = new java.util.HashMap<>();
    static {
        QUICK_SETTINGS.put("scoring", java.util.Arrays.<Object>asList("speed", "simple"));
        QUICK_SETTINGS.put("questionCount", java.util.Arrays.<Object>asList(5, 10, 15, 20, 25, 30, 40, 50, 75, 100));
        QUICK_SETTINGS.put("timeLimit", java.util.Arrays.<Object>asList(10, 15, 20, 25, 30, 45, 60));
    }

    /** "1 point" or "N points", for the spoken scores. */
    private static String pts(int n) { return n == 1 ? "1 point" : n + " points"; }

    /** Settings the phone admin page can't change while a game is running (the look and music are fine). */
    private static final java.util.List<String> LOCKED_IN_GAME = java.util.Arrays.asList("selectedPacks", "questionCount", "lanHost", "adminPassword", "musicPacks", "musicQuestionCount", "picturePacks", "pictureQuestionCount", "logoPacks", "logoQuestionCount");
    private boolean adminLocked(Conn conn) { return conn.admin && !"lobby".equals(phase); }

    private static void reply(Conn.Ack ack, Object payload) {
        if (ack != null) ack.reply(payload);
    }

    /** A browser went away. Runs on the game thread. */
    public void disconnected(Conn conn) {
        hosts.remove(conn);
        lobbyless.remove(conn);
        String token = conn.token;
        if (token == null) return;
        Set<Conn> set = socketsByToken.get(token);
        if (set != null) set.remove(conn);
        if (set != null && set.isEmpty()) {
            Player p = players.get(token);
            if (p != null) p.connected = false;
            // Last remaining answer may now complete the round.
            if (acceptingAnswers()) checkAllAnswered();
            broadcast();
        }
    }

    // ---------------------------------------------------------------- used by the HTTP API (game thread)
    JSONObject network() {
        return Js.o("addresses", Js.arr(lanAddresses()), "port", port, "joinUrl", joinUrl());
    }

    void packDeleted(String id) {
        List<String> sel = selectedPacks();
        sel.remove(id);
        Js.put(settings, "selectedPacks", Js.arr(sel));
        List<String> ms = musicPacks();
        ms.remove(id);
        Js.put(settings, "musicPacks", Js.arr(ms));
        List<String> pp = picturePacks();
        pp.remove(id);
        Js.put(settings, "picturePacks", Js.arr(pp));
        List<String> lp = logoPacks();
        lp.remove(id);
        Js.put(settings, "logoPacks", Js.arr(lp));
        saveSettings();
        broadcast();
    }

    void resetUsed() {
        usedIds = new LinkedHashSet<>();
        saveUsed();
        broadcast();
    }

    String voice() { return str("voice"); }
    String voiceRate() { return str("voiceRate"); }
}
