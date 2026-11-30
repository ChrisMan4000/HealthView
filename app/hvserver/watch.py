"""Idle watcher: stops the server when the browser tab is gone."""
from __future__ import annotations
from http.server import ThreadingHTTPServer
import time

from .state import BYE_GRACE, HB_GRACE, IDLE_EXIT, START_GRACE, STATE


def idle_watch(srv: ThreadingHTTPServer) -> None:
    """Stop the server (and with it every helper) when the browser tab is closed."""
    while True:
        time.sleep(2)
        now = time.time()
        hb, bye = STATE['hb'], STATE['bye']
        gone = False
        if hb == 0.0:
            gone = now - STATE['started'] > START_GRACE
        elif bye > hb and now - bye > BYE_GRACE:
            gone = True
        elif now - hb > HB_GRACE:
            gone = True
        if now - STATE['last'] > IDLE_EXIT:
            gone = True
        if gone and not (STATE['scan'] and STATE['scan'].is_alive()):
            srv.shutdown()
            return
