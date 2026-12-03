"""Typical reference ranges per lab marker, picked by sex and age.

One source of truth for the fallback ranges:
  * `main()` in pipeline.py writes the ranges resolved for this person into data.json (`ranges`),
    and the dashboard reads them there (hv-session.js `band()`);
  * the doctor report (app/report.py) calls `resolve()` / `resolved_table()` directly.

A range printed on the user's own lab report always wins over these; they are only used
when a report gives no range of its own.

The numbers are common adult reference intervals (MedlinePlus and routine German lab reports).
Every lab differs a little, so they are general information, not a diagnosis.
Before this module, every fallback range was the adult-male one (see the old comment in
app/web/knowledge.js), which reads values as "out of range" for women that are normal for them.
"""
from __future__ import annotations

from typing import NamedTuple, Optional


class Range(NamedTuple):
    """A typical range. `lo` or `hi` may be None: then only the other side is checked."""
    lo: Optional[float]
    hi: Optional[float]
    src: str = 'TYPICAL RANGE (RESEARCH)'


# Default = adult, and for the markers that differ by sex the adult-male range (FEMALE overrides those).
DEFAULT: dict[str, Range] = {
    'psa': Range(None, 2.5), 'vitd': Range(30, 100), 'b12': Range(145, 569), 'folate': Range(8.9, 45),
    'iron': Range(50, 170), 'ferritin': Range(30, 300), 'transf': Range(200, 360), 'tsat': Range(16, 45),
    'glucose': Range(70, 99), 'hba1c': Range(None, 5.7),
    'chol': Range(None, 200), 'hdl': Range(40, None), 'ldl': Range(None, 130), 'trig': Range(None, 150),
    'ggt': Range(None, 60), 'alt': Range(None, 50), 'ast': Range(None, 50), 'ap': Range(40, 130),
    'ldh': Range(None, 250), 'bili': Range(None, 1.2),
    'crea': Range(0.7, 1.2), 'egfr': Range(90, None), 'uric': Range(3.4, 7.0),
    'tsh': Range(0.4, 4.0), 'protein': Range(66, 83),
    'wbc': Range(4.0, 10.5), 'rbc': Range(4.5, 6.0), 'hgb': Range(13.5, 17.5), 'hct': Range(40, 52),
    'mcv': Range(80, 100), 'mch': Range(27, 33), 'mchc': Range(32, 36), 'plt': Range(150, 400),
    'ifob': Range(None, 50), 'qtc': Range(None, 450),
    # 'bp' is built in labs.py, not in MARKER_SPECS: one record carrying systolic + diastolic
    'bp': Range(None, 130),
    # body composition (smart scale): wide "typical adult" windows, male default
    'bc_fat_pct': Range(8, 22), 'bc_water_pct': Range(55, 65), 'bc_muscle_pct': Range(38, 54),
    'bc_bone_kg': Range(2.5, 4.0), 'bc_visc': Range(None, 10), 'bc_bmi': Range(18.5, 25),
}

# Adult-female range where it differs from DEFAULT.
FEMALE: dict[str, Range] = {
    'iron': Range(40, 150, 'TYPICAL RANGE (WOMEN)'),
    'ferritin': Range(15, 200, 'TYPICAL RANGE (WOMEN)'),
    'tsat': Range(16, 40, 'TYPICAL RANGE (WOMEN)'),
    'hdl': Range(50, None, 'TYPICAL RANGE (WOMEN)'),
    'ggt': Range(None, 40, 'TYPICAL RANGE (WOMEN)'),
    'alt': Range(None, 35, 'TYPICAL RANGE (WOMEN)'),
    'ast': Range(None, 35, 'TYPICAL RANGE (WOMEN)'),
    'crea': Range(0.5, 1.0, 'TYPICAL RANGE (WOMEN)'),
    'uric': Range(2.4, 6.0, 'TYPICAL RANGE (WOMEN)'),
    'rbc': Range(4.0, 5.2, 'TYPICAL RANGE (WOMEN)'),
    'hgb': Range(12.0, 15.5, 'TYPICAL RANGE (WOMEN)'),
    'hct': Range(36, 46, 'TYPICAL RANGE (WOMEN)'),
    'bc_fat_pct': Range(21, 33, 'TYPICAL RANGE (WOMEN)'),
    'bc_water_pct': Range(45, 60, 'TYPICAL RANGE (WOMEN)'),
    'bc_muscle_pct': Range(30, 45, 'TYPICAL RANGE (WOMEN)'),
    'bc_bone_kg': Range(2.0, 3.2, 'TYPICAL RANGE (WOMEN)'),
}

# marker -> [(age below this, range), ...], checked in order; applied after the sex choice.
BY_AGE: dict[str, list[tuple[int, Range]]] = {
    # age-specific PSA limits, the usual urology tiers
    'psa': [(50, Range(None, 2.5, 'TYPICAL RANGE (UNDER 50)')), (60, Range(None, 3.5, 'TYPICAL RANGE (50-59)')),
            (70, Range(None, 4.5, 'TYPICAL RANGE (60-69)')), (200, Range(None, 6.5, 'TYPICAL RANGE (70+)'))],
    # 60-89 ml/min can be normal with age, so 90 as the floor flags healthy older people
    'egfr': [(60, Range(90, None)), (200, Range(60, None, 'TYPICAL RANGE (AGE 60+)'))],
}

# markers that only make sense for one sex: no fallback range for the other
SEX_ONLY: dict[str, str] = {'psa': 'male'}


def resolve(key: str, sex: str | None = None, age: int | float | None = None) -> Range | None:
    """The typical range for one marker, or None when there is none for this person."""
    s = (sex or '').strip().lower()
    if key in SEX_ONLY and s and s != SEX_ONLY[key]:
        return None
    r = (FEMALE.get(key) if s == 'female' else None) or DEFAULT.get(key)
    if age is not None:
        for below, ar in BY_AGE.get(key, []):
            if age < below:
                r = ar
                break
    return r


def resolved_table(sex: str | None = None, age: int | float | None = None) -> dict[str, dict[str, object]]:
    """Every typical range for this person, in the shape data.json carries and the dashboard reads."""
    out: dict[str, dict[str, object]] = {}
    for key in DEFAULT:
        r = resolve(key, sex, age)
        if r is not None and (r.lo is not None or r.hi is not None):
            out[key] = {'lo': r.lo, 'hi': r.hi, 'src': r.src}
    return out


def age_on(dob: str | None, today: str | None = None) -> int | None:
    """Whole years between the ISO birth date and `today` (default: the real today). None if there is no usable date."""
    import datetime as dt
    if not dob:
        return None
    try:
        b = dt.date.fromisoformat(str(dob)[:10])
    except ValueError:
        return None
    n = dt.date.fromisoformat(today[:10]) if today else dt.date.today()
    return n.year - b.year - ((n.month, n.day) < (b.month, b.day))
