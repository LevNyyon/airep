package com.nyyon.phoneline;

import java.math.BigInteger;
import java.security.MessageDigest;
import java.security.SecureRandom;

// The password exchange Android's wireless debugging uses when a device is paired with a code:
// SPAKE2 over edwards25519, as BoringSSL does it (crypto/curve25519/spake25519.cc), client side only.
// ponytail: plain BigInteger maths, not constant time. It runs once per pairing, on the phone, against the
// phone's own pairing service, with a code that is used once. Swap in a real curve library if that changes.
final class Spake2 {
    static final BigInteger P = BigInteger.ONE.shiftLeft(255).subtract(BigInteger.valueOf(19));
    static final BigInteger L = BigInteger.ONE.shiftLeft(252).add(new BigInteger("27742317777372353535851937790883648493"));
    static final BigInteger D = BigInteger.valueOf(-121665).multiply(BigInteger.valueOf(121666).modInverse(P)).mod(P);
    static final BigInteger SQRT_M1 = BigInteger.TWO.modPow(P.subtract(BigInteger.ONE).shiftRight(2), P);
    static final BigInteger[] ZERO = { BigInteger.ZERO, BigInteger.ONE };
    static final BigInteger[] B = decode(hex("5866666666666666666666666666666666666666666666666666666666666666"));
    static final BigInteger[] M = decode(hex("5ada7e4bf6ddd9adb6626d32131c6b5c51a1e347a3478f53cfcf441b88eed12e"));
    static final BigInteger[] N = decode(hex("10e3df0ae37d8e7a99b5fe74b44672103dbddcbd06af680d71329a11693bc778"));
    static final byte[] CLIENT = "adb pair client\0".getBytes(), SERVER = "adb pair server\0".getBytes();

    private final BigInteger secret, passwordScalar;
    private final byte[] passwordHash;
    final byte[] msg; // what we send

    Spake2(byte[] password) throws Exception {
        this(password, random());
    }

    Spake2(byte[] password, byte[] random64) throws Exception {
        secret = le(random64).mod(L).shiftLeft(3); // times the cofactor, as BoringSSL does
        passwordHash = MessageDigest.getInstance("SHA-512").digest(password);
        BigInteger s = le(passwordHash).mod(L);
        // BoringSSL's fix for a missing shift: add the group order until the low three bits are clear
        if (s.testBit(0)) s = s.add(L);
        if (s.testBit(1)) s = s.add(L.shiftLeft(1));
        if (s.testBit(2)) s = s.add(L.shiftLeft(2));
        passwordScalar = s;
        msg = encode(add(mul(secret, B), mul(passwordScalar, M)));
    }

    // Their message in, the 64 byte shared key out.
    byte[] key(byte[] theirs) throws Exception {
        BigInteger[] q = decode(theirs);
        if (q == null) throw new Exception("pairing: not a point on the curve");
        BigInteger[] mask = mul(passwordScalar, N);
        byte[] shared = encode(mul(secret, add(q, new BigInteger[] { P.subtract(mask[0]), mask[1] })));
        MessageDigest sha = MessageDigest.getInstance("SHA-512");
        for (byte[] part : new byte[][] { CLIENT, SERVER, msg, theirs, shared, passwordHash }) {
            byte[] len = new byte[8];
            for (int i = 0, l = part.length; i < 8; i++, l >>= 8) len[i] = (byte) l;
            sha.update(len);
            sha.update(part);
        }
        return sha.digest();
    }

    static byte[] random() {
        byte[] r = new byte[64];
        new SecureRandom().nextBytes(r);
        return r;
    }

    static BigInteger[] add(BigInteger[] a, BigInteger[] b) {
        BigInteger xx = a[0].multiply(b[0]), yy = a[1].multiply(b[1]), k = D.multiply(xx).multiply(yy).mod(P);
        BigInteger x = a[0].multiply(b[1]).add(b[0].multiply(a[1])).multiply(BigInteger.ONE.add(k).modInverse(P)).mod(P);
        BigInteger y = yy.add(xx).multiply(BigInteger.ONE.subtract(k).mod(P).modInverse(P)).mod(P);
        return new BigInteger[] { x, y };
    }

    static BigInteger[] mul(BigInteger n, BigInteger[] point) {
        BigInteger[] out = ZERO;
        for (int i = n.bitLength() - 1; i >= 0; i--) {
            out = add(out, out);
            if (n.testBit(i)) out = add(out, point);
        }
        return out;
    }

    static byte[] encode(BigInteger[] point) {
        byte[] out = new byte[32];
        byte[] y = point[1].toByteArray(); // big endian
        for (int i = 0; i < 32 && i < y.length; i++) out[i] = y[y.length - 1 - i];
        if (point[0].testBit(0)) out[31] |= (byte) 0x80;
        return out;
    }

    static BigInteger[] decode(byte[] in) {
        if (in.length != 32) return null;
        byte[] copy = in.clone();
        boolean odd = (copy[31] & 0x80) != 0;
        copy[31] &= 0x7f;
        BigInteger y = le(copy), yy = y.multiply(y);
        BigInteger xx = yy.subtract(BigInteger.ONE).multiply(D.multiply(yy).add(BigInteger.ONE).modInverse(P)).mod(P);
        BigInteger x = xx.modPow(P.add(BigInteger.valueOf(3)).shiftRight(3), P);
        if (!x.multiply(x).mod(P).equals(xx)) x = x.multiply(SQRT_M1).mod(P);
        if (!x.multiply(x).mod(P).equals(xx)) return null;
        if (x.testBit(0) != odd) x = P.subtract(x);
        return new BigInteger[] { x, y };
    }

    static BigInteger le(byte[] little) {
        byte[] big = new byte[little.length];
        for (int i = 0; i < little.length; i++) big[i] = little[little.length - 1 - i];
        return new BigInteger(1, big);
    }

    static byte[] hex(String s) {
        byte[] out = new byte[s.length() / 2];
        for (int i = 0; i < out.length; i++) out[i] = (byte) Integer.parseInt(s.substring(i * 2, i * 2 + 2), 16);
        return out;
    }

    static String hex(byte[] b) {
        StringBuilder s = new StringBuilder();
        for (byte x : b) s.append(String.format("%02x", x));
        return s.toString();
    }

    // The check: java -cp <classes> com.nyyon.phoneline.Spake2
    // The curve maths against RFC 8032's first test vector and BoringSSL's own coordinates for M and N.
    public static void main(String[] args) throws Exception {
        byte[] h = MessageDigest.getInstance("SHA-512").digest(hex("9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60"));
        byte[] a = java.util.Arrays.copyOf(h, 32);
        a[0] &= (byte) 248; a[31] &= 127; a[31] |= 64;
        check(hex(encode(mul(le(a), B))).equals("d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a"), "RFC 8032 public key");
        check(N[0].equals(new BigInteger("49918732221787544735331783592030787422991506689877079631459872391322455579424")), "N.x");
        check(N[1].equals(new BigInteger("54629554431565467720832445949441049581317094546788069926228343916274969994000")), "N.y");
        check(M[0].equals(new BigInteger("31406539342727633121250288103050113562375374900226415211311216773867585644232")), "M.x");
        check(M[1].equals(new BigInteger("21177308356423958466833845032658859666296341766942662650232962324899758529114")), "M.y");
        check(hex(encode(M)).equals("5ada7e4bf6ddd9adb6626d32131c6b5c51a1e347a3478f53cfcf441b88eed12e"), "encode is the reverse of decode");
        check(java.util.Arrays.equals(encode(mul(L, B)), encode(ZERO)), "the base point has order L");
        // the server's side of the exchange, done by hand, must reach the same shared point
        Spake2 us = new Spake2("123456".getBytes());
        BigInteger theirSecret = le(random()).mod(L).shiftLeft(3);
        byte[] theirs = encode(add(mul(theirSecret, B), mul(us.passwordScalar, N)));
        BigInteger[] mask = mul(us.passwordScalar, M), ours = decode(us.msg);
        byte[] theirShared = encode(mul(theirSecret, add(ours, new BigInteger[] { P.subtract(mask[0]), mask[1] })));
        BigInteger[] nMask = mul(us.passwordScalar, N), q = decode(theirs);
        byte[] ourShared = encode(mul(us.secret, add(q, new BigInteger[] { P.subtract(nMask[0]), nMask[1] })));
        check(java.util.Arrays.equals(theirShared, ourShared), "both sides reach the same point");
        check(us.key(theirs).length == 64, "key length");
        System.out.println("ok");
    }

    static void check(boolean ok, String what) {
        if (!ok) throw new AssertionError(what);
    }
}
