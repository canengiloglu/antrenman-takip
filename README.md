# Antrenman Takip (PWA)

iPhone için Türkçe, çevrimdışı çalışan antrenman ve esneme takip uygulaması. Derleme adımı
yok, dış kütüphane ya da web fontu yok; tüm veri cihazda (localStorage) durur.

v2: iOS yerel görünüm (koyu mod sistem renkleri, inset grouped listeler, alt sekme çubuğu,
yüzen dinlenme sayacı) ve her seansın başında o güne ait katlanabilir ısınma kartı.

## Yapı

| Dosya | Ne yapar |
|---|---|
| `index.html` | Tek sayfa iskeleti, iOS meta etiketleri |
| `style.css` | iOS koyu mod görünümü: sistem yazı tipi, `#000`/`#1C1C1E` zemin, tek vurgu rengi iOS yeşili `#30D158`, ≥44 px dokunma alanı, çentik (safe-area) uyumu |
| `program.js` | **Program, ısınma ve esneme verisi** — tek kaynak |
| `logic.js` | Saf mantık: gün seçimi, dinlenme süresi, ilerleme önerisi, bonus-hafta kuralı, esneme serisi |
| `app.js` | Arayüz, kayıt, dinlenme sayacı, yedek |
| `sw.js` | Service worker — tüm dosyaları önbelleğe alır (çevrimdışı) |
| `manifest.webmanifest` | PWA bilgisi (standalone) |
| `icons/` | Uygulama ikonları: siyah zemin, iOS yeşili dambıl (`node tools/make-icons.js` ile üretilir) |
| `tests/run.js` | Bağımlılıksız testler: `node tests/run.js` |

## Program dosyasını düzenleme

Programın kaynağı vault'taki `50-Antrenman/Antrenman Programı.md` ve `Esneme Rutini.md`
dosyalarıdır; değişiklik önce orada yapılır, sonra `program.js`'e aynen işlenir.

- Seanslar `PROGRAM.sessions` altında (`ustA`, `altA`, `ustB`, `altB`, `bonus`). Her hareket bir
  satır: `name`, `sets`, `reps: [alt, üst]` (ya da `'maks'`), `rest` (ör. `'2-3 dk'`, `'60-90 sn'`),
  `note`, `unit` (`'kg'` / `'lbs'`), `type`.
- `type`: `weight` (ağırlık x tekrar), `pullup` (tekrar + isteğe bağlı ek ağırlık), `max`
  (maks tekrar), `cardio` (dakika; `minutes: [alt, üst]`).
- `key` hareketin kalıcı kimliğidir; aynı hareket farklı seanslarda aynı `key`'i kullanır ki
  "Son:" değerleri ve geçmiş paylaşılsın. **Var olan bir key'i değiştirme**, geçmiş kayıtlar ona
  bağlı. Yeni hareket için yeni key ver.
- Aynı `superset` değerini taşıyan hareketler tek kartta gösterilir; dinlenme sayacı turun son
  hareketinden sonra başlar.
- `skipOnBonusWeek: true`: aynı hafta (Pazartesi başlangıçlı) Cumartesi bonus seansı
  kaydedildiyse hareket "Bu hafta atla" olarak soluk gelir.
- Gün → seans eşlemesi `PROGRAM.schedule` (0 = Pazar … 6 = Cumartesi; `null` = dinlenme).
- Esneme listesi `PROGRAM.stretches`.
- Isınma `PROGRAM.warmups` altında, seans anahtarıyla (`ustA` ve `ustB` aynı listeyi kullanır).
  Kaynak: vault'taki `Antrenman Programı.md` → "Isınma protokolü (gün gün)". Her madde
  `{ text }`, rampa setleri `{ text, sub: [...] }`; `text` vault'taki maddenin aynısıdır. Vault
  değişince buraya aynen işle; `node tests/run.js` vault dosyası bulunursa (repo ile vault yan
  yana, ya da `GLOWUP_VAULT_MD` ortam değişkeni) maddeleri metin metin karşılaştırır.
- Hareket birimi uygulamada birim düğmesine dokunarak da değiştirilebilir (cihazda saklanır).

Değişiklikten sonra:

1. `node tests/run.js` çalıştır.
2. `sw.js` içindeki `CACHE` sürümünü artır (şu an `glowup-tracker-v3` → `-v4`). Artırmazsan telefon
   eski sürümü önbellekten göstermeye devam eder.
   `glowup-tracker-` önekini değiştirme: aynı adreste başka uygulamalar da olduğundan `sw.js` yalnız bu önekle başlayan eski önbellekleri siler.

## Yerel deneme

```
python -m http.server 8765
```

Tarayıcıda `http://127.0.0.1:8765/` aç.

## iPhone'a kurulum

1. Yayınlanan adresi (GitHub Pages) **Safari**'de aç.
2. **Paylaş** düğmesi → **Ana Ekrana Ekle** → Ekle.
3. Ana ekrandaki ikondan aç; tam ekran çalışır, ilk açılıştan sonra internet gerekmez.

Güncelleme: uygulamayı kapatıp yeniden aç; yeni sürüm arka planda iner, bir sonraki açılışta
görünür.

## Yedekleme

Veri yalnız bu cihazda, uygulamanın tarayıcı deposundadır. Uygulama ana ekrandan silinirse ya da
Safari web sitesi verisi temizlenirse kayıtlar gider; iOS uzun süre açılmayan sitelerin verisini
de silebilir. Bu yüzden:

- **Yedek → Dışa aktar** ile düzenli (ör. haftada bir) JSON yedek al; iOS'ta paylaşım sayfası
  açılır, "Dosyalar'a Kaydet" ile iCloud Drive'a koy.
- **Yedek → İçe aktar** ile JSON'u geri yükle. İçe aktarma, onaydan sonra cihazdaki mevcut verinin
  **tamamen yerini alır**.

## Kullanım notları

- Gün açıldığında seans otomatik seçilir (Pzt Üst A, Salı Alt A, Cuma Üst B, Cmt Bonus, Pazar
  Alt B; Çar/Per dinlenme). Başka seans ana ekrandan seçilebilir.
- Alanlar önceki seansın değerleriyle dolu gelir; ✓ seti işaretler ve dinlenme sayacını başlatır
  (aralıkta alt değer). Bir setin ağırlığını değiştirince işaretlenmemiş sonraki setlere taşınır.
- Yarım seans her tuşta kaydedilir; uygulama kapanıp açılınca kaldığı yerden devam eder.
- "Seansı bitir" yalnız işaretli setleri, tarih ve süreyle kaydeder.
- Seans ekranının en üstünde **Isınma** kartı: maddeye dokun → işaretlenir; rampa maddesinde
  her set ayrı işaretlenir (üst maddeye dokunmak hepsini birden işaretler). Hepsi bitince kart
  "Isınma tamam" olarak kapanır; başlığa dokunarak yeniden açılır. Isınma işaretleri seansla
  birlikte saklanır (`warmup` alanı), Geçmiş'te "ısınma 9/9" olarak görünür; "Son:" değerlerini
  ve ilerleme önerisini etkilemez.
- Dinlenme sayacı altta yüzen kapsüldür: +30 sn ya da Atla.

## Veri uyumluluğu

localStorage anahtarı (`glowup-tracker.v1`) ve kayıt biçimi v1 ile aynıdır; v1'de girilen
kayıtlar v2'de aynen görünür. v2 yalnız isteğe bağlı `warmup` alanını ekler (yarım seansta
`active.warmup`, biten seansta `sessions[].warmup`); eski kayıtlarda bu alanın olmaması sorun
değildir.
