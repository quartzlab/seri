// Seri servis çalışanı: önce önbellek (anında açılış), yeni sürüm arka planda iner; inince açık sayfalara
// {type:'updated'} gönderilir, sayfa uygun anda kendini yeniler (main.js).
// Uygulama dosyaları (APP) birlikte güncellenir: hepsi başarıyla indirilmeden önbellekteki sürüm değişmez,
// böylece yeni index.html eski bir betikle (ya da tersi) karışmaz.
const CACHE = 'seri-v4';
const APP = ['./index.html', './style.css', './js/core.js', './js/notif.js', './js/cloud.js', './js/social.js', './js/account.js', './js/ui.js', './js/main.js'];
const CORE = [...APP, './manifest.json', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './favicon-32.png'];
const FB = 'https://www.gstatic.com/firebasejs/';
const APP_URLS = new Set(APP.map(u => new URL(u, self.location).href));

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// uygulama dosyalarını tek parça tazele (açılış başına bir kez)
let refreshing = null;
function refreshApp() {
  if (refreshing) return refreshing;
  refreshing = Promise.all(APP.map(u => fetch(u, { cache: 'no-cache' })))
    .then(async res => {
      if (!res.every(r => r.ok)) return;
      const c = await caches.open(CACHE);
      const news = await Promise.all(res.map(r => r.clone().text()));
      const olds = await Promise.all(APP.map(u => c.match(u).then(m => m ? m.text() : null)));
      if (news.every((t, i) => t === olds[i])) return;
      await Promise.all(res.map((r, i) => c.put(APP[i], r)));
      const cs = await self.clients.matchAll({ type: 'window' });
      cs.forEach(cl => cl.postMessage({ type: 'updated' }));
    })
    .catch(() => {})
    .finally(() => { refreshing = null; });
  return refreshing;
}

// ana ekran uygulaması arka plandan öne gelince sayfa yeniden yüklenmez: sayfa ister (main.js)
self.addEventListener('message', e => { if (e.data === 'refresh') e.waitUntil(refreshApp()); });

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Firebase SDK: sürüm numaralı, değişmez dosyalar -> önbellekte varsa ağa hiç gitme
  if (url.href.startsWith(FB)) {
    e.respondWith(caches.match(req).then(m => m || fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    })));
    return;
  }

  if (url.origin !== location.origin) return; // Firestore, giriş vb. doğrudan ağdan

  // sayfa: önbellekteki sürüm hemen açılır, bütün uygulama dosyaları arka planda birlikte tazelenir
  if (req.mode === 'navigate') {
    e.waitUntil(refreshApp());
    e.respondWith(caches.match('./index.html').then(m => m || fetch(req)).catch(() => caches.match('./index.html')));
    return;
  }

  // uygulama dosyaları: yalnızca önbellekten (tazeleme yukarıda, tek parça)
  const path = url.origin + url.pathname;
  if (APP_URLS.has(path)) {
    e.respondWith(caches.match(path).then(m => m || fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(path, copy)); }
      return res;
    })));
    return;
  }

  // diğerleri (simgeler, manifest): önbellekten hemen ver, arka planda tazele
  const fresh = fetch(req, { cache: 'no-cache' })
    .then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    });
  e.waitUntil(fresh.catch(() => {}));
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(m => m || fresh));
});

// Bildirimler: gönderici push/send.mjs. iOS her push için görünür bildirim ister.
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { title: 'Seri', body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Seri', {
    body: d.body || '', tag: d.tag, icon: './icon-192.png', badge: './icon-192.png', data: { url: d.url || './' }
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    const c = cs.find(c => c.url.startsWith(self.registration.scope));
    return c ? c.focus() : self.clients.openWindow(url);
  }));
});
