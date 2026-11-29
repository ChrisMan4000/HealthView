"""HealthView local server (127.0.0.1 only, port 8790).

- Serves the dashboard page.
- Health data is only sent after the 4-digit PIN was entered (PIN stored as a salted PBKDF2 hash
  in HealthView\\healthview-pin.json; nobody, not even this script, can read the PIN back).
- Wrong PIN: short lock-outs that grow (5 tries -> 30 s, then longer).
- Source files are only served by id from the scan index (no free paths).
- A rescan runs at server start and whenever the launcher or the RESCAN button asks.
- Stops by itself after 3 hours without any request.
"""
import hashlib
import atexit
import hmac
import json
import mimetypes
import re
import os
import secrets
import shutil
import subprocess
import tempfile
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
_LIBS = HERE.parent / 'libs'          # optional extra packages (e.g. reportlab for the demo) kept inside the app folder
if _LIBS.is_dir():
    sys.path.append(str(_LIBS))
import scan  # noqa: E402
MEDCACHE = {}
import llm  # noqa: E402

HV = HERE.parent
WEB = HERE / 'web'
DATA = HV / 'data'
DEMO_DIR = HV / 'data-demo'          # random demo patient (never touches real data)
DEMO_DATA = DEMO_DIR / 'out'
PIN_FILE = Path(os.environ.get('HV_PIN_FILE') or (HV / 'healthview-pin.json'))  # env only used for testing
PORT = int(os.environ.get('HV_PORT', '8790'))
IDLE_EXIT = 3 * 3600
HB_GRACE = 150        # no heartbeat for this long = browser tab is gone -> stop
BYE_GRACE = 20        # tab said bye; wait (a reload sends bye too and may load slowly)
START_GRACE = 180     # nobody ever opened the page -> stop
TOKEN_TTL = 20 * 60

STATE = {'last': time.time(), 'tokens': {}, 'fails': 0, 'lock_until': 0.0, 'scan': None, 'demo': set(), 'demo_root': None, 'hb': 0.0, 'bye': 0.0, 'started': time.time()}
LOCK = threading.Lock()
DEMO_LOCK = threading.Lock()
STATIC = {'/': 'index.html', '/index.html': 'index.html', '/hv.css': 'hv.css', '/hv.js': 'hv.js',
          '/knowledge.js': 'knowledge.js', '/i18n.js': 'i18n.js', '/knowledge-de.js': 'knowledge-de.js', '/knowledge-dx.js': 'knowledge-dx.js', '/i18n-de.js': 'i18n-de.js', '/hv-avatar.js': 'hv-avatar.js', '/hv-avatar3d.js': 'hv-avatar3d.js', '/hv-body.glb': 'hv-body.glb', '/icon.png': 'icon.png', '/avatar-bg.jpg': 'avatar-bg.jpg', '/avatar-shell.jpg': 'avatar-shell.jpg', '/avatar-bone.jpg': 'avatar-bone.jpg', '/avatar-org.jpg': 'avatar-org.jpg', '/favicon.ico': 'icon.png'}


def pin_hash(pin, salt, n=240000):
    return hashlib.pbkdf2_hmac('sha256', pin.encode(), bytes.fromhex(salt), n).hex()


def pin_set():
    return PIN_FILE.exists()


def run_scan():
    with LOCK:
        t = STATE['scan']
        if t and t.is_alive():
            return False
        t = threading.Thread(target=_scan_job, daemon=True)
        STATE['scan'] = t
        t.start()
        return True


def _scan_job():
    try:
        scan.main()
    except Exception as e:  # noqa: BLE001
        scan.status('error', '%s: %s' % (type(e).__name__, e))


def file_index(DD=None):
    try:
        d = json.loads(((DD or DATA) / 'data.json').read_text(encoding='utf-8'))
    except Exception:
        return {}, None
    return {f['id']: f for f in d.get('files', [])}, (d.get('roots') or ([d['root']] if d.get('root') else []))


def browse_folder():
    """Open the Windows folder picker. Returns {'path': ...} or {'path': ''} when cancelled."""
    if os.name != 'nt':
        return {'path': '', 'error': 'type the folder path instead'}
    ps = ("[Console]::OutputEncoding=[Text.Encoding]::UTF8; Add-Type -AssemblyName System.Windows.Forms; "
          "$o=New-Object System.Windows.Forms.Form; $o.TopMost=$true; "
          "$d=New-Object System.Windows.Forms.FolderBrowserDialog; $d.Description='Choose a folder with your health files'; $d.ShowNewFolderButton=$false; "
          "if($d.ShowDialog($o) -eq 'OK'){[Console]::Out.Write($d.SelectedPath)}")
    try:
        r = subprocess.run(['powershell', '-NoProfile', '-STA', '-WindowStyle', 'Hidden', '-Command', ps], capture_output=True, text=True,
                           encoding='utf-8', errors='replace', timeout=300, creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        return {'path': (r.stdout or '').strip()}
    except Exception as e:
        return {'path': '', 'error': str(e)[:120]}


def _drop_demo_root():
    r = STATE.get('demo_root')
    if r:
        shutil.rmtree(r, ignore_errors=True)
        STATE['demo_root'] = None


atexit.register(_drop_demo_root)


def build_demo():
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
        cfg.write_text(json.dumps({'root': root, 'name': info['name']}), encoding='utf-8')
        env = dict(os.environ, HV_DATA=str(DEMO_DATA), HV_CFG=str(cfg))
        flags = getattr(subprocess, 'CREATE_NO_WINDOW', 0)
        r = subprocess.run([sys.executable, str(HERE / 'scan.py'), '--no-ocr'], env=env, cwd=str(HERE),
                           stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, timeout=240, creationflags=flags)
        if r.returncode != 0 or not (DEMO_DATA / 'data.json').exists():
            raise RuntimeError('demo scan failed: ' + (r.stderr or b'').decode('utf-8', 'ignore')[-200:])
        return info


class H(BaseHTTPRequestHandler):
    server_version = 'HealthView'
    _demo = False
    sys_version = ''

    def log_message(self, *a):
        pass

    # ---- helpers
    def _ok_host(self):
        host = (self.headers.get('Host') or '').split(':')[0]
        return host in ('127.0.0.1', 'localhost')

    def _send(self, code, body, ctype='application/json; charset=utf-8', extra=None):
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

    def _token_ok(self):
        tok = self.headers.get('X-HV-Token') or ''
        now = time.time()
        with LOCK:
            for k in [k for k, v in STATE['tokens'].items() if v < now]:
                del STATE['tokens'][k]
                STATE['demo'].discard(k)
            if tok and tok in STATE['tokens']:
                STATE['tokens'][tok] = now + TOKEN_TTL
                self._demo = tok in STATE['demo']
                return True
        return False

    def _body(self):
        n = min(int(self.headers.get('Content-Length') or 0), 65536)
        try:
            return json.loads(self.rfile.read(n) or b'{}')
        except ValueError:
            return {}

    # ---- routes
    def do_GET(self):
        STATE['last'] = time.time()
        if not self._ok_host():
            return self._send(403, {'error': 'bad host'})
        u = urlparse(self.path)
        vend = None
        if u.path.startswith('/vendor/three/') and u.path.endswith('.js'):
            q = (WEB / u.path.lstrip('/')).resolve()
            if (WEB / 'vendor' / 'three').resolve() in q.parents and q.is_file():
                vend = q
        if u.path in STATIC or vend:
            p = vend or (WEB / STATIC[u.path])
            if not p.exists():
                return self._send(404, {'error': 'missing'})
            ct = 'text/javascript' if p.suffix == '.js' else (mimetypes.guess_type(p.name)[0] or 'application/octet-stream')
            if ct.startswith('text/') or ct.endswith('javascript'):
                ct += '; charset=utf-8'
            csp = ("default-src 'self'; img-src 'self' blob: data:; frame-src 'self' blob:; object-src 'none'; "
                   "base-uri 'none'; form-action 'none'; connect-src 'self'; style-src 'self' 'unsafe-inline'")
            return self._send(200, p.read_bytes(), ct, {'Content-Security-Policy': csp})
        if u.path == '/api/hello':
            return self._send(200, {'pin_set': pin_set(), 'locked_for': max(0, int(STATE['lock_until'] - time.time())), 'started': int(STATE['started'])})
        if u.path == '/api/hb':  # page heartbeat (tab open)
            STATE['hb'] = time.time()
            return self._send(200, {'ok': True})
        if u.path == '/api/kick':  # launcher: start a rescan (no data returned)
            return self._send(200, {'started': run_scan()})
        if not self._token_ok():
            return self._send(401, {'error': 'locked'})
        DD = DEMO_DATA if self._demo else DATA
        if u.path == '/api/llm/status':
            return self._send(200, llm.status())
        if u.path == '/api/status':
            st = scan.load_json(DD / 'status.json', {})
            st['running'] = bool(STATE['scan'] and STATE['scan'].is_alive()) and not self._demo
            return self._send(200, st)
        if u.path == '/api/data':
            p = DD / 'data.json'
            return self._send(200, p.read_bytes() if p.exists() else b'{}')
        if u.path == '/api/medline':
            # Live info: sends ONLY the public ICD-10 code to MedlinePlus (US gov). No name, no data.
            code = re.sub(r'[^A-Za-z0-9.]', '', (parse_qs(u.query).get('code') or [''])[0])[:8]
            if not code:
                return self._send(400, {'error': 'no code'})
            if code in MEDCACHE:
                return self._send(200, MEDCACHE[code])
            try:
                import urllib.request
                url = ('https://connect.medlineplus.gov/service?mainSearchCriteria.v.cs=2.16.840.1.113883.6.90'
                       '&mainSearchCriteria.v.c=' + code + '&knowledgeResponseType=application/json')
                with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'HealthView-local'}), timeout=8) as r:
                    j = json.loads(r.read().decode('utf-8', 'replace'))
                out = []
                for e in (j.get('feed', {}).get('entry') or [])[:3]:
                    t = (e.get('title') or {}).get('_value', '')
                    sm = re.sub(r'<[^>]+>', ' ', (e.get('summary') or {}).get('_value', ''))
                    sm = re.sub(r'\s+', ' ', sm).strip()
                    lk = ((e.get('link') or [{}])[0]).get('href', '')
                    if t:
                        out.append({'title': t, 'summary': sm[:1400], 'url': lk})
                MEDCACHE[code] = {'items': out, 'source': 'MedlinePlus (U.S. National Library of Medicine)'}
                return self._send(200, MEDCACHE[code])
            except Exception as ex:
                return self._send(200, {'items': [], 'error': 'offline or blocked: ' + str(ex)[:120]})
        if u.path == '/api/texts':
            p = DD / 'texts.json'
            return self._send(200, p.read_bytes() if p.exists() else b'{}')
        if u.path == '/api/file':
            fid = (parse_qs(u.query).get('id') or [''])[0]
            idx, roots = file_index(DD)
            f = idx.get(fid)
            if not f or not roots:
                return self._send(404, {'error': 'not found'})
            pi = (parse_qs(u.query).get('pv') or [''])[0]
            if f.get('ext') == 'dicom' and pi.isdigit() and int(pi) < len(f.get('previews') or []):
                p = (HV / f['previews'][int(pi)]['png']).resolve()
                if (DD / 'dicom').resolve() in p.parents and p.is_file():
                    return self._send(200, p.read_bytes(), 'image/png', {'Content-Disposition': 'inline'})
                return self._send(404, {'error': 'not found'})
            if f.get('phys'):
                p = (HV / f['phys']).resolve()
                ok = (DD / 'zipx').resolve() in p.parents
            else:
                rel_, ri = f['rel'], 0
                mm = re.match(r'@(\d+)/(.*)', rel_, re.S)
                if mm:
                    ri, rel_ = int(mm.group(1)), mm.group(2)
                if ri >= len(roots):
                    return self._send(404, {'error': 'not found'})
                root = roots[ri]
                p = (Path(root) / rel_).resolve()
                ok = Path(root).resolve() in p.parents
            if not ok or not p.is_file():
                return self._send(404, {'error': 'not found'})
            ct = mimetypes.guess_type(p.name)[0] or 'application/octet-stream'
            if p.suffix.lower() in ('.heic', '.heif'):
                ct = 'image/heic'
            return self._send(200, p.read_bytes(), ct, {'Content-Disposition': 'inline'})
        return self._send(404, {'error': 'unknown'})

    do_HEAD = do_GET

    def do_POST(self):
        STATE['last'] = time.time()
        if not self._ok_host():
            return self._send(403, {'error': 'bad host'})
        origin = self.headers.get('Origin')
        if origin and origin not in ('http://127.0.0.1:%d' % PORT, 'http://localhost:%d' % PORT):
            return self._send(403, {'error': 'bad origin'})
        u = urlparse(self.path)
        b = self._body()
        pin = str(b.get('pin') or '')
        if u.path == '/api/bye':  # page closed (sendBeacon)
            STATE['bye'] = time.time()
            return self._send(200, {'ok': True})
        if u.path == '/api/setpin':
            if pin_set():
                return self._send(409, {'error': 'PIN already set'})
            if not (len(pin) == 4 and pin.isdigit()):
                return self._send(400, {'error': 'PIN must be 4 digits'})
            salt = secrets.token_hex(16)
            PIN_FILE.write_text(json.dumps({'salt': salt, 'n': 240000, 'hash': pin_hash(pin, salt)}), encoding='utf-8')
            return self._unlock_ok()
        if u.path == '/api/unlock':
            now = time.time()
            if now < STATE['lock_until']:
                return self._send(429, {'error': 'wait', 'locked_for': int(STATE['lock_until'] - now) + 1})
            try:
                cfg = json.loads(PIN_FILE.read_text(encoding='utf-8'))
            except Exception:
                return self._send(409, {'error': 'no PIN yet'})
            if len(pin) == 4 and pin.isdigit() and hmac.compare_digest(pin_hash(pin, cfg['salt'], cfg.get('n', 240000)), cfg['hash']):
                STATE['fails'] = 0
                return self._unlock_ok()
            STATE['fails'] += 1
            if STATE['fails'] >= 5:
                STATE['lock_until'] = now + min(900, 30 * 2 ** (STATE['fails'] - 5))
            time.sleep(0.6)
            return self._send(403, {'error': 'wrong PIN', 'tries_left': max(0, 5 - STATE['fails']),
                                    'locked_for': max(0, int(STATE['lock_until'] - now))})
        if u.path == '/api/demo':  # random demo patient, needs no PIN, shows no real data
            try:
                info = build_demo()
            except Exception as e:  # noqa: BLE001
                return self._send(500, {'error': str(e)[:300]})
            tok = secrets.token_urlsafe(32)
            with LOCK:
                STATE['tokens'][tok] = time.time() + TOKEN_TTL
                STATE['demo'].add(tok)
            return self._send(200, {'token': tok, 'demo': True, 'name': info['name']})
        if not self._token_ok():
            return self._send(401, {'error': 'locked'})
        if self._demo and u.path in ('/api/rescan', '/api/settings', '/api/folders', '/api/browse'):
            return self._send(200, {'ok': True, 'started': False, 'demo': True})
        if self._demo and u.path == '/api/changepin':
            return self._send(403, {'error': 'not available in demo'})
        if u.path == '/api/llm/start':  # first click in the chat box: start LM Studio + gemma4
            return self._send(200, {'state': llm.start()})
        if u.path == '/api/chat':
            return self._chat(b)
        if u.path == '/api/rescan':
            return self._send(200, {'started': run_scan()})
        if u.path == '/api/lock':
            with LOCK:
                STATE['tokens'].pop(self.headers.get('X-HV-Token') or '', None)
                STATE['demo'].discard(self.headers.get('X-HV-Token') or '')
            return self._send(200, {'ok': True})
        if u.path == '/api/browse':  # native Windows folder picker (opens on this PC)
            return self._send(200, browse_folder())
        if u.path == '/api/folders':
            raw = b.get('roots')
            if not isinstance(raw, list) or not 1 <= len(raw) <= 12:
                return self._send(400, {'error': 'need 1 to 12 folders'})
            out = []
            for r in raw:
                p = Path(str(r).strip().strip('"'))
                if not p.is_dir():
                    return self._send(400, {'error': 'folder not found: ' + str(r)[:120]})
                rp = str(p.resolve())
                if rp not in out:
                    out.append(rp)
            cfg = scan.load_json(scan.CFG_FILE, {})
            cfg['roots'] = out
            cfg['root'] = out[0]
            scan.CFG_FILE.write_text(json.dumps(cfg, indent=2, ensure_ascii=False), encoding='utf-8')
            run_scan()
            return self._send(200, {'ok': True})
        if u.path == '/api/settings':
            cfg = scan.load_json(scan.CFG_FILE, {})
            name = str(b.get('name') or '').strip()[:60]
            bg = str(b.get('blood_group') or '').strip().upper().replace('O', '0')
            if bg not in ('', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', '0+', '0-'):
                return self._send(400, {'error': 'unknown blood group'})
            cfg['name'] = name
            cfg['blood_group'] = bg
            zp = str(b.get('zip_password') or '').strip()
            if zp:
                cfg['zip_passwords'] = list(dict.fromkeys((cfg.get('zip_passwords') or []) + [zp[:200]]))
            try:
                w = float(str(b.get('weight_kg') or '').replace(',', '.') or 0)
            except ValueError:
                return self._send(400, {'error': 'weight must be a number'})
            if w:
                if not 30 <= w <= 300:
                    return self._send(400, {'error': 'weight looks wrong'})
                if w != cfg.get('weight_kg'):
                    cfg['weight_kg'] = w
                    cfg['weight_date'] = time.strftime('%Y-%m-%d')
            scan.CFG_FILE.write_text(json.dumps(cfg, indent=2, ensure_ascii=False), encoding='utf-8')
            run_scan()
            return self._send(200, {'ok': True})
        if u.path == '/api/changepin':
            new = str(b.get('new') or '')
            try:
                cfg = json.loads(PIN_FILE.read_text(encoding='utf-8'))
            except Exception:
                return self._send(409, {'error': 'no PIN'})
            if not hmac.compare_digest(pin_hash(pin, cfg['salt'], cfg.get('n', 240000)), cfg['hash']):
                return self._send(403, {'error': 'old PIN wrong'})
            if not (len(new) == 4 and new.isdigit()):
                return self._send(400, {'error': 'PIN must be 4 digits'})
            salt = secrets.token_hex(16)
            PIN_FILE.write_text(json.dumps({'salt': salt, 'n': 240000, 'hash': pin_hash(new, salt)}), encoding='utf-8')
            return self._send(200, {'ok': True})
        return self._send(404, {'error': 'unknown'})

    def _chat(self, b):
        if llm.status().get('state') != 'ready':
            return self._send(409, {'error': 'model not ready'})
        DD = DEMO_DATA if self._demo else DATA
        self.send_response(200)
        self.send_header('Content-Type', 'text/event-stream; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Connection', 'close')
        self.end_headers()

        def w(t):
            self.wfile.write(('data: ' + json.dumps({'t': t}, ensure_ascii=False) + '\n\n').encode('utf-8'))
            self.wfile.flush()
        try:
            llm.stream_chat(DD / 'data.json', b.get('messages'), w)
            self.wfile.write(b'data: [DONE]\n\n')
        except (BrokenPipeError, ConnectionError):
            pass
        except Exception as e:  # noqa: BLE001
            try:
                self.wfile.write(('data: ' + json.dumps({'err': str(e)[:200]}) + '\n\n').encode('utf-8'))
            except Exception:
                pass
        self.close_connection = True

    def _unlock_ok(self):
        tok = secrets.token_urlsafe(32)
        with LOCK:
            STATE['tokens'][tok] = time.time() + TOKEN_TTL
        return self._send(200, {'token': tok})


def idle_watch(srv):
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


def main():
    DATA.mkdir(exist_ok=True)
    srv = ThreadingHTTPServer(('127.0.0.1', PORT), H)
    srv.daemon_threads = True
    threading.Thread(target=idle_watch, args=(srv,), daemon=True).start()
    if '--no-scan' not in sys.argv:
        run_scan()
    try:
        srv.serve_forever()
    finally:
        llm.stop()  # unload the model / stop LM Studio server only if HealthView started them


if __name__ == '__main__':
    main()
