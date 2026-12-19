package com.christmasquiz.tv.core;

import com.google.zxing.EncodeHintType;
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel;
import com.google.zxing.qrcode.encoder.ByteMatrix;
import com.google.zxing.qrcode.encoder.Encoder;
import com.google.zxing.qrcode.encoder.QRCode;

import java.util.EnumMap;
import java.util.Map;

/** Join QR code as an SVG data URL (sharp at any size). */
final class Qr {
    private Qr() {}

    static String dataUrl(String text) {
        try {
            Map<EncodeHintType, Object> hints = new EnumMap<>(EncodeHintType.class);
            hints.put(EncodeHintType.CHARACTER_SET, "UTF-8");
            QRCode qr = Encoder.encode(text, ErrorCorrectionLevel.H, /* still scans with Santa sat in the middle */ hints);
            ByteMatrix m = qr.getMatrix();
            int margin = 1, w = m.getWidth(), h = m.getHeight();
            StringBuilder path = new StringBuilder();
            for (int y = 0; y < h; y++) {
                for (int x = 0; x < w; x++) {
                    if (m.get(x, y) != 1) continue;
                    int run = 1;
                    while (x + run < w && m.get(x + run, y) == 1) run++;
                    path.append('M').append(x + margin).append(' ').append(y + margin).append('h').append(run).append("v1h-").append(run).append('z');
                    x += run - 1;
                }
            }
            int size = w + margin * 2;
            String svg = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 " + size + " " + size + "\" width=\"480\" height=\"480\" shape-rendering=\"crispEdges\">"
                    + "<rect width=\"100%\" height=\"100%\" fill=\"#fff\"/><path fill=\"#000\" d=\"" + path + "\"/></svg>";
            return "data:image/svg+xml;base64," + Js.base64(svg.getBytes(Js.UTF8));
        } catch (Exception e) {
            return "";
        }
    }
}
