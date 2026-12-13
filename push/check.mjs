// Sağlık denetimi (GitHub Actions, "Denetim" iş akışı). Yalnızca sayı ve zaman yazdırır: kullanıcı kimliği, adı,
// alışkanlık adı gibi kişisel veri yazdırmaz. Yazma döngüsü (canlı izleme), kurallar, Worker, belge özetleri.
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getSecurityRules } from 'firebase-admin/security-rules';
import { readFile } from 'node:fs/promises';

const sa = JSON.parse(process.env.FIREBASE_SA || 'null');
if (!sa) { console.log('FIREBASE_SA tanımlı değil.'); process.exit(1); }
initializeApp({ credential: cert(sa) });
const db = getFirestore(), P = sa.project_id, now = Date.now();
let bad = 0;
const ok = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) bad++; };
const ago = t => t ? `${Math.max(0, Math.round((Date.now() - t) / 60e3))} dk önce` : 'yok';
const ms = v => v && v.toMillis ? v.toMillis() : typeof v === 'number' ? v : 0;

// 1) Yazma döngüsü: hesap ve bildirim belgelerini 2 dakika canlı izle, belge başına yazma say
//    (Cloud Monitoring ücretsiz planda kapalı; günlük kullanım Firebase konsolunda Firestore → Kullanım'da görünür)
console.log('\n== Yazma döngüsü (2 dk canlı izleme) ==');
{
  const cnt = { users: new Map(), push: new Map() }, first = { users: true, push: true };
  const offs = Object.keys(cnt).map(c => db.collection(c).onSnapshot(qs => {
    if (first[c]) { first[c] = false; return; }
    for (const ch of qs.docChanges()) if (ch.type !== 'removed') cnt[c].set(ch.doc.id, (cnt[c].get(ch.doc.id) || 0) + 1);
  }));
  await new Promise(r => setTimeout(r, 120e3));
  offs.forEach(f => f());
  for (const c of Object.keys(cnt)) {
    const v = [...cnt[c].values()], mx = Math.max(0, ...v);
    console.log(`${c}: ${v.length} belge değişti, toplam ${v.reduce((a, b) => a + b, 0)} yazma, belge başına en çok ${mx}`);
    ok(mx <= 12, `${c}: döngü yok (2 dakikada belge başına ${mx} yazma)`);
  }
}

// 2) Kurallar: Firebase'deki depodakiyle aynı mı
console.log('\n== Güvenlik kuralları ==');
try {
  const src = await readFile(new URL('../firestore.rules', import.meta.url), 'utf8');
  const cur = await getSecurityRules().getFirestoreRuleset();
  ok(cur.source[0].content.trim() === src.trim(), `yayındaki kurallar depodakiyle aynı (yayın: ${cur.createTime})`);
} catch (e) { ok(false, 'kurallar okunamadı: ' + e.message); }

// 3) Bildirim Worker'ı
console.log('\n== Bildirim Worker\'ı ==');
const meta = (await db.doc('meta/push').get()).data() || {};
ok(meta.wk && Date.now() - meta.wk < 5 * 60e3, `Worker son çalışma: ${ago(meta.wk)}`);
ok(!!meta.vapidPublic, 'VAPID açık anahtarı var');
ok((await db.doc('secret/vapid').get()).exists, 'VAPID özel anahtarı var');

// 4) Hesap belgeleri (yalnızca özet)
console.log('\n== Hesaplar (users) ==');
const us = await db.collection('users').get();
let withMt = 0, maxSize = 0, act24 = 0, undef = 0, habits = 0, hist = 0;
for (const d of us.docs) {
  const u = d.data(), hs = u.habits || [];
  habits += hs.length;
  if (hs.some(h => h.mt)) withMt++;
  if (ms(u.seen) > now - 24 * 3600e3) act24++;
  maxSize = Math.max(maxSize, JSON.stringify(u).length);
  hist = Math.max(hist, ...hs.map(h => (h.history || []).length), 0);
  if (hs.some(h => !h.id)) undef++;
}
console.log(`${us.size} hesap, toplam ${habits} alışkanlık; son 24 saatte etkin ${act24}; yeni eşitlemeyi (h.mt) kullanan ${withMt}`);
ok(maxSize < 700e3, `en büyük hesap belgesi ${Math.round(maxSize / 1024)} KB (sınır 1 MB)`);
ok(undef === 0, 'kimliksiz alışkanlık yok');
console.log(`en uzun geçmiş: ${hist} gün`);

// 5) Bildirim abonelikleri (yalnızca özet)
console.log('\n== Bildirim abonelikleri (push) ==');
const ps = await db.collection('push').get();
const { okEndpoint } = await import('./core.mjs');
let on = 0, sub = 0, fresh = 0, noItems = 0, unk = 0;
const hosts = new Map();
for (const d of ps.docs) {
  const u = d.data();
  if (u.sub && u.sub.endpoint) { const h = okEndpoint(u.sub.endpoint) ? new URL(u.sub.endpoint).hostname : null; if (h) hosts.set(h, (hosts.get(h) || 0) + 1); else unk++; }
  if (u.on) on++;
  if (u.on && u.sub) sub++;
  if (ms(u.upd) > now - 24 * 3600e3) fresh++;
  if (u.on && !(u.items || []).length) noItems++;
}
console.log(`${ps.size} belge, ${on} açık, ${sub} abonelikli, son 24 saatte güncellenen ${fresh}, özeti boş ${noItems}`);
console.log(`bildirim servisleri: ${[...hosts].map(([h, n]) => h + ' ' + n).join(', ') || '-'}`);
ok(unk === 0, `bilinmeyen bildirim servisi: ${unk}`);

// 6) Gruplar ve gelen kutuları (yalnızca sayı)
console.log('\n== Gruplar ==');
const gs = await db.collection('groups').get();
let members = 0, empty = 0;
for (const g of gs.docs) { const n = (await g.ref.collection('members').count().get()).data().count; members += n; if (!n) empty++; }
console.log(`${gs.size} grup, ${members} üyelik, üyesiz ${empty}`);

// 7) Belge alanları: kuralların izin verdiği alan listeleri eski kayıtları dışarıda bırakmasın (yalnızca alan adı ve sayı)
console.log('\n== Belge alanları ==');
const keys = async (name, q) => {
  const c = new Map(); let odd = 0;
  for (const d of (await q.get()).docs) for (const k of Object.keys(d.data())) { if (/^[A-Za-z]{1,20}$/.test(k)) c.set(k, (c.get(k) || 0) + 1); else odd++; }
  console.log(`${name}: ${[...c].sort().map(([k, n]) => k + ' ' + n).join(', ')}${odd ? `; adı olağan dışı ${odd}` : ''}`);
};
await keys('groups', db.collection('groups'));
await keys('members', db.collectionGroup('members'));
await keys('push', db.collection('push'));
await keys('usernames', db.collection('usernames'));
// kullanıcı adı belgesi herkese açık: eski kayıtlarda kalan e-posta alanı silinir (uygulama da siler)
let mail = 0;
for (const d of (await db.collection('usernames').get()).docs) if ('email' in d.data()) { await d.ref.update({ email: FieldValue.delete() }); mail++; }
console.log(`kullanıcı adı belgelerinden silinen eski e-posta alanı: ${mail}`);
const lg = (await db.collection('logins').count().get()).data().count;
console.log(`eski giriş eşlemesi (logins): ${lg} belge (uygulama açılınca silinir)`);

console.log(`\n${bad ? bad + ' sorun' : 'Sorun yok'}.`);
process.exit(bad ? 1 : 0);
