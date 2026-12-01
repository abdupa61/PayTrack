# PayTrack — Claude Code notları

Kullanıcı bu projeye artık Claude Code **bulut** oturumlarından (claude.ai/code / mobil) devam ediyor; yerel bilgisayar kapalı olabilir. APK'lar yalnızca GitHub Actions'tan gelir.

Kişisel borç/bütçe takibi için Android uygulaması (Capacitor 8 + düz JS). Kullanıcıyla **Türkçe** konuş.

## Mimari
- Kaynak `src/` (index.html, styles.css, js/*). `www/` derleme çıktısıdır, elle düzenleme.
- `npm run build:web` → esbuild ile `src/js/main.js` paketlenir. `npm run sync` → web + `cap sync android`.
- Ekran modülleri: `home.js` (Borçlar), `budget.js`, `holdings.js` (Altın/Döviz), `analytics.js`, `settings.js`; ortak parçalar `ui.js`, durum ve veri `store.js`.
- Veriler yalnızca cihazda (Capacitor Preferences). İnternet **sadece** Altınkaynak kurları için kullanılır (`rates.js`, `https://static.altinkaynak.com/public/Gold` ve `/Currency`, CapacitorHttp ile). Başka ağ isteği ekleme; kullanıcı verisi cihazdan çıkmamalı.
- Bildirimler: `notify.js` (@capacitor/local-notifications, tam zamanlı alarm, varsayılan 10:00).

## Bozulmaması gerekenler
- Borç kaydı şeması eski yedeklerle uyumlu kalmalı: `{id, odendi, tarih:"YYYY-MM-DD", kalem, tutar, donem_ay, donem_yil, notlar}`. Dönem = vade tarihinin ayı.
- Yedek dosyası: `{uygulama, surum:2, borclar:[...], varliklar:[...]}`; içe aktarma eski düz dizi biçimini de kabul eder ve o durumda altın/döviz kayıtlarını silmez.
- Altın/döviz değerleme: varlıklar Altınkaynak **alış**, borçlar **satış** fiyatıyla. Kur ayrıştırma `parseTrNumber` ile (tutar ayrıştırıcısı `parseAmount` 2 haneye yuvarlar, kurlar için kullanma).
- **İmza anahtarı:** Kullanıcı yeni APK'yı eskisinin üzerine kurar. APK her zaman aynı debug anahtarıyla imzalanmalı (SHA-256 `27dcb2b7…e32e9b`). Farklı anahtar = kullanıcı uygulamayı silmek zorunda kalır = tüm veriler gider.
  - CI: `DEBUG_KEYSTORE_B64` secret'ı `$RUNNER_TEMP`'e çözülür, parmak izi derlemeden önce ve APK'da tekrar kontrol edilir; yol `PAYTRACK_DEBUG_KEYSTORE` ortam değişkeniyle `android/app/build.gradle` → `signingConfigs.debug`'a verilir.
  - `~/.android/debug.keystore`'a güvenme: GitHub runner'ında Gradle oradan okumuyor ve sessizce YENİ anahtar üretiyor (bu yüzden ilk CI denemeleri yanlış imzayla durdu). `signingConfigs.debug` bloğunu silme.
  - Secret 2026-12-01'de doğru anahtarla (parmak izi doğrulanarak) yüklendi; "secret yanlış" sonucuna varmadan önce derleme kaydındaki "Anahtar parmak izi" satırına bak.

## Çalışma akışı ve APK teslimi
- Değişiklikleri ayrı bir dalda yap ve PR aç (bulut oturumları dal gönderir). `main`'e birleştirme = APK yayını:
  GitHub Actions (`.github/workflows/android.yml`) birleştirmeden sonra APK'yı derler ve `v<versionName>` release'ine koyar.
  Kullanıcı PR'ı telefondan (GitHub uygulaması) birleştirebilir; release bağlantısını ver.
- Kullanıcı her değişiklikte APK istemiyor; değişiklikleri biriktir. APK isteyince PR'da sürümü artır:
  `android/app/build.gradle` (`versionCode` +1, `versionName`), `src/js/settings.js` (`APP_VERSION`), `package.json` ve `package-lock.json` (`version`).
- Sürüm artırılmadan `main`'e birleştirilirse aynı release'teki APK sessizce değiştirilir (`--clobber`) ve telefon bunu güncelleme olarak görmez. APK yayınlanacak her birleştirmede sürümü artır.
- İmza anahtarının okunabilir kopyası yalnızca kullanıcıda: GitHub secret'ı geri okunamaz. Anahtarı yeniden üretme veya değiştirme.

## Doğrulama
- Bulut oturumunda emülatör yok: en azından `npm ci && npm run build:web` çalıştır (sözdizimi/paket hatası yakalanır).
- Hesaplama mantığı değişirse küçük bir node testiyle (esbuild ile `--platform=node` paketleyip) kontrol et.
- Yerel makinede (varsa) `~/android-toolchain/env.sh` ile JDK/SDK/emülatör kullanılabilir.

## Bekleyen fikirler
- Daha kapsamlı yatırım yönetimi (hisse/fon/kripto, alış-satış işlemleri, kâr/zarar) — kullanıcı "sonra bakarız" dedi.
