package com.nyyon.phoneline;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.RemoteInput;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;
import android.telecom.TelecomManager;
import android.telephony.TelephonyManager;
import android.util.Base64;
import android.util.Log;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.DataInputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.security.Signature;
import java.util.ArrayDeque;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

// The line itself. It stays up, keeps the sound helper running under the phone's debugging identity,
// and hands every call to the rep.
public class Line extends Service {
    static final String TAG = "PhoneLine";
    static final int PORT = 48211; // the sound helper, on this phone only
    // starting, on, call, pair (needs the pairing code), nowifi, nodebug, or "problem: ..."
    static volatile String state = "starting";
    static volatile Runnable changed; // the open screen, if any
    static final ArrayDeque<String> log = new ArrayDeque<>();
    static volatile long helloAt, envoyAt; // when AI Rep, and Envoy, last answered the phone's hello
    static volatile String helloProblem, envoyProblem; // why it did not, while it does not

    private final ExecutorService work = Executors.newSingleThreadExecutor();
    private final Handler main = new Handler(Looper.getMainLooper());
    private boolean listening;
    private volatile boolean ringing;
    private volatile boolean busy; // the phone is on a call, ours or not
    private String caller;
    private Call call;
    private boolean fresh; // start the sound helper again even when it answers

    static void send(Context context, String what, String code) {
        context.startForegroundService(new Intent(context, Line.class).putExtra("do", what).putExtra("code", code));
    }

    static void say(String line) {
        Log.i(TAG, line);
        synchronized (log) {
            log.addLast(new java.text.SimpleDateFormat("HH:mm:ss").format(new java.util.Date()) + "  " + line);
            while (log.size() > 60) log.removeFirst();
        }
        touch();
    }

    static String words(String state) {
        switch (state) {
            case "starting": return "Starting the line";
            case "on": return "The line is on. Waiting for calls.";
            case "call": return "On a call";
            case "pair": return "Waiting for the pairing code";
            case "nowifi": return "No Wi-Fi. The line needs Wi-Fi to start.";
            case "nodebug": return "Wireless debugging is off";
            default: return state;
        }
    }

    @Override public IBinder onBind(Intent intent) {
        return null;
    }

    @Override public void onCreate() {
        NotificationManager notes = getSystemService(NotificationManager.class);
        notes.createNotificationChannel(new NotificationChannel("line", "Phone Line", NotificationManager.IMPORTANCE_LOW));
        notes.createNotificationChannel(new NotificationChannel("pair", "Pairing code", NotificationManager.IMPORTANCE_HIGH));
        startForeground(1, note(false), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        // the line pushes itself back on: when the network comes back, and on a timer (see up)
        getSystemService(ConnectivityManager.class).registerDefaultNetworkCallback(new ConnectivityManager.NetworkCallback() {
            @Override public void onAvailable(Network network) {
                if (!state.equals("on") && !state.equals("call")) work.execute(Line.this::up);
            }
        });
    }

    @Override public int onStartCommand(Intent intent, int flags, int id) {
        String what = intent == null ? null : intent.getStringExtra("do"), code = intent == null ? null : intent.getStringExtra("code");
        work.execute(() -> {
            if ("pair".equals(what)) pair(code);
            else if ("test".equals(what)) main.post(this::test);
            else if ("forget".equals(what) || "forget-envoy".equals(what)) { // "Disconnect" on the phone: say goodbye first, so Setup shows it at once
                boolean envoy = what.endsWith("envoy");
                SharedPreferences p = Call.prefs(this);
                Call.post(p.getString(envoy ? "e_address" : "address", ""), Call.header(envoy ? "envoy" : "rep"),
                        p.getString(envoy ? "e_secret" : "secret", ""), "/line/bye", "{}", false, null);
                forget(envoy ? "envoy" : "rep", "Disconnected from " + (envoy ? "Envoy" : "AI Rep"));
            }
            else if ("state".equals(what)) say("The phone's call state: " + callState()); // for a look from a computer
            else if (!"code".equals(what)) {
                if ("restart".equals(what)) fresh = true;
                up();
            }
        });
        if ("code".equals(what)) new Thread(this::watchForCode).start(); // not on the work queue: the typed code must get through

        return START_STICKY;
    }

    private volatile String codeAsk; // while a pairing code is wanted: what the notification says

    // One notification, always. Samsung stacks an app's notifications, and a stack hides the place to type the code.
    private Notification note(boolean popUp) {
        String ask = codeAsk;
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, Main.class), PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder n = new Notification.Builder(this, ask == null ? "line" : "pair").setSmallIcon(getResources().getIdentifier("ic_mark", "drawable", getPackageName()))
                .setOngoing(true).setOnlyAlertOnce(!popUp);
        if (ask == null) return n.setContentTitle("Phone Line").setContentText(words(state)).setContentIntent(open).build();
        PendingIntent typed = PendingIntent.getBroadcast(this, 0, new Intent(this, Boot.class).setAction(Boot.PAIR),
                PendingIntent.FLAG_MUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        // no tap target on the notification itself: opening the app would close the code in Settings
        return n.setContentTitle("Pairing code for Phone Line").setContentText(ask).setStyle(new Notification.BigTextStyle().bigText(ask))
                .addAction(new Notification.Action.Builder(null, "Type the code", typed)
                        .addRemoteInput(new RemoteInput.Builder("code").setLabel("Six digits").build()).build()).build();
    }

    void set(String now) {
        state = now;
        say(words(now));
        if (!now.equals("pair")) codeAsk = null;
        getSystemService(NotificationManager.class).notify(1, note(false));
    }

    // the same state again says nothing new: a line that keeps trying would fill the log
    void hold(String now) {
        if (!now.equals(state)) set(now);
    }

    // ---- pairing: the code is typed into a notification, because Settings closes its code when you leave it

    // The notification comes up by itself the moment Settings shows a code, right on top of it.
    void watchForCode() {
        set("pair");
        if (Adb.find(this, Adb.PAIRING, 300) >= 0) askCode("Type the six digits here.");
    }

    void askCode(String text) {
        codeAsk = text;
        set("pair");
        getSystemService(NotificationManager.class).notify(1, note(true));
    }

    void pair(String code) {
        try {
            say("Looking for the pairing screen");
            int port = Adb.find(this, Adb.PAIRING, 8);
            if (port < 0) {
                askCode("Settings is not showing a pairing code. Open \"Pair device with pairing code\", then type the code here.");
                return;
            }
            Adb.pair(port, code == null ? "" : code.replaceAll("\\D", ""), Adb.identity(getFilesDir()));
            say("Paired");
            up();
        } catch (Exception e) {
            Log.e(TAG, "pair", e);
            askCode("That code did not work. Type the code that Settings shows now.");
        }
    }

    // ---- up: make sure the sound helper runs, starting it through the debugging link when it does not.
    // It runs when the phone starts, when the screen opens, when the network comes back, and by itself:
    // every minute while all is well, every 15 seconds while it is not. Nobody has to press "try again".

    void up() {
        main.removeCallbacksAndMessages("again");
        boolean well = false;
        try {
            if (call != null) { // on a call: leave the sound helper alone, keep telling AI Rep the phone is there
                hello();
                well = true;
                return;
            }
            if (fresh || !ping()) {
                if (fresh || state.equals("on") || state.equals("call") || state.equals("starting")) set("starting");
                int port = Adb.find(this, Adb.CONNECT, 4);
                if (port < 0 && wifi(this) && checkSelfPermission(Manifest.permission.WRITE_SECURE_SETTINGS) == PackageManager.PERMISSION_GRANTED) {
                    // After a restart the switch is off, or it says on while the service behind it never came up
                    // (seen on a Galaxy A07). Writing "on" over "on" changes nothing, so: off, then on.
                    Settings.Global.putInt(getContentResolver(), "adb_wifi_enabled", 0);
                    Thread.sleep(1500);
                    Settings.Global.putInt(getContentResolver(), "adb_wifi_enabled", 1);
                    port = Adb.find(this, Adb.CONNECT, 12);
                }
                if (port < 0) {
                    hold(wifi(this) ? "nodebug" : "nowifi");
                    return;
                }
                String me = getPackageName(), grant = "";
                for (String p : new String[] { "READ_PHONE_STATE", "READ_CALL_LOG", "ANSWER_PHONE_CALLS", "CALL_PHONE", "POST_NOTIFICATIONS", "WRITE_SECURE_SETTINGS", "CAMERA" })
                    grant += "pm grant " + me + " android.permission." + p + "; ";
                Adb.Identity id = Adb.identity(getFilesDir());
                String key = Base64.encodeToString(id.cert.getPublicKey().getEncoded(), Base64.NO_WRAP);
                try (Adb adb = Adb.connect(port, id)) {
                    Call.prefs(this).edit().putBoolean("paired", true).apply();
                    adb.shell(grant + "cmd deviceidle whitelist +" + me);
                    // on its own line: in one line with the start, pkill would find that line itself and end it
                    adb.shell("pkill -f '[P]honeAudio serve'");
                    adb.shell("CLASSPATH=" + getPackageCodePath() + " setsid app_process / PhoneAudio serve "
                            + PORT + " " + key + " >/dev/null 2>&1 </dev/null & sleep 1");
                    // the sleep: the phone ends everything a command started the moment its shell exits, and the helper
                    // needs that moment to move into a session of its own (setsid). After that it stands alone.
                    for (int i = 0; i < 20 && !ping(); i++) Thread.sleep(300);
                } catch (Adb.NotPaired e) {
                    Call.prefs(this).edit().putBoolean("paired", false).apply();
                    hold("pair");
                    return;
                }
                if (!ping()) throw new IOException("the sound helper did not start");
                fresh = false;
            }
            listen();
            if (call == null) hold("on");
            hello();
            next();
            well = true;
        } catch (Exception e) {
            Log.e(TAG, "up", e);
            hold("problem: " + e.getMessage());
        } finally {
            main.postAtTime(() -> work.execute(this::up), "again", android.os.SystemClock.uptimeMillis() + (well ? 60000 : 15000));
        }
    }

    // With every look while connected: AI Rep's Setup page shows the phone as there while these keep coming.
    // A code that was turned off in AI Rep disconnects the phone: it stops picking up.
    void hello() {
        checkIn("rep");
        checkIn("envoy");
    }

    private void checkIn(String product) {
        boolean envoy = product.equals("envoy");
        if (Call.prefs(this).getString(envoy ? "e_secret" : "secret", null) == null) return;
        String problem = null;
        try {
            if (envoy) Call.helloEnvoy(this);
            else Call.hello(this);
            if (envoy) envoyAt = System.currentTimeMillis();
            else helloAt = System.currentTimeMillis();
        } catch (Call.TurnedOff e) {
            forget(product, "Disconnected: " + e.getMessage());
            return;
        } catch (Exception e) {
            problem = String.valueOf(e.getMessage());
        }
        String before = envoy ? envoyProblem : helloProblem;
        if (envoy) envoyProblem = problem;
        else helloProblem = problem;
        if (problem != null && !problem.equals(before)) say(problem);
        else if (problem == null && before != null) say((envoy ? "Envoy" : "AI Rep") + " answers again");
        else touch();
    }

    void forget(String product, String why) {
        if (product.equals("envoy")) {
            Call.prefs(this).edit().remove("e_secret").remove("e_address").remove("e_office").apply();
            envoyAt = 0;
            envoyProblem = null;
        } else {
            Call.prefs(this).edit().remove("secret").remove("address").remove("business").remove("greeting").apply();
            helloAt = 0;
            helloProblem = null;
        }
        say(why);
    }

    static void touch() {
        Runnable r = changed;
        if (r != null) r.run();
    }

    static boolean wifi(Context context) {
        ConnectivityManager net = context.getSystemService(ConnectivityManager.class);
        for (Network n : net.getAllNetworks()) {
            NetworkCapabilities c = net.getNetworkCapabilities(n);
            if (c != null && c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) return true;
        }
        return false;
    }

    // A connection to the sound helper. It sends 32 random bytes and we sign them with the app's key: the helper
    // was started with the public half, so it lets us in and every other app on the phone stays out.
    Socket helper(String verb) throws IOException {
        Socket s = new Socket();
        try {
            s.connect(new InetSocketAddress("127.0.0.1", PORT), 1500);
            s.setTcpNoDelay(true);
            s.setSoTimeout(3000);
            byte[] once = new byte[32];
            new DataInputStream(s.getInputStream()).readFully(once);
            Signature sign = Signature.getInstance("SHA256withRSA");
            sign.initSign(Adb.identity(getFilesDir()).key);
            sign.update(("phoneline sound " + verb + " ").getBytes());
            sign.update(once);
            s.getOutputStream().write((verb + " " + Base64.encodeToString(sign.sign(), Base64.NO_WRAP) + "\n").getBytes());
            s.setSoTimeout(0);
            return s;
        } catch (Exception e) {
            s.close();
            throw e instanceof IOException ? (IOException) e : new IOException(e);
        }
    }

    boolean ping() {
        try (Socket s = helper("ping")) {
            s.setSoTimeout(2000);
            String answer = new BufferedReader(new InputStreamReader(s.getInputStream())).readLine();
            return answer != null && answer.startsWith("ok") && answer.endsWith(" v2"); // an older helper counts as none: it gets replaced
        } catch (IOException e) {
            return false;
        }
    }

    // What the phone is doing with calls: idle, ringing, dialing, active (picked up), or unknown. The helper reads it.
    String callState() {
        try (Socket s = helper("state")) {
            s.setSoTimeout(4000);
            String answer = new BufferedReader(new InputStreamReader(s.getInputStream())).readLine();
            return answer == null ? "unknown" : answer;
        } catch (IOException e) {
            return "unknown";
        }
    }

    // ---- Envoy: every few seconds while the phone is free, ask whether a call waits to be placed. A person pressed
    // Call on an errand's page for it; that press is the yes to the number, the code alone starts nothing.

    void next() {
        main.removeCallbacksAndMessages("next");
        SharedPreferences p = Call.prefs(this);
        String address = p.getString("e_address", ""), secret = p.getString("e_secret", null);
        if (secret == null) return; // not connected to Envoy: the asking starts again when it is
        main.postAtTime(() -> work.execute(this::next), "next", android.os.SystemClock.uptimeMillis() + 5000);
        if (call != null || ringing || !free() || !state.equals("on")) return;
        try {
            String[] r = Call.post(address, "x-envoy-line", secret, "/line/next", "{}", false, null);
            if (!r[0].equals("200")) return;
            JSONObject job = new JSONObject(r[2]);
            String errand = job.optString("errand"), taken = job.optString("call");
            if (!errand.matches("[\\w-]{1,80}")) return; // nothing waits
            main.post(() -> {
                if (call != null || ringing || !free()) { // a call came in meanwhile: give Envoy's back, with the reason
                    new Thread(() -> Call.post(address, "x-envoy-line", secret, "/e/" + errand + "/voice/lines",
                            "{\"call_id\":" + JSONObject.quote(taken) + ",\"lines\":[],\"end\":true,\"why\":\"The phone was busy with another call.\"}", false, null)).start();
                    return;
                }
                set("call");
                say("Envoy: a call for errand " + errand);
                p.edit().putString("e_lastCall", new java.text.SimpleDateFormat("MMM d, HH:mm").format(new java.util.Date())).apply();
                call = new Call(this, errand, taken);
                call.start();
            });
        } catch (Exception e) {
            Log.e(TAG, "next", e);
        }
    }

    // ---- calls

    void listen() {
        if (listening || checkSelfPermission(Manifest.permission.READ_PHONE_STATE) != PackageManager.PERMISSION_GRANTED) return;
        listening = true;
        // only the phone itself can send this broadcast
        registerReceiver(new BroadcastReceiver() {
            @Override public void onReceive(Context context, Intent intent) {
                String number = intent.getStringExtra(TelephonyManager.EXTRA_INCOMING_NUMBER);
                if (number != null) caller = number;
                phone(intent.getStringExtra(TelephonyManager.EXTRA_STATE));
            }
        }, new IntentFilter(TelephonyManager.ACTION_PHONE_STATE_CHANGED), Context.RECEIVER_EXPORTED);
    }

    void phone(String now) {
        if (TelephonyManager.EXTRA_STATE_RINGING.equals(now)) {
            if (call != null && !call.onLine()) call.giveWay();
            if (ringing || call != null && call.onLine() || !Call.ready(this)) return;
            ringing = true;
            say("Ringing: " + (caller == null ? "number not shown" : caller));
            new Thread(() -> { // pressed until it takes: the first try can come too early on some phones
                TelecomManager telecom = getSystemService(TelecomManager.class);
                for (int i = 0; i < 8 && ringing; i++) {
                    try {
                        telecom.acceptRingingCall();
                        Thread.sleep(700);
                    } catch (Exception e) {
                        say("Could not pick up: " + e.getMessage());
                        return;
                    }
                }
            }).start();
        } else if (TelephonyManager.EXTRA_STATE_OFFHOOK.equals(now)) {
            boolean rang = ringing, told = busy;
            ringing = false;
            busy = true;
            if (call != null && !call.onLine()) call.giveWay();
            if (call != null && call.onLine() || !Call.ready(this)) return;
            if (!rang) { // it did not ring, so it is a call going out: Envoy's from a computer, or a person dialing. Not the rep's.
                if (!told) say("The phone is on a call that it did not answer. The rep stays out of it.");
                return;
            }
            set("call");
            Call.prefs(this).edit().putString("lastCall", new java.text.SimpleDateFormat("MMM d, HH:mm").format(new java.util.Date())
                    + "  " + (caller == null ? "number not shown" : caller)).apply();
            call = new Call(this, caller, false);
            call.start();
        } else if (TelephonyManager.EXTRA_STATE_IDLE.equals(now)) {
            ringing = false;
            busy = false;
            caller = null;
            if (call != null) call.hungUp();
        }
    }

    // One call at a time: is the phone itself free? Whoever is on it (the rep, Envoy, a person, a computer on the cable),
    // the other one waits.
    boolean free() {
        try {
            return getSystemService(TelephonyManager.class).getCallStateForSubscription() == TelephonyManager.CALL_STATE_IDLE;
        } catch (RuntimeException e) {
            return !busy; // no leave to ask: go by what the phone last told us
        }
    }

    // "Hear your rep": the voice session without a phone call, the greeting on this phone's speaker
    void test() {
        if (call != null || ringing || !free() || Call.prefs(this).getString("secret", null) == null) return;
        say("Test: asking the rep to say hello on this phone's speaker");
        call = new Call(this, null, true);
        call.start();
    }

    // called by the call when it is over, whoever ended it
    void ended(Call which) {
        main.post(() -> {
            if (call != which) return;
            call = null;
            if (which.onLine()) {
                try {
                    getSystemService(TelecomManager.class).endCall();
                } catch (Exception e) { /* already down */ }
            }
            work.execute(this::up);
        });
    }
}
