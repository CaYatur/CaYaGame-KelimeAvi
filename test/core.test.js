'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/core.js');
const TR = require('../words/tr.json');
const EN = require('../words/en.json');

const DICT = { tr: TR, en: EN };

test('Türkçe büyük/küçük harf kuralları', () => {
  assert.equal(C.upper('istiridye', 'tr'), 'İSTİRİDYE');
  assert.equal(C.upper('ılık', 'tr'), 'ILIK');
  assert.equal(C.lower('IŞIK', 'tr'), 'ışık');
  assert.equal(C.lower('İNCİR', 'tr'), 'incir');
  assert.equal(C.upper('island', 'en'), 'ISLAND');
  assert.deepEqual(C.letters('çiğ', 'tr'), ['Ç', 'İ', 'Ğ']);
  assert.ok(C.validWord('ağaç', 'tr'));
  assert.ok(!C.validWord('rüzgâr', 'tr'), 'şapkalı harf alfabede yok');
  assert.ok(!C.validWord('ağaç', 'en'));
  assert.ok(!C.validWord('ay', 'tr'), 'iki harfli kelime yok');
});

test('aynı tohum her zaman aynı ızgarayı verir', () => {
  const o = { lang: 'tr', words: TR.packs[0].words, size: 12, count: 12, dirs: 'hard', seed: 'abc' };
  const a = C.generate(o); const b = C.generate(o);
  assert.deepEqual(a.grid, b.grid);
  assert.deepEqual(a.placed, b.placed);
  const c = C.generate({ ...o, seed: 'abd' });
  assert.notDeepEqual(a.grid, c.grid);
});

function checkGrid(g, lang, dirs) {
  assert.equal(g.grid.length, g.size * g.size);
  const L = C.LANGS[lang].alphabet;
  g.grid.forEach((ch) => assert.ok(L.includes(ch), `alfabede olmayan harf: ${ch}`));
  for (const p of g.placed) {
    assert.equal(C.textOf(g.grid, p.cells), p.upper, 'kelime hücrelerde yazılı');
    assert.ok(C.validLine(g.size, p.cells), 'kelime düz bir çizgide');
    assert.ok(C.DIR_SETS[dirs].includes(p.dir), `yön ${p.dir} bu zorlukta yok`);
    assert.equal(C.countOccurrences(g.grid, g.size, p.upper), 1, `${p.upper} ızgarada bir kez geçmeli`);
  }
  const u = g.placed.map((p) => p.upper);
  assert.equal(new Set(u).size, u.length, 'aynı kelime iki kez yok');
  u.forEach((a) => u.forEach((b) => { if (a !== b) assert.ok(!a.includes(b), `${b}, ${a} içinde`); }));
}

test('her dil, paket ve seviye için ızgara üretilir ve kurallara uyar', () => {
  for (const lang of ['tr', 'en']) {
    for (const pack of DICT[lang].packs) {
      for (let k = 0; k < C.LEVELS_PER_PACK; k++) {
        const spec = C.levelSpec(k);
        const g = C.generate({ lang, words: pack.words, size: spec.size, count: spec.count, dirs: spec.dirs, seed: `t:${lang}:${pack.id}:${k}`, decoy: spec.decoy });
        checkGrid(g, lang, spec.dirs);
        assert.ok(g.placed.length >= spec.count - 1, `${lang}/${pack.id}/${k}: ${g.placed.length}/${spec.count} kelime yerleşti`);
      }
    }
  }
});

test('zamana karşı ve günlük ızgaralar', () => {
  for (const lang of ['tr', 'en']) {
    const all = DICT[lang].packs.flatMap((p) => p.words);
    for (let i = 0; i < 30; i++) {
      const g = C.generate({ lang, words: all, size: C.TIMED.size, count: C.TIMED.count, dirs: 'hard', seed: 'timed' + i });
      checkGrid(g, lang, 'hard');
      assert.equal(g.placed.length, C.TIMED.count);
    }
    const d1 = C.dailySpec('2026-12-20', lang, DICT[lang].packs);
    const d2 = C.dailySpec('2026-12-20', lang, DICT[lang].packs);
    assert.deepEqual(d1, d2);
    const pack = DICT[lang].packs.find((p) => p.id === d1.pack);
    const g = C.generate({ lang, words: pack.words, size: d1.size, count: d1.count, dirs: d1.dirs, seed: d1.seed, decoy: d1.decoy });
    checkGrid(g, lang, 'hard');
  }
  // Günün paketi günler arasında değişir
  const packsSeen = new Set();
  for (let d = 1; d <= 28; d++) packsSeen.add(C.dailySpec(`2027-02-${String(d).padStart(2, '0')}`, 'tr', TR.packs).pack);
  assert.ok(packsSeen.size > 6, 'günlük bulmaca farklı paketlerden gelir');
});

test('seçim çizgisi en yakın sekiz yöne oturur', () => {
  const n = 10;
  assert.deepEqual(C.lineCells(n, 0, 3), [0, 1, 2, 3]);
  assert.deepEqual(C.lineCells(n, 0, 30), [0, 10, 20, 30]);
  assert.deepEqual(C.lineCells(n, 0, 33), [0, 11, 22, 33]);
  assert.deepEqual(C.lineCells(n, 33, 0), [33, 22, 11, 0]);
  assert.deepEqual(C.lineCells(n, 9, 36), [9, 18, 27, 36]);
  // Neredeyse yatay sürükleme yataya oturur
  assert.deepEqual(C.lineCells(n, 0, 14), [0, 1, 2, 3, 4]);
  // Izgaranın dışına taşmaz
  assert.ok(C.lineCells(n, 5, 99).every((i) => i >= 0 && i < 100));
  assert.ok(C.validLine(n, [0, 11, 22]));
  assert.ok(!C.validLine(n, [0, 11, 23]));
  assert.ok(!C.validLine(n, [0, 2]));
  assert.ok(!C.validLine(n, [9, 10, 11]), 'satır sonundan sarmaz');
  assert.ok(!C.validLine(n, [-1, 0]));
  assert.ok(!C.validLine(n, 'x'));
});

test('değerlendirme: kelime, ters kelime, bonus, tekrar', () => {
  const g = C.generate({ lang: 'en', words: ['planet', 'comet', 'orbit', 'galaxy'], size: 8, count: 4, dirs: 'hard', seed: 'judge' });
  const dict = C.buildDictionary(EN.packs, 'en');
  const p = g.placed[0];
  const r1 = C.judge(g, p.cells, {}, dict);
  assert.equal(r1.kind, 'word'); assert.equal(r1.word, p.upper);
  const r2 = C.judge(g, p.cells.slice().reverse(), {}, dict);
  assert.equal(r2.kind, 'word', 'tersten seçmek de sayılır');
  assert.equal(C.judge(g, p.cells, { [p.upper]: {} }, dict).kind, 'repeat');
  assert.equal(C.judge(g, p.cells.slice(0, 2), {}, dict).kind, 'none');
  // Bonus: elle yazılmış bir ızgarada sözlükteki başka bir kelime
  const state = { size: 5, grid: Array.from('CATXXDOGXXSUNXXXXXXXXXXXX'), placed: [{ upper: 'SUN', cells: [10, 11, 12], dir: 0 }] };
  assert.equal(C.judge(state, [0, 1, 2], {}, dict).kind, 'bonus');
  assert.equal(C.judge(state, [2, 1, 0], {}, dict).word, 'CAT');
  assert.equal(C.judge(state, [0, 1, 2], { '+CAT': true }, dict).kind, 'repeat');
  assert.equal(C.judge(state, [5, 6, 7], {}, null).kind, 'none', 'sözlük yoksa bonus yok');
});

test('döndürme ve karıştırma kelimeleri bozmaz', () => {
  const g = C.generate({ lang: 'tr', words: TR.packs[2].words, size: 11, count: 10, dirs: 'hard', seed: 'rot' });
  let r = g;
  for (let i = 0; i < 4; i++) {
    r = C.rotate(r);
    r.placed.forEach((p) => {
      assert.equal(C.textOf(r.grid, p.cells), p.upper);
      assert.equal(C.dirOfCells(r.size, p.cells), p.dir);
    });
  }
  assert.deepEqual(r.grid, g.grid, 'dört dönüş başa döner');
  const s = C.reshuffleFillers(g, 'shuffle-1');
  s.placed.forEach((p) => assert.equal(C.textOf(s.grid, p.cells), p.upper));
  assert.notDeepEqual(s.grid, g.grid);
  s.placed.forEach((p) => assert.equal(C.countOccurrences(s.grid, s.size, p.upper), 1));
});

test('puan, seri, yıldız ve günlük seri', () => {
  assert.equal(C.wordPoints({ length: 5 }), 50);
  assert.equal(C.wordPoints({ length: 5, combo: 4 }), 100);
  assert.equal(C.wordPoints({ length: 5, combo: 99 }), 150, 'seri en çok 3x');
  assert.ok(C.wordPoints({ length: 5, reversed: true }) > 50);
  assert.ok(C.wordPoints({ length: 8 }) > 80, 'uzun kelime ödülü');
  assert.equal(C.wordPoints({ length: 4, bonus: true }), 60);
  assert.equal(C.nextCombo(0, 0, 1000), 0);
  assert.equal(C.nextCombo(2, 1000, 3000), 3);
  assert.equal(C.nextCombo(2, 1000, 1000 + C.COMBO_WINDOW + 1), 0);
  assert.equal(C.stars({ hints: 0, seconds: 50, par: 60 }), 3);
  assert.equal(C.stars({ hints: 1, seconds: 50, par: 60 }), 2);
  assert.equal(C.stars({ hints: 0, seconds: 90, par: 60 }), 2);
  assert.equal(C.stars({ hints: 3, seconds: 50, par: 60 }), 1);
  assert.equal(C.timeBonus(70, 60), 0);
  assert.equal(C.nextStreak(3, '2026-12-19', '2026-12-20'), 4);
  assert.equal(C.nextStreak(3, '2026-12-20', '2026-12-20'), 3);
  assert.equal(C.nextStreak(3, '2026-12-17', '2026-12-20'), 1);
  assert.equal(C.nextStreak(0, null, '2026-12-20'), 1);
  assert.equal(C.nextStreak(5, '2026-12-31', '2027-01-01'), 6, 'yıl dönümünde seri sürer');
  assert.equal(C.dateKey(new Date(2026, 0, 5)), '2026-01-05');
});

test('seviye kuralları ve paket kilitleri', () => {
  let prev = null;
  for (let k = 0; k < C.LEVELS_PER_PACK; k++) {
    const s = C.levelSpec(k);
    assert.ok(s.size >= 8 && s.size <= 14);
    assert.ok(s.count >= 6);
    if (prev) { assert.ok(s.size >= prev.size); assert.ok(s.count > prev.count); }
    prev = s;
  }
  assert.equal(C.levelSpec(0).dirs, 'easy');
  assert.equal(C.levelSpec(7).dirs, 'hard');
  assert.equal(C.packUnlockStars(0), 0);
  assert.equal(C.packUnlockStars(3), 0);
  assert.ok(C.packUnlockStars(15) <= C.LEVELS_PER_PACK * 3 * 15, 'son paket açılabilir');
});
