"""Old binary Office files: Word 97-2003 (.doc), Excel 97-2003 (.xls) and Outlook messages (.msg).

Needs the small packages olefile (.doc, .msg) and xlrd (.xls). Without them, or with a damaged or encrypted file,
the result is empty and the scan goes on."""
from __future__ import annotations

import html
import re
import struct
from pathlib import Path
from typing import Any

from hvscan.common import log_failure
from hvscan.readers import read_rtf, read_xlsx


def _head(p: Path) -> bytes:
    with open(p, 'rb') as fh:
        return fh.read(64).lstrip()


def _html_text(p: Path) -> str:
    return html.unescape(re.sub(r'<[^>]+>', ' ', p.read_bytes().decode('utf-8', 'replace')))


def _word_text(word: bytes, table: bytes) -> str:
    """Join the text pieces listed in the piece table (MS-DOC, "Clx")."""
    fc_clx, lcb_clx = struct.unpack_from('<II', word, 0x01A2)
    clx = table[fc_clx:fc_clx + lcb_clx]
    i = 0
    while i < len(clx) and clx[i] == 1:                       # formatting blocks before the piece table
        i += 3 + struct.unpack_from('<H', clx, i + 1)[0]
    if i >= len(clx) or clx[i] != 2:
        raise ValueError('no piece table')
    size = struct.unpack_from('<I', clx, i + 1)[0]
    plc = clx[i + 5:i + 5 + size]
    n = (len(plc) - 4) // 12
    cps = struct.unpack_from('<%dI' % (n + 1), plc, 0)
    parts = []
    for k in range(n):
        fc = struct.unpack_from('<I', plc, 4 * (n + 1) + 8 * k + 2)[0]
        length = cps[k + 1] - cps[k]
        if fc & 0x40000000:                                   # one byte per character
            start = (fc & 0x3FFFFFFF) // 2
            parts.append(word[start:start + length].decode('cp1252', 'replace'))
        else:
            parts.append(word[fc:fc + 2 * length].decode('utf-16-le', 'replace'))
    return ''.join(parts)


def read_doc(p: Path) -> str:
    try:
        head = _head(p)
        if head.startswith(b'{\\rtf'):
            return read_rtf(p)
        if head.startswith(b'<'):
            return _html_text(p)
        if head.startswith(b'PK'):
            from hvscan.readers import read_docx
            return read_docx(p)
        import olefile
        with olefile.OleFileIO(str(p)) as ole:
            word = ole.openstream('WordDocument').read()
            flags = struct.unpack_from('<H', word, 0x0A)[0]
            if flags & 0x0100:
                raise ValueError('password protected')
            table = ole.openstream('1Table' if flags & 0x0200 else '0Table').read()
        t = _word_text(word, table)
        t = re.sub(r'\x13[^\x13\x14\x15]*\x14', '', t)       # field codes: keep only the shown result
        t = t.replace('\r', '\n').replace('\x07', '\t').replace('\x0b', '\n').replace('\x0c', '\n')
        return re.sub(r'[\x00-\x08\x0e-\x1f]', '', t)
    except Exception as _err:  # noqa: BLE001 - binary format and third-party reader: any failure means "no text"
        log_failure('read_doc', _err, p)
        return ''


def _cell(c: Any) -> str | None:
    """A cell as read_xlsx gives it: text, whole numbers without ".0", dates as their serial number."""
    if c.ctype in (0, 6):
        return None
    if c.ctype in (2, 3):
        return str(int(c.value)) if float(c.value).is_integer() else repr(float(c.value))
    if c.ctype == 4:
        return str(int(c.value))
    if c.ctype == 5:
        return ''
    return str(c.value)


def read_xls(p: Path) -> dict[str, list[list[Any]]]:
    """-> {sheet name: [[cell, ...], ...]}, the same shape as read_xlsx"""
    try:
        head = _head(p)
        if head.startswith(b'PK'):
            return read_xlsx(p)
        if head.startswith(b'<'):
            return {'Sheet1': [[line.strip()] for line in _html_text(p).splitlines() if line.strip()]}
        import xlrd
        out: dict[str, list[list[Any]]] = {}
        book = xlrd.open_workbook(str(p), logfile=open(__import__('os').devnull, 'w'))
        for sh in book.sheets():
            rows = []
            for r in range(sh.nrows):
                cells = [_cell(c) for c in sh.row(r)]
                while cells and cells[-1] is None:
                    cells.pop()
                if cells:
                    rows.append(cells)
            out[sh.name] = rows
        return out
    except Exception as _err:  # noqa: BLE001 - third-party reader: any failure means "no cells"
        log_failure('read_xls', _err, p)
        return {}


def read_msg(p: Path) -> str:
    """Subject, sender and body of an Outlook message."""
    try:
        import olefile
        with olefile.OleFileIO(str(p)) as ole:
            def prop(tag: str) -> str:
                for kind, enc in (('001F', 'utf-16-le'), ('001E', 'cp1252')):
                    name = '__substg1.0_' + tag + kind
                    if ole.exists(name):
                        return ole.openstream(name).read().decode(enc, 'replace').rstrip('\x00')
                return ''
            body = prop('1000')
            if not body and ole.exists('__substg1.0_10130102'):          # HTML body only
                raw = ole.openstream('__substg1.0_10130102').read().decode('utf-8', 'replace')
                body = html.unescape(re.sub(r'<[^>]+>', ' ', raw))
            return 'Subject: %s\nFrom: %s\n\n%s' % (prop('0037'), prop('0C1A'), body)
    except Exception as _err:  # noqa: BLE001 - third-party reader: any failure means "no text"
        log_failure('read_msg', _err, p)
        return ''
