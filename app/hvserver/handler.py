"""The request handler: the GET/POST route tables and the dispatch (host/origin check, token check, demo rules)."""
from __future__ import annotations
from urllib.parse import parse_qs, urlparse
import time

from hvscan.common import DATA_DIR
from .base import Req, guarded
from .routes_admin import AdminRoutes
from .routes_chat import ChatRoutes
from .routes_data import DataRoutes
from .routes_session import SessionRoutes
from .routes_static import StaticRoutes
from .state import DEMO_DATA, PORT, STATE


class Handler(StaticRoutes, SessionRoutes, DataRoutes, AdminRoutes, ChatRoutes):
    # ---- GET routes: a path -> method name table. Open routes need no token, the others need a session.
    GET_OPEN = {'/api/hello': '_get_hello', '/api/hb': '_get_hb'}
    GET_AUTH = {'/api/llm/status': '_get_llm_status', '/api/status': '_get_status', '/api/data': '_get_data',
                '/api/medline': '_get_medline', '/api/texts': '_get_texts', '/api/impf': '_get_impf', '/api/file': '_get_file',
                '/api/report.pdf': '_get_report'}

    @guarded
    def do_GET(self) -> None:
        STATE['last'] = time.time()
        if not self._ok_host():
            return self._err(403, 'bad host')
        u = urlparse(self.path)
        if self._send_static(u.path):
            return
        req = Req(path=u.path, query=parse_qs(u.query))
        if u.path in self.GET_OPEN:
            return getattr(self, self.GET_OPEN[u.path])(req)
        sess = self._session()
        if not sess:
            return self._err(401, 'locked')
        self._demo = sess['demo']
        name = self.GET_AUTH.get(u.path)
        if not name:
            return self._err(404, 'unknown')
        req.data_dir = DEMO_DATA if self._demo else DATA_DIR
        return getattr(self, name)(req)

    do_HEAD = do_GET

    # ---- POST routes. Open routes run before the session check, the others after it.
    POST_OPEN = {'/api/kick': '_post_kick', '/api/bye': '_post_bye', '/api/setpin': '_post_setpin',
                 '/api/unlock': '_post_unlock', '/api/demo': '_post_demo'}
    POST_AUTH = {'/api/llm/start': '_post_llm_start', '/api/chat': '_post_chat', '/api/rescan': '_post_rescan',
                 '/api/lock': '_post_lock', '/api/browse': '_post_browse', '/api/folders': '_post_folders',
                 '/api/settings': '_post_settings', '/api/changepin': '_post_changepin'}
    # demo sessions get a fake OK for these, in the same shape the real route answers (nothing is saved or scanned)
    DEMO_NOOP: dict[str, dict[str, object]] = {'/api/rescan': {'started': False}, '/api/settings': {'started': False},
                                               '/api/folders': {'started': False}, '/api/browse': {'path': ''}}

    @guarded
    def do_POST(self) -> None:
        STATE['last'] = time.time()
        if not self._ok_host():
            return self._err(403, 'bad host')
        origin = self.headers.get('Origin')
        if origin and origin not in ('http://127.0.0.1:%d' % PORT, 'http://localhost:%d' % PORT):
            return self._err(403, 'bad origin')
        u = urlparse(self.path)
        try:
            b = self._body()
        except ValueError:      # includes json.JSONDecodeError
            return self._err(400, 'bad request body')
        req = Req(path=u.path, query=parse_qs(u.query), body=b)
        if u.path in self.POST_OPEN:
            return getattr(self, self.POST_OPEN[u.path])(req)
        sess = self._session()
        if not sess:
            return self._err(401, 'locked')
        self._demo = sess['demo']
        req.data_dir = DEMO_DATA if self._demo else DATA_DIR
        if self._demo and u.path in self.DEMO_NOOP:
            return self._ok(**self.DEMO_NOOP[u.path], demo=True)
        if self._demo and u.path == '/api/changepin':
            return self._err(403, 'not available in demo')
        name = self.POST_AUTH.get(u.path)
        if not name:
            return self._err(404, 'unknown')
        return getattr(self, name)(req)
