// Seri bildirim Worker'ı (Cloudflare). Dakikada bir (cron) zamanı gelen bildirimleri yollar;
// POST /ping {uid}: uygulama gelen kutusuna yazınca o kişinin yeni öğelerini anında bildirir.
// Gizli değer: FIREBASE_SA (servis hesabı JSON'u). VAPID anahtarları Firestore'da secret/vapid.
import { main, inboxFor } from '../push/core.mjs';
import { firestore, DEL } from './firestore.mjs';
import { push } from './webpush.mjs';

const SUBJECT = 'https://quartzlab.github.io/seri/';
const ORIGINS = ['https://quartzlab.github.io'];

async function ctx(env) {
  const db = firestore(JSON.parse(env.FIREBASE_SA));
  const v = (await db.doc('secret/vapid').get()).data();
  if (!v || !v.publicKey) throw new Error('secret/vapid yok');
  return [db, (sub, msg) => push(sub, msg, v, SUBJECT)];
}

export default {
  async scheduled(_ev, env, c) {
    c.waitUntil(ctx(env).then(async ([db, send]) => { await main(db, send, DEL); await db.doc('meta/push').set({ wk: Date.now() }, { merge: true }); }));
  },
  async fetch(req, env) {
    const o = req.headers.get('Origin') || '';
    const cors = { 'Access-Control-Allow-Origin': ORIGINS.includes(o) ? o : ORIGINS[0], 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' };
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    const url = new URL(req.url);
    if (req.method === 'POST' && url.pathname === '/ping') {
      let uid = '';
      try { uid = String((await req.json()).uid || ''); } catch (e) { /* boş */ }
      if (!/^[A-Za-z0-9]{10,40}$/.test(uid)) return new Response('uid', { status: 400, headers: cors });
      const [db, send] = await ctx(env);
      const n = await inboxFor(db, uid, send, DEL);
      return new Response(JSON.stringify({ n }), { headers: { ...cors, 'Content-Type': 'application/json' } });
    }
    return new Response('Seri bildirim', { headers: cors });
  },
};
