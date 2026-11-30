"""scan.py helpers: numbers, dates, ranges, lab parsing, small file readers."""
import datetime as dt
import io
import json
import logging
import tempfile
import unittest
import zipfile
from pathlib import Path

import _setup  # noqa: F401
from hvscan import classify as hv_classify
from hvscan import common as hv_common
from hvscan import dates as hv_dates
from hvscan import enrich as hv_enrich
from hvscan import labs as hv_labs
from hvscan import readers as hv_readers

D = dt.date(2021, 3, 4)


class NumberTests(unittest.TestCase):
    def test_num_german_and_english_formats(self):
        self.assertEqual(hv_common.num('3,9'), 3.9)
        self.assertEqual(hv_common.num('233.0'), 233.0)
        self.assertEqual(hv_common.num('1.128'), 1.128)
        self.assertEqual(hv_common.num('1.128,5'), 1128.5)    # dot = thousands when a decimal comma follows
        self.assertEqual(hv_common.num(' 4 ,2 '), 4.2)

    def test_num_rejects_text(self):
        with self.assertRaises(ValueError):
            hv_common.num('abc')

    def test_parse_range(self):
        cases = {'3.5 - 5.0': (3.5, 5.0), '4-6': (4.0, 6.0), '0,5 - 1,2': (0.5, 1.2),
                 '< 5': (None, 5.0), '<= 200': (None, 200.0), '> 40': (40.0, None),
                 '': (None, None), 'n/a': (None, None)}
        for text, (lo, hi) in cases.items():
            got = hv_labs.parse_range(text)
            self.assertEqual((got[0], got[1]), (lo, hi), text)
            self.assertEqual(got[2], text.strip())

    def test_amt_german_money(self):
        self.assertEqual(hv_enrich._amt('1.234,56'), 1234.56)


class DateTests(unittest.TestCase):
    def test_iso(self):
        self.assertEqual(hv_common.iso(dt.date(2024, 3, 5)), '2024-03-05')
        self.assertIsNone(hv_common.iso(None))

    def test_mkdate_accepts_real_dates_only(self):
        self.assertEqual(hv_common.mkdate(2024, 5, 1), dt.date(2024, 5, 1))
        self.assertEqual(hv_common.mkdate(24, 5, 1), dt.date(2024, 5, 1))     # two-digit year <= 40 -> 20xx
        self.assertEqual(hv_common.mkdate(85, 5, 1), dt.date(1985, 5, 1))     # otherwise 19xx
        self.assertIsNone(hv_common.mkdate(2024, 2, 30))                      # no such day
        self.assertIsNone(hv_common.mkdate(1900, 1, 1))                       # before the plausible window
        self.assertIsNone(hv_common.mkdate(2999, 1, 1))                       # far future
        self.assertIsNone(hv_common.mkdate('x', 1, 1))

    def test_date_from_name(self):
        self.assertEqual(hv_dates.date_from_name('Befund_2021-03-04.pdf'), (D, 'day'))
        self.assertEqual(hv_dates.date_from_name('IMG_20190517_101500.jpg'), (dt.date(2019, 5, 17), 'day'))
        self.assertEqual(hv_dates.date_from_name('Labor 12.03.2020'), (dt.date(2020, 3, 12), 'day'))
        self.assertEqual(hv_dates.date_from_name('nothing here'), (None, None))
        self.assertEqual(hv_dates.date_from_name('2019')[1], 'year')

    def test_date_from_text_takes_first_plausible_date(self):
        self.assertEqual(hv_dates.date_from_text('Probenentnahme: 04.03.2021 Befund vom 05.03.2021'), D)
        self.assertIsNone(hv_dates.date_from_text('no date at all'))

    def test_all_dates_returns_positions(self):
        self.assertEqual(hv_dates.all_dates('am 04.03.2021 und 2022-05-06'),
                         [(3, D), (18, dt.date(2022, 5, 6))])

    def test_find_dob(self):
        self.assertEqual(hv_dates.find_dob(['geb. 01.02.1970', 'Geburtsdatum: 01.02.1970', 'x']), dt.date(1970, 2, 1))

    def test_apple_health_dates(self):
        self.assertEqual(hv_readers.apple_day('20151023113735+0100'), '2015-10-23')
        self.assertEqual(hv_readers.apple_day('2015-10-23 11:37:35 +0100'), '2015-10-23')
        self.assertEqual(hv_readers.apple_time('2015-10-23 11:37:35 +0100'), dt.datetime(2015, 10, 23, 11, 37, 35))
        self.assertEqual(hv_readers.apple_time('20151023113735+0100'), dt.datetime(2015, 10, 23, 11, 37, 35))


class LabParsingTests(unittest.TestCase):
    def test_mk_lab_flags_value_above_range(self):
        lab = hv_labs.mk_lab(hv_labs.LabCell('chol', 201.0, 'mg/dl', None, 200.0, '<200'), D, 'Labor/a.pdf', 'text')
        self.assertEqual((lab['key'], lab['value'], lab['unit'], lab['flag'], lab['date']),
                         ('chol', 201.0, 'mg/dl', 'high', '2021-03-04'))

    def test_mk_lab_converts_to_canonical_unit_and_remembers_original(self):
        lab = hv_labs.mk_lab(hv_labs.LabCell('chol', 5.2, 'mmol/l'), D, 'a', 'text')
        self.assertEqual(lab['unit'], 'mg/dl')
        self.assertAlmostEqual(lab['value'], 201.084, places=2)
        self.assertEqual(lab['orig'], '5.2 mmol/l')

    def test_mk_lab_drops_implausible_values(self):
        self.assertIsNone(hv_labs.mk_lab(hv_labs.LabCell('hba1c', 9999, '%'), D, 'a', 'text'))

    def test_parse_cells_reads_a_table_row(self):
        lab = hv_labs.parse_cells(['Cholesterin gesamt', '201', 'mg/dl', '< 200'], None, D, 'a.pdf', 'table')
        self.assertEqual((lab['key'], lab['value'], lab['flag'], lab['how']), ('chol', 201.0, 'high', 'table'))

    def test_parse_cells_ignores_non_lab_rows(self):
        self.assertIsNone(hv_labs.parse_cells(['Seite', '1', 'von', '3'], None, D, 'a.pdf', 'table'))

    def test_labs_from_layout_text(self):
        text = ('Cholesterin gesamt    201   mg/dl   < 200\n'
                'HDL-Cholesterin   45   mg/dl   > 40\n'
                'LDL    130 mg/dl   < 116\n'
                'unrelated line without values\n')
        got = [(x['key'], x['value'], x['flag']) for x in hv_labs.labs_from_layout_text(text, D, 'a.pdf')]
        self.assertEqual(got, [('chol', 201.0, 'high'), ('hdl', 45.0, ''), ('ldl', 130.0, 'high')])


class TextHelperTests(unittest.TestCase):
    def test_guess_sex_needs_an_explicit_label(self):
        self.assertEqual(hv_enrich.guess_sex(['Geschlecht: weiblich']), 'female')
        self.assertEqual(hv_enrich.guess_sex(['sex: male']), 'male')
        self.assertEqual(hv_enrich.guess_sex(['Patient: female']), 'female')
        self.assertEqual(hv_enrich.guess_sex(['no hint here']), '')

    def test_classify(self):
        self.assertEqual(hv_classify.classify('x/Rechnung_Apotheke.pdf', 'Rechnung Betrag 12,50 EUR', '.pdf'), 'invoice')
        self.assertEqual(hv_classify.classify('p/IMG.jpg', '', '.jpg'), 'photo')
        self.assertEqual(hv_classify.classify('m/a.mp3', '', '.mp3'), 'audio')
        self.assertEqual(hv_classify.classify('a/b.xyz', '', '.xyz'), 'document')

    def test_clean_title_and_strip_root(self):
        self.assertEqual(hv_classify.clean_title('2021-03-04_Laborbefund_Muster.pdf'), 'Laborbefund Muster')
        self.assertEqual(hv_classify.strip_root('@2/Labor/x.pdf'), 'Labor/x.pdf')
        self.assertEqual(hv_classify.strip_root('Labor/x.pdf'), 'Labor/x.pdf')

    def test_merge_days_sums_rows_of_the_same_day(self):
        self.assertEqual(hv_readers.merge_days([['2020-01-01', 100], ['2020-01-01', 50], ['2020-01-02', 7]]),
                         [['2020-01-01', 150], ['2020-01-02', 7]])


class FileReaderTests(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix='hv-test-'))

    def test_json_roundtrip_and_defaults(self):
        p = self.tmp / 'a.json'
        hv_common.save_json(p, {'k': [1, 2], 'ü': 'ö'})
        self.assertEqual(hv_common.load_json(p, None), {'k': [1, 2], 'ü': 'ö'})
        self.assertEqual(hv_common.load_json(self.tmp / 'missing.json', 'dflt'), 'dflt')

    def test_load_json_logs_a_broken_file_and_returns_default(self):
        p = self.tmp / 'broken.json'
        p.write_text('{not json', encoding='utf-8')
        with self.assertLogs('healthview.scan', level=logging.WARNING):
            self.assertEqual(hv_common.load_json(p, 'dflt'), 'dflt')

    def test_log_failure_names_the_step_the_file_and_the_error(self):
        with self.assertLogs('healthview.scan', level=logging.WARNING) as cm:
            hv_common.log_failure('read_pdf', ValueError('bad xref'), Path('Labor/a.pdf'))
        self.assertIn('read_pdf failed for', cm.output[0])
        self.assertIn('a.pdf', cm.output[0])
        self.assertIn('ValueError: bad xref', cm.output[0])

    def test_sha1_file(self):
        p = self.tmp / 'x.bin'
        p.write_bytes(b'abc')
        self.assertEqual(hv_common.sha1_file(p), 'a9993e364706816aba3e25717850c26c9cd0d89d')

    def test_read_docx_text(self):
        p = self.tmp / 'a.docx'
        with zipfile.ZipFile(p, 'w') as z:
            z.writestr('word/document.xml', '<w:document><w:p><w:t>Hallo Welt</w:t></w:p></w:document>')
        self.assertIn('Hallo Welt', hv_readers.read_docx(p))

    def test_read_docx_broken_file_gives_empty_text(self):
        p = self.tmp / 'bad.docx'
        p.write_bytes(b'not a zip')
        with self.assertLogs('healthview.scan', level=logging.WARNING):
            self.assertEqual(hv_readers.read_docx(p), '')

    def test_apple_health_sums_steps_per_day(self):
        xml = (b'<?xml version="1.0"?><HealthData>'
               b'<Record type="HKQuantityTypeIdentifierStepCount" unit="count" startDate="2020-01-01 10:00:00 +0100" '
               b'endDate="2020-01-01 10:05:00 +0100" value="1000"/>'
               b'<Record type="HKQuantityTypeIdentifierStepCount" unit="count" startDate="2020-01-01 12:00:00 +0100" '
               b'endDate="2020-01-01 12:05:00 +0100" value="500"/></HealthData>')
        out = hv_readers.apple_health(io.BytesIO(xml))
        self.assertIn('series', out)
        steps = out['series'].get('steps')
        self.assertEqual(steps, [['2020-01-01', 1500]])


if __name__ == '__main__':
    unittest.main()


class EnumTests(unittest.TestCase):
    def test_enums_are_plain_text_in_json_and_compare_to_strings(self):
        import json
        from hvscan import records
        self.assertEqual(json.dumps({'f': records.Flag.HIGH, 'h': records.How.OCR, 'd': records.DateSrc.EXIF}), '{"f": "high", "h": "ocr", "d": "exif"}')
        self.assertEqual(records.Flag.LOW, 'low')
        self.assertFalse(records.Flag.OK)
        self.assertTrue(records.Flag.MARKED)


class PathTests(unittest.TestCase):
    def test_support_files_are_where_the_code_looks_for_them(self):
        self.assertTrue((hv_common.APP_DIR / 'ocr.ps1').is_file())
        self.assertTrue((hv_common.APP_DIR / 'scan.py').is_file())
        self.assertEqual(hv_common.PROJECT_DIR, hv_common.APP_DIR.parent)
