/* HealthView dashboard - lock screen, data load, value logic. Part 2 of 7: load order is set in index.html. */
'use strict';
/* ---------------- lock screen */
var pinBuf = '', setupFirst = null, pinMode = 'unlock', lockTimer = null, ringRun = true;
function ringLoop() {
  var c = $('lockRing'); if (!c || !ringRun) return;
  var f = fitCanvas(c), g = f.g, W = f.w, H = f.h, t = performance.now() / 1000, cx = W / 2, cy = H * .34, Rr = Math.min(W, H) * .17;
  /* ring must end above the title + PIN boxes (phones): smaller ring, moved up */
  var lb = $('lockBox'), bt = lb ? lb.getBoundingClientRect().top : H;
  if (cy + Rr * 1.18 > bt - 8) { Rr = Math.max(24, Math.min(Rr, (bt - 16) / 2.36)); cy = bt - 8 - Rr * 1.18; }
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
    api('/api/setpin', {json: {pin: pin}, soft: true}).then(function (r) { return r.json(); }).then(function (j) { if (j.token) unlocked(j.token); else lockMsg(j.error || 'ERROR', true); });
    return;
  }
  lockMsg('VERIFYING...');
  api('/api/unlock', {json: {pin: pin}, soft: true}).then(function (r) { return r.json(); }).then(function (j) {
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
    $('app').hidden = false; buildOpts(); framePanels(); loadData(); pollScan(true); startTitle();
  });
}
function relock(msg) {
  if (TOKEN) api('/api/lock', {json: {}}).catch(function () { /* locking locally anyway; the server token expires by itself */ });
  TOKEN = null; DEMO = false; D = null; TEXTS = null; $('app').hidden = true; closeModal(); chatReset();
  var l = $('lock'); l.hidden = false; l.classList.remove('out'); clear($('bootLog'));
  pinMode = 'unlock'; $('lockSub').textContent = 'SECURE MEDICAL ARCHIVE // ENTER PIN'; lockMsg(msg || 'LOCKED');
  ringRun = true; ringLoop();
}
function startDemo() {
  var b = $('demoBtn'); b.disabled = true; $('pad').style.pointerEvents = 'none'; lockMsg('BUILDING RANDOM DEMO PATIENT (ABOUT 20 S)...');
  api('/api/demo', {json: {}, soft: true}).then(function (r) { return r.json(); }).then(function (j) {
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
function loadData() { return Promise.all([api('/api/data').then(function (r) { return r.json(); }), api('/api/impf').then(function (r) { return r.json(); }).catch(function () { return {}; })]).then(function (a) { D = a[0]; IMPF = a[1] || {}; TEXTS = null; renderAll(); }); }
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
  }).catch(function (e) {
    if (!TOKEN) return;   // locked meanwhile
    var bar = $('scanBar'); bar.hidden = false; $('scanTxt').textContent = 'SCAN STATUS NOT REACHABLE // ' + (e && e.message || '');
    scanTimer = setTimeout(function () { pollScan(false); }, 5000);
  });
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
  var r = (D && D.ranges) ? D.ranges[k] : null;     /* picked for this person's sex and age by app/hvscan/ranges.py */
  if (r && (r.lo != null || r.hi != null)) return {lo: r.lo, hi: r.hi, src: r.src || 'TYPICAL RANGE (RESEARCH)'};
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
