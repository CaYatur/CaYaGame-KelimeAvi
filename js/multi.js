/*
 * Kelime Avı: çok oyunculu yarış. Herkes aynı ızgarada oynar; bir kelimeyi ilk bulan alır.
 * Model "host yetkili" (CaYaGame SDK odaları): oyuncular seçimlerini host'a yollar, host denetler ve
 * ortak durumu yazar. Izgara her cihazda aynı tohumdan üretilir, ağdan yalnız tohum ve hücreler geçer.
 *
 * Oda durumu anahtarları (yalnız host yazar):
 *   cfg    { pack, size, minutes, lang }            odadaki ayarlar
 *   round  { id, seed, lang, pack, size, count, dirs, duration }   yarış başladı
 *   found  { r, w: { KELİME: { by, cells } } }      alınan kelimeler
 *   scores { r, s: { oyuncu: puan } }               puanlar
 *   colors { oyuncu: renk sırası }
 *   clock  { r, left }                              kalan süre (host saniyede bir yazar)
 *   end    { r, s }                                 yarış bitti
 */
(function (global) {
  'use strict';

  function create(A) {
    var G = A.G; var Core = A.Core; var $ = A.$; var t = A.t; var el = A.el;
    // Ağdan giden işaretler eskisi gibi; ekranda kısa söz olarak görünür
    var REACTIONS = { '👏': 'clap', '🔥': 'fire', '😮': 'wow', '😅': 'phew', '🎉': 'gg' };
    var clock = { left: 0, at: 0, total: 1 }; var hostTimer = null; var lastRound = null; var pendingStart = false; var disconnected = {};
    function reportPlayer(pid) {
      if (!pid || pid === me() || !G.rooms.report) return;
      G.rooms.report(pid).catch(function (err) { if (err && err.code !== 'CANCELLED') A.toast(t('multi.reportFailed'), 'bad'); });
    }
    function makeReportBtn(p) {
      var b = el('button', 'textlink btn-report', t('multi.report'));
      b.type = 'button';
      b.dataset.report = p.id;
      b.setAttribute('aria-label', t('multi.reportPlayer', { name: p.name || t('guest') }));
      b.addEventListener('click', function (e) { if (e && e.stopPropagation) e.stopPropagation(); reportPlayer(p.id); });
      return b;
    }

    function st(key) { return G.rooms.state[key]; }
    function me() { return G.rooms.me; }
    function players() { return G.rooms.players; }
    function nameOf(id) { var p = players().filter(function (x) { return x.id === id; })[0]; return (p && p.name) || (id === me() ? t('you') : t('guest')); }
    function colorOf(id) { var c = st('colors') || {}; var i = c[id]; if (i === undefined) i = Core.hashSeed(String(id)) % A.COLORS.length; return A.COLORS[i % A.COLORS.length]; }
    function activeRound() { var r = st('round'); var e = st('end'); return r && !(e && e.r === r.id) ? r : null; }

    // ------------------------------------------------------------ giriş ekranı
    function open(fromInvite) {
      A.show('s-room');
      render();
      if (fromInvite || G.rooms.inRoom) onRoom();
    }
    function needName() { return !G.player.signedIn && !G.player.name; }
    $('name-form').addEventListener('submit', function (e) {
      e.preventDefault();
      G.player.setName($('name-input').value).then(function () { render(); A.toast(t('saved')); }).catch(function () { A.toast(t('multi.nameNeeded'), 'bad'); });
    });
    $('room-lobby').addEventListener('click', function () { if (needName() && G.env !== 'hub') { $('name-input').focus(); A.toast(t('multi.nameNeeded'), 'bad'); return; } A.Audio.play('click'); G.rooms.openLobby().catch(function () {}); });
    $('room-quick').addEventListener('click', function () { if (needName() && G.env !== 'hub') { $('name-input').focus(); A.toast(t('multi.nameNeeded'), 'bad'); return; } A.Audio.play('click'); G.rooms.quickJoin({}).catch(function (e) { A.toast(String(e && e.code || e), 'bad'); }); });
    $('room-back').addEventListener('click', function () { A.Audio.play('click'); if (G.rooms.inRoom) leaveConfirm(); else A.home(); });
    $('room-leave').addEventListener('click', function () { leave(); });
    $('room-invite').addEventListener('click', function () {
      var code = G.rooms.code || '';
      var link = G.env === 'hub' ? 'https://game.cayadev.com/' + G.i18n.lang + '/play/' + ((G.game && G.game.slug) || 'kelime-avi') + '?room=' + encodeURIComponent(code) : code;
      var ok = function () { A.toast(t('result.copied')); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(ok).catch(function () { A.toast(link); }); else A.toast(link);
    });
    $('room-start').addEventListener('click', function () { startRound(); });
    ['rs-pack', 'rs-size', 'rs-time', 'rs-lang'].forEach(function (id) { $(id).addEventListener('change', function () { if (G.rooms.isHost) writeCfg(); }); });

    function cfg() {
      var c = st('cfg') || {};
      return { pack: c.pack || 'mixed', size: c.size || 12, minutes: c.minutes || 3, lang: c.lang || A.gameLang() };
    }
    function writeCfg() {
      G.rooms.setState('cfg', { pack: $('rs-pack').value, size: parseInt($('rs-size').value, 10), minutes: parseInt($('rs-time').value, 10), lang: $('rs-lang').value }).catch(function () {});
    }

    async function render() {
      var inRoom = G.rooms.inRoom;
      $('room-intro').hidden = inRoom; $('room-panel').hidden = !inRoom;
      $('name-form').hidden = !needName() || G.env === 'hub';
      if (!inRoom) return;
      var c = cfg();
      var D = await A.loadWords(c.lang === 'tr' ? 'tr' : 'en');
      // ayar seçicileri
      var ps = $('rs-pack'); ps.innerHTML = '';
      var mixed = el('option', '', A.packName('mixed')); mixed.value = 'mixed'; ps.appendChild(mixed);
      D.packs.forEach(function (p) { var o = el('option', '', A.packName(p.id)); o.value = p.id; ps.appendChild(o); });
      ps.value = c.pack;
      $('rs-size').value = String(c.size);
      var ts = $('rs-time'); ts.innerHTML = '';
      [2, 3, 5].forEach(function (m) { var o = el('option', '', t('multi.minutes', { n: m })); o.value = m; ts.appendChild(o); });
      ts.value = String(c.minutes);
      var ls = $('rs-lang'); ls.innerHTML = '';
      ['tr', 'en'].forEach(function (l) { var o = el('option', '', G.i18n.name(l)); o.value = l; ls.appendChild(o); });
      ls.value = c.lang;
      var host = G.rooms.isHost;
      ['rs-pack', 'rs-size', 'rs-time', 'rs-lang'].forEach(function (id) { $(id).disabled = !host; });
      $('room-start').hidden = !host;
      $('room-code').textContent = t('multi.room', { code: G.rooms.code || '' });
      $('room-hint').textContent = host ? (players().length < 2 ? t('multi.needPlayers') : '') : t('multi.waitHost');
      // oyuncular
      var ul = $('room-players'); ul.innerHTML = '';
      players().forEach(function (p) {
        var li = el('li', p.connected === false ? 'away' : '');
        li.style.setProperty('--pc', colorOf(p.id));
        var img = el('img'); img.alt = ''; img.width = 36; img.height = 36; img.src = p.avatar || A.defaultAvatar; li.appendChild(img);
        li.appendChild(el('span', 'name', p.name || t('guest')));
        if (p.id === G.rooms.hostId) { var h = el('span', 'tag'); h.appendChild(A.icon('crown')); h.appendChild(document.createTextNode(' ' + t('multi.host'))); li.appendChild(h); }
        if (p.connected === false) li.appendChild(el('span', 'tag off', t('multi.disconnectedTag')));
        if (p.id === me()) li.classList.add('me');
        else if (G.rooms.report) li.appendChild(makeReportBtn(p));
        ul.appendChild(li);
      });
    }

    function onRoom() {
      if (G.rooms.isHost) { assignColors(); if (!st('cfg')) writeCfg(); }
      var r = activeRound();
      if (r) { joinRound(r); return; }
      A.show('s-room', true); render();
    }

    function leave() {
      stopHostClock();
      G.rooms.leave().catch(function () {}).then(function () { A.endPlay(); A.home(); });
    }
    function leaveConfirm() {
      A.modal(t('multi.leave'), null, [
        { label: t('multi.leave'), primary: true, run: leave },
        { label: t('close') },
      ]);
    }

    // ------------------------------------------------------------ host: yarış
    function assignColors() {
      if (!G.rooms.isHost) return;
      var c = Object.assign({}, st('colors') || {}); var used = {}; var changed = false;
      Object.keys(c).forEach(function (k) { used[c[k]] = 1; });
      players().forEach(function (p) {
        if (c[p.id] !== undefined) return;
        for (var i = 0; i < A.COLORS.length; i++) if (!used[i]) { c[p.id] = i; used[i] = 1; changed = true; return; }
        c[p.id] = Core.hashSeed(p.id) % A.COLORS.length; changed = true;
      });
      if (changed) G.rooms.setState('colors', c).catch(function () {});
    }
    async function startRound() {
      if (!G.rooms.isHost || pendingStart) return;
      pendingStart = true;
      try {
        var c = cfg(); var lang = c.lang === 'tr' ? 'tr' : 'en';
        await A.loadWords(lang);
        var dirs = c.size >= 14 ? 'hard' : c.size >= 12 ? 'hard' : 'medium';
        var round = { id: Math.random().toString(36).slice(2, 10), seed: 'mp:' + Date.now() + ':' + Math.random().toString(36).slice(2, 8), lang: lang, pack: c.pack, size: c.size, count: c.size === 10 ? 10 : c.size === 12 ? 14 : 18, dirs: dirs, duration: c.minutes * 60000 };
        assignColors();
        await G.rooms.setState('found', { r: round.id, w: {} });
        await G.rooms.setState('scores', { r: round.id, s: {} });
        await G.rooms.setState('clock', { r: round.id, left: round.duration });
        await G.rooms.setState('round', round);
        G.rooms.setProps({ started: true }).catch(function () {});
      } catch (e) { A.toast(String((e && e.code) || e), 'bad'); }
      pendingStart = false;
    }
    function startHostClock(r, left) {
      stopHostClock();
      clock = { left: left, at: Date.now(), total: r.duration };
      hostTimer = setInterval(function () {
        var round = activeRound(); if (!round || !G.rooms.isHost) { stopHostClock(); return; }
        var l = Math.max(0, clock.left - (Date.now() - clock.at));
        G.rooms.setState('clock', { r: round.id, left: l }).catch(function () {});
        if (l <= 0) endRound();
      }, 1000);
    }
    function stopHostClock() { if (hostTimer) clearInterval(hostTimer); hostTimer = null; }
    function endRound() {
      var r = activeRound(); if (!r || !G.rooms.isHost) return;
      stopHostClock();
      var sc = st('scores'); var s = sc && sc.r === r.id ? sc.s : {};
      G.rooms.setState('end', { r: r.id, s: s }).catch(function () {});
      G.rooms.setProps({ started: false }).catch(function () {});
    }
    var grids = {}; // round id -> ızgara (host denetimi için)
    async function gridFor(r) {
      if (grids[r.id]) return grids[r.id];
      var D = await A.loadWords(r.lang);
      var pool = r.pack && r.pack !== 'mixed' ? (D.packs.filter(function (p) { return p.id === r.pack; })[0] || { words: D.all }).words : D.all;
      grids[r.id] = Core.generate({ lang: r.lang, words: pool, size: r.size, count: r.count, dirs: r.dirs, seed: r.seed, decoy: 0.4 });
      return grids[r.id];
    }
    async function hostClaim(pid, rid, cells) {
      var r = activeRound(); if (!r || r.id !== rid) return;
      var grid = await gridFor(r);
      if (!Core.validLine(grid.size, cells)) return;
      var fm = st('found'); var found = fm && fm.r === r.id ? Object.assign({}, fm.w) : {};
      var res = Core.judge(grid, cells, found, null);
      if (res.kind === 'word') {
        var p = grid.placed[res.index];
        found[p.upper] = { by: pid, cells: cells };
        var sm = st('scores'); var s = sm && sm.r === r.id ? Object.assign({}, sm.s) : {};
        s[pid] = (s[pid] || 0) + Core.wordPoints({ length: Array.from(p.upper).length, reversed: res.reversed, diagonal: Core.isDiagonal(Core.dirOfCells(grid.size, cells)), combo: 0 });
        await G.rooms.setState('found', { r: r.id, w: found });
        await G.rooms.setState('scores', { r: r.id, s: s });
        if (Object.keys(found).length >= grid.placed.length) endRound();
      } else if (res.kind === 'repeat') {
        reply(pid, { t: 'taken', w: res.word, by: found[res.word] && found[res.word].by });
      } else reply(pid, { t: 'miss' });
    }
    function reply(pid, msg) { if (pid === me()) onMessage({ from: pid, data: msg }); else G.rooms.send(msg, { to: pid }).catch(function () {}); }

    // ------------------------------------------------------------ herkes: yarış
    async function joinRound(r) {
      if (lastRound === r.id && A.getSession() && A.getSession().mode === 'multi' && !A.getSession().over) return;
      lastRound = r.id;
      A.closeModal(true);
      var grid = await gridFor(r);
      var cl = st('clock');
      clock = { left: cl && cl.r === r.id ? cl.left : r.duration, at: Date.now(), total: r.duration };
      A.startPlay({
        mode: 'multi', lang: r.lang, pack: r.pack, spec: { size: r.size, count: r.count }, state: grid, roundId: r.id,
        found: {}, order: [], bonus: [], score: 0, combo: 0, lastAt: 0, hints: 0, hintStage: {}, elapsed: 0, tickAt: 0, paused: false, over: false,
        timeLeft: 0, boards: 0, colorIdx: 0, wordsFound: 0, maxCombo: 0,
      });
      applyFound(true); renderScores(); renderReactions();
      if (G.rooms.isHost) startHostClock(r, clock.left);
    }
    function claim(cells) {
      var S = A.getSession(); if (!S || S.over) return;
      if (!Core.validLine(S.state.size, cells)) return;
      // Yerelde ön denetim: listede olmayan seçimi ağa yollamaya gerek yok
      var res = Core.judge(S.state, cells, S.found, null);
      if (res.kind === 'none') { A.Audio.play('wrong'); A.board.shake(); return; }
      if (res.kind === 'repeat') { var f = S.found[res.word]; A.toast(t('multi.taken', { name: f ? f.name : '?' })); A.Audio.play('repeat'); return; }
      if (G.rooms.isHost) hostClaim(me(), S.roundId, cells);
      else G.rooms.send({ t: 'claim', r: S.roundId, cells: cells }, { to: 'host' }).catch(function () {});
    }
    function applyFound(silent) {
      var S = A.getSession(); if (!S || S.mode !== 'multi') return;
      var fm = st('found'); if (!fm || fm.r !== S.roundId) return;
      Object.keys(fm.w).forEach(function (word) {
        if (S.found[word]) return;
        var f = fm.w[word]; var mine = f.by === me(); var color = colorOf(f.by);
        S.found[word] = { color: color, cells: f.cells, by: f.by, name: nameOf(f.by) };
        if (mine) S.wordsFound++;
        A.board.markFound(f.cells, color, { other: !mine, silent: silent });
        if (!silent) {
          var c = A.board.center(f.cells[f.cells.length - 1]);
          if (mine) {
            A.Audio.play('found', 0); A.Fx.sparkle(f.cells.map(function (x) { return A.board.center(x); }), color);
            var P = A.P(); P.stats.words++; P.coins += 2; A.persist(); A.unlock('first-word');
          } else { A.Audio.play('claimOther'); A.toast(t('multi.claimed', { name: nameOf(f.by), word: word })); }
          A.floatText(c.x, c.y, mine ? '+' + Core.wordPoints({ length: Array.from(word).length }) : nameOf(f.by), color);
        }
      });
      A.renderWords();
    }
    function renderScores() {
      var S = A.getSession(); if (!S || S.mode !== 'multi') return;
      var box = $('mp-scores'); box.innerHTML = '';
      var sm = st('scores'); var s = sm && sm.r === S.roundId ? sm.s : {};
      var list = players().map(function (p) { return { id: p.id, name: p.name || t('guest'), avatar: p.avatar, score: s[p.id] || 0, gone: p.connected === false }; });
      // Odadan çıkmış ama puanı olanlar da görünsün
      Object.keys(s).forEach(function (id) { if (!list.some(function (x) { return x.id === id; })) list.push({ id: id, name: nameOf(id), score: s[id], gone: true }); });
      list.sort(function (a, b) { return b.score - a.score; });
      var max = Math.max(1, list[0] ? list[0].score : 1);
      list.forEach(function (p, i) {
        var row = el('div', 'mp-row' + (p.id === me() ? ' me' : '') + (p.gone ? ' gone' : ''));
        row.style.setProperty('--pc', colorOf(p.id)); row.dataset.id = p.id;
        var img = el('img'); img.alt = ''; img.width = 28; img.height = 28; img.src = p.avatar || A.defaultAvatar; row.appendChild(img);
        row.appendChild(el('span', 'name', p.name));
        if (i === 0 && p.score > 0) row.appendChild(A.icon('crown', 'lead'));
        row.appendChild(el('b', '', G.i18n.number(p.score)));
        if (p.id !== me() && G.rooms.report) row.appendChild(makeReportBtn(p));
        var bar = el('i', 'mp-bar'); bar.style.width = (p.score / max * 100) + '%'; row.appendChild(bar);
        box.appendChild(row);
      });
      if (S) S.score = s[me()] || 0;
      $('p-score').textContent = G.i18n.number(S.score);
    }
    function renderReactions() {
      var box = $('mp-react'); box.innerHTML = '';
      Object.keys(REACTIONS).forEach(function (e) {
        var b = el('button', 'react', t('react.' + REACTIONS[e])); b.type = 'button'; b.setAttribute('aria-label', t('multi.react') + ': ' + t('react.' + REACTIONS[e]));
        b.addEventListener('click', function () { G.rooms.send({ t: 'react', e: e }, { to: 'all' }).catch(function () {}); });
        box.appendChild(b);
      });
    }
    function showReaction(from, e) {
      if (!Object.prototype.hasOwnProperty.call(REACTIONS, e)) return;
      var row = document.querySelector('.mp-row[data-id="' + CSS.escape(String(from)) + '"]');
      var r = (row || $('mp-scores')).getBoundingClientRect();
      A.floatText(r.left + r.width / 2, r.top + r.height / 2, t('react.' + REACTIONS[e]), '#fff');
    }

    function showEnd(e) {
      var S = A.getSession(); if (!S || S.mode !== 'multi' || S.roundId !== e.r || S.over) return;
      S.over = true; A.endPlay(); A.board.setLocked(true); stopHostClock();
      var s = e.s || {};
      var ids = Object.keys(s).sort(function (a, b) { return s[b] - s[a]; });
      var top = ids.length ? s[ids[0]] : 0;
      var winners = ids.filter(function (id) { return s[id] === top && top > 0; });
      var body = el('div', 'podium');
      ids.slice(0, 8).forEach(function (id, i) {
        var row = el('div', 'pod-row'); row.style.setProperty('--pc', colorOf(id));
        row.appendChild(el('span', 'place', String(i + 1)));
        row.appendChild(el('span', 'name', nameOf(id)));
        row.appendChild(el('b', '', t('multi.points', { n: G.i18n.number(s[id]) })));
        body.appendChild(row);
      });
      var title = winners.length > 1 ? t('multi.tie') : winners.length ? t('multi.winner', { name: nameOf(winners[0]) }) : t('result.timedOver');
      var iWon = winners.indexOf(me()) >= 0;
      if (iWon && ids.length >= 2) { A.unlock('multi-win'); A.Fx.confetti(A.COLORS); A.Audio.play('win'); } else A.Audio.play(iWon ? 'win' : 'lose');
      var P = A.P(); P.stats.puzzles++; A.persist(true);
      G.scores.submit('words', P.stats.words).catch(function () {});
      var actions = [];
      actions.push({ label: G.rooms.isHost ? t('multi.rematch') : t('multi.players'), primary: true, run: function () { A.show('s-room', true); render(); } });
      actions.push({ label: t('multi.leave'), run: leave });
      A.modal(title, body, actions, { noClose: true, result: true });
    }

    function onMessage(m) {
      var d = m.data || {};
      if (d.t === 'claim' && G.rooms.isHost && Array.isArray(d.cells)) hostClaim(m.from, d.r, d.cells.slice(0, 20).map(Number));
      else if (d.t === 'taken') { A.toast(t('multi.taken', { name: nameOf(d.by) })); A.Audio.play('repeat'); }
      else if (d.t === 'miss') { A.Audio.play('wrong'); A.board.shake(); }
      else if (d.t === 'react') showReaction(m.from, d.e);
      else if (d.t === 'sync' && G.rooms.isHost) {
        var r = activeRound();
        if (r) {
          var l = Math.max(0, clock.left - (Date.now() - clock.at));
          G.rooms.setState('clock', { r: r.id, left: l }).catch(function () {});
          var fm = st('found'); if (fm && fm.r === r.id) G.rooms.setState('found', fm).catch(function () {});
          var sm = st('scores'); if (sm && sm.r === r.id) G.rooms.setState('scores', sm).catch(function () {});
        } else if (st('end')) {
          G.rooms.setState('end', st('end')).catch(function () {});
        }
      }
    }

    function resync() {
      if (!G.rooms.inRoom) return;
      var S = A.getSession();
      var r = activeRound();
      var e = st('end');
      if (S && S.mode === 'multi' && e && e.r === S.roundId && !S.over) { showEnd(e); return; }
      if (r) {
        if (!S || S.mode !== 'multi' || S.roundId !== r.id || S.over) { joinRound(r); }
        else { A.board.setLocked(false); applyFound(true); renderScores(); }
      }
      if (G.rooms.isHost) {
        if (r) {
          var l = Math.max(0, clock.left - (Date.now() - clock.at));
          G.rooms.setState('clock', { r: r.id, left: l }).catch(function () {});
          if (l <= 0) endRound();
        }
      } else {
        G.rooms.send({ t: 'sync' }, { to: 'host' }).catch(function () {});
      }
    }

    // ------------------------------------------------------------ SDK olayları
    G.on('message', onMessage);
    G.on('state', function (ev) {
      var k = ev.key;
      if (k === 'round' && ev.value) { var r = activeRound(); if (r) joinRound(r); }
      else if (k === 'found') applyFound(false);
      else if (k === 'scores') renderScores();
      else if (k === 'colors') renderScores();
      else if (k === 'clock' && ev.value) { var S = A.getSession(); if (S && S.roundId === ev.value.r && !G.rooms.isHost) clock = { left: ev.value.left, at: Date.now(), total: clock.total }; }
      else if (k === 'end' && ev.value) showEnd(ev.value);
      if (k === 'cfg' || k === 'colors') { var cur = document.body.dataset.screen; if (cur === 's-room') render(); }
    });
    G.on('player-join', function (p) {
      var wasOff = p && p.id && disconnected[p.id];
      if (p && p.id) delete disconnected[p.id];
      if (G.rooms.isHost) assignColors();
      if (document.body.dataset.screen === 's-room') render(); else renderScores();
      if (p && p.id !== me()) A.toast(t(wasOff ? 'multi.reconnected' : 'multi.joined', { name: p.name || t('guest') }));
    });
    G.on('player-update', function (p) {
      if (p && p.id) {
        if (p.connected === false && !disconnected[p.id]) {
          disconnected[p.id] = true;
          if (p.id !== me()) A.toast(t('multi.disconnected', { name: p.name || t('guest') }));
        } else if (p.connected !== false && disconnected[p.id]) {
          delete disconnected[p.id];
          if (p.id !== me()) A.toast(t('multi.reconnected', { name: p.name || t('guest') }));
        }
      }
      if (document.body.dataset.screen === 's-room') render(); else renderScores();
    });
    G.on('player-leave', function (p) {
      if (p && p.id) delete disconnected[p.id];
      if (document.body.dataset.screen === 's-room') render(); else renderScores();
      if (p.id !== me()) A.toast(t('multi.left', { name: nameOf(p.id) }));
    });
    G.on('host', function (hostId) {
      if (document.body.dataset.screen === 's-room') render(); else renderScores();
      if (hostId === me()) {
        assignColors();
        var r = activeRound();
        if (r) {
          var l = Math.max(0, clock.left - (Date.now() - clock.at));
          if (l <= 0) endRound(); else startHostClock(r, l);
        }
      } else stopHostClock();
      if (G.rooms.inRoom) A.toast(t('multi.newHost', { name: nameOf(hostId) }));
    });
    G.on('start', function () {
      var r = activeRound();
      if (r) joinRound(r);
      else if (G.rooms.isHost) startRound();
    });
    G.on('resume', resync);
    G.on('visibility', function (d) { if (d && !d.hidden) resync(); });
    G.on('net', function (d) { if (!d || d.online !== false) resync(); });
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', function () { if (!document.hidden) resync(); });
    }
    G.on('room-closed', function () { stopHostClock(); A.endPlay(); A.home(); });
    G.on('kicked', function () { stopHostClock(); A.endPlay(); A.home(); });

    return {
      open: open, onRoom: onRoom, render: render, claim: claim, leaveConfirm: leaveConfirm,
      frame: function () {},
      timeLeft: function () { return Math.max(0, clock.left - (Date.now() - clock.at)); },
      timeFrac: function () { return Math.max(0, Math.min(1, (clock.left - (Date.now() - clock.at)) / (clock.total || 1))); },
    };
  }

  global.KelimeMulti = { create: create };
})(typeof window !== 'undefined' ? window : globalThis);
