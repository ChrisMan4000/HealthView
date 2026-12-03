"""Lab marker dictionary for HealthView: names in German/English/Spanish -> one key, unit, conversions."""
from __future__ import annotations
import re
from typing import NamedTuple


class MarkerSpec(NamedTuple):
    """One numeric lab marker."""
    label: str
    group: str
    canonical_unit: str
    alias_patterns: list[str]            # regexes that recognise the test name
    unit_factors: dict[str, float]       # other unit -> factor that converts to the canonical unit
    context: str | None                  # None = any section, 'urine' = only in urine sections, 'ecg' = only in ECG sections


class QualitativeSpec(NamedTuple):
    """One qualitative test (the result is text like negative / positive)."""
    label: str
    alias_patterns: list[str]


MARKER_SPECS: dict[str, MarkerSpec] = {
    'psa':      MarkerSpec('PSA (prostate antigen)', 'Tumour markers', 'ng/ml', [r'\bpsa\b'], {}, None),
    'vitd':     MarkerSpec('Vitamin D (25-OH)', 'Vitamins & iron', 'ng/ml', [r'vitamin\s*d', r'25.?hydroxy', r'25.?\(?oh\)?'], {'nmol/l': 1 / 2.496}, None),
    'b12':      MarkerSpec('Vitamin B12', 'Vitamins & iron', 'pmol/l', [r'vitamin\s*b\s*12', r'cobalamin'], {'pg/ml': 0.738, 'ng/l': 0.738}, None),
    'folate':   MarkerSpec('Folate (folic acid)', 'Vitamins & iron', 'nmol/l', [r'fols.ure', r'folate', r'folic', r'acido folico'], {'ng/ml': 2.266, 'µg/l': 2.266}, None),
    'iron':     MarkerSpec('Iron', 'Vitamins & iron', 'µg/dl', [r'^eisen\b(?!.*s.tt)', r'^iron\b', r'^hierro'], {'µmol/l': 5.585, 'umol/l': 5.585}, None),
    'ferritin': MarkerSpec('Ferritin (iron store)', 'Vitamins & iron', 'ng/ml', [r'ferritin'], {'µg/l': 1.0}, None),
    'transf':   MarkerSpec('Transferrin', 'Vitamins & iron', 'mg/dl', [r'^transferrin\b(?!.*s.tt)(?!.*sat)'], {'g/l': 100.0}, None),
    'tsat':     MarkerSpec('Transferrin saturation', 'Vitamins & iron', '%', [r'transferrins.tt', r'transferrin\s*sat'], {}, None),
    'glucose':  MarkerSpec('Glucose (fasting)', 'Metabolic', 'mg/dl', [r'^gluc?osa?\b', r'glukose', r'blutzucker', r'^glucose'], {'mmol/l': 18.016}, None),
    'hba1c':    MarkerSpec('HbA1c (3-month sugar)', 'Metabolic', '%', [r'hba1c'], {}, None),
    'chol':     MarkerSpec('Total cholesterol', 'Lipids', 'mg/dl', [r'gesamt.?cholesterin', r'^cholesterin', r'total cholesterol', r'colesterol total'], {'mmol/l': 38.67}, None),
    'hdl':      MarkerSpec('HDL cholesterol', 'Lipids', 'mg/dl', [r'\bhdl\b'], {'mmol/l': 38.67}, None),
    'ldl':      MarkerSpec('LDL cholesterol', 'Lipids', 'mg/dl', [r'\bldl\b'], {'mmol/l': 38.67}, None),
    'trig':     MarkerSpec('Triglycerides', 'Lipids', 'mg/dl', [r'triglycerid', r'triglic'], {'mmol/l': 88.57}, None),
    'ggt':      MarkerSpec('Gamma-GT (GGT)', 'Liver & kidney', 'U/l', [r'gamma.?g', r'\bggt\b', r'γ.?gt'], {}, None),
    'alt':      MarkerSpec('ALT (GPT)', 'Liver & kidney', 'U/l', [r'\bgpt\b', r'\balt\b', r'alat'], {}, None),
    'ast':      MarkerSpec('AST (GOT)', 'Liver & kidney', 'U/l', [r'\bgot\b', r'\bast\b', r'asat'], {}, None),
    'ap':       MarkerSpec('Alkaline phosphatase', 'Liver & kidney', 'U/l', [r'phosphatase', r'^ap\b', r'\balp\b'], {}, None),
    'ldh':      MarkerSpec('LDH', 'Liver & kidney', 'U/l', [r'\bldh\b'], {}, None),
    'bili':     MarkerSpec('Bilirubin (total)', 'Liver & kidney', 'mg/dl', [r'^bilirubin'], {'µmol/l': 1 / 17.1}, None),
    'crea':     MarkerSpec('Creatinine', 'Liver & kidney', 'mg/dl', [r'kreatinin', r'keratinin', r'creatinin'], {'µmol/l': 1 / 88.4, 'umol/l': 1 / 88.4}, None),
    'egfr':     MarkerSpec('eGFR (kidney filter rate)', 'Liver & kidney', 'ml/min', [r'\bgfr\b'], {}, None),
    'uric':     MarkerSpec('Uric acid', 'Liver & kidney', 'mg/dl', [r'harns.ure', r'uric', r'acido urico'], {'µmol/l': 1 / 59.48}, None),
    'tsh':      MarkerSpec('TSH (thyroid)', 'Hormones', 'mU/l', [r'\btsh\b', r'thyr\w*.?stim'], {'µu/ml': 1.0, 'µiu/ml': 1.0}, None),
    'protein':  MarkerSpec('Total protein', 'Proteins', 'g/l', [r'^eiwei', r'gesamteiwei', r'total protein', r'proteinas totales'], {'g/dl': 10.0}, None),
    'alb_pct':  MarkerSpec('Albumin (electrophoresis)', 'Proteins', '%', [r'^albumin'], {}, None),
    'a1_pct':   MarkerSpec('Alpha-1 globulin', 'Proteins', '%', [r'^alpha\s*1'], {}, None),
    'a2_pct':   MarkerSpec('Alpha-2 globulin', 'Proteins', '%', [r'^alpha\s*2'], {}, None),
    'wbc':      MarkerSpec('Leukocytes (white cells)', 'Blood count', 'G/l', [r'^leuco', r'^leuko', r'^wbc'], {'k/ul': 1.0, '/nl': 1.0}, None),
    'rbc':      MarkerSpec('Erythrocytes (red cells)', 'Blood count', 'T/l', [r'^eritro', r'^erythro', r'^rbc'], {'m/ul': 1.0, '/pl': 1.0}, None),
    'hgb':      MarkerSpec('Haemoglobin', 'Blood count', 'g/dl', [r'hemoglob', r'h.moglobin\b'], {'g/l': 0.1, 'mmol/l': 1.611}, None),
    'hct':      MarkerSpec('Haematocrit', 'Blood count', '%', [r'hematocrit', r'h.matokrit'], {}, None),
    'mcv':      MarkerSpec('MCV (red cell size)', 'Blood count', 'fl', [r'^vcm$', r'\bmcv\b'], {}, None),
    'mch':      MarkerSpec('MCH', 'Blood count', 'pg', [r'^hcm$', r'\bmch\b(?!c)'], {}, None),
    'mchc':     MarkerSpec('MCHC', 'Blood count', 'g/dl', [r'^chcm$', r'\bmchc\b'], {}, None),
    'rdw':      MarkerSpec('RDW', 'Blood count', '%', [r'^rdw'], {}, None),
    'plt':      MarkerSpec('Platelets', 'Blood count', 'G/l', [r'plaquet', r'thrombozyt', r'platelet'], {'k/ul': 1.0}, None),
    'mpv':      MarkerSpec('MPV', 'Blood count', 'fl', [r'^vpm$', r'\bmpv\b'], {}, None),
    'neut_p':   MarkerSpec('Neutrophils %', 'Blood count', '%', [r'^neutr\w*$', r'^neutrophile?n?$'], {}, None),
    'lymph_p':  MarkerSpec('Lymphocytes %', 'Blood count', '%', [r'^linfocitos$', r'^lymphozyten$', r'^lymphocytes$'], {}, None),
    'mono_p':   MarkerSpec('Monocytes %', 'Blood count', '%', [r'^monocitos$', r'^monozyten$', r'^monocytes$'], {}, None),
    'eos_p':    MarkerSpec('Eosinophils %', 'Blood count', '%', [r'^eosin\w*$'], {}, None),
    'baso_p':   MarkerSpec('Basophils %', 'Blood count', '%', [r'^bas\w*filo?s?$', r'^basophil\w*$'], {}, None),
    'retic':    MarkerSpec('Reticulocytes %', 'Blood count', '%', [r'reticulocitos\s*\(%\)', r'retikulozyten'], {}, None),
    'u_sg':     MarkerSpec('Urine specific gravity', 'Urine', '', [r'densidad', r'spez.*gewicht', r'specific gravity'], {}, 'urine'),
    'u_ph':     MarkerSpec('Urine pH', 'Urine', '', [r'^ph$'], {}, 'urine'),
    'qrs':      MarkerSpec('ECG: QRS duration', 'ECG', 'ms', [r'^qrs$'], {}, 'ecg'),
    'pq':       MarkerSpec('ECG: PQ interval', 'ECG', 'ms', [r'^pq$'], {}, 'ecg'),
    'qt':       MarkerSpec('ECG: QT interval', 'ECG', 'ms', [r'^qt$'], {}, 'ecg'),
    'qtc':      MarkerSpec('ECG: QTc (corrected)', 'ECG', 'ms', [r'^qtc\b(?!.?disp)'], {}, 'ecg'),
    'ecg_hr':   MarkerSpec('ECG: heart rate', 'ECG', 'bpm', [r'^mittelwert'], {}, 'ecg'),
    'ifob':     MarkerSpec('Stool blood test (iFOBT)', 'Screening', 'ng/ml', [r'ifob', r'stuhltest'], {}, None),
    # Body composition from a smart scale (app/hvscan/scale.py reads the CSV and names the key itself).
    # alias_patterns is empty on purpose: these names must never be matched inside a lab report,
    # where "Protein" or "Wasser" means something else.
    'bc_weight':     MarkerSpec('Weight (scale)', 'Body composition', 'kg', [], {'g': 0.001, 'lb': 0.45359, 'lbs': 0.45359}, None),
    'bc_bmi':        MarkerSpec('BMI (scale)', 'Body composition', '', [], {}, None),
    'bc_fat_pct':    MarkerSpec('Body fat', 'Body composition', '%', [], {}, None),
    'bc_fat_kg':     MarkerSpec('Fat mass', 'Body composition', 'kg', [], {'g': 0.001}, None),
    'bc_muscle_pct': MarkerSpec('Muscle share', 'Body composition', '%', [], {}, None),
    'bc_muscle_kg':  MarkerSpec('Muscle mass', 'Body composition', 'kg', [], {'g': 0.001}, None),
    'bc_water_pct':  MarkerSpec('Body water', 'Body composition', '%', [], {}, None),
    'bc_bone_kg':    MarkerSpec('Bone mass', 'Body composition', 'kg', [], {'g': 0.001}, None),
    'bc_visc':       MarkerSpec('Visceral fat index', 'Body composition', '', [], {}, None),
    'bc_bmr':        MarkerSpec('Basal metabolic rate', 'Body composition', 'kcal', [], {}, None),
    'bc_protein_pct': MarkerSpec('Protein share (scale)', 'Body composition', '%', [], {}, None),
}

# qualitative tests (result is text like negative / positive)
QUALITATIVE_SPECS: dict[str, QualitativeSpec] = {
    'hiv':   QualitativeSpec('HIV test', [r'\bhiv']),
    'chlam': QualitativeSpec('Chlamydia', [r'clamidia', r'clamydia', r'chlamydia']),
    'gono':  QualitativeSpec('Gonorrhoea', [r'gonorr']),
    'syph':  QualitativeSpec('Syphilis (VDRL/TPHA)', [r'vdrl', r'\brpr\b', r'tpha', r'syphilis', r'treponema']),
    'hepb':  QualitativeSpec('Hepatitis B', [r'\bhbs', r'hepatitis\s*b']),
    'hepc':  QualitativeSpec('Hepatitis C', [r'\bhcv', r'hepatitis\s*c']),
}

_MARKER_PATTERNS = {k: [re.compile(a, re.I) for a in v.alias_patterns] for k, v in MARKER_SPECS.items()}
_QUALITATIVE_PATTERNS = {k: [re.compile(a, re.I) for a in v.alias_patterns] for k, v in QUALITATIVE_SPECS.items()}
_URINE_EXCLUDED = {'wbc', 'rbc', 'protein', 'glucose', 'bili', 'hgb'}


def norm_name(s: str) -> str:
    s = s.strip().strip(':_.-*| ')
    return re.sub(r'\s+', ' ', s)


def match(name: str, context: str | None = None) -> str | None:
    """lab test name -> marker key, or None"""
    n = norm_name(name).lower()
    if not n or len(n) > 60:
        return None
    for k, v in MARKER_SPECS.items():
        ctx = v.context
        if ctx and ctx != context:
            continue
        if context == 'urine' and k in _URINE_EXCLUDED:
            continue
        if context == 'ecg' and not ctx:
            continue
        if any(r.search(n) for r in _MARKER_PATTERNS[k]):
            return k
    return None


def match_q(name: str) -> str | None:
    n = norm_name(name).lower()
    if len(n) > 60:
        return None
    for k in QUALITATIVE_SPECS:
        if any(r.search(n) for r in _QUALITATIVE_PATTERNS[k]):
            return k
    return None


def to_canon(key: str, value: float, unit: str | None) -> tuple[float, str | None, bool]:
    """convert value to the marker's canonical unit -> (value, unit, converted)"""
    cu, conv = MARKER_SPECS[key].canonical_unit, MARKER_SPECS[key].unit_factors
    u = (unit or '').strip().lower().replace('μ', 'µ').replace('mcg', 'µg').replace(' ', '')
    if not u or u == cu.lower():
        return value, cu, False
    for cu2, f in conv.items():
        if u == cu2.lower():
            return value * f, cu, True
    return value, unit, False


# plausible value window in the canonical unit (outside = OCR noise or other unit) + extra factors to try
PLAUSIBLE_RANGE = {
    'psa': (0, 100), 'vitd': (2, 200), 'b12': (40, 2500), 'folate': (1, 100), 'iron': (10, 400),
    'ferritin': (3, 5000), 'transf': (80, 600), 'tsat': (2, 100), 'glucose': (40, 500), 'hba1c': (3.5, 18),
    'chol': (60, 500), 'hdl': (15, 150), 'ldl': (20, 400), 'trig': (20, 2000), 'ggt': (3, 2000),
    'alt': (3, 2000), 'ast': (3, 2000), 'ap': (15, 1500), 'ldh': (60, 2000), 'bili': (0.1, 25),
    'crea': (0.3, 10), 'egfr': (5, 200), 'uric': (1, 15), 'tsh': (0.005, 60), 'protein': (40, 110),
    'alb_pct': (30, 80), 'a1_pct': (1, 10), 'a2_pct': (4, 20), 'wbc': (1, 60), 'rbc': (2, 8),
    'hgb': (5, 25), 'hct': (20, 70), 'mcv': (55, 130), 'mch': (15, 45), 'mchc': (25, 40), 'rdw': (9, 30),
    'plt': (20, 1500), 'mpv': (5, 15), 'neut_p': (15, 95), 'lymph_p': (3, 80), 'mono_p': (0.5, 30),
    'eos_p': (0, 30), 'baso_p': (0, 5), 'retic': (0.1, 10), 'u_sg': (1.0, 1.06), 'u_ph': (4, 9.5),
    'qrs': (50, 200), 'pq': (80, 400), 'qt': (250, 600), 'qtc': (300, 600), 'ecg_hr': (30, 200), 'ifob': (0, 5000),
    'bc_weight': (25, 300), 'bc_bmi': (10, 70), 'bc_fat_pct': (2, 70), 'bc_fat_kg': (1, 150),
    'bc_muscle_pct': (10, 80), 'bc_muscle_kg': (5, 100), 'bc_water_pct': (25, 80), 'bc_bone_kg': (0.5, 8),
    'bc_visc': (1, 60), 'bc_bmr': (500, 5000), 'bc_protein_pct': (5, 35),
}
EXTRA_SCALE_FACTORS = {'hgb': [0.1, 1.611], 'mchc': [0.1, 1.611], 'mch': [16.11], 'hct': [100.0], 'alt': [60.0], 'ast': [60.0],
         'ggt': [60.0], 'ap': [60.0], 'ldh': [60.0], 'crea': [1 / 88.4], 'glucose': [18.016],
         'chol': [38.67], 'hdl': [38.67], 'ldl': [38.67], 'trig': [88.57], 'uric': [1 / 59.48],
         'bili': [1 / 17.1], 'iron': [5.585], 'folate': [2.266], 'vitd': [1 / 2.496], 'b12': [0.738],
         'transf': [100.0], 'protein': [10.0]}


def plausible(key: str, value: float) -> bool:
    lo, hi = PLAUSIBLE_RANGE.get(key, (-1e18, 1e18))
    return lo <= value <= hi


def fix_scale(key: str, value: float) -> float | None:
    """value outside plausible window -> try known unit factors. returns factor or None"""
    if plausible(key, value):
        return 1.0
    for f in list(MARKER_SPECS[key].unit_factors.values()) + EXTRA_SCALE_FACTORS.get(key, []):
        if plausible(key, value * f):
            return f
    return None
