# Durum
Tarih: 2026-12-10 · Dal: claude/geri-al-kayit-siniri · Son commit: 96ad8f6 (+ bu kayıt) · Yazan: Claude

## Şu an
Dal `main`'den (8a41149) açıldı; dört iş commit'i ve bu kayıt var. `main`'e alınmadı, push edilmedi.
`npm test`: 246/246 (Windows, Node 24.16). `npm run lint`: 76 dosya, 0 sorun.
Bot bu oturumda çalıştırılmadı; `/geri_al` ve kayıt tavanı gerçek Telegram'da denenmedi.
Şema değişmedi, mevcut satırlara dokunan migrasyon yok.

## Yapılan
- Test yalıtımı: `test-support/isolateDb.js` artık `ENV_FILE` ve `TELEGRAM_ALLOWED_USER_IDS_FILE` değerlerini de
  geçici yollara çevirir, geçici klasör dışındaki `DB_PATH`'i ezer. Alt süreçler ortamı devraldığı için cwd depo
  olsa da yerel `.env` ve allowlist okunmaz. `config.js`: `ENV_FILE` yoksa eskisi gibi `.env`. Kanıt: `test/isolation.test.js`.
- `/geri_al`: çağıranın en son yazılan tek günlük satırını siler, sildiğini gösterir. Onay istemez, özel sohbet,
  kullanıcı kaydı oluşturmaz, menüde.
- Kayıt tavanı: kullanıcı başına kayan 24 saatte 100 satır, `logWorkout` içinde (`/kaydet` ve `log_workout` ortak).
- Yük önerisi: `aliasSeed` tablosundaki birebir eş anlamlılar tek hareket sayılır (`canonicalExerciseName`).
- `PRAGMA user_version` yapılmadı; neden kararlar.md'de.

## Sıradaki
1. Dalı gözden geçir, `main`'e al, CI'ı doğrula.
2. Gerçek botta dene: `/kaydet squat 5x5 80; plank 3x30`, `/geri_al` (plank silinmeli), `/gunluk`, menüde `/geri_al`.
3. Aşağıdaki açık konulardan karar gerekenleri kullanıcıya sor.

## Açık konular
- Eski günlük satırları UTC gününü taşıyor. Gece 00:00-03:00 (TR) arası girilmiş kayıtlar bir gün önce görünür.
  Düzeltme kayıtları başka güne taşır; kullanıcı kararı bekliyor, uygulanmadı.
- Limit sayacı: sürüm 00:00-03:00 (TR) arasında devreye girerse sayaç o gün bir kez 3 saat erken sıfırlanır.
- `/geri_al` tek satır siler; `;` ile girilen beş hareketi geri almak beş çağrı ister. Çağrı bazlı silme için
  satırlara çağrı kimliği (yeni sütun) gerekir. Kayıt düzeltme (silmeden değiştirme) komutu yok.
- `/geri_al` sohbetten (`log_workout`) yazılan satırı da siler ve yaş sınırı yoktur: art arda çağrı eski kayıtlara iner.
- Kayıt tavanı sabit (100) ve adminler için de geçerli. `/kaydet` hâlâ mesaj limitine sayılmıyor ve kullanıcı kaydı
  oluşturuyor; açık pilotta kullanıcı sayısına tavan yok.
- Eş anlamlı tablosu küçük ve İngilizce: "barfiks", "şınav" gibi Türkçe adlar ve tabloda olmayan yazımlar birleşmez.
  "curl", "row" gibi genel adlar tablodaki varsayılan harekete bağlanır (curl = dumbbell bicep curl).
- Yük önerisi programdaki tekrar hedefini bilmiyor; sabit adım kullanıyor. Vücut ağırlığı hareketlerine öneri yok.
- "Hafta" kayan 7 gündür, pazartesiden başlayan takvim haftası değil.
- Test yalıtımı yalnız `npm test` ile yüklenir. Tek dosyayı doğrudan `node --test` ile koşmak yerel `.env`'i okur,
  `DB_PATH` vermeyen dosyada gerçek veritabanını açar. `isolation.test.js` bu durumda kırmızı olur ama diğerlerini durdurmaz.
- Lint gerçek bir linter değil. eslint için bağımlılık kararı gerek.
- Veri seti lisansı yalnız ticari olmayan kullanıma izinli; açık pilot ya da ücretli kullanımla çelişir.
- `/verimi_sil` Telegram ID'sini ve günlük sayacı bırakıyor. Tam silme isteniyorsa karar gerek.

## Denendi, olmadı
- `node --check a.js b.js`: yalnız ilk dosyayı denetler. Lint bu yüzden dosya başına bir süreç açar (~3,5 sn).
- Arka planda (`nohup`) test koşmak: çağrı bitince süreç ölüyor.
- Git Bash'te `node -e '...'` içinde `(` geçen çok satırlı metin: kabuk sözdizimi hatası. Betiği dosyaya yazıp koş.
