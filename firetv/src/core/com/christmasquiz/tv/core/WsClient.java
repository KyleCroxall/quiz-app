package com.christmasquiz.tv.core;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.Closeable;
import java.io.DataInputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.URI;
import java.security.SecureRandom;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLParameters;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;

/** A minimal secure WebSocket client (enough to talk to the neural voice service). */
final class WsClient implements Closeable {
    static final int TEXT = 1, BINARY = 2, CLOSE = 8, PING = 9, PONG = 10;

    static final class Frame {
        final int opcode;
        final byte[] data;
        Frame(int opcode, byte[] data) { this.opcode = opcode; this.data = data; }
        String text() { return new String(data, Js.UTF8); }
    }

    /** Thrown when the server refuses the upgrade; carries its Date header for clock correction. */
    static final class HandshakeException extends IOException {
        final int status;
        final String serverDate;
        HandshakeException(int status, String serverDate) { super("Voice service refused the connection (" + status + ")"); this.status = status; this.serverDate = serverDate; }
    }

    private static final SecureRandom RNG = new SecureRandom();
    private final SSLSocket socket;
    private final DataInputStream in;
    private final OutputStream out;

    private WsClient(SSLSocket socket, InputStream in) throws IOException {
        this.socket = socket;
        this.in = new DataInputStream(in);
        this.out = socket.getOutputStream();
    }

    static WsClient connect(String url, Map<String, String> headers, int timeoutMs) throws IOException {
        URI u = URI.create(url);
        String host = u.getHost();
        int port = u.getPort() > 0 ? u.getPort() : 443;
        Socket raw = new Socket();
        raw.connect(new InetSocketAddress(host, port), timeoutMs);
        raw.setSoTimeout(timeoutMs);
        SSLSocket ssl = (SSLSocket) ((SSLSocketFactory) SSLSocketFactory.getDefault()).createSocket(raw, host, port, true);
        try {
            SSLParameters p = ssl.getSSLParameters();
            p.setEndpointIdentificationAlgorithm("HTTPS");
            ssl.setSSLParameters(p);
        } catch (Throwable ignored) {
            // Older Android: checked below with the platform hostname verifier instead.
        }
        ssl.startHandshake();
        if (!HttpsURLConnection.getDefaultHostnameVerifier().verify(host, ssl.getSession()) && isAndroid()) {
            ssl.close();
            throw new IOException("Certificate doesn't match " + host);
        }

        byte[] keyBytes = new byte[16];
        RNG.nextBytes(keyBytes);
        StringBuilder req = new StringBuilder();
        String path = u.getRawPath() + (u.getRawQuery() != null ? "?" + u.getRawQuery() : "");
        req.append("GET ").append(path).append(" HTTP/1.1\r\n");
        req.append("Host: ").append(host).append("\r\n");
        req.append("Upgrade: websocket\r\nConnection: Upgrade\r\n");
        req.append("Sec-WebSocket-Key: ").append(Js.base64(keyBytes)).append("\r\n");
        req.append("Sec-WebSocket-Version: 13\r\n");
        for (Map.Entry<String, String> h : headers.entrySet()) req.append(h.getKey()).append(": ").append(h.getValue()).append("\r\n");
        req.append("\r\n");
        OutputStream o = ssl.getOutputStream();
        o.write(req.toString().getBytes(Js.UTF8));
        o.flush();

        InputStream in = new BufferedInputStream(ssl.getInputStream());
        String status = readLine(in);
        Map<String, String> resp = new LinkedHashMap<>();
        for (String line; !(line = readLine(in)).isEmpty(); ) {
            int c = line.indexOf(':');
            if (c > 0) resp.put(line.substring(0, c).trim().toLowerCase(Locale.ROOT), line.substring(c + 1).trim());
        }
        String[] parts = status.split(" ");
        int code = parts.length > 1 ? parseInt(parts[1]) : 0;
        if (code != 101) {
            ssl.close();
            throw new HandshakeException(code, resp.get("date"));
        }
        return new WsClient(ssl, in);
    }

    private static boolean isAndroid() {
        return String.valueOf(System.getProperty("java.vm.name")).toLowerCase(Locale.ROOT).contains("dalvik");
    }

    private static int parseInt(String s) {
        try { return Integer.parseInt(s.trim()); } catch (NumberFormatException e) { return 0; }
    }

    private static String readLine(InputStream in) throws IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        int c;
        while ((c = in.read()) != -1) {
            if (c == '\n') break;
            if (c != '\r') b.write(c);
        }
        if (c == -1 && b.size() == 0) throw new EOFException("Connection closed during handshake");
        return new String(b.toByteArray(), Js.UTF8);
    }

    void sendText(String text) throws IOException {
        send(TEXT, text.getBytes(Js.UTF8));
    }

    private synchronized void send(int opcode, byte[] payload) throws IOException {
        ByteArrayOutputStream f = new ByteArrayOutputStream(payload.length + 14);
        f.write(0x80 | opcode);
        int len = payload.length;
        if (len < 126) f.write(0x80 | len);
        else if (len < 65536) { f.write(0x80 | 126); f.write(len >> 8); f.write(len); }
        else { f.write(0x80 | 127); for (int i = 7; i >= 0; i--) f.write(i >= 4 ? 0 : (len >>> (8 * i))); }
        byte[] mask = new byte[4];
        RNG.nextBytes(mask);
        f.write(mask);
        for (int i = 0; i < len; i++) f.write(payload[i] ^ mask[i & 3]);
        out.write(f.toByteArray());
        out.flush();
    }

    /** Next complete text/binary message; answers pings; returns a CLOSE frame when the server hangs up. */
    Frame read() throws IOException {
        ByteArrayOutputStream msg = null;
        int msgOpcode = 0;
        while (true) {
            int b0 = in.readUnsignedByte(), b1 = in.readUnsignedByte();
            boolean fin = (b0 & 0x80) != 0;
            int opcode = b0 & 0x0f;
            long len = b1 & 0x7f;
            if (len == 126) len = in.readUnsignedShort();
            else if (len == 127) len = in.readLong();
            if (len > 50_000_000) throw new IOException("Frame too large");
            byte[] mask = null;
            if ((b1 & 0x80) != 0) { mask = new byte[4]; in.readFully(mask); }
            byte[] data = new byte[(int) len];
            in.readFully(data);
            if (mask != null) for (int i = 0; i < data.length; i++) data[i] ^= mask[i & 3];

            if (opcode == PING) { send(PONG, data); continue; }
            if (opcode == PONG) continue;
            if (opcode == CLOSE) return new Frame(CLOSE, data);
            if (opcode == 0) { if (msg != null) msg.write(data); }
            else { msg = new ByteArrayOutputStream(); msg.write(data); msgOpcode = opcode; }
            if (fin && msg != null) return new Frame(msgOpcode, msg.toByteArray());
        }
    }

    @Override
    public void close() {
        try { send(CLOSE, new byte[] {3, (byte) 232}); } catch (Exception ignored) {}
        try { socket.close(); } catch (Exception ignored) {}
    }
}
