"""Analysis steps and the main() orchestration."""
from __future__ import annotations

from typing import Any, cast
import datetime as dt
import hashlib
import html
import os
import re
import tempfile
from pathlib import Path
from . import markers as MK
from . import ranges as RANGES
from . import scale as SCALE
from .records import Analysis, CostRec, DateSrc, DiagRec, EventRec, FileRec, How, LabOrQual, LabRec, ProviderRec, QualRec
from hvscan.common import CACHE_VERSION, READ_ERRORS, CFG_FILE, DATA_DIR, PROJECT_DIR, Rec, TMP_DIR, VERSION, iso, load_json, log_failure, mkdate, save_json, set_scan_status
from hvscan.dates import date_from_name, date_from_text, find_dob
from hvscan.readers import dicom_preview, dicom_tags, merge_days
from hvscan.labs import GENE, ICD, findings_from_text, labs_from_layout_text, labs_from_ocr_rows, labs_from_xlsx, labs_labor_berlin
from hvscan.classify import classify, clean_title, strip_root
from hvscan.enrich import extract_costs, extract_providers, guess_sex, apple_merge
from hvscan.files import ROOTS, ZIPLOCK, ZIPREL, cfg_roots, collect_files, read_all, relof, remove_tmpdir, run_ocr_queue


def pick_file_date(p: Path, rel: str, c: Rec, text: str, dob: dt.date | None) -> tuple[dt.date, str | None, DateSrc]:
    """Best date for a file: name > text > exif > folder name > modified time. Returns (date, precision, source)."""
    fdate, prec = date_from_name(p.name)
    src_date = DateSrc.NAME
    if prec == 'year':
        td = date_from_text(text, dob)
        if td and fdate and td.year == fdate.year:
            fdate, prec, src_date = td, 'day', DateSrc.TEXT
    if not fdate:
        td = date_from_text(text, dob)
        if td:
            fdate, prec, src_date = td, 'day', DateSrc.TEXT
    if not fdate and c.get('exif'):
        fdate, prec, src_date = dt.date.fromisoformat(c['exif']), 'day', DateSrc.EXIF
    if not fdate:
        parts = Path(strip_root(rel)).parent.parts
        for part in reversed(parts):
            fdate, prec = date_from_name(part)
            if fdate:
                src_date = DateSrc.FOLDER
                break
    if not fdate:
        fdate, prec, src_date = dt.date.fromtimestamp(c['mtime']), 'day', DateSrc.MODIFIED
    return fdate, prec, src_date


def extract_labs(text: str, c: Rec, ocr: Rec, fid: str, fdate: dt.date, sample: dt.date | None) -> list[LabOrQual]:
    """Lab values and qualitative results from one file, by the best reader for its kind."""
    if 'Testbezeichnung' in text:
        return labs_labor_berlin(text, fid)
    if c.get('sheets'):
        return labs_from_xlsx(c['sheets'], fid, fdate)
    got = labs_from_layout_text(c['text'], sample or fdate, fid) if c.get('text') else []
    if ocr.get('rows'):
        got += labs_from_ocr_rows(ocr['rows'], sample or fdate, fid)
    return got


def gene_results(text: str, fid: str, fdate: dt.date, ocr: Rec) -> list[QualRec]:
    out: list[QualRec] = []
    zyg = [(x.start(), 'het' if x.group(0).lower().startswith('hetero') else 'hom')
           for x in re.finditer(r'heterozy|homozy', text, re.I)]
    for m in set(x.upper() for x in GENE.findall(text)):
        pos = [x.start() for x in re.finditer(re.escape(m), text, re.I)]
        # zygosity is per variant: the nearest zygosity word to any mention of this variant
        near = min(zyg, key=lambda z: min(abs(z[0] - q) for q in pos))[1] if zyg else ''
        out.append({'key': 'hfe_' + m.lower(), 'label': 'HFE gene ' + m + ' (haemochromatosis)',
                    'result': 'heterozygous' if near == 'het' else 'homozygous' if near == 'hom' else 'found',
                    'date': iso(fdate), 'src': fid, 'how': How.OCR if ocr.get('text') else How.PDF})
    return out


def analyse_files(recs: list[Any], all_text: list[str], dob: dt.date | None) -> Analysis:
    """Per-file analysis: dates, categories, labs, diagnoses, findings, Apple Health data."""
    acc: Analysis = {'files': [], 'labs': [], 'quals': [], 'diags': [], 'finds': [], 'apples': []}
    seen_sha: dict[str, str] = {}
    for (p, rel, ext, c), full in zip(recs, all_text):
        fid = hashlib.sha1(rel.encode('utf8')).hexdigest()[:12]
        dup = seen_sha.get(c['sha1'])
        if not dup:
            seen_sha[c['sha1']] = fid
        ocr = c.get('ocr') or {}
        text = full.strip()
        fdate, prec, src_date = pick_file_date(p, rel, c, text, dob)
        cat = classify(rel, text, ext)
        folder = Path(strip_root(rel)).parts[0] if len(Path(strip_root(rel)).parts) > 1 else ''
        rec: FileRec = {'id': fid, 'name': p.name, 'rel': rel, 'ext': ext.lstrip('.'), 'size': c['size'], 'cat': cat,
               'phys': str(p.relative_to(PROJECT_DIR)) if str(p) in ZIPREL else '',
               'date': iso(fdate), 'prec': prec, 'dsrc': src_date, 'folder': folder, 'pages': c.get('pages') or 0,
               'ocr': bool(ocr.get('text')), 'chars': len(text), 'dup': dup or '',
               'snip': re.sub(r'\s+', ' ', text)[:400]}
        if c.get('zip'):
            rec['zip'] = c['zip'][:30]
        if str(p) in ZIPLOCK or c.get('locked'):
            rec['locked'] = True
        if c.get('audio'):
            rec['audio'] = c['audio']
        acc['files'].append(rec)
        if dup:
            continue
        sample = date_from_text(text, dob) if src_date != DateSrc.TEXT else fdate
        got = extract_labs(text, c, ocr, fid, fdate, sample)
        for g in got:
            g['date'] = g.get('date') or iso(sample or fdate)
            if 'value' in g:
                acc['labs'].append(cast(LabRec, g))
            else:
                acc['quals'].append(cast(QualRec, g))
        if got:
            if rec['cat'] != 'imaging':
                rec['cat'] = 'lab'
            rec['labs'] = len(got)
        for m in ICD.finditer(text):
            acc['diags'].append({'code': m.group(1), 'text': m.group(2).strip(), 'src': fid, 'date': iso(fdate)})
        acc['quals'].extend(gene_results(text, fid, fdate, ocr))
        if rec['cat'] not in ('info', 'care', 'legal', 'invoice'):
            acc['finds'] += findings_from_text(text, fid, fdate)
        if c.get('scale'):
            rows = SCALE.scale_labs(c['scale'], fid)
            acc['labs'].extend(rows)
            if rows:
                rec['labs'] = rec.get('labs', 0) + len(rows)
                if rec['cat'] not in ('lab', 'imaging'):
                    rec['cat'] = 'lab'
        if c.get('apple'):
            acc['apples'].append((c['mtime'], c['apple']))
    return acc


def attach_cost_owners(costs: list[CostRec], providers: list[ProviderRec]) -> None:
    """Name the provider each cost belongs to (most specific provider type wins)."""
    rank = {'therapy': 0, 'pharmacy': 0, 'lab': 1, 'practice': 1, 'hospital': 2, 'doctor': 3}
    for c_ in costs:
        cand = [p_ for p_ in providers if c_['id'] in p_['files']]
        if cand:
            cand.sort(key=lambda p_: rank.get(p_['type'], 9))
            c_['who'] = cand[0]['name']
        elif len(c_['who']) < 6 or c_['who'].endswith(':') or c_['who'].isupper():
            c_['who'] = re.sub(r'[_\-]+', ' ', re.sub(r'\.[a-z]{2,4}$', '', c_['name']))[:40]


def dicom_file_records(studies: list[Any], cache: Rec, total: int) -> list[FileRec]:
    """One file record per DICOM study, with preview images (cached by file count + mtimes)."""
    out: list[FileRec] = []
    for d, imgs in studies:
        try:
            out.append(_dicom_record(d, imgs, cache, total))
        except READ_ERRORS as _err:
            log_failure('dicom_file_records', _err, d)      # unreadable study: skip it, keep scanning
    return out


def _dicom_record(d: Path, imgs: list[Path], cache: Rec, total: int) -> FileRec:
    """The file record of one DICOM study; raises READ_ERRORS when the study cannot be read (nothing is cached then)."""
    rel = relof(d)
    tags: Rec = {}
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
    pv_dir = DATA_DIR / 'dicom' / sid
    sig = '%d|%d' % (len(imgs), sum(int(x.stat().st_mtime) for x in imgs))
    pv = cache.get('dicom:' + rel)
    if not pv or not pv.get('series') or pv.get('sig') != sig:     # an empty preview list is never trusted: retry next scan
        set_scan_status('analysing', 'Making MRI previews', total, total)
        pv = {'sig': sig, 'series': dicom_preview(imgs, pv_dir)}
        if pv['series']:
            cache['dicom:' + rel] = pv
    return {'id': sid, 'previews': list(pv['series']), 'name': d.name, 'rel': rel, 'ext': 'dicom',
            'size': sum(x.stat().st_size for x in imgs), 'cat': 'imaging', 'date': iso(dd), 'prec': 'day',
            'dsrc': DateSrc.DICOM, 'folder': strip_root(rel).split(os.sep)[0], 'pages': len(imgs), 'ocr': False,
            'chars': len(report), 'dup': '', 'snip': report, 'dicom': tags, 'images': len(imgs)}


def dedupe_labs(labs: list[LabRec]) -> list[LabRec]:
    """Drop repeats of the same marker, day and value (OCR copies lose against text copies)."""
    seen: set[Any] = set()
    out = []
    for l in sorted(labs, key=lambda x: (x['how'] == How.OCR, x['date'] or '')):
        k = (l['key'], l['date'], round(l['value'], 2))
        k2 = (l['key'], l['date'], l['src'])
        if k in seen or (l['how'] == How.OCR and k2 in seen):
            continue
        seen.add(k)
        seen.add(k2)
        out.append(l)
    return out


def dedupe_quals(quals: list[QualRec]) -> list[QualRec]:
    seen: set[Any] = set()
    out = []
    for q in quals:
        k = (q['key'], q['date'], q['result'].lower()[:12])
        if k not in seen:
            seen.add(k)
            out.append(q)
    return out


def dedupe_diags(diags: list[DiagRec]) -> list[DiagRec]:
    seen: set[str] = set()
    out = []
    for x in sorted(diags, key=lambda x: x['date'] or '', reverse=True):
        if x['code'] not in seen:
            seen.add(x['code'])
            out.append(x)
    return out


CATN = {'lab': 'Lab results', 'imaging': 'Imaging', 'photo': 'Photos', 'vaccination': 'Vaccination',
        'treatment': 'Treatment', 'prescription': 'Prescription', 'invoice': 'Invoices', 'dental': 'Dental',
        'sleep': 'Sleep medicine', 'care': 'Care level', 'legal': 'Forms & certificates', 'info': 'Info material',
        'document': 'Documents', 'audio': 'Audio'}


def assemble_events(out_files: list[FileRec]) -> list[EventRec]:
    """Timeline events: one per dated folder, or per folder + month."""
    by_id = {f['id']: f for f in out_files}
    groups: dict[Any, list[str]] = {}
    for f in out_files:
        if f['dup']:
            continue
        fdn, _ = date_from_name(f['folder'])
        if fdn:
            k = (f['folder'], '')
        else:
            k = (f['folder'] or f['cat'], (f['date'] or '')[:7])
        groups.setdefault(k, []).append(f['id'])
    events: list[EventRec] = []
    for (fold, month), ids in groups.items():
        fs = [by_id[i] for i in ids]
        fdn, _ = date_from_name(fold)
        dates = sorted(x['date'] for x in fs if x['date'])
        date = iso(fdn) if fdn else (dates[0] if dates else None)     # fdn: dated folder; its files all carry that folder name
        cats: dict[str, int] = {}
        for x in fs:
            cats[x['cat']] = cats.get(x['cat'], 0) + 1
        cat = max(cats, key=lambda k: cats[k])
        if 'lab' in cats:
            cat = 'lab'
        if 'imaging' in cats:
            cat = 'imaging'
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
    return events


def count_cats_years(out_files: list[FileRec]) -> tuple[dict[str, int], dict[str, int]]:
    cats: Rec = {}
    years: Rec = {}
    for f in out_files:
        if f['dup']:
            continue
        cats[f['cat']] = cats.get(f['cat'], 0) + 1
        y = (f['date'] or '????')[:4]
        years[y] = years.get(y, 0) + 1
    return cats, years


def person_info(cfg: Rec, dob: dt.date | None, apple: Rec | None, all_text: list[str]) -> Rec:
    """The person block of data.json. Settings win over what the documents say, because the user typed those."""
    return {'dob': cfg.get('dob') or iso(dob), 'dob_src': 'settings' if cfg.get('dob') else ('documents' if dob else ''),
            'height_m': cfg.get('height_m') or (apple or {}).get('height_m'), 'name': cfg.get('name', ''),
            'weight': [cfg.get('weight_date') or iso(dt.date.today()), float(cfg['weight_kg'])] if cfg.get('weight_kg') else None,
            'sex': cfg.get('sex') or (apple or {}).get('sex') or guess_sex(all_text),
            'sex_src': 'settings' if cfg.get('sex') else ('apple health' if (apple or {}).get('sex') else 'documents'),
            'blood': cfg.get('blood_group') or (apple or {}).get('blood', ''),
            'blood_src': 'settings' if cfg.get('blood_group') else ('apple health' if (apple or {}).get('blood') else '')}


def main(ocr: bool = True) -> Rec:
    """Scan all health folders and write data.json. `ocr=False` skips Windows OCR (scan.py --no-ocr)."""
    DATA_DIR.mkdir(exist_ok=True)
    cfg = load_json(CFG_FILE, {})
    ROOTS[:] = cfg_roots(cfg)
    ZIPREL.clear()      # archive state belongs to one scan: a rescan (new zip password, removed zip) must not see the last one
    ZIPLOCK.clear()
    root = ROOTS[0]
    set_scan_status('scanning', 'Walking folders', 0, 0)
    cache = load_json(DATA_DIR / 'cache.json', {})
    if cache.get('_v') != CACHE_VERSION:
        cache = {'_v': CACHE_VERSION}
    files, studies = collect_files()
    total = len(files)
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    tmpdir = Path(tempfile.mkdtemp(prefix='hv_', dir=TMP_DIR))
    try:
        recs, ocr_queue = read_all(files, cache, not ocr, tmpdir)
        run_ocr_queue(ocr_queue, cache)
    finally:
        remove_tmpdir(tmpdir)

    set_scan_status('analysing', 'Finding lab values, dates and findings', total, total)
    all_text = [(c.get('text') or '') + '\n' + ((c.get('ocr') or {}).get('text') or '') for _, _, _, c in recs]
    dob = find_dob(all_text)
    acc = analyse_files(recs, all_text, dob)
    out_files = acc['files']

    apple = apple_merge(acc['apples'])
    providers = extract_providers(recs, all_text, out_files)
    costs = extract_costs(recs, all_text, out_files)
    attach_cost_owners(costs, providers)
    out_files.extend(dicom_file_records(studies, cache, total))

    labs2 = dedupe_labs(acc['labs'])
    cats, years = count_cats_years(out_files)
    person = person_info(cfg, dob, apple, all_text)
    data = {
        'generated': dt.datetime.now().isoformat(timespec='seconds'),
        'root': str(root),
        'roots': [str(r_) for r_ in ROOTS],
        'version': VERSION,
        'person': person,
        'ranges': RANGES.resolved_table(person.get('sex'), RANGES.age_on(person.get('dob'))),
        'providers': providers, 'costs': costs,
        'apple_info': (apple or {}).get('info', {}),
        'stats': {'files': sum(1 for f in out_files if not f['dup']), 'dupes': sum(1 for f in out_files if f['dup']),
                  'ocr': sum(1 for f in out_files if f['ocr']), 'cats': cats, 'years': years,
                  'labs': len(labs2), 'flags': sum(1 for x in labs2 if x['flag'])},
        'files': out_files, 'events': assemble_events(out_files), 'labs': labs2, 'quals': dedupe_quals(acc['quals']),
        'diagnoses': dedupe_diags(acc['diags']),
        'findings': acc['finds'][:150], 'activity': {k: merge_days(v) for k, v in (apple or {}).get('series', {}).items()},
        'markers': {k: {'label': v.label, 'group': v.group, 'unit': v.canonical_unit} for k, v in MK.MARKER_SPECS.items()},
    }
    texts = {}
    for (p, rel, ext, c), full in zip(recs, all_text):
        t = full.strip()
        if t:
            texts[hashlib.sha1(rel.encode('utf8')).hexdigest()[:12]] = t[:30000]
    save_json(DATA_DIR / 'data.json', data)
    save_json(DATA_DIR / 'texts.json', texts)
    save_json(DATA_DIR / 'cache.json', cache)
    set_scan_status('done', 'Scan finished: %d files, %d lab values' % (data['stats']['files'], len(labs2)), total, total)
    return data
