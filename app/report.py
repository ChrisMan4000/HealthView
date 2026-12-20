"""Doctor report: one printable PDF the user can take to an appointment.

German (default) or English, built from data\\data.json only - nothing is fetched and nothing is sent anywhere.
Needs reportlab (it is in libs\\, which hvserver adds to the path).

Sections: who the patient is, the values that are out of range, every current lab value, body
composition from the smart scale, diagnoses (ICD-10) and the most recent records.

The out-of-range test repeats the dashboard's rule (hv-session.js band() / sev()): a range printed on
the user's own lab report wins, else the typical range from hvscan/ranges.py; mild / moderate / severe
are the same 15% and 50% steps. Both sides must agree, so change them together.
"""
from __future__ import annotations

from typing import Any
import datetime as dt

from hvscan import ranges as RANGES

A4_MARGIN = 38
SEV_NAMES = {'de': ['im Bereich', 'leicht', 'mittel', 'stark'], 'en': ['in range', 'mild', 'moderate', 'severe']}
SEV_COLOR = ['#2e7d32', '#b58900', '#d2691e', '#c62828']

T: dict[str, dict[str, str]] = {
    'de': {
        'title': 'Arztbericht', 'sub': 'Zusammenfassung aus meinen eigenen Gesundheitsunterlagen',
        'disc': 'Automatisch aus eigenen Dokumenten erstellt. Allgemeine Informationen, keine Diagnose. '
                'Werte mit [OCR] wurden aus Fotos gelesen und sollten am Original geprüft werden.',
        'patient': 'Patient', 'name': 'Name', 'dob': 'Geburtsdatum', 'age': 'Alter', 'sex': 'Geschlecht',
        'height': 'Größe', 'weight': 'Gewicht', 'bmi': 'BMI', 'blood': 'Blutgruppe',
        'male': 'männlich', 'female': 'weiblich', 'unknown': 'nicht angegeben', 'years': 'Jahre',
        'oor': 'Werte außerhalb des Bereichs', 'oor_none': 'Alle aktuellen Werte liegen im Bereich.',
        'all': 'Alle aktuellen Laborwerte', 'body': 'Körperzusammensetzung (Waage)',
        'dx': 'Diagnosen (ICD-10) aus meinen Unterlagen', 'recent': 'Letzte Unterlagen',
        'marker': 'Wert', 'value': 'Messwert', 'unit': 'Einheit', 'range': 'Bereich', 'rsrc': 'Bereich laut',
        'date': 'Datum', 'level': 'Abweichung', 'group': 'Gruppe', 'code': 'Code', 'text': 'Text',
        'doc': 'Dokument', 'cat': 'Art', 'trend': 'Verlauf', 'since': 'seit', 'from_report': 'Befund',
        'gen': 'Erstellt am %s mit HealthView %s', 'page': 'Seite %d',
        'nodata': 'Keine Laborwerte in den Unterlagen gefunden.', 'low': 'zu niedrig', 'high': 'zu hoch',
        'typical': 'typisch',
    },
    'en': {
        'title': 'Doctor summary', 'sub': 'Summary built from my own health records',
        'disc': 'Built automatically from my own documents. General information, not a diagnosis. '
                'Values marked [OCR] were read from photos and should be checked against the original.',
        'patient': 'Patient', 'name': 'Name', 'dob': 'Date of birth', 'age': 'Age', 'sex': 'Sex',
        'height': 'Height', 'weight': 'Weight', 'bmi': 'BMI', 'blood': 'Blood group',
        'male': 'male', 'female': 'female', 'unknown': 'not set', 'years': 'years',
        'oor': 'Values out of range', 'oor_none': 'Every current value is in range.',
        'all': 'All current lab values', 'body': 'Body composition (smart scale)',
        'dx': 'Diagnoses (ICD-10) found in my records', 'recent': 'Most recent records',
        'marker': 'Test', 'value': 'Value', 'unit': 'Unit', 'range': 'Range', 'rsrc': 'Range from',
        'date': 'Date', 'level': 'Deviation', 'group': 'Group', 'code': 'Code', 'text': 'Text',
        'doc': 'Document', 'cat': 'Type', 'trend': 'Trend', 'since': 'since', 'from_report': 'report',
        'gen': 'Created %s with HealthView %s', 'page': 'Page %d',
        'nodata': 'No lab values found in the records.', 'low': 'too low', 'high': 'too high',
        'typical': 'typical',
    },
}


# German wording for the report. The dashboard translates the same texts in the browser (app/web/i18n-de.js);
# the PDF is built on the server, so it needs its own small table. test_report.py checks that no marker
# and no group is missing here, so a new marker in markers.py cannot slip through untranslated.
LABEL_DE: dict[str, str] = {
    'psa': 'PSA (Prostata-Antigen)', 'vitd': 'Vitamin D (25-OH)', 'b12': 'Vitamin B12', 'folate': 'Folsäure',
    'iron': 'Eisen', 'ferritin': 'Ferritin (Eisenspeicher)', 'transf': 'Transferrin', 'tsat': 'Transferrinsättigung',
    'glucose': 'Glukose (nüchtern)', 'hba1c': 'HbA1c (3-Monats-Zucker)', 'chol': 'Gesamtcholesterin',
    'hdl': 'HDL-Cholesterin', 'ldl': 'LDL-Cholesterin', 'trig': 'Triglyzeride', 'ggt': 'Gamma-GT (GGT)',
    'alt': 'ALT (GPT)', 'ast': 'AST (GOT)', 'ap': 'Alkalische Phosphatase', 'ldh': 'LDH', 'bili': 'Bilirubin (gesamt)',
    'crea': 'Kreatinin', 'egfr': 'eGFR (Nierenfilterrate)', 'uric': 'Harnsäure', 'tsh': 'TSH (Schilddrüse)',
    'protein': 'Gesamteiweiß', 'alb_pct': 'Albumin (Elektrophorese)', 'a1_pct': 'Alpha-1-Globulin',
    'a2_pct': 'Alpha-2-Globulin', 'wbc': 'Leukozyten (weiße Blutkörperchen)', 'rbc': 'Erythrozyten (rote Blutkörperchen)',
    'hgb': 'Hämoglobin', 'hct': 'Hämatokrit', 'mcv': 'MCV (Größe der roten Blutkörperchen)', 'mch': 'MCH',
    'mchc': 'MCHC', 'rdw': 'RDW', 'plt': 'Thrombozyten', 'mpv': 'MPV', 'neut_p': 'Neutrophile %',
    'lymph_p': 'Lymphozyten %', 'mono_p': 'Monozyten %', 'eos_p': 'Eosinophile %', 'baso_p': 'Basophile %',
    'retic': 'Retikulozyten %', 'u_sg': 'Urin: spezifisches Gewicht', 'u_ph': 'Urin: pH',
    'qrs': 'EKG: QRS-Dauer', 'pq': 'EKG: PQ-Zeit', 'qt': 'EKG: QT-Zeit', 'qtc': 'EKG: QTc (korrigiert)',
    'ecg_hr': 'EKG: Herzfrequenz', 'ifob': 'Stuhltest auf Blut (iFOBT)', 'bp': 'Blutdruck',
    'bc_weight': 'Gewicht (Waage)', 'bc_bmi': 'BMI (Waage)', 'bc_fat_pct': 'Körperfett',
    'bc_fat_kg': 'Fettmasse', 'bc_muscle_pct': 'Muskelanteil', 'bc_muscle_kg': 'Muskelmasse',
    'bc_water_pct': 'Körperwasser', 'bc_bone_kg': 'Knochenmasse', 'bc_visc': 'Viszeralfett-Index',
    'bc_bmr': 'Grundumsatz', 'bc_protein_pct': 'Proteinanteil (Waage)',
}
GROUP_DE: dict[str, str] = {
    'Tumour markers': 'Tumormarker', 'Vitamins & iron': 'Vitamine & Eisen', 'Metabolic': 'Stoffwechsel',
    'Lipids': 'Blutfette', 'Liver & kidney': 'Leber & Niere', 'Hormones': 'Hormone', 'Proteins': 'Eiweiße',
    'Blood count': 'Blutbild', 'Urine': 'Urin', 'ECG': 'EKG', 'Screening': 'Vorsorge',
    'Body composition': 'Körperzusammensetzung', 'Vitals': 'Vitalwerte', 'Other': 'Sonstige',
}
CAT_DE: dict[str, str] = {
    'lab': 'Laborbefund', 'imaging': 'Bildgebung', 'treatment': 'Behandlung', 'vaccination': 'Impfung',
    'dental': 'Zahn', 'sleep': 'Schlaf', 'prescription': 'Rezept', 'care': 'Pflege', 'legal': 'Formular',
    'invoice': 'Rechnung', 'photo': 'Foto', 'info': 'Info', 'document': 'Dokument', 'audio': 'Audio',
}
# the qualifier inside a ranges.Range src, e.g. 'TYPICAL RANGE (WOMEN)' -> '(Frau)'
QUAL_DE: dict[str, str] = {
    'WOMEN': 'Frau', 'UNDER 50': 'unter 50', '50-59': '50-59', '60-69': '60-69', '70+': '70+',
    'AGE 60+': 'ab 60', 'RESEARCH': '',
}


def label_of(lab: dict[str, Any], lang: str) -> str:
    """The marker name in the report's language."""
    key = str(lab.get('key') or '')
    if lang == 'de' and key in LABEL_DE:
        return LABEL_DE[key]
    return str(lab.get('label') or key)


def group_of(lab: dict[str, Any], lang: str) -> str:
    g = str(lab.get('group') or 'Other')
    return GROUP_DE.get(g, g) if lang == 'de' else g


def cat_of(cat: str, lang: str) -> str:
    c = str(cat or '')
    return CAT_DE.get(c, c) if lang == 'de' else c.upper()


def qualifier(src: str, lang: str) -> str:
    """'TYPICAL RANGE (WOMEN)' -> ' (Frau)' / ' (women)'. '' when the range is the plain one."""
    inside = src.partition('(')[2].rstrip(')').strip()
    if not inside or inside == 'RESEARCH':
        return ''
    return ' (%s)' % (QUAL_DE.get(inside, inside.lower()) if lang == 'de' else inside.lower())


def fmt_d(iso_s: str | None, lang: str) -> str:
    """ISO date -> 13.04.2026 (de) / 2026-04-13 (en). '-' when there is no date."""
    if not iso_s:
        return '-'
    s = str(iso_s)[:10]
    if lang != 'de' or len(s) != 10:
        return s
    return '%s.%s.%s' % (s[8:10], s[5:7], s[0:4])


def fmt_v(v: Any) -> str:
    """A measured value with as many decimals as it deserves."""
    try:
        f = float(v)
    except (TypeError, ValueError):
        return '-'
    a = abs(f)
    return ('%.0f' if a >= 100 else '%.1f' if a >= 10 else '%.2f' if a >= 1 else '%.3f') % f


def latest_per_key(labs: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    """The newest value of every marker."""
    out: dict[str, dict[str, Any]] = {}
    for lab in labs:
        k, d = lab.get('key'), lab.get('date') or ''
        if not k:
            continue
        if k not in out or (out[k].get('date') or '') <= d:
            out[k] = lab
    return out


def band(key: str, labs: list[dict[str, Any]], sex: str | None, age: int | None) -> dict[str, Any] | None:
    """The range to judge one marker by: the newest range printed on a report, else the typical one."""
    mine = sorted((x for x in labs if x.get('key') == key), key=lambda x: x.get('date') or '')
    for lab in reversed(mine):
        if lab.get('lo') is not None or lab.get('hi') is not None:
            return {'lo': lab.get('lo'), 'hi': lab.get('hi'), 'src': 'lab', 'date': lab.get('date')}
    r = RANGES.resolve(key, sex, age)
    if r and (r.lo is not None or r.hi is not None):
        return {'lo': r.lo, 'hi': r.hi, 'src': 'typical', 'date': None, 'note': r.src}
    return None


def severity(lab: dict[str, Any], b: dict[str, Any] | None) -> tuple[int, str]:
    """(level 0-3, 'low' | 'high' | '') for one value against its range. Mirrors sev() in hv-session.js."""
    raw = lab.get('value')
    if raw is None:
        return 0, ''
    try:
        v = float(raw)
    except (TypeError, ValueError):
        return 0, ''
    dev, direction = 0.0, ''
    if lab.get('key') == 'bp':
        dev = max((v - 130) / 130, (float(lab.get('value2') or 0) - 85) / 85)
        return (0 if dev <= 0 else 1 if dev < .08 else 2 if dev < .2 else 3), ('high' if dev > 0 else '')
    if b and b.get('lo') is not None and v < float(b['lo']):
        dev, direction = (float(b['lo']) - v) / max(1e-9, abs(float(b['lo']))), 'low'
    elif b and b.get('hi') is not None and v > float(b['hi']):
        dev, direction = (v - float(b['hi'])) / max(1e-9, abs(float(b['hi']))), 'high'
    op = str(lab.get('op') or '')
    if op.startswith('<') and direction == 'high':
        dev, direction = 0.0, ''
    if not direction and lab.get('flag') in ('low', 'high'):
        direction, dev = str(lab['flag']), .05
    if not direction:
        return 0, ''
    level = 1 if dev < .15 else 2 if dev < .5 else 3
    if lab.get('key') == 'psa' and direction == 'high':
        level = max(level, 2)
    if lab.get('key') == 'glucose' and v >= 126:
        level = max(level, 2)
    return level, direction


def range_text(b: dict[str, Any] | None) -> str:
    """A range as the doctor reads it: '30 - 300', '< 5.7' or '> 40'."""
    if not b:
        return '-'
    lo, hi = b.get('lo'), b.get('hi')
    if lo is not None and hi is not None:
        return '%s - %s' % (fmt_v(lo), fmt_v(hi))
    if hi is not None:
        return '< %s' % fmt_v(hi)
    if lo is not None:
        return '> %s' % fmt_v(lo)
    return '-'


def person_rows(person: dict[str, Any], t: dict[str, str], lang: str) -> list[list[str]]:
    """The patient block: name, birth date and age, sex, height, weight, BMI, blood group."""
    age = RANGES.age_on(person.get('dob'))
    sex = str(person.get('sex') or '')
    h = person.get('height_m')
    w = (person.get('weight') or [None, None])[1]
    rows = [[t['name'], str(person.get('name') or t['unknown'])],
            [t['dob'], fmt_d(person.get('dob'), lang) + ('' if age is None else '  (%d %s)' % (age, t['years']))],
            [t['sex'], t.get(sex, t['unknown'])],
            [t['height'], ('%d cm' % round(float(h) * 100)) if h else t['unknown']],
            [t['weight'], ('%s kg' % fmt_v(w)) if w else t['unknown']]]
    if h and w:
        rows.append([t['bmi'], fmt_v(float(w) / (float(h) ** 2))])
    rows.append([t['blood'], str(person.get('blood') or t['unknown'])])
    return rows


def build(data: dict[str, Any], lang: str = 'de') -> bytes:
    """data.json -> the PDF bytes. Raises ImportError when reportlab is not installed."""
    from reportlab.lib import colors
    from reportlab.lib.enums import TA_LEFT
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
    from reportlab.lib.units import mm
    from reportlab.platypus import KeepTogether, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
    import io

    lang = 'de' if str(lang).lower().startswith('de') else 'en'
    t = T[lang]
    person = data.get('person') or {}
    labs = [x for x in (data.get('labs') or []) if x.get('key') and x.get('value') is not None]
    sex, age = str(person.get('sex') or ''), RANGES.age_on(person.get('dob'))
    ss = getSampleStyleSheet()
    h1 = ParagraphStyle('h1x', parent=ss['Title'], fontSize=19, spaceAfter=2, alignment=TA_LEFT)
    h2 = ParagraphStyle('h2x', parent=ss['Heading2'], fontSize=12.5, spaceBefore=12, spaceAfter=4,
                        textColor=colors.HexColor('#14506b'))
    small = ParagraphStyle('smx', parent=ss['BodyText'], fontSize=8, leading=10.5, textColor=colors.HexColor('#555555'))
    body = ParagraphStyle('bdx', parent=ss['BodyText'], fontSize=8.3, leading=11)
    flow: list[Any] = [Paragraph(t['title'], h1), Paragraph(t['sub'], small), Spacer(1, 7), Paragraph(t['disc'], small)]

    def table(rows: list[list[Any]], widths: list[float], head: bool = True,
              row_colors: dict[int, str] | None = None) -> Table:
        tb = Table(rows, colWidths=widths, repeatRows=1 if head else 0, hAlign='LEFT')
        st: list[Any] = [('FONTSIZE', (0, 0), (-1, -1), 8.3), ('LEADING', (0, 0), (-1, -1), 10.5),
                         ('VALIGN', (0, 0), (-1, -1), 'TOP'), ('TOPPADDING', (0, 0), (-1, -1), 2.5),
                         ('BOTTOMPADDING', (0, 0), (-1, -1), 2.5),
                         ('LINEBELOW', (0, 0), (-1, -2), 0.25, colors.HexColor('#dddddd'))]
        if head:
            st += [('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
                   ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#eef4f8')),
                   ('LINEBELOW', (0, 0), (-1, 0), 0.6, colors.HexColor('#14506b'))]
        for i, hexcol in (row_colors or {}).items():
            st.append(('TEXTCOLOR', (0, i), (-1, i), colors.HexColor(hexcol)))
        tb.setStyle(TableStyle(st))
        return tb

    flow += [Paragraph(t['patient'], h2),
             table(person_rows(person, t, lang), [34 * mm, 70 * mm], head=False)]

    latest = latest_per_key(labs)
    bands = {k: band(k, labs, sex, age) for k in latest}
    sevs = {k: severity(lab, bands[k]) for k, lab in latest.items()}

    def lab_row(key: str, lab: dict[str, Any]) -> list[Any]:
        b, (lvl, direction) = bands.get(key), sevs[key]
        val = fmt_v(lab.get('value')) + ('/' + fmt_v(lab.get('value2')) if lab.get('value2') else '')
        note = SEV_NAMES[lang][lvl] if not direction else '%s, %s' % (t[direction], SEV_NAMES[lang][lvl])
        if not b:
            src = '-'
        elif b.get('src') == 'lab':
            # the date is only worth printing when the range came from an older report than the value
            same = b.get('date') == lab.get('date')
            src = t['from_report'] if same else '%s %s' % (t['from_report'], fmt_d(b.get('date'), lang))
        else:
            src = t['typical'] + qualifier(str(b.get('note') or ''), lang)
        return [Paragraph(label_of(lab, lang) + (' [OCR]' if lab.get('how') == 'ocr' else ''), body),
                val, str(lab.get('unit') or ''), range_text(b), Paragraph(src, body),
                fmt_d(lab.get('date'), lang), Paragraph(note, body)]

    head = [t['marker'], t['value'], t['unit'], t['range'], t['rsrc'], t['date'], t['level']]
    widths = [46 * mm, 16 * mm, 13 * mm, 22 * mm, 24 * mm, 20 * mm, 22 * mm]

    flow.append(Paragraph(t['oor'], h2))
    oor = sorted((k for k in latest if sevs[k][0] > 0 and not k.startswith('bc_')),
                 key=lambda k: (-sevs[k][0], label_of(latest[k], lang)))
    if not labs:
        flow.append(Paragraph(t['nodata'], body))
    elif not oor:
        flow.append(Paragraph(t['oor_none'], body))
    else:
        flow.append(table([head] + [lab_row(k, latest[k]) for k in oor], widths,
                          row_colors={i + 1: SEV_COLOR[sevs[k][0]] for i, k in enumerate(oor)}))

    rest = [k for k in latest if not k.startswith('bc_')]
    if rest:
        flow.append(Paragraph(t['all'], h2))
        groups: dict[str, list[str]] = {}
        for k in rest:
            groups.setdefault(group_of(latest[k], lang), []).append(k)
        for gname in sorted(groups):
            keys = sorted(groups[gname], key=lambda k: label_of(latest[k], lang))
            block: list[Any] = [Paragraph('<b>%s</b>' % gname, body),
                                table([head] + [lab_row(k, latest[k]) for k in keys], widths,
                                      row_colors={i + 1: SEV_COLOR[sevs[k][0]] for i, k in enumerate(keys) if sevs[k][0]}),
                                Spacer(1, 5)]
            flow += [KeepTogether(block)] if len(keys) <= 8 else block   # a long group may split over pages

    bc = [k for k in latest if k.startswith('bc_')]
    if bc:
        flow.append(Paragraph(t['body'], h2))
        brows: list[list[Any]] = [[t['marker'], t['value'], t['unit'], t['range'], t['date'], t['trend']]]
        for k in sorted(bc, key=lambda k: label_of(latest[k], lang)):
            lab, b = latest[k], bands.get(k)
            hist = sorted((x for x in labs if x.get('key') == k and x.get('date')), key=lambda x: str(x['date']))
            first = hist[0] if hist else lab
            try:
                delta = float(lab['value']) - float(first['value'])
            except (TypeError, ValueError, KeyError):
                delta = 0.0
            trend = '-' if abs(delta) < 1e-9 else '%s%s %s %s' % ('+' if delta > 0 else '-', fmt_v(abs(delta)),
                                                                  t['since'], fmt_d(first.get('date'), lang))
            brows.append([Paragraph(label_of(lab, lang), body), fmt_v(lab.get('value')),
                          str(lab.get('unit') or ''), range_text(b), fmt_d(lab.get('date'), lang), trend])
        flow.append(table(brows, [44 * mm, 17 * mm, 15 * mm, 22 * mm, 19 * mm, 47 * mm]))

    dx: dict[str, dict[str, Any]] = {}
    for d in (data.get('diagnoses') or []):
        code = str(d.get('code') or '').strip()
        if not code:
            continue
        cur = dx.get(code)
        if not cur or str(cur.get('date') or '') < str(d.get('date') or ''):
            dx[code] = d
    if dx:
        flow.append(Paragraph(t['dx'], h2))
        rows: list[list[Any]] = [[t['code'], t['text'], t['date']]]
        for code in sorted(dx):
            rows.append([code, Paragraph(str(dx[code].get('text') or '')[:200], body), fmt_d(dx[code].get('date'), lang)])
        flow.append(table(rows, [20 * mm, 112 * mm, 22 * mm]))

    events = [e for e in (data.get('events') or []) if e.get('date')]
    events.sort(key=lambda e: str(e['date']), reverse=True)
    if events:
        flow.append(Paragraph(t['recent'], h2))
        erows: list[list[Any]] = [[t['date'], t['doc'], t['cat']]]
        for e in events[:14]:
            erows.append([fmt_d(e.get('date'), lang), Paragraph(str(e.get('title') or '')[:160], body), cat_of(str(e.get('cat') or ''), lang)])
        flow.append(table(erows, [22 * mm, 110 * mm, 22 * mm]))

    made = t['gen'] % (fmt_d(dt.date.today().isoformat(), lang), str(data.get('version') or ''))

    def decorate(canvas: Any, doc: Any) -> None:
        canvas.saveState()
        canvas.setFont('Helvetica', 7.5)
        canvas.setFillColor(colors.HexColor('#777777'))
        canvas.drawString(A4_MARGIN, 18, made)
        canvas.drawRightString(A4[0] - A4_MARGIN, 18, t['page'] % canvas.getPageNumber())
        canvas.restoreState()

    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=A4_MARGIN, rightMargin=A4_MARGIN,
                            topMargin=A4_MARGIN, bottomMargin=34, author='HealthView',
                            title='%s - %s' % (t['title'], person.get('name') or 'HealthView'))
    doc.build(flow, onFirstPage=decorate, onLaterPages=decorate)
    return buf.getvalue()


def filename(person: dict[str, Any], lang: str = 'de') -> str:
    """A download name the user recognises: Arztbericht-Name-2026-12-03.pdf."""
    import re
    stem = 'Arztbericht' if str(lang).lower().startswith('de') else 'doctor-summary'
    name = re.sub(r'[^A-Za-z0-9_-]+', '-', str((person or {}).get('name') or '')).strip('-')
    return '%s%s-%s.pdf' % (stem, '-' + name if name else '', dt.date.today().isoformat())
