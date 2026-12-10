# Seri — proje notları

Oyunlaştırılmış alışkanlık takip uygulaması. Canlı adres: https://quartzlab.github.io/seri/
Sahibi: Murat (GitHub: quartzlab). Uygulamayı çoğunlukla iPhone'da ana ekrana eklenmiş web uygulaması (PWA) olarak kullanıyor.

## Çalışma tercihleri
- Yanıtlar Türkçe, kısa ve doğrudan. Gereksiz açıklama ve istenmemiş teklif yok.
- Tasarım değişikliklerinde önce görsel/taslak göster, onay sonrası uygula. "İstişare edelim" derse kod yazma.
- Değişiklikleri doğrudan `main` dalına gönder; GitHub Pages birkaç dakikada yayınlar. Yayın durumunu
  `gh api 'repos/quartzlab/seri/actions/runs?per_page=1&event=dynamic'` ile kontrol et
  (`event=dynamic` Pages yayınını süzer; bildirim iş akışı her dakika ayrıca çalışır).
- Göndermeden önce mümkünse Playwright ile yerel test yap (Firebase ağ istekleri engellenmiş halde sayfa açılır,
  `S`, `render()`, `openAdd()` gibi global fonksiyonlarla durum kurulabilir).

## Yapı
- Tek dosya: `index.html` (HTML + CSS + JS, derleme adımı yok). Ana betik klasik `<script>`, fonksiyonlar global.
- `sw.js`: servis çalışanı. Kendi dosyalarımız için **önce önbellek** (arka planda tazeler) → güncellemeler
  kullanıcıya bir sonraki açılışta görünür. Firebase SDK (`gstatic.com/firebasejs/...`) önbellekte saklanır.
  `CACHE` adını değiştirmek eski önbelleği siler.
- `manifest.json`, ikonlar, `.nojekyll`.
- `firestore.rules`: Firestore güvenlik kuralları. Bildirim iş akışı (`push/send.mjs` → `syncRules`) her çalışmada
  Firebase'dekiyle karşılaştırır, farklıysa yayınlar (Murat onayladı); `main`'e göndermek yeterli (~15–30 dk).
  `FIREBASE_SA` tanımlı değilse yüklenmez; o zaman metni Murat'a ver (konsol mobilde rahat düzenlenmiyor).
- Tasarım: iOS stili (açık/koyu tema CSS değişkenleriyle, `--acc` vurgu rengi, sistem renkleri `COLORS`).
  Ses ve konfeti/patlama efekti yok (bilerek kaldırıldı). Emoji kullanıcının klavyesinden, 1–3 adet.

## Oyun mantığı
- Günlük seri bölümleri (`STAGES`): Kıvılcım 7 → Alev 14 → Yıldız 21 → Efsane 40 gün.
  Bir gün atlanırsa bulunduğun bölüm baştan başlar (`audit()`).
- **Aralıklı seri**: alışkanlıkta `every` (2–7). Kural: "en geç N günde bir"; erken yapmak sayılır ve süre
  o günden başlar, süre dolarsa seri sıfırlanır. Bölüm yok, "seans" sayılır. Yalnızca kişisel (grup değil),
  sıklık oluşturulurken seçilir, sonradan değişmez. Ana ekranda süresi dolmayanlar "Aralıklı" bölümünde,
  son günü gelen "Yapılacak"ta. Yardımcılar: `iv`, `ivDue`, `ivLeft`, `everyTxt`, `nextTxt`.
- **Haftanın belirli günleri**: alışkanlıkta `days` (getDay değerleri, 0 = pazar; 7 gün seçilirse normal günlük seri).
  Yalnızca seçili günlerde işaretlenir; seçili bir gün yapılmadan geçerse seri sıfırlanır, diğer günler etkilemez.
  Seçili olmayan günlerde "Aralıklı" bölümünde, işaret düğmesi gizli. Yine kişisel, oluşturulurken seçilir, seans sayılır.
  Yardımcılar: `sch`, `per` (aralıklı ya da belirli gün), `isSch`, `schNext`, `freqTxt`, `daysTxt`.
- **Adımlar**: kişisel alışkanlıkta isteğe bağlı `steps` ([{id,n,k?,t?,no?}]: `k` günde kaç kez (1–6), `t` doz saatleri, `no` not (ⓘ ile açılır),
  `''` = saatsiz). Bugünkü doz sayıları `sd` ({date,c:{adımId:sayı}}; eski `sd.done` dizisi de okunur).
  Gün, bütün dozlar bitince `check()` ile sayılır; biten günde doz azaltılırsa `undo` anlık görüntüsüne dönülür.
  Ana ekranda toplam doz kadar parçalı halka, işaret düğmesi hızlı listeyi açar (`openQuick`). Adım ayarı `#stepModal`
  (`openStep`/`saveStep`). Yardımcılar: `steps`, `stK`, `stepCnt`, `stepDoneN`, `stepTot`, `toggleStep`.
- Detaydaki 12 haftalık harita serinin ilk gününden başlar (sol üst); 84 günü geçince haftalık kayar.
- Gruplar: "Herkes kendi serisi" (`solo`) ve "Ortak seri" (`shared`, gün herkes yapınca sayılır).

## Veri ve Firebase (proje: `seri-79cae`, ücretsiz Spark planı)
- Yerel: `localStorage['seri-v1']` (durum `S`), grup önbelleği `seri-gcache`.
- Kimlik: anonim oturum; kayıt olunca e-posta/şifre bağlanır (sahte e-posta `${uid}@users.seri.app`).
  İsteğe bağlı kurtarma e-postası. Şifreler hiçbir yerde düz metin tutulmaz.
- Koleksiyonlar:
  - `users/{uid}`: kayıtlı kullanıcının alışkanlıkları, grupları, `friends`, `gone` (silinen/ayrılınan işaretleri:
    pozitif zaman = silindi, negatif = geri eklendi; cihazlar arası en yenisi geçerli).
  - `usernames/{ad}` → `{uid}`; `logins/{sha256('seri|ad|şifre')}` → giriş e-postası.
  - `groups/{gid}` ve `groups/{gid}/members/{uid}`.
  - `inbox/{uid}/items/{id}`: arkadaşlık isteği (`f_<gönderen>`), kabul (`a_<gönderen>`),
    grup daveti (`g_<gid>_<gönderen>`). Yalnızca hesabı olanlar arkadaş ekleyebilir.
- **Hareketsizlik nedeniyle silme yok** (bilerek kaldırıldı). Veriler yalnızca kullanıcı silerse gider.
- iOS'ta Safari ile ana ekran uygulaması ayrı depolama kullanır; davet linkleri Safari'de açılır. Bu yüzden
  uygulama içi arkadaş daveti eklendi.

## Bildirimler
- Gönderici: `.github/workflows/push.yml` → `push/send.mjs`. **Tetikleyen cron-job.org** (Murat'ın hesabı, "Seri bildirim"):
  her dakika GitHub API'ye `workflow_dispatch` POST'u atar (yalnızca bu depoda Actions yazma izni olan
  ince ayarlı erişim anahtarıyla). GitHub'ın kendi `schedule` tetiği bu depoda hiç çalışmadı; dosyada duruyor ama güvenilmez.
  Bildirimler gelmezse önce cron-job.org'daki çalışma geçmişine ve anahtarın süresine baktır.
  Tek gizli değer: `FIREBASE_SA` (Firebase servis hesabı JSON'u). GitHub gizli değer API'si bulut oturumundan kapalı.
- VAPID anahtarlarını gönderici ilk çalışmada üretir: özel `secret/vapid` (istemciye kapalı), açık `meta/push.vapidPublic`.
- İstemci: ayarlar `S.notif`, abonelik + ayarlar + alışkanlık özeti (`notifItems`) `push/{uid}` belgesine yazılır;
  gönderici gönderdiklerini aynı belgede `sent.*` alanına işaretler. Ayarlar ekranı: `openNotif()` (Hesap → Bildirimler).
- Türler: günlük hatırlatma (seçilen saat, bekleyen varsa), son gün sabahı 09:00 (aralıklı/belirli gün),
  ortak seride "gün seni bekliyor" ve "gün sayıldı", gelen kutusu (arkadaşlık isteği, kabul, seri daveti;
  `sent.ib` = son bildirilen `at`, ilk turda eskiler atlanır). iOS'ta yalnızca ana ekran uygulamasında çalışır.
- Alışkanlık başına hatırlatma: detayda "Hatırlatma" kartı (`rtCard`). Kişiselde `h.rt`, grupta `S.grt[gid]`
  (`''` = kapalı, `users/{uid}.grt` ile cihazlar arası). Saati olanlar o saatte tek başına bildirilir
  (`sent.r_<id>`), toplu ve sabah hatırlatmasına girmez. Bildirimler kapalıysa `ensureNotif()` izni ister.
- Adım dozları: `notifItems` saatli adımları `st` ([{id,n,k,t,c}]) ve `sdd` (sayıların günü) ile gönderir. Gönderici saati
  geçmiş, yapılmamış en son dozu bildirir; `sent.s_<id>_<adım>` = "gün doz saat".

## Dikkat
- Firebase konsoluna ve kullanıcı verilerine bulut oturumundan erişilemez; bunlar için Murat'ın bilgisayarı
  ya da telefondan konsol gerekir.
- Kimlik, doğrulama kodu, şifre gibi alanlara değer girme; bu adımları kullanıcıya bırak.
