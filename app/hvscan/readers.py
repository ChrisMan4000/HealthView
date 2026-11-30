"""Readers for PDF, DOCX, XLSX, images, DICOM, audio, Apple Health, OCR.

Failure rule for every reader: a file that cannot be read is logged with log_failure(reader name, error, path) and the reader
returns its empty result ('' / {} / [] / None, or ('', 0, False) for read_pdf). A reader never raises for bad file content, so one
broken file cannot abort a scan. Expected errors are READ_ERRORS (PARSE_ERRORS where the reader also picks apart odd structures);
only readers around third-party libraries catch Exception, with a noqa note saying why. Path arguments are pathlib.Path.
"""
from __future__ import annotations

from typing import Any, Iterable
import datetime as dt
import hashlib
from collections import Counter
import html
import json
import os
import re
import statistics
import subprocess
import tempfile
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path
from hvscan.common import CFG_FILE, PARSE_ERRORS, READ_ERRORS, APP_DIR, PROJECT_DIR, Rec, TMP_DIR, load_json, log, log_failure, mkdate


# ---------------------------------------------------------------- readers
def read_pdf(p: Path) -> tuple[str, int, bool]:
    """-> (text, pages, scanned?)"""
    try:
        import pdfplumber
    except ImportError:
        log.warning('pdfplumber is not installed: PDF text is skipped')
        return '', 0, False
    try:
        with pdfplumber.open(p) as pdf:
            n = len(pdf.pages)
            use = pdf.pages[:3] if n > 40 else pdf.pages[:15]
            parts = []
            for pg in use:
                try:
                    parts.append(pg.extract_text(layout=True) or '')
                except Exception as _err:  # noqa: BLE001 - third-party PDF library: any failure means "skip this page"
                    log_failure('read_pdf', _err, p)
                    try:
                        parts.append(pg.extract_text() or '')
                    except Exception as _err2:  # noqa: BLE001 - the fallback may fail too: keep the pages already read
                        log_failure('read_pdf', _err2, p)
            chars = len(re.sub(r'\s', '', '\n'.join(parts)))
            # real table grids: rows come out tab-separated, so tight columns still split into cells
            for pg in use:
                try:
                    for tb in pg.extract_tables() or []:
                        for row in tb:
                            cells = [(c or '').replace('\n', ' ').strip() for c in row]
                            if sum(1 for c in cells if c) >= 3:
                                parts.append('\t'.join(cells))
                except Exception as _err:  # noqa: BLE001 - third-party PDF library: any failure means "skip this page"
                    log_failure('read_pdf', _err, p)
            text = '\n'.join(parts)
            return text, n, chars < 40 * max(1, len(use))
    except Exception as _err:  # noqa: BLE001 - third-party PDF library: any failure means "skip this page"
        log_failure('read_pdf', _err, p)
        return '', 0, False


def render_pdf_pages(p: Path, outdir: Path, maxpages: int = 6) -> list[str]:
    """scanned PDF -> PNG pages for OCR (needs pypdfium2)"""
    try:
        import pypdfium2 as pdfium
    except ImportError:
        return []
    out = []
    try:
        pdf = pdfium.PdfDocument(str(p))
        for i in range(min(len(pdf), maxpages)):
            img = pdf[i].render(scale=2.4).to_pil()
            q = outdir / ('pdf_%s_%d.png' % (hashlib.sha1(str(p).encode()).hexdigest()[:10], i))
            img.save(q)
            out.append(str(q))
        pdf.close()
    except Exception as _err:  # noqa: BLE001 - third-party PDF renderer: any failure means "no previews"
        log_failure('render_pdf_pages', _err, p)
    return out


def read_docx(p: Path) -> str:
    try:
        with zipfile.ZipFile(p) as z:
            x = z.read('word/document.xml').decode('utf8', 'ignore')
        x = re.sub(r'</w:p>', '\n', x)
        return html.unescape(re.sub(r'<[^>]+>', '', x))
    except READ_ERRORS as _err:
        log_failure('read_docx', _err, p)
        return ''


def read_xlsx(p: Path) -> dict[str, list[list[Any]]]:
    """-> {sheet name: [[cell, ...], ...]} using only the standard library"""
    ns = {'m': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main',
          'r': 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'}
    out = {}
    try:
        with zipfile.ZipFile(p) as z:
            ss = []
            if 'xl/sharedStrings.xml' in z.namelist():
                for si in ET.fromstring(z.read('xl/sharedStrings.xml')).findall('m:si', ns):
                    ss.append(''.join(t.text or '' for t in si.iter('{%s}t' % ns['m'])))
            rels = {r.get('Id'): r.get('Target') for r in ET.fromstring(z.read('xl/_rels/workbook.xml.rels'))}
            sheets = ET.fromstring(z.read('xl/workbook.xml')).find('m:sheets', ns)
            for sh in (sheets if sheets is not None else []):
                tgt = rels.get(sh.get('{%s}id' % ns['r'])) or ''
                if not tgt:
                    log_failure('read_xlsx', ValueError('sheet %r has no resolvable relationship' % sh.get('name')), p)
                    continue        # skip this sheet, keep the others
                tgt = tgt.lstrip('/') if tgt.startswith('/') else 'xl/' + tgt
                if tgt not in z.namelist():
                    log_failure('read_xlsx', ValueError('sheet %r points to missing part %s' % (sh.get('name'), tgt)), p)
                    continue
                rows = []
                for row in ET.fromstring(z.read(tgt)).iter('{%s}row' % ns['m']):
                    cells = {}
                    for c in row.findall('m:c', ns):
                        ref_m = re.match(r'([A-Z]+)', c.get('r', 'A'))
                        ref = ref_m.group(1) if ref_m else 'A'
                        col = 0
                        for ch in ref:
                            col = col * 26 + ord(ch) - 64
                        v = c.find('m:v', ns)
                        t = c.get('t')
                        if t == 's' and v is not None and v.text is not None:
                            val = ss[int(v.text)]
                        elif t == 'inlineStr':
                            val = ''.join(x.text or '' for x in c.iter('{%s}t' % ns['m']))
                        else:
                            val = v.text if v is not None else None
                        cells[col - 1] = val
                    if cells:
                        rows.append([cells.get(i) for i in range(max(cells) + 1)])
                out[sh.get('name') or ''] = rows
    except PARSE_ERRORS as _err:
        log_failure('read_xlsx', _err, p)
    return out


def exif_date(p: Path) -> dt.date | None:
    try:
        from PIL import Image
        with Image.open(p) as im:
            ex = im.getexif()
            v = ex.get(36867) or ex.get_ifd(0x8769).get(36867) or ex.get(306)
            if v:
                m = re.match(r'(\d{4}):(\d{2}):(\d{2})', str(v))
                if m:
                    return mkdate(*m.groups())
    except Exception as _err:  # noqa: BLE001 - third-party image library: any failure means "no EXIF date"
        log_failure('exif_date', _err, p)
    return None


def dicom_preview(files: list[Any], outdir: Path) -> list[Rec]:
    """uncompressed MR/CT DICOM -> one PNG per series (middle slice) + slice count. Needs numpy + Pillow."""
    try:
        import numpy as np
        from PIL import Image
    except ImportError:
        return []
    series = {}
    for f in files:
        try:
            b = open(f, 'rb').read()
        except READ_ERRORS as _err:
            log_failure('dicom_preview', _err, f)
            continue
        if b[128:132] != b'DICM' or b'1.2.840.10008.1.2.1\x00' not in b[:2000]:
            continue
        t: Rec = {}
        for tag, name in (((0x0008, 0x103E), 'series'), ((0x0028, 0x0010), 'rows'), ((0x0028, 0x0011), 'cols'),
                          ((0x0028, 0x0100), 'bits'), ((0x0020, 0x0013), 'inst'), ((0x0028, 0x1050), 'wc'), ((0x0028, 0x1051), 'ww')):
            k = tag[0].to_bytes(2, 'little') + tag[1].to_bytes(2, 'little')
            i = b.find(k)
            if i < 0:
                continue
            vr = b[i + 4:i + 6]
            if vr in (b'US', b'SS'):
                t[name] = int.from_bytes(b[i + 8:i + 10], 'little')
            else:
                ln = int.from_bytes(b[i + 6:i + 8], 'little')
                t[name] = b[i + 8:i + 8 + ln].decode('latin1', 'ignore').strip('\x00 ')
        if not t.get('rows') or not t.get('cols') or t.get('bits') != 16:
            continue
        px = b.rfind(b'\xe0\x7f\x10\x00')
        if px < 0:
            continue
        n = t['rows'] * t['cols'] * 2
        raw = b[px + 12:px + 12 + n]
        if len(raw) != n:
            continue
        series.setdefault(t.get('series') or 'SERIES', []).append((int(str(t.get('inst') or 0).split('.')[0] or 0), raw, t))
    out = []
    outdir.mkdir(parents=True, exist_ok=True)
    stems = {name: re.sub(r'[^A-Za-z0-9]+', '_', name)[:40] for name in series}
    stem_count = Counter(stems.values())
    for name, sl in series.items():
        sl.sort(key=lambda x: x[0])
        inst, raw, t = sl[len(sl) // 2]
        a = np.frombuffer(raw, dtype='<u2').reshape(t['rows'], t['cols']).astype('float32')
        lo, hi = np.percentile(a, 1), np.percentile(a, 99.5)
        a = np.clip((a - lo) / max(1.0, hi - lo) * 255, 0, 255).astype('uint8')
        stem = stems[name]
        if stem_count[stem] > 1:        # names that differ only in punctuation (or past 40 chars) must not share a PNG
            stem += '_' + hashlib.sha1(name.encode('utf-8', 'replace')).hexdigest()[:6]
        fn = stem + '.png'
        Image.fromarray(a).save(outdir / fn)
        out.append({'series': name, 'slices': len(sl), 'png': str((outdir / fn).relative_to(PROJECT_DIR)), 'size': [t['cols'], t['rows']]})
    return out


def mp3_info(p: Path) -> Rec:
    """ID3 title/artist + rough length (from file size at 128 kbit/s if no better data)"""
    info: Rec = {}
    try:
        b = open(p, 'rb').read(200000)
        if b[:3] == b'ID3':
            i = 10
            size = (b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9]
            while i < min(size + 10, len(b) - 10):
                fid, fl = b[i:i + 4].decode('latin1', 'ignore'), int.from_bytes(b[i + 4:i + 8], 'big')
                if not fid.strip('\x00') or fl <= 0:
                    break
                if fid in ('TIT2', 'TPE1', 'TALB', 'COMM'):
                    raw = b[i + 11:i + 10 + fl]
                    enc = b[i + 10]
                    txt = raw.decode('utf-16' if enc in (1, 2) else 'latin1', 'ignore').strip('\x00 ')
                    info[{'TIT2': 'title', 'TPE1': 'artist', 'TALB': 'album', 'COMM': 'comment'}[fid]] = txt[:120]
                i += 10 + fl
        info['minutes'] = round(p.stat().st_size * 8 / 128000 / 60, 1)
    except (OSError, IndexError, KeyError, ValueError) as _err:
        log_failure('mp3_info', _err, p)
    return info


def read_office_xml(p: Path, members: Iterable[str]) -> str:
    """odt / pptx / docx-like zip files: text from the given xml members"""
    try:
        with zipfile.ZipFile(p) as z:
            names = [n for n in z.namelist() if any(re.fullmatch(m, n) for m in members)]
            parts = []
            for n in sorted(names):
                x = z.read(n).decode('utf8', 'ignore')
                x = re.sub(r'</(w:p|a:p|text:p|text:h)>', '\n', x)
                parts.append(html.unescape(re.sub(r'<[^>]+>', ' ', x)))
            return re.sub(r'[ \t]+', ' ', '\n'.join(parts))
    except READ_ERRORS as _err:
        log_failure('read_office_xml', _err, p)
        return ''


def read_rtf(p: Path) -> str:
    try:
        t = p.read_text(encoding='latin1', errors='ignore')
    except READ_ERRORS as _err:
        log_failure('read_rtf', _err, p)
        return ''
    t = re.sub(r"\\'([0-9a-f]{2})", lambda m: bytes.fromhex(m.group(1)).decode('cp1252', 'ignore'), t)
    t = re.sub(r'\\(par|line)\b', '\n', t)
    t = re.sub(r'\\[a-z]+-?\d* ?|[{}]', '', t)
    return t


def read_eml(p: Path) -> str:
    import email
    from email import policy
    try:
        m = email.message_from_bytes(p.read_bytes(), policy=policy.default)
        body = m.get_body(preferencelist=('plain', 'html'))
        txt = body.get_content() if body else ''
        if body and body.get_content_type() == 'text/html':
            txt = html.unescape(re.sub(r'<[^>]+>', ' ', txt))
        return 'Subject: %s\nFrom: %s\nDate: %s\n\n%s' % (m['subject'], m['from'], m['date'], txt)
    except PARSE_ERRORS as _err:
        log_failure('read_eml', _err, p)
        return ''


def dicom_tags(p: Path) -> Rec:
    """tiny DICOM reader: StudyDate, Modality, StudyDescription, BodyPart (explicit/implicit little endian)"""
    want = {(0x0008, 0x0020): 'date', (0x0008, 0x0060): 'modality', (0x0008, 0x1030): 'desc',
            (0x0018, 0x0015): 'body', (0x0008, 0x103E): 'series'}
    out = {}
    try:
        b = open(p, 'rb').read(200000)
    except READ_ERRORS as _err:
        log_failure('dicom_tags', _err, p)
        return out
    for (g, e), name in want.items():
        tag = g.to_bytes(2, 'little') + e.to_bytes(2, 'little')
        i = b.find(tag)
        while i >= 0 and name not in out:
            vr = b[i + 4:i + 6]
            if vr.isalpha() and vr.isupper():
                ln = int.from_bytes(b[i + 6:i + 8], 'little')
                val = b[i + 8:i + 8 + ln]
            else:
                ln = int.from_bytes(b[i + 4:i + 8], 'little')
                val = b[i + 8:i + 8 + ln] if ln < 200 else b''
            s = val.decode('latin1', 'ignore').strip('\x00 ')
            if s and ln < 200 and all(31 < ord(ch) < 127 for ch in s):
                out[name] = s
            i = b.find(tag, i + 1)
    return out


def apple_day(sd: str) -> str:
    """Apple Health date '20151023113735+0100' or '2015-10-23 11:37:35 +0100' -> '2015-10-23'"""
    if len(sd) >= 8 and sd[:8].isdigit():
        return sd[:4] + '-' + sd[4:6] + '-' + sd[6:8]
    return sd[:10]


def apple_time(sd: str) -> dt.datetime:
    if len(sd) >= 14 and sd[:14].isdigit():
        return dt.datetime.strptime(sd[:14], '%Y%m%d%H%M%S')
    return dt.datetime.strptime(sd[:19].replace('T', ' '), '%Y-%m-%d %H:%M:%S')


def merge_days(rows: list[list[Any]]) -> list[list[Any]]:
    """one row per day: sums stay sums, [avg,min,max] rows are averaged"""
    out = {}
    for r in rows:
        d = apple_day(r[0])
        if len(r) == 2:
            out[d] = [d, round(out.get(d, [d, 0])[1] + r[1], 2)]
        else:
            o = out.get(d)
            out[d] = [d, r[1], r[2], r[3], 1] if not o else [d, o[1] + r[1], min(o[2], r[2]), max(o[3], r[3]), o[4] + 1]
    res = []
    for d in sorted(out):
        o = out[d]
        res.append(o if len(o) == 2 else [d, round(o[1] / o[4], 2), o[2], o[3]])
    return res


APPLE_SUM_METRICS = {'HKQuantityTypeIdentifierStepCount': 'steps', 'HKQuantityTypeIdentifierDistanceWalkingRunning': 'dist_km',
          'HKQuantityTypeIdentifierActiveEnergyBurned': 'active_kcal', 'HKQuantityTypeIdentifierFlightsClimbed': 'floors',
          'HKQuantityTypeIdentifierAppleExerciseTime': 'exercise_min', 'HKQuantityTypeIdentifierAppleStandTime': 'stand_min'}
APPLE_AVG_METRICS = {'HKQuantityTypeIdentifierHeartRate': 'hr', 'HKQuantityTypeIdentifierRestingHeartRate': 'rest_hr',
          'HKQuantityTypeIdentifierBodyMass': 'weight', 'HKQuantityTypeIdentifierBloodPressureSystolic': 'bp_sys',
          'HKQuantityTypeIdentifierBloodPressureDiastolic': 'bp_dia', 'HKQuantityTypeIdentifierOxygenSaturation': 'spo2',
          'HKQuantityTypeIdentifierHeartRateVariabilitySDNN': 'hrv', 'HKQuantityTypeIdentifierBodyFatPercentage': 'fat_pct',
          'HKQuantityTypeIdentifierVO2Max': 'vo2', 'HKQuantityTypeIdentifierWalkingHeartRateAverage': 'walk_hr',
          'HKQuantityTypeIdentifierRespiratoryRate': 'resp', 'HKQuantityTypeIdentifierHeadphoneAudioExposure': 'audio_db',
          'HKQuantityTypeIdentifierEnvironmentalAudioExposure': 'env_db', 'HKQuantityTypeIdentifierWalkingSpeed': 'walk_speed',
          'HKQuantityTypeIdentifierBodyMassIndex': 'bmi', 'HKQuantityTypeIdentifierBodyTemperature': 'temp'}

# (metric, unit in the export) -> conversion to the metric's own unit. Division stays division: v / 1000 and v * 0.001 differ in the last bit.
APPLE_UNIT_FIX = {('hr', 'count/s'): lambda v: v * 60, ('dist_km', 'm'): lambda v: v / 1000, ('dist_km', 'mi'): lambda v: v * 1.609,
               ('weight', 'lb'): lambda v: v * 0.4536}
APPLE_FRACTION_METRICS = ('spo2', 'fat_pct')   # exported as 0..1 by some devices; the dashboard wants percent


def apple_convert(k: str, u: str, v: float) -> float:
    """Convert one Apple Health value to the dashboard unit."""
    fix = APPLE_UNIT_FIX.get((k, u))
    if fix:
        v = fix(v)
    if k in APPLE_FRACTION_METRICS and v <= 1:
        v *= 100
    return v


def apple_health(stream: Any) -> Rec:
    """Apple Health export.xml -> daily aggregates. `stream` is an open binary file (or any readable byte stream)."""
    day = {}
    one = {}
    me = {}
    sleep = {}
    for ev, el in ET.iterparse(stream, events=('end',)):
        if el.tag == 'Record':
            t = el.get('type')
            k = APPLE_SUM_METRICS.get(t) or APPLE_AVG_METRICS.get(t)
            if k or t == 'HKQuantityTypeIdentifierHeight':
                try:
                    v = float(el.get('value'))
                except (TypeError, ValueError):
                    el.clear()
                    continue
                d = apple_day(el.get('startDate') or '')
                u = el.get('unit') or ''
                if t == 'HKQuantityTypeIdentifierHeight':
                    one['height_m'] = v / 100 if u == 'cm' else v
                else:
                    assert k is not None    # this branch is reached only for k or the height type
                    v = apple_convert(k, u, v)
                    a = day.setdefault(d, {})
                    if k in APPLE_SUM_METRICS.values():
                        a[k] = a.get(k, 0) + v
                    else:
                        s = a.setdefault('_' + k, [0, 0, 1e9, -1e9])
                        s[0] += v
                        s[1] += 1
                        s[2] = min(s[2], v)
                        s[3] = max(s[3], v)
            elif t == 'HKCategoryTypeIdentifierSleepAnalysis' and 'Asleep' in (el.get('value') or ''):
                try:
                    a = apple_time(el.get('startDate') or '')
                    b = apple_time(el.get('endDate') or '')
                    k2 = b.date().isoformat()
                    sleep[k2] = sleep.get(k2, 0) + (b - a).total_seconds() / 3600
                except ValueError:
                    pass
        elif el.tag == 'Me':
            me = dict(el.attrib)
        el.clear()
    series = {}
    for d in sorted(day):
        for k, v in day[d].items():
            if k.startswith('_'):
                series.setdefault(k[1:], []).append([d, round(v[0] / v[1], 2), round(v[2], 1), round(v[3], 1)])
            else:
                series.setdefault(k, []).append([d, round(v, 2)])
    if sleep:
        series['sleep_h'] = [[d, round(v, 2)] for d, v in sorted(sleep.items()) if 0 < v < 16]
    sx = me.get('HKCharacteristicTypeIdentifierBiologicalSex', '')
    sex = 'male' if sx in ('2', 'HKBiologicalSexMale') else 'female' if sx in ('1', 'HKBiologicalSexFemale') else ''
    dob = me.get('HKCharacteristicTypeIdentifierDateOfBirth', '')
    bt = me.get('HKCharacteristicTypeIdentifierBloodType', '')
    BT = {'HKBloodTypeAPositive': 'A+', 'HKBloodTypeANegative': 'A-', 'HKBloodTypeBPositive': 'B+', 'HKBloodTypeBNegative': 'B-',
          'HKBloodTypeABPositive': 'AB+', 'HKBloodTypeABNegative': 'AB-', 'HKBloodTypeOPositive': '0+', 'HKBloodTypeONegative': '0-',
          '1': 'A+', '2': 'A-', '3': 'B+', '4': 'B-', '5': 'AB+', '6': 'AB-', '7': '0+', '8': '0-'}
    return {'series': series, 'height_m': one.get('height_m'), 'dob_hint': dob, 'blood': BT.get(bt, ''), 'sex': sex}


# ---------------------------------------------------------------- OCR (Windows built-in)
def ocr_supported() -> bool:
    """Windows OCR needs powershell.exe and the built-in Windows OCR engine."""
    return os.name == 'nt'


def run_ocr(paths: list[str]) -> dict[str, Rec]:
    """-> {path: {'text':..., 'rows':[[cells]], 'err':...}}"""
    if not ocr_supported() or not paths:
        return {}
    res = {}
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=TMP_DIR) as td:
        lst = Path(td) / 'list.txt'
        out = Path(td) / 'out.jsonl'
        lst.write_text('\n'.join(paths), encoding='utf-8')
        cfg = load_json(CFG_FILE, {})
        cmd = ['powershell.exe', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', str(APP_DIR / 'ocr.ps1'),
               '-ListFile', str(lst), '-OutFile', str(out)]
        if cfg.get('ocr_lang'):
            cmd += ['-Lang', cfg['ocr_lang']]
        try:
            done = subprocess.run(cmd, timeout=60 + 20 * len(paths), creationflags=0x08000000, check=False)
        except (OSError, subprocess.SubprocessError) as e:
            log_failure('OCR (powershell)', e)
            return {p: {'text': '', 'rows': [], 'err': str(e)} for p in paths}
        if done.returncode != 0:
            log.warning('OCR script exited with code %s; %d image(s) may have no text', done.returncode, len(paths))
        if not out.exists():
            log.warning('OCR script wrote no result file; %d image(s) have no text (is ocr.ps1 at %s?)', len(paths), APP_DIR / 'ocr.ps1')
        else:
            for line in out.read_text(encoding='utf-8-sig').splitlines():
                try:
                    o = json.loads(line)
                except ValueError:
                    continue
                res[o.get('path', '')] = {'text': o.get('text', ''), 'rows': ocr_rows(o), 'err': o.get('err', '')}
            failed = [k for k, v in res.items() if v['err']]
            if failed:
                log.warning('OCR could not read %d of %d image(s), first: %s: %s', len(failed), len(paths), failed[0], res[failed[0]]['err'])
    return res


def ocr_rows(o: Rec) -> list[list[str]]:
    """OCR lines with positions -> table rows (fixes tilted photos by measuring line slope)"""
    L = [x for x in (o.get('lines') or []) if isinstance(x, list) and len(x) >= 5]
    if not L:
        return []
    H = o.get('h') or 1
    W = o.get('w') or 1
    sl = [(x[2] + x[4] / 2, x[5]) for x in L if len(x) >= 6 and x[3] > W * 0.08 and x[5] and abs(x[5]) < 0.3]
    gm = statistics.median([s for _, s in sl]) if sl else 0.0

    def slope_at(cy: float) -> float:
        near = [s for y, s in sl if abs(y - cy) < H * 0.12]
        return statistics.median(near) if len(near) >= 3 else gm
    items = []
    for x in L:
        t, lx, ly, w, h = x[:5]
        wh = x[6] if len(x) >= 7 and x[6] else h
        cx, cy = lx + w / 2, ly + h / 2
        items.append((cy - slope_at(cy) * cx, lx, t, wh))
    items.sort()
    rows = []
    for y0, lx, t, wh in items:
        if rows and abs(rows[-1][0] - y0) < 0.55 * wh:
            r = rows[-1]
            r[1].append((lx, t))
            r[0] = (r[0] * r[2] + y0) / (r[2] + 1)
            r[2] += 1
        else:
            rows.append([y0, [(lx, t)], 1])
    return [[t for _, t in sorted(r[1])] for r in rows]
