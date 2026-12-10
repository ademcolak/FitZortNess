# Log

Yalnız sona eklenir. Başlık biçimi: `## [YYYY-AA-GG] tür | başlık`

## [2026-12-09] kur | .beyin kuruldu
Depo incelendi, 194 test geçti, plan yazıldı. Yerelde commit edilmemiş hareket formu işi bulundu.

## [2026-12-09] geliştirme | Kullanıcı akışları, CI, antrenman günlüğü
`claude/kullanici-akislari` dalında: hareket formu işi commit edildi (modelsiz gerileme düzeltildi), CI eklendi,
`/program` `/profil` `/gunluk` `/verimi_sil` `/help` komutları, `get_active_program` ve `log_workout` araçları,
admin komutları ayrı modüle taşındı, polling'e artan bekleme geldi. 228 test geçti. Push ve birleştirme yapılmadı.

## [2026-12-09] duzelt | Testler gercek veritabanindan ayrildi
`bootstrap.test.js` ve `programEngine.test.js` `DB_PATH` vermedigi icin `./data/fitzortness.db` dosyasini acip migrasyon kosuyordu.
`npm test` artik `test-support/isolateDb.js` ile gecici veritabani kullaniyor. 228/228, gercek dosyanin degisim zamani sabit kaldi.

## [2026-12-09] birlestir | Dal main'e alındı
Üst ajan testleri yeniden koşup dalı `main`'e ileri sardı. Push kullanıcıda.

## [2026-12-09] geliştirme | Günlük özeti, /kaydet, Türkiye saati, lint
`claude/gunluk-ozet-kayit-saat` dalında dört commit: `/gunluk` haftalık özet ve yük önerisi, modelsiz `/kaydet`,
günlük ve limit sayacı Europe/Istanbul gününe geçti (migrasyon yok), bağımlılıksız `npm run lint` ve CI adımı.
239 test geçti. Push ve birleştirme yapılmadı.

## [2026-12-09] birleştirme | claude/gunluk-ozet-kayit-saat doğrulandı, main'e alındı, push edildi; CI yeşil (lint adımı ilk kez koştu).

## [2026-12-10] geliştirme | Test yalıtımı, /geri_al, kayıt tavanı, eş anlamlı ad eşleme
`claude/geri-al-kayit-siniri` dalında dört commit: testler yerel `.env`, allowlist ve kabuktaki `DB_PATH`'ten ayrıldı;
`/geri_al` son günlük satırını siler; kullanıcı başına 24 saatte 100 satır tavanı; yük önerisinde "bench" ile
"bench press" tek hareket. `user_version` migrasyonu gereksiz bulundu, yapılmadı. 246 test geçti, lint temiz.
Push ve birleştirme yapılmadı.

## [2026-12-10] birleştirme | claude/geri-al-kayit-siniri doğrulandı, main'e alındı, push edildi; CI yeşil.

## [2026-12-10] geliştirme | Test yalıtımı koruması, veritabanı yedeği, /profil düzeltme
`claude/yalitim-yedek-profil` dalında üç commit: `node --test` doğrudan koşulursa config yüklenmez; `npm run backup` tarihli
yedek alır ve son 14'ü tutar; `/profil` hedef, seviye ve haftalık günü düzeltir. Ekipman ve kısıt düzeltmesi bilerek yapılmadı.
258 test geçti, lint temiz. Bot çalıştırılmadı, yedek gerçek veritabanına karşı koşulmadı. Push ve birleştirme yapılmadı.

## [2026-12-10] birleştirme | claude/yalitim-yedek-profil doğrulandı (258 test), main'e alındı, push edildi.

## [2026-12-10] geliştirme | Dockerfile, compose.yaml, .dockerignore
`claude/docker-volume` dalında tek commit (45e078c): Node 24 slim imaj, root olmayan kullanıcı, veritabanı ve yedekler adlandırılmış
volume'da, gizli değerler `env_file` ile, kullanıcı listeleri ve veri seti salt okunur bağlı. `.dockerignore` ve Dockerfile'ın
kopyaladığı klasörler testle sabit. 260 test geçti, lint temiz. Docker daemon kapalıydı: imaj derlenmedi, konteyner çalıştırılmadı.
Push ve birleştirme yapılmadı.

## [2026-12-10] doğrulama | Docker imajı üst ajanca derlendi: gizli dosya yok, node kullanıcısı, konteynerde yedek çalıştı. compose'tan restart ilkesi kaldırıldı (bot kendiliğinden başlamasın). Dal main'e alındı.
