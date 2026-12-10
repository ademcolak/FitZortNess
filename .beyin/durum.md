# Durum
Tarih: 2026-12-10 · Dal: main · Son commit: 45e078c (+ bu kayıt) · Yazan: Claude

## Şu an
main = origin/main, CI yeşil. Üst ajan her dalı okuyup testleri yeniden koşarak main'e aldı. `npm test` 260/260, `npm run lint` 79 dosya 0 sorun.
Bot hiçbir ajan oturumunda çalıştırılmadı. Aşağıdaki davranışların hiçbiri gerçek Telegram'da denenmedi.
Şema değişmedi, mevcut satırlara dokunan migrasyon yok. `npm run backup` gerçek veritabanına karşı koşulmadı.

## Yapılan: ajan kararıyla, main'de canlı
Botu main'den başlatınca yürürlükte olur. Hiçbiri veri taşımadı. Geri alma `git revert <hash>`; bu dalın ucunda tek tek denedim:
025bc6f, 96ad8f6, 2bef272 ve bu dalın üç commit'i temiz geri alınıyor, testler yeşil kalıyor. 460039f ve 7599f97 yalnız README'de
çakışıyor. 30ec7f5, 4209c17 ve e92e2ae kodda çakışıyor (sonraki commit'ler üstlerine kurulu); elle çözmek gerek, kapatma ayarı yok.
- Günlük ve limit günü Türkiye saatinde (30ec7f5). Geçişte sayaç bir kez 3 saat erken sıfırlanabilir. Geri alırsan gün yine UTC olur.
- `/kaydet` (4209c17, 025bc6f): mesaj limitine sayılmaz, kullanıcı kaydı oluşturur. Tavan 24 saatte 100 satır (7599f97), adminler dahil.
- `/geri_al` (460039f): tek satır siler, onay istemez, sohbetten yazılanı da siler, yaş sınırı yok. Silinen satır geri gelmez.
- `/gunluk` haftalık özet ve yük önerisi (e92e2ae). Eş anlamlı adlar birleşir (96ad8f6); "curl", "row" gibi genel adlar
  tablonun varsayılan hareketine bağlanır (curl = dumbbell bicep curl). Kayıtlı adlar değişmez.
- Bağımlılıksız lint (2bef272): sözdizimi, `debugger`, `test.only`. Botun davranışını etkilemez.

Son dal (`claude/yalitim-yedek-profil`), o da main'de:
- bd5b5b9 Test yalıtımı: `node --test test/x.test.js` doğrudan koşulursa `src/config.js` hata verip durur, yerel `.env` okunmaz,
  gerçek veritabanı açılmaz. Tek dosya için `npm test -- test/x.test.js`. `npm run bot` yolu aynı; alt süreç testiyle kanıtlı.
- e72a253 `npm run backup -- [klasör] [adet]`: `fitzortness-YYYYAAGG-SSDDSS.db` (UTC), varsayılan `./backups` ve son 14 yedek
  (`BACKUP_DIR`, `BACKUP_KEEP`). Bot çalışırken alınabilir. Bot yedeği kendisi almaz. Yalnız geçici test veritabanıyla denendi.
- 94cf5d3 `/profil hedef kas|yag|kuvvet|genel`, `/profil seviye baslangic|orta|ileri`, `/profil gun 3|4|5`. Yalnız mevcut profili
  değiştirir, kayıt oluşturmaz, aktif programa dokunmaz. Menüdeki `/profil` açıklaması değişti.

Docker (45e078c, `claude/docker-volume`): `Dockerfile`, `.dockerignore`, `compose.yaml`, README bölümü. Üst ajan Docker'ı açıp imajı derledi (sonra imajı silip
Docker'ı kapattı): imajda gizli dosya yok, `node` kullanıcısı, konteynerde `npm run backup` boş test DB'siyle çalıştı. `compose up` hiç koşulmadı; otomatik yeniden başlatma ilkesi bilerek kaldırıldı. Veritabanı ve yedekler `fitzortness-data` ve `fitzortness-backups` volume'unda; `.env`, kullanıcı
listeleri ve veri seti imaja girmez, çalıştırırken verilir ya da salt okunur bağlanır. `npm run bot` yolu değişmedi.

## Sıradaki: seni bekleyen
1. Botu başlatmadan önce `npm run backup` ile ilk yedeği al.
2. Botu başlat, birlikte deneyelim: `/help` ve menü, `/kaydet squat 5x5 80; plank 3x30`, `/geri_al` (plank silinmeli), `/gunluk`,
   `/profil`, `/profil gun 4`, `/program`, `/verimi_sil` (yalnız ilk adım), sohbetten "bugün bench 3x8 60 kg yaptım".
3. Eski günlük satırları UTC gününü taşıyor; 00:00-03:00 (TR) arası girilenler bir gün önce görünür. Taşınsın mı? Uygulanmadı.
4. `/verimi_sil` Telegram ID'sini ve günlük sayacı bırakıyor. Tam silme istiyor musun?
5. Veri seti lisansı ticari olmayan kullanıma izinli; açık pilot ya da ücretli kullanımdan önce karar gerek.
6. Lint gerçek bir linter değil. eslint için yeni bağımlılık kararı senin.
7. Günlük yedek istiyorsan `npm run backup` komutunu Windows Görev Zamanlayıcı'ya sen bağlarsın.
8. Docker: Docker Desktop'ı aç, `docker compose build`. Volume boş başlar; mevcut veritabanını taşıyıp taşımamak senin kararın
   (README'de komut var, denenmedi). Aynı token ile yerel bot ve konteyner birlikte çalışmasın.

## Açık konular
- `--test` olmadan `node test/x.test.js` koşmak korumanın dışında: Node o durumda sürece işaret bırakmıyor.
- `/profil` ekipman ve kısıtı düzeltmiyor. Motor ekipmanı veri setindeki İngilizce adla eşler, kısıtta yalnız bel, diz ve omuzu
  tanır; komut başka değer kabul etse kullanıcı dikkate alındığını sanar. Bu alanlar sohbetten, model eliyle güncelleniyor.
- Yedek dosyası şifresiz kişisel veri içerir; klasörü buluta eşitlemeden önce düşün. Geri yükleme elle (README).
- `/geri_al` tek satır siler; `;` ile girilen beş hareket beş çağrı ister. Kayıt düzeltme komutu yok.
- Kayıt tavanı sabit (100). Açık pilotta kullanıcı sayısına tavan yok.
- Eş anlamlı tablosu küçük ve İngilizce: "barfiks", "şınav" birleşmez.
- Yük önerisi programdaki tekrar hedefini bilmiyor, vücut ağırlığına öneri vermiyor. "Hafta" kayan 7 gün.
- Plan Aşama 5'ten kalanlar: Dockerfile derlendi ve doğrulandı; `docker compose up` (gerçek token, volume'lar, tmpfs kilit çözümü) denenmedi. Hatırlatmalar bilerek yapılmadı (lisans kararı ve senin onayın önce).

## Denendi, olmadı
- `node --check a.js b.js`: yalnız ilk dosyayı denetler. Lint bu yüzden dosya başına bir süreç açar.
- Arka planda (`nohup`) test koşmak: çağrı bitince süreç ölüyor.
- Git Bash'te `node -e '...'` içinde `(` geçen çok satırlı metin: kabuk sözdizimi hatası. Betiği dosyaya yazıp koş.
- Çalışma kopyası CRLF (autocrlf), Git Bash'in `grep`/`od` araçları bunu göstermiyor. Betikle metin değiştirirken satır sonunu LF varsayma.
- `NODE_TEST_CONTEXT`, `--test-isolation=none` ile koşunca ayarlanmıyor; koruma bu yüzden `--test` bayrağına da bakıyor.
