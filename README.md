# PayTrack

Borç ve bütçe takibi için Android uygulaması. Veriler yalnızca telefonda saklanır; internet yalnızca güncel altın/döviz kurları (Altınkaynak) için kullanılır.

## Özellikler

- Dönem (ay) bazında borç listesi, vade tarihine göre gruplu görünüm
- Üst başlıkta veya özet kartında sağa/sola kaydırarak ay değiştirme
- Gecikmiş ve bugün vadesi gelen ödemeler için uyarı kartı
- Altın/Döviz: elimdeki ve borç olan altın, dolar, euro, sterlin; Altınkaynak güncel kurlarıyla TL karşılığı ve net durum
- Ödeme hatırlatma bildirimleri (varsayılan: vadeden 1 gün önce ve vade günü saat 10:00; Ayarlar'dan değiştirilebilir)
- Taksitli borç ekleme (toplam tutar aylara bölünür)
- Ödendi işaretleme, düzenleme, sonraki aya kopyalama, silme (hepsi geri alınabilir)
- Uzun basarak çoklu seçim ve toplu silme
- Arama, filtre (tümü / bekleyen / ödendi), sıralama
- Bütçe: elimdeki parayla hangi borçların ödenebileceği
- Analiz: aylık grafik, kalem özeti, yıllık özet
- JSON yedek dışa/içe aktarma (eski web sürümünün yedekleriyle uyumlu)
- Açık / koyu / sistem teması

## Proje yapısı

```
src/                 Web arayüzü (kaynak)
  index.html
  styles.css
  js/
    main.js          Giriş noktası, olaylar, sekmeler, geri tuşu
    store.js         Durum ve veri işlemleri (kayıt biçimi burada)
    native.js        Capacitor eklentileri (depolama, paylaşım, sistem çubukları)
    home.js          Borçlar ekranı
    sheets.js        Form, detay, dönem seçici, sıralama
    budget.js        Bütçe ekranı
    analytics.js     Analiz ekranı (Chart.js)
    settings.js      Ayarlar ekranı
    notify.js        Ödeme hatırlatma bildirimleri (planlama, izin, dokununca açma)
    ui.js            İkonlar, alt sayfalar, onay penceresi, snackbar
    util.js          Biçimlendirme ve tarih yardımcıları
www/                 Derlenmiş web dosyaları (otomatik üretilir, git'e girmez)
android/             Capacitor Android projesi
tools/gen_icons.py   Uygulama simgelerini üretir
```

Veriler Capacitor Preferences (Android SharedPreferences) içinde `paytrack_debts` anahtarında, eski sürümle aynı biçimde tutulur:

```json
{ "id": 1, "odendi": false, "tarih": "2026-06-01", "kalem": "Axess", "tutar": 6935, "donem_ay": 6, "donem_yil": 2026, "notlar": "" }
```

## Derleme

Gerekenler: Node 20+, JDK 21, Android SDK (platform 36, build-tools 36).

```bash
npm install
export JAVA_HOME=/path/to/jdk-21
export ANDROID_HOME=/path/to/android-sdk

npm run build:apk
# Çıktı: android/app/build/outputs/apk/debug/app-debug.apk
```

Diğer komutlar:

- `npm run build:web` — yalnızca `src/` → `www/` derlemesi
- `npm run sync` — web derlemesi + Android projesine kopyalama
- `npm run serve` — arayüzü tarayıcıda `http://localhost:8080` adresinde açar (veriler tarayıcının localStorage'ında tutulur)

## APK (GitHub Actions)

`main`'e her gönderimde `.github/workflows/android.yml` debug APK'yı derler ve `v<versionName>` etiketli
GitHub Release'e yükler. APK, telefondaki sürümle aynı anahtarla imzalanır (`DEBUG_KEYSTORE_B64` secret);
imza tutmazsa yayınlanmaz.

## Telefona kurulum

APK dosyasını telefona aktarıp açın. Android "bilinmeyen kaynaklardan yükleme" izni isteyebilir.
USB hata ayıklama açıksa: `adb install -r android/app/build/outputs/apk/debug/app-debug.apk`

Eski web sürümündeki verileri taşımak için web sürümünde **Dışa Aktar** ile JSON yedeği alın, uygulamada **Ayarlar → Yedekten geri yükle** ile içe aktarın.
