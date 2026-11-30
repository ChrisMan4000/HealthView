"""Local-model routes: status, start, and the streamed chat."""
from __future__ import annotations
from typing import Any, cast
import json
import logging

import llm
from hvscan.common import DATA_DIR
from .base import BaseHandler, Req
from .state import DEMO_DATA

log = logging.getLogger('healthview')


class ChatRoutes(BaseHandler):
    def _get_llm_status(self, req: Req) -> None:
        self._send(200, llm.status())

    def _post_llm_start(self, req: Req) -> None:  # first click in the chat box: start LM Studio + gemma4
        self._ok(state=llm.start())

    def _post_chat(self, req: Req) -> None:
        self._chat(req.body)

    def _chat(self, b: dict[str, Any]) -> None:
        if llm.status().get('state') != 'ready':
            return self._err(409, 'model not ready')
        data_dir = DEMO_DATA if self._demo else DATA_DIR
        self.send_response(200)
        self.send_header('Content-Type', 'text/event-stream; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Connection', 'close')
        self.end_headers()

        def send_chunk(t: str) -> None:
            self.wfile.write(('data: ' + json.dumps({'t': t}, ensure_ascii=False) + '\n\n').encode('utf-8'))
            self.wfile.flush()
        try:
            msgs = b.get('messages')
            llm.stream_chat(data_dir / 'data.json', cast('list[dict[str, str]]', msgs if isinstance(msgs, list) else []), send_chunk)   # odd entries are skipped inside
            self.wfile.write(b'data: [DONE]\n\n')
        except (BrokenPipeError, ConnectionError):
            pass
        except Exception as e:  # noqa: BLE001
            log.warning('chat stream failed: %s', e)
            try:
                self.wfile.write(('data: ' + json.dumps({'err': str(e)[:200]}) + '\n\n').encode('utf-8'))
            except OSError:
                pass
        self.close_connection = True
