"""Apple Health merge, providers and costs."""
from __future__ import annotations

from typing import Any, Iterable
import re
from .records import CostRec, FileRec, ProviderRec
from hvscan.common import Rec, log_failure
from hvscan.readers import apple_day


# ---------------------------------------------------------------- Apple Health merge, providers, costs
def guess_sex(texts: Iterable[str]) -> str:
    m = f = 0
    for t in texts:
        m += len(re.findall(r'(?i)geschlecht\s*:?\s*(m\b|männlich)|\bmasculino\b|\bsex\s*:\s*m\b|\bmale\b', t or ''))
        f += len(re.findall(r'(?i)geschlecht\s*:?\s*(w\b|weiblich)|\bfemenino\b|\bsex\s*:\s*f\b|\bfemale\b', t or ''))
    return 'male' if m > f else 'female' if f > m else ''


def apple_merge(apples: list[Any]) -> Rec | None:
    """several exports -> one; newer export wins per day"""
    if not apples:
        return None
    apples.sort(key=lambda x: x[0])
    series, h, blood, sex = {}, None, '', ''
    for _, a in apples:
        for k, rows in (a.get('series') or {}).items():
            m = series.setdefault(k, {})
            for r in rows:
                m[apple_day(r[0])] = [apple_day(r[0])] + list(r[1:])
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


def provider_type(n: str) -> str:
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


def normalize_institution(n: str) -> str:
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


def extract_providers(recs: list[Any], all_text: list[str], out_files: list[FileRec]) -> list[ProviderRec]:
    import difflib
    fid_of = {r[1]: f['id'] for r, f in zip(recs, out_files)}
    date_of = {f['id']: f['date'] for f in out_files}
    found = {}
    for (p, rel, ext, c), text in zip(recs, all_text):
        if not text:
            continue
        fid = fid_of[rel]       # every rel of recs is in fid_of, and ids are never empty
        names = set()
        for m in PROV_INST.finditer(text):
            names.add(normalize_institution(m.group(0)))
        for m in PROV_DR.finditer(text):
            a, b = m.group(1), m.group(2)
            if a in NOT_NAME or b in NOT_NAME or len(b) < 3:
                continue
            names.add('Dr. ' + a + ' ' + b)
        for n in names:
            if not n:
                continue
            o = found.setdefault(n, {'name': n, 'type': provider_type(n), 'files': set()})
            o['files'].add(fid)
    # merge OCR spelling variants of provider names (same type, name similarity above 0.84)
    keys = sorted(found, key=lambda k: (-len(found[k]['files']), str(k)))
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
    out: list[ProviderRec] = []
    for o in merged.values():
        ds = sorted(d for d in (date_of.get(f) for f in o['files']) if d)
        out.append({'name': o['name'], 'type': o['type'], 'files': sorted(o['files']), 'n': len(o['files']),
                    'first': ds[0] if ds else None, 'last': ds[-1] if ds else None})
    out.sort(key=lambda x: (x['last'] or '', x['name']), reverse=True)   # name breaks ties: same output on every run
    return out


AMT = r'(\d{1,5}(?:[.,]\d{3})*[.,]\d{2})'
TOTAL = re.compile(r'(?im)(gesamt\w*|rechnungsbetrag|endbetrag|zu\s+zahlen|summe|total|betrag)\b[^\n\d]{0,40}' + AMT + r'\s*(?:€|eur)?')
EURO = re.compile(r'(?i)' + AMT + r'\s*(?:€|eur\b)')
COST_DOC = re.compile(r'(?i)(rechnung|invoice|quittung|kassenbeleg|zuzahlung|beleg\b|receipt|factura)')


def _amt(s: str) -> float:
    """'1.234,56' / '1,234.56' / '1,234,56' / '12,50' -> float. The last separator followed by two digits is the decimal
    point (AMT guarantees it); every other separator is a thousands mark. ValueError if `s` is not an amount."""
    m = re.fullmatch(r'(\d[\d.,]*)[.,](\d{2})', s.strip())
    if not m:
        raise ValueError('not an amount: %r' % s)
    return float(re.sub(r'[.,]', '', m.group(1)) + '.' + m.group(2))


def _cost_kind(t: str) -> str:
    tl = t.lower()
    for k, rx in (('Therapy', r'physio|manuelle|krankengymn|massage|fango|chiro'), ('Prevention / yoga', r'yoga|kurs|pr[äa]vention'),
                  ('Lab tests', r'labor|laborator|befund'), ('Medication', r'apothek|rezept|cannabis|arznei|medikament|pharm'),
                  ('Dental', r'zahn|dental|parodont'), ('Doctor visit', r'arzt|goä|consult|praxis')):
        if re.search(rx, tl):
            return k
    return 'Other'


def _document_amount(text: str) -> float | None:
    """The amount a bill is about: the last labelled grand total, else the largest labelled amount, else the largest euro amount."""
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
    return amt


def extract_costs(recs: list[Any], all_text: list[str], out_files: list[FileRec]) -> list[CostRec]:
    out: list[CostRec] = []
    for (p, rel, ext, c), text, f in zip(recs, all_text, out_files):
        if f.get('dup') or not text or f.get('cat') in ('info', 'care', 'legal') or not (COST_DOC.search(p.name) or COST_DOC.search(text[:3000])):
            continue
        try:
            amt = _document_amount(text)
        except ValueError as _err:
            log_failure('extract_costs', _err, p)     # one odd amount must not abort the whole scan
            continue
        if not amt or amt > 50000:      # 0.00 or implausible (the regexes cannot match a negative amount)
            continue
        first = next((ln.strip() for ln in text.splitlines() if re.search(r'[A-Za-zÄÖÜ]{3}', ln)), '')
        who = re.split(r'\s{2,}|\s[|\-–]\s', first)[0][:48]
        out.append({'id': f['id'], 'date': f['date'], 'amount': round(amt, 2), 'kind': _cost_kind(text[:4000] + ' ' + p.name),
                    'who': who, 'name': p.name})
    out.sort(key=lambda x: x['date'] or '')
    return out
