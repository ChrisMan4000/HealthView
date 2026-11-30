"""Settings and job routes: rescan, folder picker, folders, settings, demo patient."""
from __future__ import annotations

import logging

from hvscan.common import log_failure
from .auth import issue_token
from .base import BaseHandler, Req
from .config import ConfigError, apply_settings, update_cfg, checked_folders
from .folderpicker import browse_folder
from .jobs import build_demo, start_scan


log = logging.getLogger('healthview')


class AdminRoutes(BaseHandler):
    def _config_damaged(self, e: ConfigError) -> None:
        """The config file exists but cannot be used: nothing was written. A clear 500 instead of 'internal error: ConfigError'."""
        log.error('config file damaged, change not saved: %s', e)
        self._err(500, 'config damaged: fix or delete healthview-config.json', detail=str(e)[:300])

    def _post_demo(self, req: Req) -> None:  # random demo patient, needs no PIN, shows no real data
        try:
            info = build_demo()
        except Exception as e:  # noqa: BLE001
            log_failure('build_demo', e, logger=log)
            return self._err(500, str(e)[:300])
        self._ok(token=issue_token(demo=True), demo=True, name=info['name'])

    def _post_rescan(self, req: Req) -> None:
        self._ok(started=start_scan())

    def _post_browse(self, req: Req) -> None:  # native Windows folder picker (opens on this PC)
        r = browse_folder()
        if r.get('unsupported'):
            return self._err(501, r['error'], path='')
        if r.get('error'):
            return self._err(500, r['error'], path='')
        self._ok(**r)

    def _post_folders(self, req: Req) -> None:
        try:
            out = checked_folders(req.body.get('roots'))
        except ValueError as e:
            return self._err(400, str(e))
        try:
            update_cfg({'roots': out, 'root': out[0]})
        except ConfigError as e:
            return self._config_damaged(e)
        self._ok(started=start_scan())      # false = a scan was already running (it will not pick up the new folders until the next one)

    def _post_settings(self, req: Req) -> None:
        try:
            apply_settings(req.body)
        except ValueError as e:
            return self._err(400, str(e))
        except ConfigError as e:
            return self._config_damaged(e)
        self._ok(started=start_scan())
