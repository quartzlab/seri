// Sağlık denetimi (GitHub Actions, "Denetim" iş akışı). Yalnızca sayı ve zaman yazdırır: kullanıcı kimliği, adı,
// alışkanlık adı gibi kişisel veri yazdırmaz. Firestore kullanımı (Cloud Monitoring), kurallar, Worker, belge özetleri.
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getSecurityRules } from 'firebase-admin/security-rules';
import { readFile } from 'node:fs/promises';

const sa = JSON.parse(process.env.FIREBASE_SA || 'null');
if (!sa) { console.log('FIREBASE_SA tanımlı değil.'); process.exit(1); }
const credential = cert(sa);
initializeApp({ credential });
const db = getFirestore(), P = sa.project_id, now = Date.now();
let bad = 0;
const ok = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) bad++; };
const ago = t => t ? `${Math.round((now - t) / 60e3)} dk önce` : 'yok';
const ms = v => v && v.toMillis ? v.toMillis() : typeof v === 'number' ? v : 0;
const ist = t => new Date(t).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

// 1) Firestore kullanımı: son 48 saat, saatlik okuma/yazma/silme (ücretsiz sınır: günde 50k okuma, 20k yazma, 20k silme)
console.log('\n== Firestore kullanımı (Cloud Monitoring) ==');
try {
  const { access_token } = await credential.getAccessToken();
  const series = async metric => {
    const q = new URLSearchParams({
      filter: `metric.type="firestore.googleapis.com/document/${metric}"`,
      'interval.startTime': new Date(now - 48 * 3600e3).toISOString(), 'interval.endTime': new Date(now).toISOString(),
      'aggregation.alignmentPeriod': '3600s', 'aggregation.perSeriesAligner': 'ALIGN_SUM', 'aggregation.crossSeriesReducer': 'REDUCE_SUM',
    });
    const r = await fetch(`https://monitoring.googleapis.com/v3/projects/${P}/timeSeries?${q}`, { headers: { authorization: 'Bearer ' + access_token } });
    const j = await r.json();
    if (!r.ok) throw new Error(`${r.status} ${(j.error && j.error.message) || ''}`);
    const out = {};
    for (const s of j.timeSeries || []) for (const p of s.points || []) {
      const t = Date.parse(p.interval.endTime), v = +(p.value.int64Value || p.value.doubleValue || 0);
      out[t] = (out[t] || 0) + v;
    }
    return out;
  };
  const [rd, wr, dl] = await Promise.all(['read_count', 'write_count', 'delete_count'].map(series));
  const hours = [...new Set([...Object.keys(rd), ...Object.keys(wr), ...Object.keys(dl)])].map(Number).sort((a, b) => a - b);
  console.log('saat (İstanbul)   okuma  yazma  silme');
  for (const t of hours) console.log(`${ist(t)}  ${String(rd[t] || 0).padStart(6)} ${String(wr[t] || 0).padStart(6)} ${String(dl[t] || 0).padStart(6)}`);
  const sum = (o, from) => Object.entries(o).filter(([t]) => +t > from).reduce((a, [, v]) => a + v, 0);
  const d24 = now - 24 * 3600e3;
  const [r24, w24, x24] = [sum(rd, d24), sum(wr, d24), sum(dl, d24)];
  console.log(`son 24 saat: ${r24} okuma, ${w24} yazma, ${x24} silme`);
  ok(r24 < 40000 && w24 < 16000 && x24 < 16000, 'son 24 saat ücretsiz sınırın %80\'inin altında');
  const peak = Math.max(0, ...hours.map(t => wr[t] || 0));
  ok(peak < 2000, `en yoğun saatte ${peak} yazma (döngü olsaydı saatte binlerce olurdu)`);
} catch (e) { ok(false, 'kullanım okunamadı: ' + e.message); }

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
ok(meta.wk && now - meta.wk < 5 * 60e3, `Worker son çalışma: ${ago(meta.wk)}`);
ok(!!meta.vapidPublic, 'VAPID açık anahtarı var');
ok((await db.doc('secret/vapid').get()).exists, 'VAPID özel anahtarı var');

// 4) Hesap belgeleri (yalnızca özet)
console.log('\n== Hesaplar (users) ==');
const us = await db.collection('users').get();
let withMt = 0, newCode = 0, maxSize = 0, act24 = 0, undef = 0, habits = 0, hist = 0;
for (const d of us.docs) {
  const u = d.data(), hs = u.habits || [];
  habits += hs.length;
  if (hs.some(h => h.mt)) withMt++;
  if (ms(u.seen) > now - 24 * 3600e3) act24++;
  if (ms(u.updated) > now - 24 * 3600e3) newCode += hs.some(h => h.mt) ? 1 : 0;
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
let on = 0, sub = 0, fresh = 0, noItems = 0;
for (const d of ps.docs) {
  const u = d.data();
  if (u.on) on++;
  if (u.on && u.sub) sub++;
  if (ms(u.upd) > now - 24 * 3600e3) fresh++;
  if (u.on && !(u.items || []).length) noItems++;
}
console.log(`${ps.size} belge, ${on} açık, ${sub} abonelikli, son 24 saatte güncellenen ${fresh}, özeti boş ${noItems}`);

// 6) Gruplar ve gelen kutuları (yalnızca sayı)
console.log('\n== Gruplar ==');
const gs = await db.collection('groups').get();
let members = 0, empty = 0;
for (const g of gs.docs) { const n = (await g.ref.collection('members').count().get()).data().count; members += n; if (!n) empty++; }
console.log(`${gs.size} grup, ${members} üyelik, üyesiz ${empty}`);

console.log(`\n${bad ? bad + ' sorun' : 'Sorun yok'}.`);
process.exit(bad ? 1 : 0);
