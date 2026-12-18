# Atölye Defteri — Claude Code notları

3D baskı atölyesi (for3D design / TRİ CORE) için sipariş, stok (filament), baskı, masraf ve satış defteri.
Kullanıcıyla **her zaman Türkçe** konuş. Arayüz sade olsun, animasyonlar yumuşak.

## Yapı
- `kaynak/atolye.html` — uygulamanın tamamı (tek dosya, vanilla JS). Asıl kod burada. İçinde `VERSION` ve `CHANGES` (sürüm notları) var; her değişiklikte sürümü artır, notu Türkçe ve kısa yaz.
- `kaynak/shim.js` — bağımsız uygulama katmanı: `window.claude.use('db'|'user'|'sample'|'downloads'|'mcp')` arayüzünü Supabase + Gemini ile sağlar. Giriş ekranı, Ayarlar ekleri (Gemini anahtarı, mikrofon testi, hesap, JSON içe aktarma), sürüm denetimi, sesle yazma (`window.__atlSTT`: MediaRecorder → WAV 16 kHz → Gemini).
- `build.py` — `kaynak/` → `docs/` (GitHub Pages). Claude'a özgü metinleri değiştirir, manifest/version.json yazar. **Her değişiklikten sonra `python3 build.py` çalıştır ve `docs/`'u da commit et.**
- `docs/` — yayınlanan site: https://omer-yks.github.io/atolye-defteri/ (main dalı, /docs). Açık uygulamalar version.json değişince kendiliğinden yenilenir.
- `masaustu/` — Mac uygulaması (Electron 45.1.0, electron-builder 26.18.0). Siteyi yükler; içerik güncellemeleri için yeniden kurulum gerekmez.
  - Program adı **ASCII olmalı** (`Atolye Defteri`); “ö” içeren ad Electron'u açılışta çökertiyordu. Görünen ad `CFBundleDisplayName` ile.
  - `.github/workflows/mac.yml` macOS'ta derler, ad-hoc imzalar, 25 sn açılış testi yapar, `mac-v<sürüm>` adıyla GitHub Release'e DMG koyar. Sürüm `masaustu/package.json` içinde.
  - Apple geliştirici imzası yok: ilk açılışta Sistem Ayarları → Gizlilik ve Güvenlik → “Yine de Aç”.
- `android/` — Android uygulaması (Java, WebView kabuğu; minSdk 24, v1+v2+v3 imza). Siteyi yükler; dosya seçme, mikrofon, blob indirmeleri (İndirilenler/Atölye Defteri), geri tuşu (açık pencereyi kapatır), tema rengi. `.github/workflows/android.yml` Ubuntu'da derler, emülatörde Android 7.0'da kurulum ve Android 14'te 45 sn açılış testi yapar, `android` etiketli GitHub Release'e `Atolye-Defteri.apk` + `ekran.png` koyar (sabit bağlantı: releases/download/android/Atolye-Defteri.apk). İmza anahtarı depoda değil: GitHub Actions önbelleğinde (`atolye-android-imza-v1`) ya da `ANDROID_KEYSTORE_B64` sırrında; önbellek silinirse yeni anahtar üretilir ve telefonda kaldırıp yeniden kurmak gerekir.
- `yazici-servisi/` — Windows (atölyedeki Asus) için Node servisi: Bambu yazıcıyı LAN'dan izler (SSDP, MQTT 8883, FTPS 990), durumu ve biten baskıları Supabase `printer_push` RPC'sine yollar. `kur.bat` ile kurulur; yerel durum sayfası http://127.0.0.1:47611.
  - `ayarlar.json` **gizli anahtar içerir, asla commit etme** (.gitignore'da). Örnek: `ayarlar.ornek.json`.

## Supabase (proje ref: cqfplrjpgmwougakadqv, eu-central-1, ücretsiz plan)
- `public.docs(owner uuid, col, id, data jsonb, updated_at)` — bütün defter; RLS: owner = auth.uid(). Koleksiyonlar: orders, sales, expenses, notes, library, settings, inv, customers, prints.
- `public.printer_jobs`, `public.printer_status` — yazıcı servisinden gelir; üyeler okur.
- `app_private.device_tokens`, `app_private.members`; RPC `printer_push(p_token,…)`, `printer_read(p_token,…)` (SECURITY DEFINER, token kontrollü).
- auth.users tetikleyicileri: ikinci hesap açılamaz (`only_first_user`), ilk hesap üye yapılır.
- Hesap bağlantısı: for3D'deki müşteri adı bir hesabın adıyla eşleşirse (ACCKEY, ör. “TRİ CORE”) o hesap sayılır. TRİ CORE'da `mine('expenses')` for3D'nin o müşteriye yaptığı işleri sanal masraf (`virt:'for3d'`, id `f3o_`/`f3s_`) olarak, Baskılar listesi bağlı for3D baskılarını da gösterir (yazılmaz, salt okunur). TRİ CORE satışları (tarih ≥ XFER_FROM 2026-12-11) `xferPaySync` ile for3D siparişlerine `pays:{src:'tricore',sid}` olarak işlenir.
- Claude artifact'taki eski defterin verisi 14 Kasım 2026'da buraya taşındı (309 kayıt, birebir doğrulandı). Artık yalnızca bu uygulama kullanılıyor.

## Kütüphane modelleri ve boyama
- Ürün kaydı: `model:{id,name,nt,t,rot?,parts?:[{n,t0,t1}]}` (çok parçalı = birden fazla STL birleşik; `parts` üçgen aralıkları), `vis:{id}` ürünün kendi boyası (blob: `{img,paint}`), `custs:[müşteri anahtarı]` müşteriden Hızlı ekle ile eklenenler (müşteri kartında “Hızlı eklenenler”).
- Boya verisi `paint:{v:2,model,n,d,n0,pf,pal,rot}`: `d` bölünmüş ağın, `pf` orijinal üçgenlerin rengi (cihazdan bağımsız açılır). Fotoğraftan boyama `apPaint` (bölgeler → numaralı çizim + fotoğraf → Gemini).
- `openPaint('lib:'+id,'',id)` kütüphane ürününü firmasız boyar.
- Hızlı ekle çok parçalı: `QA.models/shots/photos` sırayla eşleşir (i. model + i. bilgi + i. fotoğraf = Parça i+1; bilgi ya da fotoğraf tekse bütün ürüne ait). Kayıtta `qparts:[{n,vis,ph,h,m,g,cost,fils,nt}]` (Hesapla penceresinde “Parçalar”, ad değiştirilebilir). Anlamsız dosya adlarına `apName` ile yapay zekâ ad verir.

## Model kaydı (3.36)
- `modelSave` / `modelPut`: önce IndexedDB (`MDB`), buluta (`__atlBlob.set`) arka planda; `modelPut` en fazla 6 sn bekler. Bitmeyen yüklemeler `localStorage atl-blobpend`, `blobRetry` 20 sn sonra ve 5 dk'da bir dener.
- `__atlBlob` (shim): 600 bin karakterden büyük model `id~p0…` satırlarına bölünür (ana satır `{…,d:null,chunks:n}`); her istek 60 sn sınırlı. Gemini isteği 90 sn sınırlı (`gem`, `fast` = kısa düşünme).

## Tabla (3.33)
- Ürün → “▦ Tabla” (`openPlate`, `TB`): parçalar (`model.parts` ya da tek model) yazıcı tablasında ayrı nesneler; taşı/döndür/90°/yatır/kopya/sil, + / − kopya, otomatik diz, dışarı taşma ve çakışma uyarısı. Yazıcılar `PRINTERS` (A1 mini 180×180, Creality K1 220×220…), seçim `localStorage ad-printer` (ileride “Yazıcılarım”).
- Kayıt `lib.tabla:{pr,w,d,items:[{p,x,y,q}],N,g,sec,src}`; N çok parçalıda hacme göre takım eşdeğeri. `tabRatio(lib,n)`: 1 adet tek baskı (lib.g/h/m), N adet dolu tabla, arası doğrusal; üretim kaydı (`tabUses`) gram ve süreyi buna göre düşer, `l.tab` ve not “Dolu tabla · N”.

## Yapay zekâ
Gemini ücretsiz plan; anahtar her cihazda Ayarlar → Yapay zekâ'ya girilir (localStorage). Müşteri adları gönderilmeden önce “Müşteri N” takma adına çevrilir. Model sırası `AI_MODELS` (shim.js).
Asistanın internet araması: Google Search grounding ücretsiz anahtarda yok (429). Bunun yerine `url_context` aracıyla Akakçe, Cimri, DuckDuckGo HTML ve Bing arama sayfaları okutuluyor (`webQuery`/`webUrls`/`webPrompt`, kural 22). Supabase edge function kurma yetkisi yok (MCP izin hatası).

## Güvenlik kuralları
- Yazıcı cihaz anahtarı, Supabase oturum anahtarları, Gemini anahtarı ve kullanıcının e-postası hiçbir dosyaya/commit'e/çıktıya yazılmaz. Depo herkese açık.
- Parola ya da anahtar alanlarını kullanıcı doldurur.

## Açık işler
- Asus'a “Atölye Yazıcı” servisi henüz kurulmadı (Asus'ta Claude Code ile `yazici-servisi/` içinden kurulabilir; yazıcı IP ve erişim kodu kullanıcıdan alınır).
- Mac uygulamasında mikrofon: kullanıcı erişemediğini söyledi (1.0.1). Ayarlar → “Mikrofon ve sesle yazma” bölümündeki “Mikrofonu dene” sonucuna göre ilerle. Olası nedenler: Gemini anahtarı girilmemiş; macOS mikrofon izni (TCC) kapalı. `masaustu/main.js` izinleri `setPermissionRequestHandler` + `systemPreferences.askForMediaAccess` ile yönetiyor.
- İsteğe bağlı: Supabase panelinden yeni kayıtları kapatmak ve Site URL'yi https://omer-yks.github.io/atolye-defteri/ yapmak.

## Test
Playwright yüklüyse `docs/index.html` dosyası, supabase-js isteği sahte bir istemciyle değiştirilerek ve Gemini istekleri `page.route` ile taklit edilerek test edilebilir.
