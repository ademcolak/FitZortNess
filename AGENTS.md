<!-- beyin:start -->
## Proje hafızası (.beyin/)

Bu repo, oturumlar ve asistanlar arası hafızayı `.beyin/` klasöründe tutar. Hangi asistan olursan ol aynı dosyaları kullan.

- İşe başlamadan önce `.beyin/durum.md` dosyasını oku. Daha fazlası gerekirse `.beyin/index.md` üzerinden ilgili sayfaya git.
- `durum.md`: son checkpoint. Her kayıtta baştan yazılır, 60 satırı geçmez. Başlıkları: Şu an, Yapılan, Sıradaki, Açık konular, Denendi olmadı. İlk satırda tarih, dal ve son commit.
- `kararlar.md`: kararlar ve nedenleri. Yalnız sona eklenir. Eski karar değişmez, yerine geçen yeni karar eskisine atıf yapar.
- `log.md`: kronolojik kayıt. Yalnız sona eklenir. Başlık biçimi `## [YYYY-AA-GG] tür | başlık`.
- `wiki/<konu>.md`: kalıcı bilgi (mimari, tuzaklar, kurulum). Yeni sayfa açınca `index.md` dosyasına bir satır ekle.
- Commit attıktan sonra ya da istenen iş bitince sorulmadan checkpoint al, tek satırla haber ver. Kullanıcı "kaydet" ya da "checkpoint" dediğinde de al. Bunun için `beyin` skill'inin kaydet adımlarını uygula. Skill yoksa: `durum.md` dosyasını baştan yaz, `log.md` dosyasına kayıt ekle, yeni karar varsa `kararlar.md` dosyasına ekle.
- Koddan ya da git geçmişinden okunabilen şeyi yazma. Gizli anahtar, parola, kişisel veri yazma.
<!-- beyin:end -->
