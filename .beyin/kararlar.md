# Kararlar

Yalnız sona eklenir.

## [2026-12-09] Yereldeki commit edilmemiş işe dokunulmaz
Neden: Ağustos'tan kalan değişiklik kullanıcının yarım bıraktığı iş; testleri geçiyor ama commit
kararı ona ait.
Kapsam: `src/bot.js`, `src/coachTools.js`, `src/exerciseForm.js`, `src/exerciseSearch.js`,
`src/persona.js` ve ilgili testler.

## [2026-12-09] Yereldeki hareket formu işi commit edildi
Neden: Kullanıcı işin kapatılmasını istedi. "Yereldeki commit edilmemiş işe dokunulmaz" kararının yerine geçer.
Kapsam: commit 57372a1. Model yokken ya da hata verdiğinde eski davranış korunur: yalnız onaylı animasyonu
olan hareket için veri seti talimatı ve animasyon gönderilir.

## [2026-12-09] Kullanıcı komutları kayıt oluşturmaz, limite sayılmaz, grupta veri göstermez
Neden: Komutlar model maliyeti üretmez; profil ve kısıt bilgisi kişisel veridir.
Kapsam: `/program`, `/profil`, `/gunluk`, `/verimi_sil` yalnız özel sohbette çalışır. Bilinmeyen komutlar
eskisi gibi sessizce yok sayılır.

## [2026-12-09] /verimi_sil kullanıcı kaydını ve günlük sayacı bırakır
Neden: Kayıt ve sayaç da silinirse komut günlük mesaj limitini sıfırlamanın yolu olur.
Kapsam: Profil, programlar, günlük, taslaklar, mesajlar, oturumlar, loglar, geri bildirim ve görünen ad
silinir; Telegram ID'si ve `usage_daily` kalır. Tam silme admin komutu `/admin_delete_user` ile yapılır.

## [2026-12-09] Antrenman günlüğünde tarih "kaç gün önce" olarak alınır
Neden: Modelin bağlamında bugünün tarihi yok; mutlak tarih uydurabilir. `log_workout` `days_ago` (0-30) alır,
tarihi sunucu hesaplar (UTC).

## [2026-12-09] Gerçek veri setine bağlı test CI'da atlanır
Neden: Veri seti lisans gereği depoda tutulmuyor; CI'da indirmek lisans ve ağ bağımlılığı getirir.
Kapsam: `test/bootstrap.integration.test.js` veri seti yoksa gerekçesiyle "skipped" olur.

## [2026-12-09] /kaydet kullanıcı kaydı oluşturur
Neden: Model yokken kayıt eklemenin tek yolu bu komut; yazmak için kullanıcı satırı gerekir.
"Kullanıcı komutları kayıt oluşturmaz, limite sayılmaz, grupta veri göstermez" (2026-12-09) kararını daraltır:
kayıt oluşturmama kuralının tek istisnası argümanlı `/kaydet`. Limite sayılmama ve grupta çalışmama aynen geçerli.
Kapsam: `src/bot.js` `handleUserCommand`. Limite sayılıp sayılmayacağı kullanıcı kararına bırakıldı.

## [2026-12-09] Günlük ve limit günü Türkiye saatiyle, mevcut satırlar taşınmaz
Neden: Kullanıcılar Türkiye'de; UTC günü gece 00:00-03:00 arası kayıtları önceki güne yazıyordu.
"Antrenman günlüğünde tarih 'kaç gün önce' olarak alınır" (2026-12-09) kararındaki "(UTC)" kısmının yerine geçer;
`days_ago` yaklaşımı aynen sürer.
Kapsam: `todayIso` (Intl, Europe/Istanbul) günlük, `usage_daily` ve `/admin_usage` için tek kaynak.
Eski `workout_logs` satırları ve `usage_daily` anahtarları değiştirilmedi: düzeltme kayıtları başka güne taşır,
bu karar kullanıcıya ait. Oturum temizliği ve bilgi tabanı tarihleri UTC kaldı (kullanıcıya görünmez).

## [2026-12-09] Yük önerisi kuralı
Neden: Plan Aşama 2 deterministik, test edilebilir öneri istiyor; programdaki tekrar hedefi günlüğe bağlı değil.
Kapsam: Son 7 günde yapılmış ağırlıklı hareketin son iki antrenman günündeki (28 gün içinde) en ağır seti
karşılaştırılır. Yük aynı, set ve tekrar korunmuşsa artış (20 kg altı 1 kg, üstü 2,5 kg); aksi halde aynı yükte kal.
Vücut ağırlığı ve tek kayıtlı hareketlere öneri yok.

## [2026-12-09] Lint bağımlılıksız, yalnız sözdizimi
Neden: Yeni paket eklenmemesi istendi. Plan Aşama 0'daki "eslint + prettier" maddesinin yerine geçer.
Kapsam: `scripts/lint.js` (`node --check`, `debugger`, `test.only`). Stil ve kullanılmayan değişken denetimi yok.

## [2026-12-10] Yetki kapsamı (üst ajanın yorumu)
Kullanıcı 2026-12-10'da "her şeye yetkin var, inisiyatif al" dedi. Üst ajan bunu şöyle yorumladı: commit, merge,
push ve geri alınabilir tasarım kararları kapsamda. Hassas dosyaları (`.env`, allowlist dosyaları, veritabanı) okumak,
botu başlatmak ve mevcut kullanıcı verisini değiştiren migrasyon hâlâ kapalı.

## [2026-12-10] Günlük kayıt tavanı: kullanıcı başına 24 saatte 100 satır (ajan kararı)
Neden: `/kaydet` mesaj limitine sayılmıyor; `TELEGRAM_ALLOW_ALL=true` iken herkes sınırsız satır yazabiliyordu.
Mesaj limitine saymak yerine ayrı tavan seçildi: komut model maliyeti üretmez, günlük kaydı sohbet hakkını yememeli.
"/kaydet kullanıcı kaydı oluşturur" (2026-12-09) kararında kullanıcıya bırakılan "limite sayılsın mı" sorusunu
ajan kararıyla kapatır; kullanıcı değiştirebilir.
Kapsam: `logWorkout` içinde, `/kaydet` ve `log_workout` için ortak, adminler dahil. Pencere `created_at` üzerinden
kayan 24 saat: `days_ago` ile başka günlere yazmak tavanı aşmaz, saat dilimi hesabı gerekmez. Aşan çağrı hiç satır
yazmaz. 100 sabit: set set kaydeden yoğun bir gün 40-50 satır tutar. `/geri_al` hak açar; depolama yine sınırlı kalır.
Yeni tablo ya da sütun yok.

## [2026-12-10] /geri_al tek satır siler, onay istemez (ajan kararı)
Neden: Silme geri alınamaz; az silmek güvenli. Çağrı bazlı silme için satırları `created_at` ile gruplamak aynı
saniyedeki iki çağrıyı birleştirir, doğrusu yeni sütun ister. Silinen satır yanıtta gösterilir, kullanıcı yeniden girebilir.
Kapsam: çağıranın en büyük `id`'li `workout_logs` satırı; `log_workout` ile yazılmış olabilir. "Kullanıcı komutları
kayıt oluşturmaz, limite sayılmaz, grupta veri göstermez" (2026-12-09) kuralına uyar.

## [2026-12-10] PRAGMA user_version migrasyonu şimdilik yapılmadı (ajan kararı)
Neden: Bu turdaki işlerin hiçbiri şema değişikliği gerektirmedi; numaralanacak migrasyon yok. Mevcut düzen
(`CREATE TABLE IF NOT EXISTS` + `addColumnIfMissing`) eklemeli değişiklikler için yeterli ve tekrar koşulabilir.
Sürüm altyapısı şimdi eklenirse kullanıcı yokken gerçek veritabanında ilk kez koşan, işlevi olmayan bir kod olur.
Kapsam: Plan Aşama 3'teki madde, eklemeli olmayan ilk şema değişikliğine (sütun dönüştürme, veri taşıma) ertelendi.

## [2026-12-10] Yük önerisinde ad eşleme yalnız birebir eş anlamlı tablosuyla (ajan kararı)
Neden: `findExerciseByName` bulanık adımlar (LIKE, kelime eşleşmesi) içerir ve veri setinin yüklü olmasına bağlıdır;
yanlış birleştirme yanlış yük önerisi verir, kaçan birleştirme yalnız öneriyi eksik bırakır.
Kapsam: `canonicalExerciseName` (`aliasSeed` + kısaltma açılımı), yalnız `getLoadSuggestions` gruplamasında, okurken.
Kayıtlı adlar değişmez. "Yük önerisi kuralı" (2026-12-09) aynen geçerli.

## [2026-12-10] Test bağlamında yalıtım yoksa config hata verir (ajan kararı)
Neden: `node --test` doğrudan koşulunca yerel `.env` okunuyor, `DB_PATH` vermeyen dosya gerçek veritabanını açıyordu.
Yalıtımı kendiliğinden uygulamak yerine hata seçildi: `src` test desteğini içe aktarmaz, yanlış koşu sessizce geçmez.
Kapsam: `src/config.js`; `NODE_TEST_CONTEXT` ya da `--test` bayrağı varken `ENV_FILE` yoksa yüklenmez. Bu işaretler yokken
(`npm run bot`, `npm run backup`) davranış aynı. `--test` olmadan `node test/x.test.js` kapsam dışı kaldı.

## [2026-12-10] Yedek ayrı komut, bot kendisi almaz (ajan kararı)
Neden: Botun içine zamanlayıcı koymak kullanıcı yokken kendiliğinden çalışan kod demek; işletim sistemi zamanlayıcısı yeterli.
Kapsam: `npm run backup` (`scripts/backup.js`), `node:sqlite` `backup` ile. Varsayılan `./backups`, son 14 yedek. Silme yalnız
`fitzortness-YYYYAAGG-SSDDSS.db` adlarına uyar; kopya `integrity_check` geçmeden eski yedek silinmez. Plan Aşama 5'teki
"günlük veritabanı yedeği" maddesinin komut kısmını kapatır; zamanlama kullanıcıda.

## [2026-12-10] /profil yalnız hedef, seviye ve günü düzeltir (ajan kararı)
Neden: Bu üç alanın kapalı değer kümesi var (araç şeması, üreticinin 3-5 gün aralığı). Ekipman ve kısıt serbest metin:
motor ekipmanı veri setindeki İngilizce adla eşler, kısıtta yalnız bel, diz, omuzu tanır. Komut bunları kabul etse
tanınmayan değer sessizce yok sayılır.
Kapsam: `updateProfileField` (`src/coachTools.js`), mevcut satırda tek sütun `UPDATE`. Profil ya da kullanıcı kaydı oluşturmaz
("Kullanıcı komutları kayıt oluşturmaz, limite sayılmaz, grupta veri göstermez" (2026-12-09) aynen geçerli), aktif programı
değiştirmez. Yarım kalmış program taslağı aynı alanı taşıyorsa o da düzeltilir; yoksa taslak sonraki üretimde düzeltmeyi ezerdi.

## [2026-12-10] Konteynerde veri volume'da, gizli dosyalar ve veri seti imajın dışında (ajan kararı)
Neden: İmaj paylaşılırsa ya da silinirse token, kullanıcı ID'leri ve veritabanı onunla gitmesin. Veri seti 380 MB ve lisansı
ticari olmayan kullanımla sınırlı, depoda da yok; imaja gömmek onu dağıtmak olurdu.
Kapsam: Dockerfile `COPY . .` kullanmaz, yalnız `src`, `scripts`, `knowledge`, `media` kopyalar; `.dockerignore` ikinci engel.
`compose.yaml` `DB_PATH` ve `BACKUP_DIR` değerlerini `/app/data` ve `/app/backups` volume'larına sabitler (`environment`,
`env_file`'ı ezer; `.env`'deki göreli yol volume dışına düşmesin). Bind mount yerine adlandırılmış volume: Docker Desktop'ta
Windows klasörüne bağlı SQLite dosyasında kilitlerin doğru çalışacağına güvenmedim. Bedeli: yereldeki veritabanı kendiliğinden görünmez, elle taşınır.

## [2026-12-10] Konteynerde /tmp tmpfs, kilit koduna dokunulmadı (ajan kararı)
Neden: `botInstanceLock` kilidi `/tmp`'de PID ile tutar. Konteynerde bot her açılışta aynı PID'i alır; temiz kapanmayan konteyner
yeniden başlayınca eski kaydı canlı sanıp "already running" ile çıkardı. tmpfs her başlatmada boşalır.
Kapsam: `compose.yaml` içinde `tmpfs: /tmp` ve `init: true`. `docker run` ile elle başlatan `--tmpfs /tmp` vermezse sorun geri gelir.
Kodda "kayıtlı PID kendi PID'imse bayat say" düzeltmesi yapılmadı: aynı süreçte çift kilidi reddeden testle çelişir. Denenmedi.
