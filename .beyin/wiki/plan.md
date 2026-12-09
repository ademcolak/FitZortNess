# İnceleme ve plan (2026-12-09)

Kapsam: ecd6264 + yereldeki commit edilmemiş değişiklikler. Testler koşuldu (194/194), bot çalıştırılmadı.

## Güçlü yanlar
- Karar ve hesap deterministik motorda, sohbet modelde; sınır net.
- Test kapsamı geniş: 30 test dosyası, entegrasyon testleri dahil.
- Güvenlik kuralları modelden bağımsız; medya lisans ve hash doğrulamalı; bilgi tabanı şemalı.

## Bulgular

### Yarım iş
- Hareket formu akışı LLM aracına taşınmış ama commit edilmemiş (bkz. durum.md).

### Ürün
- Kullanıcı komutu yalnız `/start` ve `/help`. Geri kalan her şey serbest metin.
- `workout_programs` tablosuna program yazılıyor ama hiçbir yerden okunmuyor. Kullanıcı kaydettiği
  programı geri isteyemiyor.
- Antrenman günlüğü ve ilerleme takibi yok. Bot program veriyor, sonrasını bilmiyor.
- Hatırlatma ya da botun kendiliğinden yazdığı mesaj yok.
- Kullanıcı kendi verisini silemiyor; silme yalnız admin komutlarında.
- Buton (inline keyboard) yok; onboarding soruları tamamen yazıyla.
- Onaylı egzersiz görseli 3 adet. Veri setinde 1300'den fazla hareket var.

### Mühendislik
- CI, lint ve format yok.
- `src/bot.js` 620 satır: polling döngüsü, mesaj akışı, 11 admin komutu ve admin SQL sorguları aynı dosyada.
- Şema değişiklikleri `addColumnIfMissing` ile elle; sürüm numarası yok.
- Polling hatasında sabit 3 saniye bekleme; artan bekleme yok.
- Çalıştırma yalnız yerel `npm run bot`. Dockerfile, servis tanımı, veritabanı yedeği yok.

### Lisans
- Veri seti eğitim ve ticari olmayan kullanım koşullu. Açık pilot ya da ücretli kullanım öncesi karar gerek.

## Plan

### Aşama 0: Temizle ve sabitle
- Yerel hareket formu işini commit et.
- GitHub Actions: Node 24, `npm ci`, `npm test`.
- eslint + prettier, `npm run lint`.
- Kabul: PR'da testler otomatik koşar.

### Aşama 1: Eksik kullanıcı akışları
- `/program`: aktif programı göster (tablo zaten dolu).
- `/profil`: kayıtlı hedef, seviye, ekipman, kısıtları göster ve düzelt.
- `/verimi_sil`: kullanıcının kendi verisini silmesi (admin silme kodu yeniden kullanılır).
- Onboarding'de seçenekli sorular için butonlar.
- Kabul: her komut için entegrasyon testi.

### Aşama 2: Antrenman günlüğü
- Yeni tablo: tarih, hareket, set, tekrar, ağırlık.
- Model aracı `log_workout`; serbest metinden ("bugün bench 3x8 60 kg") kayıt.
- Haftalık özet ve programa uyum; motor ilerlemeye göre yük önerir.
- Kabul: kayıt, özet ve öneri deterministik testlerle doğrulanır.

### Aşama 3: İç yapı
- Admin komutlarını `src/adminCommands.js` içine taşı, SQL'i `db.js` arkasına al.
- `PRAGMA user_version` ile numaralı migrasyonlar.
- Polling'de artan bekleme.

### Aşama 4: İçerik
- En sık sorulan 30-50 hareket için onaylı görsel (kullanım loglarından seç).

### Aşama 5: Sürekli çalıştırma
- Dockerfile + kalıcı volume, günlük veritabanı yedeği.
- Zamanlanmış hatırlatmalar (antrenman günü, haftalık özet).
- Lisans kararı bu aşamadan önce verilir.
