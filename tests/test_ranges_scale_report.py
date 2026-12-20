"""Sex/age aware ranges, the smart-scale CSV import and the doctor report PDF. No real data is touched."""
import unittest
from unittest import mock

import _setup  # noqa: F401
import report
from test_server import ServerCase
from hvserver import routes_data
from hvscan import markers as MK
from hvscan import ranges as R
from hvscan import scale
from hvserver import config as CFG


class RangeTests(unittest.TestCase):
    def test_women_get_their_own_range_where_it_differs(self):
        self.assertEqual((R.resolve('hgb', 'male').lo, R.resolve('hgb', 'male').hi), (13.5, 17.5))
        self.assertEqual((R.resolve('hgb', 'female').lo, R.resolve('hgb', 'female').hi), (12.0, 15.5))
        self.assertEqual(R.resolve('ferritin', 'female').lo, 15)
        self.assertEqual(R.resolve('hdl', 'female').lo, 50)

    def test_marker_without_a_female_entry_falls_back_to_the_default(self):
        self.assertEqual(R.resolve('tsh', 'female'), R.resolve('tsh', 'male'))

    def test_unknown_sex_uses_the_default(self):
        self.assertEqual(R.resolve('hgb', ''), R.resolve('hgb', None))
        self.assertEqual(R.resolve('hgb', None).lo, 13.5)

    def test_psa_steps_up_with_age_and_is_not_used_for_women(self):
        self.assertEqual(R.resolve('psa', 'male', 44).hi, 2.5)
        self.assertEqual(R.resolve('psa', 'male', 55).hi, 3.5)
        self.assertEqual(R.resolve('psa', 'male', 65).hi, 4.5)
        self.assertEqual(R.resolve('psa', 'male', 80).hi, 6.5)
        self.assertIsNone(R.resolve('psa', 'female', 55))

    def test_egfr_floor_drops_for_older_people(self):
        self.assertEqual(R.resolve('egfr', 'male', 40).lo, 90)
        self.assertEqual(R.resolve('egfr', 'male', 70).lo, 60)

    def test_unknown_marker_has_no_range(self):
        self.assertIsNone(R.resolve('not_a_marker', 'male', 40))

    def test_resolved_table_shape_and_no_empty_rows(self):
        tbl = R.resolved_table('female', 40)
        self.assertEqual(set(tbl['hgb']), {'lo', 'hi', 'src'})
        self.assertNotIn('psa', tbl)                     # no male-only marker for a woman
        for key, row in tbl.items():
            self.assertTrue(row['lo'] is not None or row['hi'] is not None, key)

    def test_age_on_counts_whole_years_and_survives_junk(self):
        self.assertEqual(R.age_on('1971-04-13', '2026-04-12'), 54)
        self.assertEqual(R.age_on('1971-04-13', '2026-04-13'), 55)
        self.assertIsNone(R.age_on(None))
        self.assertIsNone(R.age_on('not a date'))

    def test_every_range_marker_is_a_real_marker(self):
        # 'bp' is the one key labs.py builds by hand (systolic + diastolic in one record)
        for key in list(R.DEFAULT) + list(R.FEMALE) + list(R.BY_AGE):
            self.assertIn(key, set(MK.MARKER_SPECS) | {'bp'}, key)

    def test_low_is_never_above_high(self):
        for name, tbl in (('DEFAULT', R.DEFAULT), ('FEMALE', R.FEMALE)):
            for key, r in tbl.items():
                if r.lo is not None and r.hi is not None:
                    self.assertLess(r.lo, r.hi, '%s %s' % (name, key))


class SettingsTests(unittest.TestCase):
    def test_birth_date_accepts_iso_and_german_form(self):
        self.assertEqual(CFG.checked_dob('1971-04-13'), '1971-04-13')
        self.assertEqual(CFG.checked_dob('13.04.1971'), '1971-04-13')
        self.assertEqual(CFG.checked_dob(''), '')
        self.assertEqual(CFG.checked_dob(None), '')

    def test_bad_birth_dates_are_refused(self):
        for bad in ('32.13.1971', '1971-02-30', 'yesterday', '2099-01-01', '1700-01-01'):
            with self.assertRaises(ValueError, msg=bad):
                CFG.checked_dob(bad)

    def test_sex_and_height_are_checked(self):
        out = CFG.checked_settings({'sex': 'female', 'height_cm': '168,5', 'dob': '13.04.1971'}, {})
        self.assertEqual(out['sex'], 'female')
        self.assertEqual(out['height_m'], 1.685)
        self.assertEqual(out['dob'], '1971-04-13')
        self.assertIsNone(CFG.checked_settings({'height_cm': ''}, {})['height_m'])
        for bad in ({'sex': 'other'}, {'height_cm': '12'}, {'height_cm': 'tall'}):
            with self.assertRaises(ValueError, msg=str(bad)):
                CFG.checked_settings(bad, {})


WITHINGS = ('Date,Weight (kg),Fat mass (kg),Bone mass (kg),Muscle mass (kg),Hydration (kg)\n'
            '2026-06-30,67.2,20.1,2.9,41.0,30.2\n'
            '2026-11-30,64.5,18.0,2.8,40.1,29.9\n')
RENPHO_DE = ('Datum/Zeit;Gewicht (kg);Körperfett (%);Körperwasser (%);Muskelanteil (%);Knochenmasse (kg);BMI;Grundumsatz (kcal)\n'
             '30.11.2026 07:12;64,5;29,4;52,1;41,0;2,8;22,9;1420\n'
             '01.12.2026 07:05;64,2;29,1;52,4;41,2;2,8;22,8;1418\n')
NOT_A_SCALE = 'Datum;Betrag;Beschreibung\n13.04.2026;19,90;Rezeptgebuehr\n'


class ScaleCsvTests(unittest.TestCase):
    def test_dates_german_iso_and_us(self):
        self.assertEqual(scale.parse_date('13.04.2026'), '2026-04-13')
        self.assertEqual(scale.parse_date('2026-04-13 07:12'), '2026-04-13')
        self.assertEqual(scale.parse_date('04/13/2026'), '2026-04-13')
        self.assertEqual(scale.parse_date('13/04/2026'), '2026-04-13')
        self.assertIsNone(scale.parse_date('31.02.2026'))
        self.assertIsNone(scale.parse_date(''))

    def test_numbers_german_and_english_decimal_marks(self):
        self.assertEqual(scale.parse_number('64,5'), 64.5)
        self.assertEqual(scale.parse_number('64.5'), 64.5)
        self.assertEqual(scale.parse_number('1.234,5'), 1234.5)
        self.assertEqual(scale.parse_number('1,234.5'), 1234.5)
        self.assertEqual(scale.parse_number('82,4 kg'), 82.4)
        self.assertIsNone(scale.parse_number('n/a'))
        self.assertIsNone(scale.parse_number(''))

    def test_withings_style_comma_file(self):
        rows = scale.read_csv_text(WITHINGS)
        self.assertEqual([r['date'] for r in rows], ['2026-06-30', '2026-11-30'])
        self.assertEqual(rows[1]['values']['bc_weight'][0], 64.5)
        self.assertEqual(rows[1]['values']['bc_fat_kg'][0], 18.0)      # "Fat mass (kg)" is a mass, not a percent
        self.assertEqual(rows[1]['values']['bc_muscle_kg'][0], 40.1)
        self.assertNotIn('bc_fat_pct', rows[1]['values'])

    def test_german_semicolon_file_with_percent_columns(self):
        rows = scale.read_csv_text(RENPHO_DE)
        self.assertEqual([r['date'] for r in rows], ['2026-11-30', '2026-12-01'])
        v = rows[0]['values']
        self.assertEqual(v['bc_weight'][0], 64.5)
        self.assertEqual(v['bc_fat_pct'][0], 29.4)
        self.assertEqual(v['bc_water_pct'][0], 52.1)
        self.assertEqual(v['bc_muscle_pct'][0], 41.0)
        self.assertEqual(v['bc_bone_kg'][0], 2.8)
        self.assertEqual(v['bc_bmi'][0], 22.9)
        self.assertEqual(v['bc_bmr'][0], 1420)

    def test_a_csv_that_is_not_a_scale_export_is_ignored(self):
        self.assertEqual(scale.read_csv_text(NOT_A_SCALE), [])
        self.assertEqual(scale.read_csv_text(''), [])
        self.assertEqual(scale.read_csv_text('just one line of text'), [])

    def test_lean_mass_column_is_not_read_as_body_fat(self):
        rows = scale.read_csv_text('Date,Weight (kg),Fat free mass (kg)\n2026-11-30,64.5,46.5\n')
        self.assertEqual(set(rows[0]['values']), {'bc_weight'})

    def test_only_the_last_row_of_a_day_is_kept(self):
        rows = scale.read_csv_text('Date,Weight (kg)\n2026-11-30,64.5\n2026-11-30,65.9\n')
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]['values']['bc_weight'][0], 65.9)

    def test_rows_become_lab_records_with_canonical_units(self):
        recs = scale.scale_labs(scale.read_csv_text(RENPHO_DE), 'file1')
        by_key = {r['key']: r for r in recs}
        self.assertEqual(by_key['bc_weight']['unit'], 'kg')
        self.assertEqual(by_key['bc_fat_pct']['unit'], '%')
        self.assertEqual(by_key['bc_weight']['group'], 'Body composition')
        self.assertEqual(by_key['bc_weight']['how'], 'csv')
        self.assertEqual(by_key['bc_weight']['src'], 'file1')
        self.assertTrue(all(r['date'] for r in recs))

    def test_pounds_are_converted_to_kilograms(self):
        recs = scale.scale_labs(scale.read_csv_text('Date,Weight (lb)\n2026-11-30,150\n'), 'f')
        self.assertEqual(recs[0]['unit'], 'kg')
        self.assertAlmostEqual(recs[0]['value'], 68.04, places=1)

    def test_scale_labs_survives_junk_rows(self):
        self.assertEqual(scale.scale_labs([{'date': 'nope', 'values': {'bc_weight': [1, 'kg']}}], 'f'), [])
        self.assertEqual(scale.scale_labs([{'date': '2026-01-01', 'values': {'nope': [1, 'kg']}}], 'f'), [])
        self.assertEqual(scale.scale_labs([], 'f'), [])

    def test_body_markers_are_never_matched_inside_a_lab_report(self):
        for name in ('Körperfett', 'Body fat', 'Muskelmasse', 'Gewicht', 'BMI', 'Grundumsatz', 'Protein', 'Wasser'):
            key = MK.match(name)
            self.assertFalse(key and key.startswith('bc_'), '%s -> %s' % (name, key))


def lab(key, label, group, value, unit, date, how='pdf', lo=None, hi=None):
    return {'key': key, 'label': label, 'group': group, 'value': value, 'unit': unit, 'lo': lo, 'hi': hi,
            'ref': '', 'flag': '', 'date': date, 'src': 'x', 'how': how}


DATA = {
    'version': '1.7.0',
    'person': {'name': 'Test Patient', 'dob': '1971-04-13', 'sex': 'female', 'height_m': 1.68,
               'weight': ['2026-11-01', 64.5], 'blood': 'A+'},
    'labs': [
        lab('hgb', 'Haemoglobin', 'Blood count', 12.9, 'g/dl', '2026-10-02'),
        lab('ferritin', 'Ferritin (iron store)', 'Vitamins & iron', 9.0, 'ng/ml', '2026-10-02'),
        lab('tsh', 'TSH (thyroid)', 'Hormones', 2.0, 'mU/l', '2026-10-02', lo=0.1, hi=9.9),
        lab('bc_weight', 'Weight (scale)', 'Body composition', 64.5, 'kg', '2026-11-30', how='csv'),
    ],
    'diagnoses': [{'code': 'I10', 'text': 'Essentielle Hypertonie', 'src': 'x', 'date': '2026-05-02'}],
    'events': [{'id': 'e1', 'date': '2026-10-02', 'end': None, 'title': 'Laborbefund', 'cat': 'lab',
                'files': ['x'], 'labs': 3}],
}


class ReportTests(unittest.TestCase):
    def test_latest_value_per_marker_wins(self):
        labs = [{'key': 'hgb', 'value': 1, 'date': '2020-01-01'}, {'key': 'hgb', 'value': 2, 'date': '2026-01-01'}]
        self.assertEqual(report.latest_per_key(labs)['hgb']['value'], 2)

    def test_a_range_printed_on_the_report_beats_the_typical_one(self):
        b = report.band('tsh', DATA['labs'], 'female', 55)
        self.assertEqual((b['lo'], b['hi'], b['src']), (0.1, 9.9, 'lab'))

    def test_without_a_printed_range_the_sex_aware_typical_one_is_used(self):
        self.assertEqual(report.band('hgb', DATA['labs'], 'female', 55)['lo'], 12.0)
        self.assertEqual(report.band('hgb', DATA['labs'], 'male', 55)['lo'], 13.5)

    def test_a_womans_haemoglobin_of_12_9_is_in_range(self):
        labs = DATA['labs']
        rec = report.latest_per_key(labs)['hgb']
        self.assertEqual(report.severity(rec, report.band('hgb', labs, 'female', 55)), (0, ''))
        self.assertEqual(report.severity(rec, report.band('hgb', labs, 'male', 55))[1], 'low')

    def test_severity_steps(self):
        b = {'lo': 100, 'hi': 200}
        self.assertEqual(report.severity({'key': 'x', 'value': 150}, b), (0, ''))
        self.assertEqual(report.severity({'key': 'x', 'value': 210}, b)[0], 1)
        self.assertEqual(report.severity({'key': 'x', 'value': 260}, b)[0], 2)
        self.assertEqual(report.severity({'key': 'x', 'value': 400}, b)[0], 3)
        self.assertEqual(report.severity({'key': 'x', 'value': 'n/a'}, b), (0, ''))
        self.assertEqual(report.severity({'key': 'x', 'value': 210, 'op': '<'}, b), (0, ''))
        self.assertEqual(report.severity({'key': 'x', 'value': 150, 'flag': 'low'}, b)[1], 'low')

    def test_range_and_date_formatting(self):
        self.assertEqual(report.range_text({'lo': 30, 'hi': 300}), '30.0 - 300')   # same rounding as fmtV in hv-core.js
        self.assertEqual(report.range_text({'lo': None, 'hi': 5.7}), '< 5.70')
        self.assertEqual(report.range_text({'lo': 40, 'hi': None}), '> 40.0')
        self.assertEqual(report.range_text(None), '-')
        self.assertEqual(report.fmt_d('2026-04-13', 'de'), '13.04.2026')
        self.assertEqual(report.fmt_d('2026-04-13', 'en'), '2026-04-13')
        self.assertEqual(report.fmt_d(None, 'de'), '-')

    def test_every_marker_and_group_has_a_german_word(self):
        for key, spec in MK.MARKER_SPECS.items():
            self.assertIn(key, report.LABEL_DE, key)
            self.assertIn(spec.group, report.GROUP_DE, spec.group)
        self.assertIn('bp', report.LABEL_DE)              # built by hand in labs.py
        self.assertIn('Vitals', report.GROUP_DE)

    def test_every_range_source_text_has_a_german_qualifier(self):
        srcs = {r.src for r in list(R.DEFAULT.values()) + list(R.FEMALE.values())}
        srcs |= {r.src for tiers in R.BY_AGE.values() for _, r in tiers}
        for s in srcs:
            inside = s.partition('(')[2].rstrip(')').strip()
            self.assertIn(inside, report.QUAL_DE, s)

    def test_range_qualifier_is_translated(self):
        self.assertEqual(report.qualifier('TYPICAL RANGE (WOMEN)', 'de'), ' (Frau)')
        self.assertEqual(report.qualifier('TYPICAL RANGE (RESEARCH)', 'de'), '')
        self.assertEqual(report.qualifier('TYPICAL RANGE (AGE 60+)', 'en'), ' (age 60+)')

    def test_filename_is_safe(self):
        name = report.filename({'name': 'Anna M. Müller/Test'}, 'de')
        self.assertTrue(name.startswith('Arztbericht-') and name.endswith('.pdf'))
        for ch in '/\\:*?"<>|':
            self.assertNotIn(ch, name)
        self.assertTrue(report.filename({}, 'en').startswith('doctor-summary-'))

    def test_pdf_is_built_in_both_languages(self):
        try:
            import reportlab  # noqa: F401
        except ImportError:
            self.skipTest('reportlab not installed')
        for lang in ('de', 'en'):
            pdf = report.build(DATA, lang)
            self.assertTrue(pdf.startswith(b'%PDF'), lang)
            self.assertGreater(len(pdf), 1500, lang)

    def test_a_group_with_more_than_eight_markers_builds_a_pdf(self):
        try:
            import reportlab  # noqa: F401
        except ImportError:
            self.skipTest('reportlab not installed')
        for n in (8, 9, 80):                              # 80 rows do not fit on one page
            labs = [{'key': 'k%d' % i, 'label': 'Marker %d' % i, 'group': 'Blood', 'value': i + 1,
                     'unit': 'g/l', 'date': '2026-01-02'} for i in range(n)]
            self.assertTrue(report.build({'person': {}, 'labs': labs}, 'de').startswith(b'%PDF'), n)

    def test_an_empty_record_still_builds_a_pdf(self):
        try:
            import reportlab  # noqa: F401
        except ImportError:
            self.skipTest('reportlab not installed')
        self.assertTrue(report.build({'person': {}, 'labs': []}, 'de').startswith(b'%PDF'))


class ReportRouteTests(ServerCase):
    """/api/report.pdf: locked without a token, a real PDF with one, and clear errors. Real data is never read."""

    def setUp(self):
        super().setUp()
        self.tok = {'X-HV-Token': self.make_token()}

    def test_locked_without_a_token(self):
        with mock.patch.object(routes_data, 'load_json') as lj:
            code, out, _ = self.call('GET', '/api/report.pdf?lang=de')
        self.assertEqual((code, out), (401, {'ok': False, 'error': 'locked'}))
        lj.assert_not_called()

    def test_returns_a_pdf_download(self):
        try:
            import reportlab  # noqa: F401
        except ImportError:
            self.skipTest('reportlab not installed')
        with mock.patch.object(routes_data, 'load_json', return_value=DATA):
            code, payload, r = self.call('GET', '/api/report.pdf?lang=de', headers=self.tok)
        self.assertEqual(code, 200)
        self.assertEqual(r.getheader('Content-Type'), 'application/pdf')
        self.assertIn('attachment; filename="Arztbericht', r.getheader('Content-Disposition') or '')
        self.assertTrue(bytes(payload).startswith(b'%PDF'))

    def test_english_is_served_when_asked_for(self):
        try:
            import reportlab  # noqa: F401
        except ImportError:
            self.skipTest('reportlab not installed')
        with mock.patch.object(routes_data, 'load_json', return_value=DATA):
            code, _, r = self.call('GET', '/api/report.pdf?lang=en', headers=self.tok)
        self.assertEqual(code, 200)
        self.assertIn('doctor-summary', r.getheader('Content-Disposition') or '')

    def test_no_scan_yet_gives_404(self):
        with mock.patch.object(routes_data, 'load_json', return_value={}):
            code, out, _ = self.call('GET', '/api/report.pdf', headers=self.tok)
        self.assertEqual((code, out), (404, {'ok': False, 'error': 'no scan yet'}))

    def test_missing_reportlab_gives_a_501_that_says_what_to_install(self):
        with mock.patch.object(routes_data, 'load_json', return_value=DATA), \
                mock.patch.dict('sys.modules', {'report': None}):
            code, out, _ = self.call('GET', '/api/report.pdf', headers=self.tok)
        self.assertEqual(code, 501)
        self.assertIn('reportlab', out['error'])

    def test_a_broken_record_gives_a_500_and_does_not_kill_the_server(self):
        with mock.patch.object(routes_data, 'load_json', return_value=DATA), \
                mock.patch('report.build', side_effect=RuntimeError('boom')):
            code, out, _ = self.call('GET', '/api/report.pdf', headers=self.tok)
        self.assertEqual(code, 500)
        self.assertIn('boom', out['error'])
        with mock.patch.object(routes_data, 'load_json', return_value={}):
            self.assertEqual(self.call('GET', '/api/report.pdf', headers=self.tok)[0], 404)


class ScanPickupTests(unittest.TestCase):
    """A scale CSV dropped into the health folder is picked up by the normal file read."""

    def test_read_content_attaches_scale_rows_to_a_csv(self):
        import os
        import tempfile
        from pathlib import Path
        from hvscan import files
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / 'Waage.csv'
            p.write_text(RENPHO_DE, encoding='utf-8')
            c = files.read_content(p, '.csv', os.stat(p))
        self.assertEqual(len(c['scale']), 2)
        self.assertEqual(c['scale'][0]['values']['bc_weight'][0], 64.5)
        self.assertIn('Gewicht', c['text'])                      # the plain text is still kept for search

    def test_an_ordinary_csv_gets_no_scale_rows(self):
        import os
        import tempfile
        from pathlib import Path
        from hvscan import files
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / 'Rechnungen.csv'
            p.write_text(NOT_A_SCALE, encoding='utf-8')
            c = files.read_content(p, '.csv', os.stat(p))
        self.assertNotIn('scale', c)
