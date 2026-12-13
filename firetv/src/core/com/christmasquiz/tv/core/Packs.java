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
        public List<String> options;
        public int answer;
    }

    public static final class Pack {
        public String id, name, description, author, emoji;
        public List<Question> questions;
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
        q.difficulty = Js.truthy(raw.opt("difficulty")) ? Js.str(raw.opt("difficulty")).toLowerCase(Locale.ROOT) : "";
        return q;
    }

    static Pack normalisePack(Object data, String fallbackName) {
        JSONObject raw;
        if (data instanceof JSONArray) raw = Js.o("name", fallbackName, "questions", data);
        else if (data instanceof JSONObject) raw = (JSONObject) data;
        else throw new IllegalArgumentException("Pack must contain a \"questions\" list");
        if (!(raw.opt("questions") instanceof JSONArray)) throw new IllegalArgumentException("Pack must contain a \"questions\" list");
        String name = Js.truthy(raw.opt("name")) ? Js.str(raw.opt("name")).trim() : (fallbackName != null && !fallbackName.isEmpty() ? fallbackName : "Imported pack");
        JSONArray qs = raw.optJSONArray("questions");
        List<Question> questions = new ArrayList<>();
        for (int i = 0; i < qs.length(); i++) questions.add(normaliseQuestion(qs.opt(i), i));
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

    public synchronized JSONArray summaries() {
        JSONArray out = new JSONArray();
        for (Pack p : packs.values()) {
            Set<String> cats = new LinkedHashSet<>();
            for (Question q : p.questions) cats.add(q.category);
            out.put(Js.o("id", p.id, "name", p.name, "description", p.description, "author", p.author, "emoji", p.emoji,
                    "count", p.questions.size(), "categories", Js.arr(cats), "builtIn", p.builtIn));
        }
        return out;
    }

    public synchronized List<Ref> getQuestions(List<String> ids) {
        List<Ref> out = new ArrayList<>();
        for (String id : ids) {
            Pack p = packs.get(id);
            if (p == null) continue;
            for (int i = 0; i < p.questions.size(); i++) out.add(new Ref(p.questions.get(i), p.id + "#" + i, p.name));
        }
        return out;
    }

    public synchronized JSONObject importText(String filename, String content) throws Exception {
        String base = (filename == null || filename.isEmpty() ? "imported" : filename).replaceAll("(?i)\\.(json|csv|txt)$", "");
        String trimmed = content == null ? "" : content.trim();
        Object data;
        if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
            try { data = Js.parse(trimmed); } catch (IllegalArgumentException e) { throw new IllegalArgumentException("That JSON file has a syntax error: " + e.getMessage()); }
        } else data = csvToPack(trimmed, base);
        Pack pack = normalisePack(data, base);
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
