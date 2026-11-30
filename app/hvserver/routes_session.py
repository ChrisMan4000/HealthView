"""Open and session routes: hello, heartbeat, bye, launcher kick, PIN set/unlock/change, lock."""
from __future__ import annotations
import hmac
import time

from .auth import PinFileError, check_pin_attempt, has_pin, issue_token, read_pin_file, revoke_token, set_first_pin, valid_pin, write_pin
from .base import BaseHandler, Req
from .jobs import start_scan
from .state import STATE


class SessionRoutes(BaseHandler):
    def _get_hello(self, req: Req) -> None:
        self._send(200, {'pin_set': has_pin(), 'locked_for': max(0, int(STATE['lock_until'] - time.time())), 'server_started': int(STATE['started'])})

    def _get_hb(self, req: Req) -> None:  # page heartbeat (tab open)
        STATE['hb'] = time.time()
        self._ok()

    def _post_kick(self, req: Req) -> None:
        # launcher: start a rescan. Needs the secret from KICK_FILE (no PIN token on that path)
        sent = (self.headers.get('X-HV-Kick') or '').encode('utf-8', 'replace')      # bytes: compare_digest raises TypeError on a non-ASCII str
        if not (STATE['kick'] and hmac.compare_digest(sent, STATE['kick'].encode('utf-8'))):
            return self._err(403, 'kick token wrong')
        self._ok(started=start_scan())

    def _post_bye(self, req: Req) -> None:  # page closed (sendBeacon)
        STATE['bye'] = time.time()
        self._ok()

    def _post_setpin(self, req: Req) -> None:
        pin = str(req.body.get('pin') or '')
        if has_pin():
            return self._err(409, 'PIN already set')
        if not valid_pin(pin):
            return self._err(400, 'PIN must be 4 digits')
        if not set_first_pin(pin):      # checked and written under one lock: two parallel first-time requests cannot both win
            return self._err(409, 'PIN already set')
        self._unlock_ok()

    def _post_unlock(self, req: Req) -> None:
        try:
            cfg = read_pin_file()
        except PinFileError as e:
            return self._err(500, 'PIN file damaged: delete healthview-pin.json to set a new PIN', detail=str(e)[:200])
        if cfg is None:
            return self._err(409, 'no PIN yet')
        pin = str(req.body.get('pin') or '')
        if not valid_pin(pin):      # can never be right: answer 400 and do not count it as a failed try
            return self._err(400, 'PIN must be 4 digits')
        bad = check_pin_attempt(pin, cfg)
        if bad:
            return self._err(bad[0], **bad[1])
        self._unlock_ok()

    def _post_lock(self, req: Req) -> None:
        revoke_token(self.headers.get('X-HV-Token') or '')
        self._ok()

    def _post_changepin(self, req: Req) -> None:
        try:
            cfg = read_pin_file()
        except PinFileError as e:
            return self._err(500, 'PIN file damaged: delete healthview-pin.json to set a new PIN', detail=str(e)[:200])
        if cfg is None:
            return self._err(409, 'no PIN')
        pin = str(req.body.get('pin') or '')
        if not valid_pin(pin):
            return self._err(400, 'PIN must be 4 digits')
        bad = check_pin_attempt(pin, cfg)
        if bad:
            return self._err(bad[0], **bad[1])
        new = str(req.body.get('new') or '')
        if not valid_pin(new):
            return self._err(400, 'PIN must be 4 digits')
        write_pin(new)
        self._ok()

    def _unlock_ok(self) -> None:
        return self._ok(token=issue_token())
