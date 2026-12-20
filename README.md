# Kelime Avı

**Türkçe** · [English](README.en.md) · Oyuncu tanıtımı: [ABOUT.tr.md](ABOUT.tr.md) · [ABOUT.en.md](ABOUT.en.md)

![Kelime Avı](assets/cover.png)

[game.cayadev.com](https://game.cayadev.com) için kelime bulmaca oyunu. Harf ızgarasına saklanmış kelimeleri sürükleyerek bulursun; Türkçe ve İngilizce iki ayrı sözlükle oynanır. Statik dosyalardan oluşur, derleme ve bağımlılık yoktur.

## Özellikler

- **16 konu paketi, 128 seviye.** Her pakette 8 seviye: ızgara 8×8'den 14×14'e büyür, kelime sayısı 6'dan 13'e çıkar. İlk seviyeler yalnız sağa ve aşağı, ortadakiler çapraz, son seviyeler bütün yönler ve tersler. Yıldızlar yeni paketleri açar.
- **Günün bulmacası.** Tarih ve dilden üretilen tohumla herkes aynı ızgarayı görür. Ardışık günlerde seri büyür, sonuç panoya kopyalanır.
- **Zamana karşı.** 120 saniye; her kelime +4 saniye, ızgarayı bitirmek +10 saniye, 200 puan ve yeni ızgara.
- **Çok oyunculu yarış.** 2 ile 8 oyuncu aynı ızgarada; bir kelimeyi ilk bulan alır. Host konu, ızgara boyu, süre ve ızgara dilini seçer. Davet bağlantısı, canlı puan tablosu, tepki emojileri, geç katılma ve host ayrılınca devir.
- **Puan.** Harf başına puan, 8 harf ve üstüne ek ödül, tersten %20, çapraz %10; 7 saniye içinde art arda bulunan kelimeler seri çarpanını 3 katına kadar büyütür. Seviye sonunda süre ve ipucusuz ödülü, 1 ile 3 yıldız.
- **Bonus kelimeler.** Listede olmayan ama o dilin sözlüğündeki bir kelime ızgarada okunuyorsa bonus puan ve altın verir.
- **İpucu, karıştır, döndür.** İpucu 20 altın: ilk ipucu kelimenin ilk harfini parlatır, ikincisi yerini gösterir. Karıştır yalnız boş harfleri yeniler (kelimeler yerinde kalır). Döndür ızgarayı 90° çevirir.
- **18 başarım ve 4 skor tablosu** (zamana karşı, toplam kelime, günlük seri, toplam yıldız).
- **Türkçe harf kuralları.** Izgara ve kelimeler dilin kendi büyük harf kuralıyla yazılır (i → İ, ı → I). Doldurma harfleri dilin harf sıklığıyla seçilir; zorluk arttıkça kelimelerdeki harflerden "yem" harf eklenir. Aranan kelimenin ızgarada ikinci kez okunduğu ızgaralar atılıp yeniden üretilir.
- **Görünüm.** CaYaDev sitelerinin görsel diliyle: koyu lacivert yüzeyler, ince çizgili kartlar, teal ve kırmızı vurgu, açık tema. Kelimeler renkli kapsüllerle işaretlenir, harfler dağıtılarak gelir; kıvılcım ve konfeti efektleri canvas ile çizilir. Bütün simgeler ve kapak özgündür.
- **Ses.** Bütün efektler WebAudio ile anlık üretilir (ses dosyası yok): seçimde yükselen notalar, bulunca arpej, seri büyüdükçe daha parlak ses.
- **Erişilebilirlik.** Dokunmatik (sürükle ya da iki dokunuş), fare ve klavye (ok tuşları, Boşluk, Esc; H ipucu, S karıştır, R döndür, P duraklat). `prefers-reduced-motion` ve elle "Hareketleri azalt", yüksek karşıtlık, solak düzen.

## Dosyalar

| Yol | İçerik |
| --- | --- |
| `index.html` | Sayfa ve simgeler (SVG sprite) |
| `js/core.js` | Saf oyun mantığı: tohumlu rastgele, harf kuralları, ızgara üretimi, seçim, puan, seviyeler. Tarayıcıda ve Node'da aynı dosya |
| `js/board.js` | Izgara çizimi (harfler + SVG kapsüller) ve giriş (işaretçi, klavye) |
| `js/game.js` | Arayüz, kipler, kayıt, başarımlar, skorlar |
| `js/multi.js` | Çok oyunculu yarış (CaYaGame SDK odaları) |
| `js/audio.js`, `js/fx.js` | WebAudio sesleri, canvas efektleri |
| `js/boot.js`, `vendor/cayagame.js` | Site dışında açılınca SDK'nın depodaki kopyasını yükler |
| `words/tr.json`, `words/en.json` | Sözlükler (konu paketleri) |
| `locales/tr.json`, `locales/en.json` | Arayüz metinleri |
| `cayagame.json` | game.cayadev.com tanım dosyası |
| `docs/` | Oyun sayfasındaki açıklama (tr, en) |
| `assets/` | Simge, kapak, varsayılan profil resmi, yazı tipi |
| `test/` | Testler (`harness.js`: tarayıcısız sahte DOM) |
| `tools/` | Yerel sunucu, görsel üretici |

## Yerelde çalıştırma

```bash
npm start            # ya da: node tools/serve.js 8080
```

Tarayıcıda `http://127.0.0.1:8080` aç. Dosyayı doğrudan (`file://`) açma: sözlükler `fetch` ile yüklenir. Başka bir dil denemek için adrese `?lang=en` ekle.

Site dışında SDK "tek başına" kipine geçer: oyuncu misafirdir, kayıt, skor ve başarımlar tarayıcıda tutulur. **Çok oyunculu yarış aynı tarayıcının iki sekmesi arasında çalışır**: oyunu iki sekmede aç, ikisinde de "Arkadaşlarla yarış" → "Hızlı eşleşme".

## game.cayadev.com'a ekleme

Yönetim paneli → **Oyun ekle** → `https://github.com/CaYatur/CaYaGame-KelimeAvi` → **Denetle** → **İçe aktar** → **Dene** → **Yayımla**. Sitede SDK sitenin kendisinden (`/sdk/v1/cayagame.js`) gelir; depodaki kopya yalnız site dışında kullanılır.

## Çok oyunculu nasıl çalışır?

SDK'nın "host yetkili" odaları kullanılır. Izgara her cihazda aynı tohumdan üretilir, ağdan yalnız tohum ve seçilen hücreler geçer:

1. Host yarışı başlatınca `round` durumunu yazar: tohum, dil, paket, boyut, kelime sayısı, süre.
2. Oyuncu bir kelime seçince hücreleri host'a gönderir (`{ t: 'claim', r, cells }`).
3. Host çizgiyi ve kelimeyi denetler; ilk gelen alır. `found` ve `scores` durumlarını yazar, herkes ekranını günceller. Kelime alınmışsa gönderene `taken` döner.
4. Host saniyede bir kalan süreyi (`clock`) yazar. Süre biter ya da bütün kelimeler alınırsa `end` yazılır.
5. Host ayrılırsa SDK host'luğu sıradakine verir; yeni host son bilinen süreden devam eder.

## Testler

```bash
npm test
```

Node 22 ya da üstü yeterli, paket kurulmaz. Testler:

- `core.test.js`: her dil, paket ve seviye için ızgara üretimi (kelime tek kez okunur, yönler zorluğa uygun), seçim çizgisi, değerlendirme, döndürme, karıştırma, puan, yıldız, seri.
- `content.test.js`: sözlükler (alfabe, tekrar, yeterli kısa kelime), iki dilde aynı çeviri anahtarları ve biçimler, kodda kullanılan her anahtarın varlığı, başarım ve skor tablolarının `cayagame.json` ile eşleşmesi, görsel boyutları. GameCaYaDev-System deposu yan klasördeyse (ya da `GAMECAYADEV_DIR` ile gösterilirse) `cayagame.json` sitenin kendi denetleyicisinden geçirilir.
- `play.test.js` ve `multi.test.js`: oyunun bütün betikleri küçük bir sahte DOM'da çalıştırılır; seviye, ipucu, karıştır, döndür, klavye, günlük bulmaca, zamana karşı, dil değişimi ve iki sayfa arasında gerçek bir çok oyunculu yarış (kelime kapma, alınmış uyarısı, yarış sonu, host devri) uçtan uca denenir.

Görselleri yeniden üretmek için: `python tools/images.py` (Pillow gerekir).

## Sözlükler

`words/tr.json` ve `words/en.json` bu oyun için elle derlendi: günlük hayattan yaygın kelimeler, 16 konu paketinde dil başına 550'den fazla kelime. Başka bir sözlükten kopyalanmadı; oyunla aynı lisansla (MIT) dağıtılır. Kelimeler küçük harfle ve yalnız o dilin alfabesiyle yazılır (boşluk, tire, şapkalı harf yok). Yeni kelime ya da paket eklerken `npm test` kuralları denetler; paketin adı `locales/*.json` içindeki `pack.<kimlik>` anahtarına, simgesi `index.html`'deki `i-<simge>` sembolüne yazılır.

## Lisans

[MIT](LICENSE) © 2026 Çağan Turgut (CaYaDev).

Geist yazı tipi (`assets/fonts/`) Vercel'indir ve [SIL Open Font License 1.1](assets/fonts/OFL-Geist.txt) ile dağıtılır.
