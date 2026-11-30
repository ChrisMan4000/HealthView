"""HealthView chat helper: talks to a LOCAL LM Studio server (127.0.0.1 only; port 1234 unless HV_LMS_PORT says otherwise).

- start(): on first click of the chat box. Starts the LM Studio server if needed
  and loads a model (the one you chose in LM Studio, else a Gemma 4). Runs in a background thread; status() shows progress.
- stream_chat(): builds a data summary for the model and streams the answer.
- stop(): called when HealthView exits. Only undoes what HealthView started itself.
Nothing here ever talks to a non-local host.
"""
from __future__ import annotations
from typing import Any, Callable
import http.client
import logging
import json
import os
import shutil
import subprocess
import threading
import time
import urllib.request

from hvscan.common import log_failure
from datetime import date
from pathlib import Path
log = logging.getLogger('healthview.llm')

# What a call to LM Studio / the `lms` tool can plausibly raise: network and OS errors (URLError, timeouts, missing tool),
# a dropped HTTP connection, a reply that is not JSON, a hung or failing subprocess.
_CALL_ERRORS = (OSError, ValueError, http.client.HTTPException, subprocess.SubprocessError)
# ... and a JSON reply of an unexpected shape (missing key, list instead of dict, ...).
_SHAPE_ERRORS = (KeyError, TypeError, AttributeError)

LM_STUDIO_URL = 'http://127.0.0.1:%s' % os.environ.get('HV_LMS_PORT', '1234')
REQUESTED_MODEL = (os.environ.get('HV_LLM_MODEL') or '').strip()
PREFERRED_SIZE_TAG = (os.environ.get('HV_LLM_PREF') or '26b').lower()   # preferred size tag when several gemma4 exist
NO_CONSOLE_WINDOW = getattr(subprocess, 'CREATE_NO_WINDOW', 0)
HELPER_STATE: dict[str, Any] = {'state': 'idle', 'msg': '', 'model': None, 'we_server': False, 'we_model': None}
_STATE_LOCK = threading.Lock()   # guards every read and write of HELPER_STATE (worker thread, HTTP threads)


def _get(path: str, timeout: float = 4) -> dict[str, Any]:
    with urllib.request.urlopen(LM_STUDIO_URL + path, timeout=timeout) as r:
        return json.loads(r.read().decode('utf-8'))


def find_lms() -> str | None:
    p = os.environ.get('HV_LMS')
    if p and Path(p).is_file():
        return p
    w = shutil.which('lms')
    if w:
        return w
    for n in ('lms.exe', 'lms'):
        c = Path.home() / '.lmstudio' / 'bin' / n
        if c.is_file():
            return str(c)
    return None


def _run(args: list[str], timeout: float) -> subprocess.CompletedProcess[str]:
    lms = find_lms()
    if not lms:
        raise RuntimeError('LM Studio command line tool "lms" not found. Open LM Studio once, then try again.')
    return subprocess.run([lms] + args, capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=timeout,
                          creationflags=NO_CONSOLE_WINDOW, stdin=subprocess.DEVNULL)


def server_up() -> bool:
    try:
        _get('/v1/models', 2)
        return True
    except _CALL_ERRORS as _err:
        log_failure('server_up', _err, logger=log)
        return False


def _models() -> list[dict[str, Any]]:
    try:
        return _get('/api/v0/models', 6).get('data') or []
    except (*_CALL_ERRORS, *_SHAPE_ERRORS) as _err:
        log_failure('_models', _err, logger=log)
        try:
            return [{'id': m['id'], 'state': 'unknown', 'type': 'llm'} for m in _get('/v1/models', 4).get('data') or []]
        except (*_CALL_ERRORS, *_SHAPE_ERRORS) as _err:
            log_failure('_models', _err, logger=log)
            return []


def _is_gemma(m: dict[str, Any]) -> bool:
    i = (m.get('id') or '').lower()
    return m.get('type', 'llm') in ('llm', 'vlm') and ('gemma-4' in i or 'gemma4' in i or m.get('arch') == 'gemma4')


def _is_chat(m: dict[str, Any]) -> bool:
    return m.get('type', 'llm') in ('llm', 'vlm')


def loaded_model(models: list[dict[str, Any]]) -> dict[str, Any] | None:
    for m in models:
        if _is_chat(m) and m.get('state') == 'loaded':
            return m
    return None


def pick_model(models: list[dict[str, Any]]) -> dict[str, Any] | None:
    """HV_LLM_MODEL if set, else the model you have loaded in LM Studio (any model),
    else a Gemma 4 (preferred size), else the first chat model LM Studio has."""
    chat = [m for m in models if _is_chat(m)]
    if REQUESTED_MODEL:
        w = [m for m in models if m.get('id') == REQUESTED_MODEL]
        if w:
            return w[0]
    m = loaded_model(models)
    if m:
        return m
    g = [m for m in chat if _is_gemma(m)]
    for m in g:
        if PREFERRED_SIZE_TAG in m['id'].lower():
            return m
    if g:
        return g[0]
    return chat[0] if chat else None


def _snapshot() -> dict[str, Any]:
    with _STATE_LOCK:
        return dict(HELPER_STATE)


def _state_get(key: str) -> Any:
    with _STATE_LOCK:
        return HELPER_STATE.get(key)


def _claim_start() -> str | None:
    """Atomically move idle -> starting. Returns the current state when a start is already under way, else None."""
    with _STATE_LOCK:
        if HELPER_STATE['state'] in ('starting', 'ready'):
            return str(HELPER_STATE['state'])
        HELPER_STATE['state'] = 'starting'
    return None


def status() -> dict[str, Any]:
    s = _snapshot()
    s.pop('we_server', None)
    s.pop('we_model', None)
    return s


def _state_update(**kw: Any) -> None:
    with _STATE_LOCK:
        HELPER_STATE.update(kw)


def _lms_keys() -> list[dict[str, Any]]:
    """Models as `lms ls` knows them: [{key, name, chat}]. The key is what `lms load` needs;
    it can differ from the id the REST API shows (that was the "model key not found" error)."""
    out = []
    try:
        r = _run(['ls', '--json'], 30)
        for m in json.loads(r.stdout or '[]'):
            t = (m.get('type') or 'llm').lower()
            k = m.get('modelKey') or m.get('path') or m.get('identifier')
            if k:
                out.append({'key': k, 'name': (m.get('displayName') or '') , 'chat': t in ('llm', 'vlm')})
    except (RuntimeError, *_CALL_ERRORS, *_SHAPE_ERRORS) as _err:      # RuntimeError: `lms` not found
        log_failure('_lms_keys', _err, logger=log)
    return out


def _keys_for(api_id: str | None, keys: list[dict[str, Any]]) -> list[str]:
    """All `lms load` keys that may belong to an API model id (exact first, then close matches)."""
    i = (api_id or '').lower()
    ex = [k['key'] for k in keys if k['key'].lower() == i]
    nr = [k['key'] for k in keys if k['key'].lower() != i and i and (i in k['key'].lower() or k['key'].lower().split('/')[-1] == i
                                                                  or (k['name'] and k['name'].lower() == i))]
    return ex + nr


def _try_load(api_id: str, keys: list[dict[str, Any]]) -> str | None:
    """Try the id, then matching `lms ls` keys. Returns the loaded model id or None."""
    tried = []
    for k in [api_id] + _keys_for(api_id, keys):
        if k in tried:
            continue
        tried.append(k)
        r = _run(['load', k, '-y'], 600)
        cur = loaded_model(_models())
        if cur:
            _state_update(we_model=cur['id'])
            return cur['id']
        if r.returncode == 0:
            _state_update(we_model=k)
            return api_id
    return None


def _worker() -> None:
    try:
        _state_update(state='starting', msg='STARTING LM STUDIO SERVER...')
        if not server_up():
            r = _run(['server', 'start'], 90)
            if r.returncode == 0:       # only a start that worked is ours to stop; a failed one may have left someone else's server
                _state_update(we_server=True)
            t0 = time.time()
            while not server_up() and time.time() - t0 < 60:
                time.sleep(1)
            if not server_up():
                raise RuntimeError('LM Studio server did not start. %s' % (r.stderr or r.stdout or '')[:200])
        models = _models()
        m = pick_model(models)
        if m and m.get('state') == 'loaded':      # a model is already loaded in LM Studio: just use it
            _state_update(state='ready', msg='READY // %s' % m['id'], model=m['id'])
            return
        keys = _lms_keys()
        # candidates: picked model first, then every other chat model (API list, then `lms ls` list)
        cand = [m['id']] if m else []
        cand += [x['id'] for x in models if _is_chat(x) and x['id'] not in cand]
        known = set(cand) | {k for c in cand for k in _keys_for(c, keys)}
        cand += [k['key'] for k in keys if k['chat'] and k['key'] not in known]
        if not cand:
            raise RuntimeError('No chat model found in LM Studio. Download one there first (for example Gemma 4).')
        errs = []
        for c in cand[:6]:
            _state_update(msg='LOADING %s (CAN TAKE A MINUTE)...' % c.upper())
            got = _try_load(c, keys)
            if got:
                _state_update(state='ready', msg='READY // %s' % got, model=got)
                return
            errs.append(c)
        raise RuntimeError('Could not load any model (%s). Load one in LM Studio, then click again.' % ', '.join(errs)[:200])
    except Exception as e:  # noqa: BLE001 - intentionally broad: this is a thread's top level; whatever went wrong is shown in the chat box
        log_failure('worker', e, logger=log)
        _state_update(state='error', msg=str(e)[:300])


def start() -> str:
    busy = _claim_start()
    if busy:
        return busy
    threading.Thread(target=_worker, daemon=True).start()
    return 'starting'


def stop() -> None:
    """Undo only what HealthView itself started (model it loaded, server it started)."""
    we_model, we_server = _state_get('we_model'), _state_get('we_server')
    _state_update(we_model=None, we_server=False)      # what was ours is undone below; a later stop() must not repeat it
    if we_model:
        try:
            _run(['unload', we_model], 60)
        except (RuntimeError, *_CALL_ERRORS) as _err:      # a failed unload must not keep the server running
            log_failure('stop (unload model)', _err, logger=log)
    if we_server:
        try:
            _run(['server', 'stop'], 60)
        except (RuntimeError, *_CALL_ERRORS) as _err:
            log_failure('stop (server)', _err, logger=log)


# ---------------------------------------------------------------- context ---

def _age(dob: str) -> int | None:
    try:
        y, m, d = [int(x) for x in dob.split('-')]
        t = date.today()
        return t.year - y - ((t.month, t.day) < (m, d))
    except (ValueError, TypeError, AttributeError) as _err:      # not 'Y-M-D', or not a string
        log_failure('_age', _err, logger=log)
        return None


def assemble_chat_context(data_json_path: str | Path, max_chars: int = 9000) -> str:
    try:
        d = json.loads(Path(data_json_path).read_text(encoding='utf-8'))
    except FileNotFoundError:
        return 'No health data scanned yet.'
    except (OSError, ValueError) as err:
        log.warning('cannot read %s: %s: %s', data_json_path, type(err).__name__, err)
        return 'The health data file is damaged or unreadable. Run a new scan.'
    L = []
    p = d.get('person') or {}
    bits = [b for b in (p.get('sex'), ('age %s' % _age(p['dob'])) if p.get('dob') else '',
                        ('height %d cm' % round(p['height_m'] * 100)) if p.get('height_m') else '',
                        ('weight %s kg (%s)' % (p['weight'][1], p['weight'][0])) if p.get('weight') else '',
                        ('blood group %s' % p['blood']) if p.get('blood') else '') if b]
    L.append('PATIENT: ' + (', '.join(bits) or 'unknown'))
    by: dict[str, list[Any]] = {}
    for l in d.get('labs') or []:
        by.setdefault(l['key'], []).append(l)
    L.append('LAB VALUES (latest first; ref = reference range; flag H/L = outside range):')
    for k, arr in sorted(by.items(), key=lambda kv: (kv[1][0].get('group') or '', kv[0])):
        arr = sorted(arr, key=lambda x: x['date'], reverse=True)
        a = arr[0]
        ref = a.get('ref') or ''
        if not ref and (a.get('lo') is not None or a.get('hi') is not None):
            ref = '%s-%s' % (a.get('lo') if a.get('lo') is not None else '', a.get('hi') if a.get('hi') is not None else '')
        line = '- %s: %s %s on %s%s%s' % (a['label'], a['value'], a.get('unit') or '', a['date'],
                                          (' (ref %s)' % ref) if ref else '', (' FLAG %s' % a['flag']) if a.get('flag') else '')
        if len(arr) > 1:
            line += ' | before: ' + ', '.join('%s on %s' % (x['value'], x['date']) for x in arr[1:4])
        L.append(line)
    q = d.get('quals') or []
    if q:
        L.append('QUALITATIVE TESTS: ' + '; '.join('%s: %s (%s)' % (x['label'], x['result'], x['date']) for x in q[:20]))
    dg = d.get('diagnoses') or []
    if dg:
        L.append('DIAGNOSES (ICD from doctor letters): ' + '; '.join('%s %s (%s)' % (x['code'], x['text'], x['date']) for x in dg[:30]))
    ac = d.get('activity') or {}
    for key, name in (('steps', 'steps/day'), ('hr', 'heart rate'), ('active_kcal', 'active kcal/day'), ('dist_km', 'km/day')):
        s = ac.get(key) or []
        if s:
            last = [r[1] for r in s[-30:] if len(r) > 1 and isinstance(r[1], (int, float))]
            if last:
                L.append('ACTIVITY %s: last %d days average %.0f (data %s to %s)' % (name, len(last), sum(last) / len(last), s[0][0], s[-1][0]))
    w = ac.get('weight') or []
    if w:
        L.append('WEIGHT trend: ' + ', '.join('%s kg on %s' % (r[1], r[0]) for r in w[-6:] if len(r) > 1))
    pv = d.get('providers') or []
    if pv:
        L.append('PROVIDERS: ' + '; '.join('%s (%s, %s files, last %s)' % (x['name'], x['type'], x['n'], x['last']) for x in pv[:25]))
    cs = d.get('costs') or []
    if cs:
        L.append('COSTS: total %.2f EUR over %d invoices; ' % (sum(c['amount'] for c in cs), len(cs)) +
                 '; '.join('%s %s %.2f EUR' % (c['date'], c['kind'], c['amount']) for c in cs[:15]))
    st = d.get('stats') or {}
    L.append('SCANNED: %s files, %s lab values.' % (st.get('files', '?'), st.get('labs', '?')))
    out = '\n'.join(L)
    return out[:max_chars]


SYSTEM = ('You are the assistant inside HealthView, a private health dashboard that runs only on this PC. '
          'Answer ONLY from the data below and general medical knowledge. Be short and clear. '
          'Answer in the language the user writes in (German or English). '
          'You are not a doctor: for symptoms or decisions say to ask a doctor. '
          'If the data does not contain the answer, say so. Never invent values or dates.\n\n=== PATIENT DATA ===\n')


def stream_chat(data_json_path: str | Path, messages: list[dict[str, str]], write: Callable[[str], None]) -> None:
    """Stream the model's answer: write(str) is called with each text piece.

    `messages` is the chat so far, [{'role': 'user' | 'assistant', 'content': str}, ...]. Only the last 12 are used and
    anything that is not such a dict is skipped (the list comes from the browser).

    Raises:
        RuntimeError: no model is ready yet.
        urllib.error.URLError / OSError: LM Studio is unreachable, refuses the request or drops the stream.
        TimeoutError: no answer within 10 minutes.
    Whatever `write` raises (e.g. BrokenPipeError when the browser went away) is passed on unchanged."""
    model = _state_get('model')
    if not model:
        raise RuntimeError('Model not ready yet.')
    if not REQUESTED_MODEL:   # you switched the model in LM Studio: follow it
        try:
            cur = loaded_model(_models())
            if cur and cur.get('id') != model:
                model = cur['id']
                _state_update(model=model, msg='READY // %s' % model)
        except _SHAPE_ERRORS as _err:      # _models() already swallows the call errors
            log_failure('stream_chat', _err, logger=log)
    msgs = [{'role': 'system', 'content': SYSTEM + assemble_chat_context(data_json_path)}]
    if not isinstance(messages, list):   # comes from the browser: never trust its shape
        messages = []
    for m in messages[-12:]:
        if not isinstance(m, dict):
            continue
        r = m.get('role')
        c = str(m.get('content') or '')[:3000]
        if r in ('user', 'assistant') and c:
            msgs.append({'role': r, 'content': c})
    body = json.dumps({'model': model, 'messages': msgs, 'stream': True, 'temperature': 0.3, 'max_tokens': 1500}).encode()
    req = urllib.request.Request(LM_STUDIO_URL + '/v1/chat/completions', data=body, headers={'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=600) as r:
        for raw in r:
            line = raw.decode('utf-8', 'replace').strip()
            if not line.startswith('data:'):
                continue
            pl = line[5:].strip()
            if pl == '[DONE]':
                break
            try:
                ch = json.loads(pl)['choices'][0]['delta'].get('content')
            except (ValueError, KeyError, IndexError, TypeError, AttributeError) as _err:
                log.debug('stream_chat: skipped odd chunk: %s', _err)
                continue
            if ch:
                write(ch)
