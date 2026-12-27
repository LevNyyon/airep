// Verifies an OpenAI webhook (Standard Webhooks): the signature is
// base64(HMAC-SHA256(secret, `${webhook-id}.${webhook-timestamp}.${body}`)), sent as
// "v1,<signature>" (several, space separated, during a secret rotation). The secret is
// "whsec_<base64>". A timestamp more than 5 minutes off is refused, so a captured request
// cannot be replayed later. Constant-time comparison.
const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function verifyWebhook({ secret, id, timestamp, signature, body, now = Date.now() }) {
  if (!secret || !id || !timestamp || !signature) return false;
  if (Math.abs(now / 1000 - Number(timestamp)) > 300) return false;
  const raw = secret.startsWith('whsec_') ? unb64(secret.slice(6)) : new TextEncoder().encode(secret);
  const key = await crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const expected = b64(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${id}.${timestamp}.${body}`)));
  let ok = false;
  for (const part of String(signature).split(' ')) {
    const [v, sig] = part.split(',');
    if (v !== 'v1' || !sig || sig.length !== expected.length) continue;
    let diff = 0;
    for (let i = 0; i < sig.length; i++) diff |= sig.charCodeAt(i) ^ expected.charCodeAt(i);
    if (diff === 0) ok = true;
  }
  return ok;
}
