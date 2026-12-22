'use strict';
/* Sözlükler, çeviriler ve cayagame.json. game.cayadev.com'un kendi denetleyicisi bulunursa onunla da doğrulanır:
   GAMECAYADEV_DIR=/yol/GameCaYaDev-System npm test  (yoksa ../GameCaYaDev-System ve ../gamecayadev-system denenir). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../js/core.js');

const ROOT = path.join(__dirname, '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const words = { tr: read('words/tr.json'), en: read('words/en.json') };
const locales = { tr: read('locales/tr.json'), en: read('locales/en.json') };
const manifest = read('cayagame.json');
const sdk = require('../vendor/cayagame.js');

function flat(o, p = '', out = {}) { for (const [k, v] of Object.entries(o)) { const key = p ? p + '.' + k : k; if (typeof v === 'string') out[key] = v; else flat(v, key, out); } return out; }

test('sözlükler: geçerli harfler, tekrarsız, yeterli kelime, aynı paketler', () => {
  const ids = { tr: words.tr.packs.map((p) => p.id), en: words.en.packs.map((p) => p.id) };
  assert.deepEqual(ids.tr, ids.en, 'iki dilde aynı paketler aynı sırada');
  assert.ok(ids.tr.length >= 16);
  for (const lang of ['tr', 'en']) {
    for (const p of words[lang].packs) {
      const bad = p.words.filter((w) => !C.validWord(w, lang));
      assert.deepEqual(bad, [], `${lang}/${p.id}: alfabe dışı kelime`);
      const up = p.words.map((w) => C.upper(w, lang));
      assert.equal(new Set(up).size, up.length, `${lang}/${p.id}: tekrar eden kelime`);
      assert.ok(p.words.length >= 30, `${lang}/${p.id}: en az 30 kelime`);
      assert.ok(p.words.every((w) => w === C.lower(w, lang)), `${lang}/${p.id}: kelimeler küçük harfle yazılır`);
      assert.ok(p.words.filter((w) => C.letters(w, lang).length <= 8).length >= 14, `${lang}/${p.id}: küçük ızgaralar için yeterli kısa kelime`);
      assert.ok(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').includes(`id="i-${p.icon}"`), `${p.icon} simgesi index.html'de`);
    }
  }
});

test('çeviriler: iki dilde aynı anahtarlar, biçimler çalışır, paket adları var', () => {
  const tr = flat(locales.tr); const en = flat(locales.en);
  assert.deepEqual(Object.keys(tr).sort(), Object.keys(en).sort());
  for (const p of words.tr.packs) { assert.ok(tr['pack.' + p.id], p.id); assert.ok(en['pack.' + p.id], p.id); }
  const vars = { n: 3, pack: 'X', level: 2, stars: 5, time: '1:00', score: 10, found: 1, total: 2, name: 'Ayşe', word: 'KEDİ', size: 8, count: 6, done: 1, code: 'ABC', lang: 'English', per: 4, clear: 10, date: '2026-12-20', min: 3 };
  for (const [lang, msgs] of [['tr', tr], ['en', en]]) {
    for (const [k, v] of Object.entries(msgs)) {
      const out = sdk._internal.formatMessage(v, vars, lang);
      assert.ok(!/[{}]/.test(out), `${lang}:${k} biçimlenmedi: ${out}`);
    }
  }
  assert.equal(sdk._internal.formatMessage(tr['menu.streak'], { n: 0 }, 'tr'), 'Seri yok');
  assert.equal(sdk._internal.formatMessage(en['timed.boards'], { n: 1 }, 'en'), '1 grid');
});

test('oyunda kullanılan çeviri anahtarları dosyalarda var', () => {
  const tr = flat(locales.tr);
  const src = ['js/game.js', 'js/multi.js'].map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const keys = new Set();
  for (const m of src.matchAll(/\bt\('([a-zA-Z][\w.]*)'/g)) keys.add(m[1]);
  for (const m of html.matchAll(/data-i18n="([\w.]+)"/g)) keys.add(m[1]);
  for (const m of html.matchAll(/data-i18n-attr="([^"]+)"/g)) m[1].split(';').forEach((p) => keys.add(p.split(':')[1]));
  const missing = [...keys].filter((k) => !(k in tr) && !k.endsWith('.'));
  assert.deepEqual(missing, []);
});

test('cayagame.json: başarımlar ve skor tabloları oyunla eşleşir', () => {
  const game = fs.readFileSync(path.join(ROOT, 'js/game.js'), 'utf8');
  const achInGame = [...game.matchAll(/\{ id: '([a-z0-9-]+)', name:/g)].map((m) => m[1]);
  assert.deepEqual(achInGame, manifest.achievements.map((a) => a.id), 'game.js ve cayagame.json başarımları aynı');
  const unlocked = new Set([...(game + fs.readFileSync(path.join(ROOT, 'js/multi.js'), 'utf8')).matchAll(/unlock\('([a-z0-9-]+)'\)/g)].map((m) => m[1]));
  for (const a of manifest.achievements) assert.ok(unlocked.has(a.id), `${a.id} hiçbir yerde açılmıyor`);
  const boards = new Set([...game.matchAll(/submitScore\('([a-z0-9-]+)'/g)].map((m) => m[1]));
  for (const b of manifest.leaderboards) assert.ok(boards.has(b.id), `${b.id} tablosuna skor gönderilmiyor`);
  for (const a of manifest.achievements) { assert.ok(a.name.tr && a.name.en); assert.ok(a.description.tr && a.description.en); }
  assert.equal(manifest.license, 'MIT');
});

function findValidator() {
  const tries = [process.env.GAMECAYADEV_DIR, path.join(ROOT, '..', 'GameCaYaDev-System'), path.join(ROOT, '..', 'gamecayadev-system')].filter(Boolean);
  for (const dir of tries) { const p = path.join(dir, 'src', 'games', 'manifest.js'); if (fs.existsSync(p)) return require(p); }
  return null;
}

test('cayagame.json game.cayadev.com denetleyicisinden geçer', (t) => {
  const V = findValidator();
  if (!V) { t.skip('GameCaYaDev-System bulunamadı (GAMECAYADEV_DIR ile göster)'); return; }
  const hasFile = (p) => fs.existsSync(path.join(ROOT, p));
  const r = V.validate(manifest, { hasFile });
  assert.deepEqual(r.errors, [], JSON.stringify(r.errors));
  assert.deepEqual(r.warnings, [], JSON.stringify(r.warnings));
  assert.equal(r.manifest.id, 'kelime-avi');
  assert.equal(r.manifest.achievements.length, manifest.achievements.length);
  assert.equal(r.manifest.leaderboards.length, 4);
  assert.equal(r.manifest.multiplayer.mode, 'optional');
  assert.deepEqual(r.manifest.languages.supported, ['tr', 'en']);
  // Çeviri kapsamı: iki dil de yüzde 100
  const cov = V.coverage({ tr: V.flattenMessages(locales.tr), en: V.flattenMessages(locales.en) }, 'tr');
  assert.equal(cov.tr.percent, 100); assert.equal(cov.en.percent, 100);
});

test('görseller doğru boyutta', () => {
  const size = (p) => { const b = fs.readFileSync(path.join(ROOT, p)); assert.equal(b.toString('ascii', 1, 4), 'PNG'); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
  assert.deepEqual(size('assets/icon.png'), [512, 512]);
  const webp = (p) => { const b = fs.readFileSync(path.join(ROOT, p)); assert.equal(b.toString('ascii', 8, 16), 'WEBPVP8X'); return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1]; };
  assert.deepEqual(webp('assets/cover.webp'), [1200, 630]);
  for (const s of manifest.media.screenshots) assert.deepEqual(webp(s), [1600, 900]);
  assert.deepEqual(size('assets/avatar.png'), [256, 256]);
});
