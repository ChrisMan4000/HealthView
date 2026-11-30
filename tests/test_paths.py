"""Default folders when no HV_* environment variable is set (the normal way the program runs)."""
import os
import subprocess
import sys
import unittest

import _setup


class DefaultPathTests(unittest.TestCase):
    def test_default_data_config_and_version_live_in_the_healthview_folder(self):
        env = {k: v for k, v in os.environ.items() if not k.startswith('HV_')}
        env['PYTHONDONTWRITEBYTECODE'] = '1'
        code = ("import sys; sys.path.insert(0, %r)\n"
                "from hvscan import common\n"
                "print(common.PROJECT_DIR); print(common.DATA_DIR); print(common.CFG_FILE); print(common.VERSION)" % _setup.APP)
        r = subprocess.run([sys.executable, '-c', code], env=env, capture_output=True, text=True, timeout=60)
        self.assertEqual(r.returncode, 0, r.stderr[-400:])
        hv, data, cfg, version = r.stdout.split('\n')[:4]
        self.assertEqual(os.path.normcase(hv), os.path.normcase(_setup.HV))
        self.assertEqual(os.path.normcase(data), os.path.normcase(os.path.join(_setup.HV, 'data')))
        self.assertEqual(os.path.normcase(cfg), os.path.normcase(os.path.join(_setup.HV, 'healthview-config.json')))
        with open(os.path.join(_setup.HV, 'VERSION'), encoding='utf-8') as f:
            self.assertEqual(version, f.read().strip())


if __name__ == '__main__':
    unittest.main()
