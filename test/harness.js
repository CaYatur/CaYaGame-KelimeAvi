'use strict';
/*
 * Tarayıcısız deneme ortamı: index.html'i küçük bir sahte DOM'a ayrıştırır, oyunun bütün betiklerini
 * (SDK'nın depodaki kopyası dahil) ayrı bir vm bağlamında çalıştırır. Her sayfa ayrı bir "sekme" gibidir;
 * Node'un BroadcastChannel'ı sayesinde SDK'nın yerel deneme odaları iki sayfa arasında gerçekten çalışır.
 * Çizim ve ses yoktur: amaç oyun akışını, olayları ve çok oyunculu protokolü uçtan uca sınamak.
 */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const VOID = new Set(['meta', 'link', 'img', 'input', 'br', 'hr', 'source']);

class ClassList {
  constructor(el) { this.el = el; }
  _get() { return (this.el.attributes.class || '').split(/\s+/).filter(Boolean); }
  _set(a) { this.el.attributes.class = a.join(' '); }
  add(...c) { const a = this._get(); c.forEach((x) => { if (!a.includes(x)) a.push(x); }); this._set(a); }
  remove(...c) { this._set(this._get().filter((x) => !c.includes(x))); }
  toggle(c, force) { const has = this.contains(c); const on = force === undefined ? !has : !!force; if (on) this.add(c); else this.remove(c); return on; }
  contains(c) { return this._get().includes(c); }
}

class Node {
  constructor(doc, tag) {
    this.ownerDocument = doc; this.tagName = (tag || '#text').toUpperCase(); this.localName = tag; this.children = []; this.parentNode = null;
    this.attributes = {}; this.listeners = {}; this._text = ''; this.classList = new ClassList(this);
    const styleMap = {}; this.style = new Proxy(styleMap, { get: (t, k) => (k === 'setProperty' ? (n, v) => { t[n] = v; } : k === 'getPropertyValue' ? (n) => t[n] : t[k] ?? ''), set: (t, k, v) => { t[k] = v; return true; } });
    this.dataset = new Proxy({}, {
      get: (t, k) => this.attributes['data-' + String(k).replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())],
      set: (t, k, v) => { this.attributes['data-' + String(k).replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())] = String(v); return true; },
    });
    this.value = ''; this.checked = false; this.disabled = false;
  }
  get id() { return this.attributes.id || ''; }
  get className() { return this.attributes.class || ''; }
  set className(v) { this.attributes.class = v; }
  get hidden() { return 'hidden' in this.attributes; }
  set hidden(v) { if (v) this.attributes.hidden = ''; else delete this.attributes.hidden; }
  get type() { return this.attributes.type || ''; } set type(v) { this.attributes.type = v; }
  get title() { return this.attributes.title || ''; } set title(v) { this.attributes.title = v; }
  get src() { return this.attributes.src || ''; } set src(v) { this.attributes.src = v; }
  get alt() { return this.attributes.alt || ''; } set alt(v) { this.attributes.alt = v; }
  get lang() { return this.attributes.lang || ''; } set lang(v) { this.attributes.lang = v; }
  get dir() { return this.attributes.dir || ''; } set dir(v) { this.attributes.dir = v; }
  get textContent() { return this.tagName === '#TEXT' ? this._text : this.children.map((c) => c.textContent).join(''); }
  set textContent(v) { if (this.tagName === '#TEXT') { this._text = String(v); return; } this.children.forEach((c) => { c.parentNode = null; }); this.children = []; if (v !== '' && v !== null && v !== undefined) this.appendChild(this.ownerDocument.createTextNode(String(v))); }
  set innerHTML(v) { if (v !== '') throw new Error('innerHTML yalnız boş metinle destekleniyor'); this.textContent = ''; }
  get innerHTML() { return ''; }
  get offsetWidth() { return 100; }
  get firstChild() { return this.children[0] || null; }
  setAttribute(k, v) { this.attributes[k] = String(v); }
  getAttribute(k) { return k in this.attributes ? this.attributes[k] : null; }
  hasAttribute(k) { return k in this.attributes; }
  removeAttribute(k) { delete this.attributes[k]; }
  appendChild(c) { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; this.children.push(c); return c; }
  removeChild(c) { this.children = this.children.filter((x) => x !== c); c.parentNode = null; return c; }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  addEventListener(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); }
  removeEventListener(ev, fn) { this.listeners[ev] = (this.listeners[ev] || []).filter((f) => f !== fn); }
  dispatchEvent(e) {
    e.target = e.target || this; e.currentTarget = this;
    if (!e.preventDefault) e.preventDefault = () => { e.defaultPrevented = true; };
    (this.listeners[e.type] || []).slice().forEach((f) => f.call(this, e));
    if (e.bubbles !== false && this.parentNode && !e._stop) this.parentNode.dispatchEvent(e);
    return true;
  }
  click() { if (this.disabled) return; this.dispatchEvent({ type: 'click', bubbles: true }); }
  focus() { this.ownerDocument.activeElement = this; }
  blur() {}
  select() {}
  setPointerCapture() {} releasePointerCapture() {}
  getBoundingClientRect() { return this.ownerDocument._rect(this); }
  getContext() { return new Proxy({}, { get: () => () => ({}) , set: () => true }); }
  all() { const out = []; const walk = (n) => n.children.forEach((c) => { if (c.tagName !== '#TEXT') { out.push(c); walk(c); } }); walk(this); return out; }
  querySelectorAll(sel) { return sel.split(',').map((s) => s.trim()).flatMap((s) => this.all().filter((n) => matches(n, s))); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  matches(sel) { return matches(this, sel); }
}

/** Birleşik seçici (boşluksuz): etiket, #kimlik, .sınıf, [özellik], [özellik="değer"] */
function matches(n, sel) {
  const re = /^([a-zA-Z][\w-]*)|#([\w-]+)|\.([\w-]+)|\[([\w-]+)(?:="([^"]*)")?\]/g;
  let m; let pos = 0;
  while ((m = re.exec(sel))) {
    if (m.index !== pos) return false; pos = re.lastIndex;
    if (m[1] && n.localName !== m[1].toLowerCase()) return false;
    if (m[2] && n.id !== m[2]) return false;
    if (m[3] && !n.classList.contains(m[3])) return false;
    if (m[4] && (!(m[4] in n.attributes) || (m[5] !== undefined && n.attributes[m[4]] !== m[5]))) return false;
  }
  return pos === sel.length && pos > 0;
}

function decode(s) { return s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'"); }

/** index.html'i (iyi biçimli, bu depoya özgü) ağaca çevirir. */
function parseHTML(doc, html) {
  const root = doc.createElement('#root');
  const stack = [root];
  const re = /<!--[\s\S]*?-->|<!doctype[^>]*>|<\/([a-zA-Z][\w-]*)\s*>|<([a-zA-Z][\w-]*)((?:\s+[^\s=>\/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|([^<]+)/gi;
  let m;
  while ((m = re.exec(html))) {
    const top = stack[stack.length - 1];
    if (m[1]) { while (stack.length > 1 && stack.pop().localName !== m[1].toLowerCase()); continue; }
    if (m[2]) {
      const tag = m[2].toLowerCase();
      const el = tag === 'svg' || tag === 'use' || tag === 'symbol' ? doc.createElementNS('svg', tag) : doc.createElement(tag);
      const attrRe = /([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g; let a;
      while ((a = attrRe.exec(m[3] || ''))) el.attributes[a[1]] = decode(a[2] ?? a[3] ?? a[4] ?? '');
      top.appendChild(el);
      if (!m[4] && !VOID.has(tag)) stack.push(el);
      continue;
    }
    if (m[5] && m[5].trim()) top.appendChild(doc.createTextNode(decode(m[5])));
  }
  return root;
}

class Storage {
  constructor() { this.m = new Map(); }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { this.m.set(k, String(v)); }
  removeItem(k) { this.m.delete(k); }
  clear() { this.m.clear(); }
  key(i) { return [...this.m.keys()][i] ?? null; }
  get length() { return this.m.size; }
}

/**
 * Bir oyun sayfası açar.
 * @param {object} o { lang: 'tr' | 'en', name }
 */
async function openPage(o = {}) {
  const logs = [];
  const doc = {
    activeElement: null, hidden: false, title: '', listeners: {},
    createElement: (tag) => new Node(doc, tag),
    createElementNS: (ns, tag) => new Node(doc, tag),
    createTextNode: (t) => { const n = new Node(doc, null); n._text = t; return n; },
    getElementById: (id) => doc.documentElement.all().find((n) => n.id === id) || null,
    querySelectorAll: (s) => doc.documentElement.querySelectorAll(s),
    querySelector: (s) => doc.documentElement.querySelector(s),
    addEventListener: (ev, fn) => { (doc.listeners[ev] = doc.listeners[ev] || []).push(fn); },
    removeEventListener: () => {},
    dispatchEvent: (e) => { (doc.listeners[e.type] || []).forEach((f) => f(e)); },
    execCommand: () => true,
    write: () => { throw new Error('document.write beklenmiyordu'); },
    _rect: (el) => (el.classList.contains('letters') ? { left: 0, top: 0, width: 400, height: 400, right: 400, bottom: 400 } : { left: 0, top: 0, width: 100, height: 40, right: 100, bottom: 40 }),
  };
  const tree = parseHTML(doc, fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'));
  doc.documentElement = tree.querySelector('html');
  doc.body = doc.documentElement.querySelector('body');
  doc.head = doc.documentElement.querySelector('head');
  doc.documentElement.ownerDocument = doc;

  const timers = new Set();
  const win = {
    document: doc, console: { log: (...a) => logs.push(a.join(' ')), info: (...a) => logs.push(a.join(' ')), warn: (...a) => logs.push('WARN ' + a.join(' ')), error: (...a) => { logs.push('ERROR ' + a.join(' ')); } },
    navigator: { language: o.lang || 'tr', languages: [o.lang || 'tr'] },
    location: { search: o.search || '', href: 'http://localhost/' },
    localStorage: new Storage(), sessionStorage: new Storage(),
    innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1,
    performance, Intl, URLSearchParams, BroadcastChannel, Promise, JSON, Math, Date, Array, Object, Symbol, Proxy, Map, Set, Error, String, Number, Boolean, RegExp, parseInt, parseFloat,
    setTimeout: (f, ms) => { const h = setTimeout(() => { timers.delete(h); f(); }, ms); timers.add(h); return h; },
    clearTimeout: (h) => { timers.delete(h); clearTimeout(h); },
    setInterval: (f, ms) => { const h = setInterval(f, ms); timers.add(h); return h; },
    clearInterval: (h) => { timers.delete(h); clearInterval(h); },
    requestAnimationFrame: (f) => win.setTimeout(() => f(performance.now()), 16),
    cancelAnimationFrame: (h) => win.clearTimeout(h),
    matchMedia: () => ({ matches: false, addEventListener: () => {} }),
    scrollTo: () => {},
    addEventListener: (ev, fn) => { (win._l[ev] = win._l[ev] || []).push(fn); },
    removeEventListener: () => {},
    _l: {},
    CSS: { escape: (s) => String(s).replace(/"/g, '\\"') },
    fetch: async (url) => {
      const p = path.join(ROOT, String(url).replace(/^\.?\//, ''));
      if (!p.startsWith(ROOT) || !fs.existsSync(p)) return { ok: false, status: 404, json: async () => ({}) };
      const text = fs.readFileSync(p, 'utf8');
      return { ok: true, status: 200, json: async () => JSON.parse(text), text: async () => text };
    },
  };
  win.window = win; win.self = win; win.globalThis = win; win.parent = win;
  const ctx = vm.createContext(win);
  const scripts = ['vendor/cayagame.js', 'js/core.js', 'js/audio.js', 'js/fx.js', 'js/board.js', 'js/multi.js', 'js/game.js'];
  for (const s of scripts) vm.runInContext(fs.readFileSync(path.join(ROOT, s), 'utf8'), ctx, { filename: s });

  const $ = (id) => doc.getElementById(id);
  const page = {
    win, doc, $, logs,
    errors: () => logs.filter((l) => l.startsWith('ERROR')),
    visible: (id) => !$(id).hidden,
    text: (id) => $(id).textContent,
    async until(fn, ms = 4000, what = 'koşul') {
      const t0 = Date.now();
      while (Date.now() - t0 < ms) { try { if (fn()) return; } catch (e) { /* */ } await sleep(20); }
      throw new Error('Zaman aşımı: ' + what + '\n' + logs.slice(-12).join('\n'));
    },
    /** Izgaradaki harfler (ekrandaki hücrelerden) */
    grid() { return $('board').querySelectorAll('.cell').map((c) => c.textContent); },
    words() { return $('p-words').querySelectorAll('li').map((li) => ({ word: li.querySelector('.w').textContent, found: li.classList.contains('found') })); },
    /** Hücreden hücreye sürükleme (gerçek işaretçi olaylarıyla) */
    drag(size, from, to) {
      const at = (i) => ({ clientX: ((i % size) + 0.5) * 400 / size, clientY: (Math.floor(i / size) + 0.5) * 400 / size });
      const b = $('board');
      b.dispatchEvent({ type: 'pointerdown', pointerId: 1, button: 0, bubbles: false, ...at(from) });
      b.dispatchEvent({ type: 'pointermove', pointerId: 1, bubbles: false, ...at(to) });
      b.dispatchEvent({ type: 'pointerup', pointerId: 1, bubbles: false, ...at(to) });
    },
    key(k) { $('board').dispatchEvent({ type: 'keydown', key: k, bubbles: false }); },
    close() { timers.forEach((h) => { clearTimeout(h); clearInterval(h); }); timers.clear(); try { win.CaYaGame.rooms.leave(); } catch (e) { /* */ } },
  };
  await page.until(() => $('loading').hidden, 5000, 'sayfa açılışı');
  return page;
}

/** Izgarada bir kelimenin yerini bulur: [başlangıç, bitiş] */
function locate(grid, size, word) {
  const ls = Array.from(word); const n = ls.length;
  const D = [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]];
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) for (const [dr, dc] of D) {
    let ok = true;
    for (let i = 0; i < n && ok; i++) { const rr = r + dr * i; const cc = c + dc * i; if (rr < 0 || cc < 0 || rr >= size || cc >= size || grid[rr * size + cc] !== ls[i]) ok = false; }
    if (ok) return [r * size + c, (r + dr * (n - 1)) * size + (c + dc * (n - 1))];
  }
  return null;
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

module.exports = { openPage, locate, sleep, parseHTML, matches };
