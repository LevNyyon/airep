package com.nyyon.phoneline;

// Keypad tones as sound: two sine waves per key, the way every phone keypad sounds. Envoy "presses" keys by
// playing them into the call, because nothing of ours can press the phone's own keypad during a call.
// The same numbers as Envoy's bridge on a computer (phone/bridge.mjs there). Lines differ: these three tune it.
// Plain Java on purpose: `java com.nyyon.phoneline.Tones` checks it on any computer (build.sh does).
final class Tones {
    static final int RATE = 16000, MS = 200, GAP_MS = 120;
    static final double LEVEL = 0.3;
    private static final int[] ROWS = { 697, 770, 852, 941 }, COLS = { 1209, 1336, 1477 };
    private static final String PAD = "123456789*0#";

    // PCM16, mono, 16 kHz, low byte first. A sign that is no key is a silence of the same length.
    static byte[] of(String keys) {
        int on = RATE * MS / 1000, per = RATE * (MS + GAP_MS) / 1000;
        byte[] pcm = new byte[keys.length() * per * 2];
        for (int k = 0; k < keys.length(); k++) {
            int i = PAD.indexOf(keys.charAt(k));
            if (i < 0) continue;
            for (int s = 0; s < on; s++) {
                double t = 2 * Math.PI * s / RATE;
                int v = (int) Math.round(32767 * LEVEL * (Math.sin(ROWS[i / 3] * t) + Math.sin(COLS[i % 3] * t)));
                pcm[(k * per + s) * 2] = (byte) v;
                pcm[(k * per + s) * 2 + 1] = (byte) (v >> 8);
            }
        }
        return pcm;
    }

    static int millis(byte[] pcm) {
        return pcm.length / 2 * 1000 / RATE;
    }

    // how much of one frequency is in a stretch of sound
    private static double power(byte[] pcm, int from, int count, double f) {
        double re = 0, im = 0;
        for (int s = 0; s < count; s++) {
            int v = (short) ((pcm[(from + s) * 2] & 0xff) | pcm[(from + s) * 2 + 1] << 8);
            double t = 2 * Math.PI * f * s / RATE;
            re += v * Math.cos(t);
            im += v * Math.sin(t);
        }
        return re * re + im * im;
    }

    // The check: every key sounds as its own two frequencies and as none of the other five, and the gap after it is silent.
    public static void main(String[] args) {
        int on = RATE * MS / 1000, per = RATE * (MS + GAP_MS) / 1000;
        byte[] pcm = of(PAD);
        if (millis(pcm) != PAD.length() * (MS + GAP_MS)) throw new AssertionError("wrong length");
        for (int k = 0; k < PAD.length(); k++) {
            double loudest = 0;
            for (int f : ROWS) loudest = Math.max(loudest, power(pcm, k * per, on, f));
            for (int r = 0; r < 4; r++) {
                boolean mine = r == k / 3;
                if (mine != power(pcm, k * per, on, ROWS[r]) > loudest / 10) throw new AssertionError("key " + PAD.charAt(k) + ": row " + ROWS[r]);
            }
            for (int c = 0; c < 3; c++) {
                boolean mine = c == k % 3;
                if (mine != power(pcm, k * per, on, COLS[c]) > loudest / 10) throw new AssertionError("key " + PAD.charAt(k) + ": column " + COLS[c]);
            }
            for (int s = on; s < per; s++)
                if (pcm[(k * per + s) * 2] != 0 || pcm[(k * per + s) * 2 + 1] != 0) throw new AssertionError("the gap after " + PAD.charAt(k) + " is not silent");
        }
        if (of("x1").length != 2 * per * 2) throw new AssertionError("a sign that is no key changed the length");
        System.out.println("ok");
    }
}
