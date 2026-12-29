package com.nyyon.phoneline;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Iterator;

// The one screen. The page in assets/app.html draws it; this class tells the page where things stand
// (snapshot) and does what the person tapped (act). The line itself lives in Line and runs without this screen.
public class Main extends Activity {
    static final int PAPER = 0xFFFAFAF9;
    private WebView page;
    // What became of a code that was scanned, opened or pasted. The page shows it on a screen of its own:
    // "checking" (the note is the address), "done", "bad" (the note says why), or "" when there is nothing to show.
    private volatile String linkStage = "", linkNote = "";
    private volatile boolean picking; // "Switch business" is open
    private volatile String businesses = "[]"; // what AI Rep answered: the businesses this phone can answer for
    private String want; // which button opened the camera: "rep" or "envoy". A code is tried there first, then at the other

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        page = new WebView(this);
        page.setBackgroundColor(PAPER);
        page.setOverScrollMode(View.OVER_SCROLL_NEVER);
        page.getSettings().setJavaScriptEnabled(true);
        page.addJavascriptInterface(this, "Native");
        page.setWebViewClient(new WebViewClient() { // only our own page ever runs in here, so only it can reach "Native"
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return true;
            }
        });
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(PAPER);
        root.addView(page);
        root.setOnApplyWindowInsetsListener((v, insets) -> { // keep clear of the status bar, the camera hole and the keyboard
            Insets i = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
            v.setPadding(i.left, i.top, i.right, i.bottom);
            return WindowInsets.CONSUMED;
        });
        setContentView(root);
        int dark = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
        getWindow().getInsetsController().setSystemBarsAppearance(dark, dark); // dark icons on the light page
        page.loadUrl("file:///android_asset/app.html");
        onNewIntent(getIntent());
    }

    // A line code can arrive as a link (phoneline://link?c=...), from the page AI Rep shows after "Connect a phone".
    // Any page can make such a link, so nothing is connected until the person says yes to the address they see.
    @Override protected void onNewIntent(Intent intent) {
        String link = intent.getDataString();
        Code code = Code.parse(link);
        if (code == null) return;
        setIntent(new Intent(this, Main.class));
        new android.app.AlertDialog.Builder(this).setTitle("Connect this phone?")
                .setMessage("This phone will be the phone line of " + code.host() + ".")
                .setPositiveButton("Connect", (d, w) -> take(link, link.contains("&p=envoy") ? "envoy" : null)).setNegativeButton("Cancel", null).show();
    }

    @Override protected void onResume() {
        super.onResume();
        Line.changed = () -> runOnUiThread(this::push);
        if (!Line.state.equals("call")) Line.send(this, "up", null); // look again after a trip to Settings
        push();
    }

    @Override protected void onPause() {
        super.onPause();
        Line.changed = null;
    }

    @Override public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        // said no, or Android no longer asks: the switch in Settings still works
        if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            open(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()));
        push();
    }

    // the camera screen read a code off AI Rep's Setup page: the person pointed their phone at it, that is their yes
    @Override protected void onActivityResult(int request, int result, Intent data) {
        if (result == RESULT_OK && data != null) take(data.getStringExtra("code"), want);
        else if (data != null && data.getStringExtra("problem") != null) stage("bad", data.getStringExtra("problem"));
    }

    void push() {
        page.evaluateJavascript("window.render&&render(" + state() + ")", null);
    }

    boolean setting(String name) {
        try {
            return Settings.Global.getInt(getContentResolver(), name, 0) == 1;
        } catch (RuntimeException e) {
            return false; // not ours to read on this phone
        }
    }

    // Where things stand, for the page. No secret is in it: the page also builds the text a person gives their AI assistant.
    @JavascriptInterface public String state() {
        try {
            SharedPreferences prefs = Call.prefs(this);
            String state = Line.state, address = prefs.getString("address", "");
            boolean up = state.equals("on") || state.equals("call");
            boolean was = prefs.getBoolean("paired", false); // the app got into the phone at least once
            boolean paired = up || was && !state.equals("pair");
            boolean debug = paired || state.equals("pair") || setting("adb_wifi_enabled");
            boolean linked = prefs.getString("secret", null) != null, envoy = prefs.getString("e_secret", null) != null;
            JSONArray log = new JSONArray();
            synchronized (Line.log) {
                for (Iterator<String> i = Line.log.descendingIterator(); i.hasNext();) log.put(i.next());
            }
            return new JSONObject().put("state", state).put("words", Line.words(state)).put("up", up).put("was", was)
                    .put("notes", paired || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED)
                    .put("wifi", up || Line.wifi(this))
                    .put("developer", debug || setting(Settings.Global.DEVELOPMENT_SETTINGS_ENABLED))
                    .put("debug", debug).put("paired", paired)
                    .put("linked", linked).put("business", prefs.getString("business", "")).put("host", linked ? String.valueOf(Uri.parse(address).getHost()) : "")
                    .put("envoy", envoy).put("office", prefs.getString("e_office", "")).put("envoyHost", envoy ? String.valueOf(Uri.parse(prefs.getString("e_address", "")).getHost()) : "")
                    .put("envoyAgo", Line.envoyAt == 0 ? -1 : (System.currentTimeMillis() - Line.envoyAt) / 1000)
                    .put("envoyProblem", Line.envoyProblem == null ? "" : Line.envoyProblem).put("envoyLast", prefs.getString("e_lastCall", ""))
                    .put("real", prefs.getBoolean("real", false)).put("lastCall", prefs.getString("lastCall", ""))
                    .put("helloAgo", Line.helloAt == 0 ? -1 : (System.currentTimeMillis() - Line.helloAt) / 1000)
                    .put("helloProblem", Line.helloProblem == null ? "" : Line.helloProblem)
                    .put("linkStage", linkStage).put("linkNote", linkNote)
                    .put("picking", picking).put("businesses", new JSONArray(businesses)).put("here", prefs.getString("business_id", ""))
                    .put("log", log).put("device", Build.MANUFACTURER + " " + Build.MODEL).put("android", Build.VERSION.RELEASE)
                    .put("version", getPackageManager().getPackageInfo(getPackageName(), 0).versionName).toString();
        } catch (Exception e) {
            return "{\"state\":\"problem: " + e.getClass().getSimpleName() + "\",\"words\":\"The screen could not read the line\",\"log\":[]}";
        }
    }

    @JavascriptInterface public void act(String what, String arg) {
        runOnUiThread(() -> {
            SharedPreferences prefs = Call.prefs(this);
            switch (what) {
                case "notes": requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, 1); break;
                case "wifi": open(new Intent(Settings.ACTION_WIFI_SETTINGS)); break;
                case "about": open(new Intent(Settings.ACTION_DEVICE_INFO_SETTINGS)); break;
                case "pair": Line.send(this, "code", null); // and on to where the code shows
                case "developer": // the extra makes Settings scroll to "Wireless debugging" and light it up, where it knows how
                    open(new Intent(Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS).putExtra(":settings:fragment_args_key", "toggle_adb_wireless"));
                    break;
                case "scan":
                    want = arg;
                    startActivityForResult(new Intent(this, Scan.class), 7);
                    break;
                case "paste": take(arg, null); break;
                case "seen": stage("", null); break;
                case "pick": // "Switch business": ask AI Rep which businesses there are
                    picking = true;
                    businesses = "[]";
                    new Thread(() -> {
                        String[] r = Call.request(prefs, "/line/list", "{}", false, null);
                        try {
                            if (!r[0].equals("200")) throw new java.io.IOException();
                            JSONObject all = new JSONObject(r[2]);
                            prefs.edit().putString("business_id", all.optString("here")).apply();
                            businesses = all.getJSONArray("businesses").toString();
                            runOnUiThread(this::push);
                        } catch (Exception e) {
                            picking = false;
                            stage("bad", r[0].equals("0") ? "Could not reach AI Rep. Is the phone online?" : "This AI Rep can not list its businesses (" + r[0] + "). Update it, or switch on the computer, in Settings.");
                        }
                    }).start();
                    break;
                case "unpick": picking = false; break;
                case "move": // one tap on a business: the line moves there, on the phone and on the laptop at once
                    picking = false;
                    stage("checking", "AI Rep");
                    new Thread(() -> {
                        try {
                            String[] r = Call.request(prefs, "/line/move", new JSONObject().put("to", arg).toString(), false, null);
                            if (!r[0].equals("200")) throw new java.io.IOException("AI Rep could not move the line (" + r[0] + ").");
                            JSONObject biz = new JSONObject(r[2]);
                            Call.keep(prefs, biz);
                            Line.helloAt = System.currentTimeMillis();
                            Line.say("Now answering for " + biz.optString("name"));
                            Line.send(this, "up", null);
                            stage("done", "rep");
                        } catch (Exception e) {
                            stage("bad", String.valueOf(e.getMessage()));
                        }
                    }).start();
                    break;
                case "real":
                    prefs.edit().putBoolean("real", !prefs.getBoolean("real", false)).apply();
                    Line.send(this, "up", null); // tells AI Rep which of the two it is now
                    break;
                case "copy":
                    getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("Phone Line", arg));
                    break;
                case "share":
                    startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, arg), null));
                    break;
                default: Line.send(this, what, null); // test, restart, forget, forget-envoy, up
            }
            push();
        });
    }

    void open(Intent screen) {
        try {
            startActivity(screen);
        } catch (RuntimeException e) { // this phone has no such screen: Settings itself, then
            startActivity(new Intent(Settings.ACTION_SETTINGS));
        }
    }

    void stage(String stage, String note) {
        linkStage = stage;
        linkNote = note == null ? "" : note;
        runOnUiThread(this::push);
    }

    // A code, scanned, opened or pasted. It is AI Rep's or Envoy's: it is tried where the person said (the button they
    // tapped), then at the other. It counts once one of them has answered to it; until then nothing that was connected changes.
    void take(String text, String wanted) {
        Code code = Code.parse(text);
        if (code == null) {
            stage("bad", "That is not a phone code. On AI Rep's or Envoy's Phone line page click \"Connect a phone\" and use the code it shows.");
            return;
        }
        SharedPreferences prefs = Call.prefs(this);
        stage("checking", code.host());
        new Thread(() -> {
            Exception first = null;
            for (String product : "envoy".equals(wanted) ? new String[] { "envoy", "rep" } : new String[] { "rep", "envoy" }) {
                boolean envoy = product.equals("envoy");
                String a = envoy ? "e_address" : "address", s = envoy ? "e_secret" : "secret";
                try {
                    JSONObject who = Call.hello(code.address, product, code.secret, !envoy && prefs.getBoolean("real", false));
                    String oldAddress = prefs.getString(a, null), oldSecret = prefs.getString(s, null);
                    SharedPreferences.Editor e = prefs.edit().putString(a, code.address).putString(s, code.secret);
                    if (envoy) e.putString("e_office", who.optString("name"));
                    e.apply();
                    if (!envoy) Call.keep(prefs, who); // the name, the greeting, and the doors of the business it answers for
                    // the code this one replaces is told goodbye, so it does not stay open with no phone holding it
                    if (oldSecret != null && !oldSecret.equals(code.secret)) Call.post(oldAddress, Call.header(product), oldSecret, "/line/bye", "{}", false, null);
                    if (envoy) Line.envoyAt = System.currentTimeMillis();
                    else Line.helloAt = System.currentTimeMillis();
                    Line.say("Connected to " + (envoy ? "Envoy: " : "AI Rep: ") + who.optString("name"));
                    Line.send(this, "up", null);
                    stage("done", product);
                    return;
                } catch (Exception e) {
                    if (first == null) first = e;
                    // only "not my code" and "no such door" are worth asking the other product about
                    if (!(e instanceof Call.TurnedOff) && !String.valueOf(e.getMessage()).contains("(404)")) break;
                }
            }
            stage("bad", String.valueOf(first.getMessage()));
        }).start();
    }
}
