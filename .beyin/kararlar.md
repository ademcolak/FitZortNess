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
