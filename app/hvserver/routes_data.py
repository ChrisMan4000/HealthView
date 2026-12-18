"""Read-only data routes: scan status, data.json, texts.json, MedlinePlus lookup, the doctor report PDF and source files by id."""
from __future__ import annotations
from pathlib import Path
from typing import Any
import json
import logging
import mimetypes
import re

from hvscan.common import DATA_DIR, PROJECT_DIR, load_json, log_failure
from .base import BaseHandler, Req
from .state import MEDCACHE, STATE

log = logging.getLogger('healthview')


def file_index(data_dir: Path | None = None) -> tuple[dict[str, dict[str, Any]], list[str] | None]:
    try:
        d = json.loads(((data_dir or DATA_DIR) / 'data.json').read_text(encoding='utf-8'))
    except FileNotFoundError:
        return {}, []       # no scan yet: an empty index, not a damaged one
    except (OSError, ValueError) as e:
        log.warning('cannot read file index %s: %s', (data_dir or DATA_DIR) / 'data.json', e)
        return {}, None
    return {f['id']: f for f in d.get('files', [])}, (d.get('roots') or ([d['root']] if d.get('root') else []))


class DataRoutes(BaseHandler):
    def _get_status(self, req: Req) -> None:
        st = load_json(req.data_dir / 'status.json', {})
        st['running'] = bool(STATE['scan'] and STATE['scan'].is_alive()) and not self._demo
        self._send(200, st)

    def _send_json_file(self, p: Path) -> None:
        self._send(200, p.read_bytes() if p.exists() else b'{}')

    def _get_data(self, req: Req) -> None:
        self._send_json_file(req.data_dir / 'data.json')

    def _get_texts(self, req: Req) -> None:
        self._send_json_file(req.data_dir / 'texts.json')

    def _get_impf(self, req: Req) -> None:
        """Vaccination record typed in by hand from the ImpfPass (data/impfungen.json). Private: never in demo or public data."""
        self._send_json_file(req.data_dir / 'impfungen.json')

    def _get_medline(self, req: Req) -> None:
        # Live info: sends ONLY the public ICD-10 code to MedlinePlus (US gov). No name, no data.
        code = re.sub(r'[^A-Za-z0-9.]', '', req.arg('code'))[:8]
        if not code:
            return self._err(400, 'no code')
        if code in MEDCACHE:
            return self._send(200, MEDCACHE[code])
        try:
            import urllib.request
            url = ('https://connect.medlineplus.gov/service?mainSearchCriteria.v.cs=2.16.840.1.113883.6.90'
                   '&mainSearchCriteria.v.c=' + code + '&knowledgeResponseType=application/json')
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'HealthView-local'}), timeout=8) as r:
                j = json.loads(r.read().decode('utf-8', 'replace'))
            out = []
            for e in (j.get('feed', {}).get('entry') or [])[:3]:
                t = (e.get('title') or {}).get('_value', '')
                sm = re.sub(r'<[^>]+>', ' ', (e.get('summary') or {}).get('_value', ''))
                sm = re.sub(r'\s+', ' ', sm).strip()
                lk = ((e.get('link') or [{}])[0]).get('href', '')
                if t:
                    out.append({'title': t, 'summary': sm[:1400], 'url': lk})
            MEDCACHE[code] = {'items': out, 'source': 'MedlinePlus (U.S. National Library of Medicine)'}
        except Exception as ex:  # noqa: BLE001 - lookup only; the reply is sent below, outside this block
            log_failure('medline lookup', ex, logger=log)
            return self._err(502, 'offline or blocked: ' + str(ex)[:120], items=[])
        self._send(200, MEDCACHE[code])

    def _get_report(self, req: Req) -> None:
        """The printable doctor report (app/report.py) as a PDF download. Built here on this PC; nothing is sent anywhere."""
        lang = 'de' if req.arg('lang').lower().startswith('de') else 'en'
        data = load_json(req.data_dir / 'data.json', {})
        if not data:
            return self._err(404, 'no scan yet')
        try:
            import report
            pdf = report.build(data, lang)
            name = report.filename(data.get('person') or {}, lang)
        except ImportError as e:
            log.warning('doctor report needs reportlab: %s', e)
            return self._err(501, 'the PDF report needs reportlab: pip install --target libs reportlab')
        except Exception as e:  # noqa: BLE001 - one bad record must not take the server down
            log_failure('doctor report', e, logger=log)
            return self._err(500, 'report failed: ' + str(e)[:200])
        self._send(200, pdf, 'application/pdf', {'Content-Disposition': 'attachment; filename="%s"' % name})

    def _get_file(self, req: Req) -> None:
        data_dir = req.data_dir
        fid = req.arg('id')
        idx, roots = file_index(data_dir)
        if roots is None:       # None = the index could not be read; [] = readable but lists no folders
            return self._err(503, 'index unreadable')
        f = idx.get(fid)
        if not f or not roots:
            return self._err(404, 'not found')
        pi = req.arg('pv')
        if f.get('ext') == 'dicom' and re.fullmatch(r'[0-9]{1,6}', pi) and int(pi) < len(f.get('previews') or []):      # ASCII digits only: '\u00b2'.isdigit() is True but int() raises
            p = (PROJECT_DIR / f['previews'][int(pi)]['png']).resolve()
            if (data_dir / 'dicom').resolve() in p.parents and p.is_file():
                return self._send(200, p.read_bytes(), 'image/png', {'Content-Disposition': 'inline'})
            return self._err(404, 'not found')
        if f.get('phys'):
            p = (PROJECT_DIR / f['phys']).resolve()
            ok = (data_dir / 'zipx').resolve() in p.parents
        else:
            rel_, ri = f['rel'], 0
            mm = re.match(r'@(\d+)/(.*)', rel_, re.S)
            if mm:
                ri, rel_ = int(mm.group(1)), mm.group(2)
            if ri >= len(roots):
                return self._err(404, 'not found')
            root = roots[ri]
            p = (Path(root) / rel_).resolve()
            ok = Path(root).resolve() in p.parents
        if not ok or not p.is_file():
            return self._err(404, 'not found')
        ct = mimetypes.guess_type(p.name)[0] or 'application/octet-stream'
        if p.suffix.lower() in ('.heic', '.heif'):
            ct = 'image/heic'
        self._send(200, p.read_bytes(), ct, {'Content-Disposition': 'inline'})
