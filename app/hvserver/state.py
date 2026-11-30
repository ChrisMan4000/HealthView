"""Paths, limits, the shared STATE dict and its four locks."""
from __future__ import annotations
from pathlib import Path
from typing import Any
import os
import tempfile
import threading
import time

from hvscan.common import APP_DIR, PROJECT_DIR

MEDCACHE: dict[str, Any] = {}

WEB = APP_DIR / 'web'
DEMO_DIR = PROJECT_DIR / 'data-demo'          # random demo patient (never touches real data)
DEMO_DATA = DEMO_DIR / 'out'
PIN_FILE = Path(os.environ.get('HV_PIN_FILE') or (PROJECT_DIR / 'healthview-pin.json'))  # env only used for testing
PORT = int(os.environ.get('HV_PORT', '8790'))
# The launcher proves it may start a re-scan with a random secret that only this user's temp folder holds.
KICK_FILE = Path(os.environ.get('HV_KICK_FILE') or (Path(tempfile.gettempdir()) / 'healthview-kick-token.txt'))
IDLE_EXIT = 3 * 3600
HB_GRACE = 150        # no heartbeat for this long = browser tab is gone -> stop
BYE_GRACE = 20        # tab said bye; wait (a reload sends bye too and may load slowly)
START_GRACE = 180     # nobody ever opened the page -> stop
TOKEN_TTL = 20 * 60

STATE: dict[str, Any] = {'last': time.time(), 'tokens': {}, 'fails': 0, 'lock_until': 0.0, 'scan': None, 'demo': set(), 'demo_root': None, 'hb': 0.0, 'bye': 0.0, 'started': time.time(), 'kick': ''}
LOCK = threading.Lock()
PIN_LOCK = threading.Lock()   # guards the failure counter and lock-out time across handler threads
DEMO_LOCK = threading.Lock()
CFG_LOCK = threading.Lock()   # serialises read-modify-write of the config file across handler threads
