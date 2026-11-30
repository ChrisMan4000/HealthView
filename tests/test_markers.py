"""Lab marker dictionary: name matching, unit conversion, plausibility."""
import unittest

import _setup  # noqa: F401
from hvscan import markers as MK


class NameTests(unittest.TestCase):
    def test_norm_name_trims_punctuation_and_spaces(self):
        self.assertEqual(MK.norm_name('  Cholesterin: '), 'Cholesterin')
        self.assertEqual(MK.norm_name('HDL   Cholesterin'), 'HDL Cholesterin')

    def test_match_known_names(self):
        for name, key in [('Cholesterin gesamt', 'chol'), ('HDL-Cholesterin', 'hdl'), ('Glucose', 'glucose'),
                          ('TSH', 'tsh'), ('Hämoglobin', 'hgb')]:
            self.assertEqual(MK.match(name), key, name)

    def test_match_unknown_or_too_long_is_none(self):
        self.assertIsNone(MK.match('not a lab test'))
        self.assertIsNone(MK.match(''))
        self.assertIsNone(MK.match('x' * 80))

    def test_urine_context_skips_blood_only_names(self):
        self.assertEqual(MK.match('Glucose'), 'glucose')
        self.assertIsNone(MK.match('Glucose', 'urine'))

    def test_every_marker_has_the_fields_other_code_reads(self):
        for key, v in MK.MARKER_SPECS.items():
            self.assertIsInstance(v.canonical_unit, str, key)
            self.assertIsInstance(v.unit_factors, dict, key)


class UnitTests(unittest.TestCase):
    def test_to_canon_converts_known_unit(self):
        value, unit, converted = MK.to_canon('chol', 5.2, 'mmol/l')
        self.assertTrue(converted)
        self.assertEqual(unit, 'mg/dl')
        self.assertAlmostEqual(value, 5.2 * 38.67, places=3)

    def test_to_canon_keeps_value_in_canonical_or_missing_unit(self):
        self.assertEqual(MK.to_canon('chol', 200, 'mg/dl'), (200, 'mg/dl', False))
        self.assertEqual(MK.to_canon('chol', 200, None), (200, 'mg/dl', False))

    def test_to_canon_leaves_unknown_unit_alone(self):
        self.assertEqual(MK.to_canon('chol', 3, 'weird'), (3, 'weird', False))


class PlausibilityTests(unittest.TestCase):
    def test_plausible_window(self):
        self.assertTrue(MK.plausible('hba1c', 5.5))
        self.assertFalse(MK.plausible('hba1c', 55))
        self.assertTrue(MK.plausible('no-such-key', 1))   # unknown markers are never rejected

    def test_fix_scale(self):
        self.assertEqual(MK.fix_scale('hba1c', 5.5), 1.0)          # already fine
        self.assertAlmostEqual(MK.fix_scale('chol', 5.2), 38.67)   # mmol/l value, factor to mg/dl
        self.assertIsNone(MK.fix_scale('hba1c', 10 ** 7))          # no known factor helps


if __name__ == '__main__':
    unittest.main()
