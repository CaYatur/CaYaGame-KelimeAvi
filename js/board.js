/* Kelime Avı: harf ızgarası. Çizim (harfler + SVG kapsüller) ve giriş (dokunma, fare, klavye). */
(function (global) {
  'use strict';
  var SVGNS = 'http://www.w3.org/2000/svg';
  var Core = global.KelimeCore;

  function create(root, cb) {
    cb = cb || {};
    var size = 0; var grid = []; var cellsEl = [];
    var svg = document.createElementNS(SVGNS, 'svg'); svg.setAttribute('class', 'caps'); svg.setAttribute('aria-hidden', 'true');
    var gFound = document.createElementNS(SVGNS, 'g'); var gHint = document.createElementNS(SVGNS, 'g'); var gSel = document.createElementNS(SVGNS, 'g');
    svg.appendChild(gHint); svg.appendChild(gFound); svg.appendChild(gSel);
    var letters = document.createElement('div'); letters.className = 'letters';
    root.appendChild(svg); root.appendChild(letters);

    var locked = false; var drag = null; var anchor = null; var cursor = 0; var sel = [];
    var tapStart = null; // dokun-dokun seçimi: ilk dokunuş başlangıç

    function setState(s, opts) {
      size = s.size; grid = s.grid.slice();
      svg.setAttribute('viewBox', '0 0 ' + size + ' ' + size);
      root.style.setProperty('--n', size);
      letters.innerHTML = ''; cellsEl = [];
      for (var i = 0; i < size * size; i++) {
        var d = document.createElement('span');
        d.className = 'cell'; d.setAttribute('role', 'gridcell'); d.textContent = grid[i];
        if (opts && opts.animate) d.style.setProperty('--d', ((i % size) + Math.floor(i / size)) * 18 + 'ms');
        letters.appendChild(d); cellsEl.push(d);
      }
      if (opts && opts.animate) { root.classList.remove('deal'); void root.offsetWidth; root.classList.add('deal'); }
      if (!opts || !opts.keepFound) { gFound.innerHTML = ''; gHint.innerHTML = ''; }
      clearSel(); tapStart = null; anchor = null;
      if (cursor >= size * size) cursor = 0;
      renderCursor();
    }
    /** Sadece harfleri değiştirir (karıştır): kapsüller yerinde kalır. */
    function setLetters(g) {
      grid = g.slice();
      cellsEl.forEach(function (el, i) {
        if (el.textContent !== grid[i]) { el.textContent = grid[i]; el.classList.remove('swap'); void el.offsetWidth; el.classList.add('swap'); }
      });
    }

    function capsule(group, cells, color, cls) {
      var a = cells[0]; var b = cells[cells.length - 1];
      var line = document.createElementNS(SVGNS, 'line');
      line.setAttribute('x1', (a % size) + 0.5); line.setAttribute('y1', Math.floor(a / size) + 0.5);
      line.setAttribute('x2', (b % size) + 0.5); line.setAttribute('y2', Math.floor(b / size) + 0.5);
      line.setAttribute('class', 'cap ' + (cls || ''));
      if (color) line.style.setProperty('--cap', color);
      group.appendChild(line);
      return line;
    }
    function markFound(cells, color, opts) {
      var l = capsule(gFound, cells, color, 'found' + (opts && opts.other ? ' other' : ''));
      cells.forEach(function (c, k) {
        var el = cellsEl[c]; if (!el) return;
        el.classList.add('hit'); el.style.setProperty('--hit', color);
        if (!opts || !opts.silent) { el.classList.remove('pop'); el.style.setProperty('--k', k * 40 + 'ms'); void el.offsetWidth; el.classList.add('pop'); }
      });
      return l;
    }
    function clearFound() { gFound.innerHTML = ''; cellsEl.forEach(function (el) { el.classList.remove('hit', 'pop'); }); }
    function hintLetter(i) {
      var el = cellsEl[i]; if (!el) return;
      el.classList.remove('glow'); void el.offsetWidth; el.classList.add('glow');
    }
    function hintWord(cells) {
      var l = capsule(gHint, cells, null, 'hint');
      cells.forEach(function (c) { if (cellsEl[c]) cellsEl[c].classList.add('hintcell'); });
      setTimeout(function () {
        if (l.parentNode) l.parentNode.removeChild(l);
        cells.forEach(function (c) { if (cellsEl[c]) cellsEl[c].classList.remove('hintcell'); });
      }, 2600);
    }
    function clearHints() { gHint.innerHTML = ''; cellsEl.forEach(function (el) { el.classList.remove('glow'); }); }
    function shake() { root.classList.remove('shake'); void root.offsetWidth; root.classList.add('shake'); }

    // ------------------------------------------------------------ seçim
    function clearSel() {
      gSel.innerHTML = '';
      sel.forEach(function (c) { if (cellsEl[c]) cellsEl[c].classList.remove('sel'); });
      sel = [];
    }
    function showSel(cells) {
      var grew = cells.length > sel.length;
      var changed = !Core.sameCells(cells, sel) || cells[0] !== sel[0];
      if (!changed) return;
      clearSel(); sel = cells.slice();
      if (cells.length) capsule(gSel, cells, null, 'sel');
      cells.forEach(function (c) { cellsEl[c].classList.add('sel'); });
      if (cb.onChange) cb.onChange(cells, grew);
    }
    function cellAt(x, y, clampInside) {
      var r = letters.getBoundingClientRect();
      var cx = (x - r.left) / r.width * size; var cy = (y - r.top) / r.height * size;
      if (!clampInside && (cx < 0 || cy < 0 || cx >= size || cy >= size)) return -1;
      cx = Math.max(0, Math.min(size - 1, Math.floor(cx))); cy = Math.max(0, Math.min(size - 1, Math.floor(cy)));
      return cy * size + cx;
    }
    function finish(cells) {
      clearSel();
      if (cb.onSelect && cells.length) cb.onSelect(cells);
    }

    root.addEventListener('pointerdown', function (e) {
      if (locked || !size || (e.button !== undefined && e.button > 0)) return;
      var c = cellAt(e.clientX, e.clientY, false); if (c < 0) return;
      e.preventDefault();
      if (cb.onFirstInput) cb.onFirstInput();
      try { root.setPointerCapture(e.pointerId); } catch (err) { /* */ }
      if (tapStart !== null && tapStart !== c) {
        // İkinci dokunuş: başlangıçtan buraya kadar seç
        var cells = Core.lineCells(size, tapStart, c);
        tapStart = null; cellsEl.forEach(function (el) { el.classList.remove('anchor'); });
        showSel(cells); drag = { id: e.pointerId, start: cells[0], moved: true, tap2: true };
        return;
      }
      drag = { id: e.pointerId, start: c, moved: false };
      cursor = c; renderCursor(true);
      showSel([c]);
    });
    root.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id || drag.tap2) return;
      var c = cellAt(e.clientX, e.clientY, true);
      var cells = Core.lineCells(size, drag.start, c);
      if (cells.length > 1) drag.moved = true;
      showSel(cells);
    });
    function up(e) {
      if (!drag || e.pointerId !== drag.id) return;
      var d = drag; drag = null;
      if (!d.moved) {
        // Tek dokunuş: başlangıç olarak işaretle, ikinci dokunuşu bekle
        if (tapStart === d.start) { tapStart = null; cellsEl[d.start].classList.remove('anchor'); clearSel(); return; }
        tapStart = d.start; clearSel(); cellsEl.forEach(function (el) { el.classList.remove('anchor'); }); cellsEl[d.start].classList.add('anchor');
        return;
      }
      finish(sel.slice());
    }
    root.addEventListener('pointerup', up);
    root.addEventListener('pointercancel', function (e) { if (drag && e.pointerId === drag.id) { drag = null; clearSel(); } });
    root.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    // ------------------------------------------------------------ klavye
    function renderCursor(silent) {
      cellsEl.forEach(function (el, i) { el.classList.toggle('cursor', i === cursor && root.classList.contains('kb')); });
      if (!silent && cellsEl[cursor]) root.setAttribute('aria-activedescendant', '');
    }
    root.addEventListener('keydown', function (e) {
      if (locked || !size) return;
      var r = Math.floor(cursor / size); var c = cursor % size; var moved = true;
      switch (e.key) {
        case 'ArrowUp': r = Math.max(0, r - 1); break;
        case 'ArrowDown': r = Math.min(size - 1, r + 1); break;
        case 'ArrowLeft': c = Math.max(0, c - 1); break;
        case 'ArrowRight': c = Math.min(size - 1, c + 1); break;
        case 'Home': c = 0; break;
        case 'End': c = size - 1; break;
        default: moved = false;
      }
      if (moved) {
        e.preventDefault(); root.classList.add('kb');
        cursor = r * size + c; renderCursor();
        if (anchor !== null) showSel(Core.lineCells(size, anchor, cursor));
        if (cb.onCursor) cb.onCursor(grid[cursor]);
        return;
      }
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault(); root.classList.add('kb');
        if (cb.onFirstInput) cb.onFirstInput();
        if (anchor === null) { anchor = cursor; showSel([cursor]); }
        else { var cells = Core.lineCells(size, anchor, cursor); anchor = null; finish(cells); }
      } else if (e.key === 'Escape') {
        if (anchor !== null || tapStart !== null) { e.preventDefault(); anchor = null; tapStart = null; clearSel(); cellsEl.forEach(function (el) { el.classList.remove('anchor'); }); }
      }
    });
    root.addEventListener('blur', function () { root.classList.remove('kb'); renderCursor(); });
    function resetInput() {
      drag = null; tapStart = null; anchor = null; clearSel();
      cellsEl.forEach(function (el) { el.classList.remove('anchor'); });
    }
    if (typeof window !== 'undefined') window.addEventListener('blur', resetInput);
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', function () { if (document.hidden) resetInput(); });

    return {
      setState: setState, setLetters: setLetters, markFound: markFound, clearFound: clearFound,
      hintLetter: hintLetter, hintWord: hintWord, clearHints: clearHints, shake: shake,
      setLocked: function (v) { locked = !!v; if (locked) { drag = null; anchor = null; tapStart = null; clearSel(); } root.classList.toggle('locked', locked); },
      /** Hücrenin ekrandaki merkezi (efektler için) */
      center: function (i) {
        var r = letters.getBoundingClientRect();
        return { x: r.left + ((i % size) + 0.5) * r.width / size, y: r.top + (Math.floor(i / size) + 0.5) * r.height / size };
      },
      cellEl: function (i) { return cellsEl[i]; },
      get size() { return size; },
    };
  }

  global.KelimeBoard = { create: create };
})(typeof window !== 'undefined' ? window : globalThis);
