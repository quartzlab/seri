// Seri bildirim gönderici, Node sürümü (komut satırı ve testler). Asıl çalışan: worker/ (Cloudflare, dakikada bir).
// Mantık push/core.mjs'de. VAPID anahtarları: özel secret/vapid (istemciye kapalı), açık meta/push.vapidPublic.
// "node send.mjs --rules" yalnızca firestore.rules'u Firebase'e yayınlar.
import { main as coreMain, inboxFor as coreInbox } from './core.mjs';

let wp = null, FV = null;
async function vapid(db) {
  if (wp) return;
  wp = await import('web-push');
  const ref = db.doc('secret/vapid');
  const s = await ref.get();
  let k = s.exists ? s.data() : null;
  if (!k) { k = wp.generateVAPIDKeys(); await ref.set(k); console.log('Yeni VAPID anahtarları üretildi.'); }
  await db.doc('meta/push').set({ vapidPublic: k.publicKey }, { merge: true });
  wp.setVapidDetails('https://quartzlab.github.io/seri/', k.publicKey, k.privateKey);
}
async function nodeSend(sub, msg) {
  try { await wp.sendNotification(sub, JSON.stringify(msg), { TTL: 6 * 3600 }); return 'ok'; }
  catch (e) {
    if (e.statusCode === 404 || e.statusCode === 410) return 'gone';
    console.error('gönderilemedi', e.statusCode, e.body);
    return 'err';
  }
}
async function deps(db, sender) {
  if (sender) return [sender, null];
  await vapid(db);
  if (!FV) FV = (await import('firebase-admin/firestore')).FieldValue;
  return [nodeSend, FV.delete()];
}
export async function main(db, sender) { const [s, del] = await deps(db, sender); return coreMain(db, s, del); }
export async function inboxFor(db, uid, sender) { const [s, del] = await deps(db, sender); return coreInbox(db, uid, s, del); }

// Depodaki firestore.rules Firebase'dekinden farklıysa yayınla (konsola girmeye gerek kalmasın)
async function syncRules() {
  const { getSecurityRules } = await import('firebase-admin/security-rules');
  const { readFile } = await import('node:fs/promises');
  try {
    const src = await readFile(new URL('../firestore.rules', import.meta.url), 'utf8');
    const sr = getSecurityRules();
    const cur = await sr.getFirestoreRuleset().catch(() => null);
    const now = cur && cur.source && cur.source[0] ? cur.source[0].content : '';
    if (now.trim() === src.trim()) { console.log('Firestore kuralları güncel.'); return; }
    await sr.releaseFirestoreRulesetFromSource(src);
    console.log('Firestore kuralları güncellendi.');
  } catch (e) { console.error('Kurallar yayınlanamadı:', e.message); process.exitCode = 1; }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const sa = JSON.parse(process.env.FIREBASE_SA || 'null');
  if (!sa) { console.log('FIREBASE_SA tanımlı değil, çıkılıyor.'); process.exit(0); }
  const { initializeApp, cert } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  initializeApp({ credential: cert(sa) });
  const job = process.argv.includes('--rules') ? syncRules() : syncRules().then(() => main(getFirestore()));
  job.then(() => process.exit(process.exitCode || 0), e => { console.error(e); process.exit(1); });
}
