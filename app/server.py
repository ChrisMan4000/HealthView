"""HealthView local server (127.0.0.1 only, port 8790 unless HV_PORT says otherwise).

- Serves the dashboard page.
- Health data is only sent after the 4-digit PIN was entered (PIN stored as a salted PBKDF2 hash
  in HealthView\\healthview-pin.json; nobody, not even this script, can read the PIN back).
- Wrong PIN: short lock-outs that grow (5 tries -> 30 s, then longer).
- Source files are only served by id from the scan index (no free paths).
- A rescan runs at server start and whenever the launcher or the RESCAN button asks.
- Stops by itself when the browser tab is gone (no heartbeat / bye) or after 3 hours without any request (see hvserver/watch.py).
"""
from __future__ import annotations
from http.server import ThreadingHTTPServer
import logging
import secrets
import sys
import threading

import hvserver  # noqa: F401  (first: puts app/ and libs/ on sys.path for hvscan, llm and demo)
import llm
from hvscan.common import DATA_DIR
from hvserver.handler import Handler
from hvserver.jobs import start_scan
from hvserver.state import KICK_FILE, PORT, STATE
from hvserver.watch import idle_watch

log = logging.getLogger('healthview')
__all__ = ['Handler', 'PORT', 'main']      # the public API: the handler class, the port and the entry point


def main() -> None:
    logging.basicConfig(level=logging.WARNING, format='%(asctime)s %(levelname)s %(name)s: %(message)s')
    DATA_DIR.mkdir(exist_ok=True)
    STATE['kick'] = secrets.token_urlsafe(32)
    try:
        KICK_FILE.write_text(STATE['kick'], encoding='utf-8')
    except OSError as e:
        log.warning('cannot write kick token %s: %s (launcher cannot trigger re-scans)', KICK_FILE, e)
    srv = ThreadingHTTPServer(('127.0.0.1', PORT), Handler)
    srv.daemon_threads = True
    threading.Thread(target=idle_watch, args=(srv,), daemon=True).start()
    if '--no-scan' not in sys.argv:
        start_scan()
    try:
        srv.serve_forever()
    finally:
        llm.stop()  # unload the model / stop LM Studio server only if HealthView started them


if __name__ == '__main__':
    main()
