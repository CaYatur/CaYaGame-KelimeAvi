/* Kelime Avı: oyunun arayüzü ve akışı. Kurallar js/core.js'de, ızgara js/board.js'de, çok oyunculu js/multi.js'de. */
(async function () {
  'use strict';
  var G = window.CaYaGame;
  var Core = window.KelimeCore;
  var Audio = window.KelimeAudio;
  var Fx = window.KelimeFx;
  var $ = function (id) { return document.getElementById(id); };
  var t = function (k, v) { return G.t(k, v); };
  var DEFAULT_AVATAR = 'assets/avatar.png';
  var COLORS = ['#14b8a6', '#f43f5e', '#f59e0b', '#8b5cf6', '#0ea5e9', '#22c55e', '#ec4899', '#f97316', '#06b6d4', '#84cc16', '#e11d48', '#6366f1'];
  var HINT_COST = 20;

  await G.init({ languages: { default: 'tr', supported: ['tr', 'en'], files: 'locales/{lang}.json' } });

  // Başarımlar (cayagame.json ile aynı kimlikler; test/manifest.test.js eşleşmeyi denetler)
  var ACH = [
    { id: 'first-word', name: { tr: 'İlk av', en: 'First catch' }, desc: { tr: 'İlk kelimeni bul.', en: 'Find your first word.' } },
    { id: 'first-puzzle', name: { tr: 'Bulmaca çözücü', en: 'Puzzle solver' }, desc: { tr: 'Bir bulmacayı bitir.', en: 'Finish a puzzle.' } },
    { id: 'three-stars', name: { tr: 'Üç yıldız', en: 'Three stars' }, desc: { tr: 'Bir seviyeden 3 yıldız al.', en: 'Get 3 stars on a level.' } },
    { id: 'no-hints', name: { tr: 'Kendi gözümle', en: 'My own eyes' }, desc: { tr: 'En az 10 kelimelik bir bulmacayı ipucusuz bitir.', en: 'Finish a 10+ word puzzle without hints.' } },
    { id: 'combo-5', name: { tr: 'Seri avcı', en: 'Streak hunter' }, desc: { tr: '5 kelimelik seri yap.', en: 'Build a 5-word combo.' } },
    { id: 'long-word', name: { tr: 'Uzun soluk', en: 'Long breath' }, desc: { tr: '10 harf ya da daha uzun bir kelime bul.', en: 'Find a word of 10 or more letters.' } },
    { id: 'backwards-25', name: { tr: 'Aynadan bakış', en: 'Mirror reader' }, desc: { tr: 'Tersten yazılmış 25 kelime bul.', en: 'Find 25 backwards words.' } },
    { id: 'bonus-word', name: { tr: 'Listede yoktu', en: 'Off the list' }, desc: { tr: 'Bir bonus kelime bul.', en: 'Find a bonus word.' } },
    { id: 'speedy', name: { tr: 'Şimşek', en: 'Lightning' }, desc: { tr: 'Bir bulmacayı 60 saniyenin altında bitir.', en: 'Finish a puzzle in under 60 seconds.' } },
    { id: 'pack-complete', name: { tr: 'Paket tamam', en: 'Pack complete' }, desc: { tr: 'Bir paketin bütün seviyelerini bitir.', en: 'Finish every level in a pack.' } },
    { id: 'all-stars', name: { tr: 'Gökyüzü', en: 'Full sky' }, desc: { tr: 'Bir paketin bütün seviyelerinden 3 yıldız al.', en: 'Get 3 stars on every level in a pack.' }, hidden: true },
    { id: 'daily-first', name: { tr: 'Günaydın', en: 'Good morning' }, desc: { tr: 'Günün bulmacasını çöz.', en: 'Solve a daily puzzle.' } },
    { id: 'daily-7', name: { tr: 'Bir hafta', en: 'One week' }, desc: { tr: '7 günlük seri yap.', en: 'Reach a 7-day streak.' } },
    { id: 'timed-20', name: { tr: 'Saatle yarış', en: 'Beat the clock' }, desc: { tr: 'Zamana karşı kipte tek seferde 20 kelime bul.', en: 'Find 20 words in one time attack run.' } },
    { id: 'multi-win', name: { tr: 'Yarış birincisi', en: 'Race winner' }, desc: { tr: 'Bir çok oyunculu yarışı kazan.', en: 'Win a multiplayer race.' } },
    { id: 'polyglot', name: { tr: 'İki dilli', en: 'Bilingual' }, desc: { tr: 'Hem Türkçe hem İngilizce bir bulmaca çöz.', en: 'Solve a puzzle in both Turkish and English.' } },
    { id: 'words-500', name: { tr: 'Kelime ustası', en: 'Word master' }, desc: { tr: 'Toplam 500 kelime bul.', en: 'Find 500 words in total.' } },
    { id: 'words-2000', name: { tr: 'Yürüyen sözlük', en: 'Walking dictionary' }, desc: { tr: 'Toplam 2000 kelime bul.', en: 'Find 2000 words in total.' }, hidden: true },
  ];

  // ---------------------------------------------------------------- kayıt
  var P = defaults();
  function defaults() {
    return {
      v: 1, coins: 60, sound: true, volume: 0.6, motion: false, contrast: false, lefty: false,
      levels: { tr: {}, en: {} }, last: {}, timedBest: 0,
      daily: { last: null, streak: 0, best: 0, results: {} },
      stats: { words: 0, puzzles: 0, bonus: 0, longest: '', backwards: 0, solvedLangs: {} },
      ach: {},
    };
  }
  try {
    var saved = await G.save.load('progress');
    if (saved && saved.data && saved.data.v === 1) P = deepMerge(defaults(), saved.data);
  } catch (e) { /* ilk açılış */ }
  function deepMerge(a, b) {
    Object.keys(b || {}).forEach(function (k) {
      if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object') a[k] = deepMerge(a[k], b[k]);
      else a[k] = b[k];
    });
    return a;
  }
  var saveTimer = null;
  function persist(now) {
    clearTimeout(saveTimer);
    var go = function () { G.save.store('progress', P).catch(function () {}); };
    if (now) go(); else saveTimer = setTimeout(go, 700);
  }

  // ---------------------------------------------------------------- sözlükler
  var DICT = {}; // lang -> { packs, dictionary, all }
  async function loadWords(lang) {
    if (DICT[lang]) return DICT[lang];
    var res = await fetch('words/' + lang + '.json');
    var data = await res.json();
    var all = [];
    data.packs.forEach(function (p) { all = all.concat(p.words); });
    DICT[lang] = { packs: data.packs, dictionary: Core.buildDictionary(data.packs, lang), all: all };
    return DICT[lang];
  }
  function gameLang() { return G.i18n.lang === 'tr' ? 'tr' : 'en'; }
  await loadWords(gameLang());

  // ---------------------------------------------------------------- görünüm ayarları
  var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false, addEventListener: function () {} };
  function reducedMotion() { return P.motion || mq.matches; }
  function applyPrefs() {
    document.documentElement.classList.toggle('reduce-motion', reducedMotion());
    document.documentElement.classList.toggle('contrast', !!P.contrast);
    document.documentElement.classList.toggle('lefty', !!P.lefty);
    Fx.setReduced(reducedMotion());
    Audio.setEnabled(P.sound); Audio.setVolume(P.volume);
    var b = $('btn-sound'); b.setAttribute('aria-pressed', String(!!P.sound));
    b.querySelector('use').setAttribute('href', P.sound ? '#i-sound' : '#i-mute');
    b.setAttribute('aria-label', t('settings.sound')); b.title = t('settings.sound');
  }
  if (mq.addEventListener) mq.addEventListener('change', applyPrefs);
  Fx.attach($('fx'));
  document.addEventListener('pointerdown', function () { Audio.unlock(); }, { once: true });

  // ---------------------------------------------------------------- dil seçici
  var langSel = $('lang');
  G.i18n.languages.forEach(function (l) { var o = document.createElement('option'); o.value = l; o.textContent = G.i18n.name(l); langSel.appendChild(o); });
  langSel.value = G.i18n.lang;
  langSel.addEventListener('change', function () { G.i18n.set(langSel.value); });
  G.on('lang', async function () {
    langSel.value = G.i18n.lang;
    document.title = t('title');
    await loadWords(gameLang());
    applyPrefs(); renderAll();
  });

  // ---------------------------------------------------------------- yardımcılar
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function icon(name, cls) { var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('aria-hidden', 'true'); if (cls) s.setAttribute('class', cls); var u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', '#i-' + name); s.appendChild(u); return s; }
  function fmtTime(ms) { var s = Math.max(0, Math.round(ms / 1000)); var m = Math.floor(s / 60); s %= 60; return m + ':' + (s < 10 ? '0' : '') + s; }
  function packName(id) { return t('pack.' + id); }
  function loc(map) { return map[G.i18n.lang] || map.en || map.tr; }
  function toast(text, kind) {
    var box = $('toasts'); var n = el('div', 'toast ' + (kind || ''), text);
    box.appendChild(n);
    setTimeout(function () { n.classList.add('out'); setTimeout(function () { n.remove(); }, 400); }, 2600);
  }
  function floatText(x, y, text, color) {
    var f = el('div', 'float', text); f.style.left = x + 'px'; f.style.top = y + 'px'; if (color) f.style.color = color;
    document.body.appendChild(f); setTimeout(function () { f.remove(); }, 1100);
  }
  function bump(node) { node.classList.remove('bump'); void node.offsetWidth; node.classList.add('bump'); }

  // ---------------------------------------------------------------- ekranlar
  var screens = ['s-home', 's-packs', 's-play', 's-intro', 's-room', 's-stats'];
  var current = 's-home'; var history = [];
  function show(id, noPush) {
    if (!noPush && current !== id) history.push(current);
    screens.forEach(function (s) { $(s).hidden = s !== id; });
    current = id;
    document.body.dataset.screen = id;
    window.scrollTo(0, 0);
  }
  function back() { var prev = history.pop() || 's-home'; show(prev, true); renderAll(); }
  Array.prototype.forEach.call(document.querySelectorAll('[data-back]'), function (b) { b.addEventListener('click', function () { Audio.play('click'); back(); }); });
  $('brand').addEventListener('click', function () { if (current === 's-play' && S && !S.over) { pauseGame(); return; } history = []; show('s-home', true); renderAll(); });

  // ---------------------------------------------------------------- pencere
  var modalClose = null;
  function modal(title, body, actions, opts) {
    $('modal-title').textContent = title;
    var b = $('modal-body'); b.innerHTML = ''; if (body) b.appendChild(body);
    var a = $('modal-actions'); a.innerHTML = '';
    (actions || []).forEach(function (x) {
      var btn = el('button', 'btn' + (x.primary ? ' primary' : ''), x.label); btn.type = 'button';
      btn.addEventListener('click', function () { Audio.play('click'); if (!x.keep) closeModal(true); x.run && x.run(); });
      a.appendChild(btn);
    });
    $('modal').hidden = false;
    $('modal').classList.toggle('wide', !!(opts && opts.wide));
    modalClose = (opts && opts.onClose) || null;
    $('modal-x').hidden = !!(opts && opts.noClose);
    setTimeout(function () { var f = a.querySelector('.primary') || $('modal-x'); if (f && !f.hidden) f.focus(); }, 30);
  }
  function closeModal(silent) {
    if ($('modal').hidden) return;
    $('modal').hidden = true;
    var c = modalClose; modalClose = null;
    if (c && !silent) c();
  }
  $('modal-x').addEventListener('click', function () { closeModal(); });
  $('modal').addEventListener('pointerdown', function (e) { if (e.target === $('modal') && !$('modal-x').hidden) closeModal(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('modal').hidden && !$('modal-x').hidden) closeModal(); });

  // ---------------------------------------------------------------- başarımlar
  function unlock(id) {
    if (P.ach[id]) return;
    P.ach[id] = Date.now(); persist();
    G.achievements.unlock(id).catch(function () {});
    if (G.env !== 'hub') { var a = ACH.filter(function (x) { return x.id === id; })[0]; if (a) toast(t('ach.toast', { name: loc(a.name) }), 'ach'); }
  }
  function submitScore(board, value) { return G.scores.submit(board, value).catch(function () { return null; }); }
  function totalStars(lang) {
    var L = P.levels[lang] || {}; var n = 0;
    Object.keys(L).forEach(function (k) { (L[k] || []).forEach(function (s) { n += s || 0; }); });
    return n;
  }

  // ---------------------------------------------------------------- oyuncu
  function renderMe() {
    $('me-name').textContent = G.player.name || t('guest');
    $('me-avatar').src = G.player.avatarOr(DEFAULT_AVATAR);
    $('me-sub').textContent = t('menu.starsTotal', { n: totalStars(gameLang()) });
    $('me-streak').querySelector('b').textContent = t('menu.streak', { n: currentStreak() });
    $('me-streak').classList.toggle('on', currentStreak() > 0);
    $('sign-in').hidden = G.player.signedIn || G.env !== 'hub';
    $('coins-n').textContent = G.i18n.number(P.coins);
    $('coins').title = t('play.hintCost', { n: P.coins });
  }
  $('sign-in-link').addEventListener('click', function () { G.ui.signIn(); });
  G.on('player', function () { renderMe(); });

  function currentStreak() {
    var last = P.daily.last; if (!last) return 0;
    var today = Core.dateKey(); if (last === today) return P.daily.streak;
    var y = new Date(); y.setDate(y.getDate() - 1);
    return last === Core.dateKey(y) ? P.daily.streak : 0;
  }

  // ---------------------------------------------------------------- ana menü
  function heroArt() {
    var box = $('hero-art'); box.innerHTML = '';
    var word = Core.upper(t('title').split(' ')[0], gameLang());
    var n = 6; var r = Core.rng('hero:' + gameLang());
    var L = Core.LANGS[gameLang()].alphabet;
    var g = el('div', 'mini'); g.style.setProperty('--n', n);
    var path = []; for (var i = 0; i < Math.min(word.length, n); i++) path.push(i * n + i);
    for (var k = 0; k < n * n; k++) {
      var idx = path.indexOf(k);
      var c = el('span', idx >= 0 ? 'on' : '', idx >= 0 ? Array.from(word)[idx] : L[r.int(L.length)]);
      if (idx >= 0) c.style.setProperty('--k', idx * 90 + 'ms');
      g.appendChild(c);
    }
    box.appendChild(g);
  }
  function nextLevel(lang) {
    var packs = DICT[lang].packs; var stars = totalStars(lang);
    var last = P.last[lang];
    if (last) {
      var L = (P.levels[lang][last.pack] || []);
      if (!L[last.level]) return last;
      if (last.level + 1 < Core.LEVELS_PER_PACK) return { pack: last.pack, level: last.level + 1 };
    }
    for (var i = 0; i < packs.length; i++) {
      if (stars < Core.packUnlockStars(i)) break;
      var arr = P.levels[lang][packs[i].id] || [];
      for (var k = 0; k < Core.LEVELS_PER_PACK; k++) if (!arr[k]) return { pack: packs[i].id, level: k };
    }
    return { pack: packs[0].id, level: 0 };
  }
  function renderHome() {
    heroArt(); renderMe();
    var lang = gameLang(); var nx = nextLevel(lang);
    $('m-continue-sub').textContent = t('menu.continueSub', { pack: packName(nx.pack), level: nx.level + 1 });
    $('m-packs-sub').textContent = t('menu.packsSub', { n: DICT[lang].packs.length, stars: totalStars(lang) });
    var res = P.daily.results[Core.dateKey() + ':' + lang];
    $('m-daily-sub').textContent = res ? t('menu.dailyDone', { time: fmtTime(res.ms) }) : t('menu.dailyNew');
    $('m-daily').classList.toggle('done', !!res);
    $('m-timed-sub').textContent = t('menu.timedSub', { score: G.i18n.number(P.timedBest) });
    $('m-stats-sub').textContent = Object.keys(P.ach).length + '/' + ACH.length;
  }
  $('m-continue').addEventListener('click', function () { Audio.play('click'); var nx = nextLevel(gameLang()); startLevel(nx.pack, nx.level); });
  $('m-packs').addEventListener('click', function () { Audio.play('click'); show('s-packs'); renderPacks(); });
  $('m-daily').addEventListener('click', function () { Audio.play('click'); openDaily(); });
  $('m-timed').addEventListener('click', function () { Audio.play('click'); openTimed(); });
  $('m-multi').addEventListener('click', function () { Audio.play('click'); Multi.open(); });
  $('m-stats').addEventListener('click', function () { Audio.play('click'); show('s-stats'); renderStats(); });
  $('m-help').addEventListener('click', function () { Audio.play('click'); openHelp(); });

  // ---------------------------------------------------------------- paketler
  function renderPacks() {
    var lang = gameLang(); var box = $('packs'); box.innerHTML = '';
    var stars = totalStars(lang);
    $('packs-stars').innerHTML = ''; $('packs-stars').appendChild(icon('star')); $('packs-stars').appendChild(document.createTextNode(' ' + stars));
    DICT[lang].packs.forEach(function (p, i) {
      var need = Core.packUnlockStars(i); var locked = stars < need;
      var arr = P.levels[lang][p.id] || []; var done = arr.filter(Boolean).length;
      var got = arr.reduce(function (a, b) { return a + (b || 0); }, 0);
      var card = el('button', 'pack' + (locked ? ' locked' : '') + (done === Core.LEVELS_PER_PACK ? ' complete' : '')); card.type = 'button';
      card.style.setProperty('--pc', COLORS[i % COLORS.length]);
      var ic = el('span', 'pack-icon'); ic.appendChild(icon(locked ? 'lock' : p.icon)); card.appendChild(ic);
      var txt = el('span', 'pack-text');
      txt.appendChild(el('b', '', packName(p.id)));
      txt.appendChild(el('small', '', locked ? t('packs.locked', { n: need }) : t('packs.progress', { done: done, total: Core.LEVELS_PER_PACK })));
      var bar = el('span', 'bar'); var fill = el('i'); fill.style.width = (done / Core.LEVELS_PER_PACK * 100) + '%'; bar.appendChild(fill); txt.appendChild(bar);
      card.appendChild(txt);
      var st = el('span', 'pack-stars'); st.appendChild(icon('star')); st.appendChild(document.createTextNode(got + '/' + Core.LEVELS_PER_PACK * 3)); card.appendChild(st);
      card.disabled = locked;
      card.addEventListener('click', function () { Audio.play('click'); openPack(p, i); });
      box.appendChild(card);
    });
  }
  function openPack(p) {
    var lang = gameLang(); var arr = P.levels[lang][p.id] || [];
    var body = el('div', 'levels');
    for (var k = 0; k < Core.LEVELS_PER_PACK; k++) {
      (function (k) {
        var spec = Core.levelSpec(k);
        var open = k === 0 || arr[k - 1] || arr[k];
        var b = el('button', 'level' + (arr[k] ? ' done' : '') + (open ? '' : ' locked')); b.type = 'button'; b.disabled = !open;
        b.appendChild(el('b', '', String(k + 1)));
        var stars = el('span', 'lv-stars'); for (var s = 0; s < 3; s++) { var ic = icon('star'); if (s < (arr[k] || 0)) ic.classList.add('on'); stars.appendChild(ic); }
        b.appendChild(stars);
        b.appendChild(el('small', '', spec.size + '×' + spec.size));
        b.title = t('packs.levelInfo', { size: spec.size, count: spec.count }) + ' · ' + t('packs.dirs.' + spec.dirs);
        b.addEventListener('click', function () { closeModal(true); startLevel(p.id, k); });
        body.appendChild(b);
      })(k);
    }
    var info = el('p', 'hint center', t('packs.dirs.easy') + ' → ' + t('packs.dirs.hard'));
    var wrap = el('div'); wrap.appendChild(body); wrap.appendChild(info);
    modal(packName(p.id), wrap, [], { wide: true });
  }

  // ---------------------------------------------------------------- oyun durumu
  var S = null; // şu anki oyun
  var board = window.KelimeBoard.create($('board'), {
    onChange: function (cells, grew) {
      var txt = Core.textOf(S.state.grid, cells);
      var cur = $('p-current'); cur.textContent = cells.length > 1 ? txt : ''; cur.className = 'current' + (cells.length > 1 ? ' on' : '');
      if (grew && cells.length > 1) Audio.play('tick', cells.length - 1);
    },
    onSelect: function (cells) { onSelection(cells); },
    onFirstInput: function () { Audio.unlock(); },
  });
  var Multi = window.KelimeMulti.create({
    G: G, Core: Core, Audio: Audio, Fx: Fx, t: t, $: $, el: el, icon: icon, show: show, back: back, modal: modal, closeModal: closeModal,
    toast: toast, floatText: floatText, board: board, COLORS: COLORS, loadWords: loadWords, gameLang: gameLang, packName: packName, fmtTime: fmtTime,
    startPlay: function (s) { beginSession(s); }, endPlay: function () { stopTimer(); }, getSession: function () { return S; },
    renderWords: function () { renderWords(); }, setScore: function (n) { setScore(n); }, unlock: unlock, persist: persist, P: function () { return P; },
    defaultAvatar: DEFAULT_AVATAR, home: function () { history = []; show('s-home', true); renderAll(); },
  });

  function newSession(o) {
    return Object.assign({
      mode: 'level', lang: gameLang(), pack: null, level: 0, spec: null, state: null,
      found: {}, order: [], bonus: [], score: 0, combo: 0, lastAt: 0, hints: 0, hintStage: {},
      elapsed: 0, tickAt: 0, paused: false, over: false, timeLeft: 0, boards: 0, colorIdx: 0, wordsFound: 0, maxCombo: 0, seedBase: '',
    }, o);
  }
  async function makeBoard(spec, lang, seed, pool) {
    var D = await loadWords(lang);
    return Core.generate({ lang: lang, words: pool || D.all, size: spec.size, count: spec.count, dirs: spec.dirs, seed: seed, decoy: spec.decoy });
  }
  function packWords(lang, packId) { var p = DICT[lang].packs.filter(function (x) { return x.id === packId; })[0]; return p ? p.words : DICT[lang].all; }

  async function startLevel(packId, k) {
    var lang = gameLang(); await loadWords(lang);
    var spec = Core.levelSpec(k);
    // Aynı seviye her oynanışta biraz farklı: tekrar oynayınca yeni ızgara
    var plays = (P.levels[lang][packId] && P.levels[lang][packId][k]) ? Date.now() : 0;
    var seed = 'lv:' + lang + ':' + packId + ':' + k + ':' + plays;
    var state = await makeBoard(spec, lang, seed, packWords(lang, packId));
    P.last[lang] = { pack: packId, level: k }; persist();
    beginSession(newSession({ mode: 'level', lang: lang, pack: packId, level: k, spec: spec, state: state }));
  }

  function beginSession(s) {
    closeModal(true);
    S = s; S.tickAt = performance.now();
    show('s-play', current === 's-play');
    document.body.dataset.mode = S.mode;
    board.setState(S.state, { animate: !reducedMotion() });
    board.setLocked(false);
    renderPlayHead(); renderWords(); setScore(S.score);
    $('p-bonus').innerHTML = '';
    $('p-bonus-box').hidden = S.mode === 'multi';
    $('p-actions').hidden = S.mode === 'multi';
    $('mp-scores').hidden = S.mode !== 'multi';
    $('mp-react').hidden = S.mode !== 'multi';
    $('p-hint-cost').textContent = t('play.hintCost', { n: HINT_COST });
    setCombo(0);
    startTimer();
    setTimeout(function () { $('board').focus({ preventScroll: true }); }, 50);
  }

  function renderPlayHead() {
    if (!S) return;
    var title = S.mode === 'level' ? packName(S.pack) : S.mode === 'daily' ? t('daily.title') : S.mode === 'timed' ? t('timed.title') : t('multi.title');
    var sub = S.mode === 'level' ? t('packs.level', { n: S.level + 1 }) : S.mode === 'daily' ? G.i18n.date(new Date()) : S.mode === 'timed' ? t('timed.boards', { n: S.boards + 1 }) : (S.pack ? packName(S.pack) : '');
    if (S.lang !== G.i18n.lang) sub += ' · ' + t('play.gridLang', { lang: G.i18n.name(S.lang) });
    $('p-title').textContent = title; $('p-sub').textContent = sub;
    $('p-timer').classList.toggle('countdown', S.mode === 'timed' || S.mode === 'multi');
  }
  function renderWords() {
    if (!S) return;
    var ul = $('p-words'); ul.innerHTML = '';
    var found = 0;
    S.state.placed.forEach(function (p) {
      var f = S.found[p.upper];
      var li = el('li', f ? 'found' : '');
      var w = el('span', 'w', p.upper); li.appendChild(w);
      if (f) { li.style.setProperty('--wc', f.color); found++; if (f.name) li.appendChild(el('small', '', f.name)); }
      else if (S.hintStage[p.upper]) li.classList.add('hinted');
      li.dataset.len = Array.from(p.upper).length;
      ul.appendChild(li);
    });
    $('p-found').textContent = t('play.found', { found: found, total: S.state.placed.length });
  }
  function setScore(n) { if (S) S.score = n; var b = $('p-score'); b.textContent = G.i18n.number(n); bump(b); }
  function setCombo(c) {
    var box = $('p-combo');
    box.classList.toggle('on', c > 0);
    $('p-combo-text').textContent = c > 0 ? t('play.combo', { n: G.i18n.number(1 + c * 0.25) }) : '';
    var fill = $('p-combo-fill'); fill.style.transition = 'none'; fill.style.width = '100%'; void fill.offsetWidth;
    if (c > 0) { fill.style.transition = 'width ' + Core.COMBO_WINDOW + 'ms linear'; fill.style.width = '0%'; }
  }

  // ---------------------------------------------------------------- zaman
  var raf = null; var lastSecond = -1;
  function startTimer() { stopTimer(); lastSecond = -1; S.tickAt = performance.now(); raf = requestAnimationFrame(frame); }
  function stopTimer() { if (raf) cancelAnimationFrame(raf); raf = null; }
  function frame(now) {
    if (!S || S.over) return;
    var dt = now - S.tickAt; S.tickAt = now;
    if (!S.paused && !document.hidden) {
      S.elapsed += dt;
      if (S.mode === 'timed') {
        S.timeLeft -= dt;
        var sec = Math.ceil(S.timeLeft / 1000);
        if (sec !== lastSecond && sec <= 10 && sec > 0) Audio.play('tickClock', sec <= 5);
        lastSecond = sec;
        if (S.timeLeft <= 0) { S.timeLeft = 0; drawTime(); timedOver(); return; }
      }
      if (S.mode === 'multi') Multi.frame(dt);
    }
    drawTime();
    raf = requestAnimationFrame(frame);
  }
  function drawTime() {
    var ring = $('p-timer-ring'); var len = 2 * Math.PI * 17;
    var shown; var frac;
    if (S.mode === 'timed') { shown = S.timeLeft; frac = Math.min(1, S.timeLeft / (Core.TIMED.start * 1000)); }
    else if (S.mode === 'multi') { shown = Multi.timeLeft(); frac = Multi.timeFrac(); }
    else { shown = S.elapsed; frac = S.spec && S.spec.par ? Math.max(0, 1 - S.elapsed / (S.spec.par * 1000)) : 1; }
    $('p-time').textContent = fmtTime(shown);
    ring.style.strokeDasharray = len; ring.style.strokeDashoffset = String(len * (1 - frac));
    $('p-timer').classList.toggle('urgent', (S.mode === 'timed' || S.mode === 'multi') && shown < 10500);
  }

  // ---------------------------------------------------------------- seçim
  function onSelection(cells) {
    if (!S || S.over || S.paused) return;
    var cur = $('p-current');
    if (cells.length < 2) { cur.className = 'current'; return; }
    if (S.mode === 'multi') { Multi.claim(cells); return; }
    var D = DICT[S.lang];
    var res = Core.judge(S.state, cells, S.found, D.dictionary);
    if (res.kind === 'word') { foundWord(res, cells); cur.className = 'current on ok'; }
    else if (res.kind === 'bonus') { foundBonus(res.word, cells); cur.className = 'current on bonus'; }
    else if (res.kind === 'repeat') { Audio.play('repeat'); toast(t('play.already')); cur.className = 'current on'; }
    else { Audio.play('wrong'); board.shake(); cur.className = 'current on bad'; S.combo = 0; setCombo(0); }
    setTimeout(function () { cur.className = 'current'; }, 700);
  }
  function foundWord(res, cells) {
    var p = S.state.placed[res.index]; var now = performance.now();
    S.combo = Core.nextCombo(S.combo, S.lastAt, now); S.lastAt = now; S.maxCombo = Math.max(S.maxCombo, S.combo);
    var len = Array.from(p.upper).length;
    var pts = Core.wordPoints({ length: len, reversed: res.reversed, diagonal: Core.isDiagonal(Core.dirOfCells(S.state.size, cells)), combo: S.combo });
    var color = COLORS[S.colorIdx++ % COLORS.length];
    S.found[p.upper] = { color: color, cells: cells.slice() }; S.order.push(p.upper); S.wordsFound++;
    board.markFound(cells, color);
    setScore(S.score + pts); setCombo(S.combo);
    P.coins += 2; P.stats.words++;
    if (res.reversed) P.stats.backwards++;
    if (len > Array.from(P.stats.longest || '').length) P.stats.longest = p.upper;
    renderMe(); bump($('coins'));
    var last = board.center(cells[cells.length - 1]);
    floatText(last.x, last.y, '+' + pts, color);
    Fx.sparkle(cells.map(function (c) { return board.center(c); }), color);
    Audio.play('found', S.combo);
    if (S.combo >= 2) toast(t('play.combo', { n: G.i18n.number(1 + S.combo * 0.25) }), 'combo');
    // başarımlar
    unlock('first-word');
    if (S.combo >= 4) unlock('combo-5');
    if (len >= 10) unlock('long-word');
    if (P.stats.backwards >= 25) unlock('backwards-25');
    if (P.stats.words >= 500) unlock('words-500');
    if (P.stats.words >= 2000) unlock('words-2000');
    if (S.mode === 'timed') { S.timeLeft += Core.TIMED.perWord * 1000; floatText(last.x, last.y - 28, '+' + Core.TIMED.perWord + 's', '#38bdf8'); if (S.wordsFound >= 20) unlock('timed-20'); }
    persist(); renderWords();
    var li = $('p-words').children[res.index]; if (li) bump(li);
    if (Object.keys(S.found).length === S.state.placed.length) setTimeout(boardDone, 450);
  }
  function foundBonus(word, cells) {
    S.found['+' + word] = true; S.bonus.push(word);
    var pts = Core.wordPoints({ length: Array.from(word).length, bonus: true });
    setScore(S.score + pts); P.coins += 5; P.stats.bonus++; renderMe(); bump($('coins'));
    var chip = el('span', 'bonus-chip', word); $('p-bonus').appendChild(chip);
    var c = board.center(cells[Math.floor(cells.length / 2)]);
    Fx.burst(c.x, c.y, '#fbbf24'); floatText(c.x, c.y, '+' + pts, '#fbbf24');
    Audio.play('bonus'); toast(t('play.bonusFound', { word: word }), 'bonus');
    unlock('bonus-word'); persist();
  }

  // ---------------------------------------------------------------- araçlar
  $('p-hint').addEventListener('click', function () {
    if (!S || S.over || S.mode === 'multi') return;
    if (P.coins < HINT_COST) { toast(t('play.noCoins'), 'bad'); Audio.play('wrong'); return; }
    var left = S.state.placed.filter(function (p) { return !S.found[p.upper]; });
    if (!left.length) return;
    left.sort(function (a, b) { return (S.hintStage[a.upper] || 0) - (S.hintStage[b.upper] || 0); });
    var target = left.filter(function (p) { return (S.hintStage[p.upper] || 0) === 1; })[0] || left[0];
    var stage = (S.hintStage[target.upper] || 0) + 1; S.hintStage[target.upper] = stage;
    P.coins -= HINT_COST; S.hints++; renderMe(); persist();
    if (stage === 1) { board.hintLetter(target.cells[0]); toast(t('play.hintShown')); }
    else { board.hintWord(target.cells); board.hintLetter(target.cells[0]); toast(t('play.hintWord')); }
    Audio.play('hint'); renderWords();
  });
  $('p-shuffle').addEventListener('click', function () {
    if (!S || S.over || S.mode === 'multi') return;
    S.state = Core.reshuffleFillers(S.state, S.state.seed + ':sh:' + Date.now());
    board.setLetters(S.state.grid); board.clearHints();
    Audio.play('shuffle'); toast(t('play.shuffled'));
  });
  $('p-rotate').addEventListener('click', function () {
    if (!S || S.over || S.mode === 'multi') return;
    var go = function () {
      S.state = Core.rotate(S.state);
      // Bulunan kelimelerin hücrelerini de döndür
      var n = S.state.size; var map = function (idx) { var r = Math.floor(idx / n); var c = idx % n; return c * n + (n - 1 - r); };
      Object.keys(S.found).forEach(function (k) { if (S.found[k] && S.found[k].cells) S.found[k].cells = S.found[k].cells.map(map); });
      board.setState(S.state, { keepFound: false });
      Object.keys(S.found).forEach(function (k) { var f = S.found[k]; if (f && f.cells) board.markFound(f.cells, f.color, { silent: true }); });
      $('board').classList.remove('spin');
    };
    Audio.play('rotate');
    if (reducedMotion()) go(); else { $('board').classList.add('spin'); setTimeout(go, 320); }
  });
  $('p-pause').addEventListener('click', function () { if (S && S.mode === 'multi') { Multi.leaveConfirm(); return; } pauseGame(); });
  function pauseGame() {
    if (!S || S.over || S.mode === 'multi') return;
    S.paused = true; document.body.classList.add('paused');
    modal(t('play.paused'), null, [
      { label: t('play.resume'), primary: true, run: resumeGame },
      { label: t('play.quit'), run: function () { S.paused = false; S.over = true; document.body.classList.remove('paused'); stopTimer(); history = []; show('s-home', true); renderAll(); } },
    ], { onClose: resumeGame });
  }
  function resumeGame() { if (!S) return; S.paused = false; S.tickAt = performance.now(); document.body.classList.remove('paused'); $('board').focus({ preventScroll: true }); }
  G.on('pause', function () { if (S && !S.over && current === 's-play' && S.mode !== 'multi' && !S.paused) pauseGame(); persist(true); });
  document.addEventListener('keydown', function (e) {
    if (current !== 's-play' || !S || S.over || !$('modal').hidden || e.target.tagName === 'INPUT') return;
    if (e.key === 'h' || e.key === 'H') $('p-hint').click();
    else if (e.key === 's' || e.key === 'S') $('p-shuffle').click();
    else if (e.key === 'r' || e.key === 'R') $('p-rotate').click();
    else if (e.key === 'p' || e.key === 'P') $('p-pause').click();
  });

  // ---------------------------------------------------------------- bitişler
  function boardDone() {
    if (!S || S.over) return;
    if (S.mode === 'timed') { nextTimedBoard(); return; }
    if (S.mode === 'multi') return;
    S.over = true; stopTimer(); board.setLocked(true);
    var secs = S.elapsed / 1000;
    P.stats.puzzles++; P.stats.solvedLangs[S.lang] = 1;
    unlock('first-puzzle');
    if (secs < 60) unlock('speedy');
    if (S.hints === 0 && S.state.placed.length >= 10) unlock('no-hints');
    if (P.stats.solvedLangs.tr && P.stats.solvedLangs.en) unlock('polyglot');
    if (S.mode === 'level') levelDone(secs); else if (S.mode === 'daily') dailyDone(secs);
  }

  function resultBody(rows, stars, extra) {
    var box = el('div', 'result');
    if (stars !== undefined) {
      var st = el('div', 'big-stars');
      for (var i = 0; i < 3; i++) { var s = icon('star'); if (i < stars) { s.classList.add('on'); s.style.setProperty('--k', (i * 220 + 200) + 'ms'); } st.appendChild(s); }
      box.appendChild(st);
    }
    var dl = el('dl', 'rows');
    rows.forEach(function (r) { var d = el('div', r[2] || ''); d.appendChild(el('dt', '', r[0])); d.appendChild(el('dd', '', r[1])); dl.appendChild(d); });
    box.appendChild(dl);
    (extra || []).forEach(function (x) { box.appendChild(x); });
    return box;
  }

  function levelDone(secs) {
    var lang = S.lang; var spec = S.spec;
    var stars = Core.stars({ hints: S.hints, seconds: secs, par: spec.par });
    var tb = Core.timeBonus(secs, spec.par); var nh = S.hints === 0 ? 50 + S.level * 10 : 0;
    var total = S.score + tb + nh; setScore(total);
    var arr = P.levels[lang][S.pack] || (P.levels[lang][S.pack] = []);
    var improved = (arr[S.level] || 0) < stars; arr[S.level] = Math.max(arr[S.level] || 0, stars);
    var coins = 10 + stars * 5; P.coins += coins;
    if (stars === 3) unlock('three-stars');
    if (arr.filter(Boolean).length === Core.LEVELS_PER_PACK) unlock('pack-complete');
    if (arr.length === Core.LEVELS_PER_PACK && arr.every(function (s) { return s === 3; })) unlock('all-stars');
    persist(true);
    submitScore('words', P.stats.words); submitScore('stars', totalStars('tr') + totalStars('en'));
    celebrate();
    var rows = [
      [t('result.words'), S.wordsFound + (S.bonus.length ? ' + ' + S.bonus.length : '')],
      [t('result.time'), fmtTime(secs * 1000)],
      [t('result.hints'), String(S.hints)],
      [t('result.timeBonus'), '+' + tb],
      [t('result.noHintBonus'), '+' + nh],
      [t('result.score'), G.i18n.number(total), 'total'],
    ];
    var coinsLine = el('p', 'coins-won'); coinsLine.appendChild(icon('coin')); coinsLine.appendChild(document.createTextNode(' ' + t('result.coins', { n: coins })));
    var hasNext = S.level + 1 < Core.LEVELS_PER_PACK; var pack = S.pack; var level = S.level;
    modal(t('result.levelDone', { n: level + 1 }), resultBody(rows, stars, [coinsLine]), [
      hasNext ? { label: t('result.next'), primary: true, run: function () { startLevel(pack, level + 1); } } : { label: t('menu.packs'), primary: true, run: function () { history = ['s-home']; show('s-packs', true); renderPacks(); } },
      { label: t('result.retry'), run: function () { startLevel(pack, level); } },
      { label: t('result.menu'), run: function () { history = []; show('s-home', true); renderAll(); } },
    ], { noClose: true });
    if (!improved) { /* yıldız zaten vardı */ }
    renderMe();
  }
  function celebrate() { Audio.play('win'); Fx.confetti(COLORS); }

  // ---------------------------------------------------------------- günlük
  function openDaily() {
    var lang = gameLang(); var key = Core.dateKey(); var res = P.daily.results[key + ':' + lang];
    var spec = Core.dailySpec(key, lang, DICT[lang].packs);
    $('intro-title').textContent = t('daily.title');
    $('intro-text').textContent = t('daily.intro');
    $('intro-meta').textContent = G.i18n.date(new Date(), { dateStyle: 'full' }) + ' · ' + packName(spec.pack) + ' · ' + t('menu.streak', { n: currentStreak() });
    $('intro-start').textContent = res ? t('daily.again') : t('daily.start');
    introArt('calendar');
    introAction = startDaily;
    show('s-intro');
  }
  async function startDaily() {
    var lang = gameLang(); await loadWords(lang);
    var key = Core.dateKey();
    var spec = Core.dailySpec(key, lang, DICT[lang].packs);
    var state = await makeBoard(spec, lang, spec.seed, packWords(lang, spec.pack));
    beginSession(newSession({ mode: 'daily', lang: lang, pack: spec.pack, spec: spec, state: state, dateKey: key }));
  }
  function dailyDone(secs) {
    var lang = S.lang; var key = S.dateKey; var rk = key + ':' + lang;
    var first = !P.daily.results[rk];
    var ms = Math.round(secs * 1000);
    if (first) {
      P.daily.results[rk] = { ms: ms, hints: S.hints, score: S.score };
      // Eski sonuçları sil (son 40 gün kalsın)
      var keys = Object.keys(P.daily.results).sort(); while (keys.length > 80) delete P.daily.results[keys.shift()];
      if (P.daily.last !== key) { P.daily.streak = Core.nextStreak(P.daily.streak, P.daily.last, key); P.daily.last = key; }
      P.daily.best = Math.max(P.daily.best, P.daily.streak);
      P.coins += 25;
      submitScore('streak', P.daily.streak);
    }
    unlock('daily-first'); if (P.daily.streak >= 7) unlock('daily-7');
    persist(true); submitScore('words', P.stats.words);
    celebrate();
    var rows = [
      [t('result.words'), S.wordsFound + '/' + S.state.placed.length],
      [t('result.time'), fmtTime(ms)],
      [t('result.hints'), String(S.hints)],
      [t('result.score'), G.i18n.number(S.score), 'total'],
    ];
    var streak = el('p', 'streak-line'); streak.appendChild(icon('flame')); streak.appendChild(document.createTextNode(' ' + t('result.streak', { n: P.daily.streak })));
    var text = t('result.shareText', { date: key, found: S.wordsFound, total: S.state.placed.length, time: fmtTime(ms) }) + (S.hints ? ' · ' + t('result.hints') + ': ' + S.hints : '');
    modal(t('result.dailyDone'), resultBody(rows, undefined, [streak]), [
      { label: t('result.share'), primary: true, keep: true, run: function () { copyText(text); } },
      { label: t('result.menu'), run: function () { history = []; show('s-home', true); renderAll(); } },
    ], { noClose: true });
  }
  function copyText(text) {
    var done = function () { toast(t('result.copied')); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done).catch(fallback); else fallback();
    function fallback() { var ta = el('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e) { /* */ } ta.remove(); }
  }

  // ---------------------------------------------------------------- zamana karşı
  function openTimed() {
    $('intro-title').textContent = t('timed.title');
    $('intro-text').textContent = t('timed.intro', { per: Core.TIMED.perWord, clear: Core.TIMED.clearBonus });
    $('intro-meta').textContent = t('menu.timedSub', { score: G.i18n.number(P.timedBest) });
    $('intro-start').textContent = t('timed.start');
    introArt('clock');
    introAction = startTimed;
    show('s-intro');
  }
  var introAction = null;
  $('intro-start').addEventListener('click', function () { Audio.play('click'); if (introAction) introAction(); });
  function introArt(name) { var a = $('intro-art'); a.innerHTML = ''; a.appendChild(icon(name)); }
  function timedSpec() { return { size: Core.TIMED.size, count: Core.TIMED.count, dirs: 'hard', decoy: 0.4 }; }
  async function startTimed() {
    var lang = gameLang(); await loadWords(lang);
    var seedBase = 'timed:' + lang + ':' + Date.now();
    var state = await makeBoard(timedSpec(), lang, seedBase + ':0');
    beginSession(newSession({ mode: 'timed', lang: lang, pack: 'mixed', spec: timedSpec(), state: state, timeLeft: Core.TIMED.start * 1000, seedBase: seedBase }));
  }
  async function nextTimedBoard() {
    S.boards++; S.timeLeft += Core.TIMED.clearBonus * 1000; setScore(S.score + Core.TIMED.clearPoints);
    toast(t('play.boardClear', { n: Core.TIMED.clearBonus }), 'combo'); Audio.play('bonus');
    var state = await makeBoard(timedSpec(), S.lang, S.seedBase + ':' + S.boards);
    S.state = state; S.found = {}; S.hintStage = {};
    board.setState(state, { animate: !reducedMotion() });
    renderWords(); renderPlayHead();
  }
  function timedOver() {
    S.over = true; stopTimer(); board.setLocked(true);
    Audio.play('lose');
    var best = S.score > P.timedBest; if (best) P.timedBest = S.score;
    P.coins += Math.floor(S.wordsFound / 2);
    persist(true); submitScore('timed', S.score); submitScore('words', P.stats.words);
    toast(t('play.timeUp'), 'bad');
    var rows = [
      [t('result.words'), String(S.wordsFound) + (S.bonus.length ? ' + ' + S.bonus.length : '')],
      [t('timed.boards', { n: S.boards }), ''],
      [t('result.score'), G.i18n.number(S.score), 'total'],
    ];
    var extra = []; if (best && S.score > 0) { extra.push(el('p', 'record', t('result.best'))); Fx.confetti(COLORS); }
    modal(t('result.timedOver'), resultBody(rows, undefined, extra), [
      { label: t('result.retry'), primary: true, run: startTimed },
      { label: t('result.menu'), run: function () { history = []; show('s-home', true); renderAll(); } },
    ], { noClose: true });
    renderMe();
  }

  // ---------------------------------------------------------------- istatistik
  var LBS = [{ id: 'timed', key: 'lb.timed' }, { id: 'words', key: 'lb.words' }, { id: 'streak', key: 'lb.streak' }, { id: 'stars', key: 'lb.stars' }];
  var lbCurrent = 'timed';
  function renderStats() {
    var g = $('stat-grid'); g.innerHTML = '';
    [
      ['stats.words', G.i18n.number(P.stats.words), 'layers'],
      ['stats.puzzles', G.i18n.number(P.stats.puzzles), 'trophy'],
      ['stats.stars', G.i18n.number(totalStars('tr') + totalStars('en')), 'star'],
      ['stats.bestTimed', G.i18n.number(P.timedBest), 'clock'],
      ['stats.streak', G.i18n.number(P.daily.best), 'flame'],
      ['stats.bonus', G.i18n.number(P.stats.bonus), 'bolt'],
      ['stats.longest', P.stats.longest || '—', 'note'],
    ].forEach(function (x) {
      var c = el('div', 'stat'); c.appendChild(icon(x[2])); c.appendChild(el('b', '', x[1])); c.appendChild(el('small', '', t(x[0]))); g.appendChild(c);
    });
    var a = $('ach-grid'); a.innerHTML = '';
    ACH.forEach(function (x) {
      var on = !!P.ach[x.id];
      var c = el('div', 'ach' + (on ? ' on' : ''));
      c.appendChild(icon(on ? 'trophy' : 'lock'));
      var tx = el('div');
      tx.appendChild(el('b', '', !on && x.hidden ? t('stats.hidden') : loc(x.name)));
      tx.appendChild(el('small', '', !on && x.hidden ? '?' : loc(x.desc)));
      c.appendChild(tx); a.appendChild(c);
    });
    var tabs = $('lb-tabs'); tabs.innerHTML = '';
    LBS.forEach(function (b) {
      var btn = el('button', 'tab' + (b.id === lbCurrent ? ' on' : ''), t(b.key)); btn.type = 'button'; btn.setAttribute('role', 'tab'); btn.setAttribute('aria-selected', String(b.id === lbCurrent));
      btn.addEventListener('click', function () { lbCurrent = b.id; renderStats(); });
      tabs.appendChild(btn);
    });
    loadLeaderboard(lbCurrent);
  }
  async function loadLeaderboard(id) {
    var ol = $('lb'); ol.innerHTML = '';
    var r = null; try { r = await G.scores.top(id, { limit: 10 }); } catch (e) { /* */ }
    if (lbCurrent !== id) return;
    if (!r || !r.top || !r.top.length) { ol.appendChild(el('li', 'empty', t('stats.noScores'))); return; }
    r.top.forEach(function (row) {
      var li = el('li', row.me ? 'me' : '');
      li.appendChild(el('span', 'rank', String(row.rank)));
      var img = el('img'); img.alt = ''; img.width = 28; img.height = 28; img.src = row.avatar || DEFAULT_AVATAR; li.appendChild(img);
      li.appendChild(el('span', 'name', row.name || t('guest')));
      li.appendChild(el('b', '', G.i18n.number(row.score)));
      ol.appendChild(li);
    });
    if (r.me && r.me.rank > 10) ol.appendChild(el('li', 'me', t('result.rank', { n: r.me.rank }) + ' · ' + G.i18n.number(r.me.score)));
  }

  // ---------------------------------------------------------------- ayarlar ve yardım
  $('btn-sound').addEventListener('click', function () { P.sound = !P.sound; applyPrefs(); persist(); if (P.sound) Audio.play('pop'); });
  $('btn-settings').addEventListener('click', function () { Audio.play('click'); openSettings(); });
  function toggleRow(label, value, onChange) {
    var row = el('label', 'switch'); row.appendChild(el('span', '', label));
    var inp = el('input'); inp.type = 'checkbox'; inp.checked = !!value; inp.setAttribute('role', 'switch');
    inp.addEventListener('change', function () { onChange(inp.checked); });
    row.appendChild(inp); row.appendChild(el('i')); return row;
  }
  function openSettings() {
    var wasPaused = S && !S.over && !S.paused && current === 's-play' && S.mode !== 'multi';
    if (wasPaused) { S.paused = true; }
    var b = el('div', 'settings');
    b.appendChild(toggleRow(t('settings.sound'), P.sound, function (v) { P.sound = v; applyPrefs(); persist(); }));
    var vol = el('label', 'slider'); vol.appendChild(el('span', '', t('settings.volume')));
    var r = el('input'); r.type = 'range'; r.min = 0; r.max = 100; r.value = Math.round(P.volume * 100);
    r.addEventListener('input', function () { P.volume = r.value / 100; Audio.setVolume(P.volume); persist(); });
    r.addEventListener('change', function () { Audio.play('pop'); });
    vol.appendChild(r); b.appendChild(vol);
    b.appendChild(toggleRow(t('settings.motion'), P.motion, function (v) { P.motion = v; applyPrefs(); persist(); }));
    b.appendChild(toggleRow(t('settings.contrast'), P.contrast, function (v) { P.contrast = v; applyPrefs(); persist(); }));
    b.appendChild(toggleRow(t('settings.hand'), P.lefty, function (v) { P.lefty = v; applyPrefs(); persist(); }));
    if (!G.player.signedIn) {
      var nf = el('form', 'name-form');
      nf.appendChild(el('label', '', t('settings.name')));
      var row = el('div', 'row'); var inp = el('input'); inp.maxLength = 24; inp.value = G.player.name || ''; row.appendChild(inp);
      var sv = el('button', 'btn', t('multi.saveName')); sv.type = 'submit'; row.appendChild(sv); nf.appendChild(row);
      nf.addEventListener('submit', function (e) { e.preventDefault(); G.player.setName(inp.value).then(function () { toast('✓'); renderMe(); }).catch(function () { toast(t('multi.nameNeeded'), 'bad'); }); });
      b.appendChild(nf);
    }
    var reset = el('button', 'btn danger', t('settings.reset')); reset.type = 'button';
    reset.addEventListener('click', function () {
      modal(t('settings.reset'), el('p', '', t('settings.resetConfirm')), [
        { label: t('settings.reset'), primary: true, run: function () { var keep = { sound: P.sound, volume: P.volume, motion: P.motion, contrast: P.contrast, lefty: P.lefty }; P = Object.assign(defaults(), keep); persist(true); toast(t('settings.resetDone')); renderAll(); } },
        { label: t('close') },
      ]);
    });
    b.appendChild(reset);
    var resume = function () { if (wasPaused && S) { S.paused = false; S.tickAt = performance.now(); } };
    modal(t('settings.title'), b, [{ label: t('close'), primary: true, run: resume }], { onClose: resume });
  }
  function openHelp() {
    var b = el('div', 'help');
    var demo = el('div', 'help-demo'); demo.setAttribute('aria-hidden', 'true');
    var word = Array.from(Core.upper(t('title').split(' ')[0], gameLang())).slice(0, 5);
    var alphabet = Core.LANGS[gameLang()].alphabet; var r = Core.rng('help');
    for (var i = 0; i < 25; i++) { var row = Math.floor(i / 5); var col = i % 5; var on = row === col && row < word.length; var s = el('span', on ? 'on' : '', on ? word[row] : alphabet[r.int(alphabet.length)]); if (on) s.style.setProperty('--k', row * 160 + 'ms'); demo.appendChild(s); }
    b.appendChild(demo);
    ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'].forEach(function (k) { b.appendChild(el('p', '', t('help.' + k))); });
    b.appendChild(el('p', 'hint', t('play.keyboardHelp') + ' H · S · R · P'));
    modal(t('help.title'), b, [{ label: t('close'), primary: true }]);
  }

  // ---------------------------------------------------------------- başlangıç
  function renderAll() {
    G.i18n.apply(); applyPrefs(); renderMe();
    if (current === 's-home') renderHome();
    else if (current === 's-packs') renderPacks();
    else if (current === 's-stats') renderStats();
    else if (current === 's-room') Multi.render();
    else if (current === 's-play') { renderPlayHead(); renderWords(); }
  }
  document.title = t('title');
  $('loading').hidden = true;
  show('s-home', true); renderAll();
  // Davet bağlantısıyla gelen oyuncu doğrudan odaya girer (site odayı init'te verir)
  if (G.rooms.inRoom) Multi.open(true);
  G.on('room', function () { Multi.onRoom(); });
  G.ready();
  if (!P.seenHelp) { P.seenHelp = true; persist(); setTimeout(openHelp, 400); }
})();
