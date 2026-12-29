#!/bin/sh
# Builds phoneline.apk with the Android SDK's own tools, no Gradle. Needs a JDK 17 (JAVA_HOME) and the Android SDK (ANDROID_HOME).
#   ./build.sh            build
#   ./build.sh install    build and put it on the phone that is on USB
# The signing key is made on the first build and kept in ../../private (never in git). Keep it: Android only
# installs an update over an app that was signed with the same key.
set -e
cd "$(dirname "$0")"
: "${ANDROID_HOME:=$HOME/Library/Android/sdk}"
: "${JAVA_HOME:=/opt/homebrew/opt/openjdk@17}"
export JAVA_HOME PATH="$JAVA_HOME/bin:$PATH"
SDK=$(ls -d "$ANDROID_HOME"/platforms/android-*/android.jar | sort -V | tail -1)
BT=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)
KEYS=${KEYS:-../../private}

# Google's Conscrypt: TLS with the key export that pairing needs (Apache 2.0, from Maven Central, checked by its hash)
AAR=libs/conscrypt-android-2.10.0.aar
if [ ! -f "$AAR" ]; then
  mkdir -p libs
  curl -sfL -o "$AAR" https://repo1.maven.org/maven2/org/conscrypt/conscrypt-android/2.10.0/conscrypt-android-2.10.0.aar
fi
echo "ac0f6c1b6ae6625603b8f68bb1dd5b9120115d97f2428e98679bf97c3e520551  $AAR" | shasum -a 256 -c - >/dev/null

# Google's ZXing: reads the square code on AI Rep's Setup page (Apache 2.0, from Maven Central, checked by its hash)
ZX=libs/zxing-core-3.5.3.jar
[ -f "$ZX" ] || curl -sfL -o "$ZX" https://repo1.maven.org/maven2/com/google/zxing/core/3.5.3/core-3.5.3.jar
echo "8d8064c1636fdaef7189dd9055c7d59950a8940a12f2293956446ec3c109fd82  $ZX" | shasum -a 256 -c - >/dev/null

rm -rf out && mkdir -p out/classes out/aar out/apk/lib
unzip -q "$AAR" classes.jar 'jni/arm64-v8a/*' 'jni/armeabi-v7a/*' -d out/aar
cp -R out/aar/jni/* out/apk/lib/

# the sound helper is the same file the USB path uses
javac -source 11 -target 11 -nowarn -classpath "$SDK:out/aar/classes.jar:$ZX" -d out/classes $(find src -name '*.java') ../helper/PhoneAudio.java
# the checks that need no phone: the pairing math, the reading of a line code, the keypad tones, Envoy's first sentence. A build with a broken one stops here.
node check-out.mjs >/dev/null
java -cp out/classes com.nyyon.phoneline.Spake2 >/dev/null
java -cp "out/classes:$ZX" com.nyyon.phoneline.Code >/dev/null
java -cp out/classes com.nyyon.phoneline.Tones >/dev/null
"$BT/d8" --min-api 33 --lib "$SDK" --output out/apk $(find out/classes -name '*.class') out/aar/classes.jar "$ZX"
"$BT/aapt2" compile --dir res -o out/res.zip
"$BT/aapt2" link -o out/base.apk --manifest AndroidManifest.xml -I "$SDK" -A assets \
  --min-sdk-version 33 --target-sdk-version 36 --version-code 9 --version-name 0.9 out/res.zip
(cd out/apk && zip -q -r ../base.apk classes.dex lib)
"$BT/zipalign" -f 4 out/base.apk out/aligned.apk

if [ ! -f "$KEYS/phoneline.keystore" ]; then
  mkdir -p "$KEYS"
  openssl rand -hex 24 > "$KEYS/phoneline.keystore.pass"
  keytool -genkeypair -keystore "$KEYS/phoneline.keystore" -storepass:file "$KEYS/phoneline.keystore.pass" \
    -alias phoneline -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Phone Line" >/dev/null 2>&1
fi
"$BT/apksigner" sign --ks "$KEYS/phoneline.keystore" --ks-pass "file:$KEYS/phoneline.keystore.pass" --out phoneline.apk out/aligned.apk
rm -rf out phoneline.apk.idsig
ls -l phoneline.apk
[ "$1" = install ] && adb install -r phoneline.apk
exit 0
