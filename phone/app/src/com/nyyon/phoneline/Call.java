package com.nyyon.phoneline;

import android.annotation.SuppressLint;
import android.content.Context;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioTrack;
import android.net.Uri;
import android.os.Bundle;
import android.telecom.TelecomManager;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebView;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.Socket;
import java.net.URL;
import java.nio.charset.StandardCharsets;

// One call, from hello to hang up: the helper's sound on one side, a live voice session on the other.
// Either a call that came in and is picked up (AI Rep answers it), or a call Envoy makes: then this class
// also dials it, waits for the pick up, and plays the keys Envoy presses. The session runs in a hidden web page (assets/line.html), because the
// phone's own browser engine already speaks WebRTC. This class is the page's hands: sound in and out,
// and the requests to AI Rep, which carry the line code and so never go through the page.
final class Call {
    private final Line line;
    private final String caller;
    private final SharedPreferences prefs;
    private final Handler main = new Handler(Looper.getMainLooper());
    private Socket sound;
    private OutputStream toCaller;
    private WebView page;
    private volatile boolean live, over;
    private final boolean test; // "Hear your rep": no phone call, the rep's greeting on this phone's speaker
    private AudioTrack speaker;
    private final boolean out; // a call Envoy makes through this phone
    private final String errand, taken; // which errand, and the call the phone took from Envoy for it
    private volatile boolean dialed; // Envoy's call left this phone
    private volatile long toneUntil; // while keys sound on the line, Envoy's own sound waits
    // Envoy's sound and keys on their way into the call, in order. Its first sentence comes all at once, and the page must not wait for the phone to take it.
    private final java.util.concurrent.LinkedBlockingQueue<byte[]> toLine = new java.util.concurrent.LinkedBlockingQueue<>();

    Call(Line line, String caller, boolean test) {
        this(line, caller, test, null, null);
    }

    // Envoy's call: the phone took it from /line/next and places it now
    Call(Line line, String errand, String taken) {
        this(line, null, false, errand, taken);
    }

    private Call(Line line, String caller, boolean test, String errand, String taken) {
        this.line = line;
        this.caller = caller;
        this.test = test;
        this.errand = errand;
        this.taken = taken;
        out = errand != null;
        prefs = prefs(line);
    }

    // Does this call hold the phone's line? A test never does, and Envoy's only once it was dialed: until then
    // a call that comes in goes first, and ending this one hangs nothing up.
    boolean onLine() {
        return !test && (!out || dialed);
    }

    // another call took the phone before this one got on the line: a test just stops, Envoy's errand is told why
    void giveWay() {
        end("the phone went on another call", out ? "The phone was busy with another call." : "");
    }

    static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences("line", 0);
    }

    // Is there anyone to hand a call to? Without that the phone just rings as it always did.
    static boolean ready(Context context) {
        SharedPreferences p = prefs(context);
        return p.getBoolean("echo", false) || p.getString("secret", null) != null;
    }

    void start() {
        if (test) {
            speaker = new AudioTrack.Builder()
                    .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
                    .setAudioFormat(new AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(16000).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                    .setBufferSizeInBytes(16000).build();
            speaker.play();
            main.post(this::open);
            main.postDelayed(() -> end("the test is over"), 14000);
            return;
        }
        if (out) { // nobody is on the line yet: the page opens the voice session, then asks for the number to be dialed
            main.post(this::open);
            return;
        }
        new Thread(this::pump, "sound").start();
    }

    // The call's sound, for as long as the call lasts: what the other side says goes to the page, 20 ms at a time.
    private void pump() {
        try {
            sound = line.helper("sound");
            toCaller = sound.getOutputStream();
            if (out) { // the page holds Envoy's first sentence and plays it now
                new Thread(this::speak, "say").start();
                main.post(() -> {
                    if (page != null) page.evaluateJavascript("opened()", null);
                });
            }
            DataInputStream fromCaller = new DataInputStream(sound.getInputStream());
            byte[] frame = new byte[640]; // 20 ms of 16 kHz
            if (prefs.getBoolean("echo", false) && !out) {
                Line.say("Echo test: the caller hears their own voice back");
                for (;;) {
                    fromCaller.readFully(frame);
                    toCaller.write(frame);
                }
            }
            if (!out) main.post(this::open);
            for (;;) {
                fromCaller.readFully(frame);
                if (!live) continue; // nobody is listening yet
                String piece = Base64.encodeToString(frame, Base64.NO_WRAP);
                main.post(() -> {
                    if (page != null) page.evaluateJavascript("caller('" + piece + "')", null);
                });
            }
        } catch (IOException e) {
            end("the call's sound stopped", out ? "The phone stopped carrying the sound and the call was ended." : "");
        }
    }

    private void speak() {
        try {
            while (!over) {
                byte[] next = toLine.poll(500, java.util.concurrent.TimeUnit.MILLISECONDS);
                if (next != null) toCaller.write(next);
            }
        } catch (IOException | InterruptedException e) { /* the call's sound is gone: pump ends the call */ }
    }

    // Envoy's page has its voice session and hands over the number: dial it and wait until somebody picks up.
    @JavascriptInterface public void dial(String to) {
        String number = to == null ? "" : to.replaceAll("[^\\d+]", "");
        new Thread(() -> {
            try {
                if (!number.matches("\\+?\\d{3,15}")) {
                    end("no number to dial", "Envoy gave the phone no number it can dial.");
                    return;
                }
                if (over) return; // it already gave way
                if (!line.free()) { // a call came in while Envoy's voice was opening: that one goes first
                    end("the phone is on another call", "The phone was busy with another call.");
                    return;
                }
                Line.say("Dialing " + number);
                dialed = true;
                line.getSystemService(TelecomManager.class).placeCall(Uri.fromParts("tel", number, null), new Bundle());
                long t0 = System.currentTimeMillis();
                boolean left = false; // the phone got as far as dialing
                for (int blind = 0; ; Thread.sleep(400)) {
                    if (over) return;
                    String now = line.callState();
                    long waited = System.currentTimeMillis() - t0;
                    if (now.equals("active")) break;
                    blind = now.equals("unknown") ? blind + 1 : 0;
                    if (blind > 8) {
                        end("the phone lost track of the call", "The phone could not follow the call and ended it.");
                        return;
                    }
                    if (now.equals("dialing") || now.equals("ringing")) left = true;
                    else if (now.equals("idle") && (left || waited > 8000)) {
                        end("the call did not connect", left ? "The call did not connect: the line was busy or nobody picked up." : "The phone did not place the call.");
                        return;
                    }
                    if (waited > 60000) {
                        end("nobody picked up");
                        return;
                    }
                }
                Line.say("Picked up");
                live = true;
                main.post(() -> {
                    if (page != null) page.evaluateJavascript("answered()", null);
                });
                pump();
            } catch (Exception e) {
                end("could not place the call: " + e.getMessage(), "The phone could not place the call.");
            }
        }, "dial").start();
    }

    // Envoy presses keys: they sound on the line as tones, and Envoy's own sound waits for them. Gives back how long they take.
    @JavascriptInterface public int keys(String keys) {
        try {
            byte[] pcm = Tones.of(keys == null ? "" : keys);
            toneUntil = System.currentTimeMillis() + Tones.millis(pcm);
            // ponytail: keys pressed while the first sentence still plays would sound after it; no line asks for keys that early
            if (toCaller != null) toLine.add(pcm);
            return Tones.millis(pcm);
        } catch (RuntimeException e) {
            return 0;
        }
    }

    // the page is done with the call: what happened, and (when Envoy did not get to finish) why, for the errand
    @JavascriptInterface public void done(String what, String why) {
        end(what, why);
    }

    // the phone itself says the call is gone
    void hungUp() {
        if (out && !dialed) return; // not dialed yet: a free phone is what it waits for
        if (!out) end("the phone hung up");
        else if (live) end("the other side hung up");
        else end("the call did not connect", "The call did not connect: the line was busy or nobody picked up.");
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void open() {
        if (over) return;
        try (InputStream in = line.getAssets().open(out ? "out.html" : "line.html")) { // Envoy's page, or AI Rep's
            ByteArrayOutputStream html = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            for (int n; (n = in.read(buf)) > 0;) html.write(buf, 0, n);
            page = new WebView(line.getApplicationContext());
            page.getSettings().setJavaScriptEnabled(true);
            page.getSettings().setMediaPlaybackRequiresUserGesture(false);
            page.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false); // it is never on screen, and must not be slowed for that
            page.addJavascriptInterface(this, "Native");
            page.setWebChromeClient(new WebChromeClient() {
                @Override public boolean onConsoleMessage(ConsoleMessage m) {
                    Line.say("page: " + m.message());
                    return true;
                }
            });
            // the page is ours and loads nothing from the network; the address only makes it a secure page
            page.loadDataWithBaseURL("https://phoneline.invalid/", html.toString("UTF-8"), "text/html", "utf-8", null);
        } catch (Exception e) {
            end("could not start the voice session: " + e.getMessage(), out ? "The phone could not open the call with Envoy." : "");
        }
    }

    // ---- what the page can ask for

    @JavascriptInterface public String config() {
        try {
            if (out) return new JSONObject().put("errand", errand).put("call", taken).toString();
            return new JSONObject().put("say", prefs.getString("greeting", "")).put("real", !test && prefs.getBoolean("real", false))
                    .put("caller", caller == null ? "" : caller).toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    // A request to this business's doors in AI Rep, or to this office's doors in Envoy.
    // The answer comes back as posted(id, status, callId, text, number, wait, first).
    @JavascriptInterface public void post(int id, String path, String body, boolean sdp) {
        new Thread(() -> {
            String[] r = out ? post(prefs.getString("e_address", ""), "x-envoy-line", prefs.getString("e_secret", ""), path, body, sdp, null)
                    : request(prefs, path, body, sdp, caller);
            String answer = "posted(" + id + "," + r[0] + "," + JSONObject.quote(r[1]) + "," + JSONObject.quote(r[2]) + "," + JSONObject.quote(r[3]) + "," + JSONObject.quote(r[4]) + "," + JSONObject.quote(r[5]) + ")";
            main.post(() -> {
                if (page != null) page.evaluateJavascript(answer, null);
            });
        }).start();
    }

    // One POST to AI Rep with the line code. Gives back the status (0 when it never got there), the call id and the text.
    static String[] request(SharedPreferences prefs, String path, String body, boolean sdp, String caller) {
        return post(prefs.getString("address", ""), "x-airep-line", prefs.getString("secret", ""), path, body, sdp, caller);
    }

    // The same for any address and either product: AI Rep reads the code in x-airep-line, Envoy in x-envoy-line.
    static String header(String product) {
        return product.equals("envoy") ? "x-envoy-line" : "x-airep-line";
    }

    static String[] post(String address, String header, String secret, String path, String body, boolean sdp, String caller) {
        int status = 0;
        String text = "", callId = null, number = null, wait = null, first = null;
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(address + path).openConnection();
            c.setRequestMethod("POST");
            c.setConnectTimeout(8000);
            c.setReadTimeout(20000);
            c.setDoOutput(true);
            c.setRequestProperty("content-type", sdp ? "application/sdp" : "application/json");
            c.setRequestProperty(header, secret);
            if (caller != null) c.setRequestProperty("x-caller", caller);
            c.getOutputStream().write(body.getBytes(StandardCharsets.UTF_8));
            status = c.getResponseCode();
            callId = c.getHeaderField("x-call-id");
            number = c.getHeaderField("x-number"); // Envoy's voice door: whom to dial, and how long the call may wait
            wait = c.getHeaderField("x-max-wait");
            first = c.getHeaderField("x-opening"); // and how to say its first sentence (none when a menu comes first)
            try (InputStream in = status < 400 ? c.getInputStream() : c.getErrorStream()) {
                ByteArrayOutputStream all = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                for (int n; in != null && (n = in.read(buf)) > 0;) all.write(buf, 0, n);
                text = all.toString("UTF-8");
            }
        } catch (IOException e) {
            text = String.valueOf(e.getMessage());
        }
        return new String[] { String.valueOf(status), callId == null ? "" : callId, text, number == null ? "" : number, wait == null ? "" : wait, first == null ? "" : first };
    }

    // Says hello to AI Rep with the line code: Rep learns the phone is there, we learn the business and its greeting.
    // Gives back the business's name, or throws with words a person can read.
    static String hello(Context context) throws Exception {
        SharedPreferences p = prefs(context);
        JSONObject biz = hello(p.getString("address", ""), "rep", p.getString("secret", ""), p.getBoolean("real", false));
        keep(p, biz);
        return biz.optString("name");
    }

    // What AI Rep says about the business this code answers for now: its name, its greeting and its doors. The code can
    // be moved to another business, from the laptop or from the app, and then the address follows. Only within the
    // same AI Rep: an answer can not send the code to another host.
    static void keep(SharedPreferences p, JSONObject biz) {
        SharedPreferences.Editor e = p.edit().putString("business", biz.optString("name")).putString("greeting", biz.optString("greeting")).putString("business_id", biz.optString("id"));
        try {
            String doors = biz.optString("doors").replaceAll("/+$", ""), now = p.getString("address", "");
            if (doors.startsWith("https://") && doors.contains("/api/b/") && String.valueOf(new URL(doors).getHost()).equals(new URL(now).getHost())) e.putString("address", doors);
        } catch (IOException bad) { /* keep the address we have */ }
        e.apply();
    }

    // The same hello to Envoy, which makes its calls from this phone.
    static String helloEnvoy(Context context) throws Exception {
        SharedPreferences p = prefs(context);
        JSONObject office = hello(p.getString("e_address", ""), "envoy", p.getString("e_secret", ""), true);
        p.edit().putString("e_office", office.optString("name")).apply();
        return office.optString("name");
    }

    // One hello with a code, to "rep" or to "envoy". Gives back what that product says about itself.
    static JSONObject hello(String address, String product, String secret, boolean real) throws Exception {
        String name = product.equals("envoy") ? "Envoy" : "AI Rep";
        JSONObject me = new JSONObject().put("device", android.os.Build.MANUFACTURER + " " + android.os.Build.MODEL)
                .put("android", android.os.Build.VERSION.RELEASE).put("mode", real ? "real" : "practice");
        String[] r = post(address, header(product), secret, "/line/hello", me.toString(), false, null);
        if (r[0].equals("0")) throw new IOException("Could not reach " + name + ". Is the phone online?");
        if (r[0].equals("401")) throw new TurnedOff(name);
        if (r[0].equals("404")) throw new IOException(name + " at this address does not connect phones yet (404). Update it, then try again.");
        if (!r[0].equals("200")) throw new IOException(name + " did not answer (" + r[0] + ").");
        return new JSONObject(r[2]);
    }

    static final class TurnedOff extends IOException {
        TurnedOff(String name) { super(name + " does not take this code. Make a new one on its Phone line page, \"Connect a phone\"."); }
    }

    // what the rep says, on its way into the call
    @JavascriptInterface public void rep(String piece) {
        try {
            if (!out) live = true;
            byte[] sound = Base64.decode(piece, Base64.DEFAULT);
            if (test) speaker.write(sound, 0, sound.length);
            else if (toCaller == null || System.currentTimeMillis() < toneUntil) return; // nobody on the line yet, or keys are sounding
            else if (out) toLine.add(sound);
            else toCaller.write(sound);
        } catch (IOException | RuntimeException e) {
            end("the call's sound stopped");
        }
    }

    @JavascriptInterface public void listening() {
        live = true;
    }

    @JavascriptInterface public void log(String what, String text) {
        Line.say(what + ": " + text);
    }

    @JavascriptInterface public void over(String why) {
        end(why);
    }

    void end(String what) {
        end(what, "");
    }

    void end(String what, String why) {
        if (over) return;
        over = true;
        Line.say("Call ended: " + what);
        try {
            if (sound != null) sound.close();
            if (speaker != null) speaker.release();
        } catch (IOException | RuntimeException e) { /* closed */ }
        main.post(() -> {
            if (page == null) return;
            page.evaluateJavascript("stop(" + JSONObject.quote(why) + ")", null); // lets the page write the call's last lines, and for Envoy why it ended
            WebView closing = page;
            main.postDelayed(closing::destroy, 4000);
            page = null;
        });
        line.ended(this);
    }
}
