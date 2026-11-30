/* HealthView dashboard - lab trends, attention, conditions. Part 4 of 7: load order is set in index.html. */
'use strict';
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
  lvbtn.onclick = function () { lvbtn.disabled = true; lvbtn.textContent = 'LOADING...'; api('/api/medline?code=' + encodeURIComponent(d.code || ''), {soft: true}).then(function (r) { return r.json(); }).then(function (j) {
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
