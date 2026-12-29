package com.nyyon.phoneline;

import com.google.zxing.BinaryBitmap;
import com.google.zxing.PlanarYUVLuminanceSource;
import com.google.zxing.ReaderException;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.qrcode.QRCodeReader;

import java.net.URLDecoder;

// A line code, as AI Rep hands it out: https://<address>/api/b/<business>#<secret>.
// It reaches the app as the square code on AI Rep's Setup page, as a link, or pasted.
// Plain Java on purpose: `java com.nyyon.phoneline.Code` checks it on any computer (build.sh does).
final class Code {
    final String address, secret;

    private Code(String address, String secret) {
        this.address = address;
        this.secret = secret;
    }

    String host() {
        return address.substring(8).split("/")[0];
    }

    // The code in what was scanned, opened or pasted. Null when there is none.
    static Code parse(String text) {
        if (text == null) return null;
        text = text.trim();
        Code c = plain(text);
        // the square on the Setup page: https://<address>/phone/link#<the code, url encoded>
        if (c == null && text.indexOf('#') >= 0) c = plain(decode(text.substring(text.indexOf('#') + 1)));
        // the link that page opens: phoneline://link?c=<the code, url encoded>, from Envoy with &p=envoy after it
        if (c == null && text.startsWith("phoneline://") && text.contains("c=")) c = plain(decode(text.substring(text.indexOf("c=") + 2).split("&")[0]));
        return c;
    }

    private static Code plain(String text) {
        int cut = text.lastIndexOf('#'), b = text.indexOf("/api/b/");
        if (!text.startsWith("https://") || b < 9 || cut < b + 8 || cut == text.length() - 1) return null;
        if (text.matches(".*\\s.*")) return null;
        return new Code(text.substring(0, cut).replaceAll("/+$", ""), text.substring(cut + 1));
    }

    private static String decode(String text) {
        try {
            return URLDecoder.decode(text.replace("+", "%2B"), "UTF-8");
        } catch (Exception e) {
            return "";
        }
    }

    // The text of a square code in one camera frame (its brightness bytes), or null.
    static String read(byte[] brightness, int width, int height) {
        try {
            return new QRCodeReader().decode(new BinaryBitmap(new HybridBinarizer(
                    new PlanarYUVLuminanceSource(brightness, width, height, 0, 0, width, height, false)))).getText();
        } catch (ReaderException | RuntimeException e) {
            return null;
        }
    }

    // The check: a code survives every way in, a picture of the Setup square reads back, and junk stays out.
    public static void main(String[] args) throws Exception {
        String code = "https://rep.example.com/api/b/demo-clinic#s3cr3t+/=x";
        String square = "https://rep.example.com/phone/link#" + java.net.URLEncoder.encode(code, "UTF-8").replace("+", "%20");
        String link = "phoneline://link?c=" + java.net.URLEncoder.encode(code, "UTF-8");
        for (String way : new String[] { code, " " + code + "\n", square, link, link + "&p=envoy" }) {
            Code c = parse(way);
            if (c == null || !c.address.equals("https://rep.example.com/api/b/demo-clinic") || !c.secret.equals("s3cr3t+/=x") || !c.host().equals("rep.example.com"))
                throw new AssertionError("lost the code in: " + way);
        }
        for (String junk : new String[] { "", "hello", "https://example.com/#x", "http://rep.example.com/api/b/demo#x", "https://rep.example.com/api/b/demo#",
                "https://rep.example.com/api/b/#x", "https://rep.example.com/phone/link#nothing", "https://a.b/api/b/demo#x y" })
            if (parse(junk) != null) throw new AssertionError("took junk for a code: " + junk);

        // a camera frame of the square: drawn 4 dots per cell with a white edge, read back
        com.google.zxing.common.BitMatrix m = new com.google.zxing.qrcode.QRCodeWriter().encode(square, com.google.zxing.BarcodeFormat.QR_CODE, 0, 0);
        int dot = 4, w = m.getWidth() * dot, h = m.getHeight() * dot;
        byte[] frame = new byte[w * h];
        for (int y = 0; y < h; y++)
            for (int x = 0; x < w; x++) frame[y * w + x] = (byte) (m.get(x / dot, y / dot) ? 20 : 235);
        if (!square.equals(read(frame, w, h))) throw new AssertionError("the square did not read back");
        if (read(new byte[w * h], w, h) != null) throw new AssertionError("read a code in a black frame");
        System.out.println("ok");
    }
}
