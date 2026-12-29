package com.nyyon.phoneline;

import android.content.Context;
import android.net.nsd.NsdManager;
import android.net.nsd.NsdServiceInfo;
import android.util.Base64;

import org.conscrypt.Conscrypt;

import java.io.ByteArrayOutputStream;
import java.io.Closeable;
import java.io.DataInputStream;
import java.io.EOFException;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.math.BigInteger;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.Socket;
import java.net.SocketException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.Principal;
import java.security.PrivateKey;
import java.security.Provider;
import java.security.Signature;
import java.security.cert.CertificateException;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.security.interfaces.RSAPublicKey;
import java.security.spec.PKCS8EncodedKeySpec;
import java.util.Arrays;
import java.util.Collections;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import javax.net.ssl.KeyManager;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLException;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509ExtendedKeyManager;
import javax.net.ssl.X509TrustManager;

// The phone talking to its own debugging service, the way a computer does over Wi-Fi: pair once with the
// code from Settings, then connect and run commands as the shell user. Written from Android's own source
// (packages/modules/adb: pairing_auth, pairing_connection, tls, protocol). Only what Phone Line needs.
final class Adb implements Closeable {
    static final String PAIRING = "_adb-tls-pairing._tcp", CONNECT = "_adb-tls-connect._tcp";
    static final int CNXN = 0x4e584e43, OPEN = 0x4e45504f, OKAY = 0x59414b4f, CLSE = 0x45534c43, WRTE = 0x45545257, STLS = 0x534c5453;
    static final Provider TLS = Conscrypt.newProvider(); // the phone's own TLS hides the key export pairing needs

    private final Socket socket;
    private final DataInputStream in;
    private final OutputStream out;
    private int streams;

    private Adb(Socket socket) throws IOException {
        this.socket = socket;
        in = new DataInputStream(socket.getInputStream());
        out = socket.getOutputStream();
    }

    // ---- who we are: one key and its certificate, in the app's private files (the app has backups off)

    static final class Identity {
        PrivateKey key;
        X509Certificate cert;
    }

    static Identity identity(File dir) throws Exception {
        File keyFile = new File(dir, "adb.key"), certFile = new File(dir, "adb.cert");
        if (!keyFile.exists() || !certFile.exists()) {
            KeyPairGenerator make = KeyPairGenerator.getInstance("RSA");
            make.initialize(2048);
            KeyPair pair = make.generateKeyPair();
            Files.write(certFile.toPath(), certificate(pair));
            Files.write(keyFile.toPath(), pair.getPrivate().getEncoded());
        }
        Identity id = new Identity();
        id.key = KeyFactory.getInstance("RSA").generatePrivate(new PKCS8EncodedKeySpec(Files.readAllBytes(keyFile.toPath())));
        id.cert = (X509Certificate) CertificateFactory.getInstance("X.509").generateCertificate(Files.newInputStream(certFile.toPath()));
        return id;
    }

    // A plain self signed certificate. The phone only reads the public key out of it.
    static byte[] certificate(KeyPair pair) throws Exception {
        byte[] algorithm = der(0x30, der(0x06, Spake2.hex("2a864886f70d01010b")), der(0x05)); // sha256WithRSAEncryption
        byte[] name = der(0x30, der(0x31, der(0x30, der(0x06, Spake2.hex("550403")), der(0x0c, "Phone Line".getBytes()))));
        byte[] valid = der(0x30, der(0x17, "260101000000Z".getBytes()), der(0x17, "491231235959Z".getBytes()));
        byte[] body = der(0x30, der(0x02, new byte[] { 1 }), algorithm, name, valid, name, pair.getPublic().getEncoded());
        Signature sign = Signature.getInstance("SHA256withRSA");
        sign.initSign(pair.getPrivate());
        sign.update(body);
        return der(0x30, body, algorithm, der(0x03, new byte[] { 0 }, sign.sign()));
    }

    static byte[] der(int tag, byte[]... parts) {
        ByteArrayOutputStream body = new ByteArrayOutputStream(), all = new ByteArrayOutputStream();
        for (byte[] p : parts) body.write(p, 0, p.length);
        int n = body.size();
        all.write(tag);
        if (n < 128) all.write(n);
        else if (n < 256) { all.write(0x81); all.write(n); }
        else { all.write(0x82); all.write(n >> 8); all.write(n); }
        all.write(body.toByteArray(), 0, n);
        return all.toByteArray();
    }

    // The public key in the form Android keeps in its list of allowed computers (libcrypto_utils/android_pubkey.cpp).
    static String publicKey(Identity id) {
        BigInteger n = ((RSAPublicKey) id.cert.getPublicKey()).getModulus(), word = BigInteger.ONE.shiftLeft(32);
        ByteBuffer b = ByteBuffer.allocate(524).order(ByteOrder.LITTLE_ENDIAN);
        b.putInt(64);
        b.putInt(n.mod(word).modInverse(word).negate().mod(word).intValue());
        b.put(little(n, 256));
        b.put(little(BigInteger.ONE.shiftLeft(4096).mod(n), 256));
        b.putInt(((RSAPublicKey) id.cert.getPublicKey()).getPublicExponent().intValue());
        return Base64.encodeToString(b.array(), Base64.NO_WRAP) + " phoneline@phone";
    }

    static byte[] little(BigInteger v, int size) {
        byte[] big = v.toByteArray(), out = new byte[size];
        for (int i = 0; i < size && i < big.length; i++) out[i] = big[big.length - 1 - i];
        return out;
    }

    static SSLSocket tls(Socket raw, Identity id) throws Exception {
        SSLContext context = SSLContext.getInstance("TLSv1.3", TLS);
        KeyManager mine = new X509ExtendedKeyManager() {
            public String chooseClientAlias(String[] types, Principal[] issuers, Socket s) { return "adb"; }
            public String chooseServerAlias(String type, Principal[] issuers, Socket s) { return null; }
            public String[] getClientAliases(String type, Principal[] issuers) { return new String[] { "adb" }; }
            public String[] getServerAliases(String type, Principal[] issuers) { return null; }
            public X509Certificate[] getCertificateChain(String alias) { return new X509Certificate[] { id.cert }; }
            public PrivateKey getPrivateKey(String alias) { return id.key; }
        };
        // The phone's certificate cannot be checked (see connect). Pairing is what proves the other side: only the
        // real phone knows the code.
        TrustManager any = new X509TrustManager() {
            public void checkClientTrusted(X509Certificate[] chain, String type) throws CertificateException {}
            public void checkServerTrusted(X509Certificate[] chain, String type) throws CertificateException {}
            public X509Certificate[] getAcceptedIssuers() { return new X509Certificate[0]; }
        };
        context.init(new KeyManager[] { mine }, new TrustManager[] { any }, null);
        SSLSocket s = (SSLSocket) context.getSocketFactory().createSocket(raw, "localhost", raw.getPort(), true);
        s.setUseClientMode(true);
        s.startHandshake();
        return s;
    }

    static Socket local(int port) throws IOException {
        Socket s = new Socket();
        s.connect(new InetSocketAddress("127.0.0.1", port), 4000);
        s.setSoTimeout(20000);
        s.setTcpNoDelay(true);
        return s;
    }

    // ---- pair: prove we know the code shown in Settings, then hand over our public key

    static void pair(int port, String code, Identity id) throws Exception {
        try (Socket raw = local(port); SSLSocket s = tls(raw, id)) {
            DataInputStream in = new DataInputStream(s.getInputStream());
            OutputStream out = s.getOutputStream();
            ByteArrayOutputStream password = new ByteArrayOutputStream();
            password.write(code.getBytes(StandardCharsets.UTF_8));
            password.write(Conscrypt.exportKeyingMaterial(s, "adb-label\u0000", null, 64));
            Spake2 spake = new Spake2(password.toByteArray());
            packet(out, 0, spake.msg);
            byte[] key = hkdf(spake.key(packet(in, 0)), "adb pairing_auth aes-128-gcm key", 16);
            byte[] info = new byte[8192]; // type 0, an adb public key, then the key as text
            byte[] text = publicKey(id).getBytes(StandardCharsets.UTF_8);
            System.arraycopy(text, 0, info, 1, text.length);
            packet(out, 1, gcm(Cipher.ENCRYPT_MODE, key, info));
            try { // with a wrong code the phone cannot read ours and hangs up, or we cannot read its answer
                if (gcm(Cipher.DECRYPT_MODE, key, packet(in, 1)).length != 8192) throw new IOException("pairing: unexpected answer");
            } catch (java.security.GeneralSecurityException | EOFException | SSLException e) {
                throw new IOException("wrong code");
            }
        }
    }

    static void packet(OutputStream out, int type, byte[] payload) throws IOException {
        out.write(ByteBuffer.allocate(6 + payload.length).put((byte) 1).put((byte) type).putInt(payload.length).put(payload).array());
        out.flush();
    }

    static byte[] packet(DataInputStream in, int type) throws IOException {
        int version = in.readUnsignedByte(), got = in.readUnsignedByte(), size = in.readInt();
        if (version != 1 || got != type || size <= 0 || size > 16384) throw new IOException(got != type ? "wrong code" : "pairing: bad packet");
        byte[] payload = new byte[size];
        in.readFully(payload);
        return payload;
    }

    static byte[] hkdf(byte[] material, String info, int size) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(new byte[32], "HmacSHA256"));
        byte[] prk = mac.doFinal(material);
        mac.init(new SecretKeySpec(prk, "HmacSHA256"));
        mac.update(info.getBytes(StandardCharsets.UTF_8));
        return Arrays.copyOf(mac.doFinal(new byte[] { 1 }), size);
    }

    // One packet each way, so the counter in the nonce is always zero.
    static byte[] gcm(int mode, byte[] key, byte[] data) throws Exception {
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(mode, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, new byte[12]));
        return c.doFinal(data);
    }

    // ---- connect: the debugging service, upgraded to TLS, with our key

    // The phone's side shows a new certificate at every start, so there is nothing of it to remember and check.
    // That is why no secret ever goes over this link: something else answering on the port learns nothing it can use.
    static Adb connect(int port, Identity id) throws Exception {
        Socket raw = local(port);
        try {
            Adb plain = new Adb(raw);
            plain.send(CNXN, 0x01000001, 1 << 20, "host::\0".getBytes());
            if (plain.read().command != STLS) throw new IOException("wireless debugging did not offer TLS");
            plain.send(STLS, 0x01000000, 0, new byte[0]);
            try { // a phone that does not know our key ends the link during the handshake or right after it
                Adb adb = new Adb(tls(raw, id));
                if (adb.read().command != CNXN) throw new NotPaired();
                return adb;
            } catch (SSLException | EOFException | SocketException e) {
                throw new NotPaired();
            }
        } catch (Exception e) {
            raw.close();
            throw e;
        }
    }

    static final class NotPaired extends IOException {
        NotPaired() { super("not paired"); }
    }

    static final class Message {
        int command, arg0, arg1;
        byte[] data;
    }

    void send(int command, int arg0, int arg1, byte[] data) throws IOException {
        ByteBuffer b = ByteBuffer.allocate(24 + data.length).order(ByteOrder.LITTLE_ENDIAN);
        b.putInt(command).putInt(arg0).putInt(arg1).putInt(data.length).putInt(0).putInt(~command).put(data);
        out.write(b.array());
        out.flush();
    }

    Message read() throws IOException {
        byte[] head = new byte[24];
        in.readFully(head);
        ByteBuffer b = ByteBuffer.wrap(head).order(ByteOrder.LITTLE_ENDIAN);
        Message m = new Message();
        m.command = b.getInt();
        m.arg0 = b.getInt();
        m.arg1 = b.getInt();
        int size = b.getInt();
        if (size < 0 || size > 1 << 20) throw new IOException("adb: bad message");
        m.data = new byte[size];
        in.readFully(m.data);
        return m;
    }

    // Runs one command as the shell user and gives back what it printed.
    synchronized String shell(String command) throws IOException {
        int mine = ++streams;
        // exec, not shell: no terminal, and what the command prints comes back as it is
        send(OPEN, mine, 0, ("exec:" + command + "\0").getBytes(StandardCharsets.UTF_8));
        ByteArrayOutputStream printed = new ByteArrayOutputStream();
        for (;;) {
            Message m = read();
            if (m.arg1 != mine) continue;
            if (m.command == WRTE) {
                printed.write(m.data, 0, m.data.length);
                send(OKAY, mine, m.arg0, new byte[0]);
            } else if (m.command == CLSE) {
                send(CLSE, mine, m.arg0, new byte[0]);
                return printed.toString("UTF-8");
            }
        }
    }

    @Override public void close() throws IOException {
        socket.close();
    }

    // ---- find: the port a debugging service of this phone listens on, by its mDNS name. -1 when none shows up.

    static int find(Context context, String type, int seconds) {
        NsdManager nsd = (NsdManager) context.getSystemService(Context.NSD_SERVICE);
        AtomicInteger port = new AtomicInteger(-1);
        CountDownLatch found = new CountDownLatch(1);
        NsdManager.DiscoveryListener listener = new NsdManager.DiscoveryListener() {
            public void onStartDiscoveryFailed(String t, int error) { found.countDown(); }
            public void onStopDiscoveryFailed(String t, int error) {}
            public void onDiscoveryStarted(String t) {}
            public void onDiscoveryStopped(String t) {}
            public void onServiceLost(NsdServiceInfo info) {}
            public void onServiceFound(NsdServiceInfo info) {
                nsd.resolveService(info, new NsdManager.ResolveListener() {
                    public void onResolveFailed(NsdServiceInfo i, int error) {}
                    public void onServiceResolved(NsdServiceInfo i) {
                        try {
                            if (NetworkInterface.getByInetAddress(i.getHost()) == null) return; // another device's
                            local(i.getPort()).close();
                            port.set(i.getPort());
                            found.countDown();
                        } catch (IOException e) { /* nothing listens there any more */ }
                    }
                });
            }
        };
        nsd.discoverServices(type, NsdManager.PROTOCOL_DNS_SD, listener);
        try {
            found.await(seconds, TimeUnit.SECONDS);
        } catch (InterruptedException e) { /* give back what we have */ }
        try {
            nsd.stopServiceDiscovery(listener);
        } catch (RuntimeException e) { /* it never started */ }
        return port.get();
    }
}
