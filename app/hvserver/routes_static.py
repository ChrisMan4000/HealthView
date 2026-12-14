"""Static web files (the dashboard page and the vendored three.js)."""
from __future__ import annotations
from pathlib import Path
import mimetypes

from .base import BaseHandler
from .state import WEB

STATIC_EXT = {'.html', '.css', '.js', '.glb', '.png', '.jpg', '.ico', '.woff2'}
STATIC_ALIAS = {'/': 'index.html', '/favicon.ico': 'icon.png'}


def static_file(url_path: str) -> Path | None:
    """Map a URL path to a file directly inside web/ (no sub-folders, fixed extensions), or None."""
    name = STATIC_ALIAS.get(url_path) or url_path.lstrip('/')
    if not name or '/' in name or '\\' in name or Path(name).suffix.lower() not in STATIC_EXT:
        return None
    p = WEB / name
    return p if p.is_file() else None


class StaticRoutes(BaseHandler):
    def _send_static(self, path: str) -> bool:
        """Serve a web file (or a vendored three.js file). True when the path was one."""
        vend = None
        if path.startswith('/vendor/three/') and path.endswith('.js'):
            q = (WEB / path.lstrip('/')).resolve()
            if (WEB / 'vendor' / 'three').resolve() in q.parents and q.is_file():
                vend = q
        p = vend or static_file(path)
        if not p:
            return False
        ct = 'text/javascript' if p.suffix == '.js' else 'font/woff2' if p.suffix == '.woff2' else (mimetypes.guess_type(p.name)[0] or 'application/octet-stream')
        if ct.startswith('text/') or ct.endswith('javascript'):
            ct += '; charset=utf-8'
        csp = ("default-src 'self'; img-src 'self' blob: data:; frame-src 'self' blob:; object-src 'none'; "
               "base-uri 'none'; form-action 'none'; connect-src 'self'; style-src 'self' 'unsafe-inline'")
        self._send(200, p.read_bytes(), ct, {'Content-Security-Policy': csp})
        return True
