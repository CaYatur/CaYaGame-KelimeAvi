/* Kelime Avı: parçacık efektleri (canvas). Hareket azaltıldıysa hiçbir şey çizilmez. */
(function (global) {
  'use strict';
  var canvas = null; var ctx = null; var parts = []; var running = false; var reduced = false; var dpr = 1;

  function attach(el) {
    canvas = el; ctx = canvas.getContext('2d');
    resize();
    global.addEventListener('resize', resize);
  }
  function resize() {
    if (!canvas) return;
    dpr = Math.min(2, global.devicePixelRatio || 1);
    canvas.width = Math.round(global.innerWidth * dpr); canvas.height = Math.round(global.innerHeight * dpr);
    canvas.style.width = global.innerWidth + 'px'; canvas.style.height = global.innerHeight + 'px';
  }
  function loop() {
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    var now = performance.now();
    parts = parts.filter(function (p) { return now - p.born < p.life; });
    parts.forEach(function (p) {
      var t = (now - p.born) / p.life;
      p.vy += p.g; p.vx *= p.drag; p.vy *= p.drag;
      p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - t * t);
      ctx.translate(p.x * dpr, p.y * dpr); ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      var s = p.size * dpr * (p.shrink ? 1 - t * 0.7 : 1);
      if (p.shape === 'rect') ctx.fillRect(-s / 2, -s / 4, s, s / 2);
      else if (p.shape === 'star') { star(ctx, s); ctx.fill(); }
      else { ctx.beginPath(); ctx.arc(0, 0, s / 2, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    });
    if (parts.length) global.requestAnimationFrame(loop); else { running = false; ctx.clearRect(0, 0, canvas.width, canvas.height); }
  }
  function star(c, s) {
    c.beginPath();
    for (var i = 0; i < 10; i++) {
      var r = i % 2 ? s * 0.22 : s * 0.55; var a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
    }
    c.closePath();
  }
  function start() { if (!running) { running = true; global.requestAnimationFrame(loop); } }
  function add(p) { if (reduced || !ctx) return; p.born = performance.now(); parts.push(p); if (parts.length > 600) parts.shift(); }

  global.KelimeFx = {
    attach: attach,
    setReduced: function (v) { reduced = !!v; if (reduced) parts = []; },
    /** Kelime bulununca harflerin üstünden kıvılcım */
    sparkle: function (points, color) {
      points.forEach(function (pt, k) {
        for (var i = 0; i < 7; i++) {
          var a = Math.random() * Math.PI * 2; var sp = 1 + Math.random() * 3.2;
          add({ x: pt.x, y: pt.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1, g: 0.06, drag: 0.96, rot: 0, vr: 0.1, size: 4 + Math.random() * 5, life: 520 + k * 25 + Math.random() * 300, color: i % 3 ? color : '#ffffff', shape: i % 4 ? 'dot' : 'star', shrink: true });
        }
      });
      start();
    },
    /** Seviye bitince yukarıdan konfeti */
    confetti: function (colors) {
      var w = global.innerWidth;
      for (var i = 0; i < 160; i++) {
        add({ x: Math.random() * w, y: -20 - Math.random() * 200, vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 3, g: 0.05, drag: 0.995, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, size: 8 + Math.random() * 8, life: 2600 + Math.random() * 1400, color: colors[i % colors.length], shape: i % 5 ? 'rect' : 'star' });
      }
      start();
    },
    /** Bir noktadan halka şeklinde patlama (bonus kelime, seri) */
    burst: function (x, y, color, n) {
      n = n || 24;
      for (var i = 0; i < n; i++) {
        var a = (i / n) * Math.PI * 2; var sp = 3 + Math.random() * 2;
        add({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 0, drag: 0.93, rot: 0, vr: 0, size: 5, life: 600, color: color, shape: 'dot', shrink: true });
      }
      start();
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
