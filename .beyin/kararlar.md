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
