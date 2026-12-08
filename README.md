# Tork World Studio v0.1
Türkçe Android 9+ uygulaması. Açık gri dikey menüler; keşif ekranında otomatik yatay tam ekran. Solda dokununca çıkan joystick; sağ ekranda parmak sürükleyerek bakış, kamera düğmesi yok. WebGL2/Three.js yerel paket.
## Kullanım
Yeni Dünya > şehir araması veya elle koordinat gir > 500 m / 1 km / 1,5 km kare bölge oluştur. Harita indirildikten sonra Projeler bölümünde kalır ve uçak modunda açılabilir. Arama GeoNames/Open-Meteo, bina ve yol verileri Overpass/OpenStreetMap, yükseklik isteğe bağlı Copernicus DEM/Open-Meteo. Servis hatasında boş dünya uydurulmaz; DEM alınamazsa düz arazi kullanılır ve belirtilir.
## Özellikler
- Gerçek bina ayak izleri ve yol eksenleri; varsa yükseklik/kat verisi. Otomatik tekrarlanan pencere/cephe, çatı, asfalt, kaldırım, çimen ve ağaç dokuları. Binaların gerçek fotoğrafı veya mimari ayrıntılarının birebir kopyası değildir.
- İlk şahıs yürüyüş, bina çarpışması, minimap, duraklatma, gündüz/gece ve hassasiyet ayarları.
- Geometriler malzeme ve 100 m hücreye göre gruplanır; görüş alanı ayıklaması, uzak sis, piksel oranı ve kare hızı sınırı. İlk sürüm tüm seçili küçük bölgeyi RAM'e alır; gerçek dinamik parça akışı, araç sürüşü, NPC ve ayrıntılı şehir editörü henüz yok.
- Tek dosyalı dokulu GLB (glTF 2.0) ve tek HTML5 (JavaScript, CSS ve harita verisi gömülü) dışa aktarımı. Tarayıcıda HTML açılırken WebGL2 gerekir.
## Veri koşulları
OpenStreetMap contributors / ODbL: https://www.openstreetmap.org/copyright — dışa aktarılan harita türevlerinin lisans/attribution yükümlülükleri geçerlidir. Overpass kamu sunucusu test amaçlı, küçük kullanıcı başlatımlı istekler, toplu indirme veya ticari ölçek için kendi servisiniz gerekir.
Open-Meteo GeoNames arama ve Copernicus DEM: https://open-meteo.com/en/docs ; ücretsiz uç noktalar ticari olmayan kullanım içindir. Ticari dağıtım için uygun veri servis planı/alternatif gereklidir. Three.js MIT: https://github.com/mrdoob/three.js.
## Derleme
GitHub Actions Node 22, npm, Java 17, Gradle 8.9 ve SDK 35. npm test koordinat, yükseklik ve çarpışma hesaplarını kontrol eder. npm run build yerel Three.js paketini Android assets'e yazar. Releases v0.1.0 test APK'sı. Fiziksel telefon, canlı veri servisleri, GLB/HTML içe aktarım ve performans henüz doğrulanmamıştır.

## v0.1.1
HTTP 502/503/504, 408/429 ve bağlantı hatalarında iki Overpass sunucusu sırayla denenir (overpass-api.de ve overpass.private.coffee). Başarısız veya eksik sorgu sonucu kaydedilmez. 400/403 gibi istemci/yetki hataları tekrar denenmez. Yedek sunucu durumu ekranda gösterilir. Harita boyutu otomatik küçültülmez. Sunucu kullanılabilirliği garanti değildir.

## v0.2 – Büyük dünyalar
Ayarlar ve dünya oluşturma ekranında 1,5–30 km kare dünya boyutu (0,5 km artış). Merkez 1,5 km indirilir. 1 km aralıkla 1,5 km örtüşen veri pencereleri, yürürken tek tek istenir, diske kaydedilir ve bir önceki sahne boşaltılır. Yalnızca kayıtlı bölgeler çevrimdışı kullanılabilir. İnternet veya sunucu hatasında mevcut bölgede kalınır; başarısız geçiş 60 saniye sonra tekrar denenebilir. Tüm dünya toplu olarak indirilmez; GLB ve HTML dışa aktarım şimdilik merkez 1,5 km ile sınırlı. Yükseklik örnekleri farklı bölgeler arasında yaklaşık olup geçişte fark oluşabilir. Kamu Overpass sunucuları toplu kullanım için uygun değildir. Fiziksel cihaz testi gerekli.

## v0.3 — Seçilebilir HTML5 alanı
Dışa Aktar > HTML5 Bölge Seç: 1,5–5 km kare, 500 m artış, proje sınırları içinde kaydırılabilir seçim; küçük eski projeler mevcut boyutla sınırlıdır. Harita şematiktir, merkezde gerçek OSM yol çizgileri ve kayıtlı parçalar işaretlenir. Seçili alanı kapsayan örtüşmeli veri parçaları sırayla okunur/indirilir ve tek HTML dosyasına yazılır. Dosya kendi yerel Three.js motorunu, CSS, dokuların üretim kodunu ve gerekli veri parçalarını içerir; açıldığında ağ isteği olmadan bölgesel 3D sahne yükler. Oynanabilir sınır seçili kareye göre uygulanır, örtüşme için yakın çevre verileri dosyada bulunabilir. Başarısız/iptal edilen dışa aktarımın geçici dosyası silinir; indirilen bölgeler tekrar kullanılabilir. 48 MiB HTML sınırı yoğun şehirlerde daha küçük alan seçmeyi gerektirebilir. GLB merkez bölgeyle sınırlı kalır. Kamu harita servislerinin kota/erişim koşulları geçerlidir. Dosya tarayıcı WebGL2 gerektirir; yatay kilit tarayıcı izinlerine bağlıdır. Gerçek cihaz ve çevrimdışı tarayıcı testi gerekli.

## v0.4 — Fotoğraf dokuları
Derlemede CC0 Poly Haven yüzey taramaları (asfalt, kaldırım, çimen, beton, çatı ve tuğla), Scouser şehir cephe paketi (en fazla 30 kullanılabilir cephe) ve RooMan93 fotoğraf kaynaklı pencere dokusu indirilip yerel JS paketine gömülür. Kaynaklar ve işlenmiş görüntü SHA256 değerleri APK lisans dosyasındadır. Bina adresine özel fotoğraf eşleştirilmez. Düşük/dengeli/yüksek kalitede 256/512/1024 doku; yüzey normal haritaları, fotoğraf cepheleri, yükseltilmiş bordür/kaldırım, kent zemini ve sokak lambaları; yüksek kalite modunda yakın gölge haritası. HTML çıktısı doku paketini de içerir, GLB kaplamaları gömülür. Bina ayak izleri ve gerçek kat bilgileri korunur. Balkon detay geometrisi, tam kavşak birleşim algoritması, gerçek bina fotoğraf eşleme ve LOD henüz tamamlanmamıştır. Doku kaynakları CI sırasında alınır; kaynak sunucu ve gerçek cihaz performansı doğrulanmalıdır.

Bina etiketi tuğla olan yüzeylerde fotoğraf kaynaklı tuğla ve pencere dokuları ayrı yüzeyler halinde kullanılır; OSM balkon etiketi varsa basit balkon geometrisi eklenir. Yol düğümlerinde asfalt birleşim yüzeyi eklenir, kavşaklarda kaldırım kesilir. Bunlar yaklaşık geometridir, birebir mimari veya trafik geometrisi değildir.
