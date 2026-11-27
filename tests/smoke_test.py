"""Smoke test (run from the repo root): random demo patient -> scanner -> server API.
Nothing touches your real data: all output goes to temp folders and a temp port."""
import json, os, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path
HV = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HV / 'app'))
import demo  # noqa: E402

# 1) generator + scanner
with tempfile.TemporaryDirectory() as tmp:
    files, out = Path(tmp) / 'files', Path(tmp) / 'out'
    info = demo.build(files)
    cfg = Path(tmp) / 'cfg.json'
    cfg.write_text(json.dumps({'root': str(files), 'name': info['name']}), encoding='utf-8')
    env = dict(os.environ, HV_DATA=str(out), HV_CFG=str(cfg))
    subprocess.run([sys.executable, str(HV / 'app' / 'scan.py'), '--no-ocr'], check=True, env=env)
    d = json.loads((out / 'data.json').read_text(encoding='utf-8'))
    keys = {l['key'] for l in d['labs']}
    assert len(d['files']) >= 13, len(d['files'])
    assert len(keys) >= 18, sorted(keys)
    assert len(d['labs']) >= 120, len(d['labs'])
    assert d['activity'] and d['costs'] and d['diagnoses'] and d['providers'], {k: bool(d[k]) for k in ('activity', 'costs', 'diagnoses', 'providers')}
    assert d['person']['name'] == info['name']
print('scanner OK:', len(d['labs']), 'labs,', len(keys), 'markers,', len(d['diagnoses']), 'diagnoses,', len(d['costs']), 'invoices')

# 2) server: no token -> locked; demo session -> demo data only
port = '8797'
env = dict(os.environ, HV_PORT=port, HV_PIN_FILE=str(Path(tempfile.gettempdir()) / 'hv-test-pin.json'))
srv = subprocess.Popen([sys.executable, str(HV / 'app' / 'server.py'), '--no-scan'], env=env)
try:
    base = 'http://127.0.0.1:' + port
    for _ in range(40):
        try:
            urllib.request.urlopen(base + '/api/hello', timeout=1); break
        except Exception:
            time.sleep(.25)
    try:
        urllib.request.urlopen(base + '/api/data', timeout=3); raise SystemExit('FAIL: data readable without token')
    except urllib.error.HTTPError as e:
        assert e.code == 401
    req = urllib.request.Request(base + '/api/demo', data=b'{}', headers={'Content-Type': 'application/json'}, method='POST')
    tok = json.loads(urllib.request.urlopen(req, timeout=240).read())['token']
    r = urllib.request.Request(base + '/api/data', headers={'X-HV-Token': tok})
    dd = json.loads(urllib.request.urlopen(r, timeout=10).read())
    assert len(dd['labs']) >= 120 and dd['person']['name']
    print('server demo session OK:', dd['person']['name'])
finally:
    srv.terminate()
