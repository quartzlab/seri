// Seri bildirim gönderici. Firebase Cloud Functions (functions/index.js) dakikada bir main()'i,
// gelen kutusuna yazılınca inboxNow()'u çalıştırır; komut satırından da çalışır (node send.mjs).
// push/{uid} belgelerini okur, kullanıcının saat dilimine göre zamanı gelen bildirimleri yollar.
// VAPID anahtarları ilk çalışmada üretilir: özel anahtar secret/vapid (istemciye kapalı),
// açık anahtar meta/push (istemci okur) belgesinde durur.
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getSecurityRules } from 'firebase-admin/security-rules';
import { readFile } from 'node:fs/promises';
import * as webpush from 'web-push';

let db, vkey = null;

async function vapid() {
  if (vkey) return;
  const ref = db.doc('secret/vapid');
  let s = await ref.get();
  let k = s.exists ? s.data() : null;
  if (!k) {
    k = webpush.generateVAPIDKeys();
    await ref.set(k);
    console.log('Yeni VAPID anahtarları üretildi.');
  }
  const m = await db.doc('meta/push').get();
  if (!m.exists || m.data().vapidPublic !== k.publicKey) await db.doc('meta/push').set({ vapidPublic: k.publicKey }, { merge: true });
  webpush.setVapidDetails('https://quartzlab.github.io/seri/', k.publicKey, k.privateKey);
  vkey = k;
}
const groups = () => {
  const cache = new Map();
  return async gid => {
    if (!cache.has(gid)) {
      const [g, ms] = await Promise.all([db.doc(`groups/${gid}`).get(), db.collection(`groups/${gid}/members`).get()]);
      cache.set(gid, g.exists ? { doc: g.data(), members: Object.fromEntries(ms.docs.map(d => [d.id, d.data()])) } : null);
    }
    return cache.get(gid);
  };
};
// gelen kutusu öğesinin bildirimi (yoksa null)
async function inboxMsg(it, uid, day, group) {
  const who = it.fromName || 'Biri';
  if (it.type === 'friend') return { title: 'Arkadaşlık isteği', body: `${who} seni arkadaş olarak eklemek istiyor.`, tag: 'f_' + it.from };
  if (it.type === 'accept') return { title: 'Yeni arkadaş', body: `${who} arkadaşlık isteğini kabul etti.`, tag: 'a_' + it.from };
  if (it.type === 'group') return { title: 'Seri daveti', body: it.gname ? `${who} seni “${it.gemoji ? it.gemoji + ' ' : ''}${it.gname}” serisine davet etti.` : `${who} seni bir seriye davet etti.`, tag: 'g_' + it.gid };
  if (it.type === 'nudge') {
    const g = await group(it.gid), m = g && g.members[uid];
    if (m && m.lastDate !== day) return { title: `${it.gemoji ? it.gemoji + ' ' : ''}${it.gname || 'Seri'}`, body: `${who} hatırlattı: bugün seni bekliyor.`, tag: 'n_' + it.gid };
  }
  return null;
}

const dnum = k => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
const wday = k => ((dnum(k) + 4) % 7 + 7) % 7;
function local(tz) {
  let p;
  try {
    p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz || 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date()).map(x => [x.type, x.value]));
  } catch (e) { return local('Europe/Istanbul'); }
  return { day: `${p.year}-${p.month}-${p.day}`, hm: `${p.hour}:${p.minute}` };
}
const names = ns => ns.length > 1 ? `${ns.slice(0, -1).join(', ')} ve ${ns.at(-1)}` : ns.join('');
const addD = (k, n) => new Date((dnum(k) + n) * 864e5).toISOString().slice(0, 10);
// uygulama açılmadıysa kayıttaki seri bayat olabilir: arada kaçırılan gün varsa 0 say
function liveStreak(i, day) {
  if (!(i.s > 0) || !i.l) return 0;
  if (i.k === 'd') return i.l >= addD(day, -1) ? i.s : 0;
  if (i.k === 'i') return day <= i.f ? i.s : 0;
  for (let d = addD(i.l, 1); d < day; d = addD(d, 1)) if ((i.d || []).includes(wday(d))) return 0;
  return i.s;
}
const unit = i => (i.k === 'i' || i.k === 's' ? 'seanslık' : 'günlük');
// "a, b, c ve 2 tane daha" / "a, b ve c"
const list = a => a.length > 3 ? `${a.slice(0, 3).join(', ')} ve ${a.length - 3} tane daha` : names(a);

let send = async function (sub, msg) {
  try { await webpush.sendNotification(sub, JSON.stringify(msg), { TTL: 6 * 3600 }); return 'ok'; }
  catch (e) {
    if (e.statusCode === 404 || e.statusCode === 410) return 'gone';
    console.error('gönderilemedi', e.statusCode, e.body);
    return 'err';
  }
};

export async function main(database, sender) {
  db = database;
  if (sender) send = sender; else await vapid();
  const qs = await db.collection('push').get();
  const group = groups();
  let n = 0;
  for (const d of qs.docs) {
    const u = d.data(), uid = d.id;
    if (!u.on || !u.sub) continue;
    const { day, hm } = local(u.tz);
    const sent = u.sent || {}, upd = {};
    const items = (u.items || []).filter(i => !i.m);
    const pending = items.filter(i => i.l !== day && day >= (i.f || '0') && (i.k !== 's' || (i.d || []).includes(wday(day))));
    const out = [];
    // kendi hatırlatma saati olanlar (rt) toplu hatırlatmaya ve sabah hatırlatmasına girmez
    const general = pending.filter(i => !i.rt);
    for (const i of pending.filter(i => i.rt && i.id)) {
      const key = `${day} ${i.rt}`;
      if (hm >= i.rt && sent['r_' + i.id] !== key) {
        const st = liveStreak(i, day);
        out.push({ title: i.n, body: st > 0 ? `${st} ${unit(i)} serin bugün işaretlenmeyi bekliyor.` : 'Bugün henüz işaretlemedin.', tag: 'r_' + i.id });
        upd['sent.r_' + i.id] = key;
      }
    }
    // adım dozları: saati gelmiş, işaretlenmemiş en son doz bildirilir (adım başına gün içinde doz başına bir kez)
    for (const i of pending.filter(i => i.st && i.id)) {
      for (const x of i.st) {
        const c = i.sdd === day ? (x.c || 0) : 0, k = x.k || 1;
        let j = -1;
        for (let q = 0; q < k; q++) if ((x.t || [])[q] && hm >= x.t[q]) j = q;
        if (j < c) continue;
        const key = `${day} ${j} ${x.t[j]}`, sk = `s_${i.id}_${x.id}`;
        if (sent[sk] === key) continue;
        out.push({ title: `${i.n} · ${x.n}`, body: k > 1 ? `${j + 1}. doz zamanı (${x.t[j]}). Bugün ${c}/${k}.` : `Zamanı geldi (${x.t[j]}).`, tag: sk });
        upd['sent.' + sk] = key;
      }
    }
    console.log(`abone ${uid.slice(0, 4)}…: saat ${hm} (${u.tz}), hatırlatma ${u.remind === false ? 'kapalı' : u.time}, bekleyen ${pending.length}/${items.length}, son gönderim ${sent.remind || '-'}`);

    // gün + saat birlikte tutulur: kullanıcı saati değiştirirse aynı gün yeni saatte yine gönderilir
    const rkey = `${day} ${u.time || '21:00'}`;
    if (u.remind !== false && hm >= (u.time || '21:00') && sent.remind !== rkey && general.length) {
      const p0 = general[0];
      out.push(general.length === 1
        ? { title: p0.n, body: liveStreak(p0, day) > 0 ? `${liveStreak(p0, day)} ${unit(p0)} serin bugün işaretlenmeyi bekliyor.` : 'Bugün henüz işaretlemedin.', tag: 'remind' }
        : { title: `Bugün ${general.length} alışkanlık bekliyor`, body: list(general.map(i => i.n)), tag: 'remind' });
      upd['sent.remind'] = rkey;
    }
    if (u.morning !== false && hm >= '09:00' && hm < '12:00' && sent.morning !== day) {
      const last = general.filter(i => (i.k === 'i' && i.f === day) || i.k === 's');
      if (last.length) {
        out.push(last.length === 1
          ? { title: `${last[0].n} · ${last[0].k === 's' ? 'bugün' : 'son gün'}`, body: 'Seriyi sürdürmek için bugün yap.', tag: 'morning' }
          : { title: `Bugün ${last.length} seans var`, body: list(last.map(i => i.n)), tag: 'morning' });
        upd['sent.morning'] = day;
      }
    }
    // gelen kutusu: arkadaşlık isteği, kabul, seri daveti. İlk karşılaşmada eskiler için bildirim atılmaz.
    if (u.social !== false) {
      const base = typeof sent.ib === 'number' ? sent.ib : null;
      if (base === null) upd['sent.ib'] = Date.now();
      else {
        const qs = await db.collection(`inbox/${uid}/items`).where('at', '>', new Date(base)).get();
        let max = base;
        for (const it of qs.docs.map(x => x.data()).sort((a, b) => a.at.toMillis() - b.at.toMillis())) {
          const m = await inboxMsg(it, uid, day, group);
          if (m) out.push(m);
          max = Math.max(max, it.at.toMillis());
        }
        if (max > base) upd['sent.ib'] = max;
      }
    } else if (typeof sent.ib === 'number') upd['sent.ib'] = Date.now(); // kapalıyken gelenler sonradan bildirilmesin
    for (const i of items.filter(i => i.g && i.sh)) {
      const g = await group(i.g);
      if (!g || !g.members[uid]) continue;
      const my = g.members[uid], others = Object.entries(g.members).filter(([k]) => k !== uid).map(([, m]) => m);
      if (!others.length) continue;
      if (u.wait !== false && my.lastDate !== day && others.every(m => m.lastDate === day) && sent['w_' + i.g] !== day) {
        out.push({ title: i.n, body: `${names(others.map(m => m.nick))} yaptı. Gün yalnızca seni bekliyor.`, tag: 'w_' + i.g });
        upd['sent.w_' + i.g] = day;
      }
      if (u.all !== false && g.doc.lastDate === day && sent['a_' + i.g] !== day) {
        out.push({ title: g.doc.streak ? `${i.n} · ${g.doc.streak}. gün` : i.n, body: 'Herkes tamamladı, ortak seri sürüyor.', tag: 'a_' + i.g });
        upd['sent.a_' + i.g] = day;
      }
    }
    for (const m of out) {
      const r = await send(u.sub, { ...m, url: './' });
      if (r === 'gone') { upd.sub = FieldValue.delete(); break; }
      if (r === 'ok') n++;
    }
    if (Object.keys(upd).length) await d.ref.update(upd);
  }
  console.log(`${qs.size} abone, ${n} bildirim gönderildi.`);
  try { await db.doc('meta/push').set({ ran: Date.now() }, { merge: true }); } catch (e) { /* izleme kaydı yazılamadı */ }
}
// Gelen kutusuna yazılınca anında: yalnızca o öğe, dakikalık turla aynı sent.ib işaretini kullanır (iki kez gitmez).
export async function inboxNow(database, uid, it, sender) {
  db = database;
  if (sender) send = sender; else await vapid();
  if (!it || !it.at || typeof it.at.toMillis !== 'function') return;
  const ref = db.doc(`push/${uid}`);
  const s = await ref.get();
  if (!s.exists) return;
  const u = s.data(), sent = u.sent || {}, at = it.at.toMillis();
  if (!u.on || !u.sub || u.social === false || typeof sent.ib !== 'number' || at <= sent.ib) return;
  const m = await inboxMsg(it, uid, local(u.tz).day, groups());
  const upd = { 'sent.ib': at };
  if (m) {
    const r = await send(u.sub, { ...m, url: './' });
    if (r === 'gone') upd.sub = FieldValue.delete();
  }
  await ref.update(upd);
}
// Depodaki firestore.rules Firebase'dekinden farklıysa yayınla (konsola girmeye gerek kalmasın)
async function syncRules() {
  try {
    const src = await readFile(new URL('../firestore.rules', import.meta.url), 'utf8');
    const sr = getSecurityRules();
    const cur = await sr.getFirestoreRuleset().catch(() => null);
    const now = cur && cur.source && cur.source[0] ? cur.source[0].content : '';
    if (now.trim() === src.trim()) return;
    await sr.releaseFirestoreRulesetFromSource(src);
    console.log('Firestore kuralları güncellendi.');
  } catch (e) { console.error('Kurallar yayınlanamadı:', e.message); }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const sa = JSON.parse(process.env.FIREBASE_SA || 'null');
  if (!sa) { console.log('FIREBASE_SA tanımlı değil, çıkılıyor.'); process.exit(0); }
  initializeApp({ credential: cert(sa) });
  syncRules().then(() => main(getFirestore())).then(() => process.exit(0), e => { console.error(e); process.exit(1); });
}
