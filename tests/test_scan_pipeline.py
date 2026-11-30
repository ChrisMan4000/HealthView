"""The small functions hv_pipeline.main() is built from: dates, dedupe, timeline events, cost owners, folder walk."""
import datetime as dt
import os
import tempfile
import unittest
from unittest import mock
from pathlib import Path

import _setup  # noqa: F401
from hvscan import files as hv_files
from hvscan import pipeline as hv_pipeline


def lab(key, day, value, how='text', src='f1', flag=''):
    return {'key': key, 'date': day, 'value': value, 'how': how, 'src': src, 'flag': flag}


def frec(fid, name, folder, cat, date, dup='', labs=0):
    return {'id': fid, 'name': name, 'folder': folder, 'cat': cat, 'date': date, 'dup': dup, 'labs': labs}


class DedupeTests(unittest.TestCase):
    def test_same_marker_day_value_is_kept_once_and_text_beats_ocr(self):
        got = hv_pipeline.dedupe_labs([lab('chol', '2021-01-01', 200.0, how='ocr', src='a'),
                                lab('chol', '2021-01-01', 200.0, how='text', src='b'),
                                lab('chol', '2021-02-01', 200.0, src='c')])
        self.assertEqual([(x['date'], x['how']) for x in got], [('2021-01-01', 'text'), ('2021-02-01', 'text')])

    def test_ocr_copy_of_the_same_file_marker_and_day_is_dropped(self):
        got = hv_pipeline.dedupe_labs([lab('hdl', '2021-01-01', 45.0, src='a'), lab('hdl', '2021-01-01', 45.4, how='ocr', src='a')])
        self.assertEqual(len(got), 1)

    def test_quals_are_unique_per_key_date_result(self):
        q = {'key': 'hfe_c282y', 'date': '2020-01-01', 'result': 'Heterozygous'}
        self.assertEqual(len(hv_pipeline.dedupe_quals([q, dict(q), dict(q, result='homozygous')])), 2)

    def test_diagnoses_keep_newest_per_code(self):
        got = hv_pipeline.dedupe_diags([{'code': 'I10', 'date': '2019-01-01', 'text': 'old'},
                                 {'code': 'I10', 'date': '2022-05-05', 'text': 'new'},
                                 {'code': 'E11', 'date': None, 'text': 'x'}])
        self.assertEqual([(x['code'], x['text']) for x in got], [('I10', 'new'), ('E11', 'x')])


class FileDateTests(unittest.TestCase):
    def pick(self, name, text='', c=None, rel='Labor/x.pdf'):
        c = dict({'mtime': dt.datetime(2020, 6, 7).timestamp(), 'exif': None}, **(c or {}))
        return hv_pipeline.pick_file_date(Path(name), rel, c, text, None)

    def test_name_wins(self):
        self.assertEqual(self.pick('2021-03-04_Befund.pdf', 'Datum 01.01.2000'), (dt.date(2021, 3, 4), 'day', 'name'))

    def test_text_used_when_name_has_only_a_year_that_matches(self):
        self.assertEqual(self.pick('Befund 2021.pdf', 'vom 05.06.2021'), (dt.date(2021, 6, 5), 'day', 'text'))

    def test_text_then_exif_then_folder_then_modified_time(self):
        self.assertEqual(self.pick('scan.pdf', 'Datum: 05.06.2018')[2], 'text')
        self.assertEqual(self.pick('IMG.jpg', '', {'exif': '2019-02-03'}), (dt.date(2019, 2, 3), 'day', 'exif'))
        self.assertEqual(self.pick('a.pdf', '', rel='Labor/2017-05-06 Kontrolle/a.pdf')[2], 'folder')
        self.assertEqual(self.pick('a.pdf', ''), (dt.date(2020, 6, 7), 'day', 'modified'))


class EventTests(unittest.TestCase):
    def test_files_in_one_dated_folder_become_one_event(self):
        files = [frec('a', 'x.pdf', '2021-03-04 Labor', 'lab', '2021-03-04', labs=5),
                 frec('b', 'y.pdf', '2021-03-04 Labor', 'document', '2021-03-05', labs=2)]
        ev = hv_pipeline.assemble_events(files)
        self.assertEqual(len(ev), 1)
        self.assertEqual((ev[0]['date'], ev[0]['end'], ev[0]['cat'], ev[0]['labs']), ('2021-03-04', '2021-03-05', 'lab', 7))
        self.assertEqual(ev[0]['files'], ['a', 'b'])

    def test_undated_folders_group_by_folder_and_month_and_duplicates_are_skipped(self):
        files = [frec('a', 'x.pdf', 'Arzt', 'document', '2020-01-02'), frec('b', 'y.pdf', 'Arzt', 'document', '2020-01-20'),
                 frec('c', 'z.pdf', 'Arzt', 'document', '2020-02-01'), frec('d', 'dup.pdf', 'Arzt', 'document', '2020-01-02', dup='a')]
        ev = hv_pipeline.assemble_events(files)
        self.assertEqual([(e['date'], len(e['files'])) for e in ev], [('2020-01-02', 2), ('2020-02-01', 1)])
        self.assertEqual(ev[0]['title'], 'Arzt')                      # a folder name is the best title

    def test_imaging_and_lab_win_the_category(self):
        ev = hv_pipeline.assemble_events([frec('a', 'x', 'F', 'document', '2020-01-01'), frec('b', 'y', 'F', 'imaging', '2020-01-02'),
                                frec('c', 'z', 'F', 'document', '2020-01-03')])
        self.assertEqual(ev[0]['cat'], 'imaging')

    def test_counts_skip_duplicates(self):
        cats, years = hv_pipeline.count_cats_years([frec('a', 'x', '', 'lab', '2020-01-01'), frec('b', 'y', '', 'lab', None),
                                             frec('c', 'z', '', 'lab', '2020-01-01', dup='a')])
        self.assertEqual((cats, years), ({'lab': 2}, {'2020': 1, '????': 1}))


class PersonAndCostTests(unittest.TestCase):
    def test_settings_beat_apple_health_beat_guess(self):
        p = hv_pipeline.person_info({'sex': 'female', 'blood_group': 'A+', 'weight_kg': '70', 'weight_date': '2024-01-02', 'name': 'Eva'},
                             dt.date(1980, 1, 2), {'sex': 'male', 'height_m': 1.7}, ['Geschlecht: männlich'])
        self.assertEqual((p['sex'], p['blood'], p['blood_src'], p['name'], p['dob'], p['height_m']),
                         ('female', 'A+', 'settings', 'Eva', '1980-01-02', 1.7))
        self.assertEqual(p['weight'], ['2024-01-02', 70.0])

    def test_falls_back_to_apple_then_text_guess(self):
        self.assertEqual(hv_pipeline.person_info({}, None, {'sex': 'male', 'blood': 'B-'}, [])['blood_src'], 'apple health')
        self.assertEqual(hv_pipeline.person_info({}, None, None, ['Geschlecht: weiblich'])['sex'], 'female')
        self.assertIsNone(hv_pipeline.person_info({}, None, None, [])['weight'])

    def test_cost_owner_is_the_most_specific_provider(self):
        costs = [{'id': 'f1', 'who': 'x', 'name': 'Rechnung_Praxis_Mueller.pdf'},
                 {'id': 'f2', 'who': 'Re:', 'name': 'Rechnung_Mueller.pdf'}]
        provs = [{'name': 'Klinik A', 'type': 'hospital', 'files': ['f1']}, {'name': 'Praxis B', 'type': 'practice', 'files': ['f1']}]
        hv_pipeline.attach_cost_owners(costs, provs)
        self.assertEqual(costs[0]['who'], 'Praxis B')
        self.assertEqual(costs[1]['who'], 'Rechnung Mueller')       # no provider and a junk name: use the file name


class LabAndGeneTests(unittest.TestCase):
    def test_gene_result_zygosity(self):
        r = hv_pipeline.gene_results('HFE C282Y heterozygot', 'f', dt.date(2020, 1, 1), {})
        self.assertEqual([(x['key'], x['result']) for x in r], [('hfe_c282y', 'heterozygous')])
        self.assertEqual(hv_pipeline.gene_results('nothing here', 'f', dt.date(2020, 1, 1), {}), [])

    def test_extract_labs_reads_layout_text_and_ocr_rows(self):
        c = {'text': 'Cholesterin gesamt   201   mg/dl   < 200\n', 'sheets': None}
        got = hv_pipeline.extract_labs(c['text'], c, {}, 'f', dt.date(2021, 3, 4), None)
        self.assertEqual([(x['key'], x['value']) for x in got], [('chol', 201.0)])
        self.assertEqual(hv_pipeline.extract_labs('', {'text': '', 'sheets': None}, {}, 'f', dt.date(2021, 3, 4), None), [])


class CollectFilesTests(unittest.TestCase):
    def test_walk_skips_junk_hidden_and_duplicates(self):
        root = Path(tempfile.mkdtemp(prefix='hv-walk-'))
        (root / 'Labor').mkdir()
        (root / '.git').mkdir()
        (root / 'Labor' / 'a.pdf').write_bytes(b'%PDF')
        (root / 'Labor' / '~$tmp.docx').write_bytes(b'x')
        (root / 'Labor' / 'Thumbs.db').write_bytes(b'x')
        (root / '.git' / 'hidden.txt').write_text('x')
        (root / 'b.txt').write_text('hi')
        old = list(hv_files.ROOTS)
        hv_files.ROOTS[:] = [root, root]            # same root twice: files must not repeat
        try:
            files, studies = hv_files.collect_files()
        finally:
            hv_files.ROOTS[:] = old
        self.assertEqual(sorted(f.name for f in files), ['a.pdf', 'b.txt'])
        self.assertEqual(studies, [])

    def test_dicom_folder_is_one_study(self):
        root = Path(tempfile.mkdtemp(prefix='hv-walk-'))
        (root / 'MRI').mkdir()
        (root / 'MRI' / 'DICOMDIR').write_bytes(b'x')
        (root / 'MRI' / '00001').write_bytes(b'x')
        old = list(hv_files.ROOTS)
        hv_files.ROOTS[:] = [root]
        try:
            files, studies = hv_files.collect_files()
        finally:
            hv_files.ROOTS[:] = old
        self.assertEqual(files, [])
        self.assertEqual(len(studies), 1)
        self.assertEqual([p.name for p in studies[0][1]], ['00001'])


if __name__ == '__main__':
    unittest.main()


class ScanStateContractTests(unittest.TestCase):
    def test_walk_functions_take_no_root_argument_they_would_ignore(self):
        import inspect
        self.assertEqual(list(inspect.signature(hv_files.collect_files).parameters), [])
        self.assertEqual(list(inspect.signature(hv_files.unzip_members).parameters), ['zp'])

    def test_scan_roots_is_the_same_list_in_every_module(self):
        self.assertIs(hv_files.ROOTS, hv_pipeline.ROOTS)

class OcrFailureTests(unittest.TestCase):
    """run_ocr must say why it found no text, not return an empty result in silence."""

    def run_with(self, returncode, write_out):
        import types
        from hvscan import readers
        done = types.SimpleNamespace(returncode=returncode)

        def fake_run(cmd, **kw):
            if write_out:
                out = cmd[cmd.index('-OutFile') + 1]
                with open(out, 'w', encoding='utf-8') as f:
                    f.write('{"path": "a.png", "text": "", "err": "no ocr engine"}\n')
            return done
        with tempfile.TemporaryDirectory() as tmp, mock.patch.object(readers, 'ocr_supported', lambda: True), \
                mock.patch.object(readers, 'TMP_DIR', Path(tmp)), mock.patch.object(readers.subprocess, 'run', fake_run):
            return readers.run_ocr(['a.png'])

    def test_script_that_fails_and_writes_nothing_is_logged(self):
        with self.assertLogs('healthview.scan', level='WARNING') as cm:
            res = self.run_with(1, False)
        self.assertEqual(res, {})
        text = ' '.join(cm.output)
        self.assertIn('exited with code 1', text)
        self.assertIn('wrote no result file', text)

    def test_per_image_errors_are_logged(self):
        with self.assertLogs('healthview.scan', level='WARNING') as cm:
            res = self.run_with(0, True)
        self.assertEqual(res['a.png']['err'], 'no ocr engine')
        self.assertIn('no ocr engine', ' '.join(cm.output))
