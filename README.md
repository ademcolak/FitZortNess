# FitZortNess

Telegram üzerinde çalışan, Türkçe konuşan bir fitness koçu botu. Deterministik bir kural motoru (program üretimi, program analizi, split planlama) ile tool-calling destekli bir LLM ajanını birlikte kullanır: karar ve hesaplamayı motor yapar, doğal sohbeti model yönetir.

Projenin çıkış noktası bu [LinkedIn gönderisi](https://www.linkedin.com/posts/baki-gul_t%C3%BCrk-bir-geli%C5%9Ftirici-1324-fitness-egzersizini-activity-7477216804113805312-o8Uz). Egzersiz veri seti [hasaneyldrm/exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset) reposundan alınmıştır.

## Özellikler

- **Program üretimi ve analizi**: hedef, seviye, ekipman, sakatlık/kısıt bilgisine göre deterministik kural motoruyla haftalık program kurar; kullanıcının yazdığı veya fotoğrafını gönderdiği mevcut programı analiz eder.
- **LLM sohbet katmanı**: genel sohbeti ve program araçlarını (`prepare_training_program`, `analyze_training_program`, `get_active_program`, `explain_exercise_form`, `log_workout`, `discard_training_draft`) tool-calling ile yöneten bir ajan; OpenAI Responses API veya OpenAI-uyumlu yerel bir endpoint ile çalışabilir.
- **Görsel program okuma**: Telegram'a gönderilen ekran görüntüsü/fotoğraftan program satırlarını çıkarır ve aynı analiz motorundan geçirir.
- **Güvenlik/triyaj kuralları**: acil ve önleyici sağlık uyarıları modelden bağımsız, deterministik kurallarla tetiklenir.
- **Kaynaklı bilgi tabanı**: spor/antrenman iddiaları `knowledge/` altındaki şema doğrulanmış kaynaklardan gelir; marka tanımı, resmi kural ve güncelliği gereken iddialar birbirinden ayrılır.
- **Egzersiz görselleri**: onaylı GIF'ler yalnızca `media/exercise-media.json` manifestindeki lisanslı, hash doğrulanmış kaynaklardan sunulur (bkz. [media/README.md](./media/README.md)).
- **Kullanıcı komutları**: aktif programı ve profili görme, antrenman günlüğü özeti, kullanıcının kendi verisini silmesi (bkz. [Komutlar](#komutlar)).
- **Antrenman günlüğü**: kullanıcının sohbette bildirdiği hareket, set, tekrar ve ağırlık `log_workout` aracıyla kaydedilir; model yokken de `/kaydet` komutuyla aynı doğrulama kurallarıyla kayıt eklenir. `/gunluk` son kayıtları, haftalık özeti ve yük önerisini gösterir.
- **Admin araçları**: kullanıcı/kullanım/log/hata görüntüleme, oturum değerlendirme, geri bildirim özetleri ve veri silme komutları.

## Gereksinimler

- Node.js 24+
- Bir Telegram bot token'ı ([@BotFather](https://t.me/BotFather))
- Opsiyonel: sohbet katmanı için bir OpenAI API anahtarı veya OpenAI-uyumlu bir yerel/uzak endpoint

## Kurulum

```bash
npm install
cp .env.example .env
```

`.env` dosyasını doldur (bkz. [Ortam değişkenleri](#ortam-değişkenleri)).

Egzersiz veri setini indir (eğitim ve ticari olmayan kullanım koşullarını kabul ediyorsan):

```bash
git init vendor/exercises-dataset
git -C vendor/exercises-dataset remote add origin https://github.com/hasaneyldrm/exercises-dataset.git
git -C vendor/exercises-dataset fetch --depth 1 origin 43cf5cef31841e8ea50788d315ec73e2d6d232d0
git -C vendor/exercises-dataset checkout --detach FETCH_HEAD
```

Botu kullanabilecek Telegram kullanıcı ID'lerini `allowed-users.txt` dosyasına, admin ID'lerini `admin-users.txt` dosyasına (ya da `TELEGRAM_ADMIN_USER_IDS` ortam değişkenine) bir satıra bir ID gelecek şekilde ekle. Herkese açık bir pilot için `TELEGRAM_ALLOW_ALL=true` ayarlanabilir.

## Çalıştırma

```bash
npm run setup:check   # zorunlu dosyalar (.env, veri seti, medya manifesti) hazır mı kontrol eder
npm run bot           # veri setini/medyayı içe aktarır, smoke test çalıştırır, botu başlatır
npm run lint          # sözdizimi kontrolü (node --check), unutulmuş debugger / test.only
npm test              # birim ve entegrasyon testleri
npm run backup        # veritabanının tarihli yedeğini alır (bkz. Yedekleme)
```

## Yedekleme

```bash
npm run backup                       # ./backups altına, son 14 yedek kalır
npm run backup -- D:/yedek 30        # hedef klasör ve saklanacak yedek sayısı argümanla
```

`DB_PATH` ile gösterilen veritabanını SQLite'ın çevrimiçi yedekleme API'siyle kopyalar; bot çalışırken de alınabilir, kopya yalnız tamamlanmış yazmaları içerir. Dosya adı UTC zamanını taşır: `fitzortness-YYYYAAGG-SSDDSS.db`. Kopya bütünlük kontrolünden (`PRAGMA integrity_check`) geçtikten sonra aynı klasördeki eski yedeklerden en yeni N tanesi bırakılır; betik yalnız kendi adlandırdığı dosyaları siler. Varsayılan klasör ve sayı `BACKUP_DIR` ile `BACKUP_KEEP` ortam değişkenlerinden gelir, argüman verilirse argüman geçerlidir.

Bot yedeği kendisi almaz. Günlük yedek için komutu işletim sisteminin zamanlayıcısına (Windows Görev Zamanlayıcı, cron) bağla. Geri yüklemek için botu durdur, yedek dosyasını `DB_PATH` yoluna kopyala.

## Docker ile çalıştırma

Önce [Kurulum](#kurulum) adımlarını yap: `.env`, `allowed-users.txt`, `admin-users.txt` ve `vendor/exercises-dataset/data` hazır olmalı. Bunların hiçbiri imaja girmez ([.dockerignore](./.dockerignore) dışarıda tutar, [Dockerfile](./Dockerfile) yalnız `src`, `scripts`, `knowledge` ve `media` klasörlerini kopyalar). [compose.yaml](./compose.yaml) çalıştırırken `.env` değerlerini ortam değişkeni olarak verir, iki kullanıcı listesini ve veri setini salt okunur bağlar. Bu üç yoldan biri eksikse konteyner hata verip açılmaz.

```bash
docker compose build                      # imajı derler (Node 24 slim, root olmayan node kullanıcısı)
docker compose up -d                      # botu başlatır; aynı token ile yereldeki npm run bot kapalı olmalı
docker compose logs -f bot                # "FitZortNess bot running." satırını bekle
docker compose exec bot npm run backup    # konteyner içinde yedek alır
docker compose cp bot:/app/backups ./docker-backups   # yedekleri konteynerden dışarı kopyalar
docker compose down                       # durdurur; volume'lar kalır
```

Veritabanı `fitzortness-data` (`/app/data`), yedekler `fitzortness-backups` (`/app/backups`) adlı volume'da durur ve `docker compose down` ile silinmez. `docker compose down -v` ya da `docker volume rm` ikisini de siler. compose.yaml `DB_PATH` ve `BACKUP_DIR` değerlerini bu yollara sabitler; `.env` içindeki göreli yollar konteynerde geçerli olmaz.

Volume boş başlar, yereldeki `data/fitzortness.db` konteynerde görünmez. Mevcut veriyi taşımak için botu durdur, `npm run backup` ile yedek al ve ilk `up` öncesinde yedeği volume'a kopyala:

```bash
docker compose run --rm --no-deps -v ./backups:/from:ro --entrypoint cp bot /from/fitzortness-YYYYAAGG-SSDDSS.db /app/data/fitzortness.db
```

`npm run setup:check` konteynerde çalışmaz, çünkü `.env` dosyasını arar ve imajda o dosya yoktur. Kontrolü konteynerin dışında koş. Günlük yedek için `docker compose exec -T bot npm run backup` komutunu işletim sisteminin zamanlayıcısına bağla.

## Komutlar

Bot esas olarak serbest metinle kullanılır; komutlar kayıtlı veriyi görmek, silmek ve modelsiz günlük kaydı eklemek içindir. Komutlar günlük mesaj limitine sayılmaz. Kişisel veri içeren komutlar yalnızca özel sohbette çalışır.

| Komut | Açıklama |
| --- | --- |
| `/start` | Karşılama mesajı. |
| `/help` | Komut listesi (adminlerde admin komutlarıyla birlikte). |
| `/program` | Kayıtlı aktif antrenman programını gösterir; yoksa nasıl oluşturulacağını söyler. |
| `/profil` | Kayıtlı hedef, seviye, haftalık gün, ekipman ve kısıt bilgilerini gösterir. Üç alanı düzeltir: `/profil hedef kas\|yag\|kuvvet\|genel`, `/profil seviye baslangic\|orta\|ileri`, `/profil gun 3\|4\|5` (program üreticisinin desteklediği aralık). Yalnız kayıtlı profili değiştirir, profil ya da kullanıcı kaydı oluşturmaz; aktif program değişmez. Ekipman, kısıt ve diğer alanlar sohbetten, yeni program isterken güncellenir. |
| `/kaydet` | Model olmadan günlüğe kayıt ekler: `/kaydet bench press 3x8 60`. Ağırlık isteğe bağlıdır (ondalık için `62,5` ya da `62.5`); sona `dun` ya da `3 gun once` yazılabilir; birden fazla hareket `;` ile ayrılır. Sınırlar `log_workout` ile aynıdır (1-20 set, 1-200 tekrar, 0-1000 kg, en çok 30 gün önce, tek seferde 20 hareket). Kullanıcı başına son 24 saatte en çok 100 satır yazılır; bu tavan `log_workout` ile ortaktır ve günlük mesaj limitinden ayrıdır. Kayıtlı olmayan kullanıcı için kullanıcı kaydı oluşturur. |
| `/gunluk` | Son beş antrenman gününün kayıtlarını, son 7 gün ile önceki 7 günün toplamını, aktif programın haftalık gün hedefine uyumu ve yük önerisini gösterir. Öneri deterministiktir: hareketin son iki antrenman günündeki en ağır setini karşılaştırır; set ve tekrar korunduysa küçük bir artış (20 kg altında 1 kg, üstünde 2,5 kg), değilse aynı yükte kalmayı önerir. Bilinen eş anlamlı adlar (`bench`, `bench press`, `bb bench` gibi; `src/aliasSeed.js`) öneride aynı hareket sayılır; kayıtlı ad değişmez. |
| `/geri_al` | Kullanıcının en son yazılan tek günlük satırını siler ve sildiği satırı gösterir (`/kaydet` ya da sohbetten kaydedilmiş olabilir). `;` ile birden fazla hareket girildiyse her çağrı sondan bir satır siler. Onay istemez. |
| `/verimi_sil` | Kullanıcının kendi verisini siler. İki adımlıdır: önce ne silineceğini açıklar, `/verimi_sil onayla` ile siler. Telegram kullanıcı ID'si ve o günün mesaj sayacı (günlük limit için) kalır. |

Antrenman günlüğünün tarihleri ve günlük mesaj sayacı Türkiye saatine (Europe/Istanbul) göre tutulur. Bu değişiklikten önce yazılmış günlük satırları UTC gününü taşır ve olduğu gibi bırakılmıştır.

Admin komutları (`/admin_users`, `/admin_usage`, `/admin_logs`, `/admin_errors`, `/admin_evaluate`, `/admin_insights`, `/admin_feedback`, `/admin_reset_limit`, `/admin_clear_user`, `/admin_delete_user`, `/admin_clear_all`) yalnızca admin ID'lerine ve özel sohbette açıktır; silme komutları `CONFIRM` ister.

## Testler ve CI

`npm test` (`node --test`) tüm birim ve entegrasyon testlerini koşar. Testler geçici veritabanı kullanır ve yerel `.env` ile `allowed-users.txt` dosyalarını okumaz ([test-support/isolateDb.js](./test-support/isolateDb.js)); bu yalıtımı `npm test` yükler. Tek dosya için `npm test -- test/dosya.test.js` kullan. Dosyayı doğrudan `node --test test/dosya.test.js` ile koşarsan `src/config.js` yüklenmeyi reddeder: yerel `.env` okunmaz, gerçek veritabanı açılmaz. `--test` olmadan `node test/dosya.test.js` bu korumanın dışındadır, öyle koşma. Telegram ve model çağrıları sahte `fetch` ile karşılanır.

GitHub Actions ([.github/workflows/test.yml](./.github/workflows/test.yml)) her push ve pull request'te Node 24 ile `npm ci`, `npm run lint` ve `npm test` çalıştırır. `npm run lint` bağımlılıksızdır ([scripts/lint.js](./scripts/lint.js)): her `.js` dosyasını `node --check` ile denetler, unutulmuş `debugger` ve `test.only` satırlarını yakalar; stil ya da kullanılmayan değişken denetimi yapmaz. Egzersiz veri seti depoda tutulmadığı için ona bağlı tek test (`test/bootstrap.integration.test.js`) CI'da gerekçesiyle atlanır; veri seti indirilmiş yerel kurulumda koşar.

## Ortam değişkenleri

En önemlileri; tam liste için [.env.example](./.env.example):

| Değişken | Açıklama |
| --- | --- |
| `TELEGRAM_BOT_TOKEN` | Zorunlu. Bot token'ı. |
| `TELEGRAM_ALLOWED_USER_IDS_FILE` / `TELEGRAM_ALLOWED_USER_IDS` | İzinli kullanıcı listesi (dosya veya virgülle ayrılmış ID'ler). |
| `TELEGRAM_ADMIN_USER_IDS` | Admin komutlarına erişebilecek ID'ler. |
| `OPENAI_API_KEY` / `LLM_*` | Sohbet katmanı için model erişimi. Boş bırakılırsa bot yalnızca kural motoruyla, sabit metin yanıtlarıyla çalışır. |
| `DAILY_USER_MESSAGE_LIMIT` / `DAILY_TOTAL_MESSAGE_LIMIT` | Günlük kullanım limitleri. Gün, Türkiye saatine (Europe/Istanbul) göre gece yarısı döner. |
| `DB_PATH` | SQLite veritabanı yolu. |
| `BACKUP_DIR` / `BACKUP_KEEP` | `npm run backup` hedef klasörü (varsayılan `./backups`) ve saklanacak yedek sayısı (varsayılan 14). |

## Proje yapısı

```
src/
  bot.js              Telegram mesaj döngüsü, komut yönlendirme, oturum akışı
  userCommands.js      Kullanıcı komutları (/program, /profil, /kaydet, /gunluk, /geri_al, /verimi_sil, /help)
  adminCommands.js     Admin komutları ve sorguları
  userData.js          Kullanıcı verisi silme (admin ve kullanıcı komutları ortak kullanır)
  workoutLog.js        Antrenman günlüğü: kayıt, son kayıtlar, haftalık özet, yük önerisi
  pollingBackoff.js    Polling hatalarında üst sınırlı artan bekleme
  coachTools.js        LLM ajanının çağırabildiği araçlar (program üret/analiz et/oku, hareket formu, günlük, taslağı iptal et)
  openaiClient.js       Sohbet/agent isteklerini kurar, bilgi tabanı bağlamını ekler
  llmProvider.js        Responses / Chat Completions API istemcisi ve tool-calling döngüsü
  programEngine.js       Kural motoru: program üretimi ve analiz
  exerciseSearch.js       Egzersiz veri setinde arama ve eşleştirme
  knowledgeBase.js        Kaynaklı spor/antrenman bilgi tabanı erişimi
  safetyPolicy.js         Acil/önleyici sağlık triyaj kuralları
  conversationTracker.js  Oturum/konuşma kaydı ve analitik
  conversationContext.js  Tur bağlamı: kullanıcı/asistan mesajlarının kaydını tek yerden yönetir
  db.js                  SQLite şeması ve erişim katmanı
knowledge/    Kaynak, iddia ve spor tanımı JSON'ları (şema doğrulamalı)
media/        Onaylı egzersiz GIF manifesti ve atıflar
test/         Birim ve entegrasyon testleri (node --test)
```

## Lisans ve atıf

Egzersiz veri seti [hasaneyldrm/exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset) kaynağına aittir; eğitim ve ticari olmayan kullanım koşullarına tabidir. Egzersiz görselleri Wikimedia Commons'tan onaylı, lisans ve atıf bilgisi kayıtlı kaynaklardan sunulur (bkz. [media/ATTRIBUTIONS.md](./media/ATTRIBUTIONS.md)).
