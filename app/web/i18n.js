/* HealthView i18n: runtime translation layer (English source text -> German). Switch with the DE/EN button. */
(function () {
  'use strict';
  var KEY = 'hv_lang';
  /* start language: what the user last picked here, else the language chosen in the setup (hv-lang.js), else the browser */
  function fallback() {
    var w = (window.HV_LANG_DEFAULT || '').toLowerCase();
    if (w === 'de' || w === 'en') return w;
    return (navigator.language || 'en').toLowerCase().indexOf('de') === 0 ? 'de' : 'en';
  }
  var lang = 'en';
  try {
    lang = localStorage.getItem(KEY) || fallback();
  } catch (e) { lang = fallback(); }

  var DE = window.HV_DE || {}, RX = window.HV_DE_RX || [];
  var lower = {}, keys = [];
  Object.keys(DE).forEach(function (k) {
    lower[k.toLowerCase()] = DE[k];
    if (k.length >= 4) keys.push(k);
  });
  keys.sort(function (a, b) { return b.length - a.length; });
  var cache = {};

  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function isUpper(s) { return s === s.toUpperCase() && s !== s.toLowerCase(); }

  function exact(s) {
    if (DE.hasOwnProperty(s)) return DE[s];
    var l = s.toLowerCase();
    if (lower.hasOwnProperty(l)) {
      var v = lower[l];
      return isUpper(s) ? v.toUpperCase() : v;
    }
    return null;
  }

  function core(s) {
    var r = exact(s);
    if (r !== null) return r;
    for (var i = 0; i < RX.length; i++) if (RX[i][0].test(s)) return s.replace(RX[i][0], RX[i][1]);
    // segments split by ' // '
    if (s.indexOf(' // ') > 0) {
      var parts = s.split(' // '), out = [], changed = false;
      for (var j = 0; j < parts.length; j++) { var t = core(parts[j]); if (t !== parts[j]) changed = true; out.push(t); }
      if (changed) return out.join(' // ');
    }
    // multi-line text: translate line by line
    if (s.indexOf('\n') >= 0) {
      var ls = s.split('\n'), lo = [], lc = false;
      for (var q = 0; q < ls.length; q++) { var lt = core(ls[q]); if (lt !== ls[q]) lc = true; lo.push(lt); }
      return lc ? lo.join('\n') : s;
    }
    // known pieces inside short text (whole-word); long sentences stay whole, never half-translated
    if (s.length > 60) return s;
    var res = s, hit = false;
    for (var k = 0; k < keys.length; k++) {
      var key = keys[k];
      if (res.length < key.length) continue;
      var up = isUpper(key);
      var re = new RegExp('(^|[^A-Za-zÀ-ſ])' + esc(key.trim()) + '(?![A-Za-zÀ-ſ])', up ? 'g' : 'gi');
      if (re.test(res)) {
        res = res.replace(re, function (m, pre) { return pre + DE[key].trim(); });
        hit = true;
      }
    }
    return hit ? res : s;
  }

  function tr(s) {
    if (lang !== 'de' || typeof s !== 'string' || !s) return s;
    var c = cache[s];
    if (c !== undefined) return c;
    var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s);
    var body = m[2];
    var out = body ? core(body) : body;
    out = m[1] + out + m[3];
    if (Object.keys(cache).length > 20000) cache = {};
    cache[s] = out;
    return out;
  }
  window.HV_tr = tr;
  window.HV_lang = function () { return lang; };

  /* ---- canvas text */
  var P = CanvasRenderingContext2D.prototype;
  ['fillText', 'strokeText', 'measureText'].forEach(function (n) {
    var o = P[n];
    P[n] = function (t) {
      var a = arguments;
      if (lang === 'de' && typeof t === 'string') { a = Array.prototype.slice.call(arguments); a[0] = tr(t); }
      return o.apply(this, a);
    };
  });

  /* ---- DOM text */
  var orig = new WeakMap(), origAttr = new WeakMap();
  var ATTRS = ['placeholder', 'title', 'aria-label'];
  function doText(n) {
    var v = n.nodeValue;
    if (!orig.has(n)) { if (!v || !v.trim()) return; orig.set(n, v); }
    var o = orig.get(n);
    if (lang === 'de') { var t = tr(o); if (v !== t) n.nodeValue = t; }
    else if (v !== o) n.nodeValue = o;
  }
  function doAttr(el) {
    if (!el.getAttribute) return;
    var rec = origAttr.get(el);
    ATTRS.forEach(function (a) {
      var v = el.getAttribute(a);
      if (v === null) return;
      if (!rec) { rec = {}; origAttr.set(el, rec); }
      if (rec[a] === undefined) rec[a] = v;
      var want = lang === 'de' ? tr(rec[a]) : rec[a];
      if (v !== want) el.setAttribute(a, want);
    });
  }
  var busy = false;
  function walk(root) {
    if (!root) return;
    busy = true;
    try {
      if (root.nodeType === 3) { doText(root); return; }
      if (root.nodeType !== 1) return;
      var tn = root.tagName;
      if (tn === 'SCRIPT' || tn === 'STYLE') return;
      doAttr(root);
      var w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, null);
      var n;
      while ((n = w.nextNode())) {
        if (n.nodeType === 3) { if (n.parentNode && n.parentNode.tagName !== 'SCRIPT' && n.parentNode.tagName !== 'STYLE') doText(n); }
        else doAttr(n);
      }
    } finally { busy = false; }
  }
  var mo = new MutationObserver(function (list) {
    if (busy) return;
    list.forEach(function (m) {
      if (m.type === 'characterData') { var o = orig.get(m.target); if (o !== undefined && m.target.nodeValue !== (lang === 'de' ? tr(o) : o)) orig.delete(m.target); doText(m.target); }
      else if (m.type === 'attributes') { var rec = origAttr.get(m.target); if (rec) delete rec[m.attributeName]; doAttr(m.target); }
      else m.addedNodes.forEach(function (n) { walk(n); });
    });
  });

  /* ---- knowledge base texts (swap fields in place so hv.js sees the right language) */
  var kbOrig = null;
  function applyKB() {
    var KB = window.HV_KB, KD = window.HV_KB_DE;
    if (!KB || !KD) return;
    if (!kbOrig) {
      kbOrig = {};
      Object.keys(KD).forEach(function (k) {
        if (!KB[k]) return;
        if (k === '_icd') { kbOrig[k] = Object.assign({}, KB[k]); return; }
        kbOrig[k] = { what: KB[k].what, high: KB[k].high, low: KB[k].low, tip: KB[k].tip };
      });
    }
    Object.keys(kbOrig).forEach(function (k) {
      var src = lang === 'de' ? KD[k] : kbOrig[k];
      if (k === '_icd') { Object.keys(src).forEach(function (c) { KB[k][c] = src[c]; }); return; }
      ['what', 'high', 'low', 'tip'].forEach(function (f) { if (src[f] !== undefined) KB[k][f] = src[f]; });
    });
  }

  function btnLabel() { return lang === 'de' ? 'DE' : 'EN'; }
  function setLang(l) {
    lang = l;
    try { localStorage.setItem(KEY, l); } catch (e) {}
    cache = {};
    document.documentElement.lang = l;
    applyKB();
    walk(document.body);
    var b = document.getElementById('bLang');
    if (b) { b.textContent = btnLabel(); b.title = l === 'de' ? 'Sprache: Deutsch (Klick = English)' : 'Language: English (click = Deutsch)'; }
    try { window.dispatchEvent(new Event('resize')); } catch (e) {}
    try { window.dispatchEvent(new CustomEvent('hv-lang', { detail: l })); } catch (e) {}
  }
  window.HV_setLang = setLang;

  function addButton() {
    var lock = document.getElementById('bLock');
    if (!lock || document.getElementById('bLang')) return;
    var b = document.createElement('button');
    b.className = 'ib'; b.id = 'bLang'; b.type = 'button';
    b.style.cssText = 'font:700 12px/1 monospace;color:#7fdcff;letter-spacing:1px';
    b.addEventListener('click', function () { setLang(lang === 'de' ? 'en' : 'de'); });
    lock.parentNode.insertBefore(b, lock.nextSibling);
    b.textContent = btnLabel();
    b.title = lang === 'de' ? 'Sprache: Deutsch (Klick = English)' : 'Language: English (click = Deutsch)';
  }

  function start() {
    document.documentElement.lang = lang;
    applyKB();
    addButton();
    walk(document.body);
    mo.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
