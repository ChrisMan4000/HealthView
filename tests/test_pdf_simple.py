"""The built-in PDF text reader (used when pdfplumber is missing or finds nothing)."""
from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path

import _setup  # noqa: F401  (puts app/ on sys.path)

from hvscan.readers import read_pdf, read_pdf_simple

try:
    import reportlab  # noqa: F401
    HAVE_REPORTLAB = True
except ImportError:
    HAVE_REPORTLAB = False


def _make_pdf(path: Path) -> None:
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import getSampleStyleSheet
    from reportlab.platypus import Paragraph, SimpleDocTemplate, Table
    ss = getSampleStyleSheet()
    SimpleDocTemplate(str(path), pagesize=A4).build([
        Paragraph('Laborbefund - Muster-Labor Beispielstadt', ss['Title']),
        Paragraph('Probenentnahme: 04.09.2026', ss['Normal']),
        Table([['Untersuchung', 'Ergebnis', 'Einheit', 'Referenzbereich'],
               ['Ferritin', '418', 'ng/ml', '30 - 400'],
               ['Vitamin D (25-OH)', '22', 'ng/ml', '30 - 100']])])


@unittest.skipUnless(HAVE_REPORTLAB, 'reportlab is not installed')
class SimplePdfReaderTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp(prefix='hv-pdf-'))
        cls.pdf = cls.tmp / 'lab.pdf'
        _make_pdf(cls.pdf)

    def test_it_reads_the_text_without_pdfplumber(self):
        text, pages, scanned = read_pdf_simple(self.pdf)
        self.assertEqual(pages, 1)
        self.assertFalse(scanned)
        for want in ('Laborbefund', 'Ferritin', '418', 'ng/ml', '30 - 400', 'Vitamin D (25-OH)'):
            self.assertIn(want, text)

    def test_rows_stay_on_one_line(self):
        text, _, _ = read_pdf_simple(self.pdf)
        row = [ln for ln in text.splitlines() if 'Ferritin' in ln]
        self.assertEqual(len(row), 1, text)
        self.assertIn('418', row[0])
        self.assertIn('30 - 400', row[0])

    def test_read_pdf_falls_back_to_it(self):
        # read_pdf must return the text whether or not pdfplumber is importable
        saved = sys.modules.get('pdfplumber')
        sys.modules['pdfplumber'] = None       # type: ignore[assignment]  -> ImportError on import
        try:
            text, pages, _ = read_pdf(self.pdf)
        finally:
            if saved is None:
                sys.modules.pop('pdfplumber', None)
            else:
                sys.modules['pdfplumber'] = saved
        self.assertEqual(pages, 1)
        self.assertIn('Ferritin', text)

    def test_a_file_that_is_not_a_pdf_is_empty_not_an_error(self):
        junk = self.tmp / 'junk.pdf'
        junk.write_bytes(b'not a pdf at all')
        self.assertEqual(read_pdf_simple(junk), ('', 0, False))
        self.assertEqual(read_pdf_simple(self.tmp / 'missing.pdf'), ('', 0, False))


if __name__ == '__main__':
    unittest.main()
