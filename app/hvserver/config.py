"""Config file: atomic writes, the locked read-modify-write, and the checked_settings / checked_folders checks."""
from __future__ import annotations
from pathlib import Path
from typing import Any
import datetime as dt
import json
import os
import re
import tempfile
import time

from hvscan.common import CFG_FILE
from .state import CFG_LOCK


_REPLACE_TRIES = 25   # same patience as hvscan.common.save_json


class ConfigError(RuntimeError):
    """The config file exists but cannot be read as a JSON object. It is left untouched so nothing is lost."""


def atomic_write_text(path: Path, text: str) -> None:
    """Write `text` to a temp file in the same folder, then os.replace it over `path`.

    A crash or a full disk leaves either the old file or the new one, never a half-written file.
    OneDrive sometimes locks the target for a moment: os.replace is retried like hvscan.common.save_json does
    (that helper writes compact JSON only and falls back to a non-atomic write, so it is not reused as is).
    If the target stays locked the PermissionError is raised and the old file stays."""
    fd, tmp = tempfile.mkstemp(dir=str(path.parent), prefix=path.name + '.', suffix='.tmp')
    try:
        with os.fdopen(fd, 'w', encoding='utf-8') as f:
            f.write(text)
            f.flush()
            os.fsync(f.fileno())
        for i in range(_REPLACE_TRIES):
            try:
                os.replace(tmp, path)
                return
            except PermissionError:
                if i == _REPLACE_TRIES - 1:
                    raise
                time.sleep(0.2 + i * 0.1)
    except BaseException:
        try:
            os.unlink(tmp)
        except OSError:
            pass
        raise


def _read_cfg_strict() -> dict[str, Any]:
    """The config file as a dict. A missing file is {}; one that exists but cannot be parsed raises ConfigError."""
    try:
        raw = CFG_FILE.read_text(encoding='utf-8-sig')
    except FileNotFoundError:
        return {}
    except OSError as e:
        raise ConfigError('config file %s cannot be read (%s); not changing it' % (CFG_FILE.name, e)) from e
    try:
        cfg = json.loads(raw)
    except ValueError as e:
        raise ConfigError('config file %s is damaged (%s); not overwriting it, fix or delete it by hand' % (CFG_FILE.name, e)) from e
    if not isinstance(cfg, dict):
        raise ConfigError('config file %s is not a JSON object; not overwriting it, fix or delete it by hand' % CFG_FILE.name)
    return cfg


def _write_cfg(cfg: dict[str, Any]) -> None:
    atomic_write_text(CFG_FILE, json.dumps(cfg, indent=2, ensure_ascii=False))


def update_cfg(changes: dict[str, Any]) -> None:
    """Merge `changes` into the config file (human-readable, indented). Locked, so two requests cannot lose each other's changes.

    Raises ConfigError (file untouched) when the existing file is damaged."""
    with CFG_LOCK:
        cfg = _read_cfg_strict()
        cfg.update(changes)
        _write_cfg(cfg)


def apply_settings(body: dict[str, Any]) -> dict[str, Any]:
    """Validate the settings form against the current config and write the result, all in ONE config-lock section
    (so a parallel request cannot slip a zip password in between). Raises ValueError (bad form) or ConfigError."""
    with CFG_LOCK:
        cfg = _read_cfg_strict()
        changes = checked_settings(body, cfg)
        cfg.update(changes)
        _write_cfg(cfg)
        return changes


def checked_folders(raw: Any) -> list[str]:
    """Folder list from the settings dialog -> the checked folders as resolved, unique paths. Raises ValueError with the message for the user."""
    if not isinstance(raw, list) or not 1 <= len(raw) <= 12:
        raise ValueError('need 1 to 12 folders')
    out: list[str] = []
    for r in raw:
        p = Path(str(r).strip().strip('"'))
        if not p.is_dir():
            raise ValueError('folder not found: ' + str(r)[:120])
        rp = str(p.resolve())
        if rp not in out:
            out.append(rp)
    return out


def checked_dob(raw: Any) -> str:
    """A birth date from the settings form -> 'YYYY-MM-DD' ('' clears it). Raises ValueError with the message for the user.

    Accepts the ISO form the date input sends and the German 13.04.1971 people type by hand.
    """
    t = str(raw or '').strip()
    if not t:
        return ''
    m = re.fullmatch(r'(\d{4})-(\d{1,2})-(\d{1,2})', t) or re.fullmatch(r'(\d{1,2})\.(\d{1,2})\.(\d{4})', t)
    if not m:
        raise ValueError('birth date must be YYYY-MM-DD or DD.MM.YYYY')
    y, mo, d = (int(m.group(1)), int(m.group(2)), int(m.group(3))) if len(m.group(1)) == 4 else (int(m.group(3)), int(m.group(2)), int(m.group(1)))
    try:
        day = dt.date(y, mo, d)
    except ValueError:
        raise ValueError('that birth date does not exist') from None
    today = dt.date.today()
    if day > today or y < today.year - 120:
        raise ValueError('birth date looks wrong')
    return day.isoformat()


def checked_settings(b: dict[str, Any], cfg: dict[str, Any]) -> dict[str, Any]:
    """Settings form -> the checked config changes (what to write into the config file). Raises ValueError with the message for the user."""
    bg = str(b.get('blood_group') or '').strip().upper().replace('O', '0')
    if bg not in ('', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', '0+', '0-'):
        raise ValueError('unknown blood group')
    sex = str(b.get('sex') or '').strip().lower()
    if sex not in ('', 'male', 'female'):
        raise ValueError('sex must be male, female or empty')
    changes: dict[str, Any] = {'name': str(b.get('name') or '').strip()[:60], 'blood_group': bg,
                               'sex': sex, 'dob': checked_dob(b.get('dob'))}
    hraw = str(b.get('height_cm') or '').replace(',', '.').strip()
    if hraw:
        try:
            height = float(hraw)
        except ValueError:
            raise ValueError('height must be a number in cm') from None
        if not 50 <= height <= 250:
            raise ValueError('height looks wrong (50-250 cm)')
        changes['height_m'] = round(height / 100, 3)
    else:
        changes['height_m'] = None
    zp = str(b.get('zip_password') or '').strip()
    if zp:
        changes['zip_passwords'] = list(dict.fromkeys((cfg.get('zip_passwords') or []) + [zp[:200]]))
    try:
        weight = float(str(b.get('weight_kg') or '').replace(',', '.') or 0)
    except ValueError:
        raise ValueError('weight must be a number') from None
    if weight:
        if not 30 <= weight <= 300:
            raise ValueError('weight looks wrong')
        if weight != cfg.get('weight_kg'):
            changes['weight_kg'] = weight
            changes['weight_date'] = time.strftime('%Y-%m-%d')
    return changes
