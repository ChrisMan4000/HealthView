"""Dates found in file names and file text."""
from __future__ import annotations

from typing import Iterable
import datetime as dt
import re
from hvscan.common import mkdate


# ---------------------------------------------------------------- dates
RX_IOS = re.compile(r'(?<!\d)(19\d{2}|20\d{2})(\d{2})(\d{2})_\d{6}')
RX_YMD = re.compile(r'(?<!\d)(19\d{2}|20\d{2})[.\-](\d{1,2})[.\-](\d{1,2})(?!\d)')
RX_DMY = re.compile(r'(?<![\d.])(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4}|\d{2})(?![\d])')
RX_MY = re.compile(r'(?<!\d)(\d{1,2})[_.\-](19\d{2}|20\d{2})(?!\d)')
RX_Y8 = re.compile(r'(?<!\d)(19\d{2}|20\d{2})(\d{2})(\d{2})(?!\d)')
RX_US = re.compile(r'(?<!\d)(\d{1,2})/(\d{1,2})/(19\d{2}|20\d{2})(?!\d)')
RX_Y = re.compile(r'(?<!\d)(19[89]\d|20[0-4]\d)(?!\d)')


def date_from_name(s: str) -> tuple[dt.date | None, str | None]:
    """date from a file or folder name -> (date, precision). precision is 'day' / 'month' / 'year', or None together with
    the date: a year that cannot be a document date (too far ahead) gives (None, None), never (None, 'year')."""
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
        d = mkdate(m.group(1), 7, 1)
        return (d, 'year') if d else (None, None)
    return None, None


DOC_KEYS = re.compile(r'(?<![^\W\d_])(Abnahme\w*(?:\s+und\s+-?zeit)?|Probenentnahme|Entnahme|EING\.-DATUM|Eingang|Untersuchungsdatum|'
                      r'DATE OF EXAM|Date of exam|FECHA INGRESO|Collected|Datum|Date|Druckdatum|vom|am)(?![^\W\d_])\s*[:.]?\s*', re.I)
BIRTH = re.compile(r'(?<!\w)(geb\b\.?|geboren\b|Geburt\w*|Date of birth|D\.?O\.?B\b\.?|Born\b|Birth(?:\s?date|day)?\b)', re.I)


def all_dates(text: str) -> list[tuple[int, dt.date]]:
    out = []
    for rx, kind in ((RX_DMY, 'dmy'), (RX_YMD, 'ymd'), (RX_US, 'us'), (RX_Y8, 'ymd')):
        for m in rx.finditer(text):
            g = m.groups()
            d = mkdate(g[2], g[1], g[0]) if kind == 'dmy' else mkdate(g[2], g[0], g[1]) if kind == 'us' else mkdate(*g)
            if d and d.year >= 1990:
                out.append((m.start(), d))
    return sorted(out)


def date_from_text(text: str, dob: dt.date | None = None) -> dt.date | None:
    if not text:
        return None
    t = text[:20000]
    ds = [(p, d) for p, d in all_dates(t) if d != dob and not BIRTH.search(t[max(0, p - 40):p])]
    for p, d in ds:  # prefer dates right after a keyword
        if DOC_KEYS.search(t, max(0, p - 32), p):
            return d
    return ds[0][1] if ds else None


BIRTH_MIN_YEAR = 1900     # birth dates reach further back than document dates (mkdate's default window starts in 1960)


def find_dob(texts: Iterable[str]) -> dt.date | None:
    c = {}
    for t in texts:
        for m in BIRTH.finditer(t or ''):
            seg = t[m.end():m.end() + 40]
            for rx, kind in ((RX_DMY, 'dmy'), (RX_YMD, 'ymd')):
                mm = rx.search(seg)
                if mm:
                    g = mm.groups()
                    d = mkdate(g[2], g[1], g[0], min_year=BIRTH_MIN_YEAR) if kind == 'dmy' else mkdate(*g, min_year=BIRTH_MIN_YEAR)
                    if d and d.year < 2005:
                        c[d] = c.get(d, 0) + 1
                    break
    return max(c, key=lambda k: c[k]) if c else None
