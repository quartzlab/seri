// Servis çalışanı: gerçek HTTP sunucusunda yükleme, eski sürümden geçiş ve internetsiz açılış.
// Eski sürüm (tek dosya, seri-v3) git geçmişinden alınır: OLD_REF (varsayılan 0762364, bölmeden önceki bir sürüm).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OLD_REF = process.env.OLD_REF || '0762364';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };

// dosyalar ya çalışma kopyasından ya da eski git sürümünden verilir
function server() {
  let mode = 'new', extra = '';
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/seri\//, '/');
    if (p.endsWith('/')) p += 'index.html';
    let body = null;
    try {
      body = mode === 'old'
        ? execFileSync('git', ['show', `${OLD_REF}:${p.slice(1)}`], { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] })
        : Buffer.concat([fs.readFileSync(path.join(ROOT, p)), Buffer.from(p === '/js/core.js' ? extra : '')]);
    } catch { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream', 'cache-control': 'max-age=600' });
    res.end(body);
  });
  return new Promise(r => srv.listen(0, () => r({ srv, url: `http://localhost:${srv.address().port}/seri/`, set: m => { mode = m; }, patch: x => { extra = x; } })));
}

async function boot(ctx, url) {
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(url);
  await page.waitForFunction(() => typeof render === 'function' && document.querySelector('#main, #empty'));
  return { page, errors };
}
const waitSW = page => page.evaluate(async () => { await navigator.serviceWorker.ready; for (let i = 0; i < 50 && !navigator.serviceWorker.controller; i++) await new Promise(r => setTimeout(r, 100)); return !!navigator.serviceWorker.controller; });

test('eski sürümden geçiş ve internetsiz açılış', async () => {
  const { srv, url, set } = await server();
  const browser = await chromium.launch();
  const ctx = await browser.newContext();
  await ctx.route(/firebase|googleapis|gstatic/, r => r.abort());
  try {
    // 1) telefonun bugünkü durumu: eski tek dosya sürüm, önbellekte, bir alışkanlıkla
    set('old');
    let { page, errors } = await boot(ctx, url);
    assert.equal(await waitSW(page), true);
    await page.evaluate(() => { openAdd(); addSel.emoji = '📚'; $('#hName').value = 'Kitap'; addHabit(); });
    await page.reload(); await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => typeof stepTot), 'function');
    await page.close();

    // 2) yeni yapı yayında: iki açılışta yeni sürüme geçer
    set('new');
    for (let i = 0; i < 3; i++) {
      ({ page, errors } = await boot(ctx, url));
      await page.waitForTimeout(800);
      if (i < 2) await page.close();
    }
    // yeni servis çalışanı devralınca sayfa kendini bir kez yenileyebilir: bitmesini bekle
    await page.waitForTimeout(2000); await page.waitForLoadState();
    await page.waitForFunction(() => typeof render === 'function' && document.querySelector('#main, #empty'));
    assert.deepEqual(errors, []);
    assert.equal(await page.evaluate(() => !!document.querySelector('script[src="js/core.js"]')), true, 'yeni yapı açıldı');
    assert.equal(await page.evaluate(() => S.habits[0].name), 'Kitap', 'veri korundu');
    // yeni servis çalışanı tarayıcının kendi güncelleme denetimiyle kurulur, eski önbelleği siler
    assert.deepEqual(await page.evaluate(async () => { for (let i = 0; i < 100; i++) { const k = await caches.keys(); if (!k.includes('seri-v3') && k.includes('seri-v4')) return k; await new Promise(r => setTimeout(r, 100)); } return caches.keys(); }), ['seri-v4']);
    await page.close();

    // 3) internetsiz: önbellekten eksiksiz açılır
    await ctx.setOffline(true);
    ({ page, errors } = await boot(ctx, url));
    await page.waitForTimeout(500);
    assert.deepEqual(errors, []);
    assert.equal(await page.evaluate(() => S.habits[0].name), 'Kitap');
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor !== 'rgba(0, 0, 0, 0)'), true, 'stil yüklü');
    await ctx.setOffline(false);
  } finally {
    await browser.close(); srv.close();
  }
});

test('yeni sürüm inince açık uygulama kendini yeniler', async () => {
  const { srv, url, patch } = await server();
  const browser = await chromium.launch();
  const ctx = await browser.newContext();
  await ctx.route(/firebase|googleapis|gstatic|workers\.dev/, r => r.abort());
  try {
    let { page } = await boot(ctx, url);
    assert.equal(await waitSW(page), true);
    await page.waitForTimeout(800);
    await page.close();
    // yayına yeni sürüm çıkar: tek açılışta (önbellekteki eski sürümle açılıp) kendiliğinden yenisine geçer
    patch('\nwindow.VER=2;');
    ({ page } = await boot(ctx, url));
    await page.waitForFunction(() => window.VER === 2, null, { timeout: 8000 });
    // değişiklik yoksa yeniden yüklenmez
    await page.evaluate(() => { window.KEEP = 1; });
    await page.waitForTimeout(1500);
    assert.equal(await page.evaluate(() => window.KEEP), 1);
  } finally {
    await browser.close(); srv.close();
  }
});
