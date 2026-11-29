/* HealthView dashboard v1.5.4. All text from documents is inserted as text nodes only (never as HTML). */
(function () {
'use strict';
var VERSION = 'v1.5.4';
var KB = window.HV_KB || {};
var DEMO = false, TOKEN = null, D = null, TEXTS = null, SEL = null, lastAct = Date.now();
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
function tx(g, s, x, y, sz, col, al) { g.font = sz + 'px Consolas,monospace'; g.fillStyle = col; g.textAlign = al || 'left'; g.fillText(s, x, y); }
function showTip(x, y, lines) { var t = $('tip'); clear(t); lines.forEach(function (l, i) { if (l) t.appendChild(el('div', i ? '' : 'h', l)); }); t.hidden = false;
  var w = t.offsetWidth, h = t.offsetHeight; t.style.left = Math.min(innerWidth - w - 8, x + 14) + 'px'; t.style.top = Math.min(innerHeight - h - 8, y + 14) + 'px'; }
function hideTip() { $('tip').hidden = true; }
function hex(h) { if (h.indexOf('rgb') === 0) return h.match(/\d+/g).map(Number); h = h.replace('#', ''); return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)]; }
function mix(a, b, t) { var pa = hex(a), pb = hex(b); return 'rgb(' + [0, 1, 2].map(function (i) { return Math.round(pa[i] + (pb[i] - pa[i]) * t); }).join(',') + ')'; }
function opt(id) { var pn = $(id), o = (pn && pn.getAttribute('data-opts') || '').split('|'); return OPT[id] && o.indexOf(OPT[id]) >= 0 ? OPT[id] : o[0]; }
function setOpt(id, v) { OPT[id] = v; try { localStorage.setItem('hvOpt', JSON.stringify(OPT)); } catch (e) {} buildOpts(); }

function api(path, o) {
  o = o || {}; o.headers = o.headers || {};
  if (TOKEN) o.headers['X-HV-Token'] = TOKEN;
  if (o.json) { o.method = 'POST'; o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(o.json); }
  return fetch(path, o).then(function (r) {
    if (r.status === 401 && TOKEN) { relock('SESSION EXPIRED'); throw new Error('locked'); }
    return r;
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
  o.textAlign = 'left'; o.font = (w < 420 ? 12 : 15) + 'px Consolas,monospace'; o.fillStyle = col; o.fillText(pn.getAttribute('data-title') || '', P + 28, P + 24);
  o.strokeStyle = col; o.lineWidth = 1.5; o.globalAlpha = .7; o.beginPath(); o.moveTo(P + 28, P + 34); o.lineTo(P + w - 18, P + 34); o.stroke(); o.globalAlpha = 1;
}
function frames() { document.querySelectorAll('.pn:not([hidden])').forEach(frame); }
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
  ({pTime: drawTimeline, pCore: renderCore, pLab: renderMarkers, pAlert: renderAlerts, pDiag: renderDiag, pAct: drawActivity, pArch: drawArchive, pProv: drawCosts, pFut: renderFuture, pBody: bodyLayout}[id] || function () {})();
}

/* ---------------- lock screen */
var pinBuf = '', setupFirst = null, pinMode = 'unlock', lockTimer = null, ringRun = true;
function ringLoop() {
  var c = $('lockRing'); if (!c || !ringRun) return;
  var f = fitCanvas(c), g = f.g, W = f.w, H = f.h, t = performance.now() / 1000, cx = W / 2, cy = H * .34, Rr = Math.min(W, H) * .17;
  g.clearRect(0, 0, W, H); g.lineWidth = 2;
  for (var k = 0; k < 4; k++) {
    var rr = Rr * (1 - k * .16), sp = (k % 2 ? -1 : 1) * (0.3 + k * .15);
    g.strokeStyle = k === 1 ? 'rgba(255,154,61,.75)' : 'rgba(60,190,235,' + (.75 - k * .12) + ')';
    for (var s = 0; s < 6 + k * 2; s++) { var a0 = t * sp + s * Math.PI * 2 / (6 + k * 2); g.beginPath(); g.arc(cx, cy, rr, a0, a0 + Math.PI * 2 / (6 + k * 2) * .7); g.stroke(); }
  }
  g.strokeStyle = 'rgba(60,190,235,.25)'; g.lineWidth = 1;
  for (var i = 0; i < 72; i++) { var a = i * Math.PI / 36; g.beginPath(); g.moveTo(cx + Math.cos(a) * Rr * 1.08, cy + Math.sin(a) * Rr * 1.08); g.lineTo(cx + Math.cos(a) * Rr * (i % 6 ? 1.12 : 1.18), cy + Math.sin(a) * Rr * (i % 6 ? 1.12 : 1.18)); g.stroke(); }
  var pulse = .5 + .5 * Math.sin(t * 3), gr = g.createRadialGradient(cx, cy, 0, cx, cy, Rr * .45);
  gr.addColorStop(0, 'rgba(200,245,255,' + (.6 + .3 * pulse) + ')'); gr.addColorStop(.4, 'rgba(60,190,235,.35)'); gr.addColorStop(1, 'rgba(60,190,235,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, Rr * .45, 0, 7); g.fill();
  g.strokeStyle = 'rgba(255,154,61,.9)'; g.lineWidth = 2; g.beginPath();
  for (var x = -Rr * .8; x <= Rr * .8; x += 2) { var ph = ((x / Rr + 1) * 2 - t * 1.2) % 2; ph = ph < 0 ? ph + 2 : ph; var y = 0;
    if (ph > .9 && ph < 1.0) y = -(ph - .9) * 10; else if (ph >= 1.0 && ph < 1.06) y = -1 + (ph - 1) * 30; else if (ph >= 1.06 && ph < 1.12) y = .8 - (ph - 1.06) * 13;
    var py = cy + y * Rr * .35; if (x === -Rr * .8) g.moveTo(cx + x, py); else g.lineTo(cx + x, py); }
  g.stroke();
  requestAnimationFrame(ringLoop);
}
function buildPad() {
  var p = $('pad'); clear(p);
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'CLR', '0', '<'].forEach(function (k) {
    var b = el('button', '', k); b.type = 'button';
    b.onclick = function () { if (k === 'CLR') pinBuf = ''; else if (k === '<') pinBuf = pinBuf.slice(0, -1); else pinKey(k); slots(); };
    p.appendChild(b);
  });
}
function slots() { var s = $('slots').children; for (var i = 0; i < 4; i++) { s[i].textContent = i < pinBuf.length ? '◆' : ''; s[i].className = i < pinBuf.length ? 'on' : ''; } }
function lockMsg(t, bad) { var m = $('lockMsg'); m.textContent = t || ' '; m.className = bad ? 'bad' : ''; }
function pinKey(k) { if (pinBuf.length >= 4) return; pinBuf += k; slots(); if (pinBuf.length === 4) setTimeout(submitPin, 120); }
function submitPin() {
  var pin = pinBuf; pinBuf = ''; slots();
  if (pinMode === 'setup') {
    if (setupFirst === null) { setupFirst = pin; $('lockSub').textContent = 'CONFIRM NEW PIN'; lockMsg('ENTER THE SAME 4 DIGITS AGAIN'); return; }
    if (pin !== setupFirst) { setupFirst = null; $('lockSub').textContent = 'CREATE A 4-DIGIT PIN'; lockMsg('PINS DID NOT MATCH. START AGAIN.', true); shake(); return; }
    api('/api/setpin', {json: {pin: pin}}).then(function (r) { return r.json(); }).then(function (j) { if (j.token) unlocked(j.token); else lockMsg(j.error || 'ERROR', true); });
    return;
  }
  lockMsg('VERIFYING...');
  api('/api/unlock', {json: {pin: pin}}).then(function (r) { return r.json(); }).then(function (j) {
    if (j.token) return unlocked(j.token);
    shake();
    if (j.locked_for) return lockCountdown(j.locked_for);
    lockMsg('ACCESS DENIED' + (j.tries_left != null ? ' // ' + j.tries_left + ' TRIES LEFT' : ''), true);
  }).catch(function () { lockMsg('SERVER NOT REACHABLE', true); });
}
function shake() { var l = $('lock'); l.classList.remove('shake'); void l.offsetWidth; l.classList.add('shake'); }
function lockCountdown(s) {
  clearInterval(lockTimer); var end = Date.now() + s * 1000; $('pad').style.pointerEvents = 'none';
  lockTimer = setInterval(function () { var left = Math.ceil((end - Date.now()) / 1000);
    if (left <= 0) { clearInterval(lockTimer); $('pad').style.pointerEvents = ''; lockMsg('TRY AGAIN'); return; }
    lockMsg('TOO MANY TRIES // LOCKED ' + left + ' S', true); }, 250);
}
function bootLog(lines, done) { var b = $('bootLog'), i = 0; clear(b);
  (function step() { if (i >= lines.length) { setTimeout(done, 250); return; } b.textContent += lines[i++] + '\n'; setTimeout(step, 110); })(); }
function unlocked(tok, demo) {
  TOKEN = tok; DEMO = !!demo; lockMsg(demo ? 'DEMO PATIENT READY' : 'ACCESS GRANTED');
  bootLog(['> HANDSHAKE ............ OK', '> DECRYPT SESSION ...... OK', '> LOADING MEDICAL ARCHIVE', '> CALIBRATING HUD ....... OK', '> HEALTHVIEW ' + VERSION + ' ONLINE'], function () {
    $('lock').classList.add('out'); setTimeout(function () { $('lock').hidden = true; ringRun = false; }, 600);
    $('app').hidden = false; buildOpts(); frames(); loadData(); pollScan(true); startTitle();
  });
}
function relock(msg) {
  if (TOKEN) api('/api/lock', {json: {}}).catch(function () {});
  TOKEN = null; DEMO = false; D = null; TEXTS = null; $('app').hidden = true; closeModal(); chatReset();
  var l = $('lock'); l.hidden = false; l.classList.remove('out'); clear($('bootLog'));
  pinMode = 'unlock'; $('lockSub').textContent = 'SECURE MEDICAL ARCHIVE // ENTER PIN'; lockMsg(msg || 'LOCKED');
  ringRun = true; ringLoop();
}
function startDemo() {
  var b = $('demoBtn'); b.disabled = true; $('pad').style.pointerEvents = 'none'; lockMsg('BUILDING RANDOM DEMO PATIENT (ABOUT 20 S)...');
  api('/api/demo', {json: {}}).then(function (r) { return r.json(); }).then(function (j) {
    b.disabled = false; $('pad').style.pointerEvents = '';
    if (j.token) return unlocked(j.token, true);
    lockMsg((j.error || 'DEMO FAILED').toUpperCase().slice(0, 80), true);
  }).catch(function () { b.disabled = false; $('pad').style.pointerEvents = ''; lockMsg('SERVER NOT REACHABLE', true); });
}
function startLock() {
  $('demoBtn').onclick = startDemo;
  if (/[?&]demo=1\b/.test(location.search)) setTimeout(startDemo, 600);
  buildPad(); slots(); ringLoop(); $('lockVer').textContent = 'HEALTHVIEW ' + VERSION;
  fetch('/api/hello').then(function (r) { return r.json(); }).then(function (j) {
    if (!j.pin_set) { pinMode = 'setup'; $('lockSub').textContent = 'FIRST START // CREATE A 4-DIGIT PIN'; lockMsg('CHOOSE 4 DIGITS YOU WILL REMEMBER'); }
    if (j.locked_for) lockCountdown(j.locked_for);
  }).catch(function () { lockMsg('SERVER NOT REACHABLE', true); });
  document.addEventListener('keydown', function (e) {
    lastAct = Date.now();
    if (!$('lock').hidden) {
      if (/^[0-9]$/.test(e.key)) { pinKey(e.key); e.preventDefault(); }
      else if (e.key === 'Backspace') { pinBuf = pinBuf.slice(0, -1); slots(); }
      else if (e.key === 'Escape') { pinBuf = ''; slots(); }
      return;
    }
    if (e.key === 'Escape') { closeModal(); }
  });
}

/* ---------------- data + scan */
function loadData() { return api('/api/data').then(function (r) { return r.json(); }).then(function (d) { D = d; TEXTS = null; renderAll(); }); }
var scanTimer = null;
function pollScan(first) {
  clearTimeout(scanTimer); if (!TOKEN) return;
  api('/api/status').then(function (r) { return r.json(); }).then(function (s) {
    var run = s.running || s.state === 'scanning' || s.state === 'ocr' || s.state === 'analysing', bar = $('scanBar');
    if (run) {
      bar.hidden = false; var p = s.total ? s.done / s.total : 0;
      $('scanFill').style.width = (Math.max(.03, p) * 100).toFixed(1) + '%';
      $('scanTxt').textContent = 'SCANNING // ' + (s.msg || '') + (s.total ? '  ' + s.done + '/' + s.total : '');
      bar.dataset.run = '1'; scanTimer = setTimeout(function () { pollScan(false); }, 1200);
    } else {
      if (bar.dataset.run === '1') { bar.dataset.run = ''; loadData(); }
      if (s.state === 'error') { bar.hidden = false; $('scanFill').style.width = '100%'; $('scanTxt').textContent = 'SCAN ERROR // ' + (s.msg || ''); }
      else bar.hidden = true;
      if (first) scanTimer = setTimeout(function () { pollScan(false); }, 2500);
    }
  }).catch(function () {});
}

/* ---------------- value logic */
function fileById(id) { for (var i = 0; i < D.files.length; i++) if (D.files[i].id === id) return D.files[i]; return null; }
function mLabel(k) { var m = D.markers[k]; if (m) return m.label; for (var i = 0; i < D.labs.length; i++) if (D.labs[i].key === k) return D.labs[i].label; return k; }
function mGroup(k) { var m = D.markers[k]; if (m) return m.group; for (var i = 0; i < D.labs.length; i++) if (D.labs[i].key === k) return D.labs[i].group; return 'Other'; }
var SER = {};
function series(k) { if (SER[k]) return SER[k]; return (SER[k] = D.labs.filter(function (l) { return l.key === k && l.date; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; })); }
function band(k, s) {
  s = s || series(k);
  for (var i = s.length - 1; i >= 0; i--) if (s[i].lo != null || s[i].hi != null) return {lo: s[i].lo, hi: s[i].hi, src: 'LAB RANGE ' + fmtD(s[i].date)};
  var kb = KB[k]; if (kb && (kb.lo != null || kb.hi != null)) return {lo: kb.lo, hi: kb.hi, src: 'TYPICAL RANGE (RESEARCH)'};
  return null;
}
function sev(l, b) {
  b = b || band(l.key); var v = l.value, dev = 0, dir = '';
  if (l.key === 'bp') { dev = Math.max((l.value - 130) / 130, (l.value2 - 85) / 85); return {lvl: dev <= 0 ? 0 : dev < .08 ? 1 : dev < .2 ? 2 : 3, dir: dev > 0 ? 'high' : '', dev: Math.max(0, dev)}; }
  if (b && b.lo != null && v < b.lo) { dev = (b.lo - v) / Math.max(1e-9, b.lo); dir = 'low'; }
  else if (b && b.hi != null && v > b.hi) { dev = (v - b.hi) / Math.max(1e-9, b.hi); dir = 'high'; }
  if (l.op && /^</.test(l.op) && dir === 'high') { dev = 0; dir = ''; }
  if (!dir && (l.flag === 'high' || l.flag === 'low')) { dir = l.flag; dev = .05; }
  if (!dir && l.flag === 'flag') return {lvl: 1, dir: 'flag', dev: 0};
  if (!dir) return {lvl: 0, dir: '', dev: 0};
  var lvl = dev < .15 ? 1 : dev < .5 ? 2 : 3;
  if (l.key === 'psa' && dir === 'high') lvl = Math.max(lvl, 2);
  if (l.key === 'glucose' && v >= 126) lvl = Math.max(lvl, 2);
  return {lvl: lvl, dir: dir, dev: dev};
}
function latestPerKey() { var o = {}; D.labs.forEach(function (l) { if (!o[l.key] || o[l.key].date < l.date) o[l.key] = l; }); return o; }
function norm(l, b) {
  if (!b) return null;
  if (b.lo != null && b.hi != null) return (l.value - b.lo) / (b.hi - b.lo) * 100;
  if (b.hi != null) return l.value / b.hi * 100;
  if (b.lo != null) return (l.value - b.lo) / b.lo * 100;
  return null;
}

/* ---------------- render */
function renderAll() {
  if (!D) return; SER = {}; OV = null;
  actOpts(); buildOpts();
  panelVis();
  renderHeader(); renderLane();
  if (pv('pTime')) drawTimeline(); if (pv('pCore')) renderCore(); if (pv('pLab')) renderMarkers(); if (pv('pAlert')) renderAlerts();
  if (pv('pDiag')) renderDiag(); if (pv('pAct')) drawActivity(); if (pv('pArch')) drawArchive(); if (pv('pFut')) renderFuture(); if (pv('pProv')) renderIntel(); if (pv('pBody')) bodyLayout();
}
/* a panel only shows when there is data for it; the grid then flows without gaps */
function pv(id) { var s = $(id); return !!s && !s.hidden; }
function panelVis() {
  var L = D.labs || [], act = D.activity || {}, p = D.person || {}, nf = (D.files || []).length, dg = (D.diagnoses || []).length, ql = (D.quals || []).length;
  var hasAct = Object.keys(act).some(function (k) { return act[k] && act[k].length; });
  var v = {pTime: (D.events || []).length > 0, pBody: L.length > 0 || dg > 0 || ql > 0, pCore: L.length > 0 || hasAct || !!p.dob || !!p.weight, pLab: L.length > 0, pAlert: L.length > 0,
    pDiag: dg > 0 || ql > 0, pAct: hasAct, pArch: nf > 0, pFut: nf > 0 || dg > 0 || L.length > 0 || !!p.dob, pProv: (D.providers || []).length > 0 || (D.costs || []).length > 0};
  var hid = false, any = false;
  Object.keys(v).forEach(function (id) { var s = $(id); if (s) { s.hidden = !v[id]; if (!v[id]) hid = true; else any = true; } });
  $('grid').classList.toggle('flow', hid); $('app').classList.toggle('flow', hid);
  var em = $('emptyMsg');
  if (!any) { if (!em) { em = el('div', 'pn', ''); em.id = 'emptyMsg'; em.style.cssText = 'padding:40px;text-align:center;font-size:15px;letter-spacing:.08em;color:#7fdcff;grid-column:1/-1'; $('grid').appendChild(em); } em.hidden = false; em.textContent = 'NO DATA YET. OPEN SETTINGS (GEAR) TO ADD YOUR HEALTH FOLDERS, THEN CLICK RESCAN. OR CLICK DEMO ON THE LOCK SCREEN.'; }
  else if (em) em.hidden = true;
  frames();
}
function renderHeader() {
  var p = D.person || {}, a = age(p.dob);
  $('pName').textContent = p.name || 'SET YOUR NAME IN SETTINGS';
  $('ver').textContent = 'HEALTHVIEW ' + VERSION + (D.version ? ' // SCANNER v' + D.version : '');
  var ch = clear($('pChips'));
  function chip(k, v) { var c = el('span', 'chip'); c.appendChild(document.createTextNode(k + ' ')); c.appendChild(el('b', '', v)); ch.appendChild(c); }
  if (DEMO) { chip('MODE', 'DEMO // INVENTED DATA'); ch.lastChild.classList.add('demo'); }
  if (a != null) chip('AGE', a); if (p.dob) chip('BORN', fmtD(p.dob)); if (p.height_m) chip('HEIGHT', p.height_m.toFixed(2) + ' M'); if (p.weight) chip('WEIGHT', Math.round(p.weight[1]) + ' KG'); if (p.sex) chip('SEX', p.sex.toUpperCase());
  chip('RECORDS', D.stats.files); chip('SINCE', (D.events[0] || {}).date ? D.events[0].date.slice(0, 4) : '-');
  var bb = $('pBlood'); $('pBloodV').textContent = p.blood || 'NOT SET'; bb.classList.toggle('unset', !p.blood);
  bb.title = p.blood ? 'Blood group ' + p.blood + ' (from ' + (p.blood_src || '?') + ')' : 'Blood group not found in your files. Click to set it.';
  var s = D.stats, t = clear($('topStats'));
  function st(lbl, v, warn) { var d = el('div', warn ? 'warn' : ''); d.appendChild(el('span', '', lbl + ' ')); d.appendChild(el('b', '', v)); t.appendChild(d); }
  st('FILES', s.files); st('READ BY OCR', s.ocr); st('LAB VALUES', s.labs); st('EVENTS', D.events.length);
  st('PROVIDERS', (D.providers || []).length); st('DIAGNOSES', D.diagnoses.length);
  st('LAST SCAN', D.generated ? D.generated.replace('T', ' ').slice(0, 16) : '-');
  $('foot').textContent = 'HEALTHVIEW ' + VERSION + ' // GENERAL INFORMATION ONLY // NOT A DIAGNOSIS // TALK TO YOUR DOCTOR ABOUT YOUR RESULTS // DATA STAYS ON THIS PC';
}

/* ---- timeline */
var TL = {x0: 0, x1: 0, drag: null, hits: []};
function lanes() { var seen = {}; D.events.forEach(function (e) { seen[e.cat] = 1; }); return LANES.filter(function (l) { return l[2].some(function (c) { return seen[c]; }); }); }
function renderLane() {
  var k = clear($('laneKey')), seen = {}; D.events.forEach(function (e) { seen[e.cat] = 1; });
  Object.keys(CAT).filter(function (c) { return seen[c]; }).forEach(function (c) { var s = el('span'); var i = el('i'); i.style.background = CAT[c][1]; s.appendChild(i); s.appendChild(document.createTextNode(CAT[c][0])); s.className = 'lk'; s.title = 'Click: list all ' + CAT[c][0]; s.onclick = function () { openCat([c], CAT[c][0]); }; k.appendChild(s); });
  var ds = D.events.map(function (e) { return t2ms(e.date); }).filter(isFinite);
  if (!TL.x0) { TL.x0 = (ds.length ? Math.min.apply(0, ds) : Date.now() - 3e11) - 2e10; TL.x1 = Date.now() + 1.5e10; }
}
function drawTimeline() {
  var c = $('cTime'), f = fitCanvas(c), g = f.g, W = f.w, H = f.h, L = 118, cats = lanes(), heat = opt('pTime') === 'HEAT';
  g.clearRect(0, 0, W, H); TL.hits = [];
  var lh = (H - 22) / Math.max(1, cats.length), X = function (ms) { return L + (ms - TL.x0) / (TL.x1 - TL.x0) * (W - L - 8); };
  var y0 = new Date(TL.x0).getFullYear(), y1 = new Date(TL.x1).getFullYear(), span = y1 - y0, stepY = span > 30 ? 5 : span > 14 ? 2 : 1, y;
  if (heat) {
    cats.forEach(function (lane, i) {
      var cnt = {}, mx = 1; D.events.forEach(function (e) { if (lane[2].indexOf(e.cat) >= 0 && e.date) { var yy = e.date.slice(0, 4); cnt[yy] = (cnt[yy] || 0) + e.files.length; mx = Math.max(mx, cnt[yy]); } });
      Object.keys(cnt).forEach(function (yy) { var xa = X(Date.UTC(+yy, 0, 1)), xb = X(Date.UTC(+yy + 1, 0, 1)); if (xb < L || xa > W) return;
        g.fillStyle = CAT[lane[2][0]][1]; g.globalAlpha = .12 + .6 * Math.sqrt(cnt[yy] / mx); g.fillRect(Math.max(L, xa) + 1, 7 + lh * i, Math.min(W, xb) - Math.max(L, xa) - 2, lh - 2); g.globalAlpha = 1;
        if (xb - xa > 22) tx(g, String(cnt[yy]), (xa + xb) / 2, 6 + lh * i + lh / 2 + 4, 10, '#fff', 'center'); });
    });
  }
  for (y = y0; y <= y1 + 1; y++) {
    var xx = X(Date.UTC(y, 0, 1)); if (xx < L || xx > W) continue;
    g.strokeStyle = 'rgba(25,211,255,' + (y % stepY ? .05 : .16) + ')'; g.beginPath(); g.moveTo(xx + .5, 0); g.lineTo(xx + .5, H - 18); g.stroke();
    if (y % stepY === 0) tx(g, String(y), xx + 3, H - 5, 11, DIM);
  }
  var nx = X(Date.now()); g.strokeStyle = 'rgba(255,154,61,.6)'; g.setLineDash([3, 4]); g.beginPath(); g.moveTo(nx, 0); g.lineTo(nx, H - 18); g.stroke(); g.setLineDash([]);
  tx(g, 'NOW', nx - 3, 10, 9, O, 'right');
  cats.forEach(function (lane, i) {
    var cy = 6 + lh * i + lh / 2;
    if (!heat) { g.fillStyle = i % 2 ? 'rgba(255,255,255,.015)' : 'rgba(25,211,255,.025)'; g.fillRect(L, 6 + lh * i, W - L, lh); }
    tx(g, lane[1], 6, cy + 4, 11, CAT[lane[2][0]][1]);
    if (heat) return;
    g.strokeStyle = 'rgba(25,211,255,.12)'; g.beginPath(); g.moveTo(L, cy); g.lineTo(W, cy); g.stroke();
    D.events.filter(function (e) { return lane[2].indexOf(e.cat) >= 0 && e.date; }).forEach(function (e) {
      var x = X(t2ms(e.date)); if (x < L - 6 || x > W + 6) return;
      var x2 = e.end ? X(t2ms(e.end)) : x, n = e.files.length, s = Math.min(lh * .38, 3.5 + Math.sqrt(n) * 1.6), col = CAT[e.cat][1];
      if (x2 - x > 3) { g.strokeStyle = col; g.globalAlpha = .4; g.lineWidth = 3; g.beginPath(); g.moveTo(x, cy); g.lineTo(x2, cy); g.stroke(); g.lineWidth = 1; g.globalAlpha = 1; }
      g.save(); g.translate(x, cy); g.rotate(Math.PI / 4); g.fillStyle = col; g.globalAlpha = .85; g.fillRect(-s / 1.4, -s / 1.4, s * 1.41, s * 1.41);
      g.globalAlpha = 1; g.strokeStyle = 'rgba(255,255,255,.6)'; g.strokeRect(-s / 1.4, -s / 1.4, s * 1.41, s * 1.41); g.restore();
      if (e.labs) { g.strokeStyle = O; g.lineWidth = 1.5; g.beginPath(); g.arc(x, cy, s + 4, 0, 7); g.stroke(); g.lineWidth = 1; }
      TL.hits.push({x: x, y: cy, r: s + 5, e: e});
    });
  });
  D.labs.forEach(function (l) { var x = X(t2ms(l.date)); if (x > L && x < W) { g.fillStyle = SEVC[sev(l).lvl]; g.fillRect(x - .5, H - 20, 1.5, 3); } });
}
function tlEvents() {
  var c = $('cTime');
  c.addEventListener('wheel', function (e) {
    e.preventDefault(); var r = c.getBoundingClientRect(), L = 118, p = Math.max(0, Math.min(1, (e.clientX - r.left - L) / (r.width - L - 8)));
    var at = TL.x0 + p * (TL.x1 - TL.x0), k = e.deltaY > 0 ? 1.18 : 1 / 1.18, span = Math.max(864e5 * 40, Math.min(864e5 * 365 * 40, (TL.x1 - TL.x0) * k));
    TL.x0 = at - p * span; TL.x1 = TL.x0 + span; drawTimeline();
  }, {passive: false});
  c.addEventListener('pointerdown', function (e) { TL.drag = {x: e.clientX, a: TL.x0, b: TL.x1, moved: false}; c.style.cursor = 'grabbing'; });
  window.addEventListener('pointercancel', function () { TL.drag = null; });
  window.addEventListener('pointerup', function (e) { if (!TL.drag) return; var moved = TL.drag.moved; TL.drag = null; c.style.cursor = 'grab'; if (!moved) { var h = hitAt(e); if (h) openEvent(h.e); else if (e.target === c) { var ln = laneAt(e); if (ln) openCat(ln[2], ln[1]); } } });
  window.addEventListener('pointermove', function (e) {
    if (TL.drag) { var r = c.getBoundingClientRect(), dx = e.clientX - TL.drag.x; if (Math.abs(dx) > 3) TL.drag.moved = true;
      var per = (TL.drag.b - TL.drag.a) / (r.width - 126); TL.x0 = TL.drag.a - dx * per; TL.x1 = TL.drag.b - dx * per; drawTimeline(); return; }
    if (e.target !== c) return;
    var h = hitAt(e), ln = !h && laneAt(e);
    if (ln) { showTip(e.clientX, e.clientY, [ln[1], 'CLICK = LIST ALL RECORDS OF THIS TYPE']); c.style.cursor = 'pointer'; return; }
    if (h) { var ev = h.e; showTip(e.clientX, e.clientY, [ev.title, fmtD(ev.date) + (ev.end && ev.end !== ev.date ? ' - ' + fmtD(ev.end) : ''), ev.files.length + ' FILE(S)' + (ev.labs ? ' // ' + ev.labs + ' LAB VALUES' : ''), 'CLICK TO OPEN']); c.style.cursor = 'pointer'; }
    else { hideTip(); c.style.cursor = 'grab'; }
  });
  c.addEventListener('mouseleave', hideTip);
}
function openCatSummary(k) {
  var name = (CAT[k] || [k])[0], all = D.files.filter(function (x) { return !x.dup; }), fl = all.filter(function (x) { return x.cat === k; });
  var b = drawer(name + ' // SUMMARY & ANALYSIS', fl.length + ' FILE(S)', function () { openCatSummary(k); });
  var dated = fl.filter(function (x) { return /^\d{4}/.test(x.date || ''); }).sort(function (a, c) { return a.date < c.date ? -1 : 1; });
  var first = dated[0], last = dated[dated.length - 1], yc = {}, ext = {}, fol = {}, bytes = 0;
  fl.forEach(function (x) { var y = (x.date || '').slice(0, 4); if (/^\d{4}$/.test(y)) yc[y] = (yc[y] || 0) + 1; ext[x.ext] = (ext[x.ext] || 0) + 1; bytes += x.size || 0; var f1 = (x.rel || '').split(/[\\/]/)[0]; if (f1) fol[f1] = (fol[f1] || 0) + 1; });
  var ys = Object.keys(yc).sort(), peak = ys.sort(function (a, c) { return yc[c] - yc[a]; })[0]; ys.sort();
  fitModal(b, 'sm');
  var span = first ? (last.date.slice(0, 4) === first.date.slice(0, 4) ? first.date.slice(0, 4) : first.date.slice(0, 4) + '-' + last.date.slice(0, 4)) : '-', ya0 = last ? fyAgo(last.date) : null;
  kpis(b, [['FILES', fl.length, ccol(k)], ['OF ARCHIVE', Math.round(fl.length / Math.max(1, all.length) * 100) + ' %'], ['YEARS', span], ['NEWEST', ya0 == null ? '-' : ya0 < 1 ? Math.max(1, Math.round(ya0 * 12)) + ' MO AGO' : ya0.toFixed(1) + ' Y AGO', ya0 > 2 ? O : G]]);
  b.appendChild(el('div', 'sec', 'WHAT STANDS OUT'));
  var an = [];
  if (ys.length > 1) { var gaps = []; for (var y = +ys[0]; y <= +ys[ys.length - 1]; y++) if (!yc[y]) gaps.push(y); if (gaps.length) an.push('No records in: ' + gaps.join(', ') + '. Gaps can mean a missing upload or no visit.'); else an.push('Records exist in every year of the span: good coverage.'); }
  if (last && fyAgo(last.date) > 2) an.push('Newest record is over 2 years old. Check if a follow-up is due (see FUTURE DIAGNOSTIC).');
  if (k === 'lab') { var lat = latestPerKey(), ks = Object.keys(lat), bad = ks.filter(function (x) { return sev(lat[x]).lvl >= 2; }); an.push(ks.length + ' markers tracked; ' + bad.length + ' currently moderate or severe' + (bad.length ? ': ' + bad.slice(0, 8).map(function (x) { return mLabel ? mLabel(x) : x; }).join(', ') + (bad.length > 8 ? ' ...' : '') : '') + '.'); }
  if (k === 'invoice') { var tot = (D.costs || []).reduce(function (s, c) { return s + (c.amount || 0); }, 0); if (tot) an.push('Total cost on file: ' + eur(tot) + ' over ' + (D.costs || []).length + ' item(s).'); }
  var ek = Object.keys(ext).sort(function (a, c) { return ext[c] - ext[a]; }); an.push('Formats: ' + ek.map(function (e) { return e.toUpperCase() + ' ' + ext[e]; }).join(', ') + '.');
  var fk = Object.keys(fol).sort(function (a, c) { return fol[c] - fol[a]; }).slice(0, 4); if (fk.length) an.push('Main folders: ' + fk.map(function (e) { return e + ' (' + fol[e] + ')'; }).join(', ') + '.');
  an.forEach(function (t) { pt(b, t, /No records in|over 2 years|moderate or severe/.test(t) ? O : null); });
  var mx = Math.max.apply(null, ys.map(function (y) { return yc[y]; }).concat([1]));
  if (ys.length) { b.appendChild(el('div', 'sec', 'FILES PER YEAR')); ys.forEach(function (y) { var r = el('div', 'fm', y + '  ' + '█'.repeat(Math.max(1, Math.round(yc[y] / mx * 24))) + '  ' + yc[y]); r.style.color = ccol(k); r.style.fontFamily = 'monospace'; b.appendChild(r); }); }
  var bt = el('div', 'btns'), ob = el('button', '', 'SHOW ALL ' + fl.length + ' FILES'); ob.onclick = function () { openCat([k], name); }; bt.appendChild(ob); b.appendChild(bt);
}
function openCat(cats, title) {
  var fl = D.files.filter(function (x) { return !x.dup && cats.indexOf(x.cat) >= 0; }).sort(function (a, b) { return (a.date || '') < (b.date || '') ? 1 : -1; });
  openFiles(title, fl, 'ALL RECORDS OF THIS TYPE // NEWEST FIRST');
}
function laneAt(e) { var c = $('cTime'), r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; if (x >= 118) return null;
  var cats = lanes(), lh = (r.height - 22) / Math.max(1, cats.length), i = Math.floor((y - 6) / lh); return i >= 0 && i < cats.length ? cats[i] : null; }
function hitAt(e) { var r = $('cTime').getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, best = null, bd = 1e9;
  TL.hits.forEach(function (h) { var d = Math.hypot(h.x - x, h.y - y); if (d < h.r && d < bd) { bd = d; best = h; } }); return best; }

/* ---- biometric core */
var coreAnim = null, CORE = null;
function sysStatus() {
  var lat = latestPerKey();
  return SYS.map(function (s) {
    var vals = s[1].map(function (k) { return lat[k]; }).filter(Boolean), worst = 0, ok = 0, last = '';
    vals.forEach(function (l) { var v = sev(l); worst = Math.max(worst, v.lvl); if (!v.lvl) ok++; if (l.date > last) last = l.date; });
    return {name: s[0], keys: s[1], n: vals.length, ok: ok, worst: worst, last: last, score: vals.length ? ok / vals.length : null};
  });
}
function renderCore() {
  var p = D.person || {}, a = age(p.dob), act = D.activity || {}, wt = p.weight || (act.weight || []).slice(-1)[0], lat = latestPerKey(), bp = lat.bp;
  var h = p.height_m, bmi = (wt && h) ? wt[1] / (h * h) : null;
  CORE = {sys: sysStatus()};
  var all = Object.keys(lat).map(function (k) { return sev(lat[k]); }); CORE.ok = all.filter(function (x) { return !x.lvl; }).length; CORE.tot = Math.max(1, all.length);
  var rows = [];
  function row(k, v, vd, lvl) { rows.push([k, v, vd, lvl]); }
  if (a != null) row('AGE', a + ' Y', a >= 50 ? 'Yearly checkup, PSA talk, bowel screening' : '', -1);
  if (bmi) row('BMI', bmi.toFixed(1) + ' (' + wt[0].slice(0, 4) + ')', bmi < 18.5 ? 'Underweight' : bmi < 25 ? 'Normal weight' : bmi < 30 ? 'Slightly overweight (25-30)' : 'Obese (30+)', bmi < 18.5 ? 2 : bmi < 25 ? 0 : bmi < 30 ? 1 : 2);
  if (wt) row('WEIGHT', wt[1].toFixed(1) + ' KG', yearsAgo(wt[0]) > 2 ? 'Old value (' + wt[0].slice(0, 4) + ') - weigh again' : 'Set ' + fmtD(wt[0]) + (h ? ' // healthy range ' + Math.round(18.5 * h * h) + '-' + Math.round(24.9 * h * h) + ' kg' : ''), yearsAgo(wt[0]) > 2 ? 1 : -1);
  if (bp) { var s = bp.value, d = bp.value2, cls = s < 120 && d < 80 ? ['Optimal', 0] : s < 130 && d < 85 ? ['Normal', 0] : s < 140 && d < 90 ? ['High-normal (ESC)', 1] : ['High', 2];
    row('BLOOD PR.', s + '/' + d + ' (' + bp.date.slice(0, 4) + ')', cls[0] + (D.diagnoses.some(function (x) { return /^I10/.test(x.code); }) ? ' // hypertension diagnosed later' : ''), cls[1]); }
  var hr = act.hr || []; if (hr.length) { var av = hr.reduce(function (q, x) { return q + x[1]; }, 0) / hr.length; row('HEART RATE', Math.round(av) + ' BPM', 'Avg Apple Watch (' + hr[0][0].slice(0, 4) + ')', av > 100 ? 2 : 0); }
  var st = act.steps || []; if (st.length) { var as = st.reduce(function (q, x) { return q + x[1]; }, 0) / st.length;
    row('STEPS/DAY', Math.round(as) + ' (' + st[0][0].slice(0, 4) + ')', as < 5000 ? 'Low activity (<5,000)' : as < 7500 ? 'Somewhat active' : as < 10000 ? 'Active' : 'Very active', as < 5000 ? 1 : 0); }
  var sl = act.sleep_h || []; if (sl.length) { var ah = sl.reduce(function (q, x) { return q + x[1]; }, 0) / sl.length; row('SLEEP', ah.toFixed(1) + ' H', ah < 6 ? 'Short sleep' : ah <= 9 ? 'Healthy range (7-9 h)' : 'Long', ah < 6 ? 2 : ah < 7 ? 1 : 0); }
  var lastLab = D.labs.map(function (l) { return l.date; }).sort().slice(-1)[0];
  if (lastLab) { var ya = yearsAgo(lastLab); row('LAST LAB', fmtD(lastLab), ya > 2 ? 'Over 2 years ago - checkup due?' : ya > 1 ? 'Over 1 year ago' : 'Recent', ya > 2 ? 2 : ya > 1 ? 1 : 0); }
  var fer = lat.ferritin, ts = lat.tsat;
  if (fer && ts) row('IRON LOAD', fmtV(fer.value) + ' / ' + fmtV(ts.value) + '%', fer.value > 300 && ts.value > 45 ? 'Ferritin + saturation high: ask doctor' : fer.value > 300 ? 'Ferritin high, saturation OK (' + fer.date.slice(0, 4) + ')' : 'OK', fer.value > 300 && ts.value > 45 ? 3 : fer.value > 300 ? 1 : 0);
  var cl = clear($('coreList'));
  rows.forEach(function (r) { var dv = el('div', 'cr'); dv.appendChild(el('span', 'k', r[0])); dv.appendChild(el('span', 'v', r[1]));
    var vd = el('span', 'vd', r[3] >= 0 ? (r[3] ? '▲ ' : '✓ ') + r[2] : r[2]); vd.style.color = r[3] >= 0 ? SEVC[r[3]] : DIM; dv.appendChild(vd); cl.appendChild(dv); });
  if (!coreAnim) { coreAnim = true; requestAnimationFrame(coreLoop); }
}
var CHITS = [];
function coreLoop() {
  if (!D || $('app').hidden || !CORE) { coreAnim = null; return; }
  var c = $('cCore'), f = fitCanvas(c), g = f.g, W = f.w, H = f.h, t = performance.now() / 1000, cx = W / 2, cy = (H - 16) / 2, Rr = Math.max(40, Math.min(W * .28, (H - 52) / 2 / 1.3)), sys = CORE.sys, n = sys.length;
  g.clearRect(0, 0, W, H); CHITS = [];
  if (opt('pCore') === 'RADAR') {
    for (var k = 1; k <= 4; k++) { g.strokeStyle = 'rgba(25,211,255,' + (k === 4 ? .4 : .12) + ')'; g.beginPath();
      for (var i = 0; i <= n; i++) { var a = -Math.PI / 2 + i * Math.PI * 2 / n, rr = Rr * k / 4; if (i) g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); else g.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } g.stroke(); }
    g.beginPath();
    sys.forEach(function (s, i) { var a = -Math.PI / 2 + i * Math.PI * 2 / n, v = s.score == null ? 0 : s.score, rr = Rr * (.15 + .85 * v); if (i) g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); else g.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); });
    g.closePath(); g.fillStyle = 'rgba(60,190,235,.22)'; g.fill(); g.strokeStyle = C; g.lineWidth = 2; g.stroke(); g.lineWidth = 1;
    sys.forEach(function (s, i) { var a = -Math.PI / 2 + i * Math.PI * 2 / n, v = s.score == null ? 0 : s.score, rr = Rr * (.15 + .85 * v), col = s.n ? SEVC[s.worst] : '#456';
      g.fillStyle = col; g.beginPath(); g.arc(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, 4, 0, 7); g.fill();
      var lx = cx + Math.cos(a) * (Rr + 14), ly = cy + Math.sin(a) * (Rr + 14);
      tx(g, s.name, lx, ly + 4, 10, s.n ? col : DIM, Math.cos(a) > .3 ? 'left' : Math.cos(a) < -.3 ? 'right' : 'center'); CHITS.push({x: lx, y: ly, s: s}); });
  } else {
    var gap = .05;
    sys.forEach(function (s, i) {
      var a0 = -Math.PI / 2 + i * Math.PI * 2 / n + gap, a1 = a0 + Math.PI * 2 / n - 2 * gap, col = s.n ? SEVC[s.worst] : 'rgba(80,110,130,.5)';
      g.lineWidth = Rr * .16; g.strokeStyle = col; g.globalAlpha = s.n ? .9 : .5; g.beginPath(); g.arc(cx, cy, Rr, a0, a1); g.stroke();
      if (s.n && s.worst === 3) { g.globalAlpha = .25 + .25 * Math.sin(t * 4); g.lineWidth = Rr * .28; g.beginPath(); g.arc(cx, cy, Rr, a0, a1); g.stroke(); }
      g.globalAlpha = 1; g.lineWidth = 1;
      var am = (a0 + a1) / 2, lx = cx + Math.cos(am) * (Rr * 1.2), ly = cy + Math.sin(am) * (Rr * 1.2);
      tx(g, s.name, lx, ly + 3, 10, s.n ? col : DIM, Math.cos(am) > .3 ? 'left' : Math.cos(am) < -.3 ? 'right' : 'center');
      CHITS.push({x: lx, y: ly, s: s});
    });
    for (var q = 0; q < 3; q++) { var rq = Rr * (.72 - q * .14), sp = (q % 2 ? -1 : 1) * (.25 + q * .2); g.strokeStyle = q === 1 ? 'rgba(255,154,61,.55)' : 'rgba(60,190,235,.55)';
      for (var s2 = 0; s2 < 5 + q; s2++) { var b0 = t * sp + s2 * Math.PI * 2 / (5 + q); g.beginPath(); g.arc(cx, cy, rq, b0, b0 + .7); g.stroke(); } }
  }
  var pulse = .5 + .5 * Math.sin(t * 2.4), gr = g.createRadialGradient(cx, cy, 0, cx, cy, Rr * .42);
  gr.addColorStop(0, 'rgba(190,240,255,' + (.25 + .2 * pulse) + ')'); gr.addColorStop(1, 'rgba(60,190,235,0)'); g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, Rr * .42, 0, 7); g.fill();
  tx(g, Math.round(CORE.ok / CORE.tot * 100) + '%', cx, cy + 4, Math.max(14, Rr * .3), '#e6f7ff', 'center');
  tx(g, 'LATEST VALUES OK', cx, cy + Rr * .22 + 6, 9, DIM, 'center');
  var bad = CORE.sys.filter(function (s) { return s.worst >= 2; }).length;
  tx(g, bad ? bad + ' BODY SYSTEM(S) NEED ATTENTION' : 'NO SYSTEM ABOVE MILD', cx, H - 3, 10, bad ? O : G, 'center');
  setTimeout(function () { requestAnimationFrame(coreLoop); }, 40);
}
function coreHit(e) { var c = $('cCore'), r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, best = null, bd = 36;
  CHITS.forEach(function (h) { var d = Math.hypot(h.x - x, h.y - y); if (d < bd) { bd = d; best = h; } }); return best; }
function coreEvents() {
  var c = $('cCore');
  c.addEventListener('mousemove', function (e) { var h = coreHit(e);
    if (h) { var s = h.s; showTip(e.clientX, e.clientY, [s.name, s.n ? s.ok + ' OF ' + s.n + ' LATEST VALUES IN RANGE' : 'NO DATA', s.n ? 'WORST: ' + SEVN[s.worst] : '', s.last ? 'LAST TESTED ' + fmtD(s.last) : '', s.n ? 'CLICK = SHOW IN LAB TRENDS' : '']); c.style.cursor = s.n ? 'pointer' : ''; }
    else { hideTip(); c.style.cursor = ''; } });
  c.addEventListener('mouseleave', hideTip);
  c.addEventListener('click', function (e) { var h = coreHit(e); if (!h || !h.s.n) return;
    var keys = h.s.keys.filter(function (k) { return series(k).length; }); OV = keys; SEL = keys[0]; setOpt('pLab', keys.length > 1 ? 'OVERLAY' : 'SINGLE'); renderMarkers(); });
}

/* ---- lab trends */
function keysWithData() { var k = {}; D.labs.forEach(function (l) { k[l.key] = (k[l.key] || 0) + 1; }); return k; }
function relatedFor(k) { for (var i = 0; i < RELATED.length; i++) if (RELATED[i][1].indexOf(k) >= 0) return RELATED[i]; return ['RELATED', [k]]; }
function ovColor(k) { return PAL[Math.max(0, (OV || []).indexOf(k)) % PAL.length]; }
var GORDER = ['Vitamins & iron', 'Tumour markers', 'Liver & kidney', 'Lipids', 'Metabolic', 'Hormones', 'Blood count', 'Proteins', 'Vitals', 'ECG', 'Screening', 'Urine'];
function renderMarkers() {
  var keys = keysWithData(), mode = opt('pLab');
  if (!SEL || !keys[SEL]) SEL = ['ferritin', 'psa', 'vitd', 'ggt', 'chol', 'glucose'].filter(function (k) { return keys[k] > 1; })[0] || Object.keys(keys)[0];
  if (!OV || !OV.length) OV = relatedFor(SEL)[1].filter(function (k) { return keys[k]; });
  var groups = {}; Object.keys(keys).forEach(function (k) { var gname = mGroup(k); (groups[gname] = groups[gname] || []).push(k); });
  var ml = clear($('mList'));
  if (mode === 'OVERLAY') ml.appendChild(el('div', 'hint', 'CLICK MARKERS TO ADD / REMOVE (MAX 8)'));
  Object.keys(groups).sort(function (a, b) { return (GORDER.indexOf(a) + 99) % 99 - (GORDER.indexOf(b) + 99) % 99; }).forEach(function (gname) {
    ml.appendChild(el('div', 'grp', gname.toUpperCase()));
    groups[gname].sort(function (a, b) { var sa = series(a), sb = series(b); return sev(sb[sb.length - 1]).lvl - sev(sa[sa.length - 1]).lvl || keys[b] - keys[a]; }).forEach(function (k) {
      var s = series(k), last = s[s.length - 1], sv = sev(last), inOv = OV.indexOf(k) >= 0;
      var r = el('div', 'm' + ((mode === 'OVERLAY' ? inOv : k === SEL) ? ' sel' : ''));
      var dt = el('span', 'dot'); dt.style.background = mode === 'OVERLAY' ? (inOv ? ovColor(k) : 'transparent') : SEVC[sv.lvl]; r.appendChild(dt);
      r.appendChild(el('span', 'n', mLabel(k)));
      var tr = ''; if (s.length > 1) { var d = last.value - s[s.length - 2].value; tr = Math.abs(d) < 1e-9 ? ' →' : d > 0 ? ' ↑' : ' ↓'; }
      var v = el('span', 'v', (k === 'bp' ? last.value + '/' + last.value2 : fmtV(last.value)) + tr); if (sv.lvl) v.style.color = SEVC[sv.lvl]; r.appendChild(v);
      r.appendChild(el('span', 'ct', '×' + s.length));
      r.onclick = function () {
        if (opt('pLab') === 'OVERLAY') { var i = OV.indexOf(k); if (i >= 0) { if (OV.length > 1) OV.splice(i, 1); } else if (OV.length < 8) OV.push(k); }
        else { SEL = k; OV = relatedFor(k)[1].filter(function (q) { return keys[q]; }); if (opt('pLab') === 'DRIFT') setOpt('pLab', 'SINGLE'); }
        renderMarkers(); };
      ml.appendChild(r);
    });
  });
  if (mode === 'OVERLAY') drawOverlay(); else if (mode === 'DRIFT') drawDrift(); else drawLab();
}
var LABHITS = [], HITBUF = [];
function chartBase(c) { var f = fitCanvas(c); f.g.clearRect(0, 0, f.w, f.h); LABHITS = HITBUF = []; return f; }
function para(box, lbl, txt) { if (!txt) return; var p = el('p'); p.appendChild(el('b', '', lbl + ' ')); p.appendChild(document.createTextNode(txt)); box.appendChild(p); }
function link(box, url) { if (!url) return; var p = el('p'); var a = el('a', '', 'READ MORE (MEDLINEPLUS / SOURCE) ↗'); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; p.appendChild(a); box.appendChild(p); }
function yearAxis(g, t0, t1, X, H, T, B, L) { var ya = new Date(t0).getFullYear(), yz = new Date(t1).getFullYear(), stp = Math.max(1, Math.ceil((yz - ya) / 8));
  for (var yy = ya; yy <= yz; yy += stp) { var xx = X(Date.UTC(yy, 0, 1)); if (xx > L) { tx(g, String(yy), xx, H - 5, 10, DIM, 'center'); g.strokeStyle = 'rgba(25,211,255,.06)'; g.beginPath(); g.moveTo(xx, T); g.lineTo(xx, H - B); g.stroke(); } } }
function dot(g, x, y, l, col, label) {
  g.beginPath(); g.arc(x, y, 4.5, 0, 7);
  if (l.how === 'ocr') { g.fillStyle = '#02060b'; g.fill(); g.strokeStyle = col; g.lineWidth = 2; g.stroke(); g.lineWidth = 1; } else { g.fillStyle = col; g.fill(); }
  if (sev(l).lvl >= 2) { g.strokeStyle = SEVC[sev(l).lvl]; g.beginPath(); g.arc(x, y, 8, 0, 7); g.stroke(); }
  if (label) tx(g, fmtV(l.value), x, y - 9, 10, '#e6f7ff', 'center');
  HITBUF.push({x: x, y: y, l: l});
}
function chartMarker(c, k) {
  var s = series(k), b = band(k, s);
  var f = chartBase(c), g = f.g, W = f.w, H = f.h, L = 46, T = 10, B = 20;
  var ts = s.map(function (l) { return t2ms(l.date); }), vs = s.map(function (l) { return l.value; });
  var t0 = Math.min.apply(0, ts), t1 = Math.max.apply(0, ts); if (t1 - t0 < 864e5 * 60) { t0 -= 864e5 * 200; t1 += 864e5 * 200; } var pad = (t1 - t0) * .06; t0 -= pad; t1 += pad;
  var lo = Math.min.apply(0, vs), hi = Math.max.apply(0, vs);
  if (b) { if (b.lo != null) lo = Math.min(lo, b.lo); if (b.hi != null) hi = Math.max(hi, b.hi); }
  if (hi - lo < 1e-9) { hi += Math.abs(hi) * .2 + 1; lo -= Math.abs(lo) * .2 + 1; }
  var vp = (hi - lo) * .15; lo = Math.max(0, lo - vp); hi += vp;
  var X = function (t) { return L + (t - t0) / (t1 - t0) * (W - L - 10); }, Yv = function (v) { return T + (1 - (v - lo) / (hi - lo)) * (H - T - B); };
  if (b) {
    var yt = b.hi != null ? Yv(b.hi) : T, yb = b.lo != null ? Yv(b.lo) : H - B;
    g.fillStyle = 'rgba(255,77,77,.07)'; g.fillRect(L, T, W - L - 10, yt - T); g.fillRect(L, yb, W - L - 10, H - B - yb);
    g.fillStyle = 'rgba(143,230,184,.10)'; g.fillRect(L, yt, W - L - 10, yb - yt);
    g.strokeStyle = 'rgba(143,230,184,.5)'; g.setLineDash(b.src.indexOf('TYPICAL') === 0 ? [4, 4] : []);
    if (b.hi != null) { g.beginPath(); g.moveTo(L, yt); g.lineTo(W - 10, yt); g.stroke(); tx(g, 'HIGH ' + fmtV(b.hi), W - 12, yt - 3, 9.5, G, 'right'); }
    if (b.lo != null) { g.beginPath(); g.moveTo(L, yb); g.lineTo(W - 10, yb); g.stroke(); tx(g, 'LOW ' + fmtV(b.lo), W - 12, yb + 11, 9.5, G, 'right'); }
    g.setLineDash([]);
  }
  for (var i = 0; i <= 4; i++) { var v = lo + (hi - lo) * i / 4, y = Yv(v); g.strokeStyle = 'rgba(25,211,255,.08)'; g.beginPath(); g.moveTo(L, y); g.lineTo(W - 10, y); g.stroke(); tx(g, fmtV(v), L - 5, y + 3, 10, DIM, 'right'); }
  yearAxis(g, t0, t1, X, H, T, B, L);
  g.strokeStyle = C; g.lineWidth = 2; g.shadowColor = C; g.shadowBlur = 6; g.beginPath();
  s.forEach(function (l, i) { var x = X(ts[i]), y = Yv(l.value); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke(); g.shadowBlur = 0; g.lineWidth = 1;
  if (k === 'bp') { g.strokeStyle = 'rgba(127,220,255,.6)'; g.beginPath(); s.forEach(function (l, i) { var x = X(ts[i]), y = Yv(l.value2); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke(); }
  s.forEach(function (l, i) { dot(g, X(ts[i]), Yv(l.value), l, SEVC[sev(l, b).lvl], s.length <= 12); });
  return HITBUF;
}
function drawLab() {
  var k = SEL; if (!k) return;
  var s = series(k), b = band(k, s), last = s[s.length - 1], sv = sev(last, b), kb = KB[k] || {};
  var hd = clear($('mHead'));
  hd.appendChild(el('span', 't', mLabel(k).toUpperCase()));
  var big = el('span', 'big', (k === 'bp' ? last.value + '/' + last.value2 : fmtV(last.value)) + ' ' + (last.unit || '')); if (sv.lvl) big.style.color = SEVC[sv.lvl]; hd.appendChild(big);
  hd.appendChild(el('span', 'rng', 'LATEST ' + fmtD(last.date) + ' // ' + SEVN[sv.lvl] + (b ? ' // ' + b.src + ': ' + (b.lo != null ? fmtV(b.lo) : '') + (b.lo != null && b.hi != null ? '-' : b.hi != null ? '<' : '+') + (b.hi != null ? fmtV(b.hi) : '') : '')));
  chartMarker($('cLab'), k); LABHITS = HITBUF;
  var info = clear($('mInfo'));
  para(info, 'WHAT IT IS //', kb.what); para(info, 'HIGH //', kb.high); para(info, 'LOW //', kb.low); para(info, 'NOTE //', kb.tip);
  if (s.some(function (l) { return l.how === 'ocr'; })) para(info, 'OCR //', 'Hollow dots were read from photos by OCR. Click a dot and check the original.');
  link(info, kb.url); if (!kb.what) para(info, 'INFO //', 'No background text for this marker yet. Your lab\'s own range is used for the green band.');
}
function drawOverlay() {
  var keys = OV.filter(function (k) { return series(k).length; }), hd = clear($('mHead'));
  hd.appendChild(el('span', 't', 'OVERLAY // ' + relatedFor(keys[0] || SEL)[0]));
  keys.forEach(function (k) { var lg = el('span', 'lg'), i = el('i'); i.style.background = ovColor(k); lg.appendChild(i); lg.appendChild(document.createTextNode(mLabel(k)));
    lg.style.opacity = OVOFF[k] ? .35 : 1; lg.title = 'Click to hide / show'; lg.onclick = function () { OVOFF[k] = !OVOFF[k]; drawOverlay(); }; hd.appendChild(lg); });
  var f = chartBase($('cLab')), g = f.g, W = f.w, H = f.h, L = 46, T = 12, B = 20, all = [];
  keys.forEach(function (k) { var b = band(k); series(k).forEach(function (l) { var n = norm(l, b); if (n != null) all.push({k: k, l: l, n: n}); }); });
  if (!all.length) { tx(g, 'NO REFERENCE RANGES TO COMPARE', W / 2, H / 2, 12, DIM, 'center'); return; }
  var tsa = all.map(function (a) { return t2ms(a.l.date); }), t0 = Math.min.apply(0, tsa), t1 = Math.max.apply(0, tsa);
  if (t1 - t0 < 864e5 * 60) { t0 -= 864e5 * 200; t1 += 864e5 * 200; } var pad = (t1 - t0) * .06; t0 -= pad; t1 += pad;
  var ns = all.map(function (a) { return a.n; }), lo = Math.min(-30, Math.min.apply(0, ns) - 10), hi = Math.max(130, Math.max.apply(0, ns) + 10);
  var X = function (t) { return L + (t - t0) / (t1 - t0) * (W - L - 10); }, Yv = function (v) { return T + (1 - (v - lo) / (hi - lo)) * (H - T - B); };
  g.fillStyle = 'rgba(255,77,77,.07)'; g.fillRect(L, T, W - L - 10, Yv(100) - T); g.fillRect(L, Yv(0), W - L - 10, H - B - Yv(0));
  g.fillStyle = 'rgba(143,230,184,.10)'; g.fillRect(L, Yv(100), W - L - 10, Yv(0) - Yv(100));
  g.strokeStyle = 'rgba(143,230,184,.5)'; [0, 100].forEach(function (v) { g.beginPath(); g.moveTo(L, Yv(v)); g.lineTo(W - 10, Yv(v)); g.stroke(); });
  tx(g, 'UPPER LIMIT', W - 12, Yv(100) - 3, 9.5, G, 'right'); tx(g, 'LOWER LIMIT', W - 12, Yv(0) + 11, 9.5, G, 'right');
  [0, 50, 100].forEach(function (v) { tx(g, v + '%', L - 5, Yv(v) + 3, 9.5, DIM, 'right'); });
  yearAxis(g, t0, t1, X, H, T, B, L);
  keys.forEach(function (k) { if (OVOFF[k]) return; var pts = all.filter(function (a) { return a.k === k; }).sort(function (a, b) { return a.l.date < b.l.date ? -1 : 1; }), col = ovColor(k);
    g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); pts.forEach(function (p, i) { var x = X(t2ms(p.l.date)), y = Yv(p.n); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke(); g.lineWidth = 1;
    pts.forEach(function (p) { dot(g, X(t2ms(p.l.date)), Yv(p.n), p.l, col, false); }); });
  var info = clear($('mInfo'));
  para(info, 'HOW TO READ //', 'Each marker is shown as % of its own normal range: 0% = lower limit, 100% = upper limit. Inside the green band = normal. So values with different units fit on one chart.');
  if (/ferritin|tsat/.test(keys.join())) para(info, 'IRON //', (KB.ferritin || {}).tip);
}
var DRIFTHITS = [];
/* DRIFT: every marker as one row on a "% of normal range" scale. Green band = normal. Trail = last 8 tests, big dot = latest, arrow = direction of change. Red first. */
function drawDrift() {
  var hd = clear($('mHead')); hd.appendChild(el('span', 't', 'DRIFT // WHERE EVERY VALUE SITS IN ITS NORMAL RANGE'));
  hd.appendChild(el('span', 'rng', 'GREEN BAND = NORMAL // TRAIL = LAST 8 TESTS // ARROW = DIRECTION // RED FIRST'));
  var f = chartBase($('cLab')), g = f.g, W = f.w, H = f.h; DRIFTHITS = [];
  var rows = [];
  Object.keys(keysWithData()).forEach(function (k) {
    var s = series(k), b = band(k, s); if (!b) return;
    var pts = s.map(function (l) { return {l: l, n: norm(l, b)}; }).filter(function (p) { return p.n != null && isFinite(p.n); }); if (!pts.length) return;
    var last = pts[pts.length - 1]; rows.push({k: k, pts: pts.slice(-8), last: last, sv: sev(last.l, b), cnt: s.length});
  });
  rows.sort(function (a, b) { return b.sv.lvl - a.sv.lvl || Math.abs(b.last.n - 50) - Math.abs(a.last.n - 50); });
  var T = 24, B = 8, L = Math.min(170, W * .3), R = 70, total = rows.length, maxR = Math.max(1, Math.floor((H - T - B) / 10)), more = Math.max(0, total - maxR);
  rows = rows.slice(0, maxR);
  var rh = Math.max(10, Math.min(30, (H - T - B) / Math.max(1, rows.length))), PW = W - L - R;
  var X = function (n) { return L + (Math.max(-50, Math.min(150, n)) + 50) / 200 * PW; };
  g.fillStyle = 'rgba(255,77,77,.06)'; g.fillRect(X(-50), T - 4, X(0) - X(-50), rows.length * rh + 6); g.fillRect(X(100), T - 4, X(150) - X(100), rows.length * rh + 6);
  g.fillStyle = 'rgba(143,230,184,.11)'; g.fillRect(X(0), T - 4, X(100) - X(0), rows.length * rh + 6);
  g.strokeStyle = 'rgba(143,230,184,.55)'; [0, 100].forEach(function (v) { g.beginPath(); g.moveTo(X(v) + .5, T - 4); g.lineTo(X(v) + .5, T + rows.length * rh + 2); g.stroke(); });
  tx(g, 'TOO LOW', X(-25), 11, 9.5, '#ff4d4d', 'center'); tx(g, 'NORMAL', X(50), 11, 9.5, G, 'center'); tx(g, 'TOO HIGH', X(125), 11, 9.5, '#ff4d4d', 'center');
  var fs = Math.max(8, Math.min(11.5, rh - 2));
  rows.forEach(function (r, i) {
    var y = T + i * rh, cy = y + rh / 2, col = SEVC[r.sv.lvl];
    if (i % 2) { g.fillStyle = 'rgba(255,255,255,.02)'; g.fillRect(0, y, W, rh); }
    var nm = mLabel(r.k).replace(/\s*\(.*\)/, ''); tx(g, nm.length > 26 ? nm.slice(0, 25) + '…' : nm, L - 8, cy + fs / 3, fs, r.sv.lvl ? col : DIM, 'right');
    var pts = r.pts;
    if (pts.length > 1) { g.strokeStyle = 'rgba(127,220,255,.28)'; g.lineWidth = 1; g.beginPath(); g.moveTo(X(pts[0].n), cy);
      pts.forEach(function (p, j) { if (j) g.lineTo(X(p.n), cy + ((j % 2) ? -1 : 1) * Math.min(2, rh * .12)); }); g.stroke(); }
    pts.forEach(function (p, j) { if (j === pts.length - 1) return; g.fillStyle = 'rgba(127,220,255,' + (.15 + .5 * (j + 1) / pts.length) + ')'; g.beginPath(); g.arc(X(p.n), cy, 2.2, 0, 7); g.fill(); });
    var lx = X(r.last.n), rr = Math.max(3.2, Math.min(6.5, rh / 3));
    if (pts.length > 1) { var pv = pts[pts.length - 2], dir = r.last.n >= pv.n ? 1 : -1, better = Math.abs(r.last.n - 50) <= Math.abs(pv.n - 50);
      if (Math.abs(r.last.n - pv.n) > 1) { g.fillStyle = better ? G : O; g.beginPath(); g.moveTo(lx + dir * (rr + 7), cy); g.lineTo(lx + dir * (rr + 1), cy - 3.5); g.lineTo(lx + dir * (rr + 1), cy + 3.5); g.closePath(); g.fill(); } }
    g.shadowColor = col; g.shadowBlur = r.sv.lvl ? 10 : 4; g.fillStyle = col; g.beginPath(); g.arc(lx, cy, rr, 0, 7); g.fill(); g.shadowBlur = 0;
    if (r.last.l.how === 'ocr') { g.strokeStyle = '#02060b'; g.lineWidth = 1.5; g.beginPath(); g.arc(lx, cy, rr * .45, 0, 7); g.stroke(); g.lineWidth = 1; }
    if (r.last.n < -50 || r.last.n > 150) tx(g, r.last.n < 0 ? '«' : '»', lx + (r.last.n < 0 ? 10 : -10), cy + 4, 11, col, 'center');
    var d = r.pts.length > 1 ? r.last.l.value - r.pts[r.pts.length - 2].l.value : 0;
    tx(g, fmtV(r.last.l.value) + (d ? (d > 0 ? ' ↑' : ' ↓') : ''), W - 4, cy + fs / 3, fs, r.sv.lvl ? col : '#cfefff', 'right');
    DRIFTHITS.push({k: r.k, y: y, h: rh, r: r});
  });
  if (more) tx(g, '+' + more + ' MORE MARKERS IN THE LIST (SINGLE VIEW)', L, H - 1, 9.5, DIM);
  var info = clear($('mInfo')), bad = rows.filter(function (r) { return r.sv.lvl; }).length;
  para(info, 'HOW TO READ //', bad + ' of ' + total + ' markers are outside their range. The further a dot sits from the green band, the bigger the gap. Faint dots are older tests. A green arrow means the last test moved toward normal, orange means away. Click a row to open its chart.');
}
function driftAt(e, c) { var r = c.getBoundingClientRect(), y = e.clientY - r.top; return DRIFTHITS.filter(function (h) { return y >= h.y && y < h.y + h.h; })[0]; }
function labEvents() {
  var c = $('cLab');
  c.addEventListener('mousemove', function (e) {
    var r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (opt('pLab') === 'DRIFT') { var hh = driftAt(e, c);
      if (hh) { var l = hh.r.last.l; showTip(e.clientX, e.clientY, [mLabel(l.key), fmtV(l.value) + ' ' + l.unit + ' // ' + SEVN[hh.r.sv.lvl], fmtD(l.date) + ' // ' + hh.r.cnt + ' TEST(S)', l.ref ? 'REF ' + l.ref : '', 'CLICK = OPEN CHART']); c.style.cursor = 'pointer'; } else { hideTip(); c.style.cursor = ''; } return; }
    var best = null, bd = 14;
    LABHITS.forEach(function (h) { var d = Math.hypot(h.x - x, h.y - y); if (d < bd) { bd = d; best = h; } });
    if (best) { var lb = best.l, f = fileById(lb.src); c.style.cursor = 'pointer';
      showTip(e.clientX, e.clientY, [mLabel(lb.key) + ': ' + (lb.key === 'bp' ? lb.value + '/' + lb.value2 : fmtV(lb.value)) + ' ' + lb.unit + ' // ' + SEVN[sev(lb).lvl], fmtD(lb.date) + (lb.ref ? ' // REF ' + lb.ref : ''), (lb.orig ? 'ORIGINAL ' + lb.orig + ' // ' : '') + 'READ FROM ' + lb.how.toUpperCase(), f ? f.name : '']); }
    else { hideTip(); c.style.cursor = ''; }
  });
  c.addEventListener('mouseleave', hideTip);
  c.addEventListener('click', function (e) { var r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (opt('pLab') === 'DRIFT') { var hh = driftAt(e, c); if (hh) { SEL = hh.k; OV = null; setOpt('pLab', 'SINGLE'); renderMarkers(); } return; }
    LABHITS.forEach(function (h) { if (Math.hypot(h.x - x, h.y - y) < 12) { var f = fileById(h.l.src); if (f) openFiles(f.name, [f]); } }); });
}

/* ---- attention */
function geneticQuals() { var seen = {}; return D.quals.filter(function (q) { return /^hfe_/.test(q.key) && q.result !== 'found'; }).filter(function (q) { if (seen[q.key]) return false; seen[q.key] = 1; return true; }); }
function renderAlerts() {
  var key = clear($('sevKey'));
  [[3, 'SEVERE'], [2, 'MODERATE'], [1, 'MILD'], [-1, 'GENETIC']].forEach(function (s) { var sp = el('span'), i = el('i'); i.style.background = s[0] < 0 ? '#b9a7ff' : SEVC[s[0]]; sp.appendChild(i); sp.appendChild(document.createTextNode(s[1])); key.appendChild(sp); });
  key.appendChild(el('span', '', '// DIMMED = OLDER THAN 3 Y'));
  var box = clear($('alerts')), mode = opt('pAlert'), items = [];
  if (mode === 'HISTORY') {
    D.labs.forEach(function (l) { var s = sev(l); if (s.lvl) items.push({l: l, s: s}); });
    items.sort(function (a, b) { return a.l.date < b.l.date ? 1 : -1; });
    box.appendChild(el('div', 'sec', 'ALL OUT-OF-RANGE VALUES EVER (' + items.length + ')'));
  } else {
    var lat = latestPerKey(); Object.keys(lat).forEach(function (k) { var s = sev(lat[k]); if (s.lvl) items.push({l: lat[k], s: s}); });
    items.sort(function (a, b) { var fa = yearsAgo(a.l.date) > 3 ? 1 : 0, fb = yearsAgo(b.l.date) > 3 ? 1 : 0; return fa - fb || b.s.lvl - a.s.lvl || (a.l.date < b.l.date ? 1 : -1); });
    box.appendChild(el('div', 'sec', 'LATEST VALUE OUTSIDE RANGE (' + items.length + ') // SORTED BY DANGER'));
  }
  if (!items.length) box.appendChild(el('div', 'it', 'ALL LATEST VALUES IN RANGE'));
  items.forEach(function (x) {
    var l = x.l, b = band(l.key), col = SEVC[x.s.lvl], it = el('div', 'it sev' + (yearsAgo(l.date) > 3 ? ' old' : '')), a = el('div', 'a');
    it.style.setProperty('--sc', col); it.style.background = 'linear-gradient(90deg,' + col + '26,transparent 70%)';
    var lb = el('span', 'lbl', mLabel(l.key)); if (l.how === 'ocr') lb.appendChild(el('span', 'tag ocr', 'OCR'));
    var tg = el('span', 'tag', SEVN[x.s.lvl]); tg.style.color = col; lb.appendChild(tg); a.appendChild(lb);
    a.appendChild(el('span', 'val', (x.s.dir === 'high' ? '▲ ' : x.s.dir === 'low' ? '▼ ' : '◆ ') + (l.key === 'bp' ? l.value + '/' + l.value2 : fmtV(l.value)) + ' ' + l.unit));
    it.appendChild(a);
    var pct = x.s.dev ? ' // ' + Math.round(x.s.dev * 100) + '% ' + (x.s.dir === 'low' ? 'BELOW' : 'ABOVE') + ' LIMIT' : '';
    it.appendChild(el('div', 'sub', fmtD(l.date) + (l.ref ? ' // REF ' + l.ref : b ? ' // TYPICAL ' + (b.lo != null ? fmtV(b.lo) : '') + '-' + (b.hi != null ? fmtV(b.hi) : '') : '') + pct));
    it.onclick = function () { openMarker(l.key); };
    box.appendChild(it);
  });
  var pos = geneticQuals();
  if (pos.length && mode !== 'HISTORY') {
    box.appendChild(el('div', 'sec', 'GENETIC RESULTS'));
    pos.forEach(function (q) { var it = el('div', 'it sev'), a = el('div', 'a'); it.style.setProperty('--sc', '#b9a7ff'); it.style.background = 'linear-gradient(90deg,#b9a7ff26,transparent 70%)';
      a.appendChild(el('span', 'lbl', q.label)); a.appendChild(el('span', 'val', q.result.toUpperCase())); it.appendChild(a);
      it.appendChild(el('div', 'sub', fmtD(q.date) + ' // RAISED IRON RISK: CHECK FERRITIN + SATURATION REGULARLY')); it.onclick = function () { var f = fileById(q.src); if (f) openFiles(f.name, [f]); }; box.appendChild(it); });
  }
}

/* ---- conditions */
function icdGroup(code) { var ch = code.charAt(0); for (var i = 0; i < ICDG.length; i++) if (ICDG[i][0] === ch) return ICDG[i]; return ['?', 'OTHER', '#8aa4b0']; }
function gh(box, name, col, n) { var h = el('div', 'gh'), i = el('i'); i.style.background = col; h.appendChild(i); var t = el('span', '', name); t.style.color = col; h.appendChild(t); if (n != null) h.appendChild(el('span', 'n', n)); box.appendChild(h); }
function openDx(d) {
  var key = (d.code || '').split('.')[0], X = (window.HV_DX || {})[key] || (window.HV_DX || {})[(d.code || '').slice(0, 3)] || null, icd = KB._icd || {}, ex = icd[key] || icd[(d.code || '').slice(0, 3)];
  var b = drawer(d.code + ' // ' + d.text, 'CONDITION // SUMMARY FIRST', function () { openDx(d); });
  fitModal(b, 'sm');
  var wl = ((X && X.labs) || []).filter(function (k) { return latestPerKey()[k]; }).map(function (k) { return sev(latestPerKey()[k]).lvl; }), wv = wl.length ? Math.max.apply(null, wl) : -1;
  kpis(b, [['CODE', d.code], ['RECORDED', fmtD(d.date)], ['RELATED VALUES', wv < 0 ? 'NONE' : SEVN[wv], wv < 0 ? null : SEVC[wv]]]);
  b.appendChild(el('div', 'sec', 'IN SHORT'));
  pt(b, X ? X.sum : d.text + (ex ? ' - ' + ex : ''), O);
  var lat = latestPerKey(), ev = ((X && X.labs) || []).filter(function (k) { return lat[k]; });
  if (ev.length) { b.appendChild(el('div', 'sec', 'RELATED VALUES (LATEST)')); ev.forEach(function (k) { var l = lat[k], s = sev(l), r = el('div', 'fm', mLabel(k) + ': ' + fv(l.value) + (l.value2 != null ? '/' + fv(l.value2) : '') + ' ' + (l.unit || '') + ' // ' + SEVN[s.lvl] + (s.dir ? ' (' + s.dir + ')' : '') + ' // ' + fmtD(l.date)); r.style.color = SEVC[s.lvl]; b.appendChild(r); }); }
  b.appendChild(el('div', 'sec', 'GOOD TO KNOW'));
  if (X) { (X.pts || []).forEach(function (t) { pt(b, t); }); b.appendChild(el('p', 'hint', 'GENERAL INFORMATION, NOT MEDICAL ADVICE. ASK YOUR DOCTOR.')); }
  else pt(b, 'No stored background text for this code. Use the search links.');
  var lw = el('div', 'btns'); ((X && X.links) || []).forEach(function (s) { var a = el('a', '', s[0] + ' ↗'); a.href = s[1]; a.target = '_blank'; a.rel = 'noopener noreferrer'; lw.appendChild(a); });
  var sq = el('a', '', 'WEB SEARCH ↗'); sq.href = 'https://www.google.com/search?q=' + encodeURIComponent(((X && X.q) || d.text) + ' Patienteninformation'); sq.target = '_blank'; sq.rel = 'noopener noreferrer'; lw.appendChild(sq);
  var gb = el('a', '', 'GESUND.BUND.DE ↗'); gb.href = 'https://gesund.bund.de/suche?q=' + encodeURIComponent(d.text); gb.target = '_blank'; gb.rel = 'noopener noreferrer'; lw.appendChild(gb); b.appendChild(lw);
  var lvb = el('div', 'btns'), lvbtn = el('button', '', 'LOAD LIVE INFO (MEDLINEPLUS)'), lvo = el('div', 'live-out'); lvb.appendChild(lvbtn); b.appendChild(lvb); b.appendChild(lvo);
  b.appendChild(el('p', 'hint', 'SENDS ONLY THE PUBLIC CODE ' + (d.code || '') + ' TO MEDLINEPLUS (US GOV). NO NAME, NO DATA.'));
  lvbtn.onclick = function () { lvbtn.disabled = true; lvbtn.textContent = 'LOADING...'; api('/api/medline?code=' + encodeURIComponent(d.code || '')).then(function (r) { return r.json(); }).then(function (j) {
    lvbtn.textContent = 'LIVE INFO'; clear(lvo); var it = j.items || [];
    if (!it.length) { lvo.appendChild(el('p', 'hint', j.error ? 'NO CONNECTION: ' + j.error : 'NOTHING FOUND FOR THIS CODE.')); lvbtn.disabled = false; lvbtn.textContent = 'TRY AGAIN'; return; }
    it.forEach(function (x) { var c = el('div', 'scard'); c.appendChild(el('h4', '', x.title)); c.appendChild(el('p', '', x.summary)); if (x.url && /^https:\/\//.test(x.url)) { var a = el('a', '', 'READ MORE ↗'); a.href = x.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; c.appendChild(a); } lvo.appendChild(c); });
    lvo.appendChild(el('p', 'hint', 'SOURCE: ' + (j.source || 'MEDLINEPLUS') + '. ENGLISH. GENERAL INFORMATION, NOT MEDICAL ADVICE.'));
  }).catch(function () { lvbtn.disabled = false; lvbtn.textContent = 'TRY AGAIN'; lvo.appendChild(el('p', 'hint', 'FAILED. IS THE SERVER RESTARTED?')); }); };
  b.appendChild(el('div', 'sec', 'YOUR SOURCE DOCUMENT'));
  var f = fileById(d.src);
  if (f) { para(b, 'DOCUMENT', f.name + ' (' + fmtD(f.date) + ')'); var bt = el('div', 'btns'), ob = el('button', '', 'SHOW SOURCE DOCUMENT'); ob.onclick = function () { openFiles(f.name, [f]); }; bt.appendChild(ob); b.appendChild(bt); }
  else b.appendChild(el('p', '', 'Source document not found.'));
  var same = D.diagnoses.filter(function (x) { return x !== d && (x.code || '').slice(0, 3) === (d.code || '').slice(0, 3); }); if (same.length) para(b, 'SAME GROUP IN RECORDS:', same.map(function (x) { return x.code + ' ' + fmtD(x.date); }).join(', '));
}
/* ---- conditions: systems board */
var DXS = [['HEART & VESSELS', '#ff4d4d', '♥', /^I/], ['BLOOD & IRON', '#ff9a3d', '◆', /^(E83|D[5-8])/], ['METABOLISM & HORMONES', '#ffd166', '◈', /^E/], ['DIGESTION & LIVER', '#8fe6b8', '◍', /^K|^R1[0-9]/],
  ['LUNGS, NOSE & ALLERGY', '#7fdcff', '≋', /^J|^H1|^T78/], ['BRAIN, SLEEP & MIND', '#b9a7ff', '✦', /^G|^F/], ['BACK, JOINTS & MUSCLES', '#6fb6ff', '⌇', /^M|^S|^T/], ['SKIN', '#e39ad6', '◐', /^L|^D2|^B0|^C4/],
  ['KIDNEY, URINE & PROSTATE', '#c9d66b', '⬡', /^N/], ['HISTORY & OTHER', '#8aa4b0', '○', /./]];
var DXFALL = {I10: ['bp', 'crea', 'egfr'], E78: ['chol', 'ldl', 'hdl', 'trig'], E66: ['glucose', 'hba1c', 'trig'], E11: ['glucose', 'hba1c'], E55: ['vitd'], E83: ['ferritin', 'tsat', 'iron'], K76: ['ggt', 'alt', 'ast'], N40: ['psa']};
function dxSys(code) { for (var i = 0; i < DXS.length; i++) if (DXS[i][3].test(code || '')) return DXS[i]; return DXS[DXS.length - 1]; }
function dxInfo(d) {
  var code = d.code || '', key = code.split('.')[0], X = (window.HV_DX || {})[key] || (window.HV_DX || {})[code.slice(0, 3)] || null, lat = latestPerKey(), ks = ((X && X.labs) || DXFALL[key] || DXFALL[code.slice(0, 3)] || []).filter(function (k) { return lat[k]; });
  var worst = -1, wk = null; ks.forEach(function (k) { var s = sev(lat[k]); if (s.lvl > worst) { worst = s.lvl; wk = k; } });
  var kind = /^Z/.test(code) ? 'HISTORY' : /^R/.test(code) ? 'SYMPTOM' : 'DIAGNOSIS';
  var lvl = worst >= 2 ? 3 : worst === 1 ? 2 : kind === 'DIAGNOSIS' ? 1 : 0;   /* 3 attention, 2 watch, 1 active, 0 note */
  var chip = null; if (wk) { var l = lat[wk], s = sev(l); chip = mLabel(wk) + ' ' + fv(l.value) + (l.value2 != null ? '/' + fv(l.value2) : '') + (s.dir === 'high' ? ' ↑' : s.dir === 'low' ? ' ↓' : '') + ' ' + (l.unit || ''); }
  var sum = X ? X.sum.split('. ')[0].replace(/\.$/, '') : ((KB._icd || {})[key] || '');
  return {X: X, lvl: lvl, kind: kind, chip: chip, wl: worst, sum: sum, name: X ? X.n : d.text};
}
var DXLV = [['NOTE', '#8aa4b0'], ['ACTIVE', '#7fdcff'], ['WATCH', '#ffd166'], ['ATTENTION', '#ff4d4d']];
function dxRow(d, inf, sys, showSys) {
  var r = el('div', 'dxr'), lv = DXLV[inf.lvl]; r.style.setProperty('--dc', lv[1]);
  var h = el('div', 'dxh'); h.appendChild(el('span', 'dxc', d.code)); h.appendChild(el('span', 'dxn', inf.name)); var st = el('span', 'dxs', inf.kind === 'DIAGNOSIS' ? lv[0] : inf.kind); st.style.color = lv[1]; h.appendChild(st); r.appendChild(h);
  if (inf.name.toUpperCase() !== (d.text || '').toUpperCase()) r.appendChild(el('div', 'dxt', d.text));
  if (inf.sum) r.appendChild(el('div', 'dxu', inf.sum));
  var ft = el('div', 'dxf'); if (inf.chip) { var c = el('span', 'dxv', inf.chip); c.style.color = lv[1]; ft.appendChild(c); } if (showSys) { var sc = el('span', 'dxy', sys[2] + ' ' + sys[0]); sc.style.color = sys[1]; ft.appendChild(sc); } if (ft.childNodes.length) r.appendChild(ft);
  r.onclick = function () { openDx(d); }; return r;
}
function dxCards(box, mode, hfe) {
  var seen = {}, items = []; D.diagnoses.forEach(function (d) { var k = d.code + '|' + d.text; if (seen[k]) return; seen[k] = 1; items.push({d: d, inf: dxInfo(d), sys: dxSys(d.code)}); });
  var nAtt = items.filter(function (i) { return i.inf.lvl === 3; }).length, nWat = items.filter(function (i) { return i.inf.lvl === 2; }).length, gen = hfe.length;
  var ks = el('div', 'dxk'); [[items.length, 'CONDITIONS', null], [nAtt, 'ATTENTION', nAtt ? '#ff4d4d' : null], [nWat, 'WATCH', nWat ? '#ffd166' : null], [gen, 'GENETIC', gen ? '#b9a7ff' : null]].forEach(function (k) { var c = el('div', 'dxkc'), v = el('b', '', k[0]); if (k[2]) v.style.color = k[2]; c.appendChild(v); c.appendChild(el('span', '', k[1])); ks.appendChild(c); }); box.appendChild(ks);
  function srt(a, b) { return b.inf.lvl - a.inf.lvl || (a.inf.kind === 'DIAGNOSIS' ? 0 : 1) - (b.inf.kind === 'DIAGNOSIS' ? 0 : 1); }
  if (mode === 'PRIORITY') {
    [[3, 'NEEDS ATTENTION'], [2, 'WORTH WATCHING'], [1, 'ACTIVE, NO ALARM'], [0, 'SYMPTOMS & HISTORY']].forEach(function (g) { var l = items.filter(function (i) { return i.inf.lvl === g[0]; }).sort(srt); if (!l.length) return; gh(box, g[1], DXLV[g[0]][1], l.length);
      var w = el('div', 'dxg1'); l.forEach(function (i) { w.appendChild(dxRow(i.d, i.inf, i.sys, true)); }); box.appendChild(w); });
  } else {
    var by = {}; items.forEach(function (i) { (by[i.sys[0]] = by[i.sys[0]] || {s: i.sys, l: []}).l.push(i); });
    var cards = Object.keys(by).map(function (k) { return by[k]; }); cards.forEach(function (c) { c.l.sort(srt); c.w = c.l[0].inf.lvl; });
    cards.sort(function (a, b) { return b.w - a.w || b.l.length - a.l.length; });
    var gd = el('div', 'dxg'); cards.forEach(function (c) { var cd = el('div', 'dxcard'); cd.style.setProperty('--sc', c.s[1]);
      var h = el('div', 'dxch'), ic = el('span', 'dxi', c.s[2]); h.appendChild(ic); h.appendChild(el('span', 'dxcn', c.s[0])); var n = el('span', 'dxcc', String(c.l.length)); h.appendChild(n); var dot = el('i', 'dxd'); dot.style.background = DXLV[c.w][1]; dot.title = DXLV[c.w][0]; h.appendChild(dot); cd.appendChild(h);
      c.l.forEach(function (i) { cd.appendChild(dxRow(i.d, i.inf, c.s, false)); }); gd.appendChild(cd); });
    if (gen) { var cd = el('div', 'dxcard'); cd.style.setProperty('--sc', '#b9a7ff'); var h = el('div', 'dxch'); h.appendChild(el('span', 'dxi', '⌬')); h.appendChild(el('span', 'dxcn', 'GENETICS')); h.appendChild(el('span', 'dxcc', String(gen))); cd.appendChild(h);
      var r = el('div', 'dxr'); r.style.setProperty('--dc', '#b9a7ff'); var hh = el('div', 'dxh'); hh.appendChild(el('span', 'dxc', 'HFE')); hh.appendChild(el('span', 'dxn', hfe.map(function (q) { return q.label.split(' ')[2]; }).join(' + '))); var st = el('span', 'dxs', hfe[0].result.toUpperCase()); st.style.color = '#b9a7ff'; hh.appendChild(st); r.appendChild(hh);
      if ((KB.hfe || {}).high) r.appendChild(el('div', 'dxu', KB.hfe.high)); link(r, (KB.hfe || {}).url); cd.appendChild(r); gd.appendChild(cd); }
    box.appendChild(gd);
  }
}
function renderDiag() {
  var box = clear($('diag')), icd = KB._icd || {}, mode = opt('pDiag'), groups = {}, order = [];
  D.diagnoses.forEach(function (d) { var g = icdGroup(d.code); if (!groups[g[1]]) { groups[g[1]] = {c: g[2], items: []}; order.push(g[1]); } groups[g[1]].items.push(d); });
  order.sort(function (a, b) { return groups[b].items.length - groups[a].items.length; });
  var hfe = geneticQuals();
  if (mode === 'MAP') {
    var tm = el('div', 'tmap');
    order.forEach(function (gn) { var gg = groups[gn], tb = el('div', 'tb'); tb.style.flex = gg.items.length + ' 1 ' + (90 + gg.items.length * 30) + 'px'; tb.style.borderColor = gg.c; tb.style.background = gg.c + '22';
      var t = el('span', '', gn); t.style.color = gg.c; tb.appendChild(t); tb.appendChild(el('b', '', gg.items.length));
      tb.appendChild(el('span', 'hint', gg.items.map(function (d) { return d.code; }).join(' '))); tb.onclick = function () { setOpt('pDiag', 'SYSTEMS'); renderDiag(); }; tm.appendChild(tb); });
    if (hfe.length) { var tb = el('div', 'tb'); tb.style.flex = '1 1 120px'; tb.style.borderColor = '#b9a7ff'; tb.style.background = '#b9a7ff22'; var t2 = el('span', '', 'GENETICS'); t2.style.color = '#b9a7ff'; tb.appendChild(t2); tb.appendChild(el('b', '', hfe.length)); tb.appendChild(el('span', 'hint', 'HFE')); tm.appendChild(tb); }
    box.appendChild(tm);
  } else { dxCards(box, mode, hfe); }
  var q = {}; D.quals.forEach(function (x) { if (/^hfe_/.test(x.key)) return; if (!q[x.key] || q[x.key].date < x.date) q[x.key] = x; });
  var qk = Object.keys(q);
  if (qk.length) {
    gh(box, 'INFECTION SCREENING (LATEST)', G, qk.length);
    qk.forEach(function (k) { var x = q[k], it2 = el('div', 'it'), a2 = el('div', 'a'), neg = /negativ|no reactiv|no reactor|non/i.test(x.result);
      a2.appendChild(el('span', 'lbl', x.label)); a2.appendChild(el('span', 'val' + (neg ? ' ok' : ''), x.result.toUpperCase())); it2.appendChild(a2);
      it2.appendChild(el('div', 'sub', fmtD(x.date) + ' // ' + D.quals.filter(function (y) { return y.key === k; }).length + ' TEST(S) ON FILE')); box.appendChild(it2); });
  }
}

/* ---- archive */
var ARCHHITS = [], ARCHROWS = [];
function ccol(k) { return (CAT[k] || ['', '#8aa4b0'])[1]; }
function drawArchive() {
  var c = $('cArch'), f = fitCanvas(c), g = f.g, W = f.w, H = f.h, files = D.files.filter(function (x) { return !x.dup; });
  g.clearRect(0, 0, W, H); ARCHHITS = []; ARCHROWS = [];
  var cats = {}, yc = {}; files.forEach(function (x) { cats[x.cat] = (cats[x.cat] || 0) + 1; var y = (x.date || '????').slice(0, 4); (yc[y] = yc[y] || {})[x.cat] = (yc[y][x.cat] || 0) + 1; });
  var keys = Object.keys(cats).sort(function (a, b) { return cats[b] - cats[a]; }), ys = Object.keys(yc).filter(function (y) { return /^\d{4}$/.test(y); }).sort(), tot = files.length;
  {
    var L = 104, T = 14, ch = (H - T - 4) / keys.length, cw = (W - L - 4) / ys.length, mx = 1;
    ys.forEach(function (y) { keys.forEach(function (k) { mx = Math.max(mx, yc[y][k] || 0); }); });
    ys.forEach(function (y, j) { if (ys.length < 16 || j % 2 === 0) tx(g, "'" + y.slice(2), L + cw * j + cw / 2, 10, 9, DIM, 'center'); });
    keys.forEach(function (k, i) { ARCHROWS.push({y: T + i * ch, h: ch, k: k}); tx(g, (CAT[k] || [k])[0], L - 5, T + i * ch + ch / 2 + 4, Math.min(10, ch - 1), ccol(k), 'right');
      ys.forEach(function (y, j) { var n = yc[y][k] || 0; g.fillStyle = n ? ccol(k) : 'rgba(25,211,255,.04)'; g.globalAlpha = n ? .2 + .8 * Math.sqrt(n / mx) : 1;
        g.fillRect(L + cw * j + 1, T + i * ch + 1, cw - 2, ch - 2); g.globalAlpha = 1; if (n && cw > 16 && ch > 10) tx(g, String(n), L + cw * j + cw / 2, T + i * ch + ch / 2 + 4, 9, '#fff', 'center');
        if (n) ARCHHITS.push({x: L + cw * j, y: T + i * ch, w: cw, h: ch, k: k, t: [(CAT[k] || [k])[0] + ' ' + y, n + ' FILE(S) // CLICK FOR SUMMARY']}); }); });
  }
}
function archEvents() { var c = $('cArch');
  c.addEventListener('mousemove', function (e) { var r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, h = ARCHHITS.filter(function (q) { return x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h; })[0];
    if (h) showTip(e.clientX, e.clientY, h.t); else hideTip(); });
  function rowAt(e) { var r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    var h = ARCHHITS.filter(function (q) { return x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h; })[0]; if (h) return h.k;
    if (x < 104) { var q = ARCHROWS.filter(function (z) { return y >= z.y && y < z.y + z.h; })[0]; return q ? q.k : null; } return null; }
  c.addEventListener('mousemove', function (e) { c.style.cursor = rowAt(e) ? 'pointer' : ''; });
  c.addEventListener('click', function (e) { var k = rowAt(e); if (k) openCatSummary(k); });
  c.addEventListener('mouseleave', hideTip); }

/* ---- document intel */
var PIC = {doctor: ['⚕', '#7fdcff', 'DOCTORS'], hospital: ['✚', '#ff4d4d', 'HOSPITALS / CLINICS'], lab: ['⚗', '#ff9a3d', 'LABS'], practice: ['▣', '#8fe6b8', 'PRACTICES / MVZ'],
  therapy: ['✦', '#b9a7ff', 'THERAPY'], pharmacy: ['⬢', '#ffd166', 'PHARMACIES']};
/* ---- future diagnostic: next useful check-ups from your data + German statutory rules (researched 2026-11-27; general info, not medical advice) */
var FPR = [['DUE NOW', R], ['NEXT 3 MONTHS', O], ['THIS YEAR', Y], ['LATER / IF ELIGIBLE', '#7fdcff']];
function fyAgo(d) { return (Date.now() - new Date(d).getTime()) / 3.156e10; }
function fv(v) { return Math.round(v * 100) / 100; }
function copyText(txt, btn) {
  function done(ok) { if (btn) { var o = btn.getAttribute('data-l') || btn.textContent; btn.setAttribute('data-l', o); btn.textContent = ok ? 'COPIED ✓' : 'COPY FAILED'; setTimeout(function () { btn.textContent = o; }, 1600); } }
  function fb() { try { var ta = el('textarea'); ta.value = txt; ta.style.cssText = 'position:fixed;left:-9999px'; document.body.appendChild(ta); ta.select(); var ok = document.execCommand('copy'); ta.remove(); done(ok); } catch (e) { done(false); } }
  try { navigator.clipboard.writeText(txt).then(function () { done(true); }, fb); } catch (e) { fb(); }
}
function futureItems() {
  var p = D.person || {}, a = age(p.dob), male = p.sex !== 'female', lat = latestPerKey(), items = [];
  if (a == null) a = 50;
  function ld(k) { var s = series(k); return s.length ? s[s.length - 1].date : null; }
  function ago(d) { if (!d) return 'none on file'; var y = fyAgo(d); return fmtD(d) + ' (' + (y < 1 ? Math.max(1, Math.round(y * 12)) + ' mo' : y.toFixed(1) + ' y') + ' ago)'; }
  function agoDe(d) { return d ? fmtD(d) : 'keiner in meinen Unterlagen'; }
  function val(k) { var l = lat[k]; return l ? fv(l.value) + ' ' + (l.unit || '') + ' (' + fmtD(l.date) + ')' : null; }
  function bad(k) { return !!lat[k] && sev(lat[k]).lvl > 0; }
  function dx(re) { return D.diagnoses.filter(function (d) { return re.test(d.code || ''); })[0]; }
  function add(o) { items.push(o); }
  var lastLab = D.labs.map(function (l) { return l.date; }).filter(Boolean).sort().slice(-1)[0];
  var hfe = D.quals.some(function (q) { return /hfe/i.test(q.key || ''); });
  var hepQ = D.quals.some(function (q) { return /hepat|hbs|hcv/i.test((q.label || '') + (q.key || '')); });
  var kolo = D.files.some(function (f) { return /koloskop|darmspiegel|colonoscop/i.test((f.name || '') + ' ' + (f.rel || '') + ' ' + (f.path || '')); });
  var SRC = {bmgCheck: ['BMG: Check-up', 'https://www.bundesgesundheitsministerium.de/checkup.html'], gbaCheck: ['G-BA: Check-up', 'https://www.g-ba.de/themen/methodenbewertung/erwachsene/gesundheitsuntersuchungen/']};
  var labOk = lastLab && fyAgo(lastLab) < 2.5;
  if (a >= 35) add({pr: labOk ? 3 : 0, t: 'Health check-up (Check-up 35)', de: 'Gesundheits-Check-up (Check-up 35)',
    why: 'Every 3 years from age 35: blood pressure, blood fats, glucose, urine test, advice. Last lab in your files: ' + ago(lastLab) + '. The G-BA started a review of this check-up in Oct 2026 (focus on heart and kidney).',
    deWhy: 'Alle 3 Jahre ab 35 (Blutdruck, Blutfette, Glukose, Urin, Beratung). Letzte Laborwerte in meinen Unterlagen: ' + agoDe(lastLab) + '.',
    when: labOk ? 'Next regular one about ' + (+lastLab.slice(0, 4) + 3) : 'Ask for it now', deWhen: labOk ? 'regulär etwa ' + (+lastLab.slice(0, 4) + 3) : 'zeitnah',
    cost: '0 € (statutory insurance)', deCost: 'Kassenleistung, 0 €', lo: 0, hi: 0, src: [SRC.bmgCheck, SRC.gbaCheck]});
  if (a >= 35 && !hepQ) add({pr: 1, t: 'Hepatitis B + C blood test (once)', de: 'Hepatitis-B- und -C-Screening (einmalig)', why: 'Part of the check-up once from age 35. No hepatitis result found in your files.', deWhy: 'Einmalig ab 35 im Rahmen des Check-ups; in meinen Unterlagen ist kein Ergebnis vorhanden.',
    when: 'With the next blood draw', deWhen: 'bei der nächsten Blutentnahme', cost: '0 € (statutory insurance)', deCost: 'Kassenleistung, 0 €', lo: 0, hi: 0, src: [SRC.gbaCheck]});
  if (a >= 50) add({pr: kolo || a > 75 ? 3 : 1, t: 'Bowel cancer screening: colonoscopy or stool test (FIT)', de: 'Darmkrebs-Früherkennung: Darmspiegelung oder Stuhltest (FIT)',
    why: 'From age 50: colonoscopy (two, at least 10 years apart) or a stool test every 2 years. ' + (kolo ? 'A colonoscopy document was found in your files; check the date.' : 'No colonoscopy found in your files.'),
    deWhy: 'Ab 50: Darmspiegelung (zwei im Abstand von mind. 10 Jahren) oder Stuhltest alle 2 Jahre. ' + (kolo ? 'Eine Koloskopie ist in meinen Unterlagen vorhanden (Datum prüfen).' : 'In meinen Unterlagen ist keine Koloskopie vorhanden.'),
    when: kolo ? 'Per date of the last one' : 'Within the next months', deWhen: kolo ? 'je nach Datum der letzten Untersuchung' : 'in den nächsten Monaten', cost: '0 € (statutory insurance)', deCost: 'Kassenleistung, 0 €', lo: 0, hi: 0,
    src: [['BMG: bowel cancer screening', 'https://www.bundesgesundheitsministerium.de/themen/praevention/frueherkennung-vorsorge/fragen-zur-darmkrebs-vorsorge']]});
  var rf = dx(/^K21/) || dx(/^R12/);
  if (male && a >= 50 && rf) add({pr: 2, t: 'Discuss gastroscopy (long-standing reflux)', de: 'Magenspiegelung (Gastroskopie) besprechen - Reflux',
    why: 'Reflux diagnosis on file (' + rf.code + '). Specialist articles name chronic reflux in men over 50 with extra risks (night reflux, higher BMI, smoking) as a case where an endoscopy can be considered to look for Barrett\'s oesophagus. Ask your gastroenterologist; can be combined with a colonoscopy.',
    deWhy: 'Refluxkrankheit in meinen Unterlagen (' + rf.code + '), Mann über 50. Ich möchte besprechen, ob eine Gastroskopie (Barrett-Ausschluss) sinnvoll ist, ggf. zusammen mit der Koloskopie.',
    when: 'Talk to your doctor this year', deWhen: 'dieses Jahr besprechen', cost: 'Statutory insurance if the doctor sees an indication; otherwise ask for the price', deCost: 'Kassenleistung bei ärztlicher Indikation, sonst Preis erfragen', lo: 0, hi: 0,
    src: [['Ärzte Zeitung: who needs an endoscopy', 'https://www.aerztezeitung.de/Medizin/Wer-muss-zur-Endoskopie-275416.html'], ['DGVS guideline (2023)', 'https://www.dgvs.de/leitlinien/oberer-gi-trakt/gastrooesophageale-refluxkrankheit-und-eosinophile-oesophagitis/']]});
  if (male && a >= 45) { var lp = ld('psa'), lpOld = !lp || fyAgo(lp) > 2;
    add({pr: lpOld ? 1 : 2, t: 'PSA blood test (prostate cancer screening)', de: 'PSA-Test (Prostatakrebs-Früherkennung)',
      why: 'Last PSA: ' + (val('psa') || 'none on file') + '. The German guideline now advises counselling and a PSA-based, risk-adapted approach. Statutory insurance pays the finger exam; the PSA test itself is usually self-pay unless there is a suspicion.',
      deWhy: 'Letzter PSA-Wert: ' + (val('psa') || 'keiner vorhanden') + '. Ich möchte mich zur PSA-basierten Früherkennung beraten lassen.',
      when: lpOld ? 'Due: last PSA is over 2 years old or missing' : 'In about 1-2 years, sooner if the value rises', deWhen: lpOld ? 'fällig (letzter PSA älter als 2 Jahre)' : 'in ca. 1-2 Jahren, früher bei Anstieg',
      cost: 'About 25-35 € self-pay', deCost: 'IGeL, ca. 25-35 €', lo: 25, hi: 35, src: [['Finanztip: IGeL prices', 'https://finanztip.de/gkv/igel/'], ['GKV-Spitzenverband: IGeL', 'https://www.gkv-spitzenverband.de/service/igel_leistungen/igel_leistungen.jsp']]}); }
  if (a >= 35) add({pr: 2, t: 'Skin cancer screening', de: 'Hautkrebs-Screening', why: 'Whole-body skin check every 2 years from age 35.', deWhy: 'Ganzkörper-Hautuntersuchung alle 2 Jahre ab 35.', when: 'Every 2 years', deWhen: 'alle 2 Jahre', cost: '0 € (statutory insurance); extra computer scan is self-pay, about 35-100 €', deCost: 'Kassenleistung, 0 €', lo: 0, hi: 0, src: [['Finanztip: IGeL prices', 'https://finanztip.de/gkv/igel/'], ['G-BA: skin screening review', 'https://www.g-ba.de/presse/pressemitteilungen-meldungen/1357/']]});
  var bp = lat.bp, hbp = dx(/^I10/);
  if (hbp || (bp && (bp.value >= 130 || bp.value2 >= 85))) add({pr: bp && fyAgo(bp.date) > 1 ? 1 : 2, t: '24-hour blood pressure + kidney check', de: '24-Stunden-Blutdruckmessung und Nierenwerte',
    why: (hbp ? 'Hypertension diagnosis on file (' + hbp.code + '). ' : '') + (bp ? 'Last blood pressure ' + bp.value + '/' + bp.value2 + ' (' + fmtD(bp.date) + '). ' : '') + 'A 24-hour recording shows the real day and night pattern; urine albumin and eGFR show early kidney strain.',
    deWhy: (hbp ? 'Diagnose Hypertonie (' + hbp.code + '). ' : '') + (bp ? 'Letzter Blutdruck ' + bp.value + '/' + bp.value2 + ' (' + fmtD(bp.date) + '). ' : '') + 'Ich bitte um eine 24-h-Blutdruckmessung sowie Urin-Albumin/Kreatinin und eGFR.',
    when: 'Within the next 3 months', deWhen: 'in den nächsten 3 Monaten', cost: 'Statutory insurance when blood pressure is a medical issue', deCost: 'Kassenleistung bei ärztlicher Indikation', lo: 0, hi: 0, src: [['Hochdruckliga via idw', 'https://idw-online.de/de/news831280']]});
  var osa = dx(/^G47\.3/);
  if (osa) add({pr: 2, t: 'Sleep apnoea follow-up (CPAP data / sleep lab)', de: 'Schlafapnoe: Therapiekontrolle (CPAP-Daten / Schlaflabor)', why: 'Diagnosis ' + osa.code + ' on file. Many people with high blood pressure also have sleep apnoea, and CPAP can lower pressure a little. Check that therapy works.',
    deWhy: 'Diagnose ' + osa.code + '. Ich möchte die Therapiekontrolle besprechen (CPAP-Auslesung bzw. Kontrolle im Schlaflabor).', when: 'Once a year, or sooner if tired or snoring again', deWhen: 'einmal jährlich', cost: 'Statutory insurance (follow-up of a known diagnosis)', deCost: 'Kassenleistung', lo: 0, hi: 0, src: [['Hochdruckliga via idw', 'https://idw-online.de/de/news831280'], ['Ärzte Zeitung: sleep apnoea and BP', 'https://www.aerztezeitung.de/Panorama/Schlafapnoe-moegliche-Hypertonie-Ursache-344644.html']]});
  if (dx(/^E78/) || bad('trig') || bad('chol') || bad('ldl')) add({pr: 2, t: 'Lipoprotein(a) once + ApoB + HbA1c', de: 'Lipoprotein(a) (einmalig), ApoB und HbA1c', why: 'Blood fats off' + (val('trig') ? ' (triglycerides ' + val('trig') + ')' : '') + '. The 2025 European guideline update recommends measuring Lp(a) once in a lifetime; ApoB counts all harmful particles. High triglycerides often go with metabolic syndrome, so check HbA1c.',
    deWhy: 'Auffällige Blutfette' + (val('trig') ? ' (Triglyzeride ' + val('trig') + ')' : '') + '. Ich bitte um Lipoprotein(a) einmalig (ESC/EAS 2025), ApoB und HbA1c.', when: 'With the next blood draw', deWhen: 'bei der nächsten Blutentnahme',
    cost: 'Lp(a) usually self-pay, about 15-40 € (estimate, ask the lab)', deCost: 'Lp(a) meist Selbstzahler, ca. 15-40 € (Schätzung, Labor fragen)', lo: 15, hi: 40, src: [['Springer: ESC/EAS 2025 update', 'https://link.springer.com/article/10.1007/s12181-026-00795-7'], ['Lipid-Liga: focused update', 'https://www.lipid-liga.de/wp-content/uploads/2026/07/CV_1_26_Focused-Update_Leitlinie.pdf']]});
  if (bad('ggt') || bad('alt') || bad('ast') || hfe || bad('ferritin') || dx(/^E78/)) add({pr: 2, t: 'Abdominal ultrasound (liver)', de: 'Oberbauch-Sonographie (Leber)', why: 'Liver or iron values off' + (val('ggt') ? ' (GGT ' + val('ggt') + ')' : '') + (val('ferritin') ? ', ferritin ' + val('ferritin') : '') + '. Ultrasound looks for fatty liver; it is also the usual follow-up when iron storage is high.',
    deWhy: 'Auffällige Leber-/Eisenwerte' + (val('ggt') ? ' (GGT ' + val('ggt') + ')' : '') + (val('ferritin') ? ', Ferritin ' + val('ferritin') : '') + '. Ich bitte um eine Oberbauch-Sonographie (Leber).', when: 'This year', deWhen: 'dieses Jahr',
    cost: 'Statutory insurance when values are abnormal; pure screening self-pay about 25-60 € (estimate)', deCost: 'Kassenleistung bei auffälligen Laborwerten, sonst ca. 25-60 € (Schätzung)', lo: 0, hi: 60, src: [['Gesundheits-Lexikon: work-up', 'https://www.gesundheits-lexikon.com/Uebergewicht-Stoffwechsel-Diabetes-mellitus/Hypertriglyzeridaemie/Medizingeraetediagnostik'], ['DocCheck Flexikon: haemochromatosis', 'https://flexikon.doccheck.com/de/Prim%C3%A4re_Siderose']]});
  if (hfe || bad('ferritin')) { var lf = ld('ferritin'), old = !lf || fyAgo(lf) > 1; add({pr: old ? 1 : 2, t: 'Iron check: ferritin + transferrin saturation', de: 'Eisenstatus: Ferritin und Transferrinsättigung',
    why: (hfe ? 'HFE gene result on file. ' : '') + 'Latest ferritin ' + (val('ferritin') || 'n/a') + ', saturation ' + (val('tsat') || 'n/a') + '. One copy of H63D or C282Y alone usually does not cause disease, but both values high can mean iron overload; then the doctor may check liver iron by MRI.',
    deWhy: (hfe ? 'HFE-Genbefund in meinen Unterlagen. ' : '') + 'Ferritin ' + (val('ferritin') || 'k. A.') + ', Transferrinsättigung ' + (val('tsat') || 'k. A.') + '. Ich bitte um Kontrolle (ggf. Leber-MRT zur Eisenquantifizierung bei erhöhten Werten).', when: old ? 'Due: last ferritin older than 1 year or missing' : 'Every 6-12 months', deWhen: 'alle 6-12 Monate',
    cost: 'Statutory insurance when indicated', deCost: 'Kassenleistung bei Indikation', lo: 0, hi: 0, src: [['AMBOSS: haemochromatosis', 'https://www.amboss.com/de/wissen/hamochromatose'], ['MSD Manual: haemochromatosis', 'https://www.msdmanuals.com/de-de/profi/h%C3%A4matologie-und-onkologie/eisen%C3%BCberladung/heredit%C3%A4re-h%C3%A4mochromatose']]}); }
  if (bad('vitd') || bad('folate')) { var lw = [bad('vitd') ? 'vitamin D ' + val('vitd') : '', bad('folate') ? 'folate ' + val('folate') : ''].filter(Boolean).join(', ');
    add({pr: 1, t: 'Re-check vitamin D / folate', de: 'Kontrolle Vitamin D / Folsäure', why: 'Off values on file: ' + lw + '.', deWhy: 'Auffällige Werte: ' + lw + '. Ich bitte um Kontrolle nach Substitution.', when: 'About 8-12 weeks after starting a supplement (usual practice)', deWhen: '8-12 Wochen nach Beginn einer Substitution',
      cost: 'Vitamin D self-pay about 27-33 € if no deficiency is known', deCost: 'Vitamin D ggf. IGeL ca. 27-33 €', lo: 0, hi: 33, src: [['Finanztip: IGeL prices', 'https://finanztip.de/gkv/igel/']]}); }
  if (a >= 40) add({pr: 3, t: 'Eye pressure check (glaucoma)', de: 'Augeninnendruck-Messung (Glaukom-Früherkennung)', why: 'Often advised from age 40; statutory insurance pays only with risk factors or symptoms.', deWhy: 'Glaukom-Früherkennung ab 40.', when: 'Every 2-3 years', deWhen: 'alle 2-3 Jahre', cost: 'About 20-40 € self-pay', deCost: 'IGeL, ca. 20-40 €', lo: 20, hi: 40, src: [['Finanztip: IGeL prices', 'https://finanztip.de/gkv/igel/'], ['HUK: eye IGeL', 'https://www.huk.de/gesundheit-vorsorge-vermoegen/ratgeber/igel-leistungen.html']]});
  add({pr: 3, t: 'Dentist check-up + gum screening', de: 'Zahnvorsorge und Parodontitis-Screening (PSI)', why: 'Check twice a year; gum screening (PSI) every 2 years. Gum disease is linked with heart and blood sugar problems.', deWhy: 'Halbjährliche Kontrolle, PSI alle 2 Jahre.', when: 'Twice a year', deWhen: 'zweimal jährlich', cost: '0 € (statutory insurance)', deCost: 'Kassenleistung, 0 €', lo: 0, hi: 0, src: [['Verbraucherzentrale: IGeL', 'https://www.verbraucherzentrale.de/gesundheit-pflege/igel-hilfreiche-links-11702']]});
  if (a >= 50 && a <= 75) add({pr: 3, t: 'Lung cancer screening: low-dose CT (not MRI), only if you qualify', de: 'Lungenkrebs-Screening mit Niedrigdosis-CT (nur bei Raucheranamnese)', why: 'Statutory insurance pays a yearly low-dose CT for people aged 50-75 with a heavy smoking history (about 25 years of smoking, 15+ pack-years, still smoking or quit under 10 years ago). It is a CT scan, not an MRI. Not relevant if you never smoked. Check the current G-BA rules for the start date and exact criteria.',
    deWhy: 'Ich möchte klären, ob ich die Kriterien für das Lungenkrebs-Screening mit Niedrigdosis-CT (G-BA) erfülle: 50-75 Jahre, langjähriges Rauchen, mind. 15 Packungsjahre, aktiv oder Rauchstopp vor weniger als 10 Jahren.', when: 'Check eligibility; then every 12 months', deWhen: 'Berechtigung prüfen, dann alle 12 Monate', cost: '0 € if you qualify (statutory insurance)', deCost: 'Kassenleistung bei Erfüllung der Kriterien, 0 €', lo: 0, hi: 0,
    src: [['G-BA: lung cancer screening', 'https://www.g-ba.de/themen/methodenbewertung/erwachsene/krebsfrueherkennung/lungenkrebs-screening/'], ['KBV: lung cancer screening', 'https://www.kbv.de/praxis/patientenversorgung/praevention/lungenkrebs-screening']]});
  if (a >= 45) add({pr: 3, t: 'Vaccination check (STIKO)', de: 'Impfstatus prüfen (STIKO)', why: 'Tetanus/diphtheria/whooping cough booster every 10 years. From age 60: flu every autumn, pneumococcal once, shingles, COVID booster.', deWhy: 'Impfstatus prüfen: Td(ap)-Auffrischung alle 10 Jahre; ab 60 Influenza jährlich, Pneumokokken, Herpes zoster, COVID-19.',
    when: a < 60 ? 'Booster now if due; the 60+ vaccines in ' + (60 - a) + ' year(s)' : 'Now', deWhen: a < 60 ? 'Td(ap) bei Fälligkeit; Ü60-Impfungen in ' + (60 - a) + ' Jahr(en)' : 'jetzt', cost: '0 € (statutory insurance, STIKO recommendation)', deCost: 'Kassenleistung, 0 €', lo: 0, hi: 0, src: [['BMG: vaccinations', 'https://www.bundesgesundheitsministerium.de/schutzimpfungen.html']]});
  if (male && a < 65) add({pr: 3, t: 'Aorta ultrasound at 65 (once)', de: 'Ultraschall der Bauchaorta ab 65 (einmalig)', why: 'Men from 65 get a one-time ultrasound for an aortic bulge (aneurysm). Coming in ' + (65 - a) + ' year(s).', deWhy: 'Einmaliges Aorten-Screening für Männer ab 65.', when: 'At age 65', deWhen: 'mit 65 Jahren', cost: '0 € (statutory insurance)', deCost: 'Kassenleistung, 0 €', lo: 0, hi: 0, src: [['G-BA: aortic aneurysm screening', 'https://www.g-ba.de/themen/methodenbewertung/erwachsene/aneurysmen-bauchaorta/']]});
  items.sort(function (x, y) { return x.pr - y.pr; });
  return items;
}
function futureCopy(list) {
  var out = ['Besprechungspunkte für meinen Arzttermin', '(automatisch aus meinen Unterlagen zusammengestellt - allgemeine Informationen, keine Diagnose, bitte ärztlich prüfen)', ''];
  list.forEach(function (x, i) { out.push((i + 1) + '. ' + x.de); out.push('   Anlass: ' + x.deWhy); out.push('   Zeitpunkt: ' + x.deWhen); out.push('   Kosten: ' + x.deCost); out.push(''); });
  return out.join('\n');
}
var FSP = [[/PSA/i, /urolog/i, 'UROLOGIST'], [/bowel|gastroscopy|liver/i, /gastro|endoskop|magen|darm|leber|hepatolog/i, 'GASTROENTEROLOGIST'], [/skin/i, /dermat|haut/i, 'DERMATOLOGIST'], [/eye/i, /augen|ophthalm/i, 'EYE DOCTOR'],
  [/dentist/i, /zahn/i, 'DENTIST'], [/sleep|lung/i, /schlaf|pneumo|lungen|pulmo/i, 'SLEEP / LUNG DOCTOR'], [/aorta/i, /gef(ä|ae)ß|angio|radiolog/i, 'VASCULAR / RADIOLOGY']];
var FGP = /hausarzt|allgemeinmed|innere|internist|hausärzt/i, FICON = [[/blood pressure|check-up|iron|lipo|vitamin/i, '♥'], [/bowel|gastro|liver/i, '◍'], [/PSA/i, '◈'], [/skin/i, '◐'], [/eye/i, '◉'], [/dent/i, '✧'], [/sleep|lung/i, '≋'], [/vaccin/i, '✚'], [/aorta/i, '⌇'], [/hepat/i, '◆']];
function fdocFor(x, tx) {
  var pv = (D.providers || []).filter(function (p) { return /doctor|practice|hospital/.test(p.type); }), spec = FSP.filter(function (s) { return s[0].test(x.t); })[0], tries = spec ? [[spec[1], spec[2]], [FGP, 'FAMILY DOCTOR']] : [[FGP, 'FAMILY DOCTOR']];
  function score(p, re) { var n = re.test(p.name || '') ? 5 : 0; (p.files || []).slice(0, 20).forEach(function (id) { if (re.test((tx[id] || '').slice(0, 2500))) n++; }); return n; }
  for (var i = 0; i < tries.length; i++) { var best = null, bs = 0; pv.forEach(function (p) { var s = score(p, tries[i][0]); if (s > bs) { bs = s; best = p; } }); if (best) return {p: best, kind: tries[i][1], c: contactOf(best, tx)}; }
  var top = pv.sort(function (a, b) { return b.n - a.n; })[0]; return top ? {p: top, kind: 'MOST-VISITED DOCTOR (GUESS)', c: contactOf(top, tx)} : null;
}
function futureMail(items, doc) {
  var me = (D.person && D.person.name) || '', n = items.length;
  var subj = 'Anfrage: ' + (n > 1 ? n + ' Vorsorge-/Kontrollpunkte (' + items.slice(0, 2).map(function (x) { return x.de.split(' (')[0]; }).join(', ') + (n > 2 ? ' u. a.' : '') + ')' : items[0].de);
  var body = 'Sehr geehrte Damen und Herren,\n\nich möchte ' + (n > 1 ? 'folgende Punkte' : 'folgenden Punkt') + ' mit Ihnen besprechen bzw. einen Termin dazu vereinbaren:\n\n' + futureCopy(items) + '\nMit freundlichen Grüßen\n' + me;
  return {subject: subj, body: body, href: 'mailto:' + (doc && doc.c.email ? doc.c.email : '') + '?subject=' + encodeURIComponent(subj) + '&body=' + encodeURIComponent(body)};
}
function renderFuture() {
  var box = clear($('fut')), mode = opt('pFut'), all = futureItems(), list = mode === 'ALL' ? all : all.filter(function (x) { return x.pr <= 2; });
  var lo = 0, hi = 0; list.forEach(function (x) { lo += x.lo || 0; hi += x.hi || 0; });
  var top = el('div', 'ftop'), tl = el('div'); tl.appendChild(el('b', '', list.length + ' SUGGESTIONS')); tl.appendChild(el('span', 'hint', ' // SELF-PAY IF NOT COVERED: ABOUT ' + lo + '-' + hi + ' € (ESTIMATE)'));
  top.appendChild(tl); var cb = el('button', 'fbtn', 'COPY ALL FOR DOCTOR (DE)'); cb.onclick = function () { copyText(futureCopy(list), cb); }; top.appendChild(cb); box.appendChild(top);
  var grid = el('div', 'tiles'); box.appendChild(grid);
  texts().catch(function () { return {}; }).then(function (tx) {
    var groups = {}, order = [];
    list.forEach(function (x) { var doc = fdocFor(x, tx), key = (doc ? doc.p.name : '-') + '|' + x.pr; if (!groups[key]) { groups[key] = {doc: doc, pr: x.pr, items: []}; order.push(key); } groups[key].items.push(x); });
    order.map(function (k) { return groups[k]; }).sort(function (a, b) { return a.pr - b.pr || b.items.length - a.items.length; }).forEach(function (g) {
      var pc = FPR[g.pr], doc = g.doc, its = g.items, n = its.length, t = el('div', 'tile s' + (n > 3 ? 3 : n > 1 ? 2 : 1)); t.style.setProperty('--fc', pc[1]);
      var ic = FICON.filter(function (z) { return z[0].test(its[0].t); })[0], hd = el('div', 'th'); hd.appendChild(el('span', 'ico', n > 1 ? String(n) : (ic ? ic[1] : '✚'))); var tt = el('div', 'tt'); tt.appendChild(el('span', 'chip', pc[0]));
      tt.appendChild(el('div', 'ti', n > 1 ? n + ' CHECKS FOR ' + (doc ? doc.kind : 'YOUR DOCTOR') : its[0].t)); hd.appendChild(tt); t.appendChild(hd);
      var ul = el('div', 'items'); its.forEach(function (x, ix) { var r = el('div', 'it2'); if (n > 1) { var ih = el('div', 'ih'); ih.appendChild(el('span', 'num', String(ix + 1))); ih.appendChild(el('b', '', x.t)); r.appendChild(ih); }
        var m = el('div', 'chips'); m.appendChild(el('span', 'c1', '⏱ ' + x.when)); m.appendChild(el('span', 'c2', '€ ' + x.cost)); r.appendChild(m);
        var why = el('p', 'why clamp', x.why); why.title = 'Click to expand'; why.onclick = function () { why.classList.toggle('clamp'); }; r.appendChild(why);
        var sr = el('div', 'srcs'); x.src.forEach(function (s) { var a = el('a', '', s[0] + ' ↗'); a.href = s[1]; a.target = '_blank'; a.rel = 'noopener noreferrer'; sr.appendChild(a); }); r.appendChild(sr); ul.appendChild(r); }); t.appendChild(ul);
      var dc = el('div', 'dc');
      if (doc) { dc.appendChild(el('i', '', 'SEND TO // ' + doc.kind)); dc.appendChild(el('b', '', doc.p.name)); var ci = []; if (doc.c.addr) ci.push(doc.c.addr); if (doc.c.phone) ci.push('☎ ' + doc.c.phone); if (doc.c.email) ci.push('✉ ' + doc.c.email);
        dc.appendChild(el('span', 'ci', ci.length ? ci.join('  //  ') : 'no contact found in documents - open profile')); var pf = el('a', 'plink', 'PROFILE ›'); pf.href = '#'; pf.onclick = function (e) { e.preventDefault(); openDoctor(doc.p.name); }; dc.appendChild(pf); }
      else dc.appendChild(el('i', '', 'NO DOCTOR FOUND IN YOUR FILES'));
      var ft = el('div', 'ft'); ft.appendChild(dc);
      var bt = el('div', 'tb2'), mail = futureMail(its, doc), ma = el('a', 'fbtn go', doc && doc.c.email ? '✉ ONE MAIL WITH ALL ' + n : '✉ MAIL DRAFT'); ma.href = mail.href; ma.onclick = function () { copyText(mail.body); }; ma.title = 'Opens your mail program and also copies the text'; bt.appendChild(ma);
      var cp = el('button', 'fbtn', 'COPY TEXT (DE)'); cp.onclick = function () { copyText(futureCopy(its), cp); }; bt.appendChild(cp);
      if (doc && doc.c.phone) { var ph = el('a', 'fbtn', '☎ CALL'); ph.href = 'tel:' + doc.c.phone.replace(/[^\d+]/g, ''); bt.appendChild(ph); }
      ft.appendChild(bt); t.appendChild(ft); grid.appendChild(t);
    });
    box.appendChild(el('div', 'hint', 'GENERAL INFORMATION ONLY // NOT A DIAGNOSIS // RULES: GERMAN STATUTORY INSURANCE (G-BA, STIKO) // CHECKED 27.11.2026 // PRICES ARE ESTIMATES // DOCTOR + CONTACT GUESSED FROM YOUR DOCUMENTS, PLEASE CHECK'));
  });
}
function renderIntel() {
  var pv = clear($('fProv')), byT = {};
  pv.appendChild(el('div', 'sec', 'DOCTORS, LABS & CLINICS IN YOUR FILES (' + (D.providers || []).length + ') // CLICK = DOCUMENTS'));
  (D.providers || []).forEach(function (p) { (byT[p.type] = byT[p.type] || []).push(p); });
  ['doctor', 'hospital', 'practice', 'lab', 'therapy', 'pharmacy'].forEach(function (t) {
    if (!byT[t]) return; var h = el('div', 'sec', PIC[t][2] + ' (' + byT[t].length + ')'); h.style.color = PIC[t][1]; pv.appendChild(h);
    byT[t].sort(function (a, b) { return b.n - a.n || ((a.last || '') < (b.last || '') ? 1 : -1); }).forEach(function (p) { var r = el('div', 'pv'), ic = el('span', 'ic', PIC[t][0]); ic.style.color = PIC[t][1]; r.appendChild(ic);
      r.appendChild(el('span', '', p.name)); var y1 = (p.first || '').slice(0, 4), y2 = (p.last || '').slice(0, 4);
      r.appendChild(el('span', 'yr', p.n + ' DOC // ' + y1 + (y2 && y2 !== y1 ? '-' + y2 : '')));
      var spend = (D.costs || []).filter(function (c) { return c.who === p.name; }).reduce(function (a, c) { return a + c.amount; }, 0); if (spend) r.lastChild.textContent += ' // ' + Math.round(spend) + '\u20ac';
      r.onclick = function () { openDoctor(p.name); }; pv.appendChild(r); });
  });
  drawCosts();
}
/* ---- cost treemap + doctor profile */
var TREEHITS = [];
function squarify(items, x, y, w, h) {
  var out = [], tot = items.reduce(function (s, i) { return s + i.v; }, 0), rest = items.slice(), sc = w * h / Math.max(1e-9, tot);
  while (rest.length) {
    var short = Math.min(w, h), row = [], area = 0, best = 1e18;
    while (rest.length) { var nx = rest[0], a2 = area + nx.v * sc, mn = Infinity, mxv = 0;
      row.concat([nx]).forEach(function (r) { var ar = r.v * sc; mn = Math.min(mn, ar); mxv = Math.max(mxv, ar); });
      var worst = Math.max(short * short * mxv / (a2 * a2), a2 * a2 / (short * short * mn)); if (row.length && worst > best) break; best = worst; row.push(rest.shift()); area = a2; }
    var th = area / short, off = 0;
    row.forEach(function (r) { var len = r.v * sc / th; if (w >= h) out.push({it: r, x: x, y: y + off, w: th, h: len}); else out.push({it: r, x: x + off, y: y, w: len, h: th}); off += len; });
    if (w >= h) { x += th; w -= th; } else { y += th; h -= th; }
  }
  return out;
}
function drawTreemap(g, W, H, cs) {
  var by = {}; cs.forEach(function (x) { var o = by[x.who] = by[x.who] || {who: x.who, v: 0, k: {}}; o.v += x.amount; o.k[x.kind] = (o.k[x.kind] || 0) + x.amount; });
  var items = Object.keys(by).map(function (k) { return by[k]; }).filter(function (o) { return o.v > 0; }).sort(function (a, b) { return b.v - a.v; });
  TREEHITS = []; if (!items.length) return;
  var T = 20, cells = squarify(items, 0, T, W, H - T - 2);
  cells.forEach(function (c) { var o = c.it, dk = Object.keys(o.k).sort(function (a, b) { return o.k[b] - o.k[a]; })[0], col = KC[dk] || '#8aa4b0';
    g.fillStyle = col; g.globalAlpha = .22; g.fillRect(c.x + 1, c.y + 1, c.w - 2, c.h - 2); g.globalAlpha = .9; g.strokeStyle = col; g.strokeRect(c.x + 1.5, c.y + 1.5, c.w - 3, c.h - 3); g.globalAlpha = 1;
    if (c.w > 46 && c.h > 22) { var nm = o.who, mxc = Math.floor((c.w - 8) / 5.6); if (nm.length > mxc) nm = nm.slice(0, Math.max(3, mxc - 1)) + '…'; tx(g, nm, c.x + 5, c.y + 13, 9.5, '#fff'); if (c.h > 34) tx(g, Math.round(o.v) + '€ // ' + dk, c.x + 5, c.y + 25, 9, col); }
    TREEHITS.push({x: c.x, y: c.y, w: c.w, h: c.h, who: o.who, t: [o.who, eur(o.v), 'CLICK FOR PROFILE']}); });
}
function contactOf(p, tx) {
  var res = {}, nm = (p.name || '').toLowerCase(), last = nm.split(/\s+/).filter(function (w) { return w.length > 3; }).slice(-1)[0] || nm;
  (p.files || []).slice(0, 14).forEach(function (id) { var t = (tx[id] || '').slice(0, 6000), lo = t.toLowerCase(), i = lo.indexOf(nm); if (i < 0) i = lo.indexOf(last); if (i < 0) return;
    var w = t.slice(Math.max(0, i - 250), i + 600), m;
    if (!res.phone && (m = w.match(/(?:Tel\.?|Telefon|Fon|Phone)[.:\s]*([+(]?\d[\d\s\/\-()]{6,18}\d)/i))) res.phone = m[1].trim();
    if (!res.fax && (m = w.match(/Fax[.:\s]*([+(]?\d[\d\s\/\-()]{6,18}\d)/i))) res.fax = m[1].trim();
    if (!res.email && (m = w.match(/[\w.+\-]+@[\w\-]+\.[\w.\-]+/))) res.email = m[0];
    if (!res.web && (m = w.match(/(?:https?:\/\/)?www\.[\w\-]+\.[a-z]{2,}[\w\/.\-]*/i))) res.web = m[0];
    if (!res.addr && (m = w.match(/([A-ZÄÖÜ][\wäöüß.\- ]{2,40}\s\d+\s?[a-z]?)\s*[,\n]\s*(\d{5})\s+([A-ZÄÖÜ][\wäöüß\- ]{2,30})/))) res.addr = m[1].trim() + ', ' + m[2] + ' ' + m[3].trim(); });
  return res;
}
function openDoctor(name) {
  var p = (D.providers || []).filter(function (x) { return x.name === name; })[0] || {name: name, type: 'doctor', n: 0, files: []}, t = PIC[p.type] || PIC.doctor;
  var cs = (D.costs || []).filter(function (c) { return c.who === name; }).sort(function (a, b) { return (a.date || '') < (b.date || '') ? 1 : -1; }), tot = cs.reduce(function (s, c) { return s + c.amount; }, 0);
  var b = drawer(name, t[2].toUpperCase() + ' // PROFILE', function () { openDoctor(name); });
  fitModal(b, 'sm');
  var ly = (p.last || '').slice(0, 4); kpis(b, [['DOCUMENTS', p.n || (p.files || []).length], ['INVOICES', cs.length], ['COSTS', cs.length ? eur(tot) : '-', cs.length ? O : null], ['LAST SEEN', ly || '-']]);
  b.appendChild(el('div', 'sec', 'CONTACT (READ FROM YOUR DOCUMENTS, PLEASE CHECK)'));
  var ct = el('div', 'ctc'); b.appendChild(ct); ct.appendChild(el('p', 'hint', 'SEARCHING DOCUMENTS ...'));
  texts().then(function (tx) { var c = contactOf(p, tx); clear(ct); var any = false;
    [['ADDRESS', c.addr], ['PHONE', c.phone], ['FAX', c.fax], ['E-MAIL', c.email], ['WEB', c.web]].forEach(function (r) { if (r[1]) { any = true; para(ct, r[0] + ' //', r[1]); } });
    if (!any) ct.appendChild(el('p', '', 'No contact details found near this name in the document texts.'));
    var q = el('a', '', 'FIND ON THE WEB ↗'); q.href = 'https://www.google.com/search?q=' + encodeURIComponent(name + (c.addr ? ' ' + c.addr.split(',').pop() : '')); q.target = '_blank'; q.rel = 'noopener noreferrer'; ct.appendChild(q); }).catch(function () { clear(ct); ct.appendChild(el('p', '', 'Texts not available.')); });
  b.appendChild(el('div', 'sec', 'WHAT YOUR FILES SAY'));
  var cats = {}; (p.files || []).map(fileById).filter(Boolean).forEach(function (f) { cats[f.cat] = (cats[f.cat] || 0) + 1; });
  if (Object.keys(cats).length) pt(b, (p.first ? fmtD(p.first) + ' to ' + fmtD(p.last) + ': ' : '') + Object.keys(cats).map(function (k) { return (CAT[k] || [k])[0].toLowerCase() + ' ' + cats[k]; }).join(', '));
  
  var dg = D.diagnoses.filter(function (d) { return (p.files || []).indexOf(d.src) >= 0; }); if (dg.length) pt(b, 'Diagnoses in these documents: ' + dg.map(function (d) { return d.code + ' ' + d.text; }).slice(0, 8).join('; '));
  var sec = el('div'), bt = el('div', 'btns'); b.appendChild(bt); b.appendChild(sec);
  function show(w) { clear(sec);
    if (w === 'heat') { sec.appendChild(el('div', 'sec', 'COST HEATMAP // YEAR × KIND')); var ys = {}, ks = {}; cs.forEach(function (c) { var y = (c.date || '????').slice(0, 4); (ys[y] = ys[y] || {})[c.kind] = (ys[y][c.kind] || 0) + c.amount; ks[c.kind] = 1; });
      var yl = Object.keys(ys).sort(), kl = Object.keys(ks), mx = 1; yl.forEach(function (y) { kl.forEach(function (k) { mx = Math.max(mx, ys[y][k] || 0); }); });
      if (!yl.length) { sec.appendChild(el('p', '', 'No invoices.')); return; }
      var tb = el('table', 'hmt'), hr = el('tr'); hr.appendChild(el('th', '', '')); yl.forEach(function (y) { hr.appendChild(el('th', '', y)); }); tb.appendChild(hr);
      kl.forEach(function (k) { var r = el('tr'), th = el('th', '', k); th.style.color = KC[k] || '#8aa4b0'; r.appendChild(th); yl.forEach(function (y) { var v = ys[y][k] || 0, td = el('td', '', v ? Math.round(v) + '€' : ''); td.style.background = v ? (KC[k] || '#8aa4b0') : 'transparent'; td.style.opacity = v ? .3 + .7 * Math.sqrt(v / mx) : 1; r.appendChild(td); }); tb.appendChild(r); });
      sec.appendChild(tb); }
    else if (w === 'inv') { sec.appendChild(el('div', 'sec', 'INVOICES (' + cs.length + ') // NEWEST FIRST')); if (!cs.length) sec.appendChild(el('p', '', 'No invoices.'));
      cs.forEach(function (c) { var r = el('div', 'pv'); r.appendChild(el('span', '', fmtD(c.date) + ' // ' + c.kind)); r.appendChild(el('span', 'yr', eur(c.amount))); var f = fileById(c.id); if (f) r.onclick = function () { openFiles(f.name, [f], 'INVOICE'); }; sec.appendChild(r); }); }
  }
  [['COST HEATMAP', 'heat'], ['LIST OF INVOICES', 'inv']].forEach(function (a) { var bb = el('button', '', a[0]); bb.onclick = function () { show(a[1]); }; bt.appendChild(bb); });
  var db = el('button', '', 'ALL DOCUMENTS'); db.onclick = function () { openFiles(name, (p.files || []).map(fileById).filter(Boolean), t[2]); }; bt.appendChild(db);
  if (cs.length) show('heat');
}
var COSTHITS = [];
var KC = {'Therapy': '#b9a7ff', 'Prevention / yoga': '#8fe6b8', 'Lab tests': '#ff9a3d', 'Medication': '#ffd166', 'Dental': '#ffd166', 'Doctor visit': '#7fdcff', 'Other': '#8aa4b0'};
function drawCosts() {
  var c = $('cCost'), f = fitCanvas(c), g = f.g, W = f.w, H = f.h, cs = D.costs || [];
  g.clearRect(0, 0, W, H); COSTHITS = [];
  tx(g, 'COST ANALYSIS // FROM BILLS FOUND', 0, 11, 10, O);
  if (!cs.length) { tx(g, 'NO INVOICES FOUND', W / 2, H / 2, 11, DIM, 'center'); return; }
  var ys = {}, kinds = {}, total = 0; cs.forEach(function (x) { var y = (x.date || '????').slice(0, 4); (ys[y] = ys[y] || {})[x.kind] = (ys[y][x.kind] || 0) + x.amount; kinds[x.kind] = (kinds[x.kind] || 0) + x.amount; total += x.amount; });
  var yk = Object.keys(ys).sort(), mx = 1; yk.forEach(function (y) { var s = 0; Object.keys(ys[y]).forEach(function (k) { s += ys[y][k]; }); mx = Math.max(mx, s); });
  tx(g, 'TOTAL ' + eur(total) + ' // ' + cs.length + ' BILLS', W, 11, 11, '#fff', 'right');
  if (opt('pProv') === 'COST HEATMAP') { drawCostHeat(g, W, H, cs); return; }
  if (opt('pProv') === 'COST TREEMAP') { drawTreemap(g, W, H, cs); return; }
  var legW = 170, L = 44, T = 24, B = 16, bw = Math.min(70, (W - legW - L - 10) / yk.length);
  for (var i = 0; i <= 3; i++) { var v = mx * i / 3, y = H - B - (v / mx) * (H - T - B); g.strokeStyle = 'rgba(25,211,255,.08)'; g.beginPath(); g.moveTo(L, y); g.lineTo(L + bw * yk.length, y); g.stroke(); tx(g, Math.round(v) + '€', L - 4, y + 3, 9, DIM, 'right'); }
  yk.forEach(function (y, j) { var base = H - B, sum = 0; Object.keys(ys[y]).forEach(function (k) { var h = ys[y][k] / mx * (H - T - B); g.fillStyle = KC[k] || '#888'; g.fillRect(L + j * bw + 3, base - h, bw - 6, h); base -= h; sum += ys[y][k]; });
    tx(g, Math.round(sum) + '€', L + j * bw + bw / 2, base - 3, 10, '#fff', 'center'); tx(g, y, L + j * bw + bw / 2, H - 3, 10, DIM, 'center');
    COSTHITS.push({x: L + j * bw, w: bw, t: [y + ': ' + eur(sum)].concat(cs.filter(function (x) { return (x.date || '').slice(0, 4) === y; }).map(function (x) { return eur(x.amount) + '  ' + x.kind + ' // ' + x.who; }))}); });
  var lx = W - legW + 6, ly = T + 6; Object.keys(kinds).sort(function (a, b) { return kinds[b] - kinds[a]; }).forEach(function (k) { g.fillStyle = KC[k] || '#888'; g.fillRect(lx, ly - 8, 9, 9); tx(g, k.toUpperCase() + ' ' + Math.round(kinds[k]) + '€', lx + 13, ly, 9.5, DIM); ly += 14; });
  tx(g, 'ONLY SCANNED BILLS, NOT COMPLETE', lx, H - 3, 8.5, 'rgba(127,220,245,.4)');
}
function costEvents() { var c = $('cCost');
  c.addEventListener('click', function (e) { var r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, h = TREEHITS.filter(function (q) { return x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h; })[0]; if (h && opt('pProv') === 'COST TREEMAP') openDoctor(h.who); });
  c.addEventListener('mousemove', function (e) { var r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, h = (opt('pProv') === 'COST TREEMAP' ? TREEHITS : COSTHITS).filter(function (q) { return x >= q.x && x < q.x + q.w && (q.h == null || (y >= q.y && y < q.y + q.h)); })[0]; c.style.cursor = h && h.who ? 'pointer' : ''; if (h) showTip(e.clientX, e.clientY, h.t); else hideTip(); });
  c.addEventListener('mouseleave', hideTip); }

/* ---------------- drawer */
function openEvent(e) { openFiles(e.title, e.files.map(fileById).filter(Boolean), fmtD(e.date) + (e.end && e.end !== e.date ? ' - ' + fmtD(e.end) : '') + ' // ' + (CAT[e.cat] || [e.cat])[0]); }
function texts() { if (TEXTS) return Promise.resolve(TEXTS); return api('/api/texts').then(function (r) { return r.json(); }).then(function (t) { TEXTS = t; return t; }); }
function openFile(f, how) {
  return api('/api/file?id=' + encodeURIComponent(f.id)).then(function (r) { if (!r.ok) throw new Error('not found'); return r.blob(); }).then(function (b) {
    var u = URL.createObjectURL(b); if (how === 'img') return u; window.open(u, '_blank', 'noopener'); setTimeout(function () { URL.revokeObjectURL(u); }, 60000); return u; });
}
/* pop-ups work like WealthView: centered, dark backdrop, half the screen wide, as tall as the content; Close / Esc / click outside closes; BACK returns to the pop-up before */
var MSTACK = [], MCUR = null, MRO = null;
function closeModal() { AREANAV = null; var m = $('modal'); m.classList.remove('on'); clear(m); MSTACK = []; MCUR = null; hideTip(); }
function fitModal(b, cls) { if (b && b.parentNode) b.parentNode.classList.add(cls); }
function kpis(b, arr) { var w = el('div', 'kpis'); arr.forEach(function (k) { var c = el('div', 'kpi'), v = el('div', 'kv', String(k[1])); if (k[2]) v.style.color = k[2]; c.appendChild(v); c.appendChild(el('div', 'kl', k[0])); w.appendChild(c); }); b.appendChild(w); return w; }
function pt(b, txt, col) { var p = el('p', 'pt', txt); if (col) p.style.borderLeftColor = col; b.appendChild(p); return p; }
function drawer(title, meta, reopen) {
  var m = $('modal');
  if (m.classList.contains('on') && MCUR && !drawer.noPush) MSTACK.push(MCUR);
  drawer.noPush = false; MCUR = reopen || null; AREANAV = null; clear(m); hideTip();
  var box = el('div', 'modal'), mh = el('div', 'mh'); mh.appendChild(el('h3', '', title));
  var btns = el('div', 'mbtn');
  if (MSTACK.length) { var bk = el('button', '', '◀ BACK'); bk.onclick = function () { var f = MSTACK.pop(); drawer.noPush = true; MCUR = null; f(); }; btns.appendChild(bk); }
  var x = el('button', '', 'CLOSE ✕'); x.onclick = closeModal; btns.appendChild(x); mh.appendChild(btns); box.appendChild(mh);
  if (meta) box.appendChild(el('div', 'meta', meta));
  var tools = el('div', 'tools'); tools.hidden = true; box.appendChild(tools);
  var mb = el('div', 'mb'); box.appendChild(mb); m.appendChild(box); m.classList.add('on');
  m.onclick = function (e) { if (e.target === m) closeModal(); };
  if (MRO) MRO.disconnect(); MRO = new ResizeObserver(function () { modalFrame(box); }); MRO.observe(box);
  mb.tools = tools; return mb;
}
function modalFrame(box) { box.setAttribute('data-title', ''); frame(box); }
function openFiles(title, files, meta) {
  var b = drawer(title, (meta || '') + ' // ' + files.length + ' FILE(S)', function () { openFiles(title, files, meta); }); fitModal(b, 'md');
  files.forEach(function (f) {
    var card = el('div', 'fcard'); card.appendChild(el('div', 'fn', f.name));
    card.appendChild(el('div', 'fm', fmtD(f.date) + ' (DATE FROM ' + (f.dsrc || '?').toUpperCase() + ') // ' + (CAT[f.cat] || [f.cat])[0] + ' // ' + f.ext.toUpperCase() + ' ' + fmtB(f.size) + (f.pages ? ' // ' + f.pages + (f.ext === 'dicom' ? ' IMAGES' : ' PAGES') : '') + (f.ocr ? ' // OCR' : '') + (f.labs ? ' // ' + f.labs + ' LAB VALUES' : '')));
    card.appendChild(el('div', 'fm', f.rel));
    var bt = el('div', 'btns');
    if (f.ext !== 'dicom') { var o = el('button', '', 'OPEN ORIGINAL'); o.onclick = function () { openFile(f).catch(function () { o.textContent = 'CANNOT OPEN'; }); }; bt.appendChild(o); }
    else bt.appendChild(el('span', 'hint', 'MRI / DICOM STUDY // ' + (f.images || 0) + ' IMAGES // ' + Object.keys(f.dicom || {}).map(function (k) { return k.toUpperCase() + ' ' + f.dicom[k]; }).join(' // ')));
    if (f.previews && f.previews.length) { var gw = el('div', 'two'); f.previews.forEach(function (pv, i) { var cell = el('div'); cell.appendChild(el('div', 'fm', pv.series + ' // ' + pv.slices + ' SLICES // MIDDLE SLICE'));
      api('/api/file?id=' + encodeURIComponent(f.id) + '&pv=' + i).then(function (r) { return r.blob(); }).then(function (bl) { var im = el('img'); im.src = URL.createObjectURL(bl); im.alt = ''; im.style.filter = 'sepia(.25) hue-rotate(160deg) saturate(1.4)'; cell.appendChild(im); }); gw.appendChild(cell); }); card.appendChild(gw); }
    if (f.audio) card.appendChild(el('div', 'fm', 'AUDIO // ' + ['title', 'artist', 'album'].filter(function (k) { return f.audio[k]; }).map(function (k) { return f.audio[k]; }).join(' // ') + (f.audio.minutes ? ' // ~' + f.audio.minutes + ' MIN' : '')));
    if (/^(mp3|m4a|wav)$/i.test(f.ext)) { var au = el('button', '', '▶ PLAY'); au.onclick = function () { openFile(f, 'img').then(function (u) { var a = el('audio'); a.controls = true; a.src = u; a.style.width = '100%'; card.appendChild(a); a.play(); au.remove(); }); }; bt.appendChild(au); }
    var tb = el('button', '', 'SHOW TEXT'); tb.onclick = function () { texts().then(function (t) { var pre = card.querySelector('pre.tx') || card.appendChild(el('pre', 'tx')); pre.textContent = t[f.id] || '(no text found in this file)'; }); };
    if (f.chars) bt.appendChild(tb);
    card.appendChild(bt);
    if (/^(jpe?g|png|gif|webp|bmp)$/i.test(f.ext) && files.length <= 40) openFile(f, 'img').then(function (u) { var im = el('img'); im.src = u; im.alt = ''; card.appendChild(im); }).catch(function () {});
    else if (/^hei[cf]$/i.test(f.ext)) card.appendChild(el('div', 'hint', 'HEIC PHOTO: PREVIEW NOT SUPPORTED IN THE BROWSER, USE OPEN ORIGINAL'));
    var labs = D.labs.filter(function (l) { return l.src === f.id; });
    if (labs.length) { var pre = el('pre'); pre.textContent = labs.map(function (l) { var sv = sev(l).lvl; return mLabel(l.key) + ': ' + (l.key === 'bp' ? l.value + '/' + l.value2 : fmtV(l.value)) + ' ' + l.unit + (l.ref ? '  (ref ' + l.ref + ')' : '') + (sv ? '  ' + SEVN[sv] : '') + (l.how === 'ocr' ? '  [OCR]' : ''); }).join('\n'); card.appendChild(el('div', 'sec', 'LAB VALUES FOUND')); card.appendChild(pre); }
    var cost = (D.costs || []).filter(function (x) { return x.id === f.id; })[0]; if (cost) card.appendChild(el('div', 'sec', 'BILL: ' + eur(cost.amount) + ' // ' + cost.kind.toUpperCase()));
    if (f.locked) card.appendChild(el('div', 'sec', '\uD83D\uDD12 ENCRYPTED ZIP: ENTER ITS PASSWORD IN SETTINGS > ZIP PASSWORD, THEN RESCAN'));
    if (f.zip) { var z = el('pre'); z.textContent = 'ARCHIVE CONTENT:\n' + f.zip.join('\n'); card.appendChild(z); }
    b.appendChild(card);
  });
}

/* ---------------- search */
var qTimer = null;
function search(q) {
  q = q.trim(); if (q.length < 2) return;
  texts().then(function (t) {
    var ql = q.toLowerCase(), res = [];
    D.files.forEach(function (f) { if (f.dup) return; var tt = t[f.id] || '', i = tt.toLowerCase().indexOf(ql), n = f.name.toLowerCase().indexOf(ql); if (i >= 0 || n >= 0) res.push({f: f, i: i, tt: tt}); });
    var b = drawer('SEARCH: ' + q, res.length + ' FILE(S) FOUND', function () { search(q); });
    res.sort(function (a, c) { return (a.f.date || '') < (c.f.date || '') ? 1 : -1; }).slice(0, 80).forEach(function (r) {
      var card = el('div', 'fcard'); card.appendChild(el('div', 'fn', r.f.name)); card.appendChild(el('div', 'fm', fmtD(r.f.date) + ' // ' + r.f.rel));
      if (r.i >= 0) { var s = Math.max(0, r.i - 90), pre = el('pre'); pre.appendChild(document.createTextNode((s ? '...' : '') + r.tt.slice(s, r.i)));
        pre.appendChild(el('mark', '', r.tt.substr(r.i, q.length))); pre.appendChild(document.createTextNode(r.tt.slice(r.i + q.length, r.i + q.length + 160) + '...')); card.appendChild(pre); }
      card.style.cursor = 'pointer'; card.onclick = function () { openFiles(r.f.name, [r.f]); }; b.appendChild(card);
    });
  });
}

/* ---------------- settings */
function settings() {
  var p = (D && D.person) || {}, root = drawer('SETTINGS', 'HEALTHVIEW ' + VERSION + ' // SAVED IN THE HEALTHVIEW FOLDER', settings), b = root; fitModal(root, 'md');
  var tabBar = el('div', 'stabs'), P = {}, TB = {};
  root.appendChild(tabBar);
  [['profile', 'PROFILE'], ['display', 'DISPLAY // 3D'], ['folders', 'FOLDERS'], ['security', 'SECURITY'], ['imp', 'IMPORT GUIDES']].forEach(function (t) {
    if (t[0] === 'folders' && DEMO) return; var pn = el('div', 'spane'); pn.hidden = true; P[t[0]] = pn; root.appendChild(pn);
    var bt = el('button', '', t[1]); bt.onclick = function () { Object.keys(P).forEach(function (k) { P[k].hidden = k !== t[0]; TB[k].classList.toggle('on', k === t[0]); }); }; TB[t[0]] = bt; tabBar.appendChild(bt); });
  function card(pane, title) { var c = el('div', 'scard'); c.appendChild(el('h4', '', title)); pane.appendChild(c); return c; }
  P.profile.hidden = false; TB.profile.classList.add('on');
  if (!DEMO) {
    b = card(P.folders, 'HEALTH FOLDERS');
    b.appendChild(el('div', 'hint', 'HEALTHVIEW READS EVERY FOLDER IN THIS LIST (WITH ALL SUBFOLDERS). IT NEVER CHANGES YOUR FILES.'));
    var roots = ((D && D.roots) || (D && D.root ? [D.root] : [])).slice(), fl = el('div', 'flist'); b.appendChild(fl);
    var fadd = el('input'); fadd.placeholder = 'C:\\PATH\\TO\\ANOTHER\\FOLDER'; fadd.spellcheck = false;
    var fmsg = el('div', 'meta', ''), fbtn = el('button', '', 'ADD FOLDER'), fbr = el('button', '', 'BROWSE...'), fsv = el('button', '', 'SAVE FOLDERS + RESCAN');
    function drawRoots() {
      clear(fl);
      roots.forEach(function (r, i) { var row = el('div', 'fr'); row.appendChild(el('span', '', r)); var x = el('button', '', 'REMOVE'); x.disabled = roots.length < 2; x.onclick = function () { roots.splice(i, 1); drawRoots(); }; row.appendChild(x); fl.appendChild(row); });
    }
    function addRoot(v) { v = (v || '').trim().replace(/^"|"$/g, ''); if (v && roots.indexOf(v) < 0) roots.push(v); fadd.value = ''; drawRoots(); }
    fbtn.onclick = function () { addRoot(fadd.value); };
    fbr.onclick = function () { fmsg.textContent = 'CHOOSE A FOLDER IN THE WINDOW ON YOUR SCREEN...'; api('/api/browse', {json: {}}).then(function (r) { return r.json(); }).then(function (j) { fmsg.textContent = j.error ? j.error.toUpperCase() : ''; if (j.path) addRoot(j.path); }); };
    fsv.onclick = function () { api('/api/folders', {json: {roots: roots}}).then(function (r) { return r.json(); }).then(function (j) { fmsg.textContent = j.ok ? 'SAVED // RESCANNING...' : (j.error || 'ERROR').toUpperCase(); if (j.ok) { $('scanBar').dataset.run = '1'; pollScan(false); } }); };
    drawRoots(); b.appendChild(fadd); b.appendChild(fbr); b.appendChild(fbtn); b.appendChild(fsv); b.appendChild(fmsg);
  }
  b = card(P.profile, 'PROFILE');
  b.appendChild(el('label', '', 'NAME')); var nm = el('input'); nm.value = p.name || ''; nm.maxLength = 60; b.appendChild(nm);
  b.appendChild(el('label', '', 'BLOOD GROUP' + (p.blood_src === 'apple health' ? ' (NOW FROM APPLE HEALTH)' : ''))); var bg = el('select');
  ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', '0+', '0-'].forEach(function (v) { var o = el('option', '', v || 'UNKNOWN'); o.value = v; if ((p.blood_src === 'settings' ? p.blood : '') === v) o.selected = true; bg.appendChild(o); }); b.appendChild(bg);
  b.appendChild(el('div', 'hint', 'NOT FOUND IN YOUR FILES. CHECK YOUR BLOOD DONOR CARD, EMERGENCY PASS OR ASK YOUR DOCTOR.'));
  b.appendChild(el('label', '', 'WEIGHT (KG)' + (p.weight ? ' // LAST SET ' + fmtD(p.weight[0]) : ''))); var wk = el('input'); wk.inputMode = 'decimal'; wk.value = p.weight ? p.weight[1] : ''; b.appendChild(wk);
  var locked = (D ? D.files : []).filter(function (f) { return f.locked; });
  b.appendChild(el('label', '', 'ZIP PASSWORD' + (locked.length ? ' // ' + locked.length + ' LOCKED ZIP(S): ' + locked.map(function (f) { return f.name; }).join(', ') : ' (FOR PASSWORD-PROTECTED ZIP FILES)'))); var zpw = el('input'); zpw.type = 'password'; zpw.autocomplete = 'off'; b.appendChild(zpw);
  var sv = el('button', '', 'SAVE PROFILE'), msg = el('div', 'meta', ''); sv.style.marginTop = '8px'; b.appendChild(sv); b.appendChild(msg);
  sv.onclick = function () { api('/api/settings', {json: {name: nm.value, blood_group: bg.value, weight_kg: wk.value, zip_password: zpw.value}}).then(function (r) { return r.json(); }).then(function (j) { msg.textContent = j.ok ? 'SAVED // RESCANNING...' : (j.error || 'ERROR').toUpperCase(); if (j.ok) { $('scanBar').dataset.run = '1'; pollScan(false); } }); };

  b = card(P.security, 'CHANGE PIN');
  function inp(ph) { var i = el('input'); i.type = 'password'; i.inputMode = 'numeric'; i.maxLength = 4; i.placeholder = ph; b.appendChild(i); return i; }
  var a = inp('OLD PIN'), n1 = inp('NEW PIN'), n2 = inp('NEW PIN AGAIN'), pm = el('div', 'meta', ''), go = el('button', '', 'SAVE NEW PIN'); b.appendChild(go); b.appendChild(pm);
  go.onclick = function () { if (!/^\d{4}$/.test(n1.value) || n1.value !== n2.value) { pm.textContent = 'NEW PIN: 4 DIGITS, BOTH THE SAME'; return; }
    api('/api/changepin', {json: {pin: a.value, new: n1.value}}).then(function (r) { return r.json(); }).then(function (j) { pm.textContent = j.ok ? 'PIN CHANGED' : (j.error || 'ERROR').toUpperCase(); }); };

  var info = (D && D.apple_info) || {};
  b = card(P.imp, 'APPLE HEALTH (IPHONE)');
  b.appendChild(el('div', 'meta', 'NOW: ' + (info.days ? info.days + ' DAYS, ' + fmtD(info.first) + ' - ' + fmtD(info.last) : 'NO DATA')));
  var ol = el('ol'); ['On the iPhone open the Health app.', 'Tap your profile picture (top right).', 'Tap "Export All Health Data" and confirm. This can take a few minutes.',
    'Share > Save to Files > your Health folder > "Apple Health" folder.', 'Click RESCAN. HealthView reads export.zip: steps, heart rate, weight, sleep, blood pressure, blood type.'].forEach(function (t) { ol.appendChild(el('li', '', t)); });
  b.appendChild(ol); b.appendChild(el('div', 'hint', 'KEEP OLD EXPORTS: NEWER DATA WINS PER DAY. TIP: ENTER YOUR BLOOD TYPE IN HEALTH > MEDICAL ID FIRST.'));
  b = card(P.imp, 'ePA (KRANKENKASSE APP)');
  var ol2 = el('ol'); ['Open your Krankenkasse ePA app (e.g. TK-App > TK-Safe, AOK Mein Leben).', 'Open a document (Arztbrief, Befund, Laborbefund, Medikationsplan).', 'Download / share it as PDF.',
    'Save it to your Health folder > ePA.', 'Click RESCAN. New PDFs are read, old ones are skipped.'].forEach(function (t) { ol2.appendChild(el('li', '', t)); });
  b.appendChild(ol2); b.appendChild(el('div', 'hint', 'THE ePA HAS NO INTERFACE FOR OTHER APPS. SAVING THE PDFs IS THE SAFE WAY.'));
  b = card(P.display, '3D MODEL // PERFORMANCE');
  var DS = {fps: 0, level: 3}; try { Object.assign(DS, JSON.parse(localStorage.getItem('hvDisp') || '{}')); } catch (e) {}
  var LVN = ['', 'SIMPLE', 'BALANCED', 'DETAILED', 'ULTRA'], LVT = ['', 'Fewer organs, soft picture. Coolest and fastest.', 'Main organs, normal picture.', 'All organs, sharp picture. Default.', 'All organs, sharpest picture. Needs a good graphics card.'];
  function saveDS() { try { localStorage.setItem('hvDisp', JSON.stringify(DS)); } catch (e) {} if (window.HV3D && window.HV3D.setQuality) window.HV3D.setQuality(DS); }
  function dial(title, hint, min, max, step, val, fmt, on) { var w = el('div', 'dial'), h = el('div', 'dh'); h.appendChild(el('span', '', title)); var vv = el('b', '', fmt(val)); h.appendChild(vv); w.appendChild(h);
    var r = el('input'); r.type = 'range'; r.min = min; r.max = max; r.step = step; r.value = val; r.oninput = function () { vv.textContent = fmt(+r.value); on(+r.value); fill(); }; w.appendChild(r);
    function fill() { r.style.setProperty('--p', ((r.value - min) / (max - min) * 100) + '%'); } fill(); var hn = el('div', 'hint', hint(val)); w.appendChild(hn); r.addEventListener('input', function () { hn.textContent = hint(+r.value); }); b.appendChild(w); return r; }
  dial('REFRESH RATE', function (v) { return v >= 60 ? 'Follows your screen. Smoothest.' : 'Draws the 3D body ' + v + ' times per second. Lower = less heat and battery.'; }, 10, 60, 5, DS.fps > 0 ? DS.fps : 60, function (v) { return v >= 60 ? 'MAX' : v + ' FPS'; }, function (v) { DS.fps = v >= 60 ? 0 : v; saveDS(); });
  dial('MODEL COMPLEXITY', function (v) { return LVT[v]; }, 1, 4, 1, DS.level, function (v) { return v + ' // ' + LVN[v]; }, function (v) { DS.level = v; saveDS(); });
  var live = el('div', 'live', ''), rs = el('button', '', 'RESET TO DEFAULT'); rs.onclick = function () { DS = {fps: 0, level: 3}; saveDS(); drawer.noPush = true; settings(); }; b.appendChild(live); b.appendChild(rs);
  var lt = setInterval(function () { if (!live.isConnected) { clearInterval(lt); return; } var H3 = window.HV3D; live.textContent = H3 && H3.ready ? 'NOW: ' + H3.fps + ' FPS // ' + H3.ms + ' MS PER FRAME' : '3D NOT RUNNING (2D FALLBACK)'; }, 500);
}

/* ---------------- clock, resize, idle lock */
function tick() { var n = new Date(); $('clock').textContent = n.toLocaleDateString('de-DE') + '  ' + n.toLocaleTimeString('de-DE'); }
var rzT = null;
function onResize() { clearTimeout(rzT); rzT = setTimeout(function () { drawBg(); if (!$('app').hidden) { frames(); if (D) { if (pv('pTime')) drawTimeline(); if (pv('pLab')) renderMarkers(); if (pv('pAct')) drawActivity(); if (pv('pArch')) drawArchive(); if (pv('pProv')) drawCosts(); if (pv('pBody')) bodyLayout(); } } }, 120); }

/* ---------------- header title (same look as the J.A.R.V.I.S. HUD title: spaced orange letters, glow, white shine sweep) */
var TITLE_RUN = false;
function titleLoop() {
  if ($('app').hidden) { TITLE_RUN = false; return; }
  var c = $('hTitle'), f = fitCanvas(c), g = f.g, W = f.w, H = f.h, cx = W / 2, T = 'H . E . A . L . T . H . V . I . E . W .', ty = 34, now = Date.now();
  g.clearRect(0, 0, W, H);
  var fs = Math.min(34, W / (W < 700 ? 27 : 20)); g.font = fs + 'px Consolas,monospace'; var tw0 = g.measureText(T).width, x0 = cx - tw0 / 2;
  g.shadowColor = '#ff9a3d'; g.shadowBlur = 14 + 5 * Math.sin(now / 600); tx(g, T, cx, ty, fs, '#ff9a3d', 'center');
  var ph = (now % 3500) / 3500, sx = x0 - tw0 * 0.3 + ph * tw0 * 1.6, gr = g.createLinearGradient(sx - tw0 * 0.12, 0, sx + tw0 * 0.12, 0);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.shadowColor = '#ffffff'; g.shadowBlur = 10; tx(g, T, cx, ty, fs, gr, 'center'); g.shadowBlur = 0;
  var st = '// SECURE MEDICAL ARCHIVE //';
  tx(g, st, cx, ty + 24, W < 520 ? 9.5 : 14, 'rgba(180,230,255,.62)', 'center');
  var ws = ['Holistic', 'Analysis', 'of', 'Labs,', 'Trends,', 'Health,', 'Vitals,', 'Imaging,', 'Evidence', '&', 'Wellbeing'], parts = [];
  ws.forEach(function (w0, i) { var w = window.HV_tr ? window.HV_tr(w0) : w0; var b = 'HEALTHVIEW'.indexOf(w0[0].toUpperCase()) >= 0 && !/^(of|&)$/.test(w0); parts.push([b, w[0]]); parts.push([false, w.slice(1) + (i < ws.length - 1 ? ' ' : '')]); });
  var sz = W < 520 ? 7 : 9, fnt = function (b) { return (b ? 'bold ' : '') + sz + 'px Consolas,monospace'; }, sw = 0;
  parts.forEach(function (q) { g.font = fnt(q[0]); sw += g.measureText(q[1]).width; });
  var px = cx - sw / 2; g.textAlign = 'left'; g.fillStyle = 'rgba(255,154,61,.85)';
  parts.forEach(function (q) { g.font = fnt(q[0]); g.fillText(q[1], px, ty + 41); px += g.measureText(q[1]).width; });
  tx(g, 'HEALTHVIEW // OPEN SOURCE', cx, ty + 53, 9, 'rgba(180,230,255,.6)', 'center');
  setTimeout(function () { requestAnimationFrame(titleLoop); }, 50);
}
function startTitle() { if (!TITLE_RUN) { TITLE_RUN = true; requestAnimationFrame(titleLoop); } }

/* ---------------- marker pop-up (opened from ATTENTION, body map, area pop-ups) */
function openMarker(k) {
  var s = series(k); if (!s.length) return;
  var b = band(k, s), last = s[s.length - 1], sv = sev(last, b), kb = KB[k] || {};
  var mb = drawer(mLabel(k), mGroup(k).toUpperCase() + ' // ' + s.length + ' VALUE(S) // ' + (b ? b.src : 'NO RANGE'), function () { openMarker(k); });
  var rel = relatedFor(k)[1].filter(function (q) { return q !== k && series(q).length; });
  if (rel.length) { mb.tools.hidden = false; mb.tools.appendChild(el('span', 'hint', 'RELATED:'));
    rel.forEach(function (q) { var bt = el('button', 'hmb', mLabel(q)); bt.onclick = function () { openMarker(q); }; mb.tools.appendChild(bt); });
    var ov = el('button', 'hmb', '≡ OVERLAY ALL IN LAB TRENDS'); ov.onclick = function () { OV = [k].concat(rel); SEL = k; setOpt('pLab', 'OVERLAY'); renderMarkers(); closeModal(); }; mb.tools.appendChild(ov); }
  var st = el('div', 'stats'), vs = s.map(function (l) { return l.value; });
  [['LATEST', (k === 'bp' ? last.value + '/' + last.value2 : fmtV(last.value)) + ' ' + last.unit, SEVC[sv.lvl]], ['STATUS', SEVN[sv.lvl] + (sv.dev ? ' (' + Math.round(sv.dev * 100) + '% ' + (sv.dir === 'low' ? 'BELOW' : 'ABOVE') + ')' : ''), SEVC[sv.lvl]],
    ['DATE', fmtD(last.date)], ['LOWEST', fmtV(Math.min.apply(0, vs))], ['HIGHEST', fmtV(Math.max.apply(0, vs))],
    ['RANGE', b ? (b.lo != null ? fmtV(b.lo) : '') + (b.lo != null && b.hi != null ? ' - ' : b.hi != null ? '< ' : '> ') + (b.hi != null ? fmtV(b.hi) : '') : '-']].forEach(function (x) {
    var d = el('div', '', x[0]), v = el('b', '', x[1]); if (x[2]) v.style.color = x[2]; d.appendChild(v); st.appendChild(d); });
  mb.appendChild(st);
  var ch = el('div', 'chart'), cv = el('canvas'); ch.appendChild(cv); mb.appendChild(ch);
  var hits = [];
  requestAnimationFrame(function () { var keep = LABHITS; hits = chartMarker(cv, k); LABHITS = keep; });
  cv.addEventListener('mousemove', function (e) { var r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, best = null, bd = 14;
    hits.forEach(function (h) { var d = Math.hypot(h.x - x, h.y - y); if (d < bd) { bd = d; best = h; } });
    if (best) { var l = best.l, f = fileById(l.src); cv.style.cursor = 'pointer'; showTip(e.clientX, e.clientY, [fmtV(l.value) + ' ' + l.unit + ' // ' + SEVN[sev(l).lvl], fmtD(l.date) + (l.ref ? ' // REF ' + l.ref : ''), 'READ FROM ' + l.how.toUpperCase(), f ? f.name : '', 'CLICK = OPEN DOCUMENT']); }
    else { hideTip(); cv.style.cursor = ''; } });
  cv.addEventListener('mouseleave', hideTip);
  cv.addEventListener('click', function (e) { var r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    hits.forEach(function (h) { if (Math.hypot(h.x - x, h.y - y) < 12) { var f = fileById(h.l.src); if (f) openFiles(f.name, [f]); } }); });
  var info = el('div'); para(info, 'WHAT IT IS //', kb.what); para(info, 'HIGH //', kb.high); para(info, 'LOW //', kb.low); para(info, 'NOTE //', kb.tip); link(info, kb.url);
  if (/ferritin|tsat|iron|transf/.test(k) && geneticQuals().length) para(info, 'GENETICS //', (KB.hfe || {}).high);
  mb.appendChild(info);
  mb.appendChild(el('div', 'sec', 'ALL VALUES // CLICK A ROW TO OPEN THE DOCUMENT'));
  var t = el('table', 't'), hr = el('tr'); ['DATE', 'VALUE', 'UNIT', 'LAB RANGE', 'STATUS', 'READ BY', 'DOCUMENT'].forEach(function (h) { hr.appendChild(el('th', '', h)); }); t.appendChild(hr);
  s.slice().reverse().forEach(function (l) { var tr = el('tr', 'cl'), sl = sev(l), f = fileById(l.src);
    [fmtD(l.date), k === 'bp' ? l.value + '/' + l.value2 : fmtV(l.value), l.unit, l.ref || '-', SEVN[sl.lvl], l.how.toUpperCase(), f ? f.name : '-'].forEach(function (v, i) { var td = el('td', '', v); if (i === 4) td.style.color = SEVC[sl.lvl]; tr.appendChild(td); });
    tr.onclick = function () { if (f) openFiles(f.name, [f]); }; t.appendChild(tr); });
  mb.appendChild(t);
}

/* ---------------- activity options */
var SERN = {steps: ['STEPS', '/DAY'], dist_km: ['DISTANCE', 'KM'], active_kcal: ['ACTIVE ENERGY', 'KCAL'], floors: ['FLOORS', ''], exercise_min: ['EXERCISE', 'MIN'], stand_min: ['STAND', 'MIN'],
  hr: ['HEART RATE', 'BPM'], rest_hr: ['RESTING HR', 'BPM'], walk_hr: ['WALKING HR', 'BPM'], hrv: ['HRV', 'MS'], spo2: ['BLOOD OXYGEN', '%'], vo2: ['VO2 MAX', ''], resp: ['BREATHING', '/MIN'],
  bp_sys: ['BP SYSTOLIC', 'MMHG'], bp_dia: ['BP DIASTOLIC', 'MMHG'], weight: ['WEIGHT', 'KG'], bmi: ['BMI', ''], fat_pct: ['BODY FAT', '%'], sleep_h: ['SLEEP', 'H'],
  audio_db: ['HEADPHONE VOLUME', 'DB'], env_db: ['ENVIRONMENT NOISE', 'DB'], walk_speed: ['WALKING SPEED', 'KM/H'], temp: ['BODY TEMP', '°C']};
function actOpts() {
  var a = D.activity || {}, o = [];
  if ((a.steps || []).length) o.push('STEPS', 'CALENDAR', 'WEEKDAY');
  if ((a.audio_db || []).length || (a.env_db || []).length) o.push('HEARING');
  if (Object.keys(a).length) o.push('METRICS');
  if (!o.length) o.push('NO DATA');
  $('pAct').setAttribute('data-opts', o.join('|'));
}
function drawActivity() {
  var c = $('cAct'), f = fitCanvas(c), g = f.g, W = f.w, H = f.h, act = D.activity || {}, st = act.steps || [], info = D.apple_info || {}, mode = opt('pAct');
  g.clearRect(0, 0, W, H);
  var note = (info.exports || 0) + ' EXPORT(S) // ' + (info.first ? fmtD(info.first) + ' - ' + fmtD(info.last) : '-') + ' // ' + Object.keys(act).length + ' DATA TYPES';
  if (mode === 'HEARING') { drawHearing(g, W, H, act); $('actNote').textContent = note + ' // WHO SAFE LISTENING: 80 DB FOR 40 H PER WEEK'; return; }
  if (mode === 'METRICS' || mode === 'NO DATA') { drawMetrics(g, W, H, act); $('actNote').textContent = note + (st.length ? '' : ' // NO STEPS IN THE EXPORT: IPHONE SETTINGS > PRIVACY > MOTION & FITNESS > FITNESS TRACKING ON'); return; }
  if (!st.length) return;
  var mx = Math.max.apply(0, st.map(function (x) { return x[1]; })), avg = st.reduce(function (a, x) { return a + x[1]; }, 0) / st.length;
  if (mode === 'CALENDAR' && H > W * 1.1) { drawCalTall(g, W, H, st); $('actNote').textContent = note; return; }
  if (mode === 'CALENDAR') {
    var d0 = new Date(st[0][0] + 'T12:00:00'), d1 = new Date(st[st.length - 1][0] + 'T12:00:00'), map = {}; st.forEach(function (x) { map[x[0]] = x[1]; });
    var start = new Date(d0); start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    var weeks = Math.ceil((d1 - start) / (7 * 864e5)) + 1, L = 26, T = 18, cs = Math.max(4, Math.min(26, (W - L - 6) / weeks, (H - T - 22) / 7) - 2), lastM = -1;
    ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'].forEach(function (d, i) { if (i % 2 === 0) tx(g, d, 2, T + i * (cs + 2) + cs * .75, 9, DIM); });
    for (var w = 0; w < weeks; w++) for (var dd = 0; dd < 7; dd++) {
      var day = new Date(start.getTime() + (w * 7 + dd) * 864e5), k = day.getFullYear() + '-' + ('0' + (day.getMonth() + 1)).slice(-2) + '-' + ('0' + day.getDate()).slice(-2), v = map[k], x = L + w * (cs + 2), y = T + dd * (cs + 2);
      g.fillStyle = v == null ? 'rgba(25,211,255,.05)' : mix('#0b3346', '#8fe6b8', Math.min(1, v / 12000)); g.fillRect(x, y, cs, cs);
      if (dd === 0 && day.getMonth() !== lastM) { lastM = day.getMonth(); tx(g, day.toLocaleDateString('en', {month: 'short'}).toUpperCase() + ' ' + day.getFullYear(), x, 11, 9, DIM); }
    }
    tx(g, 'LESS', W - 122, H - 4, 9, DIM); for (var q = 0; q < 5; q++) { g.fillStyle = mix('#0b3346', '#8fe6b8', q / 4); g.fillRect(W - 92 + q * 13, H - 13, 11, 11); } tx(g, 'MORE', W - 26, H - 4, 9, DIM);
  } else if (mode === 'WEEKDAY') {
    var sum = [0, 0, 0, 0, 0, 0, 0], cnt = [0, 0, 0, 0, 0, 0, 0], N = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
    st.forEach(function (x) { var wd = (new Date(x[0] + 'T12:00:00').getDay() + 6) % 7; sum[wd] += x[1]; cnt[wd]++; });
    var av = sum.map(function (s, i) { return cnt[i] ? s / cnt[i] : 0; }), m2 = Math.max.apply(0, av) || 1, bw = (W - 50) / 7, best = av.indexOf(m2), low = av.indexOf(Math.min.apply(0, av.filter(function (v, i) { return cnt[i]; })));
    av.forEach(function (v, i) { var h = v / m2 * (H - 50); g.fillStyle = i === best ? G : i === low ? O : C; g.globalAlpha = .85; g.fillRect(40 + i * bw + 6, H - 22 - h, bw - 12, h); g.globalAlpha = 1;
      tx(g, Math.round(v), 40 + i * bw + bw / 2, H - 26 - h, 10, '#fff', 'center'); tx(g, N[i], 40 + i * bw + bw / 2, H - 6, 10, DIM, 'center'); });
    tx(g, 'AVERAGE STEPS BY WEEKDAY // MOST ACTIVE ' + N[best] + ' // LEAST ' + N[low], 40, 11, 10, C);
  } else {
    var L2 = 40, B = 18, T2 = 18, bw2 = (W - L2 - 6) / st.length;
    st.forEach(function (x, i) { var h = (x[1] / mx) * (H - T2 - B); g.fillStyle = x[1] >= 10000 ? G : x[1] >= 5000 ? C : 'rgba(60,190,235,.4)'; g.fillRect(L2 + i * bw2, H - B - h, Math.max(1, bw2 - 1), h); });
    var ya = H - B - (avg / mx) * (H - T2 - B); g.strokeStyle = O; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(L2, ya); g.lineTo(W - 4, ya); g.stroke(); g.setLineDash([]);
    var y10 = H - B - (10000 / mx) * (H - T2 - B); if (y10 > T2) { g.strokeStyle = 'rgba(143,230,184,.4)'; g.beginPath(); g.moveTo(L2, y10); g.lineTo(W - 4, y10); g.stroke(); tx(g, '10K GOAL', L2 + 2, y10 - 2, 9, G); }
    tx(g, 'AVG ' + Math.round(avg), W - 6, ya - 4, 10, O, 'right'); tx(g, String(Math.round(mx)), L2 - 4, T2 + 6, 10, DIM, 'right'); tx(g, '0', L2 - 4, H - B, 10, DIM, 'right');
    tx(g, fmtD(st[0][0]), L2, H - 4, 10, DIM); tx(g, fmtD(st[st.length - 1][0]), W - 4, H - 4, 10, DIM, 'right'); tx(g, 'STEPS PER DAY', L2, 11, 10, C);
  }
  $('actNote').textContent = note;
}
function drawCalTall(g, W, H, st) {   // weeks run top to bottom so a tall box is filled
  var d0 = new Date(st[0][0] + 'T12:00:00'), d1 = new Date(st[st.length - 1][0] + 'T12:00:00'), map = {}; st.forEach(function (x) { map[x[0]] = x[1]; });
  var start = new Date(d0); start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  var weeks = Math.ceil((d1 - start) / (7 * 864e5)) + 1, L = 50, T = 18, cs = Math.max(3, Math.min((W - L - 6) / 7, (H - T - 26) / weeks) - 2), lastM = -1;
  ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'].forEach(function (d, i) { tx(g, d, L + i * (cs + 2) + cs / 2, 11, 9, DIM, 'center'); });
  for (var w = 0; w < weeks; w++) for (var dd = 0; dd < 7; dd++) {
    var day = new Date(start.getTime() + (w * 7 + dd) * 864e5), k = day.getFullYear() + '-' + ('0' + (day.getMonth() + 1)).slice(-2) + '-' + ('0' + day.getDate()).slice(-2), v = map[k], x = L + dd * (cs + 2), y = T + w * (cs + 2);
    g.fillStyle = v == null ? 'rgba(25,211,255,.05)' : mix('#0b3346', '#8fe6b8', Math.min(1, v / 12000)); g.fillRect(x, y, cs, cs);
    if (dd === 0 && day.getMonth() !== lastM) { lastM = day.getMonth(); if (cs > 5 || day.getMonth() % 3 === 0) tx(g, day.toLocaleDateString('en', {month: 'short'}).toUpperCase() + " '" + String(day.getFullYear()).slice(2), 2, y + Math.min(cs, 9), 9, DIM); }
  }
  tx(g, 'LESS', W - 122, H - 4, 9, DIM); for (var q = 0; q < 5; q++) { g.fillStyle = mix('#0b3346', '#8fe6b8', q / 4); g.fillRect(W - 92 + q * 13, H - 13, 11, 11); } tx(g, 'MORE', W - 26, H - 4, 9, DIM);
}
function drawMetrics(g, W, H, act) {
  var keys = Object.keys(SERN).filter(function (k) { return (act[k] || []).length; }).concat(Object.keys(act).filter(function (k) { return !SERN[k]; }));
  if (!keys.length) { tx(g, 'NO APPLE HEALTH DATA', W / 2, H / 2, 12, DIM, 'center'); return; }
  var cols = Math.max(1, Math.min(4, Math.floor(W / 190))), rows = Math.ceil(keys.length / cols), cw = W / cols, ch = Math.max(60, Math.min(170, H / rows));
  keys.forEach(function (k, i) {
    var x = (i % cols) * cw, y = Math.floor(i / cols) * ch, s = act[k], vals = s.map(function (r) { return r[1]; }), avg = vals.reduce(function (a, v) { return a + v; }, 0) / vals.length, mn = Math.min.apply(0, vals), mx = Math.max.apply(0, vals);
    g.strokeStyle = 'rgba(25,211,255,.15)'; g.strokeRect(x + 2, y + 2, cw - 4, ch - 4);
    tx(g, (SERN[k] || [k.toUpperCase()])[0], x + 8, y + 15, 10, C); tx(g, fmtV(vals[vals.length - 1]) + ' ' + (SERN[k] || ['', ''])[1], x + cw - 8, y + 15, 11, '#fff', 'right');
    tx(g, 'AVG ' + fmtV(avg) + ' // ' + s.length + ' DAYS // ' + s[0][0].slice(0, 4) + (s[s.length - 1][0].slice(0, 4) !== s[0][0].slice(0, 4) ? '-' + s[s.length - 1][0].slice(0, 4) : ''), x + 8, y + ch - 7, 9, DIM);
    var sx0 = x + 8, sw = cw - 16, sy0 = y + 20, sh = ch - 34; g.strokeStyle = O; g.lineWidth = 1.5; g.beginPath();
    vals.forEach(function (v, j) { var px = sx0 + (vals.length > 1 ? j / (vals.length - 1) : .5) * sw, py = sy0 + sh - (mx > mn ? (v - mn) / (mx - mn) : .5) * sh; if (j) g.lineTo(px, py); else g.moveTo(px, py); }); g.stroke(); g.lineWidth = 1;
  });
}
function drawHearing(g, W, H, act) {
  var s = (act.audio_db || []).length ? act.audio_db : act.env_db, L = 40, T = 18, B = 18;
  if (!s || !s.length) return;
  var t0 = t2ms(s[0][0]), t1 = t2ms(s[s.length - 1][0]); if (t1 - t0 < 864e5 * 20) { t0 -= 864e5 * 10; t1 += 864e5 * 10; }
  var lo = 50, hi = 105, X = function (t) { return L + (t - t0) / (t1 - t0) * (W - L - 10); }, Yv = function (v) { return T + (1 - (v - lo) / (hi - lo)) * (H - T - B); };
  [[85, R, 'RISK 85+'], [80, O, 'WHO LIMIT 80 DB (40 H/WEEK)'], [70, Y, '70']].forEach(function (b) { g.strokeStyle = b[1]; g.globalAlpha = .5; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(L, Yv(b[0])); g.lineTo(W - 10, Yv(b[0])); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; tx(g, b[2], W - 12, Yv(b[0]) - 3, 9, b[1], 'right'); });
  [60, 70, 80, 90, 100].forEach(function (v) { tx(g, v + '', L - 5, Yv(v) + 3, 9, DIM, 'right'); });
  s.forEach(function (r) { var v = r[1], x = X(t2ms(r[0])), col = v >= 85 ? R : v >= 80 ? O : v >= 70 ? Y : G;
    if (r.length >= 4) { g.strokeStyle = col; g.globalAlpha = .35; g.beginPath(); g.moveTo(x, Yv(Math.max(lo, r[2]))); g.lineTo(x, Yv(Math.min(hi, r[3]))); g.stroke(); g.globalAlpha = 1; }
    g.fillStyle = col; g.beginPath(); g.arc(x, Yv(Math.max(lo, Math.min(hi, v))), 3.5, 0, 7); g.fill(); });
  var ya = new Date(t0).getFullYear(), yz = new Date(t1).getFullYear(); for (var y = ya; y <= yz + 1; y++) { var xx = X(Date.UTC(y, 0, 1)); if (xx > L && xx < W - 10) tx(g, String(y), xx, H - 4, 10, DIM, 'center'); }
  var over = s.filter(function (r) { return r[1] >= 80; }).length;
  tx(g, ((act.audio_db || []).length ? 'HEADPHONE VOLUME' : 'NOISE') + ' // DAILY AVERAGE DB // ' + s.length + ' DAYS // ' + over + ' DAYS AT 80+ DB', L, 11, 10, C);
}

/* ---------------- cost heatmap (provider x month) */
function drawCostHeat(g, W, H, cs) {
  var who = {}, months = [], m0, m1; cs.forEach(function (c) { var m = (c.date || '').slice(0, 7); if (!m) return; (who[c.who] = who[c.who] || {})[m] = (who[c.who][m] || 0) + c.amount; if (!m0 || m < m0) m0 = m; if (!m1 || m > m1) m1 = m; });
  if (!m0) return;
  var y = +m0.slice(0, 4), mo = +m0.slice(5, 7); while (true) { var k = y + '-' + ('0' + mo).slice(-2); months.push(k); if (k >= m1) break; mo++; if (mo > 12) { mo = 1; y++; } }
  var names = Object.keys(who).sort(function (a, b) { var sa = 0, sb = 0; Object.keys(who[a]).forEach(function (m) { sa += who[a][m]; }); Object.keys(who[b]).forEach(function (m) { sb += who[b][m]; }); return sb - sa; });
  var L = Math.min(190, W * .32), T = 30, rh = Math.min(26, (H - T - 18) / names.length), cw = (W - L - 70) / months.length, mx = 1;
  names.forEach(function (n) { Object.keys(who[n]).forEach(function (m) { mx = Math.max(mx, who[n][m]); }); });
  months.forEach(function (m, j) { if (m.slice(5) === '01' || j === 0) { tx(g, m.slice(0, 4), L + cw * j, T - 4, 9, DIM); g.strokeStyle = 'rgba(25,211,255,.15)'; g.beginPath(); g.moveTo(L + cw * j, T); g.lineTo(L + cw * j, T + rh * names.length); g.stroke(); } });
  names.forEach(function (n, i) { var yy = T + i * rh, tot = 0; tx(g, n.length > 26 ? n.slice(0, 25) + '…' : n, L - 6, yy + rh / 2 + 4, 10, DIM, 'right');
    months.forEach(function (m, j) { var v = who[n][m] || 0; tot += v; g.fillStyle = v ? mix('#3a2410', '#ff9a3d', Math.sqrt(v / mx)) : 'rgba(25,211,255,.04)'; g.fillRect(L + cw * j + .5, yy + 1, Math.max(1, cw - 1), rh - 2);
      if (v) COSTHITS.push({x: L + cw * j, w: cw, y: yy, h: rh, t: [n, m + ': ' + eur(v)]}); });
    tx(g, Math.round(tot) + '€', W - 4, yy + rh / 2 + 4, 10, '#fff', 'right'); });
}

/* ---------------- body map (hologram sized from height, weight and sex; callouts from labs, diagnoses and documents) */
var AREAS = [
  {id: 'head', name: 'SLEEP, JAW & TEETH', pt: [0, .075], icd: ['G47', 'F45', 'K0'], files: /schlaf|sleep|kiefer|schnarch|zahn|parodont|optg|psi bogen/i},
  {id: 'thyroid', name: 'THYROID', pt: [0, .142], labs: ['tsh']},
  {id: 'lungs', name: 'AIRWAYS & ALLERGY', pt: [-.042, .225], icd: ['J'], files: /allerg|pollen/i},
  {id: 'shoulder', name: 'SHOULDER', pt: [.108, .19], files: /shoulder|schulter/i},
  {id: 'heart', name: 'HEART & CIRCULATION', pt: [.02, .245], labs: ['bp', 'qtc', 'qrs', 'pq', 'qt', 'ecg_hr'], icd: ['I']},
  {id: 'liver', name: 'LIVER & IRON', pt: [-.038, .3], labs: ['ferritin', 'tsat', 'iron', 'transf', 'ggt', 'alt', 'ast', 'ap', 'ldh', 'bili'], hfe: true},
  {id: 'stomach', name: 'STOMACH & GUT', pt: [.035, .305], icd: ['K2', 'R12'], labs: ['ifob']},
  {id: 'metab', name: 'METABOLISM & LIPIDS', pt: [.0, .335], labs: ['glucose', 'hba1c', 'chol', 'hdl', 'ldl', 'trig', 'uric'], icd: ['E']},
  {id: 'kidney', name: 'KIDNEYS & STONES', pt: [.042, .355], labs: ['crea', 'egfr'], files: /stone|stein|niere/i},
  {id: 'spine', name: 'LOWER BACK', pt: [0, .405], icd: ['M'], files: /mri|ruecken|rücken|chiro|physio|wirbel|lumbar/i},
  {id: 'uro', name: 'PROSTATE & UROLOGY', pt: [0, .485], labs: ['psa'], icd: ['N', 'Z87', 'B']},
  {id: 'blood', name: 'BLOOD & VITAMINS', pt: [-.142, .37], labs: ['vitd', 'b12', 'folate', 'hgb', 'hct', 'rbc', 'wbc', 'plt', 'mcv', 'mch', 'mchc', 'rdw', 'neut_p', 'lymph_p', 'mono_p', 'eos_p', 'baso_p', 'retic']},
  {id: 'immune', name: 'INFECTIONS & VACCINES', pt: [.14, .37], quals: true, files: /corona|impf|vaccin|covid/i},
  {id: 'legs', name: 'BODY & ACTIVITY', pt: [.05, .72], body: true}
];
var BODY = {areas: [], boxes: [], fig: null, key: ''};
function shortText(t, n) { t = String(t).replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
function bodyAreas() {
  var lat = latestPerKey(), p = D.person || {};
  return AREAS.map(function (a) {
    var o = {a: a, lines: [], lvl: -1, keys: [], dx: [], files: [], quals: []};
    (a.labs || []).forEach(function (k) { if (lat[k]) o.keys.push(k); });
    var iss = o.keys.map(function (k) { return {k: k, l: lat[k], s: sev(lat[k])}; }).filter(function (x) { return x.s.lvl; }).sort(function (x, y) { return y.s.lvl - x.s.lvl; });
    iss.slice(0, 2).forEach(function (x) { o.lines.push([(x.s.dir === 'low' ? '▼ ' : '▲ ') + shortText(mLabel(x.k).replace(/\s*\(.*\)/, ''), 16) + ' ' + (x.k === 'bp' ? x.l.value + '/' + x.l.value2 : fmtV(x.l.value)) + ' (' + x.l.date.slice(0, 4) + ')', SEVC[x.s.lvl]]); o.lvl = Math.max(o.lvl, x.s.lvl); });
    if (o.keys.length && !iss.length) { o.lines.push(['✓ ' + o.keys.length + ' VALUE(S) IN RANGE', G]); o.lvl = Math.max(o.lvl, 0); }
    else if (iss.length > 2) o.lines.push(['+' + (iss.length - 2) + ' MORE OUT OF RANGE', DIM]);
    if (a.icd) D.diagnoses.forEach(function (d) { if (a.icd.some(function (c) { return d.code.indexOf(c) === 0; })) o.dx.push(d); });
    if (a.id === 'head') o.dx = o.dx.filter(function (d) { return !/^F45/.test(d.code) || /bruxis/i.test(d.text); });
    o.dx.slice(0, 2).forEach(function (d) { o.lines.push(['DX ' + d.code + ' ' + shortText(d.text, 24), Y]); }); if (o.dx.length) o.lvl = Math.max(o.lvl, 1);
    if (a.hfe) geneticQuals().forEach(function (q, i) { if (!i) o.lines.push(['GENE HFE ' + geneticQuals().map(function (x) { return x.label.split(' ')[2]; }).join('/') + ' ' + q.result.toUpperCase().slice(0, 6), '#b9a7ff']); o.lvl = Math.max(o.lvl, 1); });
    if (a.quals) { var q = {}; D.quals.forEach(function (x) { if (!/^hfe/.test(x.key) && (!q[x.key] || q[x.key].date < x.date)) q[x.key] = x; }); var qk = Object.keys(q);
      if (qk.length) { var neg = qk.filter(function (k) { return /negativ|no reactiv|no reactor/i.test(q[k].result); }).length; o.lines.push([(neg === qk.length ? '✓ ' : '') + neg + '/' + qk.length + ' SCREENS NEGATIVE', neg === qk.length ? G : O]); o.lvl = Math.max(o.lvl, neg === qk.length ? 0 : 2); o.quals = qk.map(function (k) { return q[k]; }); } }
    if (a.files) { o.files = D.files.filter(function (f) { return !f.dup && a.files.test(f.rel); }); if (o.files.length) { var ys = o.files.map(function (f) { return (f.date || '').slice(0, 4); }).filter(Boolean).sort();
      o.lines.push([o.files.length + ' DOC(S) // ' + ys[0] + (ys[ys.length - 1] !== ys[0] ? '-' + ys[ys.length - 1] : '') + (o.files.some(function (f) { return f.ext === 'dicom'; }) ? ' // MRI' : ''), C]); if (o.lvl < 0) o.lvl = -2; } }
    if (a.body) { var wt = p.weight, h = p.height_m; if (wt && h) { var bmi = wt[1] / (h * h); o.lines.push([Math.round(h * 100) + ' CM // ' + Math.round(wt[1]) + ' KG // BMI ' + bmi.toFixed(1), bmi < 25 ? G : bmi < 30 ? Y : O]); o.lvl = Math.max(o.lvl, bmi < 25 ? 0 : bmi < 30 ? 1 : 2); }
      var st = (D.activity || {}).steps || []; if (st.length) { var av = st.reduce(function (s, x) { return s + x[1]; }, 0) / st.length; o.lines.push(['STEPS ' + Math.round(av) + '/DAY (' + st[0][0].slice(0, 4) + ')', av < 5000 ? Y : G]); } }
    o.col = o.lvl >= 0 ? SEVC[o.lvl] : C;
    return o;
  }).filter(function (o) { return o.lines.length && (opt('pBody') !== 'ISSUES' || o.lvl >= 1); });
}
function bodyShape() {
  var p = D.person || {}, h = p.height_m || 1.8, w = p.weight ? p.weight[1] : 75, bmi = w / (h * h), male = p.sex !== 'female';
  var wf = Math.max(.85, Math.min(1.45, Math.sqrt(bmi / 22))), belly = Math.max(0, bmi - 24) / 10 * .028, sh = male ? 1.08 : .94, hip = male ? .96 : 1.1;
  var R = [[0, 0], [.038, .006], [.055, .03], [.057, .06], [.052, .085], [.042, .105], [.03, .118], [.028, .128], [.03, .14], [.07 * sh, .152], [.11 * sh, .163], [.13 * sh, .18],
    [.137 * sh, .22], [.14 * sh, .27], [.145, .32], [.152, .37], [.158, .42], [.163, .46], [.168, .485], [.166, .515], [.155, .53], [.143, .52], [.138, .49],
    [.13, .46], [.122, .41], [.113, .36], [.108 * sh, .31], [.104 * sh, .255], [.098 * sh, .225], [.096, .27], [.092 + belly, .32], [.094 + belly * 1.25, .36], [.096 * hip + belly * .9, .40], [.1 * hip, .44],
    [.102 * hip, .48], [.098 * hip, .54], [.09, .62], [.08, .70], [.075, .78], [.068, .86], [.064, .93], [.082, .975], [.08, .995], [.04, .997], [.036, .96],
    [.034, .9], [.03, .8], [.026, .72], [.02, .62], [.012, .535], [0, .52]];
  R = R.map(function (q) { return [q[0] * (q[1] > .125 ? wf : 1), q[1]]; });
  var L = R.slice(1, -1).reverse().map(function (q) { return [-q[0], q[1]]; });
  return {pts: R.concat(L), wf: wf, bmi: bmi, h: h, w: w, male: male};
}
/* ---------------- avatar: high-res render in depth layers (bg / shell / bones / organs) -> slow turntable + mouse control, beating heart, blood flow */
var AVMETA = {"w":1400,"h":2400,"anch":{"head":[0.5,0.1092],"thyroid":[0.5,0.195],"lungs":[0.4214,0.2917],"shoulder":[0.6614,0.2508],"heart":[0.5271,0.3042],"liver":[0.4286,0.3625],"stomach":[0.5679,0.375],"metab":[0.4857,0.3896],"kidney":[0.5686,0.4033],"spine":[0.5,0.4417],"uro":[0.5,0.4942],"blood":[0.2986,0.4167],"immune":[0.7186,0.4792],"legs":[0.57,0.7092]},"art":[[[0.5214,0.2875],[0.5202,0.282],[0.5185,0.274],[0.5161,0.2659],[0.5129,0.2604],[0.5079,0.2578],[0.5017,0.2568],[0.4957,0.2576],[0.4914,0.2604],[0.4896,0.2653],[0.4892,0.2721],[0.4896,0.2809],[0.49,0.2917],[0.4904,0.3051],[0.4912,0.321],[0.492,0.3378],[0.4929,0.3542],[0.4935,0.3705],[0.4942,0.3872],[0.4949,0.4031],[0.4957,0.4167],[0.4968,0.4278],[0.498,0.4372],[0.4992,0.4447],[0.5,0.45]],[[0.5,0.45],[0.508,0.4541],[0.5195,0.4599],[0.5319,0.467],[0.5429,0.475],[0.5522,0.4832],[0.561,0.4919],[0.5686,0.5026],[0.5743,0.5167],[0.5776,0.5349],[0.5791,0.5565],[0.5792,0.58],[0.5786,0.6042],[0.5766,0.6295],[0.5733,0.6565],[0.5698,0.6834],[0.5671,0.7083],[0.5659,0.7301],[0.5653,0.75],[0.5649,0.7699],[0.5643,0.7917],[0.5629,0.8178],[0.5613,0.8466],[0.56,0.874],[0.56,0.8958],[0.562,0.9108],[0.5654,0.9211],[0.569,0.9282],[0.5714,0.9333]],[[0.4943,0.2667],[0.4992,0.2608],[0.5062,0.2523],[0.5134,0.2427],[0.5186,0.2333],[0.5208,0.2243],[0.5212,0.2148],[0.5211,0.2053],[0.5214,0.1958],[0.5223,0.1864],[0.5232,0.1768],[0.5243,0.1674],[0.5257,0.1583],[0.5281,0.1497],[0.5311,0.1414],[0.5335,0.1332],[0.5343,0.125],[0.5323,0.1159],[0.5284,0.1062],[0.5242,0.0977],[0.5214,0.0917]],[[0.4943,0.2625],[0.5114,0.2586],[0.536,0.2529],[0.5626,0.2478],[0.5857,0.2458],[0.6045,0.2473],[0.6218,0.251],[0.6371,0.2574],[0.65,0.2667],[0.6599,0.2798],[0.6671,0.2964],[0.6729,0.3147],[0.6786,0.3333],[0.6843,0.3526],[0.6894,0.3732],[0.6941,0.3936],[0.6986,0.4125],[0.7028,0.4294],[0.7067,0.4451],[0.7105,0.4601],[0.7143,0.475],[0.7183,0.4899],[0.7223,0.5044],[0.7263,0.5188],[0.73,0.5333],[0.7337,0.5493],[0.7374,0.5661],[0.7406,0.5812],[0.7429,0.5917]],[[0.5,0.45],[0.492,0.4541],[0.4805,0.4599],[0.4681,0.467],[0.4571,0.475],[0.4478,0.4832],[0.439,0.4919],[0.4314,0.5026],[0.4257,0.5167],[0.4224,0.5349],[0.4209,0.5565],[0.4208,0.58],[0.4214,0.6042],[0.4234,0.6295],[0.4267,0.6565],[0.4302,0.6834],[0.4329,0.7083],[0.4341,0.7301],[0.4347,0.75],[0.4351,0.7699],[0.4357,0.7917],[0.4371,0.8178],[0.4387,0.8466],[0.44,0.874],[0.44,0.8958],[0.438,0.9108],[0.4346,0.9211],[0.431,0.9282],[0.4286,0.9333]],[[0.4943,0.2667],[0.4917,0.2608],[0.488,0.2523],[0.4842,0.2427],[0.4814,0.2333],[0.48,0.2243],[0.4795,0.2148],[0.4792,0.2053],[0.4786,0.1958],[0.4777,0.1864],[0.4768,0.1768],[0.4757,0.1674],[0.4743,0.1583],[0.4719,0.1497],[0.4689,0.1414],[0.4665,0.1332],[0.4657,0.125],[0.4677,0.1159],[0.4716,0.1062],[0.4758,0.0977],[0.4786,0.0917]],[[0.4943,0.2625],[0.4795,0.2586],[0.4583,0.2529],[0.4351,0.2478],[0.4143,0.2458],[0.3963,0.2473],[0.3789,0.251],[0.3632,0.2574],[0.35,0.2667],[0.3401,0.2798],[0.3329,0.2964],[0.3271,0.3147],[0.3214,0.3333],[0.3157,0.3526],[0.3106,0.3732],[0.3059,0.3936],[0.3014,0.4125],[0.2972,0.4294],[0.2933,0.4451],[0.2895,0.4601],[0.2857,0.475],[0.2817,0.4899],[0.2777,0.5044],[0.2737,0.5188],[0.27,0.5333],[0.2663,0.5493],[0.2626,0.5661],[0.2594,0.5812],[0.2571,0.5917]]],"ven":[[[0.5071,0.45],[0.5078,0.4447],[0.5087,0.4372],[0.5095,0.4278],[0.51,0.4167],[0.5099,0.4029],[0.5096,0.3867],[0.509,0.3699],[0.5086,0.3542],[0.5082,0.3388],[0.5078,0.3232],[0.5074,0.3095],[0.5071,0.3]],[[0.5129,0.45],[0.5205,0.4541],[0.5314,0.4599],[0.5435,0.467],[0.5543,0.475],[0.5641,0.4832],[0.5737,0.4919],[0.5823,0.5026],[0.5886,0.5167],[0.5921,0.5349],[0.5936,0.5565],[0.5936,0.58],[0.5929,0.6042],[0.5909,0.6295],[0.5875,0.6565],[0.584,0.6834],[0.5814,0.7083],[0.5805,0.7301],[0.5804,0.75],[0.5805,0.7699],[0.58,0.7917],[0.5781,0.8178],[0.5755,0.8466],[0.5734,0.874],[0.5729,0.8958],[0.575,0.9108],[0.5788,0.9211],[0.5829,0.9282],[0.5857,0.9333]],[[0.5071,0.2708],[0.512,0.2641],[0.519,0.2544],[0.5262,0.2436],[0.5314,0.2333],[0.5339,0.2239],[0.5348,0.2143],[0.5351,0.2049],[0.5357,0.1958],[0.5367,0.1872],[0.5377,0.1789],[0.5387,0.1707],[0.54,0.1625],[0.542,0.1543],[0.5446,0.1461],[0.5466,0.1378],[0.5471,0.1292],[0.5453,0.1192],[0.5419,0.1083],[0.5382,0.0985],[0.5357,0.0917]],[[0.5071,0.2667],[0.5229,0.2636],[0.5457,0.2591],[0.5706,0.2552],[0.5929,0.2542],[0.6121,0.2561],[0.6307,0.2599],[0.6475,0.2661],[0.6614,0.275],[0.6716,0.2874],[0.6787,0.3029],[0.6843,0.32],[0.69,0.3375],[0.696,0.3557],[0.7015,0.375],[0.7066,0.3943],[0.7114,0.4125],[0.7158,0.4291],[0.7196,0.4448],[0.7233,0.46],[0.7271,0.475],[0.7312,0.4899],[0.7353,0.5044],[0.7392,0.5188],[0.7429,0.5333],[0.7463,0.5493],[0.7496,0.5661],[0.7523,0.5812],[0.7543,0.5917]],[[0.5129,0.45],[0.5,0.4541],[0.4814,0.4599],[0.4618,0.467],[0.4457,0.475],[0.4341,0.4832],[0.4246,0.4919],[0.4171,0.5026],[0.4114,0.5167],[0.4079,0.5349],[0.4064,0.5565],[0.4064,0.58],[0.4071,0.6042],[0.4091,0.6295],[0.4125,0.6565],[0.416,0.6834],[0.4186,0.7083],[0.4195,0.7301],[0.4196,0.75],[0.4195,0.7699],[0.42,0.7917],[0.4219,0.8178],[0.4245,0.8466],[0.4266,0.874],[0.4271,0.8958],[0.425,0.9108],[0.4212,0.9211],[0.4171,0.9282],[0.4143,0.9333]],[[0.5071,0.2708],[0.4994,0.2641],[0.4881,0.2544],[0.4767,0.2436],[0.4686,0.2333],[0.4651,0.2239],[0.4643,0.2143],[0.4646,0.2049],[0.4643,0.1958],[0.4633,0.1872],[0.4623,0.1789],[0.4613,0.1707],[0.46,0.1625],[0.458,0.1543],[0.4554,0.1461],[0.4534,0.1378],[0.4529,0.1292],[0.4547,0.1192],[0.4581,0.1083],[0.4618,0.0985],[0.4643,0.0917]],[[0.5071,0.2667],[0.4884,0.2636],[0.4614,0.2591],[0.4323,0.2552],[0.4071,0.2542],[0.3869,0.2561],[0.3684,0.2599],[0.3522,0.2661],[0.3386,0.275],[0.3284,0.2874],[0.3213,0.3029],[0.3157,0.32],[0.31,0.3375],[0.304,0.3557],[0.2985,0.375],[0.2934,0.3943],[0.2886,0.4125],[0.2842,0.4291],[0.2804,0.4448],[0.2767,0.46],[0.2729,0.475],[0.2688,0.4899],[0.2647,0.5044],[0.2608,0.5188],[0.2571,0.5333],[0.2537,0.5493],[0.2504,0.5661],[0.2477,0.5812],[0.2457,0.5917]]]};
var AVL = {}, AVA = {}, AVM = null, AVPAR = {mx: .5, my: .5, hov: false, u: 0, th: 0, ph: 0, zoom: 1, zf: .5}, AVP = [];
function avAlpha(im) {  // black -> transparent: keeps only the light, so the panel shows through
  var c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; var g = c.getContext('2d'); g.drawImage(im, 0, 0);
  var d = g.getImageData(0, 0, c.width, c.height), a = d.data;
  for (var i = 0; i < a.length; i += 4) { var m = Math.max(a[i], a[i + 1], a[i + 2]); if (m < 3) { a[i + 3] = 0; continue; } var f = 255 / m; a[i] = a[i] * f; a[i + 1] = a[i + 1] * f; a[i + 2] = a[i + 2] * f; a[i + 3] = m; }
  g.putImageData(d, 0, 0); return c;
}
function av2d() { if (AVL.bg) return; ['bg', 'shell', 'bone', 'org'].forEach(function (k) { var im = new Image(); im.onload = function () { AVA[k] = avAlpha(im); AVM = null; if (D) bodyLayout(); }; im.src = 'avatar-' + k + '.jpg'; AVL[k] = im; }); }
setTimeout(function () { if (!(window.HV3D && window.HV3D.ready)) av2d(); }, 5000);   // 2D picture only as fallback when 3D cannot run
window.addEventListener('hv3d', function () { if (D) bodyLayout(); });
function avReady() { return ['bg', 'shell', 'bone', 'org'].every(function (k) { return !!AVA[k]; }); }
var AVZ = {shell: 0, bone: -.035, org: .06};
var AV_ANCH = AVMETA.anch, AV_AZ = {head: .03, thyroid: .03, lungs: .06, heart: .06, liver: .06, stomach: .06, metab: .06, kidney: .02, uro: .05, spine: -.035};
function avPath(pts) { var L = [0], A = AVMETA.h / AVMETA.w; for (var i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], (pts[i][1] - pts[i - 1][1]) * A)); return {pts: pts, L: L, tot: L[L.length - 1]}; }
var AV_PATHS = AVMETA.art.map(function (p) { return {p: avPath(p), art: true}; }).concat(AVMETA.ven.map(function (p) { return {p: avPath(p.slice().reverse()), art: false}; }));
(function () { for (var i = 0; i < AV_PATHS.length; i++) for (var k = 0; k < 16; k++) AVP.push({c: i, u: Math.random(), s: .85 + Math.random() * .3, r: .6 + Math.random() * .7}); })();
function avAt(path, u) { var d = u * path.tot, i = 1; while (i < path.L.length - 1 && path.L[i] < d) i++; var a = path.pts[i - 1], b = path.pts[i], f = (d - path.L[i - 1]) / Math.max(1e-9, path.L[i] - path.L[i - 1]); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; }
function avBpm() { var hr = (D && D.activity && D.activity.hr) || []; return hr.length ? Math.round(hr.reduce(function (a, x) { return a + x[1]; }, 0) / hr.length) : 72; }
window.HVAV = {par: AVPAR, bpm: function () { return avBpm(); }};
function avBeat(t) { var b = (t * avBpm() / 60) % 1; return Math.exp(-Math.pow((b - .05) / .045, 2)) + .55 * Math.exp(-Math.pow((b - .22) / .06, 2)); }
function avTurn() {  // auto sway (about +-25 deg, 24 s) blended with the mouse
  var t = performance.now() / 1000, auto = .44 * Math.sin(t * 2 * Math.PI / 24);
  AVPAR.u += ((AVPAR.hov ? 1 : 0) - AVPAR.u) * .04;
  var th = (1 - AVPAR.u) * auto + AVPAR.u * (AVPAR.mx - .5) * 1.3, ph = AVPAR.u * (AVPAR.my - .5) * .5;
  AVPAR.th += (th - AVPAR.th) * .08; AVPAR.ph += (ph - AVPAR.ph) * .08;
}
function avGeom(W, H) {
  var ih = H * .985, iw = ih * AVMETA.w / AVMETA.h, cx = W / 2, y0 = (H - ih) / 2, c = Math.cos(AVPAR.th), sn = Math.sin(AVPAR.th), sp = Math.sin(AVPAR.ph);
  return {w: iw, h: ih, cx: cx, y0: y0, c: c, s: sn, sp: sp, P: function (n, z) { z = z || 0; return [cx + (n[0] - .5) * iw * c + z * iw * sn, y0 + n[1] * ih + z * iw * sp * .6]; }};
}
function avAnchors(W, H) { var gm = avGeom(W, H), o = {}; Object.keys(AV_ANCH).forEach(function (k) { o[k] = gm.P(AV_ANCH[k], AV_AZ[k] || 0); }); return o; }
function avMasked(iw, ih) {
  if (AVM && AVM.w === Math.round(iw) && AVM.h === Math.round(ih)) return AVM.c;
  var c = document.createElement('canvas'); c.width = Math.round(iw); c.height = Math.round(ih); var g = c.getContext('2d');
  g.imageSmoothingQuality = 'high'; g.drawImage(AVA.bg, 0, 0, c.width, c.height); g.globalCompositeOperation = 'destination-in';
  var gx = g.createLinearGradient(0, 0, c.width, 0); gx.addColorStop(0, 'rgba(0,0,0,0)'); gx.addColorStop(.28, 'rgba(0,0,0,1)'); gx.addColorStop(.72, 'rgba(0,0,0,1)'); gx.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gx; g.fillRect(0, 0, c.width, c.height);
  var gy = g.createLinearGradient(0, 0, 0, c.height); gy.addColorStop(0, 'rgba(0,0,0,0)'); gy.addColorStop(.08, 'rgba(0,0,0,1)'); gy.addColorStop(.92, 'rgba(0,0,0,1)'); gy.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gy; g.fillRect(0, 0, c.width, c.height);
  AVM = {w: c.width, h: c.height, c: c}; return c;
}
var AVLAST = 0;
function drawAvatar(g, W, H, t) {
  var dt = Math.min(.1, t - (AVLAST || t)); AVLAST = t;
  avTurn(); var gm = avGeom(W, H), beat = avBeat(t);
  g.imageSmoothingQuality = 'high';
  g.save(); g.globalCompositeOperation = 'lighter';
  g.drawImage(avMasked(gm.w, gm.h), gm.cx - gm.w / 2 - gm.s * 14, gm.y0, gm.w, gm.h);
  ['bone', 'shell', 'org'].forEach(function (k) { var z = AVZ[k], w = gm.w * gm.c; g.drawImage(AVA[k], gm.cx - w / 2 + z * gm.w * gm.s, gm.y0 + z * gm.w * gm.sp * .6, w, gm.h); });
  /* organ status glows (colour = your values) */
  BODY.boxes.forEach(function (b) { var id = b.o.a.id, n = AV_ANCH[id]; if (!n || id === 'legs' || id === 'blood' || id === 'immune' || id === 'shoulder') return; var p = gm.P(n, AV_AZ[id] || 0), pul = .5 + .5 * Math.sin(t * 2 + p[1] / 40), r = gm.w * .05;
    var rg = g.createRadialGradient(p[0], p[1], 0, p[0], p[1], r); rg.addColorStop(0, b.o.col); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = .14 + .1 * pul; g.fillStyle = rg; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill(); });
  g.globalAlpha = 1;
  /* beating heart */
  var hp = gm.P(AV_ANCH.heart, AV_AZ.heart), hr = gm.w * (.04 + .035 * beat), hg = g.createRadialGradient(hp[0], hp[1], 0, hp[0], hp[1], hr);
  hg.addColorStop(0, 'rgba(255,200,210,' + (.25 + .4 * beat) + ')'); hg.addColorStop(.35, 'rgba(255,40,60,' + (.3 + .35 * beat) + ')'); hg.addColorStop(1, 'rgba(255,0,40,0)');
  g.fillStyle = hg; g.beginPath(); g.arc(hp[0], hp[1], hr, 0, 7); g.fill();
  var ring = (t * avBpm() / 60) % 1; g.strokeStyle = 'rgba(255,80,90,' + (.45 * (1 - ring)) + ')'; g.lineWidth = 1.5; g.beginPath(); g.arc(hp[0], hp[1], gm.w * (.03 + ring * .1), 0, 7); g.stroke(); g.lineWidth = 1;
  /* blood: red out from the heart, blue back; faster on each beat */
  var sp = .09 + beat * .3;
  AVP.forEach(function (q) { var pa = AV_PATHS[q.c]; q.u = (q.u + dt * sp * q.s / (pa.p.tot * 3)) % 1; var p = gm.P(avAt(pa.p, q.u), 0), r = q.r * gm.w / 520;
    g.fillStyle = pa.art ? 'rgba(255,50,60,.6)' : 'rgba(70,140,255,.55)'; g.beginPath(); g.arc(p[0], p[1], r * 1.8, 0, 7); g.fill();
    g.fillStyle = pa.art ? 'rgba(255,170,170,.8)' : 'rgba(180,220,255,.7)'; g.beginPath(); g.arc(p[0], p[1], r * .7, 0, 7); g.fill(); });
  /* scan line (soft, fades at the sides) */
  var sy = gm.y0 + ((t * .1) % 1) * gm.h, hw = gm.w * .32 * gm.c, sx = g.createLinearGradient(gm.cx - hw, 0, gm.cx + hw, 0);
  sx.addColorStop(0, 'rgba(160,235,255,0)'); sx.addColorStop(.5, 'rgba(160,235,255,.55)'); sx.addColorStop(1, 'rgba(160,235,255,0)');
  g.globalAlpha = .16; g.fillStyle = sx; g.fillRect(gm.cx - hw, sy - gm.h * .02, hw * 2, gm.h * .02); g.globalAlpha = .8; g.fillRect(gm.cx - hw, sy, hw * 2, 1); g.globalAlpha = 1;
  /* nodes where the call-outs attach */
  BODY.boxes.forEach(function (b) { var id = b.o.a.id, n = AV_ANCH[id]; if (!n) return; var p = gm.P(n, AV_AZ[id] || 0), pul = (t * .8 + p[1] / 300) % 1;
    g.fillStyle = '#fff'; g.beginPath(); g.arc(p[0], p[1], 2.4, 0, 7); g.fill();
    g.strokeStyle = b.o.col; g.globalAlpha = 1 - pul; g.beginPath(); g.arc(p[0], p[1], 4 + pul * 12, 0, 7); g.stroke(); g.globalAlpha = 1; });
  g.restore();
}
function bodyLayout() {
  if (!D) return;
  var c = $('cBody'), f = fitCanvas(c), W = f.w, H = f.h, sh = bodyShape(), areas = bodyAreas();
  var FH = H * .9, top = H * .05, S = FH, cx = W / 2, BW = Math.max(150, Math.min(250, (W - .36 * sh.wf * S) / 2 - 40));
  var P = function (x, y) { return [cx + x * S, top + y * S]; };
  var fig = {S: S, top: top, cx: cx, P: P, sh: sh, W: W, H: H};
  var T3 = !!(window.HV3D && window.HV3D.ready), A3 = T3 || avReady(), an = A3 ? (T3 ? window.HV3D.anchors(W, H) : avAnchors(W, H)) : null;
  if (A3) BW = Math.max(150, Math.min(250, W * .25));
  var boxes = areas.map(function (o) {
    var ax = o.a.pt[0] * (o.a.pt[1] > .125 ? sh.wf : 1), pt = an && an[o.a.id] ? an[o.a.id].slice(0, 2) : P(ax, o.a.pt[1]), side = o.a.pt[0] < 0 || (o.a.pt[0] === 0 && ['thyroid', 'metab', 'spine'].indexOf(o.a.id) >= 0) ? 'L' : 'R';
    return {o: o, pt: pt, side: side, h: 20 + o.lines.length * 13, w: BW};
  });
  ['L', 'R'].forEach(function (sd) {
    var bs = boxes.filter(function (b) { return b.side === sd; }).sort(function (a, b) { return a.pt[1] - b.pt[1]; }), y = 4;
    bs.forEach(function (b) { b.y = Math.max(y, b.pt[1] - b.h / 2); y = b.y + b.h + 8; b.x = sd === 'L' ? 6 : W - 6 - BW; });
    var over = y - 8 - H; if (over > 0) for (var i = bs.length - 1; i >= 0; i--) { var lim = i === bs.length - 1 ? H - bs[i].h - 2 : bs[i + 1].y - bs[i].h - 8; if (bs[i].y > lim) bs[i].y = lim; }
  });
  var run = BODY.run; BODY = {areas: areas, boxes: boxes, fig: fig, key: W + 'x' + H, cache: null, run: run, three: A3, t3: T3, ecg: (BODY.ecg || [])};
  if (T3) { var tm = {}; boxes.forEach(function (b) { if (b.o.lvl >= 1) tm[b.o.a.id] = b.o.col; }); window.HV3D.setColors(tm); }
  if (!BODY.run) { BODY.run = true; requestAnimationFrame(bodyLoop); }
}
function bodyStatic(fig) {
  var cv = document.createElement('canvas'), dpr = window.devicePixelRatio || 1; cv.width = fig.W * dpr; cv.height = fig.H * dpr;
  var g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  var pts = fig.sh.pts.map(function (q) { return fig.P(q[0], q[1]); }), path = new Path2D();
  path.moveTo((pts[0][0] + pts[pts.length - 1][0]) / 2, (pts[0][1] + pts[pts.length - 1][1]) / 2);
  for (var i = 0; i < pts.length; i++) { var a = pts[i], b = pts[(i + 1) % pts.length]; path.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
  path.closePath(); fig.path = path;
  var P = fig.P, S = fig.S, wf = fig.sh.wf;
  /* platform */
  var fy = P(0, 1)[1] + 4; g.strokeStyle = 'rgba(60,190,235,.35)'; for (var r = 1; r <= 3; r++) { g.beginPath(); g.ellipse(fig.cx, fy, S * .09 * r, S * .012 * r, 0, 0, 7); g.stroke(); }
  /* body fill + glow */
  var gr = g.createLinearGradient(0, fig.top, 0, fig.top + S); gr.addColorStop(0, 'rgba(110,210,255,.22)'); gr.addColorStop(.5, 'rgba(60,190,235,.12)'); gr.addColorStop(1, 'rgba(60,190,235,.05)');
  g.fillStyle = gr; g.fill(path);
  g.save(); g.clip(path);
  g.fillStyle = 'rgba(150,230,255,.07)'; for (var y = fig.top; y < fig.top + S; y += 3) g.fillRect(0, y, fig.W, 1);
  g.fillStyle = 'rgba(180,240,255,.35)'; for (var gx = fig.cx - S * .2; gx < fig.cx + S * .2; gx += S * .018) for (var gy = fig.top; gy < fig.top + S; gy += S * .018) g.fillRect(gx, gy, 1.2, 1.2);
  /* skeleton hints */
  g.strokeStyle = 'rgba(200,245,255,.35)'; g.lineWidth = 1.2;
  var line = function (a, b) { var p1 = P(a[0], a[1]), p2 = P(b[0], b[1]); g.beginPath(); g.moveTo(p1[0], p1[1]); g.lineTo(p2[0], p2[1]); g.stroke(); };
  g.beginPath(); var sk = P(0, .055); g.ellipse(sk[0], sk[1], S * .045, S * .055, 0, 0, 7); g.stroke();
  g.setLineDash([3, 3]); line([0, .13], [0, .5]); g.setLineDash([]);
  for (var k = 0; k < 7; k++) { var ry = .19 + k * .019, c1 = P(0, ry); g.beginPath(); g.ellipse(c1[0], c1[1] + S * .01, S * (.06 - k * .002) * wf, S * .02, 0, Math.PI * 1.05, Math.PI * 1.95); g.stroke(); g.beginPath(); g.ellipse(c1[0], c1[1] + S * .01, S * (.06 - k * .002) * wf, S * .02, 0, Math.PI * .05, Math.PI * .95, true); }
  line([-.1 * wf, .165], [.1 * wf, .165]);
  var pv = P(0, .48); g.beginPath(); g.ellipse(pv[0], pv[1], S * .07 * wf, S * .035, 0, Math.PI, 0); g.stroke();
  [-1, 1].forEach(function (sg) { line([sg * .045 * wf, .53], [sg * .042 * wf, .76]); line([sg * .042 * wf, .78], [sg * .045 * wf, .95]); line([sg * .125 * wf, .19], [sg * .135 * wf, .32]); line([sg * .138 * wf, .34], [sg * .155 * wf, .46]); });
  g.restore();
  g.shadowColor = '#3cbeeb'; g.shadowBlur = 16; g.strokeStyle = 'rgba(127,220,255,.95)'; g.lineWidth = 1.6; g.stroke(path); g.shadowBlur = 0; g.lineWidth = 1;
  /* height ruler + data */
  var rx = fig.cx - S * .24 * wf, h = fig.sh.h; g.strokeStyle = 'rgba(127,220,255,.45)'; line([-.24 * wf, 0], [-.24 * wf, 1]);
  for (var cm = 0; cm <= h * 100; cm += 10) { var yy = fig.top + (1 - cm / (h * 100)) * S; g.beginPath(); g.moveTo(rx, yy); g.lineTo(rx + (cm % 50 ? 4 : 9), yy); g.stroke(); if (cm % 50 === 0) tx(g, cm + '', rx - 4, yy + 3, 9, DIM, 'right'); }
  tx(g, Math.round(h * 100) + ' CM', rx + 4, fig.top - 4, 11, '#e6f7ff', 'center');
  tx(g, (fig.sh.male ? 'MALE' : 'FEMALE') + ' // ' + Math.round(fig.sh.w) + ' KG // BMI ' + fig.sh.bmi.toFixed(1), fig.cx, fy + S * .04 + 6, 11, fig.sh.bmi < 25 ? G : fig.sh.bmi < 30 ? Y : O, 'center');
  return cv;
}
function bodyLoop() {
  if (!D || $('app').hidden || !BODY.fig) { BODY.run = false; return; }
  var c = $('cBody'), f = fitCanvas(c), g = f.g, W = f.w, H = f.h, t = performance.now() / 1000, fig = BODY.fig;
  if (W + 'x' + H !== BODY.key) { bodyLayout(); fig = BODY.fig; }
  g.clearRect(0, 0, W, H);
  if (BODY.three) {
    var an; if (BODY.t3) an = window.HV3D.anchors(W, H); else { drawAvatar(g, W, H, t); an = avAnchors(W, H); }
    BODY.boxes.forEach(function (b) { var q = an[b.o.a.id]; if (q) b.pt = q; }); drawEcg(g, W, H, t); drawCallouts(g, t, true);
    if (BODY.t3) tx(g, '3D MODEL: Z-ANATOMY // CC BY-SA 4.0', 8, H - 6, 9, DIM, 'left');
    requestAnimationFrame(bodyLoop); return; }
  if (!BODY.cache) BODY.cache = bodyStatic(fig);
  g.drawImage(BODY.cache, 0, 0, W, H);
  /* scan band */
  var sy = fig.top + ((t * .12) % 1) * fig.S; g.save(); g.clip(fig.path);
  var sg = g.createLinearGradient(0, sy - 30, 0, sy + 4); sg.addColorStop(0, 'rgba(127,220,255,0)'); sg.addColorStop(1, 'rgba(200,250,255,.45)'); g.fillStyle = sg; g.fillRect(0, sy - 30, W, 34); g.restore();
  g.strokeStyle = 'rgba(200,250,255,.5)'; g.beginPath(); g.moveTo(fig.cx - fig.S * .2, sy); g.lineTo(fig.cx + fig.S * .2, sy); g.stroke();
  /* platform rotation */
  var fy = fig.P(0, 1)[1] + 4; g.strokeStyle = 'rgba(255,154,61,.6)'; g.lineWidth = 2; for (var q = 0; q < 6; q++) { var a0 = t * .6 + q * Math.PI / 3; g.beginPath(); g.ellipse(fig.cx, fy, fig.S * .2, fig.S * .028, 0, a0, a0 + .5); g.stroke(); } g.lineWidth = 1;
  drawCallouts(g, t, false);
  setTimeout(function () { requestAnimationFrame(bodyLoop); }, 40);
}
function ecgAt(b) { function g(c, w) { var d = (b - c) / w; return Math.exp(-d * d); }
  return .16 * g(.02, .022) - .30 * g(.106, .006) + 2.1 * g(.12, .0075) - .65 * g(.135, .007) + .42 * g(.30, .045); }
function drawEcg(g, W, H, t) {
  var N = 320, e = BODY.ecg, st = 1 / 120, bpm = avBpm();
  if (BODY.ecgT == null || t - BODY.ecgT > .5) BODY.ecgT = t - st;
  var n = 0; while (BODY.ecgT + st <= t && n < 12) { BODY.ecgT += st; e.push(ecgAt((BODY.ecgT * bpm / 60) % 1)); if (e.length > N) e.shift(); n++; }
  var x0 = W / 2 - 120, y0 = H - 30, w = 240, bl = y0 - 8, amp = 21;
  var gr = g.createLinearGradient(x0, 0, x0 + w, 0); gr.addColorStop(0, 'rgba(255,77,77,0)'); gr.addColorStop(.22, 'rgba(255,77,77,1)'); gr.addColorStop(.7, 'rgba(255,77,77,1)'); gr.addColorStop(1, 'rgba(255,77,77,0)');
  var gb = g.createLinearGradient(x0, 0, x0 + w, 0); gb.addColorStop(0, 'rgba(255,77,77,0)'); gb.addColorStop(.5, 'rgba(255,77,77,.16)'); gb.addColorStop(1, 'rgba(255,77,77,0)');
  g.strokeStyle = gb; g.beginPath(); g.moveTo(x0, bl); g.lineTo(x0 + w, bl); g.stroke();
  g.strokeStyle = gr; g.lineWidth = 1.7; g.shadowColor = 'rgba(255,77,77,.8)'; g.shadowBlur = 6; g.beginPath();
  e.forEach(function (v, i) { var x = x0 + 2 + i / N * (w - 4), y = bl - v * amp; if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke(); g.shadowBlur = 0; g.lineWidth = 1;
  tx(g, '\u2665 ' + bpm + ' BPM // ' + Math.round(BODY.fig.sh.h * 100) + ' CM // ' + Math.round(BODY.fig.sh.w) + ' KG // MOVE MOUSE = TURN' + (BODY.t3 ? ' // WHEEL = ZOOM // DOUBLE-CLICK = RESET // ' + window.HV3D.fps + ' FPS' : ''), W / 2, H - 6, 10, 'rgba(255,140,140,.85)', 'center');
}
function drawCallouts(g, t, is3d) {
  var W = BODY.fig.W;
  BODY.boxes.forEach(function (b) {
    var o = b.o, col = o.col, pul = .5 + .5 * Math.sin(t * 3 + b.pt[1] / 30), ex = b.side === 'L' ? b.x + b.w : b.x, ey = b.y + 12, kx = b.side === 'L' ? Math.max(ex + 14, b.pt[0] - 40) : Math.min(ex - 14, b.pt[0] + 40);
    g.strokeStyle = col; g.globalAlpha = .7; g.beginPath(); g.moveTo(b.pt[0], b.pt[1]); g.lineTo(kx, b.pt[1]); g.lineTo(kx, ey); g.lineTo(ex, ey); g.stroke(); g.globalAlpha = 1;
    if (!is3d) { var rg = g.createRadialGradient(b.pt[0], b.pt[1], 0, b.pt[0], b.pt[1], 10 + 6 * pul); rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.beginPath(); g.arc(b.pt[0], b.pt[1], 10 + 6 * pul, 0, 7); g.fill(); }
    g.fillStyle = '#fff'; g.beginPath(); g.arc(b.pt[0], b.pt[1], 2.5, 0, 7); g.fill();
    g.fillStyle = 'rgba(2,10,16,.86)'; g.fillRect(b.x, b.y, b.w, b.h); g.strokeStyle = col; g.globalAlpha = b.hover ? 1 : .55; g.strokeRect(b.x + .5, b.y + .5, b.w - 1, b.h - 1); g.globalAlpha = 1;
    g.fillStyle = col; g.fillRect(b.side === 'L' ? b.x + b.w - 3 : b.x, b.y, 3, b.h);
    tx(g, o.a.name, b.x + 8, b.y + 14, 11, col);
    o.lines.forEach(function (ln, i) { tx(g, shortText(ln[0], Math.floor((b.w - 14) / 6.1)), b.x + 8, b.y + 28 + i * 13, 10, ln[1] === DIM ? DIM : ln[1]); });
  });
  if (!BODY.boxes.length) tx(g, 'NO ISSUES TO SHOW', W / 2, 20, 11, G, 'center');
}
function bodyHit(e) { var r = $('cBody').getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  for (var i = 0; i < BODY.boxes.length; i++) { var b = BODY.boxes[i]; if ((x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) || Math.hypot(b.pt[0] - x, b.pt[1] - y) < 12) return b; } return null; }
function bodyEvents() {
  var c = $('cBody');
  c.addEventListener('mousemove', function (e) { var r = c.getBoundingClientRect(); AVPAR.mx = (e.clientX - r.left) / r.width; AVPAR.my = (e.clientY - r.top) / r.height; AVPAR.hov = true; var h = bodyHit(e); BODY.boxes.forEach(function (b) { b.hover = b === h; }); c.style.cursor = h ? 'pointer' : '';
    if (h) showTip(e.clientX, e.clientY, [h.o.a.name, 'CLICK = DETAILS']); else hideTip(); });
  c.addEventListener('mouseleave', function () { AVPAR.hov = false; hideTip(); BODY.boxes.forEach(function (b) { b.hover = false; }); });
  c.addEventListener('click', function (e) { var h = bodyHit(e); if (h) openArea(h.o); });
  c.addEventListener('wheel', function (e) { if (!BODY.t3) return; e.preventDefault(); var r = c.getBoundingClientRect();
    if (AVPAR.zoom <= 1.01) AVPAR.zf = (e.clientY - r.top) / r.height;
    AVPAR.zoom = Math.max(1, Math.min(5, AVPAR.zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15))); }, {passive: false});
  c.addEventListener('dblclick', function (e) { if (bodyHit(e)) return; AVPAR.zoom = 1; if (window.HV3D && window.HV3D.front) window.HV3D.front(); });
}
var AREANAV = null;
function areaNav(o, mb) {
  var list = (BODY.boxes || []).slice().sort(function (a, b) { return (a.pt ? a.pt[1] : 0) - (b.pt ? b.pt[1] : 0); }).map(function (b) { return b.o; }), i = list.indexOf(o), n = list.length;
  if (i < 0 || n < 2) return;
  var pv = list[(i - 1 + n) % n], nx = list[(i + 1) % n], bt = mb.parentNode.querySelector('.mbtn');
  function go(t) { return function () { drawer.noPush = true; MCUR = null; openArea(t); }; }
  AREANAV = {prev: go(pv), next: go(nx)};
  var a = el('button', 'arr', '◀ ' + shortText(pv.a.name, 16)), b = el('button', 'arr', shortText(nx.a.name, 16) + ' ▶');
  a.title = 'Previous area (left arrow key)'; b.title = 'Next area (right arrow key)'; a.onclick = AREANAV.prev; b.onclick = AREANAV.next;
  bt.insertBefore(b, bt.firstChild); bt.insertBefore(a, bt.firstChild);
}
window.addEventListener('keydown', function (e) {
  if (!AREANAV || !$('modal').classList.contains('on') || /INPUT|TEXTAREA|SELECT/.test((e.target || {}).tagName || '')) return;
  if (e.key === 'ArrowLeft') { e.preventDefault(); AREANAV.prev(); } else if (e.key === 'ArrowRight') { e.preventDefault(); AREANAV.next(); }
});
function openArea(o) {
  var mb = drawer(o.a.name, 'BODY MAP // ' + (o.lvl >= 1 ? SEVN[o.lvl] : o.lvl === 0 ? 'IN RANGE' : 'INFO'), function () { openArea(o); });
  areaNav(o, mb);
  if (o.keys.length) {
    mb.appendChild(el('div', 'sec', 'LAB VALUES // CLICK FOR CHART + HISTORY'));
    var t = el('table', 't'), hr = el('tr'); ['MARKER', 'LATEST', 'DATE', 'STATUS', 'TESTS'].forEach(function (h) { hr.appendChild(el('th', '', h)); }); t.appendChild(hr);
    var lat = latestPerKey();
    o.keys.slice().sort(function (a, b) { return sev(lat[b]).lvl - sev(lat[a]).lvl; }).forEach(function (k) { var l = lat[k], sv = sev(l), tr = el('tr', 'cl');
      [mLabel(k), (k === 'bp' ? l.value + '/' + l.value2 : fmtV(l.value)) + ' ' + l.unit, fmtD(l.date), SEVN[sv.lvl], series(k).length].forEach(function (v, i) { var td = el('td', '', v); if (i === 3 || i === 1) td.style.color = SEVC[sv.lvl]; tr.appendChild(td); });
      tr.onclick = function () { openMarker(k); }; t.appendChild(tr); });
    mb.appendChild(t);
  }
  if (o.dx.length) { mb.appendChild(el('div', 'sec', 'DIAGNOSES')); o.dx.forEach(function (d) { var it = el('div', 'it'), a = el('div', 'a'), l = el('span', 'lbl'); l.appendChild(el('span', 'code', d.code)); l.appendChild(document.createTextNode(d.text)); a.appendChild(l); it.appendChild(a);
    var ex = (KB._icd || {})[d.code.split('.')[0]] || (KB._icd || {})[d.code.slice(0, 3)]; it.appendChild(el('div', 'sub', (ex ? ex + ' // ' : '') + fmtD(d.date))); it.onclick = function () { openDx(d); }; mb.appendChild(it); }); }
  if (o.a.hfe && geneticQuals().length) { mb.appendChild(el('div', 'sec', 'GENETICS')); var p = el('div', 'it'); p.appendChild(el('div', 'lbl', geneticQuals().map(function (q) { return q.label + ': ' + q.result; }).join(' // '))); p.appendChild(el('div', 'sub', (KB.hfe || {}).high)); link(p, (KB.hfe || {}).url); mb.appendChild(p); }
  if (o.quals.length) { mb.appendChild(el('div', 'sec', 'INFECTION SCREENING (LATEST)')); var t2 = el('table', 't'); o.quals.forEach(function (q) { var tr = el('tr'); [q.label, q.result.toUpperCase(), fmtD(q.date)].forEach(function (v) { tr.appendChild(el('td', '', v)); }); t2.appendChild(tr); }); mb.appendChild(t2); }
  if (o.a.body) { var p2 = D.person || {}; if (p2.weight && p2.height_m) { var h = p2.height_m; para(mb, 'BODY //', Math.round(h * 100) + ' cm, ' + p2.weight[1] + ' kg, BMI ' + (p2.weight[1] / (h * h)).toFixed(1) + '. Healthy BMI 18.5-24.9 means ' + Math.round(18.5 * h * h) + '-' + Math.round(24.9 * h * h) + ' kg at your height.'); } }
  if (o.files.length) { mb.appendChild(el('div', 'sec', 'DOCUMENTS (' + o.files.length + ')'));
    var t3 = el('table', 't'); o.files.slice().sort(function (a, b) { return (a.date || '') < (b.date || '') ? 1 : -1; }).forEach(function (f) { var tr = el('tr', 'cl'); [fmtD(f.date), (CAT[f.cat] || [f.cat])[0], f.name].forEach(function (v) { tr.appendChild(el('td', '', v)); }); tr.onclick = function () { openFiles(f.name, [f]); }; t3.appendChild(tr); });
    var all = el('button', 'hmb', 'OPEN ALL ' + o.files.length + ' DOCUMENTS'); all.onclick = function () { openFiles(o.a.name, o.files); }; mb.appendChild(all); mb.appendChild(t3); }
}

var CHAT = {msgs: [], busy: false, started: false, ready: false, poll: null};
function chatSt(t, err) { var e = $('chatSt'); e.textContent = t || ''; e.className = err ? 'err' : ''; }
function chatPoll() {
  api('/api/llm/status').then(function (r) { return r.json(); }).then(function (s) {
    if (s.state === 'ready') { CHAT.ready = true; chatSt(s.msg); clearInterval(CHAT.poll); CHAT.poll = null; $('chatIn').disabled = false; $('chatGo').disabled = false; $('chatIn').focus(); }
    else if (s.state === 'error') { CHAT.started = false; chatSt(s.msg, true); clearInterval(CHAT.poll); CHAT.poll = null; $('chatIn').disabled = false; }
    else chatSt(s.msg || 'STARTING LOCAL AI...');
  }).catch(function () {});
}
function chatStart() {
  if (CHAT.started || !TOKEN) return; CHAT.started = true;
  chatSt('STARTING LOCAL AI (LM STUDIO)...'); $('chatIn').disabled = true; $('chatGo').disabled = true;
  api('/api/llm/start', {json: {}}).then(function () { chatPoll(); CHAT.poll = setInterval(chatPoll, 2000); }).catch(function () { CHAT.started = false; });
}
function chatAdd(cls, text) { var d = el('div', 'm ' + cls); d.textContent = text; $('chatLog').appendChild(d); $('chat').classList.add('open'); $('chatLog').scrollTop = 1e9; return d; }
function chatSend(e) {
  e.preventDefault(); var q = $('chatIn').value.trim();
  if (!q || CHAT.busy) return;
  if (!CHAT.ready) { chatStart(); return; }
  $('chatIn').value = ''; chatAdd('u', q); CHAT.msgs.push({role: 'user', content: q});
  var out = chatAdd('a', '...'), acc = ''; CHAT.busy = true; $('chatGo').disabled = true;
  var h = {'Content-Type': 'application/json', 'X-HV-Token': TOKEN};
  fetch('/api/chat', {method: 'POST', headers: h, body: JSON.stringify({messages: CHAT.msgs})}).then(function (r) {
    if (!r.ok) throw new Error(r.status === 401 ? 'locked' : 'chat failed (' + r.status + ')');
    var rd = r.body.getReader(), dec = new TextDecoder(), buf = '';
    function pump() {
      return rd.read().then(function (x) {
        if (x.done) return;
        buf += dec.decode(x.value, {stream: true}); var parts = buf.split('\n\n'); buf = parts.pop();
        parts.forEach(function (p) {
          if (p.indexOf('data: ') !== 0 || p === 'data: [DONE]') return;
          try { var j = JSON.parse(p.slice(6)); if (j.t) { acc += j.t; out.textContent = acc; $('chatLog').scrollTop = 1e9; } if (j.err) { out.className = 'm e'; out.textContent = (acc ? acc + '\n' : '') + j.err; } } catch (z) {}
        });
        return pump();
      });
    }
    return pump();
  }).catch(function (er) { out.className = 'm e'; out.textContent = String(er.message || er); })
    .then(function () { if (acc) CHAT.msgs.push({role: 'assistant', content: acc}); CHAT.busy = false; $('chatGo').disabled = false; $('chatIn').focus(); });
}
function chatInit() {
  if (window.matchMedia && matchMedia('(max-width:700px)').matches) $('chatIn').placeholder = 'ASK ABOUT YOUR DATA...';
  $('chatIn').addEventListener('focus', chatStart); $('chatIn').addEventListener('click', chatStart);
  $('chatForm').addEventListener('submit', chatSend);
}
function chatReset() { CHAT.msgs = []; CHAT.started = false; CHAT.ready = false; if (CHAT.poll) { clearInterval(CHAT.poll); CHAT.poll = null; } $('chatLog').textContent = ''; $('chat').classList.remove('open'); chatSt(''); $('chatIn').disabled = false; $('chatGo').disabled = false; $('chatIn').value = ''; }

function init() {
  chatInit(); drawBg(); startLock(); tlEvents(); labEvents(); coreEvents(); archEvents(); costEvents(); bodyEvents();
  window.addEventListener('resize', onResize);
  // heartbeat: server stops itself when this tab is closed
  function hb() { try { fetch('/api/hb', {cache: 'no-store'}).catch(function () {}); } catch (e) {} }
  hb(); setInterval(hb, 5000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) hb(); });
  window.addEventListener('pagehide', function () { try { navigator.sendBeacon('/api/bye', '{}'); } catch (e) {} });
  $('app').addEventListener('scroll', hideTip, {passive: true});
  ['mousemove', 'mousedown', 'wheel'].forEach(function (ev) { window.addEventListener(ev, function () { lastAct = Date.now(); }, {passive: true}); });
  setInterval(function () { tick(); if (TOKEN && Date.now() - lastAct > 15 * 60 * 1000) relock('AUTO-LOCKED AFTER 15 MIN'); }, 1000);
  $('bLock').onclick = function () { relock('LOCKED'); };
  $('bSet').onclick = settings; $('pBlood').onclick = settings;
  $('bRescan').onclick = function () { api('/api/rescan', {json: {}}).then(function () { $('scanBar').dataset.run = '1'; pollScan(false); }); };
  $('q').addEventListener('input', function (e) { clearTimeout(qTimer); var v = e.target.value; qTimer = setTimeout(function () { search(v); }, 300); });
  $('q').addEventListener('keydown', function (e) { if (e.key === 'Enter') search(e.target.value); });
}
init();

(function () { var mq = window.matchMedia('(min-aspect-ratio:21/9)'), chat = document.getElementById('chat'), grid = document.getElementById('grid'), foot = document.getElementById('foot');
  function place() { if (!chat || !grid) return; if (mq.matches) { if (chat.parentNode !== grid) grid.appendChild(chat); } else if (chat.parentNode === grid) { grid.parentNode.insertBefore(chat, foot || grid.nextSibling); } }
  place(); if (mq.addEventListener) mq.addEventListener('change', place); else mq.addListener(place); })();
})();
