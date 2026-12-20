/* Kelime Avı: ses efektleri. Hepsi WebAudio ile anlık üretilir, ses dosyası yok. */
(function (global) {
  'use strict';
  var ctx = null; var master = null; var enabled = true; var volume = 0.6;
  // Pentatonik dizi: harf seçerken her yeni harf bir üst nota
  var SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36];

  function ensure() {
    if (!enabled) return null;
    if (!ctx) {
      var AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
      master = ctx.createGain(); master.gain.value = volume;
      var comp = ctx.createDynamicsCompressor();
      master.connect(comp); comp.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(function () {});
    return ctx;
  }
  function hz(semi, base) { return (base || 523.25) * Math.pow(2, semi / 12); }

  /** Tek bir ton: zarf (atak + sönüm), isteğe bağlı perde kayması. */
  function tone(o) {
    var c = ensure(); if (!c) return;
    var t0 = c.currentTime + (o.delay || 0);
    var osc = c.createOscillator(); var g = c.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f, t0);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t0 + (o.d || 0.2));
    var peak = (o.v || 0.25);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + (o.a || 0.008));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + (o.d || 0.2));
    if (o.filter) {
      var f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.filter;
      osc.connect(f); f.connect(g);
    } else osc.connect(g);
    g.connect(master);
    osc.start(t0); osc.stop(t0 + (o.d || 0.2) + 0.05);
  }
  function noise(o) {
    var c = ensure(); if (!c) return;
    var len = Math.floor(c.sampleRate * (o.d || 0.15));
    var buf = c.createBuffer(1, len, c.sampleRate); var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = c.createBufferSource(); src.buffer = buf;
    var f = c.createBiquadFilter(); f.type = o.kind || 'bandpass'; f.frequency.value = o.f || 2000; f.Q.value = o.q || 1;
    var g = c.createGain(); g.gain.value = o.v || 0.1;
    src.connect(f); f.connect(g); g.connect(master);
    src.start(c.currentTime + (o.delay || 0));
  }

  var sfx = {
    /** Seçime yeni harf eklendi */
    tick: function (i) { tone({ f: hz(SCALE[Math.min(i, SCALE.length - 1)], 392), type: 'triangle', d: 0.09, v: 0.12 }); },
    /** Kelime bulundu: küçük bir arpej, seri büyüdükçe daha parlak */
    found: function (combo) {
      var base = 523.25 * Math.pow(2, Math.min(combo || 0, 6) / 12);
      [0, 4, 7, 12].forEach(function (s, k) { tone({ f: hz(s, base), type: 'triangle', delay: k * 0.055, d: 0.28, v: 0.16 }); });
      tone({ f: hz(19, base), type: 'sine', delay: 0.22, d: 0.5, v: 0.06 });
    },
    bonus: function () { [12, 16, 19, 24, 28].forEach(function (s, k) { tone({ f: hz(s), type: 'sine', delay: k * 0.04, d: 0.22, v: 0.09 }); }); noise({ f: 6000, d: 0.25, v: 0.03, kind: 'highpass' }); },
    wrong: function () { tone({ f: 180, to: 120, type: 'square', d: 0.16, v: 0.06, filter: 900 }); },
    repeat: function () { tone({ f: 440, type: 'sine', d: 0.08, v: 0.08 }); tone({ f: 440, type: 'sine', delay: 0.1, d: 0.08, v: 0.08 }); },
    hint: function () { [24, 31, 36].forEach(function (s, k) { tone({ f: hz(s, 261.6), type: 'sine', delay: k * 0.07, d: 0.4, v: 0.07 }); }); },
    shuffle: function () { noise({ f: 1200, d: 0.22, v: 0.08, q: 0.7 }); tone({ f: 300, to: 600, type: 'sine', d: 0.2, v: 0.05 }); },
    rotate: function () { tone({ f: 330, to: 660, type: 'triangle', d: 0.18, v: 0.07 }); },
    click: function () { tone({ f: 880, type: 'sine', d: 0.04, v: 0.05 }); },
    tickClock: function (urgent) { tone({ f: urgent ? 1320 : 990, type: 'sine', d: 0.05, v: urgent ? 0.08 : 0.04 }); },
    win: function () {
      var seq = [0, 4, 7, 12, 7, 12, 16, 19];
      seq.forEach(function (s, k) { tone({ f: hz(s, 392), type: 'triangle', delay: k * 0.09, d: 0.32, v: 0.13 }); });
      tone({ f: hz(24, 392), type: 'sine', delay: 0.75, d: 1.1, v: 0.08 });
    },
    lose: function () { [7, 4, 0, -5].forEach(function (s, k) { tone({ f: hz(s, 392), type: 'triangle', delay: k * 0.12, d: 0.35, v: 0.1 }); }); },
    claimOther: function () { tone({ f: 260, type: 'sine', d: 0.14, v: 0.07 }); },
    pop: function () { tone({ f: 600, to: 1200, type: 'sine', d: 0.09, v: 0.07 }); },
  };

  global.KelimeAudio = {
    sfx: sfx,
    unlock: function () { ensure(); },
    get enabled() { return enabled; },
    setEnabled: function (on) { enabled = !!on; if (!enabled && ctx) ctx.suspend().catch(function () {}); else ensure(); },
    setVolume: function (v) { volume = Math.max(0, Math.min(1, v)); if (master) master.gain.value = volume; },
    play: function (name, arg) { if (!enabled || !sfx[name]) return; try { sfx[name](arg); } catch (e) { /* ses hatası oyunu durdurmasın */ } },
  };
})(typeof window !== 'undefined' ? window : globalThis);
