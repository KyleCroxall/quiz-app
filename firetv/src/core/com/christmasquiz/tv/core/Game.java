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
    private Lines lines;
    private int lineSeed = new java.util.Random().nextInt(1000);
    private String leaderId;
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
            "readChat", true,       // the quizmaster reads lobby messages out (one at a time, never a queue)
            "design", "classic",    // how the TV looks: "classic" or "village" (the snowy village)
            "hallOfFame", true,     // show the podium of most wins this Christmas in the lobby
            "pals", true,           // Christmas characters pop up on the phones, and an elf runs from phone to phone
            "palsReset", 0,         // when everyone's albums of friends were last emptied (each phone empties its own when this changes)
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
            "answerDuringReading", true,
            "selectedPacks", Js.arr(java.util.Arrays.asList("pub-quiz-local", "pub-quiz-warmup", "pub-quiz-tough", "christmas-crackers")),
            "ukMix", true,          // the easier, more British mix of 1.9.4 has been offered (see the constructor)
            "christmasPacks", true, // the three packs new in 1.9.0 have been offered (see the constructor)
            "toughPack", true,      // the harder pub quiz has been offered (see the constructor)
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
    static String cleanChat(String text) {
        String t = (text == null ? "" : text).replaceAll("[\\u0000-\\u001f]", "").replaceAll("[\\s\\p{Z}\\ufeff]+", " ").trim();
        if (t.codePointCount(0, t.length()) > 80) t = t.substring(0, t.offsetByCodePoints(0, 80));
        java.util.regex.Matcher m = RUDE.matcher(t);
        StringBuffer out = new StringBuffer();
        while (m.find()) m.appendReplacement(out, m.group().toLowerCase(Locale.ROOT).contains("scunthorpe") ? java.util.regex.Matcher.quoteReplacement(m.group()) : "🎄"); // (not the town!)
        m.appendTail(out);
        return out.toString();
    }

    static final class Player {
        long lastChat, lastThrow, lastDo, lastMagic, lastGold, lastMail;
        String token, id, name, avatar, house = "";
        int score, streak, correctCount, lastGain, catches, golds;
        List<JSONObject> inbox = new ArrayList<>(); // letters the postman has brought, newest first
        Integer answer;
        long answeredAt, joinedAt, leftAt;
        Boolean lastCorrect;
        boolean connected;
    }

    static final class GQ {
        String id, pack, category, question, fact;
        boolean gem, tell; // gem: an interesting fact. tell: the quizmaster reads it out this time
        List<String> options;
        int answer;
        Packs.Song song;   // music quiz
        Packs.Item picture; // picture quiz
        long clipWaitUntil; // music quiz: give up waiting for the clip at this time
    }

    final Map<String, Player> players = new LinkedHashMap<>();
    private final Map<String, Set<Conn>> socketsByToken = new LinkedHashMap<>();
    private final Set<Conn> hosts = new LinkedHashSet<>();
    private final Set<Conn> lobbyless = new LinkedHashSet<>();

    // ---------------------------------------------------------------- game state
    String phase = "lobby"; // lobby | intro | reading | answering | reveal | scores | final
    private List<GQ> questions = new ArrayList<>();
    private int qIndex = -1;
    long openAt, shownAt, deadline;
    int timeLimit = 20;
    boolean paused;
    private long pausedAt, pausedRemaining;
    private ScheduledFuture<?> timer;
    private Runnable timerFn;
    private long timerAt;
    private int timerGen;
    private JSONObject reveal;
    private JSONObject speech; // { key, text, voice }
    private Set<String> speechDone = new HashSet<>();
    private String qrUrl = "", qrData = "";
    private final Sketch sketch;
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
        this.sketch = new Sketch(this, env);
        File data = env.dataDir();
        data.mkdirs();
        settingsFile = new File(data, "settings.json");
        usedFile = new File(data, "used-questions.json");
        fame = new Fame(data);
        exec.scheduleAtFixedRate(() -> { try { if ("lobby".equals(phase) && elfId == 0) elfLoose(0); } catch (Exception ignored) {} }, 80, 80, TimeUnit.SECONDS);
        exec.scheduleWithFixedDelay(() -> { try { postRound(); } catch (Throwable t) { env.log("Post error: " + t); } }, 1000, 1000, TimeUnit.MILLISECONDS);
        lines = new Lines(env);
        settings = Js.copy(defaults);
        try {
            JSONObject saved = Js.parseObject(Js.readText(settingsFile));
            for (Iterator<String> it = saved.keys(); it.hasNext(); ) { String k = it.next(); Js.put(settings, k, saved.opt(k)); }
            // 1.6.0 saved an empty town before anyone chose one: use the starting town instead, until one is typed in Settings.
            if (!saved.optBoolean("weatherChosen") && str("weatherPlace").isEmpty()) Js.put(settings, "weatherPlace", defaults.opt("weatherPlace"));
            // Once only: anyone playing with the classics gets the harder pub quiz instead. The classics can be ticked again in Settings.
            if (!saved.optBoolean("toughPack") && Js.strings(saved.optJSONArray("selectedPacks")).contains("pub-quiz-classics")) {
                Set<String> ids = new LinkedHashSet<>();
                for (String id : Js.strings(saved.optJSONArray("selectedPacks"))) ids.add("pub-quiz-classics".equals(id) ? "pub-quiz-tough" : id);
                Js.put(settings, "selectedPacks", Js.arr(new ArrayList<>(ids)));
                saveSettings();
            }
            // Once only: 1.9.0's new packs are ticked, and phones can answer as soon as the question appears. Both can be changed in Settings.
            if (!saved.optBoolean("christmasPacks") && saved.optJSONArray("selectedPacks") != null) {
                Set<String> ids = new LinkedHashSet<>(Js.strings(settings.optJSONArray("selectedPacks")));
                ids.addAll(java.util.Arrays.asList("pub-quiz-brainteasers", "pub-quiz-warmup", "christmas-hard"));
                Js.put(settings, "selectedPacks", Js.arr(new ArrayList<>(ids)));
                Js.put(settings, "answerDuringReading", true);
                Js.put(settings, "christmasPacks", true);
                saveSettings();
            }
            // Once only: the hardest two packs are unticked and the British pub quiz pack ticked. They can be ticked again in Settings.
            if (!saved.optBoolean("ukMix") && saved.optJSONArray("selectedPacks") != null) {
                List<String> had = Js.strings(settings.optJSONArray("selectedPacks"));
                Set<String> ids = new LinkedHashSet<>();
                for (String id : had) if (id.startsWith("pub-quiz-")) ids.add("pub-quiz-local");
                for (String id : had) if (!"pub-quiz-brainteasers".equals(id)) ids.add("christmas-hard".equals(id) ? "christmas-crackers" : id);
                Js.put(settings, "selectedPacks", Js.arr(new ArrayList<>(ids)));
                Js.put(settings, "ukMix", true);
                saveSettings();
            }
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
    boolean on(String k) { return Js.truthy(s(k)); }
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
    void clearTimer() {
        if (timer != null) timer.cancel(false);
        timer = null;
        timerFn = null;
        timerGen++;
    }

    void schedule(final Runnable fn, long ms) {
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

    // A new game starts without anyone who left a while ago (a phone that has only gone to sleep keeps its place).
    private static final long GONE_MS = 10 * 60000;
    void dropGone() {
        for (Player p : new ArrayList<>(players.values())) if (!p.connected && now() - p.leftAt > GONE_MS) removePlayer(p.token);
    }
    // However somebody goes (leaving, kicked, long gone), their post is sorted out too.
    private void removePlayer(String token) { players.remove(token); socketsByToken.remove(token); postGone(token); }
    List<Player> connectedPlayers() {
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

    void setSpeech(String key, String text) {
        speech = text != null ? Js.o("key", key, "text", text, "voice", on("voiceEnabled")) : null;
        prefetchSpeech(text);
    }

    // Which line of each set comes next: moves on every question, and starts somewhere new each game. With jokes off it's always the plain one.
    private int turn(int i) { return on("banter") ? lineSeed + i : 0; }
    // For remarks that can't be made ahead: works through the whole list before any comes round again, even over several games.
    private final Map<String, Integer> said = new java.util.HashMap<>();
    private String quip(String key, Object... kv) {
        if (!on("banter")) return lines.say(key, 0, kv);
        Integer was = said.get(key);
        int n = (was == null ? rnd.nextInt(1000) : was) + 1;
        said.put(key, n);
        return lines.say(key, n, kv);
    }
    // The openers of the scoreboard and the finale have no names in them, so they can be made ahead after all.
    private void prefetchQuip(String key) {
        if (!said.containsKey(key)) said.put(key, rnd.nextInt(1000));
        prefetchSpeech(lines.say(key, on("banter") ? said.get(key) + 1 : 0));
    }

    private String questionSpeech(GQ q, int i, int total) {
        String at = i == 0 ? "first" : i + 1 == total ? "last" : "next";
        if (q.song != null) return lines.say(at + "Song", turn(i));
        // The category is only mentioned when it changes, sometimes with a remark.
        boolean fresh = i == 0 || !String.valueOf(q.category).equals(String.valueOf(questions.get(i - 1).category));
        int again = 0; // a different remark each time it comes round
        for (GQ x : questions.subList(0, i)) if (String.valueOf(q.category).equals(String.valueOf(x.category))) again++;
        String joke = fresh && on("banter") && turn(i) % 3 != 2 ? lines.topic(q.category, lineSeed + again) : "";
        String cat = !fresh ? "" : !joke.isEmpty() ? "~" + joke : Lines.plain(q.category) + ".";
        String opts = !on("readOptions") ? "" : q.options.size() == 2 ? Lines.plain(Lines.options(q.options)) + "?" : lines.say("options", turn(i), "opts", Lines.options(q.options));
        return Lines.join(lines.say(at, turn(i), "n", i + 1), cat, Lines.plain(q.question), opts);
    }

    /** The first thing said at the reveal. Known in advance, so it's made early and starts straight away. */
    private String answerSpeech(GQ q, int i) {
        if (q.song != null) return lines.say("song", turn(i), "title", q.song.title, "artist", q.song.artist);
        return lines.say("answer", turn(i), "a", (q.picture != null ? q.picture.name : q.options.get(q.answer)).replaceAll("[.!]+$", ""));
    }

    void prefetchSpeech(String text) {
        if (text == null || text.isEmpty() || !on("voiceEnabled")) return;
        for (String[] x : Lines.pieces(text, str("voiceRate"))) tts.prefetch(x[0], str("voice"), x[1]);
    }

    private void prefetchQuestion(int i) {
        if (i < 0 || i >= questions.size()) return;
        GQ q = questions.get(i);
        prefetchSpeech(Lines.join(questionSpeech(q, i, questions.size()), answerSpeech(q, i), on("readFacts") && q.tell ? Lines.plain(q.fact) : ""));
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
        g.id = r.id; g.pack = r.pack; g.category = r.q.category; g.question = r.q.question; g.fact = r.q.fact; g.gem = r.q.gem; g.song = r.q.song; g.picture = r.q.picture;
        g.options = new ArrayList<>();
        for (int i : order) g.options.add(r.q.options.get(i));
        g.answer = order.indexOf(r.q.answer);
        return g;
    }

    // The welcome speech. Kept short (the TV counts down to the first question while it's spoken), and made
    // ahead of time in the lobby so it starts the moment Start is pressed.
    private String introText(String m, int n) {
        String key = "music".equals(m) ? "welcomeMusic" : "pictures".equals(m) ? "welcomePictures" : "logos".equals(m) ? "welcomeLogos" : "mix".equals(m) ? "welcomeMix" : "welcomeQuiz";
        return "~" + lines.say(key, turn(0), "n", n, "title", str("title")).replaceFirst("\\b1 (question|song|picture|logo)s\\b", "1 $1");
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
    private static final String[] ROUNDS = {"quiz", "music", "pictures", "logos"};
    private static String kindOf(Packs.Song song, Packs.Item pic) { return song != null ? "music" : pic == null ? "quiz" : !pic.domain.isEmpty() ? "logos" : "pictures"; }
    // Party mix: take turns between the kinds (in a new random order each time round), so no kind crowds out the rest.
    private List<Packs.Ref> mixUp(List<Packs.Ref> list) {
        List<List<Packs.Ref>> by = new ArrayList<>();
        for (String k : ROUNDS) {
            List<Packs.Ref> l = new ArrayList<>();
            for (Packs.Ref r : list) if (kindOf(r.q.song, r.q.picture).equals(k)) l.add(r);
            by.add(new java.util.LinkedList<>(l));
        }
        List<Packs.Ref> out = new ArrayList<>();
        while (out.size() < list.size()) { shuffle(by); for (List<Packs.Ref> l : by) if (!l.isEmpty()) out.add(l.remove(0)); }
        return out;
    }
    private int standIns;
    private String askKey = "";
    /** A stand-in of the same kind, when a song or photo can't be found: one that's ready to show, if there is one. */
    private GQ takeSpare(String kind) {
        GQ any = null;
        for (GQ g : spares) {
            if (!kindOf(g.song, g.picture).equals(kind)) continue;
            if (any == null) any = g;
            if (g.song != null ? songs.known(g.song) != null : g.picture.direct() || pictures.known(g.picture) != null) { any = g; break; }
        }
        if (any == null) return null;
        spares.remove(any);
        standIns++; // so the TV asks the new question too
        return any;
    }
    private List<String> idsFor(String m) {
        List<String> ids = new ArrayList<>();
        if ("mix".equals(m)) { for (String k : ROUNDS) ids.addAll(idsFor(k)); return ids; } // party mix: a bit of everything that's ticked
        for (String id : packsFor(m)) { String t = packs.typeOf(id); if (typeFor(m).equals(t == null ? "questions" : t)) ids.add(id); }
        return ids;
    }
    private final Set<String> introsMade = new HashSet<>();
    /** Makes the three possible welcome speeches in the background, so Start is instant. */
    public void prefetchIntros() {
        if (!on("voiceEnabled")) return;
        for (String m : new String[]{"quiz", "music", "pictures", "logos", "mix"}) {
            int pool = packs.getQuestions(idsFor(m)).size();
            if (pool == 0) continue;
            String text = introText(m, Math.max(1, Math.min(Js.intOr(s(countKeyFor(m)), 20), pool)));
            if (introsMade.add(text + "|" + str("voice") + "|" + str("voiceRate"))) prefetchSpeech(text);
        }
    }

    // mode: "quiz" (the question packs), "music" ("Name that tune" with the music packs) or "pictures" ("Who is this?").
    private JSONObject startGame(String wantMode) {
        if (!"music".equals(wantMode) && !"pictures".equals(wantMode) && !"logos".equals(wantMode) && !"mix".equals(wantMode)) wantMode = "quiz";
        boolean music = "music".equals(wantMode), pics = "pictures".equals(wantMode) || "logos".equals(wantMode), mix = "mix".equals(wantMode);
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
        if (mix) ordered = mixUp(ordered);
        int count = Math.max(1, Math.min(Js.intOr(s(countKeyFor(wantMode)), 20), unique.size()));
        questions = new ArrayList<>();
        for (Packs.Ref r : ordered.subList(0, count)) questions.add(toGQ(r));
        // Now and then the quizmaster reads out a good fact: one or two in a game of twenty, never close together.
        int next = 1 + rnd.nextInt(3);
        for (int i = 0; i < questions.size(); i++) { GQ q = questions.get(i); q.tell = i >= next && q.gem && q.song == null; if (q.tell) next = i + 5 + rnd.nextInt(3); }
        spares = new ArrayList<>();
        if (music || pics || mix) for (Packs.Ref r : ordered.subList(count, ordered.size())) if (r.q.song != null || r.q.picture != null) spares.add(toGQ(r));
        // Look this game's clips up first, in playing order (ahead of any background look-ups).
        for (int i = questions.size() - 1; i >= 0; i--) if (questions.get(i).song != null) songs.resolve(questions.get(i).song, true);
        for (GQ g : questions) if (g.picture != null && !g.picture.direct()) pictures.resolve(g.picture, true);
        mode = wantMode;
        dropGone();
        lobbyOver();
        for (Player p : players.values()) { p.score = 0; p.streak = 0; p.correctCount = 0; p.catches = 0; p.answer = null; p.lastGain = 0; p.lastCorrect = null; }
        qIndex = -1;
        paused = false;
        speechDone = new HashSet<>();
        phase = "intro";
        fameDone = false;
        standIns = 0;
        leaderId = null;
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
        askKey = "q" + qIndex + (standIns > 0 ? "s" + standIns : "");
        setSpeech(askKey, questionSpeech(q, qIndex, questions.size()));
        prefetchQuestion(qIndex + 1);
        int every = Js.intOr(s("scoreboardEvery"), 0);
        if (players.size() > 1 && qIndex == questions.size() - 1) { prefetchQuip("end"); prefetchQuip("bye"); }
        else if (players.size() > 1 && every > 0 && (qIndex + 1) % every == 0) prefetchQuip("scores");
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
            GQ spare = takeSpare("music");
            if (spare != null) {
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
            GQ spare = takeSpare("pictures");
            if (spare != null) {
                if (!spare.picture.direct()) pictures.resolve(spare.picture, true);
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
        checkAllAnswered(); // everyone may have answered while it was being read out
        broadcast();
        if (nudge != null) nudge.cancel(false);
        if (on("banter") && q.song == null) nudge(qIndex);
    }

    // Something to say while people dither: teases the last one or two to answer.
    private ScheduledFuture<?> nudge;
    private void nudge(int at) {
        if (!"answering".equals(phase) || qIndex != at) return;
        long wait = openAt + Math.max(6000, timeLimit * 550L) - now(); // (a pause moves openAt on)
        if (paused || wait > 0) { nudge = exec.schedule(() -> nudge(at), Math.max(300, wait), TimeUnit.MILLISECONDS); return; }
        if (deadline - now() < 3500) return;
        List<Player> live = connectedPlayers(), left = new ArrayList<>();
        for (Player p : live) if (p.answer == null) left.add(p);
        String text = "";
        if (live.size() > 2 && left.size() == 1) text = quip("waiting", "name", left.get(0).name);
        else if (live.size() > 3 && left.size() == 2) text = quip("waitingTwo", "names", nameList(names(left)));
        else if (live.size() > 1 && left.size() == live.size()) text = quip("quiet");
        if (text.isEmpty()) return;
        setSpeech("n" + at, "~" + text);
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
        List<Player> before = sortedPlayers();
        Player leader = before.isEmpty() ? null : before.get(0); // before this question's points
        Map<Player, Integer> runs = new java.util.HashMap<>();
        for (Player p : players.values()) runs.put(p, p.streak);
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

        String text = answerSpeech(q, qIndex);
        if (on("banter")) for (String x : remarks(q, right, wrong, counts, leader, runs)) text = Lines.join(text, "~" + x);
        if (on("readFacts") && q.tell) text = Lines.join(text, Lines.plain(q.fact));
        setSpeech("r" + qIndex, text);
        if (on("autoAdvance")) schedule(this::afterReveal, on("voiceEnabled") ? 40000 : 9000);
        if (rnd.nextBoolean()) elfLoose(1500);
        broadcast();
    }

    // One remark about how the room did, and sometimes a second about somebody in particular.
    private List<String> remarks(GQ q, List<Player> right, List<Player> wrong, int[] counts, Player leader, Map<Player, Integer> runs) {
        int total = right.size() + wrong.size();
        List<String> out = new ArrayList<>();
        if (total == 0) return out;
        int room = Math.max(total, connectedPlayers().size()); // counts anyone who didn't answer in time
        if (room == 1) { out.add(quip(right.isEmpty() ? "soloWrong" : "soloRight")); return out; }
        int top = -1;
        for (int i = 0; i < counts.length; i++) if (i != q.answer && (top < 0 || counts[i] > counts[top])) top = i;
        if (right.size() == room) out.add(quip("everyone"));
        else if (right.isEmpty()) out.add(quip("nobody"));
        else if (right.size() == 1 && room > 2) out.add(quip("only", "name", right.get(0).name));
        else if (top >= 0 && counts[top] >= 2 && counts[top] >= right.size()) out.add(quip("fooled", "k", counts[top], "a", q.options.get(top)));
        else if (room > 2 && turn(qIndex) % 3 == 0) out.add(quip("split"));
        else out.add(quip("fastest", "name", right.get(0).name));
        Player hot = null, fell = null, late = null;
        for (Player p : right) {
            if (p.streak >= 3 && (hot == null || p.streak > hot.streak)) hot = p;
            if (late == null && openAt != 0 && p.answeredAt > deadline - 2000) late = p;
        }
        for (Player p : wrong) if (runs.get(p) >= 3 && (fell == null || runs.get(p) > runs.get(fell))) fell = p;
        if (fell != null) out.add(quip("broken", "name", fell.name, "k", runs.get(fell)));
        else if (hot != null && (hot.streak == 3 || hot.streak % 2 == 1)) out.add(quip("streak", "name", hot.name, "k", hot.streak));
        else if (late != null) out.add(quip("close", "name", late.name));
        else if (leader != null && leader.score > 0 && right.size() > 1 && wrong.contains(leader)) out.add(quip("leaderSlip", "name", leader.name));
        return out;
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
        String text = list.size() == 1 ? quip("soloScores", "name", list.get(0).name, "pts", pts(list.get(0).score)) : quip("scores");
        if (list.size() > 1 && list.get(0).score > 0) {
            List<Player> leaders = new ArrayList<>();
            for (Player p : list) if (p.score == list.get(0).score) leaders.add(p);
            Player top = leaders.get(0);
            boolean changed = leaderId != null && leaders.size() == 1 && !top.id.equals(leaderId);
            text = Lines.join(text, "~" + (leaders.size() > 1 ? quip("tie", "names", nameList(names(leaders)))
                    : quip(changed ? "newLead" : "lead", "name", top.name, "pts", pts(top.score))));
            leaderId = leaders.size() == 1 ? top.id : null;
            Player tail = list.get(list.size() - 1);
            if (on("banter") && list.size() > 2 && tail.connected && tail.score < list.get(list.size() - 2).score) text = Lines.join(text, "~" + quip("tail", "name", tail.name));
        }
        setSpeech("s" + qIndex, text);
        if (on("autoAdvance")) schedule(this::nextQuestion, on("voiceEnabled") ? 30000 : 9000);
        elfLoose(1200);
        broadcast();
    }

    void finish() {
        clearTimer();
        phase = "final";
        List<Player> list = sortedPlayers();
        List<Player> winners = list.isEmpty() ? list : level(list, list.get(0));
        // Count the game for the hall of fame (once), and cheer a winner who's won before.
        int n = fameDone || list.isEmpty() ? 0 : fame.record(list);
        fameDone = true;
        // The @ cues tell the TV when to show each place on the podium.
        String text = list.size() == 1 ? "@p1 ~" + place("soloEnd", list, 0) : Lines.join(quip("end"),
                list.size() > 2 && list.get(2).score < list.get(1).score ? "@p3 " + place("third", list, 2) : "",
                list.size() > 1 && winners.size() == 1 ? "@p2 " + place("second", list, 1) : "",
                winners.size() > 1 ? "@p1 ~" + quip("joint", "names", nameList(names(winners))) : list.isEmpty() ? "" : "@p1 ~" + place("winner", list, 0),
                n > 1 && winners.size() == 1 ? "~" + quip("again", "k", n) : "",
                "~" + quip("bye"));
        setSpeech("final", text);
        broadcast();
    }
    /** Everyone on the same score shares the place. */
    private static List<Player> level(List<Player> list, Player with) {
        List<Player> out = new ArrayList<>();
        for (Player p : list) if (p.score == with.score) out.add(p);
        return out;
    }
    private String place(String key, List<Player> list, int i) {
        return quip(key, "name", nameList(names(level(list, list.get(i)))), "pts", pts(list.get(i).score));
    }

    void backToLobby() {
        clearTimer();
        phase = "lobby";
        sketch.stop();
        qIndex = -1;
        questions = new ArrayList<>();
        paused = false;
        speech = null;
        for (Player p : players.values()) p.answer = null;
        lineSeed = new java.util.Random().nextInt(1000);
        prefetchIntros();
        broadcast();
    }

    /** Sketchy Santa takes over the TV and the phones. */
    void sketchBegins() {
        lobbyOver();
        phase = "sketch"; mode = "sketch"; qIndex = -1; questions = new ArrayList<>(); paused = false; speechDone = new HashSet<>(); fameDone = false; reveal = null; leaderId = null;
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
            case "sketch": sketch.next(); break;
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
        if ("answering".equals(phase) || "intro".equals(phase) || "sketch".equals(phase)) { deadline += shift; openAt += shift; }
        if ("answering".equals(phase) || "reading".equals(phase)) { shownAt += shift; for (Player p : players.values()) if (p.answer != null) p.answeredAt += shift; }
        if (timerFn != null) schedule(timerFn, pausedRemaining);
        broadcast();
    }

    // Called when the TV finishes reading out something.
    private void speechFinished(String key) {
        if (speech == null || key == null || !key.equals(speech.optString("key")) || speechDone.contains(key)) return;
        speechDone.add(key);
        if ("sketch".equals(phase)) { sketch.speechDone(key); return; }
        if (key.equals("intro") && "intro".equals(phase)) { if (introWaiting) schedule(this::nextQuestion, 300); }
        else if (key.equals(askKey) && "reading".equals(phase)) schedule(this::openAnswers, 250);
        else if (key.equals("r" + qIndex) && "reveal".equals(phase) && on("autoAdvance")) schedule(this::afterReveal, currentQ() != null && currentQ().song != null ? 6500 : on("voiceEnabled") ? 1200 : 3000); // let the song play on a while
        else if (key.equals("s" + qIndex) && "scores".equals(phase) && on("autoAdvance")) schedule(this::nextQuestion, on("voiceEnabled") ? 1800 : 3500);
    }

    // ---------------------------------------------------------------- views
    // ---------------------------------------------------------------- the runaway elf
    // Between questions an elf hops from phone to phone until somebody taps him. The TV hears how it went.
    // Catching him never changes the scores: there's a prize for it at the end instead.
    private static final List<String> ELF_PHASES = Arrays.asList("lobby", "reveal", "scores");
    private static final int ELF_STAYS = 2500;
    private int elfRuns, elfId; // elfId 0: he isn't on anybody's phone
    private String elfPlayer;
    private ScheduledFuture<?> elfTimer;
    private void elfLoose(long delay) {
        if (elfId != 0) return; // (already out: he carries on)
        if (elfTimer != null) elfTimer.cancel(false);
        if (on("pals")) elfTimer = exec.schedule(() -> elfHop(null, 0), delay, TimeUnit.MILLISECONDS);
    }
    private void elfHop(String from, int hops) {
        elfId = 0;
        List<Player> live = connectedPlayers();
        if (!ELF_PHASES.contains(phase) || paused || !on("pals") || live.isEmpty()) return;
        if (hops > Math.min(4, live.size())) { toHosts("fx", Js.o("type", "elf", "got", false)); return; }
        List<Player> others = new ArrayList<>();
        for (Player p : live) if (!p.id.equals(from)) others.add(p);
        if (others.isEmpty()) others = live;
        Player p = others.get(rnd.nextInt(others.size()));
        elfId = ++elfRuns; elfPlayer = p.id;
        Set<Conn> set = socketsByToken.get(p.token);
        if (set != null) for (Conn c : set) c.emit("fx", Js.o("type", "elf", "id", elfId, "ms", ELF_STAYS));
        elfTimer = exec.schedule(() -> elfHop(p.id, hops + 1), ELF_STAYS + 500, TimeUnit.MILLISECONDS); // (a little grace for a slow phone)
    }

    // ---------------------------------------------------------------- the village: houses, snowballs, magic and the post
    private static final Pattern HOUSE = Pattern.compile("[0-9]{1,2}(\\.[0-9]{1,2}){13}"); // (public/js/house.js knows what the numbers mean)
    private static String cleanHouse(Object h) { return h instanceof String && HOUSE.matcher((String) h).matches() ? (String) h : ""; }
    private static final String GAME_ON = "A game is on. Back in the lobby you can!";
    private static final long THROW_MS = 2000, DO_MS = 2500, SNOW_MS = 15000, GOLD_MS = 45000;
    private static final List<String> DOINGS = Arrays.asList("dance", "firework", "snow"), GOLD_PHASES = Arrays.asList("lobby", "scores", "reveal");
    private long lastSnow;
    private void toPhones(Player p, JSONObject fx) {
        Set<Conn> set = socketsByToken.get(p.token);
        if (set != null) for (Conn c : set) c.emit("fx", fx);
    }
    private void toEveryone(JSONObject fx) { toHosts("fx", fx); for (Player p : players.values()) toPhones(p, fx); }

    // The magic meter: everybody taps together, and when it's full the whole village goes off.
    private static final long MAGIC_TAP_MS = 350, MAGIC_REST_MS = 30000, METER_MS = 400;
    private int magicCount;
    private long magicTill, meterAt;
    private ScheduledFuture<?> meterTimer;
    private int magicTarget() { return 50 + 40 * connectedPlayers().size(); }
    private double magicV() { return Math.min(100, 100 * magicCount / magicTarget()) / 100.0; } // (rounded down: 1 really is full)
    private void sendMeter(boolean now) {
        if (meterTimer != null && !now) return; // (one is already on its way, and it'll have the newest number)
        stopMeter();
        long wait = now ? 0 : meterAt + METER_MS - now();
        if (wait > 0) meterTimer = exec.schedule(this::meterGo, wait, TimeUnit.MILLISECONDS); else meterGo();
    }
    private void meterGo() { meterTimer = null; meterAt = now(); toEveryone(Js.o("type", "meter", "v", magicV())); }
    private void stopMeter() { if (meterTimer != null) meterTimer.cancel(false); meterTimer = null; }

    // The post: a letter waits a while, then Postie Paula walks it to the house on the TV. Only when she's been does
    // the text go to the other phone, and an unsigned letter never says who sent it. The TV is never told either.
    private static final long LETTER_WAIT_MS = 9000, POST_GAP_MS = 2500, POST_LOST_MS = 45000, POST_KEEP_MS = 60000, MAIL_MS = 5000;
    private static final int MAIL_BAG = 3, INBOX = 12;
    private static final class Letter {
        String id, from, fromId, fromName, to, toId, toName, text, state = "waiting"; // waiting | out | delivered | returned
        boolean anon;
        long at, outAt, doneAt;
        boolean undelivered() { return "waiting".equals(state) || "out".equals(state); }
    }
    private final List<Letter> letters = new ArrayList<>(); // oldest first. Once read out, a letter lives in the recipient's inbox
    private long lastPost;
    private void postRound() {
        long now = now();
        boolean news = false, out = false, tv = false;
        for (Iterator<Letter> it = letters.iterator(); it.hasNext(); ) {
            Letter l = it.next();
            if ("out".equals(l.state) && now - l.outAt >= POST_LOST_MS) { l.state = "waiting"; news = true; } // (the TV was busy: try again)
            if (!l.undelivered() && now - l.doneAt >= POST_KEEP_MS) { it.remove(); news = true; }
            if ("out".equals(l.state)) out = true;
        }
        for (Conn c : hosts) if (!c.admin) tv = true; // (an admin phone has no street)
        if ("lobby".equals(phase) && !paused && tv && now - lastPost >= POST_GAP_MS && !out) for (Letter l : letters) {
            if (!"waiting".equals(l.state) || now - l.at < LETTER_WAIT_MS || !players.containsKey(l.to)) continue;
            l.state = "out"; l.outAt = now;
            toHosts("fx", Js.o("type", "post", "id", l.id, "to", l.toId, "name", l.toName));
            news = true;
            break;
        }
        if (news) broadcast();
    }
    private void posted(Object id) {
        for (Letter l : letters) {
            Player p = l.id.equals(id) && "out".equals(l.state) ? players.get(l.to) : null;
            if (p == null) continue;
            l.state = "delivered"; l.doneAt = lastPost = now();
            String from = l.anon ? "" : l.fromName, fromId = l.anon ? "" : l.fromId;
            p.inbox.add(0, Js.o("id", l.id, "from", from, "fromId", fromId, "text", l.text, "read", false));
            if (p.inbox.size() > INBOX) p.inbox.remove(INBOX);
            toPhones(p, Js.o("type", "mail", "id", l.id, "from", from, "fromId", fromId, "text", l.text));
            broadcast();
            return;
        }
    }
    // Somebody left: their own letters go with them, and letters to them go back to the sender.
    private void postGone(String token) {
        for (Iterator<Letter> it = letters.iterator(); it.hasNext(); ) {
            Letter l = it.next();
            if (l.from.equals(token)) it.remove();
            else if (l.to.equals(token) && l.undelivered()) { l.state = "returned"; l.doneAt = now(); }
        }
    }
    // A game is starting: the meter empties, and a letter on its way goes back in the bag until the next lobby.
    private void lobbyOver() {
        magicCount = 0; stopMeter();
        for (Letter l : letters) if ("out".equals(l.state)) l.state = "waiting";
    }
    private JSONObject postView(Player p) {
        JSONArray out = new JSONArray();
        for (Letter l : letters) if (l.from.equals(p.token)) out.put(Js.o("id", l.id, "to", l.toId, "name", l.toName, "state", l.state, "at", l.at));
        return Js.o("out", out, "in", Js.arr(p.inbox));
    }
    private Player playerById(Object id) { for (Player p : players.values()) if (p.id.equals(id)) return p; return null; }

    /** Things to do with the phone while the street is on the TV. */
    private void villager(Player p, String event, JSONObject d, Conn.Ack ack) {
        long now = now();
        boolean lobby = "lobby".equals(phase);
        switch (event) {
            case "player:house": {
                if (!lobby) { no(ack, GAME_ON); return; }
                String house = cleanHouse(d.opt("house"));
                if (house.isEmpty()) { no(ack, null); return; }
                p.house = house;
                reply(ack, Js.o("ok", true));
                broadcast();
                return;
            }
            case "player:throw": {
                // A snowball at somebody's house: the TV shows it fly, and it splats on their phone.
                if (!lobby) { no(ack, GAME_ON); return; }
                Player to = playerById(d.opt("to"));
                if (to == null || to == p) { no(ack, null); return; }
                if (!to.connected) { no(ack, to.name + " isn’t here just now."); return; }
                if (now - p.lastThrow < THROW_MS) { no(ack, "Still making the next snowball…"); return; }
                p.lastThrow = now;
                toHosts("fx", Js.o("type", "throw", "from", p.id, "to", to.id));
                toPhones(to, Js.o("type", "splat", "id", p.id, "name", p.name));
                reply(ack, Js.o("ok", true));
                return;
            }
            case "player:do": {
                if (!lobby) { no(ack, GAME_ON); return; }
                Object what = d.opt("what");
                if (!DOINGS.contains(what)) { no(ack, null); return; }
                if (now - p.lastDo < DO_MS) { no(ack, "Get your breath back first! 🎅"); return; }
                if ("snow".equals(what)) { if (now - lastSnow < SNOW_MS) { no(ack, "It’s still settling!"); return; } lastSnow = now; }
                p.lastDo = now;
                toHosts("fx", Js.o("type", "do", "id", p.id, "name", p.name, "what", what));
                reply(ack, Js.o("ok", true));
                return;
            }
            case "player:magic": {
                if (!lobby) { no(ack, GAME_ON); return; }
                Integer n = Js.wholeNumber(d.opt("n"));
                if (n == null || n < 1) { no(ack, null); return; }
                if (now < magicTill) { reply(ack, Js.o("ok", false, "wait", magicTill - now)); return; }
                if (now - p.lastMagic < MAGIC_TAP_MS) { no(ack, null); return; }
                p.lastMagic = now;
                magicCount += Math.min(n, 6);
                boolean full = magicCount >= magicTarget();
                if (full) { magicCount = 0; magicTill = now + MAGIC_REST_MS; toEveryone(Js.o("type", "magic", "name", p.name)); }
                sendMeter(full);
                reply(ack, Js.o("ok", true, "v", magicV()));
                return;
            }
            case "player:gold": {
                // A rare golden villager, caught on somebody's phone.
                String who = cleanChat(Js.str(d.opt("who")));
                if (who.codePointCount(0, who.length()) > 40) who = who.substring(0, who.offsetByCodePoints(0, 40)).trim();
                if (who.isEmpty() || !GOLD_PHASES.contains(phase) || now - p.lastGold < GOLD_MS) { no(ack, null); return; }
                p.lastGold = now;
                p.golds++;
                toHosts("fx", Js.o("type", "gold", "id", p.id, "name", p.name, "who", who));
                reply(ack, Js.o("ok", true, "golds", p.golds));
                broadcast();
                return;
            }
            case "player:mail": {
                if (!on("chat")) { no(ack, "Messages are turned off."); return; }
                if (!CHAT_PHASES.contains(phase)) { no(ack, "You can post letters between questions."); return; }
                Player to = playerById(d.opt("to"));
                String text = cleanChat(Js.str(d.opt("text")));
                if (to == null || to == p || text.isEmpty()) { no(ack, null); return; }
                if (now - p.lastMail < MAIL_MS) { no(ack, "Let the ink dry first! 🎅"); return; }
                int bag = 0;
                for (Letter l : letters) if (l.from.equals(p.token) && l.undelivered()) bag++;
                if (bag >= MAIL_BAG) { no(ack, "Postie Paula’s bag is full! Wait for one to arrive."); return; }
                p.lastMail = now;
                Letter l = new Letter();
                l.id = randomHex(6); l.from = p.token; l.fromId = p.id; l.fromName = p.name; l.to = to.token; l.toId = to.id; l.toName = to.name;
                l.text = text; l.anon = Js.truthy(d.opt("anon")); l.at = now;
                letters.add(l);
                reply(ack, Js.o("ok", true));
                broadcast();
                return;
            }
            case "player:mailRead":
                for (JSONObject l : p.inbox) if (l.opt("id").equals(d.opt("id"))) {
                    Js.put(l, "read", true);
                    reply(ack, Js.o("ok", true));
                    broadcast();
                    return;
                }
                no(ack, null);
        }
    }
    private static void no(Conn.Ack ack, String error) { reply(ack, error == null ? Js.o("ok", false) : Js.o("ok", false, "error", error)); }

    private JSONObject publicPlayer(Player p, boolean includeAnswer, List<Player> sorted) {
        JSONObject j = Js.o("id", p.id, "name", p.name, "avatar", p.avatar, "score", p.score, "streak", p.streak, "connected", p.connected,
                "answered", p.answer != null, "rank", rankOf(p, sorted), "correctCount", p.correctCount, "catches", p.catches,
                "house", p.house, "golds", p.golds);
        if (includeAnswer) { Js.put(j, "answer", p.answer); Js.put(j, "correct", p.lastCorrect); Js.put(j, "gain", p.lastGain); }
        return j;
    }

    private boolean showQuestion() {
        return "reading".equals(phase) || "answering".equals(phase) || "reveal".equals(phase);
    }

    private JSONObject lookSettings() {
        return Js.o("title", s("title"), "theme", s("theme"), "headingFont", s("headingFont"), "bodyFont", s("bodyFont"),
                "phoneScale", s("phoneScale"), "snow", s("snow"), "lights", s("lights"), "design", s("design"), "pals", on("pals"), "palsReset", s("palsReset"),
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
        if (!"pictures".equals(mode) && !"logos".equals(mode) && !"mix".equals(mode)) return out;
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
        if (!"music".equals(mode) && !"mix".equals(mode)) return out;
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
            "question", questionView(), "sketch", sketch.hostView(),
            "magic", magicV(),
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
        JSONArray others = null; // the rest of the street, to throw snowballs at and write to
        if (CHAT_PHASES.contains(phase)) {
            others = new JSONArray();
            for (Player x : players.values()) if (x != p) others.put(Js.o("id", x.id, "name", x.name, "avatar", x.avatar, "house", x.house, "connected", x.connected));
        }
        return Js.o(
            "phase", phase, "paused", paused, "serverNow", now(),
            "look", lookSettings(),
            "canAnswer", acceptingAnswers() && !paused,
            "you", you,
            "playerCount", sorted.size(),
            "chat", on("chat") && CHAT_PHASES.contains(phase),
            "question", questionView(), "sketch", sketch.playerView(p), "mode", mode,
            "magic", magicV(), "others", others, "post", postView(p),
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

    void toHosts(String event, Object data) {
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

    // Nobody left to wait for: on to the answer.
    private void checkAllAnswered() {
        if ("sketch".equals(phase)) { sketch.check(); return; }
        if (!acceptingAnswers()) return;
        List<Player> live = connectedPlayers();
        if (live.isEmpty()) return;
        for (Player x : live) if (x.answer == null) return;
        schedule(this::revealAnswer, 500);
    }

    // Fit to show and to say: no control characters or |, and no emoji cut in half (which would stop the TV talking).
    private static String cleanName(String s) {
        s = s.replaceAll("[|\\s\\u0000-\\u001f\\u007f]+", " ").trim();
        StringBuilder b = new StringBuilder();
        for (int i = 0, end = Math.min(16, s.length()), c; i < end; i += Character.charCount(c)) {
            c = s.codePointAt(i);
            if (i + Character.charCount(c) <= end && !(c >= 0xD800 && c <= 0xDFFF)) b.appendCodePoint(c);
        }
        return b.toString().trim();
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
                if (!token.isEmpty() && players.containsKey(token)) {
                    attach(conn, token);
                    Player p = players.get(token);
                    if (p.house.isEmpty()) p.house = cleanHouse(d.opt("house"));
                    broadcast();
                    reply(ack, Js.o("ok", true));
                } else reply(ack, Js.o("ok", false));
                return;
            }
            case "player:join": {
                String name = cleanName(Js.str(d.opt("name")));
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
                p.connected = true; p.joinedAt = now(); p.house = cleanHouse(d.opt("house"));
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
                    String nm = cleanName(Js.str(d.opt("name")));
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
            case "player:sketch": {
                Player p = conn.token == null ? null : players.get(conn.token);
                reply(ack, p == null ? Js.o("ok", false) : sketch.act(p, d));
                return;
            }
            case "player:elf": {
                Player p = conn.token == null ? null : players.get(conn.token);
                if (p == null || elfId == 0 || Js.intOr(d.opt("id"), -1) != elfId || !p.id.equals(elfPlayer)) { reply(ack, Js.o("ok", false)); return; }
                elfId = 0;
                if (elfTimer != null) elfTimer.cancel(false);
                p.catches++;
                toHosts("fx", Js.o("type", "elf", "got", true, "name", p.name, "avatar", p.avatar, "catches", p.catches));
                reply(ack, Js.o("ok", true, "catches", p.catches));
                broadcast();
                return;
            }
            case "player:house": case "player:throw": case "player:do": case "player:magic": case "player:gold": case "player:mail": case "player:mailRead": {
                Player p = conn.token == null ? null : players.get(conn.token);
                if (p == null) no(ack, null); else villager(p, event, d, ack);
                return;
            }
            case "player:leave": {
                String token = conn.token;
                if (token != null) { removePlayer(token); checkAllAnswered(); broadcast(); }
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
            case "host:start": reply(ack, "sketch".equals(Js.str(d.opt("mode"))) ? sketch.start() : startGame(Js.str(d.opt("mode")))); break;
            case "host:next": hostNext(); break;
            case "host:pause": if (paused) resume(); else pause(); break;
            case "host:end": backToLobby(); break;
            case "host:speechDone": speechFinished(Js.str(d.opt("key"))); break;
            case "host:posted": posted(d.opt("id")); break; // the postman on the TV has been
            case "host:kick": {
                String id = Js.str(d.opt("id"));
                Player p = playerById(id);
                if (p != null) {
                    Set<Conn> set = socketsByToken.get(p.token);
                    if (set != null) for (Conn c : set) c.emit("kicked", null);
                    removePlayer(p.token);
                }
                checkAllAnswered();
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
            if (p != null) { p.connected = false; p.leftAt = now(); }
            // Last remaining answer may now complete the round.
            checkAllAnswered();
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
