/* HealthView dashboard - drawer, search, settings, header, pop-ups, activity, heatmap. Part 6 of 7: load order is set in index.html. */
'use strict';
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
    if (/^(jpe?g|png|gif|webp|bmp)$/i.test(f.ext) && files.length <= 40) openFile(f, 'img').then(function (u) { var im = el('img'); im.src = u; im.alt = ''; card.appendChild(im); }).catch(function () { /* no preview image: the card still shows name and details */ });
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

/* ---------------- doctor report (PDF) */
function doctorReport() {
  var b = drawer('DOCTOR REPORT', 'ONE PRINTABLE PDF FOR YOUR NEXT APPOINTMENT // BUILT ON THIS PC, NOTHING IS SENT ANYWHERE', doctorReport);
  fitModal(b, 'md');
  var lang = (window.HV_lang && HV_lang() === 'de') ? 'de' : 'en';
  var ul = el('ul');
  ['Who you are: name, date of birth and age, sex, height, weight, BMI, blood group.',
   'Values out of range first, worst one at the top.', 'Every current lab value, grouped by body system.',
   'Body composition from your scale, with the change since the first weighing.',
   'Diagnoses (ICD-10) and your most recent records.'].forEach(function (t) { ul.appendChild(el('li', '', t)); });
  b.appendChild(ul);
  b.appendChild(el('div', 'hint', 'THE RANGE PRINTED ON YOUR OWN LAB REPORT IS USED FIRST. WHERE THERE IS NONE, A TYPICAL RANGE FOR YOUR SEX AND AGE IS USED - SET THOSE IN SETTINGS > PROFILE. GENERAL INFORMATION, NOT A DIAGNOSIS.'));
  var go = el('button', '', 'DOWNLOAD PDF'), msg = el('div', 'meta', '');
  go.style.marginTop = '8px'; b.appendChild(go); b.appendChild(msg);
  go.onclick = function () {
    go.disabled = true; msg.textContent = 'BUILDING...';
    api('/api/report.pdf?lang=' + lang, {soft: true}).then(function (r) {
      if (!r.ok) return r.json().then(function (j) { throw new Error(j && j.error || ('HTTP ' + r.status)); });
      var cd = r.headers.get('Content-Disposition') || '', m = /filename="([^"]+)"/.exec(cd);
      return r.blob().then(function (bl) { return {blob: bl, name: m ? m[1] : 'HealthView-report.pdf'}; });
    }).then(function (got) {
      var u = URL.createObjectURL(got.blob), a = el('a');
      a.href = u; a.download = got.name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
      clear(msg); msg.appendChild(el('span', '', 'SAVED // ')); msg.appendChild(el('span', '', got.name.toUpperCase()));
      go.disabled = false;
    }).catch(function (e) { msg.textContent = (e && e.message ? e.message : 'ERROR').toUpperCase(); go.disabled = false; });
  };
}

/* ---------------- settings */
var SET_TAB = null;
function settings() {
  var p = (D && D.person) || {}, root = drawer('SETTINGS', 'HEALTHVIEW ' + VERSION + ' // SAVED IN THE HEALTHVIEW FOLDER', settings), b = root; fitModal(root, 'md');
  var tabBar = el('div', 'stabs'), P = {}, TB = {};
  root.appendChild(tabBar);
  [['profile', 'PROFILE'], ['display', 'DISPLAY // 3D'], ['folders', 'FOLDERS'], ['security', 'SECURITY'], ['imp', 'IMPORT GUIDES']].forEach(function (t) {
    if (t[0] === 'folders' && DEMO) return; var pn = el('div', 'spane'); pn.hidden = true; P[t[0]] = pn; root.appendChild(pn);
    var bt = el('button', '', t[1]); bt.onclick = function () { Object.keys(P).forEach(function (k) { P[k].hidden = k !== t[0]; TB[k].classList.toggle('on', k === t[0]); }); }; TB[t[0]] = bt; tabBar.appendChild(bt); });
  function card(pane, title) { var c = el('div', 'scard'); c.appendChild(el('h4', '', title)); pane.appendChild(c); return c; }
  P.profile.hidden = false; TB.profile.classList.add('on');
  if (SET_TAB && TB[SET_TAB]) TB[SET_TAB].onclick(); SET_TAB = null;   // ECO / RESET rebuild the drawer on the DISPLAY tab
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
    fbr.onclick = function () { fmsg.textContent = 'CHOOSE A FOLDER IN THE WINDOW ON YOUR SCREEN...'; api('/api/browse', {json: {}, soft: true}).then(function (r) { return r.json(); }).then(function (j) { fmsg.textContent = j.error ? j.error.toUpperCase() : ''; if (j.path) addRoot(j.path); }); };
    fsv.onclick = function () { api('/api/folders', {json: {roots: roots}, soft: true}).then(function (r) { return r.json(); }).then(function (j) { fmsg.textContent = j.ok ? (j.demo ? 'DEMO // NOTHING SAVED' : j.started ? 'SAVED // RESCANNING...' : 'SAVED // A SCAN IS ALREADY RUNNING') : (j.error || 'ERROR').toUpperCase(); if (j.ok && !j.demo) { $('scanBar').dataset.run = '1'; pollScan(false); } }); };
    drawRoots(); b.appendChild(fadd); b.appendChild(fbr); b.appendChild(fbtn); b.appendChild(fsv); b.appendChild(fmsg);
  }
  b = card(P.profile, 'PROFILE');
  b.appendChild(el('label', '', 'NAME')); var nm = el('input'); nm.value = p.name || ''; nm.maxLength = 60; b.appendChild(nm);
  /* sex, birth date and height decide which typical lab range is used (see app/hvscan/ranges.py), so they are set here */
  function guessed(label, value) { var d = el('div', 'meta', ''); d.appendChild(el('span', '', label)); d.appendChild(el('span', '', value)); b.appendChild(d); }
  b.appendChild(el('label', '', 'SEX'));
  var sx = el('select');
  [['', 'NOT SET'], ['male', 'MALE'], ['female', 'FEMALE']].forEach(function (v) { var o = el('option', '', v[1]); o.value = v[0]; if ((p.sex_src === 'settings' ? p.sex : '') === v[0]) o.selected = true; sx.appendChild(o); });
  b.appendChild(sx);
  if (p.sex && p.sex_src && p.sex_src !== 'settings') guessed('NOW TAKEN FROM YOUR FILES: ', String(p.sex).toUpperCase());
  b.appendChild(el('label', '', 'DATE OF BIRTH'));
  var db = el('input'); db.type = 'date'; db.value = p.dob_src === 'settings' ? (p.dob || '') : ''; b.appendChild(db);
  if (p.dob && p.dob_src !== 'settings') guessed('NOW READ FROM YOUR FILES: ', fmtD(p.dob));
  b.appendChild(el('label', '', 'HEIGHT (CM)')); var ht = el('input'); ht.inputMode = 'decimal'; ht.value = p.height_m ? Math.round(p.height_m * 100) : ''; b.appendChild(ht);
  b.appendChild(el('div', 'hint', 'TYPICAL LAB RANGES DIFFER BETWEEN MEN AND WOMEN AND WITH AGE (E.G. HAEMOGLOBIN, FERRITIN, CREATININE, PSA). A RANGE PRINTED ON YOUR OWN LAB REPORT ALWAYS WINS.'));
  b.appendChild(el('label', '', 'BLOOD GROUP' + (p.blood_src === 'apple health' ? ' (NOW FROM APPLE HEALTH)' : ''))); var bg = el('select');
  ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', '0+', '0-'].forEach(function (v) { var o = el('option', '', v || 'UNKNOWN'); o.value = v; if ((p.blood_src === 'settings' ? p.blood : '') === v) o.selected = true; bg.appendChild(o); }); b.appendChild(bg);
  b.appendChild(el('div', 'hint', 'NOT FOUND IN YOUR FILES. CHECK YOUR BLOOD DONOR CARD, EMERGENCY PASS OR ASK YOUR DOCTOR.'));
  b.appendChild(el('label', '', 'WEIGHT (KG)' + (p.weight ? ' // LAST SET ' + fmtD(p.weight[0]) : ''))); var wk = el('input'); wk.inputMode = 'decimal'; wk.value = p.weight ? p.weight[1] : ''; b.appendChild(wk);
  var locked = (D ? D.files : []).filter(function (f) { return f.locked; });
  b.appendChild(el('label', '', 'ZIP PASSWORD' + (locked.length ? ' // ' + locked.length + ' LOCKED ZIP(S): ' + locked.map(function (f) { return f.name; }).join(', ') : ' (FOR PASSWORD-PROTECTED ZIP FILES)'))); var zpw = el('input'); zpw.type = 'password'; zpw.autocomplete = 'off'; b.appendChild(zpw);
  var sv = el('button', '', 'SAVE PROFILE'), msg = el('div', 'meta', ''); sv.style.marginTop = '8px'; b.appendChild(sv); b.appendChild(msg);
  sv.onclick = function () { api('/api/settings', {json: {name: nm.value, blood_group: bg.value, sex: sx.value, dob: db.value, height_cm: ht.value, weight_kg: wk.value, zip_password: zpw.value}, soft: true}).then(function (r) { return r.json(); }).then(function (j) { msg.textContent = j.ok ? (j.demo ? 'DEMO // NOTHING SAVED' : j.started ? 'SAVED // RESCANNING...' : 'SAVED // A SCAN IS ALREADY RUNNING') : (j.error || 'ERROR').toUpperCase(); if (j.ok && !j.demo) { $('scanBar').dataset.run = '1'; pollScan(false); } }); };

  b = card(P.security, 'CHANGE PIN');
  function inp(ph) { var i = el('input'); i.type = 'password'; i.inputMode = 'numeric'; i.maxLength = 4; i.placeholder = ph; b.appendChild(i); return i; }
  var a = inp('OLD PIN'), n1 = inp('NEW PIN'), n2 = inp('NEW PIN AGAIN'), pm = el('div', 'meta', ''), go = el('button', '', 'SAVE NEW PIN'); b.appendChild(go); b.appendChild(pm);
  go.onclick = function () { if (!/^\d{4}$/.test(n1.value) || n1.value !== n2.value) { pm.textContent = 'NEW PIN: 4 DIGITS, BOTH THE SAME'; return; }
    api('/api/changepin', {json: {pin: a.value, new: n1.value}, soft: true}).then(function (r) { return r.json(); }).then(function (j) { pm.textContent = j.ok ? 'PIN CHANGED' : (j.error || 'ERROR').toUpperCase(); }); };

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
  b = card(P.display, 'SAVE RAM + CPU');
  var DS = Object.assign({}, DISP);
  function seg(title, hint, opts, key) { var w = el('div', 'dial'), h = el('div', 'dh'); h.appendChild(el('span', '', title)); w.appendChild(h); var row = el('div', 'seg'), hn = el('div', 'hint', '');
    opts.forEach(function (o) { var bt = el('button', DS[key] === o[0] ? 'on' : '', o[1]); bt.onclick = function () { DS[key] = o[0]; row.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === bt); }); hn.textContent = o[2]; saveDS(); }; row.appendChild(bt); if (DS[key] === o[0]) hn.textContent = o[2]; });
    w.appendChild(row); w.appendChild(hn); b.appendChild(w); }
  var eco = el('button', '', 'ECO MODE (LOWEST USE)'); eco.onclick = function () { DS = Object.assign({}, DISP_ECO); saveDS(); drawer.noPush = true; SET_TAB = 'display'; settings(); };
  b.appendChild(el('div', 'hint', 'ONE CLICK: SIMPLE BODY, NO ANIMATIONS, 15 FPS. SAVED IN THIS BROWSER.')); b.appendChild(eco);
  seg('BODY MODEL', '', [['3d', '3D', '3D body (three.js + 11 MB model). Most RAM and graphics card.'], ['2d', '2D PICTURE', 'Turning picture, no 3D. Less RAM.'], ['line', 'SIMPLE', 'Plain outline. Lightest. Frees the 3D memory at once.']], 'body');
  seg('ANIMATIONS', '', [['on', 'ON', 'Title glow, rings, heartbeat move all the time.'], ['low', 'LOW', 'Everything moves at 10 FPS. Much less CPU.'], ['off', 'OFF', 'Drawn once, still. Body moves only while the mouse is on it. Least CPU.']], 'anim');
  b = card(P.display, '3D MODEL // PERFORMANCE');
  var LVN = ['', 'SIMPLE', 'BALANCED', 'DETAILED', 'ULTRA'], LVT = ['', 'Fewer organs, soft picture. Coolest and fastest.', 'Main organs, normal picture.', 'All organs, sharp picture. Default.', 'All organs, sharpest picture. Needs a good graphics card.'];
  function saveDS() { try { localStorage.setItem('hvDisp', JSON.stringify(DS)); } catch (e) {} var was = DISP.body; Object.assign(DISP, DS);
    if (window.HV3D && window.HV3D.setQuality) window.HV3D.setQuality(DS); if (was !== DISP.body) setBodyMode(); hudKick(); }
  function dial(title, hint, min, max, step, val, fmt, on) { var w = el('div', 'dial'), h = el('div', 'dh'); h.appendChild(el('span', '', title)); var vv = el('b', '', fmt(val)); h.appendChild(vv); w.appendChild(h);
    var r = el('input'); r.type = 'range'; r.min = min; r.max = max; r.step = step; r.value = val; r.oninput = function () { vv.textContent = fmt(+r.value); on(+r.value); fill(); }; w.appendChild(r);
    function fill() { r.style.setProperty('--p', ((r.value - min) / (max - min) * 100) + '%'); } fill(); var hn = el('div', 'hint', hint(val)); w.appendChild(hn); r.addEventListener('input', function () { hn.textContent = hint(+r.value); }); b.appendChild(w); return r; }
  dial('REFRESH RATE', function (v) { return v >= 60 ? 'Follows your screen. Smoothest.' : 'Draws the 3D body and all HUD animations at most ' + v + ' times per second. Lower = less heat and battery.'; }, 10, 60, 5, DS.fps > 0 ? DS.fps : 60, function (v) { return v >= 60 ? 'MAX' : v + ' FPS'; }, function (v) { DS.fps = v >= 60 ? 0 : v; saveDS(); });
  dial('MODEL COMPLEXITY', function (v) { return LVT[v]; }, 1, 4, 1, DS.level, function (v) { return v + ' // ' + LVN[v]; }, function (v) { DS.level = v; saveDS(); });
  var live = el('div', 'live', ''), rs = el('button', '', 'RESET TO DEFAULT'); rs.onclick = function () { DS = Object.assign({}, DISP_DEF); saveDS(); drawer.noPush = true; SET_TAB = 'display'; settings(); }; b.appendChild(live); b.appendChild(rs);
  var lt = setInterval(function () { if (!live.isConnected) { clearInterval(lt); return; } var H3 = window.HV3D; live.textContent = H3 && H3.ready ? 'NOW: ' + H3.fps + ' FPS // ' + H3.ms + ' MS PER FRAME' : DISP.body !== '3d' ? '3D OFF (BODY MODEL ABOVE)' : '3D NOT RUNNING (2D FALLBACK)'; }, 500);
}

/* ---------------- clock, resize, idle lock */
function tick() { var n = new Date(); $('clock').textContent = n.toLocaleDateString('de-DE') + '  ' + n.toLocaleTimeString('de-DE'); }
var rzT = null;
function onResize() { clearTimeout(rzT); rzT = setTimeout(function () { drawBg(); if (!$('app').hidden) { framePanels(); if (D) { if (pv('pTime')) drawTimeline(); if (pv('pLab')) renderMarkers(); if (pv('pAct')) drawActivity(); if (pv('pProv')) drawCosts(); if (pv('pBody')) bodyLayout(); } hudKick(); } }, 120); }
/* (re)start the HUD loops after a settings change or resize; with animations off each draws once and stops */
function hudKick() { if ($('app').hidden) return; startTitle(); if (CORE && !coreAnim) { coreAnim = true; requestAnimationFrame(coreLoop); } if (BODY.fig && !BODY.run) { BODY.run = true; requestAnimationFrame(bodyLoop); } }

/* ---------------- header title (same look as the J.A.R.V.I.S. HUD title: spaced orange letters, glow, white shine sweep) */
var TITLE_RUN = false;
function titleLoop() {
  if ($('app').hidden) { TITLE_RUN = false; return; }
  var c = $('hTitle'), f = fitCanvas(c), g = f.g, W = f.w, H = f.h, cx = W / 2, T = 'H E A L T H V I E W', ty = 34, now = Date.now();
  g.clearRect(0, 0, W, H);
  var fs = Math.min(34, W / (W < 700 ? 27 : 20)); g.font = fs + 'px IBM Plex Mono,Consolas,monospace'; var tw0 = g.measureText(T).width, x0 = cx - tw0 / 2;
  g.shadowColor = '#ff9a3d'; g.shadowBlur = 14 + 5 * Math.sin(now / 600); tx(g, T, cx, ty, fs, '#ff9a3d', 'center');
  var ph = (now % 3500) / 3500, sx = x0 - tw0 * 0.3 + ph * tw0 * 1.6, gr = g.createLinearGradient(sx - tw0 * 0.12, 0, sx + tw0 * 0.12, 0);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.shadowColor = '#ffffff'; g.shadowBlur = 10; tx(g, T, cx, ty, fs, gr, 'center'); g.shadowBlur = 0;
  var st = '// SECURE MEDICAL ARCHIVE //';
  tx(g, st, cx, ty + 24, W < 520 ? 9.5 : 14, 'rgba(127,220,255,.62)', 'center');
  var ws = ['Holistic', 'Analysis', 'of', 'Labs,', 'Trends,', 'Health,', 'Vitals,', 'Imaging,', 'Evidence', '&', 'Wellbeing'], parts = [];
  ws.forEach(function (w0, i) { var w = window.HV_tr ? window.HV_tr(w0) : w0; var b = 'HEALTHVIEW'.indexOf(w0[0].toUpperCase()) >= 0 && !/^(of|&)$/.test(w0); parts.push([b, w[0]]); parts.push([false, w.slice(1) + (i < ws.length - 1 ? ' ' : '')]); });
  var sz = W < 520 ? 7 : 9, fnt = function (b) { return (b ? 'bold ' : '') + sz + 'px IBM Plex Mono,Consolas,monospace'; }, sw = 0;
  parts.forEach(function (q) { g.font = fnt(q[0]); sw += g.measureText(q[1]).width; });
  var px = cx - sw / 2; g.textAlign = 'left'; g.fillStyle = 'rgba(255,154,61,.85)';
  parts.forEach(function (q) { g.font = fnt(q[0]); g.fillText(q[1], px, ty + 41); px += g.measureText(q[1]).width; });
  tx(g, 'HEALTHVIEW // OPEN SOURCE', cx, ty + 53, 9, 'rgba(180,230,255,.6)', 'center');
  if (!hudNext(titleLoop, 50)) TITLE_RUN = false;
}
function startTitle() { if (!TITLE_RUN) { TITLE_RUN = true; requestAnimationFrame(titleLoop); } }
/* redraw the canvases once IBM Plex Mono has loaded */
if (document.fonts && document.fonts.load) { Promise.all([document.fonts.load('12px IBM Plex Mono'), document.fonts.load('bold 12px IBM Plex Mono')]).then(function () { window.dispatchEvent(new Event('resize')); }).catch(function () {}); }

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
/* text on a dark plate (chart labels that sit on top of bars) */
function plate(g, s, x, y, sz, col, al) { g.font = sz + 'px IBM Plex Mono,Consolas,monospace'; var w = g.measureText(s).width, x0 = al === 'right' ? x - w : x;
  g.fillStyle = 'rgba(2,6,11,.82)'; g.fillRect(x0 - 3, y - sz, w + 6, sz + 3); tx(g, s, x, y, sz, col, al); }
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
    var y10 = H - B - (10000 / mx) * (H - T2 - B); if (y10 > T2) { g.strokeStyle = 'rgba(143,230,184,.4)'; g.beginPath(); g.moveTo(L2, y10); g.lineTo(W - 4, y10); g.stroke(); plate(g, '10K GOAL', L2 + 2, y10 - 2, 9, G); }
    plate(g, 'AVG ' + Math.round(avg), W - 6, ya - 4, 10, O, 'right'); tx(g, String(Math.round(mx)), L2 - 4, T2 + 6, 10, DIM, 'right'); tx(g, '0', L2 - 4, H - B, 10, DIM, 'right');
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
