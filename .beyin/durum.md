# Durum
Tarih: 2026-12-09 · Dal: main · Son commit: eda2e9b (+ belge commit'i) · Yazan: Claude

## Şu an
Üst ajan dalı bağımsız doğruladı (testleri yeniden koştu) ve `main`'e ileri sararak birleştirdi. `main` GitHub'ın önünde; push bekliyor (bu ortamdan push engelli, kullanıcı atacak). Aşağıdaki dal ve birleştirme notları birleştirme öncesine aittir.
Dal `main`den (ecd6264) ayrıldı, push edilmedi, birleştirilmedi. Çalışma kopyası temiz.
`node --test`: 228 test, 228 geçti (Linux, Node 22.23; proje Node 24+ istiyor).
Temiz checkout'ta (.env, vendor/, yerel DB yok): 227 geçti, 1 gerekçeli atlandı (gerçek veri seti testi).
Bot bu oturumda çalıştırılmadı; yeni komutlar gerçek Telegram'da denenmedi.

## Yapılan
- Hareket formu işi commit edildi (`explain_exercise_form`). Model yokken/hata verince onaylı animasyonlu
  hareketler için veri seti talimatı doğrudan gönderiliyor (gerileme düzeltildi).
- CI: `.github/workflows/test.yml` (Node 24, `npm ci`, `npm test`).
- Kullanıcı komutları: `/program`, `/profil`, `/gunluk`, `/verimi_sil` (iki adımlı), `/help`. Telegram menüsü güncellendi.
- Ajan araçları: `get_active_program`, `log_workout`.
- Antrenman günlüğü: `workout_logs` tablosu, `src/workoutLog.js`.
- İç yapı: `src/adminCommands.js`, `src/userData.js` (ortak silme), `src/pollingBackoff.js` (3 sn → 60 sn).

## Sıradaki
1. Dalı gözden geçirip `main`e al, GitHub'da CI'ın Node 24 ile geçtiğini doğrula.
2. Yeni komutları gerçek botta dene (menü, `/verimi_sil onayla`, modelle `log_workout`).
3. Günlükten haftalık uyum ve yük önerisi (plan Aşama 2'nin kalanı).
4. `PRAGMA user_version` ile numaralı migrasyon; lint (bağımlılık eklemeden yapılmadı).

## Açık konular
- Windows'taki Node sürümü 24+ mı? Doğrulanmadı.
- Veri seti lisansı yalnız ticari olmayan kullanıma izinli; açık pilot ya da ücretli kullanımla çelişir.
- `/verimi_sil` Telegram ID'sini ve günlük sayacı bırakıyor (limit aşılmasın diye). Tam silme isteniyorsa karar gerek.
- Günlük ve limit tarihleri UTC; Türkiye saatiyle 00:00-03:00 arası kayıt önceki güne yazılır.
- Model yokken günlüğe kayıt eklenemez (yalnız `log_workout` aracı yazar); `/gunluk` okur.
- DB_PATH ayarlamayan bazı testler depo klasöründe koşunca `./data/fitzortness.db` dosyasını açıyor.
- Çoğu entegrasyon testi depo klasöründe koştuğu için yerel `.env` ve allowlist dosyalarını okur;
  yalnız yeni yazılanlar geçici klasörde koşuyor.

## Denendi, olmadı
- Arka planda (`nohup`) test koşmak: device_bash çağrısı bitince süreç ölüyor. Testler iki parça koşulmalı.
