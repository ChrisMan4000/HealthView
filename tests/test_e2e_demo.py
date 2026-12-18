"""End to end: invented demo patient -> scan.py -> data.json. Uses temp folders only; real data is never touched.

Needs `reportlab` (demo PDFs). Skipped when it is missing.
"""
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import _setup

try:
    import reportlab  # noqa: F401
    HAVE_REPORTLAB = True
except ImportError:
    HAVE_REPORTLAB = False

VOLATILE = {'generated', 'ts', 'scanned', 'scan_time'}


def scan_once(root, out_dir, cfg, hash_seed):
    env = dict(os.environ, HV_DATA=str(out_dir), HV_CFG=str(cfg), PYTHONHASHSEED=str(hash_seed), PYTHONDONTWRITEBYTECODE='1')
    r = subprocess.run([sys.executable, os.path.join(_setup.APP, 'scan.py'), '--no-ocr'], env=env, cwd=_setup.APP,
                       capture_output=True, text=True, timeout=240)
    return r, json.loads((Path(out_dir) / 'data.json').read_text(encoding='utf-8')) if (Path(out_dir) / 'data.json').exists() else None


@unittest.skipUnless(HAVE_REPORTLAB, 'reportlab is not installed')
class DemoScanTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        sys.path.insert(0, _setup.APP)
        import demo
        cls.tmp = Path(tempfile.mkdtemp(prefix='hv-e2e-'))
        cls.files = cls.tmp / 'files'
        cls.info = demo.build(cls.files, seed=7)
        cls.cfg = cls.tmp / 'cfg.json'
        cls.cfg.write_text(json.dumps({'root': str(cls.files), 'name': cls.info['name']}), encoding='utf-8')
        cls.r1, cls.d1 = scan_once(cls.files, cls.tmp / 'out1', cls.cfg, 1)

    def test_demo_patient_is_described(self):
        self.assertEqual(set(self.info), {'name', 'sex', 'dob', 'root', 'weight_kg', 'weight_date', 'impf'})
        self.assertTrue(all(x['key'] and x['doses'] for x in self.info['impf']['items']))
        self.assertIn(self.info['sex'], ('male', 'female'))

    def test_scan_succeeds_and_finds_the_demo_files(self):
        self.assertEqual(self.r1.returncode, 0, self.r1.stderr[-500:])
        self.assertIsNotNone(self.d1)
        self.assertGreaterEqual(len(self.d1['files']), 10)
        self.assertGreaterEqual(len(self.d1['labs']), 100)
        self.assertGreaterEqual(len(self.d1['providers']), 3)
        status = json.loads((self.tmp / 'out1' / 'status.json').read_text(encoding='utf-8'))
        self.assertEqual(status['state'], 'done')

    def test_every_lab_value_is_in_a_plausible_range_and_has_a_date(self):
        from hvscan import markers as MK
        for lab in self.d1['labs']:
            self.assertTrue(MK.plausible(lab['key'], lab['value']), lab)
            self.assertRegex(lab['date'] or '', r'^\d{4}-\d{2}-\d{2}$')
            self.assertNotRegex(lab['ref'], r'[A-Za-z]')      # a unit stuck to the range = table columns too close

    def test_scan_output_matches_the_typed_record_shapes(self):
        from hvscan import records
        shapes = {'labs': records.LabRec, 'files': records.FileRec, 'events': records.EventRec, 'providers': records.ProviderRec,
                  'costs': records.CostRec, 'diagnoses': records.DiagRec, 'findings': records.FindingRec, 'quals': records.QualRec}
        for key, cls in shapes.items():
            allowed = set(cls.__required_keys__) | set(cls.__optional_keys__)
            for rec in self.d1[key]:
                self.assertLessEqual(set(cls.__required_keys__), set(rec), '%s record misses keys: %r' % (key, rec))
                self.assertLessEqual(set(rec), allowed, '%s record has unknown keys: %r' % (key, rec))

    def test_output_does_not_depend_on_python_hash_seed(self):
        r2, d2 = scan_once(self.files, self.tmp / 'out2', self.cfg, 12345)
        self.assertEqual(r2.returncode, 0, r2.stderr[-500:])
        a = {k: v for k, v in self.d1.items() if k not in VOLATILE}
        b = {k: v for k, v in d2.items() if k not in VOLATILE}
        self.assertEqual([k for k in a if a[k] != b.get(k)], [])

    def test_second_scan_uses_the_cache(self):
        r2, d2 = scan_once(self.files, self.tmp / 'out1', self.cfg, 1)    # same output folder = cache present
        self.assertEqual(r2.returncode, 0, r2.stderr[-500:])
        self.assertEqual(len(d2['files']), len(self.d1['files']))
        self.assertEqual(len(d2['labs']), len(self.d1['labs']))


@unittest.skipUnless(HAVE_REPORTLAB, 'reportlab is not installed')
class DemoVarietyTests(unittest.TestCase):
    """Two demo patients must not look alike, and one seed must always give the same patient."""

    @classmethod
    def setUpClass(cls):
        sys.path.insert(0, _setup.APP)
        import demo
        cls.tmp = tempfile.TemporaryDirectory(prefix='hv-variety-')
        cls.addClassCleanup(cls.tmp.cleanup)
        cls.runs = []
        for k, seed in enumerate((1, 2, 3, 4, 1)):
            root = Path(cls.tmp.name) / str(k)
            info = demo.build(root, seed=seed)
            cls.runs.append((info, sorted(p.relative_to(root).as_posix() for p in root.rglob('*') if p.is_file())))

    def test_same_seed_gives_the_same_patient(self):
        a, b = self.runs[0], self.runs[4]
        self.assertEqual({k: v for k, v in a[0].items() if k != 'root'}, {k: v for k, v in b[0].items() if k != 'root'})
        self.assertEqual(a[1], b[1])

    def test_different_seeds_give_different_patients(self):
        infos = [r[0] for r in self.runs[:4]]
        for key in ('name', 'dob', 'weight_kg'):
            self.assertEqual(len({i[key] for i in infos}), 4, key)
        for a in range(4):
            for b in range(a):
                same = set(self.runs[a][1]) & set(self.runs[b][1])
                self.assertLess(len(same), 6, sorted(same))      # the Apple Health export has a fixed name


if __name__ == '__main__':
    unittest.main()
