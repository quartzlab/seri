// Seri servis çalışanı: önce önbellek (anında açılış), yeni sürüm arka planda iner ve bir sonraki açılışta görünür.
const CACHE = 'seri-v3';
const CORE = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './favicon-32.png'];
const FB = 'https://www.gstatic.com/firebasejs/';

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

  // Kendi dosyalarımız: önbellekten hemen ver, arka planda tazele
  const page = req.mode === 'navigate';
  const key = page ? './index.html' : req;
  const fresh = fetch(page ? new Request('./index.html', { cache: 'no-cache' }) : req, page ? undefined : { cache: 'no-cache' })
    .then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(key, copy)); }
      return res;
    });
  e.waitUntil(fresh.catch(() => {}));
  e.respondWith(
    caches.match(key, { ignoreSearch: true })
      .then(m => m || fresh)
      .catch(() => caches.match('./index.html'))
  );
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
