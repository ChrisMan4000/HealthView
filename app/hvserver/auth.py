"""PIN hashing and storage, the shared failure counter / lock-out, and session tokens."""
from __future__ import annotations
from typing import Any
import hashlib
import hmac
import json
import logging
import re
import secrets
import time

from .config import atomic_write_text
from .state import LOCK, PIN_FILE, PIN_LOCK, STATE, TOKEN_TTL

log = logging.getLogger('healthview')


def valid_pin(pin: str) -> bool:
    """True for exactly 4 ASCII digits. str.isdigit() is not enough: it also accepts '\u00b2' and Arabic-Indic digits."""
    return re.fullmatch(r'[0-9]{4}', pin) is not None


def pin_hash(pin: str, salt: str, n: int = 240000) -> str:
    return hashlib.pbkdf2_hmac('sha256', pin.encode(), bytes.fromhex(salt), n).hex()


def has_pin() -> bool:
    return PIN_FILE.exists()


def check_pin_attempt(pin: str, cfg: dict[str, Any]) -> tuple[int, dict[str, Any]] | None:
    """None when the PIN is right. Otherwise (http status, JSON body). Used by unlock AND change-PIN,
    so both share one failure counter and lock-out.

    The attempt is counted BEFORE the slow hash runs, in the same locked step as the lock-out check.
    Otherwise many guesses sent at once would all pass the check before any of them was counted."""
    now = time.time()
    with PIN_LOCK:
        if now < STATE['lock_until']:
            return 429, {'error': 'wait', 'locked_for': int(STATE['lock_until'] - now) + 1}
        STATE['fails'] += 1
        fails = STATE['fails']
        if fails >= 5:
            STATE['lock_until'] = now + min(900, 30 * 2 ** (fails - 5))
        locked_for = max(0, int(STATE['lock_until'] - now))
    if valid_pin(pin) and hmac.compare_digest(pin_hash(pin, cfg['salt'], cfg.get('n', 240000)), cfg['hash']):
        with PIN_LOCK:
            STATE['fails'] = 0
            STATE['lock_until'] = 0.0
        return None
    time.sleep(0.6)
    return 403, {'error': 'wrong PIN', 'tries_left': max(0, 5 - fails), 'locked_for': locked_for}


class PinFileError(RuntimeError):
    """The PIN file exists but cannot be used. It is NOT 'no PIN set': callers must stay locked and must not overwrite it."""


def read_pin_file() -> dict[str, Any] | None:
    """The stored PIN record; None only when there is no PIN file. Raises PinFileError when it exists but is unreadable or damaged."""
    try:
        cfg = json.loads(PIN_FILE.read_text(encoding='utf-8'))
    except FileNotFoundError:
        return None
    except (OSError, ValueError) as e:
        log.error('PIN file unreadable: %s', e)
        raise PinFileError('PIN file %s is unreadable or damaged' % PIN_FILE.name) from e
    if not (isinstance(cfg, dict) and isinstance(cfg.get('salt'), str) and isinstance(cfg.get('hash'), str)):
        log.error('PIN file %s has an unexpected content', PIN_FILE.name)
        raise PinFileError('PIN file %s is unreadable or damaged' % PIN_FILE.name)
    try:
        bytes.fromhex(cfg['salt'])
    except ValueError as e:
        log.error('PIN file %s has a bad salt', PIN_FILE.name)
        raise PinFileError('PIN file %s is unreadable or damaged' % PIN_FILE.name) from e
    return cfg


def write_pin(pin: str) -> None:
    """Store a new PIN as a salted PBKDF2 hash (never the PIN itself)."""
    salt = secrets.token_hex(16)
    atomic_write_text(PIN_FILE, json.dumps({'salt': salt, 'n': 240000, 'hash': pin_hash(pin, salt)}))


def set_first_pin(pin: str) -> bool:
    """Store the very first PIN. False (nothing written) when a PIN already exists; check and write share one PIN_LOCK section."""
    with PIN_LOCK:
        if has_pin():
            return False
        write_pin(pin)
        return True


def session_for(tok: str) -> dict[str, bool] | None:
    """Look up a session token. Returns None (locked) or {'demo': bool}; extends the token's life.

    Expired tokens are purged here too."""
    now = time.time()
    with LOCK:
        for k in [k for k, v in STATE['tokens'].items() if v < now]:
            del STATE['tokens'][k]
            STATE['demo'].discard(k)
        if tok and tok in STATE['tokens']:
            STATE['tokens'][tok] = now + TOKEN_TTL
            return {'demo': tok in STATE['demo']}
    return None


def issue_token(demo: bool = False) -> str:
    """New session token (a demo token only ever shows the demo data)."""
    tok = secrets.token_urlsafe(32)
    with LOCK:
        STATE['tokens'][tok] = time.time() + TOKEN_TTL
        if demo:
            STATE['demo'].add(tok)
    return tok


def revoke_token(tok: str) -> None:
    with LOCK:
        STATE['tokens'].pop(tok, None)
        STATE['demo'].discard(tok)
