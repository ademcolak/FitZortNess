# Durum
Tarih: 2026-12-09 · Dal: main · Son commit: c453a48 (+ bu kayıt) · Yazan: Claude

## Şu an
`claude/gunluk-ozet-kayit-saat` üst ajanca doğrulanıp `main`'e alındı ve push edildi; CI (lint adımıyla) yeşil. Çalışma kopyası temiz.
`npm test`: 239/239 (Windows, Node 24.16). `npm run lint`: 75 dosya, 0 sorun.
Bot bu oturumda çalıştırılmadı; `/kaydet` ve yeni `/gunluk` çıktısı gerçek Telegram'da denenmedi.

## Yapılan
- `/gunluk`: son 7 gün ile önceki 7 gün, aktif programın haftalık gün hedefine uyum, yük önerisi.
  Öneri `src/workoutLog.js` içinde `getLoadSuggestions`; kural için kararlar.md.
- `/kaydet`: model olmadan günlük kaydı. Biçim: `/kaydet bench press 3x8 60`, sona `dun` ya da `3 gun once`,
  birden fazla hareket `;` ile. Ayrıştırıcı `parseWorkoutText`; aralık kontrolleri `logWorkout` içinde ortak.
- Tarihler Türkiye saatiyle: `todayIso` (Intl, Europe/Istanbul). Günlük, limit sayacı ve `/admin_usage` aynı günü
  kullanır. `/program` ve `/profil` tarihleri yalnız gösterimde çevrilir. Mevcut satırlara dokunulmadı.
- Lint: `scripts/lint.js`, `npm run lint`, CI adımı. Yalnız sözdizimi, `debugger` ve `test.only` yakalar.

## Sıradaki
1. Dalı gözden geçir, `main`e al, CI'da lint ve test adımlarının geçtiğini doğrula.
2. Gerçek botta dene: `/kaydet bench press 3x8 60`, `/gunluk`, menüde `/kaydet` görünüyor mu.
3. Aşağıdaki açık konulardan karar gerekenleri kullanıcıya sor.
4. `PRAGMA user_version` ile numaralı migrasyon (plan Aşama 3).

## Açık konular
- Eski günlük satırları UTC gününü taşıyor. Gece 00:00-03:00 (TR) arası girilmiş kayıtlar bir gün önce görünür.
  `created_at` saati 21:00 UTC ve sonrası olan satırlar bir gün ileri alınarak düzeltilebilir; bu kayıtları başka
  güne taşıdığı için uygulanmadı, kullanıcı kararı bekliyor.
- Limit sayacı: yeni sürüm 00:00-03:00 (TR) arasında devreye girerse sayaç o gün bir kez 3 saat erken sıfırlanır.
  Başka etkisi yok, satır silinmez.
- `/kaydet` günlük mesaj limitine sayılmıyor ve kullanıcı kaydı oluşturuyor. Allowlist doluyken yalnız izinli
  kullanıcılar yazar; `TELEGRAM_ALLOW_ALL=true` ile herkes limitsiz satır yazabilir. Limite sayılsın mı?
- `/kaydet` ağırlığı set x tekrardan sonra bekler; başa yazılırsa kaydetmez, kullanımı gösterir.
  Tek kaydı silen ya da düzelten komut yok.
- Yük önerisi programdaki tekrar hedefini bilmiyor; sabit adım kullanıyor (20 kg altı 1 kg, üstü 2,5 kg).
  Vücut ağırlığı hareketlerine öneri yok. Hareket adları yalnız harf büyüklüğü yok sayılarak eşleşir
  ("bench" ile "bench press" ayrı hareket sayılır).
- "Hafta" kayan 7 gündür, pazartesiden başlayan takvim haftası değil.
- Lint gerçek bir linter değil: kullanılmayan değişken, stil, tanımsız ad yakalamaz. eslint için bağımlılık kararı gerek.
- Veri seti lisansı yalnız ticari olmayan kullanıma izinli; açık pilot ya da ücretli kullanımla çelişir.
- `/verimi_sil` Telegram ID'sini ve günlük sayacı bırakıyor. Tam silme isteniyorsa karar gerek.
- Bazı eski entegrasyon testleri depo klasöründe koştuğu için yerel `.env` ve allowlist dosyalarını okur.

## Denendi, olmadı
- `node --check a.js b.js`: yalnız ilk dosyayı denetler. Lint bu yüzden dosya başına bir süreç açar (~3,5 sn).
- Arka planda (`nohup`) test koşmak: çağrı bitince süreç ölüyor.
