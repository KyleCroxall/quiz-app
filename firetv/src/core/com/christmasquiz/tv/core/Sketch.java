package com.christmasquiz.tv.core;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Random;
import java.util.Set;

/**
 * Sketchy Santa: everybody secretly draws something silly on their phone. One at a time the drawings go up on the TV,
 * everyone else makes up a title for it, and then they all vote for the one they think is real.
 * (lib/sketch.js is the same game for the laptop: keep the two in step.) Everything here runs on the game thread.
 */
final class Sketch {
    private static final int DRAW_S = 80, TITLE_S = 45, VOTE_S = 30, GRACE = 1500, MIN_PLAYERS = 3, REROLLS = 2;
    private static final int FOUND = 1000, DRAWN = 500, FOOLED = 500; // for spotting the real title, for each person who understood your drawing, for each person your fib caught
    private static final int MAX_NUMBERS = 8000, MAX_STROKES = 600;

    private static final class Hand { String prompt; JSONArray art = new JSONArray(); boolean done; int rerolls = REROLLS; }
    private static final class Option {
        final String text, by; final boolean real; // by: the player who made it up, or null for the elves
        Option(String text, boolean real, String by) { this.text = text; this.real = real; this.by = by; }
    }
    private static final class Round {
        String id, name, avatar, title; JSONArray art;
        final Map<String, String> fibs = new LinkedHashMap<>();
        final Map<String, Integer> votes = new LinkedHashMap<>();
        List<Option> options = new ArrayList<>();
        Map<String, Integer> gains = new LinkedHashMap<>();
    }

    private final Game g;
    private final Random rnd = new Random();
    private List<String> prompts = new ArrayList<>();
    private JSONObject lines = new JSONObject();
    private int said = rnd.nextInt(100);
    private List<String> used = new ArrayList<>();

    private String step; // draw | title | vote | fibs | truth, or null when nobody's playing
    private List<String> deck = new ArrayList<>();
    private Map<String, Hand> hands = new LinkedHashMap<>();
    private List<Round> rounds = new ArrayList<>();
    private int turn = -1;

    Sketch(Game g, Env env) {
        this.g = g;
        try {
            JSONObject j = Js.parseObject(Js.readText(env.openAsset("web/sketch.json")));
            prompts = Js.strings(j.optJSONArray("prompts")); lines = j.optJSONObject("lines");
        } catch (Exception e) { env.log("No sketch prompts: " + e); }
    }

    private String line(String key, int i) { JSONArray l = lines.optJSONArray(key); return l == null || l.length() == 0 ? "" : l.optString(Math.floorMod(i, l.length())); }
    private String say(String key, Object... kv) {
        String s = line(key, said++);
        for (int i = 0; i + 1 < kv.length; i += 2) s = s.replace("{" + kv[i] + "}", Lines.plain(String.valueOf(kv[i + 1])));
        return s;
    }
    private static String tidy(String t) {
        t = t.replace('|', ' ').replaceAll("\\s+", " ").replaceAll("[\\s.]+$", "").trim();
        if (t.isEmpty()) return t;
        int n = Character.charCount(t.codePointAt(0));
        return t.substring(0, n).toUpperCase(Locale.ROOT) + t.substring(n);
    }
    private static String norm(String t) { return t.toLowerCase(Locale.ROOT).replaceFirst("^(the|a|an) ", "").replaceAll("[^\\p{L}\\p{N}]", ""); }
    // A drawing: a list of strokes { c: colour, w: brush, p: [x, y, x, y, …] }, with everything on a 0–1000 square.
    private static JSONArray cleanArt(Object raw) {
        JSONArray out = new JSONArray();
        if (!(raw instanceof JSONArray)) return out;
        JSONArray in = (JSONArray) raw;
        int left = MAX_NUMBERS;
        for (int i = 0; i < Math.min(MAX_STROKES, in.length()) && left >= 2; i++) {
            JSONObject s = in.optJSONObject(i);
            JSONArray from = s == null ? null : s.optJSONArray("p");
            if (from == null) continue;
            int n = Math.min(left, from.length()) & ~1;
            if (n < 2) continue;
            JSONArray p = new JSONArray();
            for (int k = 0; k < n; k++) { double v = from.optDouble(k, 0); p.put(Double.isNaN(v) ? 0 : (int) Math.max(0, Math.min(1000, Math.round(v)))); }
            left -= n;
            out.put(Js.o("c", Math.max(0, Math.min(9, s.optInt("c", 0))), "w", Math.max(0, Math.min(3, s.optInt("w", 0))), "p", p));
        }
        return out;
    }

    private boolean on() { return "sketch".equals(g.phase) && step != null; }
    private Round round() { return rounds.get(turn); }
    private Game.Player byId(String id) { for (Game.Player p : g.players.values()) if (p.id.equals(id)) return p; return null; }
    private List<String> shuffled(List<String> l) { List<String> out = new ArrayList<>(l); Collections.shuffle(out, rnd); return out; }
    // New prompts every game until they've all been used.
    private String deal() {
        if (deck.isEmpty()) { used = new ArrayList<>(); deck = shuffled(prompts); }
        String p = deck.remove(deck.size() - 1); used.add(p); return p;
    }
    private void step(String name, int secs) {
        g.clearTimer();
        step = name;
        g.timeLimit = secs; g.deadline = System.currentTimeMillis() + secs * 1000L;
    }
    void stop() { step = null; }

    JSONObject start() {
        List<Game.Player> live = g.connectedPlayers();
        if (live.size() < MIN_PLAYERS || prompts.isEmpty()) return Js.o("error", line("few", 0));
        List<String> left = new ArrayList<>(prompts); left.removeAll(used);
        deck = shuffled(left); hands = new LinkedHashMap<>(); rounds = new ArrayList<>(); turn = -1;
        g.dropGone();
        for (Game.Player p : g.players.values()) { p.score = 0; p.streak = 0; p.correctCount = 0; p.catches = 0; p.answer = null; p.lastGain = 0; p.lastCorrect = null; }
        for (Game.Player p : live) { Hand h = new Hand(); h.prompt = deal(); hands.put(p.id, h); }
        g.sketchBegins();
        step("draw", DRAW_S);
        g.schedule(this::hang, DRAW_S * 1000L + GRACE);
        g.setSpeech("sk-start", "~" + say("start"));
        g.broadcast();
        return Js.o("ok", true);
    }
    // Time's up: every drawing with something on it goes on the wall, in a random order.
    private void hang() {
        for (Map.Entry<String, Hand> e : hands.entrySet()) {
            Game.Player p = byId(e.getKey()); Hand h = e.getValue();
            if (p == null || h.art.length() == 0) continue;
            Round r = new Round(); r.id = p.id; r.name = p.name; r.avatar = p.avatar; r.title = h.prompt; r.art = h.art;
            rounds.add(r);
        }
        Collections.shuffle(rounds, rnd);
        if (rounds.isEmpty()) { g.backToLobby(); return; }
        nextDrawing();
    }
    private void nextDrawing() {
        g.clearTimer();
        if (++turn >= rounds.size()) { step = null; g.finish(); return; }
        step("title", TITLE_S);
        g.schedule(this::openVote, TITLE_S * 1000L + GRACE);
        g.setSpeech("sk-t" + turn, "~" + say("title", "name", round().name));
        g.broadcast();
    }
    private void openVote() {
        Round r = round();
        r.options = new ArrayList<>();
        r.options.add(new Option(r.title, true, null));
        for (Map.Entry<String, String> f : r.fibs.entrySet()) r.options.add(new Option(f.getValue(), false, f.getKey()));
        // The elves make up a few more if there aren't enough to choose from.
        Set<String> taken = new HashSet<>();
        for (Option o : r.options) taken.add(norm(o.text));
        for (Round x : rounds) taken.add(norm(x.title));
        for (String p : shuffled(prompts)) { if (r.options.size() >= 4) break; if (!taken.contains(norm(p))) r.options.add(new Option(p, false, null)); }
        Collections.shuffle(r.options, rnd);
        step("vote", VOTE_S);
        g.schedule(this::showFibs, VOTE_S * 1000L + GRACE);
        List<String> talk = new ArrayList<>();
        talk.add("~" + say("vote"));
        for (Option o : r.options) talk.add(Lines.plain(o.text) + ".");
        g.setSpeech("sk-v" + turn, Lines.join(talk.toArray(new String[0])));
        g.prefetchSpeech("~" + line("truth", said).replace("{title}", Lines.plain(r.title)));
        g.broadcast();
    }
    private static List<String> votersFor(Round r, int i) {
        List<String> out = new ArrayList<>();
        for (Map.Entry<String, Integer> v : r.votes.entrySet()) if (v.getValue() == i) out.add(v.getKey());
        return out;
    }
    /** The fibs that caught somebody, fewest first. */
    private static List<Integer> caught(final Round r) {
        List<Integer> out = new ArrayList<>();
        for (int i = 0; i < r.options.size(); i++) if (!r.options.get(i).real && !votersFor(r, i).isEmpty()) out.add(i);
        Collections.sort(out, (a, b) -> votersFor(r, a).size() - votersFor(r, b).size());
        return out;
    }
    private static int realAt(Round r) { for (int i = 0; i < r.options.size(); i++) if (r.options.get(i).real) return i; return -1; }
    // First the fibs that caught somebody, one at a time on the TV, then the truth.
    private void showFibs() {
        int n = caught(round()).size();
        if (n == 0) { showTruth(); return; }
        step("fibs", 0);
        g.setSpeech("sk-f" + turn, null);
        g.schedule(this::showTruth, 900 + n * 2000L);
        g.broadcast();
    }
    private static void give(Round r, String id, int n) { if (n > 0 && id != null) r.gains.put(id, (r.gains.containsKey(id) ? r.gains.get(id) : 0) + n); }
    private void showTruth() {
        Round r = round();
        List<String> found = votersFor(r, realAt(r));
        step("truth", 0);
        r.gains = new LinkedHashMap<>();
        for (String id : found) { give(r, id, FOUND); Game.Player p = byId(id); if (p != null) p.correctCount++; }
        give(r, r.id, found.size() * DRAWN);
        for (int i = 0; i < r.options.size(); i++) give(r, r.options.get(i).by, votersFor(r, i).size() * FOOLED);
        for (Game.Player p : g.players.values()) { p.lastGain = r.gains.containsKey(p.id) ? r.gains.get(p.id) : 0; p.score += p.lastGain; }
        Game.Player who = null; int most = 0;
        for (int i : caught(r)) if (r.options.get(i).by != null) { who = byId(r.options.get(i).by); most = votersFor(r, i).size(); }
        String truthLine = "~" + say("truth", "title", r.title), more;
        if (!r.votes.isEmpty() && found.size() == r.votes.size()) more = "~" + say("all", "name", r.name);
        else if (who != null && most > 1) more = "~" + say("fooled", "who", who.name, "k", most);
        else if (!r.votes.isEmpty() && found.isEmpty()) more = "~" + say("none", "name", r.name);
        else more = "~" + say("some", "name", r.name);
        g.setSpeech("sk-r" + turn, Lines.join(truthLine, more));
        if (g.on("autoAdvance")) g.schedule(this::nextDrawing, 30000);
        g.broadcast();
    }

    // Everybody's in? Then there's no need to wait for the clock.
    private Set<String> waitingFor() {
        Set<String> out = new HashSet<>();
        for (Game.Player p : g.connectedPlayers()) {
            if ("draw".equals(step)) { Hand h = hands.get(p.id); if (h != null && !h.done) out.add(p.id); }
            else if (p.id.equals(round().id)) continue;
            else if ("title".equals(step) ? !round().fibs.containsKey(p.id) : "vote".equals(step) && !round().votes.containsKey(p.id)) out.add(p.id);
        }
        return out;
    }
    void check() {
        if (!on() || g.paused || g.connectedPlayers().isEmpty() || !waitingFor().isEmpty()) return;
        if ("draw".equals(step)) g.schedule(this::hang, 900);
        if ("title".equals(step)) g.schedule(this::openVote, 700);
        if ("vote".equals(step)) g.schedule(this::showFibs, 900);
    }
    /** The skip button. */
    void next() {
        if (!on()) return;
        switch (step) {
            case "draw": hang(); break;
            case "title": openVote(); break;
            case "vote": showFibs(); break;
            case "fibs": showTruth(); break;
            case "truth": nextDrawing(); break;
        }
    }
    void speechDone(String key) {
        if (on() && "truth".equals(step) && key.equals("sk-r" + turn) && g.on("autoAdvance")) g.schedule(this::nextDrawing, 3500);
    }

    private static JSONObject no(String error) { JSONObject j = Js.o("ok", false); if (error != null) Js.put(j, "error", error); return j; }
    /** What a phone sends: { do: 'draw' | 'reroll' | 'title' | 'vote', … }. Returns the reply. */
    JSONObject act(Game.Player p, JSONObject d) {
        if (!on() || g.paused) return no(null);
        String what = Js.str(d.opt("do"));
        if ("draw".equals(step)) {
            Hand h = hands.get(p.id);
            if (h == null || h.done) return no(null);
            if (what.equals("reroll")) {
                if (h.rerolls < 1) return no(null);
                h.rerolls--; h.prompt = deal(); h.art = new JSONArray();
                g.broadcast();
                return Js.o("ok", true);
            }
            if (!what.equals("draw")) return no(null);
            h.art = cleanArt(d.opt("art"));
            if (!Js.truthy(d.opt("done"))) return Js.o("ok", true); // (saved as they go along, in case their phone drops out)
            if (h.art.length() == 0) return no("Draw something first!");
            h.done = true;
        } else if ("title".equals(step) && what.equals("title")) {
            Round r = round();
            if (p.id.equals(r.id) || r.fibs.containsKey(p.id)) return no(null);
            String text = Game.cleanChat(Js.str(d.opt("text")));
            if (text.codePointCount(0, text.length()) > 60) text = text.substring(0, text.offsetByCodePoints(0, 60));
            text = tidy(text.replaceAll("\\p{Cs}", ""));
            if (norm(text).isEmpty()) return no("Type a title first!");
            if (norm(text).equals(norm(r.title))) return no("Ooh, too close to the real one! Try something else.");
            for (String t : r.fibs.values()) if (norm(t).equals(norm(text))) return no("Somebody beat you to that one! Try another.");
            r.fibs.put(p.id, text);
        } else if ("vote".equals(step) && what.equals("vote")) {
            Round r = round(); Integer c = Js.wholeNumber(d.opt("choice"));
            if (p.id.equals(r.id) || r.votes.containsKey(p.id) || c == null || c < 0 || c >= r.options.size() || p.id.equals(r.options.get(c).by)) return no(null);
            r.votes.put(p.id, c);
        } else return no(null);
        g.toHosts("fx", Js.o("type", "answered", "id", p.id));
        check();
        g.broadcast();
        return Js.o("ok", true);
    }

    JSONObject hostView() {
        if (!on()) return null;
        Round r = turn >= 0 ? round() : null;
        Set<String> busy = waitingFor();
        JSONArray done = new JSONArray();
        if ("draw".equals(step)) { for (Map.Entry<String, Hand> e : hands.entrySet()) if (e.getValue().done) done.put(e.getKey()); }
        else for (Game.Player p : g.connectedPlayers()) if (!p.id.equals(r.id) && !busy.contains(p.id)) done.put(p.id);
        JSONObject v = Js.o("step", step, "turn", turn, "total", rounds.size(), "done", done);
        if (r == null) return v;
        Js.put(v, "artist", Js.o("id", r.id, "name", r.name, "avatar", r.avatar));
        Js.put(v, "art", r.art);
        if (!r.options.isEmpty()) {
            JSONArray a = new JSONArray();
            for (int i = 0; i < r.options.size(); i++) {
                Option o = r.options.get(i); JSONObject j = Js.o("text", o.text);
                if ("truth".equals(step) || "fibs".equals(step) && !o.real) {
                    Game.Player w = o.by == null ? null : byId(o.by);
                    Js.put(j, "real", o.real);
                    if (!o.real) Js.put(j, "by", w == null ? "the elves" : w.name);
                    Js.put(j, "voters", new JSONArray(votersFor(r, i)));
                }
                a.put(j);
            }
            Js.put(v, "options", a);
        }
        if ("truth".equals(step)) { JSONObject j = new JSONObject(); for (Map.Entry<String, Integer> e : r.gains.entrySet()) Js.put(j, e.getKey(), e.getValue()); Js.put(v, "gains", j); }
        if ("fibs".equals(step)) Js.put(v, "order", new JSONArray(caught(r)));
        return v;
    }

    JSONObject playerView(Game.Player p) {
        if (!on()) return null;
        JSONObject v = Js.o("step", step, "turn", turn, "total", rounds.size());
        if ("draw".equals(step)) {
            Hand h = hands.get(p.id);
            if (h == null) Js.put(v, "watching", true);
            else { Js.put(v, "prompt", h.prompt); Js.put(v, "done", h.done); Js.put(v, "rerolls", h.rerolls); }
            return v;
        }
        Round r = round(); Integer vote = r.votes.get(p.id);
        Js.put(v, "artist", r.name); Js.put(v, "mine", p.id.equals(r.id));
        if ("title".equals(step)) Js.put(v, "done", r.fibs.containsKey(p.id));
        if ("vote".equals(step) || "fibs".equals(step)) {
            JSONArray a = new JSONArray();
            for (Option o : r.options) a.put(Js.o("text", o.text, "own", p.id.equals(o.by)));
            Js.put(v, "options", a); if (vote != null) Js.put(v, "vote", vote);
        }
        if ("truth".equals(step)) {
            int fooled = 0;
            for (int i = 0; i < r.options.size(); i++) if (p.id.equals(r.options.get(i).by)) fooled = votersFor(r, i).size();
            Js.put(v, "title", r.title); Js.put(v, "gain", r.gains.containsKey(p.id) ? r.gains.get(p.id) : 0);
            if (vote != null) Js.put(v, "right", r.options.get(vote).real);
            Js.put(v, "fooled", fooled); Js.put(v, "got", votersFor(r, realAt(r)).size());
        }
        return v;
    }
}
