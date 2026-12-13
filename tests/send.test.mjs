// Bildirim göndericisi (push/send.mjs): sahte veritabanı ve sabit saatle hangi bildirimin ne zaman gittiği.
// Gerekli: push klasöründe npm install.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const RealDate = Date;
const at = iso => { const t = new RealDate(iso).getTime(); globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [t])); } static now() { return t; } }; };
const { main } = await import('../push/send.mjs');

function setup(items, extra = {}) {
  const data = { on: true, sub: { endpoint: 'https://web.push.apple.com/x' }, tz: 'Europe/Istanbul', time: '21:00', morning: false, social: false, items, sent: { ib: 0 }, ...extra };
  const db = {
    collection: p => p === 'push'
      ? { get: async () => ({ size: 1, docs: [{ id: 'u1', data: () => data, ref: { update: async u => { for (const [k, v] of Object.entries(u)) if (k.startsWith('sent.')) data.sent[k.slice(5)] = v; } } }] }) }
      : { get: async () => ({ docs: [] }) },
    doc: () => ({ get: async () => ({ exists: false }) }),
  };
  const run = async time => {
    at(`2026-12-09T${time}:00+03:00`);
    const out = [];
    const log = console.log; console.log = () => {};
    try { await main(db, async (_s, m) => { out.push(m.title + ' | ' + m.body); return 'ok'; }); } finally { console.log = log; globalThis.Date = RealDate; }
    return out;
  };
  return { run, data };
}

test('toplu günlük hatırlatma seçilen saatte bir kez', async () => {
  const { run } = setup([{ id: 'a', n: 'Kitap', k: 'd', f: '2026-12-09', l: '2026-12-08', s: 3 }, { id: 'b', n: 'Su', k: 'd', f: '2026-12-09', l: '2026-12-08', s: 1 }]);
  assert.deepEqual(await run('20:59'), []);
  const o = await run('21:00');
  assert.equal(o.length, 1); assert.match(o[0], /Bugün 2 alışkanlık bekliyor/);
  assert.deepEqual(await run('21:05'), []);
});

test('yapılmış alışkanlık hatırlatılmaz', async () => {
  const { run } = setup([{ id: 'a', n: 'Kitap', k: 'd', f: '2026-12-09', l: '2026-12-09', s: 3 }]);
  assert.deepEqual(await run('21:00'), []);
});

test('alışkanlık saati: kendi saatinde, toplu hatırlatmaya girmez', async () => {
  const { run } = setup([{ id: 'a', n: 'Kitap', k: 'd', f: '2026-12-09', l: '2026-12-08', s: 3, rt: '18:00' }]);
  const o = await run('18:01');
  assert.equal(o.length, 1); assert.match(o[0], /^Kitap \| 3 günlük serin/);
  assert.deepEqual(await run('21:00'), []);
});

test('adım dozları: saati gelen yapılmamış doz bir kez', async () => {
  const items = [{ id: 'h', n: 'İlaçlar', k: 'd', f: '2026-12-09', l: '2026-12-08', s: 5, sdd: '2026-12-09',
    st: [{ id: 'a', n: 'Antibiyotik', k: 3, t: ['08:00', '16:00', '22:00'], c: 0 }, { id: 'b', n: 'Vitamin', k: 1, t: ['09:00'], c: 1 }] }];
  const { run } = setup(items, { time: '23:59' });
  assert.deepEqual(await run('07:59'), []);
  assert.deepEqual(await run('08:01'), ['İlaçlar · Antibiyotik | 1. doz zamanı (08:00). Bugün 0/3.']);
  assert.deepEqual(await run('09:30'), [], 'vitamin yapılmış, antibiyotik zaten bildirildi');
  items[0].st[0].c = 2;
  assert.deepEqual(await run('16:05'), [], 'erken alınan doz bildirilmez');
  assert.deepEqual(await run('22:00'), ['İlaçlar · Antibiyotik | 3. doz zamanı (22:00). Bugün 2/3.']);
});

test('grupta hatırlatma: bugün yapılmadıysa bildirilir', async () => {
  const { data } = setup([], { social: true });
  let done = null;
  const at0 = { toMillis: () => new RealDate('2026-12-09T10:00:00+03:00').getTime() };
  const items = [{ type: 'nudge', gid: 'g1', gname: 'Koşu', gemoji: '🏃', from: 'u2', fromName: 'ayse', at: at0 }];
  // sahte veritabanına gelen kutusu ve grup ekle
  const mk = () => ({
    collection: p => p === 'push'
      ? { get: async () => ({ size: 1, docs: [{ id: 'u1', data: () => data, ref: { update: async u => { for (const [k, v] of Object.entries(u)) if (k.startsWith('sent.')) data.sent[k.slice(5)] = v; } } }] }) }
      : p.startsWith('inbox/') ? { where: (_f, _o, d) => ({ get: async () => ({ docs: items.filter(i => i.at.toMillis() > d.getTime()).map(i => ({ data: () => i })) }) }) }
      : { get: async () => ({ docs: [{ id: 'u1', data: () => ({ nick: 'murat', lastDate: done }) }] }) },
    doc: () => ({ get: async () => ({ exists: true, data: () => ({ name: 'Koşu' }) }) }),
  });
  const go = async () => {
    at('2026-12-09T10:05:00+03:00');
    const out = []; const log = console.log; console.log = () => {};
    try { await main(mk(), async (_s, m) => { out.push(m.title + ' | ' + m.body); return 'ok'; }); } finally { console.log = log; globalThis.Date = RealDate; }
    return out;
  };
  assert.deepEqual(await go(), ['🏃 Koşu | ayse hatırlattı: bugün seni bekliyor.']);
  assert.deepEqual(await go(), [], 'bir kez');
  data.sent.ib = 0; done = '2026-12-09';
  assert.deepEqual(await go(), [], 'yapılmışsa bildirilmez');
});

test('gelen kutusu anında: yeni öğeler bir kez, kapalıysa gönderilmez', async () => {
  const { inboxFor } = await import('../push/send.mjs');
  const data = { on: true, sub: { endpoint: 'https://web.push.apple.com/x' }, tz: 'Europe/Istanbul', social: true, sent: { ib: 1000 } };
  const items = [];
  const db = {
    doc: p => p === 'push/u1'
      ? { get: async () => ({ exists: true, data: () => data, ref: { update: async u => { for (const [k, v] of Object.entries(u)) if (k.startsWith('sent.')) data.sent[k.slice(5)] = v; } } }) }
      : { get: async () => ({ exists: false }) },
    collection: () => ({ where: (_f, _o, d) => ({ get: async () => ({ docs: items.filter(i => i.at.toMillis() > d.getTime()).map(i => ({ data: () => i })) }) }) }),
  };
  const out = [], snd = async (_s, m) => { out.push(m.title + ' | ' + m.body); return 'ok'; };
  const it = (ms, o) => ({ type: 'friend', from: 'u2', fromName: 'ayse', at: { toMillis: () => ms }, ...o });
  items.push(it(500), it(2000));
  assert.equal(await inboxFor(db, 'u1', snd), 1);
  assert.deepEqual(out, ['Arkadaşlık isteği | ayse seni arkadaş olarak eklemek istiyor.']);
  assert.equal(data.sent.ib, 2000);
  assert.equal(await inboxFor(db, 'u1', snd), 0, 'aynı öğe tekrar gitmez');
  data.social = false; items.push(it(3000));
  assert.equal(await inboxFor(db, 'u1', snd), 0, 'sosyal bildirimler kapalı');
  assert.equal(out.length, 1);
});
