'use strict';
/* Oyunun bütün akışı, tarayıcısız sahte DOM'da (test/harness.js): açılış, seviye, ipucu, karıştır, döndür,
   klavye, seviye sonu, günlük bulmaca, zamana karşı, dil değiştirme ve kaydın geri yüklenmesi. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { openPage, locate, sleep } = require('./harness');

async function solveAll(page, opts = {}) {
  const size = Math.round(Math.sqrt(page.grid().length));
  for (const w of page.words()) {
    if (w.found) continue;
    const at = locate(page.grid(), size, w.word);
    assert.ok(at, `${w.word} ızgarada bulunamadı`);
    if (opts.keyboard) {
      // Klavye: imleci başlangıca götür, Boşluk, bitişe götür, Boşluk
      const goto = (idx) => { for (let i = 0; i < size * 2; i++) { page.key('ArrowUp'); page.key('ArrowLeft'); } for (let r = 0; r < Math.floor(idx / size); r++) page.key('ArrowDown'); for (let c = 0; c < idx % size; c++) page.key('ArrowRight'); };
      goto(at[0]); page.key(' '); goto(at[1]); page.key(' ');
      opts.keyboard = false; // yalnız ilk kelimeyi klavyeyle bul
    } else page.drag(size, at[0], at[1]);
    await sleep(5);
  }
}

test('açılış, seviye oynama ve seviye sonu', async () => {
  const page = await openPage({ lang: 'tr' });
  try {
    assert.ok(page.visible('s-home'));
    assert.match(page.text('m-continue-sub'), /Hayvanlar · Seviye 1/);
    assert.equal(page.$('lang').children.length, 2);
    // İlk açılışta yardım penceresi
    await page.until(() => !page.$('modal').hidden, 2000, 'yardım');
    assert.equal(page.text('modal-title'), 'Nasıl oynanır');
    page.$('modal-x').click();

    page.$('m-continue').click();
    await page.until(() => page.visible('s-play'), 3000, 'oyun ekranı');
    assert.equal(page.grid().length, 64, '8x8 ızgara');
    const words = page.words();
    assert.equal(words.length, 6);
    assert.equal(page.text('p-title'), 'Hayvanlar');

    // Yanlış seçim puan getirmez
    page.drag(8, 0, 1); await sleep(5);
    assert.equal(page.text('p-score'), '0');

    // İpucu altın harcar ve bir harfi parlatır
    const coins0 = Number(page.text('coins-n'));
    page.$('p-hint').click();
    assert.equal(Number(page.text('coins-n')), coins0 - 20);
    assert.equal(page.$('board').querySelectorAll('.glow').length, 1);

    // Karıştır: kelimeler yerinde kalır
    const before = page.grid().join('');
    page.$('p-shuffle').click();
    assert.notEqual(page.grid().join(''), before);
    for (const w of words) assert.ok(locate(page.grid(), 8, w.word), `${w.word} karıştırmadan sonra da var`);

    // İlk kelimeyi klavyeyle, birini bulduktan sonra döndür, sonra kalanları sürükleyerek
    const size = 8;
    const first = words[0].word;
    const at = locate(page.grid(), size, first);
    page.drag(size, at[0], at[1]); await sleep(5);
    assert.ok(page.words()[0].found);
    assert.ok(Number(page.text('p-score').replace(/\D/g, '')) > 0);
    page.$('p-rotate').click(); await sleep(400);
    assert.equal(page.$('board').querySelectorAll('.hit').length >= Array.from(first).length, true, 'bulunan kelime dönünce de işaretli');
    await solveAll(page, { keyboard: true });
    await page.until(() => !page.$('modal').hidden && /Seviye 1 tamam/.test(page.text('modal-title')), 3000, 'seviye sonu');
    assert.ok(page.$('modal-body').querySelector('.big-stars').querySelectorAll('.on').length >= 1);
    assert.deepEqual(page.errors(), []);

    // Sonraki seviye 8x8, 7 kelime
    page.$('modal-actions').querySelector('.primary').click();
    await page.until(() => page.words().length === 7, 3000, 'seviye 2');
    assert.equal(page.text('p-sub'), 'Seviye 2');

    // Duraklat ve menüye dön: ilerleme kaydedildi
    page.$('p-pause').click();
    assert.equal(page.text('modal-title'), 'Duraklatıldı');
    page.$('modal-actions').querySelectorAll('button')[1].click();
    assert.ok(page.visible('s-home'));
    assert.match(page.text('m-continue-sub'), /Seviye 2/);
    assert.match(page.text('me-sub'), /[1-3] yıldız/);
    await sleep(800);
    const saved = JSON.parse(page.win.localStorage.getItem('cg:dev:kelime-avi'));
    assert.ok(saved['save:progress'].levels.tr.animals[0] >= 1, 'bulut kaydı (yerelde) yazıldı');
    assert.ok(saved['ach:first-word'] && saved['ach:first-puzzle'], 'başarımlar açıldı');
    assert.deepEqual(page.errors(), []);
  } finally { page.close(); }
});

test('paketler, günlük bulmaca, zamana karşı, istatistik ve dil', async () => {
  const page = await openPage({ lang: 'en' });
  try {
    assert.equal(page.$('lang').value, 'en');
    page.$('modal-x').click();
    page.$('m-packs').click();
    assert.ok(page.visible('s-packs'));
    const packs = page.$('packs').querySelectorAll('.pack');
    assert.equal(packs.length, 16);
    assert.equal(packs.filter((p) => p.classList.contains('locked')).length, 12, 'ilk dört paket açık');
    packs[3].click();
    assert.equal(page.text('modal-title'), 'Nature');
    const lv = page.$('modal-body').querySelectorAll('.level');
    assert.equal(lv.length, 8); assert.ok(!lv[0].disabled); assert.ok(lv[1].disabled);
    lv[0].click();
    await page.until(() => page.visible('s-play') && page.text('p-title') === 'Nature', 3000, 'paket seviyesi');
    page.$('p-pause').click(); page.$('modal-actions').querySelectorAll('button')[1].click();

    // Günlük bulmaca: herkes aynı ızgarayı görür (iki ayrı açılışta aynı harfler)
    page.$('m-daily').click();
    assert.equal(page.text('intro-title'), 'Daily puzzle');
    page.$('intro-start').click();
    await page.until(() => page.visible('s-play') && page.grid().length === 144, 3000, 'günlük');
    const daily1 = page.grid().join('');
    await solveAll(page);
    await page.until(() => /Daily puzzle complete/.test(page.text('modal-title')), 3000, 'günlük sonu');
    assert.match(page.text('modal-body'), /Streak: 1 days/);
    page.$('modal-actions').querySelectorAll('button')[1].click();
    assert.match(page.text('m-daily-sub'), /Solved today/);
    assert.match(page.text('me-streak'), /1 day streak/);
    page.$('m-daily').click(); page.$('intro-start').click();
    await page.until(() => page.visible('s-play') && page.grid().length === 144, 3000, 'günlük tekrar');
    assert.equal(page.grid().join(''), daily1, 'günlük ızgara aynı');
    page.$('p-pause').click(); page.$('modal-actions').querySelectorAll('button')[1].click();

    // Zamana karşı: ızgarayı bitirince yeni ızgara ve ek süre
    page.$('m-timed').click(); page.$('intro-start').click();
    await page.until(() => page.visible('s-play') && page.grid().length === 100, 3000, 'zamanlı');
    assert.ok(page.$('p-timer').classList.contains('countdown'));
    const g1 = page.grid().join('');
    await solveAll(page);
    await page.until(() => page.grid().join('') !== g1 && page.words().every((w) => !w.found), 3000, 'yeni ızgara');
    assert.match(page.text('p-sub'), /2 grids/);
    page.$('p-pause').click(); page.$('modal-actions').querySelectorAll('button')[1].click();

    // İstatistik ekranı
    page.$('m-stats').click();
    assert.ok(page.visible('s-stats'));
    assert.equal(page.$('ach-grid').querySelectorAll('.ach').length, 18);
    assert.ok(page.$('ach-grid').querySelectorAll('.ach.on').length >= 3);
    await page.until(() => /Leaderboards show up/.test(page.text('lb')), 2000, 'skor tablosu');

    // Dili değiştir: arayüz Türkçeye döner, sonraki ızgara Türkçe harflerle
    page.$('lang').value = 'tr';
    page.$('lang').dispatchEvent({ type: 'change' });
    await page.until(() => page.text('modal-title') === '' || page.$('s-stats').querySelector('h2').textContent === 'Başarımlar ve skorlar', 3000, 'dil değişimi');
    await page.until(() => page.$('s-stats').querySelector('h2').textContent === 'Başarımlar ve skorlar', 3000, 'Türkçe başlık');
    page.$('s-stats').querySelector('[data-back]').click();
    assert.match(page.text('m-continue-sub'), /Seviye 1/);

    // Ayarlar: ses ve hareket
    page.$('btn-settings').click();
    assert.equal(page.text('modal-title'), 'Ayarlar');
    const switches = page.$('modal-body').querySelectorAll('input').filter((i) => i.type === 'checkbox');
    switches[1].checked = true; switches[1].dispatchEvent({ type: 'change' });
    assert.ok(page.doc.documentElement.classList.contains('reduce-motion'));
    assert.deepEqual(page.errors(), []);
  } finally { page.close(); }
});
