package com.christmasquiz.tv.core;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/** Question packs: built-in ones bundled in the app, plus imported ones saved on the device (JSON or CSV). */
public final class Packs {
    public static final class Question {
        public String category, question, fact, difficulty;
        public boolean gem; // the fact is interesting enough for the quizmaster to read out
        public List<String> options;
        public int answer;
        public Song song; // set for "Name that tune" questions
        public Item picture; // set for picture-quiz questions
    }

    /** A picture-quiz item: who or what is shown. The photo comes from its Wikipedia page (wiki = the page title). */
    public static final class Item {
        public String name, wiki, g; // wiki and g ("m"/"f") may be ""
        public String domain = ""; // logo packs: the brand's web address
        public String file = ""; // flags: a Wikimedia Commons image shown as it is (no Wikipedia look-up)
        /** Logos and flags name their image directly; other pictures are looked up on Wikipedia. */
        public boolean direct() { return !domain.isEmpty() || !file.isEmpty(); }
        public JSONArray crop; // logo packs: [x, y, w, h] close-up to start on, for logos that spell their name (else null)
        public int y; // birth year, 0 when unknown
        public String title() { return wiki == null || wiki.isEmpty() ? name : wiki; }
    }

    /** A song in a music pack. */
    public static final class Song {
        public String title, artist, kind = ""; // kind: the style of music, so the wrong answers can match it
        public int year; // 0 when unknown
    }

    public static final class Pack {
        public String id, name, description, author, emoji;
        public String type = "questions"; // or "music" or "pictures"
        public List<Question> questions;
        public List<Song> songs = new ArrayList<>();
        public List<Item> items = new ArrayList<>();
        public String question = "Who is this?"; // picture packs
        public List<List<String>> lookalikes = new ArrayList<>(); // picture packs: groups of people who look alike
        public File file; // null for built-in packs
        public boolean builtIn;
    }

    /** A question as used in a game: carries its pack and a stable id for the "already asked" history. */
    public static final class Ref {
        public final Question q;
        public final String id, pack;
        Ref(Question q, String id, String pack) { this.q = q; this.id = id; this.pack = pack; }
    }

    private final Env env;
    private final File importDir;
    private Map<String, Pack> packs = new LinkedHashMap<>();

    public Packs(Env env) {
        this.env = env;
        this.importDir = new File(new File(env.dataDir(), "packs"), "imported");
        importDir.mkdirs();
    }

    static String slug(String s) {
        String r = (s == null || s.isEmpty() ? "pack" : s).toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-").replaceAll("^-|-$", "");
        if (r.length() > 40) r = r.substring(0, 40);
        return r.isEmpty() ? "pack" : r;
    }

    private static Object first(JSONObject o, String... keys) {
        for (String k : keys) { Object v = o.opt(k); if (!Js.isNull(v)) return v; }
        return null;
    }

    // Accepts many shapes so hand-written packs "just work".
    static Question normaliseQuestion(Object rawObj, int i) {
        if (!(rawObj instanceof JSONObject)) throw new IllegalArgumentException("Question " + (i + 1) + ": not an object");
        JSONObject raw = (JSONObject) rawObj;
        String question = Js.str(first(raw, "question", "q", "text")).trim();
        if (question.isEmpty()) throw new IllegalArgumentException("Question " + (i + 1) + ": missing \"question\"");
        Object options = first(raw, "options", "choices", "answers");
        Object answer = first(raw, "answer", "correct", "correctAnswer");

        List<String> opts = null;
        if (options instanceof JSONArray) opts = Js.strings((JSONArray) options);
        else if (!Js.isNull(raw.opt("wrong"))) {
            // Alternative shape: { correct: "x", wrong: ["a","b","c"] }
            opts = new ArrayList<>();
            opts.add(Js.isNull(answer) ? "undefined" : String.valueOf(answer));
            Object w = raw.opt("wrong");
            if (w instanceof JSONArray) opts.addAll(Js.strings((JSONArray) w)); else opts.add(Js.str(w));
            answer = 0;
        }
        if (opts == null) throw new IllegalArgumentException("Question " + (i + 1) + ": \"options\" must be a list");
        List<String> clean = new ArrayList<>();
        for (String o : opts) { String t = o.trim(); if (!t.isEmpty()) clean.add(t); }
        if (clean.size() < 2 || clean.size() > 6) throw new IllegalArgumentException("Question " + (i + 1) + ": needs 2–6 options");

        int idx = -1;
        if (answer instanceof Number) {
            Integer w = Js.wholeNumber(answer);
            idx = w == null ? -1 : w;
        } else if (answer instanceof String) {
            String a = ((String) answer).trim();
            boolean optionNamedLikeLetter = false;
            for (String o : clean) if (o.equalsIgnoreCase(a)) optionNamedLikeLetter = true;
            if (a.matches("^[A-Fa-f]$") && !optionNamedLikeLetter) idx = Character.toUpperCase(a.charAt(0)) - 'A';
            else if (a.matches("^\\d+$") && !clean.contains(a)) idx = Integer.parseInt(a);
            else for (int k = 0; k < clean.size(); k++) if (clean.get(k).equalsIgnoreCase(a)) { idx = k; break; }
        }
        if (idx < 0 || idx >= clean.size()) throw new IllegalArgumentException("Question " + (i + 1) + ": \"answer\" doesn't match any option");

        Question q = new Question();
        String cat = Js.str(first(raw, "category", "round")).trim();
        q.category = cat.isEmpty() ? "General Knowledge" : cat;
        q.question = question;
        q.options = clean;
        q.answer = idx;
        q.fact = Js.truthy(raw.opt("fact")) ? Js.str(raw.opt("fact")).trim() : "";
        q.gem = !q.fact.isEmpty() && Js.truthy(raw.opt("gem"));
        q.difficulty = Js.truthy(raw.opt("difficulty")) ? Js.str(raw.opt("difficulty")).toLowerCase(Locale.ROOT) : "";
        return q;
    }

    static Song normaliseSong(Object rawObj, int i) {
        JSONObject raw = rawObj instanceof JSONObject ? (JSONObject) rawObj : new JSONObject();
        String title = Js.str(first(raw, "title", "song")).trim(), artist = Js.str(raw.opt("artist")).trim();
        if (title.isEmpty() || artist.isEmpty()) throw new IllegalArgumentException("Song " + (i + 1) + ": needs a \"title\" and an \"artist\"");
        Song s = new Song();
        s.title = title;
        s.artist = artist;
        s.kind = Js.truthy(raw.opt("kind")) ? Js.str(raw.opt("kind")) : "";
        try { s.year = (int) Double.parseDouble(Js.str(raw.opt("year")).trim()); } catch (Exception e) { s.year = 0; }
        return s;
    }

    // Music packs: { type: "music", songs: [{ title, artist, year }] }. Played on their own ("Name that tune"),
    // never mixed with ordinary questions.
    static Pack normaliseMusicPack(JSONObject raw, String fallbackName) {
        String name = Js.truthy(raw.opt("name")) ? Js.str(raw.opt("name")).trim() : (fallbackName != null && !fallbackName.isEmpty() ? fallbackName : "Music pack");
        JSONArray list = raw.optJSONArray("songs");
        Pack p = new Pack();
        if (list != null) for (int i = 0; i < list.length(); i++) p.songs.add(normaliseSong(list.opt(i), i));
        if (p.songs.size() < 4) throw new IllegalArgumentException("A music pack needs at least 4 songs");
        p.id = slug(Js.truthy(raw.opt("id")) ? Js.str(raw.opt("id")) : name);
        p.name = name;
        p.type = "music";
        p.description = Js.str(raw.opt("description")).trim();
        p.author = Js.str(raw.opt("author")).trim();
        p.emoji = Js.truthy(raw.opt("emoji")) ? Js.str(raw.opt("emoji")) : "🎵";
        p.questions = new ArrayList<>();
        return p;
    }

    static Item normaliseItem(Object rawObj, int i) {
        JSONObject raw = rawObj instanceof JSONObject ? (JSONObject) rawObj : Js.o("name", Js.str(rawObj));
        String name = Js.str(first(raw, "name", "answer")).trim();
        if (name.isEmpty()) throw new IllegalArgumentException("Picture " + (i + 1) + ": needs a \"name\"");
        Item it = new Item();
        it.name = name;
        String wiki = Js.str(first(raw, "wiki", "wikipedia")).trim();
        it.wiki = wiki.equals(name) ? "" : wiki;
        String g = Js.str(first(raw, "g", "gender")).trim().toLowerCase(Locale.ROOT);
        it.g = g.startsWith("m") ? "m" : g.startsWith("f") ? "f" : "";
        try { it.y = (int) Double.parseDouble(Js.str(first(raw, "y", "born")).trim()); } catch (Exception e) { it.y = 0; }
        it.domain = Js.str(first(raw, "domain")).trim().toLowerCase(Locale.ROOT).replaceFirst("^https?://", "").replaceFirst("^www\\.", "").replaceFirst("/.*$", "");
        it.file = Js.str(first(raw, "file")).trim().replaceFirst("(?i)^File:", "");
        JSONArray cr = raw instanceof JSONObject ? ((JSONObject) raw).optJSONArray("crop") : null;
        if (cr != null && cr.length() == 4) {
            boolean ok = true;
            for (int k = 0; k < 4; k++) { double d = cr.optDouble(k, -1); if (!(d >= 0 && d <= 1)) ok = false; }
            if (ok) it.crop = cr;
        }
        return it;
    }

    // Picture packs: { type: "pictures", question: "Who is this?", items: [{ name, wiki?, g? }] }. Played on their own.
    // Logo packs are the same shape with type "logos" and each item's web address ("domain").
    static Pack normalisePicturePack(JSONObject raw, String fallbackName) {
        boolean logos = "logos".equals(Js.str(raw.opt("type")));
        String name = Js.truthy(raw.opt("name")) ? Js.str(raw.opt("name")).trim() : (fallbackName != null && !fallbackName.isEmpty() ? fallbackName : logos ? "Logo pack" : "Picture pack");
        JSONArray list = raw.optJSONArray("items");
        Pack p = new Pack();
        if (list != null) for (int i = 0; i < list.length(); i++) p.items.add(normaliseItem(list.opt(i), i));
        if (p.items.size() < 4) throw new IllegalArgumentException(logos ? "A logo pack needs at least 4 logos" : "A picture pack needs at least 4 pictures");
        if (logos) for (Item it : p.items) if (it.domain.isEmpty()) throw new IllegalArgumentException("Every logo needs a \"domain\" (the brand's web address, like nike.com)");
        p.id = slug(Js.truthy(raw.opt("id")) ? Js.str(raw.opt("id")) : name);
        p.name = name;
        p.type = logos ? "logos" : "pictures";
        p.description = Js.str(raw.opt("description")).trim();
        p.author = Js.str(raw.opt("author")).trim();
        p.emoji = Js.truthy(raw.opt("emoji")) ? Js.str(raw.opt("emoji")) : logos ? "🏷️" : "📸";
        p.question = Js.truthy(raw.opt("question")) ? Js.str(raw.opt("question")).trim() : logos ? "Whose logo is this?" : "Who is this?";
        JSONArray groups = raw.optJSONArray("lookalikes");
        if (groups != null) for (int i = 0; i < groups.length(); i++) {
            JSONArray g = groups.optJSONArray(i);
            if (g == null) continue;
            List<String> names = new ArrayList<>();
            for (String n : Js.strings(g)) if (!n.trim().isEmpty()) names.add(n.trim());
            p.lookalikes.add(names);
        }
        p.questions = new ArrayList<>();
        return p;
    }

    static Pack normalisePack(Object data, String fallbackName) {
        JSONObject raw;
        if (data instanceof JSONArray) raw = Js.o("name", fallbackName, "questions", data);
        else if (data instanceof JSONObject) raw = (JSONObject) data;
        else throw new IllegalArgumentException("Pack must contain a \"questions\" list");
        if ("pictures".equals(Js.str(raw.opt("type"))) || "logos".equals(Js.str(raw.opt("type"))) || raw.opt("items") instanceof JSONArray) return normalisePicturePack(raw, fallbackName);
        if ("music".equals(Js.str(raw.opt("type"))) || raw.opt("songs") instanceof JSONArray) return normaliseMusicPack(raw, fallbackName);
        if (!(raw.opt("questions") instanceof JSONArray)) throw new IllegalArgumentException("Pack must contain a \"questions\" list");
        String name = Js.truthy(raw.opt("name")) ? Js.str(raw.opt("name")).trim() : (fallbackName != null && !fallbackName.isEmpty() ? fallbackName : "Imported pack");
        JSONArray qs = raw.optJSONArray("questions");
        List<Question> questions = new ArrayList<>();
        for (int i = 0; i < qs.length(); i++) questions.add(normaliseQuestion(qs.opt(i), i));
        boolean picked = false;
        for (Question q : questions) picked |= q.gem;
        if (!picked) for (Question q : questions) q.gem = !q.fact.isEmpty(); // nobody has picked out the best facts, so any will do
        if (questions.isEmpty()) throw new IllegalArgumentException("Pack has no questions");
        Pack p = new Pack();
        p.id = slug(Js.truthy(raw.opt("id")) ? Js.str(raw.opt("id")) : name);
        p.name = name;
        p.description = Js.str(raw.opt("description")).trim();
        p.author = Js.str(raw.opt("author")).trim();
        p.emoji = Js.truthy(raw.opt("emoji")) ? Js.str(raw.opt("emoji")) : "📦";
        p.questions = questions;
        return p;
    }

    // ---------------------------------------------------------------- CSV
    static List<List<String>> parseCsv(String text) {
        List<List<String>> rows = new ArrayList<>();
        List<String> row = new ArrayList<>();
        StringBuilder field = new StringBuilder();
        boolean q = false;
        if (text.startsWith("﻿")) text = text.substring(1);
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);
            if (q) {
                if (c == '"' && i + 1 < text.length() && text.charAt(i + 1) == '"') { field.append('"'); i++; }
                else if (c == '"') q = false;
                else field.append(c);
            } else if (c == '"') q = true;
            else if (c == ',') { row.add(field.toString()); field.setLength(0); }
            else if (c == '\n' || c == '\r') {
                if (c == '\r' && i + 1 < text.length() && text.charAt(i + 1) == '\n') i++;
                row.add(field.toString()); field.setLength(0);
                if (anyText(row)) rows.add(row);
                row = new ArrayList<>();
            } else field.append(c);
        }
        row.add(field.toString());
        if (anyText(row)) rows.add(row);
        return rows;
    }

    private static boolean anyText(List<String> row) {
        for (String f : row) if (!f.trim().isEmpty()) return true;
        return false;
    }

    private static String cell(List<String> r, int i) {
        return i >= 0 && i < r.size() ? r.get(i) : null;
    }

    // CSV columns: category, question, correct, wrong1, wrong2, wrong3[, fact]
    static JSONObject csvToPack(String text, String name) {
        List<List<String>> rows = parseCsv(text);
        if (rows.isEmpty()) throw new IllegalArgumentException("CSV is empty");
        List<String> header = new ArrayList<>();
        for (String h : rows.get(0)) header.add(h.trim().toLowerCase(Locale.ROOT));
        if (header.contains("artist") && (header.contains("title") || header.contains("song"))) {
            // A music pack: artist, title[, year]
            int ai = header.indexOf("artist"), ti = header.contains("title") ? header.indexOf("title") : header.indexOf("song"), yi = header.indexOf("year");
            JSONArray songs = new JSONArray();
            for (int r = 1; r < rows.size(); r++) {
                List<String> row = rows.get(r);
                songs.put(Js.o("artist", cell(row, ai), "title", cell(row, ti), "year", yi >= 0 ? cell(row, yi) : ""));
            }
            return Js.o("name", name, "type", "music", "songs", songs);
        }
        if (header.contains("name") && !header.contains("question")) {
            // A picture pack: name[, wikipedia][, gender]
            int ni = header.indexOf("name"), wi = header.indexOf("wikipedia") >= 0 ? header.indexOf("wikipedia") : header.indexOf("wiki");
            int gi = header.indexOf("gender") >= 0 ? header.indexOf("gender") : header.indexOf("g");
            int di = header.indexOf("domain") >= 0 ? header.indexOf("domain") : header.indexOf("website");
            JSONArray items = new JSONArray();
            if (di >= 0) {
                // A "domain" column makes a logo pack.
                for (int r = 1; r < rows.size(); r++) items.put(Js.o("name", cell(rows.get(r), ni), "domain", cell(rows.get(r), di)));
                return Js.o("name", name, "type", "logos", "items", items);
            }
            for (int r = 1; r < rows.size(); r++) {
                List<String> row = rows.get(r);
                items.put(Js.o("name", cell(row, ni), "wiki", wi >= 0 ? cell(row, wi) : "", "g", gi >= 0 ? cell(row, gi) : ""));
            }
            return Js.o("name", name, "type", "pictures", "items", items);
        }
        boolean hasHeader = header.contains("question");
        int ci = hasHeader && header.indexOf("category") >= 0 ? header.indexOf("category") : 0;
        int qi = hasHeader && header.indexOf("question") >= 0 ? header.indexOf("question") : 1;
        int ai = hasHeader && header.indexOf("correct") >= 0 ? header.indexOf("correct") : 2;
        int fi = hasHeader && header.indexOf("fact") >= 0 ? header.indexOf("fact") : 6;
        List<Integer> wrongCols = new ArrayList<>();
        if (hasHeader) { for (int i = 0; i < header.size(); i++) if (header.get(i).startsWith("wrong")) wrongCols.add(i); }
        else wrongCols.addAll(Arrays.asList(3, 4, 5));
        JSONArray questions = new JSONArray();
        for (int r = hasHeader ? 1 : 0; r < rows.size(); r++) {
            List<String> row = rows.get(r);
            List<String> opts = new ArrayList<>();
            String a = cell(row, ai);
            if (a != null && !a.trim().isEmpty()) opts.add(a);
            for (int w : wrongCols) { String x = cell(row, w); if (x != null && !x.trim().isEmpty()) opts.add(x); }
            String fact = cell(row, fi);
            questions.put(Js.o("category", cell(row, ci), "question", cell(row, qi), "options", Js.arr(opts), "answer", 0, "fact", fact == null ? "" : fact));
        }
        return Js.o("name", name, "questions", questions);
    }

    // ---------------------------------------------------------------- loading
    private Pack load(String fileName, String text, boolean builtIn, File file) {
        String base = fileName.replaceAll("(?i)\\.(json|csv)$", "");
        Object data = fileName.toLowerCase(Locale.ROOT).endsWith(".csv") ? csvToPack(text, base) : Js.parse(text);
        Pack p = normalisePack(data, base);
        p.builtIn = builtIn;
        p.file = file;
        return p;
    }

    private void add(Map<String, Pack> next, Pack p) {
        String id = p.id;
        int n = 2;
        while (next.containsKey(id)) id = p.id + "-" + n++;
        p.id = id;
        next.put(id, p);
    }

    public synchronized void reload() {
        Map<String, Pack> next = new LinkedHashMap<>();
        String[] builtIns = env.listAssets("packs");
        Arrays.sort(builtIns);
        for (String f : builtIns) {
            if (!f.matches("(?i).*\\.(json|csv)$")) continue;
            try { add(next, load(f, Js.readText(env.openAsset("packs/" + f)), true, null)); }
            catch (Exception e) { env.log("Skipping pack " + f + ": " + e.getMessage()); }
        }
        File[] files = importDir.listFiles();
        if (files != null) {
            Arrays.sort(files);
            for (File f : files) {
                if (!f.getName().matches("(?i).*\\.(json|csv)$")) continue;
                try { add(next, load(f.getName(), Js.readText(f), false, f)); }
                catch (Exception e) { env.log("Skipping pack " + f.getName() + ": " + e.getMessage()); }
            }
        }
        packs = next;
    }

    private static int era(Pack p) {
        if (!"music".equals(p.type)) return 0;
        int min = 9999;
        for (Song s : p.songs) if (s.year > 0) min = Math.min(min, s.year);
        return min;
    }

    public synchronized JSONArray summaries() {
        JSONArray out = new JSONArray();
        // Music packs sort by era (60s before 00s); everything else keeps its file order.
        List<Pack> sorted = new ArrayList<>(packs.values());
        java.util.Collections.sort(sorted, (a, b) -> Integer.compare(era(a), era(b)));
        for (Pack p : sorted) {
            Set<String> cats = new LinkedHashSet<>();
            boolean music = "music".equals(p.type), pics = "pictures".equals(p.type) || "logos".equals(p.type);
            if (music) cats.add("Name that tune");
            if (pics) cats.add(p.question);
            for (Question q : p.questions) cats.add(q.category);
            out.put(Js.o("id", p.id, "name", p.name, "description", p.description, "author", p.author, "emoji", p.emoji, "type", p.type,
                    "count", music ? p.songs.size() : pics ? p.items.size() : p.questions.size(), "categories", Js.arr(cats), "builtIn", p.builtIn));
        }
        return out;
    }

    public synchronized List<Ref> getQuestions(List<String> ids) { return getQuestions(ids, false); }

    public synchronized List<Ref> getQuestions(List<String> ids, boolean showArtist) {
        List<Ref> out = new ArrayList<>();
        for (String id : ids) {
            Pack p = packs.get(id);
            if (p == null) continue;
            if ("music".equals(p.type)) { for (int i = 0; i < p.songs.size(); i++) out.add(new Ref(musicQuestion(p, p.songs.get(i), showArtist), p.id + "#" + i, p.name)); }
            else if ("pictures".equals(p.type) || "logos".equals(p.type)) { for (int i = 0; i < p.items.size(); i++) out.add(new Ref(pictureQuestion(p, p.items.get(i)), p.id + "#" + i, p.name)); }
            else for (int i = 0; i < p.questions.size(); i++) out.add(new Ref(p.questions.get(i), p.id + "#" + i, p.name));
        }
        return out;
    }

    private static String label(Song s, boolean showArtist) { return showArtist ? s.title + " – " + s.artist : s.title; }

    // "Name that tune": the right song plus 3 believable others from the same pack: the same style of music (a song's "kind")
    // from around the same year and, about half the time, another song by the very same artist.
    private static Question musicQuestion(Pack p, Song song, boolean showArtist) {
        final java.util.Random rnd = new java.util.Random();
        List<Song> others = new ArrayList<>(), twins = new ArrayList<>();
        for (Song s : p.songs) if (s != song && !label(s, showArtist).equals(label(song, showArtist))) (s.artist.equals(song.artist) ? twins : others).add(s);
        final Map<Song, Double> near = new java.util.HashMap<>();
        for (Song s : others) near.put(s, (song.year > 0 && s.year > 0 ? Math.abs(s.year - song.year) : 5) * .6 + rnd.nextDouble() * 3 + (!song.kind.isEmpty() && s.kind.equals(song.kind) ? 0 : 6));
        java.util.Collections.sort(others, (a, b) -> Double.compare(near.get(a), near.get(b)));
        List<String> opts = new ArrayList<>();
        opts.add(label(song, showArtist));
        if (!twins.isEmpty() && rnd.nextDouble() < .55) opts.add(label(twins.get(rnd.nextInt(twins.size())), showArtist));
        for (Song s : others) { if (opts.size() == 4) break; String l = label(s, showArtist); if (!opts.contains(l)) opts.add(l); }
        Question q = new Question();
        q.category = p.name;
        q.question = "Name that tune!";
        q.options = opts;
        q.answer = 0;
        q.song = song;
        q.fact = "That was " + song.title + ", by " + song.artist + (song.year > 0 ? ", from " + song.year : "") + ".";
        q.difficulty = "";
        return q;
    }

    // "Who is this?": the right name plus 3 believable wrong ones. Lookalikes first (people from the same
    // lookalike group), then others from the pack of the same gender and a similar age.
    private static Question pictureQuestion(Pack p, final Item item) {
        List<String> opts = new ArrayList<>();
        opts.add(item.name);
        List<String> like = new ArrayList<>();
        for (List<String> g : p.lookalikes) if (g.contains(item.name)) for (String n : g) if (!like.contains(n) && !n.equals(item.name)) like.add(n);
        java.util.Collections.shuffle(like);
        for (String n : like) { if (opts.size() == 4) break; opts.add(n); }
        List<Item> pool = new ArrayList<>(), same = new ArrayList<>();
        for (Item x : p.items) if (!opts.contains(x.name)) { pool.add(x); if (!item.g.isEmpty() && item.g.equals(x.g)) same.add(x); }
        List<Item> from = item.g.isEmpty() || same.size() < 4 - opts.size() ? pool : same;
        final java.util.Random rnd = new java.util.Random();
        final Map<Item, Double> near = new java.util.HashMap<>();
        for (Item x : from) near.put(x, (item.y != 0 && x.y != 0 ? Math.abs(x.y - item.y) : 15) + rnd.nextDouble() * 12);
        java.util.Collections.sort(from, (a, b) -> Double.compare(near.get(a), near.get(b)));
        for (Item x : from) { if (opts.size() == 4) break; opts.add(x.name); }
        Question q = new Question();
        q.category = p.name;
        q.question = p.question;
        q.options = opts;
        q.answer = 0;
        q.picture = item;
        q.fact = "";
        q.difficulty = "";
        return q;
    }

    /** The pictures in the given packs that need a Wikipedia look-up (picture packs only; not flags). */
    public synchronized List<Item> itemsOf(List<String> ids) {
        List<Item> out = new ArrayList<>();
        for (String id : ids) { Pack p = packs.get(id); if (p != null && "pictures".equals(p.type)) for (Item it : p.items) if (it.file.isEmpty()) out.add(it); }
        return out;
    }

    public synchronized List<String> picturePackIds() {
        List<String> out = new ArrayList<>();
        for (Pack p : packs.values()) if ("pictures".equals(p.type)) out.add(p.id);
        return out;
    }

    /** Every song in the given packs (music packs only). */
    public synchronized List<Song> songsOf(List<String> ids) {
        List<Song> out = new ArrayList<>();
        for (String id : ids) { Pack p = packs.get(id); if (p != null && "music".equals(p.type)) out.addAll(p.songs); }
        return out;
    }

    public synchronized List<String> musicPackIds() {
        List<String> out = new ArrayList<>();
        for (Pack p : packs.values()) if ("music".equals(p.type)) out.add(p.id);
        return out;
    }

    /** "music", "questions", or null if there's no such pack. */
    public synchronized String typeOf(String id) { Pack p = packs.get(id); return p == null ? null : p.type; }

    public synchronized JSONObject importText(String filename, String content) throws Exception {
        String base = (filename == null || filename.isEmpty() ? "imported" : filename).replaceAll("(?i)\\.(json|csv|txt)$", "");
        String trimmed = content == null ? "" : content.trim();
        Object data;
        if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
            try { data = Js.parse(trimmed); } catch (IllegalArgumentException e) { throw new IllegalArgumentException("That JSON file has a syntax error: " + e.getMessage()); }
        } else data = csvToPack(trimmed, base);
        Pack pack = normalisePack(data, base);
        if ("pictures".equals(pack.type) || "logos".equals(pack.type)) {
            JSONArray items = new JSONArray();
            for (Item it : pack.items) { JSONObject j = Js.o("name", it.name); if (!it.wiki.isEmpty()) Js.put(j, "wiki", it.wiki); if (!it.domain.isEmpty()) Js.put(j, "domain", it.domain); if (!it.file.isEmpty()) Js.put(j, "file", it.file); if (it.crop != null) Js.put(j, "crop", it.crop); if (!it.g.isEmpty()) Js.put(j, "g", it.g); if (it.y != 0) Js.put(j, "y", it.y); items.put(j); }
            JSONArray groups = new JSONArray();
            for (List<String> g : pack.lookalikes) groups.put(Js.arr(g));
            JSONObject pout = Js.o("id", pack.id, "name", pack.name, "type", pack.type, "question", pack.question, "description", pack.description, "author", pack.author, "emoji", pack.emoji, "lookalikes", groups, "items", items);
            String pname = slug(pack.name);
            int m = 2;
            while (new File(importDir, pname + ".json").exists()) pname = slug(pack.name) + "-" + m++;
            Js.writeText(new File(importDir, pname + ".json"), Js.pretty(pout));
            reload();
            return Js.o("name", pack.name, "count", pack.items.size());
        }
        if ("music".equals(pack.type)) {
            JSONArray songs = new JSONArray();
            for (Song s : pack.songs) { JSONObject j = Js.o("title", s.title, "artist", s.artist); if (s.year > 0) Js.put(j, "year", s.year); songs.put(j); }
            JSONObject mout = Js.o("id", pack.id, "name", pack.name, "type", "music", "description", pack.description, "author", pack.author, "emoji", pack.emoji, "songs", songs);
            String mname = slug(pack.name);
            int m = 2;
            while (new File(importDir, mname + ".json").exists()) mname = slug(pack.name) + "-" + m++;
            Js.writeText(new File(importDir, mname + ".json"), Js.pretty(mout));
            reload();
            return Js.o("name", pack.name, "count", pack.songs.size());
        }
        JSONArray qs = new JSONArray();
        for (Question q : pack.questions) {
            JSONObject j = Js.o("category", q.category, "question", q.question, "options", Js.arr(q.options), "answer", q.answer);
            if (!q.fact.isEmpty()) Js.put(j, "fact", q.fact);
            qs.put(j);
        }
        JSONObject out = Js.o("id", pack.id, "name", pack.name, "description", pack.description, "author", pack.author, "emoji", pack.emoji, "questions", qs);
        String fname = slug(pack.name);
        int n = 2;
        while (new File(importDir, fname + ".json").exists()) fname = slug(pack.name) + "-" + n++;
        Js.writeText(new File(importDir, fname + ".json"), Js.pretty(out));
        reload();
        return Js.o("name", pack.name, "count", pack.questions.size());
    }

    public synchronized void remove(String id) {
        Pack p = packs.get(id);
        if (p == null) throw new IllegalArgumentException("Pack not found");
        if (p.builtIn) throw new IllegalArgumentException("Built-in packs can’t be deleted (untick them instead)");
        if (p.file != null) p.file.delete();
        reload();
    }

    public synchronized int count() {
        return packs.size();
    }
}
