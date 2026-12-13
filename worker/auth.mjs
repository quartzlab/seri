// Firebase kimlik belgesi (ID token) doğrulaması, yalnızca WebCrypto: imza Google'ın açık anahtarlarıyla (RS256),
// proje, yayıncı ve süre denetlenir. Dönen değer kullanıcı kimliği (uid), geçersizse null.
import { b64u } from './webpush.mjs';
const JWKS = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const dec = new TextDecoder();
let keys = null;
async function jwks(fetchFn, kid) {
  const n = Date.now();
  // süre dolunca ya da bilinmeyen anahtar gelince yenile (bilinmeyen anahtar için en çok dakikada bir)
  if (!keys || keys.exp < n || (!keys.map.has(kid) && keys.at < n - 60e3)) {
    const r = await fetchFn(JWKS);
    if (!r.ok) throw new Error('anahtarlar alınamadı ' + r.status);
    const max = +((r.headers && r.headers.get && r.headers.get('Cache-Control') || '').match(/max-age=(\d+)/) || [])[1] || 3600;
    const map = new Map();
    for (const k of (await r.json()).keys || []) {
      if (k.kty !== 'RSA' || !k.kid) continue;
      map.set(k.kid, await crypto.subtle.importKey('jwk', { kty: 'RSA', n: k.n, e: k.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']));
    }
    keys = { map, exp: Date.now() + Math.min(max, 6 * 3600) * 1000, at: Date.now() };
  }
  return keys.map;
}
export async function verifyIdToken(t, project, fetchFn = fetch, now = Date.now()) {
  try {
    if (typeof t !== 'string' || t.length > 4096) return null;
    const [h, p, s] = t.split('.');
    if (!h || !p || !s) return null;
    const head = JSON.parse(dec.decode(b64u.dec(h))), pl = JSON.parse(dec.decode(b64u.dec(p)));
    if (head.alg !== 'RS256' || typeof head.kid !== 'string') return null;
    const sec = Math.floor(now / 1000);
    if (pl.aud !== project || pl.iss !== 'https://securetoken.google.com/' + project) return null;
    if (!(pl.exp > sec) || !(pl.iat <= sec + 300) || (pl.auth_time && pl.auth_time > sec + 300)) return null;
    if (typeof pl.sub !== 'string' || !pl.sub || pl.sub.length > 128) return null;
    const key = (await jwks(fetchFn, head.kid)).get(head.kid);
    if (!key) return null;
    const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64u.dec(s), new TextEncoder().encode(h + '.' + p));
    return ok ? pl.sub : null;
  } catch (e) { return null; }
}
