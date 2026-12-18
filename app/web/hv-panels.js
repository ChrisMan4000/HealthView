/* HealthView dashboard - systems board, archive, document intel, check-ups, costs. Part 5 of 7: load order is set in index.html. */
'use strict';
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

/* ---- vaccinations (Impfungen): entries from data/impfungen.json (typed in from the ImpfPass), next dose per STIKO rules
   checked 18.12.2026: Td every 10 y; influenza, pneumococcus, zoster from 60; COVID yearly from 75 (STIKO 07/2026); RSV from 75.
   General info, not medical advice. */
var IMPF = {};
function ccol(k) { return (CAT[k] || ['', '#8aa4b0'])[1]; }
function impfD(s) { return !s ? '?' : s.length === 4 ? s : fmtD(s); }
function impfAdd(d, y) { var p = d.split('-'); return (+p[0] + y) + (p[1] ? '-' + p[1] : '') + (p[2] ? '-' + p[2] : ''); }
function impfRows() {
  var a = age((D.person || {}).dob), by = {}, out = [], today = new Date().toISOString().slice(0, 10), dob = (D.person || {}).dob;
  (IMPF.items || []).forEach(function (x) { by[x.key] = (x.doses || []).slice().sort(function (p, q) { return p.date < q.date ? -1 : 1; }); });
  function last(k) { var d = by[k] || []; return d.length ? d[d.length - 1].date : null; }
  function at(y) { return dob ? (+dob.slice(0, 4) + y) + dob.slice(4) : null; }
  function row(k, en, de, st, nx, nxDe, note, noteDe) { var d = by[k] || []; out.push({k: k, en: en, de: de, st: st, n: d.length, last: last(k), vac: d.length ? d[d.length - 1].vaccine : '', nx: nx, nxDe: nxDe || nx, note: note || '', noteDe: noteDe || note || ''}); }
  function due(d) { return d && d <= today ? 0 : d && d <= impfAdd(today, 1) ? 1 : 3; }
  var td = last('tdap'), tdN = td ? impfAdd(td, 10) : null;
  row('tdap', 'Tetanus / Diphtheria / Pertussis / Polio', 'Tetanus / Diphtherie / Keuchhusten / Polio', td ? due(tdN) : 0,
    td ? 'Booster ' + impfD(tdN) : 'No dose on file: ask doctor', td ? 'Auffrischung ' + impfD(tdN) : 'Keine Impfung erfasst: Arzt fragen', 'Td booster every 10 years (STIKO).', 'Td-Auffrischung alle 10 Jahre (STIKO).');
  if (by.mmr) row('mmr', 'Measles / Mumps / Rubella', 'Masern / Mumps / Röteln', 4, 'Done, no booster', 'Erledigt, keine Auffrischung', 'Born after 1970: 1 dose as adult is enough.', 'Nach 1970 geboren: 1 Dosis als Erwachsener reicht.');
  if (by.hepab) { var hn = by.hepab.length; row('hepab', 'Hepatitis A + B (travel)', 'Hepatitis A + B (Reise)', hn >= 3 ? 4 : 1,
    hn >= 3 ? 'Series complete' : hn + ' of 3 doses on file', hn >= 3 ? 'Serie komplett' : hn + ' von 3 Dosen erfasst',
    hn >= 3 ? 'No routine booster.' : 'The A+B combo vaccine needs 3 doses. Ask doctor: 3rd dose or antibody test (Anti-HBs).',
    hn >= 3 ? 'Keine Routine-Auffrischung.' : 'Der A+B-Kombiimpfstoff braucht 3 Dosen. Arzt fragen: 3. Dosis oder Titer (Anti-HBs).'); }
  if (by.yf) { var yN = impfAdd(by.yf[0].date, 10); row('yf', 'Yellow fever (travel)', 'Gelbfieber (Reise)', 3, 'Before travel from ' + impfD(yN), 'Vor Reise ab ' + impfD(yN),
    'Certificate valid for life. STIKO: 1 booster before new travel to risk area, 10+ years after 1st dose.', 'Zertifikat lebenslang gültig. STIKO: 1x Auffrischung vor neuer Reise ins Risikogebiet, ab 10 Jahren nach 1. Dosis.'); }
  var fl = last('flu'), f60 = at(60);
  row('flu', 'Influenza (flu)', 'Grippe (Influenza)', a != null && a >= 60 ? (fl && fl >= (new Date().getFullYear() - (new Date().getMonth() < 8 ? 1 : 0)) + '-08' ? 4 : 0) : 3,
    a != null && a >= 60 ? 'Every autumn (Oct-Nov)' : 'Yearly from ' + (f60 ? f60.slice(0, 4) : '60') + ' (60 y)', a != null && a >= 60 ? 'Jeden Herbst (Okt-Nov)' : 'Jährlich ab ' + (f60 ? f60.slice(0, 4) : '60') + ' (60 J.)',
    'STIKO: yearly from 60, earlier only with risk (chronic illness, job). Free if wanted.', 'STIKO: jährlich ab 60, früher nur bei Risiko (chron. Krankheit, Beruf). Auf Wunsch möglich.');
  var c75 = at(75);
  row('covid', 'COVID-19', 'COVID-19', a != null && a >= 75 ? 0 : 4, a != null && a >= 75 ? 'Yearly, late summer' : 'No routine booster until ' + (c75 ? c75.slice(0, 4) : '75'),
    a != null && a >= 75 ? 'Jährlich, Spätsommer' : 'Keine Routine-Auffrischung bis ' + (c75 ? c75.slice(0, 4) : '75'),
    'STIKO 07/2026: yearly only from 75 or with risk factors.', 'STIKO 07/2026: jährlich nur ab 75 oder mit Risikofaktoren.');
  [['pneumo', 'Pneumococcus', 'Pneumokokken', 60, 'Once from 60 (PCV20).', 'Einmal ab 60 (PCV20).'], ['zoster', 'Shingles (Shingrix, 2 doses)', 'Gürtelrose (Shingrix, 2 Dosen)', 60, 'From 60 (from 50 with risk).', 'Ab 60 (ab 50 bei Risiko).'],
    ['rsv', 'RSV', 'RSV', 75, 'Once from 75 (from 60 with risk).', 'Einmal ab 75 (ab 60 bei Risiko).']].forEach(function (r) {
    if (by[r[0]]) return; var w = at(r[3]), ok = a != null && a >= r[3];
    row(r[0], r[1], r[2], ok ? 0 : 3, ok ? 'Due now' : 'Due ' + (w ? impfD(w) : 'at ' + r[3]), ok ? 'Jetzt fällig' : 'Fällig ' + (w ? impfD(w) : 'ab ' + r[3]), r[4], r[5]); });
  return out.sort(function (p, q) { return p.st - q.st; });
}
function renderImpf() {
  var box = clear($('impf')), de = window.HV_lang && HV_lang() === 'de', rows = impfRows();
  var ST = [[de ? 'ÜBERFÄLLIG' : 'OVERDUE', R], [de ? 'PRÜFEN' : 'CHECK', O], [de ? 'BALD' : 'SOON', Y], [de ? 'SPÄTER' : 'LATER', '#7fdcff'], [de ? 'OK' : 'OK', G]];
  [0, 1, 2, 3, 4].forEach(function (s) {
    var g = rows.filter(function (r) { return r.st === s; }); if (!g.length) return; gh(box, ST[s][0], ST[s][1], g.length);
    g.forEach(function (r) { var it = el('div', 'it sev'), a2 = el('div', 'a'); it.style.setProperty('--sc', ST[s][1]); it.style.cursor = 'default';
      a2.appendChild(el('span', 'lbl', de ? r.de : r.en)); a2.appendChild(el('span', 'val', de ? r.nxDe : r.nx)); it.appendChild(a2);
      it.appendChild(el('div', 'sub', (r.last ? (de ? 'ZULETZT ' : 'LAST ') + impfD(r.last) + (r.vac ? ' // ' + r.vac : '') + ' // ' + r.n + (de ? ' DOSIS/EN' : ' DOSE(S)') : (de ? 'NICHT IM IMPFPASS' : 'NOT IN IMPFPASS'))));
      it.appendChild(el('div', 'sub', de ? r.noteDe : r.note)); box.appendChild(it); });
  });
  box.appendChild(el('div', 'hint', de ? 'AUS DEN IMPFPASS-FOTOS (STAND ' + impfD(IMPF.checked) + ') // REGELN: STIKO 2026 // ALLGEMEINE INFO, KEINE DIAGNOSE // BLUTGRUPPE: NICHT IM IMPFPASS'
    : 'FROM IMPFPASS PHOTOS (AS OF ' + impfD(IMPF.checked) + ') // RULES: STIKO 2026 // GENERAL INFO, NOT A DIAGNOSIS // BLOOD TYPE: NOT IN IMPFPASS'));
}
function impfEvents() { window.addEventListener('hv-lang', function () { if (D && pv('pImpf')) renderImpf(); }); }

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
  /* vaccinations that need action (IMPFUNGEN box: OVERDUE / CHECK) also go on the check-up list */
  if (IMPF && IMPF.items) impfRows().filter(function (r) { return r.st <= 1; }).forEach(function (r) {
    var ld = r.last ? ' Last dose: ' + impfD(r.last) + '.' : '', ldDe = r.last ? ' Letzte Dosis: ' + impfD(r.last) + '.' : '';
    add({pr: r.st, t: 'Vaccination: ' + r.en + ' (' + r.nx + ')', de: 'Impfung: ' + r.de + ' (' + r.nxDe + ')', why: r.note + ld, deWhy: r.noteDe + ldDe,
      when: r.st === 0 ? 'Now' : 'At the next visit', deWhen: r.st === 0 ? 'zeitnah' : 'beim nächsten Termin', cost: 'Usually 0 € (travel vaccines: often self-pay)', deCost: 'meist Kassenleistung (Reiseimpfungen oft Selbstzahler)',
      lo: 0, hi: 0, src: [['G-BA: STIKO recommendations 2026', 'https://www.g-ba.de/downloads/39-261-7742/2026-03-19_SI-RL_STIKO-Empfehlungen-Januar-2026.pdf']]}); });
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
  for (var i = 0; i < tries.length; i++) { var best = null, bs = 0; pv.forEach(function (p) { if (tries[i][0] === FGP && p.type === 'hospital') return; var s = score(p, tries[i][0]); if (s > bs) { bs = s; best = p; } }); if (best) return {p: best, kind: tries[i][1], c: contactOf(best, tx)}; }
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
  if (!cs.length) { tx(g, 'COST ANALYSIS // FROM BILLS FOUND', 0, 11, 10, O); tx(g, 'NO INVOICES FOUND', W / 2, H / 2, 11, DIM, 'center'); return; }
  var ys = {}, kinds = {}, total = 0; cs.forEach(function (x) { var y = (x.date || '????').slice(0, 4); (ys[y] = ys[y] || {})[x.kind] = (ys[y][x.kind] || 0) + x.amount; kinds[x.kind] = (kinds[x.kind] || 0) + x.amount; total += x.amount; });
  var yk = Object.keys(ys).sort(), mx = 1; yk.forEach(function (y) { var s = 0; Object.keys(ys[y]).forEach(function (k) { s += ys[y][k]; }); mx = Math.max(mx, s); });
  /* title and total share one line: short title when the panel is narrow (phones) */
  var tt = 'TOTAL ' + eur(total) + ' // ' + cs.length + ' BILLS', ct = 'COST ANALYSIS // FROM BILLS FOUND';
  g.font = '11px IBM Plex Mono,Consolas,monospace'; var tw = g.measureText(tt).width; g.font = '10px IBM Plex Mono,Consolas,monospace'; if (g.measureText(ct).width + tw + 14 > W) ct = 'COSTS';
  tx(g, ct, 0, 11, 10, O); tx(g, tt, W, 11, 11, '#fff', 'right');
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
