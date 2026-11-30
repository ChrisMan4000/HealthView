"""File category and title."""
from __future__ import annotations

import re
from hvscan.common import AUDIO_EXT, IMG_EXT
from hvscan.dates import RX_IOS


# ---------------------------------------------------------------- classification
CATS = [
    ('imaging', r'\bmri\b|\bmrt\b|x.?ray|r[öo]ntgen|ultrasound|ultraschall|sonograph|optg|\bct\b|computertomo|dicom|radiolog|imaging'),
    ('lab', r'labor|laborat|lab\b|befund\w*|healthcheck|ergebnis|normalwert|richtwert|allergy|bluttest|test\b'),
    ('vaccination', r'impf|vaccin|corona|covid'),
    ('dental', r'zahn|parodont|dental|kiefer'),     # OPTG (panoramic dental x-ray) is an imaging study: the imaging pattern takes it first
    ('sleep', r'sleep|schlaf|schnarch'),
    ('treatment', r'physio|chiro|r[üu]cken|ruecken|manuelle|therap|reha|yoga|pme'),
    ('prescription', r'rezept|prescription|\brp\.'),
    ('invoice', r'rechnung|invoice|kasse|quittung|beleg'),
    ('care', r'pflege|vdk|\bmd_'),
    ('legal', r'verf[üu]gung|vollmacht|bescheinigung|fahrerlaubnis|fragebogen|linelist'),
    ('info', r'ratgeber|tipps|flyer|pollen|info'),
]


def strip_root(rel: str) -> str:
    """files of extra health folders carry an '@n/' prefix: it must not count as a folder name"""
    return re.sub(r'^@\d+/', '', rel)


def classify(rel: str, text: str, ext: str) -> str:
    rel = strip_root(rel)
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


def clean_title(name: str) -> str:
    n = re.sub(r'\.[A-Za-z0-9]{2,4}$', '', name)
    n = RX_IOS.sub('', n)
    n = re.sub(r'(?<!\d)\d{1,2}[_.\-](19|20)\d{2}(?!\d)', '', n)
    n = re.sub(r'(19|20)\d{2}[.\-]\d{2}[.\-]\d{2}', '', n)
    n = re.sub(r'[_]+', ' ', n).strip(' -_.')
    if re.fullmatch(r'(\d+\s*)?(iOS|IMG\s*\d+)?', n or '', re.I):
        return ''
    return n or name
