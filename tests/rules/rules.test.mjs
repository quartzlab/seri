import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
// Firestore kuralları, gerçek Firestore öykünücüsünde. Çalıştırma: cd tests/rules && npm install && npm test
// (Java gerekir; öykünücüyü firebase-tools indirir.) GitHub'da "Testler" iş akışında ayrı iş olarak çalışır.
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc, updateDoc, getDoc, deleteDoc, serverTimestamp, runTransaction, deleteField } from 'firebase/firestore';

let env;
const T = '2026-12-10', G = 'GrupAbc123';
before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-seri', firestore: { rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8085 } });
  await env.withSecurityRulesDisabled(async c => {
    const db = c.firestore();
    await setDoc(doc(db, 'usernames/murat'), { uid: 'A' });
    await setDoc(doc(db, 'usernames/ayse'), { uid: 'B', email: 'eski@ornek.com' });
    await setDoc(doc(db, 'logins/' + 'a'.repeat(64)), { uid: 'A', email: 'eski@ornek.com' });
    await setDoc(doc(db, `groups/${G}`), { name: 'Koşu', emoji: '🏃', color: '#30D158', mode: 'shared', createdBy: 'A', created: T, stageIdx: 0, progress: 0, lastDate: null, streak: 0, best: 0, breaks: 0, mastered: false });
    for (const u of ['A', 'B']) await setDoc(doc(db, `groups/${G}/members/${u}`), { nick: u, joined: T, stageIdx: 0, progress: 0, streak: 0, best: 0, total: 0, breaks: 0, history: [], lastDate: null, mastered: false });
  });
});
after(() => env.cleanup());
const as = u => env.authenticatedContext(u).firestore();
const mem = (o = {}) => ({ nick: 'A', joined: T, stageIdx: 0, progress: 0, streak: 0, best: 0, total: 0, breaks: 0, history: [], lastDate: null, mastered: false, ...o });

test('uygulamanın kendi yazımları geçer', async () => {
  const a = as('A'), b = as('B'), x = as('X');
  // grup kurma (createGroup)
  await assertSucceeds(setDoc(doc(x, 'groups/YeniGrup12'), { name: 'Su', emoji: '💧', color: '#0A84FF', mode: 'solo', createdBy: 'X', created: T, stageIdx: 0, progress: 0, lastDate: null, streak: 0, best: 0, breaks: 0, mastered: false, seen: serverTimestamp() }));
  await assertSucceeds(setDoc(doc(x, 'groups/YeniGrup12/members/X'), { ...mem({ nick: 'x' }), seen: serverTimestamp() }));
  // işaretleme (checkGroup), geri alma, gün denetimi, touch
  await assertSucceeds(updateDoc(doc(a, `groups/${G}/members/A`), { lastDate: T, streak: 1, best: 1, total: 1, history: [T], seen: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(a, `groups/${G}/members/A`), { streak: 0 }));
  await assertSucceeds(updateDoc(doc(a, `groups/${G}`), { seen: serverTimestamp() }));
  // ortak seri ilerlemesi (advanceShared)
  await assertSucceeds(runTransaction(a, async tx => { await tx.get(doc(a, `groups/${G}`)); tx.update(doc(a, `groups/${G}`), { lastDate: T, streak: 1, best: 1, stageIdx: 0, progress: 1 }); }));
  // arkadaşlık isteği, kabul, davet, hatırlatma
  await assertSucceeds(setDoc(doc(a, 'inbox/B/items/f_A'), { type: 'friend', from: 'A', fromName: 'murat', at: serverTimestamp() }));
  await assertSucceeds(setDoc(doc(b, 'inbox/A/items/a_B'), { type: 'accept', from: 'B', fromName: 'ayse', at: serverTimestamp() }));
  await assertSucceeds(setDoc(doc(a, `inbox/B/items/g_${G}_A`), { type: 'group', gid: G, gname: 'Koşu', gemoji: '🏃', gcolor: '#30D158', from: 'A', fromName: 'murat', at: serverTimestamp() }));
  await assertSucceeds(setDoc(doc(a, `inbox/B/items/n_${G}_A`), { type: 'nudge', gid: G, gname: 'Koşu', gemoji: '🏃', from: 'A', fromName: 'A', at: serverTimestamp() }));
  await assertSucceeds(deleteDoc(doc(b, 'inbox/B/items/f_A')));
  // kayıt, günlük görülme, eski e-posta alanı ve eski giriş eşlemesinin silinmesi
  await assertSucceeds(setDoc(doc(x, 'usernames/yeni_ad'), { uid: 'X', seen: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(b, 'usernames/ayse'), { seen: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(b, 'usernames/ayse'), { email: deleteField() }));
  await assertSucceeds(getDoc(doc(x, 'usernames/murat')));
  await assertSucceeds(deleteDoc(doc(a, 'logins/' + 'a'.repeat(64))));
  // bildirim ayarları (notifSync), özet güncellemesi, kapatma
  const items = [{ id: 'h1', n: 'Kitap', e: '📘', l: null, s: 0, k: 'd', f: '0' }, { id: G, n: 'Koşu', e: '🏃', l: T, s: 2, k: 'd', g: G, sh: true, f: T }];
  await assertSucceeds(setDoc(doc(a, 'push/A'), { on: true, remind: true, time: '21:00', morning: true, wait: true, all: true, social: true, tz: 'Europe/Istanbul', items, upd: serverTimestamp(), sub: { endpoint: 'https://web.push.apple.com/x', keys: { p256dh: 'k', auth: 'a' } } }, { merge: true }));
  await assertSucceeds(updateDoc(doc(a, 'push/A'), { items, upd: serverTimestamp() }));
  await assertSucceeds(deleteDoc(doc(a, 'push/A')));
  // kimlik yenilenince üyeliği taşıma (reclaim)
  await assertSucceeds(setDoc(doc(x, `groups/${G}/members/X`), { ...mem({ nick: 'x' }), prev: 'Y' }));
});

test('saldırılar reddedilir', async () => {
  const a = as('A'), x = as('X');
  const bad = '"><img src=x onerror=alert(1)>';
  await assertFails(setDoc(doc(x, 'groups/KotuGrup12'), { name: 'K', emoji: '💧', color: '#fff' + bad, mode: 'solo', createdBy: 'X', created: T, stageIdx: 0, progress: 0, lastDate: null, streak: 0, best: 0, breaks: 0, mastered: false }));
  await assertFails(updateDoc(doc(a, `groups/${G}/members/A`), { total: bad }));
  await assertFails(updateDoc(doc(a, `groups/${G}/members/A`), { streak: 'çok' }));
  await assertFails(updateDoc(doc(a, `groups/${G}/members/A`), { lastDate: bad }));
  await assertFails(updateDoc(doc(a, `groups/${G}`), { streak: bad }));
  await assertFails(updateDoc(doc(a, `groups/${G}`), { color: '#000000' }));
  // başkası adına istek, sahte kabul, sahte zaman, renk, kimlik
  await assertFails(setDoc(doc(x, 'inbox/B/items/f_X'), { type: 'friend', from: 'X', fromName: 'murat', at: serverTimestamp() }));
  await assertFails(setDoc(doc(x, 'inbox/A/items/a_X'), { type: 'accept', from: 'X', fromName: 'murat', at: serverTimestamp() }));
  await assertFails(setDoc(doc(a, 'inbox/B/items/f_A'), { type: 'friend', from: 'A', fromName: 'murat', at: new Date(2030, 0, 1) }));
  await assertFails(setDoc(doc(a, 'inbox/B/items/baska'), { type: 'friend', from: 'A', fromName: 'murat', at: serverTimestamp() }));
  await assertFails(setDoc(doc(a, `inbox/B/items/g_${G}_A`), { type: 'group', gid: G, gname: 'K', gemoji: '🏃', gcolor: 'red' + bad, from: 'A', fromName: 'murat', at: serverTimestamp() }));
  await assertFails(setDoc(doc(x, `inbox/B/items/g_${G}_X`), { type: 'group', gid: G, gname: 'K', gemoji: '🏃', gcolor: '#30D158', from: 'X', fromName: 'x', at: serverTimestamp() }));
  // başkasının verisi okunamaz
  await assertFails(getDoc(doc(x, 'users/A')));
  await assertFails(getDoc(doc(x, 'push/A')));
  await assertFails(getDoc(doc(x, 'secret/vapid')));
  await assertFails(getDoc(doc(x, 'inbox/A/items/a_B')));
  // sunucunun her dakika okuduğu belgelere fazladan alan ya da aşırı büyük özet yazılamaz
  await assertFails(setDoc(doc(x, 'groups/CopGrup123'), { name: 'K', emoji: '💧', color: '#0A84FF', mode: 'solo', createdBy: 'X', created: T, stageIdx: 0, progress: 0, lastDate: null, streak: 0, best: 0, breaks: 0, mastered: false, cop: 'x'.repeat(1000) }));
  await assertFails(updateDoc(doc(a, `groups/${G}/members/A`), { cop: 'x' }));
  await assertFails(setDoc(doc(x, 'push/X'), { on: true, cop: 'x' }));
  await assertFails(setDoc(doc(x, 'push/X'), { on: true, items: Array.from({ length: 201 }, (_, i) => ({ id: 'h' + i })) }));
  await assertFails(setDoc(doc(x, 'push/A'), { on: true }));
  // giriş eşlemesiyle şifre denenemez, kullanıcı adı belgesine başka bilgi yazılamaz
  await assertFails(getDoc(doc(x, 'logins/' + 'b'.repeat(64))));
  await assertFails(setDoc(doc(x, 'logins/' + 'c'.repeat(64)), { uid: 'X', email: 'x@users.seri.app' }));
  await assertFails(setDoc(doc(x, 'usernames/kotu_ad'), { uid: 'X', email: 'x@ornek.com' }));
  await assertFails(updateDoc(doc(a, 'usernames/murat'), { email: 'x@ornek.com' }));
  await assertFails(updateDoc(doc(x, 'usernames/murat'), { uid: 'X' }));
});
