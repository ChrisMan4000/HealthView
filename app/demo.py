"""HealthView demo patient: a random, completely invented person with realistic files.

build(dest, seed=None) writes lab reports, doctor letters, invoices and an Apple Health export
into <dest> and returns {'name', 'sex', 'dob', 'root', 'weight_kg', 'weight_date'}. Everything is made up. The person is
random on every call unless a seed is given: the same seed gives the same person.
Needs: reportlab (listed in requirements.txt).
"""
from __future__ import annotations
from typing import Any
import datetime as dt
import io
import random
import zipfile
from pathlib import Path

FIRST_M = ['Jonas', 'Lukas', 'Felix', 'Paul', 'Leon', 'Stefan', 'Thomas', 'Markus', 'Jan', 'Tobias', 'Martin', 'Daniel']
FIRST_F = ['Anna', 'Laura', 'Julia', 'Sophie', 'Lena', 'Katharina', 'Sabine', 'Petra', 'Marie', 'Claudia', 'Nina', 'Eva']
LAST = ['Mustermann', 'Beispiel', 'Testmann', 'Demo', 'Muster', 'Probe', 'Vorlage', 'Exempel', 'Probst', 'Musterberg']
DOC_LAST = ['Beispiel', 'Probe', 'Musterdoktor', 'Vorlage', 'Testfeld']
DOC_FIRST = ['Anna', 'Peter', 'Sabine', 'Michael', 'Katrin', 'Jürgen']

# name, unit, lo, hi, kind (range/upper/lower), decimals, male-only/female overrides
MARKERS = [
    ('Cholesterin gesamt', 'mg/dl', None, 200, 'upper', 0), ('LDL-Cholesterin', 'mg/dl', None, 116, 'upper', 0),
    ('HDL-Cholesterin', 'mg/dl', 40, None, 'lower', 0), ('Triglyceride', 'mg/dl', None, 150, 'upper', 0),
    ('Glukose nüchtern', 'mg/dl', 70, 99, 'range', 0), ('HbA1c', '%', 4.0, 5.6, 'range', 1),
    ('Kreatinin', 'mg/dl', (0.7, 0.5), (1.2, 0.9), 'range', 2), ('GFR (CKD-EPI)', 'ml/min', 90, None, 'lower', 0),
    ('Harnsäure', 'mg/dl', (3.4, 2.4), (7.0, 5.7), 'range', 1), ('GPT (ALT)', 'U/l', None, (50, 35), 'upper', 0),
    ('GOT (AST)', 'U/l', None, (50, 35), 'upper', 0), ('Gamma-GT', 'U/l', None, (60, 40), 'upper', 0),
    ('Bilirubin gesamt', 'mg/dl', None, 1.2, 'upper', 2), ('TSH', 'mU/l', 0.4, 4.0, 'range', 2),
    ('Ferritin', 'ng/ml', (30, 15), (400, 150), 'range', 0), ('Eisen', 'µg/dl', 60, 170, 'range', 0),
    ('Vitamin D (25-OH)', 'ng/ml', 30, 100, 'range', 0), ('Vitamin B12', 'pg/ml', 200, 900, 'range', 0),
    ('Hämoglobin', 'g/dl', (13.5, 12.0), (17.5, 15.5), 'range', 1), ('Hämatokrit', '%', (40, 36), (52, 46), 'range', 0),
    ('Erythrozyten', 'T/l', (4.3, 3.9), (5.7, 5.2), 'range', 2), ('Leukozyten', 'G/l', 4.0, 10.0, 'range', 1),
    ('Thrombozyten', 'G/l', 150, 400, 'range', 0), ('MCV', 'fl', 80, 96, 'range', 0),
]
PSA = ('PSA', 'ng/ml', None, 4.0, 'upper', 2)

# Invented, everyday findings. Deliberately a broad pool of harmless, common conditions; each demo patient gets a random few.
DIAGNOSES = [
    ('J00', 'Akute Rhinopharyngitis [Erkältungsschnupfen]', 'Befund: Erkältung, symptomatische Therapie, Wiedervorstellung bei Fieber.'),
    ('J20.9', 'Akute Bronchitis, nicht näher bezeichnet', 'Befund: akute Bronchitis, Inhalation und Ruhe empfohlen.'),
    ('J03.9', 'Akute Tonsillitis, nicht näher bezeichnet', 'Befund: Mandelentzündung, Halsschmerzen seit 3 Tagen, Schmerzmittel bei Bedarf.'),
    ('S93.4', 'Verstauchung und Zerrung des oberen Sprunggelenkes', 'Befund: Supinationstrauma links, Bandage für 2 Wochen.'),
    ('M75.1', 'Läsion der Rotatorenmanschette', 'Befund: Schulterschmerz rechts bei Überkopfarbeit, Physiotherapie verordnet.'),
    ('M77.1', 'Epicondylitis radialis humeri', 'Befund: Tennisarm rechts, Schonung und Dehnübungen.'),
    ('M17.1', 'Sonstige primäre Gonarthrose', 'Befund: Arthrose rechtes Knie, Grad II, Beschwerden belastungsabhängig.'),
    ('M25.5', 'Gelenkschmerz', 'Befund: Gelenkschmerz Handgelenk links ohne Erguss, Kontrolle bei Verschlechterung.'),
    ('N39.0', 'Harnwegsinfektion, Lokalisation nicht näher bezeichnet', 'Befund: unkomplizierter Harnwegsinfekt, Antibiotikum für 3 Tage.'),
    ('L20.8', 'Sonstige atopische [endogene] Ekzeme', 'Befund: Neurodermitis, Hautpflege und Cortison-Salbe bei Schüben.'),
    ('L30.9', 'Dermatitis, nicht näher bezeichnet', 'Befund: Kontaktekzem Hände, Hautschutz empfohlen.'),
    ('H52.1', 'Myopie', 'Befund: Kurzsichtigkeit, neue Brillenstärke verordnet.'),
    ('H52.4', 'Presbyopie', 'Befund: Altersweitsichtigkeit, Lesebrille verordnet.'),
    ('H10.9', 'Konjunktivitis, nicht näher bezeichnet', 'Befund: Bindehautentzündung, Augentropfen für 5 Tage.'),
    ('G43.9', 'Migräne, nicht näher bezeichnet', 'Beurteilung: Migräne ohne Aura, Triptan bei Bedarf, Kopfschmerztagebuch.'),
    ('E04.1', 'Nichttoxischer solitärer Schilddrüsenknoten', 'Befund: kleiner Schilddrüsenknoten, unauffällig, Kontrolle in 12 Monaten.'),
    ('K80.2', 'Gallenblasenstein ohne Cholezystitis', 'Befund: Zufallsbefund Gallenstein, beschwerdefrei, keine Therapie nötig.'),
    ('A09.9', 'Gastroenteritis, nicht näher bezeichnet', 'Befund: Magen-Darm-Infekt, Flüssigkeit und Schonkost.'),
    ('I83.9', 'Varizen der unteren Extremitäten ohne Ulzeration', 'Befund: Besenreiser und leichte Krampfadern, Kompressionsstrümpfe empfohlen.'),
    ('D22.9', 'Melanozytennävus, nicht näher bezeichnet', 'Befund: Muttermal Rücken unauffällig, jährliche Hautkrebsvorsorge.'),
    ('Z00.0', 'Allgemeine medizinische Untersuchung', 'Befund: Check-up ohne auffällige Befunde.'),
    ('R51', 'Kopfschmerz', 'Befund: Spannungskopfschmerz, Bewegung und Entspannung empfohlen.'),
]
INVOICES = [
    ('Physiotherapie Beispiel GmbH', 'Manuelle Therapie', 6, (24, 34)), ('Apotheke Musterstadt', 'Zuzahlung Rezept', 1, (10, 28)),
    ('Zahnarztpraxis Musterstadt', 'Professionelle Zahnreinigung', 1, (70, 140)),
    ('Hausarztpraxis Dr. med. Anna Testfeld', 'Check-up Beratung, Arzt-Konsultation', 1, (45, 120)),
]

# Invented imaging studies: (file stem, institution, title, report lines)
IMAGING = [
    ('MRT_LWS', 'Radiologie am Musterplatz', 'MRT der Lendenwirbelsäule', [
        'Technik: MRT in T1- und T2-Wichtung, sagittal und axial.',
        'Befund: Bandscheibenprotrusion L4/L5 bei erhaltener Wirbelkörperhöhe.',
        'Beurteilung: Leichte Protrusion L4/L5, passend zu den belastungsabhängigen Beschwerden.']),
    ('Roentgen_Schulter_rechts', 'Radiologie am Musterplatz', 'Röntgen Schulter rechts', [
        'Technik: Aufnahme in zwei Ebenen.',
        'Befund: Gelenkspalt regelrecht, Weichteile ruhig.',
        'Beurteilung: Beginnende Arthrose im Schultereckgelenk, Grad I.']),
    ('Ultraschall_Oberbauch', 'Hausarztpraxis Dr. med. Anna Testfeld', 'Ultraschall Oberbauch', [
        'Technik: Sonographie des Oberbauchs im Liegen.',
        'Befund: Leber homogen, Gallenblase schlank, Nieren beidseits regelrecht.',
        'Beurteilung: Leichte Fettleber, Kontrolle in 12 Monaten empfohlen.']),
    ('CT_Thorax', 'Klinikum Musterstadt', 'CT Thorax', [
        'Technik: Spiral-CT nach Kontrastmittelgabe.',
        'Befund: Lungengerüst regelrecht belüftet, Mediastinum schlank.',
        'Beurteilung: Altersentsprechender Thorax, Verlaufskontrolle nicht erforderlich.']),
    ('MRT_Knie_links', 'Radiologie am Musterplatz', 'MRT Knie links', [
        'Technik: MRT in drei Ebenen.',
        'Befund: Innenmeniskus mit beginnender Degeneration, Bandapparat intakt.',
        'Beurteilung: Degenerative Veränderung des Innenmeniskus, Arthrose Grad I.']),
    ('Sonographie_Schilddruese', 'Hausarztpraxis Dr. med. Peter Beispiel', 'Sonographie der Schilddrüse', [
        'Technik: Sonographie im Längs- und Querschnitt.',
        'Befund: Schilddrüsenvolumen normwertig, ein echoarmer Knoten von 7 mm rechts.',
        'Beurteilung: Kleiner Schilddrüsenknoten, Kontrolle in 12 Monaten.']),
]

VACCINES = [('Tetanus / Diphtherie', 'Td-Impfstoff Muster'), ('Masern-Mumps-Röteln', 'MMR-Impfstoff Beispiel'),
            ('FSME (Zecken)', 'FSME-Impfstoff Probe'), ('Influenza (Grippe)', 'Grippe-Impfstoff Muster'),
            ('Corona / COVID-19', 'COVID-19-Impfstoff Beispiel'), ('Hepatitis A und B', 'Kombi-Impfstoff Vorlage')]

# One-off documents: (folder, file stem, title, institution, lines builder key)
INFECTION_ROWS = [('HIV-1/2-Antikörper', 'negativ'), ('HBs-Antigen (Hepatitis B)', 'negativ'),
                  ('HCV-Antikörper (Hepatitis C)', 'negativ'), ('TPHA (Syphilis)', 'negativ'),
                  ('Chlamydia trachomatis', 'negativ')]



def _num(v: float, d: int) -> str:
    return ('%.*f' % (d, v)).replace('.', ',')


def _pick(x: Any, f: bool) -> Any:
    return x[1 if f else 0] if isinstance(x, tuple) else x


def _lab_series(rnd: random.Random, female: bool, n: int) -> tuple[list[Any], dict[int, list[float]]]:
    """-> (markers, series): the marker list used (PSA only for men) and {marker index: [one value per visit]}.
    A few markers are pushed out of range on purpose."""
    # markers that may be pushed out of range: random 2-5 from a broad set (never the ones that are often abnormal in real people's files)
    allm0 = list(MARKERS) + ([] if female else [PSA])
    skip = {'Vitamin D (25-OH)', 'Hämatokrit', 'Eisen', 'Ferritin', 'Vitamin B12', 'Triglyceride'}
    cand = [i for i, m in enumerate(allm0) if m[0] not in skip]
    issues = set(rnd.sample(cand, rnd.randint(3, 6)))
    first_bad = max(0, n - 3)          # an issue marker leaves its range only in the last reports
    drift = 8.0 / max(1, n)            # the slow trend keeps its size however many visits there are

    def ramp(k: int) -> float:
        return 0.0 if k < first_bad else (k - first_bad + 1) / max(1, n - first_bad)

    def series(pos: float, step: float, bad: float, keep: tuple[float, float]) -> list[float]:
        # one marker over all visits: a healthy one stays inside `keep`, an issue one drifts out at the end
        vals = []
        for k in range(n):
            f = pos + step * k + rnd.gauss(0, .04)
            vals.append(min(keep[1], max(keep[0], f)) + bad * ramp(k))
        return vals

    out = {}
    allm = list(MARKERS) + ([] if female else [PSA])
    for i, (name, unit, lo, hi, kind, dec) in enumerate(allm):
        lo, hi = _pick(lo, female), _pick(hi, female)
        issue = i in issues
        if kind == 'range':
            f = series(rnd.gauss(.45, .17), rnd.gauss(0, .07) * drift, (rnd.choice((-.7, 1.4)) if issue else 0), (.08, .92))
            vals = [lo + (hi - lo) * x for x in f]
        elif kind == 'upper':
            f = series(rnd.gauss(.62, .15), rnd.gauss(-.03, .06) * drift, (.65 if issue else 0), (.2, .93))
            vals = [hi * x for x in f]
        else:
            f = series(rnd.gauss(1.45, .2), rnd.gauss(0, .05) * drift, (-.55 if issue else 0), (1.07, 2.0))
            vals = [lo * x for x in f]
        out[i] = [max(v, 0.05 if dec else 1) for v in vals]
    return allm, out


def _pdf(path: Path, story: list[Any]) -> None:
    from reportlab.lib.pagesizes import A4
    from reportlab.platypus import SimpleDocTemplate
    path.parent.mkdir(parents=True, exist_ok=True)
    SimpleDocTemplate(str(path), pagesize=A4).build(story)


def _lab_pdf(path: Path, who: str, day: dt.date, rows: list[list[Any]]) -> None:
    from reportlab.lib import colors
    from reportlab.lib.styles import getSampleStyleSheet
    from reportlab.platypus import Paragraph, Spacer, Table, TableStyle
    ss = getSampleStyleSheet()
    tb = Table([['Untersuchung', 'Ergebnis', 'Einheit', 'Referenzbereich']] + rows, hAlign='LEFT')
    tb.setStyle(TableStyle([('GRID', (0, 0), (-1, -1), .3, colors.grey), ('BACKGROUND', (0, 0), (-1, 0), colors.lightgrey)]))
    _pdf(path, [Paragraph('Laborbefund - Muster-Labor Beispielstadt', ss['Title']),
                Paragraph(who, ss['Normal']), Paragraph('Probenentnahme: ' + day.strftime('%d.%m.%Y'), ss['Normal']),
                Spacer(1, 12), tb])


def _text_pdf(path: Path, title: str, lines: list[str]) -> None:
    from reportlab.lib.styles import getSampleStyleSheet
    from reportlab.platypus import Paragraph, Spacer
    ss = getSampleStyleSheet()
    story = [Paragraph(title, ss['Title'])]
    for ln in lines:
        story.append(Spacer(1, 5) if not ln else Paragraph(ln.replace('&', '&amp;').replace('<', '&lt;'), ss['Normal']))
    _pdf(path, story)


def _apple_xml(rnd: random.Random, female: bool, dob: dt.date, h_m: float, w0: float, days: int, today: dt.date) -> bytes:
    R = []
    add = lambda t, u, d, hh, v: R.append(  # noqa: E731
        '<Record type="HKQuantityTypeIdentifier%s" sourceName="iPhone" unit="%s" startDate="%s %02d:%02d:00 +0100" '
        'endDate="%s %02d:%02d:30 +0100" value="%s"/>' % (t, u, d, hh, rnd.randint(0, 59), d, hh, rnd.randint(0, 59), v))
    steps0 = rnd.uniform(5200, 10500)
    rhr0 = rnd.uniform(53, 70)
    w = w0
    start = today - dt.timedelta(days=days)
    for k in range(days + 1):
        d = start + dt.timedelta(days=k)
        ds = d.isoformat()
        wk = d.weekday() >= 5
        steps = max(1200, rnd.gauss(steps0 * (.85 if wk else 1.05), steps0 * .22) + 900 * (k / days))
        add('StepCount', 'count', ds, 20, int(steps))
        add('DistanceWalkingRunning', 'km', ds, 20, '%.2f' % (steps * (.0007 if female else .00076)))
        add('ActiveEnergyBurned', 'kcal', ds, 20, int(steps * .042 + rnd.gauss(80, 40)))
        add('AppleExerciseTime', 'min', ds, 20, max(0, int(steps / 300 + rnd.gauss(0, 6))))
        add('FlightsClimbed', 'count', ds, 20, max(0, int(rnd.gauss(8, 4))))
        rhr = rhr0 - 4 * (k / days) + rnd.gauss(0, 1.6)
        add('RestingHeartRate', 'count/min', ds, 7, int(rhr))
        for hh in (9, 13, 17, 21):
            add('HeartRate', 'count/min', ds, hh, int(rhr + rnd.uniform(8, 45)))
        add('HeartRateVariabilitySDNN', 'ms', ds, 6, '%.1f' % max(15, rnd.gauss(46, 12)))
        if k % 7 == 0:
            w += rnd.gauss(-.05, .35)
            add('BodyMass', 'kg', ds, 7, '%.1f' % w)
            add('BloodPressureSystolic', 'mmHg', ds, 8, int(rnd.gauss(124, 9)))
            add('BloodPressureDiastolic', 'mmHg', ds, 8, int(rnd.gauss(80, 6)))
            add('OxygenSaturation', '%', ds, 8, '%.2f' % rnd.uniform(.95, .995))
        if k % 30 == 0:
            add('VO2Max', 'mL/min·kg', ds, 12, '%.1f' % rnd.uniform(31, 46))
        if rnd.random() < .93:
            hrs = max(4.5, min(9.5, rnd.gauss(7.1, .9)))
            a = dt.datetime.combine(d, dt.time(0, 0)) - dt.timedelta(hours=1) + dt.timedelta(minutes=rnd.randint(0, 50))
            b = a + dt.timedelta(hours=hrs)
            R.append('<Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="iPhone" '
                     'value="HKCategoryValueSleepAnalysisAsleepCore" startDate="%s +0100" endDate="%s +0100"/>'
                     % (a.strftime('%Y-%m-%d %H:%M:%S'), b.strftime('%Y-%m-%d %H:%M:%S')))
    add('Height', 'cm', start.isoformat(), 8, int(h_m * 100))
    bt = rnd.choice(['A', 'B', 'AB', 'O']) + rnd.choice(['Positive', 'Positive', 'Negative'])
    me = ('<Me HKCharacteristicTypeIdentifierDateOfBirth="%s" HKCharacteristicTypeIdentifierBiologicalSex="HKBiologicalSex%s" '
          'HKCharacteristicTypeIdentifierBloodType="HKBloodType%s"/>' % (dob.isoformat(), 'Female' if female else 'Male', bt))
    return ('<?xml version="1.0" encoding="UTF-8"?>\n<HealthData locale="de_DE">\n' + me + '\n' + '\n'.join(R) + '\n</HealthData>\n').encode('utf-8')



def _photos(rnd: random.Random, dest: Path, today: dt.date, n: int) -> None:
    """A handful of invented 'phone photos' so the record archive has a photo lane. Skipped if Pillow is missing."""
    try:
        from PIL import Image, ImageDraw
    except ImportError:
        return
    out = dest / 'Fotos'
    out.mkdir(parents=True, exist_ok=True)
    for _ in range(n):
        day = today - dt.timedelta(days=rnd.randint(5, 6 * 365))
        w, h = 640, 480
        base = (rnd.randint(40, 170), rnd.randint(40, 170), rnd.randint(40, 170))
        img = Image.new('RGB', (w, h), base)
        dr = ImageDraw.Draw(img)
        for _b in range(rnd.randint(6, 14)):           # soft invented shapes - no real content
            x, y = rnd.randint(0, w), rnd.randint(0, h)
            r = rnd.randint(20, 140)
            c = tuple(min(255, max(0, v + rnd.randint(-60, 60))) for v in base)
            dr.ellipse([x - r, y - r, x + r, y + r], fill=c)
        img.save(out / ('Foto_%s_%04d.jpg' % (day.isoformat(), rnd.randint(1, 9999))), quality=70)


def _extras(rnd: random.Random, dest: Path, who: str, today: dt.date) -> None:
    """Invented imaging, vaccination, dental, sleep, therapy, care, legal and info papers."""
    def day_back(a: int, b: int) -> dt.date:
        return today - dt.timedelta(days=rnd.randint(a, b))

    # imaging reports
    for stem, inst, title, lines in rnd.sample(IMAGING, rnd.randint(3, len(IMAGING))):
        d = day_back(60, 9 * 365)
        _text_pdf(dest / 'Bildgebung' / ('%s_%s.pdf' % (stem, d.isoformat())), '%s - %s' % (title, inst), [
            who, 'Untersuchungsdatum: ' + d.strftime('%d.%m.%Y'), ''] + lines + [
            '', 'Dr. med. %s %s' % (rnd.choice(DOC_FIRST), rnd.choice(DOC_LAST)), 'Fachärztin / Facharzt für Radiologie'])

    # vaccination certificates
    for vacc, product in rnd.sample(VACCINES, rnd.randint(3, len(VACCINES))):
        d = day_back(30, 12 * 365)
        _text_pdf(dest / 'Impfungen' / ('Impfbescheinigung_%s_%s.pdf' % (vacc.split()[0].replace('/', ''), d.isoformat())),
                  'Impfbescheinigung - Hausarztpraxis Dr. med. Anna Testfeld', [
            who, 'Impfdatum: ' + d.strftime('%d.%m.%Y'), '', 'Impfung: ' + vacc, 'Impfstoff: ' + product,
            'Chargennummer: %s%04d' % (rnd.choice('ABCDEFGH'), rnd.randint(1, 9999)), '',
            'Dr. med. %s %s' % (rnd.choice(DOC_FIRST), rnd.choice(DOC_LAST))])

    # dental check-ups
    for _ in range(rnd.randint(2, 4)):
        d = day_back(40, 8 * 365)
        _text_pdf(dest / 'Zahnarzt' / ('Zahnarzt_Kontrolle_%s.pdf' % d.isoformat()), 'Zahnarztpraxis Musterstadt - Kontrolle', [
            who, 'Datum: ' + d.strftime('%d.%m.%Y'), '', 'PSI-Werte: 1 / 1 / 2 / 1 / 2 / 1',
            'Beurteilung: Leichte Zahnfleischentzündung im Seitenzahnbereich, Zahnreinigung empfohlen.',
            'Nächste Kontrolle in 6 Monaten.', '', 'Dr. med. dent. Peter Probe'])

    # sleep report
    d = day_back(200, 6 * 365)
    _text_pdf(dest / 'Schlaf' / ('Schlafzentrum_Bericht_%s.pdf' % d.isoformat()), 'Schlafzentrum Musterstadt - Bericht', [
        who, 'Messnacht: ' + d.strftime('%d.%m.%Y'), '', 'Apnoe-Hypopnoe-Index (AHI): %d/h' % rnd.randint(6, 14),
        'Mittlere Sauerstoffsättigung: %d %%' % rnd.randint(92, 96),
        'Beurteilung: Leichte obstruktive Schlafapnoe, Gewichtsreduktion und Seitenlage empfohlen.', '',
        'Dr. med. %s %s' % (rnd.choice(DOC_FIRST), rnd.choice(DOC_LAST))])

    # physiotherapy report
    d = day_back(30, 5 * 365)
    _text_pdf(dest / 'Therapie' / ('Physiotherapie_Bericht_%s.pdf' % d.isoformat()), 'Physiotherapie Beispiel GmbH - Bericht', [
        who, 'Datum: ' + d.strftime('%d.%m.%Y'), '', 'Verordnung: 6x Manuelle Therapie, Rücken.',
        'Beurteilung: Beweglichkeit der Lendenwirbelsäule deutlich gebessert, Übungsprogramm für zu Hause.', '',
        'Physiotherapie Beispiel GmbH'])

    # care / Pflege
    d = day_back(100, 7 * 365)
    _text_pdf(dest / 'Pflege' / ('Pflege_Beratungsbesuch_%s.pdf' % d.isoformat()), 'Pflegedienst Musterstadt', [
        who, 'Datum: ' + d.strftime('%d.%m.%Y'), '', 'Beratungsbesuch nach § 37 Abs. 3 SGB XI.',
        'Alltag selbstständig, kein Unterstützungsbedarf festgestellt.', '', 'Pflegedienst Musterstadt'])

    # legal / official certificate
    d = day_back(100, 10 * 365)
    _text_pdf(dest / 'Dokumente' / ('Bescheinigung_Fahrerlaubnis_%s.pdf' % d.isoformat()),
              'Ärztliche Bescheinigung - Hausarztpraxis Dr. med. Anna Testfeld', [
        who, 'Datum: ' + d.strftime('%d.%m.%Y'), '',
        'Bescheinigung über die gesundheitliche Eignung zum Führen von Kraftfahrzeugen.',
        'Sehvermögen und Allgemeinzustand geprüft.', '', 'Dr. med. %s %s' % (rnd.choice(DOC_FIRST), rnd.choice(DOC_LAST))])

    # info leaflet
    d = day_back(100, 4 * 365)
    _text_pdf(dest / 'Info' / ('Ratgeber_Pollenflugkalender_%s.pdf' % d.isoformat()), 'Ratgeber - Pollenflugkalender', [
        'Pollenflugkalender für das Jahr %d.' % d.year, '', 'Hasel und Erle: Februar bis April.',
        'Birke: April bis Mai.', 'Gräser: Mai bis August.', 'Beifuß und Ambrosia: Juli bis September.'])

    # prescription
    d = day_back(20, 3 * 365)
    _text_pdf(dest / 'Rezepte' / ('Rezept_%s.pdf' % d.isoformat()), 'Rezept - Hausarztpraxis Dr. med. Anna Testfeld', [
        who, 'Datum: ' + d.strftime('%d.%m.%Y'), '', 'Rp. Ibuprofen 400 mg, N1, 1-1-1 bei Bedarf.', '',
        'Dr. med. %s %s' % (rnd.choice(DOC_FIRST), rnd.choice(DOC_LAST))])

    # genetics report (haemochromatosis gene, a common harmless carrier result)
    d = day_back(300, 9 * 365)
    variant, zyg = rnd.choice([('H63D', 'heterozygot'), ('C282Y', 'heterozygot'), ('H63D', 'homozygot'), ('S65C', 'heterozygot')])
    _text_pdf(dest / 'Labor' / ('Laborbefund_Genetik_%s.pdf' % d.isoformat()), 'Humangenetik - Muster-Labor Beispielstadt', [
        who, 'Eingangsdatum: ' + d.strftime('%d.%m.%Y'), '', 'Untersuchung: HFE-Gen (Hämochromatose).',
        'Ergebnis: Variante %s %s nachgewiesen.' % (variant, zyg),
        'Beurteilung: %s Anlageträger für %s, klinisch meist ohne Bedeutung.' % (zyg.capitalize(), variant), '',
        'Dr. rer. nat. %s %s' % (rnd.choice(DOC_FIRST), rnd.choice(DOC_LAST)), 'Fachhumangenetik'])


def build(dest: str | Path, seed: int | None = None) -> dict[str, Any]:
    """Write the demo files into dest. Random person unless seed is given (same seed, same person).
    Returns {'name', 'sex', 'dob', 'root', 'weight_kg', 'weight_date'}."""
    rnd = random.Random(seed)
    dest = Path(dest)
    dest.mkdir(parents=True, exist_ok=True)
    today = dt.date.today()
    female = rnd.random() < .5
    first = rnd.choice(FIRST_F if female else FIRST_M)
    name = '%s %s' % (first, rnd.choice(LAST))
    age = rnd.randint(34, 68)
    dob = dt.date(today.year - age, rnd.randint(1, 12), rnd.randint(1, 28))
    h_m = round(rnd.gauss(1.66 if female else 1.79, .06), 2)
    bmi = min(35, max(20, rnd.gauss(26, 3.3)))
    w0 = round(bmi * h_m * h_m, 1)
    who = 'Patient%s: %s, geb. %s, %s' % ('in' if female else '', name, dob.strftime('%d.%m.%Y'), 'weiblich' if female else 'männlich')

    # lab reports: 13-17 visits over about 16 years, the last one 3-10 weeks ago
    nvis = rnd.randint(13, 17)
    last = today - dt.timedelta(days=rnd.randint(20, 70))
    gap = 16 * 365 // nvis
    visits = sorted(last - dt.timedelta(days=gap * i + rnd.randint(-40, 40)) for i in range(nvis))
    allm, series = _lab_series(rnd, female, nvis)
    infect_on = set(rnd.sample(range(nvis), min(nvis, rnd.randint(2, 3))))
    for vi, day in enumerate(visits):
        rows = []
        for i, (mname, unit, lo, hi, kind, dec) in enumerate(allm):
            if rnd.random() < .12 and i > 3:
                continue
            lo_, hi_ = _pick(lo, female), _pick(hi, female)
            ref = ('%s - %s' % (_num(lo_, dec), _num(hi_, dec)) if kind == 'range' else
                   '< ' + _num(hi_, dec) if kind == 'upper' else '> ' + _num(lo_, dec))
            rows.append([mname, _num(series[i][vi], dec), unit, ref])
        if vi in infect_on:      # infection screening comes with a few of the visits
            rows += [[nm, res, '', 'negativ'] for nm, res in INFECTION_ROWS]
        _lab_pdf(dest / 'Labor' / ('Laborbefund_%s.pdf' % day.isoformat()), who, day, rows)

    # doctor letters
    docs = rnd.sample(DIAGNOSES, rnd.randint(7, 11))
    for icd, text, finding in docs:
        day = today - dt.timedelta(days=rnd.randint(40, 5000))
        dr = 'Dr. med. %s %s' % (rnd.choice(DOC_FIRST), rnd.choice(DOC_LAST))
        _text_pdf(dest / 'Arztbriefe' / ('Arztbrief_%s_%s.pdf' % (icd.replace('.', ''), day.isoformat())), 'Arztbrief - Klinikum Musterstadt', [
            who, 'Datum: ' + day.strftime('%d.%m.%Y'), '',
            'Sehr geehrte Kolleginnen und Kollegen,', 'wir berichten über die ambulante Vorstellung.', '', 'Diagnosen:',
            '%s G | %s' % (icd, text), '', finding, '', 'Mit freundlichen Grüßen', dr, 'Fachärztin / Facharzt für Innere Medizin'])

    # invoices
    for k in range(rnd.randint(7, 11)):
        inst, what, qty, (p0, p1) = rnd.choice(INVOICES)
        day = today - dt.timedelta(days=rnd.randint(10, 3200))
        unit_p = round(rnd.uniform(p0, p1), 2)
        total = round(unit_p * qty, 2)
        _text_pdf(dest / 'Rechnungen' / ('Rechnung_%s_%s.pdf' % (inst.split()[0], day.isoformat())), inst, [
            'Rechnung Nr. %d-%04d' % (day.year, rnd.randint(1, 9999)), 'Datum: ' + day.strftime('%d.%m.%Y'), who, '',
            '%dx %s à %s €' % (qty, what, _num(unit_p, 2)), '', 'Gesamtbetrag: %s €' % _num(total, 2)])

    _extras(rnd, dest, who, today)
    _photos(rnd, dest, today, rnd.randint(10, 18))

    # Apple Health export (about 14 months of daily data)
    xml = _apple_xml(rnd, female, dob, h_m, w0, 420, today)
    (dest / 'Apple Health').mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(dest / 'Apple Health' / 'export.zip', 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('apple_health_export/export.xml', xml)
    return {'name': name, 'sex': 'female' if female else 'male', 'dob': dob.isoformat(), 'root': str(dest),
            'weight_kg': w0, 'weight_date': (today - dt.timedelta(days=rnd.randint(1, 20))).isoformat()}


if __name__ == '__main__':
    import sys
    print(build(sys.argv[1] if len(sys.argv) > 1 else 'demo-files'))
