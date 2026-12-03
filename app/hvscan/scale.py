"""Smart-scale CSV import: body-composition rows (weight, fat, muscle, water, bone, BMI) from a scale export.

Scale apps (Withings Health Mate, Renpho, Zepp Life / Mi Fit, Beurer HealthManager, Garmin Index,
Eufy, Tanita, Omron) all export a CSV with one row per weighing and their own column names in
German or English. `read_csv_text()` recognises the columns, `scale_labs()` turns the rows into the
same lab records the rest of HealthView uses, so the values show up in LAB TRENDS like any other series.

The marker keys are the `bc_*` ones in markers.py. Those have no name patterns, so a word like
"Protein" or "Wasser" inside a lab report can never be read as a body-composition value by mistake.
"""
from __future__ import annotations

from pathlib import Path
from typing import Any
import csv
import datetime as dt
import io
import re

from . import markers as MK
from .labs import LabCell, mk_lab
from .records import How, LabRec

MAX_LINES = 60_000          # a scale CSV with more rows than this is not a scale CSV
MAX_ROWS_KEPT = 4_000       # one row per day is kept, so this is about 11 years of daily weighing

# Column name -> family. Checked in this order, so the "...masse / ...mass" (kg) names come first.
# A family of None means: ignore this column (it would otherwise be read as something else).
FAMILIES: list[tuple[re.Pattern[str], str | None]] = [
    (re.compile(r'fettfrei|fat.?free|\blean\b|magermasse', re.I), None),
    (re.compile(r'fettmasse|fat\s*mass', re.I), 'fat_kg'),
    (re.compile(r'muskelmasse|muscle\s*mass|skelettmuskelmasse', re.I), 'muscle_kg'),
    (re.compile(r'k.rperfett|koerperfett|body\s*fat|\bfett\b|\bfat\b', re.I), 'fat'),
    (re.compile(r'muskel|muscle|skeletal', re.I), 'muscle'),
    (re.compile(r'k.rperwasser|koerperwasser|\bwasser\b|body\s*water|\bwater\b|hydration', re.I), 'water'),
    (re.compile(r'knochen|\bbone\b', re.I), 'bone'),
    (re.compile(r'viszeral|visceral', re.I), 'visc'),
    (re.compile(r'grundumsatz|\bbmr\b|basal\s*metabol|kalorienbedarf', re.I), 'bmr'),
    (re.compile(r'\bbmi\b|body\s*mass\s*index|k.rpermassen', re.I), 'bmi'),
    (re.compile(r'\bprotein', re.I), 'protein'),
    (re.compile(r'gewicht|\bweight\b|\bmasse\b|^kg$', re.I), 'weight'),
]
DATE_COL = re.compile(r'datum|date|zeit|time|zeitpunkt|\btag\b|when', re.I)
UNIT_IN_HEADER = re.compile(r'[(\[/]\s*(kg|g|lbs?|%|kcal)\s*[)\]]?', re.I)
PCT_FAMILIES = {'fat', 'muscle', 'water', 'protein'}
FIXED_KEY = {'weight': 'bc_weight', 'bmi': 'bc_bmi', 'visc': 'bc_visc', 'bmr': 'bc_bmr',
             'bone': 'bc_bone_kg', 'protein': 'bc_protein_pct', 'water': 'bc_water_pct',
             'fat_kg': 'bc_fat_kg', 'muscle_kg': 'bc_muscle_kg'}


def _family(header: str) -> str | None:
    for rx, fam in FAMILIES:
        if rx.search(header):
            return fam
    return None


def _unit(header: str) -> str:
    m = UNIT_IN_HEADER.search(header)
    return (m.group(1).lower() if m else '')


def _key_unit(header: str) -> tuple[str, str] | None:
    """One CSV header -> (marker key, unit), or None when the column is not body composition."""
    fam = _family(header)
    if not fam:
        return None
    u = _unit(header)
    if fam in FIXED_KEY:
        key = FIXED_KEY[fam]
    elif fam in PCT_FAMILIES:
        key = 'bc_%s_kg' % fam if u in ('kg', 'g', 'lb', 'lbs') else 'bc_%s_pct' % fam
    else:
        return None
    if key not in MK.MARKER_SPECS:
        return None
    return key, u or MK.MARKER_SPECS[key].canonical_unit


def parse_date(s: str) -> str | None:
    """A date cell from a scale export -> 'YYYY-MM-DD', or None.

    Slash dates are read day-first when the first number cannot be a month (13/04/2026), US
    month-first otherwise (04/13/2026) - that is what the exporting app decides, not HealthView.
    """
    s = (s or '').strip().strip('"')
    if not s:
        return None
    m = re.search(r'(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})', s)
    if m:
        y, mo, d = int(m.group(1)), int(m.group(2)), int(m.group(3))
    else:
        m = re.search(r'(\d{1,2})([-/.])(\d{1,2})\2(\d{4}|\d{2})', s)
        if not m:
            return None
        a, b, ytxt = int(m.group(1)), int(m.group(3)), m.group(4)
        y = int(ytxt) + (2000 if len(ytxt) == 2 and int(ytxt) < 70 else 1900 if len(ytxt) == 2 else 0)
        d, mo = (a, b) if (m.group(2) == '.' or a > 12) else (b, a)
    try:
        return dt.date(y, mo, d).isoformat()
    except ValueError:
        return None


def parse_number(s: str) -> float | None:
    """A number cell, German or English decimal mark. None when the cell is empty or not a number."""
    t = (s or '').strip().strip('"').replace(' ', ' ')
    t = re.sub(r'(?i)\s*(kg|lbs?|kcal|%|g)\s*$', '', t).strip()
    if not t or not re.fullmatch(r'[+-]?[\d.,\s]+', t):
        return None
    t = t.replace(' ', '')
    if ',' in t and '.' in t:                       # 1.234,5 or 1,234.5 -> the last mark is the decimal one
        t = (t.replace('.', '').replace(',', '.') if t.rfind(',') > t.rfind('.') else t.replace(',', ''))
    else:
        t = t.replace(',', '.')
    try:
        return float(t)
    except ValueError:
        return None


def _reader(text: str) -> tuple[list[list[str]], str] | None:
    """The CSV rows and the delimiter that gave the most columns. None when nothing splits into columns."""
    head = '\n'.join(text.splitlines()[:40])
    best: tuple[int, str] = (0, '')
    for d in (';', ',', '\t', '|'):
        n = min((len(r) for r in csv.reader(io.StringIO(head), delimiter=d) if r), default=0)
        if n > best[0]:
            best = (n, d)
    if best[0] < 2:
        return None
    rows = []
    for i, r in enumerate(csv.reader(io.StringIO(text), delimiter=best[1])):
        if i >= MAX_LINES:
            break
        rows.append(r)
    return rows, best[1]


def read_csv_text(text: str) -> list[dict[str, Any]]:
    """A CSV file's text -> [{'date': 'YYYY-MM-DD', 'values': {marker key: [value, unit]}}, ...].

    Returns [] for any CSV that is not a scale export (no date column, or no weight/fat/BMI column).
    At most one row per day is kept: the last one in the file, which is the later weighing.
    """
    if len(text) > 12_000_000:
        return []
    got = _reader(text)
    if not got:
        return []
    rows, _ = got
    # find the header row: the first row that has a date column and at least one body column
    hdr_i, cols, date_i = -1, {}, -1
    for i, r in enumerate(rows[:30]):
        cand = {j: ku for j, c in enumerate(r) if (ku := _key_unit(c or ''))}
        di = next((j for j, c in enumerate(r) if DATE_COL.search(c or '')), -1)
        if di >= 0 and cand:
            hdr_i, cols, date_i = i, cand, di
            break
    if hdr_i < 0:
        return []
    keys = {k for k, _ in cols.values()}
    if not keys & {'bc_weight', 'bc_fat_pct', 'bc_fat_kg', 'bc_bmi'}:
        return []       # a CSV with only, say, a "water" column is more likely something else
    per_day: dict[str, dict[str, list[Any]]] = {}
    for r in rows[hdr_i + 1:]:
        if date_i >= len(r):
            continue
        d = parse_date(r[date_i])
        if not d:
            continue
        vals: dict[str, list[Any]] = {}
        for j, (key, unit) in cols.items():
            if j >= len(r):
                continue
            v = parse_number(r[j])
            if v is not None and v != 0:
                vals[key] = [v, unit]
        if vals:
            per_day[d] = vals       # a later row for the same day replaces the earlier one
    if not per_day:
        return []
    days = sorted(per_day)[-MAX_ROWS_KEPT:]
    return [{'date': d, 'values': per_day[d]} for d in days]


def read_csv_file(p: Path) -> list[dict[str, Any]]:
    """Same as read_csv_text, reading the file itself. Used by the import tests and by hand."""
    return read_csv_text(p.read_text(encoding='utf-8', errors='ignore'))


def scale_labs(rows: list[dict[str, Any]], src: str) -> list[LabRec]:
    """Scale rows -> lab records (units converted and checked by labs.mk_lab, as for any lab value)."""
    out: list[LabRec] = []
    for row in rows or []:
        try:
            d = dt.date.fromisoformat(str(row.get('date'))[:10])
        except (TypeError, ValueError):
            continue
        for key, vu in (row.get('values') or {}).items():
            if key not in MK.MARKER_SPECS:
                continue
            value, unit = (list(vu) + [None, None])[:2]
            rec = mk_lab(LabCell(key=key, value=float(value), unit=unit or None), d, src, How.CSV)
            if rec:
                out.append(rec)
    return out
