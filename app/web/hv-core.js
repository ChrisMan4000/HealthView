/* HealthView dashboard - state, constants, helpers, background, HUD box. Part 1 of 7: load order is set in index.html. */
'use strict';
var VERSION = 'v1.85';
var KB = window.HV_KB || {};
var DEMO = false, TOKEN = null, D = null, TEXTS = null, SEL = null, lastAct = Date.now();
/* display saver (Settings > DISPLAY, localStorage 'hvDisp'): fps = HUD-wide frame cap (0 = screen rate), level = 3D detail,
   body = '3d' | '2d' (picture) | 'line' (simple outline, lightest), anim = 'on' | 'low' (10 FPS) | 'off' (draw once, move only under the mouse) */
var DISP_DEF = {fps: 0, level: 3, body: '3d', anim: 'on'}, DISP_ECO = {fps: 15, level: 1, body: 'line', anim: 'off'}, DISP = Object.assign({}, DISP_DEF);
try { Object.assign(DISP, JSON.parse(localStorage.getItem('hvDisp') || '{}')); } catch (e) {}
/* schedule the next frame of a HUD loop. base = normal ms between frames (0 = every screen frame); keep = run even with animations off.
   Returns false when the loop should stop (animations off). */
function hudNext(fn, base, keep) {
  if (DISP.anim === 'off' && !keep) return false;
  var m = DISP.anim === 'low' ? Math.max(base, 100) : base; if (DISP.fps > 0) m = Math.max(m, 1000 / DISP.fps);
  if (m) setTimeout(function () { requestAnimationFrame(fn); }, m); else requestAnimationFrame(fn);
  return true;
}
var CAT = {lab: ['LAB RESULTS', '#ff9a3d'], imaging: ['IMAGING', '#7fdcff'], treatment: ['TREATMENT', '#8fe6b8'],
  vaccination: ['VACCINATION', '#b9a7ff'], dental: ['DENTAL', '#ffd166'], sleep: ['SLEEP', '#6fb6ff'],
  prescription: ['PRESCRIPTION', '#ff9a3d'], care: ['CARE / PFLEGE', '#e39ad6'], legal: ['FORMS', '#8aa4b0'],
  invoice: ['INVOICES', '#c9d66b'], photo: ['PHOTOS', '#6fb6ff'], info: ['INFO', '#8aa4b0'], document: ['DOCUMENTS', '#8aa4b0'], audio: ['AUDIO', '#8aa4b0']};
var LANES = [['lab', 'LAB RESULTS', ['lab']], ['imaging', 'IMAGING', ['imaging']], ['treat', 'TREATMENT', ['treatment', 'dental', 'sleep', 'care']],
  ['vacc', 'VACCINATION', ['vaccination']], ['docs', 'DOCUMENTS', ['prescription', 'invoice', 'legal', 'info', 'document', 'audio']], ['photo', 'PHOTOS', ['photo']]];
var C = 'rgb(60,190,235)', O = '#ff9a3d', G = '#8fe6b8', Y = '#ffd166', R = '#ff4d4d', DIM = 'rgba(180,230,255,.62)';
var SEVC = [G, Y, O, R], SEVN = ['IN RANGE', 'MILD', 'MODERATE', 'SEVERE'];
var PAL = ['#7fdcff', '#ff9a3d', '#8fe6b8', '#b9a7ff', '#ffd166'];
var SYS = [['IRON', ['ferritin', 'tsat', 'iron', 'transf']], ['LIVER', ['ggt', 'alt', 'ast', 'ap', 'ldh', 'bili']], ['KIDNEY', ['crea', 'egfr', 'uric']],
  ['LIPIDS', ['chol', 'hdl', 'ldl', 'trig']], ['SUGAR', ['glucose', 'hba1c']], ['BLOOD', ['hgb', 'hct', 'rbc', 'wbc', 'plt', 'mcv', 'mch', 'mchc', 'rdw']],
  ['VITAMINS', ['vitd', 'b12', 'folate']], ['THYROID', ['tsh']], ['PROSTATE', ['psa']], ['HEART', ['bp', 'qtc', 'qrs', 'pq', 'qt']]];
var RELATED = [['IRON PANEL', ['ferritin', 'tsat', 'iron', 'transf']], ['LIVER PANEL', ['ggt', 'alt', 'ast', 'ap', 'bili', 'ldh']], ['LIPIDS', ['chol', 'ldl', 'hdl', 'trig']],
  ['BLOOD COUNT', ['hgb', 'hct', 'rbc', 'wbc', 'plt']], ['RED CELLS', ['mcv', 'mch', 'mchc', 'rdw']], ['VITAMINS', ['vitd', 'b12', 'folate']],
  ['KIDNEY', ['crea', 'egfr', 'uric']], ['SUGAR', ['glucose', 'hba1c', 'trig']], ['WHITE CELLS', ['neut_p', 'lymph_p', 'mono_p', 'eos_p', 'baso_p']]];
var ICDG = [['I', 'HEART & CIRCULATION', '#ff4d4d'], ['E', 'METABOLISM & HORMONES', '#ffd166'], ['K', 'DIGESTION', '#ff9a3d'], ['M', 'MUSCLES, BONES & BACK', '#8fe6b8'],
  ['G', 'NERVES & SLEEP', '#6fb6ff'], ['F', 'STRESS & PSYCHE', '#b9a7ff'], ['J', 'LUNGS & ALLERGIES', '#7fdcff'], ['N', 'KIDNEY & URINARY', '#e39ad6'],
  ['A', 'INFECTIONS & SKIN', '#c9d66b'], ['B', 'INFECTIONS & SKIN', '#c9d66b'], ['L', 'INFECTIONS & SKIN', '#c9d66b'], ['C', 'TUMOURS', '#ff4d4d'], ['D', 'BLOOD & TUMOURS', '#ff4d4d'],
  ['H', 'EYES & EARS', '#8aa4b0'], ['R', 'SYMPTOMS', '#ff9a3d'], ['Z', 'HISTORY & STATUS', '#8aa4b0']];
var OPT = {};
try { OPT = JSON.parse(localStorage.getItem('hvOpt') || '{}'); } catch (e) { OPT = {}; }
var OV = null, OVOFF = {};

/* ---------------- helpers */
function $(id) { return document.getElementById(id); }
function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = String(text); return e; }
function clear(e) { while (e.firstChild) e.removeChild(e.firstChild); return e; }
function t2ms(s) { return s ? Date.parse(s + 'T12:00:00') : NaN; }
function fmtD(s) { if (!s) return '?'; var p = s.split('-'); return p[2] + '.' + p[1] + '.' + p[0]; }
function fmtV(v) { if (v == null || isNaN(v)) return '-'; var a = Math.abs(v); return a >= 100 ? v.toFixed(0) : a >= 10 ? v.toFixed(1) : a >= 1 ? v.toFixed(2) : v.toFixed(3); }
function fmtB(n) { return n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : (n / 1024).toFixed(0) + ' KB'; }
function eur(v) { return v.toFixed(2).replace('.', ',') + ' €'; }
function yearsAgo(s) { return s ? (Date.now() - t2ms(s)) / (365.25 * 864e5) : 99; }
function age(dob) { if (!dob) return null; var d = new Date(dob), n = new Date(); var a = n.getFullYear() - d.getFullYear(); if (n < new Date(n.getFullYear(), d.getMonth(), d.getDate())) a--; return a; }
function fitCanvas(c) { var r = c.getBoundingClientRect(), dpr = window.devicePixelRatio || 1; var w = Math.max(10, Math.round(r.width)), h = Math.max(10, Math.round(r.height));
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
  var g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = 1; g.setLineDash([]); g.lineWidth = 1; g.shadowBlur = 0; return {g: g, w: w, h: h}; }
function tx(g, s, x, y, sz, col, al) { g.font = sz + 'px IBM Plex Mono,Consolas,monospace'; g.fillStyle = col; g.textAlign = al || 'left'; g.fillText(s, x, y); }
function showTip(x, y, lines) { var t = $('tip'); clear(t); lines.forEach(function (l, i) { if (l) t.appendChild(el('div', i ? '' : 'h', l)); }); t.hidden = false;
  var w = t.offsetWidth, h = t.offsetHeight; t.style.left = Math.min(innerWidth - w - 8, x + 14) + 'px'; t.style.top = Math.min(innerHeight - h - 8, y + 14) + 'px'; }
function hideTip() { $('tip').hidden = true; }
function hex(h) { if (h.indexOf('rgb') === 0) return h.match(/\d+/g).map(Number); h = h.replace('#', ''); return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)]; }
function mix(a, b, t) { var pa = hex(a), pb = hex(b); return 'rgb(' + [0, 1, 2].map(function (i) { return Math.round(pa[i] + (pb[i] - pa[i]) * t); }).join(',') + ')'; }
function opt(id) { var pn = $(id), o = (pn && pn.getAttribute('data-opts') || '').split('|'); return OPT[id] && o.indexOf(OPT[id]) >= 0 ? OPT[id] : o[0]; }
function setOpt(id, v) { OPT[id] = v; try { localStorage.setItem('hvOpt', JSON.stringify(OPT)); } catch (e) {} buildOpts(); }

/* api(): fetch with the session token. Rejects with an Error (e.status, message = the server's error text) on any non-2xx answer,
   unless o.soft is set: the PIN and settings forms read the JSON body of a 403/429 answer themselves. */
function api(path, o) {
  o = o || {}; o.headers = o.headers || {};
  var soft = !!o.soft; delete o.soft;
  if (TOKEN) o.headers['X-HV-Token'] = TOKEN;
  if (o.json) { o.method = 'POST'; o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(o.json); }
  return fetch(path, o).then(function (r) {
    if (r.status === 401 && TOKEN) { relock('SESSION EXPIRED'); throw new Error('locked'); }
    if (r.ok || soft) return r;
    return r.text().then(function (t) {
      var msg = t; try { msg = JSON.parse(t).error || t; } catch (e) { /* not JSON: keep the raw text */ }
      var err = new Error(msg || ('HTTP ' + r.status)); err.status = r.status; throw err;
    });
  });
}

/* ---------------- background */
function drawBg() {
  var c = $('bg'), f = fitCanvas(c), g = f.g, W = f.w, H = f.h;
  var gr = g.createRadialGradient(W / 2, H * .45, 0, W / 2, H * .45, Math.max(W, H) * .7);
  gr.addColorStop(0, '#06141d'); gr.addColorStop(1, '#010409'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(25,211,255,.035)';
  for (var x = 0; x < W; x += 40) { g.beginPath(); g.moveTo(x + .5, 0); g.lineTo(x + .5, H); g.stroke(); }
  for (var y = 0; y < H; y += 40) { g.beginPath(); g.moveTo(0, y + .5); g.lineTo(W, y + .5); g.stroke(); }
  for (var i = 0; i < W * H / 900; i++) { g.fillStyle = 'rgba(0,0,0,' + (0.2 + Math.random() * .4) + ')'; g.fillRect(Math.random() * W, Math.random() * H, 1, 1); }
}

/* ---------------- small rugged box for buttons (copied from the J.A.R.V.I.S. HUD settings rug(), same look as its gear button) */
function rug(e) {
  var c = e.querySelector(':scope>canvas.rbx'); if (!c) { c = document.createElement('canvas'); c.className = 'rbx'; e.insertBefore(c, e.firstChild); }
  var W = e.offsetWidth, H = e.offsetHeight, d = window.devicePixelRatio || 1, Rn = Math.random, i, n, g; if (!W || !H) return;
  c.width = W * d; c.height = H * d; var x = c.getContext('2d'); x.scale(d, d);
  var cs = Math.min(12, H / 4), P = function (o) { return [[cs + o, o], [W - o, o], [W - o, H - cs - o], [W - cs - o, H - o], [o, H - o], [o, cs + o]]; };
  var poly = function (p) { x.beginPath(); p.forEach(function (q, k) { if (k) x.lineTo(q[0], q[1]); else x.moveTo(q[0], q[1]); }); x.closePath(); };
  poly(P(1)); g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(16,36,50,.94)'); g.addColorStop(1, 'rgba(4,11,17,.96)'); x.fillStyle = g; x.fill();
  x.save(); x.clip(); g = x.createLinearGradient(0, 0, 0, H * .35); g.addColorStop(0, 'rgba(255,255,255,.05)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H * .35);
  x.fillStyle = 'rgba(255,255,255,.025)'; for (var y = 0; y < H; y += 3) x.fillRect(0, y, W, 1);
  for (i = 0, n = W * H / 260; i < n; i++) { x.fillStyle = Rn() < .5 ? 'rgba(200,235,255,' + (Rn() * .1) + ')' : 'rgba(0,0,0,' + (Rn() * .25) + ')'; x.fillRect(Rn() * W, Rn() * H, Rn() * 1.6, Rn() * 1.6); }
  x.restore();
  x.lineWidth = 1; x.strokeStyle = 'rgba(255,255,255,.08)'; x.beginPath(); x.moveTo(3, H - 4); x.lineTo(3, cs + 3); x.lineTo(cs + 3, 3); x.lineTo(W - 4, 3); x.stroke();
  x.strokeStyle = 'rgba(0,0,0,.6)'; x.beginPath(); x.moveTo(W - 3, 4); x.lineTo(W - 3, H - cs - 3); x.lineTo(W - cs - 3, H - 3); x.lineTo(4, H - 3); x.stroke();
  x.strokeStyle = C; x.globalAlpha = .85; x.lineWidth = 1.1; var p = P(.5);
  for (i = 0; i < p.length; i++) { var a = p[i], b = p[(i + 1) % p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(1, L / 7 | 0), pen = 0; x.beginPath();
    for (var k = 0; k <= m; k++) { var t = k / m, px = a[0] + (b[0] - a[0]) * t + (Rn() - .5) * .9, py = a[1] + (b[1] - a[1]) * t + (Rn() - .5) * .9; if (Rn() < .03 && k) { pen = 0; continue; } if (pen) x.lineTo(px, py); else x.moveTo(px, py); pen = 1; } x.stroke(); }
  x.globalAlpha = 1;
}
function rugAll() { document.querySelectorAll('.rug').forEach(rug); }
/* ---------------- worn HUD box (ported from the J.A.R.V.I.S. HUD box style "E") */
function frame(pn) {
  var cv = pn.querySelector('canvas.fr'); if (!cv) { cv = el('canvas', 'fr'); pn.insertBefore(cv, pn.firstChild); }
  var w = pn.clientWidth, h = pn.clientHeight, P = 14, c = 18, dpr = window.devicePixelRatio || 1;
  cv.width = Math.ceil((w + 2 * P) * dpr); cv.height = Math.ceil((h + 2 * P) * dpr); cv.style.width = (w + 2 * P) + 'px'; cv.style.height = (h + 2 * P) + 'px';
  var o = cv.getContext('2d'); o.setTransform(dpr, 0, 0, dpr, 0, 0);
  var r = Math.random, col = C, i, n;
  var cs = function (dx, dy, m) { return [[P + dx + m, P + dy + c + m], [P + dx + c + m, P + dy + m], [P + dx + w - m, P + dy + m], [P + dx + w - m, P + dy + h - c - m], [P + dx + w - c - m, P + dy + h - m], [P + dx + m, P + dy + h - m]]; };
  var jit = function (a0, j) { var out = []; for (var k = 0; k < a0.length; k++) { var a = a0[k], e = a0[(k + 1) % a0.length], L = Math.hypot(e[0] - a[0], e[1] - a[1]), m = Math.max(1, Math.round(L / 14)); for (var q = 0; q < m; q++) { var f = q / m; out.push([a[0] + (e[0] - a[0]) * f + (r() - .5) * j, a[1] + (e[1] - a[1]) * f + (r() - .5) * j]); } } return out; };
  var seg = function (pt, gp) { for (var k = 0; k < pt.length; k++) { if (r() < gp) continue; var a = pt[k], e = pt[(k + 1) % pt.length]; o.beginPath(); o.moveTo(a[0], a[1]); o.lineTo(e[0], e[1]); o.stroke(); } };
  var poly = function (pt) { o.beginPath(); pt.forEach(function (p, k) { if (k) o.lineTo(p[0], p[1]); else o.moveTo(p[0], p[1]); }); o.closePath(); };
  var main = jit(cs(0, 0, 0), 1.0);
  o.lineCap = 'round'; o.strokeStyle = col;
  o.globalAlpha = .28; o.lineWidth = 1; seg(jit(cs(7, 6, 0), .8), .03);
  o.globalAlpha = 1; poly(main); o.fillStyle = 'rgba(5,14,20,.62)'; o.fill();
  o.save(); poly(main); o.clip();
  for (i = 0, n = 1 + Math.floor(r() * 3); i < n; i++) { var sx = P + r() * w, sy = P + r() * h, sr = 40 + r() * 90, gr = o.createRadialGradient(sx, sy, 0, sx, sy, sr); gr.addColorStop(0, 'rgba(0,0,0,' + (0.2 + r() * 0.2) + ')'); gr.addColorStop(1, 'rgba(0,0,0,0)'); o.fillStyle = gr; o.fillRect(P, P, w, h); }
  if (r() < .6) { var sx2 = P + r() * w, sy2 = P + r() * h * .5, sr2 = 40 + r() * 60, gr2 = o.createRadialGradient(sx2, sy2, 0, sx2, sy2, sr2); gr2.addColorStop(0, 'rgba(155,233,255,.08)'); gr2.addColorStop(1, 'rgba(155,233,255,0)'); o.fillStyle = gr2; o.fillRect(P, P, w, h); }
  o.fillStyle = 'rgba(255,255,255,.04)'; o.fillRect(P, P, w, 22);
  o.fillStyle = 'rgba(120,220,255,.05)'; for (var yy = P; yy < P + h; yy += 4) o.fillRect(P, yy, w, 1);
  for (i = 0, n = w * h / 260; i < n; i++) { o.fillStyle = 'rgba(180,240,255,' + (0.03 + r() * 0.11) + ')'; o.fillRect(P + r() * w, P + r() * h, 1, 1); }
  o.strokeStyle = 'rgba(255,255,255,.1)'; o.lineWidth = .7;
  for (i = 0, n = Math.floor(r() * 4); i < n; i++) { var x0 = P + r() * w, y0 = P + r() * h, an = r() * 6.28, L = 30 + r() * 150; o.globalAlpha = .4 + r() * .6; o.beginPath(); o.moveTo(x0, y0); o.lineTo(x0 + Math.cos(an) * L, y0 + Math.sin(an) * L); o.stroke(); }
  o.globalAlpha = 1; o.restore();
  o.strokeStyle = col; o.globalAlpha = .55; o.lineWidth = 1.5; seg(main, .03);
  o.globalAlpha = .28; o.lineWidth = 1; seg(jit(cs(0, 0, 5), .5), .03);
  o.strokeStyle = '#000'; o.globalAlpha = .45; o.lineWidth = 2; o.beginPath(); o.moveTo(P + 3, P + h - 3); o.lineTo(P + w - c, P + h - 3); o.lineTo(P + w - 3, P + h - c); o.lineTo(P + w - 3, P + 4); o.stroke();
  o.strokeStyle = col; o.globalAlpha = .3; o.lineWidth = 1; o.beginPath(); o.moveTo(P + 3, P + h - c); o.lineTo(P + 3, P + c); o.lineTo(P + c, P + 3); o.lineTo(P + w - 4, P + 3); o.stroke();
  if (h > 200) { o.strokeStyle = col; o.globalAlpha = .6; o.beginPath(); for (i = 0; i < 11; i++) { var ty = P + 60 + i * 10; o.moveTo(P - (i % 2 ? 4 : 8), ty); o.lineTo(P, ty); } o.stroke(); }
  if (w > 300 && !pn.hasAttribute('data-opts')) { o.fillStyle = col; o.globalAlpha = .8; for (i = 0; i < 18; i++) if (r() > .12) o.fillRect(P + w - c - 100 + i * 5, P + 9, 2, 11); }
  o.globalAlpha = 1; o.font = '10px monospace'; o.textAlign = 'right'; o.fillStyle = 'rgba(127,220,245,.5)'; o.fillText('HV-' + (1000 + Math.floor(r() * 9000)) + ' // ' + VERSION, P + w - c - 6, P + h - 8);
  /* title must not run under the option buttons: smaller font, then only the part before ' // ', then squeeze */
  var ttl = pn.getAttribute('data-title') || '', ob = pn.querySelector('.opts'), room = (ob && ob.offsetWidth ? w - 24 - ob.offsetWidth : w - 18) - 38, fs = w < 420 ? 12 : 15;
  var fnt = function (s) { o.font = s + 'px IBM Plex Mono,Consolas,monospace'; return o.measureText(ttl).width; };
  if (fnt(fs) > room) fs = 12;
  if (fnt(fs) > room && ttl.indexOf(' // ') > 0) { ttl = ttl.split(' // ')[0]; fs = w < 420 ? 12 : 15; if (fnt(fs) > room) fs = 12; }
  var tw = fnt(fs); if (tw > room && room > 0) { fs = Math.max(8, Math.floor(fs * room / tw)); fnt(fs); }
  o.textAlign = 'left'; o.fillStyle = col; o.fillText(ttl, P + 28, P + 24);
  o.strokeStyle = col; o.lineWidth = 1.5; o.globalAlpha = .7; o.beginPath(); o.moveTo(P + 28, P + 34); o.lineTo(P + w - 18, P + 34); o.stroke(); o.globalAlpha = 1;
}
function framePanels() { document.querySelectorAll('.pn:not([hidden])').forEach(frame); rugAll(); }
/* a panel that grows or shrinks with its content (tablets, phones) gets its frame redrawn */
var FRAME_RO = window.ResizeObserver ? new ResizeObserver(function (es) { es.forEach(function (e) { var pn = e.target, k = pn.clientWidth + 'x' + pn.clientHeight; if (!pn.hidden && pn.clientHeight && pn._fk !== k) { pn._fk = k; frame(pn); } }); }) : null;
if (FRAME_RO) document.querySelectorAll('.pn').forEach(function (pn) { FRAME_RO.observe(pn); });
function buildOpts() {
  document.querySelectorAll('.pn[data-opts]').forEach(function (pn) {
    var box = pn.querySelector('.opts') || pn.appendChild(el('div', 'opts')); clear(box);
    pn.getAttribute('data-opts').split('|').forEach(function (o) {
      var b = el('button', opt(pn.id) === o ? 'on' : '', o); b.type = 'button';
      b.onclick = function () { setOpt(pn.id, o); renderPanel(pn.id); };
      box.appendChild(b);
    });
  });
}
function renderPanel(id) {
  if (!D) return;
  ({pTime: drawTimeline, pCore: renderCore, pLab: renderMarkers, pAlert: renderAlerts, pDiag: renderDiag, pAct: drawActivity, pImpf: renderImpf, pProv: drawCosts, pFut: renderFuture, pBody: bodyLayout}[id] || function () {})();
}
