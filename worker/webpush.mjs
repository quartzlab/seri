// Web Push (RFC 8291 aes128gcm + RFC 8292 VAPID), yalnızca WebCrypto: Cloudflare Worker'da ve Node'da çalışır.
const enc = new TextEncoder();
export const b64u = {
  dec: s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0)),
  enc: b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
};
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const hkdf = async (salt, ikm, info, len) => new Uint8Array(await crypto.subtle.deriveBits(
  { name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), len * 8));

// İletiyi alıcının anahtarlarıyla şifreler: gövde = başlık (tuz, kayıt boyu, açık anahtar) + şifreli metin
export async function encrypt(sub, payload, salt = crypto.getRandomValues(new Uint8Array(16))) {
  const ua = b64u.dec(sub.keys.p256dh), auth = b64u.dec(sub.keys.auth);
  const kp = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const as = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', ua, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, kp.privateKey, 256));
  const ikm = await hkdf(auth, shared, cat(enc.encode('WebPush: info\0'), ua, as), 32);
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, cat(enc.encode(payload), new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 16, 0]); // 4096
  return cat(salt, rs, new Uint8Array([as.length]), as, ct);
}

// VAPID: { publicKey, privateKey } web-push biçiminde (base64url; açık 65 bayt, özel 32 bayt)
const vkeys = new Map();
async function vapidKey(v) {
  if (!vkeys.has(v.publicKey)) {
    const p = b64u.dec(v.publicKey);
    vkeys.set(v.publicKey, await crypto.subtle.importKey('jwk',
      { kty: 'EC', crv: 'P-256', x: b64u.enc(p.slice(1, 33)), y: b64u.enc(p.slice(33, 65)), d: v.privateKey, ext: true },
      { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']));
  }
  return vkeys.get(v.publicKey);
}
export async function vapidAuth(endpoint, v, subject, now = Date.now()) {
  const h = b64u.enc(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const p = b64u.enc(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject })));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, await vapidKey(v), enc.encode(h + '.' + p));
  return `vapid t=${h}.${p}.${b64u.enc(sig)}, k=${v.publicKey}`;
}

// Gönderir: 'ok' | 'gone' (abonelik bitmiş) | 'err'
export async function push(sub, msg, v, subject, fetchFn = fetch) {
  try {
    const r = await fetchFn(sub.endpoint, {
      method: 'POST',
      headers: { 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: String(6 * 3600), Urgency: 'high', Authorization: await vapidAuth(sub.endpoint, v, subject) },
      body: await encrypt(sub, JSON.stringify(msg)),
    });
    if (r.status === 404 || r.status === 410) return 'gone';
    if (r.status >= 200 && r.status < 300) return 'ok';
    console.error('gönderilemedi', r.status, (await r.text()).slice(0, 200));
    return 'err';
  } catch (e) { console.error('gönderilemedi', e.message); return 'err'; }
}
