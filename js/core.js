/*
 * Kelime Avı: oyunun saf mantığı (tarayıcıda ve Node'da aynı dosya).
 * Rastgele sayı, harf kuralları, ızgara üretimi, seçim, puan ve seviye kuralları burada.
 * Arayüz bu dosyaya dokunmadan değişebilir; testler (test/*.test.js) bu dosyayı doğrudan sınar.
 */
(function (global, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else global.KelimeCore = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  // ------------------------------------------------------------------ rastgele
  /** Metinden 32 bit tohum (FNV-1a). Aynı metin her cihazda aynı ızgarayı verir. */
  function hashSeed(text) {
    var h = 0x811c9dc5;
    var s = String(text);
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return h >>> 0;
  }
  /** mulberry32: küçük, hızlı ve tekrarlanabilir. */
  function rng(seed) {
    var a = typeof seed === 'number' ? seed >>> 0 : hashSeed(seed);
    var next = function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    next.int = function (n) { return Math.floor(next() * n); };
    next.pick = function (arr) { return arr[Math.floor(next() * arr.length)]; };
    next.shuffle = function (arr) {
      var a2 = arr.slice();
      for (var i = a2.length - 1; i > 0; i--) { var j = Math.floor(next() * (i + 1)); var tmp = a2[i]; a2[i] = a2[j]; a2[j] = tmp; }
      return a2;
    };
    return next;
  }

  // ------------------------------------------------------------------ diller
  // Harf sıklıkları (yüzde, yaklaşık). Doldurma harfleri bu ağırlıkla seçilir ki ızgara o dilde "doğal" görünsün.
  var LANGS = {
    tr: {
      alphabet: 'ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ',
      freq: { A: 11.9, B: 2.8, C: 1.0, Ç: 1.2, D: 4.7, E: 8.9, F: 0.5, G: 1.3, Ğ: 1.1, H: 1.2, I: 5.1, İ: 8.6, J: 0.05, K: 4.7, L: 5.9, M: 3.7, N: 7.2, O: 2.5, Ö: 0.8, P: 0.9, R: 6.9, S: 3.0, Ş: 1.8, T: 3.0, U: 3.2, Ü: 1.9, V: 1.0, Y: 3.3, Z: 1.5 },
    },
    en: {
      alphabet: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
      freq: { A: 8.2, B: 1.5, C: 2.8, D: 4.3, E: 12.7, F: 2.2, G: 2.0, H: 6.1, I: 7.0, J: 0.15, K: 0.8, L: 4.0, M: 2.4, N: 6.7, O: 7.5, P: 1.9, Q: 0.1, R: 6.0, S: 6.3, T: 9.1, U: 2.8, V: 1.0, W: 2.4, X: 0.15, Y: 2.0, Z: 0.07 },
    },
  };
  function langOf(lang) { return LANGS[lang] ? lang : 'en'; }

  /** Dilin büyük harf kuralıyla: Türkçede i -> İ, ı -> I. */
  function upper(word, lang) { return String(word).toLocaleUpperCase(langOf(lang)); }
  function lower(word, lang) { return String(word).toLocaleLowerCase(langOf(lang)); }
  /** Kelimeyi harf dizisine böler (her harf tek kod noktası; birleşik işaretler önce birleştirilir). */
  function letters(word, lang) { return Array.from(upper(String(word).normalize('NFC'), lang)); }
  /** Kelime bu dilin alfabesiyle mi yazılmış? (boşluk, tire, şapka yok) */
  function validWord(word, lang) {
    var L = LANGS[langOf(lang)];
    var ls = letters(word, lang);
    if (ls.length < 3) return false;
    for (var i = 0; i < ls.length; i++) if (L.alphabet.indexOf(ls[i]) < 0) return false;
    return true;
  }

  // ------------------------------------------------------------------ yönler
  // Saat yönünde: sağ, sağ-aşağı, aşağı, sol-aşağı, sol, sol-yukarı, yukarı, sağ-yukarı
  var DIRS = [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]];
  var DIR_SETS = {
    easy: [0, 2],                 // sağa ve aşağı
    medium: [0, 1, 2, 7],         // + çaprazlar (ileri)
    hard: [0, 1, 2, 3, 4, 5, 6, 7], // bütün yönler, tersler dahil
  };
  function isReverse(d) { return d >= 3 && d <= 6; }
  function isDiagonal(d) { return d % 2 === 1; }

  // ------------------------------------------------------------------ ızgara üretimi
  function weightedPicker(lang, r, bias) {
    var L = LANGS[langOf(lang)];
    var keys = Array.from(L.alphabet);
    var weights = keys.map(function (k) { return (L.freq[k] || 0.1) + (bias && bias[k] ? bias[k] : 0); });
    var total = weights.reduce(function (a, b) { return a + b; }, 0);
    return function () {
      var x = r() * total;
      for (var i = 0; i < keys.length; i++) { x -= weights[i]; if (x <= 0) return keys[i]; }
      return keys[keys.length - 1];
    };
  }

  /**
   * Bir harf ızgarası üretir.
   * @param {object} o { lang, words: [kelime], size, count, dirs: 'easy'|'medium'|'hard'|[yön], seed, decoy: 0..1 }
   * @returns {{ size, lang, seed, grid: string[], placed: [{ word, upper, cells:number[], dir, r, c }] }}
   */
  function generate(o) {
    var lang = langOf(o.lang);
    var size = Math.max(5, Math.min(16, o.size | 0 || 10));
    var count = Math.max(1, o.count | 0 || 8);
    var dirs = Array.isArray(o.dirs) ? o.dirs : DIR_SETS[o.dirs || 'hard'];
    var seedText = String(o.seed === undefined ? Math.random() : o.seed);
    var decoy = o.decoy === undefined ? 0.35 : o.decoy;

    for (var attempt = 0; attempt < 40; attempt++) {
      var r = rng(seedText + '#' + attempt);
      var res = tryGenerate(lang, o.words || [], size, count, dirs, r, decoy);
      if (res && res.placed.length >= Math.min(count, 3)) { res.seed = seedText; return res; }
    }
    throw new Error('GRID_FAILED');
  }

  function tryGenerate(lang, words, size, count, dirs, r, decoy) {
    var seen = {};
    var pool = r.shuffle(words).filter(function (w) {
      var u = upper(w, lang);
      if (seen[u]) return false; seen[u] = 1;
      var n = letters(w, lang).length;
      return n >= 3 && n <= size && validWord(w, lang);
    });
    // Önce uzun kelimeler: yerleşmesi zor olanlar boş ızgaraya girsin.
    var chosen = pool.slice(0, Math.min(pool.length, count * 3));
    chosen.sort(function (a, b) { return letters(b, lang).length - letters(a, lang).length; });

    var grid = new Array(size * size).fill('');
    var placed = [];
    for (var w = 0; w < chosen.length && placed.length < count; w++) {
      var word = chosen[w];
      // Bir kelime başka bir kelimenin parçasıysa (ör. KAR / KARPUZ) iki kez sayılmasın diye atla.
      var u = upper(word, lang);
      var clash = placed.some(function (p) { return p.upper.indexOf(u) >= 0 || u.indexOf(p.upper) >= 0; });
      if (clash) continue;
      var spot = bestSpot(grid, size, letters(word, lang), dirs, r);
      if (!spot) continue;
      var ls = letters(word, lang);
      var cells = [];
      for (var i = 0; i < ls.length; i++) {
        var rr = spot.r + DIRS[spot.dir][0] * i; var cc = spot.c + DIRS[spot.dir][1] * i;
        grid[rr * size + cc] = ls[i]; cells.push(rr * size + cc);
      }
      placed.push({ word: lower(word, lang), upper: u, cells: cells, dir: spot.dir, r: spot.r, c: spot.c });
    }
    if (!placed.length) return null;

    // Doldurma: biraz "yem" harf (kelimelerdeki harfler) ekleyip gözü yanıltırız.
    var bias = {}; var total = 0;
    placed.forEach(function (p) { Array.from(p.upper).forEach(function (ch) { bias[ch] = (bias[ch] || 0) + 1; total++; }); });
    Object.keys(bias).forEach(function (ch) { bias[ch] = (bias[ch] / total) * decoy * 30; });
    var fillers = [];
    grid.forEach(function (ch, i) { if (!ch) fillers.push(i); });
    var clean = false;
    for (var tries = 0; tries < 30 && !clean; tries++) {
      var pick = weightedPicker(lang, r, bias);
      fillers.forEach(function (i) { grid[i] = pick(); });
      clean = !accidentalRepeats(grid, size, placed);
    }
    // Bir kelime iki yerde okunabiliyorsa (yerleşimden ya da doldurmadan) bu deneme geçersiz: yeni tohumla baştan.
    if (!clean) return null;
    return { size: size, lang: lang, grid: grid, placed: placed, fillers: fillers };
  }

  function bestSpot(grid, size, ls, dirs, r) {
    var best = null; var bestScore = -1;
    var n = ls.length;
    for (var t = 0; t < 140; t++) {
      var dir = r.pick(dirs);
      var dr = DIRS[dir][0]; var dc = DIRS[dir][1];
      var r0 = r.int(size); var c0 = r.int(size);
      var r1 = r0 + dr * (n - 1); var c1 = c0 + dc * (n - 1);
      if (r1 < 0 || r1 >= size || c1 < 0 || c1 >= size) continue;
      var overlap = 0; var ok = true;
      for (var i = 0; i < n; i++) {
        var cur = grid[(r0 + dr * i) * size + (c0 + dc * i)];
        if (cur && cur !== ls[i]) { ok = false; break; }
        if (cur) overlap++;
      }
      if (!ok || overlap === n) continue;
      var score = overlap * 3 + r();
      if (score > bestScore) { bestScore = score; best = { r: r0, c: c0, dir: dir }; }
      if (overlap >= 2) break;
    }
    return best;
  }

  /** Aranan bir kelime ızgarada (herhangi bir yönde) birden çok kez geçiyor mu? */
  function countOccurrences(grid, size, upperWord) {
    var ls = Array.from(upperWord); var n = ls.length; var hits = 0;
    for (var r0 = 0; r0 < size; r0++) for (var c0 = 0; c0 < size; c0++) {
      if (grid[r0 * size + c0] !== ls[0]) continue;
      for (var d = 0; d < 8; d++) {
        var dr = DIRS[d][0]; var dc = DIRS[d][1];
        var r1 = r0 + dr * (n - 1); var c1 = c0 + dc * (n - 1);
        if (r1 < 0 || r1 >= size || c1 < 0 || c1 >= size) continue;
        var ok = true;
        for (var i = 1; i < n; i++) if (grid[(r0 + dr * i) * size + (c0 + dc * i)] !== ls[i]) { ok = false; break; }
        if (ok) hits++;
      }
    }
    // Tersten okunuşu aynı olan kelimeler (KAZAK) iki kez sayılır.
    if (upperWord === Array.from(upperWord).reverse().join('')) hits = Math.ceil(hits / 2);
    return hits;
  }
  function accidentalRepeats(grid, size, placed) {
    for (var i = 0; i < placed.length; i++) if (countOccurrences(grid, size, placed[i].upper) > 1) return true;
    return false;
  }

  /** Kelime hücrelerine dokunmadan doldurma harflerini yeniler ("karıştır"). */
  function reshuffleFillers(state, seed) {
    var r = rng(String(seed));
    var grid = state.grid.slice();
    var bias = {}; var total = 0;
    state.placed.forEach(function (p) { Array.from(p.upper).forEach(function (ch) { bias[ch] = (bias[ch] || 0) + 1; total++; }); });
    Object.keys(bias).forEach(function (ch) { bias[ch] = (bias[ch] / total) * 10; });
    var used = {};
    state.placed.forEach(function (p) { p.cells.forEach(function (c) { used[c] = 1; }); });
    var free = [];
    for (var i = 0; i < grid.length; i++) if (!used[i]) free.push(i);
    var clean = false;
    for (var tries = 0; tries < 40 && !clean; tries++) {
      var pick = weightedPicker(state.lang, r, bias);
      free.forEach(function (j) { grid[j] = pick(); });
      clean = !accidentalRepeats(grid, state.size, state.placed);
    }
    if (!clean) return state; // olmadıysa ızgara olduğu gibi kalsın
    return Object.assign({}, state, { grid: grid, fillers: free });
  }

  /** Izgarayı saat yönünde 90° döndürür (kelimeler, hücreler ve yönler birlikte). */
  function rotate(state) {
    var n = state.size;
    var map = function (idx) { var r = Math.floor(idx / n); var c = idx % n; return c * n + (n - 1 - r); };
    var grid = new Array(n * n);
    for (var i = 0; i < n * n; i++) grid[map(i)] = state.grid[i];
    var placed = state.placed.map(function (p) {
      var cells = p.cells.map(map);
      return Object.assign({}, p, { cells: cells, dir: (p.dir + 2) % 8, r: Math.floor(cells[0] / n), c: cells[0] % n });
    });
    return Object.assign({}, state, { grid: grid, placed: placed, fillers: (state.fillers || []).map(map) });
  }

  // ------------------------------------------------------------------ seçim
  /**
   * Başlangıç ve bitiş hücresinden düz bir çizgi: en yakın 8 yöne oturtulur, ızgara içinde kalır.
   * @returns {number[]} hücre sıraları
   */
  function lineCells(size, start, end) {
    var r0 = Math.floor(start / size); var c0 = start % size;
    var r1 = Math.floor(end / size); var c1 = end % size;
    var dr = r1 - r0; var dc = c1 - c0;
    if (!dr && !dc) return [start];
    var angle = Math.atan2(dr, dc);
    var oct = ((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8; // 0 = sağ, 2 = aşağı (atan2 y aşağı)
    var dir = DIRS[oct];
    var len = Math.max(Math.abs(dr), Math.abs(dc));
    // Çapraz yönde uzunluk iki eksenin ortalaması gibi hissettirir
    if (dir[0] && dir[1]) len = Math.round((Math.abs(dr) + Math.abs(dc)) / 2);
    var out = [start];
    for (var i = 1; i <= len; i++) {
      var r = r0 + dir[0] * i; var c = c0 + dir[1] * i;
      if (r < 0 || r >= size || c < 0 || c >= size) break;
      out.push(r * size + c);
    }
    return out;
  }
  function textOf(grid, cells) { return cells.map(function (i) { return grid[i]; }).join(''); }
  function sameCells(a, b) {
    if (a.length !== b.length) return false;
    var fw = true; var bw = true;
    for (var i = 0; i < a.length; i++) { if (a[i] !== b[i]) fw = false; if (a[i] !== b[b.length - 1 - i]) bw = false; }
    return fw || bw;
  }
  /** Seçilen hücreler tek bir doğru üzerinde, komşu ve ızgara içinde mi? (çok oyunculuda host bununla denetler) */
  function validLine(size, cells) {
    if (!Array.isArray(cells) || cells.length < 2 || cells.length > size) return false;
    for (var i = 0; i < cells.length; i++) if (!(cells[i] >= 0 && cells[i] < size * size) || cells[i] !== Math.floor(cells[i])) return false;
    var line = lineCells(size, cells[0], cells[cells.length - 1]);
    return sameCells(line, cells) && line[0] === cells[0];
  }

  /**
   * Seçimi değerlendirir.
   * @returns {{ kind: 'word'|'bonus'|'repeat'|'none', word?, index?, reversed? }}
   */
  function judge(state, cells, found, dictionary) {
    if (!cells || cells.length < 3) return { kind: 'none' };
    var text = textOf(state.grid, cells);
    var rev = Array.from(text).reverse().join('');
    for (var i = 0; i < state.placed.length; i++) {
      var p = state.placed[i];
      if (p.upper === text || p.upper === rev) {
        if (found && found[p.upper]) return { kind: 'repeat', word: p.upper, index: i };
        // Aynı kelime ızgarada başka yerde de okunabiliyorsa yine kabul (nadir).
        return { kind: 'word', word: p.upper, index: i, reversed: isReverse(dirOfCells(state.size, cells)) };
      }
    }
    if (dictionary) {
      if (dictionary[text]) return { kind: found && found['+' + text] ? 'repeat' : 'bonus', word: text };
      if (dictionary[rev]) return { kind: found && found['+' + rev] ? 'repeat' : 'bonus', word: rev };
    }
    return { kind: 'none' };
  }
  function dirOfCells(size, cells) {
    if (cells.length < 2) return 0;
    var dr = Math.sign(Math.floor(cells[1] / size) - Math.floor(cells[0] / size));
    var dc = Math.sign((cells[1] % size) - (cells[0] % size));
    for (var d = 0; d < 8; d++) if (DIRS[d][0] === dr && DIRS[d][1] === dc) return d;
    return 0;
  }

  /** Sözlük: dilin bütün paketlerindeki kelimeler, büyük harfle (bonus kelime denetimi). */
  function buildDictionary(packs, lang) {
    var out = {};
    (packs || []).forEach(function (p) { (p.words || []).forEach(function (w) { if (validWord(w, lang)) out[upper(w, lang)] = 1; }); });
    return out;
  }

  // ------------------------------------------------------------------ puan
  var COMBO_WINDOW = 7000; // ms: bu süre içinde bulunan kelimeler seriyi büyütür
  /**
   * @param {object} o { length, reversed, diagonal, combo, bonus }
   */
  function wordPoints(o) {
    if (o.bonus) return 15 * o.length;
    var base = 10 * o.length;
    if (o.length >= 8) base += 25;
    if (o.reversed) base = Math.round(base * 1.2);
    if (o.diagonal) base = Math.round(base * 1.1);
    var mult = 1 + Math.min(8, o.combo || 0) * 0.25; // en çok 3x
    return Math.round(base * mult);
  }
  function nextCombo(prevCombo, prevAt, now) { return prevAt && now - prevAt <= COMBO_WINDOW ? Math.min(8, prevCombo + 1) : 0; }

  /** Seviye sonunda yıldız: ipucusuz ve süre içinde 3, bir ipucu ya da biraz geç 2, yoksa 1. */
  function stars(o) {
    if (o.hints === 0 && o.seconds <= o.par) return 3;
    if (o.hints <= 1 && o.seconds <= o.par * 1.6) return 2;
    return 1;
  }
  function timeBonus(seconds, par) { return Math.max(0, Math.round((par - seconds) * 3)); }

  // ------------------------------------------------------------------ seviyeler
  var LEVELS_PER_PACK = 8;
  /** Paket içi seviye k (0..7) için kurallar. */
  function levelSpec(k) {
    k = Math.max(0, Math.min(LEVELS_PER_PACK - 1, k | 0));
    var sizes = [8, 8, 9, 10, 11, 12, 13, 14];
    var counts = [6, 7, 8, 9, 10, 11, 12, 13];
    var dirs = k < 2 ? 'easy' : k < 5 ? 'medium' : 'hard';
    var size = sizes[k]; var count = counts[k];
    return { level: k, size: size, count: count, dirs: dirs, par: 12 * count + size * 2, decoy: 0.2 + k * 0.06 };
  }
  /** Paket i'nin açılması için gereken toplam yıldız. İlk dört paket açık. */
  function packUnlockStars(i) { return i < 4 ? 0 : (i - 3) * 9; }

  /** Günün bulmacası: tarih (YYYY-MM-DD) + dil. Herkes aynı ızgarayı görür. */
  function dailySpec(dateKey, lang, packs) {
    var r = rng('daily:' + dateKey + ':' + lang);
    var pack = packs[r.int(packs.length)];
    return { seed: 'daily:' + dateKey + ':' + lang, pack: pack.id, size: 12, count: 12, dirs: 'hard', par: 170, decoy: 0.45 };
  }
  function dateKey(d) {
    d = d || new Date();
    var m = d.getMonth() + 1; var day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }
  /** Ardışık gün serisi: dün de çözüldüyse +1, bugün zaten sayıldıysa aynı, yoksa 1. */
  function nextStreak(prev, lastKey, todayKey) {
    if (lastKey === todayKey) return prev || 1;
    var t = new Date(todayKey + 'T12:00:00'); t.setDate(t.getDate() - 1);
    return lastKey === dateKey(t) ? (prev || 0) + 1 : 1;
  }

  // ------------------------------------------------------------------ zamanlı kip
  var TIMED = { start: 120, perWord: 4, clearBonus: 10, clearPoints: 200, size: 10, count: 8 };

  return {
    hashSeed: hashSeed, rng: rng, LANGS: LANGS, upper: upper, lower: lower, letters: letters, validWord: validWord,
    DIRS: DIRS, DIR_SETS: DIR_SETS, isReverse: isReverse, isDiagonal: isDiagonal,
    generate: generate, countOccurrences: countOccurrences, reshuffleFillers: reshuffleFillers, rotate: rotate,
    lineCells: lineCells, textOf: textOf, sameCells: sameCells, validLine: validLine, judge: judge, dirOfCells: dirOfCells,
    buildDictionary: buildDictionary, wordPoints: wordPoints, nextCombo: nextCombo, COMBO_WINDOW: COMBO_WINDOW,
    stars: stars, timeBonus: timeBonus, LEVELS_PER_PACK: LEVELS_PER_PACK, levelSpec: levelSpec, packUnlockStars: packUnlockStars,
    dailySpec: dailySpec, dateKey: dateKey, nextStreak: nextStreak, TIMED: TIMED,
  };
});
