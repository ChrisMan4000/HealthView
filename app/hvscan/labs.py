"""Lab value parsing (text, tables, OCR rows, XLSX) and findings."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any, cast
import datetime as dt
import re
from . import markers as MK
from .records import FindingRec, Flag, How, LabOrQual, LabRec
from hvscan.common import iso, mkdate, num
from hvscan.dates import date_from_name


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


def parse_range(s: str) -> tuple[float | None, float | None, str]:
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


@dataclass(frozen=True)
class LabCell:
    """One lab value as read from a report, before units and ranges are normalised."""
    key: str
    value: float
    unit: str | None
    lo: float | None = None
    hi: float | None = None
    rtext: str = ''


def mk_lab(cell: LabCell, date: dt.date | None, src: str, how: How, star: bool = False, note: str = '') -> LabRec | None:
    """Normalise a LabCell (unit, scale, range, flag) into a lab record, or None if it is implausible."""
    key, value, unit, lo, hi, rtext = cell.key, cell.value, cell.unit, cell.lo, cell.hi, cell.rtext
    v0, u0 = value, unit
    cu = MK.MARKER_SPECS[key].canonical_unit
    if cu == '%' and re.match(r'\s*(g|tsd|/n)', unit or '', re.I):
        return None  # absolute cell count, not a percentage
    value, unit, conv = MK.to_canon(key, value, unit)
    if how == How.OCR and not conv and unit != cu:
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
    if (lo is not None and not MK.plausible(key, lo) and lo != 0) or (hi is not None and not MK.plausible(key, hi) and hi != 0):
        lo = hi = None
        rtext = ''
    if conv and (lo is not None or hi is not None):
        fm = lambda x: ('%.3g' % x)  # noqa: E731
        rtext = (fm(lo) + '-' + fm(hi)) if lo is not None and hi is not None else ('<' + fm(hi)) if hi is not None else ('>' + fm(lo))
    flag = Flag.OK
    if lo is not None and value < lo:
        flag = Flag.LOW
    if hi is not None and value > hi:
        flag = Flag.HIGH
    if not flag and star:
        flag = Flag.MARKED
    if flag not in (Flag.LOW, Flag.HIGH):       # a flag computed from the reference range is never overwritten by a note keyword
        if re.search(r'erniedrigt|bajo|\blow\b', note, re.I):
            flag = Flag.LOW
        if re.search(r'erh.ht|\balto\b|\bhigh\b', note, re.I):
            flag = Flag.HIGH
    return {'key': key, 'label': MK.MARKER_SPECS[key].label, 'group': MK.MARKER_SPECS[key].group, 'value': round(value, 4), 'unit': unit,
            'lo': None if lo is None else round(lo, 4), 'hi': None if hi is None else round(hi, 4),
            'ref': rtext, 'flag': flag, 'date': iso(date), 'src': src, 'how': how,
            'orig': '' if not conv else '%s %s' % (v0, u0)}


def parse_cells(cells: list[str], context: str | None, date: dt.date | None, src: str, how: How) -> LabOrQual | None:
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
    vi, m = 0, None
    for i, c in enumerate(rest[:3]):
        m = RX_VAL.match(c)
        if m:
            vi = i
            break
        if qk and QUAL.match(c.strip()):
            return {'key': qk, 'label': MK.QUALITATIVE_SPECS[qk].label, 'result': c.strip(), 'date': iso(date), 'src': src, 'how': how}
    if qk:
        return None
    assert key is not None      # no qualitative key and not returned above, so the numeric key matched
    if m is None:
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
    if how == How.OCR and (lo is not None or hi is not None):
        ref = hi if hi is not None else lo
        if ref and (v > ref * 25 or v < ref / 25):
            lo = hi = None
            rtext = ''
    if op and op.strip() in ('<', '≤', '<='):
        note = 'below detection limit'
    else:
        note = ' '.join(after)
    lab = mk_lab(LabCell(key, v, unit, lo, hi, rtext), date, src, how, star, note)
    if lab is None:
        return None
    if op:
        lab['op'] = op.strip()
    return lab


def labs_from_layout_text(text: str, date: dt.date | None, src: str) -> list[LabOrQual]:
    out: list[LabOrQual] = []
    ctx = None
    for line in text.splitlines():
        for rx, c in SECTION:
            if rx.search(line) and len(line.strip()) < 40:
                ctx = c
        cells = re.split(r'\s{2,}|\t', line.strip())
        if len(cells) < 2:
            continue
        r = parse_cells(cells, ctx, date, src, How.PDF)
        if r:
            out.append(r)
    return out


def labs_from_ocr_rows(rows: list[list[str]], date: dt.date | None, src: str) -> list[LabOrQual]:
    out: list[LabOrQual] = []
    ctx = None
    pending_name = None  # name row without value (OCR splits rows)
    orphan = None        # value row without name
    for cells in rows:
        line = ' '.join(cells)
        for rx, c in SECTION:
            if rx.search(line) and len(line) < 40:
                ctx = c
        r = parse_cells(cells, ctx, date, src, How.OCR)
        if r:
            out.append(r)
            pending_name = orphan = None
            continue
        first = cells[0] if cells else ''
        if MK.match(first, ctx):
            if orphan:
                r = parse_cells([first] + orphan, ctx, date, src, How.OCR)
                if r:
                    out.append(r)
                    orphan = None
                    continue
            pending_name = first
            continue
        if cells and RX_VAL.match(first):
            if pending_name:
                r = parse_cells([pending_name] + cells, ctx, date, src, How.OCR)
                if r:
                    out.append(r)
                    pending_name = None
                    continue
            orphan = cells
            continue
    return out


def labs_labor_berlin(text: str, src: str) -> list[LabOrQual]:
    """German 'Testbezeichnung / Ergebnis / Normalwert' report blocks"""
    out: list[LabOrQual] = []
    for blk in re.split(r'Test-Ident\s*:', text)[1:]:
        def g(k: str, blk: str = blk) -> str:
            hit = re.search(k + r'\s*:\s*(.*)', blk)
            return (hit.group(1) if hit else '').strip()

        name, res, rtxt, norm = g('Testbezeichnung'), g('Ergebnis'), g('Ergebnis-Text'), g('Normalwert')
        dm = re.search(r'Abnahmezeit\s*:\s*(\d{1,2})\.(\d{1,2})\.(\d{2,4})', blk)
        date = mkdate(dm.group(3), dm.group(2), dm.group(1)) if dm else None
        if not name:
            continue
        key = MK.match(name)
        mv = re.match(r'([<>]=?)?\s*(\d+(?:[.,]\d+)?)\s*([^\s(]+)?\s*(\(.*\))?', res)
        if key and mv:
            lo, hi, rt = parse_range(norm)
            lab = mk_lab(LabCell(key, num(mv.group(2)), mv.group(3) or '', lo, hi, rt), date, src, How.PDF, note=mv.group(4) or '')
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
                lab = mk_lab(LabCell(key, num(mt.group(2)), res, lo, hi, rt), date, src, How.PDF)
                if lab is None:
                    continue
                if mt.group(1):
                    lab['op'] = mt.group(1)
                    lab['flag'] = Flag.OK
                out.append(lab)
                continue
        qk = MK.match_q(name)
        if qk and rtxt:
            out.append({'key': qk, 'label': MK.QUALITATIVE_SPECS[qk].label, 'result': rtxt, 'date': iso(date), 'src': src, 'how': How.PDF})
    return out


def labs_from_xlsx(sheets: dict[str, list[list[Any]]], src: str, fallback_date: dt.date | None) -> list[LabOrQual]:
    out: list[LabOrQual] = []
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
            bp = re.match(r'\s*(\d{2,3})\s*/\s*(\d{2,3})\b', str(vals[0])) if re.fullmatch(r'\s*blutdruck\s*', name, re.I) else None
            if bp:
                s, d_ = float(bp.group(1)), float(bp.group(2))   # "120/80" and "120/80 mmHg" alike
                out.append({'key': 'bp', 'label': 'Blood pressure', 'group': 'Vitals', 'value': s,
                            'value2': d_, 'unit': 'mmHg', 'lo': None, 'hi': 140, 'ref': '<140/90',
                            'flag': Flag.HIGH if s >= 140 or d_ >= 90 else Flag.OK, 'date': iso(date),
                            'src': src, 'how': How.XLSX, 'orig': ''})
                continue
            cells = [name] + [str(c) for c in r[1:] if c is not None]
            lab = parse_cells(cells, ctx, date, src, How.XLSX)
            if lab and 'value' in lab and not lab.get('ref') and len(r) > 3 and r[3]:
                lr = cast(LabRec, lab)
                lo, hi, rt = parse_range(str(r[3]))
                if rt:
                    lab = mk_lab(LabCell(lr['key'], lr['value'], lr['unit'], lo, hi, rt), date, src, How.XLSX) or lab
            if lab:
                out.append(lab)
    return out


ICD = re.compile(r'(?m)^\s*([A-TV-Z]\d{2}(?:\.\d{1,2})?)\s*[GVAZLRB]?\s*[\\|]\s*(.{3,120})$')
GENE = re.compile(r'(C282Y|H63D|S65C)', re.I)
FIND = re.compile(r'(nachgewiesen|positiv|erh[öo]ht|erniedrigt|mangel|auff[äa]llig|diagnos|beurteilung|impression|'
                  r'befund\s*:|assessment|hernia|bandscheib|prolaps|protrusion|stenos|fraktur|fracture|arthros|'
                  r'reflux|hypertoni|apnoe|apnea|mutation|tr[äa]ger)', re.I)
NOFIND = re.compile(r'(nicht nachgewiesen|kein nachweis|negativ|ohne befund|unauff[äa]llig|o\.b\.|keine)', re.I)


def findings_from_text(text: str, src: str, date: dt.date | None) -> list[FindingRec]:
    out: list[FindingRec] = []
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
