"""Archives, health roots, file collection and reading."""
from __future__ import annotations

from typing import Any
import gzip
import hashlib
import html
import os
import re
import zipfile
from pathlib import Path
from . import scale
from hvscan.common import APPLE_PARSER_VERSION, log, READ_ERRORS, AUDIO_EXT, CFG_FILE, DATA_DIR, PROJECT_DIR, IMG_EXT, Rec, SKIP_DIRS, SKIP_EXT, iso, load_json, log_failure, save_json, set_scan_status, sha1_file
from hvscan.oldoffice import read_doc, read_msg, read_xls
from hvscan.readers import apple_health, exif_date, mp3_info, read_docx, read_eml, read_office_xml, read_pdf, read_rtf, read_xlsx, render_pdf_pages, run_ocr, pdf_password


# ---------------------------------------------------------------- archives (.zip): members are extracted into data\\zipx and scanned like files
# ---------------------------------------------------------------- scan context: ROOTS, ZIPREL, ZIPLOCK
# These three module-level containers are the state of ONE scan. pipeline.main() sets them up at its start (ROOTS[:] = cfg_roots(cfg),
# ZIPREL.clear(), ZIPLOCK.clear()); other code only reads them, except unzip_members() which fills the two zip ones while collecting.
# They are mutated in place and never rebound, so `from hvscan.files import ROOTS` in any module sees the same object. Nothing else
# resets them: code that calls collect_files()/relof() outside main() (tests) must set ROOTS itself.
ZIPREL: dict[str, str] = {}
"""extracted zip member (absolute path as str) -> display rel path 'folder/archive.zip!/member'. Filled by unzip_members(); read by
pipeline to name and mark zipped files; cleared by main()."""
ZIPLOCK: set[str] = set()
"""zip files (absolute path as str) with password-protected members that no configured zip_passwords entry opens. Filled by
unzip_members(); pipeline marks their files `locked`; cleared by main()."""
READER_V = 3
HTML_EXT = {'.htm', '.html', '.xhtml', '.xml', '.gpx', '.tcx', '.kml'}
"""tagged formats: the tags are removed and the words kept"""
TEXT_EXT = HTML_EXT | {'.txt', '.csv', '.tsv', '.json', '.jsonl', '.ndjson', '.md', '.log', '.ini', '.inf', '.vcf', '.ics', '.yaml', '.yml'}
MAIL_EXT = {'.eml', '.mht', '.mhtml'}
OLD_EXT = {'.doc', '.xls', '.msg'}
OFFICE_EXT = OLD_EXT | {'.docx', '.xlsx', '.xlsm', '.odt', '.ods', '.odp', '.pptx', '.rtf'}
TEXT_MAX = 2_000_000          # characters of one text file that are kept
TEXT_FILE_MAX = 20_000_000    # bigger text files are not opened
REREAD = TEXT_EXT | MAIL_EXT | OLD_EXT | AUDIO_EXT | {'.rtf', '.odt', '.ods', '.odp', '.pptx', '.gz'}
ZIP_OK = TEXT_EXT | MAIL_EXT | OFFICE_EXT | {'.pdf', '.gz'} | IMG_EXT
ROOTS: list[Path] = []
"""All health folders of the current scan, from the settings (cfg_roots). main() fills it in place (ROOTS[:] = cfg_roots(cfg)); the list
object itself never changes, so every module (and `scan.ROOTS`) sees the same list. The first folder keeps plain relative paths, the
others get "@n/" in front (see relof)."""


def cfg_roots(cfg: Rec) -> list[Path]:
    raw = cfg.get('roots') or ([cfg['root']] if cfg.get('root') else [str(PROJECT_DIR.parent)])
    out = []
    for r in raw:
        p = Path(str(r))
        if p.is_dir() and p not in out:
            out.append(p)
    return out or [PROJECT_DIR.parent]


def relof(p: Path) -> str:
    for i, r in enumerate(ROOTS):
        try:
            rel = str(p.relative_to(r))
        except ValueError:
            continue
        return rel if i == 0 else '@%d/%s' % (i, rel)
    return p.name


def unzip_members(zp: Path) -> list[Any]:
    """extract readable members of a zip once (keyed by zip size + mtime) -> list of extracted paths"""
    out = []
    try:
        st = zp.stat()
        key = hashlib.sha1(('%s|%d|%d' % (relof(zp), st.st_size, int(st.st_mtime))).encode('utf8')).hexdigest()[:12]
        dest = DATA_DIR / 'zipx' / key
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
    except READ_ERRORS as _err:
        log_failure('unzip_members', _err)
    return out


# ---------------------------------------------------------------- main scan
def collect_files() -> tuple[list[Path], list[tuple[Path, list[Path]]]]:
    """Walk every folder in ROOTS (set by main() from cfg_roots). Returns (files, dicom studies). Skips HealthView's own folder and junk."""
    files: list[Path] = []
    studies: list[tuple[Path, list[Path]]] = []
    hv_res = PROJECT_DIR.resolve()
    seen_f: set[str] = set()
    for dp, dns, fns in (t for r_ in ROOTS for t in os.walk(r_)):
        d = Path(dp)
        if d.resolve() == hv_res or hv_res in d.resolve().parents:
            dns[:] = []
            continue
        if 'app' in dns and (d / 'app' / 'scan.py').exists():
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
                files.extend(unzip_members(p))
    return files, studies


def decode_text(raw: bytes) -> str:
    """UTF-16 (Excel "Unicode text"), UTF-8, else Windows-1252 (older German exports)."""
    if raw[:2] in (b'\xff\xfe', b'\xfe\xff'):
        return raw.decode('utf-16', 'ignore')
    try:
        return raw.decode('utf-8-sig')
    except UnicodeDecodeError as err:
        if err.start >= len(raw) - 3:        # only the last character was cut off
            return raw.decode('utf-8-sig', 'ignore')
        return raw.decode('cp1252', 'ignore')


def plain_text(raw: bytes, ext: str) -> str:
    t = decode_text(raw).replace('\x00', '')
    if ext in HTML_EXT:
        t = html.unescape(re.sub(r'<[^>]+>', ' ', re.sub(r'(?is)<(script|style)\b.*?</\1>', ' ', t)))
    return t[:TEXT_MAX]


def read_content(p: Path, ext: str, st: os.stat_result) -> Rec:
    """Read one file (text, tables, audio tags, zip listing, image date) into a fresh cache record."""
    c: Rec = {'rv': READER_V, 'size': st.st_size, 'mtime': st.st_mtime, 'sha1': sha1_file(p), 'text': '', 'pages': 0,
              'scanned': False, 'exif': None, 'ocr': None, 'sheets': None, 'zip': None, 'apple': None}
    if ext == '.pdf':
        password = pdf_password(p)
        if password is None:
            c['locked'] = True
        else:
            c['text'], c['pages'], c['scanned'] = read_pdf(p, password)
    elif ext == '.docx':
        c['text'] = read_docx(p)
    elif ext == '.doc':
        c['text'] = read_doc(p)
    elif ext == '.msg':
        c['text'] = read_msg(p)
    elif ext in ('.xlsx', '.xlsm', '.xls'):
        c['sheets'] = read_xls(p) if ext == '.xls' else read_xlsx(p)
        c['text'] = '\n'.join('  '.join(str(x) for x in r if x is not None)
                              for rows in (c['sheets'] or {}).values() for r in rows)
    elif ext in ('.odt', '.ods', '.odp'):
        c['text'] = read_office_xml(p, [r'content\.xml'])
    elif ext == '.pptx':
        c['text'] = read_office_xml(p, [r'ppt/slides/slide\d+\.xml'])
    elif ext == '.rtf':
        c['text'] = read_rtf(p)
    elif ext in MAIL_EXT:
        c['text'] = read_eml(p)
    elif ext in AUDIO_EXT:
        c['audio'] = mp3_info(p) if ext == '.mp3' else {'minutes': None}
        a_ = c['audio']
        c['text'] = ' '.join(str(a_.get(k, '')) for k in ('title', 'artist', 'album', 'comment')).strip()
    elif ext == '.gz':
        inner = Path(p.stem).suffix.lower()
        if inner in TEXT_EXT:
            with gzip.open(p, 'rb') as fh:
                c['text'] = plain_text(fh.read(TEXT_MAX * 2), inner)
    elif ext in TEXT_EXT and st.st_size < TEXT_FILE_MAX and p.name.lower() not in ('export.xml', 'export_cda.xml'):
        raw = p.read_bytes()
        c['text'] = plain_text(raw, ext)
        if ext == '.csv':
            rows = scale.read_csv_text(decode_text(raw))       # [] for every CSV that is not a smart-scale export
            if rows:
                c['scale'] = rows
    elif ext == '.zip':
        if read_zip(p, c, 'read_content'):
            c['apple_v'] = APPLE_PARSER_VERSION      # the export was just parsed: apple_refresh must not read it again
        else:
            c['read_failed'] = True     # read_all keeps this record for the current scan but does not cache it
    elif ext in IMG_EXT:
        c['exif'] = iso(exif_date(p))
    return c


def read_zip(p: Path, c: Rec, where: str, status: tuple[str, int, int] | None = None) -> bool:
    """List an archive's members into c['zip'] and, when it holds an Apple Health export.xml, read that into c['apple'].
    Returns False (after logging) when the archive could not be read."""
    try:
        with zipfile.ZipFile(p) as z:
            names = z.namelist()
            c['zip'] = names[:200]
            ex = [n for n in names if n.lower().endswith('export.xml') and 'cda' not in n.lower()]
            if ex:
                if status:
                    set_scan_status('scanning', *status)
                with z.open(ex[0]) as fh:
                    c['apple'] = apple_health(fh)
    except READ_ERRORS as _err:
        log_failure(where, _err, p)
        return False
    return True


def apple_refresh(p: Path, ext: str, c: Rec, i: int, total: int) -> None:
    """Re-read Apple Health data when the reader version changed (zip export or bare export.xml)."""
    if ext == '.zip' and c.get('apple_v') != APPLE_PARSER_VERSION:
        if read_zip(p, c, 'apple_refresh', status=('Reading Apple Health export ' + p.name, i, total)):
            c['apple_v'] = APPLE_PARSER_VERSION      # only a successful parse is stamped, so a failed one is retried next scan
    if ext == '.xml' and p.name.lower() == 'export.xml' and c.get('apple_v') != APPLE_PARSER_VERSION:
        try:
            set_scan_status('scanning', 'Reading Apple Health export.xml', i, total)
            with open(p, 'rb') as fh:
                c['apple'] = apple_health(fh)
            c['text'] = ''
            c['apple_v'] = APPLE_PARSER_VERSION
        except READ_ERRORS as _err:
            log_failure('apple_refresh', _err, p)


def unread_pdf(ext: str, c: Rec) -> bool:
    """A PDF to try again: still locked (a password may have been added), or an older reader got nothing out of it."""
    if ext != '.pdf':
        return False
    return bool(c.get('locked')) or (c.get('rv') != READER_V and not c.get('text') and not c.get('scanned'))


def read_all(files: list[Path], cache: Rec, no_ocr: bool, tmpdir: Path) -> tuple[list[Any], list[Any]]:
    """Read every file (using the cache when unchanged). Returns (records, ocr queue)."""
    total = len(files)
    recs: list[Any] = []
    ocr_queue: list[Any] = []          # (file rel, [image paths])
    for i, p in enumerate(files):
        if i % 10 == 0:
            set_scan_status('scanning', 'Reading ' + p.name, i, total)
        rel = ZIPREL.get(str(p)) or relof(p)
        try:
            st = p.stat()
        except OSError:
            continue        # file vanished or is not readable: skip it
        ext = p.suffix.lower()
        c = cache.get(rel)
        failed_now = False
        if not c or c.get('size') != st.st_size or abs(c.get('mtime', 0) - st.st_mtime) > 1 or (ext in REREAD and c.get('rv') != READER_V) or unread_pdf(ext, c):
            try:
                c = read_content(p, ext, st)
            except READ_ERRORS as _err:
                log_failure('read_content', _err, p)
                continue        # unreadable file: skip it, keep scanning
            if c.pop('read_failed', False):
                log.debug('not caching %s: its read failed', rel)   # retried on the next scan
                failed_now = True
            else:
                cache[rel] = c
        if not failed_now:
            apple_refresh(p, ext, c, i, total)
        if c.get('ocr') is None and not no_ocr:
            if ext in IMG_EXT:
                ocr_queue.append((rel, [str(p)]))
            elif ext == '.pdf' and c.get('scanned'):
                pages = render_pdf_pages(p, tmpdir, password=pdf_password(p) or '')
                if pages:
                    ocr_queue.append((rel, pages))
        recs.append((p, rel, ext, c))
    return recs, ocr_queue


def run_ocr_queue(ocr_queue: list[Any], cache: Rec) -> None:
    """OCR queued images/pages in chunks (Windows only) and store results in the cache."""
    if not (ocr_queue and os.name == 'nt'):
        return
    allp = [x for _, ps in ocr_queue for x in ps]
    done = 0
    res: Rec = {}
    for k in range(0, len(allp), 12):
        chunk = allp[k:k + 12]
        set_scan_status('ocr', 'Reading text from images (OCR)', done, len(allp))
        res.update(run_ocr(chunk))
        done += len(chunk)
        if k % 60 == 0:
            save_json(DATA_DIR / 'cache.json', cache)
        for rel, ps in ocr_queue:
            # a failed OCR chunk is not a finished empty result: leave 'ocr' unset so the next scan retries it
            if all(x in res and not res[x]['err'] for x in ps) and cache[rel].get('ocr') is None:
                cache[rel]['ocr'] = {'text': '\n'.join(res[x]['text'] for x in ps),
                                     'rows': [r for x in ps for r in res[x]['rows']],
                                     'err': ' '.join(res[x]['err'] for x in ps if res[x]['err'])}
    save_json(DATA_DIR / 'cache.json', cache)


def remove_tmpdir(tmpdir: Path) -> None:
    try:
        for q in tmpdir.iterdir():
            q.unlink()
        tmpdir.rmdir()
    except OSError:
        pass
