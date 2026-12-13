// Seri bildirim mantığı (ortam bağımsız). Çalıştıranlar: push/send.mjs (Node, firebase-admin) ve
// worker/index.mjs (Cloudflare Worker, Firestore REST). db: Firestore benzeri arayüz (collection/doc/get/update/set),
// sender(sub, msg) → 'ok' | 'gone' | 'err', del: alan silme işareti.
let db, send, DEL;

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

async function inbox(uid, u, day, group, out, upd) {
  const sent = u.sent || {};
  if (u.social === false) { if (typeof sent.ib === 'number') upd['sent.ib'] = Date.now(); return; } // kapalıyken gelenler sonradan bildirilmesin
  const base = typeof sent.ib === 'number' ? sent.ib : null;
  if (base === null) { upd['sent.ib'] = Date.now(); return; }
  const qs = await db.collection(`inbox/${uid}/items`).where('at', '>', new Date(base)).get();
  // aynı gönderenden aynı tür (ör. silip yeniden gönderilen istek) 12 saatte bir bildirilir
  const now = Date.now(), seen = {};
  for (const [k, v] of Object.entries(sent.it && typeof sent.it === 'object' ? sent.it : {})) if (typeof v === 'number' && now - v < 864e5) seen[k] = v;
  let max = base, ch = false;
  for (const it of qs.docs.map(x => x.data()).filter(x => x.at).sort((a, b) => a.at.toMillis() - b.at.toMillis())) {
    const m = await inboxMsg(it, uid, day, group);
    if (m && !(now - (seen[m.tag] || 0) < 12 * 3600e3)) { out.push(m); seen[m.tag] = now; ch = true; }
    max = Math.max(max, it.at.toMillis());
  }
  if (max > base) upd['sent.ib'] = max;
  if (ch || Object.keys(seen).length !== Object.keys(sent.it || {}).length) upd['sent.it'] = seen;
}
// abonelik adresi istemciden gelir: yalnızca bilinen bildirim servislerine gönderilir
const PUSH_HOST = /^(fcm\.googleapis\.com|android\.googleapis\.com|(updates\.)?push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/;
export const okEndpoint = e => { try { const x = new URL(e); return x.protocol === 'https:' && !x.port && !x.username && !x.password && PUSH_HOST.test(x.hostname); } catch (er) { return false; } };
async function deliver(d, u, out, upd) {
  let n = 0;
  if (out.length && !okEndpoint(u.sub && u.sub.endpoint)) { console.error('bilinmeyen bildirim servisi, gönderilmedi'); out = []; }
  for (const m of out) {
    const r = await send(u.sub, { ...m, url: './' });
    if (r === 'gone') { upd.sub = DEL; break; }
    if (r === 'ok') n++;
  }
  if (Object.keys(upd).length) await d.ref.update(upd);
  return n;
}
// Uygulama gelen kutusuna yazınca çağırır: yalnızca o kullanıcının yeni öğeleri, anında.
export async function inboxFor(database, uid, sender, del) {
  db = database; send = sender; DEL = del;
  const d = await db.doc(`push/${uid}`).get();
  if (!d.exists) return 0;
  const u = d.data();
  if (!u.on || !u.sub) return 0;
  const out = [], upd = {};
  await inbox(uid, u, local(u.tz).day, groups(), out, upd);
  return deliver(d, u, out, upd);
}
export async function main(database, sender, del) {
  db = database; send = sender; DEL = del;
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
    // gelen kutusu: arkadaşlık isteği, kabul, seri daveti, hatırlatma. İlk karşılaşmada eskiler için bildirim atılmaz.
    await inbox(uid, u, day, group, out, upd);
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
    n += await deliver(d, u, out, upd);
  }
  console.log(`${qs.size} abone, ${n} bildirim gönderildi.`);
  try { await db.doc('meta/push').set({ ran: Date.now() }, { merge: true }); } catch (e) { /* izleme kaydı yazılamadı */ }
}
