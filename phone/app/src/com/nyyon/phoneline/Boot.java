package com.nyyon.phoneline;

import android.app.RemoteInput;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;

// What wakes the line: the phone finished starting, the app was updated, or a pairing code was typed into our notification.
// The manifest lets only the system, this app and a computer on the debugging link send these.
public class Boot extends BroadcastReceiver {
    static final String PAIR = "com.nyyon.phoneline.PAIR";

    @Override public void onReceive(Context context, Intent intent) {
        if (PAIR.equals(intent.getAction())) {
            Bundle typed = RemoteInput.getResultsFromIntent(intent);
            CharSequence code = typed != null ? typed.getCharSequence("code") : intent.getStringExtra("code");
            Line.send(context, "pair", code == null ? "" : code.toString());
        } else {
            // com.nyyon.phoneline.STATE asks the line to log what the phone is doing with calls; anything else wakes it
            Line.send(context, String.valueOf(intent.getAction()).endsWith(".STATE") ? "state" : "up", null);
        }
    }
}
