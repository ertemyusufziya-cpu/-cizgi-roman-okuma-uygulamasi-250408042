MangaComicReader - Kurulum ve Çalıştırma Rehberi

Bu rehber, MangaComicReader (React Native CLI + Firebase) uygulamasını hem USB kablosu ile gerçek bir Android telefonda hem de Android Studio Emülatöründe sıfırdan nasıl çalıştıracağınızı adım adım anlatmaktadır.

1. Ön Hazırlık (Her İki Yöntem İçin Ortak)

Projeyi ilk kez çalıştırmadan önce aşağıdaki adımların tamamlandığından emin olun:

Bağımlılıkları Yükleyin: Proje ana klasöründe (package.json dosyasının bulunduğu dizinde) terminali açın ve şu komutu çalıştırın:

npm install

Çevre Değişkenlerini (.env) Ayarlayın:

Proje ana klasöründe .env.example dosyasını kopyalayıp adını .env olarak değiştirin (başında nokta olmalı, sonunda .txt uzantısı olmamalı).

.env dosyasını açıp kendi Google Books API anahtarınızı tırnak ve boşluk kullanmadan yapıştırın:

GOOGLE_BOOKS_API_KEY=BURAYA_API_ANAHTARINIZI_YAPISTIRIN

(Not: .env dosyası güvenlik nedeniyle .gitignore içindedir ve GitHub'a gönderilmez.)

2. Yöntem A: USB Kablo ile Gerçek Android Telefonda Çalıştırma

Adım 1: Telefonda USB Hata Ayıklamayı Açın

Telefonda Ayarlar → Telefon Hakkında → Yazılım Bilgileri bölümüne girin.

Yapım Numarası (Build Number) yazısına art arda 7 kez dokunarak Geliştirici Seçeneklerini aktif edin.

Geri dönüp Ayarlar → Geliştirici Seçenekleri menüsünü açın.

USB hata ayıklama (USB debugging) ayarını aktif hale getirin.

Adım 2: Telefonu Bilgisayara Bağlayın

Telefonu veri aktarımı destekleyen bir USB kablosuyla bilgisayara bağlayın (bazı kablolar sadece şarj içindir).

Bildirim panelinden USB bağlantı modunu Dosya aktarımı olarak seçin.

Telefon ekranında çıkan "USB hata ayıklamasına izin verilsin mi?" penceresinde Bu bilgisayardan her zaman izin ver kutusunu işaretleyip İzin Ver'e dokunun.

Adım 3: Bağlantıyı ve Port Yönlendirmesini Doğrulayın

VS Code terminalini proje ana klasöründe açıp şu komutu çalıştırın:

adb devices

Çıktıda cihaz kimliğinizin yanında device yazmalıdır.

unauthorized yazıyorsa telefon ekranındaki USB izin penceresini onaylayın.

Liste boşsa farklı bir USB kablosu veya bilgisayar portu deneyin.

Ardından telefonun Metro sunucusuna USB üzerinden bağlanması için port yönlendirmesini açın:

adb reverse tcp:8081 tcp:8081

Adım 4: Uygulamayı Başlatın

1. Terminalde Metro sunucusunu (.env dosyasının doğru okunması için önbelleği temizleyerek) başlatın:

npx react-native start --reset-cache

2. Bir terminal açın ve aynı klasörde uygulamayı telefona kurup başlatın:

npx react-native run-android

3. Yöntem B: Android Studio Emülatöründe Çalıştırma

Adım 1: Emülatörü Başlatın

Android Studio programını açın.

Device Manager (proje açık değilse More Actions → Virtual Device Manager) bölümüne girin.

Kurulu sanal cihazınızın yanındaki Play (▶) butonuna basın ve Android ana ekranı tamamen açılana kadar bekleyin.

Emülatörün internet bağlantısı olduğundan emin olun (Firebase ve API servisleri için gereklidir).

Adım 2: Emülatör Bağlantısını Doğrulayın

(Öncesinde USB ile bağlı bir telefon varsa, komutların çakışmaması için telefonun kablosunu çıkarın.)

Terminalde şu komutları çalıştırın:

adb devices

Çıktıda buna benzer bir satır görmelisiniz:

emulator-5554   device

Port yönlendirmesini emülatör için tanımlayın:

adb reverse tcp:8081 tcp:8081

Adım 3: Uygulamayı Emülatörde Başlatın

1. Terminalde Metro sunucusu zaten açıksa kapatmanıza gerek yoktur. Kapalıysa şu komutla başlatın:

npx react-native start --reset-cache

2. Terminalde uygulamayı emülatöre kurup başlatın:

npx react-native run-android

(Eğer Metro zaten çalışıyorsa ve terminalde "Another process is running on port 8081. Use port 8082 instead?" uyarısı çıkarsa No seçeneğini seçin ve şu komutla devam edin:)

npx react-native run-android --no-packager

4. Kullanışlı Kısayollar ve İpuçları

Uygulamayı Yenileme:

Metro terminalindeyken r tuşuna basın.

Emülatör ekranı seçiliyken klavyeden iki kez R (R + R) tuşuna basın.

Geliştirici Menüsü (Dev Menu):

Gerçek telefonda cihazı hafifçe sallayın.

Emülatörde Ctrl + M tuşlarına basın.

Emülatöre Görsel Ekleme (Admin Bölüm Ekleme Testi İçin):

Windows klasörünüzdeki herhangi bir görseli doğrudan emülatör ekranının üstüne sürükleyip bırakarak emülatör galerisine ekleyebilirsiniz.

5. Sık Karşılaşılan Hatalar ve Çözümleri

Hata / Durum

Çözüm

'adb' is not recognized

Ortam değişkenleri (PATH) ayarlı değilse komutu tam yolla çalıştırın: %LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe devices

Unable to load script / Kırmızı Ekran

adb reverse tcp:8081 tcp:8081 komutunu tekrar çalıştırıp uygulamayı yenileyin. Emülatörde hâlâ olmazsa Ctrl + M → Settings → Debug server host & port for device alanına 10.0.2.2:8081 yazıp yeniden başlatın.

emulator-5554 offline görünüyor

Terminalde sırasıyla adb kill-server ve adb start-server komutlarını çalıştırıp adb devices ile tekrar kontrol edin.

8081 Portu Dolu Uyarısı

PowerShell'de Get-NetTCPConnection -LocalPort 8081 | Select-Object OwningProcess ile portu kullanan PID numarasını bulun ve Stop-Process -Id <PID> -Force ile kapatıp tekrar deneyin.

.env Değişikliği Algılanmıyor

Sadece r tuşuyla yenilemek yetmez; Metro'yu Ctrl + C ile kapatıp npx react-native start --reset-cache ile yeniden başlatın.

Google Books HTTP 429 Uyarısı

.env dosyasındaki GOOGLE_BOOKS_API_KEY değerini ve Google Cloud Console'da Books API'nin etkin olduğunu kontrol edin. (Kota dolduğunda uygulama otomatik olarak Open Library yedeğine geçer.)
