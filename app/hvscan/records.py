"""Shapes of the records that scan.py builds and the dashboard reads (data.json).

These are TypedDicts: plain dicts at run time (nothing changes in the JSON), but mypy now checks the keys.
Optional keys live in the `total=False` half of each class.
"""
from __future__ import annotations

from enum import Enum
from typing import Any, Dict, List, Optional, TypedDict, Union


class Flag(str, Enum):
    """Is a lab value out of range? A str Enum: it compares equal to its text and is written to JSON as plain text."""
    OK = ''
    LOW = 'low'
    HIGH = 'high'
    MARKED = 'flag'    # the report marked it (a star) but gave no direction


class How(str, Enum):
    """How a value was read from a file."""
    PDF = 'pdf'
    OCR = 'ocr'
    XLSX = 'xlsx'
    CSV = 'csv'        # body-composition rows from a smart-scale CSV (hvscan/scale.py)


class DateSrc(str, Enum):
    """Where a file's date came from."""
    NAME = 'name'
    TEXT = 'text'
    EXIF = 'exif'
    FOLDER = 'folder'
    MODIFIED = 'modified'
    DICOM = 'dicom'


class _LabReq(TypedDict):
    key: str
    label: str
    group: str
    value: float
    unit: Optional[str]
    lo: Optional[float]
    hi: Optional[float]
    ref: str
    flag: Flag
    date: Optional[str]
    src: str           # id of the file it came from
    how: How


class LabRec(_LabReq, total=False):
    orig: str          # original "value unit" when it was converted
    value2: float      # diastolic value of a blood pressure
    op: str            # '<' or '>' when the report says "less/more than"


class _QualReq(TypedDict):
    key: str
    label: str
    result: str
    date: Optional[str]
    src: str
    how: How


class QualRec(_QualReq, total=False):
    group: str


LabOrQual = Union[LabRec, QualRec]


class DiagRec(TypedDict):
    code: str
    text: str
    src: str
    date: Optional[str]


class FindingRec(TypedDict):
    text: str
    src: str
    date: Optional[str]


class _FileReq(TypedDict):
    id: str
    name: str
    rel: str
    ext: str
    size: int
    cat: str
    date: Optional[str]
    prec: Optional[str]
    dsrc: DateSrc
    folder: str
    pages: int
    ocr: bool
    chars: int
    dup: str           # id of the first identical file, or ''
    snip: str


class FileRec(_FileReq, total=False):
    phys: str           # path inside the program folder for files extracted from a zip
    zip: List[str]
    locked: bool
    audio: Dict[str, Any]
    labs: int
    previews: List[Any]
    dicom: Dict[str, Any]
    images: int


class EventRec(TypedDict):
    id: str
    date: Optional[str]
    end: Optional[str]
    title: str
    cat: str
    files: List[str]
    labs: int


class ProviderRec(TypedDict):
    name: str
    type: str
    files: List[str]
    n: int
    first: Optional[str]
    last: Optional[str]


class CostRec(TypedDict):
    id: str
    date: Optional[str]
    amount: float
    kind: str
    who: str
    name: str


class Analysis(TypedDict):
    """What analyse_files() collects from all files."""
    files: List[FileRec]
    labs: List[LabRec]
    quals: List[QualRec]
    diags: List[DiagRec]
    finds: List[FindingRec]
    apples: List[Any]
