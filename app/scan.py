"""HealthView scanner: command-line entry point.

Walks the Health folder (the parent of the HealthView folder) and all subfolders, reads every
file type it can (PDF text, scanned PDFs + photos via Windows OCR, DOCX, XLSX, ZIP / Apple Health
export, DICOM studies, HTML/TXT), finds lab values, diagnoses, dates and findings, and writes
HealthView\\data\\data.json. Results per file are cached in data\\cache.json, so only new or
changed files are read again. Nothing is sent to the internet.

Run:  python scan.py            (normal)
      python scan.py --no-ocr   (skip OCR)

The work lives in the hvscan package (common, dates, readers, labs, classify, enrich, files,
pipeline); import from there, not from this file.
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))   # the one remaining insert: lets `hvscan` (in app/) import when run as a script

from hvscan.common import set_scan_status  # noqa: E402
from hvscan.pipeline import main  # noqa: E402

if __name__ == '__main__':
    try:
        d = main(ocr='--no-ocr' not in sys.argv)
        print('files', d['stats']['files'], 'labs', d['stats']['labs'], 'events', len(d['events']))
    except Exception as e:  # noqa: BLE001
        set_scan_status('error', '%s: %s' % (type(e).__name__, e))
        raise
