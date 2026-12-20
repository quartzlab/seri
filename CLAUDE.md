# Seri — proje notları

Oyunlaştırılmış alışkanlık takip uygulaması. Canlı adres: https://quartzlab.github.io/seri/
Sahibi: Murat (GitHub: quartzlab). Uygulamayı çoğunlukla iPhone'da ana ekrana eklenmiş web uygulaması (PWA) olarak kullanıyor.

## Çalışma tercihleri
- Yanıtlar Türkçe, kısa ve doğrudan. Gereksiz açıklama ve istenmemiş teklif yok.
- Tasarım değişikliklerinde önce görsel/taslak göster, onay sonrası uygula. "İstişare edelim" derse kod yazma.
- Değişiklikleri doğrudan `main` dalına gönder; GitHub Pages birkaç dakikada yayınlar. Yayın durumunu
  `gh api 'repos/quartzlab/seri/actions/runs?per_page=1&event=dynamic'` ile kontrol et
  (`event=dynamic` Pages yayınını süzer).
- **Göndermeden önce testleri çalıştır**: `cd tests && node --test *.test.mjs` (önce `push/` içinde `npm install`).
  Hepsi geçmeden `main`'e gönderme. GitHub'da da her gönderimde çalışır (`.github/workflows/test.yml`, "Testler"),
  ama Pages yayını testleri beklemez; asıl güvence yerel çalıştırma. Yeni özellikte ilgili teste ekle.
  - `app.test.mjs`: tarayıcıda ana akışlar (Firebase engelli, tarih sabit 10.12.2026). `S`, `render()`, `openAdd()` gibi
    global fonksiyonlarla durum kurulur. `send.test.mjs`: bildirim mantığı, sahte veritabanıyla. `worker.test.mjs`: Worker
    (şifreleme web-push çözücüsüyle, Firestore REST bağdaştırıcısı, /ping ve cron uçtan uca sahte sunucuyla).
    Testlerde sayfa yenileme (`reload`) yerine kaydedilen durumla yeni sayfa aç: yük altında Chromium `localStorage`'ı
    yenilemeden önce yazmayabiliyor (kalıcılık testi bu yüzden kararsızdı). `app.test.mjs`, Worker'a giden `/ping`
    isteklerini engelleyip `globalThis.PINGS`'e kaydeder.
    `tests/rules/`: Firestore kuralları gerçek öykünücüde (`cd tests/rules && npm install && npm test`, Java 21; "Testler"de ayrı iş).
    Kural değişikliğinde önce bunu çalıştır: uygulamanın kendi yazımları geçmeli, saldırılar reddedilmeli.
    `sw.test.mjs`: servis çalışanı; eski sürümden (git `OLD_REF`) geçiş, internetsiz açılış ve yeni sürüm inince
    kendiliğinden yenileme (sunucu `patch` ile `core.js`'e ek yapar). Sayfa artık kendini yenileyebildiği için
    testlerde `evaluate` öncesi yüklemenin bitmesini bekle.

## Yapı
- Derleme adımı yok. `index.html` (yalnızca HTML iskeleti), `style.css`, `js/` altında klasik betikler; sırayla yüklenir,
  fonksiyon ve değişkenler ortak (global): `core` (sabitler, `S`, yardımcılar, `audit`) → `notif` → `cloud` (Firebase)
  → `social` → `account` → `ui` (çizim, adımlar, eylemler, pencereler) → `main` (olaylar, açılış).
  Bir dosyanın en üst düzeyde çalışan kodu yalnızca kendinden önceki dosyalara dayanabilir.
- `sw.js`: servis çalışanı. **Önce önbellek**; uygulama dosyaları (`APP` listesi) her açılışta arka planda **birlikte**
  tazelenir (hepsi inmeden önbellek değişmez). Bir dosya değiştiyse sayfalara `{type:'updated'}` gider; `main.js` kullanıcı
  henüz dokunmadıysa ve pencere açık değilse hemen yeniler, yoksa bir sonraki öne gelişte (`applyUpd`). Öne gelişte sayfa
  SW'ye `'refresh'` yollar (iOS'ta arka plandan dönüş sayfa yüklemez). Yeni SW devralınca (`controllerchange`) de aynısı. **Yeni bir JS/CSS dosyası
  eklersen `APP` listesine ve `index.html`'e ekle, `CACHE` adını artır** (eski önbelleği siler). Firebase SDK önbellekte saklanır.
- `manifest.json`, ikonlar, `.nojekyll`.
- **Denetim** (`.github/workflows/check.yml`, `push/check.mjs`; elle: `gh api -X POST repos/quartzlab/seri/actions/workflows/check.yml/dispatches -f ref=main`):
  hesap/bildirim belgelerini 2 dk canlı izleyip yazma döngüsü arar, yayındaki kuralları depoyla karşılaştırır, Worker'ın son
  çalışmasını ve VAPID anahtarlarını, belge boyutlarını ve alan adlarını denetler; kullanıcı adı belgelerinde kalan eski e-posta
  alanını siler. Yalnızca sayı ve alan adı yazdırır (kişisel veri yok). Firestore kullanım
  sayıları (Cloud Monitoring) ücretsiz planda kapalı; onlar Firebase konsolunda Firestore → Kullanım'da.
- `firestore.rules`: Firestore güvenlik kuralları. `main`'e gelince `.github/workflows/rules.yml` (`node push/send.mjs --rules`)
  Firebase'dekiyle karşılaştırır, farklıysa yayınlar (Murat onayladı); birkaç dakikada yürürlüğe girer.
  `FIREBASE_SA` tanımlı değilse yüklenmez; o zaman metni Murat'a ver (konsol mobilde rahat düzenlenmiyor).
- Tasarım: iOS stili (açık/koyu tema CSS değişkenleriyle, `--acc` vurgu rengi, sistem renkleri `COLORS`).
  Ses ve konfeti/patlama efekti yok (bilerek kaldırıldı). Emoji kullanıcının klavyesinden, 1–3 adet
  (web, iOS'ta emoji klavyesini doğrudan açamaz).
  - Ekleme/düzenleme ekranı: tek kartta simge (kalem rozetli, `#emoInp` üstünde görünmez) + ad + sağ uçta renk düğmesi
    `#cBtn` (ana ekrandaki dolu işaret düğmesinin aynısı, kalem rozetli). Dokununca "İşaret rengi" menüsü `#cPop`
    (`cPop(açık)`); renk seçince ya da dışarı dokununca kapanır. Ayrı "Renk" bölümü yok.
    Simge ipucu ("Simgeye dokunup…", `#emoHint.ehint`) gizli; `#emoInp` odaklanınca yavaşça belirir, odak gidince kaybolur.
    (`.hint` adı hesap ekranında başka iş için kullanılıyor; çakıştırma.)
    Altında **hazır alışkanlık silindiri** (`#sgBox`/`#sgWheel`, yalnızca yeni eklemede): `SUGS` listesi (ad, emoji, renk,
    isteğe bağlı `days`, `k` = günde kaç kez → tek adım, ya da `st` = adım adları, örn. Takviye al: Magnezyum, Çinko, B12). İlk satır "Kendim yazacağım"; açılışta `SG0` (Kitap oku) ortada ve seçili gelir (`addSel.auto`:
    kullanıcı kendi adını yazarsa önerinin simge/sıklığı da geri alınır; simgeyi kendisi seçtiyse `addSel.emoSet` ile korunur). Çerçeve 140 px (ortadaki + üstte/altta birer satır). Kullanıcı kaydırıp
    bırakınca ya da satıra dokununca (`sgUser`) `sgApply` ad, simge, renk, sıklık ve adımları doldurur (`addSel.preset`);
    "Kendim yazacağım" bunları geri alır. Ada yazınca liste süzülür, eşleşme yoksa gizlenir. İlk 3 açılışta hafifçe dönüp geri
    gelir (`sgHint`, `localStorage['seri-sghint']`). Silindir üstünde aşağı sürükleme pencereyi kapatmaz (`.wheel`).
  - Pencereler (`.modal`): arka plan 14 px bulanık. Aşağı sürükleyince kapanır (`main.js`); iniş süresi kalan yol ve
    bırakma hızına göre 360–560 ms, bulanıklık çekişle azalır.
  - Üst köşe: hesap düğmesi gri (hesap varken baş harfli gri daire `.av0`), ekleme düğmesi `--acc`; ikisi aynı renk olmasın.
  - Bölümler kartı (`stageRows`): tek satır ilerleme yolu 7 – 14 – 21 – 40 (`.trk`/`.tsg`/`.tnd`); geçilen bölüm dolu,
    bulunulan halka (çizgisi ilerleme kadar dolu), açılmayanlar kilitli; üstte "14 günlük seri · hedefe 2 gün" ve `cum(h)/gün`. Kişisel ve grup detayında.
  - Detay (sadeleştirildi): başlık altı `dhSub` ("12 gün seri · hatırlatma 21:00"), adımlar (varsa), sonra **tek kart**: harita,
    ince çizgi (`.hsep`), bölümler yolu (ya da sıklık satırları); bölüm başlıkları yok. Grup detayında ilerleme halkası, bu kart,
    sonra üyeler. Hatırlatma ayrı kart değil: üst köşede Düzenle'nin (grupta Davet'in) yanında zil (`rtBell`, `#rtWrap`, saat
    seçiliyse alışkanlık renginde dolu), dokununca açma düğmesi ve saat küçük menüde (`rtOpen`; dışarı dokununca kapanır).
    "Alışkanlığı sil" Düzenle ekranının altında (`#delBox`, yalnızca düzenlemede). Özet/istatistik kartları (en iyi seri, toplam,
    bozulan) bilerek kaldırıldı, veriler (`best`, `total`, `breaks`) duruyor.

## Oyun mantığı
- Günlük seri bölümleri (`STAGES`): 7 → 14 → 21 → 40 gün, **birikimli** (önceki günler sayılır, son hedef toplam 40 gün).
  Ekranda adlarıyla değil "N günlük seri" diye anılır (Kıvılcım/Alev/Yıldız/Efsane adları bilerek kaldırıldı; `STAGES[].name` okunmuyor). Kayıtta `progress` = bulunulan bölümde geçen gün; bölüm uzunluğu `sLen` (7, 7, 7, 19), ekranda
  gösterilen `cum(h)` ("12/14"). Bölüm atlama `stageUp(o)` (taşan ilerlemeyi sonraki bölüme aktarır; eski ölçüyle kaydedilmiş
  kayıtları da düzeltir). Bir gün atlanırsa bulunduğun bölüm baştan başlar (`audit()`; birikimli sayı önceki hedefe döner).
- **Seri dondurma yok** (eklenmişti, bilerek kaldırıldı): kaçırılan gün seriyi bozar. Eski kayıtlarda kalan `h.frz`, `h.undo.fe`
  okunmaz; `S.frz`/`S.frzAt` `audit()`'te silinir, buluta yazılmaz.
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
  Yalnızca satırdaki işarete (`.mk`) dokununca doz sayılır, uzun basınca bir doz geri alınır; satırın geri kalanı işaretlemez.
  Saatli dozda sıradaki doz, saatinden en çok 30 dk (`STEP_EARLY`) önce işaretlenebilir (fazladan basıp ilacı iki kez
  almayı önler; `stepWait`, kilitliyken `.stp.lk` soluk; dokununca bildirim değil satırda 2 sn turuncu uyarı `stepWarn`); saatler `stTimes` ile sıralı okunur. Saatsiz doz serbest.
  Doz saatleri kaydedilmez, yalnızca günlük sayı.
  Gün, bütün dozlar bitince `check()` ile sayılır; biten günde doz azaltılırsa `undo` anlık görüntüsüne dönülür.
  Ana ekranda toplam doz kadar parçalı halka, işaret düğmesi hızlı listeyi açar (`openQuick`; satırın sağ kenarına hizalı, geniş ekranda da). Adım ayarı `#stepModal`
  (`openStep`/`saveStep`). Yardımcılar: `steps`, `stK`, `stepCnt`, `stepDoneN`, `stepTot`, `toggleStep`.
- Detaydaki harita satır başına 14 gün, serinin ilk gününden başlar (sol üst); 2 satırla başlar, 12 haftada 6 satıra büyür, sonra iki haftada bir kayar.
- **Geriye dönük düzenleme**: kişisel detayda haritada son 7 günden birine (`RETRO_DAYS`, bugün hariç, belirli günlü seride
  yalnızca seçili günler) dokununca küçük balon (`hpop`/`hpShow`, `hpDay`): tarih + işaret düğmesi (`data-hdck`); basınca
  gün eklenir/çıkar (`retroToggle`) ve seri, bölüm, ilerleme, toplam, bozulma `rebuild(h)` ile geçmişten audit/check
  kurallarıyla yeniden hesaplanır (kırılınca bölüm korunur, ilerleme sıfırlanır). Bugün işaretliyse `undo` anlık görüntüsü de
  yeni geçmişe göre yenilenir. Grup, biten (`mastered`) ve yeniden tura başlanmış (`rounds`) alışkanlıklarda yok (`canRetro`).
  "Dün yaptım" kartı önerildi, Murat daha sade bu yolu seçti.
- Gruplar: "Herkes kendi serisi" (`solo`) ve "Ortak seri" (`shared`, gün herkes yapınca sayılır).
  Grup kurarken arkadaşlar seçilebilir (`drawInv`, `addSel.inv`); kurulunca onlara davet gider (`sendInvites`).
- **Hatırlat**: grup detayında bugün yapmamış diğer üyelerin yanında zil düğmesi (`.ib`, gönderilince yeşil).
  `nudge(b)` → `inbox/{alıcı}/items/n_<gid>_<gönderen>` (`type:'nudge'`); kişi başına günde bir (`S.ndg`), kural da
  aynı belgeyi 12 saatte bir yazdırır ve ikisinin de grupta olmasını ister. Alıcı belgeyi silmez; açıkken `gotNudges`
  uyarı gösterir (`S.ndSeen`), gönderici bugün yapmadıysa bildirim atar. Hesapsız (anonim) üyeler de alır.

## Veri ve Firebase (proje: `seri-79cae`, ücretsiz Spark planı)
- Yerel: `localStorage['seri-v1']` (durum `S`), grup önbelleği `seri-gcache`.
- Kimlik: anonim oturum; kayıt olunca e-posta/şifre bağlanır (sahte e-posta `${uid}@users.seri.app`).
  İsteğe bağlı kurtarma e-postası. Şifreler hiçbir yerde düz metin tutulmaz.
- Koleksiyonlar:
  - `users/{uid}`: kayıtlı kullanıcının alışkanlıkları, grupları, `friends`, `gone` (silinen/ayrılınan işaretleri:
    pozitif zaman = silindi, negatif = geri eklendi; cihazlar arası en yenisi geçerli).
    Eşitleme: `mergeCloud` alışkanlık başına daha yeni değişeni alır (`h.mt`, `save()` içinde `stampHabits` değişen alışkanlığa yazar;
    mt yoksa toplamı fazla olan, eşitse bulut). Hesap belgesi açıkken canlı izlenir (`watchUser`); birleşim buluttakinden
    farklıysa geri gönderilir, aynıysa gönderilmez (cihazlar arası döngü olmasın). Eskiden genel `S.updated` kullanılıyordu,
    açılıştaki kayıt onu hep yenilediği için öbür cihazın adım dozları (`sd`) kayboluyordu. Karşılaştırma `cj` ile sıradan
    bağımsız (Firestore alan sırasını korumaz; yoksa cihazlar birbirine durmadan yazardı), ayrıca `watchUser` dakikada en fazla
    4 kez geri gönderir. `audit()` `save(true)` ile kaydeder ve `h.mt` yazmaz: günlerce açılmamış cihazın eski verisi, kaçırılan
    gün yüzünden "yeni" sayılıp güncel seriyi ezmesin; bulut verisi gelince `audit()` yeniden çalışır.
  - `usernames/{ad}` → `{uid, seen}` (herkese açık; kurallar başka alan yazdırmaz). Kullanıcı adıyla giriş doğrudan
    `${uid}@users.seri.app` ile Firebase Auth'tan (deneme sınırı orada); kurtarma e-postası doğrulanan hesap e-postasıyla girer.
    Ad → e-posta eşlemesi bilerek yok: eski `logins` koleksiyonu kapalı, istemci kendi eski belgesini siler (`dropLogin`).
  - `groups/{gid}` ve `groups/{gid}/members/{uid}`.
  - `inbox/{uid}/items/{id}`: arkadaşlık isteği (`f_<gönderen>`), kabul (`a_<gönderen>`),
    grup daveti (`g_<gid>_<gönderen>`), grupta hatırlatma (`n_<gid>_<gönderen>`). Yalnızca hesabı olanlar arkadaş ekleyebilir.
- **Hareketsizlik nedeniyle silme yok** (bilerek kaldırıldı). Veriler yalnızca kullanıcı silerse gider.
- iOS'ta Safari ile ana ekran uygulaması ayrı depolama kullanır; davet linkleri Safari'de açılır. Bu yüzden
  uygulama içi arkadaş daveti eklendi.

## Bildirimler
- Gönderici: **Cloudflare Worker** `seri-push` (`worker/`, https://seri-push.im-muratdogan.workers.dev; Murat'ın Cloudflare hesabı,
  ücretsiz plan). Cron her dakika `main()`; `POST /ping {uid,id,t}` o kişinin gelen kutusunu anında bildirir (istemci `ping(u,id)`,
  `social.js`: gelen kutusuna her yazıştan sonra). `t` gönderenin Firebase kimlik belgesi (`worker/auth.mjs`, Google anahtarlarıyla
  doğrulanır); `id` az önce (5 dk) yazılmış, `from`u gönderen olan öğe olmalı; kopya başına dakikalık sınır var. Mantık `push/core.mjs` (ortam bağımsız); Worker'da Firestore REST
  (`worker/firestore.mjs`, servis hesabıyla OAuth) ve WebCrypto ile Web Push (`worker/webpush.mjs`). `push/send.mjs` aynı
  mantığın Node sürümü (testler, elle çalıştırma). Worker her turda `meta/push.ran` ve `meta/push.wk` (zaman) yazar.
- Yayın: `main`'e `worker/` ya da `push/core.mjs` değişikliği gelince `.github/workflows/worker.yml` (wrangler) yayınlar,
  `FIREBASE_SA`'yı Worker gizli değerine aktarır, 2,5 dk sonra `meta/push.wk`'nin taze olduğunu doğrular.
  GitHub gizli değerleri: `FIREBASE_SA`, `CLOUDFLARE_API_TOKEN` (Workers düzenleme, süresiz). Cloudflare API'si bulut oturumundan kapalı;
  Worker kayıtları için Cloudflare panelinde Workers → seri-push → Logs.
- Eski düzen (GitHub Actions + cron-job.org + erişim anahtarı) kaldırıldı. Firebase Blaze/Cloud Functions denendi; kart ön ödeme
  istediği için vazgeçildi.
- Ücretsiz plan sınırı: çağrı başına 10 ms işlemci süresi (beklemeler sayılmaz). Kullanıcı yüzlere çıkarsa ücretli plan gerekebilir.
- VAPID anahtarlarını gönderici ilk çalışmada üretir: özel `secret/vapid` (istemciye kapalı), açık `meta/push.vapidPublic`.
- İstemci: ayarlar `S.notif`, abonelik + ayarlar + alışkanlık özeti (`notifItems`) `push/{uid}` belgesine yazılır
  (bildirimi kapalı ama hesaplı cihaz yalnızca `items`'ı günceller: tarayıcıda işaretlenen için telefona bildirim gitmesin;
  belge tek abonelik tutar, iki ana ekran uygulamasında açılırsa sonuncusu alır);
  gönderici gönderdiklerini aynı belgede `sent.*` alanına işaretler. Ayarlar ekranı: `openNotif()` (Hesap → Bildirimler).
- Türler: günlük hatırlatma (seçilen saat, bekleyen varsa), son gün sabahı 09:00 (aralıklı/belirli gün),
  ortak seride "gün seni bekliyor" ve "gün sayıldı", gelen kutusu (arkadaşlık isteği, kabul, seri daveti, hatırlatma;
  `sent.ib` = son bildirilen `at`, ilk turda eskiler atlanır; aynı etiket (`f_<gönderen>`, `g_<grup>`…) 12 saatte bir, `sent.it`).
  Yalnızca bilinen bildirim servislerine gönderilir (`okEndpoint`, `core.mjs`: Apple, FCM, Mozilla, WNS). iOS'ta yalnızca ana ekran uygulamasında çalışır.
- **Ana ekrana ekle**: Hesap ekranında Bildirimler'in üstünde satır (`a2hsCard`, `notif.js`; ana ekran uygulamasında gizli).
  Android/Chrome'da tarayıcının yükleme penceresi (`beforeinstallprompt` → `instEv`); iPhone'da ve pencere gelmezse adım ekranı
  (`openA2hs`: iOS Paylaş → Ana Ekrana Ekle, Android ⋮ → Uygulamayı yükle). Web sayfası iOS'ta kendini ekleyemez.
- Alışkanlık başına hatırlatma: detayın üst köşesindeki zil menüsü (`rtBell`). Kişiselde `h.rt`, grupta `S.grt[gid]`
  (`''` = kapalı, `users/{uid}.grt` ile cihazlar arası). Saati olanlar o saatte tek başına bildirilir
  (`sent.r_<id>`), toplu ve sabah hatırlatmasına girmez. Bildirimler kapalıysa `ensureNotif()` izni ister.
- Adım dozları: `notifItems` saatli adımları `st` ([{id,n,k,t,c}]) ve `sdd` (sayıların günü) ile gönderir. Gönderici saati
  geçmiş, yapılmamış en son dozu bildirir; `sent.s_<id>_<adım>` = "gün doz saat".

## Güvenlik
- Başkalarının yazabildiği veri (grup belgesi, üyelikler, gelen kutusu) ekrana basılmadan önce `normG`/`normM`/`normIn`
  (`cloud.js`) ile süzülür: sayılar sayıya, tarihler `YYYY-AA-GG`'ye, renk `col()` ile yalnızca `#RRGGBB`'ye zorlanır.
  Bu alanları HTML'e yeni yerlerde basarken de bu süzülmüş halini kullan; metinler her zaman `esc()`.
- Kurallar aynı türleri zorlar (`stageOk`, renk deseni); gelen kutusunda belge kimliği türe ve gönderene bağlı,
  istek/kabul/davette gönderen adı gönderenin kullanıcı adı olmalı (`ownsName`), kabul ancak karşı taraf istek gönderdiyse,
  zaman sunucu saati. Grup, üyelik, bildirim ve kullanıcı adı belgelerine yalnızca listelenen alanlar yazılabilir
  (`keys().hasOnly`): yeni bir alan eklersen kurala da ekle, yoksa yazım reddedilir (Denetim'deki "Belge alanları" yardımcı olur).
- `index.html` başında içerik güvenlik politikası (CSP): betik yalnızca kendi dosyalarımız, `www.gstatic.com` (Firebase SDK) ve
  satır içi tek betiğin sha256 özeti; bağlantı kendi adresimiz, `*.googleapis.com` ve Worker. Satır içi betiği değiştirirsen özeti,
  yeni bir dış kaynak eklersen CSP'yi güncelle; `app.test.mjs` her ihlali hata sayar. Sayfa çerçeve (iframe) içinde açılırsa gizlenir.
- Depo herkese açık; iş akışı kayıtları da. Kayıtlara kişisel veri (kullanıcı adı, alışkanlık, abonelik) yazdırma.
  Bu dosyaya, gönderim iletilerine ve kayıtlara düzeltilmemiş güvenlik açığı yazma (saldırgana yol gösterir); onları
  Murat'a sohbette söyle.

## Dikkat
- Firebase konsoluna ve kullanıcı verilerine bulut oturumundan erişilemez; bunlar için Murat'ın bilgisayarı
  ya da telefondan konsol gerekir.
- Cloudflare paneli ve API'si de bulut oturumundan kapalı; Worker'ın çalıştığı `meta/push.wk` ile (Worker yayını iş akışı
  bunu yazdırır) ya da Murat'ın panelinden kontrol edilir.
- CSS sınıf adlarında çakışmaya dikkat: `.row` (ana ekran satırı) ve `.hint` (hesap ekranı) başka işte kullanılıyor.
- Kimlik, doğrulama kodu, şifre gibi alanlara değer girme; bu adımları kullanıcıya bırak.
