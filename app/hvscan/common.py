"""Shared constants, paths, JSON/status helpers."""
from __future__ import annotations

from typing import Any, Dict, Union
import datetime as dt
import hashlib
import json
import logging
import os
import re
import time
import xml.etree.ElementTree as ET
import zipfile
import zlib
from pathlib import Path


PACKAGE_DIR = Path(__file__).resolve().parent
log = logging.getLogger('healthview.scan')
Rec = Dict[str, Any]          # one record (lab value, file, finding ...) as a plain dict
Pathish = Union[str, Path]
APP_DIR = PACKAGE_DIR.parent          # HealthView/app (scan.py, ocr.ps1 and the web folder live here)
PROJECT_DIR = APP_DIR.parent            # the HealthView folder

# Where things live. This is the ONE place that reads the environment (only hvserver/jobs.build_demo sets them, for the scan.py demo subprocess):
#   HV_DATA  folder for data.json, cache.json, status.json and temp files   (default: <HealthView>/data)
#   HV_CFG   the config file with the health folders and options           (default: <HealthView>/healthview-config.json)
# The values are read once when this module is imported, so set the variables before the first import of hvscan.
DATA_DIR = Path(os.environ.get('HV_DATA') or (PROJECT_DIR / 'data'))
CFG_FILE = Path(os.environ.get('HV_CFG') or (PROJECT_DIR / 'healthview-config.json'))
CACHE_VERSION = 5


def _read_version() -> str:
    """Version comes from the VERSION file next to app/ (one place to bump)."""
    try:
        return (PROJECT_DIR / 'VERSION').read_text(encoding='utf-8').strip() or '0'
    except OSError:
        return '1.6.0'


VERSION = _read_version()
APPLE_PARSER_VERSION = 3
TMP_DIR = DATA_DIR / 'tmp'
SKIP_EXT = {'.dll', '.exe', '.config', '.manifest', '.nlp', '.cch', '.chm', '.vxd', '.scc', '.rsm',
            '.registry', '.localgac', '.xsl', '.ico', '.lnk', '.ini', '.db', '.tmp', '.ds_store'}
IMG_EXT = {'.jpg', '.jpeg', '.png', '.heic', '.heif', '.tif', '.tiff', '.bmp', '.gif', '.webp', '.jfif'}
AUDIO_EXT = {'.mp3', '.m4a', '.wav', '.aac'}
VIDEO_EXT = {'.mov', '.mp4', '.avi'}
SKIP_DIRS = {'dcsview', '$recycle.bin', 'node_modules', '__pycache__', '.git', 'docs-images', 'books'}


# ---------------------------------------------------------------- small helpers
def log_failure(where: str, err: BaseException, path: Pathish | None = None, logger: logging.Logger | None = None) -> None:
    """One place for 'this step failed, carry on': says where, which file and what; full traceback at DEBUG.
    `logger` lets other modules (llm.py) keep their own logger name."""
    lg = logger or log
    lg.warning('%s failed%s: %s: %s', where, ' for %s' % path if path else '', type(err).__name__, err)
    lg.debug('traceback for %s', where, exc_info=err)


# What damaged, encrypted or odd input files can raise. Anything outside these is a bug and should surface, not be swallowed.
READ_ERRORS = (OSError, zipfile.BadZipFile, zlib.error, EOFError, ValueError, KeyError, RuntimeError, NotImplementedError, ET.ParseError)
PARSE_ERRORS = READ_ERRORS + (IndexError, TypeError, AttributeError)   # plus slips while picking apart odd structures


def load_json(p: Pathish, default: Any) -> Any:
    try:
        return json.loads(Path(p).read_text(encoding='utf-8-sig'))
    except FileNotFoundError:
        return default
    except (OSError, ValueError) as _err:
        log.warning('load_json %s: %s', p, _err)
        return default


def save_json(p: Pathish, obj: Any) -> None:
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


def set_scan_status(state: str, msg: str = '', done: int = 0, total: int = 0) -> None:
    save_json(DATA_DIR / 'status.json', {'state': state, 'msg': msg, 'done': done, 'total': total, 'ts': time.time()})


def sha1_file(p: Pathish) -> str:
    h = hashlib.sha1()
    with open(p, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()


def num(s: str) -> float:
    """'3,9' / '1.128' / '233.0' -> float"""
    s = s.strip().replace(' ', '')
    if re.fullmatch(r'\d{1,3}(\.\d{3})+,\d+', s):
        s = s.replace('.', '').replace(',', '.')
    else:
        s = s.replace(',', '.')
    return float(s)


def iso(d: dt.date | None) -> str | None:
    return d.strftime('%Y-%m-%d') if d else None


def mkdate(y: Any, m: Any, d: Any = 1, *, min_year: int = 1960) -> dt.date | None:
    """Real calendar date from loose parts, or None. Two-digit years: <= 40 means 20xx, else 19xx.
    Only dates from Jan 1 of `min_year` (default 1960, which keeps old-looking numbers in documents from
    becoming document dates) up to about a year ahead count; find_dob widens the window for birth dates."""
    try:
        y = int(y)
        if y < 100:
            y += 2000 if y <= 40 else 1900
        r = dt.date(y, int(m), int(d))
        if dt.date(min_year, 1, 1) <= r <= dt.date.today() + dt.timedelta(days=400):
            return r
    except (ValueError, TypeError):
        pass
    return None
