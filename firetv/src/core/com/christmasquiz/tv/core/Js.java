package com.christmasquiz.tv.core;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.Charset;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;

/** Small JSON / IO helpers. Written against the old org.json that ships with Android. */
public final class Js {
    private Js() {}

    public static final Charset UTF8 = Charset.forName("UTF-8");

    public static JSONObject o(Object... kv) {
        JSONObject j = new JSONObject();
        for (int i = 0; i + 1 < kv.length; i += 2) put(j, (String) kv[i], kv[i + 1]);
        return j;
    }

    public static JSONObject put(JSONObject j, String k, Object v) {
        try {
            j.put(k, v == null ? JSONObject.NULL : v);
        } catch (JSONException e) {
            throw new IllegalArgumentException(e);
        }
        return j;
    }

    public static JSONArray arr(Collection<?> items) {
        JSONArray a = new JSONArray();
        for (Object x : items) a.put(x == null ? JSONObject.NULL : x);
        return a;
    }

    public static JSONObject parseObject(String s) {
        try {
            return new JSONObject(s);
        } catch (JSONException e) {
            throw new IllegalArgumentException(e.getMessage());
        }
    }

    /** Parses a JSON object or array; throws IllegalArgumentException with a readable message. */
    public static Object parse(String s) {
        String t = s.trim();
        try {
            return t.startsWith("[") ? new JSONArray(t) : new JSONObject(t);
        } catch (JSONException e) {
            throw new IllegalArgumentException(e.getMessage());
        }
    }

    public static JSONObject copy(JSONObject j) {
        return parseObject(j.toString());
    }

    public static String pretty(JSONObject j) {
        try {
            return j.toString(2);
        } catch (JSONException e) {
            return j.toString();
        }
    }

    public static boolean isNull(Object v) {
        return v == null || v == JSONObject.NULL;
    }

    /** JavaScript-style truthiness. */
    public static boolean truthy(Object v) {
        if (isNull(v)) return false;
        if (v instanceof Boolean) return (Boolean) v;
        if (v instanceof Number) { double d = ((Number) v).doubleValue(); return d != 0 && !Double.isNaN(d); }
        if (v instanceof String) return !((String) v).isEmpty();
        return true;
    }

    /** JavaScript Number(v), NaN when not a number. */
    public static double num(Object v) {
        if (isNull(v)) return 0;
        if (v instanceof Number) return ((Number) v).doubleValue();
        if (v instanceof Boolean) return ((Boolean) v) ? 1 : 0;
        String s = String.valueOf(v).trim();
        if (s.isEmpty()) return 0;
        try { return Double.parseDouble(s); } catch (NumberFormatException e) { return Double.NaN; }
    }

    /** Number(v) || fallback */
    public static int intOr(Object v, int fallback) {
        double d = num(v);
        return (d == 0 || Double.isNaN(d)) ? fallback : (int) d;
    }

    /** Integer value when v is a whole JSON number, else null (like Number.isInteger). */
    public static Integer wholeNumber(Object v) {
        if (!(v instanceof Number)) return null;
        double d = ((Number) v).doubleValue();
        if (Double.isNaN(d) || Double.isInfinite(d) || d != Math.floor(d)) return null;
        return (int) d;
    }

    /** String(v) like JavaScript, "" for null/undefined. */
    public static String str(Object v) {
        return isNull(v) ? "" : String.valueOf(v);
    }

    public static List<String> strings(JSONArray a) {
        List<String> out = new ArrayList<>();
        if (a == null) return out;
        for (int i = 0; i < a.length(); i++) out.add(str(a.opt(i)));
        return out;
    }

    public static String join(List<String> parts, String sep) {
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < parts.size(); i++) { if (i > 0) b.append(sep); b.append(parts.get(i)); }
        return b.toString();
    }

    // ---------------------------------------------------------------- io
    public static byte[] readAll(InputStream in) throws IOException {
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return out.toByteArray();
        } finally {
            in.close();
        }
    }

    public static String readText(InputStream in) throws IOException {
        return new String(readAll(in), UTF8);
    }

    public static String readText(File f) throws IOException {
        return readText(new java.io.FileInputStream(f));
    }

    /** Writes via a temp file so a crash never leaves half a file behind. */
    public static void writeText(File f, String text) throws IOException {
        writeBytes(f, text.getBytes(UTF8));
    }

    public static void writeBytes(File f, byte[] data) throws IOException {
        File tmp = new File(f.getPath() + ".tmp");
        OutputStream o = new FileOutputStream(tmp);
        try { o.write(data); } finally { o.close(); }
        if (!tmp.renameTo(f)) {
            f.delete();
            if (!tmp.renameTo(f)) throw new IOException("Couldn't save " + f.getName());
        }
    }

    // ---------------------------------------------------------------- encoding
    private static final char[] HEX = "0123456789abcdef".toCharArray();

    public static String hex(byte[] b) {
        char[] c = new char[b.length * 2];
        for (int i = 0; i < b.length; i++) { c[i * 2] = HEX[(b[i] >> 4) & 15]; c[i * 2 + 1] = HEX[b[i] & 15]; }
        return new String(c);
    }

    private static final char[] B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/".toCharArray();

    public static String base64(byte[] d) {
        StringBuilder sb = new StringBuilder((d.length + 2) / 3 * 4);
        for (int i = 0; i < d.length; i += 3) {
            int b0 = d[i] & 255, b1 = i + 1 < d.length ? d[i + 1] & 255 : 0, b2 = i + 2 < d.length ? d[i + 2] & 255 : 0;
            sb.append(B64[b0 >> 2]).append(B64[((b0 & 3) << 4) | (b1 >> 4)]);
            sb.append(i + 1 < d.length ? B64[((b1 & 15) << 2) | (b2 >> 6)] : '=');
            sb.append(i + 2 < d.length ? B64[b2 & 63] : '=');
        }
        return sb.toString();
    }
}
