"""HealthView scanner.

Walks the Health folder (the parent of the HealthView folder) and all subfolders, reads every
file type it can (PDF text, scanned PDFs + photos via Windows OCR, DOCX, XLSX, ZIP / Apple Health
export, DICOM studies, HTML/TXT), finds lab values, diagnoses, dates and findings, and writes
HealthView\\data\\data.json. Results per file are cached in data\\cache.json, so only new or
changed files are read again. Nothing is sent to the internet.

Run:  python scan.py            (normal)
      python scan.py --no-ocr   (skip OCR)
"""
import datetime as dt
import hashlib
import html
import json
import os
import re
import statistics
import subprocess
import sys
import tempfile
import time
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import markers as MK  # noqa: E402

HV = HERE.parent
DATA = Path(os.environ.get('HV_DATA') or (HV / 'data'))  # env override: used by the demo session
CFG_FILE = Path(os.environ.get('HV_CFG') or (HV / 'healthview-config.json'))
CACHE_V = 4
VERSION = '1.5.0'
APPLE_V = 3
TMP = DATA / 'tmp'

SKIP_EXT = {'.dll', '.exe', '.config', '.manifest', '.nlp', '.cch', '.chm', '.vxd', '.scc', '.rsm',
            '.registry', '.localgac', '.xsl', '.ico', '.lnk', '.ini', '.db', '.tmp', '.ds_store'}
IMG_EXT = {'.jpg', '.jpeg', '.png', '.heic', '.heif', '.tif', '.tiff', '.bmp', '.gif', '.webp'}
AUDIO_EXT = {'.mp3', '.m4a', '.wav', '.aac'}
VIDEO_EXT = {'.mov', '.mp4', '.avi'}
SKIP_DIRS = {'dcsview', '$recycle.bin', 'node_modules', '__pycache__', '.git'}


# ---------------------------------------------------------------- small helpers
def load_json(p, default):
    try:
        return json.loads(Path(p).read_text(encoding='utf-8-sig'))
    except Exception:
        return default


def save_json(p, obj):
    p = Path(p)
    tmp = p.with_suffix(p.suffix + '.tmp')
    txt = json.dumps(obj, ensure_ascii=False, separators=(',', ':'))
    for i in range(25):  # OneDrive sometimes locks a file for a moment
        try:
            tmp.write_text(txt, encoding='utf-8')
            os.replace(tmp, p)
            return
        except PermissionError:
            time.sleep(0.2 + i * 0.1)
    p.write_text(txt, encoding='utf-8')


def status(state, msg='', done=0, total=0):
    save_json(DATA / 'status.json', {'state': state, 'msg': msg, 'done': done, 'total': total, 'ts': time.time()})


def sha1_file(p):
    h = hashlib.sha1()
    with open(p, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()


def num(s):
    """'3,9' / '1.128' / '233.0' -> float"""
    s = s.strip().replace(' ', '')
    if re.fullmatch(r'\d{1,3}(\.\d{3})+,\d+', s):
        s = s.replace('.', '').replace(',', '.')
    else:
        s = s.replace(',', '.')
    return float(s)


def iso(d):
    return d.strftime('%Y-%m-%d') if d else None


def mkdate(y, m, d=1):
    try:
        y = int(y)
        if y < 100:
            y += 2000 if y <= 40 else 1900
        r = dt.date(y, int(m), int(d))
        if dt.date(1960, 1, 1) <= r <= dt.date.today() + dt.timedelta(days=400):
            return r
    except (ValueError, TypeError):
        pass
    return None


# ---------------------------------------------------------------- dates
RX_IOS = re.compile(r'(?<!\d)(19\d{2}|20\d{2})(\d{2})(\d{2})_\d{6}')
RX_YMD = re.compile(r'(?<!\d)(19\d{2}|20\d{2})[.\-](\d{1,2})[.\-](\d{1,2})(?!\d)')
RX_DMY = re.compile(r'(?<![\d.])(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4}|\d{2})(?![\d])')
RX_MY = re.compile(r'(?<!\d)(\d{1,2})[_.\-](19\d{2}|20\d{2})(?!\d)')
RX_Y8 = re.compile(r'(?<!\d)(19\d{2}|20\d{2})(\d{2})(\d{2})(?!\d)')
RX_US = re.compile(r'(?<!\d)(\d{1,2})/(\d{1,2})/(19\d{2}|20\d{2})(?!\d)')
RX_Y = re.compile(r'(?<!\d)(19[89]\d|20[0-4]\d)(?!\d)')


def date_from_name(s):
    """date from a file or folder name -> (date, precision)"""
    for rx, order, prec in ((RX_IOS, 'ymd', 'day'), (RX_YMD, 'ymd', 'day'), (RX_DMY, 'dmy', 'day'),
                            (RX_MY, 'my', 'month'), (RX_Y8, 'ymd', 'day')):
        m = rx.search(s)
        if m:
            g = m.groups()
            d = mkdate(*g) if order == 'ymd' else mkdate(g[2], g[1], g[0]) if order == 'dmy' else mkdate(g[1], g[0], 1)
            if d:
                return d, prec
    m = RX_Y.search(s)
    if m:
        return mkdate(m.group(1), 7, 1), 'year'
    return None, None


DOC_KEYS = re.compile(r'(Abnahme\w*(?:\s+und\s+-?zeit)?|Probenentnahme|Entnahme|EING\.-DATUM|Eingang|Untersuchungsdatum|'
                      r'DATE OF EXAM|Date of exam|FECHA INGRESO|Collected|Datum|Date|Druckdatum|vom|am)\s*[:.]?\s*', re.I)
BIRTH = re.compile(r'(geb\.?|geboren|Geburts\w*|Date of birth|D\.?O\.?B|Birth)', re.I)


def all_dates(text):
    out = []
    for rx, kind in ((RX_DMY, 'dmy'), (RX_YMD, 'ymd'), (RX_US, 'us'), (RX_Y8, 'ymd')):
        for m in rx.finditer(text):
            g = m.groups()
            d = mkdate(g[2], g[1], g[0]) if kind == 'dmy' else mkdate(g[2], g[0], g[1]) if kind == 'us' else mkdate(*g)
            if d and d.year >= 1990:
                out.append((m.start(), d))
    return sorted(out)


def date_from_text(text, dob=None):
    if not text:
        return None
    t = text[:20000]
    ds = [(p, d) for p, d in all_dates(t) if d != dob and not BIRTH.search(t[max(0, p - 40):p])]
    for p, d in ds:  # prefer dates right after a keyword
        if DOC_KEYS.search(t[max(0, p - 32):p]):
            return d
    return ds[0][1] if ds else None


def find_dob(texts):
    c = {}
    for t in texts:
        for m in BIRTH.finditer(t or ''):
            seg = t[m.end():m.end() + 40]
            for _, d in all_dates(seg)[:1] or []:
                pass
            for rx, kind in ((RX_DMY, 'dmy'), (RX_YMD, 'ymd')):
                mm = rx.search(seg)
                if mm:
                    g = mm.groups()
                    d = mkdate(g[2], g[1], g[0]) if kind == 'dmy' else mkdate(*g)
                    if d and d.year < 2005:
                        c[d] = c.get(d, 0) + 1
                    break
    return max(c, key=c.get) if c else None


# ---------------------------------------------------------------- readers
def read_pdf(p):
    """-> (text, pages, scanned?)"""
    try:
        import pdfplumber
    except ImportError:
        return '', 0, False
    try:
        with pdfplumber.open(p) as pdf:
            n = len(pdf.pages)
            use = pdf.pages[:3] if n > 40 else pdf.pages[:15]
            parts = []
            for pg in use:
                try:
                    parts.append(pg.extract_text(layout=True) or '')
                except Exception:
                    parts.append(pg.extract_text() or '')
            chars = len(re.sub(r'\s', '', '\n'.join(parts)))
            # real table grids: rows come out tab-separated, so tight columns still split into cells
            for pg in use:
                try:
                    for tb in pg.extract_tables() or []:
                        for row in tb:
                            cells = [(c or '').replace('\n', ' ').strip() for c in row]
                            if sum(1 for c in cells if c) >= 3:
                                parts.append('\t'.join(cells))
                except Exception:
                    pass
            text = '\n'.join(parts)
            return text, n, chars < 40 * max(1, len(use))
    except Exception:
        return '', 0, False


def render_pdf_pages(p, outdir, maxpages=6):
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
            q = Path(outdir) / ('pdf_%s_%d.png' % (hashlib.sha1(str(p).encode()).hexdigest()[:10], i))
            img.save(q)
            out.append(str(q))
        pdf.close()
    except Exception:
        pass
    return out


def read_docx(p):
    try:
        with zipfile.ZipFile(p) as z:
            x = z.read('word/document.xml').decode('utf8', 'ignore')
        x = re.sub(r'</w:p>', '\n', x)
        return html.unescape(re.sub(r'<[^>]+>', '', x))
    except Exception:
        return ''


def read_xlsx(p):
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
            for sh in ET.fromstring(z.read('xl/workbook.xml')).find('m:sheets', ns):
                tgt = rels.get(sh.get('{%s}id' % ns['r']), '')
                tgt = tgt.lstrip('/') if tgt.startswith('/') else 'xl/' + tgt
                rows = []
                for row in ET.fromstring(z.read(tgt)).iter('{%s}row' % ns['m']):
                    cells = {}
                    for c in row.findall('m:c', ns):
                        ref = re.match(r'([A-Z]+)', c.get('r', 'A')).group(1)
                        col = 0
                        for ch in ref:
                            col = col * 26 + ord(ch) - 64
                        v = c.find('m:v', ns)
                        t = c.get('t')
                        if t == 's' and v is not None:
                            val = ss[int(v.text)]
                        elif t == 'inlineStr':
                            val = ''.join(x.text or '' for x in c.iter('{%s}t' % ns['m']))
                        else:
                            val = v.text if v is not None else None
                        cells[col - 1] = val
                    if cells:
                        rows.append([cells.get(i) for i in range(max(cells) + 1)])
                out[sh.get('name')] = rows
    except Exception:
        pass
    return out


def exif_date(p):
    try:
        from PIL import Image
        with Image.open(p) as im:
            ex = im.getexif()
            v = ex.get(36867) or ex.get_ifd(0x8769).get(36867) or ex.get(306)
            if v:
                m = re.match(r'(\d{4}):(\d{2}):(\d{2})', str(v))
                if m:
                    return mkdate(*m.groups())
    except Exception:
        pass
    return None


def dicom_preview(files, outdir):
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
        except OSError:
            continue
        if b[128:132] != b'DICM' or b'1.2.840.10008.1.2.1\x00' not in b[:2000]:
            continue
        t = {}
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
    for name, sl in series.items():
        sl.sort(key=lambda x: x[0])
        inst, raw, t = sl[len(sl) // 2]
        a = np.frombuffer(raw, dtype='<u2').reshape(t['rows'], t['cols']).astype('float32')
        lo, hi = np.percentile(a, 1), np.percentile(a, 99.5)
        a = np.clip((a - lo) / max(1.0, hi - lo) * 255, 0, 255).astype('uint8')
        fn = re.sub(r'[^A-Za-z0-9]+', '_', name)[:40] + '.png'
        Image.fromarray(a).save(outdir / fn)
        out.append({'series': name, 'slices': len(sl), 'png': str((outdir / fn).relative_to(HV)), 'size': [t['cols'], t['rows']]})
    return out


def mp3_info(p):
    """ID3 title/artist + rough length (from file size at 128 kbit/s if no better data)"""
    info = {}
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
    except Exception:
        pass
    return info


def read_office_xml(p, members):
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
    except Exception:
        return ''


def read_rtf(p):
    t = p.read_text(encoding='latin1', errors='ignore')
    t = re.sub(r"\\'([0-9a-f]{2})", lambda m: bytes.fromhex(m.group(1)).decode('cp1252', 'ignore'), t)
    t = re.sub(r'\\(par|line)\b', '\n', t)
    t = re.sub(r'\\[a-z]+-?\d* ?|[{}]', '', t)
    return t


def read_eml(p):
    import email
    from email import policy
    try:
        m = email.message_from_bytes(p.read_bytes(), policy=policy.default)
        body = m.get_body(preferencelist=('plain', 'html'))
        txt = body.get_content() if body else ''
        if body and body.get_content_type() == 'text/html':
            txt = html.unescape(re.sub(r'<[^>]+>', ' ', txt))
        return 'Subject: %s\nFrom: %s\nDate: %s\n\n%s' % (m['subject'], m['from'], m['date'], txt)
    except Exception:
        return ''


def dicom_tags(p):
    """tiny DICOM reader: StudyDate, Modality, StudyDescription, BodyPart (explicit/implicit little endian)"""
    want = {(0x0008, 0x0020): 'date', (0x0008, 0x0060): 'modality', (0x0008, 0x1030): 'desc',
            (0x0018, 0x0015): 'body', (0x0008, 0x103E): 'series'}
    out = {}
    try:
        b = open(p, 'rb').read(200000)
    except Exception:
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


def ah_day(sd):
    """Apple Health date '20151023113735+0100' or '2015-10-23 11:37:35 +0100' -> '2015-10-23'"""
    if len(sd) >= 8 and sd[:8].isdigit():
        return sd[:4] + '-' + sd[4:6] + '-' + sd[6:8]
    return sd[:10]


def ah_time(sd):
    if len(sd) >= 14 and sd[:14].isdigit():
        return dt.datetime.strptime(sd[:14], '%Y%m%d%H%M%S')
    return dt.datetime.strptime(sd[:19].replace('T', ' '), '%Y-%m-%d %H:%M:%S')


def merge_days(rows):
    """one row per day: sums stay sums, [avg,min,max] rows are averaged"""
    out = {}
    for r in rows:
        d = ah_day(r[0])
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


def apple_health(xml_bytes_iter_source):
    """Apple Health export.xml -> daily aggregates"""
    day = {}
    one = {}
    me = {}
    SUM = {'HKQuantityTypeIdentifierStepCount': 'steps', 'HKQuantityTypeIdentifierDistanceWalkingRunning': 'dist_km',
           'HKQuantityTypeIdentifierActiveEnergyBurned': 'active_kcal', 'HKQuantityTypeIdentifierFlightsClimbed': 'floors',
           'HKQuantityTypeIdentifierAppleExerciseTime': 'exercise_min', 'HKQuantityTypeIdentifierAppleStandTime': 'stand_min'}
    AVG = {'HKQuantityTypeIdentifierHeartRate': 'hr', 'HKQuantityTypeIdentifierRestingHeartRate': 'rest_hr',
           'HKQuantityTypeIdentifierBodyMass': 'weight', 'HKQuantityTypeIdentifierBloodPressureSystolic': 'bp_sys',
           'HKQuantityTypeIdentifierBloodPressureDiastolic': 'bp_dia', 'HKQuantityTypeIdentifierOxygenSaturation': 'spo2',
           'HKQuantityTypeIdentifierHeartRateVariabilitySDNN': 'hrv', 'HKQuantityTypeIdentifierBodyFatPercentage': 'fat_pct',
           'HKQuantityTypeIdentifierVO2Max': 'vo2', 'HKQuantityTypeIdentifierWalkingHeartRateAverage': 'walk_hr',
           'HKQuantityTypeIdentifierRespiratoryRate': 'resp', 'HKQuantityTypeIdentifierHeadphoneAudioExposure': 'audio_db',
           'HKQuantityTypeIdentifierEnvironmentalAudioExposure': 'env_db', 'HKQuantityTypeIdentifierWalkingSpeed': 'walk_speed',
           'HKQuantityTypeIdentifierBodyMassIndex': 'bmi', 'HKQuantityTypeIdentifierBodyTemperature': 'temp'}
    sleep = {}
    for ev, el in ET.iterparse(xml_bytes_iter_source, events=('end',)):
        if el.tag == 'Record':
            t = el.get('type')
            k = SUM.get(t) or AVG.get(t)
            if k or t == 'HKQuantityTypeIdentifierHeight':
                try:
                    v = float(el.get('value'))
                except (TypeError, ValueError):
                    el.clear()
                    continue
                d = ah_day(el.get('startDate') or '')
                u = el.get('unit') or ''
                if t == 'HKQuantityTypeIdentifierHeight':
                    one['height_m'] = v / 100 if u == 'cm' else v
                elif k:
                    if k == 'hr' and u == 'count/s':
                        v *= 60
                    if k == 'dist_km' and u == 'm':
                        v /= 1000
                    if k == 'dist_km' and u == 'mi':
                        v *= 1.609
                    if k == 'weight' and u == 'lb':
                        v *= 0.4536
                    if k in ('spo2', 'fat_pct') and v <= 1:
                        v *= 100
                    a = day.setdefault(d, {})
                    if k in SUM.values():
                        a[k] = a.get(k, 0) + v
                    else:
                        s = a.setdefault('_' + k, [0, 0, 1e9, -1e9])
                        s[0] += v
                        s[1] += 1
                        s[2] = min(s[2], v)
                        s[3] = max(s[3], v)
            elif t == 'HKCategoryTypeIdentifierSleepAnalysis' and 'Asleep' in (el.get('value') or ''):
                try:
                    a = ah_time(el.get('startDate') or '')
                    b = ah_time(el.get('endDate') or '')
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
def run_ocr(paths):
    """-> {path: {'text':..., 'rows':[[cells]], 'err':...}}"""
    if os.name != 'nt' or not paths:
        return {}
    res = {}
    TMP.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=TMP) as td:
        lst = Path(td) / 'list.txt'
        out = Path(td) / 'out.jsonl'
        lst.write_text('\n'.join(paths), encoding='utf-8')
        cfg = load_json(CFG_FILE, {})
        cmd = ['powershell.exe', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', str(HERE / 'ocr.ps1'),
               '-ListFile', str(lst), '-OutFile', str(out)]
        if cfg.get('ocr_lang'):
            cmd += ['-Lang', cfg['ocr_lang']]
        try:
            subprocess.run(cmd, timeout=60 + 20 * len(paths), creationflags=0x08000000, check=False)
        except Exception as e:  # noqa: BLE001
            return {p: {'text': '', 'rows': [], 'err': str(e)} for p in paths}
        if out.exists():
            for line in out.read_text(encoding='utf-8-sig').splitlines():
                try:
                    o = json.loads(line)
                except ValueError:
                    continue
                res[o.get('path', '')] = {'text': o.get('text', ''), 'rows': ocr_rows(o), 'err': o.get('err', '')}
    return res


def ocr_rows(o):
    """OCR lines with positions -> table rows (fixes tilted photos by measuring line slope)"""
    L = [x for x in (o.get('lines') or []) if isinstance(x, list) and len(x) >= 5]
    if not L:
        return []
    H = o.get('h') or 1
    W = o.get('w') or 1
    sl = [(x[2] + x[4] / 2, x[5]) for x in L if len(x) >= 6 and x[3] > W * 0.08 and x[5] and abs(x[5]) < 0.3]
    gm = statistics.median([s for _, s in sl]) if sl else 0.0

    def slope_at(cy):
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


# ---------------------------------------------------------------- lab parsing
VAL = r'([<>≤≥]=?\s*)?(\d+(?:[.,]\d+)?)'
RX_VAL = re.compile(r'^\s*' + VAL + r'\s*(\*)?\s*([a-zA-Zµμ%/][\w/%µμ .²^*-]{0,18})?\s*$')
RX_RANGE = re.compile(r'(?:(\d+(?:[.,]\d+)?)\s*[-–]\s*(\d+(?:[.,]\d+)?))|(?:([<>]=?|≤|≥)\s*(\d+(?:[.,]\d+)?))')
QUAL = re.compile(r'^(negativ\w*|positiv\w*|no reactiv\w*|no reactor|non.?reactive|reactive|reaktiv|unauff.llig|normal|'
                  r'nicht nachweisbar|nachweisbar|kein nachweis|nachgewiesen|negative|positive|<\s*10)$', re.I)
UNIT_OK = re.compile(r'^(%|[a-zA-Zµμ]{1,6}(/[a-zA-Zµμ0-9.² ]{1,10})?|U/l|ml/min.*|K/uL|M/uL|INDICE|mmHg|ms|bpm|G/l|T/l)$', re.I)
SECTION = [(re.compile(r'\b(urin|orina|uroanalisis|harn)\b', re.I), 'urine'),
           (re.compile(r'\b(ekg|ecg|elektrokardio)', re.I), 'ecg'),
           (re.compile(r'^\s*achsenlage', re.I), 'axis'),
           (re.compile(r'\b(hematolog|h.matolog|blutbild|quimica|chemie|serolog)', re.I), None)]


def parse_range(s):
    if not s:
        return None, None, ''
    s2 = s.replace('−', '-')
    m = RX_RANGE.search(s2)
    if not m:
        return None, None, s.strip()
    if m.group(1):
        return num(m.group(1)), num(m.group(2)), s.strip()
    op, v = m.group(3), num(m.group(4))
    return (None, v, s.strip()) if op in ('<', '<=', '≤') else (v, None, s.strip())


def mk_lab(key, value, unit, lo, hi, rtext, date, src, how, star=False, note=''):
    v0, u0 = value, unit
    cu = MK.M[key][2]
    if cu == '%' and re.match(r'\s*(g|tsd|/n)', unit or '', re.I):
        return None  # absolute cell count, not a percentage
    value, unit, conv = MK.to_canon(key, value, unit)
    if how == 'ocr' and not conv and unit != cu:
        unit = cu  # OCR units are often garbled; the plausibility check below guards the scale
    if conv and lo is not None:
        lo = MK.to_canon(key, lo, u0)[0]
    if conv and hi is not None:
        hi = MK.to_canon(key, hi, u0)[0]
    # electrophoresis fractions written as 0.62 with a % range
    if key in ('alb_pct', 'a1_pct', 'a2_pct') and value < 1:
        value *= 100
    f = MK.fix_scale(key, value)
    if f is None:
        return None
    if f != 1.0:
        value *= f
        lo = None if lo is None else lo * f
        hi = None if hi is None else hi * f
        conv = True
    # a range that does not fit the marker at all is dropped
    if (lo is not None and not MK.plausible(key, lo) and lo != 0) or (hi is not None and not MK.plausible(key, hi)):
        lo = hi = None
        rtext = ''
    if conv and (lo is not None or hi is not None):
        fm = lambda x: ('%.3g' % x)  # noqa: E731
        rtext = (fm(lo) + '-' + fm(hi)) if lo is not None and hi is not None else ('<' + fm(hi)) if hi is not None else ('>' + fm(lo))
    flag = ''
    if lo is not None and value < lo:
        flag = 'low'
    if hi is not None and value > hi:
        flag = 'high'
    if not flag and star:
        flag = 'flag'
    if re.search(r'erniedrigt|bajo|\blow\b', note, re.I):
        flag = 'low'
    if re.search(r'erh.ht|alto|\bhigh\b', note, re.I):
        flag = 'high'
    return {'key': key, 'label': MK.M[key][0], 'group': MK.M[key][1], 'value': round(value, 4), 'unit': unit,
            'lo': None if lo is None else round(lo, 4), 'hi': None if hi is None else round(hi, 4),
            'ref': rtext, 'flag': flag, 'date': iso(date), 'src': src, 'how': how,
            'orig': '' if not conv else '%s %s' % (v0, u0)}


def parse_cells(cells, context, date, src, how):
    """one table row (list of cells) -> lab dict / qual dict / None"""
    cells = [c.strip() for c in cells if c and c.strip()]
    if len(cells) < 2:
        return None
    name = cells[0]
    if not re.search(r'[A-Za-zÄÖÜäöü]{2}', name) or re.search(r'\d{2}[./]\d{2}[./]\d{2}', name):
        return None
    key = MK.match(name, context)
    qk = None if key else MK.match_q(name)
    if not key and not qk:
        return None
    rest = cells[1:]
    # value cell
    vi, m = None, None
    for i, c in enumerate(rest[:3]):
        m = RX_VAL.match(c)
        if m:
            vi = i
            break
        if qk and QUAL.match(c.strip()):
            return {'key': qk, 'label': MK.Q[qk][0], 'result': c.strip(), 'date': iso(date), 'src': src, 'how': how}
    if qk:
        return None
    if vi is None:
        return None
    op, v, star, unit = m.group(1), num(m.group(2)), bool(m.group(3)), (m.group(4) or '').strip()
    after = rest[vi + 1:]
    if not unit and after and UNIT_OK.match(after[0]) and not RX_RANGE.search(after[0]):
        unit = after[0]
        after = after[1:]
    lo = hi = None
    rtext = ''
    for c in after[:3]:
        if RX_RANGE.search(c.replace('−', '-')):
            lo, hi, rtext = parse_range(c)
            break
    # sanity: a range far away from the value is probably a different row (OCR)
    if how == 'ocr' and (lo or hi):
        ref = hi or lo
        if ref and (v > ref * 25 or v < ref / 25):
            lo = hi = None
            rtext = ''
    if op and op.strip() in ('<', '≤', '<='):
        note = 'below detection limit'
    else:
        note = ' '.join(after)
    lab = mk_lab(key, v, unit, lo, hi, rtext, date, src, how, star, note)
    if lab is None:
        return None
    if op:
        lab['op'] = op.strip()
    return lab


def labs_from_layout_text(text, date, src):
    out = []
    ctx = None
    for line in text.splitlines():
        for rx, c in SECTION:
            if rx.search(line) and len(line.strip()) < 40:
                ctx = c
        cells = re.split(r'\s{2,}|\t', line.strip())
        if len(cells) < 2:
            continue
        r = parse_cells(cells, ctx, date, src, 'pdf')
        if r:
            out.append(r)
    return out


def labs_from_ocr_rows(rows, date, src):
    out = []
    ctx = None
    pending_name = None  # name row without value (OCR splits rows)
    orphan = None        # value row without name
    for cells in rows:
        line = ' '.join(cells)
        for rx, c in SECTION:
            if rx.search(line) and len(line) < 40:
                ctx = c
        r = parse_cells(cells, ctx, date, src, 'ocr')
        if r:
            out.append(r)
            pending_name = orphan = None
            continue
        first = cells[0] if cells else ''
        if MK.match(first, ctx):
            if orphan:
                r = parse_cells([first] + orphan, ctx, date, src, 'ocr')
                if r:
                    out.append(r)
                    orphan = None
                    continue
            pending_name = first
            continue
        if cells and RX_VAL.match(first):
            if pending_name:
                r = parse_cells([pending_name] + cells, ctx, date, src, 'ocr')
                if r:
                    out.append(r)
                    pending_name = None
                    continue
            orphan = cells
            continue
    return out


def labs_labor_berlin(text, src):
    """German 'Testbezeichnung / Ergebnis / Normalwert' report blocks"""
    out = []
    for blk in re.split(r'Test-Ident\s*:', text)[1:]:
        g = lambda k: (re.search(k + r'\s*:\s*(.*)', blk) or [None, ''])[1].strip()  # noqa: E731
        name, res, rtxt, norm = g('Testbezeichnung'), g('Ergebnis'), g('Ergebnis-Text'), g('Normalwert')
        dm = re.search(r'Abnahmezeit\s*:\s*(\d{1,2})\.(\d{1,2})\.(\d{2,4})', blk)
        date = mkdate(dm.group(3), dm.group(2), dm.group(1)) if dm else None
        if not name:
            continue
        key = MK.match(name)
        mv = re.match(r'([<>]=?)?\s*(\d+(?:[.,]\d+)?)\s*([^\s(]+)?\s*(\(.*\))?', res)
        if key and mv:
            lo, hi, rt = parse_range(norm)
            lab = mk_lab(key, num(mv.group(2)), mv.group(3) or '', lo, hi, rt, date, src, 'pdf', note=mv.group(4) or '')
            if lab is None:
                continue
            if mv.group(1):
                lab['op'] = mv.group(1)
            out.append(lab)
            continue
        if key and rtxt:  # e.g. iFOB: unit in Ergebnis, value in Ergebnis-Text
            mt = re.match(r'([<>]=?)?\s*(\d+(?:[.,]\d+)?)', rtxt)
            if mt:
                lo, hi, rt = parse_range(norm)
                lab = mk_lab(key, num(mt.group(2)), res, lo, hi, rt, date, src, 'pdf')
                if lab is None:
                    continue
                if mt.group(1):
                    lab['op'] = mt.group(1)
                    lab['flag'] = ''
                out.append(lab)
                continue
        qk = MK.match_q(name)
        if qk and rtxt:
            out.append({'key': qk, 'label': MK.Q[qk][0], 'result': rtxt, 'date': iso(date), 'src': src, 'how': 'pdf'})
    return out


def labs_from_xlsx(sheets, src, fallback_date):
    out = []
    for sname, rows in sheets.items():
        ctx = 'urine' if re.search(r'urin', sname, re.I) else 'ecg' if re.search(r'ekg|ecg', sname, re.I) else None
        date = None
        for r in rows[:3]:
            for c in r:
                if c and isinstance(c, str):
                    d, _ = date_from_name(c)
                    if d:
                        date = d
                        break
            if date:
                break
        date = date or fallback_date
        for r in rows:
            if not r or not r[0] or len(r) < 2:
                if r and r[0] and re.match(r'\s*achsenlage', str(r[0]), re.I):
                    ctx = 'axis'
                continue
            vals = [c for c in r[1:] if c not in (None, '')]
            if not vals:
                continue
            name = str(r[0])
            if re.match(r'\s*achsenlage', name, re.I):
                ctx = 'axis'
            if re.fullmatch(r'\s*blutdruck\s*', name, re.I) and re.match(r'\d{2,3}/\d{2,3}', str(vals[0])):
                s, d_ = str(vals[0]).split('/')
                out.append({'key': 'bp', 'label': 'Blood pressure', 'group': 'Vitals', 'value': float(s),
                            'value2': float(d_), 'unit': 'mmHg', 'lo': None, 'hi': 140, 'ref': '<140/90',
                            'flag': 'high' if float(s) >= 140 or float(d_) >= 90 else '', 'date': iso(date),
                            'src': src, 'how': 'xlsx', 'orig': ''})
                continue
            cells = [name] + [str(c) for c in r[1:] if c is not None]
            lab = parse_cells(cells, ctx, date, src, 'xlsx')
            if lab and 'value' in lab and not lab.get('ref') and len(r) > 3 and r[3]:
                lo, hi, rt = parse_range(str(r[3]))
                if rt:
                    lab = mk_lab(lab['key'], lab['value'], lab['unit'], lo, hi, rt, date, src, 'xlsx') or lab
            if lab:
                out.append(lab)
    return out


ICD = re.compile(r'(?m)^\s*([A-TV-Z]\d{2}(?:\.\d{1,2})?)\s*[GVAZLRB]?\s*[\\|]\s*(.{3,120})$')
GENE = re.compile(r'(C282Y|H63D|S65C)', re.I)
FIND = re.compile(r'(nachgewiesen|positiv|erh[öo]ht|erniedrigt|mangel|auff[äa]llig|diagnos|beurteilung|impression|'
                  r'befund\s*:|assessment|hernia|bandscheib|prolaps|protrusion|stenos|fraktur|fracture|arthros|'
                  r'reflux|hypertoni|apnoe|apnea|mutation|tr[äa]ger)', re.I)
NOFIND = re.compile(r'(nicht nachgewiesen|kein nachweis|negativ|ohne befund|unauff[äa]llig|o\.b\.|keine)', re.I)


def findings_from_text(text, src, date):
    out = []
    seen = set()
    for line in text.splitlines():
        s = re.sub(r'\s{2,}', ' ', line).strip()
        if len(s) < 12 or len(s) > 220 or not FIND.search(s) or NOFIND.search(s):
            continue
        k = s.lower()[:60]
        if k in seen:
            continue
        seen.add(k)
        out.append({'text': s, 'src': src, 'date': iso(date)})
        if len(out) >= 8:
            break
    return out


# ---------------------------------------------------------------- classification
CATS = [
    ('imaging', r'\bmri\b|\bmrt\b|x.?ray|r[öo]ntgen|ultrasound|ultraschall|sonograph|optg|\bct\b|computertomo|dicom|radiolog|imaging'),
    ('lab', r'labor|laborat|lab\b|befund\w*|healthcheck|ergebnis|normalwert|richtwert|allergy|bluttest|test\b'),
    ('vaccination', r'impf|vaccin|corona|covid'),
    ('dental', r'zahn|parodont|dental|optg|kiefer'),
    ('sleep', r'sleep|schlaf|schnarch'),
    ('treatment', r'physio|chiro|r[üu]cken|ruecken|manuelle|therap|reha|yoga|pme'),
    ('prescription', r'rezept|prescription|\brp\.'),
    ('invoice', r'rechnung|invoice|kasse|quittung|beleg'),
    ('care', r'pflege|vdk|\bmd_'),
    ('legal', r'verf[üu]gung|vollmacht|bescheinigung|fahrerlaubnis|fragebogen|linelist'),
    ('info', r'ratgeber|tipps|flyer|pollen|info'),
]


def _strip_root(rel):
    """files of extra health folders carry an '@n/' prefix: it must not count as a folder name"""
    return re.sub(r'^@\d+/', '', rel)


def classify(rel, text, ext):
    rel = _strip_root(rel)
    s = (rel + ' ' + (text or '')[:1500]).lower()
    for cat, rx in CATS:
        if re.search(rx, rel.lower()):
            return cat
    for cat, rx in CATS:
        if re.search(rx, s):
            return cat
    if ext in IMG_EXT:
        return 'photo'
    if ext in AUDIO_EXT:
        return 'audio'
    return 'document'


def clean_title(name):
    n = re.sub(r'\.[A-Za-z0-9]{2,4}$', '', name)
    n = RX_IOS.sub('', n)
    n = re.sub(r'(?<!\d)\d{1,2}[_.\-](19|20)\d{2}(?!\d)', '', n)
    n = re.sub(r'(19|20)\d{2}[.\-]\d{2}[.\-]\d{2}', '', n)
    n = re.sub(r'[_]+', ' ', n).strip(' -_.')
    if re.fullmatch(r'(\d+\s*)?(iOS|IMG\s*\d+)?', n or '', re.I):
        return ''
    return n or name



# ---------------------------------------------------------------- Apple Health merge, providers, costs
def guess_sex(texts):
    m = f = 0
    for t in texts:
        m += len(re.findall(r'(?i)geschlecht\s*:?\s*(m\b|männlich)|\bmasculino\b|\bsex\s*:\s*m\b|\bmale\b', t or ''))
        f += len(re.findall(r'(?i)geschlecht\s*:?\s*(w\b|weiblich)|\bfemenino\b|\bsex\s*:\s*f\b|\bfemale\b', t or ''))
    return 'male' if m > f else 'female' if f > m else ''


def merge_apple(apples):
    """several exports -> one; newer export wins per day"""
    if not apples:
        return None
    apples.sort(key=lambda x: x[0])
    series, h, blood, sex = {}, None, '', ''
    for _, a in apples:
        for k, rows in (a.get('series') or {}).items():
            m = series.setdefault(k, {})
            for r in rows:
                m[ah_day(r[0])] = [ah_day(r[0])] + list(r[1:])
        h = a.get('height_m') or h
        blood = a.get('blood') or blood
        sex = a.get('sex') or sex
    ser = {k: [v[d] for d in sorted(v)] for k, v in series.items()}
    days = sorted({d for v in series.values() for d in v})
    return {'series': ser, 'height_m': h, 'blood': blood, 'sex': sex,
            'info': {'exports': len(apples), 'first': days[0] if days else None, 'last': days[-1] if days else None,
                     'days': len(days), 'types': sorted(ser)}}


PROV_INST = re.compile(
    r'(Charit[ée](?:\s*-\s*Universit\w+\s+Berlin)?|Labor\s+Berlin|Labor\s+28|Synlab|Amedes|Bioscientia|'
    r'MVZ\s+[A-ZÄÖÜ][\w\-]+(?:\s+[A-ZÄÖÜ][\w\-]+)?|Klinikum\s+[A-ZÄÖÜ][a-zäöüß]+|Vivantes(?:\s+MVZ)?|'
    r'Physiotherapie[- ][A-ZÄÖÜ][a-zäöüß]+(?:\s+GmbH)?|Schlafmedizin\w*|Zahnarzt\w*\s+[A-ZÄÖÜ]\w+|'
    r'Apotheke\s+[A-ZÄÖÜ][\w\-]+|[A-ZÄÖÜ][\w\-]+[- ]Apotheke)')
PROV_DR = re.compile(r'\bDr\.\s*(?:(?:med|rer\. nat|dent)\.\s*)*(?:(?:med|dent)\.\s*)?([A-ZÄÖÜ][a-zäöüß]+(?:-[A-ZÄÖÜ][a-zäöüß]+)?)\s+([A-ZÄÖÜ][a-zäöüß]+(?:-[A-ZÄÖÜ][a-zäöüß]+)?)')
NOT_NAME = {'Med', 'Medizin', 'Praxis', 'Arzt', 'Ärztin', 'Klinik', 'Freigabedatum', 'Telefon', 'Labor', 'Facharzt', 'Hospital'}


def _ptype(n):
    nl = n.lower()
    if re.search(r'labor|laborator', nl):
        return 'lab'
    if re.search(r'hospital|klinik|charit|vivantes', nl):
        return 'hospital'
    if re.search(r'physio|chiropr', nl):
        return 'therapy'
    if re.search(r'apothek', nl):
        return 'pharmacy'
    if nl.startswith('dr'):
        return 'doctor'
    return 'practice'


def _norm_inst(n):
    n = re.sub(r'\s+', ' ', n).strip(' -/')
    if re.match(r'(?i)charit', n) and 'MVZ' not in n:
        return 'Charité Berlin'
    if re.match(r'(?i)physiotherapie', n):
        return re.sub(r'\s+GmbH$', '', n)
    if re.match(r'(?i)vivantes', n):
        return 'Vivantes'
    if re.match(r'(?i)klinikum\s+klinik', n) or re.match(r'(?i)apotheke\s+(bei|und|der|die|im|in)$', n):
        return ''
    return n


def extract_providers(recs, all_text, out_files):
    import difflib
    fid_of = {r[1]: f['id'] for r, f in zip(recs, out_files)}
    date_of = {f['id']: f['date'] for f in out_files}
    found = {}
    for (p, rel, ext, c), text in zip(recs, all_text):
        fid = fid_of.get(rel)
        if not text or not fid:
            continue
        names = set()
        for m in PROV_INST.finditer(text):
            names.add(_norm_inst(m.group(0)))
        for m in PROV_DR.finditer(text):
            a, b = m.group(1), m.group(2)
            if a in NOT_NAME or b in NOT_NAME or len(b) < 3:
                continue
            names.add('Dr. ' + a + ' ' + b)
        for n in names:
            if not n:
                continue
            o = found.setdefault(n, {'name': n, 'type': _ptype(n), 'files': set()})
            o['files'].add(fid)
    # merge OCR spelling variants of doctors (same last name, similar first name)
    keys = sorted(found, key=lambda k: -len(found[k]['files']))
    merged = {}
    for k in keys:
        tgt = None
        for m in merged:
            if found[k]['type'] == merged[m]['type'] and difflib.SequenceMatcher(None, k.lower(), m.lower()).ratio() > 0.84:
                tgt = m
                break
        if tgt:
            merged[tgt]['files'] |= found[k]['files']
        else:
            merged[k] = found[k]
    out = []
    for o in merged.values():
        ds = sorted(d for d in (date_of.get(f) for f in o['files']) if d)
        if o['type'] == 'doctor' and len(o['files']) < 1:
            continue
        out.append({'name': o['name'], 'type': o['type'], 'files': sorted(o['files']), 'n': len(o['files']),
                    'first': ds[0] if ds else None, 'last': ds[-1] if ds else None})
    out.sort(key=lambda x: (x['last'] or ''), reverse=True)
    return out


AMT = r'(\d{1,5}(?:[.,]\d{3})*[.,]\d{2})'
TOTAL = re.compile(r'(?im)(gesamt\w*|rechnungsbetrag|endbetrag|zu\s+zahlen|summe|total|betrag)\b[^\n\d]{0,40}' + AMT + r'\s*(?:€|eur)?')
EURO = re.compile(r'(?i)' + AMT + r'\s*(?:€|eur\b)')
COST_DOC = re.compile(r'(?i)(rechnung|invoice|quittung|kassenbeleg|zuzahlung|beleg\b|receipt|factura)')


def _amt(s):
    s = s.strip()
    if re.search(r'\d,\d{2}$', s):
        s = s.replace('.', '').replace(',', '.')
    else:
        s = s.replace(',', '')
    return float(s)


def _cost_kind(t):
    tl = t.lower()
    for k, rx in (('Therapy', r'physio|manuelle|krankengymn|massage|fango|chiro'), ('Prevention / yoga', r'yoga|kurs|pr[äa]vention'),
                  ('Lab tests', r'labor|laborator|befund'), ('Medication', r'apothek|rezept|cannabis|arznei|medikament|pharm'),
                  ('Dental', r'zahn|dental|parodont'), ('Doctor visit', r'arzt|goä|consult|praxis')):
        if re.search(rx, tl):
            return k
    return 'Other'


def extract_costs(recs, all_text, out_files):
    out = []
    for (p, rel, ext, c), text, f in zip(recs, all_text, out_files):
        if f.get('dup') or not text or f.get('cat') in ('info', 'care', 'legal') or not (COST_DOC.search(p.name) or COST_DOC.search(text[:3000])):
            continue
        tot = [m for m in TOTAL.finditer(text)]
        amt = None
        for m in tot:
            if re.match(r'(?i)gesamt|rechnungsbetrag|endbetrag|zu\s+zahlen', m.group(1)):
                amt = _amt(m.group(2))
        if amt is None and tot:
            amt = max(_amt(m.group(2)) for m in tot)
        if amt is None:
            eu = [_amt(m.group(1)) for m in EURO.finditer(text)]
            amt = max(eu) if eu else None
        if not amt or amt <= 0 or amt > 50000:
            continue
        first = next((ln.strip() for ln in text.splitlines() if re.search(r'[A-Za-zÄÖÜ]{3}', ln)), '')
        who = re.split(r'\s{2,}|\s[|\-–]\s', first)[0][:48]
        out.append({'id': f['id'], 'date': f['date'], 'amount': round(amt, 2), 'kind': _cost_kind(text[:4000] + ' ' + p.name),
                    'who': who, 'name': p.name})
    out.sort(key=lambda x: x['date'] or '')
    return out



# ---------------------------------------------------------------- archives (.zip): members are extracted into data\\zipx and scanned like files
ZIPREL = {}
ZIPLOCK = set()
READER_V = 2
REREAD = {'.mp3', '.m4a', '.wav', '.rtf', '.odt', '.ods', '.odp', '.pptx', '.eml', '.json', '.md', '.log', '.ini', '.inf', '.vcf', '.ics'}
ZIP_OK = {'.pdf', '.docx', '.xlsx', '.xlsm', '.txt', '.csv', '.htm', '.html', '.xml'} | IMG_EXT


ROOTS = []   # all health folders of this scan (first one keeps plain relative paths, others get "@n/" in front)


def cfg_roots(cfg):
    raw = cfg.get('roots') or ([cfg['root']] if cfg.get('root') else [str(HV.parent)])
    out = []
    for r in raw:
        p = Path(str(r))
        if p.is_dir() and p not in out:
            out.append(p)
    return out or [HV.parent]


def relof(p):
    for i, r in enumerate(ROOTS):
        try:
            rel = str(p.relative_to(r))
        except ValueError:
            continue
        return rel if i == 0 else '@%d/%s' % (i, rel)
    return p.name


def unzip_members(zp, root):
    """extract readable members of a zip once (keyed by zip size + mtime) -> list of extracted paths"""
    out = []
    try:
        st = zp.stat()
        key = hashlib.sha1(('%s|%d|%d' % (relof(zp), st.st_size, int(st.st_mtime))).encode('utf8')).hexdigest()[:12]
        dest = DATA / 'zipx' / key
        with zipfile.ZipFile(zp) as z:
            for info in z.infolist():
                n = info.filename
                if info.is_dir() or n.startswith('__MACOSX') or '..' in n.replace('\\', '/').split('/'):
                    continue
                ext = Path(n).suffix.lower()
                if ext not in ZIP_OK or info.file_size > 200_000_000:
                    continue
                if Path(n).name.lower() in ('export.xml', 'export_cda.xml'):
                    continue  # Apple Health is read straight from the zip
                tgt = dest / Path(*[x for x in n.replace('\\', '/').split('/') if x])
                if not tgt.exists() or tgt.stat().st_size != info.file_size:
                    data_ = None
                    if info.flag_bits & 1:
                        for pw in load_json(CFG_FILE, {}).get('zip_passwords', []):
                            try:
                                data_ = z.read(info, pwd=str(pw).encode('utf8'))
                                break
                            except (RuntimeError, zipfile.BadZipFile, ValueError):
                                continue
                        if data_ is None:
                            ZIPLOCK.add(str(zp))
                            continue
                    else:
                        data_ = z.read(info)
                    tgt.parent.mkdir(parents=True, exist_ok=True)
                    with open(tgt, 'wb') as dst:
                        dst.write(data_)
                ZIPREL[str(tgt)] = relof(zp) + '!' + os.sep + n.replace('/', os.sep)
                out.append(tgt)
    except Exception:
        pass
    return out

# ---------------------------------------------------------------- main scan
def main():
    no_ocr = '--no-ocr' in sys.argv
    DATA.mkdir(exist_ok=True)
    cfg = load_json(CFG_FILE, {})
    ROOTS[:] = cfg_roots(cfg)
    root = ROOTS[0]
    status('scanning', 'Walking folders', 0, 0)
    cache = load_json(DATA / 'cache.json', {})
    if cache.get('_v') != CACHE_V:
        cache = {'_v': CACHE_V}
    files = []
    studies = []
    hv_res = HV.resolve()
    seen_f = set()
    for dp, dns, fns in (t for r_ in ROOTS for t in os.walk(r_)):
        d = Path(dp)
        if d.resolve() == hv_res or hv_res in d.resolve().parents:
            dns[:] = []
            continue
        if 'app' in dns and 'healthview' in d.name.lower() and (d / 'app' / 'scan.py').exists():
            dns[:] = []     # another HealthView program folder (source copy): not health data
            continue
        dns[:] = [x for x in dns if x.lower() not in SKIP_DIRS and not x.startswith('.')]
        if 'DICOMDIR' in fns or 'dicomdir' in [f.lower() for f in fns]:
            imgs = [Path(a) / b for a, _, bs in os.walk(d) for b in bs
                    if re.fullmatch(r'\d{3,}', b) or b.lower().endswith('.dcm')]
            studies.append((d, imgs))
            dns[:] = []
            continue
        for fn in fns:
            p = d / fn
            ext = p.suffix.lower()
            if ext in SKIP_EXT or fn.startswith('~$') or fn.lower() in ('desktop.ini', 'thumbs.db'):
                continue
            kf = os.path.normcase(str(p))
            if kf in seen_f:
                continue
            seen_f.add(kf)
            files.append(p)
            if ext == '.zip':
                files.extend(unzip_members(p, root))

    total = len(files)
    recs = []
    ocr_queue = []          # (file rel, [image paths])
    TMP.mkdir(parents=True, exist_ok=True)
    tmpdir = Path(tempfile.mkdtemp(prefix='hv_', dir=TMP))
    for i, p in enumerate(files):
        if i % 10 == 0:
            status('scanning', 'Reading ' + p.name, i, total)
        rel = ZIPREL.get(str(p)) or relof(p)
        try:
            st = p.stat()
        except OSError:
            continue        # file vanished or is not readable: skip it
        ext = p.suffix.lower()
        c = cache.get(rel)
        if not c or c.get('size') != st.st_size or abs(c.get('mtime', 0) - st.st_mtime) > 1 or (ext in REREAD and c.get('rv') != READER_V):
            c = {'rv': READER_V, 'size': st.st_size, 'mtime': st.st_mtime, 'sha1': sha1_file(p), 'text': '', 'pages': 0,
                 'scanned': False, 'exif': None, 'ocr': None, 'sheets': None, 'zip': None, 'apple': None}
            if ext == '.pdf':
                c['text'], c['pages'], c['scanned'] = read_pdf(p)
            elif ext == '.docx':
                c['text'] = read_docx(p)
            elif ext in ('.xlsx', '.xlsm'):
                c['sheets'] = read_xlsx(p)
                c['text'] = '\n'.join('  '.join(str(x) for x in r if x is not None)
                                      for rows in (c['sheets'] or {}).values() for r in rows)
            elif ext in ('.odt', '.ods', '.odp'):
                c['text'] = read_office_xml(p, [r'content\.xml'])
            elif ext == '.pptx':
                c['text'] = read_office_xml(p, [r'ppt/slides/slide\d+\.xml'])
            elif ext == '.rtf':
                c['text'] = read_rtf(p)
            elif ext == '.eml':
                c['text'] = read_eml(p)
            elif ext in AUDIO_EXT:
                c['audio'] = mp3_info(p) if ext == '.mp3' else {'minutes': None}
                a_ = c['audio']
                c['text'] = ' '.join(str(a_.get(k, '')) for k in ('title', 'artist', 'album', 'comment')).strip()
            elif ext in ('.txt', '.htm', '.html', '.xml', '.csv', '.json', '.md', '.log', '.ini', '.inf', '.vcf', '.ics') and st.st_size < 2_000_000 and p.name.lower() not in ('export.xml', 'export_cda.xml'):
                t = p.read_text(encoding='utf-8', errors='ignore')
                c['text'] = html.unescape(re.sub(r'<[^>]+>', ' ', t)) if ext in ('.htm', '.html', '.xml') else t
            elif ext == '.zip':
                try:
                    with zipfile.ZipFile(p) as z:
                        names = z.namelist()
                        c['zip'] = names[:200]
                        ex = [n for n in names if n.lower().endswith('export.xml') and 'cda' not in n.lower()]
                        if ex:
                            with z.open(ex[0]) as fh:
                                c['apple'] = apple_health(fh)
                except Exception:
                    pass
            elif ext in IMG_EXT:
                c['exif'] = iso(exif_date(p))
            cache[rel] = c
        if ext == '.zip' and c.get('apple_v') != APPLE_V:
            try:
                with zipfile.ZipFile(p) as z:
                    names = z.namelist()
                    c['zip'] = names[:200]
                    ex = [n for n in names if n.lower().endswith('export.xml') and 'cda' not in n.lower()]
                    if ex:
                        status('scanning', 'Reading Apple Health export ' + p.name, i, total)
                        with z.open(ex[0]) as fh:
                            c['apple'] = apple_health(fh)
            except Exception:
                pass
            c['apple_v'] = APPLE_V
        if ext == '.xml' and p.name.lower() == 'export.xml' and c.get('apple_v') != APPLE_V:
            try:
                status('scanning', 'Reading Apple Health export.xml', i, total)
                with open(p, 'rb') as fh:
                    c['apple'] = apple_health(fh)
                c['text'] = ''
            except Exception:
                pass
            c['apple_v'] = APPLE_V
        if c.get('ocr') is None and not no_ocr:
            if ext in IMG_EXT:
                ocr_queue.append((rel, [str(p)]))
            elif ext == '.pdf' and c.get('scanned'):
                pages = render_pdf_pages(p, tmpdir)
                if pages:
                    ocr_queue.append((rel, pages))
        recs.append((p, rel, ext, c))

    if ocr_queue and os.name == 'nt':
        allp = [x for _, ps in ocr_queue for x in ps]
        done = 0
        res = {}
        for k in range(0, len(allp), 12):
            chunk = allp[k:k + 12]
            status('ocr', 'Reading text from images (OCR)', done, len(allp))
            res.update(run_ocr(chunk))
            done += len(chunk)
            save_json(DATA / 'cache.json', cache) if k % 60 == 0 else None
            for rel, ps in ocr_queue:
                if all(x in res for x in ps) and cache[rel].get('ocr') is None:
                    cache[rel]['ocr'] = {'text': '\n'.join(res[x]['text'] for x in ps),
                                         'rows': [r for x in ps for r in res[x]['rows']],
                                         'err': ' '.join(res[x]['err'] for x in ps if res[x]['err'])}
        save_json(DATA / 'cache.json', cache)
    try:
        for q in tmpdir.iterdir():
            q.unlink()
        tmpdir.rmdir()
    except OSError:
        pass

    status('analysing', 'Finding lab values, dates and findings', total, total)
    all_text = [(c.get('text') or '') + '\n' + ((c.get('ocr') or {}).get('text') or '') for _, _, _, c in recs]
    dob = find_dob(all_text)

    out_files, labs, quals, diags, finds, apples = [], [], [], [], [], []
    seen_sha = {}
    for (p, rel, ext, c), full in zip(recs, all_text):
        fid = hashlib.sha1(rel.encode('utf8')).hexdigest()[:12]
        dup = seen_sha.get(c['sha1'])
        if not dup:
            seen_sha[c['sha1']] = fid
        ocr = c.get('ocr') or {}
        text = full.strip()
        fdate, prec = date_from_name(p.name)
        src_date = 'name'
        if prec == 'year':
            td = date_from_text(text, dob)
            if td and td.year == fdate.year:
                fdate, prec, src_date = td, 'day', 'text'
        if not fdate:
            td = date_from_text(text, dob)
            if td:
                fdate, prec, src_date = td, 'day', 'text'
        if not fdate and c.get('exif'):
            fdate, prec, src_date = dt.date.fromisoformat(c['exif']), 'day', 'exif'
        if not fdate:
            parts = Path(_strip_root(rel)).parent.parts
            for part in reversed(parts):
                fdate, prec = date_from_name(part)
                if fdate:
                    src_date = 'folder'
                    break
        if not fdate:
            fdate, prec, src_date = dt.date.fromtimestamp(c['mtime']), 'day', 'modified'
        cat = classify(rel, text, ext)
        folder = Path(_strip_root(rel)).parts[0] if len(Path(_strip_root(rel)).parts) > 1 else ''
        rec = {'id': fid, 'name': p.name, 'rel': rel, 'ext': ext.lstrip('.'), 'size': c['size'], 'cat': cat,
               'phys': str(p.relative_to(HV)) if str(p) in ZIPREL else '',
               'date': iso(fdate), 'prec': prec, 'dsrc': src_date, 'folder': folder, 'pages': c.get('pages') or 0,
               'ocr': bool(ocr.get('text')), 'chars': len(text), 'dup': dup or '',
               'snip': re.sub(r'\s+', ' ', text)[:400]}
        if c.get('zip'):
            rec['zip'] = c['zip'][:30]
        if str(p) in ZIPLOCK:
            rec['locked'] = True
        if c.get('audio'):
            rec['audio'] = c['audio']
        out_files.append(rec)
        if dup:
            continue
        # lab values
        sample = date_from_text(text, dob) if src_date != 'text' else fdate
        if 'Testbezeichnung' in text:
            got = labs_labor_berlin(text, fid)
        elif c.get('sheets'):
            got = labs_from_xlsx(c['sheets'], fid, fdate)
        else:
            got = labs_from_layout_text(c.get('text') or '', sample or fdate, fid) if c.get('text') else []
            if ocr.get('rows'):
                got += labs_from_ocr_rows(ocr['rows'], sample or fdate, fid)
        for g in got:
            g['date'] = g.get('date') or iso(sample or fdate)
            (labs if 'value' in g else quals).append(g)
        if got:
            rec['cat'] = 'lab' if rec['cat'] not in ('imaging',) else rec['cat']
            rec['labs'] = len(got)
        for m in ICD.finditer(text):
            diags.append({'code': m.group(1), 'text': m.group(2).strip(), 'src': fid, 'date': iso(fdate)})
        for m in set(x.upper() for x in GENE.findall(text)):
            het = re.search(r'heterozy', text, re.I)
            hom = re.search(r'homozy', text, re.I)
            quals.append({'key': 'hfe_' + m.lower(), 'label': 'HFE gene ' + m + ' (haemochromatosis)',
                          'result': 'heterozygous' if het and not hom else 'homozygous' if hom else 'found',
                          'date': iso(fdate), 'src': fid, 'how': 'ocr' if ocr.get('text') else 'pdf'})
        if rec['cat'] not in ('info', 'care', 'legal', 'invoice'):
            finds += findings_from_text(text, fid, fdate)
        if c.get('apple'):
            apples.append((c['mtime'], c['apple']))

    apple = merge_apple(apples)
    providers = extract_providers(recs, all_text, out_files)
    costs = extract_costs(recs, all_text, out_files)
    rank = {'therapy': 0, 'pharmacy': 0, 'lab': 1, 'practice': 1, 'hospital': 2, 'doctor': 3}
    for c_ in costs:
        cand = [p_ for p_ in providers if c_['id'] in p_['files']]
        if cand:
            cand.sort(key=lambda p_: rank.get(p_['type'], 9))
            c_['who'] = cand[0]['name']
        elif len(c_['who']) < 6 or c_['who'].endswith(':') or c_['who'].isupper():
            c_['who'] = re.sub(r'[_\-]+', ' ', re.sub(r'\.[a-z]{2,4}$', '', c_['name']))[:40]

    # DICOM studies
    for d, imgs in studies:
        rel = relof(d)
        tags = {}
        for im in imgs[:5]:
            tags.update({k: v for k, v in dicom_tags(im).items() if k not in tags})
        dd = None
        if tags.get('date') and re.fullmatch(r'\d{8}', tags['date']):
            dd = mkdate(tags['date'][:4], tags['date'][4:6], tags['date'][6:])
        if not dd:
            dd, _ = date_from_name(d.name)
        report = ''
        for h in d.rglob('*.HTM'):
            t = html.unescape(re.sub(r'<[^>]+>', ' ', h.read_text(errors='ignore')))
            if re.search(r'DATE OF EXAM|IMPRESSION|FINDINGS', t, re.I):
                report = re.sub(r'\s+', ' ', t).strip()[:600]
        sid = hashlib.sha1(rel.encode()).hexdigest()[:12]
        pv_dir = DATA / 'dicom' / sid
        sig = '%d|%d' % (len(imgs), sum(int(x.stat().st_mtime) for x in imgs))
        pv = cache.get('dicom:' + rel)
        if not pv or pv.get('sig') != sig:
            status('analysing', 'Making MRI previews', total, total)
            pv = {'sig': sig, 'series': dicom_preview(imgs, pv_dir)}
            cache['dicom:' + rel] = pv
        out_files.append({'id': sid, 'previews': pv['series'], 'name': d.name, 'rel': rel, 'ext': 'dicom',
                          'size': sum(x.stat().st_size for x in imgs), 'cat': 'imaging', 'date': iso(dd), 'prec': 'day',
                          'dsrc': 'dicom', 'folder': _strip_root(rel).split(os.sep)[0], 'pages': len(imgs), 'ocr': False,
                          'chars': len(report), 'dup': '', 'snip': report, 'dicom': tags, 'images': len(imgs)})

    # dedupe lab values (same marker, day, value)
    seen = set()
    labs2 = []
    for l in sorted(labs, key=lambda x: (x['how'] == 'ocr', x['date'] or '')):
        k = (l['key'], l['date'], round(l['value'], 2))
        k2 = (l['key'], l['date'], l['src'])
        if k in seen or (l['how'] == 'ocr' and k2 in seen):
            continue
        seen.add(k)
        seen.add(k2)
        labs2.append(l)
    q2, seen = [], set()
    for q in quals:
        k = (q['key'], q['date'], q['result'].lower()[:12])
        if k not in seen:
            seen.add(k)
            q2.append(q)
    d2, seen = [], set()
    for x in sorted(diags, key=lambda x: x['date'] or '', reverse=True):
        if x['code'] not in seen:
            seen.add(x['code'])
            d2.append(x)

    # timeline events: one per folder (dated folder) or per folder+month
    by_id = {f['id']: f for f in out_files}
    groups = {}
    for f in out_files:
        if f['dup']:
            continue
        fdn, prec = date_from_name(f['folder']) if f['folder'] else (None, None)
        if f['folder'] and fdn:
            k = (f['folder'], '')
        else:
            k = (f['folder'] or f['cat'], (f['date'] or '')[:7])
        groups.setdefault(k, []).append(f['id'])
    events = []
    for (fold, month), ids in groups.items():
        fs = [by_id[i] for i in ids]
        fdn, _ = date_from_name(fold)
        dates = sorted(x['date'] for x in fs if x['date'])
        date = iso(fdn) if fdn and fold in [x['folder'] for x in fs] else (dates[0] if dates else None)
        cats = {}
        for x in fs:
            cats[x['cat']] = cats.get(x['cat'], 0) + 1
        cat = max(cats, key=cats.get)
        if 'lab' in cats:
            cat = 'lab'
        if 'imaging' in cats:
            cat = 'imaging'
        CATN = {'lab': 'Lab results', 'imaging': 'Imaging', 'photo': 'Photos', 'vaccination': 'Vaccination',
                'treatment': 'Treatment', 'prescription': 'Prescription', 'invoice': 'Invoices', 'dental': 'Dental',
                'sleep': 'Sleep medicine', 'care': 'Care level', 'legal': 'Forms & certificates', 'info': 'Info material',
                'document': 'Documents', 'audio': 'Audio'}
        if fold and fold == fs[0]['folder']:
            title = clean_title(fold)
        elif len(fs) == 1:
            title = clean_title(fs[0]['name']) or CATN.get(cat, cat)
        else:
            title = CATN.get(cat, cat) + ' (%d)' % len(fs)
        events.append({'id': 'e' + hashlib.sha1((fold + month).encode()).hexdigest()[:10], 'date': date,
                       'end': dates[-1] if dates else None, 'title': title, 'cat': cat, 'files': ids,
                       'labs': sum(x.get('labs', 0) for x in fs)})
    events.sort(key=lambda e: e['date'] or '')

    cats, years = {}, {}
    for f in out_files:
        if f['dup']:
            continue
        cats[f['cat']] = cats.get(f['cat'], 0) + 1
        y = (f['date'] or '????')[:4]
        years[y] = years.get(y, 0) + 1
    data = {
        'generated': dt.datetime.now().isoformat(timespec='seconds'),
        'root': str(root),
        'roots': [str(r_) for r_ in ROOTS],
        'version': VERSION,
        'person': {'dob': iso(dob), 'height_m': cfg.get('height_m') or (apple or {}).get('height_m'), 'name': cfg.get('name', ''),
                   'weight': [cfg.get('weight_date') or iso(dt.date.today()), float(cfg['weight_kg'])] if cfg.get('weight_kg') else None,
                   'sex': cfg.get('sex') or (apple or {}).get('sex') or guess_sex(all_text),
                   'blood': cfg.get('blood_group') or (apple or {}).get('blood', ''),
                   'blood_src': 'settings' if cfg.get('blood_group') else ('apple health' if (apple or {}).get('blood') else '')},
        'providers': providers, 'costs': costs,
        'apple_info': (apple or {}).get('info', {}),
        'stats': {'files': sum(1 for f in out_files if not f['dup']), 'dupes': sum(1 for f in out_files if f['dup']),
                  'ocr': sum(1 for f in out_files if f['ocr']), 'cats': cats, 'years': years,
                  'labs': len(labs2), 'flags': sum(1 for x in labs2 if x['flag'])},
        'files': out_files, 'events': events, 'labs': labs2, 'quals': q2, 'diagnoses': d2,
        'findings': finds[:150], 'activity': {k: merge_days(v) for k, v in (apple or {}).get('series', {}).items()},
        'markers': {k: {'label': v[0], 'group': v[1], 'unit': v[2]} for k, v in MK.M.items()},
    }
    texts = {}
    for (p, rel, ext, c), full in zip(recs, all_text):
        t = full.strip()
        if t:
            texts[hashlib.sha1(rel.encode('utf8')).hexdigest()[:12]] = t[:30000]
    save_json(DATA / 'data.json', data)
    save_json(DATA / 'texts.json', texts)
    save_json(DATA / 'cache.json', cache)
    status('done', 'Scan finished: %d files, %d lab values' % (data['stats']['files'], len(labs2)), total, total)
    return data


if __name__ == '__main__':
    try:
        d = main()
        print('files', d['stats']['files'], 'labs', d['stats']['labs'], 'events', len(d['events']))
    except Exception as e:  # noqa: BLE001
        status('error', '%s: %s' % (type(e).__name__, e))
        raise
