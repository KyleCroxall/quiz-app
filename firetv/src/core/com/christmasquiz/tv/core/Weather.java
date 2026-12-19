package com.christmasquiz.tv.core;

import org.json.JSONArray;
import org.json.JSONObject;

import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;

/** Current weather for the lobby, from Open-Meteo (free, no account). Only the town typed in Settings is sent. */
public final class Weather {
    private volatile String place = "";
    private volatile JSONObject now; // { place, temp, icon, text } or { error }, or null
    private String foundFor; private double lat, lon; private String foundName;
    private final Runnable onChange;
    private Thread loop;
    private final Object wake = new Object();

    public Weather(Runnable onChange) { this.onChange = onChange; }

    public JSONObject current() { return now; }

    /** Sets the town (empty hides the weather) and checks it now, then every 15 minutes. */
    public synchronized void setPlace(String p) {
        p = p == null ? "" : p.trim();
        boolean same = p.equals(place);
        place = p;
        if (loop == null) {
            loop = new Thread(this::run, "weather");
            loop.setDaemon(true);
            loop.start();
        } else if (!same) {
            synchronized (wake) { wake.notifyAll(); }
        }
    }

    private void run() {
        while (true) {
            refresh();
            synchronized (wake) { try { wake.wait(15 * 60 * 1000L); } catch (InterruptedException e) { return; } }
        }
    }

    private void refresh() {
        String p = place;
        if (p.isEmpty()) { now = null; onChange.run(); return; }
        try {
            if (!p.equals(foundFor)) {
                JSONObject g = get("https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&format=json&name=" + URLEncoder.encode(p, "UTF-8"));
                JSONArray r = g.optJSONArray("results");
                if (r == null || r.length() == 0) { foundFor = null; now = Js.o("error", "Couldn't find \"" + p + "\""); onChange.run(); return; }
                JSONObject hit = r.getJSONObject(0);
                lat = hit.optDouble("latitude"); lon = hit.optDouble("longitude"); foundName = hit.optString("name", p); foundFor = p;
            }
            JSONObject w = get("https://api.open-meteo.com/v1/forecast?latitude=" + lat + "&longitude=" + lon + "&current=temperature_2m,weather_code,is_day&timezone=auto");
            JSONObject c = w.optJSONObject("current");
            if (c == null) return;
            String[] d = describe(c.optInt("weather_code", -1), c.optInt("is_day", 1) != 0);
            now = Js.o("place", foundName, "temp", (int) Math.round(c.optDouble("temperature_2m")), "icon", d[0], "text", d[1]);
        } catch (Exception e) {
            // keep showing the last reading if a check fails; say so if there isn't one
            if (now == null || now.has("error")) now = Js.o("error", "Couldn't get the weather (" + e.getClass().getSimpleName() + ")");
        }
        onChange.run();
    }

    // WMO weather codes -> an emoji and a few words.
    private static String[] describe(int code, boolean day) {
        if (code == 0) return new String[]{day ? "☀️" : "🌙", "Clear"};
        if (code == 1 || code == 2) return new String[]{day ? "🌤️" : "☁️", code == 1 ? "Mostly clear" : "Partly cloudy"};
        if (code == 3) return new String[]{"☁️", "Cloudy"};
        if (code == 45 || code == 48) return new String[]{"🌫️", "Foggy"};
        if (code >= 51 && code <= 57) return new String[]{"🌦️", "Drizzle"};
        if (code >= 61 && code <= 67) return new String[]{"🌧️", code >= 66 ? "Freezing rain" : "Rain"};
        if (code >= 71 && code <= 77) return new String[]{"❄️", "Snow"};
        if (code >= 80 && code <= 82) return new String[]{"🌦️", "Showers"};
        if (code == 85 || code == 86) return new String[]{"🌨️", "Snow showers"};
        if (code >= 95) return new String[]{"⛈️", "Thunderstorms"};
        return new String[]{"🌡️", ""};
    }

    private static JSONObject get(String url) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(8000);
        c.setReadTimeout(10000);
        c.setRequestProperty("User-Agent", "ChristmasQuiz/1.0 (family quiz app)");
        if (c.getResponseCode() != 200) throw new Exception("HTTP " + c.getResponseCode());
        return Js.parseObject(Js.readText(c.getInputStream()));
    }
}
