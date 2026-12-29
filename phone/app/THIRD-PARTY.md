# What is inside phoneline.apk that is not ours

The app's own code is under the MIT licence of this repository (`LICENSE` at the top). The APK also carries two libraries, both
under the Apache License 2.0. Its full text is `LICENSE-APACHE-2.0.txt` in this folder. Neither library is changed: `build.sh`
fetches each from Maven Central and checks it by its hash.

| Library | Version | What the app uses it for | Licence | Source |
|---|---|---|---|---|
| Conscrypt (`org.conscrypt:conscrypt-android`) | 2.10.0 | TLS with the key export that pairing with Wireless debugging needs | Apache 2.0 | https://github.com/google/conscrypt |
| ZXing core (`com.google.zxing:core`) | 3.5.3 | Reads the square code on the Phone line page | Apache 2.0 | https://github.com/zxing/zxing |

sha256 of the files as fetched:

- `conscrypt-android-2.10.0.aar`: `ac0f6c1b6ae6625603b8f68bb1dd5b9120115d97f2428e98679bf97c3e520551`
- `core-3.5.3.jar`: `8d8064c1636fdaef7189dd9055c7d59950a8940a12f2293956446ec3c109fd82`

Conscrypt's native part (`libconscrypt_jni.so`, in the APK for arm64-v8a and armeabi-v7a) is built with BoringSSL
(https://boringssl.googlesource.com/boringssl). BoringSSL is under the Apache License 2.0 today; older revisions carry the OpenSSL
and SSLeay licences and the ISC licence for parts of it, as its own `LICENSE` file says. For those parts: this product includes
software developed by the OpenSSL Project for use in the OpenSSL Toolkit (http://www.openssl.org/), and cryptographic software
written by Eric Young (eay@cryptsoft.com).

## Conscrypt's NOTICE, as published with 2.10.0

```
Copyright 2016 The Android Open Source Project

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

     http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.

-----------------------------------------------------------------------
This product contains a modified portion of `Netty`, a configurable network
stack in Java, which can be obtained at:

  * LICENSE:
    * licenses/LICENSE.netty.txt (Apache License 2.0)
  * HOMEPAGE:
    * http://netty.io/

This product contains a modified portion of `Apache Harmony`, modular Java runtime,
which can be obtained at:

  * LICENSE:
    * licenses/LICENSE.harmony.txt (Apache License 2.0)
  * HOMEPAGE:
    * https://harmony.apache.org/
```

## ZXing's NOTICE, as published with 3.5.3

```
--------------------------------------------------------------------------------
NOTICES FOR BARCODE4J
--------------------------------------------------------------------------------

Barcode4J
Copyright 2002-2010 Jeremias Märki
Copyright 2005-2006 Dietmar Bürkle

Portions of this software were contributed under section 5 of the
Apache License. Contributors are listed under:
http://barcode4j.sourceforge.net/contributors.html

--------------------------------------------------------------------------------
NOTICES FOR JCOMMANDER
--------------------------------------------------------------------------------

Copyright 2010 Cedric Beust cedric@beust.com
```
