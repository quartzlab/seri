// Geçici: "10 bardak su iç" grubunun simgesini tek damlaya (💧) çevirir. İşi bitince silinir.
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SA)) });
const db = getFirestore();
const qs = await db.collection('groups').where('name', '==', '10 bardak su iç').get();
let n = 0;
for (const d of qs.docs) {
  const e = d.data().emoji || '';
  console.log('grup', d.id.slice(0, 4) + '…', 'simge:', e);
  if (e !== '💧') { await d.ref.update({ emoji: '💧' }); n++; }
}
console.log(`${qs.size} grup bulundu, ${n} güncellendi.`);
process.exit(0);
