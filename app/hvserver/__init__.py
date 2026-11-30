"""HealthView local server, split by job: state, auth, config, jobs, folderpicker, base, routes_*, handler, watch.

Importing this package puts app/ (for `hvscan`, `llm`, `demo`) and the optional libs/ folder on sys.path."""
import sys
from pathlib import Path

_APP = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(_APP))   # lets `hvscan`, `llm` and `demo` (all in app/) import from every module below
_LIBS = _APP.parent / 'libs'    # optional extra packages (e.g. reportlab for the demo) kept inside the app folder
if _LIBS.is_dir():
    sys.path.append(str(_LIBS))
