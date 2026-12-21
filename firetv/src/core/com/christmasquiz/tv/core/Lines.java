package com.christmasquiz.tv.core;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.List;

/** What the quizmaster says. The wording lives in lines.json, shared with the laptop version. Lines take turns, so none repeats twice running. */
final class Lines {
    private static final java.util.regex.Pattern SLOT = java.util.regex.Pattern.compile("\\{(\\w+)\\}");
    private JSONObject lines = new JSONObject();

    Lines(Env env) {
        try { lines = Js.parseObject(Js.readText(env.openAsset("web/lines.json"))); } catch (Exception e) { env.log("No quizmaster lines: " + e); }
    }

    /** kv: name, value, name, value… */
    String say(String key, int i, Object... kv) {
        JSONArray list = lines.optJSONArray(key);
        if (list == null || list.length() == 0) return "";
        // All in one go, so a player called "{pts}" stays "{pts}".
        java.util.regex.Matcher m = SLOT.matcher(list.optString(Math.floorMod(i, list.length())));
        StringBuffer out = new StringBuffer();
        while (m.find()) {
            String v = "";
            for (int k = 0; k + 1 < kv.length; k += 2) if (m.group(1).equals(kv[k])) v = plain(Js.str(kv[k + 1]));
            m.appendReplacement(out, java.util.regex.Matcher.quoteReplacement(v));
        }
        return m.appendTail(out).toString();
    }

    static String options(List<String> list) {
        boolean longOnes = false;
        for (String s : list) if (s.trim().replaceAll("[.?!,]+$", "").length() > 38) longOnes = true;
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < list.size(); i++) {
            if (i > 0) b.append(i == list.size() - 1 ? (longOnes ? ". Or, " : ", or ") : (longOnes ? ". " : ", "));
            b.append(list.get(i).trim().replaceAll("[.?!,]+$", ""));
        }
        return b.toString();
    }

    // A speech is a few short pieces with | between them. The TV plays them back to back, and each is made (and kept) on its own,
    // so the parts known in advance are ready early. A piece starting with ~ is said a little livelier; @name marks a cue for the TV.
    static String join(String... parts) {
        StringBuilder b = new StringBuilder();
        for (String p : parts) if (p != null && !p.isEmpty()) { if (b.length() > 0) b.append('|'); b.append(p); }
        return b.toString();
    }

    static String plain(String s) { return s == null ? "" : s.replaceAll("\\s*&\\s*", " and ").replaceAll("\\s*\\|\\s*", ", ").replaceFirst("^[~@]+(?=.)", ""); }

    static String lively(String rate) {
        int n = 7;
        try { n += Integer.parseInt(rate.replaceAll("[^0-9-]", "")); } catch (Exception ignored) {}
        return (n < 0 ? "" : "+") + n + "%";
    }

    /** The pieces to make, each { text, rate }. */
    static List<String[]> pieces(String speech, String rate) {
        List<String[]> out = new java.util.ArrayList<>();
        for (String t : speech.split("\\|")) {
            t = t.trim().replaceFirst("^@\\w+ ", "");
            if (!t.isEmpty()) out.add(t.charAt(0) == '~' ? new String[]{t.substring(1), lively(rate)} : new String[]{t, rate});
        }
        return out;
    }

    /** A remark about a category ("Geography. No asking the sat nav."), or "". */
    String topic(String category, int i) {
        JSONObject topics = lines.optJSONObject("topics");
        if (topics == null || category == null) return "";
        String best = null; // the closest match: "Sportspeople" has its own remarks, as well as "Sport"
        for (java.util.Iterator<String> it = topics.keys(); it.hasNext(); ) {
            String k = it.next();
            if (!java.util.regex.Pattern.compile("\\b" + k).matcher(category.toLowerCase(java.util.Locale.ROOT)).find()) continue;
            if (best == null || k.length() > best.length() || (k.length() == best.length() && k.compareTo(best) < 0)) best = k;
        }
        JSONArray l = best == null ? null : topics.optJSONArray(best);
        return l == null ? "" : l.optString(Math.floorMod(i, l.length()));
    }
}
