// Cloudflare Worker'ı (worker/): bildirim şifrelemesi (web-push'un çözücüsüyle), Firestore REST bağdaştırıcısı
// ve /ping ile cron uçtan uca, sahte Firestore sunucusuyla. Gerekli: push klasöründe npm install.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
const require = createRequire(new URL('../push/', import.meta.url));
const ece = require('http_ece'), wp = require('web-push');
const { encrypt, vapidAuth, b64u } = await import('../worker/webpush.mjs');
const { firestore, DEL, decode } = await import('../worker/firestore.mjs');
const worker = (await import('../worker/index.mjs')).default;

const uaKeys = () => { const ua = crypto.createECDH('prime256v1'); ua.generateKeys(); const auth = crypto.randomBytes(16);
  return { ua, auth, sub: { endpoint: 'https://web.push.apple.com/x1', keys: { p256dh: ua.getPublicKey('base64url'), auth: auth.toString('base64url') } } }; };
const open = (k, body) => JSON.parse(ece.decrypt(Buffer.from(body), { version: 'aes128gcm', privateKey: k.ua, authSecret: k.auth }).toString());

test('şifreleme web-push çözücüsüyle açılır, VAPID imzası doğru', async () => {
  const k = uaKeys();
  assert.deepEqual(open(k, await encrypt(k.sub, JSON.stringify({ title: 'Kitap · ğüş' }))), { title: 'Kitap · ğüş' });
  const v = wp.generateVAPIDKeys();
  const a = await vapidAuth(k.sub.endpoint, v, 'https://quartzlab.github.io/seri/');
  const [h, p, s] = a.match(/t=([^,]+)/)[1].split('.');
  const pk = b64u.dec(v.publicKey);
  const pub = crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: b64u.enc(pk.slice(1, 33)), y: b64u.enc(pk.slice(33)) }, format: 'jwk' });
  assert.ok(crypto.verify('sha256', Buffer.from(h + '.' + p), { key: pub, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url')));
  assert.equal(JSON.parse(Buffer.from(p, 'base64url')).aud, 'https://web.push.apple.com');
  assert.match(a, new RegExp(`, k=${v.publicKey}$`));
});

/* Google'ın kimlik belgesi imzalayıcısı yerine: test anahtarı ve onunla imzalanmış Firebase kimlik belgeleri */
const gkey = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const GJWK = { ...gkey.publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' };
const idTok = (sub, o = {}, key = gkey.privateKey) => {
  const now = Math.floor(Date.now() / 1000), e = x => Buffer.from(JSON.stringify(x)).toString('base64url');
  const hp = e({ alg: 'RS256', kid: 'k1', typ: 'JWT' }) + '.' + e({ iss: 'https://securetoken.google.com/p1', aud: 'p1', sub, iat: now, exp: now + 3600, auth_time: now, ...o });
  return hp + '.' + crypto.sign('sha256', Buffer.from(hp), key).toString('base64url');
};
/* Sahte Firestore REST sunucusu: belgeler bellekte, istekler kaydedilir */
function fakeServer(docs) {
  const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const sa = { project_id: 'p1', client_email: 'sa@p1.iam', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) };
  const base = 'https://firestore.googleapis.com/v1/projects/p1/databases/(default)/documents';
  const encodeV = x => x === null ? { nullValue: null } : typeof x === 'string' ? { stringValue: x } : typeof x === 'boolean' ? { booleanValue: x }
    : typeof x === 'number' ? { integerValue: String(x) } : x.ts ? { timestampValue: new Date(x.ts).toISOString() } : Array.isArray(x) ? { arrayValue: { values: x.map(encodeV) } }
    : { mapValue: { fields: Object.fromEntries(Object.entries(x).map(([k, v]) => [k, encodeV(v)])) } };
  const log = [], pushes = [];
  const fetchFn = async (url, o = {}) => {
    const res = (s, j) => ({ status: s, ok: s < 300, json: async () => j, text: async () => JSON.stringify(j) });
    if (url.startsWith('https://oauth2')) { log.push('token'); return res(200, { access_token: 'T', expires_in: 3600 }); }
    if (url.startsWith('https://www.googleapis.com/service_accounts/')) { log.push('jwks'); return res(200, { keys: [GJWK] }); }
    if (url.startsWith('https://web.push')) { pushes.push(o); return res(201, {}); }
    assert.equal(o.headers.Authorization, 'Bearer T');
    const u = new URL(url), path = decodeURIComponent(u.pathname).split('/documents')[1] || '';
    if (o.method === 'POST' && path.endsWith(':runQuery')) {
      const sq = JSON.parse(o.body).structuredQuery, parent = path.slice(1, -':runQuery'.length), col = (parent ? parent + '/' : '') + sq.from[0].collectionId;
      let rows = Object.entries(docs).filter(([p]) => p.startsWith(col + '/') && !p.slice(col.length + 1).includes('/'));
      if (sq.where) { const f = sq.where.fieldFilter, lim = Date.parse(f.value.timestampValue); rows = rows.filter(([, d]) => d[f.field.fieldPath] && d[f.field.fieldPath].ts > lim); }
      log.push('query ' + col);
      return res(200, rows.length ? rows.map(([p, d]) => ({ document: { name: base + '/' + p, fields: encodeV(d).mapValue.fields } })) : [{ readTime: 'x' }]);
    }
    const p = path.slice(1);
    if (!o.method || o.method === 'GET') { log.push('get ' + p); return docs[p] ? res(200, { name: base + '/' + p, fields: encodeV(docs[p]).mapValue.fields }) : res(404, {}); }
    if (o.method === 'PATCH') {
      const mask = u.searchParams.getAll('updateMask.fieldPaths'), body = JSON.parse(o.body).fields || {};
      log.push(`patch ${p} ${mask.join(',')}${u.searchParams.get('currentDocument.exists') ? ' (var)' : ''}`);
      const val = decode({ mapValue: { fields: body } });
      if (!mask.length) docs[p] = val;
      else for (const m of mask) {
        const parts = m.match(/`(?:[^`\\]|\\.)*`|[^.]+/g).map(s => s.startsWith('`') ? s.slice(1, -1) : s);
        let src = val, dst = docs[p] = docs[p] || {};
        for (const q of parts.slice(0, -1)) { src = src && src[q]; dst = dst[q] = dst[q] || {}; }
        const last = parts.at(-1);
        if (src && last in src) dst[last] = src[last]; else delete dst[last];
      }
      return res(200, {});
    }
    throw new Error('beklenmeyen istek ' + url);
  };
  return { sa, fetchFn, log, pushes };
}

test('Firestore bağdaştırıcısı: okuma, sorgu, noktalı güncelleme ve silme', async () => {
  const docs = { 'push/u1': { on: true, sent: { ib: 5 }, sub: { endpoint: 'e' } }, 'inbox/u1/items/a': { type: 'friend', at: { ts: 1000 } }, 'inbox/u1/items/b': { type: 'group', at: { ts: 3000 } } };
  const f = fakeServer(docs), db = firestore(f.sa, f.fetchFn);
  const d = await db.doc('push/u1').get();
  assert.equal(d.exists, true); assert.equal(d.data().sent.ib, 5);
  assert.equal((await db.doc('push/yok').get()).exists, false);
  const q = await db.collection('inbox/u1/items').where('at', '>', new Date(2000)).get();
  assert.deepEqual(q.docs.map(x => [x.id, x.data().at.toMillis()]), [['b', 3000]]);
  await d.ref.update({ 'sent.ib': 3000, 'sent.r_h-1x': '2026-12-10 09:00', sub: DEL });
  assert.deepEqual(docs['push/u1'], { on: true, sent: { ib: 3000, 'r_h-1x': '2026-12-10 09:00' } });
  await db.doc('meta/push').set({ ran: 7 }, { merge: true });
  assert.deepEqual(docs['meta/push'], { ran: 7 });
  assert.equal(f.log.filter(x => x === 'token').length, 1, 'erişim anahtarı tekrar kullanılır');
});

test('Worker: /ping yalnızca öğeyi yazan gönderenle, anında gönderir; cron hatırlatır, biten abonelik silinir', async () => {
  const k = uaKeys(), v = wp.generateVAPIDKeys();
  const docs = {
    'secret/vapid': v,
    'push/uidAAAAAAAAAA': { on: true, sub: k.sub, tz: 'Europe/Istanbul', time: '00:00', morning: false, sent: { ib: 1000 },
      items: [{ id: 'a', n: 'Kitap', k: 'd', f: '2000-01-01', l: '2000-01-01', s: 3 }] },
    'inbox/uidAAAAAAAAAA/items/f_x': { type: 'friend', from: 'x', fromName: 'ayse', at: { ts: Date.now() } },
    'inbox/uidAAAAAAAAAA/items/f_eski': { type: 'friend', from: 'eski', fromName: 'can', at: { ts: Date.now() - 3600e3 } },
  };
  const f = fakeServer(docs);
  const real = globalThis.fetch; globalThis.fetch = f.fetchFn;
  const ping = (b, h = {}) => worker.fetch(new Request('https://w/ping', { method: 'POST', headers: h, body: typeof b === 'string' ? b : JSON.stringify(b) }), env);
  const env = { FIREBASE_SA: JSON.stringify(f.sa) };
  try {
    const U = 'uidAAAAAAAAAA';
    assert.equal((await ping('{"uid":"../x"}')).status, 400);
    // kimliksiz, sahte imzalı, başka projenin, süresi geçmiş, başkasının öğesi: reddedilir, bildirim gitmez
    assert.equal((await ping({ uid: U, id: 'f_x' })).status, 401);
    assert.equal((await ping({ uid: U, id: 'f_x', t: idTok('x', {}, crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey) })).status, 401);
    assert.equal((await ping({ uid: U, id: 'f_x', t: idTok('x', { aud: 'baska' }) })).status, 401);
    assert.equal((await ping({ uid: U, id: 'f_x', t: idTok('x', { exp: Math.floor(Date.now() / 1000) - 10 }) })).status, 401);
    assert.equal((await ping({ uid: U, id: 'f_x', t: idTok('z') })).status, 401);
    assert.equal((await ping({ uid: U, id: 'f_eski', t: idTok('eski') })).status, 403, 'eski öğe için tetiklenmez');
    delete docs[`inbox/${U}/items/f_eski`];
    assert.equal(f.pushes.length, 0);
    const r = await ping({ uid: U, id: 'f_x', t: idTok('x') }, { Origin: 'https://quartzlab.github.io' });
    assert.deepEqual(await r.json(), { n: 1 });
    assert.equal(r.headers.get('Access-Control-Allow-Origin'), 'https://quartzlab.github.io');
    assert.deepEqual(open(k, f.pushes[0].body), { title: 'Arkadaşlık isteği', body: 'ayse seni arkadaş olarak eklemek istiyor.', tag: 'f_x', url: './' });
    assert.match(f.pushes[0].headers.Authorization, /^vapid t=/);
    assert.equal(f.log.filter(x => x === 'jwks').length, 1, 'Google anahtarları bellekte tutulur');
    // silip yeniden gönderilen istek 12 saat içinde tekrar bildirilmez
    docs[`inbox/${U}/items/f_x`].at = { ts: Date.now() + 1 };
    assert.deepEqual(await (await ping({ uid: U, id: 'f_x', t: idTok('x') })).json(), { n: 0 });
    // cron: günlük hatırlatma (saat 00:00 geçti), gelen kutusu tekrar gitmez
    const jobs = []; const log = console.log; console.log = () => {};
    try { await worker.scheduled({}, env, { waitUntil: p => jobs.push(p) }); await Promise.all(jobs); } finally { console.log = log; }
    assert.equal(f.pushes.length, 2);
    assert.equal(open(k, f.pushes[1].body).title, 'Kitap');
    assert.ok(docs['push/uidAAAAAAAAAA'].sent.remind);
    assert.ok(docs['meta/push'].ran > 0 && docs['meta/push'].wk > 0, 'çalışma zamanı yazılır');
    // bilinmeyen bildirim servisine gönderilmez
    const ep = docs['push/uidAAAAAAAAAA'].sub.endpoint;
    docs['push/uidAAAAAAAAAA'].sub.endpoint = 'https://169.254.169.254/x';
    docs[`inbox/${U}/items/g_grup12_y`] = { type: 'group', gid: 'grup12', gname: 'Koşu', from: 'y', fromName: 'can', at: { ts: Date.now() + 5 } };
    assert.deepEqual(await (await ping({ uid: U, id: 'g_grup12_y', t: idTok('y') })).json(), { n: 0 });
    assert.equal(f.pushes.length, 2);
    // abonelik bitmişse (410) silinir
    docs['push/uidAAAAAAAAAA'].sub.endpoint = ep; docs['push/uidAAAAAAAAAA'].sent.ib = 1000; docs['push/uidAAAAAAAAAA'].sent.it = {};
    globalThis.fetch = async (u, o) => u.startsWith('https://web.push') ? { status: 410, ok: false, text: async () => '' } : f.fetchFn(u, o);
    await ping({ uid: U, id: 'g_grup12_y', t: idTok('y') });
    assert.equal(docs['push/uidAAAAAAAAAA'].sub, undefined);
  } finally { globalThis.fetch = real; }
});

test('bildirim servisi adresleri', async () => {
  const { okEndpoint } = await import('../push/core.mjs');
  for (const e of ['https://web.push.apple.com/QK', 'https://fcm.googleapis.com/fcm/send/x', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://wns2-par02p.notify.windows.com/w/?token=x'])
    assert.ok(okEndpoint(e), e);
  for (const e of ['http://fcm.googleapis.com/x', 'https://fcm.googleapis.com:8443/x', 'https://evil.com/fcm.googleapis.com', 'https://fcm.googleapis.com.evil.com/x', 'https://a@web.push.apple.com/x', 'https://127.0.0.1/x', '', null, 'x'])
    assert.ok(!okEndpoint(e), String(e));
});
