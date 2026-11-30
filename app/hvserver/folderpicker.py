"""The native Windows folder picker (opened through PowerShell)."""
from __future__ import annotations
from typing import Any
import os
import logging
import subprocess

from hvscan.common import log_failure

log = logging.getLogger('healthview')


def browse_folder() -> dict[str, Any]:
    """Open the Windows folder picker. Returns {'path': ...} or {'path': ''} when cancelled."""
    if os.name != 'nt':
        return {'path': '', 'error': 'type the folder path instead', 'unsupported': True}
    ps = ("[Console]::OutputEncoding=[Text.Encoding]::UTF8; Add-Type -AssemblyName System.Windows.Forms; "
          "$o=New-Object System.Windows.Forms.Form; $o.TopMost=$true; "
          "$d=New-Object System.Windows.Forms.FolderBrowserDialog; $d.Description='Choose a folder with your health files'; $d.ShowNewFolderButton=$false; "
          "if($d.ShowDialog($o) -eq 'OK'){[Console]::Out.Write($d.SelectedPath)}")
    try:
        r = subprocess.run(['powershell', '-NoProfile', '-STA', '-WindowStyle', 'Hidden', '-Command', ps], capture_output=True, text=True,
                           encoding='utf-8', errors='replace', timeout=300, creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        return {'path': (r.stdout or '').strip()}
    except Exception as e:  # noqa: BLE001 - the picker is a convenience; report it and let the user type the path
        log_failure('folder picker', e, logger=log)
        return {'path': '', 'error': str(e)[:120]}
