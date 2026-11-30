"""HealthView server: static files, request checks, PIN flow, token handling (no real data is read or written)."""
import http.client
import json
import os
import socket
import tempfile
import threading
import time
import unittest
from unittest import mock
from http.server import ThreadingHTTPServer

import _setup  # noqa: F401

# The server reads these at import time: use a throw-away PIN file and a free port.
_tmp = tempfile.mkdtemp(prefix='hv-test-')
os.environ['HV_PIN_FILE'] = os.path.join(_tmp, 'pin.json')
os.environ['HV_DATA'] = os.path.join(_tmp, 'data')      # never the real data folder
with socket.socket() as _s:
    _s.bind(('127.0.0.1', 0))
    os.environ['HV_PORT'] = str(_s.getsockname()[1])

os.environ['HV_CFG'] = os.path.join(_tmp, 'config.json')

# hvscan.common reads HV_DATA / HV_CFG once at import and other test files may have imported it first: re-read them now.
import importlib  # noqa: E402
from hvscan import common as _common  # noqa: E402
importlib.reload(_common)

import server  # noqa: E402
from hvserver import auth, routes_session, routes_static, state  # noqa: E402


class ServerCase(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.srv = ThreadingHTTPServer(('127.0.0.1', server.PORT), server.Handler)
        cls.srv.daemon_threads = True
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()
        cls.host = '127.0.0.1:%d' % server.PORT

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()
        cls.srv.server_close()

    def setUp(self):
        if os.path.exists(state.PIN_FILE):
            os.remove(state.PIN_FILE)
        state.STATE['tokens'].clear()
        state.STATE['demo'].clear()
        state.STATE['fails'] = 0
        state.STATE['lock_until'] = 0.0

    def call(self, method, path, body=None, headers=None, raw=None):
        h = {'Host': self.host}
        h.update(headers or {})
        c = http.client.HTTPConnection('127.0.0.1', server.PORT, timeout=10)
        data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
        c.request(method, path, body=data, headers=h)
        r = c.getresponse()
        payload = r.read()
        c.close()
        try:
            return r.status, json.loads(payload), r
        except ValueError:
            return r.status, payload, r

    def make_token(self, pin='1234'):
        code, out, _ = self.call('POST', '/api/setpin', {'pin': pin})
        self.assertEqual(code, 200)
        return out['token']


class StaticFileTests(unittest.TestCase):
    def test_only_files_directly_inside_web_with_allowed_extensions(self):
        self.assertEqual(routes_static.static_file('/').name, 'index.html')
        self.assertEqual(routes_static.static_file('/hv-core.js').name, 'hv-core.js')
        self.assertEqual(routes_static.static_file('/favicon.ico').name, 'icon.png')

    def test_everything_else_is_refused(self):
        for bad in ('/server.py', '/hv-core.js.bak', '/../app/server.py', '/vendor/three/x.js', '/nope.js', '/a\\b.js', ''):
            self.assertIsNone(routes_static.static_file(bad), bad)


class PinHashTests(unittest.TestCase):
    def test_pin_hash_is_stable_and_salted(self):
        a = auth.pin_hash('1234', 'aa' * 16, 1000)
        self.assertEqual(a, auth.pin_hash('1234', 'aa' * 16, 1000))
        self.assertNotEqual(a, auth.pin_hash('1234', 'bb' * 16, 1000))
        self.assertNotEqual(a, auth.pin_hash('1235', 'aa' * 16, 1000))
        self.assertEqual(len(a), 64)


class RequestCheckTests(ServerCase):
    def test_index_page_and_security_headers(self):
        code, body, r = self.call('GET', '/')
        self.assertEqual(code, 200)
        self.assertIn(b'<html', body.lower())
        self.assertIn("default-src 'self'", r.getheader('Content-Security-Policy'))
        self.assertEqual(r.getheader('X-Content-Type-Options'), 'nosniff')

    def test_server_uses_the_test_data_folder(self):
        self.assertEqual(str(_common.DATA_DIR), os.environ['HV_DATA'])

    def test_wrong_host_is_refused(self):
        self.assertEqual(self.call('GET', '/', headers={'Host': 'evil.example'})[0], 403)
        self.assertEqual(self.call('POST', '/api/bye', {}, headers={'Host': 'evil.example'})[0], 403)

    def test_foreign_origin_is_refused_on_post(self):
        self.assertEqual(self.call('POST', '/api/bye', {}, headers={'Origin': 'http://evil.example'})[0], 403)
        self.assertEqual(self.call('POST', '/api/bye', {}, headers={'Origin': 'http://' + self.host})[0], 200)

    def test_malformed_json_body_is_a_400_not_an_empty_request(self):
        self.assertEqual(self.call('POST', '/api/unlock', raw=b'nope!')[0], 400)
        self.assertEqual(self.call('POST', '/api/unlock', raw=b'[1, 2]')[0], 400)

    def test_empty_body_is_fine(self):
        self.assertEqual(self.call('POST', '/api/bye', raw=b'')[0], 200)

    def test_data_endpoints_need_a_token(self):
        for path in ('/api/data', '/api/texts', '/api/status', '/api/file?id=x', '/server.py'):
            self.assertEqual(self.call('GET', path)[0], 401, path)

    def test_kick_needs_the_launcher_secret(self):
        started = []
        real = routes_session.start_scan
        routes_session.start_scan = lambda: started.append(1) or True      # never start a real scan from a test
        state.STATE['kick'] = 'launcher-secret'
        try:
            self.assertEqual(self.call('GET', '/api/kick')[0], 401)                              # GET is not a kick
            self.assertEqual(self.call('POST', '/api/kick', {})[0], 403)                         # no secret
            self.assertEqual(self.call('POST', '/api/kick', {}, headers={'X-HV-Kick': 'guess'})[0], 403)
            self.assertEqual(started, [])
            code, out, _ = self.call('POST', '/api/kick', {}, headers={'X-HV-Kick': 'launcher-secret'})
        finally:
            routes_session.start_scan = real
            state.STATE['kick'] = ''
        self.assertEqual((code, out, started), (200, {'ok': True, 'started': True}, [1]))

    def test_kick_is_refused_when_no_secret_exists(self):
        state.STATE['kick'] = ''
        self.assertEqual(self.call('POST', '/api/kick', {}, headers={'X-HV-Kick': ''})[0], 403)

class PinFlowTests(ServerCase):
    def test_full_pin_flow(self):
        self.assertFalse(self.call('GET', '/api/hello')[1]['pin_set'])
        self.assertEqual(self.call('POST', '/api/unlock', {'pin': '1234'})[0], 409)       # no PIN yet (a missing file is quiet; a damaged one is a 500)
        self.assertEqual(self.call('POST', '/api/setpin', {'pin': '12'})[0], 400)         # must be 4 digits
        self.assertEqual(self.call('POST', '/api/setpin', {'pin': 'abcd'})[0], 400)
        code, out, _ = self.call('POST', '/api/setpin', {'pin': '1234'})
        self.assertEqual(code, 200)
        token = out['token']
        self.assertTrue(self.call('GET', '/api/hello')[1]['pin_set'])
        self.assertEqual(self.call('POST', '/api/setpin', {'pin': '9999'})[0], 409)       # cannot overwrite

        # the PIN itself is never stored
        with open(state.PIN_FILE, encoding='utf-8') as fh:
            stored = fh.read()
        self.assertNotIn('1234', json.loads(stored)['hash'])
        self.assertEqual(set(json.loads(stored)), {'salt', 'n', 'hash'})

        # token works, no token / wrong token does not
        self.assertEqual(self.call('GET', '/api/llm/status', headers={'X-HV-Token': token})[0], 200)
        self.assertEqual(self.call('GET', '/api/llm/status')[0], 401)
        self.assertEqual(self.call('GET', '/api/llm/status', headers={'X-HV-Token': 'wrong'})[0], 401)

        # wrong PIN: 403 and counted; right PIN: new token and counter reset
        code, out, _ = self.call('POST', '/api/unlock', {'pin': '0000'})
        self.assertEqual((code, out['tries_left']), (403, 4))
        code, out, _ = self.call('POST', '/api/unlock', {'pin': '1234'})
        self.assertEqual(code, 200)
        self.assertEqual(state.STATE['fails'], 0)

        # lock invalidates the token
        self.assertEqual(self.call('POST', '/api/lock', {}, headers={'X-HV-Token': token})[0], 200)
        self.assertEqual(self.call('GET', '/api/llm/status', headers={'X-HV-Token': token})[0], 401)

    def test_five_wrong_pins_lock_out(self):
        self.make_token('1234')
        state.STATE['fails'] = 4              # skip the 0.6 s delay of four real failures
        code, out, _ = self.call('POST', '/api/unlock', {'pin': '0000'})
        self.assertEqual(code, 403)
        self.assertGreater(out['locked_for'], 0)
        code, out, _ = self.call('POST', '/api/unlock', {'pin': '1234'})   # even the right PIN waits now
        self.assertEqual(code, 429)

    def test_change_pin(self):
        token = self.make_token('1234')
        h = {'X-HV-Token': token}
        self.assertEqual(self.call('POST', '/api/changepin', {'pin': '0000', 'new': '5678'}, headers=h)[0], 403)
        self.assertEqual(self.call('POST', '/api/changepin', {'pin': '1234', 'new': '56'}, headers=h)[0], 400)
        self.assertEqual(self.call('POST', '/api/changepin', {'pin': '1234', 'new': '5678'}, headers=h)[0], 200)
        self.assertEqual(self.call('POST', '/api/unlock', {'pin': '5678'})[0], 200)

    def test_change_pin_shares_the_unlock_lockout(self):
        token = self.make_token('1234')
        h = {'X-HV-Token': token}
        state.STATE['fails'] = 4
        code, out, _ = self.call('POST', '/api/changepin', {'pin': '0000', 'new': '5678'}, headers=h)
        self.assertEqual(code, 403)
        self.assertGreater(out['locked_for'], 0)
        # locked now: even the right old PIN is refused, and the PIN does not change
        self.assertEqual(self.call('POST', '/api/changepin', {'pin': '1234', 'new': '5678'}, headers=h)[0], 429)
        state.STATE['lock_until'] = 0.0
        self.assertEqual(self.call('POST', '/api/unlock', {'pin': '1234'})[0], 200)

    def test_expired_token_is_purged(self):
        token = self.make_token()
        state.STATE['tokens'][token] = time.time() - 1
        self.assertEqual(self.call('GET', '/api/llm/status', headers={'X-HV-Token': token})[0], 401)
        self.assertNotIn(token, state.STATE['tokens'])

    def test_token_use_extends_its_life(self):
        token = self.make_token()
        state.STATE['tokens'][token] = time.time() + 5
        self.call('GET', '/api/llm/status', headers={'X-HV-Token': token})
        self.assertGreater(state.STATE['tokens'][token], time.time() + state.TOKEN_TTL - 30)


class HandlerCrashTests(ServerCase):
    def test_a_bug_in_a_route_answers_500_json_and_the_server_keeps_running(self):
        def boom(self_, req):
            raise RuntimeError('boom')
        with mock.patch.object(server.Handler, '_get_hello', boom), self.assertLogs('healthview', level='ERROR'):
            code, out, _ = self.call('GET', '/api/hello')
        self.assertEqual(code, 500)
        self.assertEqual(out, {'ok': False, 'error': 'internal error: RuntimeError'})
        self.assertEqual(self.call('GET', '/api/hello')[0], 200)           # next request works

    def test_a_bug_in_a_post_route_is_also_caught(self):
        with mock.patch.object(server.Handler, '_post_unlock', lambda self_, req: 1 / 0), self.assertLogs('healthview', level='ERROR'):
            code, out, _ = self.call('POST', '/api/unlock', {'pin': '1234'})
        self.assertEqual((code, out), (500, {'ok': False, 'error': 'internal error: ZeroDivisionError'}))


class PinRaceTests(unittest.TestCase):
    def test_guesses_sent_at_once_are_counted_before_they_are_checked(self):
        cfg = {'salt': '00' * 16, 'hash': 'ff' * 32, 'n': 1000}
        hashed = []
        real_hash, real_sleep = auth.pin_hash, time.sleep
        gate = threading.Barrier(8)

        def slow_hash(pin, salt, n=240000):
            hashed.append(pin)
            real_sleep(0.05)               # a real PBKDF2 takes time: this is the window the race used
            return real_hash(pin, salt, n)

        results = []

        def guess(i):
            gate.wait()
            results.append(auth.check_pin_attempt('%04d' % i, cfg)[0])

        state.STATE['fails'] = 0
        state.STATE['lock_until'] = 0.0
        auth.pin_hash = slow_hash
        time.sleep = lambda s: None
        try:
            ts = [threading.Thread(target=guess, args=(i,)) for i in range(8)]
            [t.start() for t in ts]
            [t.join() for t in ts]
        finally:
            auth.pin_hash = real_hash
            time.sleep = real_sleep
            state.STATE['fails'] = 0
            state.STATE['lock_until'] = 0.0
        self.assertLessEqual(len(hashed), 5, 'more than 5 guesses were checked before the lock-out began')
        self.assertEqual(results.count(429), 8 - len(hashed))


class FileEndpointTests(ServerCase):
    """/api/file only serves files that the scan listed AND that sit inside a scanned folder."""

    def setUp(self):
        super().setUp()
        base = os.path.join(_tmp, 'files')
        os.makedirs(base, exist_ok=True)
        with open(os.path.join(base, 'report.txt'), 'w', encoding='utf-8') as fh:
            fh.write('hello report')
        with open(os.path.join(_tmp, 'secret.txt'), 'w', encoding='utf-8') as fh:
            fh.write('outside the scanned folder')
        os.makedirs(_common.DATA_DIR, exist_ok=True)
        files = [{'id': 'ok1', 'rel': '@0/report.txt', 'ext': 'txt', 'phys': ''},
                 {'id': 'esc1', 'rel': '@0/../secret.txt', 'ext': 'txt', 'phys': ''},
                 {'id': 'bad1', 'rel': '@7/report.txt', 'ext': 'txt', 'phys': ''},
                 {'id': 'gone1', 'rel': '@0/missing.txt', 'ext': 'txt', 'phys': ''}]
        with open(os.path.join(_common.DATA_DIR, 'data.json'), 'w', encoding='utf-8') as fh:
            json.dump({'roots': [base], 'root': base, 'files': files, 'labs': []}, fh)
        self.h = {'X-HV-Token': self.make_token()}

    def test_listed_file_inside_root_is_served(self):
        code, body, r = self.call('GET', '/api/file?id=ok1', headers=self.h)
        self.assertEqual((code, body), (200, b'hello report'))
        self.assertEqual(r.getheader('Content-Type'), 'text/plain')

    def test_unknown_missing_or_escaping_files_are_404(self):
        for fid in ('nope', 'gone1', 'bad1', 'esc1', ''):
            self.assertEqual(self.call('GET', '/api/file?id=' + fid, headers=self.h)[0], 404, fid)

    def test_file_needs_a_token(self):
        self.assertEqual(self.call('GET', '/api/file?id=ok1')[0], 401)

    def test_data_endpoint_returns_the_scan_for_a_valid_token(self):
        code, out, _ = self.call('GET', '/api/data', headers=self.h)
        self.assertEqual(code, 200)
        self.assertEqual(out['files'][0]['id'], 'ok1')


if __name__ == '__main__':
    unittest.main()
