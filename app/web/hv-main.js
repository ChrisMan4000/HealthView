/* HealthView dashboard - body map, avatar, start-up. Part 7 of 7: load order is set in index.html. */
'use strict';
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
/* body model (Settings > DISPLAY > BODY MODEL): 3D is loaded only when chosen; switching away frees its memory */
var AV3N = 0;
function load3d() { if (window.HV3D && (window.HV3D.ready || !window.HV3D.dead)) return; AV3N++;
  import('./hv-avatar3d.js' + (AV3N > 1 ? '?r=' + AV3N : '')).catch(function () { if (DISP.body === '3d') av2d(); });
  setTimeout(function () { if (DISP.body === '3d' && !(window.HV3D && window.HV3D.ready)) av2d(); }, 5000); }   // 2D picture only as fallback when 3D cannot run
function av2dFree() { AVL = {}; AVA = {}; AVM = null; }
function setBodyMode() {
  if (DISP.body !== '3d' && window.HV3D && window.HV3D.stop) window.HV3D.stop();
  if (DISP.body !== '2d') av2dFree();
  if (DISP.body === '3d') load3d(); else if (DISP.body === '2d') av2d();
  if (D) bodyLayout();
}
setBodyMode();
window.addEventListener('hv3d', function () { if (D) bodyLayout(); });
function avReady() { return DISP.body !== 'line' && ['bg', 'shell', 'bone', 'org'].every(function (k) { return !!AVA[k]; }); }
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
    if (BODY.t3) { var cr = '3D MODEL: Z-ANATOMY // CC BY-SA 4.0'; g.font = '9px IBM Plex Mono,Consolas,monospace';
      tx(g, cr, 8, 8 + g.measureText(cr).width + 10 < W / 2 - (BODY.hintW || 0) / 2 ? H - 6 : 12, 9, DIM, 'left'); }
    if (!hudNext(bodyLoop, BODY.t3 && DISP.fps > 0 ? 1000 / DISP.fps : 0, AVPAR.hov)) BODY.run = false; return; }
  if (!BODY.cache) BODY.cache = bodyStatic(fig);
  g.drawImage(BODY.cache, 0, 0, W, H);
  /* scan band */
  var sy = fig.top + ((t * .12) % 1) * fig.S; g.save(); g.clip(fig.path);
  var sg = g.createLinearGradient(0, sy - 30, 0, sy + 4); sg.addColorStop(0, 'rgba(127,220,255,0)'); sg.addColorStop(1, 'rgba(200,250,255,.45)'); g.fillStyle = sg; g.fillRect(0, sy - 30, W, 34); g.restore();
  g.strokeStyle = 'rgba(200,250,255,.5)'; g.beginPath(); g.moveTo(fig.cx - fig.S * .2, sy); g.lineTo(fig.cx + fig.S * .2, sy); g.stroke();
  /* platform rotation */
  var fy = fig.P(0, 1)[1] + 4; g.strokeStyle = 'rgba(255,154,61,.6)'; g.lineWidth = 2; for (var q = 0; q < 6; q++) { var a0 = t * .6 + q * Math.PI / 3; g.beginPath(); g.ellipse(fig.cx, fy, fig.S * .2, fig.S * .028, 0, a0, a0 + .5); g.stroke(); } g.lineWidth = 1;
  drawCallouts(g, t, false);
  if (!hudNext(bodyLoop, 40, AVPAR.hov)) BODY.run = false;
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
  var parts = ['\u2665 ' + bpm + ' BPM', Math.round(BODY.fig.sh.h * 100) + ' CM', Math.round(BODY.fig.sh.w) + ' KG', 'MOVE MOUSE = TURN'].concat(BODY.t3 ? ['WHEEL = ZOOM', 'DOUBLE-CLICK = RESET', window.HV3D.fps + ' FPS'] : []), hs = parts.join(' // ');
  g.font = '10px IBM Plex Mono,Consolas,monospace'; while (parts.length > 3 && g.measureText(hs).width > W - 16) { parts.pop(); hs = parts.join(' // '); }
  BODY.hintW = g.measureText(hs).width;
  tx(g, hs, W / 2, H - 6, 10, 'rgba(255,140,140,.85)', 'center');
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
    if (h) showTip(e.clientX, e.clientY, [h.o.a.name, 'CLICK = DETAILS']); else hideTip(); hudKick(); });
  c.addEventListener('mouseleave', function () { AVPAR.hov = false; hideTip(); BODY.boxes.forEach(function (b) { b.hover = false; }); hudKick(); });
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
  }).catch(function (e) { chatSt('LOCAL AI STATUS NOT REACHABLE // ' + (e && e.message || ''), true); });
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
  chatInit(); drawBg(); startLock(); tlEvents(); labEvents(); coreEvents(); impfEvents(); costEvents(); bodyEvents();
  window.addEventListener('resize', onResize);
  // heartbeat: server stops itself when this tab is closed
  function hb() { try { fetch('/api/hb', {cache: 'no-store'}).catch(function () { /* heartbeat: a missed one is harmless */ }); } catch (e) { /* same */ } }
  hb(); setInterval(hb, 5000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) hb(); });
  window.addEventListener('pagehide', function () { try { navigator.sendBeacon('/api/bye', '{}'); } catch (e) {} });
  $('app').addEventListener('scroll', hideTip, {passive: true});
  ['mousemove', 'mousedown', 'wheel'].forEach(function (ev) { window.addEventListener(ev, function () { lastAct = Date.now(); }, {passive: true}); });
  setInterval(function () { tick(); if (TOKEN && Date.now() - lastAct > 15 * 60 * 1000) relock('AUTO-LOCKED AFTER 15 MIN'); }, 1000);
  $('bLock').onclick = function () { relock('LOCKED'); };
  $('bSet').onclick = settings; $('pBlood').onclick = settings; $('bRep').onclick = doctorReport;
  $('bRescan').onclick = function () { api('/api/rescan', {json: {}}).then(function () { $('scanBar').dataset.run = '1'; pollScan(false); }).catch(function (e) { $('scanBar').hidden = false; $('scanTxt').textContent = 'RESCAN FAILED // ' + (e && e.message || ''); }); };
  $('q').addEventListener('input', function (e) { clearTimeout(qTimer); var v = e.target.value; qTimer = setTimeout(function () { search(v); }, 300); });
  $('q').addEventListener('keydown', function (e) { if (e.key === 'Enter') search(e.target.value); });
}
init();

(function () { var mq = window.matchMedia('(min-aspect-ratio:21/9)'), chat = document.getElementById('chat'), grid = document.getElementById('grid'), foot = document.getElementById('foot');
  function place() { if (!chat || !grid) return; if (mq.matches) { if (chat.parentNode !== grid) grid.appendChild(chat); } else if (chat.parentNode === grid) { grid.parentNode.insertBefore(chat, foot || grid.nextSibling); } }
  place(); if (mq.addEventListener) mq.addEventListener('change', place); else mq.addListener(place); })();
