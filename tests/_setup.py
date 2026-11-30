"""Shared test setup: puts app/ on the import path. Import this first in every test file."""
import os
import sys

HV = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(HV, 'app')
if APP not in sys.path:
    sys.path.insert(0, APP)
os.environ.setdefault('PYTHONDONTWRITEBYTECODE', '1')
