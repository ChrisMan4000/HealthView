"""Background jobs: the library scan thread and the random demo patient."""
from __future__ import annotations
from typing import Any
import atexit
import json
import logging
import os
import shutil
import subprocess
import sys
import tempfile
import threading

from hvscan.common import set_scan_status
from hvscan.pipeline import main as pipeline_main
from .state import DEMO_DATA, DEMO_DIR, DEMO_LOCK, APP_DIR, LOCK, STATE

log = logging.getLogger('healthview')


def start_scan() -> bool:
    """Start the library scan in a background thread. False = a scan is already running (nothing started)."""
    with LOCK:
        t = STATE['scan']
        if t and t.is_alive():
            return False
        t = threading.Thread(target=_scan_job, daemon=True)
        STATE['scan'] = t
        t.start()
        return True


def _scan_job() -> None:
    try:
        pipeline_main()
    except Exception as e:  # noqa: BLE001
        log.exception('scan failed')
        set_scan_status('error', '%s: %s' % (type(e).__name__, e))


def _drop_demo_root() -> None:
    r = STATE.get('demo_root')
    if r:
        shutil.rmtree(r, ignore_errors=True)
        STATE['demo_root'] = None


atexit.register(_drop_demo_root)


def build_demo() -> dict[str, Any]:
    """New random patient: invented files in a temp folder, scanned into data-demo (real data is never read)."""
    import demo
    with DEMO_LOCK:
        _drop_demo_root()
        shutil.rmtree(DEMO_DIR, ignore_errors=True)
        DEMO_DIR.mkdir(parents=True, exist_ok=True)
        root = tempfile.mkdtemp(prefix='healthview-demo-')
        STATE['demo_root'] = root
        info = demo.build(root)
        cfg = DEMO_DIR / 'config.json'
        # the demo person's body data comes from demo.build, so the BMI / weight panels have something to show
        body = {k: info[k] for k in ('weight_kg', 'weight_date') if info.get(k)}
        cfg.write_text(json.dumps(dict({'root': root, 'name': info['name']}, **body)), encoding='utf-8')
        env = dict(os.environ, HV_DATA=str(DEMO_DATA), HV_CFG=str(cfg))
        flags = getattr(subprocess, 'CREATE_NO_WINDOW', 0)
        r = subprocess.run([sys.executable, str(APP_DIR / 'scan.py'), '--no-ocr'], env=env, cwd=str(APP_DIR),
                           stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, timeout=240, creationflags=flags)
        if r.returncode != 0 or not (DEMO_DATA / 'data.json').exists():
            raise RuntimeError('demo scan failed: ' + (r.stderr or b'').decode('utf-8', 'ignore')[-200:])
        # invented ImpfPass record for the IMPFUNGEN box (the real one lives only in data/impfungen.json)
        (DEMO_DATA / 'impfungen.json').write_text(json.dumps(info.pop('impf', {})), encoding='utf-8')
        return info
