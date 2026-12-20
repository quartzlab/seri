// Uygulamanın ana akışları: gerçek tarayıcıda, Firebase ağı kapalı, tarih sabit (Perşembe 10 Aralık 2026 10:00, İstanbul).
// Çalıştırma: node --test tests/
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

const URL_ = 'file://' + fileURLToPath(new URL('../index.html', import.meta.url));
const NOW = new Date('2026-12-10T10:00:00+03:00');
const T = '2026-12-10', Y = '2026-12-09';
const ago = n => { const d = new Date(Date.UTC(2026, 11, 10 - n)); return d.toISOString().slice(0, 10); };

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser.close(); });

const H = (o = {}) => ({ id: 'h' + Math.random().toString(36).slice(2, 7), name: 'Kitap', emoji: '📚', color: '#30D158', created: ago(30),
  stageIdx: 0, progress: 0, streak: 0, best: 0, total: 0, breaks: 0, history: [], lastDate: null, mastered: false, rounds: 0, ...o });

/* durum S ile açılır; sayfa hataları toplanır */
async function open(state, { scheme = 'dark', desk = false, ua } = {}) {
  const ctx = await browser.newContext({ ...(desk ? { viewport: { width: 1300, height: 800 } } : devices['iPhone 13']), ...(ua ? { userAgent: ua } : {}), colorScheme: scheme, locale: 'tr-TR', timezoneId: 'Europe/Istanbul' });
  await ctx.route(/firebase|googleapis|gstatic|workers\.dev/, r => { if (/workers\.dev/.test(r.request().url())) (globalThis.PINGS = globalThis.PINGS || []).push(r.request().postData()); r.abort(); });
  if (state) await ctx.addInitScript(s => { if (!localStorage.getItem('seri-v1')) localStorage.setItem('seri-v1', s); },
    JSON.stringify({ xp: 0, level: 1, groups: [], gseen: {}, ...state }));
  // içerik güvenlik politikası (index.html) bir şeyi engellerse hata sayılır
  await ctx.addInitScript(() => { window.CSPV = []; document.addEventListener('securitypolicyviolation', e => CSPV.push(e.violatedDirective + ' ' + e.blockedURI)); });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(NOW);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(URL_);
  await page.waitForTimeout(300);
  page.done = async () => {
    assert.deepEqual(errors, [], 'sayfa hatası');
    assert.deepEqual(await page.evaluate(() => window.CSPV || []).catch(() => []), [], 'güvenlik politikası ihlali');
    await ctx.close();
  };
  return page;
}
const habit = (p, i = 0) => p.evaluate(i => S.habits[i], i);
const sections = p => p.$$eval('#main .hdr h2', x => x.map(e => e.textContent));

test('boş açılış ve iki tema hatasız', async () => {
  for (const scheme of ['dark', 'light']) {
    const p = await open(null, { scheme });
    assert.equal(await p.isVisible('#empty'), true);
    await p.done();
  }
});

test('yeni alışkanlık formdan eklenir', async () => {
  const p = await open({ habits: [] });
  await p.evaluate(() => openAdd());
  assert.equal(await p.evaluate(() => $('#emoHint').classList.contains('on')), false, 'ipucu başta gizli');
  await p.focus('#emoInp');
  assert.equal(await p.evaluate(() => $('#emoHint').classList.contains('on')), true, 'simgeye dokununca belirir');
  await p.fill('#emoInp', '🏃');
  await p.fill('#hName', 'Akşam koşusu');
  assert.equal(await p.evaluate(() => $('#emoHint').classList.contains('on')), false, 'ada geçince kaybolur');
  // renk: işaret düğmesi menüyü açar, seçilen renk düğmeye ve alışkanlığa geçer
  assert.equal(await p.isVisible('#cPop'), false);
  await p.click('#cBtn'); await p.waitForTimeout(100);
  assert.equal(await p.isVisible('#cPop'), true);
  const red = await p.evaluate(() => COLORS[5]);
  await p.click(`#cGrid [data-c="${red}"]`); await p.waitForTimeout(100);
  assert.equal(await p.isVisible('#cPop'), false);
  assert.match(await p.getAttribute('#cBtn', 'style'), new RegExp(red));
  await p.click('#cBtn'); await p.click('#hName'); await p.waitForTimeout(100);
  assert.equal(await p.isVisible('#cPop'), false, 'dışarı dokununca kapanır');
  await p.click('#addBtn');
  const h = await habit(p);
  assert.equal(h.name, 'Akşam koşusu');
  assert.equal(h.emoji, '🏃');
  assert.equal(h.color, red);
    assert.deepEqual(await sections(p), ['Yapılacak']);
  await p.done();
});

test('günlük işaretleme, kalıcılık ve geri alma', async () => {
  let p = await open({ habits: [H({ progress: 2, streak: 2, lastDate: Y, total: 2 })] });
  await p.click('[data-check]');
  await p.waitForFunction(t => S.habits[0].lastDate === t, T);
  let h = await habit(p);
  assert.equal(h.lastDate, T); assert.equal(h.streak, 3); assert.equal(h.progress, 3);
  assert.deepEqual(await sections(p), ['Tamamlandı']);
  // yeniden açılış: kaydedilen durumla yeni sayfa (yük altında Chromium yenilemeden önce yerel kaydı yazmayabiliyor)
  const saved = JSON.parse(await p.evaluate(() => localStorage.getItem('seri-v1')));
  await p.done();
  p = await open(saved); await p.waitForSelector('[data-undo]');
  h = await habit(p);
  assert.equal(h.streak, 3, 'yeniden açınca korunur');
  await p.click('[data-undo]');
  await p.waitForFunction(y => S.habits[0].lastDate === y, Y);
  h = await habit(p);
  assert.equal(h.lastDate, Y); assert.equal(h.streak, 2); assert.equal(h.progress, 2);
  await p.done();
});

test('bölüm tamamlanınca sıradaki açılır', async () => {
  const p = await open({ habits: [H({ progress: 6, streak: 6, lastDate: Y })] });
  await p.click('[data-check]');
  await p.waitForTimeout(900);
  const h = await habit(p);
  assert.equal(h.stageIdx, 1); assert.equal(h.progress, 0); assert.equal(h.streak, 7);
  assert.equal(await p.evaluate(() => $('#celebModal').classList.contains('open')), true);
  await p.done();
});

test('bölümler birikimli: önceki günler sayılır, eski kayıtlar taşınır', async () => {
  // Alev'de 6. gün (toplam 13): bir gün daha → Alev biter (14), Yıldız 7 gün sürer
  const p = await open({ habits: [H({ stageIdx: 1, progress: 6, streak: 13, lastDate: Y }), H({ name: 'Eski', stageIdx: 1, progress: 10, streak: 17, lastDate: Y })] });
  // eski ölçüyle Alev'de 10 gün = birikimli 17 → Yıldız'da 3
  let e = await habit(p, 1);
  assert.equal(e.stageIdx, 2); assert.equal(e.progress, 3);
  await p.evaluate(() => openDetail(S.habits[0].id));
  assert.match(await p.$eval('#detailSheet .trk .tp b', x => x.textContent), /^13\/14/);
  await p.evaluate(() => closeModal('detailModal'));
  await p.click('[data-check]'); await p.waitForTimeout(900);
  const h = await habit(p);
  assert.equal(h.stageIdx, 2); assert.equal(h.progress, 0);
  await p.evaluate(() => { closeModal('celebModal'); openDetail(S.habits[0].id); });
  assert.match(await p.$eval('#detailSheet .trk .tp b', x => x.textContent), /^14\/21/);
  // Efsane: 21'den sonra 19 gün
  await p.evaluate(() => { const h = S.habits[0]; Object.assign(h, { stageIdx: 3, progress: 18, lastDate: addDays(today(), -1) }); save(); closeModal('detailModal'); render(); });
  await p.click('#main [data-check]'); await p.waitForTimeout(900);
  assert.equal((await habit(p)).mastered, true);
  await p.done();
});

test('gün atlanınca bölüm baştan başlar', async () => {
  const p = await open({ habits: [H({ progress: 4, streak: 4, lastDate: ago(2) })] });
  const h = await habit(p);
  assert.equal(h.progress, 0); assert.equal(h.streak, 0); assert.equal(h.breaks, 1);
  await p.done();
});

test('seri dondurma yok: 7. günde hak verilmez, kaçırılan gün seriyi bozar, eski veri yok sayılır', async () => {
  let p = await open({ habits: [H({ progress: 6, streak: 6, lastDate: Y })] });
  await p.click('[data-check]'); await p.waitForFunction(t => S.habits[0].lastDate === t, T);
  assert.equal(await p.evaluate(() => S.frz), undefined);
  assert.equal(await p.$('.sum [data-frzinfo]'), null, 'ana ekranda dondurma rozeti yok');
  await p.evaluate(() => closeModal('celebModal'));
  await p.done();
  // eski sürümden kalan hak ve donmuş gün: dün kaçırıldı → seri bozulur, haritada buz günü yok
  p = await open({ frz: 2, frzAt: 1, habits: [H({ progress: 5, streak: 5, lastDate: ago(2), history: [ago(3), ago(2)], frz: [ago(4)] })] });
  const h = await habit(p);
  assert.equal(h.streak, 0); assert.equal(h.progress, 0);
  assert.equal(await p.evaluate(() => 'frz' in S || 'frzAt' in S), false);
  await p.evaluate(() => openDetail(S.habits[0].id));
  assert.equal(await p.$$eval('#detailSheet .heat i.fz', x => x.length), 0);
  assert.match(await p.$eval('#detailSheet', e => e.textContent), /^(?!.*[Dd]ondurma)/s);
  assert.equal(await p.$$eval('#detailSheet .card .heat + .hsep + .trk', x => x.length), 1, 'harita ve bölümler tek kartta');
  await p.done();
  // belirli günler (pzt, çar): çarşamba kaçırıldı → seri bozulur
  p = await open({ frz: 2, habits: [H({ days: [1, 3], streak: 3, lastDate: ago(3) })] });
  assert.equal((await habit(p)).streak, 0);
  await p.done();
});

test('detayda bölümler ilerleme yolu: geçilen dolu, bulunulan halka, diğerleri kilitli', async () => {
  const p = await open({ habits: [H({ stageIdx: 1, progress: 5, streak: 12, lastDate: Y })] });
  await p.evaluate(() => openDetail(S.habits[0].id));
  const r = await p.$$eval('#detailSheet .tnd', x => x.map(e => e.className.replace('tnd', '').trim() + ':' + e.textContent));
  assert.deepEqual(r, ['on:7', 'cur:14', ':21', ':40']);
  assert.match(await p.$eval('#detailSheet .trk .tp', e => e.textContent), /14 günlük seri · hedefe 2 gün.*12\/14/);
  assert.equal(await p.$$eval('#detailSheet .tsg i', x => x.map(e => e.style.width).join()), '100%,71%,0%,0%');
  await p.done();
});

test('sade detay: alt başlıkta seri, zil menüsünde hatırlatma, silme Düzenle ekranında, harita büyür', async () => {
  const p = await open({ notif: { on: true }, habits: [H({ stageIdx: 1, progress: 5, streak: 12, lastDate: Y, created: ago(13), history: [ago(12), Y] })] });
  await p.evaluate(() => { Object.defineProperty(navigator, 'standalone', { get: () => true }); openDetail(S.habits[0].id); });
  assert.equal(await p.evaluate(() => nfSupported() && nfStandalone()), true);
  assert.equal(await p.$eval('#dhSub', e => e.textContent), '12 gün seri');
  assert.equal(await p.$('#detailSheet [data-del]'), null, 'detayda silme yok');
  assert.equal(await p.$$eval('#detailSheet .heat i', x => x.length), 28, 'yeni alışkanlıkta 2 satır');
  assert.equal(await p.$eval('#rtWrap .rtpop', e => e.hidden), true);
  await p.click('[data-rtb]');
  assert.equal(await p.$eval('#rtWrap .rtpop', e => e.hidden), false);
  await p.evaluate(() => { rtSet(S.habits[0].id, false, '21:00'); redrawRt(S.habits[0].id, false); });
  assert.equal(await p.$eval('#dhSub', e => e.textContent), '12 gün seri · hatırlatma 21:00');
  assert.equal(await p.$eval('[data-rtb]', e => e.classList.contains('on')), true);
  assert.equal(await p.$eval('#rtWrap .rtpop', e => e.hidden), false, 'menü açık kalır');
  await p.click('#detailSheet .trk');
  assert.equal(await p.$eval('#rtWrap .rtpop', e => e.hidden), true, 'dışarı dokununca kapanır');
  await p.click('[data-edit]');
  await p.waitForFunction(() => !$('#delBox').hidden);
  p.once('dialog', d => d.accept());
  await p.click('#delBtn');
  await p.waitForFunction(() => S.habits.length === 0);
  await p.evaluate(() => openAdd());
  assert.equal(await p.$eval('#delBox', e => e.hidden), true, 'yeni eklemede silme yok');
  await p.evaluate(() => { closeModal('addModal'); S.habits = [{ ...S.habits[0], id: 'x', name: 'Eski', emoji: '📚', color: COLORS[0], created: addDays(today(), -100), history: [today()], streak: 1, lastDate: today(), stageIdx: 0, progress: 1 }]; openDetail('x'); });
  assert.equal(await p.$$eval('#detailSheet .heat i', x => x.length), 84, '12 haftada 6 satır');
  assert.equal(await p.$$eval('#detailSheet .heat i', x => x.findIndex(e => e.classList.contains('now')) >= 70), true, 'bugün son satırda');
  await p.done();
});

test('aralıklı seri: süresi dolmayan bekler, dolan sıfırlanır', async () => {
  const p = await open({ habits: [H({ name: 'Spor', every: 3, streak: 2, total: 2, lastDate: Y }), H({ name: 'Yüzme', every: 2, streak: 5, total: 5, lastDate: ago(3) })] });
  assert.deepEqual(await sections(p), ['Yapılacak', 'Aralıklı']);
  const [a, b] = await p.evaluate(() => S.habits);
  assert.equal(a.streak, 2);
  assert.equal(b.streak, 0); assert.equal(b.breaks, 1);
  await p.done();
});

test('belirli günler: seçili olmayan günde işaretlenemez', async () => {
  // 10 Aralık 2026 perşembe (4)
  const p = await open({ habits: [H({ name: 'Pzt', days: [1] }), H({ name: 'Per', days: [4] })] });
  assert.equal(await p.$$eval('[data-check]', x => x.length), 1);
  await p.click('[data-check]'); await p.waitForTimeout(500);
  const [a, b] = await p.evaluate(() => S.habits);
  assert.equal(a.lastDate, null); assert.equal(b.lastDate, T);
  await p.done();
});

test('adımlar: dozlar, tamamlanma, uzun basmayla geri alma, not', async () => {
  const steps = [{ id: 'a', n: 'Antibiyotik', k: 2, t: ['10:20', '08:00'], no: 'Tok karnına' }, { id: 'b', n: 'Vitamin' }];
  const p = await open({ habits: [H({ name: 'İlaçlar', steps, lastDate: Y, streak: 1, progress: 1 })] });
  const cnt = () => p.evaluate(() => stepDoneN(S.habits[0]) + '/' + stepTot(S.habits[0]));
  await p.click('[data-steps]'); await p.waitForTimeout(250);
  const row = async i => (await p.$$('.qpop [data-step] .mk'))[i];
  // not ⓘ ve satırın geri kalanı işaretlemez, yalnızca işaret
  await p.click('.qpop [data-stinfo="a"]'); await p.waitForTimeout(150);
  assert.equal(await cnt(), '0/3');
  await p.click('.qpop [data-step$="|b"] .sn'); await p.waitForTimeout(150);
  assert.equal(await cnt(), '0/3', 'adın üstüne dokunmak işaretlemez');
  assert.equal(await p.$eval('.qpop .note', e => e.textContent), 'Tok karnına');
  await (await row(0)).click(); await p.waitForTimeout(150);
  await (await row(0)).click(); await p.waitForTimeout(150);
  assert.equal(await cnt(), '2/3');
  await (await row(1)).click(); await p.waitForTimeout(700);
  let h = await habit(p);
  assert.equal(h.lastDate, T, 'bütün dozlar bitince gün sayılır'); assert.equal(h.streak, 2);
  // uzun basma: bir doz geri, gün geri alınır
  await p.click('[data-steps]'); await p.waitForTimeout(250);
  const bb = await (await row(0)).boundingBox();
  await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await p.waitForTimeout(650); await p.mouse.up(); await p.waitForTimeout(200);
  h = await habit(p);
  assert.equal(await cnt(), '2/3'); assert.equal(h.lastDate, Y); assert.equal(h.streak, 1);
  // bildirim özeti saatli adımı taşır
  const st = await p.evaluate(() => notifItems()[0].st);
  assert.deepEqual(st.map(x => [x.id, x.c]), [['a', 1]]);
  await p.done();
});

test('doz saati gelmeden işaretlenmez (30 dk erken açılır), saatsiz doz serbest', async () => {
  const steps = [{ id: 'a', n: 'Flagyl', k: 3, t: ['08:00', '23:00', '10:25'] }, { id: 'b', n: 'Su', k: 2 }];
  const p = await open({ habits: [H({ name: 'İlaçlar', steps })] });
  const cnt = () => p.evaluate(() => JSON.stringify(stepCnt(S.habits[0])));
  await p.click('[data-steps]'); await p.waitForTimeout(250);
  const mk = s => p.click(`.qpop [data-step$="|${s}"] .mk`);
  await mk('a'); await p.waitForTimeout(150);
  assert.equal(await cnt(), '{"a":1}', '08:00 dozu geçti');
  await mk('a'); await p.waitForTimeout(150);
  assert.equal(await cnt(), '{"a":2}', '10:25 dozu 30 dk önceden açık (saat 10:00)');
  assert.match(await p.$eval('.qpop [data-step$="|a"]', e => e.className), /\blk\b/, 'sıradaki (23:00) kilitli görünür');
  await mk('a'); await mk('a'); await p.waitForTimeout(150);
  assert.equal(await cnt(), '{"a":2}', '23:00 dozu erken işaretlenmez');
  assert.match(await p.$eval('.qpop [data-step$="|a"] small', e => e.textContent), /23:00/);
  await mk('b'); await mk('b'); await p.waitForTimeout(150);
  assert.equal(await cnt(), '{"a":2,"b":2}', 'saatsiz doz serbest');
  await p.done();
});

test('haritada geçmiş güne dokununca geriye dönük işaretleme: seri ve bölüm yeniden hesaplanır', async () => {
  const hist = Array.from({ length: 9 }, (_, i) => ago(10 - i)); // 9 gün, son ago(2): dün unutuldu
  const p = await open({ habits: [H({ id: 'ilac', created: ago(10), history: hist, lastDate: ago(2), stageIdx: 1, progress: 2, streak: 9, total: 9 })] });
  let h = await habit(p);
  assert.equal(h.streak, 0); assert.equal(h.progress, 0, 'açılışta seri bozuldu');
  await p.evaluate(() => openDetail('ilac'));
  const eds = await p.$$eval('#detailSheet [data-hd]', x => x.map(e => e.dataset.hd));
  assert.deepEqual(eds, Array.from({ length: 7 }, (_, i) => ago(7 - i)), 'yalnızca son 7 gün, bugün hariç');
  await p.click(`[data-hd="${Y}"]`);
  assert.match(await p.$eval('.hpop', e => e.textContent), /^Dün · 9 Aralık/);
  await p.click('[data-hdck]');
  h = await habit(p);
  assert.equal(h.streak, 10); assert.equal(h.stageIdx, 1); assert.equal(h.progress, 3); assert.equal(h.lastDate, Y); assert.equal(h.total, 10);
  assert.match(await p.$eval('#detailSheet .trk .tp b', e => e.textContent), /^10\/14/);
  assert.equal(await p.$eval('.hpop .hck', e => e.classList.contains('on')), true, 'balon açık kalır, işaretli görünür');
  // bugünü işaretle, sonra 2 gün önceyi kaldır → seri yalnızca dün+bugün; bugünü geri al yeni geçmişe döner
  await p.evaluate(() => { closeModal('detailModal'); check('ilac'); openDetail('ilac'); });
  await p.click(`[data-hd="${ago(2)}"]`); await p.click('[data-hdck]');
  h = await habit(p);
  assert.equal(h.streak, 2); assert.equal(h.progress, 2); assert.equal(h.stageIdx, 1, 'kırılınca bölüm korunur, ilerleme sıfırlanır');
  await p.click('#detailSheet .dh');
  assert.equal(await p.$('.hpop'), null, 'dışarı dokununca kapanır');
  await p.evaluate(() => undoCheck('ilac'));
  h = await habit(p);
  assert.equal(h.streak, 1); assert.equal(h.lastDate, Y); assert.equal(h.history.includes(ago(2)), false);
  await p.done();
});

test('geriye dönük işaretleme aralıklı seride seansları yeniden sayar', async () => {
  const p = await open({ habits: [H({ id: 'iv', every: 2, created: ago(8), history: [ago(8), ago(6), ago(3)], lastDate: ago(3), streak: 1, total: 3 })] });
  assert.equal((await habit(p)).streak, 0, 'süre doldu');
  await p.evaluate(() => retroToggle('iv', addDays(today(), -1)));
  const h = await habit(p);
  assert.equal(h.streak, 2, '6→3 arası 3 gün seriyi kırar, 3→1 sayılır'); assert.equal(h.total, 4);
  await p.done();
});

test('adım listesi masaüstünde satırın hizasında açılır', async () => {
  const p = await open({ habits: [H({ steps: [{ id: 'a', n: 'Bir' }, { id: 'b', n: 'İki' }] })] }, { desk: true });
  await p.click('[data-steps]'); await p.waitForTimeout(300);
  const row = await p.$eval('#main .row', e => e.getBoundingClientRect().right);
  const pop = await p.$eval('.qpop', e => e.getBoundingClientRect().right);
  assert.ok(Math.abs(row - pop) < 2, `satır ${row}, liste ${pop}`);
  await p.done();
});

test('detay ve düzenleme ekranları açılır', async () => {
  const p = await open({ habits: [H({ steps: [{ id: 'a', n: 'Bir' }] }), H({ name: 'Aralıklı', every: 2 }), H({ name: 'Günler', days: [1, 3] })] });
  for (const id of await p.evaluate(() => S.habits.map(h => h.id))) {
    await p.evaluate(id => { openDetail(id); openEdit(id); closeModal('addModal'); }, id);
  }
  await p.evaluate(id => openDetail(id), await p.evaluate(() => S.habits[1].id));
  assert.equal(await p.$('#detailSheet .tiles'), null, 'özet kartı yok');
  await p.evaluate(() => { openEdit(S.habits[0].id); openStep(0); });
  assert.equal(await p.inputValue('#stName'), 'Bir');
  await p.done();
});

test('detay aşağı sürüklenince yumuşakça kapanır, az sürüklenince geri döner', async () => {
  const p = await open({ habits: [H()] });
  const drag = (to, ms) => p.evaluate(async ([to, ms]) => {
    const sh = document.querySelector('#detailModal .sheet'), r = sh.getBoundingClientRect(), x = r.left + 100, y = r.top + 200;
    const ev = (type, yy) => { const t = new Touch({ identifier: 1, target: sh, clientX: x, clientY: yy });
      sh.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [t], changedTouches: [t] })); };
    ev('touchstart', y);
    for (let i = 1; i <= 10; i++) { await new Promise(r => setTimeout(r, ms / 10)); ev('touchmove', y + to * i / 10); }
    ev('touchend', y + to);
  }, [to, ms]);
  await p.evaluate(() => openDetail(S.habits[0].id)); await p.waitForTimeout(500);
  await drag(40, 400); await p.waitForTimeout(600);
  assert.equal(await p.evaluate(() => $('#detailModal').classList.contains('open')), true, 'az sürükleme kapatmaz');
  assert.equal(await p.evaluate(() => $('#detailModal .sheet').style.transform), '');
  await drag(250, 400);
  await p.waitForTimeout(200);
  assert.equal(await p.evaluate(() => $('#detailModal').classList.contains('open')), true, 'hemen kaybolmaz, iner');
  await p.waitForTimeout(500);
  assert.equal(await p.evaluate(() => $('#detailModal').classList.contains('open')), false);
  await p.done();
});

test('grup kurarken seçilen arkadaşlara davet gider', async () => {
  const p = await open({ habits: [], username: 'murat', friends: { u2: 'ayse', u3: 'can' } });
  await p.evaluate(() => {
    window.W = [];
    fb = { doc: (_db, ...a) => a.join('/'), collection: (_db, ...a) => a.join('/'), setDoc: async (r, d) => { W.push([r, d]); },
      serverTimestamp: () => 0, onSnapshot: () => () => {}, getDoc: async () => ({ exists: () => false }), getDocs: async () => ({ docs: [], forEach() {} }) };
    db = {}; me = 'me'; cloudState = 'ok';
    openAdd();
  });
  await p.click('[data-kind="group"]');
  assert.equal(await p.$$eval('[data-pinv]', x => x.length), 2);
  await p.fill('#emoInp', '📘'); await p.fill('#hName', 'Ders'); await p.fill('#gNick', 'Murat');
  await p.click('[data-pinv="u2"]');
  await p.click('#addBtn'); await p.waitForTimeout(500);
  const w = await p.evaluate(() => W.map(([r, d]) => [r, d.type || null, d.gname || null]));
  const inv = w.filter(x => x[0].startsWith('inbox/'));
  assert.equal(inv.length, 1);
  assert.match(inv[0][0], /^inbox\/u2\/items\/g_.+_me$/);
  assert.deepEqual(inv[0].slice(1), ['group', 'Ders']);
  await p.done();
});

test('grupta hatırlat: yapmamış üyeye günde bir kez, gelen hatırlatma bildirilir', async () => {
  const p = await open({ habits: [], username: 'murat' });
  await p.evaluate(() => {
    window.W = []; window.snap = null;
    fb = { doc: (_db, ...a) => a.join('/'), collection: (_db, ...a) => a.join('/'), setDoc: async (r, d) => { W.push([r, d]); },
      serverTimestamp: () => 0, onSnapshot: (_r, f) => { snap = f; return () => {}; }, deleteDoc: async () => {} };
    db = {}; me = 'u1'; S.uid = 'u1'; cloudState = 'ok'; S.groups = ['g1grup'];
    auth = { currentUser: { getIdToken: async () => 'KIMLIK' } };
    const t = today(), y = addDays(t, -1);
    G.g1grup = { loaded: true, doc: { name: 'Koşu', emoji: '🏃', color: COLORS[2], mode: 'solo', createdBy: 'u1', created: '2026-11-20', stageIdx: 0, progress: 0, streak: 0, best: 0, breaks: 0, mastered: false },
      members: { u1: { nick: 'murat', lastDate: y, streak: 9, stageIdx: 1, progress: 2, total: 9, history: [] },
        u2: { nick: 'ayse', lastDate: y, streak: 6, stageIdx: 0, progress: 6, total: 6, history: [] },
        u3: { nick: 'can', lastDate: t, streak: 3, stageIdx: 0, progress: 3, total: 3, history: [t] } } };
    openGroupDetail('g1grup');
  });
  assert.equal(await p.$$eval('#detailSheet [data-nudge]', x => x.map(b => b.dataset.to).join()), 'u2', 'yalnızca yapmamış diğer üye');
  assert.equal(await p.$$eval('#detailSheet .card .heat + .hsep + .trk', x => x.length), 1, 'harita ve bölümler tek kartta');
  assert.equal(await p.$eval('#detailSheet .lbl', e => e.textContent), 'Sıralama', 'üyeler kartın altında');
  await p.click('#detailSheet [data-nudge]');
  await p.waitForFunction(() => W.length === 1);
  const [r, d] = await p.evaluate(() => W[0]);
  assert.equal(r, 'inbox/u2/items/n_g1grup_u1');
  assert.deepEqual([d.type, d.gid, d.gname, d.fromName], ['nudge', 'g1grup', 'Koşu', 'murat']);
  assert.ok(await p.$('#detailSheet [data-nudge].on'));
  await p.waitForTimeout(100);
  assert.ok((globalThis.PINGS || []).includes('{"uid":"u2","id":"n_g1grup_u1","t":"KIMLIK"}'), 'Worker\'a kimlikle haber verilir');
  await p.click('#detailSheet [data-nudge]'); await p.waitForTimeout(100);
  assert.equal(await p.evaluate(() => W.length), 1, 'aynı gün ikinci kez gönderilmez');
  await p.evaluate(() => { closeModal('detailModal'); openGroupDetail('g1grup'); });
  assert.ok(await p.$('#detailSheet [data-nudge].on'), 'yeniden açınca da gönderildi görünür');
  // gelen hatırlatma: bugün yapılmadıysa uyarı gösterilir, bir kez
  await p.evaluate(() => { startInbox(); const at = { toMillis: () => Date.now() - 60e3 };
    snap({ forEach: f => f({ id: 'n_g1grup_u2', data: () => ({ type: 'nudge', gid: 'g1grup', gname: 'Koşu', from: 'u2', fromName: 'ayse', at }) }) }); });
  assert.match(await p.textContent('#toast'), /ayse hatırlattı: Koşu seni bekliyor/);
  assert.ok(await p.evaluate(() => S.ndSeen > 0));
  await p.done();
});

test('hazır alışkanlık silindiri: kaydırınca ve dokununca doldurur, yazınca süzülür', async () => {
  const p = await open({ habits: [] });
  await p.evaluate(() => { localStorage.setItem('seri-sghint', '9'); openAdd(); });
  await p.waitForTimeout(400);
  assert.equal(await p.isVisible('#sgBox'), true);
  assert.equal(await p.$$eval('#sgWheel .it', x => x.length), await p.evaluate(() => SUGS.length + 1));
  // açılışta Kitap oku ortada ve dolu; kendi adını yazınca önerinin simgesi gider
  assert.equal(await p.inputValue('#hName'), 'Kitap oku', 'açılışta Kitap oku seçili');
  assert.equal(await p.evaluate(() => Math.round($('#sgWheel').scrollTop / SGH)), 1);
  await p.fill('#hName', 'Yüzme');
  assert.deepEqual(await p.evaluate(() => [addSel.emoji, addSel.days.length, addSel.preset]), ['🌱', 0, null]);
  await p.fill('#hName', '');
  // kullanıcı kaydırır: Su iç (3. öneri) ortada durur
  await p.evaluate(() => { sgUser = true; $('#sgWheel').scrollTop = 3 * SGH; });
  await p.waitForFunction(() => $('#hName').value === 'Su iç');
  let a = await p.evaluate(() => ({ e: addSel.emoji, c: addSel.color === COLORS[3], st: addSel.steps.map(x => [x.n, x.k]) }));
  assert.deepEqual(a, { e: '💧', c: true, st: [['Bir bardak su', 6]] });
  assert.equal(await p.$$eval('#stepList .stp:not(.add)', x => x.length), 1, 'adım formda görünür');
  // Koşu satırına dokun: belirli günler gelir, adımlar temizlenir
  await p.click('#sgWheel [data-sg="2"]');
  await p.waitForFunction(() => $('#hName').value === 'Koşu');
  a = await p.evaluate(() => ({ d: addSel.days, st: addSel.steps.length, out: $('#everyOut').textContent }));
  assert.deepEqual(a, { d: [1, 3, 5], st: 0, out: 'Belirli günler' });
  // "Kendim yazacağım": doldurulanlar geri alınır
  await p.click('#sgWheel [data-sg="0"]');
  await p.waitForFunction(() => $('#hName').value === '');
  assert.deepEqual(await p.evaluate(() => [addSel.emoji, addSel.days.length]), ['🌱', 0]);
  // yazınca süzülür, eşleşme yoksa gizlenir; seçilen öneriyle eklenir
  await p.fill('#hName', 'ko');
  assert.deepEqual(await p.$$eval('#sgWheel .it', x => x.map(e => e.textContent)), ['✏️Kendim yazacağım', '🏃KoşuPzt, Çar, Cum']);
  await p.fill('#hName', 'zzz');
  assert.equal(await p.isVisible('#sgBox'), false);
  await p.fill('#hName', 'ko');
  await p.click('#sgWheel [data-sg="1"]');
  await p.waitForFunction(() => $('#hName').value === 'Koşu');
  await p.click('#addBtn');
  const h = await habit(p);
  assert.deepEqual([h.name, h.emoji, h.days], ['Koşu', '🏃', [1, 3, 5]]);
  // Takviye al: üç adım
  await p.evaluate(() => openAdd()); await p.waitForTimeout(300);
  await p.fill('#hName', 'takviye');
  await p.click('#sgWheel [data-sg="1"]');
  await p.waitForFunction(() => $('#hName').value === 'Takviye al');
  assert.deepEqual(await p.evaluate(() => addSel.steps.map(x => x.n)), ['Magnezyum', 'Çinko', 'B12']);
  await p.evaluate(() => closeModal('addModal'));
  // düzenlemede silindir yok
  await p.evaluate(id => openEdit(id), h.id);
  assert.equal(await p.isVisible('#sgBox'), false);
  await p.done();
});

test('ana ekrana ekle: iPhone adımlar, Android Chrome yükleme penceresi', async () => {
  // iPhone Safari: satır görünür, dokununca Paylaş adımları
  let p = await open({ habits: [] });
  await p.evaluate(() => openAccount()); await p.waitForTimeout(200);
  await p.click('[data-a2hs]'); await p.waitForTimeout(200);
  assert.match(await p.textContent('#acctSheet'), /Paylaş.*Ana Ekrana Ekle/);
  // ana ekran uygulamasında satır yok
  await p.evaluate(() => { Object.defineProperty(navigator, 'standalone', { value: true }); openAccount(); });
  assert.equal(await p.$('[data-a2hs]'), null);
  await p.done();
  // Android: tarayıcı yükleme penceresi sunduysa o açılır, sunmadıysa ⋮ adımları
  const ua = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
  p = await open({ habits: [] }, { ua });
  await p.evaluate(() => openAccount()); await p.waitForTimeout(200);
  await p.click('[data-a2hs]'); await p.waitForTimeout(200);
  assert.match(await p.textContent('#acctSheet'), /⋮.*Uygulamayı yükle/);
  await p.evaluate(() => {
    const e = new Event('beforeinstallprompt'); e.prompt = () => { window.PROMPTED = 1; }; e.userChoice = Promise.resolve({ outcome: 'accepted' });
    dispatchEvent(e); openAccount();
  });
  await p.waitForTimeout(200);
  await p.click('[data-a2hs]'); await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => window.PROMPTED), 1);
  assert.match(await p.textContent('#toast'), /ana ekrana eklendi/);
  await p.done();
});

test('hesap eşitleme: başka cihazda işaretlenen adım dozları gelir, yerelde yeni olan korunur', async () => {
  const st = [{ id: 's1', n: 'Magnezyum', k: 1, t: [''] }, { id: 's2', n: 'Çinko', k: 1, t: [''] }];
  const p = await open({ habits: [
    { id: 'a', name: 'Takviye al', emoji: '💊', color: '#f90', steps: st, total: 3, streak: 3, stageIdx: 0, progress: 3, history: [], lastDate: '2026-12-09' },
    { id: 'b', name: 'Kitap', emoji: '📚', color: '#f90', total: 5, streak: 5, stageIdx: 0, progress: 5, history: [], lastDate: '2026-12-09' },
  ] });
  const r = await p.evaluate(() => {
    save(); // açılıştaki kayıt: S.updated şimdi, ama alışkanlıklar değişmedi
    const cloud = JSON.parse(JSON.stringify({ habits: S.habits, groups: [], updated: Date.now() - 60e3 }));
    // telefonda bir doz işaretlendi (bulutta, daha yeni), bu cihazda Kitap'a not düşüldü (yerelde, daha yeni)
    cloud.habits[0].sd = { date: '2026-12-10', c: { s1: 1 } }; cloud.habits[0].mt = Date.now() - 30e3;
    find('b').name = 'Kitap oku'; save();
    const need = mergeCloud(cloud);
    return { sd: find('a').sd, b: find('b').name, need, again: mergeCloud(JSON.parse(JSON.stringify({ ...cloud, habits: S.habits }))) };
  });
  assert.deepEqual(r.sd, { date: '2026-12-10', c: { s1: 1 } }, 'telefondaki doz geldi');
  assert.equal(r.b, 'Kitap oku', 'yerelde yeni olan korundu');
  assert.equal(r.need, true, 'yereldeki fark buluta gönderilir');
  assert.equal(r.again, false, 'aynıysa yeniden gönderilmez (cihazlar arası döngü yok)');
  // alan ve dizi sırası farklı gelse de aynı sayılır (Firestore kendi sırasıyla döndürür)
  assert.equal(await p.evaluate(() => {
    const srt = o => Object.fromEntries(Object.keys(o).sort().reverse().map(k => [k, o[k]]));
    return mergeCloud({ habits: S.habits.map(({ undo, ...h }) => srt(h)).reverse(), groups: [...S.groups], friends: S.friends, gseen: S.gseen, grt: S.grt || {}, gone: S.gone || {} });
  }), false);
  // günlerce açılmamış cihaz: kaçırılan gün yüzünden kırılan eski kopya, öbür cihazdaki güncel seriyi ezmez
  const r2 = await p.evaluate(() => {
    const h = find('b'), old = JSON.parse(JSON.stringify(h));
    h.lastDate = '2026-12-05'; h.streak = 9; h.progress = 2; save(); const t0 = h.mt;
    audit(); // yerel kopya bozulur ama değişiklik zamanı değişmez
    const kept = h.mt === t0 && h.progress === 0;
    const cloud = { habits: [{ ...old, lastDate: '2026-12-09', streak: 12, progress: 5, mt: t0 + 1000 }], updated: Date.now() };
    mergeCloud(cloud); audit();
    return { kept, p: find('b').progress, s: find('b').streak };
  });
  assert.deepEqual(r2, { kept: true, p: 5, s: 12 });
  await p.done();
});

test('güvenlik: başkalarının yazdığı grup, üye ve davet verisi ekrana kod olarak basılmaz', async () => {
  const p = await open({ habits: [], groups: ['GXSSgroup1'] });
  const r = await p.evaluate(async () => {
    window.PWN = 0;
    const bad = '"><img src=x onerror="window.PWN=1">';
    me = 'u1';
    G.GXSSgroup1 = { doc: normG({ name: 'Grup', emoji: '💧', color: '#fff' + bad, mode: 'shared', streak: '<img src=x onerror="window.PWN=2">', lastDate: today(), stageIdx: 0, progress: 1 }),
      members: { u1: normM({ nick: 'ben', lastDate: null }), u2: normM({ nick: 'kötü', total: '<img src=x onerror="window.PWN=3">', streak: bad, lastDate: today() }) }, loaded: true, unsub: [] };
    INBOX = [normIn({ id: 'g_x_u2', type: 'group', gid: 'GXSSgroup1', gname: 'Davet', gemoji: '💧', gcolor: 'red' + bad, from: 'u2', fromName: 'kötü' })];
    render(); openGroupDetail('GXSSgroup1');
    await new Promise(r => setTimeout(r, 300));
    return { pwn: window.PWN, imgs: document.querySelectorAll('img[src="x"]').length };
  });
  assert.deepEqual(r, { pwn: 0, imgs: 0 });
  await p.done();
});
