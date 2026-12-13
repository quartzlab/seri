// Seri bildirim Worker'ı (Cloudflare). Dakikada bir (cron) zamanı gelen bildirimleri yollar;
// POST /ping: uygulama gelen kutusuna yazınca o kişinin yeni öğelerini anında bildirir (gönderenin kimliği doğrulanır).
// Gizli değer: FIREBASE_SA (servis hesabı JSON'u). VAPID anahtarları Firestore'da secret/vapid.
import { main, inboxFor } from '../push/core.mjs';
import { firestore, DEL } from './firestore.mjs';
import { push } from './webpush.mjs';
import { verifyIdToken } from './auth.mjs';

const SUBJECT = 'https://quartzlab.github.io/seri/';
const ORIGINS = ['https://quartzlab.github.io'];

let vap = null; // VAPID anahtarları 10 dakika bellekte (her çağrıda okuma olmasın)
async function ctx(env) {
  const db = firestore(JSON.parse(env.FIREBASE_SA));
  if (!vap || vap.at < Date.now() - 600e3) {
    const v = (await db.doc('secret/vapid').get()).data();
    if (!v || !v.publicKey) throw new Error('secret/vapid yok');
    vap = { v, at: Date.now() };
  }
  const v = vap.v;
  return [db, (sub, msg) => push(sub, msg, v, SUBJECT)];
}
// Kötüye kullanım sınırı (bu Worker kopyasında): anahtar başına dakikada en çok n istek
const hits = new Map();
function limited(k, n) {
  const t = Date.now(), a = (hits.get(k) || []).filter(x => t - x < 60e3);
  a.push(t); hits.set(k, a);
  if (hits.size > 5000) for (const [x, v] of hits) if (t - v.at(-1) > 60e3) hits.delete(x);
  return a.length > n;
}
const UID = /^[A-Za-z0-9]{10,40}$/, ITEM = /^[fagn]_[A-Za-z0-9_]{1,100}$/;

export default {
  async scheduled(_ev, env, c) {
    c.waitUntil(ctx(env).then(async ([db, send]) => { await main(db, send, DEL); await db.doc('meta/push').set({ wk: Date.now() }, { merge: true }); }));
  },
  async fetch(req, env) {
    const o = req.headers.get('Origin') || '';
    const cors = { 'Access-Control-Allow-Origin': ORIGINS.includes(o) ? o : ORIGINS[0], 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' };
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    const url = new URL(req.url);
    // POST /ping {uid: alıcı, id: yazılan gelen kutusu öğesi, t: gönderenin Firebase kimlik belgesi}
    // Yalnızca öğeyi az önce yazan, oturum açmış gönderen tetikleyebilir.
    if (req.method === 'POST' && url.pathname === '/ping') {
      const no = (m, s) => new Response(m, { status: s, headers: cors });
      if (+(req.headers.get('Content-Length') || 0) > 8192) return no('büyük', 413);
      if (limited('ip:' + (req.headers.get('CF-Connecting-IP') || ''), 60)) return no('sınır', 429);
      let b = {};
      try { b = JSON.parse((await req.text()).slice(0, 8192)) || {}; } catch (e) { /* boş */ }
      const uid = String(b.uid || ''), id = String(b.id || '');
      if (!UID.test(uid) || !ITEM.test(id)) return no('istek', 400);
      const me = await verifyIdToken(b.t, JSON.parse(env.FIREBASE_SA).project_id);
      if (!me || !id.endsWith('_' + me)) return no('kimlik', 401);
      if (limited('u:' + me, 20)) return no('sınır', 429);
      const [db, send] = await ctx(env);
      const it = await db.doc(`inbox/${uid}/items/${id}`).get(), d = it.exists ? it.data() : null;
      if (!d || d.from !== me || !d.at || Math.abs(Date.now() - d.at.toMillis()) > 300e3) return no('öğe', 403);
      const n = await inboxFor(db, uid, send, DEL);
      return new Response(JSON.stringify({ n }), { headers: { ...cors, 'Content-Type': 'application/json' } });
    }
    return new Response('Seri bildirim', { headers: cors });
  },
};
