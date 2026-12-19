package com.christmasquiz.tv.core;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;

/** Hall of fame: who has won the most games this Christmas, kept in fame.json between games. Used on the game thread only. */
final class Fame {
    private final File file;
    private JSONObject data;

    Fame(File dataDir) {
        file = new File(dataDir, "fame.json");
        try { data = Js.parseObject(Js.readText(file)); } catch (Exception e) { data = fresh(); }
    }

    // January to June still count as last Christmas.
    private static int seasonNow() { Calendar c = Calendar.getInstance(); return c.get(Calendar.MONTH) >= 6 ? c.get(Calendar.YEAR) : c.get(Calendar.YEAR) - 1; }
    private static JSONObject fresh() { return Js.o("season", seasonNow(), "games", 0, "players", new JSONObject(), "best", JSONObject.NULL); }
    private void save() { try { Js.writeText(file, data.toString()); } catch (Exception ignored) {} }
    private void check() { if (data.optInt("season") != seasonNow() || data.optJSONObject("players") == null) { data = fresh(); save(); } }

    /** Records a finished game (players sorted best first) and returns the top winner's win count, or 0 if it didn't count. */
    int record(List<Game.Player> list) {
        check();
        if (list.size() < 2 || list.get(0).score <= 0) return 0; // a game on your own, or nobody scored, doesn't count
        Js.put(data, "games", data.optInt("games") + 1);
        JSONObject players = data.optJSONObject("players");
        int topWins = 0;
        for (Game.Player p : list) {
            String k = p.name == null ? "" : p.name.trim().toLowerCase(Locale.ROOT);
            if (k.isEmpty()) continue;
            JSONObject e = players.optJSONObject(k);
            if (e == null) { e = Js.o("wins", 0, "games", 0); Js.put(players, k, e); }
            Js.put(e, "name", p.name); Js.put(e, "avatar", p.avatar); Js.put(e, "games", e.optInt("games") + 1);
            if (p.score == list.get(0).score) { Js.put(e, "wins", e.optInt("wins") + 1); if (p == list.get(0)) topWins = e.optInt("wins"); }
        }
        JSONObject best = data.optJSONObject("best");
        if (best == null || list.get(0).score > best.optLong("score")) Js.put(data, "best", Js.o("name", list.get(0).name, "score", list.get(0).score));
        save();
        return topWins;
    }

    /** The top three for the lobby podium, or null before anyone has won. */
    JSONObject view() {
        check();
        JSONObject players = data.optJSONObject("players");
        List<JSONObject> all = new ArrayList<>();
        for (Iterator<String> it = players.keys(); it.hasNext(); ) { JSONObject e = players.optJSONObject(it.next()); if (e != null && e.optInt("wins") > 0) all.add(e); }
        if (all.isEmpty()) return null;
        all.sort((a, b) -> a.optInt("wins") != b.optInt("wins") ? b.optInt("wins") - a.optInt("wins") : a.optInt("games") - b.optInt("games"));
        JSONArray top = new JSONArray();
        for (int i = 0; i < Math.min(3, all.size()); i++) top.put(all.get(i));
        return Js.o("season", data.optInt("season"), "games", data.optInt("games"), "top", top, "best", data.opt("best"));
    }

    void reset() { data = fresh(); save(); }
}
