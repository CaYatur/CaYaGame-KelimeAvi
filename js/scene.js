/* Kelime Avı: menünün canlı sahnesi. Kalın bir harf tahtası masada durur; kelimeler sırayla çizilip bulunur. */
(function (global) {
  'use strict';
  const { Iso, rrect, ease, loop, region } = global.Sahne3; const Core = global.KelimeCore;
  const C = { table: '#0f6f67', top: '#f6ecd8', side: '#c9b78f', ink: '#1d1a14', letter: '#3b352a' };
  const dark = (hex) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.68).toString(16).padStart(2, '0')).join('');
  const N = 8; const H = 0.42; const CAP = 0.2; const Z = [0, 0, 1];

  function create(canvas, still) {
    const I = new Iso(canvas); const slab = rrect(N + 0.7, N + 0.7, 0.3); const tile = rrect(0.94, 0.94, 0.14); const pills = {};
    let src = null; let pal = []; let st = null; let shown = false; let round = 0;
    const L = loop(canvas, draw, still);
    global.addEventListener('resize', () => { if (shown && !L.running) L.once(); });
    // Yazı tipi sonradan gelirse tek karelik sahne de yenilenir
    if (document.fonts && document.fonts.load) document.fonts.load('700 40px Geist').then(() => { if (shown && !L.running) L.once(); }).catch(() => {});

    function deal() {
      const g = Core.generate({ lang: src.lang, words: src.words.filter((w) => w.length >= 4 && w.length <= 7), size: N, count: 6, dirs: 'medium', seed: 'menu:' + Date.now() + ':' + (round++), decoy: 0.2 });
      st = { g, found: [], t: 0, wait: 1.1, cur: null, out: 0 };
      const first = g.placed.length > 3 ? 2 : 1; // sahne hiç boş açılmaz
      for (let i = 0; i < first; i++) st.found.push({ p: g.placed[i], c: pal[(i + round) % pal.length], len: 1, up: 1 });
    }
    function step(dt) {
      st.t += dt;
      if (st.out) { st.out += dt; if (st.out > 1) { deal(); } return; }
      if (st.cur) {
        const k = st.cur; k.len = Math.min(1, k.len + dt / (0.16 * k.p.cells.length)); if (k.len < 1) return;
        k.up = Math.min(1, k.up + dt / 0.35); if (k.up >= 1) { st.found.push(k); st.cur = null; st.wait = 1.1; } return;
      }
      st.wait -= dt; if (st.wait > 0) return;
      if (st.found.length < st.g.placed.length) { const i = st.found.length; st.cur = { p: st.g.placed[i], c: pal[(i + round) % pal.length], len: 0, up: 0 }; } else if (st.wait < -2.2) st.out = 0.001;
    }
    const at = (i, z) => [(i % N) - N / 2 + 0.5, Math.floor(i / N) - N / 2 + 0.5, z];
    function letter(ch, p, size, color, dx) { // yüzeye yatık harf
      const c = I.c; const q = size / 100; I.plane(p, [q, 0, 0], [0, q, 0]); c.fillStyle = color; c.font = '700 100px Geist, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText(ch, dx || 0, 35);
    }
    function cap(k, z0) {
      const a = at(k.p.cells[0], z0); const b = at(k.p.cells[k.p.cells.length - 1], z0); const e = k.len; const x = b[0] - a[0]; const y = b[1] - a[1]; const d = Math.hypot(x, y); const u = [x / d, y / d, 0]; const v = [-u[1], u[0], 0];
      const len = Math.round(d * e * 100) / 100; const P = pills[len] || (pills[len] = (() => { const p = new Path2D(); p.roundRect(-0.41, -0.41, len + 0.82, 0.82, 0.41); return p; })());
      const up = ease(k.up); const h = 0.05 + CAP * up; const hop = Math.sin(Math.min(1, k.up) * Math.PI) * 0.22; const O = [a[0], a[1], z0 + hop];
      const col = k.up > 0 ? k.c : C.ink; I.shadow(P, O, u, v, z0, 0.22); I.solid(P, O, u, v, Z, h, col, dark(col));
      const n = Math.round((k.p.cells.length - 1) * e); for (let i = 0; i <= n; i++) letter(st.g.grid[k.p.cells[i]], at(k.p.cells[i], z0 + hop + h), 0.6, '#fff');
    }
    function loose(ch, x, y, z, color, turn) {
      const u = [Math.cos(turn), Math.sin(turn), 0]; const v = [-u[1], u[0], 0]; const top = color || C.top; I.shadow(tile, [x, y, z], u, v, z, 0.24); I.solid(tile, [x, y, z], u, v, Z, 0.34, top, color ? dark(color) : C.side);
      const c = I.c; const q = 0.0062; I.plane([x, y, z + 0.34], u.map((a) => a * q), v.map((a) => a * q)); c.fillStyle = color ? '#fff' : C.ink; c.font = '700 100px Geist, system-ui, sans-serif'; c.textAlign = 'center'; c.fillText(ch, 0, 35);
    }
    function draw(now, dt) {
      if (!src) return; if (!st) deal(); if (dt) step(dt);
      I.resize(); const R = region(I.w, I.h); I.s = R.phone ? Math.min(R.w / (N + 1.6), R.h / 4.6) : Math.min(R.w / (N + 0.6), R.h / 7.4);
      I.ox = R.x + Math.sin(now * 0.21) * 4 + (R.phone ? 0 : I.s * 0.75); I.oy = R.y + Math.cos(now * 0.17) * 4 + (R.phone ? I.s * 0.7 : 0); I.clear(C.table);
      I.shadow(slab, [0, 0, 0], [1, 0, 0], [0, 1, 0], -H, 0.26); I.solid(slab, [0, 0, 0], [1, 0, 0], [0, 1, 0], Z, H, C.top, C.side);
      const under = new Set(); st.found.forEach((k) => k.p.cells.forEach((i) => under.add(i)));
      const c = I.c;
      for (let i = 0; i < N * N; i++) {
        if (under.has(i) && !st.out) continue; const d = ((i % N) + Math.floor(i / N)) * 0.03;
        c.globalAlpha = st.out ? Math.max(0, 1 - Math.max(0, st.out - 0.3 - d) * 6) : Math.min(1, Math.max(0, st.t * 3 - d * 4 + (round < 2 ? 9 : 0))); letter(st.g.grid[i], at(i, H), 0.56, C.letter);
      }
      c.globalAlpha = 1;
      if (st.out) st.found.forEach((k) => { k.up = Math.max(0, 1 - st.out * 3); k.len = Math.max(0, 1 - st.out * 2.6); });
      if (!st.out || st.out < 0.38) st.found.forEach((k) => cap(k, H));
      if (st.cur) cap(st.cur, H);
      const w = Array.from(src.title); const e = N / 2;
      if (R.phone) return;
      loose(w[0] || 'A', -e - 1.2, 1.5, 0, null, -0.25); loose(w[1] || 'E', -e - 1.35, 3.1, 0, pal[0], 0.18); loose(w[2] || 'L', -e - 1.25, 3.0, 0.34, null, -0.12);
      loose(w[3] || 'I', -0.9, e + 1.25, 0, pal[1], 0.3); loose(w[4] || 'M', 1.4, e + 1.3, 0, null, -0.1);
    }
    return {
      words(lang, words, colors) { src = { lang, words, title: Core.upper(lang === 'tr' ? 'kelime' : 'words', lang) }; pal = colors; st = null; round = 0; if (shown && !L.running) L.once(); },
      show(on) { shown = on; canvas.hidden = !on; if (on) L.start(); else L.stop(); },
      get iso() { return I; }, loose, C, dark,
    };
  }
  global.KelimeScene = { create };
})(window);
