"""HTTP plumbing shared by every route group: the Req record, the `guarded` safety net and the reply helpers."""
from __future__ import annotations
from dataclasses import dataclass, field
from http.server import BaseHTTPRequestHandler
from pathlib import Path
from typing import Any, Callable
import functools
import json
import logging

from hvscan.common import DATA_DIR
from .auth import session_for

log = logging.getLogger('healthview')


@dataclass
class Req:
    """What every route handler receives: the parsed URL query, the JSON body and the data folder of this session."""
    path: str = ''
    query: dict[str, list[str]] = field(default_factory=dict)
    body: dict[str, Any] = field(default_factory=dict)
    data_dir: Path = DATA_DIR

    def arg(self, name: str) -> str:
        return (self.query.get(name) or [''])[0]


def guarded(fn: Callable[[Any], None]) -> Callable[[Any], None]:
    """Handler safety net: a bug in any route answers 500 {'ok': False, 'error': ...} and is logged, instead of dropping the connection."""
    @functools.wraps(fn)
    def run(self: Any) -> None:
        try:
            fn(self)
        except (BrokenPipeError, ConnectionError):
            self.close_connection = True      # the browser went away: nothing to answer
        except Exception as e:  # noqa: BLE001 - this is the one place that catches everything
            log.exception('unhandled error in %s %s', self.command, self.path)
            try:
                self._err(500, 'internal error: %s' % type(e).__name__)
            except OSError:
                self.close_connection = True

    return run


class BaseHandler(BaseHTTPRequestHandler):
    """Reply helpers, host check, token check and body parsing. The route groups (routes_*.py) build on this."""
    server_version = 'HealthView'
    _demo = False
    sys_version = ''

    def log_message(self, *a: Any) -> None:
        pass

    def _ok_host(self) -> bool:
        host = (self.headers.get('Host') or '').split(':')[0]
        return host in ('127.0.0.1', 'localhost')

    def _send(self, code: int, body: Any, ctype: str = 'application/json; charset=utf-8', extra: dict[str, str] | None = None) -> None:
        if isinstance(body, (dict, list)):
            body = json.dumps(body, ensure_ascii=False).encode('utf-8')
        elif isinstance(body, str):
            body = body.encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.send_header('X-Frame-Options', 'SAMEORIGIN')
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(body)

    def _ok(self, **fields: Any) -> None:
        """Success reply: a JSON object with 'ok': true plus the given fields."""
        self._send(200, {'ok': True, **fields})

    def _err(self, code: int, error: str, **extras: Any) -> None:
        """Error reply: {'ok': False, 'error': error, ...extras} with the HTTP status."""
        self._send(code, {'ok': False, 'error': error, **extras})

    def _session(self) -> dict[str, bool] | None:
        """Check the X-HV-Token header. Returns None (locked) or {'demo': bool}; extends the token's life.

        Callers decide what to do with the result (no hidden state)."""
        return session_for(self.headers.get('X-HV-Token') or '')

    def _body(self) -> dict[str, Any]:
        """Parse the JSON request body (max 64 KB). Empty body = {}. Raises ValueError when it is not a JSON object (or is nested too deeply to parse)."""
        n = max(0, min(int(self.headers.get('Content-Length') or 0), 65536))
        raw = self.rfile.read(n) if n else b''
        try:
            b = json.loads(raw) if raw.strip() else {}
        except RecursionError:      # e.g. 60000 x '[': not a ValueError, but just as much bad input
            raise ValueError('JSON nested too deeply') from None
        if not isinstance(b, dict):
            raise ValueError('JSON object expected')
        return b
