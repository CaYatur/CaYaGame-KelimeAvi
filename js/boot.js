/* game.cayadev.com dışında açılınca (yerel geliştirme, başka bir sunucu) SDK'nın depodaki kopyasını yükler.
   Kopya GameCaYaDev-System deposundaki public/sdk/v1/cayagame.js ile aynıdır; site varsa her zaman sitenin sürümü kullanılır. */
if (!window.CaYaGame) document.write('<script src="vendor/cayagame.js"><\/script>');
