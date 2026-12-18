/* HealthView dashboard - render, timeline, biometric core. Part 3 of 7: load order is set in index.html. */
'use strict';
/* ---------------- render */
function renderAll() {
  if (!D) return; SER = {}; OV = null;
  actOpts(); buildOpts();
  panelVis();
  renderHeader(); renderLane();
  if (pv('pTime')) drawTimeline(); if (pv('pCore')) renderCore(); if (pv('pLab')) renderMarkers(); if (pv('pAlert')) renderAlerts();
  if (pv('pDiag')) renderDiag(); if (pv('pAct')) drawActivity(); if (pv('pImpf')) renderImpf(); if (pv('pFut')) renderFuture(); if (pv('pProv')) renderIntel(); if (pv('pBody')) bodyLayout();
}
/* a panel only shows when there is data for it; the grid then flows without gaps */
function pv(id) { var s = $(id); return !!s && !s.hidden; }
function panelVis() {
  var L = D.labs || [], act = D.activity || {}, p = D.person || {}, nf = (D.files || []).length, dg = (D.diagnoses || []).length, ql = (D.quals || []).length;
  var hasAct = Object.keys(act).some(function (k) { return act[k] && act[k].length; });
  var v = {pTime: (D.events || []).length > 0, pBody: L.length > 0 || dg > 0 || ql > 0, pCore: L.length > 0 || hasAct || !!p.dob || !!p.weight, pLab: L.length > 0, pAlert: L.length > 0,
    pDiag: dg > 0 || ql > 0, pAct: hasAct, pImpf: !!(IMPF && (IMPF.items || []).length), pFut: nf > 0 || dg > 0 || L.length > 0 || !!p.dob, pProv: (D.providers || []).length > 0 || (D.costs || []).length > 0};
  var hid = false, any = false;
  Object.keys(v).forEach(function (id) { var s = $(id); if (s) { s.hidden = !v[id]; if (!v[id]) hid = true; else any = true; } });
  $('grid').classList.toggle('flow', hid); $('app').classList.toggle('flow', hid);
  var em = $('emptyMsg');
  if (!any) { if (!em) { em = el('div', 'pn', ''); em.id = 'emptyMsg'; em.style.cssText = 'padding:40px;text-align:center;font-size:15px;letter-spacing:.08em;color:#7fdcff;grid-column:1/-1'; $('grid').appendChild(em); } em.hidden = false; em.textContent = 'NO DATA YET. OPEN SETTINGS (GEAR) TO ADD YOUR HEALTH FOLDERS, THEN CLICK RESCAN. OR CLICK DEMO ON THE LOCK SCREEN.'; }
  else if (em) em.hidden = true;
  framePanels();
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
    var lf = Math.max(7, Math.min(11, Math.floor(lh - 1))); tx(g, lane[1], 6, cy + lf / 3, lf, CAT[lane[2][0]][1]);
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
