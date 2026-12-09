# Durum
Tarih: 2026-12-09 · Dal: main · Son commit: ecd6264 · Yazan: Claude

## Şu an
Proje zaten kurulu (`node_modules`, `.env`, veri seti, veritabanı yerinde). `origin/main` ile aynı commit'te.
Çalışma kopyasında Ağustos'tan kalma commit edilmemiş iş var: hareket formu akışı sabit şablondan LLM
aracına (`explain_exercise_form`) taşınmış. 6 kaynak/test dosyası değişik, 1 yeni entegrasyon testi
(`test/exerciseFormConversation.integration.test.js`).
Bu çalışma kopyasıyla `node --test`: 194 test, 194 geçti (Linux, Node 22.23; proje Node 24+ istiyor).
Commit edilmemiş ayrıca: `.beyin/`, `AGENTS.md`, `CLAUDE.md`.

## Yapılan
- Depo incelendi, testler koşuldu, bulgular ve plan yazıldı: wiki/plan.md.
- Koda dokunulmadı.

## Sıradaki
1. Yereldeki hareket formu değişikliğini gözden geçirip commit et (kullanıcı kararı).
2. GitHub Actions ile `npm test` (Node 24).
3. Kullanıcı komutları: aktif programı göster, kendi verimi sil.

## Açık konular
- Windows'taki Node sürümü 24+ mı? Doğrulanmadı.
- Egzersiz veri seti yalnız ticari olmayan kullanıma izinli; botun herkese açılması ya da ücretli olması
  bu lisansla çelişir.
- `git status` README ve `conversationContext` dosyalarını da değişmiş gösterebilir; fark yalnız satır sonu.

## Denendi, olmadı
- Yok.
