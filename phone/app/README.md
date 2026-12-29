# Phone Line, the app

One Android app that makes a spare phone with a SIM card a phone line, alone: no cable, no computer that stays on, no root.
AI Rep answers the calls to the phone. Envoy makes its calls from it.

The step by step guide with a phone that acts out every tap is `guide.html` in this folder. This file is the same flow in words,
and what is inside.

## Set it up

About ten minutes. The app shows one step at a time and checks each one itself.

1. **What you need.** A spare Android phone with a working SIM card, Android 13 or newer. Wi-Fi where the phone will live. Your AI Rep
   (or Envoy) open on a computer.
2. **Samsung only: turn off Auto Blocker.** Settings, Security and privacy, Auto Blocker, off. While it is on, the phone refuses every
   app that does not come from a store.
3. **Get the app onto the phone.** In the phone's browser open
   `https://github.com/LevNyyon/airep/releases/latest/download/phoneline.apk`, tap Download, then Open. The first time Android asks
   to allow installs from the browser: Settings, "Allow from this source", back, Install, Open. (Or build it: see "Build it".)
4. **Allow notifications.** Tap Allow in the app, then Allow in Android's question. The pairing code is typed into a notification.
5. **Turn on Developer options.** In the app tap "Open About phone", then "Software information", then tap "Build number" seven times.
   Go back to the app.
6. **Turn on Wireless debugging.** In the app tap "Open Developer options", switch on "Wireless debugging", tick "Always allow on this
   network", tap Allow. Go back to the app.
7. **Pair the app with the phone.** In the app tap "Start pairing". Tap the words "Wireless debugging", then "Pair device with pairing
   code". Six digits show: leave them on the screen. A Phone Line notification comes up on top: tap "Type the code", type the digits,
   send. Go back to the app. It says "The line is on".
8. **Connect it.** On the computer: Settings, Phone line, "Connect a phone" (Envoy: Setup, Phone line). A square code shows. In the app tap "Connect AI Rep" (or "Connect
   Envoy") and point the phone at the square. The phone says "Connecting", then "Connected". The app keeps one card for AI Rep and
   one for Envoy, so it is plain what the phone is set up for.
9. **Hear it, then call it.** "Hear your rep" says the greeting on the phone's speaker. Then call the phone from another phone.
10. **Answer for real.** The line starts in practice (nothing saved, nothing emailed). Switch "Answering" to "For real" when happy.

**Afterwards.** Leave the phone on its charger and on the same Wi-Fi. After a restart the line comes back by itself in about a
minute (a phone with a PIN waits until it was unlocked once). To disconnect: "Disconnect" in the app, or "Disconnect" on the
Phone line page on the computer. Either ends it on both sides. Stuck? "Troubleshoot with an AI assistant" in the app writes up what the app sees, with
no code, password or phone number in it, for the person to hand to their own assistant.

## How it works

Android 13 and newer can hand a call's sound to a program, but only to the phone's own debugging identity ("shell"). A computer on a
USB cable has that identity: that is the cable path in the folder above. This app gets it with no computer:

- **Pairing** (`Adb.java`, `Spake2.java`): the app pairs with the phone's own Wireless debugging, the way a computer would, with the
  six digits from Settings. Android keeps that pairing.
- **The sound helper** (`../helper/PhoneAudio.java`, inside the same APK): the app starts it through that link as shell. It listens on
  127.0.0.1 only, and lets in only who can sign with the app's key.
- **The line** (`Line.java`): a service that stays up, picks up a ringing call, and hands it to `Call.java`. It looks at itself every
  minute (every 15 seconds while something is wrong) and when the network comes back, and restarts what is missing: nobody presses
  "try again". After a restart of the phone it switches Wireless debugging back on by itself.
- **The voice** (`Call.java`, `assets/line.html`): a hidden page in the phone's own browser engine holds the WebRTC session with AI
  Rep's voice door, exactly as the browser's "talk to your rep" does. The call's sound goes in, the rep's sound goes out.
- **Envoy's calls** (`Line.next`, `Call.dial`, `assets/out.html`, `Tones.java`): while Envoy is connected and the phone is free, the
  app asks Envoy every 5 seconds whether a call waits (a person pressed Call on an errand's page: that press is the yes to the
  number, a code alone starts nothing). It opens the voice session first, dials, waits for the pick up (the helper reads the
  phone's call state), carries the sound, plays the keys Envoy presses as tones inside the call, and hangs up when Envoy finishes.
  It is a port of Envoy's own `phone/bridge.mjs`.
- **Envoy speaks first** (`assets/out.html`, checked by `check-out.mjs` in every build): Envoy's voice door hands out how to say
  the first sentence (the header `x-opening`, empty when a menu comes first). The page has it spoken before the phone dials (0.8 s
  of quiet ends it, 15 s at most), keeps the sound, and plays it the moment the call's sound is open. What the voice says to a
  phone that still rings is dropped, and pauses are left out until the playback has caught up.
- **One call at a time** (`Line.phone`, `Line.free`): the rep takes only a call that rang. A call that goes out (Envoy's, placed
  by this app or by a computer on the cable, or a person dialing) is never the rep's. While the phone is on any call Envoy's next
  call waits, and a call that comes in before Envoy dialed goes first.
- **The connection** (`Code.java`, `Scan.java`, `Main.java`): a line code, `https://<address>/api/b/<id>#<secret>`, scanned from the
  square on the Phone line page (ZXing reads it), opened as a link (`phoneline://link?c=`), or pasted. The phone says hello with it about once
  a minute, which is what the page's "Connected" shows. It holds that code and never the install key.
- **The screen** (`assets/app.html`): one page in the look of the Nyyon sites. `Main.state()` gives it the picture, `Main.act()` takes
  the taps. Open the file in a browser with `?demo=on` (or `setup`, `pair`, `almost`, `done`, `both`, `stuck`) to see each state.

## Build it

Needs a JDK 17, the Android SDK (build-tools and one platform) and Node. No Gradle.

```
./build.sh            # makes phoneline.apk
./build.sh install    # and puts it on the phone that is on USB
```

It fetches two libraries from Maven Central and checks each by its hash: Conscrypt (TLS with the key export that pairing needs) and
ZXing (reads the square code). Both Apache 2.0: their notices are in `THIRD-PARTY.md`. Every build runs four checks that need no
phone and stops when one fails: the pairing math (`Spake2`), the reading of a line code from text and from a picture (`Code`), the
keypad tones (`Tones`), and Envoy's first sentence (`check-out.mjs`).

The signing key is made on the first build, in `../../private/` (never in git). Keep it: Android installs an update only over an app
signed with the same key. So an APK you build does not install over the downloaded one: remove the app from the phone first.

The app's own code is under this repository's MIT licence.

## Where it stands

Version 0.9. Tried on one phone, a Samsung Galaxy A07 (Android 16), from 2026-12-27 to 2026-12-29:

- Works: pairing from a clean install, the line starting by itself, coming back after a restart of the phone, switching Wireless
  debugging back on, scanning the code from AI Rep's Setup, the check-in, "Hear your rep" (a practice voice session, the greeting on
  the speaker), "Restart the line".
- Envoy: on 2026-12-29 the app (0.8) placed two real calls for Envoy on this phone: dialed, picked up, sound both ways, and the
  second one was finished and hung up by Envoy.
- Not proven on a call yet: an incoming call answered by AI Rep through the app. Envoy's first sentence before dialing (new in 0.9:
  `check-out.mjs` proves the page's part with no phone). Keys as tones. A call that comes in while Envoy is about to dial, and the
  rule that keeps the rep off a call that goes out.
- Not tried yet: a Wi-Fi drop. Downloading and installing the APK on the phone itself (it was put there over USB). Phones that
  forget a pairing after a week without a connection. Any other phone.
